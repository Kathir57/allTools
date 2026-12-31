import fs from "node:fs";
import { NextRequest, NextResponse } from "next/server";
import { deleteOrderFile, getOrderFileById } from "@/lib/qr-print-db";
import { getQrPrintBus } from "@/lib/qr-print-events";

export async function GET(
  req: NextRequest,
  { params }: { params: Promise<{ fileId: string }> }
) {
  const { fileId } = await params;
  const record = getOrderFileById(fileId);
  if (!record) {
    return NextResponse.json({ error: "File not found." }, { status: 404 });
  }

  const download = req.nextUrl.searchParams.get("download") === "1";
  const bytes = fs.readFileSync(record.absPath);
  const safeName = record.file.original_name.replace(/["\r\n]/g, "_");

  return new NextResponse(bytes, {
    headers: {
      "Content-Type": record.file.mime_type,
      "Content-Disposition": `${download ? "attachment" : "inline"}; filename="${safeName}"`,
      "Cache-Control": "no-store",
    },
  });
}

export async function DELETE(
  _req: NextRequest,
  { params }: { params: Promise<{ fileId: string }> }
) {
  const { fileId } = await params;
  const ok = deleteOrderFile(fileId);
  if (!ok) {
    return NextResponse.json({ error: "File not found." }, { status: 404 });
  }
  getQrPrintBus().emit("order-event", { type: "file-deleted", fileId });
  return NextResponse.json({ ok: true });
}
