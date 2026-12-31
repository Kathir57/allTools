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

const THEME_INIT_SCRIPT = `(function(){try{var t=localStorage.getItem('toolnest-theme');if(t==='cream'){document.documentElement.removeAttribute('data-theme');}else{document.documentElement.setAttribute('data-theme','midnight');}}catch(e){}})();`;

export default function RootLayout({ children }: LayoutProps<"/">) {
  return (
    <html
      lang="en"
      data-theme="midnight"
      suppressHydrationWarning
      className={`${bricolage.variable} ${inter.variable} h-full antialiased`}
    >
      <head>
        <script dangerouslySetInnerHTML={{ __html: THEME_INIT_SCRIPT }} />
      </head>
      <body className="min-h-full flex flex-col bg-[var(--tn-bg)] text-[var(--tn-text)] selection:bg-[#39DA68]/30 selection:text-[var(--tn-heading)]">
        <MotionProvider>{children}</MotionProvider>
      </body>
    </html>
  );
}
