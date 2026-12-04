"use client";

import Link from "next/link";

export default function CTASection() {
  return (
    <section className="bg-[#0A0A0B] border-t border-white/[0.06] px-6 py-16 md:py-20">
      <div className="max-w-5xl mx-auto border border-[#C49A3C]/20 rounded-2xl p-6 sm:p-10 bg-[radial-gradient(ellipse_at_center,#C49A3C14_0%,#C49A3C00_70%)]">
        <div className="rounded-xl py-12 sm:py-16 px-4 flex flex-col items-center text-center">
          <h2 className="font-playfair font-black text-[#F2ECE0] leading-[0.95] mb-4">
            <span className="block text-5xl sm:text-6xl md:text-7xl tracking-tight uppercase">
              Your First
            </span>
            <span className="block text-5xl sm:text-6xl md:text-7xl tracking-tight uppercase italic text-[#C49A3C]">
              Note
            </span>
            <span className="block text-5xl sm:text-6xl md:text-7xl tracking-tight uppercase">
              Awaits.
            </span>
          </h2>

          <p className="text-[#B9B9B9] text-sm leading-relaxed max-w-md mt-4 mb-8">
            Join 12,400 students who chose to stop waiting and start playing.
            Your 14-day free trial includes full access to every lesson, tool,
            and repertoire piece.
          </p>

          <Link
            href="/dashboard"
            className="no-underline bg-[#D4AF37] hover:bg-[#C49A3C] text-[#151517] text-xs sm:text-[13px] tracking-[0.25em] uppercase font-semibold rounded-full px-10 py-3.5 transition-colors duration-200 shadow-[0_6px_24px_rgba(212,175,55,0.28)]"
          >
            GET STARTED
          </Link>
        </div>
      </div>
    </section>
  );
}
