"use client";

import { useEffect, useRef, useState } from "react";
import { PDFDocument } from "pdf-lib";
import {
  ArrowDown,
  ArrowLeft,
  ArrowRight,
  ArrowUp,
  ChevronLeft,
  ChevronRight,
  Crop,
  ImagePlus,
  Loader2,
  Lock,
  Maximize2,
  Minimize2,
  PenTool,
  RotateCcw,
  RotateCw,
  Trash2,
  Unlock,
  Wand2,
  ZoomIn,
  ZoomOut,
} from "lucide-react";
import type { ToolItem } from "@/lib/tools";
import { ToolShell } from "@/components/ToolShell";
import {
  downloadBlob,
  getPdfDocumentOptions,
  loadPdfJs,
  removeSignaturePaperBackground,
  stripExtension,
} from "@/lib/file-helpers";

type ItemKind = "photo" | "signature";

interface PanPlacedItem {
  id: string;
  page: number;
  kind: ItemKind;
  label: string;
  rawDataUrl: string;
  processedDataUrl: string;
  x: number;
  y: number;
  w: number;
  h: number;
  rotation: number;
  locked?: boolean;
  cropX: number; // % from left+right (0..40)
  cropY: number; // % from top+bottom (0..40)
  cropRatio: "original" | "1:1" | "3.5:4.5" | "3:1";
  removeBg: boolean;
  bgThreshold: number;
}

async function processAssetImage(item: {
  rawDataUrl: string;
  rotation: number;
  cropX: number;
  cropY: number;
  cropRatio: "original" | "1:1" | "3.5:4.5" | "3:1";
  removeBg: boolean;
  bgThreshold: number;
}): Promise<string> {
  return new Promise((resolve) => {
    const img = new Image();
    img.onload = () => {
      let sx = Math.round((img.width * item.cropX) / 100);
      let sy = Math.round((img.height * item.cropY) / 100);
      let sw = Math.max(10, img.width - sx * 2);
      let sh = Math.max(10, img.height - sy * 2);

      if (item.cropRatio !== "original") {
        const [rw, rh] = item.cropRatio.split(":").map(Number);
        const targetAspect = rw / rh;
        const curAspect = sw / sh;
        if (curAspect > targetAspect) {
          const nextW = Math.round(sh * targetAspect);
          sx += Math.round((sw - nextW) / 2);
          sw = nextW;
        } else {
          const nextH = Math.round(sw / targetAspect);
          sy += Math.round((sh - nextH) / 2);
          sh = nextH;
        }
      }

      const workCanvas = document.createElement("canvas");
      workCanvas.width = sw;
      workCanvas.height = sh;
      const wctx = workCanvas.getContext("2d");
      if (!wctx) return resolve(item.rawDataUrl);
      wctx.drawImage(img, sx, sy, sw, sh, 0, 0, sw, sh);

      if (item.removeBg) {
        removeSignaturePaperBackground(wctx, sw, sh, item.bgThreshold);
      }

      // Bake rotation directly into the PNG so preview and PDF export match 1:1
      const deg = item.rotation % 360;
      if (!deg) {
        return resolve(workCanvas.toDataURL("image/png"));
      }
      const rad = (deg * Math.PI) / 180;
      const sin = Math.abs(Math.sin(rad));
      const cos = Math.abs(Math.cos(rad));
      const outW = Math.max(1, Math.round(sw * cos + sh * sin));
      const outH = Math.max(1, Math.round(sw * sin + sh * cos));
      const rotCanvas = document.createElement("canvas");
      rotCanvas.width = outW;
      rotCanvas.height = outH;
      const rctx = rotCanvas.getContext("2d");
      if (!rctx) return resolve(workCanvas.toDataURL("image/png"));
      rctx.translate(outW / 2, outH / 2);
      rctx.rotate(rad);
      rctx.drawImage(workCanvas, -sw / 2, -sh / 2);
      resolve(rotCanvas.toDataURL("image/png"));
    };
    img.onerror = () => resolve(item.rawDataUrl);
    img.src = item.rawDataUrl;
  });
}

