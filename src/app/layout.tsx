import type { Metadata } from "next";
import { Bricolage_Grotesque, Inter } from "next/font/google";
import { MotionProvider } from "@/components/MotionProvider";
import "./globals.css";

const bricolage = Bricolage_Grotesque({
  variable: "--font-bricolage",
  subsets: ["latin"],
  weight: ["600", "700", "800"],
  display: "swap",
});

const inter = Inter({
  variable: "--font-inter",
  subsets: ["latin"],
  weight: ["400", "500", "600"],
  display: "swap",
});

export const metadata: Metadata = {
  title: "ToolNest — Free Image, PDF, Excel & Print Tools in Your Browser",
  description:
    "Convert, compress, resize, edit PDFs, make 300 DPI print sheets, and extract Excel tables right in your browser. No login, no uploads, 100% private.",
};

export default function RootLayout({ children }: LayoutProps<"/">) {
  return (
    <html
      lang="en"
      className={`${bricolage.variable} ${inter.variable} h-full antialiased`}
    >
      <body className="min-h-full flex flex-col bg-[#FCFCFC] text-[#2A2A2A] selection:bg-[#39DA68]/30 selection:text-[#2A2A2A]">
        <MotionProvider>{children}</MotionProvider>
      </body>
    </html>
  );
}
