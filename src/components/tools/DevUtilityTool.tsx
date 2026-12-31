"use client";

import Link from "next/link";
import { useMemo, useState } from "react";
import { ArrowLeft, Check, Copy, RefreshCw, ShieldCheck } from "lucide-react";
import type { ToolItem } from "@/lib/tools";

function hexToRgb(hex: string) {
  const clean = hex.replace("#", "");
  const r = parseInt(clean.slice(0, 2), 16) || 0;
  const g = parseInt(clean.slice(2, 4), 16) || 0;
  const b = parseInt(clean.slice(4, 6), 16) || 0;
  return { r, g, b };
}

function rgbToHsl(r: number, g: number, b: number) {
  r /= 255;
  g /= 255;
  b /= 255;
  const max = Math.max(r, g, b);
  const min = Math.min(r, g, b);
  let h = 0;
  let s = 0;
  const l = (max + min) / 2;
  if (max !== min) {
    const d = max - min;
    s = l > 0.5 ? d / (2 - max - min) : d / (max + min);
    if (max === r) h = (g - b) / d + (g < b ? 6 : 0);
    else if (max === g) h = (b - r) / d + 2;
    else h = (r - g) / d + 4;
    h /= 6;
  }
  return {
    h: Math.round(h * 360),
    s: Math.round(s * 100),
    l: Math.round(l * 100),
  };
}

