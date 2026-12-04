"use client";

import Link from "next/link";

export default function CTASection() {
  return (
    <section className="bg-[#050507] border-t border-white/[0.06] px-5 sm:px-8 py-24 md:py-32">
      <div className="max-w-7xl mx-auto">
        <div
          className="relative overflow-hidden rounded-3xl border border-white/[0.08] bg-white/[0.025] backdrop-blur-xl px-6 py-20 sm:py-24 text-center flex flex-col items-center"
          style={{
            backgroundImage:
              "radial-gradient(ellipse 70% 60% at 50% 0%, rgba(212,175,55,0.16), transparent 72%)",
          }}
        >
          <p className="font-dm-mono text-[10px] tracking-[0.35em] uppercase text-[#D4AF37] mb-5">
            BEGIN NOW
          </p>

          <h2 className="font-playfair text-4xl sm:text-6xl font-bold text-[#F4EFE6] tracking-tight leading-tight">
            Play Your <em className="italic text-[#D4AF37] font-semibold">First Note.</em>
          </h2>

          <p className="font-inter text-sm sm:text-base text-[#8F887D] mt-4 mb-9 max-w-md">
            Any piano, keyboard, or right on screen.
          </p>

          <Link
            href="/dashboard"
            className="inline-flex items-center justify-center font-inter text-xs tracking-[0.2em] uppercase font-semibold bg-gradient-to-r from-[#D4AF37] to-[#E8C97A] text-[#050507] rounded-full px-9 py-4 hover:brightness-110 transition-all duration-200 shadow-[0_0_32px_rgba(212,175,55,0.32)] no-underline"
          >
            Start Free →
          </Link>
        </div>
      </div>
    </section>
  );
}
