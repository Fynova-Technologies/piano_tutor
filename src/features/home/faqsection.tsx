"use client";

import { useState } from "react";
import Link from "next/link";

const FAQS = [
  {
    q: "Do I need a piano to start?",
    a: "No — you can begin with any keyboard or start directly on our interactive on-screen piano. When you're ready to connect an external keyboard, Keynata works with it seamlessly.",
  },
  {
    q: "How does instant practice feedback work?",
    a: "Keynata listens as you play on your keyboard or on screen, checking timing and pitch note by note. In Wait Mode, the score pauses gently until you play each note cleanly.",
  },
  {
    q: "Can I switch plans or cancel anytime?",
    a: "Yes, completely. Upgrade, switch between monthly and annual billing, or cancel anytime from your account settings with no penalties.",
  },
  {
    q: "What genres and levels are covered?",
    a: "Classical, Baroque, Romantic, Jazz, Blues, Folk, and Seasonal repertoire alongside 30 structured Method and Technique units from Level 1A through Level 6E.",
  },
  {
    q: "How does the SASR sight-reading assessment work?",
    a: "The Standard Assessment of Sight Reading gives you timed, progressive music pieces and scores your fluency from 189 to 1900 so you can measure progress over time.",
  },
];

export default function FAQSection() {
  const [open, setOpen] = useState<number | null>(null);

  return (
    <div className="bg-[#0A0A0B] px-6 py-20 md:py-28">
      <div className="max-w-5xl mx-auto">
        <div className="rounded-2xl py-4 md:p-6 grid grid-cols-1 md:grid-cols-[1fr_1.4fr] gap-12 items-start text-left">
          {/* Left Column */}
          <div className="flex flex-col gap-6">
            <div className="flex items-center gap-2.5">
              <div className="w-6 h-px bg-[#C49A3C]" />
              <span className="text-[#C49A3C] text-[10px] tracking-[0.3em] uppercase font-medium">
                QUESTIONS
              </span>
            </div>
            <h2 className="font-playfair text-4xl md:text-5xl font-black text-[#F2ECE0] leading-tight">
              Things
              <br />
              <em className="italic text-[#C49A3C]">People Ask</em>
            </h2>
            <p className="text-[#B9B9B9] text-sm sm:text-base font-light leading-relaxed max-w-[360px]">
              Still unsure? Reach us at{" "}
              <a
                href="mailto:hello@keynata.app"
                className="text-[#C49A3C] hover:underline no-underline"
              >
                hello@keynata.app
              </a>{" "}
              — we reply within 24 hours.
            </p>
            <Link
              href="/contact-us"
              className="self-start no-underline bg-[#D4AF37] hover:bg-[#C49A3C] text-[#151517] text-[11px] tracking-[0.22em] uppercase font-semibold rounded-full px-6 py-3 transition-colors duration-200"
            >
              Contact Support
            </Link>
          </div>

          {/* Right Column — Accordion */}
          <div className="flex flex-col divide-y divide-white/[0.08]">
            {FAQS.map((faq, i) => {
              const isOpen = open === i;
              return (
                <div key={faq.q} className="py-4">
                  <button
                    type="button"
                    aria-expanded={isOpen}
                    onClick={() => setOpen(isOpen ? null : i)}
                    className="w-full flex items-center justify-between gap-4 text-left group"
                  >
                    <span className="text-[#F2ECE0] text-[15px] sm:text-base font-medium group-hover:text-[#C49A3C] transition-colors duration-150">
                      {faq.q}
                    </span>
                    <span
                      className={`shrink-0 w-6 h-6 rounded-full border border-[#C49A3C]/35 flex items-center justify-center transition-transform duration-200 ${
                        isOpen ? "rotate-45 border-[#C49A3C]" : ""
                      }`}
                    >
                      <svg
                        width="10"
                        height="10"
                        viewBox="0 0 10 10"
                        fill="none"
                        className="stroke-[#C49A3C]"
                      >
                        <path
                          d="M5 1v8M1 5h8"
                          strokeWidth="1.2"
                          strokeLinecap="round"
                        />
                      </svg>
                    </span>
                  </button>

                  {isOpen && (
                    <p className="text-[#9A948B] text-sm leading-relaxed mt-3 pr-8">
                      {faq.a}
                    </p>
                  )}
                </div>
              );
            })}
          </div>
        </div>
      </div>
    </div>
  );
}
