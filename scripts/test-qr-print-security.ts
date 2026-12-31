import assert from "node:assert/strict";
import {
  checkUploadRateLimit,
  detectValidatedMimeType,
  resetRateLimiterForTests,
  validateOrderFiles,
} from "../src/lib/qr-print-security.ts";

// 1. Magic byte detection tests
const pdfBytes = new TextEncoder().encode("%PDF-1.7\n1 0 obj\n<<>>\nendobj");
assert.equal(detectValidatedMimeType(pdfBytes), "application/pdf");

const jpgBytes = new Uint8Array([0xff, 0xd8, 0xff, 0xe0, 0x00, 0x10]);
assert.equal(detectValidatedMimeType(jpgBytes), "image/jpeg");

const pngBytes = new Uint8Array([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a, 0x00]);
assert.equal(detectValidatedMimeType(pngBytes), "image/png");

const webpBytes = new TextEncoder().encode("RIFF\x24\x00\x00\x00WEBPVP8 ");
assert.equal(detectValidatedMimeType(webpBytes), "image/webp");

const docxHeader = new Uint8Array([0x50, 0x4b, 0x03, 0x04]);
const docxBody = new TextEncoder().encode("word/document.xml[Content_Types].xml");
const docxBytes = new Uint8Array(docxHeader.length + docxBody.length);
docxBytes.set(docxHeader, 0);
docxBytes.set(docxBody, docxHeader.length);
assert.equal(
  detectValidatedMimeType(docxBytes),
  "application/vnd.openxmlformats-officedocument.wordprocessingml.document"
);

// 2. Spoofed .pdf containing plain text or .exe header must be rejected
const spoofedPdf = new TextEncoder().encode("MZ\x90\x00This is not a PDF");
assert.equal(detectValidatedMimeType(spoofedPdf, "application/pdf"), null);
const resSpoof = validateOrderFiles([
  { name: "fake.pdf", bytes: spoofedPdf, declaredMime: "application/pdf" },
]);
assert.equal(resSpoof.ok, false);

// 3. >20 MB rejected
const oversized = new Uint8Array(20 * 1024 * 1024 + 1);
oversized.set([0x25, 0x50, 0x44, 0x46, 0x2d], 0);
const resSize = validateOrderFiles([{ name: "big.pdf", bytes: oversized }]);
assert.equal(resSize.ok, false);

// 4. >10 files rejected
const elevenFiles = Array.from({ length: 11 }).map((_, i) => ({
  name: `doc-${i}.pdf`,
  bytes: pdfBytes,
}));
const resCount = validateOrderFiles(elevenFiles);
assert.equal(resCount.ok, false);

// 5. Rate limit test (5 allowed, 6th blocked)
resetRateLimiterForTests();
for (let i = 0; i < 5; i++) {
  assert.equal(checkUploadRateLimit("1.2.3.4", 1000).allowed, true);
}
assert.equal(checkUploadRateLimit("1.2.3.4", 1000).allowed, false);

console.log("ALL QR PRINT STEP 1 SECURITY TESTS PASSED.");
