import http from "node:http";
import crypto from "node:crypto";
import fs from "node:fs";
import path from "node:path";
import next from "next";
import Database from "better-sqlite3";

// Load .env.local so ADMIN_EMAIL, ADMIN_PASSWORD, ADMIN_SESSION_SECRET are available
const envLocalPath = path.join(process.cwd(), ".env.local");
if (fs.existsSync(envLocalPath)) {
  const lines = fs.readFileSync(envLocalPath, "utf8").split(/\r?\n/);
  for (const line of lines) {
    const trimmed = line.trim();
    if (!trimmed || trimmed.startsWith("#")) continue;
    const eq = trimmed.indexOf("=");
    if (eq > 0) {
      const k = trimmed.slice(0, eq).trim();
      const v = trimmed.slice(eq + 1).trim();
      if (!(k in process.env)) process.env[k] = v;
    }
  }
}

const dev = process.env.NODE_ENV !== "production";
const hostname = "0.0.0.0";
const port = Number(process.env.PORT || 3000);

const app = next({ dev, hostname, port });
const handle = app.getRequestHandler();

function isLocalhostSocket(remoteAddress) {
  return (
    remoteAddress === "127.0.0.1" ||
    remoteAddress === "::1" ||
    remoteAddress === "::ffff:127.0.0.1"
  );
}

function isAdminProtectedPath(pathname) {
  return (
    pathname === "/admin" ||
    pathname.startsWith("/admin/") ||
    pathname.startsWith("/api/qr-print/admin") ||
    pathname.startsWith("/api/qr-print/files")
  );
}

function isPublicAdminAuthPath(pathname) {
  return (
    pathname === "/admin/login" ||
    pathname === "/api/qr-print/admin/login" ||
    pathname === "/api/qr-print/admin/logout"
  );
}

function verifyAdminCookie(cookieHeader) {
  if (!cookieHeader) return false;
  const match = cookieHeader
    .split(";")
    .map((c) => c.trim())
    .find((c) => c.startsWith("tn_admin_session="));
  if (!match) return false;

  const token = decodeURIComponent(match.slice("tn_admin_session=".length));
  const dot = token.indexOf(".");
  if (dot <= 0) return false;

  const payload = token.slice(0, dot);
  const sig = token.slice(dot + 1);
  const secret =
    process.env.ADMIN_SESSION_SECRET || "toolnest-local-shop-secret";
  const expectedSig = crypto
    .createHmac("sha256", secret)
    .update(payload)
    .digest("base64url");

  if (sig.length !== expectedSig.length) return false;
  if (!crypto.timingSafeEqual(Buffer.from(sig), Buffer.from(expectedSig))) {
    return false;
  }

  try {
    const parsed = JSON.parse(Buffer.from(payload, "base64url").toString("utf8"));
    return typeof parsed.exp === "number" && parsed.exp > Date.now();
  } catch {
    return false;
  }
}

function run24HourCleanup() {
  try {
    const dataDir = path.join(process.cwd(), "data");
    const uploadsDir = path.join(dataDir, "uploads");
    const dbPath = path.join(dataDir, "orders.db");
    if (!fs.existsSync(dbPath)) return;

    const db = new Database(dbPath);
    const now = Date.now();
    const expired = db
      .prepare("SELECT id, token FROM orders WHERE expires_at <= ?")
      .all(now);

    for (const row of expired) {
      db.prepare("DELETE FROM orders WHERE id = ?").run(row.id);
      fs.rmSync(path.join(uploadsDir, row.token), {
        recursive: true,
        force: true,
      });
    }
    db.close();
    if (expired.length > 0) {
      console.log(`[QR Print] Auto-deleted ${expired.length} expired order(s).`);
    }
  } catch (err) {
    console.error("[QR Print] Cleanup error:", err);
  }
}

app.prepare().then(() => {
  run24HourCleanup();
  setInterval(run24HourCleanup, 60 * 60 * 1000);

  const server = http.createServer((req, res) => {
    const remote = req.socket?.remoteAddress || "";
    const parsedUrl = new URL(req.url || "/", `http://localhost:${port}`);
    const pathname = parsedUrl.pathname;

    // 1. Enforce localhost-only access for all admin pages, APIs, and files
    if (isAdminProtectedPath(pathname) && !isLocalhostSocket(remote)) {
      res.statusCode = 403;
      res.setHeader("Content-Type", "text/plain; charset=utf-8");
      res.end(
        "403 Forbidden: Admin and uploaded files are only accessible from this computer."
      );
      return;
    }

    // 2. Enforce Gmail/Password session cookie on /admin & protected APIs
    if (
      isAdminProtectedPath(pathname) &&
      !isPublicAdminAuthPath(pathname) &&
      !verifyAdminCookie(req.headers.cookie)
    ) {
      if (pathname.startsWith("/api/")) {
        res.statusCode = 401;
        res.setHeader("Content-Type", "application/json");
        res.end(JSON.stringify({ error: "Unauthorized. Please log in." }));
      } else {
        res.statusCode = 302;
        res.setHeader("Location", "/admin/login");
        res.end();
      }
      return;
    }

    req.headers["x-toolnest-client-ip"] = remote;
    handle(req, res);
  });

  server.listen(port, hostname, () => {
    console.log(`> ToolNest QR Print ready on http://localhost:${port}`);
    console.log(
      `> Listening on ${hostname}:${port} (Admin restricted to localhost + login)`
    );
  });
});
