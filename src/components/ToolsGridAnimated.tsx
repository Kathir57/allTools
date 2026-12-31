"use client";

import Link from "next/link";
import { motion } from "framer-motion";
import {
  ArrowUpRight,
  Code2,
  FileSpreadsheet,
  FileText,
  Image as ImageIcon,
  Printer,
  Type,
} from "lucide-react";
import type { ToolCategory, ToolItem } from "@/lib/tools";

const CATEGORY_ICON: Record<ToolCategory, typeof ImageIcon> = {
  image: ImageIcon,
  pdf: FileText,
  print: Printer,
  excel: FileSpreadsheet,
  text: Type,
  dev: Code2,
};

export function ToolsGridAnimated({
  tools,
  activeCategory,
}: {
  tools: ToolItem[];
  activeCategory: string;
}) {
  return (
    <div
      key={activeCategory}
      className="mt-10 grid gap-6 md:grid-cols-2 lg:grid-cols-3"
    >
      {tools.map((tool, idx) => {
        const Icon = CATEGORY_ICON[tool.category];
        return (
          <motion.div
            key={tool.slug}
            initial={{ opacity: 0, y: 26, scale: 0.94 }}
            animate={{ opacity: 1, y: 0, scale: 1 }}
            whileHover={{ y: -6, scale: 1.018 }}
            whileTap={{ scale: 0.98 }}
            transition={{
              type: "spring",
              stiffness: 320,
              damping: 20,
              delay: Math.min(idx, 12) * 0.045,
            }}
          >
            <Link
              href={`/tools/${tool.slug}`}
              className="group flex h-full flex-col justify-between rounded-[24px] border border-[#2A2A2A]/10 bg-[#FCFCFC] p-7 transition-colors duration-300 hover:border-[#39DA68]/50 hover:bg-gradient-to-b hover:from-[#F6E4CC]/75 hover:to-[#F6F0E4]/45"
            >
              <div>
                <div className="flex items-center justify-between">
                  <span className="flex h-11 w-11 items-center justify-center rounded-full border border-[#2A2A2A]/10 bg-[#FCFCFC] text-[#2A2A2A] transition-transform duration-300 group-hover:scale-110 group-hover:bg-[#2A2A2A] group-hover:text-white">
                    <Icon className="h-5 w-5" />
                  </span>
                  <span className="rounded-full bg-[#E6FAEC] px-3 py-1 text-[11px] font-semibold text-[#1D5C30]">
                    Ready
                  </span>
                </div>

                <h2 className="font-display mt-6 text-2xl font-extrabold text-[#2A2A2A]">
                  {tool.name}
                </h2>
                <p className="mt-2.5 text-sm leading-relaxed text-[#2A2A2A]/70">
                  {tool.description}
                </p>
              </div>

              <div className="mt-8 flex items-center justify-between pt-3">
                <div className="flex flex-wrap gap-1.5">
                  {tool.tags.map((tag) => (
                    <span
                      key={tag}
                      className="rounded-full bg-[#F6F0E4] px-2.5 py-1 text-[11px] font-medium text-[#2A2A2A]/75"
                    >
                      {tag}
                    </span>
                  ))}
                </div>
                <span className="flex h-10 w-10 shrink-0 items-center justify-center rounded-full border border-[#2A2A2A]/12 bg-[#FCFCFC] text-[#2A2A2A] transition-all duration-300 group-hover:rotate-12 group-hover:scale-110 group-hover:border-[#39DA68] group-hover:bg-[#39DA68] group-hover:text-[#142619]">
                  <ArrowUpRight className="h-4 w-4" />
                </span>
              </div>
            </Link>
          </motion.div>
        );
      })}
    </div>
  );
}
