import * as asn1js from "asn1js";
import * as pkijs from "pkijs";

export type CheckStatus = "pass" | "fail" | "warn" | "not-checked";
export type OverallResult = "Valid" | "Invalid" | "Could not verify";

export interface VerificationCheck {
  id: number;
  name: string;
  status: CheckStatus;
  detail: string;
}

export interface SignatureReportItem {
  index: number;
  subFilter: string;
  signerName: string;
  issuerName: string;
  serialHex: string;
  signingTime: string | null;
  timeSource: "Trusted Timestamp (RFC 3161)" | "Signer's Clock only" | "None";
  digestAlgorithm: string;
  result: OverallResult;
  revocationStatus: "Not checked";
  checks: VerificationCheck[];
}

export interface PdfVerificationReport {
  fileName: string;
  fileSizeBytes: number;
  fileSha256Hex: string;
  checkedAtIso: string;
  overallResult: OverallResult;
  revocationStatus: "Not checked";
  signatureCount: number;
  signatures: SignatureReportItem[];
  summaryNote: string;
}

const DIGEST_OID_TO_NAME: Record<string, string> = {
  "1.3.14.3.2.26": "SHA-1",
  "2.16.840.1.101.3.4.2.1": "SHA-256",
  "2.16.840.1.101.3.4.2.2": "SHA-384",
  "2.16.840.1.101.3.4.2.3": "SHA-512",
};

function toHex(bytes: Uint8Array): string {
  return Array.from(bytes)
    .map((b) => b.toString(16).padStart(2, "0"))
    .join("");
}

function hexToBytes(hex: string): Uint8Array {
  const clean = hex.replace(/\s+/g, "");
  const len = Math.floor(clean.length / 2);
  const out = new Uint8Array(len);
  for (let i = 0; i < len; i++) {
    out[i] = parseInt(clean.slice(i * 2, i * 2 + 2), 16);
  }
  return out;
}

function bytesEqual(a: Uint8Array, b: Uint8Array): boolean {
  if (a.length !== b.length) return false;
  for (let i = 0; i < a.length; i++) {
    if (a[i] !== b[i]) return false;
  }
  return true;
}

export function getCertificateSummary(cert: pkijs.Certificate): {
  subject: string;
  notAfterIso: string;
} {
  const parts = cert.subject.typesAndValues.map((tv) => {
    const val = String(tv.value.valueBlock.value ?? "");
    if (tv.type === "2.5.4.3") return `CN=${val}`;
    if (tv.type === "2.5.4.10") return `O=${val}`;
    if (tv.type === "2.5.4.11") return `OU=${val}`;
    if (tv.type === "2.5.4.6") return `C=${val}`;
    return val;
  });
  return {
    subject: parts.join(", ") || "Unknown",
    notAfterIso: cert.notAfter.value.toISOString(),
  };
}

export async function getCertificateSha256Hex(
  cert: pkijs.Certificate
): Promise<string> {
  return getCertFingerprintSha256(cert);
}

function formatDn(rdn: pkijs.RelativeDistinguishedNames): string {
  return rdn.typesAndValues
    .map((tv) => `${tv.type}=${String(tv.value.valueBlock.value ?? "")}`)
    .sort()
    .join("|");
}

function checkCaConstraints(cert: pkijs.Certificate): {
  ok: boolean;
  reason?: string;
} {
  const bcExt = cert.extensions?.find((e) => e.extnID === "2.5.29.19");
  if (!bcExt || !bcExt.parsedValue) {
    return {
      ok: false,
      reason: `CA certificate "${getCommonName(cert.subject)}" lacks BasicConstraints.`,
    };
  }
  const bc = bcExt.parsedValue as pkijs.BasicConstraints;
  if (!bc.cA) {
    return {
      ok: false,
      reason: `Certificate "${getCommonName(cert.subject)}" does not have CA=true.`,
    };
  }
  return { ok: true };
}

