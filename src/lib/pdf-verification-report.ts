import { PDFDocument, StandardFonts, rgb } from "pdf-lib";
import type { PdfVerificationReport } from "./pdf-signature-verifier";

function wrapLine(text: string, maxChars: number): string[] {
  const words = text.split(/\s+/);
  const lines: string[] = [];
  let current = "";
  for (const w of words) {
    if ((current + " " + w).trim().length > maxChars) {
      if (current) lines.push(current);
      current = w;
    } else {
      current = (current + " " + w).trim();
    }
  }
  if (current) lines.push(current);
  return lines;
}

export async function generateVerificationReportPdf(
  report: PdfVerificationReport
): Promise<Uint8Array> {
  const doc = await PDFDocument.create();
  const bold = await doc.embedFont(StandardFonts.HelveticaBold);
  const reg = await doc.embedFont(StandardFonts.Helvetica);

  let page = doc.addPage([595, 842]); // A4
  let y = 795;

  const ensureSpace = (needed: number) => {
    if (y - needed < 50) {
      page = doc.addPage([595, 842]);
      y = 795;
    }
  };

  const drawText = (
    text: string,
    x: number,
    size: number,
    font = reg,
    color = rgb(0.16, 0.16, 0.16)
  ) => {
    page.drawText(text, { x, y, size, font, color });
  };

  // Header
  drawText("ToolNest — PDF Signature Verification Report", 48, 18, bold);
  y -= 22;
  drawText(
    "Cryptographic inspection performed locally in browser (pkijs + asn1js). Original pages are NOT copied.",
    48,
    9,
    reg,
    rgb(0.4, 0.4, 0.4)
  );
  y -= 18;

  // Overall Result Badge
  const badgeColor =
    report.overallResult === "Valid"
      ? rgb(0.09, 0.64, 0.29)
      : report.overallResult === "Invalid"
        ? rgb(0.82, 0.15, 0.15)
        : rgb(0.65, 0.45, 0.05);

  page.drawRectangle({
    x: 48,
    y: y - 38,
    width: 499,
    height: 44,
    color: rgb(0.96, 0.94, 0.89),
    borderColor: badgeColor,
    borderWidth: 1.5,
  });

  page.drawText(`RESULT: ${report.overallResult.toUpperCase()}`, {
    x: 62,
    y: y - 16,
    size: 13,
    font: bold,
    color: badgeColor,
  });
  page.drawText(`Revocation Status: ${report.revocationStatus}`, {
    x: 62,
    y: y - 31,
    size: 9.5,
    font: reg,
    color: rgb(0.25, 0.25, 0.25),
  });
  y -= 58;

  // File Metadata
  const metaRows: [string, string][] = [
    ["File Name", report.fileName],
    ["File Size", `${report.fileSizeBytes} bytes`],
    ["SHA-256", report.fileSha256Hex],
    ["Date Checked", report.checkedAtIso],
    ["Signatures Found", String(report.signatureCount)],
  ];

  for (const [k, v] of metaRows) {
    ensureSpace(18);
    drawText(`${k}:`, 48, 10, bold);
    const wrapped = wrapLine(v, 70);
    wrapped.forEach((line, i) => {
      drawText(line, 155, 9.5, reg);
      if (i < wrapped.length - 1) y -= 13;
    });
    y -= 17;
  }

  if (report.signatures.length === 0) {
    ensureSpace(30);
    y -= 8;
    drawText(report.summaryNote, 48, 10.5, bold, rgb(0.65, 0.45, 0.05));
    return doc.save();
  }

  // Per-Signature Breakdown
  for (const sig of report.signatures) {
    ensureSpace(90);
    y -= 12;
    page.drawLine({
      start: { x: 48, y: y + 8 },
      end: { x: 547, y: y + 8 },
      thickness: 0.75,
      color: rgb(0.82, 0.8, 0.76),
    });

    drawText(
      `Signature #${sig.index} — ${sig.result} (Revocation: ${sig.revocationStatus})`,
      48,
      12,
      bold
    );
    y -= 18;
    drawText(`Signer: ${sig.signerName}`, 48, 9.5, bold);
    y -= 14;
    drawText(`Issuer: ${sig.issuerName}  |  Serial: ${sig.serialHex}`, 48, 9, reg);
    y -= 14;
    drawText(
      `Signing Time: ${sig.signingTime ?? "None"} (${sig.timeSource})  |  Digest: ${sig.digestAlgorithm}`,
      48,
      9,
      reg
    );
    y -= 18;

    for (const chk of sig.checks) {
      ensureSpace(34);
      const statusLabel =
        chk.status === "pass"
          ? "[PASS]"
          : chk.status === "fail"
            ? "[FAIL]"
            : chk.status === "not-checked"
              ? "[NOT CHECKED]"
              : "[COULD NOT VERIFY]";
      const chkColor =
        chk.status === "pass"
          ? rgb(0.09, 0.64, 0.29)
          : chk.status === "fail"
            ? rgb(0.82, 0.15, 0.15)
            : rgb(0.45, 0.38, 0.15);

      drawText(`${chk.id}. ${chk.name}: ${statusLabel}`, 56, 9.5, bold, chkColor);
      y -= 13;
      const lines = wrapLine(chk.detail, 82);
      for (const l of lines) {
        ensureSpace(14);
        drawText(l, 70, 8.5, reg, rgb(0.28, 0.28, 0.28));
        y -= 12;
      }
      y -= 4;
    }
  }

  return doc.save();
}
