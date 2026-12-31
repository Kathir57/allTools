"use client";

import Link from "next/link";
import { useRouter } from "next/navigation";
import { useEffect, useRef, useState } from "react";
import { animate, motion, useInView } from "framer-motion";
import {
  ArrowDown,
  ArrowLeft,
  ArrowRight,
  ArrowUpRight,
  Check,
  Code2,
  FileSpreadsheet,
  FileText,
  Image as ImageIcon,
  Layers,
  Printer,
  ShieldCheck,
  Sparkles,
  Type,
  Upload,
} from "lucide-react";
import { TOOLS, type ToolCategory } from "@/lib/tools";

const FADE_UP = {
  initial: { opacity: 0, y: 20 },
  whileInView: { opacity: 1, y: 0 },
  viewport: { once: true, amount: 0.2 },
  transition: { duration: 0.5, ease: [0.22, 1, 0.36, 1] as const },
};

function CountUpNumber({
  target,
  suffix = "",
}: {
  target: number;
  suffix?: string;
}) {
  const ref = useRef<HTMLSpanElement>(null);
  const inView = useInView(ref, { once: true, amount: 0.5 });
  const [display, setDisplay] = useState(0);

  useEffect(() => {
    if (!inView || target === 0) return;
    const controls = animate(0, target, {
      duration: 1.1,
      ease: [0.22, 1, 0.36, 1],
      onUpdate: (latest) => setDisplay(Math.round(latest)),
    });
    return () => controls.stop();
  }, [inView, target]);

  return (
    <span ref={ref}>
      {display}
      {suffix}
    </span>
  );
}

const TYPING_WORDS = ["Files,", "Images,", "PDFs,", "Sheets,", "Prints,"];

function TypingWord() {
  const [wordIdx, setWordIdx] = useState(0);
  const [charCount, setCharCount] = useState(TYPING_WORDS[0].length);
  const [deleting, setDeleting] = useState(false);

  useEffect(() => {
    const current = TYPING_WORDS[wordIdx];
    const delay = deleting
      ? 55
      : charCount === current.length
        ? 1500
        : 95;

    const timer = setTimeout(() => {
      if (!deleting && charCount < current.length) {
        setCharCount((c) => c + 1);
      } else if (!deleting && charCount === current.length) {
        setDeleting(true);
      } else if (deleting && charCount > 0) {
        setCharCount((c) => c - 1);
      } else {
        setDeleting(false);
        setWordIdx((i) => (i + 1) % TYPING_WORDS.length);
      }
    }, delay);

    return () => clearTimeout(timer);
  }, [charCount, deleting, wordIdx]);

  return (
    <span className="inline-flex items-center">
      <span>{TYPING_WORDS[wordIdx].slice(0, charCount)}</span>
      <motion.span
        aria-hidden="true"
        animate={{ opacity: [1, 0, 1] }}
        transition={{ duration: 0.85, repeat: Infinity, ease: "linear" }}
        className="ml-1 inline-block h-[0.85em] w-[4px] rounded-full bg-[#39DA68]"
      />
    </span>
  );
}

const SPRING_BOUNCE = {
  type: "spring" as const,
  stiffness: 360,
  damping: 18,
};

