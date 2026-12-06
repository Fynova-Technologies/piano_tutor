"use client";

import React, { useCallback, useEffect, useMemo, useRef, useState } from "react";
import {
  CheckCircle2,
  Hand,
  Pause,
  Play,
  RotateCcw,
  Sparkles,
  Video,
  Volume2,
  VolumeX,
  X,
} from "lucide-react";
import {
  keyFifthsToLabel,
  midiToNoteName,
} from "@/lib/musicxml/parseScoreTimeline";
import { syncedAccompanimentEngine } from "@/lib/audio/syncedAccompanimentEngine";
import { teacherVoiceTts } from "@/lib/audio/teacherVoiceTts";
import { AnimatedPianoHands } from "@/components/player/AnimatedPianoHands";
import type { LessonVideoChapter, ParsedScoreTimeline } from "@/types/keynata";

export const AUTO_SHOW_VIDEO_KEY = "keynata_auto_show_lesson_video";

export function readAutoShowLessonVideo(): boolean {
  if (typeof window === "undefined") return false;
  try {
    return localStorage.getItem(AUTO_SHOW_VIDEO_KEY) === "true";
  } catch {
    return false;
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
  onStartPractice?: () => void;
}

const MINI_START_MIDI = 48; // C3
const MINI_END_MIDI = 83; // B5
const BLACK_OFFSETS = new Set([1, 3, 6, 8, 10]);

function isYouTubeUrl(url: string): string | null {
  try {
    const u = new URL(url);
    if (u.hostname.includes("youtu.be")) {
      const id = u.pathname.replace("/", "").trim();
      return id ? `https://www.youtube.com/embed/${id}?rel=0&autoplay=1` : null;
    }
    if (u.hostname.includes("youtube.com")) {
      const id = u.searchParams.get("v");
      if (id) return `https://www.youtube.com/embed/${id}?rel=0&autoplay=1`;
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
  focusSkills,
  instructorNotes,
  videoUrl,
  videoDurationSec,
  videoChapters,
  timeline,
  onStartPractice,
}: LessonVideoPanelProps) {
  const [demoPlaying, setDemoPlaying] = useState(false);
  const [elapsedSec, setElapsedSec] = useState(0);
  const [activeRightNotes, setActiveRightNotes] = useState<number[]>([]);
  const [activeLeftNotes, setActiveLeftNotes] = useState<number[]>([]);
  const [activeChapterIdx, setActiveChapterIdx] = useState<number>(0);
  const [currentMeasureLabel, setCurrentMeasureLabel] = useState<string>("M1");

  // Voice Teacher TTS & Hand overlay toggles
  const [voiceEnabled, setVoiceEnabled] = useState<boolean>(true);
  const voiceEnabledRef = useRef<boolean>(true);
  const [showHands, setShowHands] = useState<boolean>(true);
  const [isSpeaking, setIsSpeaking] = useState<boolean>(false);
  const [spokenSubtitle, setSpokenSubtitle] = useState<string | null>(null);

  const demoTimersRef = useRef<ReturnType<typeof setTimeout>[]>([]);
  const progressIntervalRef = useRef<ReturnType<typeof setInterval> | null>(
    null,
  );
  const playStartWallRef = useRef<number>(0);
  const lastSpokenChapterRef = useRef<number>(-1);

  const derivedBpm = bpm || timeline?.bpm || 96;
  const derivedMeter =
    timeSignature ||
    (timeline ? `${timeline.beatsPerMeasure}/${timeline.beatType}` : "4/4");
  const derivedKey =
    keySignature ||
    (timeline ? keyFifthsToLabel(timeline.keyFifths) : "C Major");

  const hasLeftNotesInScore = useMemo(() => {
    const notes = timeline?.notes ?? [];
    return notes.some((n) => n.hand === "left" || n.midi < 57);
  }, [timeline]);

  const defaultRightAnchorMidi = useMemo(() => {
    const rhNotes = (timeline?.notes ?? []).filter(
      (n) => !n.isTieStop && n.hand !== "left" && n.midi >= 57,
    );
    if (rhNotes.length === 0) return 60;
    const minMidi = Math.min(...rhNotes.slice(0, 12).map((n) => n.midi));
    return Math.max(55, Math.min(72, minMidi));
  }, [timeline]);

  const defaultLeftAnchorMidi = useMemo(() => {
    const lhNotes = (timeline?.notes ?? []).filter(
      (n) => !n.isTieStop && (n.hand === "left" || n.midi < 57),
    );
    if (lhNotes.length === 0) return 48;
    const minMidi = Math.min(...lhNotes.slice(0, 12).map((n) => n.midi));
    return Math.max(48, Math.min(57, minMidi));
  }, [timeline]);

  const chapters = useMemo<LessonVideoChapter[]>(() => {
    if (videoChapters && videoChapters.length > 0) return videoChapters;
    const totalMeasures = timeline?.totalMeasures ?? 8;
    const estDuration =
      videoDurationSec ||
      Math.max(
        30,
        Math.round(((timeline?.totalBeats ?? 16) * 60) / derivedBpm),
      );
    return [
      {
        timeSec: 0,
        label: "Hand Position & Key Overview",
        tip: `Place relaxed curved fingers in ${derivedKey} with your right thumb near ${midiToNoteName(defaultRightAnchorMidi)}.`,
      },
      {
        timeSec: Math.round(estDuration * 0.35),
        label: "Steady Pulse & Rhythm",
        tip: `Count ${derivedMeter} evenly at ${derivedBpm} BPM and watch each numbered finger press cleanly.`,
      },
      {
        timeSec: Math.round(estDuration * 0.7),
        label: `Playing Through M1–M${totalMeasures}`,
        tip: "Keep your eyes slightly ahead of the cursor and aim for 96% for a Gold Trophy.",
      },
    ];
  }, [
    videoChapters,
    timeline,
    videoDurationSec,
    derivedBpm,
    derivedMeter,
    derivedKey,
    defaultRightAnchorMidi,
  ]);

  const totalDemoSec = useMemo(() => {
    if (videoDurationSec && videoDurationSec > 0) return videoDurationSec;
    const scoreSec = timeline?.totalBeats
      ? Math.round((timeline.totalBeats * 60) / Math.max(40, derivedBpm))
      : 16;
    return Math.max(12, Math.min(45, scoreSec));
  }, [videoDurationSec, timeline, derivedBpm]);

  useEffect(() => {
    voiceEnabledRef.current = voiceEnabled;
    teacherVoiceTts.setMuted(!voiceEnabled);
  }, [voiceEnabled]);

  useEffect(() => {
    return teacherVoiceTts.subscribeSpeaking((speaking) => {
      setIsSpeaking(speaking);
    });
  }, []);

  const speakTeacherLine = useCallback((line: string) => {
    setSpokenSubtitle(line);
    if (!voiceEnabledRef.current) return;
    teacherVoiceTts.speak(line, { rate: 0.96, pitch: 1.02, volume: 0.95 });
  }, []);

  const buildChapterNarration = useCallback(
    (chIdx: number): string => {
      const ch = chapters[chIdx] ?? chapters[0];
      if (chIdx === 0) {
        const startNote = midiToNoteName(defaultRightAnchorMidi);
        const coreNote = instructorNotes
          ? instructorNotes
          : ch?.tip ||
            `Place your right hand starting on ${startNote} with relaxed, curved fingers.`;
        return `Welcome to ${title}. We are in ${derivedKey}, ${derivedMeter} time at ${derivedBpm} beats per minute. ${coreNote}`;
      }
      if (chIdx === chapters.length - 1) {
        return `${ch?.label || "Final tip"}. ${ch?.tip || "Keep a steady pulse and press Start Practice when you are ready!"}`;
      }
      return `${ch?.label || "Next step"}. ${ch?.tip || "Watch how the numbered fingers glide smoothly across the keys."}`;
    },
    [
      chapters,
      defaultRightAnchorMidi,
      derivedBpm,
      derivedKey,
      derivedMeter,
      instructorNotes,
      title,
    ],
  );

  const stopDemo = useCallback(() => {
    for (const t of demoTimersRef.current) clearTimeout(t);
    demoTimersRef.current = [];
    if (progressIntervalRef.current) {
      clearInterval(progressIntervalRef.current);
      progressIntervalRef.current = null;
    }
    teacherVoiceTts.stop();
    setDemoPlaying(false);
    setActiveRightNotes([]);
    setActiveLeftNotes([]);
    setSpokenSubtitle(null);
    lastSpokenChapterRef.current = -1;
  }, []);

  useEffect(() => {
    return () => {
      stopDemo();
    };
  }, [stopDemo, title]);

  useEffect(() => {
    if (!isOpen) {
      stopDemo();
      setElapsedSec(0);
      setActiveChapterIdx(0);
      return;
    }
    const onKey = (e: KeyboardEvent) => {
      if (e.key === "Escape") onClose();
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [isOpen, onClose, stopDemo]);

  const startGuidedDemo = useCallback(
    async (fromMeasureIndex = 0, chapterIdxOverride?: number) => {
      if (demoPlaying && chapterIdxOverride === undefined) {
        stopDemo();
        return;
      }
      stopDemo();

      const startChapter = chapterIdxOverride ?? 0;
      setActiveChapterIdx(startChapter);
      lastSpokenChapterRef.current = startChapter;

      await syncedAccompanimentEngine.ensureInitialized();

      // Speak the teacher coaching line immediately!
      speakTeacherLine(buildChapterNarration(startChapter));

      const allNotes = timeline?.notes ?? [];
      const maxMeasure = Math.min(
        (timeline?.totalMeasures ?? 8) - 1,
        fromMeasureIndex + 7,
      );
      const sliceNotes = allNotes.filter(
        (n) =>
          !n.isTieStop &&
          n.measureIndex >= fromMeasureIndex &&
          n.measureIndex <= maxMeasure,
      );

      setDemoPlaying(true);
      playStartWallRef.current = Date.now();
      setElapsedSec(0);

      // Slight lead-in (850ms) so the teacher introduces the hand shape before the first notes play
      const leadInMs = 850;

      if (sliceNotes.length === 0) {
        const demoSeq = [60, 62, 64, 65, 67, 65, 64, 62, 60];
        const totalMs = leadInMs + demoSeq.length * 520 + 600;

        progressIntervalRef.current = setInterval(() => {
          const sec = (Date.now() - playStartWallRef.current) / 1000;
          setElapsedSec(Math.min(totalMs / 1000, sec));
        }, 100);

        demoSeq.forEach((midi, idx) => {
          const t = setTimeout(() => {
            setActiveRightNotes([midi]);
            setActiveLeftNotes(hasLeftNotesInScore ? [48] : []);
            setCurrentMeasureLabel(`M${Math.min(4, Math.floor(idx / 2) + 1)}`);
            void syncedAccompanimentEngine.playUserNote(midi, 0.44);
            if (idx === demoSeq.length - 1) {
              const endT = setTimeout(stopDemo, 620);
              demoTimersRef.current.push(endT);
            }
          }, leadInMs + idx * 520);
          demoTimersRef.current.push(t);
        });
        return;
      }

      const baseBeat = sliceNotes[0].startBeat;
      // Slightly slower teaching tempo (~88%) so beginners can clearly follow each finger!
      const teachingBpm = Math.max(48, Math.round(derivedBpm * 0.9));
      const msPerQuarter = (60 / teachingBpm) * 1000;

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
      let lastEndMs = leadInMs + 900;

      for (const [offsetBeat, g] of entries) {
        const delayMs = leadInMs + Math.max(0, offsetBeat * msPerQuarter);
        const durSec = Math.max(
          0.22,
          Math.min(1.8, ((g.maxDur * msPerQuarter) / 1000) * 0.9),
        );
        lastEndMs = Math.max(lastEndMs, delayMs + durSec * 1000 + 350);

        const t = setTimeout(() => {
          setActiveRightNotes(g.right);
          setActiveLeftNotes(g.left);
          setCurrentMeasureLabel(`M${g.measure}`);
          for (const m of [...g.right, ...g.left]) {
            void syncedAccompanimentEngine.playUserNote(m, durSec);
          }
        }, delayMs);
        demoTimersRef.current.push(t);
      }

      const runDurationSec = Math.max(2, lastEndMs / 1000);
      progressIntervalRef.current = setInterval(() => {
        const sec = (Date.now() - playStartWallRef.current) / 1000;
        setElapsedSec(Math.min(runDurationSec, sec));
        const pct = sec / runDurationSec;
        const chIdx = Math.min(
          chapters.length - 1,
          Math.floor(pct * chapters.length),
        );
        if (
          chapterIdxOverride === undefined &&
          chIdx !== lastSpokenChapterRef.current
        ) {
          lastSpokenChapterRef.current = chIdx;
          setActiveChapterIdx(chIdx);
          speakTeacherLine(buildChapterNarration(chIdx));
        }
      }, 120);

      const endTimer = setTimeout(() => {
        stopDemo();
      }, lastEndMs + 300);
      demoTimersRef.current.push(endTimer);
    },
    [
      buildChapterNarration,
      chapters.length,
      demoPlaying,
      derivedBpm,
      hasLeftNotesInScore,
      speakTeacherLine,
      stopDemo,
      timeline,
    ],
  );

  const handleInteractiveKeyClick = (midi: number) => {
    void syncedAccompanimentEngine.playUserNote(midi, 0.45);
    if (midi < 60 && hasLeftNotesInScore) {
      setActiveLeftNotes([midi]);
      setTimeout(() => setActiveLeftNotes([]), 450);
    } else {
      setActiveRightNotes([midi]);
      setTimeout(() => setActiveRightNotes([]), 450);
    }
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

  const currentChapter = chapters[activeChapterIdx] ?? chapters[0];
  const progressPct = Math.min(
    100,
    Math.round((elapsedSec / Math.max(1, totalDemoSec)) * 100),
  );

  return (
    <div
      className="fixed inset-0 z-[85] flex items-center justify-center p-3 sm:p-6"
      style={{
        backgroundColor: "rgba(15, 17, 22, 0.62)",
        backdropFilter: "blur(6px)",
      }}
      role="dialog"
      aria-modal="true"
      aria-label="Teaching Video Lesson"
      onClick={onClose}
    >
      <div
        className="w-full max-w-[900px] max-h-[93vh] rounded-3xl overflow-hidden shadow-[0_28px_70px_rgba(0,0,0,0.34)] flex flex-col bg-[#FAF8F4] border border-[#E9E4DA]"
        onClick={(e) => e.stopPropagation()}
      >
        {/* Modal Header */}
        <div className="flex items-center justify-between gap-4 px-6 py-4 bg-white border-b border-[#EFECE6]">
          <div className="flex items-center gap-3 min-w-0">
            <span className="flex h-10 w-10 shrink-0 items-center justify-center rounded-xl bg-[#FBF3E0] text-[#C89426]">
              <Video className="w-5 h-5" />
            </span>
            <div className="min-w-0">
              <div className="flex items-center gap-2 flex-wrap">
                <h2 className="text-base sm:text-lg font-bold text-[#151517] truncate">
                  {title}
                </h2>
                <span className="inline-flex items-center rounded-md bg-[#FBF3E0] text-[#A67A28] px-2 py-0.5 text-[11px] font-semibold shrink-0">
                  Voice &amp; Hands Guide
                </span>
              </div>
              <p className="text-xs text-[#6E6E73] truncate">
                {derivedKey} · {derivedMeter} · {derivedBpm} BPM
                {subtitle ? ` — ${subtitle}` : ""}
              </p>
            </div>
          </div>

          <button
            type="button"
            onClick={onClose}
            aria-label="Close teaching video"
            className="rounded-xl p-2 text-[#6E6E73] hover:text-[#151517] hover:bg-[#F3EFE7] transition-colors shrink-0"
            style={{ backgroundColor: "transparent", border: "none" }}
          >
            <X className="w-5 h-5" />
          </button>
        </div>

        {/* Scrollable Video & Coaching Content */}
        <div className="overflow-y-auto p-5 sm:p-6 space-y-5">
          {/* Cinema Video Stage */}
          {videoUrl && ytEmbed ? (
            <div className="relative aspect-video w-full overflow-hidden rounded-2xl border border-[#1F2430] bg-black shadow-lg">
              <iframe
                src={ytEmbed}
                title={title}
                className="h-full w-full"
                allow="accelerometer; autoplay; clipboard-write; encrypted-media; gyroscope; picture-in-picture"
                allowFullScreen
              />
            </div>
          ) : videoUrl && /\.(mp4|webm|mov|m4v)(\?.*)?$/i.test(videoUrl) ? (
            <div className="relative aspect-video w-full overflow-hidden rounded-2xl border border-[#1F2430] bg-black shadow-lg">
              <video
                src={videoUrl}
                controls
                autoPlay
                playsInline
                className="h-full w-full object-contain"
              />
            </div>
          ) : (
            <div
              className="rounded-2xl overflow-hidden shadow-lg border border-[#23262F]"
              style={{
                background:
                  "radial-gradient(circle at top right, rgba(217,167,65,0.18), #111318 65%)",
              }}
            >
              {/* Top Stage Bar */}
              <div className="px-5 pt-4 pb-3 flex flex-wrap items-center justify-between gap-2 border-b border-white/10">
                <div className="flex items-center gap-2">
                  <span
                    className={`inline-flex h-2 w-2 rounded-full ${
                      isSpeaking ? "bg-[#2ECC71] animate-ping" : "bg-[#D9A741]"
                    }`}
                  />
                  <span className="text-xs font-semibold text-white/90">
                    Guided Teacher Walkthrough
                  </span>
                  <span className="rounded-md bg-white/10 px-2 py-0.5 text-[11px] font-mono text-[#F5D08A]">
                    {currentMeasureLabel}
                  </span>
                </div>

                <div className="flex items-center gap-3 text-[11px] text-white/75">
                  <span className="inline-flex items-center gap-1.5">
                    <span className="h-2.5 w-2.5 rounded-full bg-[#D9A741]" />
                    Right Hand (1–5)
                  </span>
                  <span className="inline-flex items-center gap-1.5">
                    <span className="h-2.5 w-2.5 rounded-full bg-[#2ECC71]" />
                    Left Hand (1–5)
                  </span>
                </div>
              </div>

              {/* Live Teacher Voice Caption + Overhead Keyboard with Animated Hands */}
              <div className="p-5 space-y-4">
                <div className="rounded-xl bg-white/[0.06] border border-white/10 px-4 py-3 flex items-start justify-between gap-3">
                  <div className="flex items-start gap-3 min-w-0">
                    <Sparkles className="w-4 h-4 text-[#D9A741] shrink-0 mt-0.5" />
                    <div className="min-w-0">
                      <div className="flex items-center gap-2">
                        <p className="text-xs font-bold text-[#F5D08A] uppercase tracking-wide">
                          Step {activeChapterIdx + 1}: {currentChapter?.label}
                        </p>
                        {isSpeaking && (
                          <span className="inline-flex items-center gap-1 rounded-full bg-[#D9A741]/20 px-2 py-0.5 text-[10px] font-semibold text-[#F5D08A]">
                            <span className="inline-flex items-end gap-[2px] h-2.5">
                              <span className="w-[2px] h-1.5 bg-[#D9A741] animate-pulse" />
                              <span className="w-[2px] h-2.5 bg-[#D9A741] animate-bounce" />
                              <span className="w-[2px] h-1.5 bg-[#D9A741] animate-pulse" />
                            </span>
                            Speaking
                          </span>
                        )}
                      </div>
                      <p className="text-sm text-white/90 mt-0.5 leading-relaxed">
                        {spokenSubtitle ||
                          currentChapter?.tip ||
                          instructorNotes ||
                          "Press Play Lesson Demo to hear your voice coach and watch the numbered fingers play."}
                      </p>
                    </div>
                  </div>
                </div>

                {/* Large Interactive Overhead Teaching Keyboard + Sculpted Animated Hands */}
                <div className="relative h-48 sm:h-56 w-full select-none overflow-hidden rounded-xl border border-white/15 bg-[#08090C] p-1.5 pb-8 shadow-inner">
                  <div className="relative flex h-full w-full">
                    {whiteMidis.map((midi) => {
                      const isR = activeRightNotes.includes(midi);
                      const isL = activeLeftNotes.includes(midi);
                      const isPreview =
                        !demoPlaying && previewTargets.includes(midi);
                      const bg = isR
                        ? "#D9A741"
                        : isL
                          ? "#2ECC71"
                          : isPreview
                            ? "#F7E9C4"
                            : "#FAFAFA";
                      return (
                        <div
                          key={midi}
                          onClick={() => handleInteractiveKeyClick(midi)}
                          title={`Play ${midiToNoteName(midi)}`}
                          className="relative flex-1 cursor-pointer border-r border-black/20 last:border-r-0 rounded-b-md transition-colors flex items-end justify-center pb-1.5"
                          style={{ backgroundColor: bg }}
                        >
                          {(midi % 12 === 0 || isR || isL) && (
                            <span
                              className={`text-[10px] font-bold leading-none ${
                                isR || isL ? "text-white" : "text-black/55"
                              }`}
                            >
                              {midiToNoteName(midi)}
                            </span>
                          )}
                        </div>
                      );
                    })}

                    {/* Black keys */}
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
                          const isPreview =
                            !demoPlaying && previewTargets.includes(m);
                          const leftPct =
                            ((whiteIdx + 0.68) / totalWhite) * 100;
                          const widthPct = (0.64 / totalWhite) * 100;
                          blackNodes.push(
                            <div
                              key={m}
                              onClick={() => handleInteractiveKeyClick(m)}
                              title={`Play ${midiToNoteName(m)}`}
                              className="absolute top-0 z-10 h-[56%] cursor-pointer rounded-b-md border border-black/80 transition-colors"
                              style={{
                                left: `${leftPct}%`,
                                width: `${widthPct}%`,
                                backgroundColor: isR
                                  ? "#D9A741"
                                  : isL
                                    ? "#2ECC71"
                                    : isPreview
                                      ? "#9C7D22"
                                      : "#17181E",
                              }}
                            />,
                          );
                        }
                      }
                      return blackNodes;
                    })()}
                  </div>

                  {/* Animated Overhead Sculpted Pianist Hands */}
                  {showHands && (
                    <AnimatedPianoHands
                      startMidi={MINI_START_MIDI}
                      endMidi={MINI_END_MIDI}
                      activeRightNotes={activeRightNotes}
                      activeLeftNotes={activeLeftNotes}
                      showLeftHand={hasLeftNotesInScore || activeLeftNotes.length > 0}
                      showRightHand
                      defaultRightAnchorMidi={defaultRightAnchorMidi}
                      defaultLeftAnchorMidi={defaultLeftAnchorMidi}
                    />
                  )}
                </div>
              </div>

              {/* Video Player Controls Bar */}
              <div className="px-5 py-3.5 bg-[#0C0D11] border-t border-white/10 flex flex-wrap items-center gap-3">
                <button
                  type="button"
                  onClick={() => void startGuidedDemo(0)}
                  className="inline-flex items-center gap-2 rounded-full px-4 py-2 text-xs font-bold transition-all hover:brightness-95 shrink-0"
                  style={{
                    backgroundColor: "#D9A741",
                    color: "#FFFFFF",
                    border: "none",
                  }}
                >
                  {demoPlaying ? (
                    <>
                      <Pause className="w-3.5 h-3.5 fill-current" />
                      Pause Video
                    </>
                  ) : (
                    <>
                      <Play className="w-3.5 h-3.5 fill-current" />
                      Play Lesson Demo
                    </>
                  )}
                </button>

                <button
                  type="button"
                  onClick={() => void startGuidedDemo(0, 0)}
                  aria-label="Restart lesson demo"
                  title="Restart"
                  className="rounded-lg p-2 text-white/75 hover:text-white hover:bg-white/10 transition-colors shrink-0"
                  style={{ backgroundColor: "transparent", border: "none" }}
                >
                  <RotateCcw className="w-4 h-4" />
                </button>

                <div className="flex-1 flex items-center gap-2.5 min-w-[140px]">
                  <span className="text-[11px] font-mono text-white/65 tabular-nums shrink-0">
                    {formatTimeSec(elapsedSec)}
                  </span>
                  <div className="h-1.5 flex-1 rounded-full bg-white/15 overflow-hidden">
                    <div
                      className="h-full rounded-full bg-[#D9A741] transition-[width] duration-100"
                      style={{ width: `${progressPct}%` }}
                    />
                  </div>
                  <span className="text-[11px] font-mono text-white/65 tabular-nums shrink-0">
                    {formatTimeSec(totalDemoSec)}
                  </span>
                </div>

                {/* Voice Coach (TTS) Toggle */}
                <button
                  type="button"
                  onClick={() => setVoiceEnabled((v) => !v)}
                  aria-pressed={voiceEnabled}
                  title={voiceEnabled ? "Mute voice teacher" : "Enable voice teacher"}
                  className="inline-flex items-center gap-1.5 rounded-full px-3 py-1.5 text-[11px] font-semibold transition-colors shrink-0"
                  style={{
                    backgroundColor: voiceEnabled
                      ? "rgba(217, 167, 65, 0.2)"
                      : "rgba(255, 255, 255, 0.08)",
                    color: voiceEnabled ? "#F5D08A" : "rgba(255,255,255,0.6)",
                    border: voiceEnabled
                      ? "1px solid rgba(217, 167, 65, 0.55)"
                      : "1px solid rgba(255, 255, 255, 0.14)",
                  }}
                >
                  {voiceEnabled ? (
                    <Volume2 className="w-3.5 h-3.5" />
                  ) : (
                    <VolumeX className="w-3.5 h-3.5" />
                  )}
                  <span>{voiceEnabled ? "Voice On" : "Voice Off"}</span>
                </button>

                {/* Show / Hide Hands Toggle */}
                <button
                  type="button"
                  onClick={() => setShowHands((v) => !v)}
                  aria-pressed={showHands}
                  title={showHands ? "Hide piano hands" : "Show piano hands"}
                  className="inline-flex items-center gap-1.5 rounded-full px-3 py-1.5 text-[11px] font-semibold transition-colors shrink-0"
                  style={{
                    backgroundColor: showHands
                      ? "rgba(217, 167, 65, 0.2)"
                      : "rgba(255, 255, 255, 0.08)",
                    color: showHands ? "#F5D08A" : "rgba(255,255,255,0.6)",
                    border: showHands
                      ? "1px solid rgba(217, 167, 65, 0.55)"
                      : "1px solid rgba(255, 255, 255, 0.14)",
                  }}
                >
                  <Hand className="w-3.5 h-3.5" />
                  <span>Hands</span>
                </button>
              </div>
            </div>
          )}

          {/* Teacher Notes + Chapters Grid */}
          <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
            {/* Teacher Notes & Skills */}
            <div className="rounded-2xl bg-white border border-[#EFECE6] p-4 space-y-3">
              <h3 className="text-xs font-bold uppercase tracking-wider text-[#8A857C]">
                Instructor Notes
              </h3>
              <p className="text-sm text-[#374151] leading-relaxed">
                {instructorNotes ||
                  `Listen to the voice guide and follow the numbered fingers in ${derivedKey} (${derivedMeter}) at ${derivedBpm} BPM.`}
              </p>
              {focusSkills && focusSkills.length > 0 && (
                <div className="flex flex-wrap gap-1.5 pt-1">
                  {focusSkills.map((skill) => (
                    <span
                      key={skill}
                      className="inline-flex items-center gap-1 rounded-full bg-[#FAF8F4] border border-[#EAE5DC] px-2.5 py-1 text-[11px] font-medium text-[#4B5563]"
                    >
                      <CheckCircle2 className="w-3 h-3 text-[#D9A741]" />
                      {skill}
                    </span>
                  ))}
                </div>
              )}
            </div>

            {/* Clickable Teaching Chapters */}
            <div className="rounded-2xl bg-white border border-[#EFECE6] p-4 space-y-2.5">
              <h3 className="text-xs font-bold uppercase tracking-wider text-[#8A857C]">
                Lesson Steps (Click to Hear &amp; Watch)
              </h3>
              <div className="space-y-1.5">
                {chapters.map((ch, idx) => {
                  const selected = idx === activeChapterIdx;
                  return (
                    <button
                      key={`${ch.timeSec}-${idx}`}
                      type="button"
                      onClick={() => {
                        setActiveChapterIdx(idx);
                        if (!videoUrl) {
                          void startGuidedDemo(
                            Math.min(
                              idx * 2,
                              Math.max(0, (timeline?.totalMeasures ?? 1) - 1),
                            ),
                            idx,
                          );
                        }
                      }}
                      className="w-full text-left rounded-xl px-3 py-2.5 transition-all"
                      style={{
                        backgroundColor: selected ? "#FBF3E0" : "#FAF8F4",
                        border: selected
                          ? "1px solid #D9A741"
                          : "1px solid #EFECE6",
                      }}
                    >
                      <div className="flex items-center justify-between gap-2">
                        <span className="text-xs font-bold text-[#151517]">
                          {idx + 1}. {ch.label}
                        </span>
                        <span className="text-[11px] font-mono font-semibold text-[#A67A28] shrink-0">
                          {formatTimeSec(ch.timeSec)}
                        </span>
                      </div>
                      {ch.tip && (
                        <p className="mt-1 text-[11px] text-[#6E6E73] leading-snug line-clamp-2">
                          {ch.tip}
                        </p>
                      )}
                    </button>
                  );
                })}
              </div>
            </div>
          </div>
        </div>

        {/* Footer CTA */}
        <div className="px-6 py-3.5 bg-white border-t border-[#EFECE6] flex items-center justify-between gap-3">
          <p className="text-xs text-[#6E6E73]">
            Tip: Click any piano key above to watch the finger press and hear its pitch.
          </p>
          <div className="flex items-center gap-2">
            <button
              type="button"
              onClick={onClose}
              className="rounded-xl px-4 py-2 text-xs font-semibold text-[#4B5563] hover:bg-[#F3EFE7] transition-colors"
              style={{
                backgroundColor: "#FAF8F4",
                border: "1px solid #E5DFD3",
              }}
            >
              Close
            </button>
            {onStartPractice && (
              <button
                type="button"
                onClick={() => {
                  stopDemo();
                  onClose();
                  onStartPractice();
                }}
                className="inline-flex items-center gap-1.5 rounded-xl px-4 py-2 text-xs font-bold shadow-xs hover:brightness-95 transition-all"
                style={{
                  backgroundColor: "#D9A741",
                  color: "#FFFFFF",
                  border: "none",
                }}
              >
                <Play className="w-3.5 h-3.5 fill-current" />
                Start Practice
              </button>
            )}
          </div>
        </div>
      </div>
    </div>
  );
}
