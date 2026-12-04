"use client";

import { useState } from "react";
import Link from "next/link";
import { Plus } from "lucide-react";

const FAQS = [
  {
    q: "Do I need a physical piano?",
    a: "No — play on screen, with any keyboard, or an acoustic piano.",
  },
  {
    q: "How does Wait Mode work?",
    a: "The sheet music pauses until you play each note cleanly.",
  },
  {
    q: "What is inside Method & Technique?",
    a: "Thirty units from 1A to 6E with interactive sheet music and videos.",
  },
  {
    q: "How does SASR sight-reading work?",
    a: "Timed sight-reading challenges score your accuracy and speed from 189 to 1900.",
  },
  {
    q: "Can I cancel or switch anytime?",
    a: "Yes — change plans or cancel anytime from your account settings.",
  },
];

export default function FAQSection() {
  const [openIndex, setOpenIndex] = useState<number | null>(0);

  return (
    <div className="bg-[#050507] px-5 sm:px-8 py-24 md:py-32">
      <div className="max-w-7xl mx-auto grid grid-cols-1 lg:grid-cols-[0.85fr_1.15fr] gap-12 lg:gap-16 items-start text-left">
        {/* Left */}
        <div>
          <p className="font-dm-mono text-[10px] tracking-[0.35em] uppercase text-[#D4AF37] mb-4">
            FAQ
          </p>
          <h2 className="font-playfair text-4xl sm:text-5xl font-bold text-[#F4EFE6] tracking-tight leading-tight">
            Quick <em className="italic text-[#D4AF37] font-semibold">Answers.</em>
          </h2>
          <p className="font-inter text-sm text-[#8F887D] mt-3 mb-8">
            Clarity before your first note.
          </p>
          <Link
            href="/contact-us"
            className="inline-flex items-center gap-2 font-inter text-xs tracking-[0.18em] uppercase font-semibold bg-gradient-to-r from-[#D4AF37] to-[#E8C97A] text-[#050507] rounded-full px-6 py-3 hover:brightness-110 transition-all duration-200 shadow-[0_0_24px_rgba(212,175,55,0.22)] no-underline"
          >
            Contact Support →
          </Link>
        </div>

        {/* Right — Glass Accordion */}
        <div className="rounded-2xl bg-white/[0.025] backdrop-blur-xl border border-white/[0.08] divide-y divide-white/[0.06]">
          {FAQS.map((faq, i) => {
            const isOpen = openIndex === i;
            return (
              <div key={faq.q} className="px-6 py-5">
                <button
                  type="button"
                  onClick={() => setOpenIndex(isOpen ? null : i)}
                  aria-expanded={isOpen}
                  className="w-full flex items-center justify-between gap-4 text-left group"
                >
                  <span
                    className={`font-inter text-[15px] font-medium transition-colors duration-200 ${
                      isOpen
                        ? "text-[#E8C97A]"
                        : "text-[#F4EFE6] group-hover:text-[#E8C97A]"
                    }`}
                  >
                    {faq.q}
                  </span>
                  <span
                    className={`shrink-0 w-7 h-7 rounded-full border border-white/[0.1] bg-white/[0.02] flex items-center justify-center text-[#D4AF37] transition-transform duration-200 ${
                      isOpen ? "rotate-45 border-[#D4AF37]/40" : ""
                    }`}
                  >
                    <Plus className="w-3.5 h-3.5" />
                  </span>
                </button>

                {isOpen && (
                  <p className="font-inter text-sm text-[#8F887D] leading-relaxed mt-3 pr-10">
                    {faq.a}
                  </p>
                )}
              </div>
            );
          })}
        </div>
      </div>
    </div>
  );
}
