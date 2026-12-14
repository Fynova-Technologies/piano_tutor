"use client";

import React, { Suspense, useEffect, useState } from "react";
import Link from "next/link";
import { useSearchParams } from "next/navigation";
import { ArrowLeft, Crown, Lock, Play } from "lucide-react";
import { LessonPracticeWorkspace } from "@/features/lessons/LessonPracticeWorkspace";
import { useSubscription } from "@/hooks/subscribed/issubscribed";
import type {
  BackingStyle,
  LibrarySong,
  PracticeMode,
  SliceMode,
} from "@/types/keynata";

function parsePracticeMode(raw: string | null): PracticeMode {
  const v = (raw || "").toLowerCase();
  if (v === "learn" || v === "practice" || v === "play") return v;
  return "play";
}

function parseSliceMode(raw: string | null): SliceMode {
  const v = (raw || "").toLowerCase();
  if (v === "whole" || v === "chopped" || v === "minced") return v;
  return "whole";
}

function LibraryPlayerContent() {
  const searchParams = useSearchParams();
  const { isSubscribed, loading: subLoading } = useSubscription();

  const songId = searchParams.get("songId");
  const rawTitle = searchParams.get("title") || "";
  const rawFile = searchParams.get("file") || "";
  const source = searchParams.get("source") || "library";
  const lessonId =
    searchParams.get("lessonid") || searchParams.get("lessonId") || "0";
  const difficulty = searchParams.get("difficulty") || "";
  const cursorMode = parseSliceMode(searchParams.get("cursor"));
  const practiceMode = parsePracticeMode(searchParams.get("mode"));
  const isPreviewParam = searchParams.get("preview") === "1";

  const [songMeta, setSongMeta] = useState<Partial<LibrarySong> | null>(null);
  const [metaLoaded, setMetaLoaded] = useState(false);

  useEffect(() => {
    let active = true;
    setMetaLoaded(false);

    async function loadSongMetadata() {
      try {
        if (songId) {
          const res = await fetch(
            `/api/library-catalog/${encodeURIComponent(songId)}`,
          ).catch(() => null);
          if (res && res.ok) {
            const payload = await res.json();
            const song = payload?.song ?? payload;
            if (song && active) {
              setSongMeta(song);
              return;
            }
          }
        }

        const seedRes = await fetch("/library-seed.json").catch(() => null);
        if (seedRes && seedRes.ok) {
          const seed = await seedRes.json();
          const songs: LibrarySong[] = Array.isArray(seed)
            ? seed
            : Array.isArray(seed?.songs)
              ? seed.songs
              : [];
          const match = songs.find(
            (s) =>
              (songId && s.id === songId) ||
              (rawFile && s.musicxml_url === rawFile) ||
              (rawTitle && s.title.toLowerCase() === rawTitle.toLowerCase()),
          );
          if (match && active) {
            setSongMeta(match);
            return;
          }
        }

        const legacyRes = await fetch("/library.json").catch(() => null);
        if (legacyRes && legacyRes.ok) {
          const list = await legacyRes.json();
          if (Array.isArray(list)) {
            const match = list.find(
              // eslint-disable-next-line @typescript-eslint/no-explicit-any
              (s: any) =>
                (lessonId !== "0" && String(s.id) === String(lessonId)) ||
                (rawFile && s.file === rawFile),
            );
            if (match && active) {
              setSongMeta({
                id: String(match.id),
                title: match.title,
                subtitle: match.subtitle,
                composer: match.artist?.name || "Traditional",
                musicxml_url: match.file,
                cover_image: match.imageUrl,
                difficulty_tier: match.categories?.difficulty?.level,
                access_tier: match.isPremium ? "paid" : "free",
              });
            }
          }
        }
      } catch {
        /* ignore metadata enrichment errors */
      } finally {
        if (active) setMetaLoaded(true);
      }
    }

    void loadSongMetadata();
    return () => {
      active = false;
    };
  }, [songId, rawFile, rawTitle, lessonId]);

  const resolvedTitle = rawTitle || songMeta?.title || "Library Piece";
  const resolvedFile = rawFile || songMeta?.musicxml_url || "";
  const resolvedId = songId || lessonId || resolvedFile || resolvedTitle;
  const lessonUid = `library-${resolvedId}`;
  const subtitle = songMeta?.composer || undefined;

  const isPaidSong = songMeta?.access_tier === "paid";
  const isLocked = isPaidSong && !isSubscribed;

  if (!metaLoaded || subLoading) {
    return (
      <div className="min-h-screen bg-[#F8F6F1] flex flex-col items-center justify-center gap-3 p-8">
        <div className="w-9 h-9 rounded-full border-2 border-[#D4AF37] border-t-transparent animate-spin" />
        <p className="text-sm text-[#6E6E73] font-medium">Loading repertoire…</p>
      </div>
    );
  }

  if (isLocked && !isPreviewParam) {
    const previewParams = new URLSearchParams(searchParams.toString());
    previewParams.set("cursor", cursorMode === "minced" ? "minced" : "chopped");
    previewParams.set("preview", "1");

    return (
      <div className="min-h-screen bg-[#F8F6F1] flex items-center justify-center px-4 py-12 text-[#151517]">
        <div className="max-w-lg w-full rounded-3xl bg-white border border-[#E6E0D4] shadow-xl p-8 text-center space-y-5">
          <div className="w-14 h-14 rounded-2xl bg-[#D4AF37]/15 border border-[#D4AF37]/40 text-[#9B7812] flex items-center justify-center mx-auto">
            <Lock className="w-7 h-7" />
          </div>

          <div className="space-y-1.5">
            <span className="inline-flex items-center gap-1.5 rounded-full bg-[#D4AF37]/15 px-3 py-1 text-[11px] font-bold uppercase tracking-wider text-[#8E6F18]">
              <Crown className="w-3.5 h-3.5" />
              Keynata Pro Repertoire
            </span>
            <h1 className="font-playfair text-2xl sm:text-3xl font-bold text-[#151517]">
              {resolvedTitle}
            </h1>
            {subtitle && (
              <p className="text-sm text-[#6E6E73]">
                {subtitle}
                {songMeta?.difficulty_level
                  ? ` · Level ${songMeta.difficulty_level}/18`
                  : ""}
              </p>
            )}
          </div>

          <p className="text-sm text-[#535356] leading-relaxed">
            Upgrade to Keynata Pro to unlock full-piece playback, scoring, and all
            practice arrangements for this piece, or try a section preview first.
          </p>

          <div className="flex flex-col sm:flex-row items-center justify-center gap-3 pt-2">
            <Link
              href="/pricing"
              className="w-full sm:w-auto inline-flex items-center justify-center gap-2 rounded-full bg-gradient-to-r from-[#FFD700] via-[#FFB800] to-[#FFEC8B] px-6 py-3 text-sm font-bold text-[#151517] no-underline shadow-sm hover:opacity-95 transition-opacity"
            >
              <Crown className="w-4 h-4" />
              Upgrade to Pro
            </Link>
            <Link
              href={`/librarysongs?${previewParams.toString()}`}
              className="w-full sm:w-auto inline-flex items-center justify-center gap-2 rounded-full bg-[#F4F4F6] border border-[#E2E3E8] px-5 py-3 text-xs font-semibold text-[#151517] no-underline hover:bg-[#EAEAEF] transition-colors"
            >
              <Play className="w-3.5 h-3.5 fill-[#151517]" />
              Try Section Preview
            </Link>
          </div>

          <div className="pt-2">
            <Link
              href="/library"
              className="inline-flex items-center gap-1.5 text-xs font-medium text-[#6E6E73] hover:text-[#151517] no-underline"
            >
              <ArrowLeft className="w-3.5 h-3.5" />
              Back to Music Library
            </Link>
          </div>
        </div>
      </div>
    );
  }

  const effectiveSliceMode: SliceMode = isLocked
    ? cursorMode === "minced"
      ? "minced"
      : "chopped"
    : cursorMode;

  const effectiveCdnFileName =
    isLocked && isPreviewParam && songId && !songId.startsWith("sm_")
      ? `/api/library-catalog/${encodeURIComponent(songId)}/musicxml?preview=1`
      : resolvedFile || null;

  return (
    <div className="flex flex-col min-h-screen">
      {isLocked && isPreviewParam && (
        <div className="bg-[#151517] text-[#F8F6F1] border-b border-[#D4AF37]/30 px-4 py-2.5 flex flex-wrap items-center justify-between gap-3">
          <div className="flex items-center gap-2 text-xs sm:text-sm">
            <span className="inline-flex items-center gap-1 rounded-full bg-[#D4AF37]/20 border border-[#D4AF37]/40 px-2.5 py-0.5 text-[11px] font-bold text-[#D4AF37]">
              <Crown className="w-3 h-3" />
              Pro Preview
            </span>
            <span className="text-white/85">
              Practicing section preview ({effectiveSliceMode === "minced" ? "Short" : "Sections"}) of{" "}
              <strong className="text-white">{resolvedTitle}</strong>. Upgrade for the full piece.
            </span>
          </div>
          <Link
            href="/pricing"
            className="inline-flex items-center gap-1.5 rounded-full bg-[#D4AF37] text-[#151517] px-4 py-1.5 text-xs font-bold no-underline hover:bg-[#e4c048] transition-colors shrink-0"
          >
            <Crown className="w-3.5 h-3.5" />
            Upgrade to Pro
          </Link>
        </div>
      )}

      <div className="flex-1">
        <LessonPracticeWorkspace
          key={`${lessonUid}-${isLocked ? "preview" : "full"}`}
          songId={isLocked && isPreviewParam ? null : songId}
          cdnFileName={effectiveCdnFileName}
          externalXml={null}
          xmlRenderKey={0}
          courseTitle={resolvedTitle}
          subtitle={subtitle}
          lessonSource={source}
          lessonId={String(resolvedId)}
          displayFileName={resolvedFile || resolvedTitle}
          lessonUid={lessonUid}
          sessionCategory="library_song"
          fkid="library"
          initialPracticeMode={practiceMode}
          initialSliceMode={effectiveSliceMode}
          initialBpm={songMeta?.tempo_bpm}
          initialBackingStyle={
            (songMeta?.backing_style as BackingStyle | undefined) ?? "classical"
          }
          videoUrl={songMeta?.video_url ?? null}
          backingAudioUrl={songMeta?.audio_url ?? null}
          videoDurationSec={songMeta?.duration_sec}
          coverImage={songMeta?.cover_image || "/songs/s1.jpg"}
          difficultyLabel={difficulty || songMeta?.difficulty_tier}
          focusSkills={songMeta?.tags?.slice(0, 3)}
        />
      </div>
    </div>
  );
}

export default function LibraryPlayPage() {
  return (
    <Suspense
      fallback={
        <div className="p-8 text-center text-black/60">
          Loading repertoire…
        </div>
      }
    >
      <LibraryPlayerContent />
    </Suspense>
  );
}
