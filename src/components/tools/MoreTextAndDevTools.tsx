"use client";

import { useEffect, useState } from "react";
import { PDFDocument } from "pdf-lib";
import QRCode from "qrcode";
import { Check, Copy, Download } from "lucide-react";
import type { ToolItem } from "@/lib/tools";
import { ToolShell } from "@/components/ToolShell";
import { downloadBlob, formatBytes } from "@/lib/file-helpers";

const MORSE_MAP: Record<string, string> = {
  A: ".-", B: "-...", C: "-.-.", D: "-..", E: ".", F: "..-.", G: "--.",
  H: "....", I: "..", J: ".---", K: "-.-", L: ".-..", M: "--", N: "-.",
  O: "---", P: ".--.", Q: "--.-", R: ".-.", S: "...", T: "-", U: "..-",
  V: "...-", W: ".--", X: "-..-", Y: "-.--", Z: "--..",
  "0": "-----", "1": ".----", "2": "..---", "3": "...--", "4": "....-",
  "5": ".....", "6": "-....", "7": "--...", "8": "---..", "9": "----.",
};
const MORSE_REV = Object.fromEntries(
  Object.entries(MORSE_MAP).map(([k, v]) => [v, k])
);

function CopyBtn({ text }: { text: string }) {
  const [copied, setCopied] = useState(false);
  return (
    <button
      type="button"
      onClick={() => {
        navigator.clipboard?.writeText(text);
        setCopied(true);
        setTimeout(() => setCopied(false), 1400);
      }}
      className="inline-flex h-8 items-center gap-1.5 rounded-full border border-[#2A2A2A]/15 bg-white px-3 text-xs font-semibold hover:bg-[#E6FAEC]"
    >
      {copied ? <Check className="h-3.5 w-3.5 text-[#1D5C30]" /> : <Copy className="h-3.5 w-3.5" />}
      {copied ? "Copied" : "Copy"}
    </button>
  );
}

