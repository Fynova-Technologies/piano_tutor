"use client";

import { useCallback, useEffect, useRef, useState } from "react";
import Link from "next/link";
import { BookOpen, Music2, Play, Sparkles, Square, Target } from "lucide-react";
import type { VideoItem } from "@/lib/video";
import { syncedAccompanimentEngine } from "@/lib/audio/syncedAccompanimentEngine";
import { midiToNoteName } from "@/lib/musicxml/parseScoreTimeline";

interface PreviewScene {
  id: number;
  label: string;
  headline: string;
  description: string;
  arpeggio: number[];
  icon: typeof BookOpen;
}

const PREVIEW_SCENES: PreviewScene[] = [
  {
    id: 0,
    label: "1. Guided Method",
    headline: "Conservatory lessons at your own pace",
    description:
      "Master rhythm, pitch, and two-hand coordination across 6 progressive levels with instant feedback.",
    arpeggio: [60, 64, 67, 72, 67, 64, 60, 67],
    icon: BookOpen,
  },
  {
    id: 1,
    label: "2. Wait Mode & Backing",
    headline: "Play every note right before moving on",
    description:
      "The glowing gold cursor waits patiently on each note, then locks in with studio piano and rhythm accompaniment.",
    arpeggio: [60, 64, 67, 71, 72, 71, 67, 64],
    icon: Target,
  },
  {
    id: 2,
    label: "3. Song Library",
    headline: "Repertoire you actually want to play",
    description:
      "Practice full pieces or focused bar-by-bar sections across classical, jazz, folk, and modern piano.",
    arpeggio: [60, 62, 64, 67, 69, 72, 67, 64],
    icon: Music2,
  },
];

const WHITE_KEYS = [60, 62, 64, 65, 67, 69, 71, 72];
const BLACK_KEYS = [
  { midi: 61, leftPct: 12.5 },
  { midi: 63, leftPct: 25 },
  { midi: 66, leftPct: 50 },
  { midi: 68, leftPct: 62.5 },
  { midi: 70, leftPct: 75 },
];

const FIRST_LESSON_HREF =
  "/lessons?id=1&fkid=1&lessonid=1&title=Whole+Notes+%26+Whole+Rests+%2F+Semibreves&file=1A%2FWholenotes.mxl&source=Method-1A&category=method_lesson";

