"use client";

import React, { Suspense, useEffect, useState } from "react";
import { useSearchParams } from "next/navigation";
import { LessonPracticeWorkspace } from "@/features/lessons/LessonPracticeWorkspace";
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

  const songId = searchParams.get("songId");
  const rawTitle = searchParams.get("title") || "";
  const rawFile = searchParams.get("file") || "";
  const source = searchParams.get("source") || "library";
  const lessonId =
    searchParams.get("lessonid") || searchParams.get("lessonId") || "0";
  const difficulty = searchParams.get("difficulty") || "";
  const cursorMode = parseSliceMode(searchParams.get("cursor"));
  const practiceMode = parsePracticeMode(searchParams.get("mode"));

  const [songMeta, setSongMeta] = useState<Partial<LibrarySong> | null>(null);

  useEffect(() => {
    let active = true;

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
              });
            }
          }
        }
      } catch {
        /* ignore metadata enrichment errors */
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

  return (
    <LessonPracticeWorkspace
      key={lessonUid}
      songId={songId}
      cdnFileName={resolvedFile || null}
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
      initialSliceMode={cursorMode}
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
