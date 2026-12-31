"use client";

import { useEffect, useState } from "react";
import type * as pkijs from "pkijs";
import { PDFDocument, StandardFonts, rgb } from "pdf-lib";
import {
  AlertTriangle,
  Check,
  Download,
  FileText,
  HelpCircle,
  Printer,
  ShieldAlert,
  ShieldCheck,
  X,
} from "lucide-react";
import type { ToolItem } from "@/lib/tools";
import { ToolShell } from "@/components/ToolShell";
import {
  downloadBlob,
  formatBytes,
  loadPdfJs,
  stripExtension,
} from "@/lib/file-helpers";
import {
  getCertificateSha256Hex,
  getCertificateSummary,
  parseCertificateBytes,
  verifyPdfSignatures,
  type CheckStatus,
  type PdfVerificationReport,
} from "@/lib/pdf-signature-verifier";
import { generateVerificationReportPdf } from "@/lib/pdf-verification-report";

function StatusBadge({ status }: { status: CheckStatus }) {
  if (status === "pass") {
    return (
      <span className="inline-flex items-center gap-1 rounded-full bg-[#E6FAEC] px-2.5 py-0.5 text-[11px] font-semibold text-[#1D5C30]">
        <Check className="h-3 w-3" />
        Pass
      </span>
    );
  }
  if (status === "fail") {
    return (
      <span className="inline-flex items-center gap-1 rounded-full bg-red-100 px-2.5 py-0.5 text-[11px] font-semibold text-red-800">
        <X className="h-3 w-3" />
        Fail
      </span>
    );
  }
  if (status === "not-checked") {
    return (
      <span className="inline-flex items-center gap-1 rounded-full bg-[#F6F0E4] px-2.5 py-0.5 text-[11px] font-semibold text-[#2A2A2A]/75">
        <HelpCircle className="h-3 w-3" />
        Not checked
      </span>
    );
  }
  return (
    <span className="inline-flex items-center gap-1 rounded-full bg-amber-100 px-2.5 py-0.5 text-[11px] font-semibold text-amber-900">
      <AlertTriangle className="h-3 w-3" />
      Could not verify
    </span>
  );
}

