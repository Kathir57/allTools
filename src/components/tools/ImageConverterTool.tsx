"use client";

import { useState } from "react";
import JSZip from "jszip";
import { RotateCw, Trash2 } from "lucide-react";
import type { ToolItem } from "@/lib/tools";
import { ToolShell } from "@/components/ToolShell";
import {
  canvasToBmpBlob,
  canvasToGifBlob,
  canvasToIcoBlob,
  downloadBlob,
  fileToDrawableImage,
  formatBytes,
  stripExtension,
} from "@/lib/file-helpers";

type OutputFormat = "png" | "jpeg" | "webp" | "bmp" | "gif" | "ico";
type ColorFilter = "none" | "grayscale" | "sepia" | "contrast";

const FORMATS: { id: OutputFormat; label: string }[] = [
  { id: "png", label: "PNG" },
  { id: "jpeg", label: "JPG" },
  { id: "webp", label: "WEBP" },
  { id: "bmp", label: "BMP" },
  { id: "gif", label: "GIF (1st)" },
  { id: "ico", label: "ICO" },
];

const DEDICATED_CONVERSION: Record<
  string,
  { format: OutputFormat; badge: string }
> = {
  "jpg-to-png": { format: "png", badge: "JPG → PNG" },
  "png-to-jpg": { format: "jpeg", badge: "PNG → JPG" },
  "webp-to-jpg": { format: "jpeg", badge: "WEBP → JPG" },
  "webp-to-png": { format: "png", badge: "WEBP → PNG" },
  "jpg-to-webp": { format: "webp", badge: "JPG / PNG → WEBP" },
  "favicon-generator": { format: "ico", badge: "IMAGE → ICO FAVICON" },
};

