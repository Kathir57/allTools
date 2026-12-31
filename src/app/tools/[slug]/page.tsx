import { Suspense } from "react";
import type { Metadata } from "next";
import { notFound } from "next/navigation";
import { Navbar } from "@/components/Navbar";
import { Footer } from "@/components/Footer";
import { ToolRenderer } from "@/components/tools/ToolRenderer";
import { TOOLS, getToolBySlug } from "@/lib/tools";

export function generateStaticParams() {
  return TOOLS.map((tool) => ({ slug: tool.slug }));
}

export async function generateMetadata({
  params,
}: {
  params: Promise<{ slug: string }>;
}): Promise<Metadata> {
  const { slug } = await params;
  const tool = getToolBySlug(slug);
  if (!tool) {
    return { title: "Tool Not Found — ToolNest" };
  }
  return {
    title: `${tool.name} — Free Browser Tool | ToolNest`,
    description: tool.description,
  };
}

async function ToolSlugContent({
  params,
}: {
  params: Promise<{ slug: string }>;
}) {
  const { slug } = await params;
  const tool = getToolBySlug(slug);

  if (!tool) {
    notFound();
  }

  return <ToolRenderer tool={tool} />;
}

export default function ToolSlugPage({
  params,
}: {
  params: Promise<{ slug: string }>;
}) {
  return (
    <div className="flex min-h-screen flex-col bg-[#FCFCFC] text-[#2A2A2A]">
      <Navbar />
      <main className="flex-1">
        <Suspense
          fallback={
            <div className="mx-auto max-w-[1200px] px-5 py-14 text-sm text-[#2A2A2A]/60 sm:px-8">
              Loading tool...
            </div>
          }
        >
          <ToolSlugContent params={params} />
        </Suspense>
      </main>
      <Footer />
    </div>
  );
}
