"use client";

import Link from "next/link";
import { useMemo, useState } from "react";
import {
  ArrowRight,
  ChevronDown,
  Code2,
  FileSpreadsheet,
  FileText,
  Image as ImageIcon,
  Menu,
  Printer,
  ShieldCheck,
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

export function ToolNestLogo() {
  return (
    <span className="inline-flex items-center gap-2.5">
      <svg
        width="28"
        height="28"
        viewBox="0 0 28 28"
        fill="none"
        xmlns="http://www.w3.org/2000/svg"
        aria-hidden="true"
      >
        <rect x="2" y="7" width="8" height="14" rx="4" fill="#2A2A2A" />
        <rect x="10" y="3" width="8" height="22" rx="4" fill="#2A2A2A" />
        <rect x="18" y="7" width="8" height="14" rx="4" fill="#39DA68" />
      </svg>
      <span className="font-display text-[15px] font-extrabold tracking-[0.04em] text-[#2A2A2A]">
        TOOLNEST
      </span>
    </span>
  );
}

export function Navbar() {
  const [mobileOpen, setMobileOpen] = useState(false);
  const [mobileExpanded, setMobileExpanded] = useState<NavKey | null>(null);
  const [activeMenu, setActiveMenu] = useState<NavKey | null>(null);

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

  const activeCategoryTools =
    activeMenu && activeMenu !== "all" ? toolsByCategory[activeMenu] : [];
  const activeMeta =
    activeMenu && activeMenu !== "all" ? CATEGORY_META[activeMenu] : null;

  return (
    <header
      className="sticky top-0 z-50 w-full border-b border-[#2A2A2A]/8 bg-[#FCFCFC]/95 backdrop-blur-md"
      onMouseLeave={() => setActiveMenu(null)}
    >
      <div className="mx-auto flex h-20 max-w-[1280px] items-center justify-between px-5 sm:px-8">
        <Link
          href="/"
          onClick={() => setActiveMenu(null)}
          className="shrink-0 rounded-full focus:outline-none focus-visible:ring-2 focus-visible:ring-[#39DA68]"
        >
          <ToolNestLogo />
        </Link>

        <nav className="hidden items-center gap-2 md:flex" aria-label="Primary">
          {NAV_LINKS.map((item) => {
            const isOpen = activeMenu === item.key;
            return (
              <div
                key={item.key}
                onMouseEnter={() => setActiveMenu(item.key)}
                className={`relative my-2 inline-flex items-center rounded-full transition-colors ${
                  isOpen
                    ? "bg-[#E6FAEC] text-[#1D5C30]"
                    : "text-[#2A2A2A]/75 hover:bg-[#F6F0E4]/70 hover:text-[#2A2A2A]"
                }`}
              >
                <Link
                  href={item.href}
                  onClick={() => setActiveMenu(null)}
                  className="py-2 pl-3.5 pr-1 text-[11px] font-semibold uppercase tracking-[0.08em]"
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
                    className={`h-3.5 w-3.5 transition-transform duration-150 ${
                      isOpen ? "rotate-180 text-[#1D5C30]" : "opacity-60"
                    }`}
                  />
                </button>
              </div>
            );
          })}
        </nav>

        <div className="hidden items-center gap-2.5 md:flex">
          <Link
            href="/#how-it-works"
            title="100% Client-Side Privacy"
            aria-label="How client-side privacy works"
            className="flex h-10 w-10 items-center justify-center rounded-full border border-[#2A2A2A]/12 bg-[#FCFCFC] text-[#2A2A2A] transition-colors hover:border-[#39DA68] hover:bg-[#E6FAEC]"
          >
            <ShieldCheck className="h-4 w-4" />
          </Link>
          <Link
            href="/tools"
            className="inline-flex h-10 items-center justify-center rounded-full border border-[#2A2A2A]/15 bg-[#FCFCFC] px-5 text-[11px] font-semibold uppercase tracking-[0.08em] text-[#2A2A2A] transition-colors hover:border-[#39DA68] hover:bg-[#39DA68] hover:text-[#142619]"
          >
            Start Free
          </Link>
        </div>

        <button
          type="button"
          onClick={() => setMobileOpen((prev) => !prev)}
          aria-expanded={mobileOpen}
          aria-label={mobileOpen ? "Close menu" : "Open menu"}
          className="flex h-10 w-10 items-center justify-center rounded-full border border-[#2A2A2A]/12 text-[#2A2A2A] md:hidden"
        >
          {mobileOpen ? <X className="h-5 w-5" /> : <Menu className="h-5 w-5" />}
        </button>
      </div>

      {/* Desktop Hover Mega-Menu */}
      {activeMenu && (
        <div className="hidden border-t border-[#2A2A2A]/10 bg-[#FCFCFC] shadow-[0_18px_40px_rgba(42,42,42,0.08)] md:block">
          <div className="mx-auto max-w-[1280px] px-5 py-6 sm:px-8">
            {activeMenu !== "all" && activeMeta ? (
              <div>
                <div className="mb-4 flex items-center justify-between border-b border-[#2A2A2A]/8 pb-3">
                  <div>
                    <div className="text-xs font-bold uppercase tracking-[0.08em] text-[#1D5C30]">
                      {activeMeta.title}
                    </div>
                    <p className="mt-0.5 text-xs text-[#2A2A2A]/65">
                      {activeMeta.description}
                    </p>
                  </div>
                  <Link
                    href={`/tools?category=${activeMenu}`}
                    onClick={() => setActiveMenu(null)}
                    className="inline-flex shrink-0 items-center gap-1.5 rounded-full bg-[#E6FAEC] px-3.5 py-1.5 text-xs font-semibold text-[#1D5C30] transition-colors hover:bg-[#39DA68] hover:text-[#142619]"
                  >
                    <span>View all {activeCategoryTools.length} tools</span>
                    <ArrowRight className="h-3.5 w-3.5" />
                  </Link>
                </div>

                <div className="grid grid-cols-2 gap-2 sm:grid-cols-3 lg:grid-cols-4">
                  {activeCategoryTools.map((tool) => {
                    const Icon = getToolIcon(tool.slug, tool.category);
                    return (
                      <Link
                        key={tool.slug}
                        href={`/tools/${tool.slug}`}
                        onClick={() => setActiveMenu(null)}
                        className="group flex items-center gap-3 rounded-xl px-3 py-2.5 transition-colors hover:bg-[#F6F0E4]/80"
                      >
                        <span className="flex h-8 w-8 shrink-0 items-center justify-center rounded-lg bg-[#E6FAEC] text-[#1D5C30] transition-colors group-hover:bg-[#39DA68] group-hover:text-[#142619]">
                          <Icon className="h-4 w-4" />
                        </span>
                        <span className="min-w-0">
                          <span className="block truncate text-[13px] font-semibold text-[#2A2A2A]">
                            {tool.name}
                          </span>
                          <span className="block truncate text-[11px] text-[#2A2A2A]/55">
                            {tool.shortName}
                          </span>
                        </span>
                      </Link>
                    );
                  })}
                </div>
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
                    <span>Browse All Tools Directory</span>
                    <ArrowRight className="h-3.5 w-3.5" />
                  </Link>
                </div>

                <div className="grid grid-cols-3 gap-6 lg:grid-cols-6">
                  {ALL_CATEGORIES.map((cat) => {
                    const Icon = CATEGORY_ICON[cat];
                    const catTools = toolsByCategory[cat];
                    const visible = catTools.slice(0, 7);
                    return (
                      <div key={cat}>
                        <Link
                          href={`/tools?category=${cat}`}
                          onClick={() => setActiveMenu(null)}
                          className="mb-2.5 flex items-center gap-1.5 text-[11px] font-bold uppercase tracking-[0.08em] text-[#1D5C30] hover:underline"
                        >
                          <Icon className="h-3.5 w-3.5" />
                          <span>{CATEGORY_META[cat].label}</span>
                        </Link>
                        <ul className="space-y-1">
                          {visible.map((tool) => (
                            <li key={tool.slug}>
                              <Link
                                href={`/tools/${tool.slug}`}
                                onClick={() => setActiveMenu(null)}
                                className="block truncate rounded-lg px-2 py-1 text-xs font-medium text-[#2A2A2A]/80 transition-colors hover:bg-[#F6F0E4]/80 hover:text-[#2A2A2A]"
                              >
                                {tool.name}
                              </Link>
                            </li>
                          ))}
                          {catTools.length > visible.length && (
                            <li>
                              <Link
                                href={`/tools?category=${cat}`}
                                onClick={() => setActiveMenu(null)}
                                className="block px-2 py-1 text-[11px] font-semibold text-[#1D5C30] hover:underline"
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
                <div key={item.label} className="rounded-2xl border border-[#2A2A2A]/8 bg-[#F6F0E4]/35">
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