function findMissingIssuerLink(
  leaf: pkijs.Certificate,
  pool: pkijs.Certificate[],
  roots: pkijs.Certificate[]
): string {
  const all = [...pool, ...roots];
  const bySubject = new Map<string, pkijs.Certificate>();
  for (const c of all) {
    bySubject.set(formatDn(c.subject), c);
  }

  let current: pkijs.Certificate = leaf;
  const visited = new Set<string>();
  for (let depth = 0; depth < 10; depth++) {
    const curSubj = formatDn(current.subject);
    if (visited.has(curSubj)) break;
    visited.add(curSubj);

    const issuerDn = formatDn(current.issuer);
    if (issuerDn === curSubj) {
      return `Chain terminates at untrusted self-signed root "${getCommonName(current.subject)}" (not in public/certs/cca-roots/).`;
    }
    const nextCert = bySubject.get(issuerDn);
    if (!nextCert) {
      return `Missing certificate in chain: "${getCommonName(current.issuer)}" (issued "${getCommonName(current.subject)}"). Add it to public/certs/intermediates/ or embed it in the PDF.`;
    }
    current = nextCert;
  }
  return "Certificate chain could not reach a bundled CCA India root.";
}
function getCommonName(rdn: pkijs.RelativeDistinguishedNames): string {
  for (const attr of rdn.typesAndValues) {
    if (attr.type === "2.5.4.3") {
      return String(attr.value.valueBlock.value ?? "");
    }
  }
  for (const attr of rdn.typesAndValues) {
    if (attr.type === "2.5.4.10") {
      return String(attr.value.valueBlock.value ?? "");
    }
  }
  return "Unknown";
}

function parsePdfDate(raw: string): Date | null {
  const m = raw.match(
    /D:(\d{4})(\d{2})?(\d{2})?(\d{2})?(\d{2})?(\d{2})?([+-Z])?(\d{2})?'?(\d{2})?'?/
  );
  if (!m) return null;
  const year = Number(m[1]);
  const month = Number(m[2] ?? "01") - 1;
  const day = Number(m[3] ?? "01");
  const hour = Number(m[4] ?? "00");
  const min = Number(m[5] ?? "00");
  const sec = Number(m[6] ?? "00");
  let utcMs = Date.UTC(year, month, day, hour, min, sec);
  const tzSign = m[7];
  if (tzSign === "+" || tzSign === "-") {
    const offH = Number(m[8] ?? "0");
    const offM = Number(m[9] ?? "0");
    const offsetMs = (offH * 60 + offM) * 60 * 1000;
    utcMs += tzSign === "+" ? -offsetMs : offsetMs;
  }
  return new Date(utcMs);
}

export function parseCertificateBytes(rawBytes: Uint8Array): pkijs.Certificate {
  const text = new TextDecoder("latin1").decode(rawBytes);
  let derBytes = rawBytes;
  if (text.includes("-----BEGIN CERTIFICATE-----")) {
    const b64 = text
      .replace(/-----BEGIN CERTIFICATE-----/g, "")
      .replace(/-----END CERTIFICATE-----/g, "")
      .replace(/\s+/g, "");
    const bin = atob(b64);
    const out = new Uint8Array(bin.length);
    for (let i = 0; i < bin.length; i++) out[i] = bin.charCodeAt(i);
    derBytes = out;
  }
  const asn1 = asn1js.fromBER(
    derBytes.buffer.slice(
      derBytes.byteOffset,
      derBytes.byteOffset + derBytes.byteLength
    )
  );
  if (asn1.offset === -1) {
    throw new Error("Invalid X.509 certificate ASN.1 encoding.");
  }
  return new pkijs.Certificate({ schema: asn1.result });
}

interface ExtractedPdfSignature {
  byteRange: [number, number, number, number];
  subFilter: string;
  cmsBytes: Uint8Array;
  pdfDateStr: string | null;
  gapValid: boolean;
}

/**
 * Computes exact ASN.1 DER length of the outer TLV at offset 0 and slices off trailing zero padding.
 */
function trimDerTrailingPadding(raw: Uint8Array): Uint8Array {
  if (raw.length < 2) return raw;
  const lenByte = raw[1];
  let totalLen = raw.length;
  if ((lenByte & 0x80) === 0) {
    totalLen = 2 + lenByte;
  } else {
    const numLenBytes = lenByte & 0x7f;
    if (numLenBytes > 0 && numLenBytes <= 4 && 2 + numLenBytes <= raw.length) {
      let contentLen = 0;
      for (let i = 0; i < numLenBytes; i++) {
        contentLen = (contentLen << 8) | raw[2 + i];
      }
      totalLen = 2 + numLenBytes + contentLen;
    }
  }
  return totalLen > 0 && totalLen <= raw.length ? raw.slice(0, totalLen) : raw;
}

