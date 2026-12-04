"use client";

import { useEffect, useMemo, useRef, useState } from "react";
import { useRouter } from "next/navigation";
import Link from "next/link";
import { ChevronLeft, ChevronRight } from "lucide-react";
import type { AccessTier, LibrarySong } from "@/types/keynata";

const GENRE_SLEEVE_PALETTE: Record<string, { bg: string; accent: string; label: string }> = {
  baroque: {
    bg: "radial-gradient(circle at 25% 20%, rgba(212,175,55,0.22), rgba(14,12,10,0.98) 72%)",
    accent: "#E8C97A",
    label: "BAROQUE",
  },
  classical: {
    bg: "radial-gradient(circle at 75% 22%, rgba(232,201,122,0.2), rgba(10,10,14,0.98) 74%)",
    accent: "#D4AF37",
    label: "CLASSICAL",
  },
  romantic: {
    bg: "radial-gradient(circle at 30% 25%, rgba(180,108,82,0.22), rgba(12,9,12,0.98) 74%)",
    accent: "#E3B892",
    label: "ROMANTIC",
  },
  ragtime_jazz: {
    bg: "radial-gradient(circle at 70% 25%, rgba(196,154,60,0.24), rgba(9,11,16,0.98) 72%)",
    accent: "#F0D182",
    label: "RAGTIME",
  },
  etude_technique: {
    bg: "radial-gradient(circle at 50% 20%, rgba(142,162,196,0.18), rgba(9,10,14,0.98) 74%)",
    accent: "#C8D4E8",
    label: "ÉTUDE",
  },
  sight_reading: {
    bg: "radial-gradient(circle at 40% 20%, rgba(92,168,136,0.18), rgba(8,12,12,0.98) 74%)",
    accent: "#A8E0C8",
    label: "SIGHT-READ",
  },
  seasonal: {
    bg: "radial-gradient(circle at 65% 22%, rgba(212,175,55,0.24), rgba(14,10,11,0.98) 74%)",
    accent: "#F2D98D",
    label: "SEASONAL",
  },
  folk_traditional: {
    bg: "radial-gradient(circle at 35% 24%, rgba(192,158,104,0.2), rgba(11,10,9,0.98) 74%)",
    accent: "#DFC293",
    label: "TRADITIONAL",
  },
};

function composerMonogram(composer: string): string {
  const parts = composer
    .replace(/[^a-zA-Z\s]/g, " ")
    .trim()
    .split(/\s+/)
    .filter(Boolean);
  if (parts.length === 0) return "K";
  if (parts.length === 1) return parts[0].slice(0, 2).toUpperCase();
  return `${parts[0][0]}${parts[parts.length - 1][0]}`.toUpperCase();
}

type FilterTier = "all" | AccessTier;

const FILTER_OPTIONS: { id: FilterTier; label: string }[] = [
  { id: "all", label: "All" },
  { id: "free", label: "Free" },
  { id: "paid", label: "Pro" },
];

type TiltState = {
  rx: number;
  ry: number;
  gx: number;
  gy: number;
  active: boolean;
};

const INITIAL_TILT: TiltState = { rx: 0, ry: 0, gx: 50, gy: 50, active: false };

