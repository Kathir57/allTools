import { Suspense } from "react";
import Link from "next/link";
import { Navbar } from "@/components/Navbar";
import { Footer } from "@/components/Footer";
import { ToolsGridAnimated } from "@/components/ToolsGridAnimated";
import { CATEGORY_META, TOOLS, type ToolCategory } from "@/lib/tools";

const CATEGORIES: { id: ToolCategory | "all"; label: string }[] = [
  { id: "all", label: `All Tools (${TOOLS.length})` },
  { id: "image", label: "Image" },
  { id: "print", label: "Print & ID" },
  { id: "pdf", label: "PDF" },
  { id: "excel", label: "Excel & Data" },
  { id: "text", label: "Text" },
  { id: "dev", label: "Developer" },
];

async function ToolsDirectoryContent({
  searchParams,
}: {
  searchParams: Promise<{ category?: string; q?: string }>;
}) {
  const { category, q } = await searchParams;
  const activeCategory =
    category && category in CATEGORY_META ? (category as ToolCategory) : "all";
  const query = (q ?? "").trim().toLowerCase();

  const visibleTools = TOOLS.filter((t) => {
    const matchCat = activeCategory === "all" || t.category === activeCategory;
    const matchQuery =
      !query ||
      t.name.toLowerCase().includes(query) ||
      t.description.toLowerCase().includes(query) ||
      t.tags.some((tag) => tag.toLowerCase().includes(query));
    return matchCat && matchQuery;
  });

  return (
    <div className="mx-auto max-w-[1280px] px-5 sm:px-8">
      <div className="flex flex-col justify-between gap-6 md:flex-row md:items-end">
        <div className="max-w-2xl">
          <span className="inline-flex items-center rounded-full bg-[#E6FAEC] px-4 py-1.5 text-xs font-semibold text-[#1D5C30]">
            {TOOLS.length} Free Browser Tools · 0 Uploads
          </span>
          <h1 className="font-display mt-4 text-4xl font-extrabold tracking-[-0.02em] text-[#2A2A2A] sm:text-5xl">
            {activeCategory === "all"
              ? "All ToolNest Tools"
              : CATEGORY_META[activeCategory].title}
          </h1>
          <p className="mt-3 text-base leading-relaxed text-[#2A2A2A]/70">
            {activeCategory === "all"
              ? "Every image, print, PDF, Excel, text, and developer tool runs locally in your browser with zero file uploads."
              : CATEGORY_META[activeCategory].description}
          </p>
        </div>

        <form action="/tools" method="GET" className="w-full md:w-72">
          {activeCategory !== "all" && (
            <input type="hidden" name="category" value={activeCategory} />
          )}
          <input
            type="search"
            name="q"
            defaultValue={q ?? ""}
            placeholder={`Search ${TOOLS.length} tools...`}
            className="h-11 w-full rounded-full border border-[#2A2A2A]/15 bg-[#FCFCFC] px-5 text-sm transition-shadow focus:border-[#39DA68] focus:shadow-[0_0_0_3px_rgba(57,218,104,0.18)] focus:outline-none"
          />
        </form>
      </div>

      <div className="mt-8 flex flex-wrap gap-2">
        {CATEGORIES.map((cat) => {
          const isActive = activeCategory === cat.id;
          const href =
            cat.id === "all" ? "/tools" : `/tools?category=${cat.id}`;
          return (
            <Link
              key={cat.id}
              href={href}
              className={`inline-flex h-10 items-center rounded-full border px-4 text-xs font-semibold uppercase tracking-[0.06em] transition-all duration-200 hover:-translate-y-0.5 active:scale-95 ${
                isActive
                  ? "border-[#39DA68] bg-[#39DA68] text-[#142619]"
                  : "border-[#2A2A2A]/12 bg-[#FCFCFC] text-[#2A2A2A]/80 hover:bg-[#F6E4CC]/60"
              }`}
            >
              {cat.label}
            </Link>
          );
        })}
      </div>

      <ToolsGridAnimated
        tools={visibleTools}
        activeCategory={`${activeCategory}-${query}`}
      />
    </div>
  );
}

export default function ToolsDirectoryPage({
  searchParams,
}: {
  searchParams: Promise<{ category?: string; q?: string }>;
}) {
  return (
    <div className="flex min-h-screen flex-col bg-[#FCFCFC] text-[#2A2A2A]">
      <Navbar />
      <main className="flex-1 bg-gradient-to-b from-[#FCFCFC] via-[#FAF6EE]/55 to-[#FCFCFC] py-14 sm:py-20">
        <Suspense
          fallback={
            <div className="mx-auto max-w-[1280px] px-5 py-12 text-sm text-[#2A2A2A]/60 sm:px-8">
              Loading tools...
            </div>
          }
        >
          <ToolsDirectoryContent searchParams={searchParams} />
        </Suspense>
      </main>
      <Footer />
    </div>
  );
}
