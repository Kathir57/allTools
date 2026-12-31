import { Navbar } from "@/components/Navbar";
import { Footer } from "@/components/Footer";
import {
  CategoryCardsSection,
  ClosingCtaSection,
  CountUpSection,
  HeroSection,
  HowItWorksSection,
  PopularToolsCarousel,
  QuickActionCardSection,
} from "@/components/HomeSections";

export default function HomePage() {
  return (
    <div className="flex min-h-screen flex-col bg-[#FCFCFC] text-[#2A2A2A]">
      <Navbar />
      <main className="flex-1">
        <HeroSection />
        <CategoryCardsSection />
        <CountUpSection />
        <QuickActionCardSection />
        <PopularToolsCarousel />
        <HowItWorksSection />
        <ClosingCtaSection />
      </main>
      <Footer />
    </div>
  );
}