export function HeroSection() {
  return (
    <section className="relative overflow-hidden bg-gradient-to-b from-[#FCFCFC] via-[#FAF6EE] to-[#F6E4CC]/55 pt-14 pb-8 sm:pt-20">
      <div className="tn-midnight-horizon" aria-hidden="true" />
      <div className="relative z-10 mx-auto max-w-[1280px] px-5 sm:px-8">
        <motion.div
          initial={{ opacity: 0, y: 24, scale: 0.98 }}
          animate={{ opacity: 1, y: 0, scale: 1 }}
          transition={{ type: "spring", stiffness: 260, damping: 20 }}
          className="mx-auto max-w-5xl text-center"
        >
          <h1 className="font-display text-[48px] font-extrabold leading-[0.96] tracking-[-0.03em] text-[#2A2A2A] sm:text-[74px] lg:text-[96px]">
            <span className="tn-hero-line-1 inline-flex flex-wrap items-center justify-center gap-x-4 gap-y-3 sm:gap-x-6">
              <span>All Your</span>
              <motion.span
                aria-hidden="true"
                initial={{ scale: 0.8, rotate: -4 }}
                animate={{ scale: 1, rotate: 0 }}
                transition={{ type: "spring", stiffness: 320, damping: 14, delay: 0.1 }}
                whileHover={{ scale: 1.06, rotate: 2 }}
                className="relative inline-flex h-[52px] w-[112px] items-center justify-center overflow-hidden rounded-full border border-[#2A2A2A]/12 bg-gradient-to-br from-[#E6FAEC] via-[#FCFCFC] to-[#F6E4CC] sm:h-[74px] sm:w-[160px] lg:h-[88px] lg:w-[192px]"
              >
                <span className="flex items-center gap-2 sm:gap-3">
                  <motion.span
                    animate={{ y: [0, -4, 0] }}
                    transition={{ duration: 2.4, repeat: Infinity, ease: "easeInOut" }}
                    className="flex h-8 w-8 items-center justify-center rounded-full bg-[#39DA68] text-[#142619] sm:h-11 sm:w-11"
                  >
                    <ImageIcon className="h-4 w-4 sm:h-5 sm:w-5" />
                  </motion.span>
                  <motion.span
                    animate={{ y: [0, -4, 0] }}
                    transition={{ duration: 2.4, delay: 0.3, repeat: Infinity, ease: "easeInOut" }}
                    className="flex h-8 w-8 items-center justify-center rounded-full bg-[#2A2A2A] text-[#FCFCFC] sm:h-11 sm:w-11"
                  >
                    <FileText className="h-4 w-4 sm:h-5 sm:w-5" />
                  </motion.span>
                  <motion.span
                    animate={{ y: [0, -4, 0] }}
                    transition={{ duration: 2.4, delay: 0.6, repeat: Infinity, ease: "easeInOut" }}
                    className="flex h-8 w-8 items-center justify-center rounded-full border border-[#2A2A2A]/10 bg-[#F6E4CC] text-[#2A2A2A] sm:h-11 sm:w-11"
                  >
                    <FileSpreadsheet className="h-4 w-4 sm:h-5 sm:w-5" />
                  </motion.span>
                </span>
              </motion.span>
              <TypingWord />
            </span>
            <span className="tn-hero-line-2 mt-2 block">One Place</span>
          </h1>

          <p className="mx-auto mt-6 max-w-xl text-base leading-relaxed text-[#2A2A2A]/70 sm:text-lg">
            Free image, PDF, Excel, and 300 DPI print tools that run right in
            your browser. No login, no uploads, no limits.
          </p>

          <div className="mt-9 flex flex-wrap items-center justify-center gap-4 sm:gap-6">
            <motion.div
              whileHover={{ scale: 1.05, y: -2 }}
              whileTap={{ scale: 0.96 }}
              transition={SPRING_BOUNCE}
            >
              <Link
                href="/tools"
                className="inline-flex h-12 items-center justify-center rounded-full bg-[#39DA68] px-8 text-xs font-semibold uppercase tracking-[0.08em] text-[#142619] transition-colors hover:bg-[#2EC65A]"
              >
                Start Free
              </Link>
            </motion.div>
            <motion.div
              whileHover={{ x: 3 }}
              whileTap={{ scale: 0.97 }}
              transition={SPRING_BOUNCE}
            >
              <Link
                href="/tools"
                className="group inline-flex items-center gap-3 text-xs font-semibold uppercase tracking-[0.08em] text-[#2A2A2A]"
              >
                <span>Browse Tools</span>
                <span className="flex h-10 w-10 items-center justify-center rounded-full border border-[#2A2A2A]/15 bg-[#FCFCFC] transition-colors group-hover:border-[#39DA68] group-hover:bg-[#39DA68] group-hover:text-[#142619]">
                  <ArrowUpRight className="h-4 w-4" />
                </span>
              </Link>
            </motion.div>
          </div>
        </motion.div>

        <div className="mt-16 flex flex-wrap items-center justify-between gap-4 border-t border-[#2A2A2A]/10 pt-6 text-[11px] font-semibold uppercase tracking-[0.08em] text-[#2A2A2A]/75">
          <Link
            href="/#quick-action"
            className="inline-flex items-center gap-3 transition-colors hover:text-[#2A2A2A]"
          >
            <span className="flex h-9 w-9 items-center justify-center rounded-full border border-[#2A2A2A]/12 bg-[#FCFCFC]">
              <ShieldCheck className="h-4 w-4 text-[#1D5C30]" />
            </span>
            <span>0 Server Uploads</span>
          </Link>

          <div className="hidden items-center gap-6 text-[#2A2A2A]/55 md:flex">
            <span>JPG · PNG · WEBP · HEIC</span>
            <span>PDF · MERGE · PROTECT</span>
            <span>300 DPI PRINT</span>
            <span>XLSX · OCR · CSV</span>
          </div>

          <a
            href="#categories"
            className="inline-flex items-center gap-3 transition-colors hover:text-[#2A2A2A]"
          >
            <span>Scroll Down</span>
            <span className="flex h-9 w-9 items-center justify-center rounded-full border border-[#2A2A2A]/12 bg-[#FCFCFC]">
              <ArrowDown className="h-4 w-4" />
            </span>
          </a>
        </div>
      </div>
    </section>
  );
}

