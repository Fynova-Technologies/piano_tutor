"use client";

import React, { useEffect, useRef, useState } from "react";
import pauseCursor from "../playback/pausecursor";
import { OpenSheetMusicDisplay } from "opensheetmusicdisplay";
import { useSearchParams, useRouter } from "next/navigation";
import OptionPopup from "@/components/optionPopup";
import { usePlaybackAudioSync } from "@/hooks/audio/usePlaybackAudioSync";
import {
  AlertTriangle,
  ArrowLeft,
  Award,
  Cable,
  ChevronDown,
  History,
  Keyboard,
  Maximize2,
  Mic,
  Minimize2,
  Pause,
  Play,
  RotateCcw,
  Settings,
  SkipBack,
  SkipForward,
  SlidersVertical,
  Star,
  Trophy,
  Video,
  Volume2,
  VolumeX,
  X,
} from "lucide-react";
import {
  computeTrophy,
  type HandMode,
  type PracticeMode,
  type TrophyTier,
} from "@/types/keynata";
import type {
  MidiConnectionStatus,
  PianoInputMode,
} from "@/components/player/InputSetupModal";
import type {
  MicDetectorStatus,
  MicPitchInfo,
} from "@/lib/audio/micPitchDetector";

type LessonCategory =
  | "method_lesson"
  | "technique_lesson"
  | "library_song"
  | "user_sheet"
  | "recovery_drill";

type CursorControlsProps = {
  isPlaying: boolean;
  setIsPlaying: (playing: boolean) => void;
  osmdRef: React.MutableRefObject<OpenSheetMusicDisplay>;
  playModeRef: React.MutableRefObject<boolean>;
  totalStepsRef: React.MutableRefObject<number>;
  correctStepsRef: React.MutableRefObject<number>;
  scoredStepsRef: React.MutableRefObject<Set<number>>;
  currentCursorStepRef: React.MutableRefObject<number>;
  currentStepNotesRef: React.MutableRefObject<number[]>;
  setPlayIndex: (index: number) => void;
  playIndex: number;
  totalSteps: number;
  midiOutputs: MIDIOutput[];
  midiInRef: React.RefObject<MIDIInput | null>;
  playbackMidiGuard: React.MutableRefObject<number>;
  setCountdown: (countdown: number | null) => void;
  setHighScore: React.Dispatch<React.SetStateAction<number | null>>;
  setLastScore: React.Dispatch<React.SetStateAction<number | null>>;
  score: number;
  highScore: number;
  lastScore: number | null;
  setCurrentStepNotes: (notes: number[]) => void;
  setScore: (score: number | null) => void;
  onProgressClick: (
    e: React.MouseEvent<HTMLDivElement, MouseEvent>,
    // eslint-disable-next-line @typescript-eslint/no-explicit-any
    osmdRef: React.MutableRefObject<any>,
    setPlayIndex: (n: number) => void,
  ) => void;
  containerRef: React.RefObject<HTMLDivElement | null>;
  countdown: number | null;
  progressPercent: number;
  courseTitle: string;
  onPlay: () => void;
  incorrectNotesRef: React.MutableRefObject<number>;
  showScorePopup: boolean;
  setShowScorePopup: (v: boolean) => void;
  playCount?: number;
  tempo?: number;
  onTempoChange?: (bpm: number) => void;
  // Unified player extensions (all optional for full backwards compatibility)
  onPause?: () => void;
  onRestart?: () => void;
  onOpenMixer?: () => void;
  onToggleVideo?: () => void;
  videoOpen?: boolean;
  onToggleVirtualKeys?: () => void;
  virtualKeysOpen?: boolean;
  practiceMode?: PracticeMode;
  onPracticeModeChange?: (mode: PracticeMode) => void;
  handMode?: HandMode;
  trophy?: TrophyTier;
  lessonSubtitle?: string;
  lessonOverline?: string;
  lessonCategory?: LessonCategory;
  waitingPrompt?: string | null;
  topOverlaySlot?: React.ReactNode;
  sidePanelSlot?: React.ReactNode;
  bottomKeyboardSlot?: React.ReactNode;
  isFullscreen?: boolean;
  onToggleFullscreen?: () => void;
  loadingSheet?: boolean;
  sheetError?: string | null;
  onRetryLoad?: () => void;
  activeSliceLabel?: string;
  // Audio & Input controls
  masterVolume?: number;
  onMasterVolumeChange?: (volume: number) => void;
  metronomeVolume?: number;
  onToggleMetronome?: () => void;
  inputMode?: PianoInputMode | null;
  midiStatus?: MidiConnectionStatus;
  midiDeviceName?: string | null;
  micStatus?: MicDetectorStatus;
  micPitch?: MicPitchInfo | null;
  onOpenInputSetup?: () => void;
  onReconnectMidi?: () => void;
};

type NavLessonItem = {
  id: string;
  fkid: string;
  lessontitle: string;
  link: string;
  file: string;
  source: string;
  songId?: string;
};

type RawSeedSong = {
  id?: string | number;
  slug?: string;
  title?: string;
  musicxml_url?: string;
  file?: string;
};

type RawUnitLesson = {
  id?: string | number;
  lessontitle?: string;
  link?: string;
  file?: string;
  source?: string;
};

type RawCurriculumUnit = {
  fkid?: string | number;
  code?: string;
  unitlessons?: RawUnitLesson[];
};

function MetronomeIcon({ className }: { className?: string }) {
  return (
    <svg
      viewBox="0 0 24 24"
      fill="none"
      stroke="currentColor"
      strokeWidth={1.8}
      strokeLinecap="round"
      strokeLinejoin="round"
      className={className}
      aria-hidden="true"
    >
      <path d="M5 20h14l-3.4-15a1.5 1.5 0 0 0-1.46-1.17h-4.28A1.5 1.5 0 0 0 8.4 5L5 20Z" />
      <path d="M8 15h8" />
      <path d="M12 15l4.2-7.8" />
      <circle cx="14.9" cy="9.6" r="1.3" fill="currentColor" stroke="none" />
    </svg>
  );
}

function getCategoryMeta(
  categoryParam: string,
  sourceParam: string,
): {
  label: string;
  backHref: string;
  backLabel: string;
  isTechnique: boolean;
  isLibrary: boolean;
  isUserSheet: boolean;
  isRecovery: boolean;
} {
  const isTechnique =
    categoryParam === "technique_lesson" ||
    sourceParam.toLowerCase().includes("technique");
  const isLibrary =
    categoryParam === "library_song" || sourceParam === "library";
  const isUserSheet = categoryParam === "user_sheet";
  const isRecovery = categoryParam === "recovery_drill";

  if (isTechnique) {
    return {
      label: "Technique",
      backHref: "/techniques",
      backLabel: "Back to Techniques",
      isTechnique,
      isLibrary,
      isUserSheet,
      isRecovery,
    };
  }
  if (isLibrary) {
    return {
      label: "Library",
      backHref: "/library",
      backLabel: "Back to Library",
      isTechnique,
      isLibrary,
      isUserSheet,
      isRecovery,
    };
  }
  if (isUserSheet) {
    return {
      label: "My Sheet",
      backHref: "/my-sheet",
      backLabel: "Back to My Sheets",
      isTechnique,
      isLibrary,
      isUserSheet,
      isRecovery,
    };
  }
  if (isRecovery) {
    return {
      label: "Recovery",
      backHref: "/ai-analysis",
      backLabel: "Back to AI Analysis",
      isTechnique,
      isLibrary,
      isUserSheet,
      isRecovery,
    };
  }
  return {
    label: "Method",
    backHref: "/method",
    backLabel: "Back to Method",
    isTechnique,
    isLibrary,
    isUserSheet,
    isRecovery,
  };
}