async function renderRotatedPngBytes(
  dataUrl: string,
  rotationDeg = 0
): Promise<ArrayBuffer> {
  if (!rotationDeg || rotationDeg % 360 === 0) {
    const resp = await fetch(dataUrl);
    const blob = await resp.blob();
    if (blob.type === "image/png") return blob.arrayBuffer();
  }
  return new Promise((resolve, reject) => {
    const img = new Image();
    img.onload = () => {
      const rad = (rotationDeg * Math.PI) / 180;
      const sin = Math.abs(Math.sin(rad));
      const cos = Math.abs(Math.cos(rad));
      const outW = Math.max(1, Math.round(img.width * cos + img.height * sin));
      const outH = Math.max(1, Math.round(img.width * sin + img.height * cos));
      const canvas = document.createElement("canvas");
      canvas.width = outW;
      canvas.height = outH;
      const ctx = canvas.getContext("2d");
      if (!ctx) return reject(new Error("Canvas unavailable"));
      ctx.translate(outW / 2, outH / 2);
      ctx.rotate(rad);
      ctx.drawImage(img, -img.width / 2, -img.height / 2);
      canvas.toBlob((b) => {
        if (!b) return reject(new Error("PNG encode failed"));
        b.arrayBuffer().then(resolve, reject);
      }, "image/png");
    };
    img.onerror = () => reject(new Error("Image load failed"));
    img.src = dataUrl;
  });
}

