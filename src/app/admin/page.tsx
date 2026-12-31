"use client";

import { useCallback, useEffect, useRef, useState } from "react";
import QRCode from "qrcode";
import {
  AlertTriangle,
  Check,
  Download,
  Eye,
  FileText,
  Printer,
  Trash2,
  Volume2,
  Wifi,
  X,
} from "lucide-react";
import { ToolNestLogo } from "@/components/Navbar";
import { PrintSizeMakerTool } from "@/components/tools/PrintSizeMakerTool";
import { GovIdScanTool } from "@/components/tools/GovIdScanTool";
import { formatBytes } from "@/lib/file-helpers";
import { getToolBySlug } from "@/lib/tools";
import type {
  OrderStatus,
  PrintOrderFileRow,
  PrintOrderWithFiles,
} from "@/lib/qr-print-db";

interface NetInterface {
  name: string;
  ip: string;
  isWifi: boolean;
}

function playNewOrderChime() {
  try {
    const AudioCtx =
      window.AudioContext ||
      (window as unknown as { webkitAudioContext: typeof AudioContext })
        .webkitAudioContext;
    const ctx = new AudioCtx();
    const now = ctx.currentTime;

    [587.33, 880].forEach((freq, idx) => {
      const osc = ctx.createOscillator();
      const gain = ctx.createGain();
      osc.type = "sine";
      osc.frequency.setValueAtTime(freq, now + idx * 0.12);
      gain.gain.setValueAtTime(0.18, now + idx * 0.12);
      gain.gain.exponentialRampToValueAtTime(0.001, now + idx * 0.12 + 0.35);
      osc.connect(gain);
      gain.connect(ctx.destination);
      osc.start(now + idx * 0.12);
      osc.stop(now + idx * 0.12 + 0.36);
    });
  } catch {
    // ignore audio errors
  }
}