const CATEGORY_CARDS = [
  {
    title: "Image & Print Studio",
    description:
      "Convert JPG, PNG, WEBP, HEIC & ICO, compress or resize batches, remove backgrounds, and build 300 DPI passport or A4 print sheets.",
    footer: "4 Tools · Browser-Only",
    icon: ImageIcon,
    href: "/tools?category=image",
  },
  {
    title: "PDF Workspace",
    description:
      "Merge, split, reorder, rotate, annotate, add signatures or watermarks, fill forms, and password-protect PDFs offline.",
    footer: "#Merge  #EditPDF  #Protect",
    icon: FileText,
    href: "/tools?category=pdf",
  },
  {
    title: "Excel & OCR Data",
    description:
      "Extract tables from PDFs into editable XLSX spreadsheets, run Tesseract OCR on scans, and convert CSV, XLSX, and JSON.",
    footer: "#PDFtoXLSX  #OCR  #JSON",
    icon: FileSpreadsheet,
    href: "/tools?category=excel",
  },
];

export function CategoryCardsSection() {
  return (
    <section id="categories" className="bg-[#FCFCFC] py-20 sm:py-28">
      <div className="mx-auto max-w-[1280px] px-5 sm:px-8">
        <motion.div {...FADE_UP} className="mx-auto max-w-2xl text-center">
          <span className="inline-flex items-center rounded-full bg-[#E6FAEC] px-4 py-1.5 text-xs font-semibold text-[#1D5C30]">
            Tool Categories
          </span>
          <h2 className="font-display mt-5 text-3xl font-extrabold leading-[1.08] tracking-[-0.02em] text-[#2A2A2A] sm:text-5xl">
            Every File Job, Handled Locally In One Studio
          </h2>
          <div className="mt-6 flex justify-center">
            <Link
              href="/tools"
              className="group inline-flex items-center gap-3 text-xs font-semibold uppercase tracking-[0.08em] text-[#2A2A2A]"
            >
              <span>All Tools</span>
              <span className="flex h-10 w-10 items-center justify-center rounded-full border border-[#2A2A2A]/15 bg-[#FCFCFC] transition-colors group-hover:border-[#39DA68] group-hover:bg-[#39DA68] group-hover:text-[#142619]">
                <ArrowUpRight className="h-4 w-4" />
              </span>
            </Link>
          </div>
        </motion.div>

        <div className="mt-14 grid gap-6 md:grid-cols-3">
          {CATEGORY_CARDS.map((card, idx) => {
            const Icon = card.icon;
            return (
              <motion.div
                key={card.title}
                initial={{ opacity: 0, y: 28, scale: 0.96 }}
                whileInView={{ opacity: 1, y: 0, scale: 1 }}
                whileHover={{ y: -6, scale: 1.015 }}
                viewport={{ once: true, amount: 0.2 }}
                transition={{
                  type: "spring",
                  stiffness: 280,
                  damping: 18,
                  delay: idx * 0.08,
                }}
              >
                <Link
                  href={card.href}
                  className="group flex h-full flex-col justify-between rounded-[24px] border border-[#2A2A2A]/10 bg-[#FCFCFC] p-7 transition-colors duration-300 hover:border-[#2A2A2A]/15 hover:bg-gradient-to-b hover:from-[#F6E4CC]/80 hover:to-[#F6F0E4]/50 sm:p-8"
                >
                  <div>
                    <div className="flex h-11 w-11 items-center justify-center rounded-full border border-[#2A2A2A]/10 bg-[#FCFCFC] text-[#2A2A2A] transition-colors group-hover:bg-[#2A2A2A] group-hover:text-[#FCFCFC]">
                      <Icon className="h-5 w-5" />
                    </div>
                    <h3 className="font-display mt-8 text-2xl font-extrabold tracking-[-0.01em] text-[#2A2A2A]">
                      {card.title}
                    </h3>
                    <p className="mt-3 text-sm leading-relaxed text-[#2A2A2A]/70">
                      {card.description}
                    </p>
                  </div>

                  <div className="mt-10 flex items-center justify-between pt-4">
                    <span className="text-xs font-medium text-[#2A2A2A]/65">
                      {card.footer}
                    </span>
                    <span className="flex h-11 w-11 items-center justify-center rounded-full border border-[#2A2A2A]/12 bg-[#FCFCFC] text-[#2A2A2A] transition-colors duration-300 group-hover:border-[#39DA68] group-hover:bg-[#39DA68] group-hover:text-[#142619]">
                      <ArrowUpRight className="h-4 w-4" />
                    </span>
                  </div>
                </Link>
              </motion.div>
            );
          })}
        </div>
      </div>
    </section>
  );
}