export function PanFormEditorTool({ tool }: { tool: ToolItem }) {
  const [files, setFiles] = useState<File[]>([]);
  const [pagePreviewUrl, setPagePreviewUrl] = useState<string | null>(null);
  const [pageCount, setPageCount] = useState(0);
  const [currentPage, setCurrentPage] = useState(1);
  const [zoom, setZoom] = useState(1.0);
  const [isFullScreen, setIsFullScreen] = useState(false);

  const [items, setItems] = useState<PanPlacedItem[]>([]);
  const [selectedId, setSelectedId] = useState<string | null>(null);
  const [savedPhoto, setSavedPhoto] = useState<PanPlacedItem | null>(null);
  const [savedSignature, setSavedSignature] = useState<PanPlacedItem | null>(null);

  const stageRef = useRef<HTMLDivElement>(null);
  const [dragState, setDragState] = useState<{
    id: string;
    startX: number;
    startY: number;
    origX: number;
    origY: number;
  } | null>(null);

  const [error, setError] = useState<string | null>(null);
  const [progress, setProgress] = useState(0);
  const [isProcessing, setIsProcessing] = useState(false);
  const [isRenderingPdf, setIsRenderingPdf] = useState(false);

  const selectedItem = items.find((i) => i.id === selectedId) ?? null;
  const pageItems = items.filter((i) => i.page === currentPage);

  const loadPdfPage = async (file: File, pageNum: number) => {
    setIsRenderingPdf(true);
    try {
      const pdfjs = await loadPdfJs();
      const doc = await pdfjs.getDocument(
        getPdfDocumentOptions(await file.arrayBuffer())
      ).promise;
      setPageCount(doc.numPages);
      const clamped = Math.min(Math.max(1, pageNum), doc.numPages);
      setCurrentPage(clamped);

      const page = await doc.getPage(clamped);
      const viewport = page.getViewport({ scale: 1.6 });
      const canvas = document.createElement("canvas");
      canvas.width = viewport.width;
      canvas.height = viewport.height;
      const ctx = canvas.getContext("2d");
      if (ctx) {
        ctx.fillStyle = "#FFFFFF";
        ctx.fillRect(0, 0, canvas.width, canvas.height);
        await page.render({ canvasContext: ctx, viewport, canvas }).promise;
      }
      setPagePreviewUrl(canvas.toDataURL("image/png"));
    } finally {
      setIsRenderingPdf(false);
    }
  };

  useEffect(() => {
    const onMove = (e: PointerEvent) => {
      if (!dragState || !stageRef.current) return;
      const rect = stageRef.current.getBoundingClientRect();
      const nx = (e.clientX - rect.left) / rect.width;
      const ny = (e.clientY - rect.top) / rect.height;
      const dx = nx - dragState.startX;
      const dy = ny - dragState.startY;
      setItems((prev) =>
        prev.map((it) =>
          it.id === dragState.id
            ? {
                ...it,
                x: Math.max(0, Math.min(0.95, dragState.origX + dx)),
                y: Math.max(0, Math.min(0.95, dragState.origY + dy)),
              }
            : it
        )
      );
    };
    const onUp = () => setDragState(null);
    window.addEventListener("pointermove", onMove);
    window.addEventListener("pointerup", onUp);
    return () => {
      window.removeEventListener("pointermove", onMove);
      window.removeEventListener("pointerup", onUp);
    };
  }, [dragState]);

  const addUploadedItem = async (
    file: File,
    kind: ItemKind,
    presetSlot?: { x: number; y: number; w: number; h: number; label: string }
  ) => {
    const reader = new FileReader();
    reader.onload = async () => {
      if (typeof reader.result !== "string") return;
      const rawDataUrl = reader.result;
      const base: Omit<PanPlacedItem, "processedDataUrl"> = {
        id: `${kind}-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`,
        page: currentPage,
        kind,
        label: presetSlot?.label ?? (kind === "photo" ? "Applicant Photo" : "Signature"),
        rawDataUrl,
        x: presetSlot?.x ?? (kind === "photo" ? 0.04 : 0.62),
        y: presetSlot?.y ?? (kind === "photo" ? 0.14 : 0.42),
        w: presetSlot?.w ?? (kind === "photo" ? 0.15 : 0.24),
        h: presetSlot?.h ?? (kind === "photo" ? 0.13 : 0.07),
        rotation: 0,
        cropX: 0,
        cropY: 0,
        cropRatio: "original",
        removeBg: kind === "signature",
        bgThreshold: 65,
      };
      const processedDataUrl = await processAssetImage(base);
      const fullItem: PanPlacedItem = { ...base, processedDataUrl };
      setItems((prev) => [...prev, fullItem]);
      setSelectedId(fullItem.id);
      if (kind === "photo") setSavedPhoto(fullItem);
      else setSavedSignature(fullItem);
    };
    reader.readAsDataURL(file);
  };

  const placeSavedAsset = (asset: PanPlacedItem, targetPage = currentPage) => {
    const clone: PanPlacedItem = {
      ...asset,
      id: `${asset.kind}-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`,
      page: targetPage,
    };
    setItems((prev) => [...prev, clone]);
    setSelectedId(clone.id);
  };

  const copySelectedToAllPages = () => {
    if (!selectedItem || pageCount <= 1) return;
    const newClones: PanPlacedItem[] = [];
    for (let p = 1; p <= pageCount; p++) {
      if (p === selectedItem.page) continue;
      newClones.push({
        ...selectedItem,
        id: `${selectedItem.kind}-${p}-${Date.now()}-${Math.random().toString(36).slice(2, 5)}`,
        page: p,
      });
    }
    if (newClones.length > 0) {
      setItems((prev) => [...prev, ...newClones]);
    }
  };

  const updateSelectedItem = async (
    patch: Partial<
      Pick<
        PanPlacedItem,
        "label" | "x" | "y" | "w" | "h" | "rotation" | "locked" | "cropX" | "cropY" | "cropRatio" | "removeBg" | "bgThreshold"
      >
    >
  ) => {
    if (!selectedItem) return;
    const updated = { ...selectedItem, ...patch };
    const needsReprocess =
      "rotation" in patch ||
      "cropX" in patch ||
      "cropY" in patch ||
      "cropRatio" in patch ||
      "removeBg" in patch ||
      "bgThreshold" in patch;

    const processedDataUrl = needsReprocess
      ? await processAssetImage(updated)
      : updated.processedDataUrl;

    const updatedItem = { ...updated, processedDataUrl };
    setItems((prev) =>
      prev.map((it) => (it.id === selectedItem.id ? updatedItem : it))
    );
    if (updatedItem.kind === "photo") setSavedPhoto(updatedItem);
    else setSavedSignature(updatedItem);
  };

  const handleProcess = async () => {
    if (files.length === 0) return;
    setIsProcessing(true);
    setError(null);
    setProgress(20);
    try {
      const pdfBytes = await files[0].arrayBuffer();
      const pdfDoc = await PDFDocument.load(pdfBytes, { ignoreEncryption: true });
      const pages = pdfDoc.getPages();

      for (let i = 0; i < items.length; i++) {
        const item = items[i];
        const page = pages[item.page - 1];
        if (!page) continue;
        const { width, height } = page.getSize();
        const resp = await fetch(item.processedDataUrl);
        const pngBytes = await resp.arrayBuffer();
        const embedded = await pdfDoc.embedPng(pngBytes);

        // Exact object-contain placement matching browser preview 1:1
        const boxW = item.w * width;
        const boxH = item.h * height;
        const boxX = item.x * width;
        const boxY = height - (item.y + item.h) * height;
        const scale = Math.min(boxW / embedded.width, boxH / embedded.height);
        const drawW = embedded.width * scale;
        const drawH = embedded.height * scale;

        page.drawImage(embedded, {
          x: boxX + (boxW - drawW) / 2,
          y: boxY + (boxH - drawH) / 2,
          width: drawW,
          height: drawH,
        });
        setProgress(25 + ((i + 1) / Math.max(1, items.length)) * 65);
      }

      const outBytes = await pdfDoc.save();
      setProgress(100);
      downloadBlob(
        new Blob([outBytes as unknown as BlobPart], { type: "application/pdf" }),
        `${stripExtension(files[0].name)}-pan-ready.pdf`
      );
    } catch (err) {
      setError(err instanceof Error ? err.message : "Failed to export PAN PDF.");
    } finally {
      setIsProcessing(false);
    }
  };

  return (
    <ToolShell
      tool={tool}
      files={files}
      multiple={false}
      onAddFiles={(next) => {
        const f = next[0];
        if (!f) return;
        setFiles([f]);
        setItems([]);
        setSelectedId(null);
        setError(null);
        loadPdfPage(f, 1).catch((e) =>
          setError(e instanceof Error ? e.message : "Could not open PDF.")
        );
      }}
      onClear={() => {
        setFiles([]);
        setPagePreviewUrl(null);
        setItems([]);
        setSelectedId(null);
        setError(null);
        setProgress(0);
      }}
      error={error}
      onError={setError}
      progress={progress}
      isProcessing={isProcessing}
      onProcess={handleProcess}
      processLabel="Download PAN Form PDF"
      optionsSlot={
        <div className="space-y-4">
          {/* Quick Upload Buttons for PAN Form */}
          <div className="space-y-2 rounded-[18px] bg-[#F6F0E4]/55 p-3.5">
            <p className="text-[11px] font-bold uppercase tracking-[0.06em] text-[#1D5C30]">
              Add Photo &amp; Signature to Form
            </p>
            <div className="grid grid-cols-1 gap-2">
              <label className="flex cursor-pointer items-center justify-center gap-2 rounded-full bg-[#39DA68] px-4 py-2 text-xs font-semibold text-[#142619]">
                <ImagePlus className="h-4 w-4" />
                Upload Photo (Left / Box 1)
                <input
                  type="file"
                  accept="image/png,image/jpeg,image/webp"
                  className="sr-only"
                  onChange={(e) => {
                    const f = e.target.files?.[0];
                    if (f) {
                      addUploadedItem(f, "photo", {
                        x: 0.035,
                        y: 0.145,
                        w: 0.155,
                        h: 0.13,
                        label: "Photo 1 (Left)",
                      });
                    }
                    e.target.value = "";
                  }}
                />
              </label>

              <label className="flex cursor-pointer items-center justify-center gap-2 rounded-full border border-[#2A2A2A]/15 bg-white px-4 py-2 text-xs font-semibold text-[#2A2A2A]">
                <ImagePlus className="h-4 w-4" />
                Upload Photo 2 (Right Box)
                <input
                  type="file"
                  accept="image/png,image/jpeg,image/webp"
                  className="sr-only"
                  onChange={(e) => {
                    const f = e.target.files?.[0];
                    if (f) {
                      addUploadedItem(f, "photo", {
                        x: 0.805,
                        y: 0.145,
                        w: 0.155,
                        h: 0.13,
                        label: "Photo 2 (Right)",
                      });
                    }
                    e.target.value = "";
                  }}
                />
              </label>

              <label className="flex cursor-pointer items-center justify-center gap-2 rounded-full border border-[#39DA68] bg-[#E6FAEC] px-4 py-2 text-xs font-semibold text-[#1D5C30]">
                <PenTool className="h-4 w-4" />
                Upload Signature (Auto Remove BG)
                <input
                  type="file"
                  accept="image/png,image/jpeg,image/webp"
                  className="sr-only"
                  onChange={(e) => {
                    const f = e.target.files?.[0];
                    if (f) {
                      addUploadedItem(f, "signature", {
                        x: 0.52,
                        y: 0.41,
                        w: 0.36,
                        h: 0.065,
                        label: "Signature",
                      });
                    }
                    e.target.value = "";
                  }}
                />
              </label>
            </div>

            {(savedPhoto || savedSignature) && (
              <div className="space-y-1.5 border-t border-[#2A2A2A]/10 pt-2.5">
                <p className="text-[10px] font-bold uppercase tracking-[0.06em] text-[#2A2A2A]/65">
                  Reuse on Page {currentPage} (No Re-upload)
                </p>
                <div className="flex flex-wrap gap-1.5">
                  {savedPhoto && (
                    <button
                      type="button"
                      onClick={() => placeSavedAsset(savedPhoto, currentPage)}
                      className="rounded-full border border-[#39DA68] bg-[#E6FAEC] px-3 py-1 text-[11px] font-semibold text-[#1D5C30]"
                    >
                      + Place Saved Photo
                    </button>
                  )}
                  {savedSignature && (
                    <button
                      type="button"
                      onClick={() => placeSavedAsset(savedSignature, currentPage)}
                      className="rounded-full border border-[#39DA68] bg-[#E6FAEC] px-3 py-1 text-[11px] font-semibold text-[#1D5C30]"
                    >
                      + Place Saved Signature
                    </button>
                  )}
                </div>
              </div>
            )}
          </div>

          {/* Selected Photo / Signature Rotate, Crop & BG Removal */}
          {selectedItem ? (
            <div className="space-y-3 rounded-[18px] bg-[#E6FAEC]/70 p-3.5">
              <div className="flex items-center justify-between gap-2">
                <input
                  type="text"
                  value={selectedItem.label}
                  onChange={(e) => updateSelectedItem({ label: e.target.value })}
                  aria-label="Rename item"
                  className="h-7 w-32 rounded-full border border-[#39DA68]/40 bg-white px-2.5 text-[11px] font-bold text-[#1D5C30]"
                />
                <div className="flex items-center gap-2">
                  {pageCount > 1 && (
                    <button
                      type="button"
                      onClick={copySelectedToAllPages}
                      className="rounded-full border border-[#39DA68] bg-white px-2.5 py-0.5 text-[10px] font-semibold text-[#1D5C30]"
                    >
                      Copy to All {pageCount} Pages
                    </button>
                  )}
                  <button
                    type="button"
                    onClick={() =>
                      updateSelectedItem({ locked: !selectedItem.locked })
                    }
                    className={`inline-flex items-center gap-1 rounded-full border px-2.5 py-0.5 text-[10px] font-semibold ${
                      selectedItem.locked
                        ? "border-[#39DA68] bg-[#39DA68] text-[#142619]"
                        : "border-[#2A2A2A]/15 bg-white text-[#2A2A2A]"
                    }`}
                    title="Lock position to prevent accidental tablet touches"
                  >
                    {selectedItem.locked ? (
                      <>
                        <Lock className="h-3 w-3" /> Locked
                      </>
                    ) : (
                      <>
                        <Unlock className="h-3 w-3" /> Lock
                      </>
                    )}
                  </button>
                  <button
                    type="button"
                    onClick={() => {
                      setItems((prev) => prev.filter((i) => i.id !== selectedItem.id));
                      setSelectedId(null);
                    }}
                    className="text-red-600 hover:text-red-700"
                    title="Delete item"
                  >
                    <Trash2 className="h-4 w-4" />
                  </button>
                </div>
              </div>

              {/* Size + Quick Increase / Decrease */}
              <div className="space-y-2">
                <div className="flex items-center justify-between">
                  <span className="text-[10px] font-bold uppercase text-[#1D5C30]">
                    Size (Scale Both)
                  </span>
                  <div className="flex items-center gap-1.5">
                    <button
                      type="button"
                      onClick={() =>
                        updateSelectedItem({
                          w: Math.max(0.03, +(selectedItem.w * 0.9).toFixed(3)),
                          h: Math.max(0.02, +(selectedItem.h * 0.9).toFixed(3)),
                        })
                      }
                      className="inline-flex h-7 items-center gap-1 rounded-full border border-[#2A2A2A]/15 bg-white px-2.5 text-[11px] font-bold"
                    >
                      <ZoomOut className="h-3 w-3" /> Zoom Out
                    </button>
                    <button
                      type="button"
                      onClick={() =>
                        updateSelectedItem({
                          w: Math.min(0.98, +(selectedItem.w * 1.12).toFixed(3)),
                          h: Math.min(0.98, +(selectedItem.h * 1.12).toFixed(3)),
                        })
                      }
                      className="inline-flex h-7 items-center gap-1 rounded-full bg-[#39DA68] px-2.5 text-[11px] font-bold text-[#142619]"
                    >
                      <ZoomIn className="h-3 w-3" /> Zoom In
                    </button>
                  </div>
                </div>
                <div className="grid grid-cols-2 gap-2">
                  <div>
                    <span className="text-[10px] font-semibold">
                      Width {Math.round(selectedItem.w * 100)}%
                    </span>
                    <input
                      type="range"
                      min={4}
                      max={100}
                      value={Math.round(selectedItem.w * 100)}
                      onChange={(e) =>
                        updateSelectedItem({ w: Number(e.target.value) / 100 })
                      }
                      className="w-full accent-[#39DA68]"
                    />
                  </div>
                  <div>
                    <span className="text-[10px] font-semibold">
                      Height {Math.round(selectedItem.h * 100)}%
                    </span>
                    <input
                      type="range"
                      min={3}
                      max={100}
                      value={Math.round(selectedItem.h * 100)}
                      onChange={(e) =>
                        updateSelectedItem({ h: Number(e.target.value) / 100 })
                      }
                      className="w-full accent-[#39DA68]"
                    />
                  </div>
                </div>
              </div>

              {/* X / Y Axis Position + Tablet Nudge Arrows */}
              <div className="space-y-2 border-t border-[#2A2A2A]/10 pt-2">
                <div className="flex items-center justify-between">
                  <span className="text-[10px] font-bold uppercase text-[#1D5C30]">
                    X / Y Axis Position
                  </span>
                  <div className="flex items-center gap-1">
                    <button
                      type="button"
                      onClick={() =>
                        updateSelectedItem({
                          x: Math.max(0, +(selectedItem.x - 0.01).toFixed(3)),
                        })
                      }
                      className="flex h-7 w-7 items-center justify-center rounded-full border border-[#2A2A2A]/15 bg-white"
                      title="Move Left"
                    >
                      <ArrowLeft className="h-3.5 w-3.5" />
                    </button>
                    <button
                      type="button"
                      onClick={() =>
                        updateSelectedItem({
                          y: Math.max(0, +(selectedItem.y - 0.01).toFixed(3)),
                        })
                      }
                      className="flex h-7 w-7 items-center justify-center rounded-full border border-[#2A2A2A]/15 bg-white"
                      title="Move Up"
                    >
                      <ArrowUp className="h-3.5 w-3.5" />
                    </button>
                    <button
                      type="button"
                      onClick={() =>
                        updateSelectedItem({
                          y: Math.min(0.96, +(selectedItem.y + 0.01).toFixed(3)),
                        })
                      }
                      className="flex h-7 w-7 items-center justify-center rounded-full border border-[#2A2A2A]/15 bg-white"
                      title="Move Down"
                    >
                      <ArrowDown className="h-3.5 w-3.5" />
                    </button>
                    <button
                      type="button"
                      onClick={() =>
                        updateSelectedItem({
                          x: Math.min(0.96, +(selectedItem.x + 0.01).toFixed(3)),
                        })
                      }
                      className="flex h-7 w-7 items-center justify-center rounded-full border border-[#2A2A2A]/15 bg-white"
                      title="Move Right"
                    >
                      <ArrowRight className="h-3.5 w-3.5" />
                    </button>
                  </div>
                </div>
                <div className="grid grid-cols-2 gap-2">
                  <div>
                    <span className="text-[10px] font-semibold">
                      X Axis {Math.round(selectedItem.x * 100)}%
                    </span>
                    <input
                      type="range"
                      min={0}
                      max={95}
                      value={Math.round(selectedItem.x * 100)}
                      onChange={(e) =>
                        updateSelectedItem({ x: Number(e.target.value) / 100 })
                      }
                      className="w-full accent-[#39DA68]"
                    />
                  </div>
                  <div>
                    <span className="text-[10px] font-semibold">
                      Y Axis {Math.round(selectedItem.y * 100)}%
                    </span>
                    <input
                      type="range"
                      min={0}
                      max={95}
                      value={Math.round(selectedItem.y * 100)}
                      onChange={(e) =>
                        updateSelectedItem({ y: Number(e.target.value) / 100 })
                      }
                      className="w-full accent-[#39DA68]"
                    />
                  </div>
                </div>
              </div>

              {/* Rotate */}
              <div>
                <div className="flex items-center justify-between">
                  <span className="text-[10px] font-semibold">
                    Rotate ({selectedItem.rotation}°)
                  </span>
                  <div className="flex gap-1">
                    <button
                      type="button"
                      onClick={() =>
                        updateSelectedItem({
                          rotation: (selectedItem.rotation - 90 + 360) % 360,
                        })
                      }
                      className="inline-flex items-center gap-0.5 rounded-full border border-[#2A2A2A]/15 bg-white px-2 py-0.5 text-[10px] font-semibold"
                    >
                      <RotateCcw className="h-2.5 w-2.5" />
                      -90°
                    </button>
                    <button
                      type="button"
                      onClick={() =>
                        updateSelectedItem({
                          rotation: (selectedItem.rotation + 90) % 360,
                        })
                      }
                      className="inline-flex items-center gap-0.5 rounded-full border border-[#2A2A2A]/15 bg-white px-2 py-0.5 text-[10px] font-semibold"
                    >
                      <RotateCw className="h-2.5 w-2.5" />
                      +90°
                    </button>
                  </div>
                </div>
                <input
                  type="range"
                  min={0}
                  max={360}
                  value={selectedItem.rotation}
                  onChange={(e) =>
                    updateSelectedItem({ rotation: Number(e.target.value) })
                  }
                  className="mt-1 w-full accent-[#39DA68]"
                />
              </div>

              {/* Crop */}
              <div className="space-y-1.5 border-t border-[#2A2A2A]/10 pt-2">
                <div className="flex items-center gap-1.5 text-[10px] font-bold uppercase text-[#1D5C30]">
                  <Crop className="h-3 w-3" />
                  <span>Crop Photo / Signature</span>
                </div>
                <div className="flex flex-wrap gap-1">
                  {(["original", "1:1", "3.5:4.5", "3:1"] as const).map((r) => (
                    <button
                      key={r}
                      type="button"
                      onClick={() => updateSelectedItem({ cropRatio: r })}
                      className={`rounded-full border px-2 py-0.5 text-[10px] font-semibold ${
                        selectedItem.cropRatio === r
                          ? "border-[#39DA68] bg-[#39DA68] text-[#142619]"
                          : "border-[#2A2A2A]/15 bg-white"
                      }`}
                    >
                      {r}
                    </button>
                  ))}
                </div>
                <div className="grid grid-cols-2 gap-2">
                  <div>
                    <span className="text-[10px] font-semibold">
                      Trim Sides ({selectedItem.cropX}%)
                    </span>
                    <input
                      type="range"
                      min={0}
                      max={35}
                      value={selectedItem.cropX}
                      onChange={(e) =>
                        updateSelectedItem({ cropX: Number(e.target.value) })
                      }
                      className="w-full accent-[#39DA68]"
                    />
                  </div>
                  <div>
                    <span className="text-[10px] font-semibold">
                      Trim Top/Bot ({selectedItem.cropY}%)
                    </span>
                    <input
                      type="range"
                      min={0}
                      max={35}
                      value={selectedItem.cropY}
                      onChange={(e) =>
                        updateSelectedItem({ cropY: Number(e.target.value) })
                      }
                      className="w-full accent-[#39DA68]"
                    />
                  </div>
                </div>
              </div>

              {/* Auto Remove Background */}
              <div className="space-y-1.5 border-t border-[#2A2A2A]/10 pt-2">
                <label className="inline-flex items-center gap-2 text-xs font-semibold">
                  <Wand2 className="h-3.5 w-3.5 text-[#1D5C30]" />
                  <input
                    type="checkbox"
                    checked={selectedItem.removeBg}
                    onChange={(e) =>
                      updateSelectedItem({ removeBg: e.target.checked })
                    }
                    className="accent-[#39DA68]"
                  />
                  Auto Remove Background
                </label>
                {selectedItem.removeBg && (
                  <div>
                    <div className="flex justify-between text-[10px] font-semibold">
                      <span>Cleanup Sensitivity</span>
                      <span>{selectedItem.bgThreshold}%</span>
                    </div>
                    <input
                      type="range"
                      min={10}
                      max={95}
                      value={selectedItem.bgThreshold}
                      onChange={(e) =>
                        updateSelectedItem({ bgThreshold: Number(e.target.value) })
                      }
                      className="w-full accent-[#39DA68]"
                    />
                  </div>
                )}
              </div>
            </div>
          ) : (
            <p className="text-xs text-[#2A2A2A]/65">
              Upload your PAN PDF, then add Photo &amp; Signature to crop, rotate, and position them.
            </p>
          )}
        </div>
      }
      previewSlot={
        isRenderingPdf && !pagePreviewUrl ? (
          <div className="flex h-64 flex-col items-center justify-center gap-3 rounded-[18px] bg-[#0B2035]/80 text-sm text-[#9FB0C3]">
            <Loader2 className="h-8 w-8 animate-spin text-[#12E6A8]" />
            <span className="font-semibold text-white">Rendering PAN PDF...</span>
            <span className="text-xs opacity-75">Decoding form graphics &amp; pages locally</span>
          </div>
        ) : !pagePreviewUrl ? (
          <div className="flex h-60 items-center justify-center rounded-[18px] bg-[#F6F0E4]/45 text-sm text-[#2A2A2A]/60">
            Upload a PAN CR-01 / 49A PDF to place, crop, and rotate photos &amp; signature.
          </div>
        ) : (
          <div
            className={
              isFullScreen
                ? "fixed inset-0 z-50 flex flex-col bg-[#0D1117] p-4 sm:p-6"
                : "relative space-y-3"
            }
          >
            {isRenderingPdf && (
              <div className="absolute inset-0 z-20 flex flex-col items-center justify-center gap-2 rounded-2xl bg-[#03101F]/70 backdrop-blur-xs">
                <Loader2 className="h-7 w-7 animate-spin text-[#12E6A8]" />
                <span className="text-xs font-semibold text-white">Loading page...</span>
              </div>
            )}
            <div className="flex items-center justify-between rounded-t-2xl bg-[#1B222C] px-4 py-2 text-white">
              <span className="text-xs font-bold text-[#12E6A8]">
                PAN Form Studio — Drag Photo or Signature to Adjust
              </span>
              <div className="flex flex-wrap items-center gap-2">
                <button
                  type="button"
                  onClick={() => setZoom((z) => Math.max(0.7, +(z - 0.15).toFixed(2)))}
                  className="inline-flex h-7 items-center gap-1 rounded bg-white/10 px-2 text-[11px] font-semibold"
                  title="Zoom Out"
                >
                  <ZoomOut className="h-3.5 w-3.5" /> Zoom Out
                </button>
                <span className="text-[11px] font-semibold text-white/80">
                  {Math.round(zoom * 100)}%
                </span>
                <button
                  type="button"
                  onClick={() => setZoom((z) => Math.min(2.0, +(z + 0.15).toFixed(2)))}
                  className="inline-flex h-7 items-center gap-1 rounded bg-white/10 px-2 text-[11px] font-semibold"
                  title="Zoom In"
                >
                  <ZoomIn className="h-3.5 w-3.5" /> Zoom In
                </button>
                {pageCount > 1 && (
                  <div className="flex items-center gap-1">
                    <button
                      type="button"
                      disabled={currentPage <= 1}
                      onClick={() =>
                        files[0] && loadPdfPage(files[0], currentPage - 1)
                      }
                      className="flex h-7 w-7 items-center justify-center rounded bg-white/10 disabled:opacity-35"
                    >
                      <ChevronLeft className="h-4 w-4" />
                    </button>
                    <span className="text-xs font-semibold">
                      {currentPage}/{pageCount}
                    </span>
                    <button
                      type="button"
                      disabled={currentPage >= pageCount}
                      onClick={() =>
                        files[0] && loadPdfPage(files[0], currentPage + 1)
                      }
                      className="flex h-7 w-7 items-center justify-center rounded bg-white/10 disabled:opacity-35"
                    >
                      <ChevronRight className="h-4 w-4" />
                    </button>
                  </div>
                )}
                <button
                  type="button"
                  onClick={() => setIsFullScreen((f) => !f)}
                  className="inline-flex h-7 items-center gap-1 rounded bg-white/15 px-2.5 text-xs font-semibold"
                >
                  {isFullScreen ? (
                    <>
                      <Minimize2 className="h-3.5 w-3.5" /> Exit
                    </>
                  ) : (
                    <>
                      <Maximize2 className="h-3.5 w-3.5" /> Full Screen
                    </>
                  )}
                </button>
              </div>
            </div>

            <div className="flex-1 overflow-auto rounded-b-2xl bg-[#0D1117] p-3 touch-pan-y">
              <div
                ref={stageRef}
                onPointerDown={() => setSelectedId(null)}
                style={{ width: `${Math.round(zoom * 100)}%` }}
                className="relative mx-auto select-none overflow-hidden rounded-lg bg-white shadow-2xl"
              >
                {/* eslint-disable-next-line @next/next/no-img-element */}
                <img
                  src={pagePreviewUrl}
                  alt={`PAN PDF Page ${currentPage}`}
                  className="block h-auto w-full pointer-events-none"
                />

                {pageItems.map((item) => {
                  const isSel = item.id === selectedId;
                  return (
                    /* eslint-disable-next-line @next/next/no-img-element */
                    <img
                      key={item.id}
                      src={item.processedDataUrl}
                      alt={item.label}
                      draggable={false}
                      onPointerDown={(e) => {
                        e.stopPropagation();
                        setSelectedId(item.id);
                        if (item.locked || !stageRef.current) return;
                        const rect = stageRef.current.getBoundingClientRect();
                        setDragState({
                          id: item.id,
                          startX: (e.clientX - rect.left) / rect.width,
                          startY: (e.clientY - rect.top) / rect.height,
                          origX: item.x,
                          origY: item.y,
                        });
                      }}
                      style={{
                        left: `${item.x * 100}%`,
                        top: `${item.y * 100}%`,
                        width: `${item.w * 100}%`,
                        height: `${item.h * 100}%`,
                      }}
                      className={`absolute object-contain ${
                        item.locked
                          ? "cursor-pointer touch-pan-y"
                          : isSel
                            ? "cursor-move touch-none ring-2 ring-[#39DA68]"
                            : "cursor-pointer touch-pan-y ring-1 ring-[#2A2A2A]/20"
                      }`}
                    />
                  );
                })}
              </div>
            </div>
          </div>
        )
      }
    />
  );
}
