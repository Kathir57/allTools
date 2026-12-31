export const QR_PRINT_MAX_FILE_BYTES = 20 * 1024 * 1024; // 20 MB
export const QR_PRINT_MAX_FILES_PER_ORDER = 10;

export const ALLOWED_MIME_TYPES = new Set([
  "application/pdf",
  "image/jpeg",
  "image/png",
  "image/webp",
  "application/vnd.openxmlformats-officedocument.wordprocessingml.document",
]);

export type AllowedMimeType =
  | "application/pdf"
  | "image/jpeg"
  | "image/png"
  | "image/webp"
  | "application/vnd.openxmlformats-officedocument.wordprocessingml.document";

function startsWithBytes(buf: Uint8Array, sig: number[]): boolean {
  if (buf.length < sig.length) return false;
  for (let i = 0; i < sig.length; i++) {
    if (buf[i] !== sig[i]) return false;
  }
  return true;
}

/**
 * Inspects actual file magic bytes on the server (never trusts filename extension alone).
 */
export function detectValidatedMimeType(
  bytes: Uint8Array,
  declaredMime?: string
): AllowedMimeType | null {
  if (bytes.length === 0 || bytes.length > QR_PRINT_MAX_FILE_BYTES) {
    return null;
  }

  // PDF: %PDF-
  if (startsWithBytes(bytes, [0x25, 0x50, 0x44, 0x46, 0x2d])) {
    return "application/pdf";
  }

  // JPEG: FF D8 FF
  if (startsWithBytes(bytes, [0xff, 0xd8, 0xff])) {
    return "image/jpeg";
  }

  // PNG: 89 50 4E 47 0D 0A 1A 0A
  if (startsWithBytes(bytes, [0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a])) {
    return "image/png";
  }

  // WEBP: "RIFF" .... "WEBP"
  if (
    bytes.length >= 12 &&
    startsWithBytes(bytes, [0x52, 0x49, 0x46, 0x46]) &&
    bytes[8] === 0x57 &&
    bytes[9] === 0x45 &&
    bytes[10] === 0x42 &&
    bytes[11] === 0x50
  ) {
    return "image/webp";
  }

  // DOCX: ZIP PK\x03\x04 containing [Content_Types].xml or word/document.xml
  if (startsWithBytes(bytes, [0x50, 0x4b, 0x03, 0x04])) {
    const ascii = new TextDecoder("latin1").decode(
      bytes.subarray(0, Math.min(bytes.length, 65536))
    );
    if (
      ascii.includes("word/document.xml") ||
      ascii.includes("[Content_Types].xml") ||
      declaredMime ===
        "application/vnd.openxmlformats-officedocument.wordprocessingml.document"
    ) {
      if (ascii.includes("word/")) {
        return "application/vnd.openxmlformats-officedocument.wordprocessingml.document";
      }
    }
  }

  return null;
}

export function validateOrderFiles(
  items: { name: string; bytes: Uint8Array; declaredMime?: string }[]
):
  | {
      ok: true;
      files: { name: string; bytes: Uint8Array; mimeType: AllowedMimeType }[];
    }
  | { ok: false; error: string } {
  if (items.length === 0) {
    return { ok: false, error: "Please attach at least 1 file." };
  }
  if (items.length > QR_PRINT_MAX_FILES_PER_ORDER) {
    return {
      ok: false,
      error: `Maximum ${QR_PRINT_MAX_FILES_PER_ORDER} files allowed per order.`,
    };
  }

  const validated: {
    name: string;
    bytes: Uint8Array;
    mimeType: AllowedMimeType;
  }[] = [];

  for (const item of items) {
    if (item.bytes.length === 0) {
      return { ok: false, error: `"${item.name}" is empty.` };
    }
    if (item.bytes.length > QR_PRINT_MAX_FILE_BYTES) {
      return {
        ok: false,
        error: `"${item.name}" exceeds the 20 MB per-file limit.`,
      };
    }
    const detected = detectValidatedMimeType(item.bytes, item.declaredMime);
    if (!detected || !ALLOWED_MIME_TYPES.has(detected)) {
      return {
        ok: false,
        error: `"${item.name}" is not a supported file type. Only PDF, JPG, PNG, WEBP, and DOCX are accepted — please send a PDF.`,
      };
    }
    validated.push({ name: item.name, bytes: item.bytes, mimeType: detected });
  }

  return { ok: true, files: validated };
}

// Simple in-memory sliding-window rate limiter per IP (max 5 uploads / 15 min)
const RATE_WINDOW_MS = 15 * 60 * 1000;
const RATE_MAX_REQUESTS = 5;
const ipHits = new Map<string, number[]>();

export function checkUploadRateLimit(
  ip: string,
  nowMs = Date.now()
): { allowed: boolean; retryAfterSec: number } {
  const recent = (ipHits.get(ip) ?? []).filter(
    (ts) => nowMs - ts < RATE_WINDOW_MS
  );
  if (recent.length >= RATE_MAX_REQUESTS) {
    const oldest = recent[0];
    const retryAfterSec = Math.max(
      1,
      Math.ceil((RATE_WINDOW_MS - (nowMs - oldest)) / 1000)
    );
    ipHits.set(ip, recent);
    return { allowed: false, retryAfterSec };
  }
  recent.push(nowMs);
  ipHits.set(ip, recent);
  return { allowed: true, retryAfterSec: 0 };
}

export function resetRateLimiterForTests() {
  ipHits.clear();
}