export function ImageConverterTool({ tool }: { tool: ToolItem }) {
  const dedicated = DEDICATED_CONVERSION[tool.slug];
  const [files, setFiles] = useState<File[]>([]);
  const [format, setFormat] = useState<OutputFormat>(
    () => dedicated?.format ?? "png"
  );
  const [quality, setQuality] = useState(90);
  const [maxDim, setMaxDim] = useState<number>(0); // 0 = original
  const [rotateDeg, setRotateDeg] = useState(0);
  const [filter, setFilter] = useState<ColorFilter>("none");
  const [bgFill, setBgFill] = useState("#FFFFFF");
  const [error, setError] = useState<string | null>(null);
  const [progress, setProgress] = useState(0);
  const [isProcessing, setIsProcessing] = useState(false);

  const convertOne = async (
    file: File
  ): Promise<{ blob: Blob; name: string }> => {
    const decoded = await fileToDrawableImage(file);
    try {
      let targetW = decoded.width;
      let targetH = decoded.height;
      if (maxDim > 0 && Math.max(targetW, targetH) > maxDim) {
        const ratio = maxDim / Math.max(targetW, targetH);
        targetW = Math.max(1, Math.round(targetW * ratio));
        targetH = Math.max(1, Math.round(targetH * ratio));
      }

      const swap = rotateDeg === 90 || rotateDeg === 270;
      const canvas = document.createElement("canvas");
      canvas.width = swap ? targetH : targetW;
      canvas.height = swap ? targetW : targetH;
      const ctx = canvas.getContext("2d");
      if (!ctx) throw new Error("Canvas unavailable.");

      if (format === "jpeg" || format === "bmp") {
        ctx.fillStyle = bgFill;
        ctx.fillRect(0, 0, canvas.width, canvas.height);
      }

      if (filter === "grayscale") ctx.filter = "grayscale(100%)";
      else if (filter === "sepia") ctx.filter = "sepia(100%)";
      else if (filter === "contrast") ctx.filter = "contrast(125%)";

      ctx.save();
      ctx.translate(canvas.width / 2, canvas.height / 2);
      ctx.rotate((rotateDeg * Math.PI) / 180);
      ctx.drawImage(
        decoded.image,
        -targetW / 2,
        -targetH / 2,
        targetW,
        targetH
      );
      ctx.restore();

      let blob: Blob;
      if (format === "bmp") {
        blob = await canvasToBmpBlob(canvas);
      } else if (format === "ico") {
        blob = await canvasToIcoBlob(canvas);
      } else if (format === "gif") {
        blob = await canvasToGifBlob(canvas);
      } else {
        const mime =
          format === "jpeg"
            ? "image/jpeg"
            : format === "webp"
              ? "image/webp"
              : "image/png";
        blob = await new Promise<Blob>((resolve, reject) => {
          canvas.toBlob(
            (b) => (b ? resolve(b) : reject(new Error("Encoding failed."))),
            mime,
            quality / 100
          );
        });
      }

      const ext = format === "jpeg" ? "jpg" : format;
      return { blob, name: `${stripExtension(file.name)}.${ext}` };
    } finally {
      decoded.revoke();
    }
  };

  const handleProcess = async () => {
    if (files.length === 0) return;
    setIsProcessing(true);
    setError(null);
    setProgress(5);

    try {
      if (files.length === 1) {
        const result = await convertOne(files[0]);
        setProgress(100);
        downloadBlob(result.blob, result.name);
      } else {
        const zip = new JSZip();
        for (let i = 0; i < files.length; i++) {
          const result = await convertOne(files[i]);
          zip.file(result.name, result.blob);
          setProgress(((i + 1) / files.length) * 90);
        }
        const zipBlob = await zip.generateAsync({ type: "blob" });
        setProgress(100);
        downloadBlob(zipBlob, `toolnest-converted-${format}.zip`);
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
      }}
      error={error}
      onError={setError}
      progress={progress}
      isProcessing={isProcessing}
      onProcess={handleProcess}
      processLabel={
        files.length > 1 ? "Convert & Download ZIP" : "Convert & Download"
      }
      optionsSlot={
        <div className="space-y-4">
          {dedicated ? (
            <div className="flex items-center justify-between rounded-2xl border border-[#39DA68]/50 bg-[#E6FAEC] px-4 py-3">
              <span className="text-xs font-semibold text-[#1D5C30]">
                Dedicated Conversion
              </span>
              <span className="rounded-full bg-[#39DA68] px-3 py-1 text-[11px] font-bold uppercase tracking-[0.06em] text-[#142619]">
                {dedicated.badge}
              </span>
            </div>
          ) : (
            <div>
              <p className="text-xs font-semibold uppercase tracking-[0.06em] text-[#2A2A2A]/70">
                Output Format
              </p>
              <div className="mt-2 grid grid-cols-3 gap-2">
                {FORMATS.map((f) => (
                  <button
                    key={f.id}
                    type="button"
                    onClick={() => setFormat(f.id)}
                    className={`h-10 rounded-full border text-xs font-semibold transition-colors ${
                      format === f.id
                        ? "border-[#39DA68] bg-[#E6FAEC] text-[#1D5C30]"
                        : "border-[#2A2A2A]/12 bg-[#FCFCFC] text-[#2A2A2A]/80 hover:bg-[#F6F0E4]"
                    }`}
                  >
                    {f.label}
                  </button>
                ))}
              </div>
            </div>
          )}

          {(format === "jpeg" || format === "webp") && (
            <div>
              <div className="flex items-center justify-between text-xs font-semibold text-[#2A2A2A]/75">
                <span>Output Quality</span>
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
          )}

          {(format === "jpeg" || format === "bmp") && (
            <div className="flex items-center justify-between rounded-[14px] bg-[#F6F0E4]/55 px-3.5 py-2.5">
              <span className="text-xs font-semibold text-[#2A2A2A]/75">
                Transparent Background Fill
              </span>
              <input
                type="color"
                value={bgFill}
                onChange={(e) => setBgFill(e.target.value)}
                className="h-7 w-10 cursor-pointer rounded border border-[#2A2A2A]/15"
              />
            </div>
          )}

          <div className="grid grid-cols-2 gap-2">
            <div>
              <label className="text-[11px] font-semibold uppercase tracking-[0.05em] text-[#2A2A2A]/65">
                Max Dimension
              </label>
              <select
                value={maxDim}
                onChange={(e) => setMaxDim(Number(e.target.value))}
                className="mt-1 h-9 w-full rounded-full border border-[#2A2A2A]/12 bg-[#F6F0E4]/55 px-3 text-xs font-semibold"
              >
                <option value={0}>Original Size</option>
                <option value={1920}>Max 1920px (HD)</option>
                <option value={1280}>Max 1280px</option>
                <option value={800}>Max 800px</option>
                <option value={512}>Max 512px (Icon)</option>
              </select>
            </div>
            <div>
              <label className="text-[11px] font-semibold uppercase tracking-[0.05em] text-[#2A2A2A]/65">
                Color Tone
              </label>
              <select
                value={filter}
                onChange={(e) => setFilter(e.target.value as ColorFilter)}
                className="mt-1 h-9 w-full rounded-full border border-[#2A2A2A]/12 bg-[#F6F0E4]/55 px-3 text-xs font-semibold"
              >
                <option value="none">Original</option>
                <option value="grayscale">Grayscale</option>
                <option value="sepia">Sepia</option>
                <option value="contrast">High Contrast</option>
              </select>
            </div>
          </div>

          <button
            type="button"
            onClick={() => setRotateDeg((d) => (d + 90) % 360)}
            className="inline-flex h-9 w-full items-center justify-center gap-1.5 rounded-full border border-[#2A2A2A]/12 text-xs font-semibold hover:bg-[#F6F0E4]"
          >
            <RotateCw className="h-3.5 w-3.5" />
            Rotate Output: {rotateDeg}°
          </button>
        </div>
      }
      previewSlot={
        files.length === 0 ? (
          <div className="flex h-40 items-center justify-center rounded-[18px] bg-[#F6F0E4]/45 text-sm text-[#2A2A2A]/55">
            Add one or more images (JPG, PNG, WEBP, HEIC, BMP, GIF, ICO) to convert.
          </div>
        ) : (
          <div className="grid grid-cols-1 gap-2.5 sm:grid-cols-2">
            {files.map((file, idx) => (
              <div
                key={`${file.name}-${idx}`}
                className="flex items-center justify-between rounded-[16px] border border-[#2A2A2A]/8 bg-[#F6F0E4]/40 px-3.5 py-2.5"
              >
                <div className="min-w-0">
                  <p className="truncate text-xs font-semibold text-[#2A2A2A]">
                    {file.name}
                  </p>
                  <p className="text-[11px] text-[#2A2A2A]/60">
                    {formatBytes(file.size)} → .{format === "jpeg" ? "jpg" : format}
                  </p>
                </div>
                <button
                  type="button"
                  onClick={() =>
                    setFiles((prev) => prev.filter((_, i) => i !== idx))
                  }
                  aria-label="Remove file"
                  className="ml-2 text-[#2A2A2A]/55 hover:text-red-600"
                >
                  <Trash2 className="h-3.5 w-3.5" />
                </button>
              </div>
            ))}
          </div>
        )
      }
    />
  );
}
