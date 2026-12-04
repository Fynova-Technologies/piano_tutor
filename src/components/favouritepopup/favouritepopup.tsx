"use client";

import React, { useMemo, useState } from "react";
import Image from "next/image";
import Link from "next/link";
import { useRouter } from "next/navigation";
import {
  BookOpen,
  Clock,
  Crown,
  Gauge,
  Heart,
  Layers,
  Lock,
  Music2,
  Play,
  Scissors,
  Sparkles,
  Star,
  Target,
  X,
} from "lucide-react";
import type { LibrarySong, PracticeMode, SliceMode } from "@/types/keynata";
import { useSubscription } from "@/hooks/subscribed/issubscribed";

type LegacySongInformation = {
  id: string;
  slug?: string;
  title: string;
  subtitle?: string;
  variant?: string;
  file?: string;
  imageUrl?: string;
  isPremium?: boolean;
  artist?: { id?: string; name?: string; slug?: string };
  categories?: {
    genres?: { id?: string; name?: string; slug?: string }[];
    difficulty?: { id?: string; level?: string; rank?: number };
  };
  status?: { id?: string; published?: boolean; featured?: boolean; new?: boolean };
};

export type PopupSongInput = LibrarySong | LegacySongInformation;

interface FavouritePopupProps {
  dialogueSong: PopupSongInput;
  openDialogue: boolean;
  setOpenDialogue: React.Dispatch<React.SetStateAction<boolean>>;
  liked: Record<string, boolean>;
  onToggleLike: (songId: string) => void;
  isSubscribed?: boolean;
}

function isLibrarySong(song: PopupSongInput): song is LibrarySong {
  return "musicxml_url" in song && "difficulty_level" in song;
}

function normalizePopupSong(raw: PopupSongInput): LibrarySong {
  if (isLibrarySong(raw)) return raw;

  const tierRaw = (raw.categories?.difficulty?.level || raw.variant || "beginner").toLowerCase();
  const tier =
    tierRaw === "intermediate" || tierRaw === "advanced" || tierRaw === "professional"
      ? tierRaw
      : "beginner";
  const rank = raw.categories?.difficulty?.rank ?? (tier === "beginner" ? 1 : tier === "intermediate" ? 2 : 3);
  const composer = raw.artist?.name || "Traditional";

  return {
    id: raw.id,
    slug: raw.slug || raw.id,
    title: raw.title,
    subtitle: raw.subtitle || `${composer} — Solo Piano`,
    composer,
    genre: raw.categories?.genres?.[0]?.slug || "classical",
    difficulty_level: Math.min(18, Math.max(1, rank * 3)),
    difficulty_tier: tier,
    access_tier: raw.isPremium ? "paid" : "free",
    license_type: "public_domain",
    public_domain_source: `Public Domain — ${composer}`,
    musicxml_url: raw.file || "",
    musicxml_content: null,
    tempo_bpm: 96,
    time_signature: "4/4",
    key_signature: "C Major",
    measures_count: 24,
    duration_sec: 75,
    video_url: null,
    backing_style: "classical",
    cover_image: raw.imageUrl || "/songs/s1.jpg",
    collection_slugs: [],
    tags: [],
    rating: 4.8,
    is_new: Boolean(raw.status?.new),
    is_featured: Boolean(raw.status?.featured),
    published: raw.status?.published ?? true,
  };
}

const PRACTICE_MODES: {
  id: PracticeMode;
  label: string;
  tagline: string;
  icon: React.ComponentType<{ className?: string }>;
}[] = [
  {
    id: "learn",
    label: "Learn",
    tagline: "Slow guided practice",
    icon: BookOpen,
  },
  {
    id: "practice",
    label: "Practice",
    tagline: "Waits for each note",
    icon: Target,
  },
  {
    id: "play",
    label: "Play",
    tagline: "Full tempo & score",
    icon: Play,
  },
];

const SLICE_OPTIONS: {
  id: SliceMode;
  label: string;
  detail: string;
  icon: React.ComponentType<{ className?: string }>;
}[] = [
  {
    id: "whole",
    label: "Whole",
    detail: "Complete piece",
    icon: Music2,
  },
  {
    id: "chopped",
    label: "Sections",
    detail: "Musical sections (4–8 bars)",
    icon: Scissors,
  },
  {
    id: "minced",
    label: "Short",
    detail: "Focused 2-bar drills",
    icon: Layers,
  },
];

