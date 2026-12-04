"use client";

import React, { useEffect, useMemo, useRef, useState } from "react";
import {
  Maximize2,
  Minimize2,
  Pause,
  Play,
  Video,
  X,
} from "lucide-react";
import { keyFifthsToLabel, midiToNoteName } from "@/lib/musicxml/parseScoreTimeline";
import { syncedAccompanimentEngine } from "@/lib/audio/syncedAccompanimentEngine";
import type { LessonVideoChapter, ParsedScoreTimeline } from "@/types/keynata";

export const AUTO_SHOW_VIDEO_KEY = "keynata_auto_show_lesson_video";

export function readAutoShowLessonVideo(): boolean {
  if (typeof window === "undefined") return true;
  try {
    return localStorage.getItem(AUTO_SHOW_VIDEO_KEY) !== "false";
  } catch {
    return true;
  }
}

export function writeAutoShowLessonVideo(autoShow: boolean): void {
  if (typeof window === "undefined") return;
  try {
    localStorage.setItem(AUTO_SHOW_VIDEO_KEY, autoShow ? "true" : "false");
  } catch {
    /* ignore */
  }
}

export interface LessonVideoPanelProps {
  isOpen: boolean;
  onClose: () => void;
  title: string;
  subtitle?: string;
  source?: string;
  bpm?: number;
  timeSignature?: string;
  keySignature?: string;
  focusSkills?: string[];
  instructorNotes?: string;
  videoUrl?: string | null;
  videoDurationSec?: number;
  videoChapters?: LessonVideoChapter[];
  timeline?: ParsedScoreTimeline | null;
  dontAutoShow: boolean;
  onToggleDontAutoShow: (checked: boolean) => void;
}

const MINI_START_MIDI = 48; // C3
const MINI_END_MIDI = 83; // B5
const BLACK_OFFSETS = new Set([1, 3, 6, 8, 10]);

function isYouTubeUrl(url: string): string | null {
  try {
    const u = new URL(url);
    if (u.hostname.includes("youtu.be")) {
      const id = u.pathname.replace("/", "").trim();
      return id ? `https://www.youtube.com/embed/${id}?rel=0` : null;
    }
    if (u.hostname.includes("youtube.com")) {
      const id = u.searchParams.get("v");
      if (id) return `https://www.youtube.com/embed/${id}?rel=0`;
      if (u.pathname.startsWith("/embed/")) return url;
    }
  } catch {
    /* ignore invalid url */
  }
  return null;
}

function formatTimeSec(sec: number): string {
  const s = Math.max(0, Math.floor(sec));
  const m = Math.floor(s / 60);
  const rem = s % 60;
  return `${m}:${rem.toString().padStart(2, "0")}`;
}

