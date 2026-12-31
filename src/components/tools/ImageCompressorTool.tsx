"use client";

import { useState } from "react";
import JSZip from "jszip";
import {
  FlipHorizontal,
  FlipVertical,
  Grid,
  Image as ImageIcon,
  RotateCw,
  Trash2,
} from "lucide-react";
import type { ToolItem } from "@/lib/tools";
import { ToolShell } from "@/components/ToolShell";
import {
  downloadBlob,
  fileToDrawableImage,
  formatBytes,
  stripExtension,
} from "@/lib/file-helpers";

type CropRatio = "original" | "1:1" | "4:3" | "16:9" | "3:2";
type OutFormat = "jpeg" | "webp" | "png";
type CompressMode = "quality" | "target-kb";
type ResizeMode = "percent" | "exact";

export function ImageCompressorTool({ tool }: { tool: ToolItem }) {
  const isCompressPage = tool.slug === "image-compressor";
  const isResizePage = tool.slug === "image-resizer";
  const isCropPage = tool.slug === "image-cropper";
  const isRotatePage = tool.slug === "image-rotator";
  const isSlicePage = tool.slug === "image-grid-slicer";
  const showAll =
    !isCompressPage && !isResizePage && !isCropPage && !isRotatePage && !isSlicePage;

  const [files, setFiles] = useState<File[]>([]);
  const [compressMode, setCompressMode] = useState<CompressMode>(
    isCompressPage ? "target-kb" : "quality"
  );
  const [quality, setQuality] = useState(80);
  const [targetKb, setTargetKb] = useState(100);

  const [resizeMode, setResizeMode] = useState<ResizeMode>(
    isResizePage ? "exact" : "percent"
  );
  const [scalePct, setScalePct] = useState(100);
  const [exactW, setExactW] = useState(1080);
  const [exactH, setExactH] = useState(1080);

  const [rotateDeg, setRotateDeg] = useState(0);
  const [flipH, setFlipH] = useState(false);
  const [flipV, setFlipV] = useState(false);
  const [cropRatio, setCropRatio] = useState<CropRatio>(
    isCropPage ? "1:1" : "original"
  );
  const [format, setFormat] = useState<OutFormat>("jpeg");

  // Slicing / Grid Split
  const [sliceRows, setSliceRows] = useState(isSlicePage ? 2 : 1);
  const [sliceCols, setSliceCols] = useState(isSlicePage ? 2 : 1);

  const [error, setError] = useState<string | null>(null);
  const [progress, setProgress] = useState(0);
  const [isProcessing, setIsProcessing] = useState(false);
  const [lastSummary, setLastSummary] = useState<string | null>(null);

  const encodeWithQuality = (
    canvas: HTMLCanvasElement,
    mime: string,
    q: number
  ) =>
    new Promise<Blob>((resolve, reject) => {
      canvas.toBlob(
        (b) => (b ? resolve(b) : reject(new Error("Encoding failed."))),
        mime,
        q
      );
    });

  const encodeToTargetKb = async (
    canvas: HTMLCanvasElement,
    mime: string,
    kb: number
  ): Promise<Blob> => {
    const targetBytes = kb * 1024;
    let workingCanvas = canvas;
    let best = await encodeWithQuality(workingCanvas, mime, 0.75);

    for (let step = 0; step < 5; step++) {
      let low = 0.06;
      let high = 0.96;
      for (let i = 0; i < 6; i++) {
        const mid = (low + high) / 2;
        const attempt = await encodeWithQuality(workingCanvas, mime, mid);
        best = attempt;
        if (attempt.size > targetBytes) {
          high = mid;
        } else {
          low = mid;
        }
      }
      if (best.size <= targetBytes) break;
      const nextCanvas = document.createElement("canvas");
      nextCanvas.width = Math.max(16, Math.round(workingCanvas.width * 0.78));
      nextCanvas.height = Math.max(16, Math.round(workingCanvas.height * 0.78));
      const nctx = nextCanvas.getContext("2d");
      if (!nctx) break;
      nctx.drawImage(workingCanvas, 0, 0, nextCanvas.width, nextCanvas.height);
      workingCanvas = nextCanvas;
    }
    return best;
  };

  const renderTransformedCanvas = async (file: File) => {
    const decoded = await fileToDrawableImage(file);
    try {
      let srcW = decoded.width;
      let srcH = decoded.height;
      let sx = 0;
      let sy = 0;

      if (cropRatio !== "original") {
        const [rw, rh] = cropRatio.split(":").map(Number);
        const targetAspect = rw / rh;
        const currentAspect = srcW / srcH;
        if (currentAspect > targetAspect) {
          const newW = Math.round(srcH * targetAspect);
          sx = Math.round((srcW - newW) / 2);
          srcW = newW;
        } else {
          const newH = Math.round(srcW / targetAspect);
          sy = Math.round((srcH - newH) / 2);
          srcH = newH;
        }
      }

      const outW =
        resizeMode === "percent"
          ? Math.max(1, Math.round((srcW * scalePct) / 100))
          : Math.max(1, exactW);
      const outH =
        resizeMode === "percent"
          ? Math.max(1, Math.round((srcH * scalePct) / 100))
          : Math.max(1, exactH);

      const swap = rotateDeg === 90 || rotateDeg === 270;
      const canvas = document.createElement("canvas");
      canvas.width = swap ? outH : outW;
      canvas.height = swap ? outW : outH;

      const ctx = canvas.getContext("2d");
      if (!ctx) throw new Error("Canvas unavailable.");

      if (format === "jpeg") {
        ctx.fillStyle = "#FFFFFF";
        ctx.fillRect(0, 0, canvas.width, canvas.height);
      }

      ctx.save();
      ctx.translate(canvas.width / 2, canvas.height / 2);
      ctx.rotate((rotateDeg * Math.PI) / 180);
      ctx.scale(flipH ? -1 : 1, flipV ? -1 : 1);
      ctx.drawImage(
        decoded.image,
        sx,
        sy,
        srcW,
        srcH,
        -outW / 2,
        -outH / 2,
        outW,
        outH
      );
      ctx.restore();
      return canvas;
    } finally {
      decoded.revoke();
    }
  };

  const handleProcess = async () => {
    if (files.length === 0) return;
    setIsProcessing(true);
    setError(null);
    setProgress(10);
    setLastSummary(null);

    try {
      const mime =
        format === "jpeg"
          ? "image/jpeg"
          : format === "webp"
            ? "image/webp"
            : "image/png";
      const ext = format === "jpeg" ? "jpg" : format;
      const isSlicing = sliceRows > 1 || sliceCols > 1;
      const totalBefore = files.reduce((sum, f) => sum + f.size, 0);

      if (files.length === 1 && !isSlicing) {
        const canvas = await renderTransformedCanvas(files[0]);
        const blob =
          compressMode === "target-kb" && format !== "png"
            ? await encodeToTargetKb(canvas, mime, targetKb)
            : await encodeWithQuality(canvas, mime, quality / 100);

        setProgress(100);
        setLastSummary(
          `Reduced ${formatBytes(totalBefore)} → ${formatBytes(blob.size)}`
        );
        downloadBlob(blob, `${stripExtension(files[0].name)}-edited.${ext}`);
      } else {
        const zip = new JSZip();
        let totalAfter = 0;

        for (let i = 0; i < files.length; i++) {
          const canvas = await renderTransformedCanvas(files[i]);
          const base = stripExtension(files[i].name);

          if (isSlicing) {
            const tileW = Math.floor(canvas.width / sliceCols);
            const tileH = Math.floor(canvas.height / sliceRows);
            for (let r = 0; r < sliceRows; r++) {
              for (let c = 0; c < sliceCols; c++) {
                const tile = document.createElement("canvas");
                tile.width = tileW;
                tile.height = tileH;
                const tCtx = tile.getContext("2d");
                if (tCtx) {
                  tCtx.drawImage(
                    canvas,
                    c * tileW,
                    r * tileH,
                    tileW,
                    tileH,
                    0,
                    0,
                    tileW,
                    tileH
                  );
                }
                const blob =
                  compressMode === "target-kb" && format !== "png"
                    ? await encodeToTargetKb(tile, mime, targetKb)
                    : await encodeWithQuality(tile, mime, quality / 100);
                totalAfter += blob.size;
                zip.file(`${base}-r${r + 1}-c${c + 1}.${ext}`, blob);
              }
            }
          } else {
            const blob =
              compressMode === "target-kb" && format !== "png"
                ? await encodeToTargetKb(canvas, mime, targetKb)
                : await encodeWithQuality(canvas, mime, quality / 100);
            totalAfter += blob.size;
            zip.file(`${base}-edited.${ext}`, blob);
          }

          setProgress(10 + ((i + 1) / files.length) * 80);
        }

        const zipBlob = await zip.generateAsync({ type: "blob" });
        setProgress(100);
        setLastSummary(
          isSlicing
            ? `Sliced into ${files.length * sliceRows * sliceCols} tiles (${formatBytes(totalAfter)})`
            : `Batch: ${formatBytes(totalBefore)} → ${formatBytes(totalAfter)}`
        );
        downloadBlob(
          zipBlob,
          isSlicing ? "toolnest-sliced-images.zip" : "toolnest-compressed.zip"
        );
      }
    } catch (err) {
      setError(err instanceof Error ? err.message : "Processing failed.");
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
        setLastSummary(null);
      }}
      error={error}
      onError={setError}
      progress={progress}
      isProcessing={isProcessing}
      onProcess={handleProcess}
      processLabel={
        files.length > 1 || sliceRows > 1 || sliceCols > 1
          ? "Process & Download ZIP"
          : "Process & Download"
      }
      optionsSlot={
        <div className="space-y-4">
          {/* Format */}
          <div className="grid grid-cols-3 gap-1.5">
            {(["jpeg", "webp", "png"] as OutFormat[]).map((f) => (
              <button
                key={f}
                type="button"
                onClick={() => setFormat(f)}
                className={`h-9 rounded-full border text-xs font-semibold uppercase transition-colors ${
                  format === f
                    ? "border-[#39DA68] bg-[#E6FAEC] text-[#1D5C30]"
                    : "border-[#2A2A2A]/12 bg-[#FCFCFC]"
                }`}
              >
                {f === "jpeg" ? "JPG" : f}
              </button>
            ))}
          </div>

          {/* Modern Compression Card */}
          {(showAll || isCompressPage || isResizePage) && (
            <div className="space-y-2.5 rounded-[18px] bg-[#F6F0E4]/55 p-3.5">
              <div className="grid grid-cols-2 gap-1.5">
                <button
                  type="button"
                  onClick={() => setCompressMode("target-kb")}
                  className={`h-8 rounded-full border text-[11px] font-semibold ${
                    compressMode === "target-kb"
                      ? "border-[#39DA68] bg-[#E6FAEC] text-[#1D5C30]"
                      : "border-[#2A2A2A]/12 bg-white"
                  }`}
                >
                  Target Size (KB)
                </button>
                <button
                  type="button"
                  onClick={() => setCompressMode("quality")}
                  className={`h-8 rounded-full border text-[11px] font-semibold ${
                    compressMode === "quality"
                      ? "border-[#39DA68] bg-[#E6FAEC] text-[#1D5C30]"
                      : "border-[#2A2A2A]/12 bg-white"
                  }`}
                >
                  By Quality %
                </button>
              </div>

              {compressMode === "quality" ? (
                <div>
                  <div className="flex justify-between text-xs font-semibold text-[#2A2A2A]/75">
                    <span>Quality</span>
                    <span>{quality}%</span>
                  </div>
                  <input
                    type="range"
                    min={10}
                    max={100}
                    value={quality}
                    onChange={(e) => setQuality(Number(e.target.value))}
                    className="mt-1.5 w-full accent-[#39DA68]"
                  />
                </div>
              ) : (
                <div className="space-y-2">
                  <div className="flex flex-wrap gap-1.5">
                    {[20, 100, 150, 200, 300].map((kb) => (
                      <button
                        key={kb}
                        type="button"
                        onClick={() => setTargetKb(kb)}
                        className={`rounded-full border px-2.5 py-1 text-[11px] font-semibold ${
                          targetKb === kb
                            ? "border-[#39DA68] bg-[#E6FAEC] text-[#1D5C30]"
                            : "border-[#2A2A2A]/12 bg-white text-[#2A2A2A]/80"
                        }`}
                      >
                        {kb} KB
                      </button>
                    ))}
                  </div>
                  <div className="flex items-center justify-between gap-3">
                    <span className="text-xs font-semibold text-[#2A2A2A]/75">
                      Custom Max Size (KB)
                    </span>
                    <input
                      type="number"
                      min={10}
                      max={5000}
                      value={targetKb}
                      onChange={(e) => setTargetKb(Number(e.target.value))}
                      className="h-9 w-28 rounded-full border border-[#2A2A2A]/12 bg-white px-3 text-xs font-semibold"
                    />
                  </div>
                </div>
              )}
            </div>
          )}

          {/* Modern Resize Card */}
          {(showAll || isResizePage) && (
            <div className="space-y-2.5 rounded-[18px] bg-[#F6F0E4]/55 p-3.5">
              <div className="grid grid-cols-2 gap-1.5">
                <button
                  type="button"
                  onClick={() => setResizeMode("percent")}
                  className={`h-8 rounded-full border text-[11px] font-semibold ${
                    resizeMode === "percent"
                      ? "border-[#39DA68] bg-[#E6FAEC] text-[#1D5C30]"
                      : "border-[#2A2A2A]/12 bg-white"
                  }`}
                >
                  Scale %
                </button>
                <button
                  type="button"
                  onClick={() => setResizeMode("exact")}
                  className={`h-8 rounded-full border text-[11px] font-semibold ${
                    resizeMode === "exact"
                      ? "border-[#39DA68] bg-[#E6FAEC] text-[#1D5C30]"
                      : "border-[#2A2A2A]/12 bg-white"
                  }`}
                >
                  Exact Pixels
                </button>
              </div>

              {resizeMode === "percent" ? (
                <div>
                  <div className="flex justify-between text-xs font-semibold text-[#2A2A2A]/75">
                    <span>Scale</span>
                    <span>{scalePct}%</span>
                  </div>
                  <input
                    type="range"
                    min={10}
                    max={100}
                    step={5}
                    value={scalePct}
                    onChange={(e) => setScalePct(Number(e.target.value))}
                    className="mt-1.5 w-full accent-[#39DA68]"
                  />
                </div>
              ) : (
                <div className="grid grid-cols-2 gap-2">
                  <div>
                    <span className="text-[10px] text-[#2A2A2A]/60">Width (px)</span>
                    <input
                      type="number"
                      min={16}
                      max={8000}
                      value={exactW}
                      onChange={(e) => setExactW(Number(e.target.value))}
                      className="mt-0.5 h-8 w-full rounded-full border border-[#2A2A2A]/12 bg-white px-3 text-xs font-semibold"
                    />
                  </div>
                  <div>
                    <span className="text-[10px] text-[#2A2A2A]/60">Height (px)</span>
                    <input
                      type="number"
                      min={16}
                      max={8000}
                      value={exactH}
                      onChange={(e) => setExactH(Number(e.target.value))}
                      className="mt-0.5 h-8 w-full rounded-full border border-[#2A2A2A]/12 bg-white px-3 text-xs font-semibold"
                    />
                  </div>
                </div>
              )}
            </div>
          )}

          {/* Image Slicing / Grid Split */}
          {(showAll || isSlicePage) && (
            <div className="space-y-2 rounded-[18px] bg-[#F6F0E4]/55 p-3.5">
              <div className="flex items-center gap-1.5 text-xs font-semibold text-[#2A2A2A]/80">
                <Grid className="h-3.5 w-3.5 text-[#1D5C30]" />
                <span>Image Slicing (Split Grid)</span>
              </div>
              <div className="flex flex-wrap gap-1.5">
                {[
                  { label: "None", r: 1, c: 1 },
                  { label: "2×2", r: 2, c: 2 },
                  { label: "3×3", r: 3, c: 3 },
                  { label: "1×3", r: 1, c: 3 },
                  { label: "3×1", r: 3, c: 1 },
                ].map((preset) => {
                  const active = sliceRows === preset.r && sliceCols === preset.c;
                  return (
                    <button
                      key={preset.label}
                      type="button"
                      onClick={() => {
                        setSliceRows(preset.r);
                        setSliceCols(preset.c);
                      }}
                      className={`rounded-full border px-3 py-1 text-[11px] font-semibold ${
                        active
                          ? "border-[#39DA68] bg-[#E6FAEC] text-[#1D5C30]"
                          : "border-[#2A2A2A]/12 bg-white"
                      }`}
                    >
                      {preset.label}
                    </button>
                  );
                })}
              </div>
            </div>
          )}

          {/* Crop & Rotate */}
          {(showAll || isCropPage || isRotatePage) && (
            <div className="flex flex-wrap items-center gap-1.5">
              {(showAll || isCropPage) &&
                (["original", "1:1", "4:3", "16:9"] as CropRatio[]).map((ratio) => (
                  <button
                    key={ratio}
                    type="button"
                    onClick={() => setCropRatio(ratio)}
                    className={`rounded-full border px-2.5 py-1 text-[11px] font-semibold ${
                      cropRatio === ratio
                        ? "border-[#39DA68] bg-[#E6FAEC] text-[#1D5C30]"
                        : "border-[#2A2A2A]/12"
                    }`}
                  >
                    {ratio}
                  </button>
                ))}
              {(showAll || isRotatePage) && (
                <>
                  <button
                    type="button"
                    onClick={() => setRotateDeg((d) => (d + 90) % 360)}
                    className="inline-flex items-center gap-1 rounded-full border border-[#2A2A2A]/12 px-2.5 py-1 text-[11px] font-semibold"
                  >
                    <RotateCw className="h-3 w-3" />
                    {rotateDeg}°
                  </button>
                  <button
                    type="button"
                    onClick={() => setFlipH((v) => !v)}
                    className={`inline-flex items-center gap-1 rounded-full border px-2.5 py-1 text-[11px] font-semibold ${
                      flipH ? "border-[#39DA68] bg-[#E6FAEC]" : "border-[#2A2A2A]/12"
                    }`}
                  >
                    <FlipHorizontal className="h-3 w-3" />H
                  </button>
                  <button
                    type="button"
                    onClick={() => setFlipV((v) => !v)}
                    className={`inline-flex items-center gap-1 rounded-full border px-2.5 py-1 text-[11px] font-semibold ${
                      flipV ? "border-[#39DA68] bg-[#E6FAEC]" : "border-[#2A2A2A]/12"
                    }`}
                  >
                    <FlipVertical className="h-3 w-3" />V
                  </button>
                </>
              )}
            </div>
          )}

          {lastSummary && (
            <div className="rounded-[14px] bg-[#E6FAEC] px-3.5 py-2.5 text-xs font-semibold text-[#1D5C30]">
              {lastSummary}
            </div>
          )}
        </div>
      }
      previewSlot={
        files.length === 0 ? (
          <div className="flex h-40 items-center justify-center rounded-[18px] bg-[#F6F0E4]/45 text-sm text-[#2A2A2A]/55">
            Drop images to compress, resize, slice into grids, or batch-ZIP.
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
                    <ImageIcon className="h-4 w-4" />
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
                  onClick={() =>
                    setFiles((prev) => prev.filter((_, i) => i !== idx))
                  }
                  className="ml-3 text-[#2A2A2A]/55 hover:text-red-600"
                >
                  <Trash2 className="h-4 w-4" />
                </button>
              </li>
            ))}
          </ul>
        )
      }
    />
  );
}
