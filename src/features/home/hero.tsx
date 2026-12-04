"use client";

import React, { useState } from "react";
import Link from "next/link";
import dynamic from "next/dynamic";
import { Volume2, VolumeX, Play, ArrowUpRight, Sparkles } from "lucide-react";
import { useVideoModal } from "@/features/components/videomodalprovider";
import type { PlayedKeyEvent } from "@/components/three/HeroPiano3D";

const HeroPiano3D = dynamic(() => import("@/components/three/HeroPiano3D"), {
  ssr: false,
  loading: () => (
    <div
      className="absolute inset-0 bg-[#050507]"
      style={{
        background:
          "radial-gradient(ellipse 65% 45% at 50% 65%, rgba(212,175,55,0.12) 0%, rgba(5,5,7,1) 75%)",
      }}
    />
  ),
});

export default function Hero() {
  const { openVideo } = useVideoModal();
  const [soundEnabled, setSoundEnabled] = useState(true);
  const [lastPlayed, setLastPlayed] = useState<PlayedKeyEvent | null>(null);

  return (
    <section className="relative h-[100dvh] min-h-[720px] max-h-[1080px] w-full overflow-hidden bg-[#050507] flex flex-col justify-between">
      {/* Interactive 3D Concert Grand Keybed (full-bleed WebGL canvas) */}
      <HeroPiano3D soundEnabled={soundEnabled} onNotePlayed={setLastPlayed} />

      {/* Cinematic top & bottom vignette — pointer-events-none so 3D keys stay 100% clickable */}
      <div
        className="absolute inset-0 z-[2] pointer-events-none"
        style={{
          background: `
            radial-gradient(ellipse 58% 42% at 50% 18%, rgba(212,175,55,0.11) 0%, transparent 70%),
            linear-gradient(to bottom, rgba(5,5,7,0.82) 0%, rgba(5,5,7,0.34) 34%, rgba(5,5,7,0.0) 58%, rgba(5,5,7,0.85) 100%)
          `,
        }}
      />

      {/* Top Editorial Content — positioned in upper stage so 3D keybed gleams unobstructed below */}
      <div className="relative z-10 pointer-events-none flex flex-col items-center text-center pt-12 sm:pt-16 md:pt-20 px-6">
        <div className="inline-flex items-center gap-2.5 rounded-full border border-[#D4AF37]/25 bg-[#0A0A0E]/60 backdrop-blur-md px-4 py-1.5 mb-5">
          <span className="h-1.5 w-1.5 rounded-full bg-[#D4AF37] shadow-[0_0_8px_#D4AF37]" />
          <span className="font-dm-mono text-[10px] tracking-[0.28em] uppercase text-[#E8C97A]">
            KEYNATA
          </span>
        </div>

        <h1 className="font-playfair font-bold tracking-[-0.025em] leading-[0.94] text-[#F4EFE6] text-[clamp(3.1rem,8.4vw,6.4rem)] drop-shadow-[0_12px_40px_rgba(0,0,0,0.7)]">
          PLAY.{" "}
          <span className="italic font-semibold text-transparent bg-clip-text bg-gradient-to-r from-[#F3DC8F] via-[#D4AF37] to-[#A6822A]">
            FEEL.
          </span>{" "}
          MASTER.
        </h1>

        <p className="mt-4 font-inter text-sm sm:text-base text-[#C4BCB0] tracking-[0.02em] max-w-md">
          Touch the keys. Feel the music.
        </p>

        {/* Clean Dual CTAs */}
        <div className="mt-7 pointer-events-auto flex flex-wrap items-center justify-center gap-3">
          <Link
            href="/dashboard"
            className="group no-underline inline-flex items-center gap-2 rounded-full bg-gradient-to-r from-[#E6C56A] to-[#C49A3C] text-[#070709] font-inter text-xs font-semibold tracking-[0.2em] uppercase px-7 py-3.5 shadow-[0_10px_34px_rgba(212,175,55,0.34)] hover:shadow-[0_14px_42px_rgba(212,175,55,0.52)] hover:-translate-y-0.5 transition-all duration-200"
          >
            Start Free
            <ArrowUpRight className="w-3.5 h-3.5 transition-transform group-hover:translate-x-0.5 group-hover:-translate-y-0.5" />
          </Link>

          <button
            type="button"
            onClick={() => openVideo("demo")}
            className="inline-flex items-center gap-2 rounded-full border border-white/20 bg-white/[0.04] backdrop-blur-md text-[#F4EFE6] font-inter text-xs font-medium tracking-[0.2em] uppercase px-6 py-3.5 hover:border-[#D4AF37]/60 hover:bg-white/[0.08] transition-all duration-200"
          >
            <Play className="w-3 h-3 fill-[#D4AF37] text-[#D4AF37]" />
            Watch Film
          </button>
        </div>
      </div>

      {/* Bottom Interactive Telemetry Bar — sits subtly along bottom edge without blocking keys */}
      <div className="relative z-10 pointer-events-none w-full max-w-7xl mx-auto px-6 pb-6 sm:pb-8 flex items-center justify-between gap-4">
        {/* Live Key Readout */}
        <div className="flex items-center gap-2.5 rounded-full border border-white/10 bg-[#08080B]/70 backdrop-blur-md px-3.5 py-1.5">
          <Sparkles className="w-3.5 h-3.5 text-[#D4AF37]" />
          <span className="font-dm-mono text-[11px] tracking-[0.14em] text-[#D6CEC2]">
            {lastPlayed ? `♪ ${lastPlayed.noteName}` : "Click any key"}
          </span>
        </div>

        {/* Center Minimal Scroll Cue (desktop) */}
        <a
          href="#craft"
          className="hidden md:inline-flex pointer-events-auto no-underline items-center gap-2 font-dm-mono text-[10px] tracking-[0.28em] uppercase text-[#8F887D] hover:text-[#E8C97A] transition-colors"
        >
          <span>Scroll</span>
          <span className="inline-block animate-bounce">↓</span>
        </a>

        {/* Sound Toggle */}
        <button
          type="button"
          onClick={() => setSoundEnabled((prev) => !prev)}
          className="pointer-events-auto inline-flex items-center gap-2 rounded-full border border-white/15 bg-[#08080B]/75 backdrop-blur-md px-3.5 py-1.5 font-dm-mono text-[10px] tracking-[0.2em] uppercase text-[#E8C97A] hover:border-[#D4AF37]/60 transition-colors"
          aria-label={soundEnabled ? "Mute 3D piano audio" : "Enable 3D piano audio"}
        >
          {soundEnabled ? (
            <>
              <Volume2 className="w-3.5 h-3.5" />
              <span>Sound On</span>
            </>
          ) : (
            <>
              <VolumeX className="w-3.5 h-3.5 text-[#8F887D]" />
              <span className="text-[#8F887D]">Muted</span>
            </>
          )}
        </button>
      </div>
    </section>
  );
}
