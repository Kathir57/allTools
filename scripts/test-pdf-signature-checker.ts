import assert from "node:assert/strict";
import * as asn1js from "asn1js";
import * as pkijs from "pkijs";
import { PDFDocument } from "pdf-lib";
import { verifyPdfSignatures } from "../src/lib/pdf-signature-verifier.ts";
import { generateVerificationReportPdf } from "../src/lib/pdf-verification-report.ts";

async function createCertPair(
  subjectCn: string,
  issuerCert?: pkijs.Certificate,
  issuerKey?: CryptoKey
) {
  const keys = await crypto.subtle.generateKey(
    {
      name: "RSASSA-PKCS1-v1_5",
      modulusLength: 2048,
      publicExponent: new Uint8Array([1, 0, 1]),
      hash: "SHA-256",
    },
    true,
    ["sign", "verify"]
  );

  const cert = new pkijs.Certificate();
  cert.version = 2;
  cert.serialNumber = new asn1js.Integer({ value: Math.floor(Math.random() * 1e8) });

  cert.subject.typesAndValues.push(
    new pkijs.AttributeTypeAndValue({
      type: "2.5.4.3",
      value: new asn1js.PrintableString({ value: subjectCn }),
    })
  );

  if (issuerCert) {
    cert.issuer.typesAndValues = issuerCert.subject.typesAndValues;
  } else {
    cert.issuer.typesAndValues = cert.subject.typesAndValues;
  }

  const now = new Date();
  cert.notBefore.value = new Date(now.getTime() - 24 * 60 * 60 * 1000);
  cert.notAfter.value = new Date(now.getTime() + 365 * 24 * 60 * 60 * 1000);

  cert.extensions = [];
  if (!issuerCert) {
    const basicConstr = new pkijs.BasicConstraints({ cA: true, pathLenConstraint: 3 });
    cert.extensions.push(
      new pkijs.Extension({
        extnID: "2.5.29.19",
        critical: true,
        extnValue: basicConstr.toSchema().toBER(false),
      })
    );
  }

  await cert.subjectPublicKeyInfo.importKey(keys.publicKey);
  await cert.sign(issuerKey ?? keys.privateKey, "SHA-256");

  return { cert, privateKey: keys.privateKey, publicKey: keys.publicKey };
}

