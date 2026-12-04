"use client";

import Image from "next/image";
import Link from "next/link";
import { useVideoModal } from "@/features/components/videomodalprovider";

const HERO_STATS = [
  { value: "12,400", label: "ACTIVE\nSTUDENTS" },
  { value: "400+", label: "LESSONS\nAVAILABLE" },
  { value: "98%", label: "SATISFACTION\nRATE" },
  { value: "10K+", label: "MUSIC\nLIBRARY" },
];

export default function Hero() {
  const { openVideo } = useVideoModal();

  return (
    <>
      <section className="relative min-h-[max(620px,calc(100dvh-72px))] flex flex-col items-center justify-center text-center overflow-hidden bg-[#0A0A0B] px-4 pt-14 pb-24 sm:pb-32">
        {/* Grand Piano Keys Background */}
        <PianoBackground />

        {/* Subtle Top Gold Halo */}
        <div
          aria-hidden="true"
          className="absolute inset-0 z-[3] pointer-events-none"
          style={{
            background:
              "radial-gradient(ellipse 58% 38% at 50% 6%, rgba(196,154,60,0.13) 0%, transparent 72%)",
          }}
        />

        {/* Hero Copy & CTAs */}
        <div className="relative z-10 flex flex-col items-center w-full max-w-4xl">
          {/* Ornamental Gold Diamond Divider */}
          <div className="flex items-center gap-3 mb-4">
            <div className="w-12 sm:w-16 h-px bg-[#C49A3C]/70" />
            <div className="w-1.5 h-1.5 bg-[#C49A3C] rotate-45" />
            <div className="w-12 sm:w-16 h-px bg-[#C49A3C]/70" />
          </div>

          {/* Subtitle Eyebrow */}
          <p className="text-[#C49A3C] text-[10px] sm:text-[11px] font-medium tracking-[0.28em] sm:tracking-[0.34em] uppercase mb-6 sm:mb-7">
            EST. 2026 · CLASSICAL &amp; CONTEMPORARY
          </p>

          {/* Stacked Playfair Display Black Headline */}
          <h1 className="font-playfair font-black leading-[0.95] tracking-[-0.02em] mb-6 sm:mb-7 drop-shadow-[0_10px_32px_rgba(0,0,0,0.65)]">
            <span className="block text-[#F2ECE0] text-[clamp(3.1rem,9.8vw,6.25rem)]">
              MASTER
            </span>
            <span className="block text-[#E0D5BF] italic text-[clamp(3.1rem,9.8vw,6.25rem)]">
              PIANO.
            </span>
            <span className="block text-[#C49A3C] text-[clamp(3.1rem,9.8vw,6.25rem)]">
              ANYTIME.
            </span>
          </h1>

          {/* Subtitle Copy */}
          <p className="text-[#EAE4D8] text-[15px] sm:text-[17px] tracking-[0.015em] font-normal max-w-[540px] leading-relaxed mb-8 sm:mb-9">
            From your very first note to concert-level repertoire — Keynata
            adapts to your pace, your taste, and your schedule. No metronome
            anxiety required.
          </p>

          {/* Dual CTA Pills */}
          <div className="flex flex-col sm:flex-row items-center justify-center gap-3.5 sm:gap-4 w-full sm:w-auto">
            <Link
              href="/dashboard"
              className="w-full sm:w-auto no-underline bg-[#D4AF37] hover:bg-[#C49A3C] text-[#151517] text-xs sm:text-[13px] tracking-[0.22em] uppercase font-semibold rounded-full px-9 py-3.5 transition-all duration-200 shadow-[0_6px_26px_rgba(212,175,55,0.3)] hover:-translate-y-px"
            >
              GET STARTED
            </Link>
            <button
              type="button"
              onClick={() => openVideo("demo")}
              className="w-full sm:w-auto border border-white/45 bg-[#0A0A0B]/75 backdrop-blur-xs text-[#F2ECE0] text-xs sm:text-[13px] tracking-[0.22em] uppercase font-medium rounded-full px-8 py-3.5 hover:bg-[#0A0A0B]/90 hover:border-white/75 transition-all duration-200 flex items-center justify-center gap-2.5"
            >
              <span aria-hidden="true" className="text-[9px]">▶</span>
              <span>WATCH DEMO</span>
            </button>
          </div>
        </div>
      </section>

      {/* Figma STATS BAR (105:5296) */}
      <section aria-label="Platform highlights" className="bg-[#0D0D0F] border-y border-white/[0.08]">
        <div className="max-w-5xl mx-auto grid grid-cols-2 sm:grid-cols-4 sm:divide-x divide-white/[0.08]">
          {HERO_STATS.map((stat, idx) => (
            <div
              key={stat.label}
              className={`flex flex-col items-center justify-center py-7 sm:py-9 px-4 gap-2 ${
                idx % 2 === 0 ? "border-r sm:border-r-0 border-white/[0.08]" : ""
              } ${idx < 2 ? "border-b sm:border-b-0 border-white/[0.08]" : ""}`}
            >
              <span className="font-bold text-3xl sm:text-[36px] text-[#F2ECE0] tracking-tight leading-none">
                {stat.value}
              </span>
              <span className="text-[#8E887E] text-[10px] sm:text-[11px] tracking-[0.22em] uppercase text-center leading-relaxed whitespace-pre-line">
                {stat.label}
              </span>
            </div>
          ))}
        </div>
      </section>
    </>
  );
}

function PianoBackground() {
  return (
    <div className="absolute inset-0 z-0 bg-[#0A0A0B] overflow-hidden">
      <Image
        src="/assets/image3.png"
        alt="Grand piano keys"
        fill
        priority
        sizes="100vw"
        className="object-cover object-bottom blur-[2px] scale-[1.02]"
      />
      {/* Upper blur layer fading smoothly into crisp keys at the bottom */}
      <div
        aria-hidden="true"
        className="absolute inset-0"
        style={{
          backdropFilter: "blur(8px)",
          WebkitBackdropFilter: "blur(8px)",
          maskImage: "linear-gradient(to bottom, black 0%, black 50%, transparent 80%)",
          WebkitMaskImage: "linear-gradient(to bottom, black 0%, black 50%, transparent 80%)",
        }}
      />
      {/* Obsidian vignette for crisp headline & subtitle contrast */}
      <div
        aria-hidden="true"
        className="absolute inset-0"
        style={{
          background: `
            radial-gradient(ellipse 68% 48% at 50% 48%, rgba(10,10,11,0.72) 0%, rgba(10,10,11,0.28) 65%, transparent 100%),
            linear-gradient(to bottom, rgba(10,10,11,0.94) 0%, rgba(10,10,11,0.82) 44%, rgba(10,10,11,0.42) 72%, rgba(10,10,11,0.14) 100%)
          `,
        }}
      />
    </div>
  );
}
