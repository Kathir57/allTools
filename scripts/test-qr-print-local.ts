import assert from "node:assert/strict";
import fs from "node:fs";
import path from "node:path";
import {
  cleanupExpiredOrders,
  createPrintOrder,
  deleteOrder,
  getOrderFileById,
  listOrdersWithFiles,
  UPLOADS_DIR,
  updateOrderStatus,
} from "../src/lib/qr-print-db.ts";

const pdfBytes = new TextEncoder().encode("%PDF-1.7\n1 0 obj\n<<>>\nendobj");

// 1. Create order -> stores in SQLite & ./data/uploads/<token>/ with random filename
const order = createPrintOrder({
  customerName: "Test Customer",
  copies: 2,
  colorMode: "color",
  paperSize: "A4",
  note: "Front desk",
  files: [{ name: "my-doc.pdf", bytes: pdfBytes, mimeType: "application/pdf" }],
});

assert.ok(order.token.startsWith("TN-"));
assert.equal(order.files.length, 1);
assert.notEqual(order.files[0].stored_name, "my-doc.pdf", "Must use random filename");

const storedPath = path.join(UPLOADS_DIR, order.token, order.files[0].stored_name);
assert.equal(fs.existsSync(storedPath), true, "File must exist in ./data/uploads/<token>/");

// 2. List & status update
const listed = listOrdersWithFiles();
assert.ok(listed.some((o) => o.id === order.id));
assert.equal(updateOrderStatus(order.id, "Done"), true);
assert.ok(getOrderFileById(order.files[0].id));

// 3. 24-hour expiration cleanup
const futureNow = Date.now() + 25 * 60 * 60 * 1000;
const cleaned = cleanupExpiredOrders(futureNow);
assert.ok(cleaned >= 1, "Expired order should be cleaned up");
assert.equal(fs.existsSync(storedPath), false, "Expired file must be deleted from disk");

// Clean up any leftover test state
deleteOrder(order.id);
console.log("ALL LOCAL QR PRINT DB & 24H CLEANUP TESTS PASSED.");
