"use client";

import { useState } from "react";
import * as XLSX from "xlsx";
import type { ToolItem } from "@/lib/tools";
import { ToolShell } from "@/components/ToolShell";
import { downloadBlob, loadPdfJs, stripExtension } from "@/lib/file-helpers";

export function PdfToXlsxTool({ tool }: { tool: ToolItem }) {
  const [files, setFiles] = useState<File[]>([]);
  const [rows, setRows] = useState<string[][]>([]);
  const [rowTolerance, setRowTolerance] = useState(5);
  const [error, setError] = useState<string | null>(null);
  const [progress, setProgress] = useState(0);
  const [isProcessing, setIsProcessing] = useState(false);

  const extractTables = async (file: File, tolerance: number) => {
    setIsProcessing(true);
    setError(null);
    setProgress(15);

    try {
      const pdfjs = await loadPdfJs();
      const doc = await pdfjs.getDocument({ data: await file.arrayBuffer() }).promise;
      const allRows: string[][] = [];

      for (let p = 1; p <= doc.numPages; p++) {
        const page = await doc.getPage(p);
        const content = await page.getTextContent();
        const items = content.items
          .filter((item): item is typeof item & { str: string; transform: number[] } =>
            "str" in item && item.str.trim().length > 0
          )
          .map((item) => ({
            text: item.str.trim(),
            x: item.transform[4],
            y: item.transform[5],
          }));

        // Group items by Y coordinate within tolerance
        const lineBuckets: { y: number; cells: { x: number; text: string }[] }[] = [];
        for (const item of items) {
          const bucket = lineBuckets.find((b) => Math.abs(b.y - item.y) <= tolerance);
          if (bucket) {
            bucket.cells.push({ x: item.x, text: item.text });
          } else {
            lineBuckets.push({ y: item.y, cells: [{ x: item.x, text: item.text }] });
          }
        }

        lineBuckets.sort((a, b) => b.y - a.y);
        for (const bucket of lineBuckets) {
          bucket.cells.sort((a, b) => a.x - b.x);
          allRows.push(bucket.cells.map((c) => c.text));
        }

        setProgress(15 + (p / doc.numPages) * 75);
      }

      setRows(allRows);
      setProgress(100);
      if (allRows.length === 0) {
        setError(
          "No selectable text found in this PDF. If it is a scanned PDF, try the OCR Scanner tool."
        );
      }
    } catch (err) {
      setError(err instanceof Error ? err.message : "Failed to extract PDF tables.");
    } finally {
      setIsProcessing(false);
    }
  };

  const handleAddFiles = (next: File[]) => {
    const file = next[0];
    if (!file) return;
    setFiles([file]);
    extractTables(file, rowTolerance);
  };

  const handleDownloadXlsx = () => {
    if (rows.length === 0 || files.length === 0) return;
    const wb = XLSX.utils.book_new();
    const ws = XLSX.utils.aoa_to_sheet(rows);
    XLSX.utils.book_append_sheet(wb, ws, "Extracted");
    const out = XLSX.write(wb, { bookType: "xlsx", type: "array" });
    downloadBlob(
      new Blob([out], {
        type: "application/vnd.openxmlformats-officedocument.spreadsheetml.sheet",
      }),
      `${stripExtension(files[0].name)}.xlsx`
    );
  };

  const maxCols = rows.reduce((m, r) => Math.max(m, r.length), 0);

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
      onProcess={handleDownloadXlsx}
      processLabel="Download XLSX"
      optionsSlot={
        <div className="space-y-4">
          <div>
            <div className="flex justify-between text-xs font-semibold text-[#2A2A2A]/75">
              <span>Row Grouping Tolerance</span>
              <span>{rowTolerance} px</span>
            </div>
            <input
              type="range"
              min={2}
              max={15}
              value={rowTolerance}
              onChange={(e) => {
                const val = Number(e.target.value);
                setRowTolerance(val);
                if (files[0]) extractTables(files[0], val);
              }}
              className="mt-2 w-full accent-[#39DA68]"
            />
          </div>
          <p className="rounded-[14px] bg-[#F6F0E4]/65 p-3 text-xs leading-relaxed text-[#2A2A2A]/75">
            Click any cell in the preview table to edit or correct values before
            downloading your <code>.xlsx</code> file.
          </p>
        </div>
      }
      previewSlot={
        rows.length === 0 ? (
          <div className="flex h-44 items-center justify-center rounded-[18px] bg-[#F6F0E4]/45 text-sm text-[#2A2A2A]/55">
            Upload a PDF to extract rows and edit cells before downloading XLSX.
          </div>
        ) : (
          <div className="max-h-[380px] overflow-auto rounded-[16px] border border-[#2A2A2A]/12">
            <table className="w-full border-collapse text-left text-xs">
              <tbody>
                {rows.slice(0, 120).map((row, rIdx) => (
                  <tr key={rIdx} className="border-b border-[#2A2A2A]/8">
                    {Array.from({ length: maxCols }).map((_, cIdx) => (
                      <td key={cIdx} className="border-r border-[#2A2A2A]/8 p-1">
                        <input
                          type="text"
                          value={row[cIdx] ?? ""}
                          onChange={(e) => {
                            const val = e.target.value;
                            setRows((prev) =>
                              prev.map((r, ri) => {
                                if (ri !== rIdx) return r;
                                const copy = [...r];
                                copy[cIdx] = val;
                                return copy;
                              })
                            );
                          }}
                          className="w-full min-w-[80px] bg-transparent px-1.5 py-1 focus:bg-[#E6FAEC]/60 focus:outline-none"
                        />
                      </td>
                    ))}
                  </tr>
                ))}
              </tbody>
            </table>
            {rows.length > 120 && (
              <p className="bg-[#F6F0E4] p-2 text-center text-[11px] text-[#2A2A2A]/65">
                Showing first 120 of {rows.length} rows (all rows included in XLSX).
              </p>
            )}
          </div>
        )
      }
    />
  );
}