export default function VideoModal({
  video,
  onClose,
}: {
  video: VideoItem;
  onClose: () => void;
}) {
  const [sceneIdx, setSceneIdx] = useState(0);
  const [isPlaying, setIsPlaying] = useState(false);
  const [activeMidi, setActiveMidi] = useState<number | null>(null);

  const timerRef = useRef<ReturnType<typeof setTimeout> | null>(null);
  const keyFlashTimerRef = useRef<ReturnType<typeof setTimeout> | null>(null);
  const playingRef = useRef(false);
  const runIdRef = useRef(0);
  const stepRef = useRef(0);
  const sceneRef = useRef(0);

  const stopPreview = useCallback(() => {
    runIdRef.current += 1;
    playingRef.current = false;
    setIsPlaying(false);
    setActiveMidi(null);
    if (timerRef.current) {
      clearTimeout(timerRef.current);
      timerRef.current = null;
    }
    if (keyFlashTimerRef.current) {
      clearTimeout(keyFlashTimerRef.current);
      keyFlashTimerRef.current = null;
    }
  }, []);

  const flashKey = useCallback((midi: number, durationMs = 340) => {
    setActiveMidi(midi);
    if (keyFlashTimerRef.current) {
      clearTimeout(keyFlashTimerRef.current);
    }
    keyFlashTimerRef.current = setTimeout(() => {
      setActiveMidi((curr) => (curr === midi ? null : curr));
    }, durationMs);
  }, []);

  const scheduleNextNote = useCallback(() => {
    if (!playingRef.current) return;
    const currentScene = PREVIEW_SCENES[sceneRef.current] ?? PREVIEW_SCENES[0];
    const notes = currentScene.arpeggio;
    const noteIndex = stepRef.current % notes.length;
    const midi = notes[noteIndex];

    flashKey(midi, 320);
    void syncedAccompanimentEngine.playUserNote(midi, 0.55);

    stepRef.current += 1;
    if (stepRef.current % notes.length === 0) {
      const nextScene = (sceneRef.current + 1) % PREVIEW_SCENES.length;
      sceneRef.current = nextScene;
      setSceneIdx(nextScene);
    }

    timerRef.current = setTimeout(scheduleNextNote, 360);
  }, [flashKey]);

  const startPreview = useCallback(async () => {
    stopPreview();
    const runId = ++runIdRef.current;
    playingRef.current = true;
    setIsPlaying(true);
    stepRef.current = 0;
    try {
      await syncedAccompanimentEngine.ensureInitialized();
    } catch {
      /* fallback inside playUserNote handles playback */
    }
    if (playingRef.current && runIdRef.current === runId) {
      scheduleNextNote();
    }
  }, [scheduleNextNote, stopPreview]);

  const handleSelectScene = (idx: number) => {
    sceneRef.current = idx;
    stepRef.current = 0;
    setSceneIdx(idx);
  };

  const handleKeyPress = (midi: number) => {
    flashKey(midi, 360);
    void syncedAccompanimentEngine.playUserNote(midi, 0.55);
  };

  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if (e.key === "Escape") {
        stopPreview();
        onClose();
      }
    };
    const onHidden = () => {
      if (document.visibilityState === "hidden") stopPreview();
    };
    document.addEventListener("keydown", onKey);
    document.addEventListener("visibilitychange", onHidden);
    const prev = document.body.style.overflow;
    document.body.style.overflow = "hidden";
    return () => {
      stopPreview();
      document.removeEventListener("keydown", onKey);
      document.removeEventListener("visibilitychange", onHidden);
      document.body.style.overflow = prev;
    };
  }, [onClose, stopPreview]);

  const activeScene = PREVIEW_SCENES[sceneIdx] ?? PREVIEW_SCENES[0];
  const SceneIcon = activeScene.icon;

  return (
    <div
      role="dialog"
      aria-modal="true"
      aria-label={video.title}
      onClick={() => {
        stopPreview();
        onClose();
      }}
      className="fixed inset-0 z-[100] flex items-center justify-center bg-black/85 backdrop-blur-sm p-4"
    >
      <div
        onClick={(e) => e.stopPropagation()}
        className="relative w-full max-w-5xl"
      >
        <button
          type="button"
          onClick={() => {
            stopPreview();
            onClose();
          }}
          aria-label="Close preview"
          className="absolute -top-10 right-0 text-white/80 hover:text-white text-sm tracking-[0.2em] uppercase"
        >
          Close ✕
        </button>

        <div className="relative w-full max-h-[85vh] overflow-y-auto sm:aspect-video rounded-2xl border border-[#D4AF37]/35 bg-[#050507] shadow-[0_0_70px_rgba(212,175,55,0.22)]">
          {/* Subtle luxury ambient glow */}
          <div
            className="pointer-events-none absolute inset-0"
            style={{
              background:
                "radial-gradient(ellipse 65% 45% at 50% 10%, rgba(212,175,55,0.16) 0%, transparent 70%), radial-gradient(ellipse 55% 40% at 85% 90%, rgba(212,175,55,0.08) 0%, transparent 70%)",
            }}
          />

          <div className="relative z-10 flex h-full flex-col justify-between gap-5 p-5 sm:p-8 text-[#F8F6F1]">
            {/* Header + Play/Stop control */}
            <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
              <div>
                <div className="inline-flex items-center gap-2 rounded-full border border-[#D4AF37]/35 bg-[#D4AF37]/10 px-3 py-1 text-[11px] font-semibold uppercase tracking-[0.16em] text-[#E8C97A]">
                  <Sparkles className="w-3.5 h-3.5 text-[#D4AF37]" />
                  Keynata Interactive Preview
                </div>
                <h2 className="mt-2 font-playfair text-2xl sm:text-3xl font-bold text-[#F8F6F1]">
                  {activeScene.headline}
                </h2>
              </div>

              <button
                type="button"
                onClick={() => {
                  if (isPlaying) {
                    stopPreview();
                  } else {
                    void startPreview();
                  }
                }}
                className={`inline-flex shrink-0 items-center justify-center gap-2 rounded-full px-5 py-2.5 text-sm font-bold transition-all ${
                  isPlaying
                    ? "border border-[#D4AF37]/60 bg-[#D4AF37]/15 text-[#F3DC8F] hover:bg-[#D4AF37]/25"
                    : "bg-gradient-to-r from-[#D4AF37] to-[#F3DC8F] text-[#050507] shadow-[0_6px_24px_rgba(212,175,55,0.35)] hover:opacity-95"
                }`}
              >
                {isPlaying ? (
                  <>
                    <Square className="w-3.5 h-3.5 fill-current" />
                    Stop
                  </>
                ) : (
                  <>
                    <Play className="w-4 h-4 fill-current" />
                    Play Preview
                  </>
                )}
              </button>
            </div>

            {/* 3 Scene Cards */}
            <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
              {PREVIEW_SCENES.map((scene, idx) => {
                const Icon = scene.icon;
                const active = sceneIdx === idx;
                return (
                  <button
                    key={scene.id}
                    type="button"
                    onClick={() => handleSelectScene(idx)}
                    className={`text-left rounded-xl border p-3.5 sm:p-4 transition-all ${
                      active
                        ? "border-[#D4AF37] bg-[#D4AF37]/12 shadow-[0_0_24px_rgba(212,175,55,0.16)]"
                        : "border-white/10 bg-white/[0.03] hover:border-white/25"
                    }`}
                  >
                    <div className="flex items-center justify-between gap-2 mb-1.5">
                      <span
                        className={`text-xs font-semibold ${
                          active ? "text-[#F3DC8F]" : "text-white/75"
                        }`}
                      >
                        {scene.label}
                      </span>
                      <Icon
                        className={`w-4 h-4 shrink-0 ${
                          active ? "text-[#D4AF37]" : "text-white/45"
                        }`}
                      />
                    </div>
                    <p className="text-xs leading-relaxed text-white/65">
                      {scene.description}
                    </p>
                  </button>
                );
              })}
            </div>

            {/* 1-Octave Interactive Mini-Piano */}
            <div className="rounded-xl border border-white/10 bg-[#0A0A0E] p-3.5 sm:p-4">
              <div className="flex items-center justify-between text-xs text-white/65 mb-2.5">
                <span className="inline-flex items-center gap-2">
                  <SceneIcon className="w-3.5 h-3.5 text-[#D4AF37]" />
                  <span>
                    Click any key or press{" "}
                    <strong className="text-[#F3DC8F] font-semibold px-0.5">
                      Play Preview
                    </strong>{" "}
                    to hear Keynata&apos;s grand piano
                  </span>
                </span>
                <span className="font-dm-mono text-[#D4AF37]">
                  {activeMidi !== null ? midiToNoteName(activeMidi) : "C4 – C5"}
                </span>
              </div>

              <div className="relative h-28 sm:h-32 w-full select-none">
                {/* White keys */}
                <div className="flex h-full w-full gap-1">
                  {WHITE_KEYS.map((midi) => {
                    const lit = activeMidi === midi;
                    return (
                      <button
                        key={midi}
                        type="button"
                        onClick={() => handleKeyPress(midi)}
                        aria-label={`Play ${midiToNoteName(midi)}`}
                        className={`relative flex-1 h-full rounded-b-lg border transition-all flex items-end justify-center pb-2 text-[11px] font-dm-mono ${
                          lit
                            ? "bg-gradient-to-b from-[#F5E09B] to-[#D4AF37] border-[#F3DC8F] text-[#050507] font-bold shadow-[0_0_24px_rgba(212,175,55,0.65)] translate-y-[1px]"
                            : "bg-gradient-to-b from-[#FAF7F0] to-[#EAE3D5] border-[#C9C1B0] text-[#5C5549] hover:from-[#FFFDF7] hover:to-[#F3ECDC]"
                        }`}
                      >
                        {midiToNoteName(midi)}
                      </button>
                    );
                  })}
                </div>

                {/* Black keys */}
                {BLACK_KEYS.map(({ midi, leftPct }) => {
                  const lit = activeMidi === midi;
                  return (
                    <button
                      key={midi}
                      type="button"
                      onClick={() => handleKeyPress(midi)}
                      aria-label={`Play ${midiToNoteName(midi)}`}
                      style={{ left: `${leftPct}%` }}
                      className={`absolute top-0 z-10 -translate-x-1/2 w-[7.2%] h-[60%] rounded-b-md border transition-all ${
                        lit
                          ? "bg-gradient-to-b from-[#F3DC8F] to-[#B88E1E] border-[#F5E09B] shadow-[0_0_20px_rgba(212,175,55,0.75)] translate-y-[1px]"
                          : "bg-gradient-to-b from-[#242429] to-[#0A0A0D] border-black shadow-[0_4px_10px_rgba(0,0,0,0.65)] hover:from-[#32323A]"
                      }`}
                    />
                  );
                })}
              </div>
            </div>

            {/* Footer CTAs */}
            <div className="flex flex-wrap items-center justify-between gap-3 pt-1">
              <span className="text-xs text-white/55">
                Ready in seconds — no download required
              </span>
              <div className="flex flex-wrap items-center gap-3">
                <Link
                  href="/videos"
                  onClick={() => {
                    stopPreview();
                    onClose();
                  }}
                  className="inline-flex items-center gap-2 rounded-full border border-white/20 bg-white/5 px-4 py-2 text-xs sm:text-sm font-semibold text-[#F8F6F1] no-underline hover:border-[#D4AF37]/50 hover:text-[#F3DC8F] transition-colors"
                >
                  Video Guides
                </Link>
                <Link
                  href={FIRST_LESSON_HREF}
                  onClick={() => {
                    stopPreview();
                    onClose();
                  }}
                  className="inline-flex items-center gap-2 rounded-full bg-gradient-to-r from-[#D4AF37] to-[#F3DC8F] px-5 py-2 text-xs sm:text-sm font-bold text-[#050507] no-underline shadow-[0_6px_20px_rgba(212,175,55,0.28)] hover:opacity-95 transition-opacity"
                >
                  Start First Lesson →
                </Link>
              </div>
            </div>
          </div>
        </div>
      </div>
    </div>
  );
}