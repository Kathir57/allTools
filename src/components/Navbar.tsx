"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";
import { useEffect, useMemo, useState } from "react";
import {
  ArrowRight,
  ChevronDown,
  Code2,
  FileSpreadsheet,
  FileText,
  Image as ImageIcon,
  Menu,
  Moon,
  Printer,
  ShieldCheck,
  Sun,
  Type,
  X,
} from "lucide-react";
import { CATEGORY_META, TOOLS, type ToolCategory } from "@/lib/tools";
import { getToolIcon } from "@/lib/tool-icons";

type NavKey = "image" | "pdf" | "excel" | "print" | "all";

const NAV_LINKS: { key: NavKey; label: string; href: string }[] = [
  { key: "image", label: "Image", href: "/tools?category=image" },
  { key: "pdf", label: "PDF", href: "/tools?category=pdf" },
  { key: "excel", label: "Excel", href: "/tools?category=excel" },
  { key: "print", label: "Print", href: "/tools?category=print" },
  { key: "all", label: "All Tools", href: "/tools" },
];

const CATEGORY_ICON: Record<ToolCategory, typeof ImageIcon> = {
  image: ImageIcon,
  pdf: FileText,
  excel: FileSpreadsheet,
  print: Printer,
  text: Type,
  dev: Code2,
};

const ALL_CATEGORIES: ToolCategory[] = [
  "image",
  "pdf",
  "print",
  "excel",
  "text",
  "dev",
];

interface MenuGroup {
  heading: string;
  slugs: string[];
}

const MENU_GROUPS: Record<Exclude<NavKey, "all">, MenuGroup[]> = {
  image: [
    {
      heading: "Optimize Image",
      slugs: [
        "image-compressor",
        "background-remover",
        "exif-remover",
        "image-blur-pixelate",
      ],
    },
    {
      heading: "Convert Image",
      slugs: [
        "image-converter",
        "jpg-to-png",
        "png-to-jpg",
        "webp-to-jpg",
        "webp-to-png",
        "jpg-to-webp",
        "heic-to-jpg",
        "svg-to-raster",
        "image-base64",
        "favicon-generator",
      ],
    },
    {
      heading: "Edit Image",
      slugs: [
        "image-resizer",
        "image-cropper",
        "image-rotator",
        "image-grid-slicer",
        "image-filters",
        "image-watermark",
        "photo-collage-maker",
        "image-color-palette",
        "favicon-pack-generator",
      ],
    },
  ],
  pdf: [
    {
      heading: "Optimize & Verify",
      slugs: ["pdf-compress", "doc-verification-tick", "pdf-metadata-viewer"],
    },
    {
      heading: "Merge & Split",
      slugs: [
        "merge-pdf",
        "split-pdf",
        "pdf-merge-split",
        "pdf-reverse-pages",
      ],
    },
    {
      heading: "View & Edit",
      slugs: [
        "pdf-editor",
        "pan-form-editor",
        "pdf-rotate-delete",
        "pdf-page-numbers",
        "pdf-watermark",
        "pdf-grayscale",
      ],
    },
    {
      heading: "Convert PDF",
      slugs: ["pdf-image-convert", "pdf-to-jpg", "jpg-to-pdf", "pdf-to-xlsx"],
    },
    {
      heading: "PDF Security",
      slugs: ["unlock-pdf", "protect-pdf", "pdf-protect-unlock"],
    },
  ],
  excel: [
    {
      heading: "Spreadsheet & Data",
      slugs: ["pdf-to-xlsx", "excel-merge-split", "csv-cleaner", "data-converter"],
    },
    {
      heading: "Convert Formats",
      slugs: [
        "csv-to-xlsx",
        "xlsx-to-csv",
        "json-to-csv",
        "csv-to-json",
        "json-to-yaml",
      ],
    },
    {
      heading: "OCR & Scan",
      slugs: ["ocr-text-extractor", "image-to-text-ocr"],
    },
  ],
  print: [
    {
      heading: "Photo & ID Print",
      slugs: [
        "print-size-maker",
        "passport-photo-maker",
        "gov-id-scan-maker",
        "id-card-front-back",
        "aadhaar-pan-print",
        "pan-form-editor",
      ],
    },
    {
      heading: "QR, Barcode & Docs",
      slugs: [
        "qr-code-generator",
        "wifi-qr-generator",
        "vcard-qr-generator",
        "barcode-generator",
        "invoice-receipt-maker",
        "certificate-maker",
      ],
    },
  ],
};

