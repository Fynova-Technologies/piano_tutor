"use client";

import Hero from "@/features/home/hero";
import MusicLibrarySlider from "@/features/home/musiclibrararyslider";
import FeaturesShowcase from "@/features/home/featureshowcase";
import TestimonialsSection from "@/features/home/testimonial";
import Pricesection from "@/features/home/pricesection";
import FAQSection from "@/features/home/faqsection";
import CTASection from "@/features/home/cta";
import ContactPage from "@/features/home/contactus";
import Footer from "@/features/home/footer";

export default function Home() {
  return (
    <div className="min-h-screen w-full bg-[#0A0A0B] text-[#F2ECE0] antialiased selection:bg-[#D4AF37]/30 selection:text-[#F2ECE0]">
      <Hero />

      <section id="how-it-works" className="scroll-mt-20">
        <MusicLibrarySlider />
      </section>

      <section id="features" className="scroll-mt-20">
        <FeaturesShowcase />
      </section>

      <TestimonialsSection />

      <section id="pricing" className="scroll-mt-20">
        <Pricesection />
      </section>

      <section id="faqs" className="scroll-mt-20">
        <FAQSection />
      </section>

      <CTASection />

      <section id="contact" className="scroll-mt-20">
        <ContactPage />
      </section>

      <Footer />
    </div>
  );
}
