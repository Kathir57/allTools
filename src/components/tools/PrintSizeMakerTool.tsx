"use client";

import { useEffect, useRef, useState } from "react";
import { PDFDocument } from "pdf-lib";
import { Printer, RotateCw, Trash2 } from "lucide-react";
import type { ToolItem } from "@/lib/tools";
import { ToolShell } from "@/components/ToolShell";
import {
  downloadBlob,
  fileToDrawableImage,
  stripExtension,
} from "@/lib/file-helpers";

type Unit = "mm" | "cm" | "in";
type PrintMode = "passport-grid" | "photo-sheet" | "full-page";
type Orientation = "portrait" | "landscape";
type FitMode = "cover" | "contain";
type SheetAlign = "top-left" | "center";

interface PaperPreset {
  id: string;
  label: string;
  wMm: number;
  hMm: number;
}

const PAPER_PRESETS: PaperPreset[] = [
  { id: "a4", label: "A4 (210×297 mm)", wMm: 210, hMm: 297 },
  { id: "4x6", label: "4×6 in Photo", wMm: 101.6, hMm: 152.4 },
  { id: "5x7", label: "5×7 in Photo", wMm: 127, hMm: 177.8 },
  { id: "a3", label: "A3 (297×420 mm)", wMm: 297, hMm: 420 },
  { id: "letter", label: "US Letter (8.5×11 in)", wMm: 215.9, hMm: 279.4 },
];

const PHOTO_PRESETS: {
  id: string;
  label: string;
  w: number;
  h: number;
  unit: Unit;
}[] = [
  { id: "us-passport", label: "US Passport (2×2 in)", w: 2, h: 2, unit: "in" },
  { id: "eu-passport", label: "UK/EU ID (35×45 mm)", w: 35, h: 45, unit: "mm" },
  { id: "in-passport", label: "India ID (35×35 mm)", w: 35, h: 35, unit: "mm" },
  { id: "4x6", label: "4×6 in Photo", w: 4, h: 6, unit: "in" },
  { id: "5x7", label: "5×7 in Photo", w: 5, h: 7, unit: "in" },
  { id: "custom", label: "Custom Size", w: 50, h: 50, unit: "mm" },
];

function toMm(val: number, unit: Unit): number {
  if (unit === "cm") return val * 10;
  if (unit === "in") return val * 25.4;
  return val;
}

