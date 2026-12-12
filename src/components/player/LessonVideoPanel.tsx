"use client";

import React, { useCallback, useEffect, useMemo, useRef, useState } from "react";
import Image from "next/image";
import {
  CheckCircle2,
  Hand,
  Headphones,
  Pause,
  Play,
  RotateCcw,
  Sparkles,
  Subtitles,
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

function describeFriendlyNote(midi: number): string {
  const name = midiToNoteName(midi);
  if (midi === 60) return "Middle C";
  return name.replace("#", " sharp ").replace("b", " flat ");
}

function describeDominantRhythm(timeline?: ParsedScoreTimeline | null): {
  label: string;
  explanation: string;
} {
  const notes = (timeline?.notes ?? []).filter((n) => !n.isTieStop);
  if (notes.length === 0) {
    return {
      label: "Steady Pulse",
      explanation: "Keep a smooth, even count from beat one through the final bar.",
    };
  }
  const counts = { whole: 0, half: 0, quarter: 0, eighth: 0 };
  for (const n of notes) {
    if (n.durationBeats >= 3.5) counts.whole++;
    else if (n.durationBeats >= 1.75) counts.half++;
    else if (n.durationBeats >= 0.85) counts.quarter++;
    else counts.eighth++;
  }
  if (counts.whole >= counts.quarter && counts.whole > 0) {
    return {
      label: "Whole Notes (4 Beats)",
      explanation:
        "Each hollow oval whole note gets four full, steady beats — hold the key down and count one, two, three, four before lifting cleanly for each rest.",
    };
  }
  if (counts.half > counts.quarter && counts.half > 0) {
    return {
      label: "Half Notes (2 Beats)",
      explanation:
        "Each open half note with a stem lasts two steady beats — count one, two smoothly before moving to the next note.",
    };
  }
  if (counts.eighth > counts.quarter) {
    return {
      label: "Eighth Notes (Half Beat)",
      explanation:
        "Count one and, two and, three and, four and so your eighth notes stay even and relaxed without rushing.",
    };
  }
  return {
    label: "Quarter Notes (1 Beat)",
    explanation:
      "Each solid quarter note gets one steady beat — keep your wrist relaxed and step smoothly on every click of the band.",
  };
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
  const [activeBeatNum, setActiveBeatNum] = useState<number>(0);
  const [teachingSpeed, setTeachingSpeed] = useState<0.75 | 1>(1);

  // Voice Coach (Natural Human Neural TTS), Captions & Hand overlay toggles
  const [voiceEnabled, setVoiceEnabled] = useState<boolean>(true);
  const voiceEnabledRef = useRef<boolean>(true);
  const [showHands, setShowHands] = useState<boolean>(true);
  const [showCaptions, setShowCaptions] = useState<boolean>(true);
  const [isSpeaking, setIsSpeaking] = useState<boolean>(false);
  const [spokenSubtitle, setSpokenSubtitle] = useState<string | null>(null);

  const demoTimersRef = useRef<ReturnType<typeof setTimeout>[]>([]);
  const progressIntervalRef = useRef<ReturnType<typeof setInterval> | null>(
    null,
  );
  const playStartWallRef = useRef<number>(0);
  const lastSpokenChapterRef = useRef<number>(-1);
  const demoRunIdRef = useRef<number>(0);
  const isOpenRef = useRef<boolean>(isOpen);
  isOpenRef.current = isOpen;

  const derivedBpm = bpm || timeline?.bpm || 84;
  const beatsPerBar = timeline?.beatsPerMeasure || 4;
  const derivedMeter =
    timeSignature ||
    (timeline ? `${timeline.beatsPerMeasure}/${timeline.beatType}` : "4/4");
  const derivedKey =
    keySignature ||
    (timeline ? keyFifthsToLabel(timeline.keyFifths) : "C Major");

  const rhythmGuide = useMemo(
    () => describeDominantRhythm(timeline),
    [timeline],
  );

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

  const firstPlayableNote = useMemo(() => {
    const first = (timeline?.notes ?? []).find((n) => !n.isTieStop);
    return first?.midi ?? defaultRightAnchorMidi;
  }, [timeline, defaultRightAnchorMidi]);

  const chapters = useMemo<LessonVideoChapter[]>(() => {
    if (videoChapters && videoChapters.length > 0) return videoChapters;
    const totalMeasures = timeline?.totalMeasures ?? 8;
    const estDuration =
      videoDurationSec ||
      Math.max(
        24,
        Math.round(((timeline?.totalBeats ?? 16) * 60) / Math.max(48, derivedBpm)),
      );
    const startFriendly = describeFriendlyNote(firstPlayableNote);
    const handInstruction = hasLeftNotesInScore
      ? `Place your right thumb near ${describeFriendlyNote(defaultRightAnchorMidi)} and your left hand comfortably near ${describeFriendlyNote(defaultLeftAnchorMidi)}.`
      : `Find ${startFriendly} just to the left of the two black keys, and place your right thumb, finger one, gently on the key with relaxed curved fingers.`;

    return [
      {
        timeSec: 0,
        label: "Meet the Lesson & Goal",
        tip: `Hi, I'm Maya! Welcome to ${title}. We're playing in ${derivedKey}, ${derivedMeter} time at ${derivedBpm} beats per minute. ${rhythmGuide.explanation}`,
      },
      {
        timeSec: Math.round(estDuration * 0.28),
        label: "Hand Position & Fingers",
        tip: handInstruction,
      },
      {
        timeSec: Math.round(estDuration * 0.56),
        label: `Follow Along (M1–M${Math.min(8, totalMeasures)})`,
        tip: `Watch my numbered fingers move across the keys and count 1 through ${beatsPerBar} along with the band groove. Try tapping on your lap or silent keys as you watch!`,
      },
      {
        timeSec: Math.round(estDuration * 0.84),
        label: "Ready for Gold Trophy",
        tip:
          instructorNotes ||
          "Keep your eyes just ahead of the cursor, listen to the drums and guitar groove, and hit 96 percent or higher to earn your Gold Trophy!",
      },
    ];
  }, [
    videoChapters,
    timeline,
    videoDurationSec,
    derivedBpm,
    firstPlayableNote,
    hasLeftNotesInScore,
    defaultRightAnchorMidi,
    defaultLeftAnchorMidi,
    title,
    derivedKey,
    derivedMeter,
    rhythmGuide.explanation,
    beatsPerBar,
    instructorNotes,
  ]);

  const totalDemoSec = useMemo(() => {
    if (videoDurationSec && videoDurationSec > 0) return videoDurationSec;
    const scoreSec = timeline?.totalBeats
      ? Math.round(
          (timeline.totalBeats * 60) /
            Math.max(40, derivedBpm * teachingSpeed),
        )
      : 18;
    return Math.max(14, Math.min(48, scoreSec));
  }, [videoDurationSec, timeline, derivedBpm, teachingSpeed]);

  useEffect(() => {
    voiceEnabledRef.current = voiceEnabled;
    teacherVoiceTts.setMuted(!voiceEnabled);
  }, [voiceEnabled]);

  useEffect(() => {
    return teacherVoiceTts.subscribeSpeaking((speaking) => {
      setIsSpeaking(speaking);
    });
  }, []);

  // Pre-warm Professor Maya's natural human neural voice audio as soon as the video modal opens!
  useEffect(() => {
    if (!isOpen || !voiceEnabled) return;
    chapters.slice(0, 3).forEach((ch) => {
      if (ch.tip) teacherVoiceTts.prefetch(ch.tip, 0.96);
    });
  }, [isOpen, voiceEnabled, chapters]);

  const speakTeacherLine = useCallback((line: string) => {
    setSpokenSubtitle(line);
    if (!voiceEnabledRef.current) return;
    teacherVoiceTts.speak(line, { rate: 0.96, volume: 0.96 });
  }, []);

  const stopDemo = useCallback(() => {
    demoRunIdRef.current += 1;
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
    setActiveBeatNum(0);
    setSpokenSubtitle(null);
    lastSpokenChapterRef.current = -1;
  }, []);

  useEffect(() => {
    const onHidden = () => {
      if (document.visibilityState === "hidden") {
        stopDemo();
      }
    };
    document.addEventListener("visibilitychange", onHidden);
    window.addEventListener("keynata:visibility-pause", stopDemo);
    return () => {
      document.removeEventListener("visibilitychange", onHidden);
      window.removeEventListener("keynata:visibility-pause", stopDemo);
    };
  }, [stopDemo]);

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
      const runId = ++demoRunIdRef.current;

      const startChapter = chapterIdxOverride ?? 0;
      setActiveChapterIdx(startChapter);
      lastSpokenChapterRef.current = startChapter;

      await syncedAccompanimentEngine.ensureInitialized();
      // Abort if modal was closed or demo stopped while audio context was initializing
      if (demoRunIdRef.current !== runId || !isOpenRef.current) return;

      // Speak Professor Maya's natural neural voice line immediately!
      const introLine =
        chapters[startChapter]?.tip ||
        `Welcome to ${title}. Let's walk through hand position and rhythm together.`;
      speakTeacherLine(introLine);

      // Pre-warm remaining chapters while step 1 plays
      chapters.slice(startChapter + 1).forEach((ch) => {
        if (ch.tip) teacherVoiceTts.prefetch(ch.tip, 0.96);
      });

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

      // Natural lead-in (1.4s) so Maya introduces the lesson before first demo keys animate
      const leadInMs = 1400;

      if (sliceNotes.length === 0) {
        const demoSeq = [60, 62, 64, 65, 67, 65, 64, 62, 60];
        const stepMs = Math.round(520 / teachingSpeed);
        const totalMs = leadInMs + demoSeq.length * stepMs + 700;

        progressIntervalRef.current = setInterval(() => {
          const sec = (Date.now() - playStartWallRef.current) / 1000;
          setElapsedSec(Math.min(totalMs / 1000, sec));
        }, 100);

        demoSeq.forEach((midi, idx) => {
          const t = setTimeout(() => {
            setActiveRightNotes([midi]);
            setActiveLeftNotes(hasLeftNotesInScore ? [48] : []);
            setCurrentMeasureLabel(`M${Math.min(4, Math.floor(idx / 2) + 1)}`);
            setActiveBeatNum((idx % beatsPerBar) + 1);
            void syncedAccompanimentEngine.playUserNote(midi, 0.44);
            if (idx === demoSeq.length - 1) {
              const endT = setTimeout(stopDemo, 720);
              demoTimersRef.current.push(endT);
            }
          }, leadInMs + idx * stepMs);
          demoTimersRef.current.push(t);
        });
        return;
      }

      const baseBeat = sliceNotes[0].startBeat;
      const teachingBpm = Math.max(
        44,
        Math.round(derivedBpm * 0.9 * teachingSpeed),
      );
      const msPerQuarter = (60 / teachingBpm) * 1000;

      const groups = new Map<
        number,
        {
          right: number[];
          left: number[];
          measure: number;
          beatInBar: number;
          maxDur: number;
        }
      >();
      for (const n of sliceNotes) {
        const bucket = Math.round((n.startBeat - baseBeat) * 100) / 100;
        const g = groups.get(bucket) ?? {
          right: [],
          left: [],
          measure: n.measureIndex + 1,
          beatInBar: (Math.floor(n.startBeat) % beatsPerBar) + 1,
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
      let lastEndMs = leadInMs + 1400;

      for (const [offsetBeat, g] of entries) {
        const delayMs = leadInMs + Math.max(0, offsetBeat * msPerQuarter);
        const durSec = Math.max(
          0.24,
          Math.min(2.2, ((g.maxDur * msPerQuarter) / 1000) * 0.9),
        );
        lastEndMs = Math.max(lastEndMs, delayMs + durSec * 1000 + 450);

        const t = setTimeout(() => {
          setActiveRightNotes(g.right);
          setActiveLeftNotes(g.left);
          setCurrentMeasureLabel(`M${g.measure}`);
          setActiveBeatNum(g.beatInBar);
          for (const m of [...g.right, ...g.left]) {
            void syncedAccompanimentEngine.playUserNote(m, durSec);
          }
        }, delayMs);
        demoTimersRef.current.push(t);
      }

      // Also pulse visual beat counter smoothly across every beat (including rest bars!)
      const totalSpanBeats = Math.ceil((lastEndMs - leadInMs) / msPerQuarter);
      for (let b = 0; b < totalSpanBeats; b++) {
        const bt = setTimeout(() => {
          setActiveBeatNum((b % beatsPerBar) + 1);
        }, leadInMs + b * msPerQuarter);
        demoTimersRef.current.push(bt);
      }

      const runDurationSec = Math.max(4, lastEndMs / 1000);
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
          const nextLine = chapters[chIdx]?.tip;
          if (nextLine) speakTeacherLine(nextLine);
        }
      }, 140);

      const endTimer = setTimeout(() => {
        stopDemo();
      }, lastEndMs + 400);
      demoTimersRef.current.push(endTimer);
    },
    [
      beatsPerBar,
      chapters,
      demoPlaying,
      derivedBpm,
      hasLeftNotesInScore,
      speakTeacherLine,
      stopDemo,
      teachingSpeed,
      timeline,
      title,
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

  const hostStatusLabel = isSpeaking
    ? "Professor Maya · Speaking"
    : demoPlaying
      ? "Professor Maya · Demonstrating"
      : "Professor Maya · Method Coach";

  return (
    <div
      className="fixed inset-0 z-[85] flex items-center justify-center p-3 sm:p-6"
      style={{
        backgroundColor: "rgba(15, 17, 22, 0.65)",
        backdropFilter: "blur(6px)",
      }}
      role="dialog"
      aria-modal="true"
      aria-label="Method Video Tutorial"
      onClick={onClose}
    >
      <div
        className="w-full max-w-[940px] max-h-[94vh] rounded-3xl overflow-hidden shadow-[0_28px_70px_rgba(0,0,0,0.36)] flex flex-col bg-[#FAF8F4] border border-[#E9E4DA]"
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
                  Method Tutorial · Coach Maya
                </span>
              </div>
              <p className="text-xs text-[#6E6E73] truncate">
                {derivedKey} · {derivedMeter} · {derivedBpm} BPM · {rhythmGuide.label}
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
                  "radial-gradient(circle at top right, rgba(217,167,65,0.20), #111318 65%)",
              }}
            >
              {/* Top Studio Broadcast Bar */}
              <div className="px-5 pt-3.5 pb-3 flex flex-wrap items-center justify-between gap-2 border-b border-white/10">
                <div className="flex items-center gap-2.5">
                  <span
                    className={`inline-flex h-2.5 w-2.5 rounded-full ${
                      isSpeaking ? "bg-[#2ECC71] animate-ping" : "bg-[#D9A741]"
                    }`}
                  />
                  <span className="text-xs font-semibold text-white/95">
                    {hostStatusLabel}
                  </span>
                  <span className="rounded-md bg-white/10 px-2 py-0.5 text-[11px] font-mono text-[#F5D08A]">
                    {currentMeasureLabel}
                  </span>
                  {/* Live Beat Counter Pills (1 2 3 4) */}
                  <div className="hidden sm:inline-flex items-center gap-1 ml-1">
                    {Array.from({ length: Math.min(6, beatsPerBar) }, (_, i) => {
                      const bNum = i + 1;
                      const active = demoPlaying && activeBeatNum === bNum;
                      return (
                        <span
                          key={bNum}
                          className="w-5 h-5 rounded-full text-[10px] font-bold flex items-center justify-center transition-all"
                          style={{
                            backgroundColor: active
                              ? "#D9A741"
                              : "rgba(255,255,255,0.08)",
                            color: active ? "#111318" : "rgba(255,255,255,0.55)",
                            transform: active ? "scale(1.12)" : "scale(1)",
                          }}
                        >
                          {bNum}
                        </span>
                      );
                    })}
                  </div>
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

              {/* Studio Coach Picture-in-Picture + Guided Script + Overhead Animated Keyboard */}
              <div className="p-5 space-y-4">
                {/* Consistent Character Presenter Row (Professor Maya + Live Captions) */}
                <div className="flex flex-col sm:flex-row items-stretch sm:items-center gap-4">
                  {/* Professor Maya Consistent Studio Avatar */}
                  <div className="relative shrink-0 self-center sm:self-auto">
                    <div
                      className="relative w-24 h-24 sm:w-28 sm:h-28 rounded-2xl overflow-hidden transition-all duration-300"
                      style={{
                        border: isSpeaking
                          ? "2.5px solid #D9A741"
                          : "2px solid rgba(255,255,255,0.16)",
                        boxShadow: isSpeaking
                          ? "0 0 24px rgba(217, 167, 65, 0.45)"
                          : "0 8px 20px rgba(0,0,0,0.4)",
                      }}
                    >
                      <Image
                        src="/assets/teacher/maya-welcome.jpg"
                        alt="Professor Maya — Keynata Piano Coach"
                        fill
                        sizes="112px"
                        className={`object-cover transition-transform duration-500 ${
                          isSpeaking ? "scale-[1.04]" : "scale-100"
                        }`}
                      />
                      {/* Bottom Coach Name Plate */}
                      <div className="absolute inset-x-0 bottom-0 bg-gradient-to-t from-black/85 via-black/40 to-transparent px-2 py-1 flex items-center justify-between">
                        <span className="text-[10px] font-bold text-[#F5D08A] tracking-wide">
                          Maya
                        </span>
                        {isSpeaking && (
                          <span className="inline-flex items-end gap-[2px] h-2.5">
                            <span className="w-[2px] h-1.5 bg-[#2ECC71] animate-pulse" />
                            <span className="w-[2px] h-2.5 bg-[#D9A741] animate-bounce" />
                            <span className="w-[2px] h-1.5 bg-[#2ECC71] animate-pulse" />
                          </span>
                        )}
                      </div>
                    </div>
                  </div>

                  {/* Live Caption & Teaching Step Card */}
                  {showCaptions && (
                    <div className="flex-1 min-w-0 rounded-2xl bg-white/[0.06] border border-white/12 px-4 py-3.5 flex flex-col justify-center gap-1.5">
                      <div className="flex items-center justify-between gap-2 flex-wrap">
                        <div className="flex items-center gap-2">
                          <Sparkles className="w-3.5 h-3.5 text-[#D9A741] shrink-0" />
                          <p className="text-xs font-bold text-[#F5D08A] uppercase tracking-wide">
                            Step {activeChapterIdx + 1} of {chapters.length}:{" "}
                            {currentChapter?.label}
                          </p>
                        </div>
                        <span className="inline-flex items-center gap-1 rounded-full bg-white/10 px-2.5 py-0.5 text-[10px] font-semibold text-white/80">
                          <Headphones className="w-2.5 h-2.5 text-[#D9A741]" />
                          Human Voice Guide
                        </span>
                      </div>
                      <p className="text-sm text-white/95 leading-relaxed">
                        {spokenSubtitle ||
                          currentChapter?.tip ||
                          instructorNotes ||
                          "Press Play Lesson Demo to learn with Professor Maya and watch her numbered fingers on the keys."}
                      </p>
                    </div>
                  )}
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
              <div className="px-5 py-3.5 bg-[#0C0D11] border-t border-white/10 flex flex-wrap items-center gap-2.5">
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
                      Pause Tutorial
                    </>
                  ) : (
                    <>
                      <Play className="w-3.5 h-3.5 fill-current" />
                      Play Tutorial
                    </>
                  )}
                </button>

                <button
                  type="button"
                  onClick={() => void startGuidedDemo(0, 0)}
                  aria-label="Restart lesson tutorial"
                  title="Restart"
                  className="rounded-lg p-2 text-white/75 hover:text-white hover:bg-white/10 transition-colors shrink-0"
                  style={{ backgroundColor: "transparent", border: "none" }}
                >
                  <RotateCcw className="w-4 h-4" />
                </button>

                <div className="flex-1 flex items-center gap-2.5 min-w-[120px]">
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

                {/* Teaching Speed Toggle (0.75x Slow / 1x Normal) */}
                <button
                  type="button"
                  onClick={() => setTeachingSpeed((s) => (s === 1 ? 0.75 : 1))}
                  title="Toggle slower step-by-step speed"
                  className="rounded-full px-2.5 py-1.5 text-[11px] font-bold tabular-nums transition-colors shrink-0"
                  style={{
                    backgroundColor:
                      teachingSpeed === 0.75
                        ? "rgba(217, 167, 65, 0.2)"
                        : "rgba(255, 255, 255, 0.08)",
                    color:
                      teachingSpeed === 0.75
                        ? "#F5D08A"
                        : "rgba(255,255,255,0.75)",
                    border: "1px solid rgba(255, 255, 255, 0.14)",
                  }}
                >
                  {teachingSpeed === 0.75 ? "0.75× Slow" : "1× Speed"}
                </button>

                {/* Voice Coach Toggle */}
                <button
                  type="button"
                  onClick={() => setVoiceEnabled((v) => !v)}
                  aria-pressed={voiceEnabled}
                  title={voiceEnabled ? "Mute Coach Maya" : "Enable Coach Maya voice"}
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

                {/* Captions Toggle */}
                <button
                  type="button"
                  onClick={() => setShowCaptions((v) => !v)}
                  aria-pressed={showCaptions}
                  title="Toggle captions"
                  className="inline-flex items-center gap-1 rounded-full px-2.5 py-1.5 text-[11px] font-semibold transition-colors shrink-0"
                  style={{
                    backgroundColor: showCaptions
                      ? "rgba(217, 167, 65, 0.2)"
                      : "rgba(255, 255, 255, 0.08)",
                    color: showCaptions ? "#F5D08A" : "rgba(255,255,255,0.6)",
                    border: showCaptions
                      ? "1px solid rgba(217, 167, 65, 0.55)"
                      : "1px solid rgba(255, 255, 255, 0.14)",
                  }}
                >
                  <Subtitles className="w-3.5 h-3.5" />
                  <span className="hidden sm:inline">CC</span>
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

          {/* Teacher Notes + Interactive Lesson Steps Grid */}
          <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
            {/* Teacher Notes & Skills */}
            <div className="rounded-2xl bg-white border border-[#EFECE6] p-4 space-y-3">
              <div className="flex items-center justify-between gap-2">
                <h3 className="text-xs font-bold uppercase tracking-wider text-[#8A857C]">
                  Coach Maya&apos;s Key Focus
                </h3>
                <span className="rounded-full bg-[#FBF3E0] px-2.5 py-0.5 text-[10px] font-bold text-[#A67A28]">
                  {rhythmGuide.label}
                </span>
              </div>
              <p className="text-sm text-[#374151] leading-relaxed">
                {instructorNotes ||
                  `${rhythmGuide.explanation} Play along with the full-band guitar and drum backing track to lock in your timing.`}
              </p>

              {focusSkills && focusSkills.length > 0 && (
                <div className="flex flex-wrap gap-1.5 pt-1">
                  {focusSkills.map((skill) => (
                    <span
                      key={skill}
                      className="inline-flex items-center gap-1 rounded-full bg-[#FAF6ED] border border-[#EFE3C6] px-2.5 py-1 text-[11px] font-semibold text-[#8C6419]"
                    >
                      <CheckCircle2 className="w-3 h-3 text-[#D9A741]" />
                      {skill}
                    </span>
                  ))}
                </div>
              )}
            </div>

            {/* Interactive Lesson Steps */}
            <div className="rounded-2xl bg-white border border-[#EFECE6] p-4 space-y-2.5">
              <h3 className="text-xs font-bold uppercase tracking-wider text-[#8A857C]">
                Step-by-Step Guide (Click any step to hear Maya)
              </h3>
              <div className="space-y-2">
                {chapters.map((ch, idx) => {
                  const isActive = idx === activeChapterIdx;
                  return (
                    <button
                      key={`${ch.label}-${idx}`}
                      type="button"
                      onClick={() => {
                        setActiveChapterIdx(idx);
                        const totalM = Math.max(1, timeline?.totalMeasures ?? 8);
                        const measureJump = Math.floor(
                          (idx / Math.max(1, chapters.length)) *
                            Math.max(1, totalM - 2),
                        );
                        void startGuidedDemo(measureJump, idx);
                      }}
                      className="w-full text-left rounded-xl p-2.5 transition-all"
                      style={{
                        backgroundColor: isActive ? "#FBF3E0" : "#FAF8F4",
                        border: isActive
                          ? "1px solid #D9A741"
                          : "1px solid #EFECE6",
                      }}
                    >
                      <div className="flex items-center justify-between gap-2">
                        <span className="text-xs font-bold text-[#151517]">
                          {idx + 1}. {ch.label}
                        </span>
                        <span className="text-[11px] font-mono text-[#8A857C] tabular-nums">
                          {formatTimeSec(ch.timeSec)}
                        </span>
                      </div>
                      <p className="text-[11px] text-[#6E6E73] mt-0.5 leading-snug line-clamp-2">
                        {ch.tip}
                      </p>
                    </button>
                  );
                })}
              </div>
            </div>
          </div>
        </div>

        {/* Clean Footer */}
        <div className="px-6 py-3.5 bg-white border-t border-[#EFECE6] flex flex-wrap items-center justify-between gap-3">
          <p className="text-xs text-[#8A857C]">
            Tip: Click any piano key above to preview its sound, or switch to 0.75× Slow to follow step-by-step.
          </p>

          <div className="flex items-center gap-2.5">
            <button
              type="button"
              onClick={onClose}
              className="rounded-xl px-4 py-2 text-xs font-semibold text-[#374151] hover:bg-[#F3EFE7] transition-colors"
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
                className="inline-flex items-center gap-1.5 rounded-xl px-5 py-2 text-xs font-bold shadow-sm hover:brightness-95 transition-all"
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
