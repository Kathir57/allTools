"use client";

import { useState } from "react";
import * as XLSX from "xlsx";
import type { ToolItem } from "@/lib/tools";
import { ToolShell } from "@/components/ToolShell";
import { downloadBlob, stripExtension } from "@/lib/file-helpers";

type TargetFmt = "xlsx" | "csv" | "json";

export function DataConverterTool({ tool }: { tool: ToolItem }) {
  const [files, setFiles] = useState<File[]>([]);
  const [rows, setRows] = useState<unknown[][]>([]);
  const [target, setTarget] = useState<TargetFmt>("xlsx");
  const [error, setError] = useState<string | null>(null);
  const [progress, setProgress] = useState(0);
  const [isProcessing, setIsProcessing] = useState(false);

  const handleAddFiles = async (next: File[]) => {
    const file = next[0];
    if (!file) return;
    setFiles([file]);
    setError(null);
    setProgress(20);

    try {
      const lower = file.name.toLowerCase();
      let parsedRows: unknown[][] = [];

      if (lower.endsWith(".json")) {
        const txt = await file.text();
        const json = JSON.parse(txt);
        const arr = Array.isArray(json) ? json : [json];
        const ws = XLSX.utils.json_to_sheet(arr);
        parsedRows = XLSX.utils.sheet_to_json(ws, { header: 1 });
      } else {
        const buf = await file.arrayBuffer();
        const wb = XLSX.read(buf, { type: "array" });
        const firstSheet = wb.Sheets[wb.SheetNames[0]];
        parsedRows = XLSX.utils.sheet_to_json(firstSheet, { header: 1 });
      }

      setRows(parsedRows);
      setProgress(100);
    } catch (err) {
      setError(err instanceof Error ? err.message : "Could not parse data file.");
      setProgress(0);
    }
  };

  const handleProcess = () => {
    if (rows.length === 0 || files.length === 0) return;
    setIsProcessing(true);
    try {
      const base = stripExtension(files[0].name);
      const ws = XLSX.utils.aoa_to_sheet(rows);

      if (target === "xlsx") {
        const wb = XLSX.utils.book_new();
        XLSX.utils.book_append_sheet(wb, ws, "Sheet1");
        const out = XLSX.write(wb, { bookType: "xlsx", type: "array" });
        downloadBlob(
          new Blob([out], {
            type: "application/vnd.openxmlformats-officedocument.spreadsheetml.sheet",
          }),
          `${base}.xlsx`
        );
      } else if (target === "csv") {
        const csv = XLSX.utils.sheet_to_csv(ws);
        downloadBlob(
          new Blob([csv], { type: "text/csv;charset=utf-8" }),
          `${base}.csv`
        );
      } else {
        const json = XLSX.utils.sheet_to_json(ws);
        downloadBlob(
          new Blob([JSON.stringify(json, null, 2)], {
            type: "application/json;charset=utf-8",
          }),
          `${base}.json`
        );
      }
    } catch (err) {
      setError(err instanceof Error ? err.message : "Export failed.");
    } finally {
      setIsProcessing(false);
    }
  };

  return (
    <ToolShell
      tool={tool}
      files={files}
      multiple={false}
      onAddFiles={handleAddFiles}
      onClear={() => {
        setFiles([]);
        setRows([]);
        setError(null);
        setProgress(0);
      }}
      error={error}
      onError={setError}
      progress={progress}
      isProcessing={isProcessing}
      canProcess={rows.length > 0}
      onProcess={handleProcess}
      processLabel={`Convert & Download .${target.toUpperCase()}`}
      optionsSlot={
        <div className="space-y-4">
          <div>
            <p className="text-xs font-semibold uppercase tracking-[0.06em] text-[#2A2A2A]/70">
              Output Format
            </p>
            <div className="mt-2 grid grid-cols-3 gap-2">
              {(["xlsx", "csv", "json"] as TargetFmt[]).map((fmt) => (
                <button
                  key={fmt}
                  type="button"
                  onClick={() => setTarget(fmt)}
                  className={`h-10 rounded-full border text-xs font-semibold uppercase ${
                    target === fmt
                      ? "border-[#39DA68] bg-[#E6FAEC] text-[#1D5C30]"
                      : "border-[#2A2A2A]/12"
                  }`}
                >
                  {fmt}
                </button>
              ))}
            </div>
          </div>
          {rows.length > 0 && (
            <p className="rounded-[14px] bg-[#E6FAEC] px-3.5 py-2.5 text-xs font-semibold text-[#1D5C30]">
              Parsed {rows.length} rows ready to export.
            </p>
          )}
        </div>
      }
      previewSlot={
        rows.length === 0 ? (
          <div className="flex h-40 items-center justify-center rounded-[18px] bg-[#F6F0E4]/45 text-sm text-[#2A2A2A]/55">
            Drop a CSV, XLSX, XLS, or JSON file to preview and convert.
          </div>
        ) : (
          <div className="max-h-[340px] overflow-auto rounded-[16px] border border-[#2A2A2A]/12">
            <table className="w-full border-collapse text-left text-xs">
              <tbody>
                {rows.slice(0, 60).map((row, rIdx) => (
                  <tr
                    key={rIdx}
                    className={`border-b border-[#2A2A2A]/8 ${
                      rIdx === 0 ? "bg-[#F6F0E4] font-semibold" : ""
                    }`}
                  >
                    {row.map((cell, cIdx) => (
                      <td
                        key={cIdx}
                        className="border-r border-[#2A2A2A]/8 px-3 py-2 whitespace-nowrap"
                      >
                        {String(cell ?? "")}
                      </td>
                    ))}
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )
      }
    />
  );
}