export default function GetPopupContainer({
  dialogueSong,
  openDialogue,
  setOpenDialogue,
  liked,
  onToggleLike,
  isSubscribed: isSubscribedProp,
}: FavouritePopupProps) {
  const router = useRouter();
  const sub = useSubscription();
  const isSubscribed = isSubscribedProp ?? sub.isSubscribed;

  const [selectedMode, setSelectedMode] = useState<PracticeMode>("play");
  const [selectedSlice, setSelectedSlice] = useState<SliceMode>("whole");

  const song = useMemo(() => normalizePopupSong(dialogueSong), [dialogueSong]);
  const selectedModeLabel =
    PRACTICE_MODES.find((m) => m.id === selectedMode)?.label ?? selectedMode;
  const selectedSliceLabel =
    SLICE_OPTIONS.find((s) => s.id === selectedSlice)?.label ?? selectedSlice;

  if (!openDialogue) return null;

  const isPaid = song.access_tier === "paid";
  const isLocked = isPaid && !isSubscribed;
  const isLiked = !!liked[song.id];
  const isLocalCover = song.cover_image.startsWith("/");

  const launchPractice = (slice: SliceMode, preview = false) => {
    const fallbackXmlUrl = `/api/library-catalog/${encodeURIComponent(song.id)}/musicxml`;
    const fileParam = song.musicxml_url || fallbackXmlUrl;

    const params = new URLSearchParams({
      songId: song.id,
      file: fileParam,
      title: song.title,
      source: "library",
      lessonid: song.id,
      difficulty: song.difficulty_tier,
      cursor: slice,
      mode: selectedMode,
    });
    if (preview) {
      params.set("preview", "1");
    }

    setOpenDialogue(false);
    router.push(`/librarysongs?${params.toString()}`);
  };

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center bg-black/75 backdrop-blur-sm p-3 sm:p-5"
      onClick={() => setOpenDialogue(false)}
    >
      <div
        className="relative w-full max-w-4xl max-h-[92vh] overflow-y-auto rounded-3xl border border-[#D4AF37]/30 bg-[#0A0A0B] text-[#F8F6F1] shadow-[0_24px_80px_rgba(0,0,0,0.75)]"
        onClick={(e) => e.stopPropagation()}
      >
        {/* Top bar */}
        <div className="flex items-start justify-between gap-4 border-b border-white/10 px-5 sm:px-7 py-4 sm:py-5">
          <div className="min-w-0">
            <div className="flex flex-wrap items-center gap-2 mb-1.5">
              {isPaid ? (
                <span className="inline-flex items-center gap-1 rounded-full bg-[#D4AF37]/15 border border-[#D4AF37]/40 px-2.5 py-0.5 text-[11px] font-semibold text-[#D4AF37]">
                  <Crown className="w-3 h-3" />
                  PRO
                </span>
              ) : (
                <span className="inline-flex items-center gap-1 rounded-full bg-emerald-500/15 border border-emerald-400/35 px-2.5 py-0.5 text-[11px] font-semibold text-emerald-300">
                  <Sparkles className="w-3 h-3" />
                  FREE
                </span>
              )}

              <span className="inline-flex items-center rounded-full bg-white/5 border border-white/10 px-2.5 py-0.5 text-[11px] font-dm-mono text-[#D4AF37] capitalize">
                Level {song.difficulty_level} · {song.difficulty_tier}
              </span>
            </div>

            <h2 className="font-playfair text-2xl sm:text-3xl font-bold text-[#F8F6F1] leading-tight">
              {song.title}
            </h2>
            <p className="text-sm text-[#F8F6F1]/70 mt-0.5">{song.composer}</p>
          </div>

          <div className="flex items-center gap-2 shrink-0">
            <button
              type="button"
              onClick={() => onToggleLike(song.id)}
              aria-label={isLiked ? "Remove from favorites" : "Add to favorites"}
              className={`inline-flex items-center justify-center w-10 h-10 rounded-full border transition-colors ${
                isLiked
                  ? "bg-rose-500/20 border-rose-400/50 text-rose-400"
                  : "bg-white/5 border-white/15 text-[#F8F6F1]/70 hover:text-[#D4AF37] hover:border-[#D4AF37]/40"
              }`}
            >
              <Heart className={`w-4 h-4 ${isLiked ? "fill-rose-400" : ""}`} />
            </button>
            <button
              type="button"
              onClick={() => setOpenDialogue(false)}
              aria-label="Close modal"
              className="inline-flex items-center justify-center w-10 h-10 rounded-full bg-white/5 border border-white/15 text-[#F8F6F1]/70 hover:text-white hover:bg-white/10 transition-colors"
            >
              <X className="w-5 h-5" />
            </button>
          </div>
        </div>

        {/* Body */}
        <div className="grid grid-cols-1 lg:grid-cols-12 gap-6 p-5 sm:p-7">
          {/* Left: Cover Art & Metadata */}
          <div className="lg:col-span-5 flex flex-col gap-4">
            <div className="relative aspect-[4/3] w-full rounded-2xl overflow-hidden border border-white/15 bg-[#151517]">
              <Image
                src={song.cover_image || "/songs/s1.jpg"}
                alt={song.title}
                fill
                unoptimized={!isLocalCover}
                sizes="(min-width: 1024px) 38vw, 100vw"
                className={`object-cover ${isLocked ? "brightness-75" : ""}`}
              />

              <div className="absolute inset-0 bg-gradient-to-t from-black/80 via-black/15 to-transparent" />

              <div className="absolute bottom-3 left-3 right-3 flex items-center justify-between text-xs">
                <div className="inline-flex items-center gap-1 rounded-full bg-black/70 px-2.5 py-1 text-[#D4AF37] border border-[#D4AF37]/30">
                  <Star className="w-3.5 h-3.5 fill-[#D4AF37]" />
                  <span className="font-semibold">{song.rating.toFixed(1)}</span>
                </div>
                <span className="rounded-full bg-black/70 px-2.5 py-1 text-white/85 capitalize border border-white/15">
                  {song.genre.replace(/_/g, " ")}
                </span>
              </div>
            </div>

            {/* Piece Stats Grid */}
            <div className="grid grid-cols-2 sm:grid-cols-4 lg:grid-cols-2 gap-2.5">
              <div className="rounded-xl bg-[#151517] border border-white/10 p-3">
                <div className="flex items-center gap-1.5 text-[11px] uppercase tracking-wider text-white/50">
                  <Music2 className="w-3.5 h-3.5 text-[#D4AF37]" />
                  Key
                </div>
                <p className="mt-1 text-sm font-semibold text-[#F8F6F1]">{song.key_signature}</p>
              </div>
              <div className="rounded-xl bg-[#151517] border border-white/10 p-3">
                <div className="flex items-center gap-1.5 text-[11px] uppercase tracking-wider text-white/50">
                  <Clock className="w-3.5 h-3.5 text-[#D4AF37]" />
                  Meter
                </div>
                <p className="mt-1 text-sm font-semibold text-[#F8F6F1]">{song.time_signature}</p>
              </div>
              <div className="rounded-xl bg-[#151517] border border-white/10 p-3">
                <div className="flex items-center gap-1.5 text-[11px] uppercase tracking-wider text-white/50">
                  <Gauge className="w-3.5 h-3.5 text-[#D4AF37]" />
                  Tempo
                </div>
                <p className="mt-1 text-sm font-semibold font-dm-mono text-[#F8F6F1]">
                  {song.tempo_bpm} BPM
                </p>
              </div>
              <div className="rounded-xl bg-[#151517] border border-white/10 p-3">
                <div className="flex items-center gap-1.5 text-[11px] uppercase tracking-wider text-white/50">
                  <Layers className="w-3.5 h-3.5 text-[#D4AF37]" />
                  Measures
                </div>
                <p className="mt-1 text-sm font-semibold font-dm-mono text-[#F8F6F1]">
                  {song.measures_count} bars
                </p>
              </div>
            </div>
          </div>

          {/* Right: Practice Mode + Length */}
          <div className="lg:col-span-7 flex flex-col gap-5">
            {/* Step 1: Practice Mode */}
            <div>
              <p className="text-xs font-semibold uppercase tracking-[0.14em] text-[#D4AF37] mb-2.5">
                1. Practice Mode
              </p>
              <div className="grid grid-cols-1 sm:grid-cols-3 gap-2.5">
                {PRACTICE_MODES.map((m) => {
                  const Icon = m.icon;
                  const active = selectedMode === m.id;
                  return (
                    <button
                      key={m.id}
                      type="button"
                      onClick={() => setSelectedMode(m.id)}
                      className={`text-left rounded-2xl p-3.5 border transition-all ${
                        active
                          ? "bg-[#D4AF37]/15 border-[#D4AF37] shadow-[0_0_24px_rgba(212,175,55,0.16)]"
                          : "bg-[#151517] border-white/10 hover:border-white/25"
                      }`}
                    >
                      <div className="flex items-center justify-between mb-1.5">
                        <Icon className={`w-4 h-4 ${active ? "text-[#D4AF37]" : "text-white/60"}`} />
                        {active && (
                          <span className="w-2 h-2 rounded-full bg-[#D4AF37]" />
                        )}
                      </div>
                      <p className="text-sm font-semibold text-[#F8F6F1]">{m.label}</p>
                      <p className="text-[11px] text-white/60 mt-0.5 leading-snug">{m.tagline}</p>
                    </button>
                  );
                })}
              </div>
            </div>

            {/* Step 2: Length */}
            <div>
              <p className="text-xs font-semibold uppercase tracking-[0.14em] text-[#D4AF37] mb-2.5">
                2. Length
              </p>
              <div className="grid grid-cols-1 sm:grid-cols-3 gap-2.5">
                {SLICE_OPTIONS.map((slice) => {
                  const Icon = slice.icon;
                  const active = selectedSlice === slice.id;
                  const disabledFull = isLocked && slice.id === "whole";
                  return (
                    <button
                      key={slice.id}
                      type="button"
                      onClick={() => {
                        setSelectedSlice(slice.id);
                        if (!isLocked) {
                          launchPractice(slice.id, false);
                        }
                      }}
                      className={`group text-left rounded-2xl p-3.5 border transition-all ${
                        active
                          ? "bg-[#F8F6F1] text-[#0A0A0B] border-[#F8F6F1]"
                          : "bg-[#151517] text-[#F8F6F1] border-white/10 hover:border-[#D4AF37]/50"
                      }`}
                    >
                      <div className="flex items-center justify-between mb-1.5">
                        <Icon
                          className={`w-4 h-4 ${
                            active ? "text-[#0A0A0B]" : "text-[#D4AF37]"
                          }`}
                        />
                        {disabledFull ? (
                          <Lock className="w-3.5 h-3.5 text-[#D4AF37]" />
                        ) : (
                          <span
                            className={`text-[10px] font-semibold uppercase tracking-wider ${
                              active ? "text-[#0A0A0B]/70" : "text-white/45 group-hover:text-[#D4AF37]"
                            }`}
                          >
                            Launch →
                          </span>
                        )}
                      </div>
                      <p className="text-sm font-bold">{slice.label}</p>
                      <p
                        className={`text-[11px] mt-0.5 leading-snug ${
                          active ? "text-[#0A0A0B]/75" : "text-white/60"
                        }`}
                      >
                        {slice.detail}
                      </p>
                    </button>
                  );
                })}
              </div>
            </div>

            {/* Action / Paywall Footer */}
            {isLocked ? (
              <div className="rounded-2xl border border-[#D4AF37]/40 bg-gradient-to-br from-[#D4AF37]/15 via-[#151517] to-[#151517] p-4 sm:p-5 space-y-3">
                <div className="flex items-start gap-3">
                  <div className="w-9 h-9 rounded-full bg-[#D4AF37]/20 border border-[#D4AF37]/40 flex items-center justify-center shrink-0">
                    <Crown className="w-4 h-4 text-[#D4AF37]" />
                  </div>
                  <div>
                    <h4 className="text-sm font-semibold text-[#F8F6F1]">
                      Pro Piece
                    </h4>
                    <p className="text-xs text-white/70 mt-0.5 leading-relaxed">
                      Preview the first section free, or upgrade to Pro for the full piece.
                    </p>
                  </div>
                </div>
                <div className="flex flex-wrap gap-2.5 pt-1">
                  <button
                    type="button"
                    onClick={() => launchPractice("chopped", true)}
                    className="inline-flex items-center gap-2 rounded-full bg-white/10 border border-white/20 px-4 py-2.5 text-xs font-semibold text-[#F8F6F1] hover:bg-white/15 transition-colors"
                  >
                    <Play className="w-3.5 h-3.5 text-[#D4AF37]" />
                    Preview First Section
                  </button>
                  <Link
                    href="/pricing"
                    onClick={() => setOpenDialogue(false)}
                    className="inline-flex items-center gap-2 rounded-full bg-gradient-to-r from-[#D4AF37] to-[#F1D279] px-5 py-2.5 text-xs font-bold text-[#0A0A0B] no-underline hover:opacity-95 transition-opacity"
                  >
                    <Crown className="w-3.5 h-3.5" />
                    Upgrade to Pro
                  </Link>
                </div>
              </div>
            ) : (
              <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 rounded-2xl bg-[#151517] border border-white/10 p-4">
                <div className="text-xs text-white/70">
                  Selected:{" "}
                  <span className="font-semibold text-[#F8F6F1]">{selectedModeLabel}</span>
                  {" · "}
                  <span className="font-semibold text-[#D4AF37]">{selectedSliceLabel}</span>
                </div>
                <button
                  type="button"
                  onClick={() => launchPractice(selectedSlice, false)}
                  className="inline-flex items-center justify-center gap-2 rounded-full bg-gradient-to-r from-[#D4AF37] to-[#F0CE68] px-6 py-3 text-sm font-bold text-[#0A0A0B] shadow-[0_6px_24px_rgba(212,175,55,0.3)] hover:opacity-95 transition-all"
                >
                  <Play className="w-4 h-4 fill-[#0A0A0B]" />
                  Start Playing
                </button>
              </div>
            )}
          </div>
        </div>
      </div>
    </div>
  );
}
