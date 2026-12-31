"use client";

import Link from "next/link";
import { ArrowUp, Cpu, Lock, Zap } from "lucide-react";
import { ToolNestLogo } from "./Navbar";

export function Footer() {
  const scrollToTop = () => {
    window.scrollTo({ top: 0, behavior: "smooth" });
  };

  return (
    <footer className="bg-[#F6E4CC]/75 text-[#2A2A2A]">
      <div className="mx-auto max-w-[1280px] px-5 pb-10 pt-16 sm:px-8">
        <div className="grid gap-12 border-b border-[#2A2A2A]/10 pb-14 md:grid-cols-12">
          <div className="flex flex-col justify-between gap-8 md:col-span-5">
            <div>
              <ToolNestLogo />
              <p className="mt-4 max-w-sm text-sm leading-relaxed text-[#2A2A2A]/70">
                Free image, PDF, Excel, and print tools that run directly inside
                your browser. No accounts, no file uploads, no waiting.
              </p>
            </div>

            <div className="flex items-center gap-2.5">
              <span
                title="Zero Server Uploads"
                className="flex h-10 w-10 items-center justify-center rounded-full border border-[#2A2A2A]/12 bg-[#FCFCFC]/60 text-[#2A2A2A]"
              >
                <Lock className="h-4 w-4" />
              </span>
              <span
                title="Web Worker Powered"
                className="flex h-10 w-10 items-center justify-center rounded-full border border-[#2A2A2A]/12 bg-[#FCFCFC]/60 text-[#2A2A2A]"
              >
                <Cpu className="h-4 w-4" />
              </span>
              <span
                title="Instant Client-Side Export"
                className="flex h-10 w-10 items-center justify-center rounded-full border border-[#2A2A2A]/12 bg-[#FCFCFC]/60 text-[#2A2A2A]"
              >
                <Zap className="h-4 w-4" />
              </span>
            </div>
          </div>

          <div className="md:col-span-3 md:col-start-7">
            <p className="text-xs font-medium text-[#2A2A2A]/55">Quick Links</p>
            <ul className="mt-4 space-y-2.5 text-[12px] font-semibold uppercase tracking-[0.06em]">
              <li>
                <Link href="/" className="hover:text-[#1D5C30] transition-colors">
                  Home
                </Link>
              </li>
              <li>
                <Link href="/tools?category=image" className="hover:text-[#1D5C30] transition-colors">
                  Image Tools
                </Link>
              </li>
              <li>
                <Link href="/tools?category=pdf" className="hover:text-[#1D5C30] transition-colors">
                  PDF Workspace
                </Link>
              </li>
              <li>
                <Link href="/tools?category=print" className="hover:text-[#1D5C30] transition-colors">
                  Print Size Maker
                </Link>
              </li>
              <li>
                <Link href="/tools?category=excel" className="hover:text-[#1D5C30] transition-colors">
                  Excel &amp; OCR
                </Link>
              </li>
              <li>
                <Link href="/tools" className="hover:text-[#1D5C30] transition-colors">
                  All Tools
                </Link>
              </li>
            </ul>
          </div>

          <div className="md:col-span-3">
            <p className="text-xs font-medium text-[#2A2A2A]/55">
              Built for Privacy
            </p>
            <div className="mt-4 space-y-3">
              <div className="flex items-center gap-3">
                <span className="flex h-10 w-10 shrink-0 items-center justify-center rounded-full border border-[#2A2A2A]/12 bg-[#FCFCFC]/60">
                  <Lock className="h-4 w-4" />
                </span>
                <span className="text-[11px] font-semibold uppercase tracking-[0.06em]">
                  0 Files Uploaded
                </span>
              </div>
              <div className="flex items-center gap-3">
                <span className="flex h-10 w-10 shrink-0 items-center justify-center rounded-full border border-[#2A2A2A]/12 bg-[#FCFCFC]/60">
                  <Cpu className="h-4 w-4" />
                </span>
                <span className="text-[11px] font-semibold uppercase tracking-[0.06em]">
                  Runs in Web Workers
                </span>
              </div>
            </div>
          </div>
        </div>

        <div className="flex flex-col items-start justify-between gap-4 pt-8 text-xs text-[#2A2A2A]/65 sm:flex-row sm:items-center">
          <p>© 2026 ToolNest | 100% Client-Side File Tools</p>
          <p>
            No Login · No Watermarks ·{" "}
            <span className="font-semibold text-[#2A2A2A]/85">
              Developer: Kathir
            </span>
          </p>
          <button
            type="button"
            onClick={scrollToTop}
            className="inline-flex items-center gap-2.5 text-[11px] font-semibold uppercase tracking-[0.08em] text-[#2A2A2A] transition-colors hover:text-[#1D5C30]"
          >
            Back to top
            <span className="flex h-9 w-9 items-center justify-center rounded-full border border-[#2A2A2A]/15 bg-[#FCFCFC]/70">
              <ArrowUp className="h-3.5 w-3.5" />
            </span>
          </button>
        </div>
      </div>
    </footer>
  );
}
