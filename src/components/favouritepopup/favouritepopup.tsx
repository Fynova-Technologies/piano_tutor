"use client";

import React, { useMemo, useState } from "react";
import Image from "next/image";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { Crown, Heart, Lock, Play, Star, X } from "lucide-react";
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
  const rank =
    raw.categories?.difficulty?.rank ??
    (tier === "beginner" ? 1 : tier === "intermediate" ? 2 : 3);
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

interface PracticeSliceOption {
  title: string;
  description: string;
  actionLabel: string;
  slice: SliceMode;
  requiresPro: boolean;
}

const SLICE_OPTIONS: PracticeSliceOption[] = [
  {
    title: "Full Piece",
    description: "Complete score from start to finish",
    actionLabel: "Whole",
    slice: "whole",
    requiresPro: true,
  },
  {
    title: "Practice Sections",
    description: "Measure chunks for targeted mastery",
    actionLabel: "Sections",
    slice: "chopped",
    requiresPro: false,
  },
  {
    title: "Short Phrases",
    description: "2–4 bar loops for focused repetition",
    actionLabel: "Short",
    slice: "minced",
    requiresPro: false,
  },
];

const DIFFICULTY_LABELS: Record<string, string> = {
  beginner: "Beginner",
  intermediate: "Intermediate",
  advanced: "Advanced",
  professional: "Professional",
};

