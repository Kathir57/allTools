"use client";

import Link from "next/link";
import { useState, type ReactNode } from "react";
import {
  AlertCircle,
  ArrowLeft,
  Clock,
  Download,
  File as FileIcon,
  ShieldCheck,
  SlidersHorizontal,
  Trash2,
  Upload,
} from "lucide-react";
import type { ToolItem } from "@/lib/tools";

interface ToolPageTemplateProps {
  tool: ToolItem;
  optionsSlot?: ReactNode;
  previewSlot?: ReactNode;
}

function formatBytes(bytes: number): string {
  if (bytes < 1024) return `${bytes} B`;
  if (bytes < 1024 * 1024) return `${(bytes / 1024).toFixed(1)} KB`;
  return `${(bytes / (1024 * 1024)).toFixed(2)} MB`;
}

function isFileSupported(file: File, accept: string): boolean {
  const rules = accept.split(",").map((r) => r.trim().toLowerCase());
  const fileName = file.name.toLowerCase();
  const mime = file.type.toLowerCase();

  return rules.some((rule) => {
    if (rule.startsWith(".")) return fileName.endsWith(rule);
    if (rule.endsWith("/*")) {
      const prefix = rule.slice(0, -1);
      return mime.startsWith(prefix);
    }
    return mime === rule;
  });
}