export function ToolNestLogo() {
  return (
    <span className="inline-flex items-center gap-2.5 text-[#2A2A2A]">
      <svg
        width="28"
        height="28"
        viewBox="0 0 28 28"
        fill="none"
        xmlns="http://www.w3.org/2000/svg"
        aria-hidden="true"
      >
        <rect x="2" y="7" width="8" height="14" rx="4" fill="currentColor" />
        <rect x="10" y="3" width="8" height="22" rx="4" fill="currentColor" />
        <rect x="18" y="7" width="8" height="14" rx="4" fill="var(--tn-green)" />
      </svg>
      <span className="font-display text-[15px] font-extrabold tracking-[0.04em] text-[#2A2A2A]">
        TOOLNEST
      </span>
    </span>
  );
}

export function Navbar() {
  const pathname = usePathname();
  const [mobileOpen, setMobileOpen] = useState(false);
  const [mobileExpanded, setMobileExpanded] = useState<NavKey | null>(null);
  const [activeMenu, setActiveMenu] = useState<NavKey | null>(null);
  const [theme, setTheme] = useState<"cream" | "midnight">("midnight");

  useEffect(() => {
    const current =
      document.documentElement.getAttribute("data-theme") === "midnight"
        ? "midnight"
        : "cream";
    setTheme(current);
  }, []);

  const toggleTheme = () => {
    const next = theme === "midnight" ? "cream" : "midnight";
    setTheme(next);
    if (next === "midnight") {
      document.documentElement.setAttribute("data-theme", "midnight");
    } else {
      document.documentElement.removeAttribute("data-theme");
    }
    try {
      localStorage.setItem("toolnest-theme", next);
    } catch {
      // ignore storage errors
    }
  };

  const toolMap = useMemo(
    () => new Map(TOOLS.map((t) => [t.slug, t])),
    []
  );

  const toolsByCategory = useMemo(() => {
    const map: Record<ToolCategory, typeof TOOLS> = {
      image: [],
      pdf: [],
      excel: [],
      print: [],
      text: [],
      dev: [],
    };
    for (const tool of TOOLS) {
      map[tool.category].push(tool);
    }
    return map;
  }, []);

  return (
    <header
      className="sticky top-0 z-50 w-full border-b border-[#2A2A2A]/8 bg-[#FCFCFC]/95 backdrop-blur-md"
      onMouseLeave={() => setActiveMenu(null)}
    >
      <div className="mx-auto flex h-16 max-w-[1280px] items-center justify-between px-5 sm:px-8">
        <div className="flex items-center gap-6">
          <Link
            href="/"
            onClick={() => setActiveMenu(null)}
            className="shrink-0 rounded-full focus:outline-none focus-visible:ring-2 focus-visible:ring-[#39DA68]"
          >
            <ToolNestLogo />
          </Link>

          <nav className="tn-nav-pill hidden items-center gap-1 md:flex" aria-label="Primary">
            {NAV_LINKS.map((item) => {
              const isOpen = activeMenu === item.key;
              const isActiveRoute =
                (item.key === "all" && pathname === "/tools") ||
                (item.key === "image" && pathname?.includes("image")) ||
                (item.key === "pdf" && pathname?.includes("pdf")) ||
                (item.key === "excel" && pathname?.includes("xlsx")) ||
                (item.key === "print" && pathname?.includes("print"));
              return (
                <div
                  key={item.key}
                  onMouseEnter={() => setActiveMenu(item.key)}
                  className={`relative inline-flex items-center rounded-lg transition-colors ${
                    isActiveRoute && !isOpen
                      ? "tn-nav-active"
                      : isOpen
                        ? "bg-[#E6FAEC] text-[#1D5C30]"
                        : "text-[#2A2A2A]/80 hover:bg-[#F6F0E4]/75 hover:text-[#2A2A2A]"
                  }`}
                >
                  <Link
                    href={item.href}
                    onClick={() => setActiveMenu(null)}
                    className="py-2 pl-3.5 pr-1 text-[15px] font-semibold"
                  >
                    {item.label}
                  </Link>
                  <button
                    type="button"
                    aria-label={`Toggle ${item.label} menu`}
                    aria-expanded={isOpen}
                    onClick={(e) => {
                      e.preventDefault();
                      e.stopPropagation();
                      setActiveMenu((prev) =>
                        prev === item.key ? null : item.key
                      );
                    }}
                    className="py-2 pl-1 pr-3 focus:outline-none"
                  >
                    <ChevronDown
                      className={`h-4 w-4 transition-transform duration-150 ${
                        isOpen ? "rotate-180 text-[#1D5C30]" : "opacity-65"
                      }`}
                    />
                  </button>
                </div>
              );
            })}
          </nav>
        </div>

        <div className="hidden items-center gap-2.5 md:flex">
          <button
            type="button"
            onClick={toggleTheme}
            title={theme === "midnight" ? "Switch to Cream theme" : "Switch to Midnight theme"}
            aria-label={theme === "midnight" ? "Switch to Cream theme" : "Switch to Midnight theme"}
            className="flex h-9 w-9 items-center justify-center rounded-full border border-[#2A2A2A]/12 bg-[#FCFCFC] text-[#2A2A2A] transition-colors hover:border-[#39DA68] hover:bg-[#E6FAEC]"
          >
            {theme === "midnight" ? (
              <Sun className="h-4 w-4 text-[#12E6A8]" />
            ) : (
              <Moon className="h-4 w-4" />
            )}
          </button>
          <Link
            href="/#how-it-works"
            title="100% Client-Side Privacy"
            aria-label="How client-side privacy works"
            className="flex h-9 w-9 items-center justify-center rounded-full border border-[#2A2A2A]/12 bg-[#FCFCFC] text-[#2A2A2A] transition-colors hover:border-[#39DA68] hover:bg-[#E6FAEC]"
          >
            <ShieldCheck className="h-4 w-4" />
          </Link>
          <Link
            href="/tools"
            className="inline-flex h-9 items-center justify-center rounded-full bg-[#39DA68] px-5 text-[11px] font-bold uppercase tracking-[0.06em] text-[#142619] transition-colors hover:bg-[#2EC45A]"
          >
            Start Free
          </Link>
        </div>

        <div className="flex items-center gap-2 md:hidden">
          <button
            type="button"
            onClick={toggleTheme}
            aria-label={theme === "midnight" ? "Switch to Cream theme" : "Switch to Midnight theme"}
            className="flex h-10 w-10 items-center justify-center rounded-full border border-[#2A2A2A]/12 text-[#2A2A2A]"
          >
            {theme === "midnight" ? (
              <Sun className="h-4 w-4 text-[#12E6A8]" />
            ) : (
              <Moon className="h-4 w-4" />
            )}
          </button>
          <button
            type="button"
            onClick={() => setMobileOpen((prev) => !prev)}
            aria-expanded={mobileOpen}
            aria-label={mobileOpen ? "Close menu" : "Open menu"}
            className="flex h-10 w-10 items-center justify-center rounded-full border border-[#2A2A2A]/12 text-[#2A2A2A]"
          >
            {mobileOpen ? <X className="h-5 w-5" /> : <Menu className="h-5 w-5" />}
          </button>
        </div>
      </div>

      {/* Desktop / Tablet Mega-Menu (11zon-style grouped vertical columns) */}
      {activeMenu && (
        <div className="hidden border-t border-[#2A2A2A]/10 bg-[#FCFCFC] shadow-[0_20px_44px_rgba(42,42,42,0.1)] md:block">
          <div className="mx-auto max-w-[1280px] px-5 py-7 sm:px-8">
            {activeMenu !== "all" ? (
              <div
                className={`grid gap-8 ${
                  MENU_GROUPS[activeMenu].length >= 5
                    ? "grid-cols-3 lg:grid-cols-5"
                    : MENU_GROUPS[activeMenu].length === 3
                      ? "grid-cols-3"
                      : "grid-cols-2 md:grid-cols-3"
                }`}
              >
                {MENU_GROUPS[activeMenu].map((group) => (
                  <div key={group.heading}>
                    <div className="mb-3.5 text-xs font-bold uppercase tracking-[0.08em] text-[#2A2A2A]/60">
                      {group.heading}
                    </div>
                    <ul className="space-y-2">
                      {group.slugs.map((slug) => {
                        const tool = toolMap.get(slug);
                        if (!tool) return null;
                        const Icon = getToolIcon(tool.slug, tool.category);
                        return (
                          <li key={tool.slug}>
                            <Link
                              href={`/tools/${tool.slug}`}
                              onClick={() => setActiveMenu(null)}
                              className="group flex items-center gap-3 rounded-xl px-2.5 py-2 text-[15px] font-medium text-[#2A2A2A]/90 transition-colors hover:bg-[#F6F0E4]/80 hover:text-[#2A2A2A]"
                            >
                              <span className="flex h-8 w-8 shrink-0 items-center justify-center rounded-lg bg-[#E6FAEC] text-[#1D5C30] transition-colors group-hover:bg-[#39DA68] group-hover:text-[#142619]">
                                <Icon className="h-[18px] w-[18px]" />
                              </span>
                              <span className="truncate">{tool.name}</span>
                            </Link>
                          </li>
                        );
                      })}
                    </ul>
                  </div>
                ))}
              </div>
            ) : (
              <div>
                <div className="mb-4 flex items-center justify-between border-b border-[#2A2A2A]/8 pb-3">
                  <div className="text-xs font-bold uppercase tracking-[0.08em] text-[#1D5C30]">
                    All {TOOLS.length} Browser Tools
                  </div>
                  <Link
                    href="/tools"
                    onClick={() => setActiveMenu(null)}
                    className="inline-flex items-center gap-1.5 rounded-full bg-[#E6FAEC] px-3.5 py-1.5 text-xs font-semibold text-[#1D5C30] transition-colors hover:bg-[#39DA68] hover:text-[#142619]"
                  >
                    <span>Browse All Tools</span>
                    <ArrowRight className="h-3.5 w-3.5" />
                  </Link>
                </div>

                <div className="grid grid-cols-3 gap-6 lg:grid-cols-6">
                  {ALL_CATEGORIES.map((cat) => {
                    const Icon = CATEGORY_ICON[cat];
                    const catTools = toolsByCategory[cat];
                    const visible = catTools.slice(0, 8);
                    return (
                      <div key={cat}>
                        <Link
                          href={`/tools?category=${cat}`}
                          onClick={() => setActiveMenu(null)}
                          className="mb-3 flex items-center gap-2 text-xs font-bold uppercase tracking-[0.08em] text-[#2A2A2A]/65 hover:text-[#1D5C30]"
                        >
                          <Icon className="h-4 w-4 text-[#1D5C30]" />
                          <span>{CATEGORY_META[cat].label}</span>
                        </Link>
                        <ul className="space-y-1.5">
                          {visible.map((tool) => {
                            const TIcon = getToolIcon(tool.slug, tool.category);
                            return (
                              <li key={tool.slug}>
                                <Link
                                  href={`/tools/${tool.slug}`}
                                  onClick={() => setActiveMenu(null)}
                                  className="flex items-center gap-2.5 rounded-lg px-2 py-1.5 text-[13px] font-medium text-[#2A2A2A]/90 transition-colors hover:bg-[#F6F0E4]/80 hover:text-[#2A2A2A]"
                                >
                                  <TIcon className="h-4 w-4 shrink-0 text-[#1D5C30]" />
                                  <span className="truncate">{tool.shortName}</span>
                                </Link>
                              </li>
                            );
                          })}
                          {catTools.length > visible.length && (
                            <li>
                              <Link
                                href={`/tools?category=${cat}`}
                                onClick={() => setActiveMenu(null)}
                                className="block px-1.5 py-1 text-[11px] font-semibold text-[#1D5C30] hover:underline"
                              >
                                +{catTools.length - visible.length} more →
                              </Link>
                            </li>
                          )}
                        </ul>
                      </div>
                    );
                  })}
                </div>
              </div>
            )}
          </div>
        </div>
      )}

      {mobileOpen && (
        <div className="max-h-[75vh] overflow-y-auto border-t border-[#2A2A2A]/10 bg-[#FCFCFC] px-5 pb-6 pt-4 md:hidden">
          <nav className="flex flex-col gap-2" aria-label="Mobile">
            {NAV_LINKS.map((item) => {
              const isExpanded = mobileExpanded === item.key;
              const catTools =
                item.key !== "all" ? toolsByCategory[item.key] : [];
              return (
                <div
                  key={item.label}
                  className="rounded-2xl border border-[#2A2A2A]/8 bg-[#F6F0E4]/35"
                >
                  <div className="flex items-center justify-between px-3 py-2">
                    <Link
                      href={item.href}
                      onClick={() => setMobileOpen(false)}
                      className="text-sm font-semibold text-[#2A2A2A]"
                    >
                      {item.label}
                    </Link>
                    {item.key !== "all" && (
                      <button
                        type="button"
                        aria-label={`Expand ${item.label}`}
                        onClick={() =>
                          setMobileExpanded((prev) =>
                            prev === item.key ? null : item.key
                          )
                        }
                        className="flex h-8 w-8 items-center justify-center rounded-full bg-white text-[#2A2A2A]"
                      >
                        <ChevronDown
                          className={`h-4 w-4 transition-transform ${
                            isExpanded ? "rotate-180 text-[#1D5C30]" : ""
                          }`}
                        />
                      </button>
                    )}
                  </div>
                  {isExpanded && catTools.length > 0 && (
                    <div className="grid grid-cols-1 gap-1 border-t border-[#2A2A2A]/8 px-2 py-2">
                      {catTools.map((tool) => {
                        const Icon = getToolIcon(tool.slug, tool.category);
                        return (
                          <Link
                            key={tool.slug}
                            href={`/tools/${tool.slug}`}
                            onClick={() => setMobileOpen(false)}
                            className="flex items-center gap-2.5 rounded-xl px-2.5 py-2 text-xs font-semibold text-[#2A2A2A]/85 hover:bg-white"
                          >
                            <Icon className="h-3.5 w-3.5 text-[#1D5C30]" />
                            <span>{tool.name}</span>
                          </Link>
                        );
                      })}
                    </div>
                  )}
                </div>
              );
            })}
            <Link
              href="/tools"
              onClick={() => setMobileOpen(false)}
              className="mt-2 inline-flex h-11 items-center justify-center rounded-full bg-[#39DA68] px-6 text-xs font-semibold uppercase tracking-[0.08em] text-[#142619]"
            >
              Start Free
            </Link>
          </nav>
        </div>
      )}
    </header>
  );
}