export function CountUpSection() {
  return (
    <section className="relative overflow-hidden bg-[#FCFCFC] py-20 sm:py-28">
      {/* Curved top and bottom cream arcs matching reference */}
      <div
        aria-hidden="true"
        className="pointer-events-none absolute inset-x-0 top-0 h-20 bg-[#F6E4CC]/45"
        style={{ clipPath: "ellipse(75% 100% at 50% 0%)" }}
      />
      <div
        aria-hidden="true"
        className="pointer-events-none absolute inset-x-0 bottom-0 h-20 bg-[#F6E4CC]/45"
        style={{ clipPath: "ellipse(75% 100% at 50% 100%)" }}
      />

      <div className="relative mx-auto max-w-[1280px] px-5 sm:px-8">
        <motion.div {...FADE_UP} className="mx-auto max-w-2xl text-center">
          <span className="inline-flex items-center rounded-full bg-[#F6F0E4] px-4 py-1.5 text-xs font-semibold text-[#2A2A2A]/75">
            Privacy By Design
          </span>
          <h2 className="font-display mt-5 text-3xl font-extrabold leading-[1.08] tracking-[-0.02em] text-[#2A2A2A] sm:text-5xl">
            Built For Speed, Zero Uploads Required
          </h2>
        </motion.div>

        <div className="mt-14 grid gap-10 text-center md:grid-cols-3">
          <motion.div {...FADE_UP}>
            <div className="font-display text-6xl font-extrabold tracking-[-0.03em] text-[#39DA68] sm:text-7xl">
              <CountUpNumber target={TOOLS.length} suffix="+" />
            </div>
            <p className="mt-3 text-sm font-semibold text-[#2A2A2A]">
              Dedicated File Tools
            </p>
            <p className="mt-1 text-xs text-[#2A2A2A]/60">
              Image, Print, PDF, Excel &amp; OCR
            </p>
          </motion.div>

          <motion.div {...FADE_UP}>
            <div className="font-display text-6xl font-extrabold tracking-[-0.03em] text-[#39DA68] sm:text-7xl">
              <CountUpNumber target={18} suffix="+" />
            </div>
            <p className="mt-3 text-sm font-semibold text-[#2A2A2A]">
              Formats Supported
            </p>
            <p className="mt-1 text-xs text-[#2A2A2A]/60">
              JPG, WEBP, HEIC, PDF, XLSX, CSV, JSON
            </p>
          </motion.div>

          <motion.div {...FADE_UP}>
            <div className="font-display text-6xl font-extrabold tracking-[-0.03em] text-[#39DA68] sm:text-7xl">
              <CountUpNumber target={0} />
            </div>
            <p className="mt-3 text-sm font-semibold text-[#2A2A2A]">
              Files Uploaded to Any Server
            </p>
            <p className="mt-1 text-xs text-[#2A2A2A]/60">
              Everything stays on your device
            </p>
          </motion.div>
        </div>
      </div>
    </section>
  );
}

const ACTION_CATEGORIES: { id: ToolCategory; label: string }[] = [
  { id: "image", label: "Image" },
  { id: "pdf", label: "PDF" },
  { id: "print", label: "Print" },
  { id: "excel", label: "Excel" },
];

