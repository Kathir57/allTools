"use client";

import { useState } from "react";
import JSZip from "jszip";
import { Check, Copy, Image as ImageIcon } from "lucide-react";
import type { ToolItem } from "@/lib/tools";
import { ToolShell } from "@/components/ToolShell";
import {
  canvasToIcoBlob,
  downloadBlob,
  fileToDrawableImage,
  formatBytes,
  stripExtension,
} from "@/lib/file-helpers";

export function ExtraImageTools({ tool }: { tool: ToolItem }) {
  const [files, setFiles] = useState<File[]>([]);
  const [outFmt, setOutFmt] = useState<"jpeg" | "png" | "webp">("jpeg");
  const [svgScale, setSvgScale] = useState(2);
  const [wmText, setWmText] = useState("© ToolNest");
  const [wmOpacity, setWmOpacity] = useState(45);
  const [collageGrid, setCollageGrid] = useState<"2x1" | "2x2" | "3x3">("2x2");
  const [brightness, setBrightness] = useState(100);
  const [contrast, setContrast] = useState(100);
  const [saturate, setSaturate] = useState(100);
  const [blurPx, setBlurPx] = useState(8);
  const [pixelSize, setPixelSize] = useState(16);
  const [base64Str, setBase64Str] = useState("");
  const [palette, setPalette] = useState<string[]>([]);
  const [copied, setCopied] = useState(false);

  const [error, setError] = useState<string | null>(null);
  const [progress, setProgress] = useState(0);
  const [isProcessing, setIsProcessing] = useState(false);

  const handleAddFiles = async (next: File[]) => {
    setFiles((prev) => [...prev, ...next]);
    setProgress(0);
    if (tool.slug === "image-to-base64" && next[0]) {
      const reader = new FileReader();
      reader.onload = () => {
        if (typeof reader.result === "string") setBase64Str(reader.result);
      };
      reader.readAsDataURL(next[0]);
    }
    if (tool.slug === "image-color-picker" && next[0]) {
      try {
        const decoded = await fileToDrawableImage(next[0]);
        const c = document.createElement("canvas");
        c.width = 40;
        c.height = 40;
        const ctx = c.getContext("2d");
        if (ctx) {
          ctx.drawImage(decoded.image, 0, 0, 40, 40);
          const data = ctx.getImageData(0, 0, 40, 40).data;
          const counts = new Map<string, number>();
          for (let i = 0; i < data.length; i += 4) {
            const r = Math.round(data[i] / 24) * 24;
            const g = Math.round(data[i + 1] / 24) * 24;
            const b = Math.round(data[i + 2] / 24) * 24;
            const hex =
              "#" +
              [r, g, b]
                .map((v) => Math.min(255, v).toString(16).padStart(2, "0"))
                .join("")
                .toUpperCase();
            counts.set(hex, (counts.get(hex) ?? 0) + 1);
          }
          const top = Array.from(counts.entries())
            .sort((a, b) => b[1] - a[1])
            .slice(0, 8)
            .map(([hex]) => hex);
          setPalette(top);
        }
        decoded.revoke();
      } catch {
        // ignore
      }
    }
  };

  const handleProcess = async () => {
    if (files.length === 0 && tool.slug !== "image-to-base64") return;
    setIsProcessing(true);
    setError(null);
    setProgress(15);

    try {
      if (tool.slug === "image-to-base64") {
        if (!base64Str.trim()) throw new Error("No Base64 data available.");
        const res = await fetch(base64Str);
        const blob = await res.blob();
        setProgress(100);
        downloadBlob(blob, "toolnest-decoded-image.png");
        return;
      }

      if (tool.slug === "favicon-generator") {
        const decoded = await fileToDrawableImage(files[0]);
        try {
          const zip = new JSZip();
          const sizes = [16, 32, 48, 180, 512];
          for (const sz of sizes) {
            const c = document.createElement("canvas");
            c.width = sz;
            c.height = sz;
            const ctx = c.getContext("2d");
            if (ctx) ctx.drawImage(decoded.image, 0, 0, sz, sz);
            const png = await new Promise<Blob>((resolve, reject) =>
              c.toBlob((b) => (b ? resolve(b) : reject()), "image/png")
            );
            zip.file(`favicon-${sz}x${sz}.png`, png);
            if (sz === 48) {
              zip.file("favicon.ico", await canvasToIcoBlob(c));
            }
          }
          const zipBlob = await zip.generateAsync({ type: "blob" });
          setProgress(100);
          downloadBlob(zipBlob, "toolnest-favicons.zip");
        } finally {
          decoded.revoke();
        }
        return;
      }

      if (tool.slug === "image-collage") {
        const [cols, rows] =
          collageGrid === "2x1"
            ? [2, 1]
            : collageGrid === "2x2"
              ? [2, 2]
              : [3, 3];
        const cell = 600;
        const gap = 16;
        const c = document.createElement("canvas");
        c.width = cols * cell + (cols + 1) * gap;
        c.height = rows * cell + (rows + 1) * gap;
        const ctx = c.getContext("2d");
        if (!ctx) throw new Error("Canvas unavailable.");
        ctx.fillStyle = "#FFFFFF";
        ctx.fillRect(0, 0, c.width, c.height);

        for (let i = 0; i < cols * rows; i++) {
          const f = files[i % files.length];
          const decoded = await fileToDrawableImage(f);
          const col = i % cols;
          const row = Math.floor(i / cols);
          const x = gap + col * (cell + gap);
          const y = gap + row * (cell + gap);
          const scale = Math.max(cell / decoded.width, cell / decoded.height);
          const dw = decoded.width * scale;
          const dh = decoded.height * scale;
          ctx.save();
          ctx.beginPath();
          ctx.rect(x, y, cell, cell);
          ctx.clip();
          ctx.drawImage(
            decoded.image,
            x + (cell - dw) / 2,
            y + (cell - dh) / 2,
            dw,
            dh
          );
          ctx.restore();
          decoded.revoke();
        }
        const blob = await new Promise<Blob>((resolve, reject) =>
          c.toBlob((b) => (b ? resolve(b) : reject()), "image/jpeg", 0.92)
        );
        setProgress(100);
        downloadBlob(blob, `toolnest-collage-${collageGrid}.jpg`);
        return;
      }

      // Single or batch per-file image transforms
      const processOne = async (f: File) => {
        const decoded = await fileToDrawableImage(f);
        try {
          const scale = tool.slug === "svg-to-png" ? svgScale : 1;
          const c = document.createElement("canvas");
          c.width = Math.max(1, Math.round(decoded.width * scale));
          c.height = Math.max(1, Math.round(decoded.height * scale));
          const ctx = c.getContext("2d");
          if (!ctx) throw new Error("Canvas unavailable.");

          if (tool.slug === "image-filters") {
            ctx.filter = `brightness(${brightness}%) contrast(${contrast}%) saturate(${saturate}%)`;
          } else if (tool.slug === "image-blur-pixelate") {
            ctx.filter = `blur(${blurPx}px)`;
          }

          if (
            tool.slug === "heic-to-jpg" ||
            (tool.slug === "svg-to-png" && outFmt === "jpeg")
          ) {
            ctx.fillStyle = "#FFFFFF";
            ctx.fillRect(0, 0, c.width, c.height);
          }

          if (tool.slug === "image-blur-pixelate" && pixelSize > 1) {
            const smallW = Math.max(1, Math.floor(c.width / pixelSize));
            const smallH = Math.max(1, Math.floor(c.height / pixelSize));
            const tmp = document.createElement("canvas");
            tmp.width = smallW;
            tmp.height = smallH;
            const tCtx = tmp.getContext("2d");
            if (tCtx) tCtx.drawImage(decoded.image, 0, 0, smallW, smallH);
            ctx.imageSmoothingEnabled = false;
            ctx.drawImage(tmp, 0, 0, c.width, c.height);
          } else {
            ctx.drawImage(decoded.image, 0, 0, c.width, c.height);
          }

          if (tool.slug === "image-watermark" && wmText.trim()) {
            ctx.filter = "none";
            ctx.globalAlpha = wmOpacity / 100;
            ctx.font = `bold ${Math.max(18, Math.round(c.width / 16))}px sans-serif`;
            ctx.fillStyle = "#FFFFFF";
            ctx.textAlign = "center";
            ctx.fillText(wmText, c.width / 2, c.height / 2);
          }

          const mime =
            tool.slug === "svg-to-png" || tool.slug === "heic-to-jpg"
              ? `image/${outFmt}`
              : "image/png";
          const ext = mime.split("/")[1] === "jpeg" ? "jpg" : mime.split("/")[1];
          const blob = await new Promise<Blob>((resolve, reject) =>
            c.toBlob((b) => (b ? resolve(b) : reject()), mime, 0.92)
          );
          return { blob, name: `${stripExtension(f.name)}.${ext}` };
        } finally {
          decoded.revoke();
        }
      };

      if (files.length === 1) {
        const res = await processOne(files[0]);
        setProgress(100);
        downloadBlob(res.blob, res.name);
      } else {
        const zip = new JSZip();
        for (let i = 0; i < files.length; i++) {
          const res = await processOne(files[i]);
          zip.file(res.name, res.blob);
          setProgress(15 + ((i + 1) / files.length) * 80);
        }
        const zipBlob = await zip.generateAsync({ type: "blob" });
        setProgress(100);
        downloadBlob(zipBlob, `toolnest-${tool.slug}.zip`);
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
      onAddFiles={handleAddFiles}
      onClear={() => {
        setFiles([]);
        setBase64Str("");
        setPalette([]);
        setError(null);
        setProgress(0);
      }}
      error={error}
      onError={setError}
      progress={progress}
      isProcessing={isProcessing}
      canProcess={
        tool.slug === "image-to-base64"
          ? base64Str.trim().length > 0
          : files.length > 0
      }
      onProcess={handleProcess}
      processLabel={
        tool.slug === "image-to-base64"
          ? "Download Decoded Image"
          : files.length > 1 && tool.slug !== "image-collage"
            ? "Process & Download ZIP"
            : "Process & Download"
      }
      optionsSlot={
        <div className="space-y-4">
          {(tool.slug === "heic-to-jpg" || tool.slug === "svg-to-png") && (
            <div className="grid grid-cols-3 gap-2">
              {(["jpeg", "png", "webp"] as const).map((fmt) => (
                <button
                  key={fmt}
                  type="button"
                  onClick={() => setOutFmt(fmt)}
                  className={`h-9 rounded-full border text-xs font-semibold uppercase ${
                    outFmt === fmt
                      ? "border-[#39DA68] bg-[#E6FAEC] text-[#1D5C30]"
                      : "border-[#2A2A2A]/12"
                  }`}
                >
                  {fmt === "jpeg" ? "JPG" : fmt}
                </button>
              ))}
            </div>
          )}

          {tool.slug === "svg-to-png" && (
            <div>
              <div className="flex justify-between text-xs font-semibold">
                <span>Render Scale</span>
                <span>{svgScale}x</span>
              </div>
              <input
                type="range"
                min={1}
                max={4}
                step={0.5}
                value={svgScale}
                onChange={(e) => setSvgScale(Number(e.target.value))}
                className="mt-1.5 w-full accent-[#39DA68]"
              />
            </div>
          )}

          {tool.slug === "image-watermark" && (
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
                  max={100}
                  value={wmOpacity}
                  onChange={(e) => setWmOpacity(Number(e.target.value))}
                  className="mt-1 w-full accent-[#39DA68]"
                />
              </div>
            </div>
          )}

          {tool.slug === "image-collage" && (
            <div className="grid grid-cols-3 gap-2">
              {(["2x1", "2x2", "3x3"] as const).map((g) => (
                <button
                  key={g}
                  type="button"
                  onClick={() => setCollageGrid(g)}
                  className={`h-9 rounded-full border text-xs font-semibold ${
                    collageGrid === g
                      ? "border-[#39DA68] bg-[#E6FAEC] text-[#1D5C30]"
                      : "border-[#2A2A2A]/12"
                  }`}
                >
                  {g} Grid
                </button>
              ))}
            </div>
          )}

          {tool.slug === "image-filters" && (
            <div className="space-y-2.5">
              <div>
                <div className="flex justify-between text-xs font-semibold">
                  <span>Brightness</span>
                  <span>{brightness}%</span>
                </div>
                <input
                  type="range"
                  min={50}
                  max={180}
                  value={brightness}
                  onChange={(e) => setBrightness(Number(e.target.value))}
                  className="w-full accent-[#39DA68]"
                />
              </div>
              <div>
                <div className="flex justify-between text-xs font-semibold">
                  <span>Contrast</span>
                  <span>{contrast}%</span>
                </div>
                <input
                  type="range"
                  min={50}
                  max={180}
                  value={contrast}
                  onChange={(e) => setContrast(Number(e.target.value))}
                  className="w-full accent-[#39DA68]"
                />
              </div>
              <div>
                <div className="flex justify-between text-xs font-semibold">
                  <span>Saturation</span>
                  <span>{saturate}%</span>
                </div>
                <input
                  type="range"
                  min={0}
                  max={200}
                  value={saturate}
                  onChange={(e) => setSaturate(Number(e.target.value))}
                  className="w-full accent-[#39DA68]"
                />
              </div>
            </div>
          )}

          {tool.slug === "image-blur-pixelate" && (
            <div className="space-y-2.5">
              <div>
                <div className="flex justify-between text-xs font-semibold">
                  <span>Blur Radius</span>
                  <span>{blurPx} px</span>
                </div>
                <input
                  type="range"
                  min={0}
                  max={25}
                  value={blurPx}
                  onChange={(e) => setBlurPx(Number(e.target.value))}
                  className="w-full accent-[#39DA68]"
                />
              </div>
              <div>
                <div className="flex justify-between text-xs font-semibold">
                  <span>Pixelate Block</span>
                  <span>{pixelSize} px</span>
                </div>
                <input
                  type="range"
                  min={1}
                  max={40}
                  value={pixelSize}
                  onChange={(e) => setPixelSize(Number(e.target.value))}
                  className="w-full accent-[#39DA68]"
                />
              </div>
            </div>
          )}

          {tool.slug === "image-metadata-strip" && (
            <p className="rounded-[14px] bg-[#E6FAEC] p-3 text-xs font-medium text-[#1D5C30]">
              Re-encodes your image via HTML5 Canvas, stripping all EXIF, GPS,
              and camera tags.
            </p>
          )}
        </div>
      }
      previewSlot={
        tool.slug === "image-to-base64" ? (
          <div className="space-y-2">
            <textarea
              value={base64Str}
              onChange={(e) => setBase64Str(e.target.value)}
              placeholder="Base64 Data URI will appear here, or paste a data:image/... string..."
              rows={8}
              className="w-full rounded-[16px] border border-[#2A2A2A]/12 bg-[#F6F0E4]/35 p-3 font-mono text-[11px]"
            />
            {base64Str && (
              <button
                type="button"
                onClick={async () => {
                  await navigator.clipboard.writeText(base64Str);
                  setCopied(true);
                  setTimeout(() => setCopied(false), 1500);
                }}
                className="inline-flex items-center gap-1.5 rounded-full bg-[#E6FAEC] px-4 py-1.5 text-xs font-semibold text-[#1D5C30]"
              >
                {copied ? <Check className="h-3.5 w-3.5" /> : <Copy className="h-3.5 w-3.5" />}
                {copied ? "Copied Base64" : "Copy Base64"}
              </button>
            )}
          </div>
        ) : tool.slug === "image-color-picker" && palette.length > 0 ? (
          <div className="grid grid-cols-4 gap-3">
            {palette.map((hex) => (
              <button
                key={hex}
                type="button"
                onClick={() => navigator.clipboard.writeText(hex)}
                className="flex flex-col items-center rounded-[14px] border border-[#2A2A2A]/10 bg-white p-2.5 hover:border-[#39DA68]"
              >
                <span
                  className="h-10 w-full rounded-lg border border-[#2A2A2A]/10"
                  style={{ backgroundColor: hex }}
                />
                <span className="mt-1.5 font-mono text-[11px] font-semibold">
                  {hex}
                </span>
              </button>
            ))}
          </div>
        ) : files.length === 0 ? (
          <div className="flex h-36 items-center justify-center rounded-[18px] bg-[#F6F0E4]/45 text-sm text-[#2A2A2A]/55">
            Upload image(s) to preview and process locally.
          </div>
        ) : (
          <ul className="space-y-2">
            {files.map((f, i) => (
              <li
                key={`${f.name}-${i}`}
                className="flex items-center justify-between rounded-[14px] bg-[#F6F0E4]/45 px-4 py-2.5 text-xs"
              >
                <span className="flex items-center gap-2 font-semibold truncate">
                  <ImageIcon className="h-4 w-4 shrink-0" />
                  {f.name} ({formatBytes(f.size)})
                </span>
                <button
                  type="button"
                  onClick={() =>
                    setFiles((prev) => prev.filter((_, idx) => idx !== i))
                  }
                  className="text-[#2A2A2A]/60 hover:text-red-600"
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