async function buildSignedPdf(
  signerCert: pkijs.Certificate,
  signerKey: CryptoKey,
  extraCerts: pkijs.Certificate[] = [],
  opts: { contentsFirst?: boolean; compactByteRange?: boolean } = {}
): Promise<Uint8Array> {
  const pdfDoc = await PDFDocument.create();
  const page = pdfDoc.addPage([400, 400]);
  page.drawText("Official Test Certificate", { x: 40, y: 340, size: 16 });
  const baseBytes = await pdfDoc.save({ useObjectStreams: false });
  const baseStr = new TextDecoder("latin1").decode(baseBytes);

  const placeholderHex = "0".repeat(8192);
  const brPlaceholder = opts.compactByteRange
    ? "/ByteRange[ 0000000000 0000000000 0000000000 0000000000 ]"
    : "/ByteRange [0000000000 0000000000 0000000000 0000000000]";
  const sigSnippet = opts.contentsFirst
    ? `\n%Sig\n<< /Type /Sig /Filter /Adobe.PPKLite /SubFilter /ETSI.CAdES.detached /Contents <${placeholderHex}> ${brPlaceholder} /M (D:20261231100000Z) >>\n`
    : `\n%Sig\n<< /Type /Sig /Filter /Adobe.PPKLite /SubFilter /adbe.pkcs7.detached ${brPlaceholder} /M (D:20261231100000Z) /Contents <${placeholderHex}> >>\n`;
  const combinedStr = baseStr + sigSnippet;

  const ltIdx = combinedStr.indexOf(`<${placeholderHex}>`);
  const gtIdx = ltIdx + placeholderHex.length + 2;

  const a = 0;
  const b = ltIdx;
  const c = gtIdx;
  const d = combinedStr.length - gtIdx;

  const formattedBr = opts.compactByteRange
    ? `/ByteRange[ ${String(a).padStart(10, "0")} ${String(b).padStart(10, "0")} ${String(c).padStart(10, "0")} ${String(d).padStart(10, "0")} ]`
    : `/ByteRange [${String(a).padStart(10, "0")} ${String(b).padStart(10, "0")} ${String(c).padStart(10, "0")} ${String(d).padStart(10, "0")}]`;
  assert.equal(formattedBr.length, brPlaceholder.length, "ByteRange length must match placeholder");

  const finalStr = combinedStr.replace(brPlaceholder, formattedBr);
  const pdfWithBr = new Uint8Array(finalStr.length);
  for (let i = 0; i < finalStr.length; i++) pdfWithBr[i] = finalStr.charCodeAt(i);

  const signedPart1 = pdfWithBr.slice(a, a + b);
  const signedPart2 = pdfWithBr.slice(c, c + d);
  const dataToSign = new Uint8Array(signedPart1.length + signedPart2.length);
  dataToSign.set(signedPart1, 0);
  dataToSign.set(signedPart2, signedPart1.length);

  const digestBuf = await crypto.subtle.digest("SHA-256", dataToSign.buffer);

  const signedData = new pkijs.SignedData({
    version: 1,
    encapContentInfo: new pkijs.EncapsulatedContentInfo({
      eContentType: "1.2.840.113549.1.7.1",
    }),
    certificates: [signerCert, ...extraCerts],
    signerInfos: [
      new pkijs.SignerInfo({
        version: 1,
        sid: new pkijs.IssuerAndSerialNumber({
          issuer: signerCert.issuer,
          serialNumber: signerCert.serialNumber,
        }),
        signedAttrs: new pkijs.SignedAndUnsignedAttributes({
          type: 0,
          attributes: [
            new pkijs.Attribute({
              type: "1.2.840.113549.1.9.3",
              values: [new asn1js.ObjectIdentifier({ value: "1.2.840.113549.1.7.1" })],
            }),
            new pkijs.Attribute({
              type: "1.2.840.113549.1.9.4",
              values: [new asn1js.OctetString({ valueHex: digestBuf })],
            }),
            new pkijs.Attribute({
              type: "1.2.840.113549.1.9.5",
              values: [new asn1js.UTCTime({ valueDate: new Date() })],
            }),
          ],
        }),
      }),
    ],
  });

  await signedData.sign(signerKey, 0, "SHA-256", dataToSign.buffer);
  const cmsContentInfo = new pkijs.ContentInfo({
    contentType: "1.2.840.113549.1.7.2",
    content: signedData.toSchema(true),
  });
  const cmsDer = new Uint8Array(cmsContentInfo.toSchema().toBER(false));
  const cmsHex = Array.from(cmsDer)
    .map((x) => x.toString(16).padStart(2, "0"))
    .join("");
  assert.ok(cmsHex.length <= placeholderHex.length, "CMS fits in placeholder");

  const paddedHex = cmsHex.padEnd(placeholderHex.length, "0");
  for (let i = 0; i < paddedHex.length; i++) {
    pdfWithBr[ltIdx + 1 + i] = paddedHex.charCodeAt(i);
  }
  return pdfWithBr;
}

