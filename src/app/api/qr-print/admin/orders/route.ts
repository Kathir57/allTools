import { NextRequest, NextResponse } from "next/server";
import {
  deleteOrder,
  listOrdersWithFiles,
  updateOrderStatus,
  type OrderStatus,
} from "@/lib/qr-print-db";
import { getQrPrintBus } from "@/lib/qr-print-events";

export async function GET() {
  const orders = listOrdersWithFiles();
  return NextResponse.json({ orders });
}

export async function PATCH(req: NextRequest) {
  try {
    const body = (await req.json()) as { orderId?: string; status?: string };
    const orderId = body.orderId;
    const status = body.status as OrderStatus;
    if (
      !orderId ||
      (status !== "New" && status !== "Printed" && status !== "Done")
    ) {
      return NextResponse.json({ error: "Invalid request." }, { status: 400 });
    }

    const ok = updateOrderStatus(orderId, status);
    if (!ok) {
      return NextResponse.json({ error: "Order not found." }, { status: 404 });
    }
    getQrPrintBus().emit("order-event", {
      type: "order-updated",
      orderId,
      status,
    });
    return NextResponse.json({ ok: true });
  } catch {
    return NextResponse.json({ error: "Bad request." }, { status: 400 });
  }
}

export async function DELETE(req: NextRequest) {
  const orderId = req.nextUrl.searchParams.get("orderId");
  if (!orderId) {
    return NextResponse.json({ error: "Missing orderId." }, { status: 400 });
  }
  const ok = deleteOrder(orderId);
  if (!ok) {
    return NextResponse.json({ error: "Order not found." }, { status: 404 });
  }
  getQrPrintBus().emit("order-event", { type: "order-deleted", orderId });
  return NextResponse.json({ ok: true });
}