export function QuickActionCardSection() {
  const router = useRouter();
  const [category, setCategory] = useState<ToolCategory>("image");
  const filteredTools = TOOLS.filter((t) => t.category === category);
  const [selectedSlug, setSelectedSlug] = useState(filteredTools[0].slug);
  const [fileName, setFileName] = useState<string | null>(null);
  const [dragOver, setDragOver] = useState(false);

  const handleCategoryChange = (next: ToolCategory) => {
    setCategory(next);
    const first = TOOLS.find((t) => t.category === next);
    if (first) setSelectedSlug(first.slug);
  };

  const handleDrop = (e: React.DragEvent<HTMLLabelElement>) => {
    e.preventDefault();
    setDragOver(false);
    const file = e.dataTransfer.files?.[0];
    if (file) setFileName(file.name);
  };

  return (
    <section
      id="quick-action"
      className="relative overflow-hidden bg-gradient-to-b from-[#F6E4CC]/50 via-[#F6F0E4] to-[#F6E4CC]/55 py-20 sm:py-28"
    >
      {/* Subtle organic background shapes matching reference donation card backdrop */}
      <div
        aria-hidden="true"
        className="pointer-events-none absolute left-1/2 top-1/2 h-[420px] w-[420px] -translate-x-1/2 -translate-y-1/2 rounded-full bg-[#FCFCFC]/50 blur-2xl"
      />

      <div className="relative mx-auto max-w-[1280px] px-5 sm:px-8">
        <motion.div
          {...FADE_UP}
          className="mx-auto max-w-[560px] rounded-[24px] border border-[#2A2A2A]/10 bg-[#FCFCFC] p-6 sm:p-9"
        >
          <div className="text-center">
            <h2 className="font-display text-2xl font-extrabold tracking-[-0.02em] text-[#2A2A2A] sm:text-3xl">
              Quick File Launcher
            </h2>
            <div className="mt-3 inline-flex items-center gap-2.5 text-xs font-medium text-[#2A2A2A]/70">
              <span>Browser-Only</span>
              <span className="inline-flex h-5 w-9 items-center rounded-full bg-[#39DA68] p-0.5 justify-end">
                <span className="h-4 w-4 rounded-full bg-[#FCFCFC]" />
              </span>
              <span className="font-semibold text-[#2A2A2A]">
                0% Server Upload
              </span>
            </div>
          </div>

          <div className="mt-6 grid grid-cols-4 gap-2">
            {ACTION_CATEGORIES.map((cat) => {
              const active = category === cat.id;
              return (
                <button
                  key={cat.id}
                  type="button"
                  onClick={() => handleCategoryChange(cat.id)}
                  className={`h-10 rounded-full border text-xs font-semibold transition-colors ${
                    active
                      ? "border-[#39DA68] bg-[#E6FAEC] text-[#1D5C30]"
                      : "border-[#2A2A2A]/10 bg-[#FCFCFC] text-[#2A2A2A]/75 hover:bg-[#F6F0E4]"
                  }`}
                >
                  {cat.label}
                </button>
              );
            })}
          </div>

          <div className="mt-4">
            <label
              htmlFor="quick-tool-select"
              className="sr-only"
            >
              Choose action
            </label>
            <select
              id="quick-tool-select"
              value={selectedSlug}
              onChange={(e) => setSelectedSlug(e.target.value)}
              className="h-12 w-full rounded-full border border-[#2A2A2A]/12 bg-[#F6F0E4]/55 px-5 text-sm font-medium text-[#2A2A2A] focus:border-[#39DA68] focus:outline-none"
            >
              {filteredTools.map((tool) => (
                <option key={tool.slug} value={tool.slug}>
                  {tool.name} ({tool.status === "coming-soon" ? "Coming soon" : "Ready"})
                </option>
              ))}
            </select>
          </div>

          <label
            onDragOver={(e) => {
              e.preventDefault();
              setDragOver(true);
            }}
            onDragLeave={() => setDragOver(false)}
            onDrop={handleDrop}
            className={`mt-4 flex cursor-pointer flex-col items-center justify-center rounded-[20px] border border-dashed px-4 py-8 text-center transition-colors ${
              dragOver
                ? "border-[#39DA68] bg-[#E6FAEC]/60"
                : "border-[#2A2A2A]/20 bg-[#F6F0E4]/40 hover:border-[#2A2A2A]/35"
            }`}
          >
            <input
              type="file"
              className="sr-only"
              onChange={(e) => {
                const file = e.target.files?.[0];
                if (file) setFileName(file.name);
              }}
            />
            <span className="flex h-11 w-11 items-center justify-center rounded-full bg-[#FCFCFC] border border-[#2A2A2A]/10 text-[#2A2A2A]">
              <Upload className="h-5 w-5" />
            </span>
            <p className="mt-3 text-sm font-semibold text-[#2A2A2A]">
              {fileName ? fileName : "Drag & drop a file, or click to pick"}
            </p>
            <p className="mt-1 text-xs text-[#2A2A2A]/60">
              Stays on your device · Preview before you download
            </p>
          </label>

          <div className="mt-6 grid gap-3 sm:grid-cols-2">
            <button
              type="button"
              onClick={() => router.push(`/tools/${selectedSlug}`)}
              className="inline-flex h-12 items-center justify-center rounded-full bg-[#39DA68] px-6 text-xs font-semibold uppercase tracking-[0.08em] text-[#142619] transition-colors hover:bg-[#2EC65A]"
            >
              Open Tool
            </button>
            <Link
              href="/tools"
              className="inline-flex h-12 items-center justify-center rounded-full bg-[#E6FAEC] px-6 text-xs font-semibold uppercase tracking-[0.08em] text-[#1D5C30] transition-colors hover:bg-[#d5f5df]"
            >
              All Tools
            </Link>
          </div>
        </motion.div>
      </div>
    </section>
  );
}