async function main() {
  // Create trusted CCA Root + leaf signer
  const root = await createCertPair("CCA India Test Root");
  const leaf = await createCertPair("NIC Official Signer", root.cert, root.privateKey);
  const selfSigned = await createCertPair("Self-Signed Untrusted");

  // 1. Genuine signed PDF ("/ByteRange [0 ...]") -> Valid
  const genuinePdf = await buildSignedPdf(leaf.cert, leaf.privateKey, [root.cert]);
  const r1 = await verifyPdfSignatures(genuinePdf, "genuine.pdf", [root.cert]);
  assert.equal(r1.overallResult, "Valid", `Expected Valid, got ${r1.overallResult}: ${JSON.stringify(r1)}`);
  assert.equal(r1.revocationStatus, "Not checked");

  // 1b. Genuine signed PDF with "/ByteRange[ 0 ... ]" AND /Contents BEFORE /ByteRange (ETSI.CAdES.detached) -> Valid
  const contentsFirstPdf = await buildSignedPdf(leaf.cert, leaf.privateKey, [root.cert], {
    contentsFirst: true,
    compactByteRange: true,
  });
  const r1b = await verifyPdfSignatures(contentsFirstPdf, "contents-first.pdf", [root.cert]);
  assert.equal(r1b.overallResult, "Valid", `Expected Valid for Contents-before-ByteRange, got ${r1b.overallResult}`);

  // 1c. 0 roots installed -> still runs checks 1-3 & 5, Check 4 says "Trust: not checked, no CCA root installed", never Valid
  const r0Roots = await verifyPdfSignatures(contentsFirstPdf, "no-roots.pdf", []);
  assert.equal(r0Roots.overallResult, "Could not verify");
  assert.equal(r0Roots.signatures[0].checks[0].status, "pass");
  assert.equal(r0Roots.signatures[0].checks[1].status, "pass");
  assert.equal(r0Roots.signatures[0].checks[2].status, "pass");
  assert.equal(r0Roots.signatures[0].checks[3].detail, "Trust: not checked, no CCA root installed");
  assert.equal(r0Roots.signatures[0].checks[4].status, "pass");

  // Verify separate report PDF does not copy document pages
  const reportBytes = await generateVerificationReportPdf(r1);
  const reportDoc = await PDFDocument.load(reportBytes);
  assert.equal(reportDoc.getPageCount(), 1, "Report PDF should be 1 standalone report page");

  // 2. Same file with one byte changed -> Invalid
  const tamperedPdf = genuinePdf.slice();
  tamperedPdf[20] = tamperedPdf[20] ^ 0xff;
  const r2 = await verifyPdfSignatures(tamperedPdf, "tampered.pdf", [root.cert]);
  assert.equal(r2.overallResult, "Invalid", `Expected Invalid for 1-byte tamper, got ${r2.overallResult}`);

  // 3. Unsigned PDF -> Could not verify (never Valid)
  const unsignedDoc = await PDFDocument.create();
  unsignedDoc.addPage([400, 400]);
  const unsignedBytes = await unsignedDoc.save();
  const r3 = await verifyPdfSignatures(unsignedBytes, "unsigned.pdf", [root.cert]);
  assert.notEqual(r3.overallResult, "Valid", "Unsigned PDF must never show Valid");
  assert.equal(r3.overallResult, "Could not verify");

  // 4. Self-signed PDF (not in trustedCcaRoots) -> Could not verify (never Valid)
  const selfSignedPdf = await buildSignedPdf(selfSigned.cert, selfSigned.privateKey);
  const r4 = await verifyPdfSignatures(selfSignedPdf, "self-signed.pdf", [root.cert]);
  assert.notEqual(r4.overallResult, "Valid", "Self-signed PDF must never show Valid");
  assert.equal(r4.overallResult, "Could not verify");

  // 5. File edited after signing (bytes appended after ByteRange) -> Invalid
  const suffix = new TextEncoder().encode("\n% Incremental edit after signing\n");
  const editedAfterSign = new Uint8Array(genuinePdf.length + suffix.length);
  editedAfterSign.set(genuinePdf, 0);
  editedAfterSign.set(suffix, genuinePdf.length);
  const r5 = await verifyPdfSignatures(editedAfterSign, "edited-after.pdf", [root.cert]);
  assert.equal(r5.overallResult, "Invalid", `Expected Invalid for post-sign edit, got ${r5.overallResult}`);

  console.log("ALL PDF SIGNATURE CHECKER TESTS PASSED:");
  console.log("1. Genuine signed PDF (/ByteRange [0 ...]):", r1.overallResult, "| Revocation:", r1.revocationStatus);
  console.log("1b. /Contents-before-/ByteRange[ 0 ... ] (ETSI.CAdES.detached):", r1b.overallResult);
  console.log("1c. 0 CCA roots installed:", r0Roots.overallResult, "|", r0Roots.signatures[0].checks[3].detail);
  console.log("2. One-byte modified PDF:", r2.overallResult);
  console.log("3. Unsigned PDF:", r3.overallResult);
  console.log("4. Self-signed PDF:", r4.overallResult);
  console.log("5. Edited after signing PDF:", r5.overallResult);
}

main().catch((err) => {
  console.error(err);
  process.exit(1);
});
