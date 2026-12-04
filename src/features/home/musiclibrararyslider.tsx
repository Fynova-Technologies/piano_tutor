"use client";

import { useEffect, useRef, useState } from "react";
import { useRouter } from "next/navigation";
import Image from "next/image";
import Link from "next/link";
import type { LibrarySong } from "@/types/keynata";

function difficultyToStars(song: LibrarySong): number {
  const level = Number(song.difficulty_level);
  if (!Number.isFinite(level) || level <= 0) return 3;
  if (level <= 3) return 1;
  if (level <= 6) return 2;
  if (level <= 10) return 3;
  if (level <= 14) return 4;
  return 5;
}

function SongCard({
  song,
  onSelect,
}: {
  song: LibrarySong;
  onSelect: (song: LibrarySong) => void;
}) {
  const [imgSrc, setImgSrc] = useState(song.cover_image || "/songs/s1.jpg");
  const isPaid = song.access_tier === "paid";
  const starCount = difficultyToStars(song);

  return (
    <button
      type="button"
      onClick={() => onSelect(song)}
      className="group flex-shrink-0 w-[205px] sm:w-[216px] snap-start text-left rounded-xl overflow-hidden bg-white shadow-[0_8px_24px_rgba(0,0,0,0.4)] hover:-translate-y-1 transition-all duration-200 border border-white/10 hover:border-[#C49A3C]/70"
    >
      {/* Square Cover Artwork */}
      <div className="relative w-full aspect-square bg-[#151517] overflow-hidden">
        <Image
          src={imgSrc}
          alt={song.title}
          fill
          sizes="220px"
          unoptimized={imgSrc.startsWith("http")}
          onError={() => setImgSrc("/songs/s1.jpg")}
          className="object-cover group-hover:scale-105 transition-transform duration-300"
        />

        {/* Diagonal Gold "Premium" Corner Ribbon */}
        {isPaid && (
          <div className="pointer-events-none absolute top-0 left-0 w-24 h-24 overflow-hidden z-10">
            <span className="absolute top-[16px] -left-[28px] w-[104px] -rotate-45 bg-[#D4AF37] text-[#151517] text-[10px] font-bold tracking-wide text-center py-0.5 shadow-md">
              Premium
            </span>
          </div>
        )}

        {/* Bottom Star Scrim + 5 Gold/Gray Stars */}
        <div className="pointer-events-none absolute inset-x-0 bottom-0 h-12 bg-gradient-to-t from-black/70 via-black/25 to-transparent flex items-end justify-center pb-2.5 gap-1">
          {Array.from({ length: 5 }).map((_, idx) => (
            <svg
              key={idx}
              width="13"
              height="13"
              viewBox="0 0 24 24"
              fill={idx < starCount ? "#FFD700" : "#9CA3AF"}
              className="drop-shadow-[0_1px_2px_rgba(0,0,0,0.7)]"
            >
              <path d="M12 2l3.09 6.26L22 9.27l-5 4.87 1.18 6.88L12 17.77l-6.18 3.25L7 14.14 2 9.27l6.91-1.01L12 2z" />
            </svg>
          ))}
        </div>
      </div>

      {/* Crisp White Card Footer */}
      <div className="bg-white px-3.5 py-2.5">
        <p className="text-[13px] font-semibold text-[#151517] truncate leading-snug">
          {song.title}
        </p>
        <p className="text-[11px] text-[#6E6E73] truncate mt-0.5">
          {song.composer || "Classical Edition"}
        </p>
      </div>
    </button>
  );
}

export default function MusicLibrarySlider() {
  const router = useRouter();
  const scrollerRef = useRef<HTMLDivElement>(null);

  const [songs, setSongs] = useState<LibrarySong[]>([]);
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
        // Gracefully remain empty
      } finally {
        if (active) setLoading(false);
      }
    };

    void loadCatalog();
    return () => {
      active = false;
    };
  }, []);

  const scrollByAmount = (direction: "left" | "right") => {
    const el = scrollerRef.current;
    if (!el) return;
    const amount = Math.max(240, el.clientWidth * 0.8);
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
    <div className="bg-[#0A0A0B] w-full py-20 md:py-24 px-5 sm:px-8">
      <div className="max-w-[1160px] mx-auto flex flex-col items-center">
        {/* Eyebrow Pill */}
        <span className="border bg-[#C49A3C]/10 border-[#C49A3C]/30 text-[#C49A3C] text-[10px] font-semibold tracking-[0.22em] uppercase px-4 py-1.5 rounded-full mb-6">
          MUSIC LIBRARY
        </span>

        {/* Heading */}
        <h2 className="font-playfair text-3xl sm:text-[42px] font-bold text-center text-[#F2ECE0] leading-[1.15] max-w-4xl">
          Choose from thousands of songs to learn plus over{" "}
          <span className="italic text-[#C49A3C]">3,000 piano exercises</span>{" "}
          for all levels!
        </h2>

        {/* Slider Controls + 5-Card Carousel */}
        <div className="relative w-full mt-10">
          <div className="hidden sm:flex items-center justify-between mb-4">
            <button
              type="button"
              onClick={() => scrollByAmount("left")}
              aria-label="Scroll songs left"
              className="flex items-center justify-center w-9 h-9 rounded-full border border-white/10 text-[#C49A3C] bg-[#141416] hover:border-[#C49A3C]/50 hover:bg-[#C49A3C]/10 transition-colors"
            >
              <Image src="/rightarrow.svg" alt="" width={12} height={12} />
            </button>

            <button
              type="button"
              onClick={() => scrollByAmount("right")}
              aria-label="Scroll songs right"
              className="flex items-center justify-center w-9 h-9 rounded-full border border-white/10 text-[#C49A3C] bg-[#141416] hover:border-[#C49A3C]/50 hover:bg-[#C49A3C]/10 transition-colors"
            >
              <Image src="/Text.svg" alt="" width={12} height={12} />
            </button>
          </div>

          {loading ? (
            <div className="flex gap-5 overflow-hidden py-2">
              {Array.from({ length: 5 }).map((_, i) => (
                <div
                  key={i}
                  className="flex-shrink-0 w-[205px] sm:w-[216px] h-[272px] rounded-xl bg-white/5 animate-pulse"
                />
              ))}
            </div>
          ) : (
            <div
              ref={scrollerRef}
              className="flex gap-5 overflow-x-auto scroll-smooth snap-x snap-mandatory scrollbar-hide py-2"
            >
              {songs.map((song) => (
                <SongCard
                  key={song.id}
                  song={song}
                  onSelect={handleSelectSong}
                />
              ))}
            </div>
          )}
        </div>

        {/* Subtle Note */}
        <p className="text-center text-xs sm:text-[13px] text-[#8E887E] mt-8">
          <span className="text-[#C49A3C] font-semibold">NEW!</span> Curated
          classical masterworks, contemporary favorites, and graded exercises
          for every level.
        </p>

        {/* Outline Pill CTA */}
        <Link
          href="/library"
          className="mt-6 inline-flex items-center justify-center no-underline border border-[#C49A3C]/45 text-[#C49A3C] font-semibold text-xs tracking-[0.14em] uppercase px-7 py-2.5 rounded-full hover:bg-[#C49A3C] hover:text-[#151517] transition-colors"
        >
          Explore Library
        </Link>
      </div>
    </div>
  );
}
