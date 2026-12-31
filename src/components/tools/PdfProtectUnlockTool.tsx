"use client";

import { useState } from "react";
import { Lock, Unlock } from "lucide-react";
import type { ToolItem } from "@/lib/tools";
import { ToolShell } from "@/components/ToolShell";
import { downloadBlob, formatBytes, stripExtension } from "@/lib/file-helpers";

export function PdfProtectUnlockTool({ tool }: { tool: ToolItem }) {
  const [files, setFiles] = useState<File[]>([]);
  const [mode, setMode] = useState<"protect" | "unlock">("protect");
  const [password, setPassword] = useState("");
  const [error, setError] = useState<string | null>(null);
  const [progress, setProgress] = useState(0);
  const [isProcessing, setIsProcessing] = useState(false);

  const handleProcess = async () => {
    if (files.length === 0) return;
    if (!password.trim()) {
      setError("Please enter a password.");
      return;
    }

    setIsProcessing(true);
    setError(null);
    setProgress(20);

    try {
      const { PDFDocument } = await import("@cantoo/pdf-lib");
      const bytes = await files[0].arrayBuffer();

      if (mode === "protect") {
        const pdfDoc = await PDFDocument.load(bytes);
        setProgress(55);
        await pdfDoc.encrypt({
          userPassword: password,
          ownerPassword: password,
        });
        const outBytes = await pdfDoc.save();
        setProgress(100);
        downloadBlob(
          new Blob([outBytes as unknown as BlobPart], { type: "application/pdf" }),
          `${stripExtension(files[0].name)}-protected.pdf`
        );
      } else {
        const pdfDoc = await PDFDocument.load(bytes, { password });
        setProgress(70);
        const outBytes = await pdfDoc.save();
        setProgress(100);
        downloadBlob(
          new Blob([outBytes as unknown as BlobPart], { type: "application/pdf" }),
          `${stripExtension(files[0].name)}-unlocked.pdf`
        );
      }
    } catch (err) {
      setError(
        err instanceof Error
          ? err.message
          : "Operation failed. Check that the password is correct."
      );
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
        setFiles([next[0]]);
        setProgress(0);
      }}
      onClear={() => {
        setFiles([]);
        setPassword("");
        setError(null);
        setProgress(0);
      }}
      error={error}
      onError={setError}
      progress={progress}
      isProcessing={isProcessing}
      canProcess={files.length > 0 && password.trim().length > 0}
      onProcess={handleProcess}
      processLabel={mode === "protect" ? "Encrypt & Download PDF" : "Unlock & Download PDF"}
      optionsSlot={
        <div className="space-y-4">
          <div className="grid grid-cols-2 gap-2">
            <button
              type="button"
              onClick={() => setMode("protect")}
              className={`inline-flex h-10 items-center justify-center gap-1.5 rounded-full border text-xs font-semibold ${
                mode === "protect"
                  ? "border-[#39DA68] bg-[#E6FAEC] text-[#1D5C30]"
                  : "border-[#2A2A2A]/12"
              }`}
            >
              <Lock className="h-3.5 w-3.5" />
              Protect PDF
            </button>
            <button
              type="button"
              onClick={() => setMode("unlock")}
              className={`inline-flex h-10 items-center justify-center gap-1.5 rounded-full border text-xs font-semibold ${
                mode === "unlock"
                  ? "border-[#39DA68] bg-[#E6FAEC] text-[#1D5C30]"
                  : "border-[#2A2A2A]/12"
              }`}
            >
              <Unlock className="h-3.5 w-3.5" />
              Unlock PDF
            </button>
          </div>

          <div>
            <label className="text-xs font-semibold uppercase tracking-[0.06em] text-[#2A2A2A]/70">
              {mode === "protect" ? "Set Password" : "Enter PDF Password"}
            </label>
            <input
              type="password"
              value={password}
              onChange={(e) => setPassword(e.target.value)}
              placeholder="Enter password..."
              className="mt-1.5 h-11 w-full rounded-full border border-[#2A2A2A]/12 px-4 text-sm"
            />
          </div>
        </div>
      }
      previewSlot={
        files.length === 0 ? (
          <div className="flex h-36 items-center justify-center rounded-[18px] bg-[#F6F0E4]/45 text-sm text-[#2A2A2A]/55">
            Drop a PDF to encrypt with a password or unlock with your password.
          </div>
        ) : (
          <div className="rounded-[16px] border border-[#2A2A2A]/10 bg-[#F6F0E4]/40 p-4">
            <p className="text-sm font-semibold text-[#2A2A2A]">{files[0].name}</p>
            <p className="mt-1 text-xs text-[#2A2A2A]/60">
              {formatBytes(files[0].size)} · Ready to{" "}
              {mode === "protect" ? "encrypt" : "unlock"} locally
            </p>
          </div>
        )
      }
    />
  );
}