const POPULAR_TOOLS = TOOLS.filter((t) => t.popular);

const CATEGORY_ICON: Record<ToolCategory, typeof ImageIcon> = {
  image: ImageIcon,
  pdf: FileText,
  print: Printer,
  excel: FileSpreadsheet,
  text: Type,
  dev: Code2,
};

export function PopularToolsCarousel() {
  const [startIdx, setStartIdx] = useState(0);
  const total = POPULAR_TOOLS.length;

  const visible = [0, 1, 2].map(
    (offset) => POPULAR_TOOLS[(startIdx + offset) % total]
  );

  return (
    <section className="bg-[#F6F0E4]/65 py-20 sm:py-28">
      <div className="mx-auto max-w-[1280px] px-5 sm:px-8">
        <motion.div {...FADE_UP} className="mx-auto max-w-2xl text-center">
          <h2 className="font-display text-3xl font-extrabold leading-[1.08] tracking-[-0.02em] text-[#2A2A2A] sm:text-5xl">
            Popular Tools Built For Everyday Work
          </h2>
          <div className="mt-6 flex justify-center">
            <Link
              href="/tools"
              className="group inline-flex items-center gap-3 text-xs font-semibold uppercase tracking-[0.08em] text-[#2A2A2A]"
            >
              <span>See All Tools</span>
              <span className="flex h-10 w-10 items-center justify-center rounded-full border border-[#2A2A2A]/15 bg-[#FCFCFC] transition-colors group-hover:border-[#39DA68] group-hover:bg-[#39DA68] group-hover:text-[#142619]">
                <ArrowUpRight className="h-4 w-4" />
              </span>
            </Link>
          </div>
        </motion.div>

        <div className="mt-16 grid items-stretch gap-6 md:grid-cols-3">
          {visible.map((tool, index) => {
            const Icon = CATEGORY_ICON[tool.category];
            const isCenter = index === 1;
            return (
              <motion.div
                key={tool.slug}
                initial={{ opacity: 0, y: 24, scale: 0.96 }}
                whileInView={{ opacity: 1, y: 0, scale: 1 }}
                whileHover={{ y: isCenter ? -24 : -6, scale: 1.015 }}
                viewport={{ once: true, amount: 0.2 }}
                transition={{
                  type: "spring",
                  stiffness: 300,
                  damping: 20,
                  delay: index * 0.08,
                }}
                className={`flex flex-col justify-between rounded-[24px] border border-[#2A2A2A]/10 bg-[#FCFCFC] p-6 ${
                  isCenter ? "md:-translate-y-5 border-[#2A2A2A]/18" : ""
                }`}
              >
                <div>
                  <div className="flex h-40 items-center justify-between rounded-[18px] bg-gradient-to-br from-[#F6F0E4] via-[#FCFCFC] to-[#E6FAEC]/70 p-5 border border-[#2A2A2A]/6">
                    <span className="flex h-12 w-12 items-center justify-center rounded-full bg-[#FCFCFC] border border-[#2A2A2A]/10 text-[#2A2A2A]">
                      <Icon className="h-5 w-5" />
                    </span>
                    <span className="rounded-full bg-[#E6FAEC] px-3 py-1 text-[11px] font-semibold text-[#1D5C30]">
                      Ready
                    </span>
                  </div>

                  <div className="mt-5 flex items-center gap-2">
                    <span className="text-[11px] font-semibold uppercase tracking-[0.08em] text-[#1D5C30]">
                      {tool.category}
                    </span>
                    <span className="text-[#2A2A2A]/25">·</span>
                    <span className="text-xs text-[#2A2A2A]/60">
                      {tool.acceptLabel.split(",")[0]}
                    </span>
                  </div>

                  <h3 className="font-display mt-2 text-xl font-extrabold text-[#2A2A2A]">
                    {tool.name}
                  </h3>
                  <p className="mt-2 text-sm leading-relaxed text-[#2A2A2A]/70">
                    {tool.description}
                  </p>
                </div>

                <div className="mt-6 flex items-center justify-between border-t border-[#2A2A2A]/8 pt-4">
                  <div className="flex flex-wrap gap-1.5">
                    {tool.tags.slice(0, 2).map((tag) => (
                      <span
                        key={tag}
                        className="rounded-full bg-[#F6F0E4] px-2.5 py-1 text-[11px] font-medium text-[#2A2A2A]/75"
                      >
                        {tag}
                      </span>
                    ))}
                  </div>
                  <Link
                    href={`/tools/${tool.slug}`}
                    className={`flex h-10 w-10 items-center justify-center rounded-full border transition-colors ${
                      isCenter
                        ? "border-[#39DA68] bg-[#39DA68] text-[#142619]"
                        : "border-[#2A2A2A]/12 bg-[#FCFCFC] text-[#2A2A2A] hover:border-[#39DA68] hover:bg-[#39DA68]"
                    }`}
                    aria-label={`Open ${tool.name}`}
                  >
                    <ArrowUpRight className="h-4 w-4" />
                  </Link>
                </div>
              </motion.div>
            );
          })}
        </div>

        <div className="mt-10 flex items-center justify-end gap-2.5">
          <button
            type="button"
            onClick={() => setStartIdx((prev) => (prev - 1 + total) % total)}
            aria-label="Previous popular tools"
            className="flex h-11 w-11 items-center justify-center rounded-full border border-[#2A2A2A]/15 bg-[#FCFCFC] text-[#2A2A2A] transition-colors hover:bg-[#39DA68] hover:border-[#39DA68]"
          >
            <ArrowLeft className="h-4 w-4" />
          </button>
          <button
            type="button"
            onClick={() => setStartIdx((prev) => (prev + 1) % total)}
            aria-label="Next popular tools"
            className="flex h-11 w-11 items-center justify-center rounded-full bg-[#39DA68] text-[#142619] transition-colors hover:bg-[#2EC65A]"
          >
            <ArrowRight className="h-4 w-4" />
          </button>
        </div>
      </div>
    </section>
  );
}

