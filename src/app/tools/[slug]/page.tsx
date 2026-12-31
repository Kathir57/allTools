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

export default async function ToolSlugPage({
  params,
}: {
  params: Promise<{ slug: string }>;
}) {
  const { slug } = await params;
  const tool = getToolBySlug(slug);

  if (!tool) {
    notFound();
  }

  return (
    <div className="flex min-h-screen flex-col bg-[#FCFCFC] text-[#2A2A2A]">
      <Navbar />
      <main className="flex-1">
        <ToolRenderer tool={tool} />
      </main>
      <Footer />
    </div>
  );
}
