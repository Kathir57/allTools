"use client";

import { useRef, useState } from "react";
import { PDFDocument, StandardFonts, degrees, rgb } from "pdf-lib";
import {
  ChevronLeft,
  ChevronRight,
  Edit3,
  Eraser,
  Highlighter,
  ImagePlus,
  Layers,
  Loader2,
  Maximize2,
  Minimize2,
  MousePointer,
  PenTool,
  RotateCcw,
  RotateCw,
  Square,
  Trash2,
  Type,
  Undo2,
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

type EditorTool =
  | "edit-text"
  | "select"
  | "text"
  | "highlight"
  | "rect"
  | "whiteout"
  | "draw"
  | "signature"
  | "image";

type MatchedFontFamily = "helvetica" | "times" | "courier";

interface PdfTextSpan {
  id: string;
  page: number; // 1-indexed
  originalText: string;
  editedText: string;
  // Normalized 0..1 coordinates from top-left for UI overlay
  nx: number;
  ny: number;
  nw: number;
  nh: number;
  // Exact PDF points (from bottom-left) for pdf-lib export
  pdfX: number;
  pdfY: number;
  pdfW: number;
  pdfH: number;
  fontSizePt: number;
  fontFamily: MatchedFontFamily;
  isBold: boolean;
  isItalic: boolean;
  color: string;
  bgColor: string;
}

interface BaseAnnotation {
  id: string;
  page: number;
  type:
    | "text"
    | "highlight"
    | "rect"
    | "whiteout"
    | "draw"
    | "signature"
    | "image";
  color: string;
}

interface TextAnnotation extends BaseAnnotation {
  type: "text";
  x: number;
  y: number;
  text: string;
  fontSize: number;
}

interface BoxAnnotation extends BaseAnnotation {
  type: "highlight" | "rect" | "whiteout";
  x: number;
  y: number;
  w: number;
  h: number;
}

interface DrawAnnotation extends BaseAnnotation {
  type: "draw";
  points: { x: number; y: number }[];
  strokeWidth: number;
}

interface SignatureAnnotation extends BaseAnnotation {
  type: "signature";
  x: number;
  y: number;
  w: number;
  h: number;
  dataUrl: string;
  rotation?: number;
}

interface ImageAnnotation extends BaseAnnotation {
  type: "image";
  x: number;
  y: number;
  w: number;
  h: number;
  dataUrl: string;
  coverBg: boolean;
  rotation?: number;
}

type Annotation =
  | TextAnnotation
  | BoxAnnotation
  | DrawAnnotation
  | SignatureAnnotation
  | ImageAnnotation;

interface FormFieldItem {
  name: string;
  value: string;
}

function hexToRgbTuple(hex: string): [number, number, number] {
  const clean = hex.replace("#", "");
  const r = parseInt(clean.slice(0, 2), 16) / 255 || 0;
  const g = parseInt(clean.slice(2, 4), 16) / 255 || 0;
  const b = parseInt(clean.slice(4, 6), 16) / 255 || 0;
  return [r, g, b];
}

function rgbToHex(r: number, g: number, b: number): string {
  return (
    "#" +
    [r, g, b].map((v) => Math.max(0, Math.min(255, v)).toString(16).padStart(2, "0")).join("")
  );
}

async function removeSignatureBackground(
  dataUrl: string,
  sensitivity = 65
): Promise<string> {
  return new Promise((resolve) => {
    const img = new Image();
    img.onload = () => {
      const canvas = document.createElement("canvas");
      canvas.width = img.width;
      canvas.height = img.height;
      const ctx = canvas.getContext("2d");
      if (!ctx) return resolve(dataUrl);
      ctx.drawImage(img, 0, 0);
      removeSignaturePaperBackground(ctx, canvas.width, canvas.height, sensitivity);
      resolve(canvas.toDataURL("image/png"));
    };
    img.onerror = () => resolve(dataUrl);
    img.src = dataUrl;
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
    img.onload = async () => {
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

function detectFontStyle(fontName: string, cssFamily: string): {
  fontFamily: MatchedFontFamily;
  isBold: boolean;
  isItalic: boolean;
} {
  const combined = `${fontName} ${cssFamily}`.toLowerCase();
  const isBold =
    combined.includes("bold") ||
    combined.includes("black") ||
    combined.includes("heavy") ||
    combined.includes("semibold") ||
    combined.includes("700");
  const isItalic =
    combined.includes("italic") ||
    combined.includes("oblique") ||
    combined.includes("slant");

  let fontFamily: MatchedFontFamily = "helvetica";
  if (
    combined.includes("times") ||
    combined.includes("serif") && !combined.includes("sans-serif") ||
    combined.includes("georgia") ||
    combined.includes("garamond")
  ) {
    fontFamily = "times";
  } else if (
    combined.includes("courier") ||
    combined.includes("mono") ||
    combined.includes("consolas")
  ) {
    fontFamily = "courier";
  }

  return { fontFamily, isBold, isItalic };
}

export function PdfEditorTool({ tool }: { tool: ToolItem }) {
  const [files, setFiles] = useState<File[]>([]);
  const [pagePreviewUrl, setPagePreviewUrl] = useState<string | null>(null);
  const [pageCount, setPageCount] = useState(0);
  const [currentPage, setCurrentPage] = useState(1);
  const [zoom, setZoom] = useState(1.2);
  const [isFullScreen, setIsFullScreen] = useState(false);
  const [uploadedImgUrl, setUploadedImgUrl] = useState<string | null>(null);
  const [coverImageBg, setCoverImageBg] = useState(true);

  const [activeTool, setActiveTool] = useState<EditorTool>("edit-text");
  const [activeColor, setActiveColor] = useState("#2A2A2A");
  const [fontSize, setFontSize] = useState(16);

  // Extracted editable PDF text spans
  const [pdfSpans, setPdfSpans] = useState<PdfTextSpan[]>([]);
  const [selectedSpanId, setSelectedSpanId] = useState<string | null>(null);

  // Freeform annotations
  const [annotations, setAnnotations] = useState<Annotation[]>([]);
  const [selectedId, setSelectedId] = useState<string | null>(null);

  const nextIdRef = useRef(1);
  const makeId = (prefix: string) => `${prefix}-${nextIdRef.current++}`;

  const stageRef = useRef<HTMLDivElement>(null);
  const [dragState, setDragState] = useState<{
    mode: "create-box" | "create-draw" | "move";
    id: string;
    startX: number;
    startY: number;
    origX?: number;
    origY?: number;
  } | null>(null);

  // Signature pad & upload
  const sigCanvasRef = useRef<HTMLCanvasElement>(null);
  const [isSigning, setIsSigning] = useState(false);
  const [sigDataUrl, setSigDataUrl] = useState<string | null>(null);
  const [rawSigUploadUrl, setRawSigUploadUrl] = useState<string | null>(null);
  const [sigAutoRemoveBg, setSigAutoRemoveBg] = useState(true);
  const [sigThreshold, setSigThreshold] = useState(65);

  // Document options
  const [watermark, setWatermark] = useState("");
  const [addPageNumbers, setAddPageNumbers] = useState(false);
  const [formFields, setFormFields] = useState<FormFieldItem[]>([]);

  const [error, setError] = useState<string | null>(null);
  const [progress, setProgress] = useState(0);
  const [isProcessing, setIsProcessing] = useState(false);
  const [isRenderingPdf, setIsRenderingPdf] = useState(false);

  const loadPageAndText = async (
    file: File,
    pageNum: number,
    existingSpans?: PdfTextSpan[]
  ) => {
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
    const baseVp = page.getViewport({ scale: 1 });
    const renderScale = 1.6;
    const viewport = page.getViewport({ scale: renderScale });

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

    // Extract text spans for this page if not already extracted
    const currentSpans = existingSpans ?? pdfSpans;
    const alreadyHasPage = currentSpans.some((s) => s.page === clamped);
    if (!alreadyHasPage) {
      const textContent = await page.getTextContent();
      const styles = textContent.styles as Record<
        string,
        { fontFamily?: string }
      >;

      const extracted: PdfTextSpan[] = [];
      textContent.items.forEach((rawItem, idx) => {
        if (!("str" in rawItem) || !rawItem.str.trim()) return;
        const t = rawItem.transform as number[];
        const pdfX = t[4];
        const pdfY = t[5];
        const fontSizePt = Math.max(6, Math.hypot(t[2], t[3]) || Math.hypot(t[0], t[1]) || 10);
        const pdfW = Math.max(rawItem.width || fontSizePt * 0.6 * rawItem.str.length, 8);
        const pdfH = Math.max(rawItem.height || fontSizePt, fontSizePt);

        // Convert PDF bottom-left coords to top-left normalized 0..1 coords
        const nx = Math.max(0, pdfX / baseVp.width);
        const topPdfY = baseVp.height - pdfY - pdfH * 0.85;
        const ny = Math.max(0, topPdfY / baseVp.height);
        const nw = Math.min(1 - nx, pdfW / baseVp.width);
        const nh = Math.min(1 - ny, (pdfH * 1.15) / baseVp.height);

        // Sample darkest pixel in text box for ink color & corner pixel for bg color
        let inkColor = "#111111";
        let bgColor = "#FFFFFF";
        if (ctx) {
          const sx = Math.min(canvas.width - 2, Math.max(0, Math.round(nx * canvas.width)));
          const sy = Math.min(canvas.height - 2, Math.max(0, Math.round(ny * canvas.height)));
          const sw = Math.max(2, Math.min(canvas.width - sx, Math.round(nw * canvas.width)));
          const sh = Math.max(2, Math.min(canvas.height - sy, Math.round(nh * canvas.height)));
          try {
            const bgPixel = ctx.getImageData(sx, sy, 1, 1).data;
            bgColor = rgbToHex(bgPixel[0], bgPixel[1], bgPixel[2]);

            const boxData = ctx.getImageData(sx, sy, sw, sh).data;
            let minLum = 999;
            let bestR = 17;
            let bestG = 17;
            let bestB = 17;
            for (let p = 0; p < boxData.length; p += 16) {
              const r = boxData[p];
              const g = boxData[p + 1];
              const b = boxData[p + 2];
              const lum = 0.299 * r + 0.587 * g + 0.114 * b;
              if (lum < minLum) {
                minLum = lum;
                bestR = r;
                bestG = g;
                bestB = b;
              }
            }
            if (minLum < 200) {
              inkColor = rgbToHex(bestR, bestG, bestB);
            }
          } catch {
            // fallback to default colors
          }
        }

        const styleObj = styles?.[rawItem.fontName];
        const { fontFamily, isBold, isItalic } = detectFontStyle(
          rawItem.fontName || "",
          styleObj?.fontFamily || ""
        );

        extracted.push({
          id: `span-p${clamped}-${idx}`,
          page: clamped,
          originalText: rawItem.str,
          editedText: rawItem.str,
          nx,
          ny,
          nw,
          nh,
          pdfX,
          pdfY,
          pdfW,
          pdfH,
          fontSizePt,
          fontFamily,
          isBold,
          isItalic,
          color: inkColor,
          bgColor,
        });
      });

      setPdfSpans((prev) => [...prev, ...extracted]);
    }
    } finally {
      setIsRenderingPdf(false);
    }
  };

  const handleAddFiles = async (next: File[]) => {
    const file = next[0];
    if (!file) return;
    setFiles([file]);
    setPdfSpans([]);
    setSelectedSpanId(null);
    setAnnotations([]);
    setSelectedId(null);
    setError(null);
    setProgress(0);

    try {
      await loadPageAndText(file, 1, []);

      const pdfDoc = await PDFDocument.load(await file.arrayBuffer());
      const form = pdfDoc.getForm();
      const fields = form.getFields();
      const extracted: FormFieldItem[] = [];
      for (const f of fields) {
        try {
          const tf = form.getTextField(f.getName());
          extracted.push({ name: f.getName(), value: tf.getText() ?? "" });
        } catch {
          // skip non-text fields
        }
      }
      setFormFields(extracted);
    } catch (err) {
      setError(err instanceof Error ? err.message : "Could not load PDF.");
    }
  };

  const getNormCoords = (e: React.PointerEvent) => {
    const el = stageRef.current;
    if (!el) return { x: 0, y: 0 };
    const rect = el.getBoundingClientRect();
    return {
      x: Math.min(1, Math.max(0, (e.clientX - rect.left) / rect.width)),
      y: Math.min(1, Math.max(0, (e.clientY - rect.top) / rect.height)),
    };
  };

  const handleStagePointerDown = (e: React.PointerEvent<HTMLDivElement>) => {
    if (!pagePreviewUrl) return;
    if (activeTool === "edit-text") {
      setSelectedSpanId(null);
      return;
    }

    const { x, y } = getNormCoords(e);

    if (activeTool === "text") {
      const id = makeId("txt");
      const newAnn: TextAnnotation = {
        id,
        page: currentPage,
        type: "text",
        x,
        y,
        text: "New text",
        fontSize,
        color: activeColor,
      };
      setAnnotations((prev) => [...prev, newAnn]);
      setSelectedId(id);
      setActiveTool("select");
      return;
    }

    if (activeTool === "signature") {
      if (!sigDataUrl) {
        setError(
          "Draw a signature in the Options panel first, then click the PDF to place it."
        );
        return;
      }
      const id = makeId("sig");
      const newSig: SignatureAnnotation = {
        id,
        page: currentPage,
        type: "signature",
        x: Math.max(0, x - 0.12),
        y: Math.max(0, y - 0.04),
        w: 0.24,
        h: 0.08,
        color: activeColor,
        dataUrl: sigDataUrl,
      };
      setAnnotations((prev) => [...prev, newSig]);
      setSelectedId(id);
      setActiveTool("select");
      return;
    }

    if (activeTool === "image") {
      if (!uploadedImgUrl) {
        setError(
          "Upload a replacement image in the Options panel (or toolbar) first, then click the PDF to place it."
        );
        return;
      }
      const id = makeId("img");
      const newImg: ImageAnnotation = {
        id,
        page: currentPage,
        type: "image",
        x: Math.max(0, x - 0.12),
        y: Math.max(0, y - 0.06),
        w: 0.24,
        h: 0.12,
        color: activeColor,
        dataUrl: uploadedImgUrl,
        coverBg: coverImageBg,
      };
      setAnnotations((prev) => [...prev, newImg]);
      setSelectedId(id);
      setActiveTool("select");
      return;
    }

    if (
      activeTool === "highlight" ||
      activeTool === "rect" ||
      activeTool === "whiteout"
    ) {
      const id = makeId("box");
      const box: BoxAnnotation = {
        id,
        page: currentPage,
        type: activeTool,
        x,
        y,
        w: 0.01,
        h: 0.01,
        color:
          activeTool === "highlight"
            ? "#FDE047"
            : activeTool === "whiteout"
              ? "#FFFFFF"
              : activeColor,
      };
      setAnnotations((prev) => [...prev, box]);
      setSelectedId(id);
      setDragState({ mode: "create-box", id, startX: x, startY: y });
      return;
    }

    if (activeTool === "draw") {
      const id = makeId("draw");
      const stroke: DrawAnnotation = {
        id,
        page: currentPage,
        type: "draw",
        points: [{ x, y }],
        color: activeColor,
        strokeWidth: 2.5,
      };
      setAnnotations((prev) => [...prev, stroke]);
      setSelectedId(id);
      setDragState({ mode: "create-draw", id, startX: x, startY: y });
      return;
    }

    setSelectedId(null);
  };

  const handleStagePointerMove = (e: React.PointerEvent<HTMLDivElement>) => {
    if (!dragState) return;
    const { x, y } = getNormCoords(e);

    if (dragState.mode === "create-box") {
      const bx = Math.min(dragState.startX, x);
      const by = Math.min(dragState.startY, y);
      const bw = Math.max(0.01, Math.abs(x - dragState.startX));
      const bh = Math.max(0.01, Math.abs(y - dragState.startY));
      setAnnotations((prev) =>
        prev.map((a) =>
          a.id === dragState.id &&
          (a.type === "highlight" || a.type === "rect" || a.type === "whiteout")
            ? { ...a, x: bx, y: by, w: bw, h: bh }
            : a
        )
      );
    } else if (dragState.mode === "create-draw") {
      setAnnotations((prev) =>
        prev.map((a) =>
          a.id === dragState.id && a.type === "draw"
            ? { ...a, points: [...a.points, { x, y }] }
            : a
        )
      );
    } else if (dragState.mode === "move") {
      const dx = x - dragState.startX;
      const dy = y - dragState.startY;
      setAnnotations((prev) =>
        prev.map((a) => {
          if (a.id !== dragState.id || a.type === "draw") return a;
          return {
            ...a,
            x: Math.min(0.95, Math.max(0, (dragState.origX ?? a.x) + dx)),
            y: Math.min(0.95, Math.max(0, (dragState.origY ?? a.y) + dy)),
          };
        })
      );
    }
  };

  const handleStagePointerUp = () => setDragState(null);

  // Signature pad helpers
  const clearSignature = () => {
    const canvas = sigCanvasRef.current;
    if (!canvas) return;
    const ctx = canvas.getContext("2d");
    if (!ctx) return;
    ctx.clearRect(0, 0, canvas.width, canvas.height);
    setSigDataUrl(null);
  };

  const startSigDraw = (e: React.PointerEvent<HTMLCanvasElement>) => {
    const canvas = sigCanvasRef.current;
    if (!canvas) return;
    const ctx = canvas.getContext("2d");
    if (!ctx) return;
    const rect = canvas.getBoundingClientRect();
    ctx.beginPath();
    ctx.moveTo(
      ((e.clientX - rect.left) / rect.width) * canvas.width,
      ((e.clientY - rect.top) / rect.height) * canvas.height
    );
    setIsSigning(true);
  };

  const moveSigDraw = (e: React.PointerEvent<HTMLCanvasElement>) => {
    if (!isSigning) return;
    const canvas = sigCanvasRef.current;
    if (!canvas) return;
    const ctx = canvas.getContext("2d");
    if (!ctx) return;
    const rect = canvas.getBoundingClientRect();
    ctx.lineWidth = 2.5;
    ctx.lineCap = "round";
    ctx.strokeStyle = "#1E293B";
    ctx.lineTo(
      ((e.clientX - rect.left) / rect.width) * canvas.width,
      ((e.clientY - rect.top) / rect.height) * canvas.height
    );
    ctx.stroke();
  };

  const endSigDraw = () => {
    if (!isSigning) return;
    setIsSigning(false);
    if (sigCanvasRef.current) {
      setSigDataUrl(sigCanvasRef.current.toDataURL("image/png"));
    }
  };

  const handleProcess = async () => {
    if (files.length === 0) return;
    setIsProcessing(true);
    setError(null);
    setProgress(15);

    try {
      const pdfDoc = await PDFDocument.load(await files[0].arrayBuffer());
      const fonts = {
        "helvetica-false-false": await pdfDoc.embedFont(StandardFonts.Helvetica),
        "helvetica-true-false": await pdfDoc.embedFont(StandardFonts.HelveticaBold),
        "helvetica-false-true": await pdfDoc.embedFont(StandardFonts.HelveticaOblique),
        "helvetica-true-true": await pdfDoc.embedFont(StandardFonts.HelveticaBoldOblique),
        "times-false-false": await pdfDoc.embedFont(StandardFonts.TimesRoman),
        "times-true-false": await pdfDoc.embedFont(StandardFonts.TimesRomanBold),
        "times-false-true": await pdfDoc.embedFont(StandardFonts.TimesRomanItalic),
        "times-true-true": await pdfDoc.embedFont(StandardFonts.TimesRomanBoldItalic),
        "courier-false-false": await pdfDoc.embedFont(StandardFonts.Courier),
        "courier-true-false": await pdfDoc.embedFont(StandardFonts.CourierBold),
        "courier-false-true": await pdfDoc.embedFont(StandardFonts.CourierOblique),
        "courier-true-true": await pdfDoc.embedFont(StandardFonts.CourierBoldOblique),
      } as const;

      const pages = pdfDoc.getPages();

      // 1. Apply edited PDF text spans (cover original & draw matched font/size/color)
      const modifiedSpans = pdfSpans.filter(
        (s) => s.editedText !== s.originalText
      );
      for (const span of modifiedSpans) {
        const page =
          pages[Math.min(Math.max(0, span.page - 1), pages.length - 1)];
        const [bgR, bgG, bgB] = hexToRgbTuple(span.bgColor);
        const [r, g, b] = hexToRgbTuple(span.color);
        const fontKey =
          `${span.fontFamily}-${span.isBold}-${span.isItalic}` as keyof typeof fonts;
        const matchedFont = fonts[fontKey] ?? fonts["helvetica-false-false"];

        // Cover original text cleanly with background-matched rectangle
        page.drawRectangle({
          x: Math.max(0, span.pdfX - 1),
          y: Math.max(0, span.pdfY - span.fontSizePt * 0.25),
          width: span.pdfW + 3,
          height: span.pdfH * 1.25,
          color: rgb(bgR, bgG, bgB),
        });

        if (span.editedText.length > 0) {
          page.drawText(span.editedText, {
            x: span.pdfX,
            y: span.pdfY,
            size: span.fontSizePt,
            font: matchedFont,
            color: rgb(r, g, b),
          });
        }
      }

      setProgress(45);

      // 2. Apply freeform annotations
      const boldFont = fonts["helvetica-true-false"];
      for (let i = 0; i < annotations.length; i++) {
        const ann = annotations[i];
        const page =
          pages[Math.min(Math.max(0, ann.page - 1), pages.length - 1)];
        const { width, height } = page.getSize();
        const [r, g, b] = hexToRgbTuple(ann.color);

        if (ann.type === "text") {
          page.drawText(ann.text, {
            x: ann.x * width,
            y: height - ann.y * height - ann.fontSize,
            size: ann.fontSize,
            font: boldFont,
            color: rgb(r, g, b),
          });
        } else if (ann.type === "highlight") {
          page.drawRectangle({
            x: ann.x * width,
            y: height - (ann.y + ann.h) * height,
            width: ann.w * width,
            height: ann.h * height,
            color: rgb(1, 0.9, 0.25),
            opacity: 0.45,
          });
        } else if (ann.type === "whiteout") {
          page.drawRectangle({
            x: ann.x * width,
            y: height - (ann.y + ann.h) * height,
            width: ann.w * width,
            height: ann.h * height,
            color: rgb(1, 1, 1),
          });
        } else if (ann.type === "rect") {
          page.drawRectangle({
            x: ann.x * width,
            y: height - (ann.y + ann.h) * height,
            width: ann.w * width,
            height: ann.h * height,
            borderColor: rgb(r, g, b),
            borderWidth: 2,
          });
        } else if (ann.type === "draw" && ann.points.length > 1) {
          for (let p = 1; p < ann.points.length; p++) {
            const p1 = ann.points[p - 1];
            const p2 = ann.points[p];
            page.drawLine({
              start: { x: p1.x * width, y: height - p1.y * height },
              end: { x: p2.x * width, y: height - p2.y * height },
              thickness: ann.strokeWidth,
              color: rgb(r, g, b),
            });
          }
        } else if (ann.type === "signature") {
          const pngBytes = await renderRotatedPngBytes(
            ann.dataUrl,
            ann.rotation ?? 0
          );
          const embeddedSig = await pdfDoc.embedPng(pngBytes);
          page.drawImage(embeddedSig, {
            x: ann.x * width,
            y: height - (ann.y + ann.h) * height,
            width: ann.w * width,
            height: ann.h * height,
          });
        } else if (ann.type === "image") {
          if (ann.coverBg) {
            page.drawRectangle({
              x: ann.x * width,
              y: height - (ann.y + ann.h) * height,
              width: ann.w * width,
              height: ann.h * height,
              color: rgb(1, 1, 1),
            });
          }
          const pngBytes = await renderRotatedPngBytes(
            ann.dataUrl,
            ann.rotation ?? 0
          );
          const embeddedImg = await pdfDoc.embedPng(pngBytes);
          page.drawImage(embeddedImg, {
            x: ann.x * width,
            y: height - (ann.y + ann.h) * height,
            width: ann.w * width,
            height: ann.h * height,
          });
        }
        setProgress(45 + ((i + 1) / Math.max(1, annotations.length)) * 35);
      }

      if (watermark.trim()) {
        for (const p of pages) {
          const sz = p.getSize();
          p.drawText(watermark, {
            x: sz.width * 0.2,
            y: sz.height * 0.45,
            size: 42,
            font: boldFont,
            color: rgb(0.5, 0.5, 0.5),
            opacity: 0.22,
            rotate: degrees(35),
          });
        }
      }

      if (addPageNumbers) {
        pages.forEach((p, idx) => {
          const sz = p.getSize();
          p.drawText(`Page ${idx + 1} of ${pages.length}`, {
            x: sz.width / 2 - 35,
            y: 20,
            size: 10,
            font: boldFont,
            color: rgb(0.35, 0.35, 0.35),
          });
        });
      }

      if (formFields.length > 0) {
        const form = pdfDoc.getForm();
        for (const item of formFields) {
          try {
            form.getTextField(item.name).setText(item.value);
          } catch {
            // ignore
          }
        }
      }

      const outBytes = await pdfDoc.save();
      setProgress(100);
      downloadBlob(
        new Blob([outBytes as unknown as BlobPart], { type: "application/pdf" }),
        `${stripExtension(files[0].name)}-edited.pdf`
      );
    } catch (err) {
      setError(err instanceof Error ? err.message : "PDF export failed.");
    } finally {
      setIsProcessing(false);
    }
  };

  const selectedSpan =
    pdfSpans.find((s) => s.id === selectedSpanId) ?? null;
  const selectedAnn = annotations.find((a) => a.id === selectedId) ?? null;
  const pageAnnotations = annotations.filter((a) => a.page === currentPage);
  const pageSpans = pdfSpans.filter((s) => s.page === currentPage);
  const modifiedCount = pdfSpans.filter(
    (s) => s.editedText !== s.originalText
  ).length;

  return (
    <ToolShell
      tool={tool}
      files={files}
      multiple={false}
      onAddFiles={handleAddFiles}
      onClear={() => {
        setFiles([]);
        setPagePreviewUrl(null);
        setPageCount(0);
        setPdfSpans([]);
        setSelectedSpanId(null);
        setAnnotations([]);
        setSelectedId(null);
        setFormFields([]);
        clearSignature();
        setError(null);
        setProgress(0);
      }}
      error={error}
      onError={setError}
      progress={progress}
      isProcessing={isProcessing}
      onProcess={handleProcess}
      processLabel={
        modifiedCount > 0
          ? `Save Edited PDF (${modifiedCount} text edits)`
          : "Save Edited PDF"
      }
      optionsSlot={
        <div className="space-y-4">
          {selectedSpan && (
            <div className="space-y-2.5 rounded-[18px] bg-[#E6FAEC]/80 p-3.5">
              <div className="flex items-center justify-between">
                <p className="text-[11px] font-semibold uppercase tracking-[0.06em] text-[#1D5C30]">
                  Editing PDF Text (Style Matched)
                </p>
                {selectedSpan.editedText !== selectedSpan.originalText && (
                  <button
                    type="button"
                    onClick={() =>
                      setPdfSpans((prev) =>
                        prev.map((s) =>
                          s.id === selectedSpan.id
                            ? { ...s, editedText: s.originalText }
                            : s
                        )
                      )
                    }
                    className="text-[11px] font-semibold text-[#1D5C30] underline"
                  >
                    Reset
                  </button>
                )}
              </div>
              <input
                type="text"
                value={selectedSpan.editedText}
                onChange={(e) => {
                  const val = e.target.value;
                  setPdfSpans((prev) =>
                    prev.map((s) =>
                      s.id === selectedSpan.id ? { ...s, editedText: val } : s
                    )
                  );
                }}
                className="h-10 w-full rounded-full border border-[#2A2A2A]/15 bg-white px-4 text-xs font-semibold"
              />
              <div className="flex flex-wrap items-center gap-2 text-[11px] text-[#2A2A2A]/75">
                <select
                  value={selectedSpan.fontFamily}
                  onChange={(e) => {
                    const fam = e.target.value as MatchedFontFamily;
                    setPdfSpans((prev) =>
                      prev.map((s) =>
                        s.id === selectedSpan.id
                          ? { ...s, fontFamily: fam }
                          : s
                      )
                    );
                  }}
                  className="h-7 rounded-full border border-[#2A2A2A]/15 bg-white px-2.5 text-[11px] font-semibold"
                >
                  <option value="helvetica">Sans (Helvetica)</option>
                  <option value="times">Serif (Times)</option>
                  <option value="courier">Mono (Courier)</option>
                </select>
                <button
                  type="button"
                  onClick={() =>
                    setPdfSpans((prev) =>
                      prev.map((s) =>
                        s.id === selectedSpan.id
                          ? { ...s, isBold: !s.isBold }
                          : s
                      )
                    )
                  }
                  className={`h-7 rounded-full border px-2.5 font-bold ${
                    selectedSpan.isBold
                      ? "border-[#39DA68] bg-white text-[#1D5C30]"
                      : "border-[#2A2A2A]/15 bg-white/60"
                  }`}
                >
                  B
                </button>
                <button
                  type="button"
                  onClick={() =>
                    setPdfSpans((prev) =>
                      prev.map((s) =>
                        s.id === selectedSpan.id
                          ? { ...s, isItalic: !s.isItalic }
                          : s
                      )
                    )
                  }
                  className={`h-7 rounded-full border px-2.5 italic ${
                    selectedSpan.isItalic
                      ? "border-[#39DA68] bg-white text-[#1D5C30]"
                      : "border-[#2A2A2A]/15 bg-white/60"
                  }`}
                >
                  I
                </button>
                <input
                  type="number"
                  min={5}
                  max={72}
                  step="0.5"
                  value={Number(selectedSpan.fontSizePt.toFixed(1))}
                  onChange={(e) => {
                    const sz = Number(e.target.value);
                    setPdfSpans((prev) =>
                      prev.map((s) =>
                        s.id === selectedSpan.id
                          ? { ...s, fontSizePt: sz }
                          : s
                      )
                    );
                  }}
                  className="h-7 w-14 rounded-full border border-[#2A2A2A]/15 bg-white px-2 text-[11px] font-semibold"
                />
                <input
                  type="color"
                  value={selectedSpan.color}
                  onChange={(e) => {
                    const c = e.target.value;
                    setPdfSpans((prev) =>
                      prev.map((s) =>
                        s.id === selectedSpan.id ? { ...s, color: c } : s
                      )
                    );
                  }}
                  className="h-7 w-8 cursor-pointer rounded border border-[#2A2A2A]/15"
                />
                <button
                  type="button"
                  onClick={() => setIsFullScreen((f) => !f)}
                  title={isFullScreen ? "Exit Full Screen" : "Full Screen"}
                  className="inline-flex h-8 items-center gap-1 rounded-full bg-[#2A2A2A] px-3 text-[11px] font-semibold text-white"
                >
                  {isFullScreen ? (
                    <>
                      <Minimize2 className="h-3.5 w-3.5" />
                      Exit
                    </>
                  ) : (
                    <>
                      <Maximize2 className="h-3.5 w-3.5" />
                      Full Screen
                    </>
                  )}
                </button>
                {isFullScreen && (
                  <button
                    type="button"
                    onClick={handleProcess}
                    disabled={isProcessing}
                    className="inline-flex h-8 items-center rounded-full bg-[#39DA68] px-3.5 text-[11px] font-semibold text-[#142619]"
                  >
                    Save PDF
                  </button>
                )}
              </div>
            </div>
          )}

          {selectedAnn && selectedAnn.type === "text" && (
            <div className="space-y-2 rounded-[18px] bg-[#E6FAEC]/70 p-3.5">
              <p className="text-[11px] font-semibold uppercase tracking-[0.06em] text-[#1D5C30]">
                Added Text
              </p>
              <input
                type="text"
                value={selectedAnn.text}
                onChange={(e) => {
                  const val = e.target.value;
                  setAnnotations((prev) =>
                    prev.map((a) =>
                      a.id === selectedAnn.id && a.type === "text"
                        ? { ...a, text: val }
                        : a
                    )
                  );
                }}
                className="h-9 w-full rounded-full border border-[#2A2A2A]/15 bg-white px-3.5 text-xs font-medium"
              />
            </div>
          )}

          {selectedAnn &&
            (selectedAnn.type === "image" || selectedAnn.type === "signature") && (
              <div className="space-y-2.5 rounded-[18px] bg-[#E6FAEC]/70 p-3.5">
                <div className="flex items-center justify-between">
                  <p className="text-[11px] font-semibold uppercase tracking-[0.06em] text-[#1D5C30]">
                    {selectedAnn.type === "signature"
                      ? "Selected Signature"
                      : "Selected Photo / Image"}
                  </p>
                  <span className="text-[11px] font-bold text-[#1D5C30]">
                    {selectedAnn.rotation ?? 0}°
                  </span>
                </div>
                <div className="grid grid-cols-2 gap-2">
                  <div>
                    <span className="text-[10px] font-semibold">Width %</span>
                    <input
                      type="range"
                      min={5}
                      max={95}
                      value={Math.round(selectedAnn.w * 100)}
                      onChange={(e) => {
                        const nw = Number(e.target.value) / 100;
                        setAnnotations((prev) =>
                          prev.map((a) =>
                            a.id === selectedAnn.id &&
                            (a.type === "image" || a.type === "signature")
                              ? { ...a, w: nw }
                              : a
                          )
                        );
                      }}
                      className="w-full accent-[#39DA68]"
                    />
                  </div>
                  <div>
                    <span className="text-[10px] font-semibold">Height %</span>
                    <input
                      type="range"
                      min={4}
                      max={95}
                      value={Math.round(selectedAnn.h * 100)}
                      onChange={(e) => {
                        const nh = Number(e.target.value) / 100;
                        setAnnotations((prev) =>
                          prev.map((a) =>
                            a.id === selectedAnn.id &&
                            (a.type === "image" || a.type === "signature")
                              ? { ...a, h: nh }
                              : a
                          )
                        );
                      }}
                      className="w-full accent-[#39DA68]"
                    />
                  </div>
                </div>
                <div>
                  <div className="flex items-center justify-between">
                    <span className="text-[10px] font-semibold">Rotate Angle</span>
                    <div className="flex gap-1">
                      <button
                        type="button"
                        onClick={() =>
                          setAnnotations((prev) =>
                            prev.map((a) =>
                              a.id === selectedAnn.id &&
                              (a.type === "image" || a.type === "signature")
                                ? { ...a, rotation: (((a.rotation ?? 0) - 90) + 360) % 360 }
                                : a
                            )
                          )
                        }
                        className="inline-flex items-center gap-0.5 rounded-full border border-[#2A2A2A]/15 bg-white px-2 py-0.5 text-[10px] font-semibold"
                      >
                        <RotateCcw className="h-2.5 w-2.5" />
                        -90°
                      </button>
                      <button
                        type="button"
                        onClick={() =>
                          setAnnotations((prev) =>
                            prev.map((a) =>
                              a.id === selectedAnn.id &&
                              (a.type === "image" || a.type === "signature")
                                ? { ...a, rotation: ((a.rotation ?? 0) + 90) % 360 }
                                : a
                            )
                          )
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
                    value={selectedAnn.rotation ?? 0}
                    onChange={(e) => {
                      const rot = Number(e.target.value);
                      setAnnotations((prev) =>
                        prev.map((a) =>
                          a.id === selectedAnn.id &&
                          (a.type === "image" || a.type === "signature")
                            ? { ...a, rotation: rot }
                            : a
                        )
                      );
                    }}
                    className="mt-1 w-full accent-[#39DA68]"
                  />
                </div>
                {selectedAnn.type === "image" && (
                  <label className="inline-flex items-center gap-2 text-xs font-semibold">
                    <input
                      type="checkbox"
                      checked={selectedAnn.coverBg}
                      onChange={(e) => {
                        const checked = e.target.checked;
                        setAnnotations((prev) =>
                          prev.map((a) =>
                            a.id === selectedAnn.id && a.type === "image"
                              ? { ...a, coverBg: checked }
                              : a
                          )
                        );
                      }}
                      className="accent-[#39DA68]"
                    />
                    White background behind image (replace old image)
                  </label>
                )}
              </div>
            )}

          <div className="space-y-2 rounded-[16px] bg-[#F6F0E4]/60 p-3">
            <div className="flex items-center justify-between">
              <span className="text-xs font-semibold text-[#2A2A2A]/80">
                Replace / Add Image
              </span>
              <label className="cursor-pointer rounded-full bg-[#39DA68] px-3 py-1 text-[11px] font-semibold text-[#142619]">
                {uploadedImgUrl ? "Change Image" : "Upload Image"}
                <input
                  type="file"
                  accept="image/png,image/jpeg,image/webp"
                  className="sr-only"
                  onChange={(e) => {
                    const f = e.target.files?.[0];
                    if (!f) return;
                    const reader = new FileReader();
                    reader.onload = () => {
                      if (typeof reader.result === "string") {
                        setUploadedImgUrl(reader.result);
                        setActiveTool("image");
                      }
                    };
                    reader.readAsDataURL(f);
                  }}
                />
              </label>
            </div>
            <label className="inline-flex items-center gap-2 text-[11px] font-medium text-[#2A2A2A]/75">
              <input
                type="checkbox"
                checked={coverImageBg}
                onChange={(e) => setCoverImageBg(e.target.checked)}
                className="accent-[#39DA68]"
              />
              Cover underlying PDF image with white box
            </label>
          </div>

          <div className="flex items-center justify-between rounded-[16px] bg-[#F6F0E4]/60 px-3.5 py-2.5">
            <span className="text-xs font-semibold text-[#2A2A2A]/75">
              Brush / New Text Color
            </span>
            <input
              type="color"
              value={activeColor}
              onChange={(e) => setActiveColor(e.target.value)}
              className="h-7 w-10 cursor-pointer rounded border border-[#2A2A2A]/15"
            />
          </div>

          <div>
            <div className="flex justify-between text-xs font-semibold text-[#2A2A2A]/75">
              <span>New Text Size</span>
              <span>{fontSize} px</span>
            </div>
            <input
              type="range"
              min={10}
              max={42}
              value={fontSize}
              onChange={(e) => setFontSize(Number(e.target.value))}
              className="mt-1.5 w-full accent-[#39DA68]"
            />
          </div>

          <div className="space-y-2 rounded-[16px] bg-[#F6F0E4]/45 p-3">
            <div className="flex items-center justify-between gap-2">
              <span className="text-xs font-semibold uppercase tracking-[0.06em] text-[#2A2A2A]/70">
                Signature (Draw or Upload)
              </span>
              <div className="flex items-center gap-2">
                <label className="cursor-pointer rounded-full bg-[#39DA68] px-2.5 py-1 text-[10px] font-semibold text-[#142619]">
                  Upload Sign
                  <input
                    type="file"
                    accept="image/png,image/jpeg,image/webp"
                    className="sr-only"
                    onChange={(e) => {
                      const f = e.target.files?.[0];
                      if (!f) return;
                      const reader = new FileReader();
                      reader.onload = async () => {
                        if (typeof reader.result === "string") {
                          setRawSigUploadUrl(reader.result);
                          const processed = sigAutoRemoveBg
                            ? await removeSignatureBackground(reader.result, sigThreshold)
                            : reader.result;
                          setSigDataUrl(processed);
                          setActiveTool("signature");
                        }
                      };
                      reader.readAsDataURL(f);
                    }}
                  />
                </label>
                <button
                  type="button"
                  onClick={() => {
                    clearSignature();
                    setRawSigUploadUrl(null);
                  }}
                  className="text-[11px] font-semibold text-[#2A2A2A]/60 hover:text-[#2A2A2A]"
                >
                  Clear
                </button>
              </div>
            </div>
            <canvas
              ref={sigCanvasRef}
              width={280}
              height={85}
              onPointerDown={startSigDraw}
              onPointerMove={moveSigDraw}
              onPointerUp={endSigDraw}
              onPointerLeave={endSigDraw}
              className="w-full touch-none rounded-[14px] border border-[#2A2A2A]/15 bg-[#F6F0E4]/45"
            />
            <div className="space-y-1.5 pt-1">
              <label className="inline-flex items-center gap-2 text-[11px] font-semibold text-[#2A2A2A]/80">
                <Wand2 className="h-3.5 w-3.5 text-[#1D5C30]" />
                <input
                  type="checkbox"
                  checked={sigAutoRemoveBg}
                  onChange={async (e) => {
                    const checked = e.target.checked;
                    setSigAutoRemoveBg(checked);
                    if (rawSigUploadUrl) {
                      setSigDataUrl(
                        checked
                          ? await removeSignatureBackground(rawSigUploadUrl, sigThreshold)
                          : rawSigUploadUrl
                      );
                    }
                  }}
                  className="accent-[#39DA68]"
                />
                Auto Remove Signature Background
              </label>
              {sigAutoRemoveBg && rawSigUploadUrl && (
                <div>
                  <div className="flex justify-between text-[10px] font-semibold">
                    <span>Paper Cleanup Sensitivity</span>
                    <span>{sigThreshold}%</span>
                  </div>
                  <input
                    type="range"
                    min={10}
                    max={95}
                    value={sigThreshold}
                    onChange={async (e) => {
                      const val = Number(e.target.value);
                      setSigThreshold(val);
                      if (rawSigUploadUrl) {
                        setSigDataUrl(
                          await removeSignatureBackground(rawSigUploadUrl, val)
                        );
                      }
                    }}
                    className="w-full accent-[#39DA68]"
                  />
                </div>
              )}
            </div>
          </div>

          {pageAnnotations.length > 0 && (
            <div className="space-y-1.5 rounded-[16px] border border-[#2A2A2A]/10 bg-[#F6F0E4]/45 p-3">
              <div className="flex items-center gap-1.5 text-[11px] font-bold uppercase tracking-[0.06em] text-[#1D5C30]">
                <Layers className="h-3.5 w-3.5" />
                <span>Page Layers ({pageAnnotations.length})</span>
              </div>
              <div className="max-h-36 space-y-1 overflow-y-auto">
                {pageAnnotations.map((ann, idx) => (
                  <div
                    key={ann.id}
                    onClick={() => {
                      setSelectedId(ann.id);
                      setActiveTool("select");
                    }}
                    className={`flex cursor-pointer items-center justify-between rounded-lg px-2.5 py-1.5 text-[11px] font-semibold ${
                      ann.id === selectedId
                        ? "bg-[#E6FAEC] text-[#1D5C30]"
                        : "bg-white/70 text-[#2A2A2A]/80 hover:bg-white"
                    }`}
                  >
                    <span className="truncate capitalize">
                      {idx + 1}. {ann.type}
                      {"rotation" in ann && ann.rotation ? ` (${ann.rotation}°)` : ""}
                    </span>
                    <button
                      type="button"
                      onClick={(e) => {
                        e.stopPropagation();
                        setAnnotations((prev) => prev.filter((a) => a.id !== ann.id));
                        if (selectedId === ann.id) setSelectedId(null);
                      }}
                      className="text-red-500 hover:text-red-700"
                    >
                      <Trash2 className="h-3 w-3" />
                    </button>
                  </div>
                ))}
              </div>
            </div>
          )}

          <div>
            <label className="text-xs font-semibold uppercase tracking-[0.06em] text-[#2A2A2A]/70">
              Watermark (All Pages)
            </label>
            <input
              type="text"
              placeholder="e.g. CONFIDENTIAL"
              value={watermark}
              onChange={(e) => setWatermark(e.target.value)}
              className="mt-1.5 h-10 w-full rounded-full border border-[#2A2A2A]/12 px-4 text-xs"
            />
          </div>

          <label className="inline-flex items-center gap-2 text-xs font-semibold">
            <input
              type="checkbox"
              checked={addPageNumbers}
              onChange={(e) => setAddPageNumbers(e.target.checked)}
              className="accent-[#39DA68]"
            />
            Add Page Numbers (All Pages)
          </label>

          {formFields.length > 0 && (
            <div className="space-y-2 border-t border-[#2A2A2A]/10 pt-3">
              <p className="text-xs font-semibold uppercase tracking-[0.06em] text-[#1D5C30]">
                Detected Form Fields ({formFields.length})
              </p>
              {formFields.map((field, idx) => (
                <div key={field.name}>
                  <label className="text-[11px] font-medium text-[#2A2A2A]/70">
                    {field.name}
                  </label>
                  <input
                    type="text"
                    value={field.value}
                    onChange={(e) => {
                      const val = e.target.value;
                      setFormFields((prev) =>
                        prev.map((item, i) =>
                          i === idx ? { ...item, value: val } : item
                        )
                      );
                    }}
                    className="mt-0.5 h-8 w-full rounded-full border border-[#2A2A2A]/12 px-3 text-xs"
                  />
                </div>
              ))}
            </div>
          )}
        </div>
      }
      previewSlot={
        isRenderingPdf && !pagePreviewUrl ? (
          <div className="flex h-64 flex-col items-center justify-center gap-3 rounded-[18px] bg-[#0B2035]/80 text-sm text-[#9FB0C3]">
            <Loader2 className="h-8 w-8 animate-spin text-[#12E6A8]" />
            <span className="font-semibold text-white">Rendering PDF Studio...</span>
            <span className="text-xs opacity-75">Extracting text &amp; page graphics locally</span>
          </div>
        ) : !pagePreviewUrl ? (
          <div className="flex h-52 items-center justify-center rounded-[18px] bg-[#F6F0E4]/45 text-sm text-[#2A2A2A]/55">
            Upload a PDF to click &amp; edit existing PDF text in its exact font style, or draw &amp; annotate.
          </div>
        ) : (
          <div
            className={
              isFullScreen
                ? "fixed inset-0 z-50 flex flex-col bg-[#FAF6EE] p-4 sm:p-6"
                : "relative space-y-3"
            }
          >
            {isRenderingPdf && (
              <div className="absolute inset-0 z-20 flex flex-col items-center justify-center gap-2 rounded-2xl bg-[#03101F]/70 backdrop-blur-xs">
                <Loader2 className="h-7 w-7 animate-spin text-[#12E6A8]" />
                <span className="text-xs font-semibold text-white">Loading page...</span>
              </div>
            )}
            {/* Photoshop-Style Top Studio Bar */}
            <div className="flex flex-wrap items-center justify-between gap-2 rounded-t-[16px] border border-[#2A2A2A]/15 bg-[#1B222C] px-3 py-2 text-white">
              <div className="flex items-center gap-2">
                <span className="rounded bg-[#12E6A8]/20 px-2 py-0.5 text-[10px] font-bold uppercase tracking-wider text-[#12E6A8]">
                  PDF Studio
                </span>
                <span className="max-w-[160px] truncate text-xs font-medium text-white/80">
                  {files[0]?.name ?? "Document.pdf"}
                </span>
              </div>

              <div className="flex flex-wrap items-center gap-1">
                <button
                  type="button"
                  onClick={() => setZoom((z) => Math.max(0.8, +(z - 0.2).toFixed(1)))}
                  title="Zoom out"
                  className="flex h-7 w-7 items-center justify-center rounded-md bg-white/10 text-white hover:bg-white/20"
                >
                  <ZoomOut className="h-3.5 w-3.5" />
                </button>
                <span className="px-1.5 text-[11px] font-semibold text-white/80">
                  {Math.round(zoom * 100)}%
                </span>
                <button
                  type="button"
                  onClick={() => setZoom((z) => Math.min(2.2, +(z + 0.2).toFixed(1)))}
                  title="Zoom in"
                  className="flex h-7 w-7 items-center justify-center rounded-md bg-white/10 text-white hover:bg-white/20"
                >
                  <ZoomIn className="h-3.5 w-3.5" />
                </button>
                <button
                  type="button"
                  onClick={() => setAnnotations((prev) => prev.slice(0, -1))}
                  disabled={annotations.length === 0}
                  title="Undo annotation"
                  className="flex h-7 w-7 items-center justify-center rounded-md bg-white/10 text-white hover:bg-white/20 disabled:opacity-35"
                >
                  <Undo2 className="h-3.5 w-3.5" />
                </button>
                <button
                  type="button"
                  onClick={() => {
                    if (!selectedId) return;
                    setAnnotations((prev) =>
                      prev.filter((a) => a.id !== selectedId)
                    );
                    setSelectedId(null);
                  }}
                  disabled={!selectedId}
                  title="Delete selected annotation"
                  className="flex h-7 w-7 items-center justify-center rounded-md bg-white/10 text-red-400 hover:bg-white/20 disabled:opacity-35"
                >
                  <Trash2 className="h-3.5 w-3.5" />
                </button>
                <button
                  type="button"
                  onClick={() => setIsFullScreen((f) => !f)}
                  title={isFullScreen ? "Exit Full Screen" : "Full Screen"}
                  className="inline-flex h-7 items-center gap-1 rounded-md bg-white/15 px-2.5 text-[11px] font-semibold text-white hover:bg-white/25"
                >
                  {isFullScreen ? (
                    <>
                      <Minimize2 className="h-3.5 w-3.5" />
                      Exit
                    </>
                  ) : (
                    <>
                      <Maximize2 className="h-3.5 w-3.5" />
                      Full Screen
                    </>
                  )}
                </button>
                {isFullScreen && (
                  <button
                    type="button"
                    onClick={handleProcess}
                    disabled={isProcessing}
                    className="inline-flex h-7 items-center rounded-md bg-[#12E6A8] px-3 text-[11px] font-bold text-[#03101F]"
                  >
                    Save PDF
                  </button>
                )}
              </div>
            </div>

            {/* Photoshop-Style Left Tool Dock + Dark Artboard */}
            <div className="flex flex-col gap-2 rounded-b-[16px] border border-t-0 border-[#2A2A2A]/15 bg-[#12171F] p-2 sm:flex-row">
              <div className="flex flex-row flex-wrap gap-1 rounded-xl bg-[#1B222C] p-1.5 sm:w-28 sm:shrink-0 sm:flex-col">
                {(
                  [
                    { id: "edit-text", label: "Edit Text", icon: Edit3 },
                    { id: "select", label: "Move", icon: MousePointer },
                    { id: "text", label: "Add Text", icon: Type },
                    { id: "image", label: "Photo", icon: ImagePlus },
                    { id: "signature", label: "Signature", icon: PenTool },
                    { id: "highlight", label: "Highlight", icon: Highlighter },
                    { id: "rect", label: "Box", icon: Square },
                    { id: "whiteout", label: "Whiteout", icon: Eraser },
                    { id: "draw", label: "Brush", icon: PenTool },
                  ] as { id: EditorTool; label: string; icon: typeof Type }[]
                ).map((t) => {
                  const Icon = t.icon;
                  const active = activeTool === t.id;
                  return (
                    <button
                      key={t.id}
                      type="button"
                      onClick={() => setActiveTool(t.id)}
                      className={`inline-flex h-8 items-center gap-2 rounded-lg px-2.5 text-[11px] font-semibold transition-colors ${
                        active
                          ? "bg-[#12E6A8] text-[#03101F]"
                          : "text-white/75 hover:bg-white/10 hover:text-white"
                      }`}
                    >
                      <Icon className="h-3.5 w-3.5 shrink-0" />
                      <span className="truncate">{t.label}</span>
                    </button>
                  );
                })}
              </div>

              <div className="flex-1 overflow-auto rounded-xl bg-[#0D1117] p-3">

            {activeTool === "edit-text" && (
              <p className="text-center text-xs font-medium text-[#1D5C30]">
                Click any text on the PDF below to edit it in place with matched font &amp; style.
              </p>
            )}

            {/* Quick Image Upload & Controls Bar (visible in Full Screen & Normal mode) */}
            {(activeTool === "image" || selectedAnn?.type === "image") && (
              <div className="flex flex-wrap items-center justify-between gap-2 rounded-[14px] border border-[#39DA68]/40 bg-[#E6FAEC]/75 px-3.5 py-2 text-xs">
                <div className="flex flex-wrap items-center gap-2.5">
                  <label className="cursor-pointer rounded-full bg-[#39DA68] px-3.5 py-1 text-[11px] font-semibold text-[#142619]">
                    {uploadedImgUrl ? "Choose Another Image" : "Upload Replacement Image"}
                    <input
                      type="file"
                      accept="image/png,image/jpeg,image/webp"
                      className="sr-only"
                      onChange={(e) => {
                        const f = e.target.files?.[0];
                        if (!f) return;
                        const reader = new FileReader();
                        reader.onload = () => {
                          if (typeof reader.result === "string") {
                            setUploadedImgUrl(reader.result);
                            setActiveTool("image");
                          }
                        };
                        reader.readAsDataURL(f);
                      }}
                    />
                  </label>
                  {uploadedImgUrl && activeTool === "image" && (
                    <span className="font-medium text-[#1D5C30]">
                      Click anywhere on the PDF to place this image
                    </span>
                  )}
                </div>

                {selectedAnn?.type === "image" && (
                  <div className="flex flex-wrap items-center gap-3">
                    <label className="flex items-center gap-1.5 font-semibold">
                      W:
                      <input
                        type="range"
                        min={5}
                        max={95}
                        value={Math.round(selectedAnn.w * 100)}
                        onChange={(e) => {
                          const nw = Number(e.target.value) / 100;
                          setAnnotations((prev) =>
                            prev.map((a) =>
                              a.id === selectedAnn.id && a.type === "image"
                                ? { ...a, w: nw }
                                : a
                            )
                          );
                        }}
                        className="w-20 accent-[#39DA68]"
                      />
                    </label>
                    <label className="flex items-center gap-1.5 font-semibold">
                      H:
                      <input
                        type="range"
                        min={5}
                        max={95}
                        value={Math.round(selectedAnn.h * 100)}
                        onChange={(e) => {
                          const nh = Number(e.target.value) / 100;
                          setAnnotations((prev) =>
                            prev.map((a) =>
                              a.id === selectedAnn.id && a.type === "image"
                                ? { ...a, h: nh }
                                : a
                            )
                          );
                        }}
                        className="w-20 accent-[#39DA68]"
                      />
                    </label>
                  </div>
                )}
              </div>
            )}

            {/* Interactive PDF Page Stage */}
            <div
              className={`flex justify-center overflow-auto rounded-[18px] bg-[#F6F0E4]/45 p-4 ${
                isFullScreen ? "flex-1" : "max-h-[720px]"
              }`}
            >
              <div
                ref={stageRef}
                onPointerDown={handleStagePointerDown}
                onPointerMove={handleStagePointerMove}
                onPointerUp={handleStagePointerUp}
                className="relative h-fit shrink-0 select-none touch-none shadow-sm"
                style={{
                  width: isFullScreen
                    ? `${Math.round(820 * zoom)}px`
                    : `${Math.round(620 * zoom)}px`,
                  cursor:
                    activeTool === "edit-text" || activeTool === "select"
                      ? "default"
                      : "crosshair",
                }}
              >
                {/* eslint-disable-next-line @next/next/no-img-element */}
                <img
                  src={pagePreviewUrl}
                  alt={`PDF page ${currentPage}`}
                  draggable={false}
                  className="block w-full rounded bg-white"
                />

                {/* Editable PDF Text Spans Overlay */}
                {activeTool === "edit-text" &&
                  pageSpans.map((span) => {
                    const isEdited = span.editedText !== span.originalText;
                    const isSel = span.id === selectedSpanId;
                    const cssFont =
                      span.fontFamily === "times"
                        ? "Georgia, Times, serif"
                        : span.fontFamily === "courier"
                          ? "monospace"
                          : "Helvetica, Arial, sans-serif";

                    const scaleFactor = isFullScreen
                      ? (820 * zoom) / 595
                      : (620 * zoom) / 595;

                    return (
                      <div
                        key={span.id}
                        onPointerDown={(e) => {
                          e.stopPropagation();
                          setSelectedSpanId(span.id);
                        }}
                        style={{
                          left: `${span.nx * 100}%`,
                          top: `${span.ny * 100}%`,
                          minWidth: `${span.nw * 100}%`,
                          minHeight: `${span.nh * 100}%`,
                          backgroundColor:
                            isSel || isEdited ? span.bgColor : "transparent",
                          color: span.color,
                          fontFamily: cssFont,
                          fontWeight: span.isBold ? 700 : 400,
                          fontStyle: span.isItalic ? "italic" : "normal",
                          fontSize: `${Math.max(7, span.fontSizePt * scaleFactor)}px`,
                        }}
                        className={`absolute cursor-text leading-none transition-colors ${
                          isSel
                            ? "z-20 ring-2 ring-[#39DA68] rounded-sm"
                            : "hover:ring-1 hover:ring-[#39DA68]/70 hover:bg-[#E6FAEC]/35"
                        }`}
                      >
                        {isSel ? (
                          <input
                            type="text"
                            autoFocus
                            value={span.editedText}
                            onChange={(e) => {
                              const val = e.target.value;
                              setPdfSpans((prev) =>
                                prev.map((s) =>
                                  s.id === span.id
                                    ? { ...s, editedText: val }
                                    : s
                                )
                              );
                            }}
                            style={{
                              backgroundColor: span.bgColor,
                              color: span.color,
                              fontFamily: cssFont,
                              fontWeight: span.isBold ? 700 : 400,
                              fontStyle: span.isItalic ? "italic" : "normal",
                              fontSize: "inherit",
                            }}
                            className="w-full min-w-[60px] px-0.5 outline-none"
                          />
                        ) : isEdited ? (
                          <span className="whitespace-nowrap px-0.5">
                            {span.editedText}
                          </span>
                        ) : null}
                      </div>
                    );
                  })}

                {/* SVG overlay for freehand drawings */}
                <svg
                  viewBox="0 0 100 100"
                  preserveAspectRatio="none"
                  className="pointer-events-none absolute inset-0 h-full w-full"
                >
                  {pageAnnotations
                    .filter((a): a is DrawAnnotation => a.type === "draw")
                    .map((d) => (
                      <polyline
                        key={d.id}
                        fill="none"
                        stroke={d.color}
                        strokeWidth={0.5}
                        strokeLinecap="round"
                        strokeLinejoin="round"
                        points={d.points
                          .map((pt) => `${pt.x * 100},${pt.y * 100}`)
                          .join(" ")}
                      />
                    ))}
                </svg>

                {/* Freeform HTML overlays */}
                {pageAnnotations.map((ann) => {
                  if (ann.type === "draw") return null;
                  const isSel = ann.id === selectedId;

                  if (ann.type === "text") {
                    return (
                      <div
                        key={ann.id}
                        onPointerDown={(e) => {
                          e.stopPropagation();
                          setSelectedId(ann.id);
                          const { x, y } = getNormCoords(e);
                          setDragState({
                            mode: "move",
                            id: ann.id,
                            startX: x,
                            startY: y,
                            origX: ann.x,
                            origY: ann.y,
                          });
                        }}
                        style={{
                          left: `${ann.x * 100}%`,
                          top: `${ann.y * 100}%`,
                          color: ann.color,
                          fontSize: `${Math.max(10, ann.fontSize * zoom * 0.75)}px`,
                        }}
                        className={`absolute cursor-move font-bold leading-none whitespace-nowrap px-1 py-0.5 ${
                          isSel
                            ? "ring-2 ring-[#39DA68] bg-white/80 rounded"
                            : ""
                        }`}
                      >
                        {ann.text}
                      </div>
                    );
                  }

                  if (ann.type === "signature" || ann.type === "image") {
                    return (
                      /* eslint-disable-next-line @next/next/no-img-element */
                      <img
                        key={ann.id}
                        src={ann.dataUrl}
                        alt={ann.type === "image" ? "Replaced image" : "Signature"}
                        draggable={false}
                        onPointerDown={(e) => {
                          e.stopPropagation();
                          setSelectedId(ann.id);
                          const { x, y } = getNormCoords(e);
                          setDragState({
                            mode: "move",
                            id: ann.id,
                            startX: x,
                            startY: y,
                            origX: ann.x,
                            origY: ann.y,
                          });
                        }}
                        style={{
                          left: `${ann.x * 100}%`,
                          top: `${ann.y * 100}%`,
                          width: `${ann.w * 100}%`,
                          height: `${ann.h * 100}%`,
                          transform: `rotate(${ann.rotation ?? 0}deg)`,
                          transformOrigin: "center center",
                          backgroundColor:
                            ann.type === "image" && ann.coverBg
                              ? "#FFFFFF"
                              : "transparent",
                        }}
                        className={`absolute cursor-move object-contain ${
                          isSel ? "ring-2 ring-[#39DA68]" : ""
                        }`}
                      />
                    );
                  }

                  return (
                    <div
                      key={ann.id}
                      onPointerDown={(e) => {
                        e.stopPropagation();
                        setSelectedId(ann.id);
                        const { x, y } = getNormCoords(e);
                        setDragState({
                          mode: "move",
                          id: ann.id,
                          startX: x,
                          startY: y,
                          origX: ann.x,
                          origY: ann.y,
                        });
                      }}
                      style={{
                        left: `${ann.x * 100}%`,
                        top: `${ann.y * 100}%`,
                        width: `${ann.w * 100}%`,
                        height: `${ann.h * 100}%`,
                        backgroundColor:
                          ann.type === "highlight"
                            ? "rgba(253, 224, 71, 0.45)"
                            : ann.type === "whiteout"
                              ? "#FFFFFF"
                              : "transparent",
                        border:
                          ann.type === "rect"
                            ? `2px solid ${ann.color}`
                            : undefined,
                      }}
                      className={`absolute cursor-move ${
                        isSel ? "ring-2 ring-[#39DA68]" : ""
                      }`}
                    />
                  );
                })}
              </div>
            </div>
            </div>
            </div>

            {pageCount > 1 && (
              <div className="flex items-center justify-center gap-3">
                <button
                  type="button"
                  disabled={currentPage <= 1}
                  onClick={() =>
                    files[0] && loadPageAndText(files[0], currentPage - 1)
                  }
                  className="flex h-8 w-8 items-center justify-center rounded-full border border-[#2A2A2A]/15 bg-white disabled:opacity-35"
                >
                  <ChevronLeft className="h-4 w-4" />
                </button>
                <span className="text-xs font-semibold text-[#2A2A2A]/75">
                  Page {currentPage} of {pageCount}
                </span>
                <button
                  type="button"
                  disabled={currentPage >= pageCount}
                  onClick={() =>
                    files[0] && loadPageAndText(files[0], currentPage + 1)
                  }
                  className="flex h-8 w-8 items-center justify-center rounded-full border border-[#2A2A2A]/15 bg-white disabled:opacity-35"
                >
                  <ChevronRight className="h-4 w-4" />
                </button>
              </div>
            )}
          </div>
        )
      }
    />
  );
}
