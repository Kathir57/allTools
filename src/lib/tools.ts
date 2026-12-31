export type ToolCategory = "image" | "pdf" | "excel" | "print" | "text" | "dev";

export interface ToolItem {
  slug: string;
  name: string;
  shortName: string;
  category: ToolCategory;
  description: string;
  accept: string;
  acceptLabel: string;
  maxSizeMB: number;
  tags: string[];
  popular?: boolean;
  status: "coming-soon" | "ready";
}

export const CATEGORY_META: Record<
  ToolCategory,
  {
    label: string;
    title: string;
    description: string;
    tags: string[];
  }
> = {
  image: {
    label: "Image",
    title: "Image Studio",
    description:
      "Convert JPG, PNG, WEBP, HEIC, SVG, BMP, GIF & ICO. Compress, slice, watermark, strip EXIF, or remove backgrounds locally.",
    tags: ["#Convert", "#Compress", "#BackgroundRemover"],
  },
  pdf: {
    label: "PDF",
    title: "PDF Workspace",
    description:
      "Edit PDF text & images directly, merge, split, rotate, watermark, number pages, grayscale, and password-protect PDFs offline.",
    tags: ["#EditPDF", "#Merge", "#Protect"],
  },
  print: {
    label: "Print & ID",
    title: "Print, ID & QR Studio",
    description:
      "Create 300 DPI passport & ID sheets, Gov portal KB-limited photos, QR codes, barcodes, invoices & certificates with direct printing.",
    tags: ["#300DPI", "#DirectPrint", "#QRCode"],
  },
  excel: {
    label: "Excel & Data",
    title: "Excel, OCR & Data",
    description:
      "Extract PDF tables to XLSX, run Tesseract OCR, merge spreadsheets, and convert CSV, XLSX, JSON, Markdown, SQL, XML & YAML.",
    tags: ["#PDFtoXLSX", "#OCR", "#DataConvert"],
  },
  text: {
    label: "Text",
    title: "Text & Writing Tools",
    description:
      "Count words, convert cases, compare diffs, clean duplicate lines, preview Markdown, and run regex find & replace.",
    tags: ["#WordCount", "#Diff", "#Markdown"],
  },
  dev: {
    label: "Developer",
    title: "Developer & Security Tools",
    description:
      "Format JSON, encode Base64/URL, decode JWTs, generate SHA hashes, UUIDs, secure passwords, test RegEx, and convert colors.",
    tags: ["#JSON", "#SHA256", "#JWT"],
  },
};