function PerspectiveSongCard({
  song,
  onSelect,
}: {
  song: LibrarySong;
  onSelect: (song: LibrarySong) => void;
}) {
  const [tilt, setTilt] = useState<TiltState>(INITIAL_TILT);
  const isFree = song.access_tier === "free";

  const handleMouseMove = (e: React.MouseEvent<HTMLButtonElement>) => {
    const rect = e.currentTarget.getBoundingClientRect();
    if (!rect.width || !rect.height) return;
    const px = (e.clientX - rect.left) / rect.width;
    const py = (e.clientY - rect.top) / rect.height;
    const ry = (px - 0.5) * 16; // ±8deg
    const rx = (0.5 - py) * 16; // ±8deg
    setTilt({
      rx,
      ry,
      gx: px * 100,
      gy: py * 100,
      active: true,
    });
  };

  const resetTilt = () => setTilt(INITIAL_TILT);

  return (
    <div style={{ perspective: "960px" }} className="flex-shrink-0 w-[235px] sm:w-[260px] snap-start">
      <button
        type="button"
        onClick={() => onSelect(song)}
        onMouseMove={handleMouseMove}
        onMouseLeave={resetTilt}
        onBlur={resetTilt}
        style={{
          transform: tilt.active
            ? `rotateX(${tilt.rx.toFixed(2)}deg) rotateY(${tilt.ry.toFixed(2)}deg) translateY(-4px)`
            : "rotateX(0deg) rotateY(0deg) translateY(0px)",
          transition: tilt.active
            ? "transform 90ms ease-out, border-color 250ms ease"
            : "transform 420ms cubic-bezier(0.22, 1, 0.36, 1), border-color 250ms ease",
          transformStyle: "preserve-3d",
        }}
        className="group relative w-full text-left rounded-2xl overflow-hidden bg-white/[0.025] backdrop-blur-xl border border-white/[0.08] hover:border-[#D4AF37]/45 shadow-[0_20px_50px_rgba(0,0,0,0.45)]"
      >
        {/* Specular Gold Glare */}
        <div
          aria-hidden="true"
          className="pointer-events-none absolute inset-0 z-20 transition-opacity duration-300"
          style={{
            opacity: tilt.active ? 1 : 0,
            background: `radial-gradient(circle 180px at ${tilt.gx}% ${tilt.gy}%, rgba(232,201,122,0.20), transparent 70%)`,
          }}
        />

        {/* Bespoke Luxury Score Edition Sleeve */}
        {(() => {
          const sleeve =
            GENRE_SLEEVE_PALETTE[song.genre] ?? GENRE_SLEEVE_PALETTE.classical;
          const monogram = composerMonogram(song.composer || song.title);
          return (
            <div
              className="relative w-full h-[176px] overflow-hidden border-b border-white/[0.06] flex flex-col justify-between p-4"
              style={{ background: sleeve.bg }}
            >
              {/* Architectural 5-line musical staff watermark */}
              <svg
                aria-hidden="true"
                viewBox="0 0 260 120"
                className="pointer-events-none absolute inset-x-0 top-1/2 -translate-y-1/2 w-full opacity-[0.14]"
              >
                {[24, 38, 52, 66, 80].map((y) => (
                  <line
                    key={y}
                    x1="0"
                    y1={y}
                    x2="260"
                    y2={y}
                    stroke={sleeve.accent}
                    strokeWidth="0.8"
                  />
                ))}
                <circle cx="88" cy="52" r="5" fill={sleeve.accent} />
                <circle cx="136" cy="38" r="5" fill={sleeve.accent} />
                <circle cx="184" cy="66" r="5" fill={sleeve.accent} />
              </svg>

              {/* Top Tier & Level Telemetry */}
              <div className="relative z-10 flex items-center justify-between gap-2">
                <span
                  className={`font-dm-mono text-[10px] tracking-[0.14em] uppercase px-2.5 py-0.5 rounded-full backdrop-blur-md border ${
                    isFree
                      ? "bg-emerald-500/15 text-emerald-300 border-emerald-400/35"
                      : "bg-[#D4AF37]/15 text-[#E8C97A] border-[#D4AF37]/40"
                  }`}
                >
                  {isFree ? "FREE" : "PRO"}
                </span>
                <span className="font-dm-mono text-[10px] text-[#F4EFE6]/90 bg-[#050507]/70 border border-white/10 px-2.5 py-0.5 rounded-full">
                  Lvl {song.difficulty_level}
                </span>
              </div>

              {/* Sculptural Composer Monogram Centerpiece */}
              <div className="relative z-10 flex items-end justify-between">
                <div>
                  <span
                    className="font-playfair italic text-4xl font-semibold tracking-tight leading-none select-none transition-transform duration-300 group-hover:scale-105 inline-block"
                    style={{ color: sleeve.accent }}
                  >
                    {monogram}
                  </span>
                </div>
                <div className="text-right font-dm-mono text-[9px] tracking-[0.18em] uppercase text-[#9C9488]">
                  <div>{sleeve.label}</div>
                  <div className="text-[#D6CEC2]/80 mt-0.5">
                    {song.key_signature || "C Major"} · {song.tempo_bpm || 100} BPM
                  </div>
                </div>
              </div>
            </div>
          );
        })()}

        {/* Title & Composer Only */}
        <div className="p-4">
          <p className="font-inter text-sm font-medium text-[#F4EFE6] truncate group-hover:text-[#E8C97A] transition-colors">
            {song.title}
          </p>
          <p className="font-inter text-xs text-[#8F887D] truncate mt-1">
            {song.composer}
          </p>
        </div>
      </button>
    </div>
  );
}

