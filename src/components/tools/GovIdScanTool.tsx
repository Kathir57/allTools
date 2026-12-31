"use client";

import { useEffect, useRef, useState } from "react";
import { PDFDocument } from "pdf-lib";
import {
  Camera,
  CreditCard,
  FileCheck2,
  FolderOpen,
  Printer,
  RefreshCw,
  RotateCw,
  Sliders,
  Upload,
  X,
} from "lucide-react";
import type { ToolItem } from "@/lib/tools";
import { ToolShell } from "@/components/ToolShell";
import {
  downloadBlob,
  fileToDrawableImage,
  formatBytes,
} from "@/lib/file-helpers";

type ToolMode = "id-front-back" | "gov-portal";
type IdLayout = "stacked" | "side-by-side";
type ToneMode = "color" | "bw-scan";

interface GovPreset {
  id: string;
  label: string;
  wPx: number;
  hPx: number;
  maxKb: number;
}

interface ScannedFolderItem {
  name: string;
  file: File;
  thumbUrl: string;
}

const GOV_PRESETS: GovPreset[] = [
  { id: "gov-photo", label: "Gov Photo (200×230 px, ≤50 KB)", wPx: 200, hPx: 230, maxKb: 50 },
  { id: "gov-sign", label: "Signature (140×60 px, ≤20 KB)", wPx: 140, hPx: 60, maxKb: 20 },
  { id: "visa-square", label: "Visa / Passport (600×600 px, ≤240 KB)", wPx: 600, hPx: 600, maxKb: 240 },
  { id: "gov-doc", label: "ID / Certificate (1200×1600 px, ≤200 KB)", wPx: 1200, hPx: 1600, maxKb: 200 },
  { id: "custom", label: "Custom Gov Parameters", wPx: 400, hPx: 400, maxKb: 100 },
];