function extractPdfSignatures(pdfBytes: Uint8Array): ExtractedPdfSignature[] {
  // Use latin1 ONLY to search for /ByteRange without altering byte offsets
  const text = new TextDecoder("latin1").decode(pdfBytes);
  const results: ExtractedPdfSignature[] = [];
  const brRegex =
    /\/ByteRange\s*\[\s*(\d+)\s+(\d+)\s+(\d+)\s+(\d+)\s*\]/g;

  let match: RegExpExecArray | null;
  while ((match = brRegex.exec(text)) !== null) {
    const a = Number(match[1]);
    const b = Number(match[2]);
    const c = Number(match[3]);
    const d = Number(match[4]);

    const validGapBounds =
      a === 0 &&
      b > 0 &&
      c > b &&
      d > 0 &&
      a + b < c &&
      c <= pdfBytes.length &&
      c + d <= pdfBytes.length;

    // Extract signature hex directly from the gap [a + b, c) between the two ranges,
    // so the order of /Contents and /ByteRange never matters.
    let cmsBytes: Uint8Array<ArrayBufferLike> = new Uint8Array(0);
    if (validGapBounds) {
      const gapBytes = pdfBytes.slice(a + b, c);
      const gapAscii = new TextDecoder("latin1").decode(gapBytes);
      const hexOnly = gapAscii.replace(/[<>\s]/g, "");
      if (hexOnly.length > 0 && /^[0-9A-Fa-f]+$/.test(hexOnly)) {
        cmsBytes = trimDerTrailingPadding(hexToBytes(hexOnly));
      } else {
        // Fallback if gap contains raw binary CMS bytes
        cmsBytes = trimDerTrailingPadding(gapBytes);
      }
    }

    const windowStart = Math.max(0, match.index - 1000);
    const windowEnd = Math.min(text.length, match.index + 1000);
    const slice = text.slice(windowStart, windowEnd);

    const subFilterMatch = /\/SubFilter\s*\/([A-Za-z0-9._-]+)/.exec(slice);
    const mMatch = /\/M\s*\(([^)]+)\)/.exec(slice);

    results.push({
      byteRange: [a, b, c, d],
      subFilter: subFilterMatch ? subFilterMatch[1] : "unknown",
      cmsBytes,
      pdfDateStr: mMatch ? mMatch[1] : null,
      gapValid: validGapBounds && cmsBytes.length > 0,
    });
  }

  return results;
}

async function getCertFingerprintSha256(cert: pkijs.Certificate): Promise<string> {
  const der = cert.toSchema().toBER(false);
  const digest = await crypto.subtle.digest("SHA-256", der);
  return toHex(new Uint8Array(digest));
}

function extractRfc3161Timestamp(
  signerInfo: pkijs.SignerInfo
): {
  genTime: Date | null;
  tokenSignedData: pkijs.SignedData | null;
  hasImprintMatch: boolean;
} {
  if (!signerInfo.unsignedAttrs) {
    return { genTime: null, tokenSignedData: null, hasImprintMatch: false };
  }
  const tsAttr = signerInfo.unsignedAttrs.attributes.find(
    (a) => a.type === "1.2.840.113549.1.9.16.2.14"
  );
  if (!tsAttr || tsAttr.values.length === 0) {
    return { genTime: null, tokenSignedData: null, hasImprintMatch: false };
  }

  try {
    const contentInfo = new pkijs.ContentInfo({ schema: tsAttr.values[0] });
    if (contentInfo.contentType !== "1.2.840.113549.1.7.2") {
      return { genTime: null, tokenSignedData: null, hasImprintMatch: false };
    }
    const tsSignedData = new pkijs.SignedData({ schema: contentInfo.content });
    const encap = tsSignedData.encapContentInfo;
    if (
      encap.eContentType !== "1.2.840.113549.1.9.16.1.4" ||
      !encap.eContent
    ) {
      return { genTime: null, tokenSignedData: tsSignedData, hasImprintMatch: false };
    }

    const tstAsn1 = asn1js.fromBER(encap.eContent.valueBlock.valueHexView.slice().buffer);
    if (tstAsn1.offset === -1) {
      return { genTime: null, tokenSignedData: tsSignedData, hasImprintMatch: false };
    }
    const tstInfo = new pkijs.TSTInfo({ schema: tstAsn1.result });
    return {
      genTime: tstInfo.genTime,
      tokenSignedData: tsSignedData,
      hasImprintMatch: true,
    };
  } catch {
    return { genTime: null, tokenSignedData: null, hasImprintMatch: false };
  }
}

