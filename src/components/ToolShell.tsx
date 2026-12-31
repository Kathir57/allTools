"use client";

import Link from "next/link";
import { useState, type ReactNode } from "react";
import {
  AlertCircle,
  ArrowLeft,
  Download,
  Loader2,
  ShieldCheck,
  SlidersHorizontal,
  Trash2,
  Upload,
} from "lucide-react";
import type { ToolItem } from "@/lib/tools";
import { formatBytes, isFileSupported } from "@/lib/file-helpers";

interface ToolShellProps {
  tool: ToolItem;
  files: File[];
  onAddFiles: (newFiles: File[]) => void;
  onClear: () => void;
  error: string | null;
  onError: (msg: string | null) => void;
  progress: number;
  isProcessing: boolean;
  onProcess: () => void;
  processLabel?: string;
  canProcess?: boolean;
  multiple?: boolean;
  optionsSlot: ReactNode;
  previewSlot: ReactNode;
}

export function ToolShell({
  tool,
  files,
  onAddFiles,
  onClear,
  error,
  onError,
  progress,
  isProcessing,
  onProcess,
  processLabel = "Process & Download",
  canProcess,
  multiple = true,
  optionsSlot,
  previewSlot,
}: ToolShellProps) {
  const [dragOver, setDragOver] = useState(false);

  const handleIncoming = (incoming: FileList | null) => {
    if (!incoming || incoming.length === 0) return;
    onError(null);

    const maxBytes = tool.maxSizeMB * 1024 * 1024;
    const list = multiple ? Array.from(incoming) : [incoming[0]];
    const valid: File[] = [];

    for (const file of list) {
      if (!isFileSupported(file, tool.accept)) {
        onError(
          `Unsupported file "${file.name}". Accepted formats: ${tool.acceptLabel}.`
        );
        return;
      }
      if (file.size > maxBytes) {
        onError(
          `"${file.name}" is ${formatBytes(file.size)}, which exceeds the ${tool.maxSizeMB} MB browser limit.`
        );
        return;
      }
      valid.push(file);
    }

    onAddFiles(valid);
  };

  const readyToProcess = canProcess ?? files.length > 0;

  return (
    <div className="bg-gradient-to-b from-[#FCFCFC] via-[#FAF6EE]/60 to-[#FCFCFC] py-10 sm:py-14">
      <div className="mx-auto max-w-[1200px] px-5 sm:px-8">
        <div className="flex flex-wrap items-center justify-between gap-4">
          <Link
            href={`/tools?category=${tool.category}`}
            className="inline-flex items-center gap-2 text-xs font-semibold uppercase tracking-[0.08em] text-[#2A2A2A]/70 transition-colors hover:text-[#2A2A2A]"
          >
            <ArrowLeft className="h-3.5 w-3.5" />
            <span>Back to {tool.category} tools</span>
          </Link>

          <span className="inline-flex items-center gap-1.5 rounded-full bg-[#E6FAEC] px-3.5 py-1.5 text-xs font-semibold text-[#1D5C30]">
            <ShieldCheck className="h-3.5 w-3.5" />
            100% Browser-Side · 0 Uploads
          </span>
        </div>

        <div className="mt-6">
          <h1 className="font-display text-3xl font-extrabold tracking-[-0.02em] text-[#2A2A2A] sm:text-5xl">
            {tool.name}
          </h1>
          <p className="mt-3 max-w-2xl text-base leading-relaxed text-[#2A2A2A]/70">
            {tool.description}
          </p>
        </div>

        <div className="mt-8 grid gap-6 lg:grid-cols-12">
          <div className="space-y-6 lg:col-span-7">
            <label
              onDragOver={(e) => {
                e.preventDefault();
                setDragOver(true);
              }}
              onDragLeave={() => setDragOver(false)}
              onDrop={(e) => {
                e.preventDefault();
                setDragOver(false);
                handleIncoming(e.dataTransfer.files);
              }}
              className={`flex cursor-pointer flex-col items-center justify-center rounded-[24px] border border-dashed p-7 text-center transition-colors sm:p-10 ${
                dragOver
                  ? "border-[#39DA68] bg-[#E6FAEC]/60"
                  : "border-[#2A2A2A]/20 bg-[#FCFCFC] hover:border-[#2A2A2A]/35 hover:bg-[#F6F0E4]/40"
              }`}
            >
              <input
                type="file"
                multiple={multiple}
                accept={tool.accept}
                className="sr-only"
                onChange={(e) => {
                  handleIncoming(e.target.files);
                  e.target.value = "";
                }}
              />
              <span className="flex h-12 w-12 items-center justify-center rounded-full border border-[#2A2A2A]/10 bg-[#F6F0E4] text-[#2A2A2A]">
                <Upload className="h-5 w-5" />
              </span>
              <p className="font-display mt-3.5 text-lg font-extrabold text-[#2A2A2A]">
                Drop your {multiple ? "files" : "file"} here
              </p>
              <p className="mt-1 text-xs text-[#2A2A2A]/65">
                or click to browse from your device
              </p>
              <p className="mt-3 rounded-full bg-[#F6F0E4] px-3.5 py-1 text-[11px] font-medium text-[#2A2A2A]/75">
                {tool.acceptLabel} · Max {tool.maxSizeMB} MB
              </p>
            </label>

            {error && (
              <div
                role="alert"
                className="flex items-start gap-3 rounded-[20px] border border-red-300 bg-red-50 p-4 text-sm text-red-900"
              >
                <AlertCircle className="mt-0.5 h-4 w-4 shrink-0 text-red-600" />
                <span>{error}</span>
              </div>
            )}

            <div className="rounded-[24px] border border-[#2A2A2A]/10 bg-[#FCFCFC] p-6">
              <div className="flex items-center justify-between">
                <h2 className="font-display text-lg font-extrabold text-[#2A2A2A]">
                  Preview ({files.length})
                </h2>
                {files.length > 0 && (
                  <button
                    type="button"
                    onClick={onClear}
                    className="inline-flex items-center gap-1.5 rounded-full border border-[#2A2A2A]/12 px-3.5 py-1.5 text-xs font-semibold text-[#2A2A2A]/80 transition-colors hover:bg-[#F6E4CC]/70"
                  >
                    <Trash2 className="h-3.5 w-3.5" />
                    Clear files
                  </button>
                )}
              </div>
              <div className="mt-4">{previewSlot}</div>
            </div>
          </div>

          <div className="space-y-6 lg:col-span-5">
            <div className="rounded-[24px] border border-[#2A2A2A]/10 bg-[#FCFCFC] p-6">
              <div className="flex items-center gap-2.5">
                <span className="flex h-9 w-9 items-center justify-center rounded-full bg-[#E6FAEC] text-[#1D5C30]">
                  <SlidersHorizontal className="h-4 w-4" />
                </span>
                <h2 className="font-display text-lg font-extrabold text-[#2A2A2A]">
                  Options
                </h2>
              </div>

              <div className="mt-5">{optionsSlot}</div>

              <div className="mt-6">
                <div className="flex items-center justify-between text-xs font-semibold text-[#2A2A2A]/70">
                  <span>Progress</span>
                  <span>{Math.round(progress)}%</span>
                </div>
                <div className="mt-2 h-2.5 w-full overflow-hidden rounded-full bg-[#F6F0E4]">
                  <div
                    className="h-full rounded-full bg-[#39DA68] transition-all duration-300"
                    style={{ width: `${Math.min(100, Math.max(0, progress))}%` }}
                  />
                </div>
              </div>

              <div className="mt-6 flex flex-col gap-3">
                <button
                  type="button"
                  onClick={onProcess}
                  disabled={!readyToProcess || isProcessing}
                  className="inline-flex h-12 w-full items-center justify-center gap-2 rounded-full bg-[#39DA68] px-6 text-xs font-semibold uppercase tracking-[0.08em] text-[#142619] transition-colors hover:bg-[#2EC65A] disabled:cursor-not-allowed disabled:bg-[#2A2A2A]/10 disabled:text-[#2A2A2A]/40"
                >
                  {isProcessing ? (
                    <>
                      <Loader2 className="h-4 w-4 animate-spin" />
                      Processing...
                    </>
                  ) : (
                    <>
                      <Download className="h-4 w-4" />
                      {processLabel}
                    </>
                  )}
                </button>

                <button
                  type="button"
                  onClick={onClear}
                  disabled={(files.length === 0 && !error) || isProcessing}
                  className="inline-flex h-11 w-full items-center justify-center gap-2 rounded-full border border-[#2A2A2A]/15 bg-[#FCFCFC] px-6 text-xs font-semibold uppercase tracking-[0.08em] text-[#2A2A2A] transition-colors hover:bg-[#F6F0E4] disabled:cursor-not-allowed disabled:opacity-45"
                >
                  <Trash2 className="h-3.5 w-3.5" />
                  Clear files
                </button>
              </div>
            </div>
          </div>
        </div>
      </div>
    </div>
  );
}