function trophyBadgeMeta(tier: TrophyTier): {
  label: string;
  bg: string;
  fg: string;
  border: string;
} {
  switch (tier) {
    case "gold":
      return {
        label: "Gold Trophy",
        bg: "rgba(217, 167, 65, 0.16)",
        fg: "#9A7410",
        border: "rgba(217, 167, 65, 0.55)",
      };
    case "silver":
      return {
        label: "Silver Trophy",
        bg: "rgba(148, 163, 184, 0.18)",
        fg: "#475569",
        border: "rgba(148, 163, 184, 0.55)",
      };
    case "bronze":
      return {
        label: "Bronze Trophy",
        bg: "rgba(180, 83, 9, 0.14)",
        fg: "#92400E",
        border: "rgba(180, 83, 9, 0.45)",
      };
    default:
      return {
        label: "No Trophy Yet",
        bg: "rgba(15, 23, 42, 0.05)",
        fg: "#64748B",
        border: "rgba(15, 23, 42, 0.1)",
      };
  }
}

export default function CursorControls(props: CursorControlsProps) {
  const searchParams = useSearchParams();
  const router = useRouter();
  const [openDialogue, setOpenDialogue] = useState(false);
  const [showTempoPopup, setShowTempoPopup] = useState(false);
  const [showSettingsDrawer, setShowSettingsDrawer] = useState(false);
  const [lastNonZeroVolume, setLastNonZeroVolume] = useState(85);
  const tempoWrapRef = useRef<HTMLDivElement | null>(null);
  const lastObservedWidthRef = useRef<number>(0);

  const sourceParam = searchParams.get("source") || "";
  const categoryParam =
    props.lessonCategory || searchParams.get("category") || "";
  const {
    label: categoryLabel,
    backHref,
    backLabel,
    isTechnique,
    isLibrary,
    isUserSheet,
    isRecovery,
  } = getCategoryMeta(categoryParam, sourceParam);

  useEffect(() => {
    if (!showTempoPopup) return;
    const handler = (e: PointerEvent) => {
      if (
        tempoWrapRef.current &&
        !tempoWrapRef.current.contains(e.target as Node)
      ) {
        setShowTempoPopup(false);
      }
    };
    document.addEventListener("pointerdown", handler);
    return () => document.removeEventListener("pointerdown", handler);
  }, [showTempoPopup]);

  useEffect(() => {
    if (!showSettingsDrawer) return;
    const onKey = (e: KeyboardEvent) => {
      if (e.key === "Escape") setShowSettingsDrawer(false);
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [showSettingsDrawer]);

  const {
    isPlaying,
    setIsPlaying,
    osmdRef,
    playModeRef,
    setCountdown,
    setPlayIndex,
    highScore,
    lastScore,
    setScore,
    onProgressClick,
    containerRef,
    countdown,
    progressPercent,
    courseTitle,
    onPlay,
    showScorePopup,
    setShowScorePopup,
    playCount = 0,
    tempo = 100,
    onTempoChange,
    onPause,
    onRestart,
    onOpenMixer,
    onToggleVideo,
    videoOpen = false,
    onToggleVirtualKeys,
    virtualKeysOpen = false,
    lessonSubtitle,
    lessonOverline,
    waitingPrompt,
    topOverlaySlot,
    sidePanelSlot,
    bottomKeyboardSlot,
    isFullscreen = false,
    onToggleFullscreen,
    loadingSheet = false,
    sheetError = null,
    onRetryLoad,
    score,
    correctStepsRef,
    incorrectNotesRef,
    masterVolume = 85,
    onMasterVolumeChange,
    metronomeVolume = 65,
    onToggleMetronome,
    inputMode = null,
    midiStatus = "checking",
    midiDeviceName = null,
    micStatus = "idle",
    micPitch = null,
    onOpenInputSetup,
    onReconnectMidi,
  } = props;

  usePlaybackAudioSync({
    isPlaying,
    isCountingIn: countdown !== null,
    tempo,
    externalMetronome: Boolean(onOpenMixer),
  });

  // Re-wrap OSMD SVG width when the sheet container resizes (e.g. entering/exiting fullscreen)
  useEffect(() => {
    const el = containerRef.current;
    if (!el || typeof ResizeObserver === "undefined") return;

    lastObservedWidthRef.current = el.clientWidth;
    let timer: ReturnType<typeof setTimeout> | null = null;

    const observer = new ResizeObserver((entries) => {
      const entry = entries[0];
      const newWidth = Math.round(
        entry?.contentRect?.width ?? el.clientWidth,
      );
      if (newWidth <= 0) return;
      if (Math.abs(newWidth - lastObservedWidthRef.current) <= 4) {
        return;
      }

      if (timer) clearTimeout(timer);
      timer = setTimeout(() => {
        if (loadingSheet || sheetError || !osmdRef.current?.Sheet) {
          return;
        }
        lastObservedWidthRef.current = newWidth;
        try {
          osmdRef.current.render();
        } catch {
          /* ignore transient OSMD resize errors */
        }
      }, 100);
    });

    observer.observe(el);
    return () => {
      if (timer) clearTimeout(timer);
      observer.disconnect();
    };
  }, [containerRef, loadingSheet, sheetError, osmdRef]);

  const [navItems, setNavItems] = useState<NavLessonItem[]>([]);
  const unitId = searchParams.get("fkid") || searchParams.get("id") || "1";
  const fileParam = searchParams.get("file") || "";
  const songIdParam = searchParams.get("songId") || "";
  const urlLessonId =
    searchParams.get("lessonid") || searchParams.get("lessonId") || "";

  useEffect(() => {
    let active = true;

    async function loadNavList() {
      try {
        if (isUserSheet || isRecovery) {
          if (active) setNavItems([]);
          return;
        }
        if (isLibrary) {
          const res = await fetch("/library-seed.json").catch(() => null);
          if (res && res.ok) {
            const seed = (await res.json()) as
              | RawSeedSong[]
              | { songs?: RawSeedSong[] };
            const songs: RawSeedSong[] = Array.isArray(seed)
              ? seed
              : Array.isArray(seed?.songs)
                ? seed.songs
                : [];
            if (active && songs.length > 0) {
              setNavItems(
                songs.map((s) => ({
                  id: String(s.id ?? s.slug ?? ""),
                  songId: String(s.id ?? ""),
                  fkid: "library",
                  lessontitle: s.title || "Library Piece",
                  link: "/librarysongs",
                  file: s.musicxml_url || s.file || "",
                  source: "library",
                })),
              );
              return;
            }
          }
          const fallbackRes = await fetch("/library.json").catch(() => null);
          if (fallbackRes && fallbackRes.ok) {
            const list = (await fallbackRes.json()) as RawSeedSong[];
            if (active && Array.isArray(list)) {
              setNavItems(
                list.map((s) => ({
                  id: String(s.id ?? ""),
                  fkid: "library",
                  lessontitle: s.title || "Library Piece",
                  link: "/librarysongs",
                  file: s.file || "",
                  source: "library",
                })),
              );
            }
          }
          return;
        }

        if (isTechnique) {
          const res = await fetch("/techniques.json");
          if (!res.ok) return;
          const data = (await res.json()) as {
            Techniques?: RawCurriculumUnit[];
          };
          const unit = (data?.Techniques ?? []).find(
            (u) => String(u.fkid) === String(unitId),
          );
          if (active && unit?.unitlessons) {
            setNavItems(
              unit.unitlessons.map((l) => ({
                id: String(l.id ?? ""),
                fkid: String(unit.fkid ?? unitId),
                lessontitle: l.lessontitle || "Technique Lesson",
                link: l.link || "/lessons",
                file: l.file || "",
                source: l.source || `Technique-${unit.code || unit.fkid}`,
              })),
            );
          }
          return;
        }

        const res = await fetch("/unitLessonsData2.json");
        if (!res.ok) return;
        const data = (await res.json()) as { Lessons?: RawCurriculumUnit[] };
        const unit = (data?.Lessons ?? []).find(
          (u) => String(u.fkid) === String(unitId),
        );
        if (active && unit?.unitlessons) {
          setNavItems(
            unit.unitlessons.map((l) => ({
              id: String(l.id ?? ""),
              fkid: String(unit.fkid ?? unitId),
              lessontitle: l.lessontitle || "Method Lesson",
              link: l.link || "/lessons",
              file: l.file || "",
              source: l.source || `Method-${unit.code || unit.fkid}`,
            })),
          );
        }
      } catch {
        /* ignore navigation load error */
      }
    }

    void loadNavList();
    return () => {
      active = false;
    };
  }, [unitId, isTechnique, isLibrary, isUserSheet, isRecovery]);

  const currentIndex = navItems.findIndex((item) => {
    if (songIdParam && item.songId === songIdParam) return true;
    if (fileParam && item.file === fileParam) return true;
    if (urlLessonId && item.id === urlLessonId) return true;
    return false;
  });
  const hasPrevious = currentIndex > 0;
  const hasNext = currentIndex !== -1 && currentIndex < navItems.length - 1;

  const goToLesson = (lesson: NavLessonItem) => {
    if (isLibrary) {
      const params = new URLSearchParams({
        ...(lesson.songId ? { songId: lesson.songId } : {}),
        file: lesson.file ?? "",
        title: lesson.lessontitle,
        source: "library",
        lessonid: lesson.id,
        cursor: searchParams.get("cursor") || "whole",
      });
      router.push(`/librarysongs?${params.toString()}`);
      return;
    }

    const params = new URLSearchParams({
      id: lesson.fkid,
      fkid: lesson.fkid,
      lessonid: lesson.id,
      title: lesson.lessontitle,
      file: lesson.file ?? "",
      source: lesson.source ?? "",
      category: isTechnique ? "technique_lesson" : "method_lesson",
    });
    router.push(`/lessons?${params.toString()}`);
  };

  const popupTrophy = computeTrophy(score);
  const popupTrophyMeta = trophyBadgeMeta(popupTrophy);

  const handlePrimaryPlayPause = () => {
    setShowTempoPopup(false);
    if (isPlaying) {
      if (onPause) {
        onPause();
      } else {
        pauseCursor(osmdRef, setCountdown, setIsPlaying, playModeRef);
      }
      return;
    }
    onPlay();
  };

  const handleMuteToggle = () => {
    if (!onMasterVolumeChange) return;
    if (masterVolume > 0) {
      setLastNonZeroVolume(masterVolume);
      onMasterVolumeChange(0);
    } else {
      onMasterVolumeChange(lastNonZeroVolume || 85);
    }
  };

  const clampedProgress = Math.max(0, Math.min(100, progressPercent));
  const resolvedOverline =
    lessonOverline ||
    (lessonSubtitle ? lessonSubtitle.toUpperCase() : sourceParam.replace(/[-_]/g, " ").toUpperCase()) ||
    categoryLabel.toUpperCase();

  // Live Input Connection Pill Metadata
  const isMidiConnected =
    midiStatus === "connected" && Boolean(midiDeviceName);
  const isMicConnected = micStatus === "connected";

  const renderInputStatusPill = () => {
    if (!onOpenInputSetup) return null;

    if (inputMode === "midi") {
      if (isMidiConnected) {
        return (
          <button
            type="button"
            onClick={onOpenInputSetup}
            className="inline-flex items-center gap-1.5 rounded-md px-2.5 py-0.5 text-[11px] font-semibold transition-colors hover:brightness-95"
            style={{
              backgroundColor: "#ECFDF5",
              color: "#15803D",
              border: "1px solid #BBF7D0",
            }}
            title="Switch piano input"
          >
            <span className="h-1.5 w-1.5 rounded-full bg-[#16A34A]" />
            <Cable className="w-3 h-3" />
            <span className="max-w-[140px] truncate">{midiDeviceName}</span>
          </button>
        );
      }

      return (
        <button
          type="button"
          onClick={onReconnectMidi ?? onOpenInputSetup}
          className="inline-flex items-center gap-1.5 rounded-md px-2.5 py-0.5 text-[11px] font-semibold transition-colors hover:brightness-95"
          style={{
            backgroundColor: "#FEF3C7",
            color: "#B45309",
            border: "1px solid #FDE68A",
          }}
          title="MIDI keyboard is disconnected — click to reconnect"
        >
          <AlertTriangle className="w-3 h-3 shrink-0" />
          <span>MIDI Not Connected · Reconnect</span>
        </button>
      );
    }

    if (inputMode === "audio") {
      if (isMicConnected) {
        return (
          <button
            type="button"
            onClick={onOpenInputSetup}
            className="inline-flex items-center gap-1.5 rounded-md px-2.5 py-0.5 text-[11px] font-semibold transition-colors hover:brightness-95"
            style={{
              backgroundColor: "#ECFDF5",
              color: "#15803D",
              border: "1px solid #BBF7D0",
            }}
            title="Switch piano input"
          >
            <span className="h-1.5 w-1.5 rounded-full bg-[#16A34A] animate-pulse" />
            <Mic className="w-3 h-3" />
            <span>
              Audio Mic{micPitch ? ` · ${micPitch.noteName}` : ""}
            </span>
          </button>
        );
      }

      return (
        <button
          type="button"
          onClick={onOpenInputSetup}
          className="inline-flex items-center gap-1.5 rounded-md px-2.5 py-0.5 text-[11px] font-semibold transition-colors hover:brightness-95"
          style={{
            backgroundColor: "#FEF3C7",
            color: "#B45309",
            border: "1px solid #FDE68A",
          }}
          title="Enable microphone input"
        >
          <AlertTriangle className="w-3 h-3 shrink-0" />
          <span>Mic Not Connected · Reconnect</span>
        </button>
      );
    }

    if (inputMode === "virtual") {
      return (
        <button
          type="button"
          onClick={onOpenInputSetup}
          className="inline-flex items-center gap-1.5 rounded-md px-2.5 py-0.5 text-[11px] font-semibold transition-colors hover:brightness-95"
          style={{
            backgroundColor: "#F3F4F6",
            color: "#4B5563",
            border: "1px solid #E5E7EB",
          }}
          title="Switch to MIDI or Audio input"
        >
          <Keyboard className="w-3 h-3" />
          <span>On-Screen Keys</span>
        </button>
      );
    }

    return (
      <button
        type="button"
        onClick={onOpenInputSetup}
        className="inline-flex items-center gap-1.5 rounded-md px-2.5 py-0.5 text-[11px] font-semibold transition-colors hover:brightness-95"
        style={{
          backgroundColor: "#FBF3E0",
          color: "#A67A28",
          border: "1px solid #F0DFB8",
        }}
      >
        <Cable className="w-3 h-3" />
        <span>Choose Input (MIDI / Audio)</span>
      </button>
    );
  };

  return (
    <>
      <div
        className={`w-full flex flex-col flex-1 ${
          isFullscreen ? "h-screen overflow-hidden" : "min-h-[calc(100vh-64px)]"
        }`}
        style={{
          backgroundColor: "#FAF8F4",
          paddingBottom: isFullscreen
            ? "0px"
            : "calc(76px + env(safe-area-inset-bottom, 0px) + 20px)",
        }}
      >
        {/* Fullscreen Compact Top Bar OR Regular Editorial Header */}
        {isFullscreen ? (
          <header className="w-full shrink-0 bg-[#FAF8F4]/95 backdrop-blur-md border-b border-[#ECE8E0] px-4 sm:px-6 py-2.5 flex items-center justify-between gap-3">
            <div className="flex items-center gap-3 min-w-0">
              <button
                type="button"
                onClick={() =>
                  onToggleFullscreen ? onToggleFullscreen() : router.push(backHref)
                }
                aria-label="Exit full screen"
                title="Exit Full Screen (Esc)"
                className="w-9 h-9 rounded-xl flex items-center justify-center shrink-0 transition-all hover:bg-[#F3EFE7]"
                style={{
                  backgroundColor: "#FFFFFF",
                  color: "#151517",
                  border: "1px solid #EAE5DC",
                }}
              >
                <ArrowLeft className="w-4 h-4" />
              </button>
              <div className="flex items-center gap-2.5 min-w-0">
                <h1 className="text-sm sm:text-base font-bold text-[#151517] truncate">
                  {courseTitle}
                </h1>
                <span className="hidden sm:inline-flex items-center rounded-md bg-[#F5ECD9] text-[#A67A28] px-2 py-0.5 text-[11px] font-semibold shrink-0">
                  {categoryLabel}
                </span>
                {renderInputStatusPill()}
              </div>
            </div>

            <div className="flex items-center gap-2 shrink-0">
              {onToggleVideo && (
                <button
                  type="button"
                  onClick={onToggleVideo}
                  className="inline-flex items-center gap-1.5 rounded-xl px-3 py-1.5 text-xs font-semibold transition-all hover:brightness-95"
                  style={{
                    backgroundColor: videoOpen ? "#FBF3E0" : "#FFFFFF",
                    color: videoOpen ? "#A67A28" : "#374151",
                    border: videoOpen
                      ? "1px solid #D9A741"
                      : "1px solid #EAE5DC",
                  }}
                >
                  <Video className="w-3.5 h-3.5 text-[#D9A741]" />
                  <span className="hidden sm:inline">Video</span>
                </button>
              )}

              <button
                type="button"
                onClick={() => setShowSettingsDrawer(true)}
                className="inline-flex items-center gap-1.5 rounded-xl px-3 py-1.5 text-xs font-semibold transition-all hover:brightness-95"
                style={{
                  backgroundColor: "#FFFFFF",
                  color: "#374151",
                  border: "1px solid #EAE5DC",
                }}
              >
                <Settings className="w-3.5 h-3.5" />
                <span className="hidden sm:inline">Settings</span>
              </button>

              {onToggleFullscreen && (
                <button
                  type="button"
                  onClick={onToggleFullscreen}
                  className="inline-flex items-center gap-1.5 rounded-xl px-3 py-1.5 text-xs font-semibold transition-all hover:brightness-95"
                  style={{
                    backgroundColor: "#1C1C1E",
                    color: "#FAF8F4",
                    border: "none",
                  }}
                >
                  <Minimize2 className="w-3.5 h-3.5" />
                  <span>Exit Full Screen</span>
                </button>
              )}
            </div>
          </header>
        ) : (
          <div className="w-full max-w-[1380px] mx-auto px-4 sm:px-8 pt-5 sm:pt-6 pb-4">
            <header className="w-full flex flex-col lg:flex-row lg:items-center lg:justify-between gap-4">
              {/* Left Cluster: Back Square + Overline + Bold Title + Category/Input Pills */}
              <div className="flex items-start sm:items-center gap-3.5 min-w-0">
                <button
                  type="button"
                  onClick={() => router.push(backHref)}
                  aria-label={backLabel}
                  title={backLabel}
                  className="w-10 h-10 rounded-xl flex items-center justify-center shrink-0 transition-all hover:bg-[#F5F1E9] shadow-[0_1px_3px_rgba(0,0,0,0.04)] mt-0.5 sm:mt-0"
                  style={{
                    backgroundColor: "#FFFFFF",
                    color: "#17171A",
                    border: "1px solid #EAE5DC",
                  }}
                >
                  <ArrowLeft className="w-4 h-4" />
                </button>

                <div className="flex flex-col items-start min-w-0">
                  <span className="text-[11px] font-semibold uppercase tracking-[0.09em] text-[#8E8980] truncate max-w-full">
                    {resolvedOverline}
                  </span>
                  <h1 className="text-xl sm:text-[25px] font-bold text-[#17171A] leading-snug truncate max-w-full">
                    {courseTitle}
                  </h1>
                  <div className="flex flex-wrap items-center gap-2 mt-1.5">
                    <span className="inline-flex items-center rounded-md bg-[#F5ECD9] text-[#A67A28] text-[11px] font-semibold px-2.5 py-0.5">
                      {categoryLabel}
                    </span>
                    {renderInputStatusPill()}
                  </div>
                </div>
              </div>

              {/* Right Cluster: 3 Minimal Light Stat Tiles + Gold Start Practice CTA */}
              <div className="flex flex-wrap items-center gap-2.5 sm:gap-3 shrink-0">
                <div className="bg-white/80 border border-[#EFECE6] rounded-xl px-4 py-2 min-w-[92px] flex flex-col items-center">
                  <div className="flex items-center gap-1.5">
                    <Star className="w-3.5 h-3.5 text-[#D9A741] fill-[#D9A741] shrink-0" />
                    <span className="text-[15px] font-bold text-[#17171A] tabular-nums leading-tight">
                      {highScore ?? 0}%
                    </span>
                  </div>
                  <span className="text-[11px] font-medium text-[#8E8980] mt-0.5 whitespace-nowrap">
                    High Score
                  </span>
                </div>

                <div className="bg-white/80 border border-[#EFECE6] rounded-xl px-4 py-2 min-w-[92px] flex flex-col items-center">
                  <div className="flex items-center gap-1.5">
                    <History className="w-3.5 h-3.5 text-[#4B5563] shrink-0" />
                    <span className="text-[15px] font-bold text-[#17171A] tabular-nums leading-tight">
                      {lastScore !== null ? `${lastScore}%` : "—"}
                    </span>
                  </div>
                  <span className="text-[11px] font-medium text-[#8E8980] mt-0.5 whitespace-nowrap">
                    Last Score
                  </span>
                </div>

                <div className="bg-white/80 border border-[#EFECE6] rounded-xl px-4 py-2 min-w-[92px] flex flex-col items-center">
                  <div className="flex items-center gap-1.5">
                    <Trophy className="w-3.5 h-3.5 text-[#D9A741] shrink-0" />
                    <span className="text-[15px] font-bold text-[#17171A] tabular-nums leading-tight">
                      {playCount}
                    </span>
                  </div>
                  <span className="text-[11px] font-medium text-[#8E8980] mt-0.5 whitespace-nowrap">
                    Play Count
                  </span>
                </div>

                <button
                  type="button"
                  onClick={handlePrimaryPlayPause}
                  className="font-semibold text-[14px] px-5 py-3 rounded-xl shadow-[0_3px_12px_rgba(217,167,65,0.3)] flex items-center gap-2 transition-all hover:brightness-95 whitespace-nowrap shrink-0"
                  style={{
                    backgroundColor: "#D9A741",
                    color: "#FFFFFF",
                    border: "none",
                  }}
                >
                  {isPlaying ? (
                    <>
                      <Pause className="w-4 h-4 fill-current shrink-0" />
                      <span>Pause</span>
                    </>
                  ) : (
                    <>
                      <Play className="w-4 h-4 fill-current shrink-0" />
                      <span>Start Practice</span>
                    </>
                  )}
                </button>
              </div>
            </header>
          </div>
        )}

        {/* Main Workspace: Clean White Sheet Card + Right Floating Action Rail */}
        <div
          className={`w-full mx-auto flex-1 flex flex-col ${
            isFullscreen
              ? "max-w-full px-4 sm:px-8 pt-4 pb-[92px] overflow-y-auto"
              : "max-w-[1380px] px-4 sm:px-8"
          }`}
        >
          {/* Wait Mode Live Prompt (only shown during Wait Mode) */}
          {waitingPrompt && (
            <div className="mb-3 flex items-center justify-between gap-2">
              <div
                className="inline-flex items-center gap-2 rounded-xl px-4 py-2 text-xs font-semibold shadow-sm"
                style={{
                  backgroundColor: "#17171A",
                  color: "#F5DC9B",
                  border: "1px solid rgba(217, 167, 65, 0.45)",
                }}
              >
                <span className="h-2 w-2 rounded-full bg-[#D9A741] animate-pulse" />
                {waitingPrompt}
              </div>
            </div>
          )}

          <div className="w-full flex flex-col md:flex-row items-start gap-4 flex-1">
            {/* Sheet Music Card + Optional Docked Virtual Keyboard */}
            <div className="w-full flex-1 min-w-0 flex flex-col gap-3">
              <div className="w-full bg-white border border-[#EFECE6] rounded-2xl shadow-[0_2px_16px_rgba(0,0,0,0.03)] overflow-hidden">
                {/* Subtle clickable progress bar flush along top edge of sheet */}
                <div
                  className="w-full h-[4px] bg-[#F3EFE7] cursor-pointer relative group"
                  onClick={(e) => onProgressClick(e, osmdRef, setPlayIndex)}
                  title={`Progress ${clampedProgress}% — click to seek`}
                >
                  <div
                    className="h-full transition-[width] duration-75"
                    style={{
                      width: `${clampedProgress}%`,
                      background: "linear-gradient(90deg, #C89426, #E1B34D)",
                    }}
                  />
                </div>

                <div className="w-full overflow-x-auto overflow-y-visible px-4 py-5 sm:px-8 sm:py-7">
                  {loadingSheet && (
                    <div className="py-16 text-center space-y-2.5">
                      <div className="inline-block h-6 w-6 animate-spin rounded-full border-2 border-[#D9A741] border-t-transparent" />
                      <p className="text-sm text-[#8E8980]">
                        Loading sheet music…
                      </p>
                    </div>
                  )}

                  {sheetError && !loadingSheet && (
                    <div className="py-12 text-center space-y-3">
                      <p className="text-sm font-medium text-red-600">
                        {sheetError}
                      </p>
                      {onRetryLoad && (
                        <button
                          type="button"
                          onClick={onRetryLoad}
                          className="inline-flex items-center gap-1.5 rounded-full px-4 py-2 text-xs font-semibold hover:brightness-95"
                          style={{
                            backgroundColor: "#D9A741",
                            color: "#FFFFFF",
                            border: "none",
                          }}
                        >
                          <RotateCcw className="h-3.5 w-3.5" />
                          Try Again
                        </button>
                      )}
                    </div>
                  )}

                  <div
                    ref={containerRef}
                    id="osmd-container"
                    className="box-border"
                    style={{
                      width: "100%",
                      padding: 0,
                      background: "#FFFFFF",
                      display: loadingSheet || sheetError ? "none" : "block",
                    }}
                  />
                </div>
              </div>

              {bottomKeyboardSlot && (
                <div className="sticky bottom-[84px] z-20 pb-1">
                  {bottomKeyboardSlot}
                </div>
              )}
            </div>

            {/* Right Floating Action Rail (Video / Settings / Full Screen) — exact screenshot match */}
            {!isFullscreen && (
              <aside
                aria-label="Lesson tools"
                className="w-full md:w-[82px] shrink-0 grid grid-cols-3 md:flex md:flex-col gap-2.5 md:sticky md:top-20"
              >
                {onToggleVideo && (
                  <button
                    type="button"
                    onClick={onToggleVideo}
                    aria-label="Open teaching video"
                    aria-pressed={videoOpen}
                    className="rounded-2xl py-3 px-2 flex flex-col items-center justify-center gap-1.5 shadow-[0_2px_10px_rgba(0,0,0,0.03)] transition-all hover:border-[#D9A741] hover:-translate-y-0.5"
                    style={{
                      backgroundColor: videoOpen ? "#FBF3E0" : "#FFFFFF",
                      border: videoOpen
                        ? "1px solid #D9A741"
                        : "1px solid #EFECE6",
                    }}
                  >
                    <span
                      className="flex h-8 w-8 items-center justify-center rounded-lg"
                      style={{
                        backgroundColor: "#D9A741",
                        color: "#FFFFFF",
                      }}
                    >
                      <Play className="w-3.5 h-3.5 fill-current ml-0.5" />
                    </span>
                    <span className="text-[11px] font-medium text-[#374151]">
                      Video
                    </span>
                  </button>
                )}

                <button
                  type="button"
                  onClick={() => setShowSettingsDrawer(true)}
                  aria-label="Open practice settings"
                  className="rounded-2xl py-3 px-2 flex flex-col items-center justify-center gap-1.5 shadow-[0_2px_10px_rgba(0,0,0,0.03)] transition-all hover:border-[#D9A741] hover:-translate-y-0.5"
                  style={{
                    backgroundColor: showSettingsDrawer ? "#FBF3E0" : "#FFFFFF",
                    border: showSettingsDrawer
                      ? "1px solid #D9A741"
                      : "1px solid #EFECE6",
                  }}
                >
                  <span className="flex h-8 w-8 items-center justify-center rounded-lg text-[#374151]">
                    <Settings className="w-5 h-5" strokeWidth={1.75} />
                  </span>
                  <span className="text-[11px] font-medium text-[#374151]">
                    Settings
                  </span>
                </button>

                {onToggleFullscreen && (
                  <button
                    type="button"
                    onClick={onToggleFullscreen}
                    aria-label="Enter full screen"
                    className="rounded-2xl py-3 px-2 flex flex-col items-center justify-center gap-1.5 shadow-[0_2px_10px_rgba(0,0,0,0.03)] transition-all hover:border-[#D9A741] hover:-translate-y-0.5"
                    style={{
                      backgroundColor: "#FFFFFF",
                      border: "1px solid #EFECE6",
                    }}
                  >
                    <span className="flex h-8 w-8 items-center justify-center rounded-lg text-[#374151]">
                      <Maximize2 className="w-5 h-5" strokeWidth={1.75} />
                    </span>
                    <span className="text-[11px] font-medium text-[#374151] whitespace-nowrap">
                      Full Screen
                    </span>
                  </button>
                )}
              </aside>
            )}
          </div>
        </div>
      </div>

      {/* Teaching Video Modal Slot */}
      {sidePanelSlot}

      {/* Practice Settings Slide-Over Drawer (Houses Practice Mode, Slicing, Hands, Zoom, Input & Keyboard) */}
      {showSettingsDrawer && (
        <div
          className="fixed inset-0 z-[80] flex justify-end"
          style={{
            backgroundColor: "rgba(18, 20, 26, 0.38)",
            backdropFilter: "blur(4px)",
          }}
          role="dialog"
          aria-modal="true"
          aria-label="Practice Settings"
          onClick={() => setShowSettingsDrawer(false)}
        >
          <div
            className="w-full max-w-[420px] h-full bg-[#FAF8F4] border-l border-[#E9E4DA] shadow-2xl flex flex-col overflow-hidden"
            onClick={(e) => e.stopPropagation()}
          >
            <div className="flex items-center justify-between px-5 py-4 bg-white border-b border-[#EFECE6]">
              <div className="flex items-center gap-2.5">
                <span className="flex h-8 w-8 items-center justify-center rounded-lg bg-[#FBF3E0] text-[#C89426]">
                  <Settings className="w-4 h-4" />
                </span>
                <div>
                  <h2 className="text-sm font-bold text-[#151517]">
                    Practice Settings
                  </h2>
                  <p className="text-[11px] text-[#6E6E73]">
                    Input source, practice mode, sections &amp; display
                  </p>
                </div>
              </div>
              <button
                type="button"
                onClick={() => setShowSettingsDrawer(false)}
                aria-label="Close settings"
                className="rounded-lg p-1.5 text-[#6E6E73] hover:text-[#151517] hover:bg-[#F3EFE7]"
                style={{ backgroundColor: "transparent", border: "none" }}
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            <div className="flex-1 overflow-y-auto p-5 space-y-4">
              {/* Piano Input Source Card */}
              {onOpenInputSetup && (
                <div className="rounded-2xl bg-white border border-[#EFECE6] p-4 space-y-3">
                  <div className="flex items-center justify-between gap-2">
                    <span className="text-xs font-bold uppercase tracking-wider text-[#8E8980]">
                      Piano Input Source
                    </span>
                    {renderInputStatusPill()}
                  </div>

                  <div className="flex items-center gap-2">
                    <button
                      type="button"
                      onClick={() => {
                        setShowSettingsDrawer(false);
                        onOpenInputSetup();
                      }}
                      className="flex-1 rounded-xl px-3.5 py-2 text-xs font-semibold transition-colors hover:brightness-95"
                      style={{
                        backgroundColor: "#D9A741",
                        color: "#FFFFFF",
                        border: "none",
                      }}
                    >
                      Change Input (MIDI / Audio)
                    </button>
                    {inputMode === "midi" && !isMidiConnected && onReconnectMidi && (
                      <button
                        type="button"
                        onClick={onReconnectMidi}
                        className="rounded-xl px-3 py-2 text-xs font-semibold transition-colors hover:bg-[#F3EFE7]"
                        style={{
                          backgroundColor: "#FAF8F4",
                          color: "#151517",
                          border: "1px solid #E5DFD3",
                        }}
                      >
                        Reconnect
                      </button>
                    )}
                  </div>
                </div>
              )}

              {/* Practice Slice, Mode, Hand, Loop & Zoom Controls */}
              {topOverlaySlot && (
                <div className="space-y-2">
                  <p className="text-xs font-bold uppercase tracking-wider text-[#8E8980] px-1">
                    Mode, Sections &amp; Display
                  </p>
                  {topOverlaySlot}
                </div>
              )}

              {/* On-Screen Piano & Legacy Options */}
              <div className="rounded-2xl bg-white border border-[#EFECE6] p-4 space-y-2.5">
                <p className="text-xs font-bold uppercase tracking-wider text-[#8E8980]">
                  Tools
                </p>

                {onToggleVirtualKeys && (
                  <button
                    type="button"
                    onClick={onToggleVirtualKeys}
                    className="w-full flex items-center justify-between rounded-xl px-3.5 py-2.5 text-xs font-semibold transition-colors"
                    style={{
                      backgroundColor: virtualKeysOpen ? "#FBF3E0" : "#FAF8F4",
                      color: virtualKeysOpen ? "#A67A28" : "#151517",
                      border: virtualKeysOpen
                        ? "1px solid #D9A741"
                        : "1px solid #EFECE6",
                    }}
                  >
                    <span className="inline-flex items-center gap-2">
                      <Keyboard className="w-4 h-4" />
                      On-Screen Piano Keyboard
                    </span>
                    <span>{virtualKeysOpen ? "Shown" : "Hidden"}</span>
                  </button>
                )}

                {onOpenMixer && (
                  <button
                    type="button"
                    onClick={() => {
                      setShowSettingsDrawer(false);
                      onOpenMixer();
                    }}
                    className="w-full flex items-center justify-between rounded-xl px-3.5 py-2.5 text-xs font-semibold transition-colors hover:bg-[#F3EFE7]"
                    style={{
                      backgroundColor: "#FAF8F4",
                      color: "#151517",
                      border: "1px solid #EFECE6",
                    }}
                  >
                    <span className="inline-flex items-center gap-2">
                      <SlidersVertical className="w-4 h-4 text-[#C89426]" />
                      Sound Mixer &amp; Backing Style
                    </span>
                    <span className="text-[#8E8980]">Open →</span>
                  </button>
                )}

                <button
                  type="button"
                  onClick={() => {
                    setShowSettingsDrawer(false);
                    setOpenDialogue(true);
                  }}
                  className="w-full flex items-center justify-between rounded-xl px-3.5 py-2.5 text-xs font-semibold transition-colors hover:bg-[#F3EFE7]"
                  style={{
                    backgroundColor: "#FAF8F4",
                    color: "#151517",
                    border: "1px solid #EFECE6",
                  }}
                >
                  <span className="inline-flex items-center gap-2">
                    <Settings className="w-4 h-4 text-[#6E6E73]" />
                    More Audio &amp; Instrument Options
                  </span>
                  <span className="text-[#8E8980]">Open →</span>
                </button>
              </div>
            </div>
          </div>
        </div>
      )}

      {openDialogue && (
        <OptionPopup
          openDialogue={openDialogue}
          setOpenDialogue={setOpenDialogue}
        />
      )}

      {/* Fixed Light Warm Cream Footer Transport Bar — Exact Screenshot Match */}
      <footer
        className={`fixed bottom-0 left-0 right-0 bg-[#FAF8F4]/95 backdrop-blur-md border-t border-[#ECE8E0] h-[calc(76px+env(safe-area-inset-bottom,0px))] pb-[env(safe-area-inset-bottom,0px)] px-4 sm:px-8 ${
          isFullscreen ? "z-[72]" : "z-50"
        }`}
      >
        <div className="w-full max-w-[1380px] mx-auto h-full grid grid-cols-[1fr_auto_1fr] items-center gap-2">
          {/* Left: Metronome + BPM Dropdown Pill */}
          <div className="flex items-center justify-start">
            {onTempoChange && (
              <div ref={tempoWrapRef} className="relative">
                {showTempoPopup && (
                  <div
                    className="absolute bottom-full left-0 mb-3 rounded-2xl bg-white border border-[#E9E4DA] shadow-[0_14px_40px_rgba(0,0,0,0.12)] p-4 z-50"
                    style={{ width: "min(16.5rem, calc(100vw - 2rem))" }}
                  >
                    <div className="flex items-center justify-between mb-2">
                      <span className="text-xs font-bold uppercase tracking-wide text-[#8E8980]">
                        Tempo
                      </span>
                      <span className="text-sm font-bold text-[#C89426] tabular-nums">
                        {tempo} BPM
                      </span>
                    </div>

                    <input
                      type="range"
                      min={40}
                      max={220}
                      step={2}
                      value={tempo}
                      onChange={(e) => onTempoChange(Number(e.target.value))}
                      aria-label="Tempo in BPM"
                      className="w-full h-6 cursor-pointer accent-[#D9A741]"
                    />

                    <div className="flex items-center justify-between text-[11px] text-[#8E8980] tabular-nums mt-1.5">
                      <span>40</span>
                      <div className="flex items-center gap-1.5">
                        <button
                          type="button"
                          onClick={() => onTempoChange(Math.max(40, tempo - 5))}
                          className="rounded-lg px-2.5 py-1 text-xs font-semibold text-[#151517] hover:bg-[#EFECE6]"
                          style={{
                            backgroundColor: "#FAF8F4",
                            border: "1px solid #E5DFD3",
                          }}
                        >
                          −5
                        </button>
                        <button
                          type="button"
                          onClick={() => onTempoChange(Math.min(220, tempo + 5))}
                          className="rounded-lg px-2.5 py-1 text-xs font-semibold text-[#151517] hover:bg-[#EFECE6]"
                          style={{
                            backgroundColor: "#FAF8F4",
                            border: "1px solid #E5DFD3",
                          }}
                        >
                          +5
                        </button>
                      </div>
                      <span>220</span>
                    </div>

                    {onToggleMetronome && (
                      <div className="mt-3 pt-3 border-t border-[#EFECE6] flex items-center justify-between">
                        <span className="text-xs font-semibold text-[#374151]">
                          Metronome Click
                        </span>
                        <button
                          type="button"
                          onClick={onToggleMetronome}
                          className="rounded-full px-3 py-1 text-[11px] font-bold transition-colors"
                          style={{
                            backgroundColor:
                              metronomeVolume > 0 ? "#FBF3E0" : "#F3F4F6",
                            color:
                              metronomeVolume > 0 ? "#A67A28" : "#6B7280",
                            border:
                              metronomeVolume > 0
                                ? "1px solid #D9A741"
                                : "1px solid #E5E7EB",
                          }}
                        >
                          {metronomeVolume > 0 ? "On" : "Off"}
                        </button>
                      </div>
                    )}
                  </div>
                )}

                <button
                  type="button"
                  onClick={() => setShowTempoPopup((v) => !v)}
                  aria-haspopup="true"
                  aria-expanded={showTempoPopup}
                  aria-label={`Tempo ${tempo} BPM, click to adjust`}
                  className="inline-flex items-center gap-2.5 rounded-xl px-3.5 py-2 shadow-[0_1px_4px_rgba(0,0,0,0.04)] transition-all hover:border-[#D9A741]"
                  style={{
                    backgroundColor: "#FFFFFF",
                    border: showTempoPopup
                      ? "1px solid #D9A741"
                      : "1px solid #ECE8E0",
                    color: "#17171A",
                  }}
                >
                  <MetronomeIcon className="w-5 h-5 text-[#4B5563] shrink-0" />
                  <div className="flex flex-col items-start leading-none">
                    <span className="text-[14px] font-bold text-[#17171A] tabular-nums">
                      {tempo}
                    </span>
                    <span className="text-[9px] font-semibold uppercase tracking-wider text-[#8E8980] mt-0.5">
                      BPM
                    </span>
                  </div>
                  <ChevronDown className="w-3.5 h-3.5 text-[#6E6E73] ml-0.5" />
                </button>
              </div>
            )}
          </div>

          {/* Center: Prev | Gold Circular Play/Pause FAB | Next */}
          <div className="flex items-center justify-center gap-4 sm:gap-6">
            <button
              type="button"
              onClick={() =>
                hasPrevious &&
                !isPlaying &&
                goToLesson(navItems[currentIndex - 1])
              }
              disabled={!hasPrevious || isPlaying}
              aria-label="Previous lesson"
              className="p-2 text-[#4B5563] hover:text-[#17171A] disabled:opacity-35 disabled:cursor-not-allowed transition-colors"
              style={{
                backgroundColor: "transparent",
                border: "none",
              }}
            >
              <SkipBack className="w-5 h-5 fill-current" />
            </button>

            <button
              type="button"
              onClick={handlePrimaryPlayPause}
              aria-label={isPlaying ? "Pause" : "Play"}
              className="w-[52px] h-[52px] rounded-full shadow-[0_6px_18px_rgba(217,167,65,0.42)] flex items-center justify-center hover:scale-105 active:scale-95 transition-transform shrink-0"
              style={{
                backgroundColor: "#D9A741",
                color: "#FFFFFF",
                border: "none",
              }}
            >
              {isPlaying ? (
                <Pause className="w-5 h-5 fill-current" />
              ) : (
                <Play className="w-5 h-5 fill-current ml-0.5" />
              )}
            </button>

            <button
              type="button"
              disabled={!hasNext || isPlaying}
              onClick={() =>
                hasNext && !isPlaying && goToLesson(navItems[currentIndex + 1])
              }
              aria-label="Next lesson"
              className="p-2 text-[#4B5563] hover:text-[#17171A] disabled:opacity-35 disabled:cursor-not-allowed transition-colors"
              style={{
                backgroundColor: "transparent",
                border: "none",
              }}
            >
              <SkipForward className="w-5 h-5 fill-current" />
            </button>

            {onRestart && isPlaying && (
              <button
                type="button"
                onClick={onRestart}
                aria-label="Restart from section start"
                title="Restart section"
                className="hidden sm:flex w-9 h-9 rounded-xl items-center justify-center text-[#4B5563] hover:text-[#17171A] hover:bg-[#EFECE6] transition-colors"
                style={{
                  backgroundColor: "#FFFFFF",
                  border: "1px solid #ECE8E0",
                }}
              >
                <RotateCcw className="w-4 h-4" />
              </button>
            )}
          </div>

          {/* Right: Warm Champagne Mixer Button | Volume Speaker + Gold Slider | Fullscreen Icon */}
          <div className="flex items-center justify-end gap-3 sm:gap-4">
            {onOpenMixer && (
              <button
                type="button"
                onClick={onOpenMixer}
                aria-label="Sound Mixer"
                title="Sound Mixer"
                className="w-10 h-10 rounded-xl flex items-center justify-center transition-all hover:brightness-95 shrink-0"
                style={{
                  backgroundColor: "#FBF3E0",
                  color: "#C89426",
                  border: "1px solid #F0DFB8",
                }}
              >
                <SlidersVertical className="w-4 h-4" />
              </button>
            )}

            {onMasterVolumeChange && (
              <div className="hidden sm:flex items-center gap-2.5">
                <button
                  type="button"
                  onClick={handleMuteToggle}
                  aria-label={masterVolume > 0 ? "Mute volume" : "Unmute volume"}
                  className="p-1 text-[#374151] hover:text-[#17171A] transition-colors"
                  style={{ backgroundColor: "transparent", border: "none" }}
                >
                  {masterVolume === 0 ? (
                    <VolumeX className="w-4 h-4 text-[#9CA3AF]" />
                  ) : (
                    <Volume2 className="w-4 h-4" />
                  )}
                </button>
                <input
                  type="range"
                  min={0}
                  max={100}
                  value={masterVolume}
                  onChange={(e) => onMasterVolumeChange(Number(e.target.value))}
                  aria-label="Master Volume"
                  className="w-24 lg:w-28 h-1.5 cursor-pointer accent-[#D9A741]"
                />
              </div>
            )}

            {onToggleFullscreen && (
              <button
                type="button"
                onClick={onToggleFullscreen}
                aria-label={
                  isFullscreen ? "Exit full screen" : "Enter full screen"
                }
                title={isFullscreen ? "Exit Full Screen" : "Full Screen"}
                className="w-9 h-9 rounded-xl flex items-center justify-center text-[#374151] hover:text-[#17171A] hover:bg-[#EFECE6] transition-colors shrink-0"
                style={{ backgroundColor: "transparent", border: "none" }}
              >
                {isFullscreen ? (
                  <Minimize2 className="w-4 h-4" />
                ) : (
                  <Maximize2 className="w-4 h-4" />
                )}
              </button>
            )}
          </div>
        </div>
      </footer>

      {/* Count-Off Overlay */}
      {countdown !== null && (
        <div
          style={{
            position: "fixed",
            inset: 0,
            background: "rgba(10, 10, 12, 0.45)",
            display: "flex",
            flexDirection: "column",
            alignItems: "center",
            justifyContent: "center",
            zIndex: 99999,
            pointerEvents: "none",
          }}
        >
          <div
            style={{
              width: "clamp(108px, 24vw, 152px)",
              height: "clamp(108px, 24vw, 152px)",
              borderRadius: "9999px",
              background: "rgba(18, 24, 32, 0.94)",
              border: "3px solid #D9A741",
              boxShadow: "0 0 40px rgba(217, 167, 65, 0.38)",
              display: "flex",
              flexDirection: "column",
              alignItems: "center",
              justifyContent: "center",
            }}
          >
            <span
              style={{
                fontSize: "clamp(42px, 12vw, 72px)",
                fontWeight: 800,
                color: "#D9A741",
                lineHeight: 1,
              }}
            >
              {countdown === 0 ? "GO!" : countdown}
            </span>
            <span
              style={{
                fontSize: "11px",
                textTransform: "uppercase",
                letterSpacing: "0.14em",
                color: "rgba(248, 246, 241, 0.72)",
                marginTop: "6px",
              }}
            >
              Count Off
            </span>
          </div>
        </div>
      )}

      {/* End-of-Piece Score & Trophy Modal */}
      {showScorePopup && !isPlaying && (
        <div
          style={{
            position: "fixed",
            inset: 0,
            background: "rgba(5, 5, 8, 0.65)",
            backdropFilter: "blur(5px)",
            display: "flex",
            alignItems: "center",
            justifyContent: "center",
            zIndex: 99998,
            padding: "16px",
          }}
        >
          <div
            style={{
              background: "#121820",
              color: "#F8F6F1",
              borderRadius: "20px",
              padding: "24px 22px",
              width: "100%",
              maxWidth: "440px",
              border: "1px solid rgba(217, 167, 65, 0.35)",
              maxHeight: "90vh",
              overflowY: "auto",
              boxShadow: "0 24px 64px rgba(0, 0, 0, 0.6)",
            }}
          >
            <div style={{ textAlign: "center", marginBottom: "20px" }}>
              <div
                style={{
                  width: 60,
                  height: 60,
                  borderRadius: "50%",
                  background:
                    popupTrophy !== "none"
                      ? "rgba(217, 167, 65, 0.16)"
                      : "rgba(255, 255, 255, 0.08)",
                  border:
                    popupTrophy !== "none"
                      ? "1.5px solid #D9A741"
                      : "1px solid rgba(255,255,255,0.16)",
                  display: "flex",
                  alignItems: "center",
                  justifyContent: "center",
                  margin: "0 auto 12px",
                }}
              >
                <Award
                  className="h-7 w-7"
                  style={{
                    color:
                      popupTrophy === "gold"
                        ? "#D9A741"
                        : popupTrophy === "silver"
                          ? "#CBD5E1"
                          : popupTrophy === "bronze"
                            ? "#F59E0B"
                            : "#94A3B8",
                  }}
                />
              </div>
              <p
                style={{
                  fontSize: "clamp(18px, 5vw, 22px)",
                  fontWeight: 700,
                  color: "#FFFFFF",
                  marginBottom: 4,
                }}
              >
                {courseTitle}
              </p>
              <p style={{ fontSize: 13, color: "#D9A741", fontWeight: 600 }}>
                {popupTrophy !== "none"
                  ? `${popupTrophyMeta.label} Earned!`
                  : "Keep Practicing — Reach 80% for Bronze"}
              </p>
            </div>

            <div
              style={{
                display: "grid",
                gridTemplateColumns: "repeat(3,1fr)",
                gap: 10,
                marginBottom: 18,
              }}
            >
              {[
                { label: "Score", value: `${score}%` },
                { label: "Best", value: `${highScore ?? 0}%` },
                { label: "Last", value: `${lastScore ?? 0}%` },
              ].map(({ label, value }) => (
                <div
                  key={label}
                  style={{
                    background: "rgba(255,255,255,0.05)",
                    border: "1px solid rgba(255,255,255,0.08)",
                    borderRadius: 12,
                    padding: "10px 6px",
                    textAlign: "center",
                  }}
                >
                  <p style={{ fontSize: 11, color: "rgba(255,255,255,0.6)" }}>
                    {label}
                  </p>
                  <p
                    style={{
                      fontSize: "clamp(18px, 5vw, 24px)",
                      color: "#F5E29C",
                      fontWeight: 700,
                    }}
                  >
                    {value}
                  </p>
                </div>
              ))}
            </div>

            <div
              style={{
                display: "grid",
                gridTemplateColumns: "1fr 1fr",
                gap: 10,
                marginBottom: 20,
              }}
            >
              <div
                style={{
                  background: "rgba(34, 197, 94, 0.12)",
                  border: "1px solid rgba(34, 197, 94, 0.3)",
                  borderRadius: 10,
                  padding: "10px 14px",
                  display: "flex",
                  alignItems: "center",
                  gap: 8,
                }}
              >
                <p style={{ fontSize: 13, color: "#86EFAC" }}>Correct</p>
                <p
                  style={{
                    fontSize: 16,
                    fontWeight: 700,
                    color: "#4ADE80",
                    marginLeft: "auto",
                  }}
                >
                  {correctStepsRef.current}
                </p>
              </div>
              <div
                style={{
                  background: "rgba(239, 68, 68, 0.12)",
                  border: "1px solid rgba(239, 68, 68, 0.3)",
                  borderRadius: 10,
                  padding: "10px 14px",
                  display: "flex",
                  alignItems: "center",
                  gap: 8,
                }}
              >
                <p style={{ fontSize: 13, color: "#FCA5A5" }}>Mistakes</p>
                <p
                  style={{
                    fontSize: 16,
                    fontWeight: 700,
                    color: "#F87171",
                    marginLeft: "auto",
                  }}
                >
                  {incorrectNotesRef.current}
                </p>
              </div>
            </div>

            <div
              style={{
                display: "grid",
                gridTemplateColumns:
                  hasNext && score >= 80 ? "1fr 1fr 1fr" : "1fr 1fr",
                gap: 10,
              }}
            >
              <button
                type="button"
                style={{
                  padding: 12,
                  borderRadius: 10,
                  border: "1px solid rgba(255,255,255,0.16)",
                  background: "rgba(255,255,255,0.06)",
                  color: "#FFFFFF",
                  fontSize: 13,
                  fontWeight: 600,
                  cursor: "pointer",
                }}
                onClick={() => {
                  setShowScorePopup(false);
                  setScore(null);
                  onPlay();
                }}
              >
                Retry
              </button>

              {hasNext && score >= 80 && (
                <button
                  type="button"
                  style={{
                    padding: 12,
                    borderRadius: 10,
                    border: "none",
                    background: "#D9A741",
                    color: "#121820",
                    fontSize: 13,
                    fontWeight: 700,
                    cursor: "pointer",
                  }}
                  onClick={() => {
                    setShowScorePopup(false);
                    setScore(null);
                    goToLesson(navItems[currentIndex + 1]);
                  }}
                >
                  Next Lesson →
                </button>
              )}

              <button
                type="button"
                style={{
                  padding: 12,
                  borderRadius: 10,
                  border: "none",
                  background:
                    hasNext && score >= 80
                      ? "rgba(255,255,255,0.12)"
                      : "#D9A741",
                  color: hasNext && score >= 80 ? "#FFFFFF" : "#121820",
                  fontSize: 13,
                  fontWeight: 700,
                  cursor: "pointer",
                }}
                onClick={() => {
                  setShowScorePopup(false);
                  setScore(null);
                }}
              >
                Done
              </button>
            </div>
          </div>
        </div>
      )}
    </>
  );
}