export function PrintSizeMakerTool({
  tool,
  initialFiles,
}: {
  tool: ToolItem;
  initialFiles?: File[];
}) {
  const [files, setFiles] = useState<File[]>(initialFiles ?? []);
  const [printMode, setPrintMode] = useState<PrintMode>("passport-grid");
  const [photoPreset, setPhotoPreset] = useState("us-passport");
  const [unit, setUnit] = useState<Unit>("in");
  const [itemW, setItemW] = useState(2);
  const [itemH, setItemH] = useState(2);

  const [paperId, setPaperId] = useState("a4");
  const [orientation, setOrientation] = useState<Orientation>("portrait");
  const [marginMm, setMarginMm] = useState(8);
  const [gapMm, setGapMm] = useState(4);
  const [cutLines, setCutLines] = useState(false);
  const [copiesLimit, setCopiesLimit] = useState(0);
  const [customCols, setCustomCols] = useState(0); // 0 = Auto
  const [dpi, setDpi] = useState(300);

  // Image placement & adjustment on paper
  const [fitMode, setFitMode] = useState<FitMode>("cover");
  const [sheetAlign, setSheetAlign] = useState<SheetAlign>("center");
  const [zoomPct, setZoomPct] = useState(100);
  const [offsetX, setOffsetX] = useState(0);
  const [offsetY, setOffsetY] = useState(0);
  const [rotateDeg, setRotateDeg] = useState(0);

  const [exportFmt, setExportFmt] = useState<"pdf" | "jpeg">("pdf");
  const [error, setError] = useState<string | null>(null);
  const [progress, setProgress] = useState(0);
  const [isProcessing, setIsProcessing] = useState(false);

  const previewCanvasRef = useRef<HTMLCanvasElement>(null);

  const basePaper =
    PAPER_PRESETS.find((p) => p.id === paperId) ?? PAPER_PRESETS[0];
  const paperWMm = orientation === "portrait" ? basePaper.wMm : basePaper.hMm;
  const paperHMm = orientation === "portrait" ? basePaper.hMm : basePaper.wMm;

  const rawItemWMm =
    printMode === "full-page"
      ? Math.max(10, paperWMm - 2 * marginMm)
      : Math.max(5, toMm(itemW || 10, unit));
  const rawItemHMm =
    printMode === "full-page"
      ? Math.max(10, paperHMm - 2 * marginMm)
      : Math.max(5, toMm(itemH || 10, unit));

  const cols =
    printMode === "full-page"
      ? 1
      : customCols > 0
        ? customCols
        : Math.max(
            1,
            Math.floor(
              (paperWMm - 2 * marginMm + gapMm) / (rawItemWMm + gapMm) + 0.001
            )
          );

  const maxSlotWMm =
    printMode === "full-page"
      ? rawItemWMm
      : Math.max(
          5,
          (paperWMm - 2 * marginMm - Math.max(0, cols - 1) * gapMm) / cols
        );
  const fitRatio =
    customCols > 0 && rawItemWMm > maxSlotWMm ? maxSlotWMm / rawItemWMm : 1;

  const effectiveItemWMm = rawItemWMm * fitRatio;
  const effectiveItemHMm = rawItemHMm * fitRatio;

  const rows =
    printMode === "full-page"
      ? 1
      : Math.max(
          1,
          Math.floor(
            (paperHMm - 2 * marginMm + gapMm) / (effectiveItemHMm + gapMm) +
              0.001
          )
        );
  const maxFit = cols * rows;
  const totalCopies =
    printMode === "full-page"
      ? 1
      : copiesLimit > 0
        ? copiesLimit
        : maxFit;
  const totalPages = Math.max(1, Math.ceil(totalCopies / maxFit));

  const selectMode = (mode: PrintMode) => {
    setPrintMode(mode);
    if (mode === "passport-grid") {
      selectPhotoPreset("us-passport");
      setCutLines(true);
    } else if (mode === "photo-sheet") {
      selectPhotoPreset("4x6");
      setCutLines(true);
    } else {
      setCutLines(false);
    }
  };

  const selectPhotoPreset = (id: string) => {
    setPhotoPreset(id);
    const found = PHOTO_PRESETS.find((p) => p.id === id);
    if (found && id !== "custom") {
      setUnit(found.unit);
      setItemW(found.w);
      setItemH(found.h);
    }
  };

  const drawSheetToCanvas = async (
    canvas: HTMLCanvasElement,
    pxPerMm: number,
    pageIndex = 0
  ) => {
    canvas.width = Math.round(paperWMm * pxPerMm);
    canvas.height = Math.round(paperHMm * pxPerMm);
    const ctx = canvas.getContext("2d");
    if (!ctx) throw new Error("Canvas unavailable.");

    ctx.fillStyle = "#FFFFFF";
    ctx.fillRect(0, 0, canvas.width, canvas.height);

    const decodedList = await Promise.all(
      files.map((f) => fileToDrawableImage(f))
    );

    try {
      const wPx = effectiveItemWMm * pxPerMm;
      const hPx = effectiveItemHMm * pxPerMm;
      const mPx = marginMm * pxPerMm;
      const gPx = gapMm * pxPerMm;

      const startCopy = pageIndex * maxFit;
      const copiesOnThisPage = Math.max(
        0,
        Math.min(maxFit, totalCopies - startCopy)
      );

      const usedCols = Math.min(cols, copiesOnThisPage);
      const usedRows = Math.ceil(copiesOnThisPage / cols);
      const gridW = usedCols * wPx + Math.max(0, usedCols - 1) * gPx;
      const gridH = usedRows * hPx + Math.max(0, usedRows - 1) * gPx;

      const startX =
        sheetAlign === "center" ? Math.max(mPx, (canvas.width - gridW) / 2) : mPx;
      const startY =
        sheetAlign === "center" ? Math.max(mPx, (canvas.height - gridH) / 2) : mPx;

      let placed = 0;
      for (let r = 0; r < rows && placed < copiesOnThisPage; r++) {
        for (let c = 0; c < cols && placed < copiesOnThisPage; c++) {
          const x = startX + c * (wPx + gPx);
          const y = startY + r * (hPx + gPx);

          if (decodedList.length > 0) {
            const decoded = decodedList[(startCopy + placed) % decodedList.length];
            ctx.save();
            ctx.beginPath();
            ctx.rect(x, y, wPx, hPx);
            ctx.clip();

            const swap = rotateDeg === 90 || rotateDeg === 270;
            const srcW = swap ? decoded.height : decoded.width;
            const srcH = swap ? decoded.width : decoded.height;
            const baseScale =
              fitMode === "cover"
                ? Math.max(wPx / srcW, hPx / srcH)
                : Math.min(wPx / srcW, hPx / srcH);
            const finalScale = baseScale * (zoomPct / 100);

            const drawW = decoded.width * finalScale;
            const drawH = decoded.height * finalScale;
            const cx = x + wPx / 2 + (offsetX / 100) * wPx;
            const cy = y + hPx / 2 + (offsetY / 100) * hPx;

            ctx.translate(cx, cy);
            ctx.rotate((rotateDeg * Math.PI) / 180);
            ctx.drawImage(decoded.image, -drawW / 2, -drawH / 2, drawW, drawH);
            ctx.restore();
          } else {
            ctx.fillStyle = "#F6F0E4";
            ctx.fillRect(x, y, wPx, hPx);
          }

          if (cutLines) {
            ctx.strokeStyle = "rgba(42,42,42,0.45)";
            ctx.lineWidth = Math.max(1, pxPerMm * 0.2);
            ctx.setLineDash([pxPerMm * 1.5, pxPerMm * 1.2]);
            ctx.strokeRect(x, y, wPx, hPx);
            ctx.setLineDash([]);
          }
          placed++;
        }
      }
    } finally {
      decodedList.forEach((d) => d.revoke());
    }
  };

  useEffect(() => {
    let active = true;
    async function renderPreview() {
      const canvas = previewCanvasRef.current;
      if (!canvas || !active) return;
      try {
        await drawSheetToCanvas(canvas, 2.2);
      } catch {
        // ignore transient decode errors in preview
      }
    }
    renderPreview();
    return () => {
      active = false;
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [
    files,
    printMode,
    paperWMm,
    paperHMm,
    effectiveItemWMm,
    effectiveItemHMm,
    marginMm,
    gapMm,
    cutLines,
    totalCopies,
    fitMode,
    sheetAlign,
    zoomPct,
    offsetX,
    offsetY,
    rotateDeg,
  ]);

  const handleProcess = async () => {
    if (files.length === 0) return;
    setIsProcessing(true);
    setError(null);
    setProgress(20);

    try {
      const safeDpi = Math.min(1200, Math.max(72, Math.round(dpi || 300)));
      const baseName = `${stripExtension(files[0].name)}-${safeDpi}dpi-${basePaper.id}`;
      if (exportFmt === "jpeg") {
        const sheetCanvas = document.createElement("canvas");
        await drawSheetToCanvas(sheetCanvas, safeDpi / 25.4, 0);
        setProgress(70);
        const jpgBlob = await new Promise<Blob>((resolve, reject) => {
          sheetCanvas.toBlob(
            (b) =>
              b
                ? resolve(b)
                : reject(new Error(`Failed to render ${safeDpi} DPI sheet.`)),
            "image/jpeg",
            0.95
          );
        });
        setProgress(100);
        downloadBlob(jpgBlob, `${baseName}.jpg`);
      } else {
        const pdfDoc = await PDFDocument.create();
        const ptPerMm = 72 / 25.4;
        for (let pIdx = 0; pIdx < totalPages; pIdx++) {
          const sheetCanvas = document.createElement("canvas");
          await drawSheetToCanvas(sheetCanvas, safeDpi / 25.4, pIdx);
          const jpgBlob = await new Promise<Blob>((resolve, reject) => {
            sheetCanvas.toBlob(
              (b) =>
                b
                  ? resolve(b)
                  : reject(new Error(`Failed to render ${safeDpi} DPI sheet.`)),
              "image/jpeg",
              0.95
            );
          });
          const page = pdfDoc.addPage([paperWMm * ptPerMm, paperHMm * ptPerMm]);
          const embedded = await pdfDoc.embedJpg(await jpgBlob.arrayBuffer());
          page.drawImage(embedded, {
            x: 0,
            y: 0,
            width: page.getWidth(),
            height: page.getHeight(),
          });
          setProgress(20 + ((pIdx + 1) / totalPages) * 75);
        }
        const pdfBytes = await pdfDoc.save();
        setProgress(100);
        downloadBlob(
          new Blob([pdfBytes as unknown as BlobPart], {
            type: "application/pdf",
          }),
          `${baseName}.pdf`
        );
      }
    } catch (err) {
      setError(
        err instanceof Error ? err.message : "Print sheet export failed."
      );
    } finally {
      setIsProcessing(false);
    }
  };

  const handleDirectPrint = async () => {
    if (files.length === 0) return;
    setIsProcessing(true);
    setError(null);
    try {
      const safeDpi = Math.min(1200, Math.max(72, Math.round(dpi || 300)));
      const sheetCanvas = document.createElement("canvas");
      await drawSheetToCanvas(sheetCanvas, safeDpi / 25.4);
      const dataUrl = sheetCanvas.toDataURL("image/jpeg", 0.95);

      const printWindow = window.open("", "_blank", "width=900,height=700");
      if (!printWindow) {
        setError("Pop-up blocked. Please allow pop-ups to open the printer dialog.");
        return;
      }
      printWindow.document.write(`<!doctype html>
<html>
<head>
  <title>ToolNest Print Sheet</title>
  <style>
    @page { size: ${paperWMm}mm ${paperHMm}mm; margin: 0; }
    * { box-sizing: border-box; margin: 0; padding: 0; }
    body { display: flex; align-items: center; justify-content: center; background: #fff; }
    img { width: ${paperWMm}mm; height: ${paperHMm}mm; object-fit: contain; display: block; }
  </style>
</head>
<body>
  <img src="${dataUrl}" onload="window.focus(); window.print();" />
</body>
</html>`);
      printWindow.document.close();
    } catch (err) {
      setError(err instanceof Error ? err.message : "Direct print failed.");
    } finally {
      setIsProcessing(false);
    }
  };

  return (
    <ToolShell
      tool={tool}
      files={files}
      multiple={true}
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
      processLabel={`Download 300 DPI ${exportFmt === "pdf" ? "PDF" : "JPG"}`}
      optionsSlot={
        <div className="space-y-4">
          {/* Mode Selector */}
          <div>
            <p className="text-xs font-semibold uppercase tracking-[0.06em] text-[#2A2A2A]/70">
              Print Mode
            </p>
            <div className="mt-2 grid grid-cols-3 gap-1.5">
              {(
                [
                  { id: "passport-grid", label: "ID / Passport" },
                  { id: "photo-sheet", label: "Photo Grid" },
                  { id: "full-page", label: "Full Page" },
                ] as { id: PrintMode; label: string }[]
              ).map((m) => (
                <button
                  key={m.id}
                  type="button"
                  onClick={() => selectMode(m.id)}
                  className={`h-9 rounded-full border text-[11px] font-semibold transition-colors ${
                    printMode === m.id
                      ? "border-[#39DA68] bg-[#E6FAEC] text-[#1D5C30]"
                      : "border-[#2A2A2A]/12 bg-[#FCFCFC] hover:bg-[#F6F0E4]"
                  }`}
                >
                  {m.label}
                </button>
              ))}
            </div>
          </div>

          {/* Paper Size & Orientation */}
          <div className="grid grid-cols-3 gap-2">
            <div className="col-span-2">
              <label className="text-[11px] font-semibold uppercase tracking-[0.05em] text-[#2A2A2A]/65">
                Paper Size
              </label>
              <select
                value={paperId}
                onChange={(e) => setPaperId(e.target.value)}
                className="mt-1 h-9 w-full rounded-full border border-[#2A2A2A]/12 bg-[#F6F0E4]/55 px-3.5 text-xs font-semibold"
              >
                {PAPER_PRESETS.map((p) => (
                  <option key={p.id} value={p.id}>
                    {p.label}
                  </option>
                ))}
              </select>
            </div>
            <div>
              <label className="text-[11px] font-semibold uppercase tracking-[0.05em] text-[#2A2A2A]/65">
                Orientation
              </label>
              <select
                value={orientation}
                onChange={(e) => setOrientation(e.target.value as Orientation)}
                className="mt-1 h-9 w-full rounded-full border border-[#2A2A2A]/12 bg-[#F6F0E4]/55 px-3 text-xs font-semibold"
              >
                <option value="portrait">Portrait</option>
                <option value="landscape">Landscape</option>
              </select>
            </div>
          </div>

          {printMode !== "full-page" && (
            <>
              <div>
                <label className="text-[11px] font-semibold uppercase tracking-[0.05em] text-[#2A2A2A]/65">
                  Photo / Card Size Preset
                </label>
                <select
                  value={photoPreset}
                  onChange={(e) => selectPhotoPreset(e.target.value)}
                  className="mt-1 h-9 w-full rounded-full border border-[#2A2A2A]/12 bg-[#F6F0E4]/55 px-3.5 text-xs font-semibold"
                >
                  {PHOTO_PRESETS.map((p) => (
                    <option key={p.id} value={p.id}>
                      {p.label}
                    </option>
                  ))}
                </select>
              </div>

              <div className="grid grid-cols-3 gap-2">
                <div>
                  <label className="text-[11px] font-semibold text-[#2A2A2A]/65">
                    Width
                  </label>
                  <input
                    type="number"
                    min={1}
                    step="0.1"
                    value={itemW}
                    onChange={(e) => {
                      setPhotoPreset("custom");
                      setItemW(Number(e.target.value));
                    }}
                    className="mt-1 h-9 w-full rounded-full border border-[#2A2A2A]/12 px-3 text-xs font-semibold"
                  />
                </div>
                <div>
                  <label className="text-[11px] font-semibold text-[#2A2A2A]/65">
                    Height
                  </label>
                  <input
                    type="number"
                    min={1}
                    step="0.1"
                    value={itemH}
                    onChange={(e) => {
                      setPhotoPreset("custom");
                      setItemH(Number(e.target.value));
                    }}
                    className="mt-1 h-9 w-full rounded-full border border-[#2A2A2A]/12 px-3 text-xs font-semibold"
                  />
                </div>
                <div>
                  <label className="text-[11px] font-semibold text-[#2A2A2A]/65">
                    Unit
                  </label>
                  <select
                    value={unit}
                    onChange={(e) => {
                      setPhotoPreset("custom");
                      setUnit(e.target.value as Unit);
                    }}
                    className="mt-1 h-9 w-full rounded-full border border-[#2A2A2A]/12 px-3 text-xs font-semibold"
                  >
                    <option value="mm">mm</option>
                    <option value="cm">cm</option>
                    <option value="in">inch</option>
                  </select>
                </div>
              </div>
            </>
          )}

          {/* Paper Image Place & Fit Adjustments */}
          <div className="space-y-3 rounded-[18px] bg-[#F6F0E4]/55 p-3.5">
            <p className="text-[11px] font-semibold uppercase tracking-[0.06em] text-[#2A2A2A]/75">
              Image Placement &amp; Adjustment
            </p>

            <div className="grid grid-cols-3 gap-1.5">
              <button
                type="button"
                onClick={() => setFitMode("cover")}
                className={`h-8 rounded-full border text-[11px] font-semibold ${
                  fitMode === "cover"
                    ? "border-[#39DA68] bg-[#E6FAEC] text-[#1D5C30]"
                    : "border-[#2A2A2A]/12 bg-white"
                }`}
              >
                Fill (Cover)
              </button>
              <button
                type="button"
                onClick={() => setFitMode("contain")}
                className={`h-8 rounded-full border text-[11px] font-semibold ${
                  fitMode === "contain"
                    ? "border-[#39DA68] bg-[#E6FAEC] text-[#1D5C30]"
                    : "border-[#2A2A2A]/12 bg-white"
                }`}
              >
                Fit (Contain)
              </button>
              <button
                type="button"
                onClick={() => setRotateDeg((d) => (d + 90) % 360)}
                className="inline-flex h-8 items-center justify-center gap-1 rounded-full border border-[#2A2A2A]/12 bg-white text-[11px] font-semibold"
              >
                <RotateCw className="h-3 w-3" />
                {rotateDeg}°
              </button>
            </div>

            <div className="grid grid-cols-2 gap-1.5">
              <button
                type="button"
                onClick={() => setSheetAlign("center")}
                className={`h-8 rounded-full border text-[11px] font-semibold ${
                  sheetAlign === "center"
                    ? "border-[#39DA68] bg-[#E6FAEC] text-[#1D5C30]"
                    : "border-[#2A2A2A]/12 bg-white"
                }`}
              >
                Center on Paper
              </button>
              <button
                type="button"
                onClick={() => setSheetAlign("top-left")}
                className={`h-8 rounded-full border text-[11px] font-semibold ${
                  sheetAlign === "top-left"
                    ? "border-[#39DA68] bg-[#E6FAEC] text-[#1D5C30]"
                    : "border-[#2A2A2A]/12 bg-white"
                }`}
              >
                Top-Left Align
              </button>
            </div>

            <div className="grid grid-cols-3 gap-2">
              <div>
                <div className="flex justify-between text-[10px] font-semibold text-[#2A2A2A]/70">
                  <span>Zoom</span>
                  <span>{zoomPct}%</span>
                </div>
                <input
                  type="range"
                  min={80}
                  max={200}
                  step={5}
                  value={zoomPct}
                  onChange={(e) => setZoomPct(Number(e.target.value))}
                  className="mt-1 w-full accent-[#39DA68]"
                />
              </div>
              <div>
                <div className="flex justify-between text-[10px] font-semibold text-[#2A2A2A]/70">
                  <span>Move X</span>
                  <span>{offsetX}%</span>
                </div>
                <input
                  type="range"
                  min={-40}
                  max={40}
                  step={2}
                  value={offsetX}
                  onChange={(e) => setOffsetX(Number(e.target.value))}
                  className="mt-1 w-full accent-[#39DA68]"
                />
              </div>
              <div>
                <div className="flex justify-between text-[10px] font-semibold text-[#2A2A2A]/70">
                  <span>Move Y</span>
                  <span>{offsetY}%</span>
                </div>
                <input
                  type="range"
                  min={-40}
                  max={40}
                  step={2}
                  value={offsetY}
                  onChange={(e) => setOffsetY(Number(e.target.value))}
                  className="mt-1 w-full accent-[#39DA68]"
                />
              </div>
            </div>
          </div>

          {/* Photo Copy Count */}
          {printMode !== "full-page" && (
            <div className="space-y-2.5 rounded-[18px] bg-[#F6F0E4]/55 p-3.5">
              <div className="flex items-center justify-between">
                <span className="text-[11px] font-semibold uppercase tracking-[0.06em] text-[#2A2A2A]/75">
                  Photo Copy Count
                </span>
                <span className="text-xs font-bold text-[#1D5C30]">
                  {totalCopies} {totalCopies === 1 ? "copy" : "copies"}
                  {totalPages > 1 ? ` (${totalPages} pages)` : ""}
                </span>
              </div>

              <div className="flex flex-wrap gap-1.5">
                <button
                  type="button"
                  onClick={() => setCopiesLimit(0)}
                  className={`h-8 rounded-full border px-3 text-[11px] font-semibold ${
                    copiesLimit === 0
                      ? "border-[#39DA68] bg-[#E6FAEC] text-[#1D5C30]"
                      : "border-[#2A2A2A]/12 bg-white"
                  }`}
                >
                  Auto Max ({maxFit})
                </button>
                {[2, 4, 6, 8, 12, 20].map((n) => (
                  <button
                    key={n}
                    type="button"
                    onClick={() => setCopiesLimit(n)}
                    className={`h-8 rounded-full border px-3 text-[11px] font-semibold ${
                      copiesLimit === n
                        ? "border-[#39DA68] bg-[#E6FAEC] text-[#1D5C30]"
                        : "border-[#2A2A2A]/12 bg-white"
                    }`}
                  >
                    {n}
                  </button>
                ))}
              </div>

              <div className="flex items-center gap-2">
                <button
                  type="button"
                  onClick={() =>
                    setCopiesLimit(Math.max(1, totalCopies - 1))
                  }
                  className="flex h-8 w-8 items-center justify-center rounded-full border border-[#2A2A2A]/15 bg-white text-sm font-bold"
                >
                  −
                </button>
                <input
                  type="number"
                  min={1}
                  max={120}
                  value={totalCopies}
                  onChange={(e) =>
                    setCopiesLimit(Math.max(1, Number(e.target.value) || 1))
                  }
                  className="h-8 w-20 rounded-full border border-[#2A2A2A]/12 bg-white px-3 text-center text-xs font-semibold"
                />
                <button
                  type="button"
                  onClick={() =>
                    setCopiesLimit(Math.min(120, totalCopies + 1))
                  }
                  className="flex h-8 w-8 items-center justify-center rounded-full border border-[#2A2A2A]/15 bg-white text-sm font-bold"
                >
                  +
                </button>
              </div>
            </div>
          )}

          {printMode !== "full-page" && (
            <div className="space-y-2 rounded-2xl border border-[#2A2A2A]/8 bg-[#F6F0E4]/45 p-3">
              <div className="flex items-center justify-between">
                <span className="text-[11px] font-bold uppercase tracking-[0.06em] text-[#2A2A2A]/70">
                  Photos Across (Horizontal)
                </span>
                <span className="text-[11px] font-semibold text-[#1D5C30]">
                  {cols} across × {rows} down
                </span>
              </div>
              <div className="flex flex-wrap gap-1.5">
                {[0, 2, 3, 4, 5, 6].map((n) => (
                  <button
                    key={n}
                    type="button"
                    onClick={() => setCustomCols(n)}
                    className={`rounded-full border px-2.5 py-1 text-[11px] font-semibold ${
                      customCols === n
                        ? "border-[#39DA68] bg-[#E6FAEC] text-[#1D5C30]"
                        : "border-[#2A2A2A]/12 bg-white text-[#2A2A2A]/75"
                    }`}
                  >
                    {n === 0 ? "Auto" : `${n} Photos`}
                  </button>
                ))}
              </div>
            </div>
          )}

          {/* DPI Depth Customize */}
          <div className="space-y-2 rounded-2xl border border-[#2A2A2A]/8 bg-[#F6F0E4]/45 p-3">
            <div className="flex items-center justify-between">
              <span className="text-[11px] font-bold uppercase tracking-[0.06em] text-[#2A2A2A]/70">
                Print DPI Depth
              </span>
              <span className="text-[11px] font-semibold text-[#1D5C30]">
                {dpi} DPI
              </span>
            </div>
            <div className="flex flex-wrap items-center gap-1.5">
              {[150, 300, 600].map((preset) => (
                <button
                  key={preset}
                  type="button"
                  onClick={() => setDpi(preset)}
                  className={`rounded-full border px-2.5 py-1 text-[11px] font-semibold ${
                    dpi === preset
                      ? "border-[#39DA68] bg-[#E6FAEC] text-[#1D5C30]"
                      : "border-[#2A2A2A]/12 bg-white text-[#2A2A2A]/75"
                  }`}
                >
                  {preset} DPI
                </button>
              ))}
              <input
                type="number"
                min={72}
                max={1200}
                value={dpi}
                onChange={(e) =>
                  setDpi(Math.min(1200, Math.max(72, Number(e.target.value) || 300)))
                }
                aria-label="Custom DPI"
                className="h-7 w-20 rounded-full border border-[#2A2A2A]/12 bg-white px-2.5 text-center text-xs font-semibold"
              />
            </div>
          </div>

          <div className="grid grid-cols-2 gap-2">
            <div>
              <label className="text-[11px] font-semibold text-[#2A2A2A]/65">
                Margin (mm)
              </label>
              <input
                type="number"
                min={0}
                max={30}
                value={marginMm}
                onChange={(e) => setMarginMm(Number(e.target.value))}
                className="mt-1 h-9 w-full rounded-full border border-[#2A2A2A]/12 px-3 text-xs font-semibold"
              />
            </div>
            <div>
              <label className="text-[11px] font-semibold text-[#2A2A2A]/65">
                Gap (mm)
              </label>
              <input
                type="number"
                min={0}
                max={20}
                value={gapMm}
                onChange={(e) => setGapMm(Number(e.target.value))}
                className="mt-1 h-9 w-full rounded-full border border-[#2A2A2A]/12 px-3 text-xs font-semibold"
              />
            </div>
          </div>

          <div className="flex items-center justify-between pt-1">
            <label className="inline-flex items-center gap-2 text-xs font-semibold text-[#2A2A2A]">
              <input
                type="checkbox"
                checked={cutLines}
                onChange={(e) => setCutLines(e.target.checked)}
                className="h-4 w-4 accent-[#39DA68]"
              />
              Show cut lines
            </label>
            <span className="text-xs font-semibold text-[#1D5C30]">
              {totalCopies} copies ({cols}×{rows})
            </span>
          </div>

          {/* Direct Print + Export Format */}
          {printMode !== "full-page" && (
            <div className="space-y-2 rounded-2xl border border-[#2A2A2A]/8 bg-[#F6F0E4]/45 p-3">
              <div className="flex items-center justify-between">
                <span className="text-[11px] font-bold uppercase tracking-[0.06em] text-[#2A2A2A]/70">
                  Photos Across (Horizontal)
                </span>
                <span className="text-[11px] font-semibold text-[#1D5C30]">
                  {cols} across × {rows} down
                </span>
              </div>
              <div className="flex flex-wrap gap-1.5">
                {[0, 2, 3, 4, 5, 6].map((n) => (
                  <button
                    key={n}
                    type="button"
                    onClick={() => setCustomCols(n)}
                    className={`rounded-full border px-2.5 py-1 text-[11px] font-semibold ${
                      customCols === n
                        ? "border-[#39DA68] bg-[#E6FAEC] text-[#1D5C30]"
                        : "border-[#2A2A2A]/12 bg-white text-[#2A2A2A]/75"
                    }`}
                  >
                    {n === 0 ? "Auto" : `${n} Photos`}
                  </button>
                ))}
              </div>
            </div>
          )}

          {/* DPI Depth Customize */}
          <div className="space-y-2 rounded-2xl border border-[#2A2A2A]/8 bg-[#F6F0E4]/45 p-3">
            <div className="flex items-center justify-between">
              <span className="text-[11px] font-bold uppercase tracking-[0.06em] text-[#2A2A2A]/70">
                Print DPI Depth
              </span>
              <span className="text-[11px] font-semibold text-[#1D5C30]">
                {dpi} DPI
              </span>
            </div>
            <div className="flex flex-wrap items-center gap-1.5">
              {[150, 300, 600].map((preset) => (
                <button
                  key={preset}
                  type="button"
                  onClick={() => setDpi(preset)}
                  className={`rounded-full border px-2.5 py-1 text-[11px] font-semibold ${
                    dpi === preset
                      ? "border-[#39DA68] bg-[#E6FAEC] text-[#1D5C30]"
                      : "border-[#2A2A2A]/12 bg-white text-[#2A2A2A]/75"
                  }`}
                >
                  {preset} DPI
                </button>
              ))}
              <input
                type="number"
                min={72}
                max={1200}
                value={dpi}
                onChange={(e) =>
                  setDpi(Math.min(1200, Math.max(72, Number(e.target.value) || 300)))
                }
                aria-label="Custom DPI"
                className="h-7 w-20 rounded-full border border-[#2A2A2A]/12 bg-white px-2.5 text-center text-xs font-semibold"
              />
            </div>
          </div>

          <div className="grid grid-cols-2 gap-2">
            <button
              type="button"
              onClick={() => setExportFmt("pdf")}
              className={`h-9 rounded-full border text-xs font-semibold ${
                exportFmt === "pdf"
                  ? "border-[#39DA68] bg-[#E6FAEC] text-[#1D5C30]"
                  : "border-[#2A2A2A]/12"
              }`}
            >
              PDF ({dpi} DPI)
            </button>
            <button
              type="button"
              onClick={() => setExportFmt("jpeg")}
              className={`h-9 rounded-full border text-xs font-semibold ${
                exportFmt === "jpeg"
                  ? "border-[#39DA68] bg-[#E6FAEC] text-[#1D5C30]"
                  : "border-[#2A2A2A]/12"
              }`}
            >
              JPG ({dpi} DPI)
            </button>
          </div>

          <button
            type="button"
            onClick={handleDirectPrint}
            disabled={files.length === 0 || isProcessing}
            className="inline-flex h-11 w-full items-center justify-center gap-2 rounded-full border border-[#2A2A2A] bg-[#2A2A2A] px-5 text-xs font-semibold uppercase tracking-[0.08em] text-[#FCFCFC] transition-colors hover:bg-[#142619] disabled:cursor-not-allowed disabled:opacity-40"
          >
            <Printer className="h-4 w-4" />
            Print Now (Select Printer &amp; Paper)
          </button>
        </div>
      }
      previewSlot={
        <div className="space-y-4">
          <div className="flex flex-col items-center rounded-[18px] bg-[#F6F0E4]/55 p-4">
            <canvas
              ref={previewCanvasRef}
              className="max-h-[380px] w-auto rounded-lg border border-[#2A2A2A]/15 bg-white"
            />
            <p className="mt-2.5 text-xs text-[#2A2A2A]/65">
              Live {dpi} DPI sheet · {basePaper.label} ({orientation}) ·{" "}
              {totalCopies} {totalCopies === 1 ? "copy" : "copies"}
            </p>
          </div>

          {files.length > 0 && (
            <div className="space-y-2">
              <p className="text-xs font-semibold text-[#2A2A2A]/70">
                Uploaded Photos ({files.length}) — placed in order across slots
              </p>
              <div className="flex flex-wrap gap-2">
                {files.map((f, idx) => (
                  <div
                    key={`${f.name}-${idx}`}
                    className="inline-flex items-center gap-2 rounded-full border border-[#2A2A2A]/12 bg-[#F6F0E4]/50 px-3 py-1 text-xs"
                  >
                    <span className="max-w-[140px] truncate font-medium">
                      {idx + 1}. {f.name}
                    </span>
                    <button
                      type="button"
                      onClick={() =>
                        setFiles((prev) => prev.filter((_, i) => i !== idx))
                      }
                      aria-label={`Remove ${f.name}`}
                      className="text-[#2A2A2A]/55 hover:text-red-600"
                    >
                      <Trash2 className="h-3 w-3" />
                    </button>
                  </div>
                ))}
              </div>
            </div>
          )}
        </div>
      }
    />
  );
}
