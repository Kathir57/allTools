"use client";

import { useState } from "react";
import { Copy, Check } from "lucide-react";
import type { ToolItem } from "@/lib/tools";
import { ToolShell } from "@/components/ToolShell";
import { downloadBlob, loadPdfJs, stripExtension } from "@/lib/file-helpers";

export function OcrTextExtractorTool({ tool }: { tool: ToolItem }) {
  const [files, setFiles] = useState<File[]>([]);
  const [lang, setLang] = useState("eng");
  const [text, setText] = useState("");
  const [copied, setCopied] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [progress, setProgress] = useState(0);
  const [isProcessing, setIsProcessing] = useState(false);

  const handleProcess = async () => {
    if (files.length === 0) return;
    setIsProcessing(true);
    setError(null);
    setProgress(5);
    setText("");

    try {
      const { createWorker } = await import("tesseract.js");
      const worker = await createWorker(lang, 1, {
        logger: (m) => {
          if (m.status === "recognizing text" && typeof m.progress === "number") {
            setProgress(Math.min(95, Math.round(m.progress * 90) + 5));
          }
        },
      });

      const file = files[0];
      const isPdf =
        file.type === "application/pdf" || file.name.toLowerCase().endsWith(".pdf");

      let combined = "";
      if (isPdf) {
        const pdfjs = await loadPdfJs();
        const doc = await pdfjs.getDocument({ data: await file.arrayBuffer() }).promise;
        for (let p = 1; p <= doc.numPages; p++) {
          const page = await doc.getPage(p);
          const viewport = page.getViewport({ scale: 2 });
          const canvas = document.createElement("canvas");
          canvas.width = viewport.width;
          canvas.height = viewport.height;
          const ctx = canvas.getContext("2d");
          if (ctx) {
            await page.render({ canvasContext: ctx, viewport, canvas }).promise;
          }
          const result = await worker.recognize(canvas);
          combined += `--- Page ${p} ---\n${result.data.text}\n\n`;
        }
      } else {
        const result = await worker.recognize(file);
        combined = result.data.text;
      }

      await worker.terminate();
      setText(combined.trim());
      setProgress(100);
    } catch (err) {
      setError(err instanceof Error ? err.message : "OCR processing failed.");
    } finally {
      setIsProcessing(false);
    }
  };

  const handleCopy = async () => {
    if (!text) return;
    await navigator.clipboard.writeText(text);
    setCopied(true);
    setTimeout(() => setCopied(false), 1500);
  };

  return (
    <ToolShell
      tool={tool}
      files={files}
      multiple={false}
      onAddFiles={(next) => {
        setFiles([next[0]]);
        setText("");
        setProgress(0);
      }}
      onClear={() => {
        setFiles([]);
        setText("");
        setError(null);
        setProgress(0);
      }}
      error={error}
      onError={setError}
      progress={progress}
      isProcessing={isProcessing}
      onProcess={handleProcess}
      processLabel="Run OCR in Browser"
      optionsSlot={
        <div className="space-y-4">
          <div>
            <label className="text-xs font-semibold uppercase tracking-[0.06em] text-[#2A2A2A]/70">
              OCR Language
            </label>
            <select
              value={lang}
              onChange={(e) => setLang(e.target.value)}
              className="mt-1.5 h-10 w-full rounded-full border border-[#2A2A2A]/12 bg-[#F6F0E4]/55 px-4 text-xs font-semibold"
            >
              <option value="eng">English (eng)</option>
              <option value="spa">Spanish (spa)</option>
              <option value="fra">French (fra)</option>
              <option value="deu">German (deu)</option>
              <option value="hin">Hindi (hin)</option>
            </select>
          </div>

          {text && (
            <div className="flex gap-2">
              <button
                type="button"
                onClick={handleCopy}
                className="inline-flex h-10 flex-1 items-center justify-center gap-1.5 rounded-full border border-[#2A2A2A]/15 text-xs font-semibold hover:bg-[#F6F0E4]"
              >
                {copied ? <Check className="h-3.5 w-3.5" /> : <Copy className="h-3.5 w-3.5" />}
                {copied ? "Copied" : "Copy Text"}
              </button>
              <button
                type="button"
                onClick={() =>
                  downloadBlob(
                    new Blob([text], { type: "text/plain;charset=utf-8" }),
                    `${stripExtension(files[0]?.name ?? "ocr")}.txt`
                  )
                }
                className="inline-flex h-10 flex-1 items-center justify-center rounded-full bg-[#E6FAEC] text-xs font-semibold text-[#1D5C30]"
              >
                Download .TXT
              </button>
            </div>
          )}
        </div>
      }
      previewSlot={
        text ? (
          <textarea
            value={text}
            onChange={(e) => setText(e.target.value)}
            rows={12}
            className="w-full rounded-[16px] border border-[#2A2A2A]/12 bg-[#F6F0E4]/35 p-4 text-xs leading-relaxed text-[#2A2A2A] focus:border-[#39DA68] focus:outline-none"
          />
        ) : (
          <div className="flex h-44 items-center justify-center rounded-[18px] bg-[#F6F0E4]/45 text-sm text-[#2A2A2A]/55">
            {files[0]
              ? `Ready to scan "${files[0].name}". Click Run OCR in Browser.`
              : "Drop a scanned PDF or image to extract editable text."}
          </div>
        )
      }
    />
  );
}