export function GovIdScanTool({
  tool,
  initialFrontFile,
  initialBackFile,
}: {
  tool: ToolItem;
  initialFrontFile?: File;
  initialBackFile?: File;
}) {
  const [mode, setMode] = useState<ToolMode>("id-front-back");

  // ID Card Front & Back files
  const [frontFile, setFrontFile] = useState<File | null>(
    initialFrontFile ?? null
  );
  const [backFile, setBackFile] = useState<File | null>(
    initialBackFile ?? null
  );
  const [frontRotate, setFrontRotate] = useState(0);
  const [backRotate, setBackRotate] = useState(0);
  const [idLayout, setIdLayout] = useState<IdLayout>("stacked");
  const [toneMode, setToneMode] = useState<ToneMode>("color");

  // Direct Edit Adjustments
  const [autoAlign, setAutoAlign] = useState(true);
  const [showBorder, setShowBorder] = useState(false);
  const [brightnessPct, setBrightnessPct] = useState(100);
  const [contrastPct, setContrastPct] = useState(105);
  const [zoomPct, setZoomPct] = useState(100);
  const [cropTrimPct, setCropTrimPct] = useState(0);

  // Target File Size (applies to both modes when > 0)
  const [idMaxKb, setIdMaxKb] = useState(0); // 0 = no limit

  // Gov Portal parameters
  const [govPresetId, setGovPresetId] = useState("gov-photo");
  const [targetW, setTargetW] = useState(200);
  const [targetH, setTargetH] = useState(230);
  const [maxKb, setMaxKb] = useState(50);
  const [exportFmt, setExportFmt] = useState<"jpeg" | "pdf">("jpeg");

  // Camera Scanner modal state
  const [cameraTarget, setCameraTarget] = useState<"front" | "back" | null>(null);
  const videoRef = useRef<HTMLVideoElement>(null);
  const streamRef = useRef<MediaStream | null>(null);

  // Connected Printer/Scanner Output Folder (File System Access API)
  const dirHandleRef = useRef<FileSystemDirectoryHandle | null>(null);
  const [scannedFolderName, setScannedFolderName] = useState<string | null>(null);
  const [scannedItems, setScannedItems] = useState<ScannedFolderItem[]>([]);
  const [assignSide, setAssignSide] = useState<"front" | "back">("front");

  const previewCanvasRef = useRef<HTMLCanvasElement>(null);
  const [error, setError] = useState<string | null>(null);
  const [progress, setProgress] = useState(0);
  const [isProcessing, setIsProcessing] = useState(false);
  const [resultInfo, setResultInfo] = useState<string | null>(null);

  const files = [frontFile, backFile].filter((f): f is File => f !== null);

  const stopCamera = () => {
    if (streamRef.current) {
      streamRef.current.getTracks().forEach((t) => t.stop());
      streamRef.current = null;
    }
    setCameraTarget(null);
  };

  useEffect(() => {
    return () => {
      if (streamRef.current) {
        streamRef.current.getTracks().forEach((t) => t.stop());
      }
      scannedItems.forEach((item) => URL.revokeObjectURL(item.thumbUrl));
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  const loadScansFromHandle = async (handle: FileSystemDirectoryHandle) => {
    const found: ScannedFolderItem[] = [];
    const entries = (handle as unknown as {
      values: () => AsyncIterable<FileSystemHandle>;
    }).values();

    for await (const entry of entries) {
      if (entry.kind === "file") {
        const lower = entry.name.toLowerCase();
        if (
          lower.endsWith(".jpg") ||
          lower.endsWith(".jpeg") ||
          lower.endsWith(".png") ||
          lower.endsWith(".webp")
        ) {
          const fileHandle = entry as FileSystemFileHandle;
          const file = await fileHandle.getFile();
          found.push({
            name: entry.name,
            file,
            thumbUrl: URL.createObjectURL(file),
          });
        }
      }
    }

    found.sort((a, b) => b.file.lastModified - a.file.lastModified);
    setScannedItems((prev) => {
      prev.forEach((p) => URL.revokeObjectURL(p.thumbUrl));
      return found.slice(0, 12);
    });
  };

  const connectScannerFolder = async () => {
    setError(null);
    const picker = (window as unknown as {
      showDirectoryPicker?: () => Promise<FileSystemDirectoryHandle>;
    }).showDirectoryPicker;

    if (!picker) {
      setError(
        "Folder connection requires Chrome or Edge on desktop. You can still use Upload or Camera Scan."
      );
      return;
    }

    try {
      const handle = await picker();
      dirHandleRef.current = handle;
      setScannedFolderName(handle.name);
      await loadScansFromHandle(handle);
    } catch (err) {
      if ((err as Error)?.name !== "AbortError") {
        setError("Could not read the selected scanner folder.");
      }
    }
  };

  const openCamera = async (target: "front" | "back") => {
    setError(null);
    setCameraTarget(target);
    try {
      const stream = await navigator.mediaDevices.getUserMedia({
        video: { facingMode: "environment" },
      });
      streamRef.current = stream;
      if (videoRef.current) {
        videoRef.current.srcObject = stream;
      }
    } catch {
      setCameraTarget(null);
      setError(
        "Camera access denied or unavailable. Use Upload or Connect Scanner Folder instead."
      );
    }
  };

  const captureFromCamera = async () => {
    const video = videoRef.current;
    if (!video || !cameraTarget) return;
    const canvas = document.createElement("canvas");
    canvas.width = video.videoWidth || 1280;
    canvas.height = video.videoHeight || 720;
    const ctx = canvas.getContext("2d");
    if (!ctx) return;
    ctx.drawImage(video, 0, 0, canvas.width, canvas.height);

    const blob = await new Promise<Blob | null>((resolve) =>
      canvas.toBlob((b) => resolve(b), "image/jpeg", 0.95)
    );
    if (blob) {
      const file = new File([blob], `scan-${cameraTarget}.jpg`, {
        type: "image/jpeg",
      });
      if (cameraTarget === "front") setFrontFile(file);
      else setBackFile(file);
    }
    stopCamera();
  };

  const selectGovPreset = (id: string) => {
    setGovPresetId(id);
    const p = GOV_PRESETS.find((g) => g.id === id);
    if (p && id !== "custom") {
      setTargetW(p.wPx);
      setTargetH(p.hPx);
      setMaxKb(p.maxKb);
    }
  };

  const buildFilterString = () => {
    const parts: string[] = [];
    if (toneMode === "bw-scan") parts.push("grayscale(100%)");
    if (brightnessPct !== 100) parts.push(`brightness(${brightnessPct}%)`);
    if (contrastPct !== 100) parts.push(`contrast(${contrastPct}%)`);
    return parts.length > 0 ? parts.join(" ") : "none";
  };

  const drawCanvas = async (canvas: HTMLCanvasElement, scaleForPrint = 1) => {
    const ctx = canvas.getContext("2d");
    if (!ctx) throw new Error("Canvas unavailable.");

    const filterStr = buildFilterString();

    if (mode === "id-front-back") {
      const dpi = 150 * scaleForPrint;
      const pxPerMm = dpi / 25.4;
      canvas.width = Math.round(210 * pxPerMm);
      canvas.height = Math.round(297 * pxPerMm);
      ctx.fillStyle = "#FFFFFF";
      ctx.fillRect(0, 0, canvas.width, canvas.height);

      const cardW = 85.6 * pxPerMm;
      const cardH = 54 * pxPerMm;
      const gap = 10 * pxPerMm;

      const drawSide = async (
        file: File | null,
        rot: number,
        x: number,
        y: number,
        label: string
      ) => {
        ctx.save();
        if (file) {
          const decoded = await fileToDrawableImage(file);
          try {
            ctx.filter = filterStr;
            ctx.beginPath();
            ctx.rect(x, y, cardW, cardH);
            ctx.clip();

            const trimRatio = cropTrimPct / 100;
            const sx = decoded.width * trimRatio;
            const sy = decoded.height * trimRatio;
            const sw = Math.max(1, decoded.width * (1 - 2 * trimRatio));
            const sh = Math.max(1, decoded.height * (1 - 2 * trimRatio));

            const swap = rot === 90 || rot === 270;
            const autoRot =
              autoAlign && rot === 0 && sh > sw ? 90 : rot;
            const finalSwap = autoRot === 90 || autoRot === 270;
            const effW = finalSwap ? sh : sw;
            const effH = finalSwap ? sw : sh;
            const scale =
              (autoAlign
                ? Math.max(cardW / effW, cardH / effH)
                : Math.min(cardW / effW, cardH / effH)) *
              (zoomPct / 100);
            const dw = sw * scale;
            const dh = sh * scale;

            ctx.translate(x + cardW / 2, y + cardH / 2);
            ctx.rotate((autoRot * Math.PI) / 180);
            ctx.drawImage(decoded.image, sx, sy, sw, sh, -dw / 2, -dh / 2, dw, dh);
          } finally {
            decoded.revoke();
          }
        } else {
          ctx.fillStyle = "#F6F0E4";
          ctx.fillRect(x, y, cardW, cardH);
          ctx.fillStyle = "#66635E";
          ctx.font = `${Math.round(11 * scaleForPrint)}px sans-serif`;
          ctx.textAlign = "center";
          ctx.fillText(label, x + cardW / 2, y + cardH / 2);
        }
        ctx.restore();

        if (showBorder) {
          ctx.strokeStyle = "rgba(42,42,42,0.35)";
          ctx.lineWidth = Math.max(1, scaleForPrint);
          ctx.strokeRect(x, y, cardW, cardH);
        }
      };

      if (idLayout === "stacked") {
        const x = (canvas.width - cardW) / 2;
        const y1 = 28 * pxPerMm;
        const y2 = y1 + cardH + gap;
        await drawSide(frontFile, frontRotate, x, y1, "ID Front Side");
        await drawSide(backFile, backRotate, x, y2, "ID Back Side");
      } else {
        const totalW = cardW * 2 + gap;
        const x1 = (canvas.width - totalW) / 2;
        const x2 = x1 + cardW + gap;
        const y = 35 * pxPerMm;
        await drawSide(frontFile, frontRotate, x1, y, "ID Front Side");
        await drawSide(backFile, backRotate, x2, y, "ID Back Side");
      }
    } else {
      canvas.width = Math.max(16, targetW);
      canvas.height = Math.max(16, targetH);
      ctx.fillStyle = "#FFFFFF";
      ctx.fillRect(0, 0, canvas.width, canvas.height);

      if (frontFile) {
        const decoded = await fileToDrawableImage(frontFile);
        try {
          ctx.filter = filterStr;
          const trimRatio = cropTrimPct / 100;
          const sx = decoded.width * trimRatio;
          const sy = decoded.height * trimRatio;
          const sw = Math.max(1, decoded.width * (1 - 2 * trimRatio));
          const sh = Math.max(1, decoded.height * (1 - 2 * trimRatio));

          const swap = frontRotate === 90 || frontRotate === 270;
          const effW = swap ? sh : sw;
          const effH = swap ? sw : sh;
          const scale =
            Math.min(canvas.width / effW, canvas.height / effH) *
            (zoomPct / 100);
          const dw = sw * scale;
          const dh = sh * scale;

          ctx.save();
          ctx.translate(canvas.width / 2, canvas.height / 2);
          ctx.rotate((frontRotate * Math.PI) / 180);
          ctx.drawImage(decoded.image, sx, sy, sw, sh, -dw / 2, -dh / 2, dw, dh);
          ctx.restore();
        } finally {
          decoded.revoke();
        }
      }
    }
  };

  useEffect(() => {
    let active = true;
    async function render() {
      const c = previewCanvasRef.current;
      if (!c || !active) return;
      try {
        await drawCanvas(c, 1);
      } catch {
        // ignore transient preview error
      }
    }
    render();
    return () => {
      active = false;
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [
    mode,
    frontFile,
    backFile,
    frontRotate,
    backRotate,
    idLayout,
    toneMode,
    brightnessPct,
    contrastPct,
    autoAlign,
    showBorder,
    zoomPct,
    cropTrimPct,
    targetW,
    targetH,
  ]);

  const encodeUnderMaxKb = async (
    canvas: HTMLCanvasElement,
    limitKb: number
  ): Promise<Blob> => {
    const targetBytes = limitKb * 1024;
    let low = 0.08;
    let high = 0.96;
    let best: Blob | null = null;
    for (let i = 0; i < 7; i++) {
      const mid = (low + high) / 2;
      const attempt = await new Promise<Blob | null>((resolve) =>
        canvas.toBlob((b) => resolve(b), "image/jpeg", mid)
      );
      if (!attempt) continue;
      best = attempt;
      if (attempt.size > targetBytes) high = mid;
      else low = mid;
    }
    if (!best) throw new Error("Failed to encode JPEG.");
    return best;
  };

  const handleProcess = async () => {
    if (files.length === 0) return;
    setIsProcessing(true);
    setError(null);
    setProgress(25);
    setResultInfo(null);

    try {
      const outCanvas = document.createElement("canvas");
      await drawCanvas(outCanvas, mode === "id-front-back" ? 2 : 1);
      setProgress(65);

      const effectiveLimitKb = mode === "gov-portal" ? maxKb : idMaxKb;
      const blob =
        effectiveLimitKb > 0
          ? await encodeUnderMaxKb(outCanvas, effectiveLimitKb)
          : await new Promise<Blob>((resolve, reject) =>
              outCanvas.toBlob(
                (b) => (b ? resolve(b) : reject(new Error("Encode failed."))),
                "image/jpeg",
                0.94
              )
            );

      setResultInfo(
        `Exported ${outCanvas.width}×${outCanvas.height} px · ${formatBytes(blob.size)}`
      );

      if (exportFmt === "jpeg" || mode === "gov-portal") {
        setProgress(100);
        downloadBlob(
          blob,
          mode === "id-front-back"
            ? "toolnest-id-front-back.jpg"
            : `toolnest-gov-${targetW}x${targetH}.jpg`
        );
      } else {
        const pdfDoc = await PDFDocument.create();
        const ptPerMm = 72 / 25.4;
        const page = pdfDoc.addPage([210 * ptPerMm, 297 * ptPerMm]);
        const embedded = await pdfDoc.embedJpg(await blob.arrayBuffer());
        page.drawImage(embedded, {
          x: 0,
          y: 0,
          width: page.getWidth(),
          height: page.getHeight(),
        });
        const pdfBytes = await pdfDoc.save();
        setProgress(100);
        downloadBlob(
          new Blob([pdfBytes as unknown as BlobPart], {
            type: "application/pdf",
          }),
          "toolnest-id-front-back.pdf"
        );
      }
    } catch (err) {
      setError(err instanceof Error ? err.message : "Export failed.");
    } finally {
      setIsProcessing(false);
    }
  };

  const handleDirectPrint = async () => {
    if (files.length === 0) return;
    setIsProcessing(true);
    setError(null);
    try {
      const outCanvas = document.createElement("canvas");
      await drawCanvas(outCanvas, mode === "id-front-back" ? 2 : 1);
      const dataUrl = outCanvas.toDataURL("image/jpeg", 0.95);
      const win = window.open("", "_blank", "width=900,height=700");
      if (!win) {
        setError("Pop-up blocked. Allow pop-ups to print directly.");
        return;
      }
      win.document.write(`<!doctype html>
<html>
<head>
  <title>ToolNest Print</title>
  <style>
    @page { size: A4 portrait; margin: 0; }
    body { margin: 0; display: flex; align-items: center; justify-content: center; background: #fff; }
    img { max-width: 100%; max-height: 100vh; object-fit: contain; }
  </style>
</head>
<body>
  <img src="${dataUrl}" onload="window.focus(); window.print();" />
</body>
</html>`);
      win.document.close();
    } catch (err) {
      setError(err instanceof Error ? err.message : "Print failed.");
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
        if (!frontFile) setFrontFile(next[0]);
        else if (!backFile) setBackFile(next[0]);
        else setFrontFile(next[0]);
        setProgress(0);
      }}
      onClear={() => {
        setFrontFile(null);
        setBackFile(null);
        setResultInfo(null);
        setError(null);
        setProgress(0);
      }}
      error={error}
      onError={setError}
      progress={progress}
      isProcessing={isProcessing}
      canProcess={files.length > 0}
      onProcess={handleProcess}
      processLabel={
        mode === "gov-portal"
          ? `Download JPG (≤${maxKb} KB)`
          : idMaxKb > 0
            ? `Download ${exportFmt.toUpperCase()} (≤${idMaxKb} KB)`
            : `Download ${exportFmt.toUpperCase()}`
      }
      optionsSlot={
        <div className="space-y-4">
          {/* Mode Selector */}
          <div className="grid grid-cols-2 gap-2">
            <button
              type="button"
              onClick={() => setMode("id-front-back")}
              className={`inline-flex h-10 items-center justify-center gap-1.5 rounded-full border text-xs font-semibold ${
                mode === "id-front-back"
                  ? "border-[#39DA68] bg-[#E6FAEC] text-[#1D5C30]"
                  : "border-[#2A2A2A]/12"
              }`}
            >
              <CreditCard className="h-3.5 w-3.5" />
              ID Front &amp; Back
            </button>
            <button
              type="button"
              onClick={() => setMode("gov-portal")}
              className={`inline-flex h-10 items-center justify-center gap-1.5 rounded-full border text-xs font-semibold ${
                mode === "gov-portal"
                  ? "border-[#39DA68] bg-[#E6FAEC] text-[#1D5C30]"
                  : "border-[#2A2A2A]/12"
              }`}
            >
              <FileCheck2 className="h-3.5 w-3.5" />
              Gov Upload Size
            </button>
          </div>

          {mode === "id-front-back" ? (
            <div className="space-y-3 rounded-[18px] bg-[#F6F0E4]/55 p-3.5">
              <p className="text-[11px] font-semibold uppercase tracking-[0.06em] text-[#2A2A2A]/70">
                ID Card Layout &amp; File Size
              </p>
              <div className="grid grid-cols-2 gap-2">
                <button
                  type="button"
                  onClick={() => setIdLayout("stacked")}
                  className={`h-9 rounded-full border text-xs font-semibold ${
                    idLayout === "stacked"
                      ? "border-[#39DA68] bg-[#E6FAEC] text-[#1D5C30]"
                      : "border-[#2A2A2A]/12 bg-white"
                  }`}
                >
                  Stacked
                </button>
                <button
                  type="button"
                  onClick={() => setIdLayout("side-by-side")}
                  className={`h-9 rounded-full border text-xs font-semibold ${
                    idLayout === "side-by-side"
                      ? "border-[#39DA68] bg-[#E6FAEC] text-[#1D5C30]"
                      : "border-[#2A2A2A]/12 bg-white"
                  }`}
                >
                  Side by Side
                </button>
              </div>

              <div className="grid grid-cols-2 gap-2">
                <button
                  type="button"
                  onClick={() => setExportFmt("pdf")}
                  className={`h-8 rounded-full border text-[11px] font-semibold ${
                    exportFmt === "pdf"
                      ? "border-[#39DA68] bg-[#E6FAEC] text-[#1D5C30]"
                      : "border-[#2A2A2A]/12 bg-white"
                  }`}
                >
                  PDF Format
                </button>
                <button
                  type="button"
                  onClick={() => setExportFmt("jpeg")}
                  className={`h-8 rounded-full border text-[11px] font-semibold ${
                    exportFmt === "jpeg"
                      ? "border-[#39DA68] bg-[#E6FAEC] text-[#1D5C30]"
                      : "border-[#2A2A2A]/12 bg-white"
                  }`}
                >
                  JPG Format
                </button>
              </div>

              <div className="flex items-center justify-between gap-2 pt-1">
                <span className="text-[11px] font-semibold text-[#2A2A2A]/75">
                  Max File Size (KB, 0=Auto)
                </span>
                <input
                  type="number"
                  min={0}
                  max={5000}
                  step={50}
                  value={idMaxKb}
                  onChange={(e) => setIdMaxKb(Number(e.target.value))}
                  className="h-8 w-24 rounded-full border border-[#2A2A2A]/12 bg-white px-3 text-xs font-semibold"
                />
              </div>
            </div>
          ) : (
            <div className="space-y-3 rounded-[18px] bg-[#F6F0E4]/55 p-3.5">
              <div>
                <label className="text-[11px] font-semibold uppercase tracking-[0.05em] text-[#2A2A2A]/70">
                  Gov Portal Preset
                </label>
                <select
                  value={govPresetId}
                  onChange={(e) => selectGovPreset(e.target.value)}
                  className="mt-1 h-9 w-full rounded-full border border-[#2A2A2A]/12 bg-white px-3 text-xs font-semibold"
                >
                  {GOV_PRESETS.map((p) => (
                    <option key={p.id} value={p.id}>
                      {p.label}
                    </option>
                  ))}
                </select>
              </div>

              <div className="grid grid-cols-3 gap-2">
                <div>
                  <span className="text-[10px] font-semibold text-[#2A2A2A]/65">
                    Width (px)
                  </span>
                  <input
                    type="number"
                    min={20}
                    max={4000}
                    value={targetW}
                    onChange={(e) => {
                      setGovPresetId("custom");
                      setTargetW(Number(e.target.value));
                    }}
                    className="mt-0.5 h-8 w-full rounded-full border border-[#2A2A2A]/12 bg-white px-2.5 text-xs font-semibold"
                  />
                </div>
                <div>
                  <span className="text-[10px] font-semibold text-[#2A2A2A]/65">
                    Height (px)
                  </span>
                  <input
                    type="number"
                    min={20}
                    max={4000}
                    value={targetH}
                    onChange={(e) => {
                      setGovPresetId("custom");
                      setTargetH(Number(e.target.value));
                    }}
                    className="mt-0.5 h-8 w-full rounded-full border border-[#2A2A2A]/12 bg-white px-2.5 text-xs font-semibold"
                  />
                </div>
                <div>
                  <span className="text-[10px] font-semibold text-[#2A2A2A]/65">
                    Max KB
                  </span>
                  <input
                    type="number"
                    min={5}
                    max={2000}
                    value={maxKb}
                    onChange={(e) => {
                      setGovPresetId("custom");
                      setMaxKb(Number(e.target.value));
                    }}
                    className="mt-0.5 h-8 w-full rounded-full border border-[#2A2A2A]/12 bg-white px-2.5 text-xs font-semibold"
                  />
                </div>
              </div>
            </div>
          )}

          {/* Direct Edit & Scan Adjustments */}
          <div className="space-y-2.5 rounded-[18px] bg-[#F6F0E4]/55 p-3.5">
            <div className="flex items-center gap-1.5 text-[11px] font-semibold uppercase tracking-[0.06em] text-[#2A2A2A]/75">
              <Sliders className="h-3.5 w-3.5 text-[#1D5C30]" />
              <span>Direct Image Edit</span>
            </div>

            <div className="grid grid-cols-2 gap-2">
              <button
                type="button"
                onClick={() => setToneMode("color")}
                className={`h-8 rounded-full border text-[11px] font-semibold ${
                  toneMode === "color"
                    ? "border-[#39DA68] bg-[#E6FAEC] text-[#1D5C30]"
                    : "border-[#2A2A2A]/12 bg-white"
                }`}
              >
                Original Color
              </button>
              <button
                type="button"
                onClick={() => setToneMode("bw-scan")}
                className={`h-8 rounded-full border text-[11px] font-semibold ${
                  toneMode === "bw-scan"
                    ? "border-[#39DA68] bg-[#E6FAEC] text-[#1D5C30]"
                    : "border-[#2A2A2A]/12 bg-white"
                }`}
              >
                B&amp;W Scan / Copy
              </button>
            </div>

            <div className="flex flex-wrap gap-3 pt-1 text-[11px] font-semibold">
              <label className="inline-flex items-center gap-1.5">
                <input
                  type="checkbox"
                  checked={autoAlign}
                  onChange={(e) => setAutoAlign(e.target.checked)}
                  className="accent-[#39DA68]"
                />
                Auto-Align &amp; Fill Card
              </label>
              <label className="inline-flex items-center gap-1.5">
                <input
                  type="checkbox"
                  checked={showBorder}
                  onChange={(e) => setShowBorder(e.target.checked)}
                  className="accent-[#39DA68]"
                />
                Show Card Border
              </label>
            </div>

            <div className="grid grid-cols-2 gap-2.5">
              <div>
                <div className="flex justify-between text-[10px] font-semibold text-[#2A2A2A]/70">
                  <span>Brightness</span>
                  <span>{brightnessPct}%</span>
                </div>
                <input
                  type="range"
                  min={70}
                  max={150}
                  step={5}
                  value={brightnessPct}
                  onChange={(e) => setBrightnessPct(Number(e.target.value))}
                  className="mt-1 w-full accent-[#39DA68]"
                />
              </div>
              <div>
                <div className="flex justify-between text-[10px] font-semibold text-[#2A2A2A]/70">
                  <span>Contrast</span>
                  <span>{contrastPct}%</span>
                </div>
                <input
                  type="range"
                  min={80}
                  max={160}
                  step={5}
                  value={contrastPct}
                  onChange={(e) => setContrastPct(Number(e.target.value))}
                  className="mt-1 w-full accent-[#39DA68]"
                />
              </div>
              <div>
                <div className="flex justify-between text-[10px] font-semibold text-[#2A2A2A]/70">
                  <span>Zoom</span>
                  <span>{zoomPct}%</span>
                </div>
                <input
                  type="range"
                  min={80}
                  max={180}
                  step={5}
                  value={zoomPct}
                  onChange={(e) => setZoomPct(Number(e.target.value))}
                  className="mt-1 w-full accent-[#39DA68]"
                />
              </div>
              <div>
                <div className="flex justify-between text-[10px] font-semibold text-[#2A2A2A]/70">
                  <span>Edge Crop</span>
                  <span>{cropTrimPct}%</span>
                </div>
                <input
                  type="range"
                  min={0}
                  max={25}
                  step={1}
                  value={cropTrimPct}
                  onChange={(e) => setCropTrimPct(Number(e.target.value))}
                  className="mt-1 w-full accent-[#39DA68]"
                />
              </div>
            </div>
          </div>

          {resultInfo && (
            <div className="rounded-[14px] bg-[#E6FAEC] px-3.5 py-2.5 text-xs font-semibold text-[#1D5C30]">
              {resultInfo}
            </div>
          )}

          <button
            type="button"
            onClick={handleDirectPrint}
            disabled={files.length === 0 || isProcessing}
            className="inline-flex h-11 w-full items-center justify-center gap-2 rounded-full border border-[#2A2A2A] bg-[#2A2A2A] px-5 text-xs font-semibold uppercase tracking-[0.08em] text-[#FCFCFC] transition-colors hover:bg-[#142619] disabled:cursor-not-allowed disabled:opacity-40"
          >
            <Printer className="h-4 w-4" />
            Print Directly (Select Printer)
          </button>
        </div>
      }
      previewSlot={
        <div className="space-y-4">
          {/* Connect Printer / Scanner Folder Strip */}
          <div className="rounded-[16px] border border-[#2A2A2A]/10 bg-[#E6FAEC]/45 p-3">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <div className="flex items-center gap-2">
                <FolderOpen className="h-4 w-4 text-[#1D5C30]" />
                <span className="text-xs font-semibold text-[#2A2A2A]">
                  {scannedFolderName
                    ? `Scanner Folder: ${scannedFolderName} (${scannedItems.length} scans)`
                    : "Connect Printer / Scanner Output Folder"}
                </span>
              </div>
              <div className="flex items-center gap-1.5">
                {scannedFolderName && (
                  <button
                    type="button"
                    onClick={() =>
                      dirHandleRef.current &&
                      loadScansFromHandle(dirHandleRef.current)
                    }
                    className="inline-flex items-center gap-1 rounded-full border border-[#2A2A2A]/12 bg-white px-3 py-1 text-[11px] font-semibold"
                  >
                    <RefreshCw className="h-3 w-3" />
                    Refresh
                  </button>
                )}
                <button
                  type="button"
                  onClick={connectScannerFolder}
                  className="inline-flex items-center gap-1 rounded-full bg-[#39DA68] px-3.5 py-1 text-[11px] font-semibold text-[#142619]"
                >
                  {scannedFolderName ? "Change Folder" : "Connect Folder"}
                </button>
              </div>
            </div>

            {scannedItems.length > 0 && (
              <div className="mt-3 space-y-2">
                <div className="flex items-center gap-2 text-[11px] font-semibold text-[#2A2A2A]/75">
                  <span>Click any scan to load into:</span>
                  <button
                    type="button"
                    onClick={() => setAssignSide("front")}
                    className={`rounded-full px-2.5 py-0.5 ${
                      assignSide === "front"
                        ? "bg-[#2A2A2A] text-white"
                        : "bg-white"
                    }`}
                  >
                    Front
                  </button>
                  {mode === "id-front-back" && (
                    <button
                      type="button"
                      onClick={() => setAssignSide("back")}
                      className={`rounded-full px-2.5 py-0.5 ${
                        assignSide === "back"
                          ? "bg-[#2A2A2A] text-white"
                          : "bg-white"
                      }`}
                    >
                      Back
                    </button>
                  )}
                </div>
                <div className="flex gap-2 overflow-x-auto pb-1">
                  {scannedItems.map((item) => (
                    <button
                      key={item.name}
                      type="button"
                      onClick={() => {
                        if (assignSide === "front" || mode === "gov-portal") {
                          setFrontFile(item.file);
                        } else {
                          setBackFile(item.file);
                        }
                      }}
                      className="shrink-0 overflow-hidden rounded-lg border border-[#2A2A2A]/15 bg-white p-1 hover:border-[#39DA68]"
                    >
                      {/* eslint-disable-next-line @next/next/no-img-element */}
                      <img
                        src={item.thumbUrl}
                        alt={item.name}
                        className="h-14 w-20 rounded object-cover"
                      />
                      <p className="mt-1 max-w-[80px] truncate text-[10px] font-medium">
                        {item.name}
                      </p>
                    </button>
                  ))}
                </div>
              </div>
            )}
          </div>

          {/* Front & Back / Camera Scan Controls */}
          <div className="grid gap-3 sm:grid-cols-2">
            <div className="rounded-[16px] border border-[#2A2A2A]/10 bg-[#F6F0E4]/45 p-3">
              <div className="flex items-center justify-between">
                <span className="text-xs font-semibold text-[#2A2A2A]">
                  {mode === "id-front-back" ? "ID Front Side" : "Photo / Doc"}
                </span>
                {frontFile && (
                  <button
                    type="button"
                    onClick={() => setFrontRotate((r) => (r + 90) % 360)}
                    className="inline-flex items-center gap-1 text-[11px] font-semibold text-[#1D5C30]"
                  >
                    <RotateCw className="h-3 w-3" />
                    {frontRotate}°
                  </button>
                )}
              </div>
              <div className="mt-2 flex gap-2">
                <label className="inline-flex flex-1 cursor-pointer items-center justify-center gap-1 rounded-full border border-[#2A2A2A]/12 bg-white py-1.5 text-[11px] font-semibold hover:bg-[#E6FAEC]">
                  <Upload className="h-3 w-3" />
                  {frontFile ? "Replace" : "Upload"}
                  <input
                    type="file"
                    accept="image/*"
                    className="sr-only"
                    onChange={(e) => {
                      const f = e.target.files?.[0];
                      if (f) setFrontFile(f);
                    }}
                  />
                </label>
                <button
                  type="button"
                  onClick={() => openCamera("front")}
                  className="inline-flex items-center justify-center gap-1 rounded-full border border-[#2A2A2A]/12 bg-white px-3 py-1.5 text-[11px] font-semibold hover:bg-[#E6FAEC]"
                >
                  <Camera className="h-3 w-3" />
                  Cam
                </button>
              </div>
            </div>

            {mode === "id-front-back" && (
              <div className="rounded-[16px] border border-[#2A2A2A]/10 bg-[#F6F0E4]/45 p-3">
                <div className="flex items-center justify-between">
                  <span className="text-xs font-semibold text-[#2A2A2A]">
                    ID Back Side
                  </span>
                  {backFile && (
                    <button
                      type="button"
                      onClick={() => setBackRotate((r) => (r + 90) % 360)}
                      className="inline-flex items-center gap-1 text-[11px] font-semibold text-[#1D5C30]"
                    >
                      <RotateCw className="h-3 w-3" />
                      {backRotate}°
                    </button>
                  )}
                </div>
                <div className="mt-2 flex gap-2">
                  <label className="inline-flex flex-1 cursor-pointer items-center justify-center gap-1 rounded-full border border-[#2A2A2A]/12 bg-white py-1.5 text-[11px] font-semibold hover:bg-[#E6FAEC]">
                    <Upload className="h-3 w-3" />
                    {backFile ? "Replace" : "Upload"}
                    <input
                      type="file"
                      accept="image/*"
                      className="sr-only"
                      onChange={(e) => {
                        const f = e.target.files?.[0];
                        if (f) setBackFile(f);
                      }}
                    />
                  </label>
                  <button
                    type="button"
                    onClick={() => openCamera("back")}
                    className="inline-flex items-center justify-center gap-1 rounded-full border border-[#2A2A2A]/12 bg-white px-3 py-1.5 text-[11px] font-semibold hover:bg-[#E6FAEC]"
                  >
                    <Camera className="h-3 w-3" />
                    Cam
                  </button>
                </div>
              </div>
            )}
          </div>

          {/* Live Camera Scanner Box */}
          {cameraTarget && (
            <div className="rounded-[18px] border border-[#39DA68] bg-[#142619] p-3 text-white">
              <div className="mb-2 flex items-center justify-between text-xs font-semibold">
                <span>Camera Scan ({cameraTarget.toUpperCase()})</span>
                <button type="button" onClick={stopCamera}>
                  <X className="h-4 w-4" />
                </button>
              </div>
              <video
                ref={videoRef}
                autoPlay
                playsInline
                className="max-h-56 w-full rounded-lg bg-black object-contain"
              />
              <button
                type="button"
                onClick={captureFromCamera}
                className="mt-2.5 h-9 w-full rounded-full bg-[#39DA68] text-xs font-semibold text-[#142619]"
              >
                Capture Scan
              </button>
            </div>
          )}

          {/* Live Output Preview */}
          <div className="flex flex-col items-center rounded-[18px] bg-[#F6F0E4]/55 p-4">
            <canvas
              ref={previewCanvasRef}
              className="max-h-[360px] w-auto rounded-lg border border-[#2A2A2A]/15 bg-white"
            />
            <p className="mt-2 text-xs text-[#2A2A2A]/65">
              {mode === "id-front-back"
                ? "A4 ID Card Front & Back Sheet (CR80 standard size)"
                : `Gov Upload Preview: ${targetW}×${targetH} px (≤${maxKb} KB)`}
            </p>
          </div>
        </div>
      }
    />
  );
}
