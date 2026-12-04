"use client";

import React, { useState } from "react";
import Link from "next/link";
import dynamic from "next/dynamic";
import { ArrowUpRight } from "lucide-react";

const FeatureSculpture3D = dynamic(
  () => import("@/components/three/FeatureSculpture3D"),
  {
    ssr: false,
    loading: () => (
      <div className="w-full h-full flex items-center justify-center">
        <div className="w-40 h-40 rounded-full border border-[#D4AF37]/20 animate-pulse" />
      </div>
    ),
  }
);

interface CraftPillar {
  num: string;
  label: string;
  title: string;
  line: string;
  metric: string;
  sculptureCaption: string;
  href: string;
}

const PILLARS: CraftPillar[] = [
  {
    num: "01",
    label: "Learn",
    title: "Method & Technique",
    line: "Step-by-step lessons from 1A to 6E with video guides.",
    metric: "415 Lessons",
    sculptureCaption: "6 Progressive Levels",
    href: "/method",
  },
  {
    num: "02",
    label: "Practice",
    title: "Wait Mode",
    line: "Pauses on every note until you play it cleanly.",
    metric: "Learn · Practice · Play",
    sculptureCaption: "Play At Your Own Pace",
    href: "/lessons?id=1&fkid=1&lessonid=1&title=Whole+Notes+%26+Whole+Rests+%2F+Semibreves&file=1A%2FWholenotes.mxl&source=Method-1A&category=method_lesson",
  },
  {
    num: "03",
    label: "Sight-Read",
    title: "Sight-Reading Test",
    line: "Timed sight-reading challenges scored from 189 to 1900.",
    metric: "10 Skill Tiers",
    sculptureCaption: "Sight-Reading Score",
    href: "/sasr",
  },
  {
    num: "04",
    label: "Improve",
    title: "Smart Drills",
    line: "Turns missed notes into short focused practice drills.",
    metric: "Instant Feedback",
    sculptureCaption: "Targeted Practice",
    href: "/ai-analysis",
  },
];

export default function FeaturesShowcase() {
  const [activeIndex, setActiveIndex] = useState(0);
  const current = PILLARS[activeIndex];

  return (
    <section className="relative bg-[#050507] border-t border-white/[0.06] py-24 md:py-32 px-6 text-left">
      <div className="max-w-7xl mx-auto">
        {/* Minimal Editorial Header */}
        <div className="mb-14 md:mb-18">
          <p className="font-dm-mono text-[10px] tracking-[0.3em] uppercase text-[#D4AF37] mb-3">
            The Craft
          </p>
          <h2 className="font-playfair text-4xl sm:text-5xl md:text-6xl font-bold text-[#F4EFE6] leading-[1.02] tracking-tight">
            Four Pillars.{" "}
            <span className="italic font-semibold text-[#D4AF37]">Zero Friction.</span>
          </h2>
        </div>

        {/* Split Stage: Sticky 3D Sculpture (Left) + Minimal Interactive Index (Right) */}
        <div className="grid grid-cols-1 lg:grid-cols-12 gap-8 lg:gap-12 items-center">
          {/* 3D WebGL Sculpture Stage */}
          <div className="lg:col-span-6">
            <div className="relative aspect-[4/3] sm:aspect-square max-h-[540px] w-full rounded-[28px] overflow-hidden border border-white/[0.08] bg-[#09090D] shadow-[0_24px_80px_rgba(0,0,0,0.65)]">
              {/* Subtle Gold Radial Studio Backdrop */}
              <div
                className="absolute inset-0 pointer-events-none"
                style={{
                  background:
                    "radial-gradient(circle at 50% 48%, rgba(212,175,55,0.16) 0%, rgba(12,12,18,0.2) 52%, rgba(5,5,7,0.9) 100%)",
                }}
              />

              <FeatureSculpture3D activeIndex={activeIndex} />

              {/* Top-left Index Badge */}
              <div className="absolute top-5 left-5 pointer-events-none flex items-center gap-2 rounded-full border border-white/10 bg-[#050507]/75 backdrop-blur-md px-3.5 py-1.5">
                <span className="font-dm-mono text-[10px] tracking-[0.22em] text-[#D4AF37]">
                  {current.num} / 04
                </span>
                <span className="h-3 w-px bg-white/15" />
                <span className="font-dm-mono text-[10px] tracking-[0.16em] uppercase text-[#D6CEC2]">
                  {current.label}
                </span>
              </div>

              {/* Bottom Caption Pill */}
              <div className="absolute bottom-5 inset-x-5 pointer-events-none flex items-center justify-between rounded-2xl border border-white/[0.08] bg-[#050507]/75 backdrop-blur-md px-4 py-3">
                <span className="font-inter text-xs font-medium text-[#F4EFE6]">
                  {current.sculptureCaption}
                </span>
                <span className="font-dm-mono text-[10px] tracking-[0.18em] text-[#D4AF37] uppercase">
                  {current.metric}
                </span>
              </div>
            </div>
          </div>

          {/* Minimal Interactive Pillar List */}
          <div className="lg:col-span-6 flex flex-col divide-y divide-white/[0.08] border-y border-white/[0.08]">
            {PILLARS.map((pillar, idx) => {
              const isActive = idx === activeIndex;
              return (
                <div
                  key={pillar.num}
                  onMouseEnter={() => setActiveIndex(idx)}
                  onClick={() => setActiveIndex(idx)}
                  className={`group cursor-pointer py-6 sm:py-7 px-4 sm:px-5 transition-all duration-300 ${
                    isActive
                      ? "bg-white/[0.03]"
                      : "hover:bg-white/[0.015]"
                  }`}
                >
                  <div className="flex items-start justify-between gap-4">
                    <div className="flex items-start gap-4 sm:gap-5">
                      <span
                        className={`font-dm-mono text-xs pt-1.5 transition-colors ${
                          isActive ? "text-[#D4AF37]" : "text-[#5C574F]"
                        }`}
                      >
                        {pillar.num}
                      </span>
                      <div>
                        <h3
                          className={`font-playfair text-2xl sm:text-3xl font-semibold tracking-tight transition-colors ${
                            isActive ? "text-[#F4EFE6]" : "text-[#9C9488] group-hover:text-[#F4EFE6]"
                          }`}
                        >
                          {pillar.title}
                        </h3>
                        <p className="mt-1.5 font-inter text-xs sm:text-sm text-[#8F887D] max-w-md leading-relaxed">
                          {pillar.line}
                        </p>
                      </div>
                    </div>

                    <Link
                      href={pillar.href}
                      onClick={(e) => e.stopPropagation()}
                      aria-label={`Explore ${pillar.title}`}
                      className={`shrink-0 mt-1 flex h-10 w-10 items-center justify-center rounded-full border transition-all duration-200 ${
                        isActive
                          ? "border-[#D4AF37] bg-[#D4AF37] text-[#050507]"
                          : "border-white/15 text-[#8F887D] group-hover:border-[#D4AF37]/60 group-hover:text-[#E8C97A]"
                      }`}
                    >
                      <ArrowUpRight className="w-4 h-4" />
                    </Link>
                  </div>
                </div>
              );
            })}
          </div>
        </div>
      </div>
    </section>
  );
}