export function MoreTextAndDevTools({ tool }: { tool: ToolItem }) {
  const [files, setFiles] = useState<File[]>([]);
  const [error, setError] = useState<string | null>(null);
  const [input, setInput] = useState("");
  const [mode, setMode] = useState("a");
  const [extraA, setExtraA] = useState("");
  const [extraB, setExtraB] = useState("");
  const [extraC, setExtraC] = useState("WPA");
  const [qrUrl, setQrUrl] = useState<string | null>(null);
  const [pdfMeta, setPdfMeta] = useState<Record<string, string> | null>(null);
  const [chmodBits, setChmodBits] = useState([true, true, true, true, false, true, true, false, true]);

  const computeTextOutput = (): string => {
    switch (tool.slug) {
      case "line-sorter": {
        const lines = input.split(/\r?\n/);
        if (mode === "b") return [...lines].sort((a, b) => b.localeCompare(a)).join("\n");
        if (mode === "c") return [...lines].sort((a, b) => a.length - b.length).join("\n");
        if (mode === "d") return [...lines].sort((a, b) => Number(a) - Number(b)).join("\n");
        return [...lines].sort((a, b) => a.localeCompare(b)).join("\n");
      }
      case "reverse-text": {
        if (mode === "b") return input.split(/\s+/).reverse().join(" ");
        if (mode === "c") return input.split(/\r?\n/).reverse().join("\n");
        return [...input].reverse().join("");
      }
      case "remove-extra-spaces": {
        return input
          .split(/\r?\n/)
          .map((l) => l.replace(/[ \t]+/g, " ").trim())
          .filter((l) => (mode === "b" ? true : l.length > 0))
          .join("\n");
      }
      case "text-to-binary": {
        if (mode === "b") {
          return input
            .trim()
            .split(/\s+/)
            .map((bin) => (/^[01]{1,8}$/.test(bin) ? String.fromCharCode(parseInt(bin, 2)) : ""))
            .join("");
        }
        return Array.from(input)
          .map((ch) => ch.charCodeAt(0).toString(2).padStart(8, "0"))
          .join(" ");
      }
      case "text-to-morse": {
        if (mode === "b") {
          return input
            .trim()
            .split(/\s*\/\s*/)
            .map((word) =>
              word
                .trim()
                .split(/\s+/)
                .map((code) => MORSE_REV[code] ?? "")
                .join("")
            )
            .join(" ");
        }
        return input
          .toUpperCase()
          .split(/\s+/)
          .map((w) =>
            Array.from(w)
              .map((ch) => MORSE_MAP[ch] ?? "")
              .filter(Boolean)
              .join(" ")
          )
          .filter(Boolean)
          .join(" / ");
      }
      case "extract-emails-urls": {
        const pattern =
          mode === "b"
            ? /https?:\/\/[^\s<>"{}|\\^`[\]]+/gi
            : mode === "c"
              ? /\+?\d[\d\s\-()]{7,}\d/g
              : /[a-zA-Z0-9._%+-]+@[a-zA-Z0-9.-]+\.[a-zA-Z]{2,}/g;
        const matches = Array.from(new Set(input.match(pattern) ?? []));
        return matches.length ? matches.join("\n") : "No matches found.";
      }
      case "fancy-unicode-text": {
        const offset = mode === "b" ? 0x1d608 : mode === "c" ? 0x1d5d4 : 0x1d400;
        const lowerOffset = mode === "b" ? 0x1d622 : mode === "c" ? 0x1d5ee : 0x1d41a;
        return Array.from(input)
          .map((ch) => {
            const code = ch.charCodeAt(0);
            if (code >= 65 && code <= 90) return String.fromCodePoint(offset + (code - 65));
            if (code >= 97 && code <= 122) return String.fromCodePoint(lowerOffset + (code - 97));
            return ch;
          })
          .join("");
      }
      case "number-list-formatter": {
        const lines = input.split(/\r?\n/);
        if (mode === "b") {
          return lines.map((l) => l.replace(/^\s*(\d+[.)]|[-*•])\s+/, "")).join("\n");
        }
        return lines
          .map((l, i) => `${extraA || `${i + 1}. `}${l}${extraB}`)
          .join("\n");
      }
      case "html-entity-encoder": {
        if (mode === "b") {
          return input
            .replace(/&amp;/g, "&")
            .replace(/&lt;/g, "<")
            .replace(/&gt;/g, ">")
            .replace(/&quot;/g, '"')
            .replace(/&#39;/g, "'");
        }
        return input
          .replace(/&/g, "&amp;")
          .replace(/</g, "&lt;")
          .replace(/>/g, "&gt;")
          .replace(/"/g, "&quot;")
          .replace(/'/g, "&#39;");
      }
      case "css-minifier": {
        if (mode === "b") {
          return input
            .replace(/\s*\{\s*/g, " {\n  ")
            .replace(/\s*;\s*/g, ";\n  ")
            .replace(/\s*\}\s*/g, "\n}\n");
        }
        return input
          .replace(/\/\*[\s\S]*?\*\//g, "")
          .replace(/\s+/g, " ")
          .replace(/\s*([{}:;,])\s*/g, "$1")
          .replace(/;}/g, "}")
          .trim();
      }
      case "sql-formatter": {
        const kw = [
          "SELECT", "FROM", "WHERE", "AND", "OR", "ORDER BY", "GROUP BY",
          "HAVING", "LIMIT", "INSERT INTO", "VALUES", "UPDATE", "SET",
          "DELETE FROM", "INNER JOIN", "LEFT JOIN", "RIGHT JOIN", "ON",
        ];
        let out = input.replace(/\s+/g, " ").trim();
        for (const k of kw) {
          out = out.replace(new RegExp(`\\b${k}\\b`, "gi"), `\n${k}`);
        }
        return out.trim();
      }
      default:
        return "";
    }
  };

  // QR generator for Wi-Fi and vCard
  const qrPayload =
    tool.slug === "wifi-qr-generator"
      ? `WIFI:T:${extraC};S:${extraA};P:${extraB};;`
      : tool.slug === "vcard-qr-generator"
        ? `BEGIN:VCARD\nVERSION:3.0\nFN:${extraA}\nTEL:${extraB}\nEMAIL:${input}\nEND:VCARD`
        : "";

  useEffect(() => {
    if (!qrPayload) return;
    QRCode.toDataURL(qrPayload, { width: 320, margin: 2 }).then(setQrUrl).catch(() => {});
  }, [qrPayload]);

  // Special interactive calculators / QR / PDF inspector
  if (tool.slug === "wifi-qr-generator" || tool.slug === "vcard-qr-generator") {
    return (
      <ToolShell
        tool={tool}
        files={[]}
        onAddFiles={() => {}}
        onClear={() => {
          setExtraA("");
          setExtraB("");
          setInput("");
        }}
        error={error}
        onError={setError}
        progress={0}
        isProcessing={false}
        canProcess={Boolean(extraA)}
        processLabel="Download QR PNG"
        onProcess={() => {
          if (!qrUrl) return;
          fetch(qrUrl)
            .then((r) => r.blob())
            .then((b) => downloadBlob(b, `${tool.slug}.png`));
        }}
        optionsSlot={
          <div className="space-y-3">
            <div>
              <label className="text-[11px] font-bold uppercase text-[#2A2A2A]/70">
                {tool.slug === "wifi-qr-generator" ? "Wi-Fi Network Name (SSID)" : "Full Name"}
              </label>
              <input
                type="text"
                value={extraA}
                onChange={(e) => setExtraA(e.target.value)}
                placeholder={tool.slug === "wifi-qr-generator" ? "MyShopWiFi" : "Kathir"}
                className="mt-1 h-10 w-full rounded-full border border-[#2A2A2A]/15 px-4 text-xs font-semibold"
              />
            </div>
            <div>
              <label className="text-[11px] font-bold uppercase text-[#2A2A2A]/70">
                {tool.slug === "wifi-qr-generator" ? "Password" : "Phone Number"}
              </label>
              <input
                type="text"
                value={extraB}
                onChange={(e) => setExtraB(e.target.value)}
                placeholder={tool.slug === "wifi-qr-generator" ? "********" : "+91 98765 43210"}
                className="mt-1 h-10 w-full rounded-full border border-[#2A2A2A]/15 px-4 text-xs font-semibold"
              />
            </div>
            {tool.slug === "wifi-qr-generator" ? (
              <div>
                <label className="text-[11px] font-bold uppercase text-[#2A2A2A]/70">Security</label>
                <select
                  value={extraC}
                  onChange={(e) => setExtraC(e.target.value)}
                  className="mt-1 h-10 w-full rounded-full border border-[#2A2A2A]/15 px-4 text-xs font-semibold"
                >
                  <option value="WPA">WPA / WPA2 / WPA3</option>
                  <option value="WEP">WEP</option>
                  <option value="nopass">Open (No Password)</option>
                </select>
              </div>
            ) : (
              <div>
                <label className="text-[11px] font-bold uppercase text-[#2A2A2A]/70">Email</label>
                <input
                  type="email"
                  value={input}
                  onChange={(e) => setInput(e.target.value)}
                  placeholder="name@example.com"
                  className="mt-1 h-10 w-full rounded-full border border-[#2A2A2A]/15 px-4 text-xs font-semibold"
                />
              </div>
            )}
          </div>
        }
        previewSlot={
          <div className="flex flex-col items-center rounded-2xl bg-[#F6F0E4]/50 p-6">
            {qrUrl && (
              /* eslint-disable-next-line @next/next/no-img-element */
              <img src={qrUrl} alt="QR Code" className="h-56 w-56 rounded-2xl bg-white p-3" />
            )}
            <p className="mt-3 text-xs font-semibold text-[#2A2A2A]/70">
              Scan with any phone camera
            </p>
          </div>
        }
      />
    );
  }

  if (tool.slug === "pdf-metadata-viewer") {
    return (
      <ToolShell
        tool={tool}
        files={files}
        multiple={false}
        onAddFiles={async (added) => {
          const f = added[0];
          if (!f) return;
          setFiles([f]);
          setError(null);
          try {
            const doc = await PDFDocument.load(await f.arrayBuffer(), { ignoreEncryption: true });
            setPdfMeta({
              "File Name": f.name,
              "File Size": formatBytes(f.size),
              "Page Count": String(doc.getPageCount()),
              Title: doc.getTitle() || "—",
              Author: doc.getAuthor() || "—",
              Subject: doc.getSubject() || "—",
              Creator: doc.getCreator() || "—",
              Producer: doc.getProducer() || "—",
              "Creation Date": doc.getCreationDate()?.toISOString() || "—",
            });
          } catch (e) {
            setError(e instanceof Error ? e.message : "Could not read PDF metadata.");
          }
        }}
        onClear={() => {
          setFiles([]);
          setPdfMeta(null);
          setError(null);
        }}
        error={error}
        onError={setError}
        progress={0}
        isProcessing={false}
        canProcess={Boolean(pdfMeta)}
        processLabel="Download JSON"
        onProcess={() => {
          if (!pdfMeta) return;
          downloadBlob(new Blob([JSON.stringify(pdfMeta, null, 2)], { type: "application/json" }), "pdf-metadata.json");
        }}
        optionsSlot={
          <p className="text-xs text-[#2A2A2A]/70">
            Upload a PDF to inspect its page count, title, author, creator, producer, and creation date locally.
          </p>
        }
        previewSlot={
          pdfMeta ? (
            <div className="divide-y divide-[#2A2A2A]/10 rounded-2xl border border-[#2A2A2A]/10 bg-white">
              {Object.entries(pdfMeta).map(([k, v]) => (
                <div key={k} className="flex justify-between gap-4 px-4 py-2.5 text-xs">
                  <span className="font-semibold text-[#2A2A2A]/65">{k}</span>
                  <span className="font-mono font-semibold text-[#2A2A2A]">{v}</span>
                </div>
              ))}
            </div>
          ) : (
            <p className="text-xs text-[#2A2A2A]/60">No PDF loaded yet.</p>
          )
        }
      />
    );
  }

  if (tool.slug === "chmod-calculator") {
    const permVal = (start: number) =>
      (chmodBits[start] ? 4 : 0) + (chmodBits[start + 1] ? 2 : 0) + (chmodBits[start + 2] ? 1 : 0);
    const octal = `${permVal(0)}${permVal(3)}${permVal(6)}`;
    const sym = chmodBits.map((b, i) => (b ? ["r", "w", "x"][i % 3] : "-")).join("");
    return (
      <ToolShell
        tool={tool}
        files={[]}
        onAddFiles={() => {}}
        onClear={() => setChmodBits([true, true, true, true, false, true, true, false, true])}
        error={null}
        onError={() => {}}
        progress={0}
        isProcessing={false}
        canProcess
        processLabel={`Copy chmod ${octal}`}
        onProcess={() => navigator.clipboard?.writeText(`chmod ${octal}`)}
        optionsSlot={
          <p className="text-xs text-[#2A2A2A]/70">
            Toggle Read, Write, and Execute permissions for Owner, Group, and Public.
          </p>
        }
        previewSlot={
          <div className="space-y-4">
            <div className="grid grid-cols-3 gap-3">
              {["Owner", "Group", "Public"].map((who, g) => (
                <div key={who} className="rounded-2xl border border-[#2A2A2A]/10 bg-white p-4">
                  <div className="mb-2 text-xs font-bold uppercase text-[#1D5C30]">{who}</div>
                  {["Read (4)", "Write (2)", "Execute (1)"].map((label, j) => {
                    const idx = g * 3 + j;
                    return (
                      <label key={label} className="flex items-center gap-2 py-1 text-xs font-medium">
                        <input
                          type="checkbox"
                          checked={chmodBits[idx]}
                          onChange={() =>
                            setChmodBits((prev) => prev.map((v, k) => (k === idx ? !v : v)))
                          }
                          className="h-4 w-4 accent-[#39DA68]"
                        />
                        {label}
                      </label>
                    );
                  })}
                </div>
              ))}
            </div>
            <div className="flex items-center justify-between rounded-2xl bg-[#E6FAEC] p-4">
              <div>
                <div className="text-xs font-semibold text-[#1D5C30]">Octal &amp; Symbolic</div>
                <div className="font-mono text-2xl font-bold text-[#142619]">
                  chmod {octal} ({sym})
                </div>
              </div>
              <CopyBtn text={`chmod ${octal}`} />
            </div>
          </div>
        }
      />
    );
  }

  if (
    tool.slug === "unit-converter" ||
    tool.slug === "percentage-calculator" ||
    tool.slug === "bmi-age-calculator" ||
    tool.slug === "cron-parser"
  ) {
    const numA = parseFloat(extraA) || 0;
    const numB = parseFloat(extraB) || 0;
    let resultText = "";
    if (tool.slug === "percentage-calculator") {
      resultText = `${numA}% of ${numB} = ${((numA / 100) * numB).toFixed(2)}\n${numB} + ${numA}% = ${(numB * (1 + numA / 100)).toFixed(2)}\n${numB} - ${numA}% = ${(numB * (1 - numA / 100)).toFixed(2)}`;
    } else if (tool.slug === "unit-converter") {
      resultText = `${numA} KB = ${(numA / 1024).toFixed(3)} MB\n${numA} MB = ${(numA / 1024).toFixed(3)} GB\n${numA} cm = ${(numA / 2.54).toFixed(3)} inch\n${numA} °C = ${((numA * 9) / 5 + 32).toFixed(2)} °F`;
    } else if (tool.slug === "bmi-age-calculator") {
      const dob = extraA ? new Date(extraA) : null;
      if (dob && !Number.isNaN(dob.getTime())) {
        const diffDays = Math.floor((Date.now() - dob.getTime()) / 86400000);
        resultText = `Age: ~${Math.floor(diffDays / 365.25)} years (${diffDays.toLocaleString()} days)`;
      } else {
        resultText = "Select your birth date above.";
      }
    } else {
      const parts = (extraA || "0 9 * * 1-5").trim().split(/\s+/);
      resultText =
        parts.length === 5
          ? `Minute: ${parts[0]}\nHour: ${parts[1]}\nDay of Month: ${parts[2]}\nMonth: ${parts[3]}\nDay of Week: ${parts[4]}`
          : "Enter a 5-field cron expression (e.g. 0 9 * * 1-5).";
    }

    return (
      <ToolShell
        tool={tool}
        files={[]}
        onAddFiles={() => {}}
        onClear={() => {
          setExtraA("");
          setExtraB("");
        }}
        error={null}
        onError={() => {}}
        progress={0}
        isProcessing={false}
        canProcess
        processLabel="Copy Result"
        onProcess={() => navigator.clipboard?.writeText(resultText)}
        optionsSlot={
          <p className="text-xs text-[#2A2A2A]/70">
            Enter your values in the panel to calculate instantly.
          </p>
        }
        previewSlot={
          <div className="space-y-4">
            <div className="grid gap-3 sm:grid-cols-2">
              <input
                type={tool.slug === "bmi-age-calculator" ? "date" : "text"}
                value={extraA}
                onChange={(e) => setExtraA(e.target.value)}
                placeholder={
                  tool.slug === "cron-parser"
                    ? "0 9 * * 1-5"
                    : tool.slug === "percentage-calculator"
                      ? "Percentage (e.g. 18)"
                      : "Enter value"
                }
                className="h-10 rounded-full border border-[#2A2A2A]/15 px-4 text-xs font-semibold"
              />
              {tool.slug === "percentage-calculator" && (
                <input
                  type="number"
                  value={extraB}
                  onChange={(e) => setExtraB(e.target.value)}
                  placeholder="Amount (e.g. 1000)"
                  className="h-10 rounded-full border border-[#2A2A2A]/15 px-4 text-xs font-semibold"
                />
              )}
            </div>
            <pre className="whitespace-pre-wrap rounded-2xl bg-[#E6FAEC] p-4 font-mono text-xs font-semibold text-[#142619]">
              {resultText}
            </pre>
          </div>
        }
      />
    );
  }

  const output = computeTextOutput();
  const modeOptions: Record<string, { id: string; label: string }[]> = {
    "line-sorter": [
      { id: "a", label: "A → Z" },
      { id: "b", label: "Z → A" },
      { id: "c", label: "Shortest First" },
      { id: "d", label: "Numeric" },
    ],
    "reverse-text": [
      { id: "a", label: "Characters" },
      { id: "b", label: "Words" },
      { id: "c", label: "Lines" },
    ],
    "remove-extra-spaces": [
      { id: "a", label: "Remove Blank Lines" },
      { id: "b", label: "Keep Blank Lines" },
    ],
    "text-to-binary": [
      { id: "a", label: "Text → Binary" },
      { id: "b", label: "Binary → Text" },
    ],
    "text-to-morse": [
      { id: "a", label: "Text → Morse" },
      { id: "b", label: "Morse → Text" },
    ],
    "extract-emails-urls": [
      { id: "a", label: "Emails" },
      { id: "b", label: "URLs" },
      { id: "c", label: "Phones" },
    ],
    "fancy-unicode-text": [
      { id: "a", label: "Bold Serif" },
      { id: "b", label: "Italic Sans" },
      { id: "c", label: "Bold Sans" },
    ],
    "number-list-formatter": [
      { id: "a", label: "Add Numbers / Prefix" },
      { id: "b", label: "Strip Numbers" },
    ],
    "html-entity-encoder": [
      { id: "a", label: "Encode" },
      { id: "b", label: "Decode" },
    ],
    "css-minifier": [
      { id: "a", label: "Minify CSS" },
      { id: "b", label: "Beautify CSS" },
    ],
  };

  const opts = modeOptions[tool.slug];

  return (
    <ToolShell
      tool={tool}
      files={files}
      onAddFiles={async (added) => {
        const f = added[0];
        if (!f) return;
        setFiles([f]);
        setInput(await f.text());
      }}
      onClear={() => {
        setFiles([]);
        setInput("");
      }}
      error={null}
      onError={() => {}}
      progress={0}
      isProcessing={false}
      canProcess={Boolean(input)}
      processLabel="Download .TXT"
      onProcess={() =>
        downloadBlob(new Blob([output], { type: "text/plain" }), `${tool.slug}.txt`)
      }
      optionsSlot={
        opts ? (
          <div className="flex flex-wrap gap-1.5">
            {opts.map((o) => (
              <button
                key={o.id}
                type="button"
                onClick={() => setMode(o.id)}
                className={`rounded-full border px-3 py-1.5 text-xs font-semibold ${
                  mode === o.id
                    ? "border-[#39DA68] bg-[#E6FAEC] text-[#1D5C30]"
                    : "border-[#2A2A2A]/12 bg-white"
                }`}
              >
                {o.label}
              </button>
            ))}
          </div>
        ) : (
          <p className="text-xs text-[#2A2A2A]/70">Paste or upload text to process instantly.</p>
        )
      }
      previewSlot={
        <div className="grid gap-4 md:grid-cols-2">
          <div>
            <label className="text-xs font-bold uppercase text-[#2A2A2A]/65">Input</label>
            <textarea
              value={input}
              onChange={(e) => setInput(e.target.value)}
              rows={9}
              placeholder="Paste or type here..."
              className="mt-1.5 w-full rounded-2xl border border-[#2A2A2A]/15 bg-white p-3.5 font-mono text-xs"
            />
          </div>
          <div>
            <div className="flex items-center justify-between">
              <label className="text-xs font-bold uppercase text-[#1D5C30]">Output</label>
              <div className="flex items-center gap-2">
                <CopyBtn text={output} />
                <button
                  type="button"
                  onClick={() =>
                    downloadBlob(new Blob([output], { type: "text/plain" }), `${tool.slug}.txt`)
                  }
                  className="inline-flex h-8 items-center gap-1 rounded-full bg-[#39DA68] px-3 text-xs font-semibold text-[#142619]"
                >
                  <Download className="h-3.5 w-3.5" />
                  Save
                </button>
              </div>
            </div>
            <textarea
              readOnly
              value={output}
              rows={9}
              className="mt-1.5 w-full rounded-2xl border border-[#2A2A2A]/10 bg-[#F6F0E4]/50 p-3.5 font-mono text-xs"
            />
          </div>
        </div>
      }
    />
  );
}
