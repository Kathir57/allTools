import os from "node:os";
import { NextResponse } from "next/server";

export const dynamic = "force-dynamic";

export async function GET() {
  const ifaces = os.networkInterfaces();
  const candidates: { name: string; ip: string; isWifi: boolean }[] = [];

  for (const [name, entries] of Object.entries(ifaces)) {
    if (!entries) continue;
    for (const entry of entries) {
      if (entry.family === "IPv4" && !entry.internal) {
        const lower = name.toLowerCase();
        const isWifi =
          lower.includes("wi-fi") ||
          lower.includes("wifi") ||
          lower.includes("wlan") ||
          lower.includes("wireless");
        candidates.push({ name, ip: entry.address, isWifi });
      }
    }
  }

  candidates.sort((a, b) => Number(b.isWifi) - Number(a.isWifi));
  const port = Number(process.env.PORT || 3000);

  return NextResponse.json({
    port,
    interfaces: candidates,
  });
}
