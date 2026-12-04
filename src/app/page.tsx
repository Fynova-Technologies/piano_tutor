"use client";

import Hero from "@/features/home/hero";
import FeaturesShowcase from "@/features/home/featureshowcase";
import MusicLibrarySlider from "@/features/home/musiclibrararyslider";
import TestimonialsSection from "@/features/home/testimonial";
import Pricesection from "@/features/home/pricesection";
import FAQSection from "@/features/home/faqsection";
import ContactPage from "@/features/home/contactus";
import CTASection from "@/features/home/cta";
import Footer from "@/features/home/footer";

export default function Home() {
  return (
    <div className="min-h-screen w-full bg-[#050507] text-[#F4EFE6] antialiased selection:bg-[#D4AF37]/30 selection:text-[#F4EFE6]">
      <Hero />

      <section id="craft" className="scroll-mt-20 border-t border-white/[0.06]">
        <div id="features" className="scroll-mt-20" />
        <FeaturesShowcase />
      </section>

      <section id="repertoire" className="scroll-mt-20 border-t border-white/[0.06]">
        <div id="how-it-works" className="scroll-mt-20" />
        <MusicLibrarySlider />
      </section>

      <section className="border-t border-white/[0.06]">
        <TestimonialsSection />
      </section>

      <section id="pricing" className="scroll-mt-20 border-t border-white/[0.06]">
        <Pricesection />
      </section>

      <section id="faqs" className="scroll-mt-20 border-t border-white/[0.06]">
        <FAQSection />
      </section>

      <section id="contact" className="scroll-mt-20 border-t border-white/[0.06]">
        <ContactPage />
      </section>

      <CTASection />
      <Footer />
    </div>
  );
}
