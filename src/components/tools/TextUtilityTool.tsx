"use client";

import Link from "next/link";
import { useMemo, useState } from "react";
import { ArrowLeft, Check, Copy, Download, ShieldCheck, Trash2 } from "lucide-react";
import type { ToolItem } from "@/lib/tools";
import { downloadBlob } from "@/lib/file-helpers";

const LOREM_PARAS = [
  "Lorem ipsum dolor sit amet, consectetur adipiscing elit. Sed do eiusmod tempor incididunt ut labore et dolore magna aliqua. Ut enim ad minim veniam, quis nostrud exercitation ullamco laboris.",
  "Duis aute irure dolor in reprehenderit in voluptate velit esse cillum dolore eu fugiat nulla pariatur. Excepteur sint occaecat cupidatat non proident, sunt in culpa qui officia deserunt mollit anim id est laborum.",
  "Curabitur pretium tincidunt lacus. Nulla gravida orci a odio. Nullam varius, turpis et commodo pharetra, est eros bibendum elit, nec luctus magna felis sollicitudin mauris.",
  "Integer in mauris eu nibh euismod gravida. Duis ac tellus et risus vulputate vehicula. Donec lobortis risus a elit. Etiam tempor. Ut ullamcorper, ligula eu tempor congue, eros est euismod turpis.",
];

