"use client";

import React, { useState } from "react";
import Image from "next/image";
import { Crown, Heart, Lock, Play, Sparkles, Star } from "lucide-react";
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
};

export default function SongRow({
  title,
  subtitle,
  songs,
  liked,
  onToggleLike,
  isSubscribed,
  layout = "grid",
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
        <div className="flex items-end justify-between gap-4 mb-4">
          <div>
            <h2 className="font-playfair text-xl sm:text-2xl font-bold text-[#0A0A0B]">
              {title}
            </h2>
            {subtitle && (
              <p className="text-xs sm:text-sm text-[#6E6E73] mt-0.5">{subtitle}</p>
            )}
          </div>
          <span className="text-xs font-dm-mono text-[#6E6E73] shrink-0">
            {songs.length} {songs.length === 1 ? "piece" : "pieces"}
          </span>
        </div>
      )}

      <div
        className={
          layout === "shelf"
            ? "flex gap-4 overflow-x-auto pb-3 snap-x snap-mandatory scrollbar-hide"
            : "grid grid-cols-1 xs:grid-cols-2 sm:grid-cols-2 md:grid-cols-3 lg:grid-cols-4 xl:grid-cols-5 gap-5"
        }
      >
        {songs.map((song) => {
          const isPaid = song.access_tier === "paid";
          const locked = isPaid && !isSubscribed;
          const isLiked = !!liked[song.id];
          const isLocalImage = song.cover_image.startsWith("/");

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
              className={`group cursor-pointer rounded-2xl overflow-hidden bg-white border border-[#E6E0D4] shadow-sm hover:shadow-[0_14px_34px_rgba(10,10,11,0.12)] hover:border-[#D4AF37]/60 transition-all duration-300 flex flex-col ${
                layout === "shelf" ? "min-w-[225px] max-w-[225px] snap-start shrink-0" : "w-full"
              }`}
            >
              {/* Cover */}
              <div className="relative aspect-[4/3] w-full overflow-hidden bg-[#151517]">
                <Image
                  src={song.cover_image || "/songs/s1.jpg"}
                  alt={song.title}
                  fill
                  unoptimized={!isLocalImage}
                  sizes="(max-width: 640px) 80vw, 240px"
                  className={`object-cover transition-transform duration-500 group-hover:scale-105 ${
                    locked ? "brightness-75" : ""
                  }`}
                />

                <div className="absolute inset-0 bg-gradient-to-t from-black/75 via-black/10 to-transparent" />

                {/* Top-left Access Tier Badge */}
                <div className="absolute top-2.5 left-2.5 flex items-center gap-1.5">
                  {isPaid ? (
                    <span className="inline-flex items-center gap-1 rounded-full bg-[#0A0A0B]/85 border border-[#D4AF37]/60 px-2.5 py-0.5 text-[10px] font-bold tracking-wider text-[#D4AF37] uppercase backdrop-blur-sm">
                      {locked ? <Lock className="w-2.5 h-2.5" /> : <Crown className="w-2.5 h-2.5" />}
                      PRO
                    </span>
                  ) : (
                    <span className="inline-flex items-center gap-1 rounded-full bg-emerald-500/95 px-2.5 py-0.5 text-[10px] font-bold tracking-wider text-[#0A0A0B] uppercase">
                      <Sparkles className="w-2.5 h-2.5" />
                      FREE
                    </span>
                  )}

                  {song.is_new && (
                    <span className="rounded-full bg-[#F8F6F1] px-2 py-0.5 text-[10px] font-bold text-[#0A0A0B] uppercase">
                      NEW
                    </span>
                  )}
                </div>

                {/* Top-right Favorite Heart */}
                <button
                  type="button"
                  aria-label={isLiked ? "Remove favorite" : "Favorite song"}
                  onClick={(e) => {
                    e.stopPropagation();
                    onToggleLike(song.id);
                  }}
                  className={`absolute top-2.5 right-2.5 w-8 h-8 rounded-full flex items-center justify-center backdrop-blur-sm border transition-all ${
                    isLiked
                      ? "bg-rose-500/90 border-rose-300 text-white"
                      : "bg-black/55 border-white/20 text-white hover:border-[#D4AF37]"
                  }`}
                >
                  <Heart className={`w-3.5 h-3.5 ${isLiked ? "fill-white" : ""}`} />
                </button>

                {/* Bottom row on image: Level */}
                <div className="absolute bottom-2.5 left-2.5 right-2.5 flex items-center justify-between gap-2">
                  <span className="inline-flex items-center rounded-full bg-black/75 border border-white/15 px-2.5 py-0.5 text-[11px] font-dm-mono font-semibold text-[#F8F6F1]">
                    Lvl {song.difficulty_level}
                  </span>
                </div>
              </div>

              {/* Card Body */}
              <div className="p-3.5 flex-1 flex flex-col justify-between gap-2.5">
                <div>
                  <h3 className="font-semibold text-sm sm:text-[15px] text-[#0A0A0B] line-clamp-1 group-hover:text-[#9A7B1C] transition-colors">
                    {song.title}
                  </h3>
                  <p className="text-xs text-[#55555C] line-clamp-1 mt-0.5">
                    {song.composer}
                  </p>
                </div>

                <div className="flex items-center justify-between pt-2 border-t border-[#F0ECE3] text-[11px] text-[#6E6E73]">
                  <span className="font-dm-mono">
                    {song.tempo_bpm} BPM · {song.time_signature}
                  </span>
                  <span className="inline-flex items-center gap-1 font-semibold text-[#0A0A0B]">
                    <Star className="w-3 h-3 fill-[#D4AF37] text-[#D4AF37]" />
                    {song.rating.toFixed(1)}
                  </span>
                </div>

                <div className="flex items-center justify-between text-[11px]">
                  <span className="capitalize text-[#6E6E73] font-medium">
                    {song.difficulty_tier}
                  </span>
                  <span className="inline-flex items-center gap-1 font-semibold text-[#9A7B1C] group-hover:translate-x-0.5 transition-transform">
                    <Play className="w-3 h-3 fill-[#D4AF37] text-[#D4AF37]" />
                    {locked ? "Preview / Unlock" : "Practice"}
                  </span>
                </div>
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
