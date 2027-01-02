"use client";

import type { ToolItem } from "@/lib/tools";
import { ImageConverterTool } from "./ImageConverterTool";
import { ImageCompressorTool } from "./ImageCompressorTool";
import { BackgroundRemoverTool } from "./BackgroundRemoverTool";
import { PrintSizeMakerTool } from "./PrintSizeMakerTool";
import { GovIdScanTool } from "./GovIdScanTool";
import { PdfMergeSplitTool } from "./PdfMergeSplitTool";
import { PdfImageConvertTool } from "./PdfImageConvertTool";
import { PdfEditorTool } from "./PdfEditorTool";
import { PanFormEditorTool } from "./PanFormEditorTool";
import { PdfProtectUnlockTool } from "./PdfProtectUnlockTool";
import { DocVerificationTickTool } from "./DocVerificationTickTool";
import { PdfToXlsxTool } from "./PdfToXlsxTool";
import { OcrTextExtractorTool } from "./OcrTextExtractorTool";
import { DataConverterTool } from "./DataConverterTool";
import { TextUtilityTool } from "./TextUtilityTool";
import { DevUtilityTool } from "./DevUtilityTool";
import { ExtraImageTools } from "./ExtraImageTools";
import { ExtraPdfTools } from "./ExtraPdfTools";
import { ExtraDataAndPrintTools } from "./ExtraDataAndPrintTools";
import { MoreTextAndDevTools } from "./MoreTextAndDevTools";
import { ToolPageTemplate } from "@/components/ToolPageTemplate";

const MORE_CUSTOM_SLUGS = new Set([
  "wifi-qr-generator",
  "vcard-qr-generator",
  "pdf-metadata-viewer",
  "line-sorter",
  "reverse-text",
  "remove-extra-spaces",
  "text-to-binary",
  "text-to-morse",
  "extract-emails-urls",
  "fancy-unicode-text",
  "number-list-formatter",
  "html-entity-encoder",
  "css-minifier",
  "sql-formatter",
  "cron-parser",
  "chmod-calculator",
  "unit-converter",
  "percentage-calculator",
  "bmi-age-calculator",
]);

export function ToolRenderer({ tool }: { tool: ToolItem }) {
  if (MORE_CUSTOM_SLUGS.has(tool.slug)) {
    return <MoreTextAndDevTools tool={tool} />;
  }

  switch (tool.slug) {
    case "image-converter":
    case "jpg-to-png":
    case "png-to-jpg":
    case "webp-to-jpg":
    case "webp-to-png":
    case "jpg-to-webp":
    case "favicon-generator":
      return <ImageConverterTool tool={tool} />;
    case "image-compressor":
    case "image-resizer":
    case "image-cropper":
    case "image-rotator":
    case "image-grid-slicer":
      return <ImageCompressorTool tool={tool} />;
    case "background-remover":
      return <BackgroundRemoverTool tool={tool} />;
    case "print-size-maker":
    case "passport-photo-maker":
      return <PrintSizeMakerTool tool={tool} />;
    case "gov-id-scan-maker":
    case "id-card-front-back":
    case "aadhaar-pan-print":
      return <GovIdScanTool tool={tool} />;
    case "pdf-merge-split":
    case "merge-pdf":
    case "split-pdf":
    case "pdf-reverse-pages":
      return <PdfMergeSplitTool tool={tool} />;
    case "pdf-image-convert":
    case "pdf-to-jpg":
    case "jpg-to-pdf":
      return <PdfImageConvertTool tool={tool} />;
    case "pdf-editor":
      return <PdfEditorTool tool={tool} />;
    case "pan-form-editor":
      return <PanFormEditorTool tool={tool} />;
    case "pdf-protect-unlock":
    case "protect-pdf":
    case "unlock-pdf":
      return <PdfProtectUnlockTool tool={tool} />;
    case "doc-verification-tick":
      return <DocVerificationTickTool tool={tool} />;
    case "pdf-to-xlsx":
      return <PdfToXlsxTool tool={tool} />;
    case "ocr-text-extractor":
    case "image-to-text-ocr":
      return <OcrTextExtractorTool tool={tool} />;
    case "data-converter":
    case "csv-to-xlsx":
    case "xlsx-to-csv":
    case "json-to-csv":
    case "csv-to-json":
    case "json-to-yaml":
      return <DataConverterTool tool={tool} />;
    default:
      if (tool.category === "text") return <TextUtilityTool tool={tool} />;
      if (tool.category === "dev") return <DevUtilityTool tool={tool} />;
      if (tool.category === "image") return <ExtraImageTools tool={tool} />;
      if (tool.category === "pdf") return <ExtraPdfTools tool={tool} />;
      if (tool.category === "print" || tool.category === "excel") {
        return <ExtraDataAndPrintTools tool={tool} />;
      }
      return <ToolPageTemplate tool={tool} />;
  }
}