export function ToolPageTemplate({
  tool,
  optionsSlot,
  previewSlot,
}: ToolPageTemplateProps) {
  const [files, setFiles] = useState<File[]>([]);
  const [error, setError] = useState<string | null>(null);
  const [dragOver, setDragOver] = useState(false);
  const [progress, setProgress] = useState(0);

  const isComingSoon = tool.status === "coming-soon";

  const handleFiles = (incoming: FileList | null) => {
    if (!incoming || incoming.length === 0) return;
    setError(null);

    const maxBytes = tool.maxSizeMB * 1024 * 1024;
    const valid: File[] = [];

    for (const file of Array.from(incoming)) {
      if (!isFileSupported(file, tool.accept)) {
        setError(
          `Unsupported file "${file.name}". Accepted formats: ${tool.acceptLabel}.`
        );
        return;
      }
      if (file.size > maxBytes) {
        setError(
          `"${file.name}" is ${formatBytes(file.size)}, which exceeds the ${tool.maxSizeMB} MB browser limit.`
        );
        return;
      }
      valid.push(file);
    }

    setFiles((prev) => [...prev, ...valid]);
    setProgress(0);
  };

  const clearFiles = () => {
    setFiles([]);
    setError(null);
    setProgress(0);
  };

  return (
    <div className="bg-gradient-to-b from-[#FCFCFC] via-[#FAF6EE]/60 to-[#FCFCFC] py-10 sm:py-14">
      <div className="mx-auto max-w-[1140px] px-5 sm:px-8">
        <div className="flex flex-wrap items-center justify-between gap-4">
          <Link
            href={`/tools?category=${tool.category}`}
            className="inline-flex items-center gap-2 text-xs font-semibold uppercase tracking-[0.08em] text-[#2A2A2A]/70 transition-colors hover:text-[#2A2A2A]"
          >
            <ArrowLeft className="h-3.5 w-3.5" />
            <span>Back to {tool.category} tools</span>
          </Link>

          <div className="flex items-center gap-2">
            {isComingSoon ? (
              <span className="inline-flex items-center gap-1.5 rounded-full bg-[#F6E4CC] px-3.5 py-1.5 text-xs font-semibold text-[#2A2A2A]">
                <Clock className="h-3.5 w-3.5" />
                Coming soon
              </span>
            ) : (
              <span className="inline-flex items-center gap-1.5 rounded-full bg-[#E6FAEC] px-3.5 py-1.5 text-xs font-semibold text-[#1D5C30]">
                <ShieldCheck className="h-3.5 w-3.5" />
                100% Browser-Side
              </span>
            )}
          </div>
        </div>

        <div className="mt-6">
          <h1 className="font-display text-3xl font-extrabold tracking-[-0.02em] text-[#2A2A2A] sm:text-5xl">
            {tool.name}
          </h1>
          <p className="mt-3 max-w-2xl text-base leading-relaxed text-[#2A2A2A]/70">
            {tool.description}
          </p>
        </div>

        {isComingSoon && (
          <div className="mt-6 flex items-start gap-3 rounded-[20px] border border-[#2A2A2A]/10 bg-[#F6E4CC]/55 p-4 text-sm text-[#2A2A2A]">
            <Clock className="mt-0.5 h-4 w-4 shrink-0 text-[#2A2A2A]" />
            <div>
              <span className="font-semibold">Coming soon:</span> This tool
              template is ready and validates files locally, while the{" "}
              <span className="font-medium">{tool.name}</span> processing engine
              is scheduled for the next build phase.
            </div>
          </div>
        )}

        <div className="mt-8 grid gap-6 lg:grid-cols-12">
          {/* Left column: Drop zone + Preview */}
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
                handleFiles(e.dataTransfer.files);
              }}
              className={`flex cursor-pointer flex-col items-center justify-center rounded-[24px] border border-dashed p-8 text-center transition-colors sm:p-12 ${
                dragOver
                  ? "border-[#39DA68] bg-[#E6FAEC]/60"
                  : "border-[#2A2A2A]/20 bg-[#FCFCFC] hover:border-[#2A2A2A]/35 hover:bg-[#F6F0E4]/40"
              }`}
            >
              <input
                type="file"
                multiple
                accept={tool.accept}
                className="sr-only"
                onChange={(e) => handleFiles(e.target.files)}
              />
              <span className="flex h-14 w-14 items-center justify-center rounded-full border border-[#2A2A2A]/10 bg-[#F6F0E4] text-[#2A2A2A]">
                <Upload className="h-6 w-6" />
              </span>
              <p className="font-display mt-4 text-xl font-extrabold text-[#2A2A2A]">
                Drop your files here
              </p>
              <p className="mt-1.5 text-sm text-[#2A2A2A]/65">
                or click to browse from your device
              </p>
              <p className="mt-4 rounded-full bg-[#F6F0E4] px-3.5 py-1 text-xs font-medium text-[#2A2A2A]/75">
                {tool.acceptLabel} · Max {tool.maxSizeMB} MB per file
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

            {/* Preview card */}
            <div className="rounded-[24px] border border-[#2A2A2A]/10 bg-[#FCFCFC] p-6">
              <div className="flex items-center justify-between">
                <h2 className="font-display text-lg font-extrabold text-[#2A2A2A]">
                  Preview &amp; Queue ({files.length})
                </h2>
                {files.length > 0 && (
                  <button
                    type="button"
                    onClick={clearFiles}
                    className="inline-flex items-center gap-1.5 rounded-full border border-[#2A2A2A]/12 px-3.5 py-1.5 text-xs font-semibold text-[#2A2A2A]/80 transition-colors hover:bg-[#F6E4CC]/70"
                  >
                    <Trash2 className="h-3.5 w-3.5" />
                    Clear files
                  </button>
                )}
              </div>

              {previewSlot ? (
                <div className="mt-4">{previewSlot}</div>
              ) : files.length === 0 ? (
                <div className="mt-4 flex h-36 items-center justify-center rounded-[18px] bg-[#F6F0E4]/45 text-sm text-[#2A2A2A]/55">
                  No files selected yet. Your local preview will appear here.
                </div>
              ) : (
                <ul className="mt-4 space-y-2.5">
                  {files.map((file, idx) => (
                    <li
                      key={`${file.name}-${idx}`}
                      className="flex items-center justify-between rounded-[16px] border border-[#2A2A2A]/8 bg-[#F6F0E4]/40 px-4 py-3"
                    >
                      <div className="flex min-w-0 items-center gap-3">
                        <span className="flex h-9 w-9 shrink-0 items-center justify-center rounded-full bg-[#FCFCFC] border border-[#2A2A2A]/10">
                          <FileIcon className="h-4 w-4 text-[#2A2A2A]" />
                        </span>
                        <div className="min-w-0">
                          <p className="truncate text-sm font-semibold text-[#2A2A2A]">
                            {file.name}
                          </p>
                          <p className="text-xs text-[#2A2A2A]/60">
                            {formatBytes(file.size)}
                          </p>
                        </div>
                      </div>
                      <button
                        type="button"
                        onClick={() =>
                          setFiles((prev) => prev.filter((_, i) => i !== idx))
                        }
                        className="ml-3 text-xs font-semibold text-[#2A2A2A]/60 hover:text-[#2A2A2A]"
                      >
                        Remove
                      </button>
                    </li>
                  ))}
                </ul>
              )}
            </div>
          </div>

          {/* Right column: Options + Progress + Download */}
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

              {optionsSlot ? (
                <div className="mt-5">{optionsSlot}</div>
              ) : (
                <div className="mt-5 rounded-[18px] bg-[#F6F0E4]/55 p-4 text-sm text-[#2A2A2A]/70">
                  Tool-specific controls for{" "}
                  <span className="font-semibold text-[#2A2A2A]">
                    {tool.name}
                  </span>{" "}
                  will appear here once this tool&apos;s engine is enabled.
                </div>
              )}

              {/* Progress bar */}
              <div className="mt-6">
                <div className="flex items-center justify-between text-xs font-semibold text-[#2A2A2A]/70">
                  <span>Progress</span>
                  <span>{progress}%</span>
                </div>
                <div className="mt-2 h-2.5 w-full overflow-hidden rounded-full bg-[#F6F0E4]">
                  <div
                    className="h-full rounded-full bg-[#39DA68] transition-all duration-300"
                    style={{ width: `${progress}%` }}
                  />
                </div>
              </div>

              {/* Action buttons */}
              <div className="mt-6 flex flex-col gap-3">
                <button
                  type="button"
                  disabled={isComingSoon || files.length === 0}
                  className="inline-flex h-12 w-full items-center justify-center gap-2 rounded-full bg-[#39DA68] px-6 text-xs font-semibold uppercase tracking-[0.08em] text-[#142619] transition-colors hover:bg-[#2EC65A] disabled:cursor-not-allowed disabled:bg-[#2A2A2A]/10 disabled:text-[#2A2A2A]/40"
                >
                  <Download className="h-4 w-4" />
                  {isComingSoon ? "Coming Soon" : "Process & Download"}
                </button>

                <button
                  type="button"
                  onClick={clearFiles}
                  disabled={files.length === 0 && !error}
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
