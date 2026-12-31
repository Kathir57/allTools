import crypto from "node:crypto";
import { NextRequest, NextResponse } from "next/server";

function signSession(email: string, secret: string): string {
  const exp = Date.now() + 7 * 24 * 60 * 60 * 1000;
  const payload = Buffer.from(JSON.stringify({ email, exp })).toString(
    "base64url"
  );
  const sig = crypto
    .createHmac("sha256", secret)
    .update(payload)
    .digest("base64url");
  return `${payload}.${sig}`;
}

export async function POST(req: NextRequest) {
  try {
    const body = (await req.json()) as { email?: string; password?: string };
    const email = String(body.email ?? "").trim().toLowerCase();
    const password = String(body.password ?? "");

    const expectedEmail = (
      process.env.ADMIN_EMAIL || "kathir@gmail.com"
    ).toLowerCase();
    const expectedPassword = process.env.ADMIN_PASSWORD || "ToolNest@2026";
    const secret =
      process.env.ADMIN_SESSION_SECRET || "toolnest-local-shop-secret";

    const emailMatch = email === expectedEmail;
    const passBuf = Buffer.from(password);
    const expBuf = Buffer.from(expectedPassword);
    const passMatch =
      passBuf.length === expBuf.length &&
      crypto.timingSafeEqual(passBuf, expBuf);

    if (!emailMatch || !passMatch) {
      return NextResponse.json(
        { error: "Invalid Gmail or password." },
        { status: 401 }
      );
    }

    const token = signSession(email, secret);
    const res = NextResponse.json({ ok: true });
    res.cookies.set("tn_admin_session", token, {
      httpOnly: true,
      sameSite: "lax",
      path: "/",
      maxAge: 7 * 24 * 60 * 60,
    });
    return res;
  } catch {
    return NextResponse.json({ error: "Invalid request." }, { status: 400 });
  }
}
