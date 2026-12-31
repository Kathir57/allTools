"use client";

import Link from "next/link";
import { useEffect, useRef, useState } from "react";
import * as XLSX from "xlsx";
import { PDFDocument, StandardFonts, rgb } from "pdf-lib";
import { ArrowLeft, Check, Copy, Download, Printer, ShieldCheck } from "lucide-react";
import type { ToolItem } from "@/lib/tools";
import { downloadBlob } from "@/lib/file-helpers";

function jsonToTsInterfaces(obj: unknown, rootName = "Root"): string {
  const out: string[] = [];
  const walk = (val: unknown, name: string): string => {
    if (val === null) return "null";
    if (Array.isArray(val)) {
      if (val.length === 0) return "unknown[]";
      return `${walk(val[0], `${name}Item`)}[]`;
    }
    if (typeof val === "object") {
      const entries = Object.entries(val as Record<string, unknown>);
      const lines = entries.map(
        ([k, v]) => `  ${/^[a-zA-Z_$][\w$]*$/.test(k) ? k : `"${k}"`}: ${walk(v, k.charAt(0).toUpperCase() + k.slice(1))};`
      );
      out.push(`export interface ${name} {\n${lines.join("\n")}\n}`);
      return name;
    }
    return typeof val;
  };
  walk(obj, rootName);
  return out.join("\n\n");
}

