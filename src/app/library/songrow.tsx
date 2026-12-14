"use client";

import React, { useState } from "react";
import Image from "next/image";
import { Heart, Star } from "lucide-react";
import type { LibrarySong } from "@/types/keynata";
import GetPopupContainer from "@/components/favouritepopup/favouritepopup";

type Props = {
  title: string;
  subtitle?: string;
  songs: LibrarySong[];
  liked: Record<string, boolean>;
  onToggleLike: (songId: string) => void;
  isSubscribed: boolean;
  layout?: "grid" | "shelf";
  onSeeAll?: () => void;
  totalCount?: number;
};

function starCountFromLevel(level: number): number {
  return Math.max(1, Math.min(5, Math.ceil(level / 3.6)));
}

export default function SongRow({
  title,
  subtitle,
  songs,
  liked,
  onToggleLike,
  isSubscribed,
  layout = "grid",
  onSeeAll,
  totalCount,
}: Props) {
  const [openDialogue, setOpenDialogue] = useState(false);
  const [dialogueSong, setDialogueSong] = useState<LibrarySong | null>(null);

  if (!songs.length) return null;

  const openModal = (song: LibrarySong) => {
    setDialogueSong(song);
    setOpenDialogue(true);
  };

  return (
    <section className="w-full">
      {title && (
        <div className="mb-4 flex items-end justify-between gap-4">
          <div>
            <h2 className="text-[20px] sm:text-[22px] font-bold text-[#151517] leading-tight">
              {title}
            </h2>
            {subtitle && (
              <p className="text-xs text-[#6E6E73] mt-0.5">{subtitle}</p>
            )}
          </div>
          {layout === "shelf" && onSeeAll && (
            <button
              type="button"
              onClick={onSeeAll}
              className="text-xs font-semibold text-[#151517] hover:text-[#B59020] transition-colors shrink-0 pb-0.5"
            >
              See all ({totalCount ?? songs.length}) ›
            </button>
          )}
        </div>
      )}

      <div
        className={
          layout === "shelf"
            ? "flex gap-5 overflow-x-auto pb-2 snap-x snap-mandatory scrollbar-hide"
            : "grid grid-cols-2 sm:grid-cols-3 md:grid-cols-4 lg:grid-cols-6 gap-5"
        }
      >
        {songs.map((song) => {
          const isPaid = song.access_tier === "paid";
          const isLiked = !!liked[song.id];
          const isLocalImage = (song.cover_image || "").startsWith("/");
          const filledStars = starCountFromLevel(song.difficulty_level);

          return (
            <div
              key={song.id}
              onClick={() => openModal(song)}
              role="button"
              tabIndex={0}
              onKeyDown={(e) => {
                if (e.key === "Enter" || e.key === " ") {
                  e.preventDefault();
                  openModal(song);
                }
              }}
              className={`group rounded-2xl bg-[#FEFEFE] shadow-[0_4px_14px_rgba(0,0,0,0.08)] overflow-hidden hover:-translate-y-1 transition-all duration-200 cursor-pointer flex flex-col ${
                layout === "shelf"
                  ? "w-[46%] sm:w-[31%] md:w-[23%] lg:w-[calc((100%-100px)/6)] shrink-0 snap-start"
                  : "w-full"
              }`}
            >
              {/* Square Cover Artwork */}
              <div className="relative aspect-square w-full bg-[#151517] overflow-hidden">
                <Image
                  src={song.cover_image || "/songs/s1.jpg"}
                  alt={song.title}
                  fill
                  unoptimized={!isLocalImage}
                  sizes="(max-width: 640px) 48vw, (max-width: 1024px) 24vw, 210px"
                  className="object-cover transition-transform duration-300 group-hover:scale-105"
                />

                {/* Subtle bottom gradient for crisp star contrast */}
                <div className="absolute inset-x-0 bottom-0 h-1/2 bg-gradient-to-t from-black/55 via-black/15 to-transparent pointer-events-none" />

                {/* Top-left Diagonal Gold Premium Ribbon */}
                {isPaid && (
                  <div className="absolute top-[16px] -left-[32px] w-[120px] py-[3px] -rotate-45 bg-[#D4AF37] text-center text-[11px] font-semibold text-[#151517] shadow-sm pointer-events-none select-none z-10">
                    Premium
                  </div>
                )}

                {/* Top-right Circular White Heart Button */}
                <button
                  type="button"
                  aria-label={isLiked ? "Remove favorite" : "Favorite song"}
                  onClick={(e) => {
                    e.stopPropagation();
                    onToggleLike(song.id);
                  }}
                  className="absolute top-2.5 right-2.5 w-8 h-8 rounded-full bg-white! shadow flex items-center justify-center z-10 transition-transform hover:scale-105"
                >
                  <Heart
                    className={`w-4 h-4 transition-colors ${
                      isLiked
                        ? "fill-[#E53935] text-[#E53935]"
                        : "text-[#151517]"
                    }`}
                    strokeWidth={2}
                  />
                </button>

                {/* Bottom Centered 5-Star Difficulty Row */}
                <div
                  className="absolute bottom-2.5 inset-x-0 flex items-center justify-center gap-1 pointer-events-none z-10"
                  aria-label={`${filledStars} out of 5 difficulty stars`}
                >
                  {Array.from({ length: 5 }, (_, idx) => {
                    const active = idx < filledStars;
                    return (
                      <Star
                        key={idx}
                        className={`w-4 h-4 ${
                          active
                            ? "fill-[#FFD700] text-[#FFD700]"
                            : "fill-[#E5E5E7]/90 text-[#E5E5E7]/90"
                        }`}
                        strokeWidth={1.5}
                      />
                    );
                  })}
                </div>
              </div>

              {/* Clean Crisp White Footer */}
              <div className="px-3 py-2.5 bg-white">
                <h3 className="text-[13px] font-semibold text-[#151517] truncate leading-snug">
                  {song.title}
                </h3>
                <p className="text-[11px] text-[#6E6E73] truncate mt-0.5 leading-snug">
                  {song.composer}
                </p>
              </div>
            </div>
          );
        })}
      </div>

      {openDialogue && dialogueSong && (
        <GetPopupContainer
          dialogueSong={dialogueSong}
          openDialogue={openDialogue}
          setOpenDialogue={setOpenDialogue}
          liked={liked}
          onToggleLike={onToggleLike}
          isSubscribed={isSubscribed}
        />
      )}
    </section>
  );
}