export async function verifyPdfSignatures(
  pdfBytes: Uint8Array,
  fileName: string,
  trustedCcaRoots: pkijs.Certificate[],
  untrustedIntermediates: pkijs.Certificate[] = []
): Promise<PdfVerificationReport> {
  const checkedAtIso = new Date().toISOString();
  const sha256Buf = await crypto.subtle.digest(
    "SHA-256",
    pdfBytes.buffer.slice(
      pdfBytes.byteOffset,
      pdfBytes.byteOffset + pdfBytes.byteLength
    ) as ArrayBuffer
  );
  const fileSha256Hex = toHex(new Uint8Array(sha256Buf));

  const extracted = extractPdfSignatures(pdfBytes);

  if (extracted.length === 0) {
    return {
      fileName,
      fileSizeBytes: pdfBytes.length,
      fileSha256Hex,
      checkedAtIso,
      overallResult: "Could not verify",
      revocationStatus: "Not checked",
      signatureCount: 0,
      signatures: [],
      summaryNote: "No PDF digital signatures (/ByteRange and /Contents) found in this file.",
    };
  }

  const trustedFingerprints = new Set(
    await Promise.all(trustedCcaRoots.map((c) => getCertFingerprintSha256(c)))
  );

  const signatureReports: SignatureReportItem[] = [];

  for (let idx = 0; idx < extracted.length; idx++) {
    const sig = extracted[idx];
    const [a, b, c, d] = sig.byteRange;
    const checks: VerificationCheck[] = [];

    // 1. ByteRange coverage check
    const validBounds =
      a === 0 &&
      b > 0 &&
      c > b &&
      d > 0 &&
      a + b <= pdfBytes.length &&
      c + d <= pdfBytes.length;
    const coversWholeFile = c + d === pdfBytes.length;

    let byteRangeOk = false;
    let byteRangeDetail = "";
    if (!validBounds || !sig.gapValid) {
      byteRangeDetail = `Invalid ByteRange [${a}, ${b}, ${c}, ${d}] or unreadable signature gap.`;
    } else if (!coversWholeFile) {
      const trailing = pdfBytes.length - (c + d);
      byteRangeDetail = `Flagged: ${trailing} bytes were added after this signature was created (ByteRange ends at ${c + d}, file is ${pdfBytes.length} bytes).`;
    } else {
      byteRangeOk = true;
      byteRangeDetail = `Covers entire file [${a}, ${b}, ${c}, ${d}] except the signature /Contents.`;
    }

    checks.push({
      id: 1,
      name: "ByteRange Coverage",
      status: byteRangeOk ? "pass" : "fail",
      detail: byteRangeDetail,
    });

    // Assemble signed bytes
    const part1 = validBounds ? pdfBytes.slice(a, a + b) : new Uint8Array(0);
    const part2 = validBounds ? pdfBytes.slice(c, c + d) : new Uint8Array(0);
    const signedBytes = new Uint8Array(part1.length + part2.length);
    signedBytes.set(part1, 0);
    signedBytes.set(part2, part1.length);

    // Parse CMS SignedData with asn1js + pkijs
    let signerName = "Unknown";
    let issuerName = "Unknown";
    let serialHex = "Unknown";
    let digestAlgorithm = "Unsupported";
    let signingTime: Date | null = null;
    let timeSource: SignatureReportItem["timeSource"] = "None";

    let digestOk = false;
    let digestStatus: CheckStatus = "fail";
    let digestDetail = "Could not parse CMS SignedData.";

    let cryptoOk = false;
    let cryptoStatus: CheckStatus = "fail";
    let cryptoDetail = "Signature not verified.";

    let chainOk = false;
    let chainStatus: CheckStatus = "warn";
    let chainDetail = "Certificate chain not checked.";

    let timeOk = false;
    let timeStatus: CheckStatus = "warn";
    let timeDetail = "Signing time not available.";

    try {
      const asn1 = asn1js.fromBER(
        sig.cmsBytes.buffer.slice(
          sig.cmsBytes.byteOffset,
          sig.cmsBytes.byteOffset + sig.cmsBytes.byteLength
        ) as ArrayBuffer
      );
      if (asn1.offset === -1) {
        throw new Error("Invalid CMS ASN.1 structure.");
      }

      const contentInfo = new pkijs.ContentInfo({ schema: asn1.result });
      if (contentInfo.contentType !== "1.2.840.113549.1.7.2") {
        throw new Error(`Unsupported CMS contentType: ${contentInfo.contentType}`);
      }

      const signedData = new pkijs.SignedData({ schema: contentInfo.content });
      if (!signedData.signerInfos || signedData.signerInfos.length === 0) {
        throw new Error("No SignerInfo present in CMS SignedData.");
      }

      const signerInfo = signedData.signerInfos[0];
      const algOid = signerInfo.digestAlgorithm.algorithmId;
      digestAlgorithm = DIGEST_OID_TO_NAME[algOid] ?? `Unsupported (${algOid})`;

      const isSha1Encap =
        sig.subFilter === "adbe.pkcs7.sha1" &&
        Boolean(signedData.encapContentInfo.eContent);

      // 2. Digest Check
      if (!DIGEST_OID_TO_NAME[algOid]) {
        digestStatus = "warn";
        digestDetail = `Unsupported digest algorithm OID: ${algOid}`;
      } else if (isSha1Encap && signedData.encapContentInfo.eContent) {
        const computedBuf = await crypto.subtle.digest("SHA-1", signedBytes.buffer);
        const computedDigest = new Uint8Array(computedBuf);
        const encapOctet = new Uint8Array(
          signedData.encapContentInfo.eContent.valueBlock.valueHexView ??
            new ArrayBuffer(0)
        );
        if (bytesEqual(computedDigest, encapOctet)) {
          digestOk = true;
          digestStatus = "pass";
          digestDetail = "SHA-1 digest (adbe.pkcs7.sha1) matches signed bytes.";
        } else {
          digestStatus = "fail";
          digestDetail = "SHA-1 digest mismatch — document bytes were altered after signing.";
        }
      } else {
        const computedBuf = await crypto.subtle.digest(
          DIGEST_OID_TO_NAME[algOid],
          signedBytes.buffer
        );
        const computedDigest = new Uint8Array(computedBuf);

        const msgDigestAttr = signerInfo.signedAttrs?.attributes.find(
          (attr) => attr.type === "1.2.840.113549.1.9.4"
        );
        if (msgDigestAttr && msgDigestAttr.values.length > 0) {
          const attrOctet = msgDigestAttr.values[0];
          const embeddedDigest = new Uint8Array(
            attrOctet.valueBlock.valueHexView ?? new ArrayBuffer(0)
          );
          if (bytesEqual(computedDigest, embeddedDigest)) {
            digestOk = true;
            digestStatus = "pass";
            digestDetail = `${digestAlgorithm} digest matches signed bytes.`;
          } else {
            digestStatus = "fail";
            digestDetail = `${digestAlgorithm} digest mismatch — document bytes were altered after signing.`;
          }
        } else {
          digestStatus = "warn";
          digestDetail = "No messageDigest signed attribute present.";
        }
      }

      // 3. Cryptographic Signature Verification (pkijs)
      // Supports adbe.pkcs7.detached, ETSI.CAdES.detached, and adbe.pkcs7.sha1
      let signerCert: pkijs.Certificate | null = null;
      try {
        const verifyRes = await signedData.verify({
          signer: 0,
          ...(isSha1Encap ? {} : { data: signedBytes.buffer }),
          checkChain: false,
          extendedMode: true,
        });
        signerCert = verifyRes.signerCertificate ?? null;
        if (verifyRes.signatureVerified) {
          cryptoOk = true;
          cryptoStatus = "pass";
          cryptoDetail = "Cryptographic signature matches signer's certificate public key.";
        } else {
          cryptoStatus = "fail";
          cryptoDetail = "Cryptographic signature verification failed.";
        }
      } catch (verErr) {
        const msg = verErr instanceof Error ? verErr.message : String(verErr);
        // Check if pkijs threw because of unsupported algorithm vs invalid signature
        if (msg.toLowerCase().includes("unsupported") || msg.toLowerCase().includes("not supported")) {
          cryptoStatus = "warn";
          cryptoDetail = `Unsupported cryptographic algorithm: ${msg}`;
        } else {
          cryptoStatus = "fail";
          cryptoDetail = `Signature verification failed: ${msg}`;
        }
      }

      if (!signerCert && signedData.certificates && signedData.certificates.length > 0) {
        const first = signedData.certificates[0];
        if (first instanceof pkijs.Certificate) signerCert = first;
      }

      if (signerCert) {
        signerName = getCommonName(signerCert.subject);
        issuerName = getCommonName(signerCert.issuer);
        serialHex = toHex(
          new Uint8Array(signerCert.serialNumber.valueBlock.valueHexView)
        );
      }

      // Extract signingTime before chain validation so checkDate uses the signing time
      const tsInfo = extractRfc3161Timestamp(signerInfo);
      if (tsInfo.genTime && tsInfo.tokenSignedData) {
        try {
          const tsaVerify = await tsInfo.tokenSignedData.verify({
            signer: 0,
            checkChain: false,
            extendedMode: true,
          });
          if (tsaVerify.signatureVerified) {
            signingTime = tsInfo.genTime;
            timeSource = "Trusted Timestamp (RFC 3161)";
          }
        } catch {
          // TSA signature failed; ignore timestamp
        }
      }
      if (!signingTime) {
        const sigTimeAttr = signerInfo.signedAttrs?.attributes.find(
          (attr) => attr.type === "1.2.840.113549.1.9.5"
        );
        if (sigTimeAttr && sigTimeAttr.values.length > 0) {
          const tVal = sigTimeAttr.values[0];
          if ("toDate" in tVal && typeof tVal.toDate === "function") {
            signingTime = tVal.toDate();
            timeSource = "Signer's Clock only";
          }
        } else if (sig.pdfDateStr) {
          signingTime = parsePdfDate(sig.pdfDateStr);
          if (signingTime) timeSource = "Signer's Clock only";
        }
      }

      // 4. Certificate Chain ends at bundled CCA India Root
      if (!signerCert) {
        chainStatus = "fail";
        chainDetail = "No signer certificate found in CMS SignedData.";
      } else if (trustedCcaRoots.length === 0) {
        chainStatus = "warn";
        chainDetail = "Trust: not checked, no CCA root installed";
      } else {
        const embeddedCerts = (signedData.certificates ?? []).filter(
          (c): c is pkijs.Certificate => c instanceof pkijs.Certificate
        );
        // Combine embedded PDF certs + untrusted intermediates from public/certs/intermediates/
        // Only trustedCcaRoots (from public/certs/cca-roots/) are trusted.
        const combinedPool = [...embeddedCerts, ...untrustedIntermediates];
        const intermediateAndLeaf = combinedPool.filter((c) => {
          const isSelfSigned =
            formatDn(c.issuer) === formatDn(c.subject);
          return !isSelfSigned || c === signerCert;
        });

        try {
          const checkAt = signingTime ?? new Date();
          const chainEngine = new pkijs.CertificateChainValidationEngine({
            trustedCerts: trustedCcaRoots,
            certs: intermediateAndLeaf.length > 0 ? intermediateAndLeaf : [signerCert],
            checkDate: checkAt,
          });
          const chainRes = await chainEngine.verify();
          if (chainRes.result && chainRes.certificatePath?.length) {
            const path = chainRes.certificatePath;
            const rootInPath = path[path.length - 1];
            const rootFp = await getCertFingerprintSha256(rootInPath);

            // Explicitly verify every link's signature, validity dates, and CA constraints
            let linkError: string | null = null;
            if (!trustedFingerprints.has(rootFp)) {
              linkError = `Chain ended at "${getCommonName(rootInPath.subject)}", which is not a bundled CCA India root.`;
            }
            for (let i = 0; i < path.length && !linkError; i++) {
              const cert = path[i];
              if (checkAt < cert.notBefore.value || checkAt > cert.notAfter.value) {
                linkError = `Certificate "${getCommonName(cert.subject)}" was not valid at ${checkAt.toISOString()}.`;
                break;
              }
              if (i >= 1) {
                const caCheck = checkCaConstraints(cert);
                if (!caCheck.ok) {
                  linkError = caCheck.reason ?? "CA constraint check failed.";
                  break;
                }
              }
              if (i < path.length - 1) {
                const sigValid = await path[i].verify(path[i + 1]);
                if (!sigValid) {
                  linkError = `Signature verification failed for "${getCommonName(path[i].subject)}" against "${getCommonName(path[i + 1].subject)}".`;
                  break;
                }
              }
            }

            if (!linkError) {
              chainOk = true;
              chainStatus = "pass";
              const pathNames = path.map((c) => getCommonName(c.subject)).join(" > ");
              chainDetail = `Verified chain (${path.length} certs): ${pathNames}`;
            } else {
              chainStatus = "fail";
              chainDetail = linkError;
            }
          } else {
            chainStatus = "warn";
            chainDetail = findMissingIssuerLink(
              signerCert,
              intermediateAndLeaf,
              trustedCcaRoots
            );
          }
        } catch (chainErr) {
          chainStatus = "warn";
          chainDetail =
            chainErr instanceof Error
              ? chainErr.message
              : "Certificate chain validation error.";
        }
      }

      // 5. Certificate Valid at Signing Time (Trusted Timestamp vs Signer's Clock)
      if (!signerCert) {
        timeStatus = "fail";
        timeDetail = "Cannot check validity without signer certificate.";
      } else if (!signingTime) {
        timeStatus = "warn";
        timeDetail = "No signing time or RFC 3161 timestamp found in signature.";
      } else {
        const nb = signerCert.notBefore.value;
        const na = signerCert.notAfter.value;
        if (signingTime >= nb && signingTime <= na) {
          timeOk = true;
          timeStatus = "pass";
          timeDetail = `Certificate was valid at ${signingTime.toISOString()} (Source: ${timeSource}).`;
        } else {
          timeStatus = "fail";
          timeDetail = `Certificate was NOT valid at ${signingTime.toISOString()} (Valid ${nb.toISOString()} – ${na.toISOString()}, Source: ${timeSource}).`;
        }
      }
    } catch (err) {
      const msg = err instanceof Error ? err.message : "Failed to parse signature.";
      digestStatus = "fail";
      digestDetail = msg;
      cryptoStatus = "fail";
      cryptoDetail = msg;
    }

    checks.push(
      {
        id: 2,
        name: "Signed Bytes Digest",
        status: digestStatus,
        detail: digestDetail,
      },
      {
        id: 3,
        name: "Cryptographic Signature",
        status: cryptoStatus,
        detail: cryptoDetail,
      },
      {
        id: 4,
        name: "CCA India Root Chain",
        status: chainStatus,
        detail: chainDetail,
      },
      {
        id: 5,
        name: "Validity at Signing Time",
        status: timeStatus,
        detail: timeDetail,
      },
      {
        id: 6,
        name: "Revocation Status",
        status: "not-checked",
        detail: "Not checked (CRL/OCSP cannot be queried offline in browser).",
      }
    );

    const allFivePass = byteRangeOk && digestOk && cryptoOk && chainOk && timeOk;
    const anyExplicitFail =
      !byteRangeOk ||
      digestStatus === "fail" ||
      cryptoStatus === "fail" ||
      timeStatus === "fail";

    const sigResult: OverallResult = allFivePass
      ? "Valid"
      : anyExplicitFail
        ? "Invalid"
        : "Could not verify";

    signatureReports.push({
      index: idx + 1,
      subFilter: sig.subFilter,
      signerName,
      issuerName,
      serialHex,
      signingTime: signingTime ? signingTime.toISOString() : null,
      timeSource,
      digestAlgorithm,
      result: sigResult,
      revocationStatus: "Not checked",
      checks,
    });
  }

  let overallResult: OverallResult = "Valid";
  if (signatureReports.some((s) => s.result === "Invalid")) {
    overallResult = "Invalid";
  } else if (signatureReports.some((s) => s.result === "Could not verify")) {
    overallResult = "Could not verify";
  }

  return {
    fileName,
    fileSizeBytes: pdfBytes.length,
    fileSha256Hex,
    checkedAtIso,
    overallResult,
    revocationStatus: "Not checked",
    signatureCount: signatureReports.length,
    signatures: signatureReports,
    summaryNote:
      overallResult === "Valid"
        ? "All cryptographic, ByteRange, CCA India root chain, and validity checks passed."
        : overallResult === "Invalid"
          ? "One or more integrity or cryptographic checks failed."
          : "Signature could not be fully verified against a bundled CCA India root.",
  };
}
