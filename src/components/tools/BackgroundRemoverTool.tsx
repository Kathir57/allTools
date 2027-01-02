"use client";

import { useEffect, useRef, useState } from "react";
import type { ToolItem } from "@/lib/tools";
import { ToolShell } from "@/components/ToolShell";
import { downloadBlob, stripExtension } from "@/lib/file-helpers";

type BgMode = "transparent" | "solid";
type ModelQuality = "isnet_quint8" | "isnet_fp16";

export function BackgroundRemoverTool({ tool }: { tool: ToolItem }) {
  const [files, setFiles] = useState<File[]>([]);
  const [bgMode, setBgMode] = useState<BgMode>("transparent");
  const [bgColor, setBgColor] = useState("#FFFFFF");
  const [modelQuality, setModelQuality] = useState<ModelQuality>("isnet_quint8");
  const [featherPx, setFeatherPx] = useState(1);
  const [alphaCutoff, setAlphaCutoff] = useState(15);
  const [paddingPct, setPaddingPct] = useState(0);

  const [error, setError] = useState<string | null>(null);
  const [progress, setProgress] = useState(0);
  const [isProcessing, setIsProcessing] = useState(false);

  const [previewUrl, setPreviewUrl] = useState<string | null>(null);
  const [rawCutoutUrl, setRawCutoutUrl] = useState<string | null>(null);
  const [adjustedUrl, setAdjustedUrl] = useState<string | null>(null);
  const adjustedBlobRef = useRef<Blob | null>(null);

  useEffect(() => {
    return () => {
      if (previewUrl) URL.revokeObjectURL(previewUrl);
      if (rawCutoutUrl) URL.revokeObjectURL(rawCutoutUrl);
      if (adjustedUrl) URL.revokeObjectURL(adjustedUrl);
    };
  }, [previewUrl, rawCutoutUrl, adjustedUrl]);

  // Re-apply adjustable edge feathering, alpha cutoff, padding & background fill live
  useEffect(() => {
    if (!rawCutoutUrl) return;
    let active = true;

    async function applyAdjustments() {
      const img = new Image();
      await new Promise<void>((resolve, reject) => {
        img.onload = () => resolve();
        img.onerror = () => reject(new Error("Failed to load cutout."));
        img.src = rawCutoutUrl!;
      });
      if (!active) return;

      const pad = Math.round((Math.max(img.naturalWidth, img.naturalHeight) * paddingPct) / 100);
      const w = img.naturalWidth + pad * 2;
      const h = img.naturalHeight + pad * 2;

      // Step 1: Draw cutout with optional edge blur/feather on an offscreen canvas
      const maskCanvas = document.createElement("canvas");
      maskCanvas.width = w;
      maskCanvas.height = h;
      const mCtx = maskCanvas.getContext("2d");
      if (!mCtx) return;

      if (featherPx > 0) {
        mCtx.filter = `blur(${featherPx * 0.5}px)`;
      }
      mCtx.drawImage(img, pad, pad);
      mCtx.filter = "none";

      // Step 2: Apply alpha threshold cutoff
      if (alphaCutoff > 0) {
        const imgData = mCtx.getImageData(0, 0, w, h);
        const d = imgData.data;
        for (let i = 3; i < d.length; i += 4) {
          if (d[i] < alphaCutoff) d[i] = 0;
        }
        mCtx.putImageData(imgData, 0, 0);
      }

      // Step 3: Composite onto final canvas (transparent or solid color)
      const outCanvas = document.createElement("canvas");
      outCanvas.width = w;
      outCanvas.height = h;
      const oCtx = outCanvas.getContext("2d");
      if (!oCtx) return;

      if (bgMode === "solid") {
        oCtx.fillStyle = bgColor;
        oCtx.fillRect(0, 0, w, h);
      }
      oCtx.drawImage(maskCanvas, 0, 0);

      const blob = await new Promise<Blob | null>((resolve) =>
        outCanvas.toBlob((b) => resolve(b), "image/png")
      );
      if (!blob || !active) return;

      adjustedBlobRef.current = blob;
      const nextUrl = URL.createObjectURL(blob);
      setAdjustedUrl((prev) => {
        if (prev) URL.revokeObjectURL(prev);
        return nextUrl;
      });
    }

    applyAdjustments();
    return () => {
      active = false;
    };
  }, [rawCutoutUrl, bgMode, bgColor, featherPx, alphaCutoff, paddingPct]);

  const handleAdd = (next: File[]) => {
    const file = next[0];
    if (!file) return;
    if (previewUrl) URL.revokeObjectURL(previewUrl);
    if (rawCutoutUrl) URL.revokeObjectURL(rawCutoutUrl);
    if (adjustedUrl) URL.revokeObjectURL(adjustedUrl);
    adjustedBlobRef.current = null;
    setFiles([file]);
    setPreviewUrl(URL.createObjectURL(file));
    setRawCutoutUrl(null);
    setAdjustedUrl(null);
    setProgress(0);
  };

  const handleProcess = async () => {
    if (files.length === 0) return;

    // If we already have the cutout and user adjusted sliders, download the adjusted result immediately
    if (rawCutoutUrl && adjustedBlobRef.current) {
      downloadBlob(
        adjustedBlobRef.current,
        `${stripExtension(files[0].name)}-nobg.png`
      );
      return;
    }

    setIsProcessing(true);
    setError(null);
    setProgress(10);

    try {
      const { removeBackground } = await import("@imgly/background-removal");
      const transparentBlob = await removeBackground(files[0], {
        model: modelQuality,
        progress: (_key: string, current: number, total: number) => {
          if (total > 0) {
            setProgress(Math.min(95, Math.round((current / total) * 85) + 10));
          }
        },
      });

      const nextRawUrl = URL.createObjectURL(transparentBlob);
      setRawCutoutUrl((prev) => {
        if (prev) URL.revokeObjectURL(prev);
        return nextRawUrl;
      });
      setProgress(100);
    } catch (err) {
      setError(
        err instanceof Error
          ? err.message
          : "Background removal failed in browser."
      );
    } finally {
      setIsProcessing(false);
    }
  };

  const handleReRunModel = async () => {
    setRawCutoutUrl(null);
    setAdjustedUrl(null);
    adjustedBlobRef.current = null;
    await handleProcess();
  };

  return (
    <ToolShell
      tool={tool}
      files={files}
      multiple={false}
      onAddFiles={handleAdd}
      onClear={() => {
        if (previewUrl) URL.revokeObjectURL(previewUrl);
        if (rawCutoutUrl) URL.revokeObjectURL(rawCutoutUrl);
        if (adjustedUrl) URL.revokeObjectURL(adjustedUrl);
        adjustedBlobRef.current = null;
        setFiles([]);
        setPreviewUrl(null);
        setRawCutoutUrl(null);
        setAdjustedUrl(null);
        setError(null);
        setProgress(0);
      }}
      error={error}
      onError={setError}
      progress={progress}
      isProcessing={isProcessing}
      onProcess={handleProcess}
      processLabel={
        rawCutoutUrl ? "Download Adjusted PNG" : "Remove Background"
      }
      optionsSlot={
        <div className="space-y-4">
          <div>
            <p className="text-xs font-semibold uppercase tracking-[0.06em] text-[#2A2A2A]/70">
              Background Fill
            </p>
            <div className="mt-2 grid grid-cols-2 gap-2">
              <button
                type="button"
                onClick={() => setBgMode("transparent")}
                className={`h-10 rounded-full border text-xs font-semibold transition-colors ${
                  bgMode === "transparent"
                    ? "border-[#39DA68] bg-[#E6FAEC] text-[#1D5C30]"
                    : "border-[#2A2A2A]/12 bg-[#FCFCFC]"
                }`}
              >
                Transparent PNG
              </button>
              <button
                type="button"
                onClick={() => setBgMode("solid")}
                className={`h-10 rounded-full border text-xs font-semibold transition-colors ${
                  bgMode === "solid"
                    ? "border-[#39DA68] bg-[#E6FAEC] text-[#1D5C30]"
                    : "border-[#2A2A2A]/12 bg-[#FCFCFC]"
                }`}
              >
                Solid Color
              </button>
            </div>
          </div>

          {bgMode === "solid" && (
            <div>
              <p className="text-xs font-semibold uppercase tracking-[0.06em] text-[#2A2A2A]/70">
                Choose Color
              </p>
              <div className="mt-2 flex flex-wrap items-center gap-2">
                {["#FFFFFF", "#2A2A2A", "#F6E4CC", "#39DA68", "#E6FAEC"].map(
                  (swatch) => (
                    <button
                      key={swatch}
                      type="button"
                      onClick={() => setBgColor(swatch)}
                      aria-label={`Select color ${swatch}`}
                      className={`h-8 w-8 rounded-full border ${
                        bgColor === swatch
                          ? "ring-2 ring-[#39DA68] ring-offset-2"
                          : "border-[#2A2A2A]/20"
                      }`}
                      style={{ backgroundColor: swatch }}
                    />
                  )
                )}
                <input
                  type="color"
                  value={bgColor}
                  onChange={(e) => setBgColor(e.target.value)}
                  className="h-8 w-10 cursor-pointer rounded-md border border-[#2A2A2A]/15"
                />
              </div>
            </div>
          )}

          <div>
            <p className="text-xs font-semibold uppercase tracking-[0.06em] text-[#2A2A2A]/70">
              AI Precision
            </p>
            <div className="mt-2 grid grid-cols-2 gap-2">
              <button
                type="button"
                onClick={() => setModelQuality("isnet_quint8")}
                className={`h-9 rounded-full border text-xs font-semibold ${
                  modelQuality === "isnet_quint8"
                    ? "border-[#39DA68] bg-[#E6FAEC] text-[#1D5C30]"
                    : "border-[#2A2A2A]/12"
                }`}
              >
                Fast (Balanced)
              </button>
              <button
                type="button"
                onClick={() => setModelQuality("isnet_fp16")}
                className={`h-9 rounded-full border text-xs font-semibold ${
                  modelQuality === "isnet_fp16"
                    ? "border-[#39DA68] bg-[#E6FAEC] text-[#1D5C30]"
                    : "border-[#2A2A2A]/12"
                }`}
              >
                High Detail
              </button>
            </div>
          </div>

          <div className="space-y-3 rounded-[18px] bg-[#F6F0E4]/55 p-3.5">
            <div>
              <div className="flex justify-between text-xs font-semibold text-[#2A2A2A]/75">
                <span>Edge Feather / Smooth</span>
                <span>{featherPx} px</span>
              </div>
              <input
                type="range"
                min={0}
                max={8}
                step={0.5}
                value={featherPx}
                onChange={(e) => setFeatherPx(Number(e.target.value))}
                className="mt-1.5 w-full accent-[#39DA68]"
              />
            </div>

            <div>
              <div className="flex justify-between text-xs font-semibold text-[#2A2A2A]/75">
                <span>Edge Cleanup (Alpha Cutoff)</span>
                <span>{alphaCutoff}</span>
              </div>
              <input
                type="range"
                min={0}
                max={120}
                step={5}
                value={alphaCutoff}
                onChange={(e) => setAlphaCutoff(Number(e.target.value))}
                className="mt-1.5 w-full accent-[#39DA68]"
              />
            </div>

            <div>
              <div className="flex justify-between text-xs font-semibold text-[#2A2A2A]/75">
                <span>Outer Padding</span>
                <span>{paddingPct}%</span>
              </div>
              <input
                type="range"
                min={0}
                max={20}
                step={2}
                value={paddingPct}
                onChange={(e) => setPaddingPct(Number(e.target.value))}
                className="mt-1.5 w-full accent-[#39DA68]"
              />
            </div>
          </div>

          {rawCutoutUrl && (
            <button
              type="button"
              onClick={handleReRunModel}
              disabled={isProcessing}
              className="w-full rounded-full border border-[#2A2A2A]/15 py-2 text-xs font-semibold text-[#2A2A2A]/75 hover:bg-[#F6F0E4]"
            >
              Re-run AI with selected precision
            </button>
          )}
        </div>
      }
      previewSlot={
        !previewUrl ? (
          <div className="flex h-44 items-center justify-center rounded-[18px] bg-[#F6F0E4]/45 text-sm text-[#2A2A2A]/55">
            Upload an image to preview &amp; fine-tune background removal.
          </div>
        ) : (
          <div className="grid gap-4 sm:grid-cols-2">
            <div>
              <p className="mb-1.5 text-xs font-semibold text-[#2A2A2A]/65">
                Original
              </p>
              {/* eslint-disable-next-line @next/next/no-img-element */}
              <img
                src={previewUrl}
                alt="Original"
                className="h-52 w-full rounded-[16px] border border-[#2A2A2A]/10 bg-[#F6F0E4]/40 object-contain"
              />
            </div>
            <div>
              <p className="mb-1.5 text-xs font-semibold text-[#2A2A2A]/65">
                Result {adjustedUrl ? "(Live Adjusted)" : ""}
              </p>
              {adjustedUrl ? (
                /* eslint-disable-next-line @next/next/no-img-element */
                <img
                  src={adjustedUrl}
                  alt="Background removed"
                  className="tn-preview-white h-52 w-full rounded-[16px] border border-[#2A2A2A]/10 object-contain"
                  style={
                    bgMode === "solid"
                      ? { backgroundColor: bgColor }
                      : {
                          backgroundColor: "#ffffff",
                          backgroundImage:
                            "linear-gradient(45deg, #e5e7eb 25%, transparent 25%), linear-gradient(-45deg, #e5e7eb 25%, transparent 25%), linear-gradient(45deg, transparent 75%, #e5e7eb 75%), linear-gradient(-45deg, transparent 75%, #e5e7eb 75%)",
                          backgroundSize: "16px 16px",
                          backgroundPosition: "0 0, 0 8px, 8px -8px, -8px 0px",
                        }
                  }
                />
              ) : (
                <div className="flex h-52 items-center justify-center rounded-[16px] border border-dashed border-[#2A2A2A]/15 text-xs text-[#2A2A2A]/55">
                  Click Remove Background to process
                </div>
              )}
            </div>
          </div>
        )
      }
    />
  );
}
