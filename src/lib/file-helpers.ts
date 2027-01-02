export function formatBytes(bytes: number): string {
  if (bytes < 1024) return `${bytes} B`;
  if (bytes < 1024 * 1024) return `${(bytes / 1024).toFixed(1)} KB`;
  return `${(bytes / (1024 * 1024)).toFixed(2)} MB`;
}

export function isFileSupported(file: File, accept: string): boolean {
  const rules = accept.split(",").map((r) => r.trim().toLowerCase());
  const fileName = file.name.toLowerCase();
  const mime = file.type.toLowerCase();

  return rules.some((rule) => {
    if (rule.startsWith(".")) return fileName.endsWith(rule);
    if (rule.endsWith("/*")) {
      const prefix = rule.slice(0, -1);
      return mime.startsWith(prefix);
    }
    return mime === rule;
  });
}

export function downloadBlob(blob: Blob, filename: string): void {
  const url = URL.createObjectURL(blob);
  const a = document.createElement("a");
  a.href = url;
  a.download = filename;
  document.body.appendChild(a);
  a.click();
  a.remove();
  setTimeout(() => URL.revokeObjectURL(url), 1000);
}

export function stripExtension(filename: string): string {
  const idx = filename.lastIndexOf(".");
  return idx > 0 ? filename.slice(0, idx) : filename;
}

export async function fileToDrawableImage(file: File): Promise<{
  image: HTMLImageElement;
  width: number;
  height: number;
  revoke: () => void;
}> {
  let targetBlob: Blob = file;
  const lower = file.name.toLowerCase();
  if (
    lower.endsWith(".heic") ||
    lower.endsWith(".heif") ||
    file.type === "image/heic" ||
    file.type === "image/heif"
  ) {
    const heic2any = (await import("heic2any")).default;
    const converted = await heic2any({
      blob: file,
      toType: "image/png",
      quality: 0.95,
    });
    targetBlob = Array.isArray(converted) ? converted[0] : converted;
  }

  const url = URL.createObjectURL(targetBlob);
  const img = new Image();
  try {
    await new Promise<void>((resolve, reject) => {
      img.onload = () => resolve();
      img.onerror = () => reject(new Error(`Could not decode image "${file.name}".`));
      img.src = url;
    });
    return {
      image: img,
      width: img.naturalWidth,
      height: img.naturalHeight,
      revoke: () => URL.revokeObjectURL(url),
    };
  } catch {
    URL.revokeObjectURL(url);
    // Fallback via FileReader Data URL
    const dataUrl = await new Promise<string>((resolve, reject) => {
      const fr = new FileReader();
      fr.onload = () => resolve(String(fr.result));
      fr.onerror = () => reject(new Error(`Could not decode image "${file.name}".`));
      fr.readAsDataURL(targetBlob);
    });
    const fallbackImg = new Image();
    await new Promise<void>((resolve, reject) => {
      fallbackImg.onload = () => resolve();
      fallbackImg.onerror = () =>
        reject(new Error(`Could not decode image "${file.name}".`));
      fallbackImg.src = dataUrl;
    });
    return {
      image: fallbackImg,
      width: fallbackImg.naturalWidth,
      height: fallbackImg.naturalHeight,
      revoke: () => {},
    };
  }
}

export async function canvasToBmpBlob(canvas: HTMLCanvasElement): Promise<Blob> {
  const ctx = canvas.getContext("2d");
  if (!ctx) throw new Error("Canvas 2D context unavailable.");
  const { width, height } = canvas;
  const imgData = ctx.getImageData(0, 0, width, height).data;

  const rowStride = Math.floor((24 * width + 31) / 32) * 4;
  const pixelArraySize = rowStride * height;
  const fileSize = 54 + pixelArraySize;
  const buffer = new ArrayBuffer(fileSize);
  const view = new DataView(buffer);

  // BITMAPFILEHEADER
  view.setUint16(0, 0x424d, false); // 'BM'
  view.setUint32(2, fileSize, true);
  view.setUint32(10, 54, true);

  // BITMAPINFOHEADER
  view.setUint32(14, 40, true);
  view.setInt32(18, width, true);
  view.setInt32(22, height, true);
  view.setUint16(26, 1, true);
  view.setUint16(28, 24, true);
  view.setUint32(34, pixelArraySize, true);

  const bytes = new Uint8Array(buffer);
  for (let y = 0; y < height; y++) {
    const srcY = height - 1 - y;
    const rowOffset = 54 + y * rowStride;
    for (let x = 0; x < width; x++) {
      const srcIdx = (srcY * width + x) * 4;
      const dstIdx = rowOffset + x * 3;
      bytes[dstIdx] = imgData[srcIdx + 2]; // B
      bytes[dstIdx + 1] = imgData[srcIdx + 1]; // G
      bytes[dstIdx + 2] = imgData[srcIdx]; // R
    }
  }

  return new Blob([buffer], { type: "image/bmp" });
}

