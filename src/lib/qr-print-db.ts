import Database from "better-sqlite3";
import crypto from "node:crypto";
import fs from "node:fs";
import path from "node:path";

export const DATA_DIR = path.join(process.cwd(), "data");
export const UPLOADS_DIR = path.join(DATA_DIR, "uploads");
export const DB_PATH = path.join(DATA_DIR, "orders.db");

export type OrderStatus = "New" | "Printed" | "Done";

export interface PrintOrderFileRow {
  id: string;
  order_id: string;
  stored_name: string;
  original_name: string;
  mime_type: string;
  size_bytes: number;
  created_at: number;
}

export interface PrintOrderRow {
  id: string;
  token: string;
  customer_name: string;
  copies: number;
  color_mode: "color" | "bw";
  paper_size: string;
  note: string | null;
  status: OrderStatus;
  expires_at: number;
  created_at: number;
}

export interface PrintOrderWithFiles extends PrintOrderRow {
  files: PrintOrderFileRow[];
}

const globalForDb = globalThis as unknown as {
  __tnQrDb?: Database.Database;
};

function getDb(): Database.Database {
  if (globalForDb.__tnQrDb) return globalForDb.__tnQrDb;

  fs.mkdirSync(UPLOADS_DIR, { recursive: true });
  const db = new Database(DB_PATH);
  db.pragma("journal_mode = WAL");
  db.pragma("foreign_keys = ON");

  db.exec(`
    CREATE TABLE IF NOT EXISTS orders (
      id TEXT PRIMARY KEY,
      token TEXT NOT NULL UNIQUE,
      customer_name TEXT NOT NULL,
      copies INTEGER NOT NULL DEFAULT 1,
      color_mode TEXT NOT NULL CHECK (color_mode IN ('color', 'bw')),
      paper_size TEXT NOT NULL,
      note TEXT,
      status TEXT NOT NULL DEFAULT 'New' CHECK (status IN ('New', 'Printed', 'Done')),
      expires_at INTEGER NOT NULL,
      created_at INTEGER NOT NULL
    );

    CREATE TABLE IF NOT EXISTS order_files (
      id TEXT PRIMARY KEY,
      order_id TEXT NOT NULL REFERENCES orders(id) ON DELETE CASCADE,
      stored_name TEXT NOT NULL,
      original_name TEXT NOT NULL,
      mime_type TEXT NOT NULL,
      size_bytes INTEGER NOT NULL,
      created_at INTEGER NOT NULL
    );

    CREATE INDEX IF NOT EXISTS idx_orders_created ON orders(created_at DESC);
    CREATE INDEX IF NOT EXISTS idx_orders_expires ON orders(expires_at);
    CREATE INDEX IF NOT EXISTS idx_files_order ON order_files(order_id);
  `);

  globalForDb.__tnQrDb = db;
  return db;
}

function extForMime(mime: string): string {
  switch (mime) {
    case "application/pdf":
      return ".pdf";
    case "image/jpeg":
      return ".jpg";
    case "image/png":
      return ".png";
    case "image/webp":
      return ".webp";
    case "application/vnd.openxmlformats-officedocument.wordprocessingml.document":
      return ".docx";
    default:
      return ".bin";
  }
}

function generateToken(db: Database.Database): string {
  for (let i = 0; i < 20; i++) {
    const num = Math.floor(1000 + Math.random() * 9000);
    const token = `TN-${num}`;
    const existing = db
      .prepare("SELECT 1 FROM orders WHERE token = ?")
      .get(token);
    if (!existing) return token;
  }
  return `TN-${Date.now().toString().slice(-6)}`;
}