export function DocVerificationTickTool({ tool }: { tool: ToolItem }) {
  const [files, setFiles] = useState<File[]>([]);
  const [trustedRoots, setTrustedRoots] = useState<pkijs.Certificate[]>([]);
  const [rootDetails, setRootDetails] = useState<
    { name: string; subject: string; notAfterIso: string; sha256: string }[]
  >([]);
  const [untrustedIntermediates, setUntrustedIntermediates] = useState<
    pkijs.Certificate[]
  >([]);
  const [rootsLoadedCount, setRootsLoadedCount] = useState<number>(0);
  const [rootLoadErrors, setRootLoadErrors] = useState<string[]>([]);
  const [report, setReport] = useState<PdfVerificationReport | null>(null);

  const [error, setError] = useState<string | null>(null);
  const [progress, setProgress] = useState(0);
  const [isProcessing, setIsProcessing] = useState(false);

  // Load bundled official CCA India roots from /certs/cca-roots/manifest.json
  useEffect(() => {
    let active = true;
    async function loadBundledRoots() {
      const errs: string[] = [];
      try {
        const res = await fetch("/certs/cca-roots/manifest.json");
        if (!res.ok) {
          if (active) setRootLoadErrors(["Could not read /certs/cca-roots/manifest.json."]);
          return;
        }
        const filenames = (await res.json()) as string[];
        if (!Array.isArray(filenames) || filenames.length === 0) {
          if (active) {
            setRootsLoadedCount(0);
            setRootLoadErrors([]);
          }
          return;
        }
        const loaded: pkijs.Certificate[] = [];
        const details: {
          name: string;
          subject: string;
          notAfterIso: string;
          sha256: string;
        }[] = [];
        for (const name of filenames) {
          const lower = name.toLowerCase();
          if (
            !lower.endsWith(".cer") &&
            !lower.endsWith(".crt") &&
            !lower.endsWith(".pem")
          ) {
            errs.push(`Skipped "${name}": only .cer, .crt, and .pem are supported.`);
            continue;
          }
          try {
            const certRes = await fetch(`/certs/cca-roots/${encodeURIComponent(name)}`);
            if (!certRes.ok) {
              errs.push(`Missing root file: "${name}" (HTTP ${certRes.status}).`);
              continue;
            }
            const bytes = new Uint8Array(await certRes.arrayBuffer());
            const cert = parseCertificateBytes(bytes);
            const summary = getCertificateSummary(cert);
            const sha256 = await getCertificateSha256Hex(cert);
            loaded.push(cert);
            details.push({
              name,
              subject: summary.subject,
              notAfterIso: summary.notAfterIso,
              sha256,
            });
          } catch {
            errs.push(`Unreadable certificate file: "${name}".`);
          }
        }

        // Also load untrusted intermediates from /certs/intermediates/manifest.json
        const interLoaded: pkijs.Certificate[] = [];
        try {
          const interRes = await fetch("/certs/intermediates/manifest.json");
          if (interRes.ok) {
            const interNames = (await interRes.json()) as string[];
            if (Array.isArray(interNames)) {
              for (const iname of interNames) {
                try {
                  const cr = await fetch(
                    `/certs/intermediates/${encodeURIComponent(iname)}`
                  );
                  if (!cr.ok) {
                    errs.push(`Missing intermediate: "${iname}" (HTTP ${cr.status}).`);
                    continue;
                  }
                  interLoaded.push(
                    parseCertificateBytes(new Uint8Array(await cr.arrayBuffer()))
                  );
                } catch {
                  errs.push(`Unreadable intermediate: "${iname}".`);
                }
              }
            }
          }
        } catch {
          // ignore if intermediates manifest is absent
        }

        if (active) {
          setTrustedRoots(loaded);
          setRootDetails(details);
          setUntrustedIntermediates(interLoaded);
          setRootsLoadedCount(loaded.length);
          setRootLoadErrors(errs);
        }
      } catch {
        if (active) {
          setRootsLoadedCount(0);
          setRootLoadErrors(["Failed to load /certs/cca-roots/manifest.json."]);
        }
      }
    }
    loadBundledRoots();
    return () => {
      active = false;
    };
  }, []);

  const runVerification = async (file: File) => {
    setIsProcessing(true);
    setError(null);
    setProgress(25);
    setReport(null);

    try {
      const bytes = new Uint8Array(await file.arrayBuffer());
      setProgress(55);
      const res = await verifyPdfSignatures(
        bytes,
        file.name,
        trustedRoots,
        untrustedIntermediates
      );
      setReport(res);
      setProgress(100);
    } catch (err) {
      setError(
        err instanceof Error ? err.message : "Signature verification failed."
      );
      setProgress(0);
    } finally {
      setIsProcessing(false);
    }
  };

  const handleAddFiles = async (next: File[]) => {
    const file = next[0];
    if (!file) return;
    setFiles([file]);
    await runVerification(file);
  };

  const handleDownloadReport = async () => {
    if (!report) return;
    setIsProcessing(true);
    try {
      const pdfBytes = await generateVerificationReportPdf(report);
      downloadBlob(
        new Blob([pdfBytes as unknown as BlobPart], { type: "application/pdf" }),
        `${stripExtension(report.fileName)}-verification-report.pdf`
      );
    } catch (err) {
      setError(
        err instanceof Error ? err.message : "Could not generate report PDF."
      );
    } finally {
      setIsProcessing(false);
    }
  };

  const handleDownloadVerifiedDisplayCopy = async () => {
    if (!report || report.overallResult !== "Valid" || files.length === 0) {
      return;
    }
    setIsProcessing(true);
    setError(null);
    try {
      const file = files[0];
      const rawBytes = await file.arrayBuffer();
      const pdfjs = await loadPdfJs();
      const jsDoc = await pdfjs.getDocument({ data: rawBytes.slice(0) }).promise;
      const outDoc = await PDFDocument.create();
      const bold = await outDoc.embedFont(StandardFonts.HelveticaBold);

      for (let p = 1; p <= jsDoc.numPages; p++) {
        const jsPage = await jsDoc.getPage(p);
        const baseVp = jsPage.getViewport({ scale: 1 });
        const renderVp = jsPage.getViewport({ scale: 2 });
        const canvas = document.createElement("canvas");
        canvas.width = renderVp.width;
        canvas.height = renderVp.height;
        const ctx = canvas.getContext("2d");
        if (ctx) {
          ctx.fillStyle = "#FFFFFF";
          ctx.fillRect(0, 0, canvas.width, canvas.height);
          await jsPage.render({ canvasContext: ctx, viewport: renderVp, canvas })
            .promise;
        }

        const jpgBlob = await new Promise<Blob>((resolve, reject) =>
          canvas.toBlob(
            (b) => (b ? resolve(b) : reject(new Error("Render failed."))),
            "image/jpeg",
            0.94
          )
        );
        const emb = await outDoc.embedJpg(await jpgBlob.arrayBuffer());
        const outPage = outDoc.addPage([baseVp.width, baseVp.height]);
        outPage.drawImage(emb, {
          x: 0,
          y: 0,
          width: baseVp.width,
          height: baseVp.height,
        });

        // Locate "Signature Not Verified" on this page & place green checkmark
        const tc = await jsPage.getTextContent();
        for (const item of tc.items) {
          if (!("str" in item)) continue;
          const lower = item.str.toLowerCase();
          if (
            lower.includes("signature not verified") ||
            lower.includes("validity unknown")
          ) {
            const t = item.transform as number[];
            const pdfX = t[4];
            const pdfY = t[5];
            const fontSizePt = Math.max(
              8,
              Math.hypot(t[2], t[3]) || Math.hypot(t[0], t[1]) || 10
            );
            const pdfW = Math.max(item.width || 110, 95);
            const pdfH = Math.max(item.height || fontSizePt, fontSizePt);

            outPage.drawRectangle({
              x: Math.max(0, pdfX - 2),
              y: Math.max(0, pdfY - 2),
              width: pdfW + 8,
              height: pdfH * 1.25,
              color: rgb(1, 1, 1),
            });
            outPage.drawText("Signature valid", {
              x: pdfX,
              y: pdfY,
              size: fontSizePt,
              font: bold,
              color: rgb(0.16, 0.16, 0.16),
            });

            // Green checkmark over the '?' below the header
            const cx = pdfX + pdfW * 0.45;
            const cy = Math.max(24, pdfY - 24);
            const unit = 16;
            outPage.drawCircle({
              x: cx,
              y: cy,
              size: unit * 0.85,
              color: rgb(1, 1, 1),
              opacity: 0.9,
            });
            outPage.drawLine({
              start: { x: cx - unit * 0.45, y: cy - unit * 0.05 },
              end: { x: cx - unit * 0.1, y: cy - unit * 0.45 },
              thickness: 3,
              color: rgb(0.09, 0.64, 0.29),
            });
            outPage.drawLine({
              start: { x: cx - unit * 0.1, y: cy - unit * 0.45 },
              end: { x: cx + unit * 0.55, y: cy + unit * 0.45 },
              thickness: 3,
              color: rgb(0.09, 0.64, 0.29),
            });
            break;
          }
        }
      }

      const outBytes = await outDoc.save();
      downloadBlob(
        new Blob([outBytes as unknown as BlobPart], { type: "application/pdf" }),
        `${stripExtension(report.fileName)}-verified-display-copy.pdf`
      );
    } catch (err) {
      setError(
        err instanceof Error
          ? err.message
          : "Could not generate verified display copy."
      );
    } finally {
      setIsProcessing(false);
    }
  };

  return (
    <ToolShell
      tool={tool}
      files={files}
      multiple={false}
      onAddFiles={handleAddFiles}
      onClear={() => {
        setFiles([]);
        setReport(null);
        setError(null);
        setProgress(0);
      }}
      error={error}
      onError={setError}
      progress={progress}
      isProcessing={isProcessing}
      canProcess={report !== null}
      onProcess={handleDownloadReport}
      processLabel="Download Verification Report PDF"
      optionsSlot={
        <div className="space-y-4">
          {/* Overall Result Summary */}
          {report ? (
            <div
              className={`rounded-[18px] border p-4 ${
                report.overallResult === "Valid"
                  ? "border-[#39DA68] bg-[#E6FAEC]/80"
                  : report.overallResult === "Invalid"
                    ? "border-red-300 bg-red-50"
                    : "border-amber-300 bg-amber-50/70"
              }`}
            >
              <div className="flex items-start gap-3">
                <span
                  className={`flex h-10 w-10 shrink-0 items-center justify-center rounded-full text-white ${
                    report.overallResult === "Valid"
                      ? "bg-[#16A34A]"
                      : report.overallResult === "Invalid"
                        ? "bg-red-600"
                        : "bg-amber-600"
                  }`}
                >
                  {report.overallResult === "Valid" ? (
                    <ShieldCheck className="h-5 w-5" />
                  ) : (
                    <ShieldAlert className="h-5 w-5" />
                  )}
                </span>
                <div className="min-w-0">
                  <p className="font-display text-xl font-extrabold text-[#2A2A2A]">
                    {report.overallResult}
                  </p>
                  <p className="mt-0.5 text-xs font-semibold text-[#2A2A2A]/75">
                    Revocation: {report.revocationStatus}
                  </p>
                  <p className="mt-1 text-[11px] leading-relaxed text-[#2A2A2A]/70">
                    {report.summaryNote}
                  </p>
                </div>
              </div>
            </div>
          ) : (
            <div className="rounded-[16px] bg-[#F6F0E4]/65 p-4 text-xs leading-relaxed text-[#2A2A2A]/75">
              Drop any PDF to run cryptographic verification with{" "}
              <code>pkijs</code> and <code>asn1js</code>. The uploaded PDF is
              inspected read-only and never modified.
            </div>
          )}

          {/* Bundled CCA Roots Status */}
          <div className="rounded-[16px] border border-[#2A2A2A]/10 bg-[#F6F0E4]/45 p-3.5 text-xs">
            <p className="font-semibold text-[#2A2A2A]">
              Bundled CCA India Roots: {rootsLoadedCount}
            </p>
            <p className="mt-1 text-[11px] leading-relaxed text-[#2A2A2A]/65">
              {rootsLoadedCount === 0
                ? "Trust: not checked, no CCA root installed. Add .cer/.crt/.pem files to public/certs/cca-roots/manifest.json."
                : "Only certificates in public/certs/cca-roots/ are trusted."}
            </p>
            {rootDetails.length > 0 && (
              <ul className="mt-2.5 space-y-2">
                {rootDetails.map((rd) => (
                  <li
                    key={rd.sha256}
                    className="rounded-xl border border-[#2A2A2A]/8 bg-white/80 p-2.5 text-[10px]"
                  >
                    <p className="font-bold text-[#2A2A2A]">{rd.name}</p>
                    <p className="mt-0.5 text-[#2A2A2A]/75">
                      Subject: {rd.subject}
                    </p>
                    <p className="text-[#2A2A2A]/75">
                      Expires: {new Date(rd.notAfterIso).toLocaleDateString()} (
                      {rd.notAfterIso})
                    </p>
                    <p className="mt-0.5 break-all font-mono text-[#2A2A2A]/65">
                      SHA-256: {rd.sha256}
                    </p>
                  </li>
                ))}
              </ul>
            )}
            {rootLoadErrors.length > 0 && (
              <ul className="mt-2 space-y-1 text-[11px] font-medium text-red-700">
                {rootLoadErrors.map((msg) => (
                  <li key={msg}>{msg}</li>
                ))}
              </ul>
            )}
          </div>

          {report && report.overallResult === "Valid" && (
            <div className="space-y-2">
              <button
                type="button"
                onClick={handleDownloadVerifiedDisplayCopy}
                disabled={isProcessing}
                className="inline-flex h-11 w-full items-center justify-center gap-2 rounded-full border border-[#16A34A] bg-[#E6FAEC] px-4 text-xs font-semibold uppercase tracking-[0.06em] text-[#1D5C30] transition-colors hover:bg-[#d5f5df] disabled:opacity-45"
              >
                <Download className="h-4 w-4" />
                Download Verified Display Copy (✔)
              </button>
              <button
                type="button"
                onClick={() => window.print()}
                className="inline-flex h-10 w-full items-center justify-center gap-2 rounded-full border border-[#2A2A2A] bg-[#2A2A2A] px-4 text-xs font-semibold uppercase tracking-[0.06em] text-white"
              >
                <Printer className="h-4 w-4" />
                Print Report
              </button>
            </div>
          )}

          {report && (
            <div className="space-y-1.5 rounded-[16px] bg-[#F6F0E4]/45 p-3.5 text-[11px]">
              <p className="font-semibold text-[#2A2A2A]">File SHA-256</p>
              <p className="break-all font-mono text-[10px] text-[#2A2A2A]/70">
                {report.fileSha256Hex}
              </p>
              <p className="pt-1 text-[#2A2A2A]/65">
                Checked: {new Date(report.checkedAtIso).toLocaleString()}
              </p>
            </div>
          )}
        </div>
      }
      previewSlot={
        !report ? (
          <div className="flex h-44 items-center justify-center rounded-[18px] bg-[#F6F0E4]/45 text-sm text-[#2A2A2A]/55">
            Upload a PDF to inspect ByteRange, digest, cryptographic signature,
            CCA root chain, and signing-time validity.
          </div>
        ) : (
          <div className="space-y-5">
            <div className="flex items-center justify-between rounded-[16px] bg-[#F6F0E4]/50 px-4 py-3 text-xs">
              <span className="flex items-center gap-2 font-semibold">
                <FileText className="h-4 w-4" />
                {report.fileName} ({formatBytes(report.fileSizeBytes)})
              </span>
              <span className="font-semibold text-[#2A2A2A]/75">
                {report.signatureCount}{" "}
                {report.signatureCount === 1 ? "signature" : "signatures"}
              </span>
            </div>

            {report.signatures.length === 0 ? (
              <div className="rounded-[18px] border border-amber-200 bg-amber-50/70 p-4 text-xs text-amber-900">
                {report.summaryNote}
              </div>
            ) : (
              report.signatures.map((sig) => (
                <div
                  key={sig.index}
                  className="space-y-3 rounded-[20px] border border-[#2A2A2A]/10 bg-[#FCFCFC] p-4"
                >
                  <div className="flex flex-wrap items-center justify-between gap-2 border-b border-[#2A2A2A]/8 pb-3">
                    <div>
                      <p className="font-display text-base font-extrabold text-[#2A2A2A]">
                        Signature #{sig.index}: {sig.signerName}
                      </p>
                      <p className="text-[11px] text-[#2A2A2A]/65">
                        Issuer: {sig.issuerName} · SubFilter: {sig.subFilter} · Digest: {sig.digestAlgorithm}
                      </p>
                      <p className="text-[11px] text-[#2A2A2A]/65">
                        Time: {sig.signingTime ?? "None"} ({sig.timeSource})
                      </p>
                    </div>
                    <div className="text-right">
                      <span
                        className={`inline-block rounded-full px-3 py-1 text-xs font-bold ${
                          sig.result === "Valid"
                            ? "bg-[#E6FAEC] text-[#1D5C30]"
                            : sig.result === "Invalid"
                              ? "bg-red-100 text-red-800"
                              : "bg-amber-100 text-amber-900"
                        }`}
                      >
                        {sig.result}
                      </span>
                      <p className="mt-1 text-[10px] text-[#2A2A2A]/60">
                        Revocation: {sig.revocationStatus}
                      </p>
                    </div>
                  </div>

                  <ul className="space-y-2.5">
                    {sig.checks.map((chk) => (
                      <li
                        key={chk.id}
                        className="rounded-[14px] bg-[#F6F0E4]/45 p-3"
                      >
                        <div className="flex items-center justify-between gap-2">
                          <span className="text-xs font-bold text-[#2A2A2A]">
                            {chk.id}. {chk.name}
                          </span>
                          <StatusBadge status={chk.status} />
                        </div>
                        <p className="mt-1 text-[11px] leading-relaxed text-[#2A2A2A]/75">
                          {chk.detail}
                        </p>
                      </li>
                    ))}
                  </ul>
                </div>
              ))
            )}
          </div>
        )
      }
    />
  );
}