export async function canvasToIcoBlob(source: HTMLCanvasElement): Promise<Blob> {
  const size = Math.min(256, Math.max(source.width, source.height));
  const icoCanvas = document.createElement("canvas");
  icoCanvas.width = size;
  icoCanvas.height = size;
  const ctx = icoCanvas.getContext("2d");
  if (!ctx) throw new Error("Canvas 2D context unavailable.");

  const scale = Math.min(size / source.width, size / source.height);
  const w = source.width * scale;
  const h = source.height * scale;
  ctx.drawImage(source, (size - w) / 2, (size - h) / 2, w, h);

  const pngBlob = await new Promise<Blob>((resolve, reject) => {
    icoCanvas.toBlob(
      (b) => (b ? resolve(b) : reject(new Error("Failed to encode ICO PNG."))),
      "image/png"
    );
  });
  const pngBytes = new Uint8Array(await pngBlob.arrayBuffer());

  const headerSize = 6 + 16;
  const buffer = new ArrayBuffer(headerSize + pngBytes.length);
  const view = new DataView(buffer);
  view.setUint16(0, 0, true); // reserved
  view.setUint16(2, 1, true); // ICO type
  view.setUint16(4, 1, true); // 1 image

  view.setUint8(6, size === 256 ? 0 : size);
  view.setUint8(7, size === 256 ? 0 : size);
  view.setUint8(8, 0);
  view.setUint8(9, 0);
  view.setUint16(10, 1, true);
  view.setUint16(12, 32, true);
  view.setUint32(14, pngBytes.length, true);
  view.setUint32(18, headerSize, true);

  new Uint8Array(buffer, headerSize).set(pngBytes);
  return new Blob([buffer], { type: "image/x-icon" });
}

export async function loadPdfJs() {
  const pdfjs = await import("pdfjs-dist");
  pdfjs.GlobalWorkerOptions.workerSrc = "/pdf.worker.min.mjs";
  return pdfjs;
}

export function getPdfDocumentOptions(data: ArrayBuffer | Uint8Array) {
  return {
    data,
    cMapUrl: "/pdfjs/cmaps/",
    cMapPacked: true,
    standardFontDataUrl: "/pdfjs/standard_fonts/",
    wasmUrl: "/pdfjs/wasm/",
    iccUrl: "/pdfjs/iccs/",
  };
}

/**
 * Adaptive local-paper background removal for scanned or phone-camera signatures.
 * Estimates local paper brightness across a 16x16 grid so shaded/gray paper
 * becomes 100% transparent while preserving crisp pen ink.
 */
export function removeSignaturePaperBackground(
  ctx: CanvasRenderingContext2D,
  width: number,
  height: number,
  sensitivity = 65
) {
  const imgData = ctx.getImageData(0, 0, width, height);
  const d = imgData.data;

  const grid = 16;
  const cellW = Math.max(1, Math.ceil(width / grid));
  const cellH = Math.max(1, Math.ceil(height / grid));
  const paperMap = new Float32Array(grid * grid);

  for (let gy = 0; gy < grid; gy++) {
    for (let gx = 0; gx < grid; gx++) {
      const x0 = gx * cellW;
      const y0 = gy * cellH;
      const x1 = Math.min(width, x0 + cellW);
      const y1 = Math.min(height, y0 + cellH);
      const lums: number[] = [];
      const stepX = Math.max(1, Math.floor((x1 - x0) / 8));
      const stepY = Math.max(1, Math.floor((y1 - y0) / 8));
      for (let y = y0; y < y1; y += stepY) {
        for (let x = x0; x < x1; x += stepX) {
          const idx = (y * width + x) * 4;
          lums.push(0.299 * d[idx] + 0.587 * d[idx + 1] + 0.114 * d[idx + 2]);
        }
      }
      lums.sort((a, b) => a - b);
      paperMap[gy * grid + gx] =
        lums.length > 0 ? lums[Math.floor(lums.length * 0.82)] : 240;
    }
  }

  // Smooth local paper map with 3x3 average
  const smoothMap = new Float32Array(grid * grid);
  for (let gy = 0; gy < grid; gy++) {
    for (let gx = 0; gx < grid; gx++) {
      let sum = 0;
      let cnt = 0;
      for (let dy = -1; dy <= 1; dy++) {
        for (let dx = -1; dx <= 1; dx++) {
          const ny = gy + dy;
          const nx = gx + dx;
          if (ny >= 0 && ny < grid && nx >= 0 && nx < grid) {
            sum += paperMap[ny * grid + nx];
            cnt++;
          }
        }
      }
      smoothMap[gy * grid + gx] = sum / Math.max(1, cnt);
    }
  }

  // Higher sensitivity -> smaller cutoff -> removes more background
  const cutoff = Math.max(10, 62 - sensitivity * 0.52);
  const feather = 16;

  for (let y = 0; y < height; y++) {
    const gy = Math.min(grid - 1, Math.floor(y / cellH));
    for (let x = 0; x < width; x++) {
      const gx = Math.min(grid - 1, Math.floor(x / cellW));
      const localPaper = smoothMap[gy * grid + gx];
      const idx = (y * width + x) * 4;
      const r = d[idx];
      const g = d[idx + 1];
      const b = d[idx + 2];
      const lum = 0.299 * r + 0.587 * g + 0.114 * b;
      const diff = localPaper - lum;

      if (diff <= cutoff) {
        d[idx + 3] = 0;
      } else if (diff < cutoff + feather) {
        const t = (diff - cutoff) / feather;
        d[idx + 3] = Math.round(d[idx + 3] * t);
      }
    }
  }

  ctx.putImageData(imgData, 0, 0);
}

