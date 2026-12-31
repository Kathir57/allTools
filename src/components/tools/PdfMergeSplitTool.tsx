"use client";

import { useState } from "react";
import { PDFDocument, degrees } from "pdf-lib";
import JSZip from "jszip";
import { ArrowLeft, ArrowRight, RotateCw, Trash2 } from "lucide-react";
import type { ToolItem } from "@/lib/tools";
import { ToolShell } from "@/components/ToolShell";
import { downloadBlob, loadPdfJs } from "@/lib/file-helpers";

interface PageEntry {
  id: string;
  fileIndex: number;
  pageIndex: number;
  fileName: string;
  rotation: number;
  thumbUrl: string;
}

export function PdfMergeSplitTool({ tool }: { tool: ToolItem }) {
  const [files, setFiles] = useState<File[]>([]);
  const [pages, setPages] = useState<PageEntry[]>([]);
  const [mode, setMode] = useState<"merge" | "split-each">("merge");
  const [error, setError] = useState<string | null>(null);
  const [progress, setProgress] = useState(0);
  const [isProcessing, setIsProcessing] = useState(false);
  const [isLoadingThumbs, setIsLoadingThumbs] = useState(false);

  const handleAddFiles = async (next: File[]) => {
    const startFileIdx = files.length;
    setFiles((prev) => [...prev, ...next]);
    setProgress(0);
    setIsLoadingThumbs(true);

    try {
      const pdfjs = await loadPdfJs();
      const addedEntries: PageEntry[] = [];

      for (let fIdx = 0; fIdx < next.length; fIdx++) {
        const file = next[fIdx];
        const bytes = await file.arrayBuffer();
        const doc = await pdfjs.getDocument({ data: bytes }).promise;

        for (let p = 1; p <= doc.numPages; p++) {
          const page = await doc.getPage(p);
          const viewport = page.getViewport({ scale: 0.35 });
          const canvas = document.createElement("canvas");
          canvas.width = viewport.width;
          canvas.height = viewport.height;
          const ctx = canvas.getContext("2d");
          if (ctx) {
            await page.render({ canvasContext: ctx, viewport, canvas }).promise;
          }
          addedEntries.push({
            id: `${startFileIdx + fIdx}-${p}-${Math.random().toString(36).slice(2, 7)}`,
            fileIndex: startFileIdx + fIdx,
            pageIndex: p - 1,
            fileName: file.name,
            rotation: 0,
            thumbUrl: canvas.toDataURL("image/jpeg", 0.75),
          });
        }
      }

      setPages((prev) => [...prev, ...addedEntries]);
    } catch (err) {
      setError(
        err instanceof Error
          ? err.message
          : "Could not read PDF pages. Ensure the PDF is not password-locked."
      );
    } finally {
      setIsLoadingThumbs(false);
    }
  };

  const movePage = (idx: number, dir: -1 | 1) => {
    const target = idx + dir;
    if (target < 0 || target >= pages.length) return;
    setPages((prev) => {
      const copy = [...prev];
      const [item] = copy.splice(idx, 1);
      copy.splice(target, 0, item);
      return copy;
    });
  };

  const rotatePage = (idx: number) => {
    setPages((prev) =>
      prev.map((p, i) =>
        i === idx ? { ...p, rotation: (p.rotation + 90) % 360 } : p
      )
    );
  };

  const deletePage = (idx: number) => {
    setPages((prev) => prev.filter((_, i) => i !== idx));
  };

  const handleProcess = async () => {
    if (pages.length === 0) return;
    setIsProcessing(true);
    setError(null);
    setProgress(10);

    try {
      const loadedDocs = await Promise.all(
        files.map(async (f) => PDFDocument.load(await f.arrayBuffer()))
      );

      if (mode === "merge") {
        const outDoc = await PDFDocument.create();
        for (let i = 0; i < pages.length; i++) {
          const entry = pages[i];
          const srcDoc = loadedDocs[entry.fileIndex];
          const [copied] = await outDoc.copyPages(srcDoc, [entry.pageIndex]);
          if (entry.rotation !== 0) {
            const existing = copied.getRotation().angle;
            copied.setRotation(degrees((existing + entry.rotation) % 360));
          }
          outDoc.addPage(copied);
          setProgress(15 + ((i + 1) / pages.length) * 80);
        }
        const bytes = await outDoc.save();
        setProgress(100);
        downloadBlob(
          new Blob([bytes as unknown as BlobPart], { type: "application/pdf" }),
          "toolnest-merged.pdf"
        );
      } else {
        const zip = new JSZip();
        for (let i = 0; i < pages.length; i++) {
          const entry = pages[i];
          const single = await PDFDocument.create();
          const [copied] = await single.copyPages(loadedDocs[entry.fileIndex], [
            entry.pageIndex,
          ]);
          if (entry.rotation !== 0) {
            const existing = copied.getRotation().angle;
            copied.setRotation(degrees((existing + entry.rotation) % 360));
          }
          single.addPage(copied);
          const bytes = await single.save();
          zip.file(`page-${String(i + 1).padStart(3, "0")}.pdf`, bytes);
          setProgress(15 + ((i + 1) / pages.length) * 75);
        }
        const zipBlob = await zip.generateAsync({ type: "blob" });
        setProgress(100);
        downloadBlob(zipBlob, "toolnest-split-pages.zip");
      }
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
      onAddFiles={handleAddFiles}
      onClear={() => {
        setFiles([]);
        setPages([]);
        setError(null);
        setProgress(0);
      }}
      error={error}
      onError={setError}
      progress={progress}
      isProcessing={isProcessing}
      canProcess={pages.length > 0 && !isLoadingThumbs}
      onProcess={handleProcess}
      processLabel={
        mode === "merge"
          ? `Export Merged PDF (${pages.length} pages)`
          : `Split into ${pages.length} PDFs (ZIP)`
      }
      optionsSlot={
        <div className="space-y-4">
          <div>
            <p className="text-xs font-semibold uppercase tracking-[0.06em] text-[#2A2A2A]/70">
              Output Mode
            </p>
            <div className="mt-2 grid grid-cols-2 gap-2">
              <button
                type="button"
                onClick={() => setMode("merge")}
                className={`h-10 rounded-full border text-xs font-semibold ${
                  mode === "merge"
                    ? "border-[#39DA68] bg-[#E6FAEC] text-[#1D5C30]"
                    : "border-[#2A2A2A]/12"
                }`}
              >
                Merge / Reorder
              </button>
              <button
                type="button"
                onClick={() => setMode("split-each")}
                className={`h-10 rounded-full border text-xs font-semibold ${
                  mode === "split-each"
                    ? "border-[#39DA68] bg-[#E6FAEC] text-[#1D5C30]"
                    : "border-[#2A2A2A]/12"
                }`}
              >
                Split Every Page
              </button>
            </div>
          </div>

          <p className="rounded-[14px] bg-[#F6F0E4]/65 p-3 text-xs leading-relaxed text-[#2A2A2A]/75">
            Use the page cards on the left to reorder, rotate, or remove pages
            before exporting.
          </p>
        </div>
      }
      previewSlot={
        isLoadingThumbs ? (
          <div className="flex h-40 items-center justify-center rounded-[18px] bg-[#F6F0E4]/45 text-sm text-[#2A2A2A]/65">
            Rendering PDF page thumbnails...
          </div>
        ) : pages.length === 0 ? (
          <div className="flex h-40 items-center justify-center rounded-[18px] bg-[#F6F0E4]/45 text-sm text-[#2A2A2A]/55">
            Drop one or more PDFs to view, reorder, rotate, or extract pages.
          </div>
        ) : (
          <div className="grid grid-cols-2 gap-3 sm:grid-cols-3">
            {pages.map((p, idx) => (
              <div
                key={p.id}
                className="flex flex-col justify-between rounded-[16px] border border-[#2A2A2A]/10 bg-[#F6F0E4]/35 p-2.5"
              >
                <div className="flex h-36 items-center justify-center overflow-hidden rounded-lg bg-white">
                  {/* eslint-disable-next-line @next/next/no-img-element */}
                  <img
                    src={p.thumbUrl}
                    alt={`Page ${idx + 1}`}
                    className="max-h-36 w-auto object-contain transition-transform"
                    style={{ transform: `rotate(${p.rotation}deg)` }}
                  />
                </div>
                <p className="mt-2 truncate text-center text-[11px] font-semibold text-[#2A2A2A]">
                  #{idx + 1} · p.{p.pageIndex + 1}
                </p>
                <div className="mt-2 flex items-center justify-center gap-1">
                  <button
                    type="button"
                    onClick={() => movePage(idx, -1)}
                    disabled={idx === 0}
                    title="Move left"
                    className="flex h-7 w-7 items-center justify-center rounded-full border border-[#2A2A2A]/12 bg-white disabled:opacity-35"
                  >
                    <ArrowLeft className="h-3 w-3" />
                  </button>
                  <button
                    type="button"
                    onClick={() => rotatePage(idx)}
                    title="Rotate 90°"
                    className="flex h-7 w-7 items-center justify-center rounded-full border border-[#2A2A2A]/12 bg-white"
                  >
                    <RotateCw className="h-3 w-3" />
                  </button>
                  <button
                    type="button"
                    onClick={() => deletePage(idx)}
                    title="Delete page"
                    className="flex h-7 w-7 items-center justify-center rounded-full border border-[#2A2A2A]/12 bg-white text-red-600"
                  >
                    <Trash2 className="h-3 w-3" />
                  </button>
                  <button
                    type="button"
                    onClick={() => movePage(idx, 1)}
                    disabled={idx === pages.length - 1}
                    title="Move right"
                    className="flex h-7 w-7 items-center justify-center rounded-full border border-[#2A2A2A]/12 bg-white disabled:opacity-35"
                  >
                    <ArrowRight className="h-3 w-3" />
                  </button>
                </div>
              </div>
            ))}
          </div>
        )
      }
    />
  );
}