export function createPrintOrder(input: {
  customerName: string;
  copies: number;
  colorMode: "color" | "bw";
  paperSize: string;
  note: string | null;
  files: { name: string; bytes: Uint8Array; mimeType: string }[];
}): PrintOrderWithFiles {
  const db = getDb();
  const now = Date.now();
  const expiresAt = now + 24 * 60 * 60 * 1000;
  const orderId = crypto.randomUUID();
  const token = generateToken(db);

  const orderDir = path.join(UPLOADS_DIR, token);
  fs.mkdirSync(orderDir, { recursive: true });

  const fileRows: PrintOrderFileRow[] = input.files.map((f) => {
    const fileId = crypto.randomUUID();
    const storedName = `${crypto.randomUUID()}${extForMime(f.mimeType)}`;
    const destPath = path.join(orderDir, storedName);
    fs.writeFileSync(destPath, f.bytes);
    return {
      id: fileId,
      order_id: orderId,
      stored_name: storedName,
      original_name: path.basename(f.name).slice(0, 180),
      mime_type: f.mimeType,
      size_bytes: f.bytes.length,
      created_at: now,
    };
  });

  const tx = db.transaction(() => {
    db.prepare(
      `INSERT INTO orders (id, token, customer_name, copies, color_mode, paper_size, note, status, expires_at, created_at)
       VALUES (?, ?, ?, ?, ?, ?, ?, 'New', ?, ?)`
    ).run(
      orderId,
      token,
      input.customerName,
      input.copies,
      input.colorMode,
      input.paperSize,
      input.note,
      expiresAt,
      now
    );

    const insertFile = db.prepare(
      `INSERT INTO order_files (id, order_id, stored_name, original_name, mime_type, size_bytes, created_at)
       VALUES (?, ?, ?, ?, ?, ?, ?)`
    );
    for (const row of fileRows) {
      insertFile.run(
        row.id,
        row.order_id,
        row.stored_name,
        row.original_name,
        row.mime_type,
        row.size_bytes,
        row.created_at
      );
    }
  });

  tx();

  return {
    id: orderId,
    token,
    customer_name: input.customerName,
    copies: input.copies,
    color_mode: input.colorMode,
    paper_size: input.paperSize,
    note: input.note,
    status: "New",
    expires_at: expiresAt,
    created_at: now,
    files: fileRows,
  };
}

export function listOrdersWithFiles(): PrintOrderWithFiles[] {
  const db = getDb();
  const orders = db
    .prepare("SELECT * FROM orders ORDER BY created_at DESC")
    .all() as PrintOrderRow[];
  const files = db
    .prepare("SELECT * FROM order_files ORDER BY created_at ASC")
    .all() as PrintOrderFileRow[];

  const byOrder = new Map<string, PrintOrderFileRow[]>();
  for (const f of files) {
    const arr = byOrder.get(f.order_id) ?? [];
    arr.push(f);
    byOrder.set(f.order_id, arr);
  }

  return orders.map((o) => ({
    ...o,
    files: byOrder.get(o.id) ?? [],
  }));
}

export function updateOrderStatus(orderId: string, status: OrderStatus): boolean {
  const db = getDb();
  const info = db
    .prepare("UPDATE orders SET status = ? WHERE id = ?")
    .run(status, orderId);
  return info.changes > 0;
}

export function deleteOrder(orderId: string): boolean {
  const db = getDb();
  const order = db
    .prepare("SELECT token FROM orders WHERE id = ?")
    .get(orderId) as { token: string } | undefined;
  if (!order) return false;

  db.prepare("DELETE FROM orders WHERE id = ?").run(orderId);
  const orderDir = path.join(UPLOADS_DIR, order.token);
  fs.rmSync(orderDir, { recursive: true, force: true });
  return true;
}

export function getOrderFileById(fileId: string): {
  file: PrintOrderFileRow;
  order: PrintOrderRow;
  absPath: string;
} | null {
  const db = getDb();
  const file = db
    .prepare("SELECT * FROM order_files WHERE id = ?")
    .get(fileId) as PrintOrderFileRow | undefined;
  if (!file) return null;

  const order = db
    .prepare("SELECT * FROM orders WHERE id = ?")
    .get(file.order_id) as PrintOrderRow | undefined;
  if (!order) return null;

  const absPath = path.join(UPLOADS_DIR, order.token, file.stored_name);
  if (!fs.existsSync(absPath)) return null;
  return { file, order, absPath };
}

export function deleteOrderFile(fileId: string): boolean {
  const db = getDb();
  const info = getOrderFileById(fileId);
  if (!info) return false;

  db.prepare("DELETE FROM order_files WHERE id = ?").run(fileId);
  fs.rmSync(info.absPath, { force: true });
  return true;
}

export function cleanupExpiredOrders(nowMs = Date.now()): number {
  const db = getDb();
  const expired = db
    .prepare("SELECT id, token FROM orders WHERE expires_at <= ?")
    .all(nowMs) as { id: string; token: string }[];

  for (const row of expired) {
    db.prepare("DELETE FROM orders WHERE id = ?").run(row.id);
    fs.rmSync(path.join(UPLOADS_DIR, row.token), {
      recursive: true,
      force: true,
    });
  }
  return expired.length;
}