export default function MusicLibrarySlider() {
  const router = useRouter();
  const scrollerRef = useRef<HTMLDivElement>(null);

  const [songs, setSongs] = useState<LibrarySong[]>([]);
  const [filter, setFilter] = useState<FilterTier>("all");
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    let active = true;

    const loadCatalog = async () => {
      setLoading(true);
      try {
        const res = await fetch("/api/library-catalog");
        if (res.ok) {
          const data = await res.json();
          const list = Array.isArray(data) ? data : data?.songs ?? [];
          if (active && list.length > 0) {
            setSongs(list);
            setLoading(false);
            return;
          }
        }
      } catch {
        // Fallback to static seed JSON below
      }

      try {
        const seedRes = await fetch("/library-seed.json");
        if (seedRes.ok) {
          const seedData = await seedRes.json();
          const list = Array.isArray(seedData) ? seedData : seedData?.songs ?? [];
          if (active) setSongs(list);
        }
      } catch {
        // Leave empty gracefully
      } finally {
        if (active) setLoading(false);
      }
    };

    void loadCatalog();
    return () => {
      active = false;
    };
  }, []);

  const filteredSongs = useMemo(() => {
    if (filter === "all") return songs;
    return songs.filter((s) => s.access_tier === filter);
  }, [songs, filter]);

  const scrollByAmount = (direction: "left" | "right") => {
    const el = scrollerRef.current;
    if (!el) return;
    const amount = Math.max(280, el.clientWidth * 0.75);
    el.scrollBy({ left: direction === "left" ? -amount : amount, behavior: "smooth" });
  };

  const handleSelectSong = (song: LibrarySong) => {
    if (song.access_tier === "free" && song.musicxml_url) {
      router.push(
        `/librarysongs?songId=${encodeURIComponent(song.id)}&file=${encodeURIComponent(
          song.musicxml_url
        )}&title=${encodeURIComponent(song.title)}&source=library&cursor=whole&mode=play`
      );
      return;
    }
    router.push("/library");
  };

  return (
    <div className="bg-[#050507] w-full py-24 md:py-32 px-5 sm:px-8">
      <div className="max-w-7xl mx-auto">
        {/* Header Row */}
        <div className="flex flex-col lg:flex-row lg:items-end justify-between gap-8 mb-12">
          <div className="text-left">
            <p className="font-dm-mono text-[10px] tracking-[0.35em] uppercase text-[#D4AF37] mb-4">
              REPERTOIRE
            </p>
            <h2 className="font-playfair text-3xl sm:text-5xl font-bold text-[#F4EFE6] tracking-tight leading-tight">
              Timeless <em className="italic text-[#D4AF37] font-semibold">Scores.</em>
            </h2>
            <p className="font-inter text-sm sm:text-base text-[#8F887D] mt-3">
              Classical masterpieces and daily favorites.
            </p>
          </div>

          {/* Filter Pills + Arrows */}
          <div className="flex items-center justify-between sm:justify-end gap-4">
            <div className="inline-flex items-center p-1 rounded-full bg-white/[0.025] backdrop-blur-xl border border-white/[0.08]">
              {FILTER_OPTIONS.map((opt) => {
                const isActive = filter === opt.id;
                return (
                  <button
                    key={opt.id}
                    type="button"
                    onClick={() => setFilter(opt.id)}
                    className={`font-inter text-xs tracking-[0.12em] uppercase px-4 py-1.5 rounded-full transition-all duration-200 ${
                      isActive
                        ? "bg-gradient-to-r from-[#D4AF37] to-[#E8C97A] text-[#050507] font-semibold shadow-[0_0_16px_rgba(212,175,55,0.3)]"
                        : "text-[#8F887D] hover:text-[#F4EFE6]"
                    }`}
                  >
                    {opt.label}
                  </button>
                );
              })}
            </div>

            <div className="hidden sm:flex items-center gap-2">
              <button
                type="button"
                onClick={() => scrollByAmount("left")}
                aria-label="Scroll repertoire left"
                className="w-10 h-10 rounded-full bg-white/[0.025] backdrop-blur-xl border border-white/[0.08] hover:border-[#D4AF37]/50 text-[#F4EFE6] hover:text-[#E8C97A] flex items-center justify-center transition-colors"
              >
                <ChevronLeft className="w-4 h-4" />
              </button>
              <button
                type="button"
                onClick={() => scrollByAmount("right")}
                aria-label="Scroll repertoire right"
                className="w-10 h-10 rounded-full bg-white/[0.025] backdrop-blur-xl border border-white/[0.08] hover:border-[#D4AF37]/50 text-[#F4EFE6] hover:text-[#E8C97A] flex items-center justify-center transition-colors"
              >
                <ChevronRight className="w-4 h-4" />
              </button>
            </div>
          </div>
        </div>

        {/* 3D Tilted Carousel */}
        {loading ? (
          <div className="flex gap-5 overflow-hidden">
            {Array.from({ length: 5 }).map((_, i) => (
              <div
                key={i}
                className="flex-shrink-0 w-[235px] sm:w-[260px] h-[242px] rounded-2xl bg-white/[0.025] border border-white/[0.06] animate-pulse"
              />
            ))}
          </div>
        ) : (
          <div
            ref={scrollerRef}
            className="flex gap-5 overflow-x-auto scroll-smooth snap-x snap-mandatory scrollbar-hide py-3 px-1"
          >
            {filteredSongs.map((song) => (
              <PerspectiveSongCard
                key={song.id}
                song={song}
                onSelect={handleSelectSong}
              />
            ))}
          </div>
        )}

        {/* Footer CTA */}
        <div className="mt-10 flex justify-start sm:justify-end">
          <Link
            href="/library"
            className="inline-flex items-center gap-2 font-inter text-xs tracking-[0.2em] uppercase text-[#E8C97A] hover:text-[#F4EFE6] border border-[#D4AF37]/30 hover:border-[#D4AF37]/70 bg-white/[0.025] backdrop-blur-xl rounded-full px-6 py-2.5 transition-all duration-200 no-underline"
          >
            Explore Full Library →
          </Link>
        </div>
      </div>
    </div>
  );
}