export const TOOLS: ToolItem[] = [
  // ================= IMAGE TOOLS (13) =================
  {
    slug: "image-converter",
    name: "Image Converter",
    shortName: "Convert Image",
    category: "image",
    description:
      "Convert between JPG, PNG, WEBP, BMP, GIF (first frame), ICO, and HEIC with resize, tone filters & batch ZIP.",
    accept: ".jpg,.jpeg,.png,.webp,.bmp,.gif,.ico,.heic,.heif,image/*",
    acceptLabel: "JPG, PNG, WEBP, HEIC, BMP, GIF, ICO",
    maxSizeMB: 50,
    tags: ["HEIC", "WEBP", "Batch ZIP"],
    popular: true,
    status: "ready",
  },
  {
    slug: "image-compressor",
    name: "Image Compress, Resize & Slice",
    shortName: "Compress & Slice",
    category: "image",
    description:
      "Compress by quality or target KB, resize by pixels or %, crop, rotate, flip, or slice into grids (2×2, 3×3) as ZIP.",
    accept: ".jpg,.jpeg,.png,.webp,.bmp,.heic,image/*",
    acceptLabel: "JPG, PNG, WEBP, BMP, HEIC",
    maxSizeMB: 50,
    tags: ["Target KB", "Grid Slice", "Batch ZIP"],
    popular: true,
    status: "ready",
  },
  {
    slug: "background-remover",
    name: "Background Remover",
    shortName: "Remove Background",
    category: "image",
    description:
      "Remove image backgrounds locally in your browser with AI, adjustable edge feathering, and transparent or solid fill.",
    accept: ".jpg,.jpeg,.png,.webp,image/*",
    acceptLabel: "JPG, PNG, WEBP",
    maxSizeMB: 25,
    tags: ["AI Local", "Feather", "Solid Fill"],
    popular: true,
    status: "ready",
  },
  {
    slug: "heic-to-jpg",
    name: "HEIC to JPG / PNG Converter",
    shortName: "HEIC to JPG",
    category: "image",
    description:
      "Convert Apple iPhone HEIC/HEIF photos into standard JPG or PNG files locally in batch.",
    accept: ".heic,.heif,image/heic,image/heif",
    acceptLabel: "HEIC, HEIF",
    maxSizeMB: 50,
    tags: ["iPhone", "HEIC", "Batch ZIP"],
    status: "ready",
  },
  {
    slug: "svg-to-png",
    name: "SVG to PNG / JPG / WEBP",
    shortName: "SVG Rasterizer",
    category: "image",
    description:
      "Render crisp vector SVG files into high-resolution PNG, JPG, or WEBP at 1x to 4x scale.",
    accept: ".svg,image/svg+xml",
    acceptLabel: "SVG",
    maxSizeMB: 20,
    tags: ["Vector", "4x Scale", "PNG"],
    status: "ready",
  },
  {
    slug: "image-to-base64",
    name: "Image ↔ Base64 Converter",
    shortName: "Image Base64",
    category: "image",
    description:
      "Convert any image to a Base64 Data URI string for HTML/CSS, or decode a Base64 string back to an image.",
    accept: ".jpg,.jpeg,.png,.webp,.svg,.gif,image/*",
    acceptLabel: "JPG, PNG, WEBP, SVG, GIF",
    maxSizeMB: 15,
    tags: ["Base64", "Data URI", "Decode"],
    status: "ready",
  },
  {
    slug: "image-watermark",
    name: "Image Watermark Maker",
    shortName: "Watermark Image",
    category: "image",
    description:
      "Stamp custom text watermarks across photos in batch with adjustable opacity, size, color, and position.",
    accept: ".jpg,.jpeg,.png,.webp,image/*",
    acceptLabel: "JPG, PNG, WEBP",
    maxSizeMB: 40,
    tags: ["Watermark", "Batch", "Copyright"],
    status: "ready",
  },
  {
    slug: "image-collage",
    name: "Photo Grid & Collage Maker",
    shortName: "Photo Collage",
    category: "image",
    description:
      "Combine multiple photos into a clean 2×1, 2×2, or 3×3 collage grid with custom spacing and background color.",
    accept: ".jpg,.jpeg,.png,.webp,image/*",
    acceptLabel: "JPG, PNG, WEBP",
    maxSizeMB: 40,
    tags: ["Collage", "2×2 Grid", "Export"],
    status: "ready",
  },
  {
    slug: "image-color-picker",
    name: "Image Color Palette Extractor",
    shortName: "Color Extractor",
    category: "image",
    description:
      "Extract dominant HEX/RGB color swatches from any uploaded photo and click any pixel to inspect its exact color.",
    accept: ".jpg,.jpeg,.png,.webp,image/*",
    acceptLabel: "JPG, PNG, WEBP",
    maxSizeMB: 25,
    tags: ["Palette", "HEX", "Eyedropper"],
    status: "ready",
  },
  {
    slug: "image-filters",
    name: "Photo Filters & Tone Adjuster",
    shortName: "Photo Filters",
    category: "image",
    description:
      "Adjust brightness, contrast, saturation, blur, grayscale, sepia, and invert with live preview.",
    accept: ".jpg,.jpeg,.png,.webp,image/*",
    acceptLabel: "JPG, PNG, WEBP",
    maxSizeMB: 40,
    tags: ["Filters", "Brightness", "Contrast"],
    status: "ready",
  },
  {
    slug: "image-blur-pixelate",
    name: "Image Blur & Pixelate Censor",
    shortName: "Blur / Pixelate",
    category: "image",
    description:
      "Quickly blur or pixelate an image or selected region to hide sensitive faces, plates, or details.",
    accept: ".jpg,.jpeg,.png,.webp,image/*",
    acceptLabel: "JPG, PNG, WEBP",
    maxSizeMB: 30,
    tags: ["Privacy", "Pixelate", "Blur"],
    status: "ready",
  },
  {
    slug: "image-metadata-strip",
    name: "EXIF & Metadata Remover",
    shortName: "Strip EXIF",
    category: "image",
    description:
      "Clean hidden camera GPS location, device model, and EXIF metadata from photos before sharing online.",
    accept: ".jpg,.jpeg,.png,.webp,image/*",
    acceptLabel: "JPG, PNG, WEBP",
    maxSizeMB: 40,
    tags: ["Privacy", "No GPS", "Clean"],
    status: "ready",
  },
  {
    slug: "favicon-generator",
    name: "Website Favicon Pack Generator",
    shortName: "Favicon Pack",
    category: "image",
    description:
      "Generate 16×16, 32×32, 48×48, 180×180 Apple Touch, 512×512 PNGs and favicon.ico in one ZIP.",
    accept: ".png,.jpg,.jpeg,.svg,.webp,image/*",
    acceptLabel: "PNG, JPG, SVG, WEBP",
    maxSizeMB: 20,
    tags: ["ICO", "180px", "ZIP Pack"],
    status: "ready",
  },

  // ================= PRINT, ID & QR TOOLS (6) =================
  {
    slug: "print-size-maker",
    name: "Print Size Maker",
    shortName: "Print Sheet",
    category: "print",
    description:
      "Build 300 DPI passport & ID photo sheets, 4x6, 5x7, A4, A3 or custom sizes in mm, cm or inches with direct printing.",
    accept: ".jpg,.jpeg,.png,.webp,.heic,image/*",
    acceptLabel: "JPG, PNG, WEBP, HEIC",
    maxSizeMB: 40,
    tags: ["300 DPI", "Direct Print", "Multi-Photo"],
    popular: true,
    status: "ready",
  },
  {
    slug: "gov-id-scan-maker",
    name: "Gov Upload & ID Front/Back Scan",
    shortName: "Gov & ID Card",
    category: "print",
    description:
      "Connect scanner folder or camera, place ID front & back on A4, or resize & auto-compress to exact Gov KB limits.",
    accept: ".jpg,.jpeg,.png,.webp,.heic,image/*",
    acceptLabel: "JPG, PNG, WEBP, HEIC, Scan",
    maxSizeMB: 40,
    tags: ["ID Front+Back", "Gov KB Limit", "Direct Print"],
    popular: true,
    status: "ready",
  },
  {
    slug: "qr-code-generator",
    name: "QR Code Generator (PNG / SVG)",
    shortName: "QR Generator",
    category: "print",
    description:
      "Create scannable QR codes for URLs, Wi-Fi, text, or phone numbers with custom colors, download PNG/SVG, or print.",
    accept: ".txt",
    acceptLabel: "No file required",
    maxSizeMB: 5,
    tags: ["QR", "SVG", "Print"],
    popular: true,
    status: "ready",
  },
  {
    slug: "barcode-generator",
    name: "Barcode Generator (Code 39 / 128)",
    shortName: "Barcode Maker",
    category: "print",
    description:
      "Generate crisp printable product & inventory barcodes with custom label text and download PNG or print.",
    accept: ".txt",
    acceptLabel: "No file required",
    maxSizeMB: 5,
    tags: ["Barcode", "Inventory", "PNG"],
    status: "ready",
  },
  {
    slug: "invoice-receipt-maker",
    name: "Quick Printable Invoice Maker",
    shortName: "Invoice Maker",
    category: "print",
    description:
      "Create clean itemized invoices with tax/discount totals, export as PDF, or print directly.",
    accept: ".txt",
    acceptLabel: "No file required",
    maxSizeMB: 5,
    tags: ["Invoice", "PDF", "Direct Print"],
    status: "ready",
  },
  {
    slug: "certificate-maker",
    name: "Printable Certificate Maker",
    shortName: "Certificate Maker",
    category: "print",
    description:
      "Design and export landscape A4 achievement or completion certificates as high-res PDF or print directly.",
    accept: ".txt",
    acceptLabel: "No file required",
    maxSizeMB: 5,
    tags: ["A4 Landscape", "PDF", "Print"],
    status: "ready",
  },

  // ================= PDF TOOLS (10) =================
  {
    slug: "pdf-merge-split",
    name: "Merge, Split & Reorder PDF",
    shortName: "Merge & Split PDF",
    category: "pdf",
    description:
      "Combine multiple PDFs, split ranges, reorder, rotate, delete or extract individual pages in seconds.",
    accept: ".pdf,application/pdf",
    acceptLabel: "PDF",
    maxSizeMB: 100,
    tags: ["Merge", "Split", "Reorder"],
    popular: true,
    status: "ready",
  },
  {
    slug: "pdf-image-convert",
    name: "Image ↔ PDF & Compress",
    shortName: "Image to PDF",
    category: "pdf",
    description:
      "Turn images into a single PDF, export PDF pages as crisp images, or compress large PDFs locally.",
    accept: ".pdf,.jpg,.jpeg,.png,.webp,application/pdf,image/*",
    acceptLabel: "PDF, JPG, PNG, WEBP",
    maxSizeMB: 100,
    tags: ["Image to PDF", "PDF to Image", "Compress"],
    status: "ready",
  },
  {
    slug: "pdf-editor",
    name: "PDF Editor & Form Filler",
    shortName: "Edit PDF",
    category: "pdf",
    description:
      "Edit existing PDF text in its matched font/style, replace images, draw, highlight, sign, and fill forms in full screen.",
    accept: ".pdf,application/pdf",
    acceptLabel: "PDF",
    maxSizeMB: 100,
    tags: ["Edit Text", "Replace Image", "Full Screen"],
    popular: true,
    status: "ready",
  },
  {
    slug: "pdf-protect-unlock",
    name: "PDF Protect & Unlock",
    shortName: "Protect / Unlock PDF",
    category: "pdf",
    description:
      "Encrypt a PDF with a password or unlock a protected PDF using your own password, completely offline.",
    accept: ".pdf,application/pdf",
    acceptLabel: "PDF",
    maxSizeMB: 100,
    tags: ["Encrypt", "Unlock", "Offline"],
    status: "ready",
  },
  {
    slug: "doc-verification-tick",
    name: "PDF Signature Checker",
    shortName: "Signature Checker",
    category: "pdf",
    description:
      "Cryptographically verify PDF signatures (ByteRange, digest, CMS signature, CCA India root chain, signing time) and export a separate verification report PDF.",
    accept: ".pdf,application/pdf",
    acceptLabel: "PDF",
    maxSizeMB: 100,
    tags: ["pkijs", "CCA India", "Report PDF"],
    popular: true,
    status: "ready",
  },
  {
    slug: "pdf-rotate",
    name: "Rotate PDF Pages",
    shortName: "Rotate PDF",
    category: "pdf",
    description:
      "Rotate all pages or specific page numbers in a PDF by 90°, 180°, or 270° cleanly.",
    accept: ".pdf,application/pdf",
    acceptLabel: "PDF",
    maxSizeMB: 100,
    tags: ["90°/180°", "All Pages", "Offline"],
    status: "ready",
  },
  {
    slug: "pdf-extract-text",
    name: "Extract Text from PDF",
    shortName: "PDF to Text",
    category: "pdf",
    description:
      "Pull all selectable text out of any multi-page PDF to copy or download as a clean .txt file.",
    accept: ".pdf,application/pdf",
    acceptLabel: "PDF",
    maxSizeMB: 100,
    tags: ["TXT", "Copy", "Fast"],
    status: "ready",
  },
  {
    slug: "pdf-page-numbers",
    name: "Add Page Numbers to PDF",
    shortName: "Page Numbers",
    category: "pdf",
    description:
      "Stamp formatted page numbers (e.g. Page 1 of 10) at the bottom or top of every PDF page.",
    accept: ".pdf,application/pdf",
    acceptLabel: "PDF",
    maxSizeMB: 100,
    tags: ["Footer", "Header", "Numbering"],
    status: "ready",
  },
  {
    slug: "pdf-watermark",
    name: "PDF Watermark Stamper",
    shortName: "PDF Watermark",
    category: "pdf",
    description:
      "Add custom diagonal or centered text watermarks with adjustable opacity across all PDF pages.",
    accept: ".pdf,application/pdf",
    acceptLabel: "PDF",
    maxSizeMB: 100,
    tags: ["Confidential", "Opacity", "All Pages"],
    status: "ready",
  },
  {
    slug: "pdf-metadata-editor",
    name: "PDF Metadata Viewer & Editor",
    shortName: "PDF Metadata",
    category: "pdf",
    description:
      "Inspect and update a PDF's Title, Author, Subject, and Keywords properties locally.",
    accept: ".pdf,application/pdf",
    acceptLabel: "PDF",
    maxSizeMB: 100,
    tags: ["Title", "Author", "Clean"],
    status: "ready",
  },
  {
    slug: "pdf-grayscale",
    name: "Convert PDF to Black & White",
    shortName: "Grayscale PDF",
    category: "pdf",
    description:
      "Convert color PDFs into crisp black-and-white / grayscale PDFs for ink-saving printing.",
    accept: ".pdf,application/pdf",
    acceptLabel: "PDF",
    maxSizeMB: 80,
    tags: ["B&W", "Print Ready", "Ink Saver"],
    status: "ready",
  },

  // ================= EXCEL & DATA TOOLS (9) =================
  {
    slug: "pdf-to-xlsx",
    name: "PDF Tables to XLSX",
    shortName: "PDF to Excel",
    category: "excel",
    description:
      "Detect tables inside PDFs, preview and correct cells inline, and export clean XLSX spreadsheets.",
    accept: ".pdf,application/pdf",
    acceptLabel: "PDF",
    maxSizeMB: 80,
    tags: ["SheetJS", "Editable Preview", "XLSX"],
    popular: true,
    status: "ready",
  },
  {
    slug: "ocr-text-extractor",
    name: "OCR for Scans & Images",
    shortName: "OCR Scanner",
    category: "excel",
    description:
      "Extract selectable text from scanned PDF pages and photos using in-browser Tesseract OCR.",
    accept: ".pdf,.jpg,.jpeg,.png,.webp,.bmp,application/pdf,image/*",
    acceptLabel: "PDF, JPG, PNG, WEBP, BMP",
    maxSizeMB: 50,
    tags: ["Tesseract.js", "Scanned PDF", "Copy Text"],
    status: "ready",
  },
  {
    slug: "data-converter",
    name: "CSV, XLSX & JSON Converter",
    shortName: "CSV / XLSX / JSON",
    category: "excel",
    description:
      "Convert seamlessly between CSV, Excel (XLSX), and JSON with instant table preview.",
    accept: ".csv,.xlsx,.xls,.json,text/csv,application/json",
    acceptLabel: "CSV, XLSX, XLS, JSON",
    maxSizeMB: 50,
    tags: ["CSV", "XLSX", "JSON"],
    status: "ready",
  },
  {
    slug: "excel-merge",
    name: "Merge Multiple Excel / CSV Files",
    shortName: "Merge Excel/CSV",
    category: "excel",
    description:
      "Combine multiple CSV or XLSX spreadsheets into a single multi-sheet or stacked XLSX workbook.",
    accept: ".csv,.xlsx,.xls,text/csv",
    acceptLabel: "CSV, XLSX, XLS",
    maxSizeMB: 50,
    tags: ["Merge Sheets", "XLSX", "Batch"],
    status: "ready",
  },
  {
    slug: "markdown-table-converter",
    name: "Markdown Table ↔ CSV / HTML",
    shortName: "Markdown Table",
    category: "excel",
    description:
      "Convert CSV or pasted spreadsheet data into clean Markdown tables or HTML tables instantly.",
    accept: ".csv,.md,.txt",
    acceptLabel: "CSV, Markdown, Text",
    maxSizeMB: 10,
    tags: ["Markdown", "HTML", "CSV"],
    status: "ready",
  },
  {
    slug: "json-to-typescript",
    name: "JSON to TypeScript Interfaces",
    shortName: "JSON → TS",
    category: "excel",
    description:
      "Paste or upload JSON to generate clean, typed TypeScript interfaces automatically.",
    accept: ".json,.txt",
    acceptLabel: "JSON, Text",
    maxSizeMB: 10,
    tags: ["TypeScript", "Types", "JSON"],
    status: "ready",
  },
  {
    slug: "sql-insert-generator",
    name: "CSV / JSON to SQL INSERT",
    shortName: "Data → SQL",
    category: "excel",
    description:
      "Generate ready-to-run SQL INSERT INTO statements from CSV or JSON data.",
    accept: ".csv,.json,.txt",
    acceptLabel: "CSV, JSON",
    maxSizeMB: 15,
    tags: ["SQL", "INSERT", "Database"],
    status: "ready",
  },
  {
    slug: "xml-to-json",
    name: "XML ↔ JSON Converter",
    shortName: "XML ↔ JSON",
    category: "excel",
    description:
      "Convert XML documents to structured JSON or convert JSON back to formatted XML in browser.",
    accept: ".xml,.json,.txt",
    acceptLabel: "XML, JSON",
    maxSizeMB: 15,
    tags: ["XML", "JSON", "Parse"],
    status: "ready",
  },
  {
    slug: "yaml-json-converter",
    name: "YAML ↔ JSON Converter",
    shortName: "YAML ↔ JSON",
    category: "excel",
    description:
      "Convert configuration objects between YAML and formatted JSON cleanly.",
    accept: ".yaml,.yml,.json,.txt",
    acceptLabel: "YAML, JSON",
    maxSizeMB: 10,
    tags: ["YAML", "JSON", "Config"],
    status: "ready",
  },

  // ================= TEXT & WRITING TOOLS (8) =================
  {
    slug: "word-counter",
    name: "Word, Character & Reading Counter",
    shortName: "Word Counter",
    category: "text",
    description:
      "Count words, characters (with/without spaces), sentences, paragraphs, and estimated reading time.",
    accept: ".txt,.md",
    acceptLabel: "Text or Paste",
    maxSizeMB: 10,
    tags: ["Words", "Characters", "Reading Time"],
    status: "ready",
  },
  {
    slug: "case-converter",
    name: "Text Case Converter",
    shortName: "Case Converter",
    category: "text",
    description:
      "Convert text between UPPERCASE, lowercase, Title Case, Sentence case, camelCase, snake_case & kebab-case.",
    accept: ".txt,.md",
    acceptLabel: "Text or Paste",
    maxSizeMB: 10,
    tags: ["UPPER", "Title Case", "camelCase"],
    status: "ready",
  },
  {
    slug: "text-diff-checker",
    name: "Text & Code Diff Checker",
    shortName: "Diff Checker",
    category: "text",
    description:
      "Compare two text blocks line-by-line to highlight additions, removals, and unchanged lines.",
    accept: ".txt,.md",
    acceptLabel: "Text or Paste",
    maxSizeMB: 10,
    tags: ["Compare", "Diff", "Line-by-Line"],
    status: "ready",
  },
  {
    slug: "duplicate-line-remover",
    name: "Remove Duplicate Lines & Sort",
    shortName: "Dedupe & Sort",
    category: "text",
    description:
      "Remove duplicate lines, strip empty lines, trim whitespace, and sort lists A–Z or Z–A.",
    accept: ".txt,.csv",
    acceptLabel: "Text or Paste",
    maxSizeMB: 10,
    tags: ["Dedupe", "Sort A-Z", "Clean"],
    status: "ready",
  },
  {
    slug: "markdown-previewer",
    name: "Markdown Editor & HTML Export",
    shortName: "Markdown Preview",
    category: "text",
    description:
      "Write Markdown with live formatted preview and copy or download clean HTML.",
    accept: ".md,.txt",
    acceptLabel: "Markdown or Paste",
    maxSizeMB: 10,
    tags: ["Markdown", "HTML", "Preview"],
    status: "ready",
  },
  {
    slug: "lorem-ipsum-generator",
    name: "Lorem Ipsum Generator",
    shortName: "Lorem Ipsum",
    category: "text",
    description:
      "Generate clean placeholder paragraphs, sentences, or word lists for UI mockups and layouts.",
    accept: ".txt",
    acceptLabel: "No file required",
    maxSizeMB: 5,
    tags: ["Placeholder", "Copy", "Design"],
    status: "ready",
  },
  {
    slug: "find-replace-text",
    name: "Bulk Find & Replace (RegEx)",
    shortName: "Find & Replace",
    category: "text",
    description:
      "Search and replace across large text blocks with case-sensitive or Regular Expression matching.",
    accept: ".txt,.csv,.md",
    acceptLabel: "Text or Paste",
    maxSizeMB: 10,
    tags: ["Find", "Replace", "RegEx"],
    status: "ready",
  },
  {
    slug: "slug-generator",
    name: "URL Slug & Permalink Generator",
    shortName: "Slug Generator",
    category: "text",
    description:
      "Turn article titles or product names into clean, SEO-friendly URL slugs.",
    accept: ".txt",
    acceptLabel: "Text or Paste",
    maxSizeMB: 5,
    tags: ["SEO", "URL Slug", "Clean"],
    status: "ready",
  },

  // ================= DEVELOPER & SECURITY TOOLS (10) =================
  {
    slug: "json-formatter",
    name: "JSON Formatter, Validator & Minifier",
    shortName: "JSON Formatter",
    category: "dev",
    description:
      "Pretty-print, validate syntax errors, sort keys, or minify JSON payloads locally.",
    accept: ".json,.txt",
    acceptLabel: "JSON or Paste",
    maxSizeMB: 15,
    tags: ["Pretty", "Validate", "Minify"],
    popular: true,
    status: "ready",
  },
  {
    slug: "base64-converter",
    name: "Base64 Text Encode & Decode",
    shortName: "Base64 Text",
    category: "dev",
    description:
      "Encode UTF-8 text to Base64 or decode Base64 strings back to readable text.",
    accept: ".txt",
    acceptLabel: "Text or Paste",
    maxSizeMB: 10,
    tags: ["Base64", "UTF-8", "Encode"],
    status: "ready",
  },
  {
    slug: "url-encoder-decoder",
    name: "URL Encoder & Decoder",
    shortName: "URL Encode",
    category: "dev",
    description:
      "Encode or decode URL query parameters and percent-encoded strings safely.",
    accept: ".txt",
    acceptLabel: "Text or Paste",
    maxSizeMB: 5,
    tags: ["URL", "Query String", "Decode"],
    status: "ready",
  },
  {
    slug: "jwt-decoder",
    name: "JWT Token Decoder & Inspector",
    shortName: "JWT Decoder",
    category: "dev",
    description:
      "Inspect JSON Web Token headers, payload claims, and expiration timestamps locally without sending tokens anywhere.",
    accept: ".txt",
    acceptLabel: "JWT String",
    maxSizeMB: 5,
    tags: ["JWT", "Auth", "Private"],
    status: "ready",
  },
  {
    slug: "hash-generator",
    name: "SHA-256 / SHA-512 Hash Generator",
    shortName: "Hash Generator",
    category: "dev",
    description:
      "Compute cryptographic SHA-1, SHA-256, SHA-384, and SHA-512 hashes for text or files using Web Crypto.",
    accept: "*",
    acceptLabel: "Text or Any File",
    maxSizeMB: 100,
    tags: ["SHA-256", "SHA-512", "Checksum"],
    status: "ready",
  },
  {
    slug: "uuid-generator",
    name: "Bulk UUID v4 Generator",
    shortName: "UUID Generator",
    category: "dev",
    description:
      "Generate 1 to 100 cryptographically random UUID v4 identifiers in one click.",
    accept: ".txt",
    acceptLabel: "No file required",
    maxSizeMB: 5,
    tags: ["UUID v4", "Bulk", "Crypto"],
    status: "ready",
  },
  {
    slug: "password-generator",
    name: "Secure Password Generator",
    shortName: "Password Gen",
    category: "dev",
    description:
      "Create strong random passwords using Web Crypto with custom length, symbols, and numbers.",
    accept: ".txt",
    acceptLabel: "No file required",
    maxSizeMB: 5,
    tags: ["Web Crypto", "Strong", "Offline"],
    status: "ready",
  },
  {
    slug: "regex-tester",
    name: "Live RegEx Tester",
    shortName: "RegEx Tester",
    category: "dev",
    description:
      "Test Regular Expressions with flags (g, i, m) and see every matched group highlighted live.",
    accept: ".txt",
    acceptLabel: "Text or Paste",
    maxSizeMB: 5,
    tags: ["RegEx", "Matches", "Flags"],
    status: "ready",
  },
  {
    slug: "color-converter",
    name: "HEX ↔ RGB ↔ HSL Color Converter",
    shortName: "Color Converter",
    category: "dev",
    description:
      "Convert colors between HEX, RGB, and HSL and check WCAG contrast ratios against white and dark text.",
    accept: ".txt",
    acceptLabel: "No file required",
    maxSizeMB: 5,
    tags: ["HEX", "RGB", "WCAG"],
    status: "ready",
  },
  {
    slug: "timestamp-converter",
    name: "Unix Timestamp ↔ Date Converter",
    shortName: "Timestamp",
    category: "dev",
    description:
      "Convert Unix epoch seconds/milliseconds to local & UTC ISO dates or convert any date to a timestamp.",
    accept: ".txt",
    acceptLabel: "No file required",
    maxSizeMB: 5,
    tags: ["Epoch", "ISO-8601", "UTC"],
    status: "ready",
  },
];

export function getToolBySlug(slug: string): ToolItem | undefined {
  return TOOLS.find((t) => t.slug === slug);
}