/**
 * Encodes a canvas first frame into a valid single-frame GIF89a Blob
 * using a 6x6x6 RGB color cube (216 colors) and uncompressed LZW blocks.
 */
export async function canvasToGifBlob(canvas: HTMLCanvasElement): Promise<Blob> {
  const width = Math.min(canvas.width, 2000);
  const height = Math.min(canvas.height, 2000);
  const tmp = document.createElement("canvas");
  tmp.width = width;
  tmp.height = height;
  const ctx = tmp.getContext("2d");
  if (!ctx) throw new Error("Canvas 2D context unavailable.");
  ctx.fillStyle = "#FFFFFF";
  ctx.fillRect(0, 0, width, height);
  ctx.drawImage(canvas, 0, 0, width, height);
  const rgba = ctx.getImageData(0, 0, width, height).data;

  const out: number[] = [];
  const pushStr = (s: string) => {
    for (let i = 0; i < s.length; i++) out.push(s.charCodeAt(i));
  };
  const pushU16 = (v: number) => {
    out.push(v & 0xff, (v >> 8) & 0xff);
  };

  pushStr("GIF89a");
  pushU16(width);
  pushU16(height);
  out.push(0xf7, 0x00, 0x00); // Global Color Table, 256 entries

  // 216 web-safe colors + 40 padding entries
  for (let r = 0; r < 6; r++) {
    for (let g = 0; g < 6; g++) {
      for (let b = 0; b < 6; b++) {
        out.push(r * 51, g * 51, b * 51);
      }
    }
  }
  for (let i = 216; i < 256; i++) out.push(0, 0, 0);

  // Image Descriptor
  out.push(0x2c);
  pushU16(0);
  pushU16(0);
  pushU16(width);
  pushU16(height);
  out.push(0x00);

  // Uncompressed LZW (minCodeSize = 8 -> clearCode = 256, EOI = 257)
  out.push(8);
  const lzwBytes: number[] = [];
  let bitBuf = 0;
  let bitCount = 0;
  const writeCode = (code: number) => {
    bitBuf |= code << bitCount;
    bitCount += 9;
    while (bitCount >= 8) {
      lzwBytes.push(bitBuf & 0xff);
      bitBuf >>= 8;
      bitCount -= 8;
    }
  };

  writeCode(256); // Clear
  const totalPixels = width * height;
  for (let i = 0; i < totalPixels; i++) {
    const r = Math.round((rgba[i * 4] / 255) * 5);
    const g = Math.round((rgba[i * 4 + 1] / 255) * 5);
    const b = Math.round((rgba[i * 4 + 2] / 255) * 5);
    writeCode(r * 36 + g * 6 + b);
    if (i > 0 && i % 120 === 0) writeCode(256);
  }
  writeCode(257); // EOI
  if (bitCount > 0) lzwBytes.push(bitBuf & 0xff);

  for (let i = 0; i < lzwBytes.length; i += 255) {
    const chunk = lzwBytes.slice(i, i + 255);
    out.push(chunk.length, ...chunk);
  }
  out.push(0x00); // Block terminator
  out.push(0x3b); // Trailer

  return new Blob([new Uint8Array(out)], { type: "image/gif" });
}
