import { getQrPrintBus } from "@/lib/qr-print-events";

export async function GET() {
  const bus = getQrPrintBus();
  const encoder = new TextEncoder();

  let cleanupFn: (() => void) | null = null;

  const stream = new ReadableStream({
    start(controller) {
      const send = (payload: unknown) => {
        try {
          controller.enqueue(
            encoder.encode(`data: ${JSON.stringify(payload)}\n\n`)
          );
        } catch {
          // ignore closed stream
        }
      };

      send({ type: "connected" });

      const onEvent = (evt: unknown) => send(evt);
      bus.on("order-event", onEvent);

      const keepAlive = setInterval(() => {
        try {
          controller.enqueue(encoder.encode(": ping\n\n"));
        } catch {
          // ignore
        }
      }, 25000);

      cleanupFn = () => {
        clearInterval(keepAlive);
        bus.off("order-event", onEvent);
      };
    },
    cancel() {
      if (cleanupFn) cleanupFn();
    },
  });

  return new Response(stream, {
    headers: {
      "Content-Type": "text/event-stream",
      "Cache-Control": "no-cache, no-transform",
      Connection: "keep-alive",
    },
  });
}
