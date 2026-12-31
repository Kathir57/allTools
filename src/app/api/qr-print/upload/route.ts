import { NextRequest, NextResponse } from "next/server";
import {
  checkUploadRateLimit,
  validateOrderFiles,
} from "@/lib/qr-print-security";
import { createPrintOrder } from "@/lib/qr-print-db";
import { getQrPrintBus } from "@/lib/qr-print-events";

const ALLOWED_PAPER_SIZES = new Set(["A4", "A3", "4x6", "5x7", "Letter"]);

export async function POST(req: NextRequest) {
  const clientIp = req.headers.get("x-toolnest-client-ip") || "127.0.0.1";
  const rate = checkUploadRateLimit(clientIp);
  if (!rate.allowed) {
    return NextResponse.json(
      {
        error: `Too many uploads from your device. Please wait ${rate.retryAfterSec} seconds.`,
      },
      { status: 429 }
    );
  }

  try {
    const formData = await req.formData();
    const customerName = String(formData.get("customerName") ?? "").trim();
    const copiesRaw = Number(formData.get("copies") ?? 1);
    const colorModeRaw = String(formData.get("colorMode") ?? "bw");
    const paperSizeRaw = String(formData.get("paperSize") ?? "A4");
    const noteRaw = String(formData.get("note") ?? "").trim();

    if (!customerName || customerName.length > 120) {
      return NextResponse.json(
        { error: "Please enter your name (1–120 characters)." },
        { status: 400 }
      );
    }

    const copies = Math.min(100, Math.max(1, Math.round(copiesRaw || 1)));
    const colorMode = colorModeRaw === "color" ? "color" : "bw";
    const paperSize = ALLOWED_PAPER_SIZES.has(paperSizeRaw)
      ? paperSizeRaw
      : "A4";
    const note = noteRaw ? noteRaw.slice(0, 500) : null;

    const rawFiles = formData.getAll("files");
    const fileItems: { name: string; bytes: Uint8Array; declaredMime?: string }[] = [];

    for (const entry of rawFiles) {
      if (entry instanceof File) {
        const bytes = new Uint8Array(await entry.arrayBuffer());
        fileItems.push({
          name: entry.name,
          bytes,
          declaredMime: entry.type,
        });
      }
    }

    const validation = validateOrderFiles(fileItems);
    if (!validation.ok) {
      return NextResponse.json({ error: validation.error }, { status: 400 });
    }

    const order = createPrintOrder({
      customerName,
      copies,
      colorMode,
      paperSize,
      note,
      files: validation.files,
    });

    getQrPrintBus().emit("order-event", { type: "new-order", order });

    return NextResponse.json({
      token: order.token,
      expiresAt: order.expires_at,
      fileCount: order.files.length,
    });
  } catch (err) {
    return NextResponse.json(
      {
        error:
          err instanceof Error ? err.message : "Failed to save print order.",
      },
      { status: 500 }
    );
  }
}
