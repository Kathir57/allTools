"use client";

import { useState } from "react";
import { PDFDocument } from "pdf-lib";
import JSZip from "jszip";
import { FileText } from "lucide-react";
import type { ToolItem } from "@/lib/tools";
import { ToolShell } from "@/components/ToolShell";
import {
  downloadBlob,
  fileToDrawableImage,
  formatBytes,
  loadPdfJs,
  stripExtension,
} from "@/lib/file-helpers";

type Mode = "img-to-pdf" | "pdf-to-img" | "compress-pdf";

export function PdfImageConvertTool({ tool }: { tool: ToolItem }) {
  const [files, setFiles] = useState<File[]>([]);
  const [mode, setMode] = useState<Mode>("img-to-pdf");
  const [imgFormat, setImgFormat] = useState<"png" | "jpeg">("jpeg");
  const [quality, setQuality] = useState(75);
  const [scale, setScale] = useState(1.5);
  const [error, setError] = useState<string | null>(null);
  const [progress, setProgress] = useState(0);
  const [isProcessing, setIsProcessing] = useState(false);
  const [summary, setSummary] = useState<string | null>(null);

  const handleProcess = async () => {
    if (files.length === 0) return;
    setIsProcessing(true);
    setError(null);
    setProgress(5);
    setSummary(null);

    try {
      if (mode === "img-to-pdf") {
        const pdfDoc = await PDFDocument.create();
        for (let i = 0; i < files.length; i++) {
          const decoded = await fileToDrawableImage(files[i]);
          try {
            const canvas = document.createElement("canvas");
            canvas.width = decoded.width;
            canvas.height = decoded.height;
            const ctx = canvas.getContext("2d");
            if (!ctx) throw new Error("Canvas unavailable.");
            ctx.fillStyle = "#FFFFFF";
            ctx.fillRect(0, 0, canvas.width, canvas.height);
            ctx.drawImage(decoded.image, 0, 0);

            const jpgBlob = await new Promise<Blob>((resolve, reject) => {
              canvas.toBlob(
                (b) => (b ? resolve(b) : reject(new Error("Image encode failed."))),
                "image/jpeg",
                0.92
              );
            });
            const embedded = await pdfDoc.embedJpg(await jpgBlob.arrayBuffer());
            const page = pdfDoc.addPage([decoded.width * 0.75, decoded.height * 0.75]);
            page.drawImage(embedded, {
              x: 0,
              y: 0,
              width: page.getWidth(),
              height: page.getHeight(),
            });
          } finally {
            decoded.revoke();
          }
          setProgress(10 + ((i + 1) / files.length) * 80);
        }
        const pdfBytes = await pdfDoc.save();
        setProgress(100);
        downloadBlob(
          new Blob([pdfBytes as unknown as BlobPart], { type: "application/pdf" }),
          "toolnest-images.pdf"
        );
      } else if (mode === "pdf-to-img") {
        const pdfjs = await loadPdfJs();
        const file = files[0];
        const doc = await pdfjs.getDocument({ data: await file.arrayBuffer() }).promise;
        const zip = new JSZip();

        for (let p = 1; p <= doc.numPages; p++) {
          const page = await doc.getPage(p);
          const viewport = page.getViewport({ scale });
          const canvas = document.createElement("canvas");
          canvas.width = viewport.width;
          canvas.height = viewport.height;
          const ctx = canvas.getContext("2d");
          if (!ctx) throw new Error("Canvas unavailable.");
          await page.render({ canvasContext: ctx, viewport, canvas }).promise;

          const blob = await new Promise<Blob>((resolve, reject) => {
            canvas.toBlob(
              (b) => (b ? resolve(b) : reject(new Error("Page encode failed."))),
              imgFormat === "png" ? "image/png" : "image/jpeg",
              0.92
            );
          });
          const ext = imgFormat === "png" ? "png" : "jpg";
          if (doc.numPages === 1) {
            setProgress(100);
            downloadBlob(blob, `${stripExtension(file.name)}-page-1.${ext}`);
            return;
          }
          zip.file(
            `${stripExtension(file.name)}-page-${String(p).padStart(3, "0")}.${ext}`,
            blob
          );
          setProgress(10 + (p / doc.numPages) * 80);
        }

        const zipBlob = await zip.generateAsync({ type: "blob" });
        setProgress(100);
        downloadBlob(zipBlob, `${stripExtension(file.name)}-pages.zip`);
      } else {
        // Compress PDF by rasterizing at controlled quality & scale
        const pdfjs = await loadPdfJs();
        const file = files[0];
        const srcDoc = await pdfjs.getDocument({ data: await file.arrayBuffer() }).promise;
        const outDoc = await PDFDocument.create();

        for (let p = 1; p <= srcDoc.numPages; p++) {
          const page = await srcDoc.getPage(p);
          const origVp = page.getViewport({ scale: 1 });
          const renderVp = page.getViewport({ scale });
          const canvas = document.createElement("canvas");
          canvas.width = renderVp.width;
          canvas.height = renderVp.height;
          const ctx = canvas.getContext("2d");
          if (!ctx) throw new Error("Canvas unavailable.");
          ctx.fillStyle = "#FFFFFF";
          ctx.fillRect(0, 0, canvas.width, canvas.height);
          await page.render({ canvasContext: ctx, viewport: renderVp, canvas }).promise;

          const jpgBlob = await new Promise<Blob>((resolve, reject) => {
            canvas.toBlob(
              (b) => (b ? resolve(b) : reject(new Error("Compress encode failed."))),
              "image/jpeg",
              quality / 100
            );
          });
          const embedded = await outDoc.embedJpg(await jpgBlob.arrayBuffer());
          const outPage = outDoc.addPage([origVp.width, origVp.height]);
          outPage.drawImage(embedded, {
            x: 0,
            y: 0,
            width: origVp.width,
            height: origVp.height,
          });
          setProgress(10 + (p / srcDoc.numPages) * 85);
        }

        const outBytes = await outDoc.save();
        setProgress(100);
        setSummary(
          `Compressed ${formatBytes(file.size)} → ${formatBytes(outBytes.byteLength)}`
        );
        downloadBlob(
          new Blob([outBytes as unknown as BlobPart], { type: "application/pdf" }),
          `${stripExtension(file.name)}-compressed.pdf`
        );
      }
    } catch (err) {
      setError(err instanceof Error ? err.message : "Conversion failed.");
    } finally {
      setIsProcessing(false);
    }
  };

  return (
    <ToolShell
      tool={tool}
      files={files}
      onAddFiles={(next) => {
        setFiles((prev) => [...prev, ...next]);
        setProgress(0);
      }}
      onClear={() => {
        setFiles([]);
        setError(null);
        setProgress(0);
        setSummary(null);
      }}
      error={error}
      onError={setError}
      progress={progress}
      isProcessing={isProcessing}
      onProcess={handleProcess}
      processLabel={
        mode === "img-to-pdf"
          ? "Create PDF"
          : mode === "pdf-to-img"
            ? "Export Pages as Images"
            : "Compress PDF"
      }
      optionsSlot={
        <div className="space-y-4">
          <div>
            <p className="text-xs font-semibold uppercase tracking-[0.06em] text-[#2A2A2A]/70">
              Mode
            </p>
            <div className="mt-2 grid grid-cols-3 gap-1.5">
              {(
                [
                  { id: "img-to-pdf", label: "Image → PDF" },
                  { id: "pdf-to-img", label: "PDF → Image" },
                  { id: "compress-pdf", label: "Compress PDF" },
                ] as { id: Mode; label: string }[]
              ).map((m) => (
                <button
                  key={m.id}
                  type="button"
                  onClick={() => setMode(m.id)}
                  className={`h-9 rounded-full border text-[11px] font-semibold ${
                    mode === m.id
                      ? "border-[#39DA68] bg-[#E6FAEC] text-[#1D5C30]"
                      : "border-[#2A2A2A]/12"
                  }`}
                >
                  {m.label}
                </button>
              ))}
            </div>
          </div>

          {mode === "pdf-to-img" && (
            <>
              <div className="grid grid-cols-2 gap-2">
                {(["jpeg", "png"] as const).map((fmt) => (
                  <button
                    key={fmt}
                    type="button"
                    onClick={() => setImgFormat(fmt)}
                    className={`h-9 rounded-full border text-xs font-semibold uppercase ${
                      imgFormat === fmt
                        ? "border-[#39DA68] bg-[#E6FAEC] text-[#1D5C30]"
                        : "border-[#2A2A2A]/12"
                    }`}
                  >
                    {fmt === "jpeg" ? "JPG" : "PNG"}
                  </button>
                ))}
              </div>
              <div>
                <div className="flex justify-between text-xs font-semibold text-[#2A2A2A]/75">
                  <span>Render Scale</span>
                  <span>{scale}x</span>
                </div>
                <input
                  type="range"
                  min={1}
                  max={3}
                  step={0.5}
                  value={scale}
                  onChange={(e) => setScale(Number(e.target.value))}
                  className="mt-2 w-full accent-[#39DA68]"
                />
              </div>
            </>
          )}

          {mode === "compress-pdf" && (
            <div>
              <div className="flex justify-between text-xs font-semibold text-[#2A2A2A]/75">
                <span>Compression Quality</span>
                <span>{quality}%</span>
              </div>
              <input
                type="range"
                min={30}
                max={95}
                value={quality}
                onChange={(e) => setQuality(Number(e.target.value))}
                className="mt-2 w-full accent-[#39DA68]"
              />
            </div>
          )}

          {summary && (
            <div className="rounded-[14px] bg-[#E6FAEC] px-3.5 py-2.5 text-xs font-semibold text-[#1D5C30]">
              {summary}
            </div>
          )}
        </div>
      }
      previewSlot={
        files.length === 0 ? (
          <div className="flex h-36 items-center justify-center rounded-[18px] bg-[#F6F0E4]/45 text-sm text-[#2A2A2A]/55">
            Drop images (for Image → PDF) or a PDF (for PDF → Image / Compress).
          </div>
        ) : (
          <ul className="space-y-2.5">
            {files.map((file, idx) => (
              <li
                key={`${file.name}-${idx}`}
                className="flex items-center justify-between rounded-[16px] border border-[#2A2A2A]/8 bg-[#F6F0E4]/40 px-4 py-3"
              >
                <div className="flex min-w-0 items-center gap-3">
                  <span className="flex h-9 w-9 shrink-0 items-center justify-center rounded-full border border-[#2A2A2A]/10 bg-[#FCFCFC]">
                    <FileText className="h-4 w-4" />
                  </span>
                  <div className="min-w-0">
                    <p className="truncate text-sm font-semibold text-[#2A2A2A]">
                      {file.name}
                    </p>
                    <p className="text-xs text-[#2A2A2A]/60">
                      {formatBytes(file.size)}
                    </p>
                  </div>
                </div>
                <button
                  type="button"
                  onClick={() => setFiles((prev) => prev.filter((_, i) => i !== idx))}
                  className="ml-3 text-xs font-semibold text-[#2A2A2A]/60 hover:text-[#2A2A2A]"
                >
                  Remove
                </button>
              </li>
            ))}
          </ul>
        )
      }
    />
  );
}