export function TextUtilityTool({ tool }: { tool: ToolItem }) {
  const [input, setInput] = useState("");
  const [secondInput, setSecondInput] = useState("");
  const [findStr, setFindStr] = useState("");
  const [replaceStr, setReplaceStr] = useState("");
  const [useRegex, setUseRegex] = useState(false);
  const [caseSensitive, setCaseSensitive] = useState(false);
  const [caseMode, setCaseMode] = useState<
    "upper" | "lower" | "title" | "sentence" | "camel" | "snake" | "kebab"
  >("title");
  const [loremCount, setLoremCount] = useState(2);
  const [copied, setCopied] = useState(false);

  const wordStats = useMemo(() => {
    const trimmed = input.trim();
    const words = trimmed ? trimmed.split(/\s+/).length : 0;
    const chars = input.length;
    const charsNoSpace = input.replace(/\s/g, "").length;
    const sentences = trimmed
      ? trimmed.split(/[.!?]+/).filter((s) => s.trim().length > 0).length
      : 0;
    const paragraphs = trimmed
      ? trimmed.split(/\n\s*\n/).filter((p) => p.trim().length > 0).length
      : 0;
    const readMin = Math.max(1, Math.ceil(words / 200));
    return { words, chars, charsNoSpace, sentences, paragraphs, readMin };
  }, [input]);

  const outputText = useMemo(() => {
    switch (tool.slug) {
      case "case-converter": {
        if (!input) return "";
        if (caseMode === "upper") return input.toUpperCase();
        if (caseMode === "lower") return input.toLowerCase();
        if (caseMode === "title") {
          return input.replace(
            /\w\S*/g,
            (w) => w.charAt(0).toUpperCase() + w.slice(1).toLowerCase()
          );
        }
        if (caseMode === "sentence") {
          return input
            .toLowerCase()
            .replace(/(^\s*\w|[.!?]\s+\w)/g, (c) => c.toUpperCase());
        }
        const words = input
          .replace(/([a-z])([A-Z])/g, "$1 $2")
          .toLowerCase()
          .split(/[^a-z0-9]+/)
          .filter(Boolean);
        if (caseMode === "camel") {
          return words
            .map((w, i) =>
              i === 0 ? w : w.charAt(0).toUpperCase() + w.slice(1)
            )
            .join("");
        }
        if (caseMode === "snake") return words.join("_");
        return words.join("-");
      }

      case "duplicate-line-remover": {
        const lines = input
          .split(/\r?\n/)
          .map((l) => l.trim())
          .filter((l) => l.length > 0);
        const unique = Array.from(new Set(lines));
        return unique.sort((a, b) => a.localeCompare(b)).join("\n");
      }

      case "lorem-ipsum-generator":
        return Array.from({ length: loremCount })
          .map((_, i) => LOREM_PARAS[i % LOREM_PARAS.length])
          .join("\n\n");

      case "find-replace-text": {
        if (!findStr) return input;
        try {
          const flags = caseSensitive ? "g" : "gi";
          if (useRegex) {
            return input.replace(new RegExp(findStr, flags), replaceStr);
          }
          const escaped = findStr.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
          return input.replace(new RegExp(escaped, flags), replaceStr);
        } catch {
          return "Invalid Regular Expression.";
        }
      }

      case "slug-generator":
        return input
          .toLowerCase()
          .trim()
          .replace(/[^\w\s-]/g, "")
          .replace(/[\s_-]+/g, "-")
          .replace(/^-+|-+$/g, "");

      case "markdown-previewer": {
        return input
          .replace(/^### (.*$)/gim, "<h3>$1</h3>")
          .replace(/^## (.*$)/gim, "<h2>$1</h2>")
          .replace(/^# (.*$)/gim, "<h1>$1</h1>")
          .replace(/\*\*(.*?)\*\*/gim, "<strong>$1</strong>")
          .replace(/\*(.*?)\*/gim, "<em>$1</em>")
          .replace(/`(.*?)`/gim, "<code>$1</code>")
          .replace(/\n/gim, "<br />");
      }

      default:
        return input;
    }
  }, [
    tool.slug,
    input,
    caseMode,
    loremCount,
    findStr,
    replaceStr,
    useRegex,
    caseSensitive,
  ]);

  const diffLines = useMemo(() => {
    if (tool.slug !== "text-diff-checker") return [];
    const a = input.split(/\r?\n/);
    const b = secondInput.split(/\r?\n/);
    const max = Math.max(a.length, b.length);
    const res: { type: "same" | "added" | "removed"; text: string }[] = [];
    for (let i = 0; i < max; i++) {
      if (a[i] === b[i]) {
        if (a[i] !== undefined) res.push({ type: "same", text: a[i] });
      } else {
        if (a[i] !== undefined) res.push({ type: "removed", text: a[i] });
        if (b[i] !== undefined) res.push({ type: "added", text: b[i] });
      }
    }
    return res;
  }, [tool.slug, input, secondInput]);

  const copyOutput = async () => {
    const val = tool.slug === "word-counter" ? input : outputText;
    if (!val) return;
    await navigator.clipboard.writeText(val);
    setCopied(true);
    setTimeout(() => setCopied(false), 1500);
  };

  return (
    <div className="bg-gradient-to-b from-[#FCFCFC] via-[#FAF6EE]/60 to-[#FCFCFC] py-10 sm:py-14">
      <div className="mx-auto max-w-[1140px] px-5 sm:px-8">
        <div className="flex flex-wrap items-center justify-between gap-4">
          <Link
            href="/tools?category=text"
            className="inline-flex items-center gap-2 text-xs font-semibold uppercase tracking-[0.08em] text-[#2A2A2A]/70 hover:text-[#2A2A2A]"
          >
            <ArrowLeft className="h-3.5 w-3.5" />
            <span>Back to text tools</span>
          </Link>
          <span className="inline-flex items-center gap-1.5 rounded-full bg-[#E6FAEC] px-3.5 py-1.5 text-xs font-semibold text-[#1D5C30]">
            <ShieldCheck className="h-3.5 w-3.5" />
            100% Browser-Side
          </span>
        </div>

        <h1 className="font-display mt-5 text-3xl font-extrabold tracking-[-0.02em] text-[#2A2A2A] sm:text-5xl">
          {tool.name}
        </h1>
        <p className="mt-2.5 max-w-2xl text-base text-[#2A2A2A]/70">
          {tool.description}
        </p>

        <div className="mt-8 rounded-[24px] border border-[#2A2A2A]/10 bg-[#FCFCFC] p-6 space-y-5">
          {/* Tool-specific controls */}
          {tool.slug === "case-converter" && (
            <div className="flex flex-wrap gap-2">
              {(
                [
                  { id: "upper", label: "UPPERCASE" },
                  { id: "lower", label: "lowercase" },
                  { id: "title", label: "Title Case" },
                  { id: "sentence", label: "Sentence case" },
                  { id: "camel", label: "camelCase" },
                  { id: "snake", label: "snake_case" },
                  { id: "kebab", label: "kebab-case" },
                ] as const
              ).map((m) => (
                <button
                  key={m.id}
                  type="button"
                  onClick={() => setCaseMode(m.id)}
                  className={`h-9 rounded-full border px-4 text-xs font-semibold ${
                    caseMode === m.id
                      ? "border-[#39DA68] bg-[#E6FAEC] text-[#1D5C30]"
                      : "border-[#2A2A2A]/12"
                  }`}
                >
                  {m.label}
                </button>
              ))}
            </div>
          )}

          {tool.slug === "lorem-ipsum-generator" && (
            <div className="flex items-center gap-4">
              <span className="text-xs font-semibold">Paragraphs: {loremCount}</span>
              <input
                type="range"
                min={1}
                max={10}
                value={loremCount}
                onChange={(e) => setLoremCount(Number(e.target.value))}
                className="w-48 accent-[#39DA68]"
              />
            </div>
          )}

          {tool.slug === "find-replace-text" && (
            <div className="grid gap-3 sm:grid-cols-4">
              <input
                type="text"
                placeholder="Find..."
                value={findStr}
                onChange={(e) => setFindStr(e.target.value)}
                className="h-10 rounded-full border border-[#2A2A2A]/15 px-4 text-xs"
              />
              <input
                type="text"
                placeholder="Replace with..."
                value={replaceStr}
                onChange={(e) => setReplaceStr(e.target.value)}
                className="h-10 rounded-full border border-[#2A2A2A]/15 px-4 text-xs"
              />
              <label className="inline-flex items-center gap-2 text-xs font-semibold">
                <input
                  type="checkbox"
                  checked={useRegex}
                  onChange={(e) => setUseRegex(e.target.checked)}
                  className="accent-[#39DA68]"
                />
                Use RegEx
              </label>
              <label className="inline-flex items-center gap-2 text-xs font-semibold">
                <input
                  type="checkbox"
                  checked={caseSensitive}
                  onChange={(e) => setCaseSensitive(e.target.checked)}
                  className="accent-[#39DA68]"
                />
                Case Sensitive
              </label>
            </div>
          )}

          {tool.slug === "word-counter" && (
            <div className="grid grid-cols-2 gap-3 sm:grid-cols-6">
              {[
                { label: "Words", val: wordStats.words },
                { label: "Characters", val: wordStats.chars },
                { label: "No Spaces", val: wordStats.charsNoSpace },
                { label: "Sentences", val: wordStats.sentences },
                { label: "Paragraphs", val: wordStats.paragraphs },
                { label: "Read Time", val: `${wordStats.readMin} min` },
              ].map((s) => (
                <div
                  key={s.label}
                  className="rounded-[16px] bg-[#F6F0E4]/65 p-3 text-center"
                >
                  <p className="font-display text-2xl font-extrabold text-[#1D5C30]">
                    {s.val}
                  </p>
                  <p className="text-[11px] font-semibold text-[#2A2A2A]/65">
                    {s.label}
                  </p>
                </div>
              ))}
            </div>
          )}

          {/* Input / Output Editors */}
          {tool.slug === "text-diff-checker" ? (
            <div className="space-y-4">
              <div className="grid gap-4 md:grid-cols-2">
                <textarea
                  value={input}
                  onChange={(e) => setInput(e.target.value)}
                  placeholder="Paste original text here..."
                  rows={8}
                  className="w-full rounded-[16px] border border-[#2A2A2A]/12 bg-[#F6F0E4]/35 p-4 text-xs focus:border-[#39DA68] focus:outline-none"
                />
                <textarea
                  value={secondInput}
                  onChange={(e) => setSecondInput(e.target.value)}
                  placeholder="Paste modified text here..."
                  rows={8}
                  className="w-full rounded-[16px] border border-[#2A2A2A]/12 bg-[#F6F0E4]/35 p-4 text-xs focus:border-[#39DA68] focus:outline-none"
                />
              </div>
              <div className="max-h-72 overflow-auto rounded-[16px] border border-[#2A2A2A]/10 bg-white p-4 font-mono text-xs space-y-1">
                {diffLines.length === 0 ? (
                  <p className="text-[#2A2A2A]/50">Diff results appear here.</p>
                ) : (
                  diffLines.map((line, i) => (
                    <div
                      key={i}
                      className={`rounded px-2 py-0.5 ${
                        line.type === "added"
                          ? "bg-[#E6FAEC] text-[#1D5C30]"
                          : line.type === "removed"
                            ? "bg-red-50 text-red-700 line-through"
                            : "text-[#2A2A2A]/80"
                      }`}
                    >
                      {line.type === "added"
                        ? "+ "
                        : line.type === "removed"
                          ? "- "
                          : "  "}
                      {line.text}
                    </div>
                  ))
                )}
              </div>
            </div>
          ) : (
            <div className="grid gap-4 md:grid-cols-2">
              {tool.slug !== "lorem-ipsum-generator" && (
                <div>
                  <label className="mb-1.5 block text-xs font-semibold text-[#2A2A2A]/70">
                    Input Text
                  </label>
                  <textarea
                    value={input}
                    onChange={(e) => setInput(e.target.value)}
                    placeholder="Type or paste your text here..."
                    rows={11}
                    className="w-full rounded-[16px] border border-[#2A2A2A]/12 bg-[#F6F0E4]/35 p-4 text-xs leading-relaxed focus:border-[#39DA68] focus:outline-none"
                  />
                </div>
              )}

              {tool.slug !== "word-counter" && (
                <div
                  className={
                    tool.slug === "lorem-ipsum-generator" ? "md:col-span-2" : ""
                  }
                >
                  <label className="mb-1.5 block text-xs font-semibold text-[#2A2A2A]/70">
                    {tool.slug === "markdown-previewer"
                      ? "Live Preview"
                      : "Output"}
                  </label>
                  {tool.slug === "markdown-previewer" ? (
                    <div
                      className="prose prose-sm min-h-[245px] max-w-none rounded-[16px] border border-[#2A2A2A]/12 bg-white p-4 text-sm"
                      dangerouslySetInnerHTML={{ __html: outputText }}
                    />
                  ) : (
                    <textarea
                      readOnly
                      value={outputText}
                      rows={11}
                      className="w-full rounded-[16px] border border-[#2A2A2A]/12 bg-white p-4 text-xs leading-relaxed"
                    />
                  )}
                </div>
              )}
            </div>
          )}

          <div className="flex flex-wrap gap-3">
            <button
              type="button"
              onClick={copyOutput}
              className="inline-flex h-11 items-center gap-2 rounded-full bg-[#39DA68] px-6 text-xs font-semibold uppercase tracking-[0.06em] text-[#142619]"
            >
              {copied ? <Check className="h-4 w-4" /> : <Copy className="h-4 w-4" />}
              {copied ? "Copied!" : "Copy Result"}
            </button>
            <button
              type="button"
              onClick={() =>
                downloadBlob(
                  new Blob([outputText], { type: "text/plain;charset=utf-8" }),
                  `${tool.slug}.txt`
                )
              }
              className="inline-flex h-11 items-center gap-2 rounded-full border border-[#2A2A2A]/15 px-6 text-xs font-semibold uppercase tracking-[0.06em]"
            >
              <Download className="h-4 w-4" />
              Download .TXT
            </button>
            <button
              type="button"
              onClick={() => {
                setInput("");
                setSecondInput("");
              }}
              className="inline-flex h-11 items-center gap-2 rounded-full border border-[#2A2A2A]/15 px-5 text-xs font-semibold uppercase tracking-[0.06em]"
            >
              <Trash2 className="h-4 w-4" />
              Clear
            </button>
          </div>
        </div>
      </div>
    </div>
  );
}