export default function AdminDashboardPage() {
  const [interfaces, setInterfaces] = useState<NetInterface[]>([]);
  const [port, setPort] = useState(3000);
  const [selectedIp, setSelectedIp] = useState("127.0.0.1");
  const [qrDataUrl, setQrDataUrl] = useState<string | null>(null);

  const [orders, setOrders] = useState<PrintOrderWithFiles[]>([]);
  const [soundEnabled, setSoundEnabled] = useState(true);

  const [previewFile, setPreviewFile] = useState<PrintOrderFileRow | null>(
    null
  );
  const [printMakerTarget, setPrintMakerTarget] = useState<{
    title: string;
    fileObjs: File[];
  } | null>(null);
  const [idFrontBackTarget, setIdFrontBackTarget] = useState<{
    title: string;
    frontFile: File;
    backFile: File;
  } | null>(null);
  const docxContainerRef = useRef<HTMLDivElement>(null);
  const printSizeTool = getToolBySlug("print-size-maker");
  const govIdTool = getToolBySlug("gov-id-scan-maker");

  const [publicOrigin, setPublicOrigin] = useState<string | null>(null);
  const uploadUrl = publicOrigin
    ? `${publicOrigin}/upload`
    : `http://${selectedIp}:${port}/upload`;

  const fetchOrders = useCallback(async () => {
    const res = await fetch("/api/qr-print/admin/orders", {
      cache: "no-store",
    });
    if (res.ok) {
      const data = (await res.json()) as { orders: PrintOrderWithFiles[] };
      setOrders(data.orders);
    }
  }, []);

  useEffect(() => {
    const host = window.location.hostname;
    if (host && host !== "localhost" && host !== "127.0.0.1") {
      setPublicOrigin(window.location.origin);
    }

    fetch("/api/qr-print/admin/network", { cache: "no-store" })
      .then((r) => r.json())
      .then((data: { port: number; interfaces: NetInterface[] }) => {
        setPort(data.port || 3000);
        setInterfaces(data.interfaces || []);
        if (data.interfaces && data.interfaces.length > 0) {
          setSelectedIp(data.interfaces[0].ip);
        }
      })
      .catch(() => {});

    fetch("/api/qr-print/admin/orders", { cache: "no-store" })
      .then((r) => (r.ok ? r.json() : null))
      .then((data: { orders: PrintOrderWithFiles[] } | null) => {
        if (data?.orders) setOrders(data.orders);
      })
      .catch(() => {});
  }, []);

  useEffect(() => {
    let active = true;
    QRCode.toDataURL(uploadUrl, {
      width: 360,
      margin: 2,
      color: { dark: "#2A2A2A", light: "#FFFFFF" },
    })
      .then((url) => {
        if (active) setQrDataUrl(url);
      })
      .catch(() => {});
    return () => {
      active = false;
    };
  }, [uploadUrl]);

  // Live SSE stream for new orders
  useEffect(() => {
    const es = new EventSource("/api/qr-print/admin/events");
    es.onmessage = (ev) => {
      try {
        const msg = JSON.parse(ev.data) as { type: string };
        if (msg.type === "new-order") {
          if (soundEnabled) playNewOrderChime();
          fetchOrders();
        } else if (
          msg.type === "order-updated" ||
          msg.type === "order-deleted" ||
          msg.type === "file-deleted"
        ) {
          fetchOrders();
        }
      } catch {
        // ignore
      }
    };
    return () => es.close();
  }, [fetchOrders, soundEnabled]);

  // Render DOCX using docx-preview when a DOCX file is previewed
  useEffect(() => {
    if (
      !previewFile ||
      !previewFile.mime_type.includes("wordprocessingml.document")
    ) {
      return;
    }
    let active = true;
    async function renderDocx() {
      const container = docxContainerRef.current;
      if (!container || !previewFile) return;
      container.innerHTML = "Loading DOCX preview...";
      try {
        const resp = await fetch(`/api/qr-print/files/${previewFile.id}`);
        const blob = await resp.blob();
        if (!active) return;
        container.innerHTML = "";
        const { renderAsync } = await import("docx-preview");
        await renderAsync(blob, container);
      } catch {
        if (active && container) {
          container.innerHTML =
            "Could not render DOCX preview. Ask customer to send a PDF.";
        }
      }
    }
    renderDocx();
    return () => {
      active = false;
    };
  }, [previewFile]);

  const updateStatus = async (orderId: string, status: OrderStatus) => {
    await fetch("/api/qr-print/admin/orders", {
      method: "PATCH",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ orderId, status }),
    });
    fetchOrders();
  };

  const deleteOrderById = async (orderId: string) => {
    await fetch(`/api/qr-print/admin/orders?orderId=${orderId}`, {
      method: "DELETE",
    });
    fetchOrders();
  };

  const deleteFileById = async (fileId: string) => {
    await fetch(`/api/qr-print/files/${fileId}`, { method: "DELETE" });
    fetchOrders();
  };

  const printSingleFile = async (file: PrintOrderFileRow) => {
    const fileUrl = `/api/qr-print/files/${file.id}`;

    if (file.mime_type === "application/pdf") {
      const iframe = document.createElement("iframe");
      iframe.style.position = "fixed";
      iframe.style.right = "0";
      iframe.style.bottom = "0";
      iframe.style.width = "0";
      iframe.style.height = "0";
      iframe.style.border = "0";
      iframe.src = fileUrl;
      iframe.onload = () => {
        setTimeout(() => {
          iframe.contentWindow?.focus();
          iframe.contentWindow?.print();
        }, 250);
      };
      document.body.appendChild(iframe);
      return;
    }

    if (file.mime_type.startsWith("image/")) {
      const resp = await fetch(fileUrl);
      const blob = await resp.blob();
      const fileObj = new File([blob], file.original_name, {
        type: file.mime_type,
      });
      setPrintMakerTarget({ title: file.original_name, fileObjs: [fileObj] });
      return;
    }

    // DOCX: open preview modal with layout warning + Print button
    setPreviewFile(file);
  };

  const printAllOrderImages = async (
    order: PrintOrderWithFiles,
    asIdFrontBack: boolean
  ) => {
    const imgRows = order.files.filter((f) => f.mime_type.startsWith("image/"));
    if (imgRows.length === 0) return;

    const loadedFiles = await Promise.all(
      imgRows.map(async (row) => {
        const resp = await fetch(`/api/qr-print/files/${row.id}`);
        const blob = await resp.blob();
        return new File([blob], row.original_name, { type: row.mime_type });
      })
    );

    if (asIdFrontBack && loadedFiles.length >= 2) {
      setIdFrontBackTarget({
        title: `${order.token} — ${order.customer_name} (ID Front & Back)`,
        frontFile: loadedFiles[0],
        backFile: loadedFiles[1],
      });
    } else {
      setPrintMakerTarget({
        title: `${order.token} — ${order.customer_name} (${loadedFiles.length} images)`,
        fileObjs: loadedFiles,
      });
    }
  };

  const printQrPoster = () => {
    if (!qrDataUrl) return;
    const win = window.open("", "_blank", "width=800,height=900");
    if (!win) return;
    win.document.write(`<!doctype html>
<html>
<head>
  <title>QR Print Poster — ToolNest</title>
  <style>
    @page { size: A4 portrait; margin: 20mm; }
    body { font-family: system-ui, sans-serif; text-align: center; color: #2A2A2A; padding-top: 40px; }
    h1 { font-size: 38px; margin-bottom: 12px; }
    p { font-size: 18px; color: #555; margin-bottom: 28px; }
    img { width: 340px; height: 340px; border: 2px solid #2A2A2A; border-radius: 24px; padding: 14px; }
    .url { margin-top: 24px; font-size: 16px; font-weight: 700; }
  </style>
</head>
<body>
  <h1>Scan to Print Files</h1>
  <p>Connect to shop Wi-Fi, scan this QR code, and send your PDF or photos.</p>
  <img src="${qrDataUrl}" onload="window.focus(); window.print();" />
  <div class="url">${uploadUrl}</div>
</body>
</html>`);
    win.document.close();
  };

  return (
    <div className="min-h-screen bg-[#FAF6EE]/65 text-[#2A2A2A]">
      <header className="border-b border-[#2A2A2A]/10 bg-[#FCFCFC]">
        <div className="mx-auto flex h-20 max-w-[1280px] items-center justify-between px-5 sm:px-8">
          <div className="flex items-center gap-3">
            <ToolNestLogo />
            <span className="rounded-full bg-[#E6FAEC] px-3 py-1 text-xs font-semibold text-[#1D5C30]">
              QR Print Shop Admin
            </span>
          </div>
          <div className="flex items-center gap-3">
            <button
              type="button"
              onClick={() => {
                setSoundEnabled((s) => !s);
                playNewOrderChime();
              }}
              className={`inline-flex h-10 items-center gap-2 rounded-full border px-4 text-xs font-semibold ${
                soundEnabled
                  ? "border-[#39DA68] bg-[#E6FAEC] text-[#1D5C30]"
                  : "border-[#2A2A2A]/15 bg-white"
              }`}
            >
              <Volume2 className="h-4 w-4" />
              Sound: {soundEnabled ? "ON" : "OFF"}
            </button>
            <button
              type="button"
              onClick={async () => {
                await fetch("/api/qr-print/admin/logout", { method: "POST" });
                window.location.href = "/admin/login";
              }}
              className="inline-flex h-10 items-center rounded-full border border-[#2A2A2A]/15 bg-white px-4 text-xs font-semibold hover:bg-[#F6E4CC]"
            >
              Log Out
            </button>
          </div>
        </div>
      </header>

      <main className="mx-auto max-w-[1280px] px-5 py-8 sm:px-8">
        <div className="grid gap-6 lg:grid-cols-12">
          {/* Left: Wi-Fi QR Code Card */}
          <div className="lg:col-span-4">
            <div className="rounded-[24px] border border-[#2A2A2A]/10 bg-[#FCFCFC] p-6">
              <div className="flex items-center gap-2 text-xs font-semibold uppercase tracking-[0.06em] text-[#1D5C30]">
                <Wifi className="h-4 w-4" />
                <span>Shop Wi-Fi Upload QR</span>
              </div>

              {!publicOrigin && interfaces.length > 1 && (
                <div className="mt-3">
                  <label className="text-[11px] font-semibold text-[#2A2A2A]/65">
                    Select Network Adapter
                  </label>
                  <select
                    value={selectedIp}
                    onChange={(e) => setSelectedIp(e.target.value)}
                    className="mt-1 h-9 w-full rounded-full border border-[#2A2A2A]/15 bg-[#F6F0E4]/50 px-3 text-xs font-semibold"
                  >
                    {interfaces.map((iface) => (
                      <option key={`${iface.name}-${iface.ip}`} value={iface.ip}>
                        {iface.name}: {iface.ip} {iface.isWifi ? "(Wi-Fi)" : ""}
                      </option>
                    ))}
                  </select>
                </div>
              )}

              <div className="mt-4 flex flex-col items-center rounded-[18px] bg-[#F6F0E4]/55 p-5">
                {qrDataUrl && (
                  /* eslint-disable-next-line @next/next/no-img-element */
                  <img
                    src={qrDataUrl}
                    alt="Upload QR Code"
                    className="h-52 w-52 rounded-2xl bg-white p-2.5"
                  />
                )}
                <p className="mt-3 break-all text-center font-mono text-xs font-semibold text-[#2A2A2A]">
                  {uploadUrl}
                </p>
              </div>

              <div className="mt-4 grid grid-cols-2 gap-2.5">
                <a
                  href={qrDataUrl ?? "#"}
                  download="toolnest-qr-upload.png"
                  className="inline-flex h-10 items-center justify-center gap-1.5 rounded-full border border-[#2A2A2A]/15 bg-white text-xs font-semibold hover:bg-[#F6F0E4]"
                >
                  <Download className="h-3.5 w-3.5" />
                  Download
                </a>
                <button
                  type="button"
                  onClick={printQrPoster}
                  className="inline-flex h-10 items-center justify-center gap-1.5 rounded-full bg-[#39DA68] text-xs font-semibold text-[#142619]"
                >
                  <Printer className="h-3.5 w-3.5" />
                  Print Poster
                </button>
              </div>
            </div>
          </div>

          {/* Right: Live Orders List */}
          <div className="space-y-4 lg:col-span-8">
            <div className="flex items-center justify-between">
              <h1 className="font-display text-2xl font-extrabold">
                Live Print Queue ({orders.length})
              </h1>
              <span className="text-xs text-[#2A2A2A]/60">
                Auto-deletes after 24 hours
              </span>
            </div>

            {orders.length === 0 ? (
              <div className="rounded-[24px] border border-[#2A2A2A]/10 bg-[#FCFCFC] p-12 text-center text-sm text-[#2A2A2A]/55">
                No print orders yet. Ask a customer on Wi-Fi to scan the QR
                code.
              </div>
            ) : (
              orders.map((order) => (
                <div
                  key={order.id}
                  className="rounded-[24px] border border-[#2A2A2A]/10 bg-[#FCFCFC] p-5 sm:p-6"
                >
                  <div className="flex flex-wrap items-start justify-between gap-3 border-b border-[#2A2A2A]/8 pb-4">
                    <div>
                      <div className="flex items-center gap-2.5">
                        <span className="font-display rounded-full bg-[#2A2A2A] px-3 py-1 text-sm font-extrabold text-white">
                          {order.token}
                        </span>
                        <h2 className="font-display text-xl font-extrabold">
                          {order.customer_name}
                        </h2>
                        <span
                          className={`rounded-full px-3 py-0.5 text-xs font-bold ${
                            order.status === "New"
                              ? "bg-[#39DA68] text-[#142619]"
                              : order.status === "Printed"
                                ? "bg-[#F6E4CC] text-[#2A2A2A]"
                                : "bg-[#E6FAEC] text-[#1D5C30]"
                          }`}
                        >
                          {order.status}
                        </span>
                      </div>
                      <p className="mt-2 text-xs font-medium text-[#2A2A2A]/70">
                        {new Date(order.created_at).toLocaleTimeString()} ·{" "}
                        <strong>{order.copies}</strong>{" "}
                        {order.copies === 1 ? "copy" : "copies"} ·{" "}
                        <strong>
                          {order.color_mode === "color" ? "Colour" : "B&W"}
                        </strong>{" "}
                        · <strong>{order.paper_size}</strong>
                        {order.note ? ` · Note: "${order.note}"` : ""}
                      </p>
                    </div>

                    <div className="flex flex-wrap gap-1.5">
                      {order.files.filter((f) => f.mime_type.startsWith("image/"))
                        .length >= 2 && (
                        <>
                          <button
                            type="button"
                            onClick={() => printAllOrderImages(order, true)}
                            className="inline-flex h-8 items-center gap-1 rounded-full bg-[#39DA68] px-3 text-xs font-semibold text-[#142619]"
                          >
                            <Printer className="h-3.5 w-3.5" />
                            ID Front &amp; Back
                          </button>
                          <button
                            type="button"
                            onClick={() => printAllOrderImages(order, false)}
                            className="inline-flex h-8 items-center gap-1 rounded-full border border-[#39DA68] bg-[#E6FAEC] px-3 text-xs font-semibold text-[#1D5C30]"
                          >
                            <Printer className="h-3.5 w-3.5" />
                            Print Both / All
                          </button>
                        </>
                      )}
                      {order.status !== "Printed" && (
                        <button
                          type="button"
                          onClick={() => updateStatus(order.id, "Printed")}
                          className="h-8 rounded-full border border-[#2A2A2A]/15 px-3 text-xs font-semibold hover:bg-[#F6E4CC]"
                        >
                          Mark Printed
                        </button>
                      )}
                      {order.status !== "Done" && (
                        <button
                          type="button"
                          onClick={() => updateStatus(order.id, "Done")}
                          className="inline-flex h-8 items-center gap-1 rounded-full bg-[#E6FAEC] px-3 text-xs font-semibold text-[#1D5C30]"
                        >
                          <Check className="h-3.5 w-3.5" />
                          Mark Done
                        </button>
                      )}
                      <button
                        type="button"
                        onClick={() => deleteOrderById(order.id)}
                        className="inline-flex h-8 items-center gap-1 rounded-full border border-red-200 px-3 text-xs font-semibold text-red-700 hover:bg-red-50"
                      >
                        <Trash2 className="h-3.5 w-3.5" />
                        Delete
                      </button>
                    </div>
                  </div>

                  <ul className="mt-4 space-y-2">
                    {order.files.map((file) => (
                      <li
                        key={file.id}
                        className="flex flex-wrap items-center justify-between gap-2 rounded-[16px] bg-[#F6F0E4]/55 px-4 py-2.5 text-xs"
                      >
                        <span className="flex min-w-0 items-center gap-2 font-semibold">
                          <FileText className="h-4 w-4 shrink-0" />
                          <span className="truncate">{file.original_name}</span>
                          <span className="font-normal text-[#2A2A2A]/60">
                            ({formatBytes(file.size_bytes)})
                          </span>
                        </span>

                        <div className="flex flex-wrap gap-1.5">
                          <button
                            type="button"
                            onClick={() => setPreviewFile(file)}
                            className="inline-flex h-8 items-center gap-1 rounded-full border border-[#2A2A2A]/12 bg-white px-3 font-semibold hover:bg-[#E6FAEC]"
                          >
                            <Eye className="h-3.5 w-3.5" />
                            Preview
                          </button>
                          <button
                            type="button"
                            onClick={() => printSingleFile(file)}
                            className="inline-flex h-8 items-center gap-1 rounded-full bg-[#39DA68] px-3 font-semibold text-[#142619]"
                          >
                            <Printer className="h-3.5 w-3.5" />
                            Print
                          </button>
                          <a
                            href={`/api/qr-print/files/${file.id}?download=1`}
                            className="inline-flex h-8 items-center gap-1 rounded-full border border-[#2A2A2A]/12 bg-white px-3 font-semibold"
                          >
                            <Download className="h-3.5 w-3.5" />
                            Download
                          </a>
                          <button
                            type="button"
                            onClick={() => deleteFileById(file.id)}
                            className="inline-flex h-8 items-center gap-1 rounded-full border border-red-200 bg-white px-2.5 font-semibold text-red-700"
                          >
                            <Trash2 className="h-3.5 w-3.5" />
                          </button>
                        </div>
                      </li>
                    ))}
                  </ul>
                </div>
              ))
            )}
          </div>
        </div>
      </main>

      {/* Preview & DOCX Print Modal */}
      {previewFile && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/50 p-4">
          <div className="flex max-h-[90vh] w-full max-w-4xl flex-col rounded-[24px] bg-[#FCFCFC] p-5">
            <div className="flex items-center justify-between border-b border-[#2A2A2A]/10 pb-3">
              <p className="font-display text-lg font-extrabold truncate">
                {previewFile.original_name}
              </p>
              <div className="flex items-center gap-2">
                <button
                  type="button"
                  onClick={() => {
                    if (
                      previewFile.mime_type.includes("wordprocessingml.document")
                    ) {
                      window.print();
                    } else {
                      printSingleFile(previewFile);
                    }
                  }}
                  className="inline-flex h-9 items-center gap-1.5 rounded-full bg-[#39DA68] px-4 text-xs font-semibold text-[#142619]"
                >
                  <Printer className="h-4 w-4" />
                  Print
                </button>
                <button
                  type="button"
                  onClick={() => setPreviewFile(null)}
                  className="flex h-9 w-9 items-center justify-center rounded-full border border-[#2A2A2A]/15"
                >
                  <X className="h-4 w-4" />
                </button>
              </div>
            </div>

            {previewFile.mime_type.includes("wordprocessingml.document") && (
              <div className="mt-3 flex items-center gap-2 rounded-[14px] border border-amber-300 bg-amber-50 px-4 py-2.5 text-xs font-semibold text-amber-900">
                <AlertTriangle className="h-4 w-4 shrink-0" />
                <span>
                  Layout Warning: DOCX preview in the browser may differ from
                  Microsoft Word. Ask the customer to send a PDF for exact
                  layout.
                </span>
              </div>
            )}

            <div className="mt-3 flex-1 overflow-auto rounded-[16px] bg-[#F6F0E4]/45 p-3">
              {previewFile.mime_type === "application/pdf" ? (
                <iframe
                  src={`/api/qr-print/files/${previewFile.id}`}
                  className="h-[68vh] w-full rounded-lg bg-white"
                  title={previewFile.original_name}
                />
              ) : previewFile.mime_type.startsWith("image/") ? (
                /* eslint-disable-next-line @next/next/no-img-element */
                <img
                  src={`/api/qr-print/files/${previewFile.id}`}
                  alt={previewFile.original_name}
                  className="mx-auto max-h-[68vh] w-auto rounded-lg"
                />
              ) : (
                <div
                  ref={docxContainerRef}
                  className="min-h-[50vh] rounded-lg bg-white p-4"
                />
              )}
            </div>
          </div>
        </div>
      )}

      {/* Print Size Maker Modal for Single or Multiple Images */}
      {printMakerTarget && printSizeTool && (
        <div className="fixed inset-0 z-50 overflow-auto bg-[#FAF6EE]">
          <div className="sticky top-0 z-10 flex items-center justify-between border-b border-[#2A2A2A]/10 bg-[#FCFCFC] px-5 py-3 sm:px-8">
            <div className="min-w-0">
              <p className="font-display truncate text-base font-extrabold">
                Print Setup: {printMakerTarget.title}
              </p>
              <p className="text-xs text-[#2A2A2A]/65">
                Adjust paper size, copy count, zoom &amp; alignment, then click Print Now.
              </p>
            </div>
            <button
              type="button"
              onClick={() => setPrintMakerTarget(null)}
              className="inline-flex h-10 items-center gap-1.5 rounded-full border border-[#2A2A2A]/15 bg-white px-4 text-xs font-semibold hover:bg-[#F6E4CC]"
            >
              <X className="h-4 w-4" />
              Close
            </button>
          </div>
          <PrintSizeMakerTool
            tool={printSizeTool}
            initialFiles={printMakerTarget.fileObjs}
          />
        </div>
      )}

      {/* ID Front & Back Print Modal */}
      {idFrontBackTarget && govIdTool && (
        <div className="fixed inset-0 z-50 overflow-auto bg-[#FAF6EE]">
          <div className="sticky top-0 z-10 flex items-center justify-between border-b border-[#2A2A2A]/10 bg-[#FCFCFC] px-5 py-3 sm:px-8">
            <div className="min-w-0">
              <p className="font-display truncate text-base font-extrabold">
                {idFrontBackTarget.title}
              </p>
              <p className="text-xs text-[#2A2A2A]/65">
                Adjust Front/Back layout, B&amp;W copy or colour, then click Print Directly.
              </p>
            </div>
            <button
              type="button"
              onClick={() => setIdFrontBackTarget(null)}
              className="inline-flex h-10 items-center gap-1.5 rounded-full border border-[#2A2A2A]/15 bg-white px-4 text-xs font-semibold hover:bg-[#F6E4CC]"
            >
              <X className="h-4 w-4" />
              Close
            </button>
          </div>
          <GovIdScanTool
            tool={govIdTool}
            initialFrontFile={idFrontBackTarget.frontFile}
            initialBackFile={idFrontBackTarget.backFile}
          />
        </div>
      )}
    </div>
  );
}
