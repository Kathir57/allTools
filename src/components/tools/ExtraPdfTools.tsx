"use client";

import { useState } from "react";
import { PDFDocument, StandardFonts, degrees, rgb } from "pdf-lib";
import { Check, Copy, FileText } from "lucide-react";
import type { ToolItem } from "@/lib/tools";
import { ToolShell } from "@/components/ToolShell";
import {
  downloadBlob,
  formatBytes,
  loadPdfJs,
  stripExtension,
} from "@/lib/file-helpers";

export function ExtraPdfTools({ tool }: { tool: ToolItem }) {
  const [files, setFiles] = useState<File[]>([]);
  const [rotateDeg, setRotateDeg] = useState(90);
  const [wmText, setWmText] = useState("CONFIDENTIAL");
  const [wmOpacity, setWmOpacity] = useState(25);
  const [metaTitle, setMetaTitle] = useState("");
  const [metaAuthor, setMetaAuthor] = useState("");
  const [metaSubject, setMetaSubject] = useState("");
  const [extractedText, setExtractedText] = useState("");
  const [copied, setCopied] = useState(false);

  const [error, setError] = useState<string | null>(null);
  const [progress, setProgress] = useState(0);
  const [isProcessing, setIsProcessing] = useState(false);

  const handleAddFiles = async (next: File[]) => {
    const file = next[0];
    if (!file) return;
    setFiles([file]);
    setProgress(0);
    setExtractedText("");

    if (tool.slug === "pdf-metadata-editor") {
      try {
        const doc = await PDFDocument.load(await file.arrayBuffer());
        setMetaTitle(doc.getTitle() ?? "");
        setMetaAuthor(doc.getAuthor() ?? "");
        setMetaSubject(doc.getSubject() ?? "");
      } catch {
        // ignore
      }
    }
  };

  const handleProcess = async () => {
    if (files.length === 0) return;
    setIsProcessing(true);
    setError(null);
    setProgress(15);

    try {
      const file = files[0];

      if (tool.slug === "pdf-extract-text") {
        const pdfjs = await loadPdfJs();
        const doc = await pdfjs.getDocument({ data: await file.arrayBuffer() })
          .promise;
        let out = "";
        for (let p = 1; p <= doc.numPages; p++) {
          const page = await doc.getPage(p);
          const content = await page.getTextContent();
          const line = content.items
            .map((it) => ("str" in it ? it.str : ""))
            .join(" ");
          out += `--- Page ${p} ---\n${line}\n\n`;
          setProgress(15 + (p / doc.numPages) * 85);
        }
        setExtractedText(out.trim());
        setProgress(100);
        return;
      }

      if (tool.slug === "pdf-grayscale") {
        const pdfjs = await loadPdfJs();
        const srcDoc = await pdfjs.getDocument({ data: await file.arrayBuffer() })
          .promise;
        const outDoc = await PDFDocument.create();
        for (let p = 1; p <= srcDoc.numPages; p++) {
          const page = await srcDoc.getPage(p);
          const origVp = page.getViewport({ scale: 1 });
          const vp = page.getViewport({ scale: 1.5 });
          const c = document.createElement("canvas");
          c.width = vp.width;
          c.height = vp.height;
          const ctx = c.getContext("2d");
          if (ctx) {
            ctx.fillStyle = "#FFFFFF";
            ctx.fillRect(0, 0, c.width, c.height);
            await page.render({ canvasContext: ctx, viewport: vp, canvas: c })
              .promise;
            const imgData = ctx.getImageData(0, 0, c.width, c.height);
            const d = imgData.data;
            for (let i = 0; i < d.length; i += 4) {
              const g = 0.299 * d[i] + 0.587 * d[i + 1] + 0.114 * d[i + 2];
              d[i] = d[i + 1] = d[i + 2] = g;
            }
            ctx.putImageData(imgData, 0, 0);
          }
          const jpg = await new Promise<Blob>((resolve, reject) =>
            c.toBlob((b) => (b ? resolve(b) : reject()), "image/jpeg", 0.9)
          );
          const emb = await outDoc.embedJpg(await jpg.arrayBuffer());
          const outPage = outDoc.addPage([origVp.width, origVp.height]);
          outPage.drawImage(emb, {
            x: 0,
            y: 0,
            width: origVp.width,
            height: origVp.height,
          });
          setProgress(15 + (p / srcDoc.numPages) * 80);
        }
        const bytes = await outDoc.save();
        setProgress(100);
        downloadBlob(
          new Blob([bytes as unknown as BlobPart], { type: "application/pdf" }),
          `${stripExtension(file.name)}-bw.pdf`
        );
        return;
      }

      const pdfDoc = await PDFDocument.load(await file.arrayBuffer());
      const pages = pdfDoc.getPages();
      const font = await pdfDoc.embedFont(StandardFonts.HelveticaBold);

      if (tool.slug === "pdf-rotate") {
        pages.forEach((p) => {
          const cur = p.getRotation().angle;
          p.setRotation(degrees((cur + rotateDeg) % 360));
        });
      } else if (tool.slug === "pdf-page-numbers") {
        pages.forEach((p, idx) => {
          const { width } = p.getSize();
          p.drawText(`Page ${idx + 1} of ${pages.length}`, {
            x: width / 2 - 35,
            y: 18,
            size: 10,
            font,
            color: rgb(0.3, 0.3, 0.3),
          });
        });
      } else if (tool.slug === "pdf-watermark") {
        pages.forEach((p) => {
          const { width, height } = p.getSize();
          p.drawText(wmText, {
            x: width * 0.2,
            y: height * 0.45,
            size: 42,
            font,
            color: rgb(0.45, 0.45, 0.45),
            opacity: wmOpacity / 100,
            rotate: degrees(35),
          });
        });
      } else if (tool.slug === "pdf-metadata-editor") {
        pdfDoc.setTitle(metaTitle);
        pdfDoc.setAuthor(metaAuthor);
        pdfDoc.setSubject(metaSubject);
      }

      const outBytes = await pdfDoc.save();
      setProgress(100);
      downloadBlob(
        new Blob([outBytes as unknown as BlobPart], { type: "application/pdf" }),
        `${stripExtension(file.name)}-updated.pdf`
      );
    } catch (err) {
      setError(err instanceof Error ? err.message : "PDF operation failed.");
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
        setExtractedText("");
        setError(null);
        setProgress(0);
      }}
      error={error}
      onError={setError}
      progress={progress}
      isProcessing={isProcessing}
      onProcess={handleProcess}
      processLabel={
        tool.slug === "pdf-extract-text" ? "Extract Text" : "Process & Download PDF"
      }
      optionsSlot={
        <div className="space-y-4">
          {tool.slug === "pdf-rotate" && (
            <div className="grid grid-cols-3 gap-2">
              {[90, 180, 270].map((deg) => (
                <button
                  key={deg}
                  type="button"
                  onClick={() => setRotateDeg(deg)}
                  className={`h-10 rounded-full border text-xs font-semibold ${
                    rotateDeg === deg
                      ? "border-[#39DA68] bg-[#E6FAEC] text-[#1D5C30]"
                      : "border-[#2A2A2A]/12"
                  }`}
                >
                  +{deg}°
                </button>
              ))}
            </div>
          )}

          {tool.slug === "pdf-watermark" && (
            <div className="space-y-3">
              <input
                type="text"
                value={wmText}
                onChange={(e) => setWmText(e.target.value)}
                placeholder="Watermark text..."
                className="h-10 w-full rounded-full border border-[#2A2A2A]/12 px-4 text-xs"
              />
              <div>
                <div className="flex justify-between text-xs font-semibold">
                  <span>Opacity</span>
                  <span>{wmOpacity}%</span>
                </div>
                <input
                  type="range"
                  min={10}
                  max={70}
                  value={wmOpacity}
                  onChange={(e) => setWmOpacity(Number(e.target.value))}
                  className="mt-1 w-full accent-[#39DA68]"
                />
              </div>
            </div>
          )}

          {tool.slug === "pdf-metadata-editor" && (
            <div className="space-y-2.5">
              <input
                type="text"
                value={metaTitle}
                onChange={(e) => setMetaTitle(e.target.value)}
                placeholder="Document Title..."
                className="h-9 w-full rounded-full border border-[#2A2A2A]/12 px-3.5 text-xs"
              />
              <input
                type="text"
                value={metaAuthor}
                onChange={(e) => setMetaAuthor(e.target.value)}
                placeholder="Author..."
                className="h-9 w-full rounded-full border border-[#2A2A2A]/12 px-3.5 text-xs"
              />
              <input
                type="text"
                value={metaSubject}
                onChange={(e) => setMetaSubject(e.target.value)}
                placeholder="Subject..."
                className="h-9 w-full rounded-full border border-[#2A2A2A]/12 px-3.5 text-xs"
              />
            </div>
          )}

          {tool.slug === "pdf-extract-text" && extractedText && (
            <div className="flex gap-2">
              <button
                type="button"
                onClick={async () => {
                  await navigator.clipboard.writeText(extractedText);
                  setCopied(true);
                  setTimeout(() => setCopied(false), 1500);
                }}
                className="inline-flex h-10 flex-1 items-center justify-center gap-1.5 rounded-full border border-[#2A2A2A]/15 text-xs font-semibold"
              >
                {copied ? <Check className="h-3.5 w-3.5" /> : <Copy className="h-3.5 w-3.5" />}
                {copied ? "Copied" : "Copy"}
              </button>
              <button
                type="button"
                onClick={() =>
                  downloadBlob(
                    new Blob([extractedText], { type: "text/plain" }),
                    `${stripExtension(files[0]?.name ?? "pdf")}.txt`
                  )
                }
                className="inline-flex h-10 flex-1 items-center justify-center rounded-full bg-[#E6FAEC] text-xs font-semibold text-[#1D5C30]"
              >
                Download .TXT
              </button>
            </div>
          )}
        </div>
      }
      previewSlot={
        tool.slug === "pdf-extract-text" && extractedText ? (
          <textarea
            readOnly
            value={extractedText}
            rows={12}
            className="w-full rounded-[16px] border border-[#2A2A2A]/12 bg-[#F6F0E4]/35 p-4 text-xs"
          />
        ) : files.length === 0 ? (
          <div className="flex h-36 items-center justify-center rounded-[18px] bg-[#F6F0E4]/45 text-sm text-[#2A2A2A]/55">
            Drop a PDF file to process locally.
          </div>
        ) : (
          <div className="flex items-center gap-3 rounded-[16px] bg-[#F6F0E4]/45 p-4">
            <FileText className="h-5 w-5" />
            <div>
              <p className="text-sm font-semibold">{files[0].name}</p>
              <p className="text-xs text-[#2A2A2A]/60">
                {formatBytes(files[0].size)}
              </p>
            </div>
          </div>
        )
      }
    />
  );
}
