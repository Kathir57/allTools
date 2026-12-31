"use client";

import Link from "next/link";
import { useState } from "react";
import { Menu, ShieldCheck, X } from "lucide-react";

const NAV_LINKS = [
  { label: "Image", href: "/tools?category=image" },
  { label: "PDF", href: "/tools?category=pdf" },
  { label: "Excel", href: "/tools?category=excel" },
  { label: "Print", href: "/tools?category=print" },
  { label: "All Tools", href: "/tools" },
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

  return (
    <header className="sticky top-0 z-50 w-full border-b border-[#2A2A2A]/8 bg-[#FCFCFC]/90 backdrop-blur-md">
      <div className="mx-auto flex h-20 max-w-[1280px] items-center justify-between px-5 sm:px-8">
        <Link href="/" className="shrink-0 focus:outline-none focus-visible:ring-2 focus-visible:ring-[#39DA68] rounded-full">
          <ToolNestLogo />
        </Link>

        <nav className="hidden items-center gap-8 md:flex" aria-label="Primary">
          {NAV_LINKS.map((item) => (
            <Link
              key={item.label}
              href={item.href}
              className="text-[11px] font-semibold uppercase tracking-[0.08em] text-[#2A2A2A]/75 transition-colors hover:text-[#2A2A2A]"
            >
              {item.label}
            </Link>
          ))}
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

      {mobileOpen && (
        <div className="border-t border-[#2A2A2A]/10 bg-[#FCFCFC] px-5 pb-6 pt-4 md:hidden">
          <nav className="flex flex-col gap-3" aria-label="Mobile">
            {NAV_LINKS.map((item) => (
              <Link
                key={item.label}
                href={item.href}
                onClick={() => setMobileOpen(false)}
                className="rounded-2xl px-3 py-2.5 text-sm font-semibold text-[#2A2A2A] transition-colors hover:bg-[#F6E4CC]/60"
              >
                {item.label}
              </Link>
            ))}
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