const STEPS = [
  {
    number: "01",
    title: "Drop Your File",
    description:
      "Pick any image, PDF, scan, or spreadsheet from your device. Nothing is ever sent to a server.",
  },
  {
    number: "02",
    title: "Choose Options & Preview",
    description:
      "Adjust format, 300 DPI print layout, page order, or extracted table cells with a live preview.",
  },
  {
    number: "03",
    title: "Download Instantly",
    description:
      "Heavy jobs run in background Web Workers so your browser stays smooth, then export in one click.",
  },
];

export function HowItWorksSection() {
  return (
    <section id="how-it-works" className="bg-[#FCFCFC] py-20 sm:py-28">
      <div className="mx-auto max-w-[1280px] px-5 sm:px-8">
        <motion.div {...FADE_UP} className="max-w-2xl">
          <span className="inline-flex items-center rounded-full bg-[#E6FAEC] px-4 py-1.5 text-xs font-semibold text-[#1D5C30]">
            How It Works
          </span>
          <h2 className="font-display mt-5 text-3xl font-extrabold leading-[1.08] tracking-[-0.02em] text-[#2A2A2A] sm:text-5xl">
            Three Simple Steps, Zero Friction
          </h2>
        </motion.div>

        <div className="mt-12 grid gap-6 md:grid-cols-3">
          {STEPS.map((step, idx) => (
            <motion.div
              key={step.number}
              initial={{ opacity: 0, y: 24, scale: 0.96 }}
              whileInView={{ opacity: 1, y: 0, scale: 1 }}
              whileHover={{ y: -5, scale: 1.015 }}
              viewport={{ once: true, amount: 0.2 }}
              transition={{
                type: "spring",
                stiffness: 290,
                damping: 19,
                delay: idx * 0.09,
              }}
              className="rounded-[24px] border border-[#2A2A2A]/10 bg-[#FCFCFC] p-7 sm:p-8"
            >
              <span className="font-display inline-flex h-10 w-10 items-center justify-center rounded-full bg-[#E6FAEC] text-sm font-extrabold text-[#1D5C30]">
                {step.number}
              </span>
              <h3 className="font-display mt-6 text-2xl font-extrabold text-[#2A2A2A]">
                {step.title}
              </h3>
              <p className="mt-3 text-sm leading-relaxed text-[#2A2A2A]/70">
                {step.description}
              </p>
            </motion.div>
          ))}
        </div>
      </div>
    </section>
  );
}