export function DevUtilityTool({ tool }: { tool: ToolItem }) {
  const [input, setInput] = useState("");
  const [mode, setMode] = useState<"encode" | "decode">("encode");
  const [jsonIndent, setJsonIndent] = useState(2);
  const [regexPattern, setRegexPattern] = useState("\\b\\w+\\b");
  const [regexFlags, setRegexFlags] = useState("gi");
  const [colorHex, setColorHex] = useState("#39DA68");
  const [uuidCount, setUuidCount] = useState(5);
  const [pwLength, setPwLength] = useState(16);
  const [pwSymbols, setPwSymbols] = useState(true);
  const [generatedList, setGeneratedList] = useState<string>("");
  const [hashResult, setHashResult] = useState<Record<string, string>>({});
  const [copied, setCopied] = useState(false);

  const computedOutput = useMemo(() => {
    try {
      switch (tool.slug) {
        case "json-formatter": {
          if (!input.trim()) return "";
          const parsed = JSON.parse(input);
          return jsonIndent === 0
            ? JSON.stringify(parsed)
            : JSON.stringify(parsed, null, jsonIndent);
        }
        case "base64-converter": {
          if (!input) return "";
          if (mode === "encode") {
            return btoa(unescape(encodeURIComponent(input)));
          }
          return decodeURIComponent(escape(atob(input.trim())));
        }
        case "url-encoder-decoder": {
          if (!input) return "";
          return mode === "encode"
            ? encodeURIComponent(input)
            : decodeURIComponent(input);
        }
        case "jwt-decoder": {
          if (!input.trim()) return "";
          const parts = input.trim().split(".");
          if (parts.length < 2) return "Invalid JWT format (expected 3 parts).";
          const decodePart = (str: string) => {
            const b64 = str.replace(/-/g, "+").replace(/_/g, "/");
            return JSON.parse(decodeURIComponent(escape(atob(b64))));
          };
          return JSON.stringify(
            { header: decodePart(parts[0]), payload: decodePart(parts[1]) },
            null,
            2
          );
        }
        case "regex-tester": {
          if (!input || !regexPattern) return "";
          const re = new RegExp(regexPattern, regexFlags);
          const matches = Array.from(input.matchAll(re)).map((m) => m[0]);
          return `Found ${matches.length} matches:\n${matches.join("\n")}`;
        }
        case "timestamp-converter": {
          const val = input.trim();
          if (!val) {
            return "Enter a Unix timestamp (e.g. 1735600000) or ISO date string (e.g. 2026-12-31).";
          }
          if (/^\d+$/.test(val)) {
            const num = Number(val);
            const ms = val.length <= 10 ? num * 1000 : num;
            const d = new Date(ms);
            return `UTC / ISO: ${d.toISOString()}\nLocal: ${d.toLocaleString()}`;
          }
          const d = new Date(val);
          if (isNaN(d.getTime())) return "Invalid date or timestamp.";
          return `Unix (seconds): ${Math.floor(d.getTime() / 1000)}\nUnix (ms): ${d.getTime()}`;
        }
        default:
          return "";
      }
    } catch (err) {
      return `Error: ${err instanceof Error ? err.message : "Invalid input"}`;
    }
  }, [tool.slug, input, mode, jsonIndent, regexPattern, regexFlags]);

  const generateUuids = () => {
    const arr = Array.from({ length: uuidCount }).map(() =>
      crypto.randomUUID()
    );
    setGeneratedList(arr.join("\n"));
  };

  const generatePasswords = () => {
    const chars =
      "ABCDEFGHJKLMNPQRSTUVWXYZabcdefghijkmnopqrstuvwxyz23456789" +
      (pwSymbols ? "!@#$%^&*-_=+" : "");
    const out: string[] = [];
    for (let k = 0; k < 5; k++) {
      const bytes = new Uint32Array(pwLength);
      crypto.getRandomValues(bytes);
      let pw = "";
      for (let i = 0; i < pwLength; i++) {
        pw += chars[bytes[i] % chars.length];
      }
      out.push(pw);
    }
    setGeneratedList(out.join("\n"));
  };

  const computeHashes = async (textVal: string, file?: File) => {
    const buf = file
      ? await file.arrayBuffer()
      : new TextEncoder().encode(textVal).buffer;
    const algos = ["SHA-1", "SHA-256", "SHA-384", "SHA-512"];
    const results: Record<string, string> = {};
    for (const alg of algos) {
      const digest = await crypto.subtle.digest(alg, buf);
      results[alg] = Array.from(new Uint8Array(digest))
        .map((b) => b.toString(16).padStart(2, "0"))
        .join("");
    }
    setHashResult(results);
  };

  const { r, g, b } = hexToRgb(colorHex);
  const hsl = rgbToHsl(r, g, b);

  const finalOutput =
    tool.slug === "uuid-generator" || tool.slug === "password-generator"
      ? generatedList
      : tool.slug === "hash-generator"
        ? Object.entries(hashResult)
            .map(([k, v]) => `${k}:\n${v}`)
            .join("\n\n")
        : tool.slug === "color-converter"
          ? `HEX: ${colorHex.toUpperCase()}\nRGB: rgb(${r}, ${g}, ${b})\nHSL: hsl(${hsl.h}, ${hsl.s}%, ${hsl.l}%)`
          : computedOutput;

  const copyOut = async () => {
    if (!finalOutput) return;
    await navigator.clipboard.writeText(finalOutput);
    setCopied(true);
    setTimeout(() => setCopied(false), 1500);
  };

  return (
    <div className="bg-gradient-to-b from-[#FCFCFC] via-[#FAF6EE]/60 to-[#FCFCFC] py-10 sm:py-14">
      <div className="mx-auto max-w-[1140px] px-5 sm:px-8">
        <div className="flex flex-wrap items-center justify-between gap-4">
          <Link
            href="/tools?category=dev"
            className="inline-flex items-center gap-2 text-xs font-semibold uppercase tracking-[0.08em] text-[#2A2A2A]/70 hover:text-[#2A2A2A]"
          >
            <ArrowLeft className="h-3.5 w-3.5" />
            <span>Back to developer tools</span>
          </Link>
          <span className="inline-flex items-center gap-1.5 rounded-full bg-[#E6FAEC] px-3.5 py-1.5 text-xs font-semibold text-[#1D5C30]">
            <ShieldCheck className="h-3.5 w-3.5" />
            100% Client-Side
          </span>
        </div>

        <h1 className="font-display mt-5 text-3xl font-extrabold tracking-[-0.02em] text-[#2A2A2A] sm:text-5xl">
          {tool.name}
        </h1>
        <p className="mt-2.5 max-w-2xl text-base text-[#2A2A2A]/70">
          {tool.description}
        </p>

        <div className="mt-8 rounded-[24px] border border-[#2A2A2A]/10 bg-[#FCFCFC] p-6 space-y-5">
          {tool.slug === "json-formatter" && (
            <div className="flex gap-2">
              {[
                { label: "2 Spaces", val: 2 },
                { label: "4 Spaces", val: 4 },
                { label: "Minify", val: 0 },
              ].map((opt) => (
                <button
                  key={opt.label}
                  type="button"
                  onClick={() => setJsonIndent(opt.val)}
                  className={`h-9 rounded-full border px-4 text-xs font-semibold ${
                    jsonIndent === opt.val
                      ? "border-[#39DA68] bg-[#E6FAEC] text-[#1D5C30]"
                      : "border-[#2A2A2A]/12"
                  }`}
                >
                  {opt.label}
                </button>
              ))}
            </div>
          )}

          {(tool.slug === "base64-converter" ||
            tool.slug === "url-encoder-decoder") && (
            <div className="flex gap-2">
              {(["encode", "decode"] as const).map((m) => (
                <button
                  key={m}
                  type="button"
                  onClick={() => setMode(m)}
                  className={`h-9 rounded-full border px-5 text-xs font-semibold uppercase ${
                    mode === m
                      ? "border-[#39DA68] bg-[#E6FAEC] text-[#1D5C30]"
                      : "border-[#2A2A2A]/12"
                  }`}
                >
                  {m}
                </button>
              ))}
            </div>
          )}

          {tool.slug === "regex-tester" && (
            <div className="grid gap-3 sm:grid-cols-3">
              <input
                type="text"
                value={regexPattern}
                onChange={(e) => setRegexPattern(e.target.value)}
                placeholder="Pattern..."
                className="sm:col-span-2 h-10 rounded-full border border-[#2A2A2A]/15 px-4 font-mono text-xs"
              />
              <input
                type="text"
                value={regexFlags}
                onChange={(e) => setRegexFlags(e.target.value)}
                placeholder="Flags (gi)"
                className="h-10 rounded-full border border-[#2A2A2A]/15 px-4 font-mono text-xs"
              />
            </div>
          )}

          {tool.slug === "uuid-generator" && (
            <div className="flex flex-wrap items-center gap-4">
              <span className="text-xs font-semibold">Count: {uuidCount}</span>
              <input
                type="range"
                min={1}
                max={50}
                value={uuidCount}
                onChange={(e) => setUuidCount(Number(e.target.value))}
                className="w-40 accent-[#39DA68]"
              />
              <button
                type="button"
                onClick={generateUuids}
                className="inline-flex h-10 items-center gap-1.5 rounded-full bg-[#39DA68] px-5 text-xs font-semibold text-[#142619]"
              >
                <RefreshCw className="h-3.5 w-3.5" />
                Generate UUIDs
              </button>
            </div>
          )}

          {tool.slug === "password-generator" && (
            <div className="flex flex-wrap items-center gap-4">
              <span className="text-xs font-semibold">Length: {pwLength}</span>
              <input
                type="range"
                min={8}
                max={48}
                value={pwLength}
                onChange={(e) => setPwLength(Number(e.target.value))}
                className="w-40 accent-[#39DA68]"
              />
              <label className="inline-flex items-center gap-1.5 text-xs font-semibold">
                <input
                  type="checkbox"
                  checked={pwSymbols}
                  onChange={(e) => setPwSymbols(e.target.checked)}
                  className="accent-[#39DA68]"
                />
                Symbols
              </label>
              <button
                type="button"
                onClick={generatePasswords}
                className="inline-flex h-10 items-center gap-1.5 rounded-full bg-[#39DA68] px-5 text-xs font-semibold text-[#142619]"
              >
                <RefreshCw className="h-3.5 w-3.5" />
                Generate 5 Passwords
              </button>
            </div>
          )}

          {tool.slug === "color-converter" && (
            <div className="flex flex-wrap items-center gap-4">
              <input
                type="color"
                value={colorHex}
                onChange={(e) => setColorHex(e.target.value)}
                className="h-12 w-16 cursor-pointer rounded-xl border border-[#2A2A2A]/15"
              />
              <input
                type="text"
                value={colorHex}
                onChange={(e) => setColorHex(e.target.value)}
                className="h-10 w-36 rounded-full border border-[#2A2A2A]/15 px-4 font-mono text-xs uppercase"
              />
            </div>
          )}

          {tool.slug === "hash-generator" && (
            <div className="flex flex-wrap items-center gap-3">
              <button
                type="button"
                onClick={() => computeHashes(input)}
                className="inline-flex h-10 items-center rounded-full bg-[#39DA68] px-5 text-xs font-semibold text-[#142619]"
              >
                Hash Text
              </button>
              <label className="cursor-pointer rounded-full border border-[#2A2A2A]/15 px-4 py-2 text-xs font-semibold hover:bg-[#F6F0E4]">
                Or Hash a File
                <input
                  type="file"
                  className="sr-only"
                  onChange={(e) => {
                    const f = e.target.files?.[0];
                    if (f) computeHashes("", f);
                  }}
                />
              </label>
            </div>
          )}

          <div className="grid gap-4 md:grid-cols-2">
            {tool.slug !== "uuid-generator" &&
              tool.slug !== "password-generator" &&
              tool.slug !== "color-converter" && (
                <div>
                  <label className="mb-1.5 block text-xs font-semibold text-[#2A2A2A]/70">
                    Input
                  </label>
                  <textarea
                    value={input}
                    onChange={(e) => setInput(e.target.value)}
                    placeholder="Paste input here..."
                    rows={10}
                    className="w-full rounded-[16px] border border-[#2A2A2A]/12 bg-[#F6F0E4]/35 p-4 font-mono text-xs focus:border-[#39DA68] focus:outline-none"
                  />
                </div>
              )}

            <div
              className={
                tool.slug === "uuid-generator" ||
                tool.slug === "password-generator" ||
                tool.slug === "color-converter"
                  ? "md:col-span-2"
                  : ""
              }
            >
              <label className="mb-1.5 block text-xs font-semibold text-[#2A2A2A]/70">
                Output
              </label>
              <textarea
                readOnly
                value={finalOutput}
                rows={10}
                className="w-full rounded-[16px] border border-[#2A2A2A]/12 bg-white p-4 font-mono text-xs"
              />
            </div>
          </div>

          <button
            type="button"
            onClick={copyOut}
            className="inline-flex h-11 items-center gap-2 rounded-full bg-[#39DA68] px-6 text-xs font-semibold uppercase tracking-[0.06em] text-[#142619]"
          >
            {copied ? <Check className="h-4 w-4" /> : <Copy className="h-4 w-4" />}
            {copied ? "Copied!" : "Copy Output"}
          </button>
        </div>
      </div>
    </div>
  );
}
