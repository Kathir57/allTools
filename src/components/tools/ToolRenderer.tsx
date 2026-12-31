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
import { ToolPageTemplate } from "@/components/ToolPageTemplate";

export function ToolRenderer({ tool }: { tool: ToolItem }) {
  switch (tool.slug) {
    case "image-converter":
      return <ImageConverterTool tool={tool} />;
    case "image-compressor":
      return <ImageCompressorTool tool={tool} />;
    case "background-remover":
      return <BackgroundRemoverTool tool={tool} />;
    case "print-size-maker":
      return <PrintSizeMakerTool tool={tool} />;
    case "gov-id-scan-maker":
      return <GovIdScanTool tool={tool} />;
    case "pdf-merge-split":
      return <PdfMergeSplitTool tool={tool} />;
    case "pdf-image-convert":
      return <PdfImageConvertTool tool={tool} />;
    case "pdf-editor":
      return <PdfEditorTool tool={tool} />;
    case "pdf-protect-unlock":
      return <PdfProtectUnlockTool tool={tool} />;
    case "doc-verification-tick":
      return <DocVerificationTickTool tool={tool} />;
    case "pdf-to-xlsx":
      return <PdfToXlsxTool tool={tool} />;
    case "ocr-text-extractor":
      return <OcrTextExtractorTool tool={tool} />;
    case "data-converter":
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