export function LessonVideoPanel({
  isOpen,
  onClose,
  title,
  subtitle,
  bpm,
  timeSignature,
  keySignature,
  instructorNotes,
  videoUrl,
  videoDurationSec,
  videoChapters,
  timeline,
  dontAutoShow,
  onToggleDontAutoShow,
}: LessonVideoPanelProps) {
  const [theater, setTheater] = useState(false);
  const [demoPlaying, setDemoPlaying] = useState(false);
  const [activeRightNotes, setActiveRightNotes] = useState<number[]>([]);
  const [activeLeftNotes, setActiveLeftNotes] = useState<number[]>([]);
  const [activeChapterIdx, setActiveChapterIdx] = useState<number | null>(null);
  const demoTimersRef = useRef<ReturnType<typeof setTimeout>[]>([]);

  const derivedBpm = bpm || timeline?.bpm || 96;
  const derivedMeter =
    timeSignature ||
    (timeline ? `${timeline.beatsPerMeasure}/${timeline.beatType}` : "4/4");
  const derivedKey =
    keySignature ||
    (timeline ? keyFifthsToLabel(timeline.keyFifths) : "C Major");

  const chapters = useMemo<LessonVideoChapter[]>(() => {
    if (videoChapters && videoChapters.length > 0) return videoChapters;
    const totalMeasures = timeline?.totalMeasures ?? 8;
    const estDuration =
      videoDurationSec ||
      Math.max(45, Math.round((timeline?.totalBeats ?? 16) * (60 / derivedBpm) * 1.4));
    return [
      {
        timeSec: 0,
        label: "Hand Position & Posture",
        tip: `Relax curved fingers over ${derivedKey} and find your starting notes.`,
      },
      {
        timeSec: Math.round(estDuration * 0.35),
        label: "Steady Pulse & Rhythm",
        tip: `Count ${derivedMeter} steadily at ${derivedBpm} BPM.`,
      },
      {
        timeSec: Math.round(estDuration * 0.7),
        label: `Phrasing M1–M${totalMeasures}`,
        tip: "Keep melody and harmony balanced through the final measure.",
      },
    ];
  }, [videoChapters, timeline, videoDurationSec, derivedBpm, derivedMeter, derivedKey]);

  const stopDemo = () => {
    for (const t of demoTimersRef.current) clearTimeout(t);
    demoTimersRef.current = [];
    setDemoPlaying(false);
    setActiveRightNotes([]);
    setActiveLeftNotes([]);
  };

  useEffect(() => {
    return () => {
      for (const t of demoTimersRef.current) clearTimeout(t);
      demoTimersRef.current = [];
    };
  }, [title]);

  useEffect(() => {
    if (!isOpen) stopDemo();
  }, [isOpen]);

  const startGuidedDemo = async (fromMeasureIndex = 0) => {
    if (demoPlaying) {
      stopDemo();
      return;
    }

    await syncedAccompanimentEngine.ensureInitialized();

    const allNotes = timeline?.notes ?? [];
    const maxMeasure = Math.min(
      (timeline?.totalMeasures ?? 4) - 1,
      fromMeasureIndex + 5,
    );
    const sliceNotes = allNotes.filter(
      (n) =>
        !n.isTieStop &&
        n.measureIndex >= fromMeasureIndex &&
        n.measureIndex <= maxMeasure,
    );

    if (sliceNotes.length === 0) {
      // Fallback C-major triad demonstration
      const demoSeq = [60, 62, 64, 65, 67, 64, 60];
      setDemoPlaying(true);
      demoSeq.forEach((midi, idx) => {
        const t = setTimeout(() => {
          setActiveRightNotes([midi]);
          setActiveLeftNotes([48]);
          void syncedAccompanimentEngine.playUserNote(midi, 0.38);
          if (idx === demoSeq.length - 1) {
            const endT = setTimeout(stopDemo, 480);
            demoTimersRef.current.push(endT);
          }
        }, idx * 420);
        demoTimersRef.current.push(t);
      });
      return;
    }

    setDemoPlaying(true);
    const baseBeat = sliceNotes[0].startBeat;
    const msPerQuarter = (60 / Math.max(40, derivedBpm)) * 1000;

    // Group simultaneous onsets
    const groups = new Map<
      number,
      { right: number[]; left: number[]; measure: number; maxDur: number }
    >();
    for (const n of sliceNotes) {
      const bucket = Math.round((n.startBeat - baseBeat) * 100) / 100;
      const g = groups.get(bucket) ?? {
        right: [],
        left: [],
        measure: n.measureIndex + 1,
        maxDur: n.durationBeats,
      };
      if (n.hand === "left") {
        if (!g.left.includes(n.midi)) g.left.push(n.midi);
      } else {
        if (!g.right.includes(n.midi)) g.right.push(n.midi);
      }
      g.maxDur = Math.max(g.maxDur, n.durationBeats);
      groups.set(bucket, g);
    }

    const entries = [...groups.entries()].sort((a, b) => a[0] - b[0]);
    let lastEndMs = 600;

    for (const [offsetBeat, g] of entries) {
      const delayMs = Math.max(0, offsetBeat * msPerQuarter);
      const durSec = Math.max(0.18, Math.min(1.8, (g.maxDur * msPerQuarter) / 1000 * 0.9));
      lastEndMs = Math.max(lastEndMs, delayMs + durSec * 1000 + 250);

      const t = setTimeout(() => {
        setActiveRightNotes(g.right);
        setActiveLeftNotes(g.left);
        for (const m of [...g.right, ...g.left]) {
          void syncedAccompanimentEngine.playUserNote(m, durSec);
        }
      }, delayMs);
      demoTimersRef.current.push(t);
    }

    const endTimer = setTimeout(() => {
      stopDemo();
    }, lastEndMs);
    demoTimersRef.current.push(endTimer);
  };

  if (!isOpen) return null;

  const ytEmbed = videoUrl ? isYouTubeUrl(videoUrl) : null;
  const whiteMidis: number[] = [];
  for (let m = MINI_START_MIDI; m <= MINI_END_MIDI; m++) {
    if (!BLACK_OFFSETS.has(m % 12)) whiteMidis.push(m);
  }

  const activeAllNotes = [...activeRightNotes, ...activeLeftNotes];
  const previewTargets =
    activeAllNotes.length > 0
      ? activeAllNotes
      : (timeline?.notes.slice(0, 4).map((n) => n.midi) ?? [60, 64, 67]);

  const panelBody = (
    <div
      className="flex flex-col rounded-2xl overflow-hidden shadow-xl"
      style={{
        backgroundColor: "#0F0F12",
        border: "1px solid rgba(212, 175, 55, 0.28)",
        color: "#F8F6F1",
      }}
    >
      {/* Header */}
      <div
        className="flex items-center justify-between gap-2 px-4 py-3"
        style={{
          background: "linear-gradient(90deg, #151518 0%, #1C1912 100%)",
          borderBottom: "1px solid rgba(255,255,255,0.08)",
        }}
      >
        <div className="flex items-center gap-2 min-w-0">
          <span
            className="flex h-7 w-7 shrink-0 items-center justify-center rounded-lg"
            style={{ backgroundColor: "rgba(212, 175, 55, 0.16)", color: "#D4AF37" }}
          >
            <Video className="h-4 w-4" />
          </span>
          <h3 className="text-sm font-semibold text-white truncate">
            Lesson Video
          </h3>
        </div>

        <div className="flex items-center gap-1 shrink-0">
          <button
            type="button"
            onClick={() => setTheater((v) => !v)}
            title={theater ? "Dock" : "Expand"}
            aria-label={theater ? "Dock video panel" : "Expand video panel"}
            className="rounded-lg p-1.5 text-white/70 hover:text-white transition-colors"
            style={{ backgroundColor: "rgba(255,255,255,0.06)" }}
          >
            {theater ? (
              <Minimize2 className="h-4 w-4" />
            ) : (
              <Maximize2 className="h-4 w-4" />
            )}
          </button>
          <button
            type="button"
            onClick={onClose}
            title="Close"
            aria-label="Close video panel"
            className="rounded-lg p-1.5 text-white/70 hover:text-white transition-colors"
            style={{ backgroundColor: "rgba(255,255,255,0.06)" }}
          >
            <X className="h-4 w-4" />
          </button>
        </div>
      </div>

      {/* Stage: Real Video OR Mini Piano Demo */}
      <div className="p-3.5 space-y-3">
        {videoUrl && ytEmbed ? (
          <div className="relative aspect-video w-full overflow-hidden rounded-xl border border-white/10 bg-black">
            <iframe
              src={ytEmbed}
              title={title}
              className="h-full w-full"
              allow="accelerometer; autoplay; clipboard-write; encrypted-media; gyroscope; picture-in-picture"
              allowFullScreen
            />
          </div>
        ) : videoUrl && /\.(mp4|webm|mov|m4v)(\?.*)?$/i.test(videoUrl) ? (
          <div className="relative aspect-video w-full overflow-hidden rounded-xl border border-white/10 bg-black">
            <video
              src={videoUrl}
              controls
              playsInline
              className="h-full w-full object-contain"
            />
          </div>
        ) : (
          <div
            className="rounded-xl p-3 space-y-2.5"
            style={{
              background:
                "radial-gradient(circle at top right, rgba(212,175,55,0.14), rgba(10,10,12,0.96) 65%)",
              border: "1px solid rgba(212,175,55,0.22)",
            }}
          >
            {/* Mini visual 3-octave keyboard demonstrating RH (gold) & LH (emerald) */}
            <div className="relative h-20 w-full select-none overflow-hidden rounded-lg border border-white/15 bg-[#08080A] p-1">
              <div className="relative flex h-full w-full">
                {whiteMidis.map((midi) => {
                  const isR = activeRightNotes.includes(midi);
                  const isL = activeLeftNotes.includes(midi);
                  const isPreview = !demoPlaying && previewTargets.includes(midi);
                  const bg = isR
                    ? "#D4AF37"
                    : isL
                      ? "#2ECC71"
                      : isPreview
                        ? "#F5E7B2"
                        : "#FAFAFA";
                  return (
                    <div
                      key={midi}
                      onClick={() => void syncedAccompanimentEngine.playUserNote(midi, 0.35)}
                      title={midiToNoteName(midi)}
                      className="relative flex-1 cursor-pointer border-r border-black/20 last:border-r-0 rounded-b-sm transition-colors flex items-end justify-center pb-0.5"
                      style={{ backgroundColor: bg }}
                    >
                      {midi % 12 === 0 && (
                        <span className="text-[8px] font-bold text-black/60 leading-none">
                          {midiToNoteName(midi)}
                        </span>
                      )}
                    </div>
                  );
                })}

                {/* Black keys overlay */}
                {(() => {
                  let whiteIdx = -1;
                  const totalWhite = whiteMidis.length;
                  const blackNodes: React.ReactNode[] = [];
                  for (let m = MINI_START_MIDI; m <= MINI_END_MIDI; m++) {
                    if (!BLACK_OFFSETS.has(m % 12)) {
                      whiteIdx++;
                    } else {
                      const isR = activeRightNotes.includes(m);
                      const isL = activeLeftNotes.includes(m);
                      const isPreview = !demoPlaying && previewTargets.includes(m);
                      const leftPct = ((whiteIdx + 0.68) / totalWhite) * 100;
                      const widthPct = (0.64 / totalWhite) * 100;
                      blackNodes.push(
                        <div
                          key={m}
                          onClick={() => void syncedAccompanimentEngine.playUserNote(m, 0.35)}
                          title={midiToNoteName(m)}
                          className="absolute top-0 z-10 h-[58%] cursor-pointer rounded-b-sm border border-black/80 transition-colors"
                          style={{
                            left: `${leftPct}%`,
                            width: `${widthPct}%`,
                            backgroundColor: isR
                              ? "#D4AF37"
                              : isL
                                ? "#2ECC71"
                                : isPreview
                                  ? "#9C7D22"
                                  : "#16161A",
                          }}
                        />,
                      );
                    }
                  }
                  return blackNodes;
                })()}
              </div>
            </div>

            <div className="flex items-center justify-between gap-2 text-[11px] text-white/70">
              <div className="flex items-center gap-3">
                <span className="inline-flex items-center gap-1.5">
                  <span className="h-2 w-2 rounded-full bg-[#D4AF37]" />
                  RH
                </span>
                <span className="inline-flex items-center gap-1.5">
                  <span className="h-2 w-2 rounded-full bg-[#2ECC71]" />
                  LH
                </span>
              </div>
              <button
                type="button"
                onClick={() => void startGuidedDemo(0)}
                className="inline-flex items-center gap-1.5 rounded-full px-3 py-1.5 text-xs font-semibold transition-transform active:scale-95"
                style={{
                  backgroundColor: "#D4AF37",
                  color: "#0A0A0B",
                }}
              >
                {demoPlaying ? (
                  <>
                    <Pause className="h-3.5 w-3.5" />
                    Stop
                  </>
                ) : (
                  <>
                    <Play className="h-3.5 w-3.5" />
                    Play Demo
                  </>
                )}
              </button>
            </div>
          </div>
        )}

        {/* Single compact mono line */}
        <p className="text-[11px] font-mono text-white/55">
          {derivedKey} · {derivedMeter} · {derivedBpm} BPM
        </p>

        {/* 1 short tip line */}
        {(instructorNotes || subtitle) && (
          <p className="text-xs text-white/75 leading-snug line-clamp-2">
            {instructorNotes || subtitle}
          </p>
        )}

        {/* Timestamped Steps */}
        <div className="space-y-1.5">
          <p className="text-[11px] font-semibold uppercase tracking-wider text-white/55">
            Steps
          </p>
          <div className="space-y-1.5 max-h-44 overflow-y-auto pr-0.5">
            {chapters.map((ch, idx) => {
              const selected = idx === activeChapterIdx;
              return (
                <button
                  key={`${ch.timeSec}-${idx}`}
                  type="button"
                  onClick={() => {
                    setActiveChapterIdx((prev) => (prev === idx ? null : idx));
                    if (!videoUrl) {
                      void startGuidedDemo(Math.min(idx * 2, Math.max(0, (timeline?.totalMeasures ?? 1) - 1)));
                    }
                  }}
                  className="w-full text-left rounded-xl px-3 py-2 transition-colors"
                  style={{
                    backgroundColor: selected
                      ? "rgba(212, 175, 55, 0.14)"
                      : "rgba(255, 255, 255, 0.03)",
                    border: selected
                      ? "1px solid rgba(212, 175, 55, 0.45)"
                      : "1px solid rgba(255, 255, 255, 0.07)",
                  }}
                >
                  <div className="flex items-center justify-between gap-2">
                    <span className="text-xs font-semibold text-white">
                      {ch.label}
                    </span>
                    <span className="text-[10px] font-mono text-[#D4AF37]">
                      {formatTimeSec(ch.timeSec)}
                    </span>
                  </div>
                  {selected && ch.tip && (
                    <p className="mt-1 text-[11px] text-white/70 leading-snug line-clamp-2">
                      {ch.tip}
                    </p>
                  )}
                </button>
              );
            })}
          </div>
        </div>
      </div>

      {/* Footer preference checkbox */}
      <div
        className="px-4 py-2.5 flex items-center justify-between gap-2"
        style={{
          backgroundColor: "rgba(255,255,255,0.03)",
          borderTop: "1px solid rgba(255,255,255,0.08)",
        }}
      >
        <label className="flex items-center gap-2 text-xs text-white/75 cursor-pointer select-none">
          <input
            type="checkbox"
            checked={dontAutoShow}
            onChange={(e) => onToggleDontAutoShow(e.target.checked)}
            className="h-3.5 w-3.5 accent-[#D4AF37] rounded cursor-pointer"
          />
          <span>Don&apos;t auto-open</span>
        </label>
      </div>
    </div>
  );

  if (theater) {
    return (
      <div
        className="fixed inset-0 z-[70] flex items-center justify-center p-4 md:p-8"
        style={{ backgroundColor: "rgba(5, 5, 7, 0.82)", backdropFilter: "blur(6px)" }}
        onClick={() => setTheater(false)}
      >
        <div
          className="w-full max-w-3xl max-h-[90vh] overflow-y-auto"
          onClick={(e) => e.stopPropagation()}
        >
          {panelBody}
        </div>
      </div>
    );
  }

  return (
    <aside className="w-full lg:w-[340px] xl:w-[376px] shrink-0 lg:sticky lg:top-4">
      {panelBody}
    </aside>
  );
}