export function ClosingCtaSection() {
  return (
    <section className="relative overflow-hidden bg-gradient-to-b from-[#FCFCFC] via-[#FAF4EA] to-[#F6E4CC]/75 py-24 sm:py-32">
      <div className="relative mx-auto max-w-[1280px] px-5 sm:px-8">
        {/* Floating circular visual badges around CTA matching frame_040 */}
        <div
          aria-hidden="true"
          className="pointer-events-none hidden lg:block"
        >
          <motion.div
            animate={{ y: [0, -8, 0] }}
            transition={{ duration: 3.2, repeat: Infinity, ease: "easeInOut" }}
            className="absolute left-12 top-6 flex h-20 w-20 items-center justify-center rounded-full border border-[#2A2A2A]/10 bg-[#FCFCFC]"
          >
            <ImageIcon className="h-7 w-7 text-[#2A2A2A]" />
          </motion.div>
          <motion.div
            animate={{ y: [0, 8, 0] }}
            transition={{ duration: 3.8, repeat: Infinity, ease: "easeInOut" }}
            className="absolute left-4 top-36 flex h-28 w-28 items-center justify-center rounded-full border border-[#2A2A2A]/10 bg-[#E6FAEC]"
          >
            <Layers className="h-9 w-9 text-[#1D5C30]" />
          </motion.div>
          <motion.div
            animate={{ y: [0, -10, 0] }}
            transition={{ duration: 3.5, repeat: Infinity, ease: "easeInOut" }}
            className="absolute right-12 top-8 flex h-28 w-28 items-center justify-center rounded-full border border-[#2A2A2A]/10 bg-[#F6F0E4]"
          >
            <Printer className="h-9 w-9 text-[#2A2A2A]" />
          </motion.div>
          <motion.div
            animate={{ y: [0, 7, 0] }}
            transition={{ duration: 2.9, repeat: Infinity, ease: "easeInOut" }}
            className="absolute right-6 bottom-6 flex h-20 w-20 items-center justify-center rounded-full border border-[#2A2A2A]/10 bg-[#FCFCFC]"
          >
            <Sparkles className="h-7 w-7 text-[#39DA68]" />
          </motion.div>
        </div>

        <motion.div {...FADE_UP} className="mx-auto max-w-2xl text-center">
          <span className="inline-flex items-center gap-1.5 rounded-full bg-[#E6FAEC] px-4 py-1.5 text-xs font-semibold text-[#1D5C30]">
            <Check className="h-3.5 w-3.5" />
            Ready In Browser
          </span>
          <h2 className="font-display mt-5 text-4xl font-extrabold leading-[1.04] tracking-[-0.02em] text-[#2A2A2A] sm:text-6xl">
            Work Faster With Your Files Today
          </h2>
          <div className="mt-9 flex flex-wrap items-center justify-center gap-4 sm:gap-6">
            <Link
              href="/tools"
              className="inline-flex h-12 items-center justify-center rounded-full bg-[#39DA68] px-8 text-xs font-semibold uppercase tracking-[0.08em] text-[#142619] transition-colors hover:bg-[#2EC65A]"
            >
              Start Free
            </Link>
            <Link
              href="/tools"
              className="group inline-flex items-center gap-3 text-xs font-semibold uppercase tracking-[0.08em] text-[#2A2A2A]"
            >
              <span>Explore All Tools</span>
              <span className="flex h-10 w-10 items-center justify-center rounded-full border border-[#2A2A2A]/15 bg-[#FCFCFC] transition-colors group-hover:border-[#39DA68] group-hover:bg-[#39DA68] group-hover:text-[#142619]">
                <ArrowUpRight className="h-4 w-4" />
              </span>
            </Link>
          </div>
        </motion.div>
      </div>
    </section>
  );
}