const MODE_OPTIONS: { id: PracticeMode; label: string }[] = [
  { id: "play", label: "Play" },
  { id: "learn", label: "Learn" },
  { id: "practice", label: "Wait Mode" },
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

  const song = useMemo(() => normalizePopupSong(dialogueSong), [dialogueSong]);

  if (!openDialogue) return null;

  const isPaid = song.access_tier === "paid";
  const isLocked = isPaid && !isSubscribed;
  const isLiked = !!liked[song.id];
  const coverSrc = song.cover_image || "/songs/s1.jpg";
  const isLocalCover = coverSrc.startsWith("/");
  const difficultyName =
    DIFFICULTY_LABELS[song.difficulty_tier.toLowerCase()] || song.difficulty_tier;

  const launchPractice = (slice: SliceMode, preview = false) => {
    const safeSlice: SliceMode =
      isLocked && slice === "whole" ? "chopped" : slice;
    const effectivePreview = isLocked ? true : preview;
    const fallbackXmlUrl = `/api/library-catalog/${encodeURIComponent(song.id)}/musicxml`;
    const fileParam = song.musicxml_url || fallbackXmlUrl;

    const params = new URLSearchParams({
      songId: song.id,
      file: fileParam,
      title: song.title,
      source: "library",
      lessonid: song.id,
      difficulty: song.difficulty_tier,
      cursor: safeSlice,
      mode: selectedMode,
    });
    if (effectivePreview) {
      params.set("preview", "1");
    }

    setOpenDialogue(false);
    router.push(`/librarysongs?${params.toString()}`);
  };

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center bg-black/60 backdrop-blur-xs p-4"
      onClick={() => setOpenDialogue(false)}
      role="dialog"
      aria-modal="true"
      aria-label={song.title}
    >
      <div
        className="relative bg-white rounded-3xl shadow-2xl max-w-[1040px] w-full p-6 sm:p-8 max-h-[92vh] overflow-y-auto text-[#151517]"
        onClick={(e) => e.stopPropagation()}
      >
        {/* Top Header Row */}
        <div className="flex items-start justify-between gap-4">
          <div className="min-w-0">
            <h2 className="text-2xl font-bold text-[#151517] leading-tight">
              {song.title}
            </h2>
            <p className="text-sm text-[#6E6E73] mt-0.5 truncate">
              {song.composer} · Level {song.difficulty_level} · {song.key_signature}
            </p>
          </div>

          <div className="flex items-center gap-3 shrink-0">
            <button
              type="button"
              onClick={() => onToggleLike(song.id)}
              aria-label={isLiked ? "Remove from favorites" : "Add to favorites"}
              className="w-10 h-10 rounded-full bg-white! hover:bg-[#F5F5F7]! flex items-center justify-center transition-colors"
            >
              <Heart
                className={`w-6 h-6 transition-colors ${
                  isLiked
                    ? "fill-[#E53935] text-[#E53935]"
                    : "text-[#151517]"
                }`}
                strokeWidth={2}
              />
            </button>

            <button
              type="button"
              onClick={() => setOpenDialogue(false)}
              aria-label="Close modal"
              className="w-9 h-9 rounded-full border-2! border-[#151517]! bg-white! hover:bg-[#F5F5F7]! text-[#151517] flex items-center justify-center transition-colors"
            >
              <X className="w-4 h-4" strokeWidth={2.5} />
            </button>
          </div>
        </div>

        {/* Main 2-Column Body */}
        <div className="grid grid-cols-1 md:grid-cols-12 gap-8 items-center mt-5">
          {/* Left: Square Artwork */}
          <div className="md:col-span-5">
            <div className="relative aspect-square w-full rounded-2xl overflow-hidden shadow-lg bg-[#151517]">
              <Image
                src={coverSrc}
                alt={song.title}
                fill
                unoptimized={!isLocalCover}
                sizes="(min-width: 768px) 40vw, 100vw"
                className="object-cover"
              />

              {isPaid && (
                <div className="absolute top-[20px] -left-[36px] w-[132px] py-1 -rotate-45 bg-[#D4AF37] text-center text-[11px] font-semibold text-[#151517] shadow-sm pointer-events-none select-none">
                  Premium
                </div>
              )}
            </div>
          </div>

          {/* Right: Real Difficulty Summary + Practice Slice Modes + Mode Selector & CTA */}
          <div className="md:col-span-7 flex flex-col justify-between gap-6">
            <div className="space-y-2">
              <div className="flex flex-wrap items-center justify-between gap-2 pb-2 border-b border-[#F0F0F2]">
                <span className="text-xs font-semibold uppercase tracking-wider text-[#6E6E73]">
                  Practice Scope
                </span>
                <span className="inline-flex items-center gap-1.5 rounded-full bg-[#F8F6F1] border border-[#E6E0D4] px-3 py-1 text-xs font-semibold text-[#151517]">
                  {difficultyName} · Level {song.difficulty_level}/18
                </span>
              </div>

              <div className="divide-y divide-[#F0F0F2]">
                {SLICE_OPTIONS.map((row) => {
                  const isRowLocked = isLocked && row.requiresPro;

                  return (
                    <div
                      key={row.slice}
                      className="py-3.5 first:pt-2 flex items-center justify-between gap-4"
                    >
                      <div className="flex items-center gap-2.5 min-w-0 flex-1">
                        {isRowLocked && (
                          <Lock
                            className="w-4 h-4 text-[#151517] shrink-0"
                            strokeWidth={2.2}
                            aria-label="Locked"
                          />
                        )}
                        <div className="min-w-0">
                          <div className="text-[15px] font-medium text-[#151517]">
                            {row.title}
                          </div>
                          <div className="text-xs text-[#6E6E73]">
                            {isRowLocked
                              ? "Pro subscription required for full piece"
                              : isLocked
                                ? `${row.description} (Free Preview)`
                                : row.description}
                          </div>
                        </div>
                      </div>

                      {isRowLocked ? (
                        <div className="flex items-center gap-2 shrink-0">
                          <button
                            type="button"
                            disabled
                            title="Upgrade to Pro to unlock full-piece playback"
                            className="inline-flex items-center gap-1.5 rounded-full bg-[#F4F4F6] px-3.5 py-2 text-xs font-medium text-[#6E6E73] opacity-55 cursor-not-allowed"
                          >
                            <Lock className="w-3.5 h-3.5" />
                            {row.actionLabel}
                          </button>
                          <Link
                            href="/pricing"
                            onClick={() => setOpenDialogue(false)}
                            className="text-xs font-semibold text-[#9B7812] hover:underline no-underline whitespace-nowrap"
                          >
                            Pro →
                          </Link>
                        </div>
                      ) : (
                        <button
                          type="button"
                          onClick={() => launchPractice(row.slice, isLocked)}
                          title={
                            isLocked
                              ? `Preview ${difficultyName} · ${row.title}`
                              : `Play ${difficultyName} · ${row.title}`
                          }
                          className="group inline-flex items-center gap-2 rounded-full bg-[#F8F6F1]! hover:bg-[#FDF6DC]! border! border-[#E6E0D4]! hover:border-[#D4AF37]! px-4 py-2 text-xs font-semibold text-[#151517] cursor-pointer transition-colors shrink-0"
                        >
                          <Star
                            className="w-4 h-4 text-[#151517] group-hover:text-[#D4AF37] group-hover:fill-[#D4AF37] transition-colors"
                            strokeWidth={1.8}
                          />
                          <span>{isLocked ? `Preview · ${row.actionLabel}` : row.actionLabel}</span>
                        </button>
                      )}
                    </div>
                  );
                })}
              </div>
            </div>

            {/* Clean Mode Selector + Primary CTA Strip */}
            <div className="pt-4 border-t border-[#ECECEE] flex flex-col sm:flex-row sm:items-center justify-between gap-3">
              <div
                className="bg-[#F4F4F6] rounded-xl p-1 inline-flex items-center gap-1 self-start"
                role="group"
                aria-label="Practice mode"
              >
                {MODE_OPTIONS.map((m) => {
                  const active = selectedMode === m.id;
                  return (
                    <button
                      key={m.id}
                      type="button"
                      onClick={() => setSelectedMode(m.id)}
                      className={`px-3 py-1.5 rounded-lg text-xs transition-all ${
                        active
                          ? "bg-white! text-[#151517] font-semibold shadow-xs"
                          : "text-[#6E6E73] hover:text-[#151517] font-medium"
                      }`}
                    >
                      {m.label}
                    </button>
                  );
                })}
              </div>

              {isLocked ? (
                <div className="flex flex-wrap items-center gap-2.5">
                  <button
                    type="button"
                    onClick={() => launchPractice("chopped", true)}
                    className="inline-flex items-center gap-1.5 rounded-full bg-[#F2F3F7]! border! border-[#E2E3E8]! px-4 py-2.5 text-xs font-semibold text-[#151517] hover:bg-[#E7E8ED]! transition-colors"
                  >
                    <Play className="w-3.5 h-3.5 fill-[#151517]" />
                    Preview Section
                  </button>
                  <Link
                    href="/pricing"
                    onClick={() => setOpenDialogue(false)}
                    className="inline-flex items-center gap-1.5 rounded-full bg-gradient-to-r! from-[#FFD700]! via-[#FFB800]! to-[#FFEC8B]! px-5 py-2.5 text-xs font-bold text-[#151517] no-underline shadow-sm hover:opacity-95 transition-opacity"
                  >
                    <Crown className="w-3.5 h-3.5" />
                    Upgrade to Pro
                  </Link>
                </div>
              ) : (
                <button
                  type="button"
                  onClick={() => launchPractice("whole", false)}
                  className="inline-flex items-center justify-center gap-2 rounded-full bg-gradient-to-r! from-[#FFD700]! via-[#FFB800]! to-[#FFEC8B]! px-6 py-2.5 text-sm font-bold text-[#151517] shadow-sm hover:opacity-95 transition-opacity"
                >
                  <Play className="w-4 h-4 fill-[#151517]" />
                  Start Playing
                </button>
              )}
            </div>
          </div>
        </div>
      </div>
    </div>
  );
}