export function ExtraDataAndPrintTools({ tool }: { tool: ToolItem }) {
  // QR & Barcode state
  const [qrText, setQrText] = useState("https://toolnest.app");
  const [qrColor, setQrColor] = useState("#2A2A2A");
  const qrCanvasRef = useRef<HTMLCanvasElement>(null);

  // Invoice & Certificate state
  const [titleText, setTitleText] = useState(
    tool.slug === "certificate-maker"
      ? "Certificate of Achievement"
      : "INVOICE #INV-1001"
  );
  const [recipient, setRecipient] = useState("Alex Morgan");
  const [subtitle, setSubtitle] = useState(
    tool.slug === "certificate-maker"
      ? "For outstanding completion of the Browser Engineering Program"
      : "Itemized Services — Total: $250.00"
  );

  // Data tools state
  const [textInput, setTextInput] = useState("");
  const [files, setFiles] = useState<File[]>([]);
  const [copied, setCopied] = useState(false);

  // Render QR or Barcode live
  useEffect(() => {
    const canvas = qrCanvasRef.current;
    if (!canvas) return;
    if (tool.slug === "qr-code-generator") {
      import("qrcode").then((QRCode) => {
        QRCode.toCanvas(canvas, qrText || "https://toolnest.app", {
          width: 260,
          margin: 2,
          color: { dark: qrColor, light: "#FFFFFF" },
        });
      });
    } else if (tool.slug === "barcode-generator") {
      const ctx = canvas.getContext("2d");
      if (!ctx) return;
      canvas.width = 360;
      canvas.height = 130;
      ctx.fillStyle = "#FFFFFF";
      ctx.fillRect(0, 0, canvas.width, canvas.height);
      ctx.fillStyle = qrColor;
      const str = qrText || "TOOLNEST-123";
      let x = 24;
      for (let i = 0; i < str.length; i++) {
        const code = str.charCodeAt(i);
        for (let b = 0; b < 7; b++) {
          const w = ((code >> b) & 1) ? 3 : 1.5;
          if (b % 2 === 0) ctx.fillRect(x, 18, w, 78);
          x += w + 1.5;
        }
      }
      ctx.font = "bold 14px monospace";
      ctx.textAlign = "center";
      ctx.fillText(str, canvas.width / 2, 114);
    }
  }, [tool.slug, qrText, qrColor]);

  const dataOutput = (() => {
    try {
      if (tool.slug === "json-to-typescript") {
        if (!textInput.trim()) return "";
        return jsonToTsInterfaces(JSON.parse(textInput));
      }
      if (tool.slug === "markdown-table-converter") {
        if (!textInput.trim()) return "";
        const rows = textInput
          .trim()
          .split(/\r?\n/)
          .map((l) => l.split(",").map((c) => c.trim()));
        if (rows.length === 0) return "";
        const header = `| ${rows[0].join(" | ")} |`;
        const sep = `| ${rows[0].map(() => "---").join(" | ")} |`;
        const body = rows.slice(1).map((r) => `| ${r.join(" | ")} |`);
        return [header, sep, ...body].join("\n");
      }
      if (tool.slug === "sql-insert-generator") {
        if (!textInput.trim()) return "";
        const arr = JSON.parse(textInput);
        const list = Array.isArray(arr) ? arr : [arr];
        return list
          .map((row) => {
            const cols = Object.keys(row).join(", ");
            const vals = Object.values(row)
              .map((v) =>
                typeof v === "string"
                  ? `'${v.replace(/'/g, "''")}'`
                  : String(v)
              )
              .join(", ");
            return `INSERT INTO my_table (${cols}) VALUES (${vals});`;
          })
          .join("\n");
      }
      if (tool.slug === "xml-to-json") {
        if (!textInput.trim()) return "";
        const parser = new DOMParser();
        const xml = parser.parseFromString(textInput, "text/xml");
        const toObj = (node: Element): unknown => {
          if (node.children.length === 0) return node.textContent;
          const obj: Record<string, unknown> = {};
          Array.from(node.children).forEach((ch) => {
            obj[ch.nodeName] = toObj(ch);
          });
          return obj;
        };
        return JSON.stringify(
          { [xml.documentElement.nodeName]: toObj(xml.documentElement) },
          null,
          2
        );
      }
      if (tool.slug === "yaml-json-converter") {
        if (!textInput.trim()) return "";
        const parsed = JSON.parse(textInput);
        const toYaml = (obj: unknown, indent = 0): string => {
          const pad = "  ".repeat(indent);
          if (Array.isArray(obj)) {
            return obj.map((v) => `${pad}- ${toYaml(v, indent + 1).trimStart()}`).join("\n");
          }
          if (obj && typeof obj === "object") {
            return Object.entries(obj)
              .map(([k, v]) =>
                typeof v === "object" && v !== null
                  ? `${pad}${k}:\n${toYaml(v, indent + 1)}`
                  : `${pad}${k}: ${String(v)}`
              )
              .join("\n");
          }
          return `${pad}${String(obj)}`;
        };
        return toYaml(parsed);
      }
      return "";
    } catch (err) {
      return `Error: ${err instanceof Error ? err.message : "Invalid input"}`;
    }
  })();

  const exportDocumentPdf = async () => {
    const pdfDoc = await PDFDocument.create();
    const isCert = tool.slug === "certificate-maker";
    const page = pdfDoc.addPage(isCert ? [842, 595] : [595, 842]);
    const bold = await pdfDoc.embedFont(StandardFonts.HelveticaBold);
    const reg = await pdfDoc.embedFont(StandardFonts.Helvetica);
    const { width, height } = page.getSize();

    page.drawRectangle({
      x: 32,
      y: 32,
      width: width - 64,
      height: height - 64,
      borderColor: rgb(0.22, 0.85, 0.41),
      borderWidth: 3,
    });

    page.drawText(titleText, {
      x: 64,
      y: height - 110,
      size: 28,
      font: bold,
      color: rgb(0.16, 0.16, 0.16),
    });
    page.drawText(`Prepared for: ${recipient}`, {
      x: 64,
      y: height - 170,
      size: 18,
      font: bold,
      color: rgb(0.11, 0.36, 0.19),
    });
    page.drawText(subtitle, {
      x: 64,
      y: height - 220,
      size: 13,
      font: reg,
      color: rgb(0.3, 0.3, 0.3),
    });

    const bytes = await pdfDoc.save();
    downloadBlob(
      new Blob([bytes as unknown as BlobPart], { type: "application/pdf" }),
      `toolnest-${tool.slug}.pdf`
    );
  };

  const mergeExcelFiles = async () => {
    if (files.length === 0) return;
    const outWb = XLSX.utils.book_new();
    for (let i = 0; i < files.length; i++) {
      const buf = await files[i].arrayBuffer();
      const wb = XLSX.read(buf, { type: "array" });
      wb.SheetNames.forEach((name, sIdx) => {
        const sheetName = `${i + 1}-${name}`.slice(0, 31);
        XLSX.utils.book_append_sheet(
          outWb,
          wb.Sheets[wb.SheetNames[sIdx]],
          sheetName
        );
      });
    }
    const out = XLSX.write(outWb, { bookType: "xlsx", type: "array" });
    downloadBlob(
      new Blob([out], {
        type: "application/vnd.openxmlformats-officedocument.spreadsheetml.sheet",
      }),
      "toolnest-merged-workbook.xlsx"
    );
  };

  const isGraphicGen =
    tool.slug === "qr-code-generator" || tool.slug === "barcode-generator";
  const isDocMaker =
    tool.slug === "invoice-receipt-maker" || tool.slug === "certificate-maker";

  return (
    <div className="bg-gradient-to-b from-[#FCFCFC] via-[#FAF6EE]/60 to-[#FCFCFC] py-10 sm:py-14">
      <div className="mx-auto max-w-[1140px] px-5 sm:px-8">
        <div className="flex flex-wrap items-center justify-between gap-4">
          <Link
            href={`/tools?category=${tool.category}`}
            className="inline-flex items-center gap-2 text-xs font-semibold uppercase tracking-[0.08em] text-[#2A2A2A]/70 hover:text-[#2A2A2A]"
          >
            <ArrowLeft className="h-3.5 w-3.5" />
            <span>Back to {tool.category} tools</span>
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
          {isGraphicGen ? (
            <div className="grid gap-6 md:grid-cols-2">
              <div className="space-y-4">
                <input
                  type="text"
                  value={qrText}
                  onChange={(e) => setQrText(e.target.value)}
                  placeholder="Enter URL, text, or code..."
                  className="h-11 w-full rounded-full border border-[#2A2A2A]/15 px-4 text-sm"
                />
                <div className="flex items-center gap-3">
                  <span className="text-xs font-semibold">Color</span>
                  <input
                    type="color"
                    value={qrColor}
                    onChange={(e) => setQrColor(e.target.value)}
                    className="h-9 w-12 cursor-pointer rounded border border-[#2A2A2A]/15"
                  />
                </div>
                <div className="flex gap-3">
                  <button
                    type="button"
                    onClick={() => {
                      const c = qrCanvasRef.current;
                      if (!c) return;
                      c.toBlob((b) => b && downloadBlob(b, `${tool.slug}.png`));
                    }}
                    className="inline-flex h-11 items-center gap-2 rounded-full bg-[#39DA68] px-6 text-xs font-semibold text-[#142619]"
                  >
                    <Download className="h-4 w-4" />
                    Download PNG
                  </button>
                  <button
                    type="button"
                    onClick={() => window.print()}
                    className="inline-flex h-11 items-center gap-2 rounded-full border border-[#2A2A2A]/15 px-5 text-xs font-semibold"
                  >
                    <Printer className="h-4 w-4" />
                    Print
                  </button>
                </div>
              </div>
              <div className="flex items-center justify-center rounded-[18px] bg-[#F6F0E4]/55 p-6">
                <canvas ref={qrCanvasRef} className="rounded-lg bg-white p-2" />
              </div>
            </div>
          ) : isDocMaker ? (
            <div className="space-y-4">
              <div className="grid gap-3 sm:grid-cols-2">
                <input
                  type="text"
                  value={titleText}
                  onChange={(e) => setTitleText(e.target.value)}
                  placeholder="Document Title..."
                  className="h-10 rounded-full border border-[#2A2A2A]/15 px-4 text-xs font-semibold"
                />
                <input
                  type="text"
                  value={recipient}
                  onChange={(e) => setRecipient(e.target.value)}
                  placeholder="Recipient Name..."
                  className="h-10 rounded-full border border-[#2A2A2A]/15 px-4 text-xs font-semibold"
                />
              </div>
              <textarea
                value={subtitle}
                onChange={(e) => setSubtitle(e.target.value)}
                rows={4}
                className="w-full rounded-[16px] border border-[#2A2A2A]/15 p-4 text-xs"
              />
              <button
                type="button"
                onClick={exportDocumentPdf}
                className="inline-flex h-11 items-center gap-2 rounded-full bg-[#39DA68] px-6 text-xs font-semibold text-[#142619]"
              >
                <Download className="h-4 w-4" />
                Download PDF
              </button>
            </div>
          ) : tool.slug === "excel-merge" ? (
            <div className="space-y-4">
              <label className="flex cursor-pointer flex-col items-center justify-center rounded-[18px] border border-dashed border-[#2A2A2A]/20 bg-[#F6F0E4]/40 p-8 text-center">
                <input
                  type="file"
                  multiple
                  accept=".csv,.xlsx,.xls"
                  className="sr-only"
                  onChange={(e) =>
                    setFiles((prev) => [
                      ...prev,
                      ...Array.from(e.target.files ?? []),
                    ])
                  }
                />
                <p className="font-display text-lg font-extrabold">
                  Select 2 or more CSV / XLSX files
                </p>
                <p className="mt-1 text-xs text-[#2A2A2A]/65">
                  {files.length} files selected
                </p>
              </label>
              <button
                type="button"
                disabled={files.length === 0}
                onClick={mergeExcelFiles}
                className="inline-flex h-11 items-center gap-2 rounded-full bg-[#39DA68] px-6 text-xs font-semibold text-[#142619] disabled:opacity-40"
              >
                <Download className="h-4 w-4" />
                Merge &amp; Download XLSX
              </button>
            </div>
          ) : (
            <div className="space-y-4">
              <div className="grid gap-4 md:grid-cols-2">
                <textarea
                  value={textInput}
                  onChange={(e) => setTextInput(e.target.value)}
                  placeholder="Paste JSON, CSV, or XML here..."
                  rows={11}
                  className="w-full rounded-[16px] border border-[#2A2A2A]/12 bg-[#F6F0E4]/35 p-4 font-mono text-xs"
                />
                <textarea
                  readOnly
                  value={dataOutput}
                  rows={11}
                  className="w-full rounded-[16px] border border-[#2A2A2A]/12 bg-white p-4 font-mono text-xs"
                />
              </div>
              <button
                type="button"
                onClick={async () => {
                  if (!dataOutput) return;
                  await navigator.clipboard.writeText(dataOutput);
                  setCopied(true);
                  setTimeout(() => setCopied(false), 1500);
                }}
                className="inline-flex h-11 items-center gap-2 rounded-full bg-[#39DA68] px-6 text-xs font-semibold text-[#142619]"
              >
                {copied ? <Check className="h-4 w-4" /> : <Copy className="h-4 w-4" />}
                {copied ? "Copied!" : "Copy Output"}
              </button>
            </div>
          )}
        </div>
      </div>
    </div>
  );
}
