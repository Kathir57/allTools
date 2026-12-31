"use client";

import { useState } from "react";
import {
  AlertCircle,
  CheckCircle2,
  FileText,
  Printer,
  Trash2,
  Upload,
} from "lucide-react";
import { ToolNestLogo } from "@/components/Navbar";
import { formatBytes } from "@/lib/file-helpers";

const ACCEPTED_EXT = [".pdf", ".jpg", ".jpeg", ".png", ".webp", ".docx"];

export default function UploadPage() {
  const [customerName, setCustomerName] = useState("");
  const [files, setFiles] = useState<File[]>([]);
  const [copies, setCopies] = useState(1);
  const [colorMode, setColorMode] = useState<"bw" | "color">("bw");
  const [paperSize, setPaperSize] = useState("A4");
  const [note, setNote] = useState("");

  const [error, setError] = useState<string | null>(null);
  const [progress, setProgress] = useState(0);
  const [sending, setSending] = useState(false);
  const [tokenResult, setTokenResult] = useState<{
    token: string;
    fileCount: number;
  } | null>(null);

  const handleFileSelect = (incoming: FileList | null) => {
    if (!incoming) return;
    setError(null);
    const next: File[] = [];

    for (const f of Array.from(incoming)) {
      const lower = f.name.toLowerCase();
      const extOk = ACCEPTED_EXT.some((ext) => lower.endsWith(ext));
      if (!extOk) {
        setError(
          `"${f.name}" is not supported. Only PDF, JPG, PNG, WEBP, and DOCX are accepted — please send a PDF.`
        );
        return;
      }
      if (f.size > 20 * 1024 * 1024) {
        setError(`"${f.name}" is over 20 MB. Maximum 20 MB per file.`);
        return;
      }
      next.push(f);
    }

    setFiles((prev) => {
      const merged = [...prev, ...next];
      if (merged.length > 10) {
        setError("Maximum 10 files allowed per order.");
        return prev;
      }
      return merged;
    });
  };

  const handleSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    setError(null);

    if (!customerName.trim()) {
      setError("Please enter your name.");
      return;
    }
    if (files.length === 0) {
      setError("Please select at least one file to print.");
      return;
    }

    const formData = new FormData();
    formData.append("customerName", customerName.trim());
    formData.append("copies", String(copies));
    formData.append("colorMode", colorMode);
    formData.append("paperSize", paperSize);
    formData.append("note", note.trim());
    for (const f of files) {
      formData.append("files", f);
    }

    setSending(true);
    setProgress(0);

    const xhr = new XMLHttpRequest();
    xhr.open("POST", "/api/qr-print/upload");

    xhr.upload.onprogress = (ev) => {
      if (ev.lengthComputable) {
        setProgress(Math.round((ev.loaded / ev.total) * 95));
      }
    };

    xhr.onload = () => {
      setSending(false);
      try {
        const data = JSON.parse(xhr.responseText) as {
          token?: string;
          fileCount?: number;
          error?: string;
        };
        if (xhr.status >= 200 && xhr.status < 300 && data.token) {
          setProgress(100);
          setTokenResult({
            token: data.token,
            fileCount: data.fileCount ?? files.length,
          });
        } else {
          setProgress(0);
          setError(data.error || "Upload failed. Please try again.");
        }
      } catch {
        setProgress(0);
        setError("Unexpected server response.");
      }
    };

    xhr.onerror = () => {
      setSending(false);
      setProgress(0);
      setError("Network error while sending files to shop.");
    };

    xhr.send(formData);
  };

  return (
    <div className="min-h-screen bg-gradient-to-b from-[#FCFCFC] via-[#FAF6EE] to-[#F6E4CC]/55 px-4 py-6 text-[#2A2A2A] sm:py-10">
      <div className="mx-auto max-w-lg">
        <div className="flex items-center justify-between">
          <ToolNestLogo />
          <span className="inline-flex items-center gap-1.5 rounded-full bg-[#E6FAEC] px-3 py-1 text-xs font-semibold text-[#1D5C30]">
            <Printer className="h-3.5 w-3.5" />
            QR Print
          </span>
        </div>

        {tokenResult ? (
          <div className="mt-6 rounded-[24px] border border-[#39DA68] bg-[#FCFCFC] p-7 text-center">
            <span className="mx-auto flex h-14 w-14 items-center justify-center rounded-full bg-[#E6FAEC] text-[#16A34A]">
              <CheckCircle2 className="h-8 w-8" />
            </span>
            <h1 className="font-display mt-4 text-2xl font-extrabold">
              Files Sent to Shop!
            </h1>
            <p className="mt-1 text-sm text-[#2A2A2A]/70">
              Show this token number at the counter:
            </p>
            <div className="font-display mt-5 rounded-[20px] bg-[#E6FAEC] py-5 text-4xl font-extrabold tracking-wider text-[#142619]">
              {tokenResult.token}
            </div>
            <p className="mt-3 text-xs text-[#2A2A2A]/65">
              {tokenResult.fileCount}{" "}
              {tokenResult.fileCount === 1 ? "file" : "files"} · {copies}{" "}
              {copies === 1 ? "copy" : "copies"} ·{" "}
              {colorMode === "color" ? "Colour" : "B&W"} · {paperSize}
            </p>
            <button
              type="button"
              onClick={() => {
                setTokenResult(null);
                setFiles([]);
                setNote("");
                setProgress(0);
              }}
              className="mt-6 h-12 w-full rounded-full bg-[#39DA68] text-xs font-semibold uppercase tracking-[0.08em] text-[#142619]"
            >
              Send Another Order
            </button>
          </div>
        ) : (
          <form
            onSubmit={handleSubmit}
            className="mt-6 space-y-5 rounded-[24px] border border-[#2A2A2A]/10 bg-[#FCFCFC] p-5 sm:p-7"
          >
            <div>
              <h1 className="font-display text-2xl font-extrabold tracking-[-0.02em] sm:text-3xl">
                Send Files to Print
              </h1>
              <p className="mt-1.5 text-xs leading-relaxed text-[#2A2A2A]/70">
                Your files are sent to this shop for printing and deleted within
                24 hours.
              </p>
            </div>

            <div>
              <label className="text-xs font-semibold uppercase tracking-[0.06em] text-[#2A2A2A]/75">
                Your Name *
              </label>
              <input
                type="text"
                required
                value={customerName}
                onChange={(e) => setCustomerName(e.target.value)}
                placeholder="Enter your name..."
                className="mt-1.5 h-12 w-full rounded-full border border-[#2A2A2A]/15 bg-[#F6F0E4]/40 px-5 text-sm focus:border-[#39DA68] focus:outline-none"
              />
            </div>

            <div>
              <label className="text-xs font-semibold uppercase tracking-[0.06em] text-[#2A2A2A]/75">
                Files (PDF, JPG, PNG, WEBP, DOCX) *
              </label>
              <label className="mt-1.5 flex cursor-pointer flex-col items-center justify-center rounded-[20px] border border-dashed border-[#2A2A2A]/25 bg-[#F6F0E4]/45 px-4 py-6 text-center hover:border-[#39DA68]">
                <input
                  type="file"
                  multiple
                  accept=".pdf,.jpg,.jpeg,.png,.webp,.docx"
                  className="sr-only"
                  onChange={(e) => {
                    handleFileSelect(e.target.files);
                    e.target.value = "";
                  }}
                />
                <Upload className="h-6 w-6 text-[#2A2A2A]/75" />
                <p className="mt-2 text-sm font-semibold">
                  Tap to choose files
                </p>
                <p className="mt-0.5 text-[11px] text-[#2A2A2A]/60">
                  Max 20 MB per file · Up to 10 files
                </p>
              </label>

              {files.length > 0 && (
                <ul className="mt-3 space-y-2">
                  {files.map((f, idx) => (
                    <li
                      key={`${f.name}-${idx}`}
                      className="flex items-center justify-between rounded-[14px] bg-[#F6F0E4]/55 px-3.5 py-2 text-xs"
                    >
                      <span className="flex min-w-0 items-center gap-2 font-semibold">
                        <FileText className="h-4 w-4 shrink-0" />
                        <span className="truncate">{f.name}</span>
                        <span className="shrink-0 font-normal text-[#2A2A2A]/60">
                          ({formatBytes(f.size)})
                        </span>
                      </span>
                      <button
                        type="button"
                        onClick={() =>
                          setFiles((prev) => prev.filter((_, i) => i !== idx))
                        }
                        className="ml-2 text-[#2A2A2A]/55 hover:text-red-600"
                      >
                        <Trash2 className="h-4 w-4" />
                      </button>
                    </li>
                  ))}
                </ul>
              )}
            </div>

            <div className="grid grid-cols-2 gap-3">
              <div>
                <label className="text-xs font-semibold uppercase tracking-[0.06em] text-[#2A2A2A]/75">
                  Copies
                </label>
                <div className="mt-1.5 flex h-11 items-center justify-between rounded-full border border-[#2A2A2A]/15 px-2">
                  <button
                    type="button"
                    onClick={() => setCopies((c) => Math.max(1, c - 1))}
                    className="flex h-8 w-8 items-center justify-center rounded-full bg-[#F6F0E4] font-bold"
                  >
                    −
                  </button>
                  <span className="text-sm font-bold">{copies}</span>
                  <button
                    type="button"
                    onClick={() => setCopies((c) => Math.min(100, c + 1))}
                    className="flex h-8 w-8 items-center justify-center rounded-full bg-[#F6F0E4] font-bold"
                  >
                    +
                  </button>
                </div>
              </div>

              <div>
                <label className="text-xs font-semibold uppercase tracking-[0.06em] text-[#2A2A2A]/75">
                  Paper Size
                </label>
                <select
                  value={paperSize}
                  onChange={(e) => setPaperSize(e.target.value)}
                  className="mt-1.5 h-11 w-full rounded-full border border-[#2A2A2A]/15 bg-[#F6F0E4]/40 px-4 text-sm font-semibold"
                >
                  <option value="A4">A4</option>
                  <option value="A3">A3</option>
                  <option value="4x6">4×6 Photo</option>
                  <option value="5x7">5×7 Photo</option>
                  <option value="Letter">Letter</option>
                </select>
              </div>
            </div>

            <div>
              <label className="text-xs font-semibold uppercase tracking-[0.06em] text-[#2A2A2A]/75">
                Print Colour
              </label>
              <div className="mt-1.5 grid grid-cols-2 gap-2.5">
                <button
                  type="button"
                  onClick={() => setColorMode("bw")}
                  className={`h-11 rounded-full border text-xs font-semibold ${
                    colorMode === "bw"
                      ? "border-[#39DA68] bg-[#E6FAEC] text-[#1D5C30]"
                      : "border-[#2A2A2A]/15"
                  }`}
                >
                  Black &amp; White
                </button>
                <button
                  type="button"
                  onClick={() => setColorMode("color")}
                  className={`h-11 rounded-full border text-xs font-semibold ${
                    colorMode === "color"
                      ? "border-[#39DA68] bg-[#E6FAEC] text-[#1D5C30]"
                      : "border-[#2A2A2A]/15"
                  }`}
                >
                  Colour
                </button>
              </div>
            </div>

            <div>
              <label className="text-xs font-semibold uppercase tracking-[0.06em] text-[#2A2A2A]/75">
                Note (Optional)
              </label>
              <input
                type="text"
                value={note}
                onChange={(e) => setNote(e.target.value)}
                placeholder="e.g. Double-sided, glossy paper..."
                className="mt-1.5 h-11 w-full rounded-full border border-[#2A2A2A]/15 bg-[#F6F0E4]/40 px-5 text-sm"
              />
            </div>

            {error && (
              <div
                role="alert"
                className="flex items-start gap-2.5 rounded-[16px] border border-red-300 bg-red-50 p-3.5 text-xs text-red-900"
              >
                <AlertCircle className="mt-0.5 h-4 w-4 shrink-0 text-red-600" />
                <span>{error}</span>
              </div>
            )}

            {sending && (
              <div>
                <div className="flex justify-between text-xs font-semibold text-[#2A2A2A]/75">
                  <span>Sending to shop...</span>
                  <span>{progress}%</span>
                </div>
                <div className="mt-1.5 h-2.5 w-full overflow-hidden rounded-full bg-[#F6F0E4]">
                  <div
                    className="h-full rounded-full bg-[#39DA68] transition-all"
                    style={{ width: `${progress}%` }}
                  />
                </div>
              </div>
            )}

            <button
              type="submit"
              disabled={sending}
              className="h-12 w-full rounded-full bg-[#39DA68] text-xs font-semibold uppercase tracking-[0.08em] text-[#142619] transition-colors hover:bg-[#2EC65A] disabled:opacity-50"
            >
              {sending ? "Sending..." : "Send to Print"}
            </button>
          </form>
        )}
      </div>
    </div>
  );
}
