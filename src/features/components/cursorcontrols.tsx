"use client";

import React, { useEffect, useRef, useState } from "react";
import pauseCursor from "../playback/pausecursor";
import { OpenSheetMusicDisplay } from "opensheetmusicdisplay";
import { useSearchParams, useRouter } from "next/navigation";
import OptionPopup from "@/components/optionPopup";
import { usePlaybackAudioSync } from "@/hooks/audio/usePlaybackAudioSync";
import {
  ArrowLeft,
  Award,
  BookOpen,
  CirclePause,
  CirclePlay,
  FastForward,
  Keyboard,
  Minus,
  Pause,
  Play,
  Plus,
  Rewind,
  RotateCcw,
  RotateCw,
  Settings,
  Sliders,
  Sparkles,
  Star,
  Video,
} from "lucide-react";
import {
  computeTrophy,
  type HandMode,
  type PracticeMode,
  type TrophyTier,
} from "@/types/keynata";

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
  lessonCategory?: LessonCategory;
  waitingPrompt?: string | null;
  topOverlaySlot?: React.ReactNode;
  sidePanelSlot?: React.ReactNode;
  bottomKeyboardSlot?: React.ReactNode;
  isFullscreen?: boolean;
  loadingSheet?: boolean;
  sheetError?: string | null;
  onRetryLoad?: () => void;
  activeSliceLabel?: string;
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
      backHref: "/recovery",
      backLabel: "Back to Recovery",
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
        bg: "rgba(217, 162, 49, 0.16)",
        fg: "#9A7410",
        border: "rgba(217, 162, 49, 0.55)",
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
  const tempoWrapRef = useRef<HTMLDivElement | null>(null);
  const lastObservedWidthRef = useRef<number>(0);

  const sourceParam = searchParams.get("source") || "";
  const categoryParam = props.lessonCategory || searchParams.get("category") || "";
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
    practiceMode = "play",
    onPracticeModeChange,
    trophy,
    waitingPrompt,
    topOverlaySlot,
    sidePanelSlot,
    bottomKeyboardSlot,
    isFullscreen = false,
    loadingSheet = false,
    sheetError = null,
    onRetryLoad,
    score,
    correctStepsRef,
    incorrectNotesRef,
  } = props;

  usePlaybackAudioSync({
    isPlaying,
    isCountingIn: countdown !== null,
    tempo,
    externalMetronome: Boolean(onOpenMixer),
  });

  // Re-wrap OSMD SVG width when the sheet container resizes (e.g. side video panel open/close)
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

  const activeTrophy: TrophyTier =
    trophy && trophy !== "none"
      ? trophy
      : highScore > 0
        ? computeTrophy(highScore)
        : "none";
  const trophyMeta = trophyBadgeMeta(activeTrophy);
  const popupTrophy = computeTrophy(score);
  const popupTrophyMeta = trophyBadgeMeta(popupTrophy);

  const cycleMode = () => {
    if (!onPracticeModeChange) return;
    const order: PracticeMode[] = ["learn", "practice", "play"];
    const next = order[(order.indexOf(practiceMode) + 1) % order.length];
    onPracticeModeChange(next);
  };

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

  const clampedProgress = Math.max(0, Math.min(100, progressPercent));
  const hasStudioToggles = Boolean(
    onToggleVideo || onToggleVirtualKeys || onOpenMixer,
  );

  const headerStatCards = [
    {
      label: "HIGH SCORE",
      value: `${highScore ?? 0}%`,
      icon: Sparkles,
    },
    {
      label: "LAST SCORE",
      value: lastScore !== null ? `${lastScore}%` : "—",
      icon: Star,
    },
    {
      label: "PLAY COUNT",
      value: String(playCount),
      icon: RotateCw,
    },
  ];

  const studioToggleItems = [
    onToggleVideo
      ? {
          id: "video",
          label: "Video",
          ariaLabel: "Toggle lesson video panel",
          active: videoOpen,
          onClick: onToggleVideo,
          icon: Video,
        }
      : null,
    onToggleVirtualKeys
      ? {
          id: "keys",
          label: "Keys",
          ariaLabel: "Toggle virtual piano keyboard",
          active: virtualKeysOpen,
          onClick: onToggleVirtualKeys,
          icon: Keyboard,
        }
      : null,
    onOpenMixer
      ? {
          id: "mixer",
          label: "Mixer",
          ariaLabel: "Open sound mixer",
          active: false,
          onClick: onOpenMixer,
          icon: Sliders,
        }
      : null,
  ].filter((item): item is NonNullable<typeof item> => Boolean(item));

  return (
    <>
      {/* Main Warm Cream Workspace Stage */}
      <div
        className="w-full flex-1 box-border bg-[#F8F6F1]"
        style={{
          backgroundColor: "#F8F6F1",
          paddingBottom: "calc(5rem + env(safe-area-inset-bottom, 0px) + 28px)",
        }}
      >
        <div
          className={`w-full mx-auto box-border px-4 sm:px-6 pt-5 sm:pt-6 flex flex-col gap-4 sm:gap-5 ${
            isFullscreen ? "max-w-full" : "max-w-[1280px]"
          }`}
        >
          {/* Top White Rounded Header Card */}
          <header className="w-full bg-white border border-[#f3f4f6] shadow-[0_1px_2px_rgba(0,0,0,0.05)] rounded-[12px] px-5 sm:px-6 py-4">
            <div className="flex flex-col lg:flex-row lg:items-center lg:justify-between gap-4">
              {/* Left Cluster: Back Button + Course Title & Category Badge */}
              <div className="flex items-center gap-4 min-w-0">
                <button
                  type="button"
                  onClick={() => router.push(backHref)}
                  aria-label={backLabel}
                  title={backLabel}
                  className="rounded-[8px] p-3 text-[#111827] hover:brightness-95 transition-all shrink-0 inline-flex items-center justify-center"
                  style={{
                    backgroundColor: "#f9fafb",
                    color: "#111827",
                    border: "1px solid #e5e7eb",
                  }}
                >
                  <ArrowLeft className="w-5 h-5" />
                </button>

                <div className="flex flex-col items-start gap-1 min-w-0">
                  <h1 className="text-xl sm:text-[24px] font-bold text-[#111827] leading-tight truncate max-w-full font-inter">
                    {courseTitle}
                  </h1>
                  <div className="flex flex-wrap items-center gap-2">
                    <span className="bg-[#fff7ed] border border-[#ffedd5] text-[#d9a231] text-[12px] font-semibold px-3 py-0.5 rounded-full leading-4">
                      {categoryLabel}
                    </span>
                    {activeTrophy !== "none" && (
                      <span
                        className="inline-flex items-center gap-1 rounded-full px-2.5 py-0.5 text-[11px] font-semibold"
                        style={{
                          backgroundColor: trophyMeta.bg,
                          color: trophyMeta.fg,
                          border: `1px solid ${trophyMeta.border}`,
                        }}
                      >
                        <Award className="h-3 w-3" />
                        {trophyMeta.label}
                      </span>
                    )}
                  </div>
                </div>
              </div>

              {/* Right Cluster: 3 Stat Cards + Primary Gold CTA */}
              <div className="flex flex-wrap items-center gap-3 sm:gap-4 shrink-0">
                {headerStatCards.map(({ label, value, icon: Icon }) => (
                  <div
                    key={label}
                    className="bg-[#f9fafb] border border-[#f3f4f6] rounded-[8px] px-4 py-2 flex flex-col items-center min-w-[82px]"
                  >
                    <div className="flex items-center gap-1">
                      <Icon className="w-4 h-4 text-[#4b5563] shrink-0" />
                      <span className="text-[18px] font-bold text-[#111827] leading-7 tabular-nums">
                        {value}
                      </span>
                    </div>
                    <span className="text-[10px] font-bold uppercase tracking-wide text-[#9ca3af] leading-[15px] whitespace-nowrap">
                      {label}
                    </span>
                  </div>
                ))}

                <button
                  type="button"
                  onClick={handlePrimaryPlayPause}
                  className="font-bold text-[15px] px-5 py-3 rounded-[8px] shadow-sm flex items-center gap-2 transition-all hover:brightness-95 whitespace-nowrap shrink-0"
                  style={{
                    backgroundColor: "#d9a231",
                    color: "#ffffff",
                    border: "none",
                  }}
                >
                  {isPlaying ? (
                    <>
                      <CirclePause className="w-5 h-5 shrink-0" />
                      <span>Pause</span>
                    </>
                  ) : (
                    <>
                      <CirclePlay className="w-5 h-5 shrink-0" />
                      <span>Start Practice</span>
                    </>
                  )}
                </button>
              </div>
            </div>
          </header>

          {/* Secondary Light Utility Strip (Slice Bar + Studio Panel Toggles) */}
          {(topOverlaySlot || hasStudioToggles) && (
            <div className="w-full flex flex-col xl:flex-row xl:items-start gap-2.5">
              {topOverlaySlot && (
                <div className="flex-1 min-w-0">{topOverlaySlot}</div>
              )}
              {studioToggleItems.length > 0 && (
                <div className="bg-white border border-[#f3f4f6] rounded-[12px] shadow-[0_1px_2px_rgba(0,0,0,0.04)] px-2.5 py-2 flex items-center gap-1.5 shrink-0 self-start">
                  {studioToggleItems.map((item) => {
                    const Icon = item.icon;
                    return (
                      <button
                        key={item.id}
                        type="button"
                        onClick={item.onClick}
                        aria-label={item.ariaLabel}
                        aria-pressed={item.id === "mixer" ? undefined : item.active}
                        className="inline-flex items-center gap-1.5 rounded-lg px-3 py-1.5 text-xs font-semibold transition-all hover:brightness-95"
                        style={{
                          backgroundColor: item.active ? "#fff7ed" : "#f9fafb",
                          color: item.active ? "#b47b16" : "#374151",
                          border: item.active
                            ? "1px solid #d9a231"
                            : "1px solid #e5e7eb",
                        }}
                      >
                        <Icon
                          className={`w-3.5 h-3.5 ${
                            item.id === "mixer" ? "text-[#d9a231]" : ""
                          }`}
                        />
                        <span>{item.label}</span>
                      </button>
                    );
                  })}
                </div>
              )}
            </div>
          )}

          {/* Thin Gold Progress Bar */}
          <div className="w-full flex items-center gap-3">
            <div
              className="progress-bar flex-1"
              style={{
                height: "6px",
                backgroundColor: "#e7e2d6",
                borderRadius: "9999px",
                overflow: "hidden",
                cursor: "pointer",
              }}
              onClick={(e) => onProgressClick(e, osmdRef, setPlayIndex)}
              title="Click to seek inside the active section"
            >
              <div
                className="progress-fill transition-[width] duration-75"
                style={{
                  width: `${clampedProgress}%`,
                  height: "100%",
                  background: "linear-gradient(90deg, #c59024, #d9a231)",
                  borderRadius: "9999px",
                }}
              />
            </div>
            <span className="text-[11px] font-medium text-[#6b7280] tabular-nums shrink-0">
              {clampedProgress}%
            </span>
          </div>

          {/* Wait Mode Live Prompt */}
          {waitingPrompt && (
            <div
              className="inline-flex items-center rounded-[10px] px-4 py-2 text-xs font-semibold shadow-sm self-start"
              style={{
                backgroundColor: "#121820",
                color: "#f5e29c",
                border: "1px solid rgba(217, 162, 49, 0.45)",
              }}
            >
              {waitingPrompt}
            </div>
          )}

          {/* Main Sheet Area + Side Video Panel + Virtual Keyboard */}
          <div className="w-full flex flex-col lg:flex-row items-start gap-4">
            <div className="w-full flex-1 min-w-0 space-y-3">
              <div className="mx-auto box-border w-full bg-white border border-[#f3f4f6] rounded-[12px] shadow-[0_1px_2px_rgba(0,0,0,0.05)] px-4 py-5 sm:px-7 sm:py-6 overflow-x-auto overflow-y-visible">
                {loadingSheet && (
                  <div className="p-10 text-center space-y-2">
                    <div className="inline-block h-6 w-6 animate-spin rounded-full border-2 border-[#d9a231] border-t-transparent" />
                    <p className="text-sm text-[#6b7280]">
                      Loading sheet music…
                    </p>
                  </div>
                )}

                {sheetError && !loadingSheet && (
                  <div className="p-8 text-center space-y-3">
                    <p className="text-sm font-medium text-red-600">
                      {sheetError}
                    </p>
                    {onRetryLoad && (
                      <button
                        type="button"
                        onClick={onRetryLoad}
                        className="inline-flex items-center gap-1.5 rounded-full px-4 py-2 text-xs font-semibold hover:brightness-95"
                        style={{
                          backgroundColor: "#d9a231",
                          color: "#ffffff",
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
                  className="box-border w-full bg-white"
                  style={{
                    width: "100%",
                    padding: 0,
                    background: "#FFFFFF",
                    display: loadingSheet || sheetError ? "none" : "block",
                  }}
                />
              </div>

              {bottomKeyboardSlot && (
                <div className="sticky bottom-[88px] z-20 pb-2">
                  {bottomKeyboardSlot}
                </div>
              )}
            </div>

            {sidePanelSlot}
          </div>
        </div>
      </div>

      {openDialogue && (
        <OptionPopup
          openDialogue={openDialogue}
          setOpenDialogue={setOpenDialogue}
        />
      )}

      {/* Fixed Dark Footer Transport Bar */}
      <footer className="fixed bottom-0 left-0 right-0 z-50 bg-[#121820] border-t border-white/10 shadow-2xl h-[calc(76px+env(safe-area-inset-bottom,0px))] sm:h-[calc(80px+env(safe-area-inset-bottom,0px))] pb-[env(safe-area-inset-bottom,0px)] px-3 sm:px-6">
        <div className="w-full h-full flex items-center justify-between sm:grid sm:grid-cols-[1fr_auto_1fr] gap-2">
          {/* Left: Tempo Stepper + Divider + Compact Studio Controls */}
          <div className="flex items-center gap-2 sm:gap-3 min-w-0">
            {onTempoChange && (
              <div ref={tempoWrapRef} className="relative flex items-center gap-1.5">
                {showTempoPopup && (
                  <div
                    className="absolute bottom-full left-0 mb-3 rounded-[12px] bg-[#121820] border border-[#374151] shadow-2xl p-3.5 z-50"
                    style={{ width: "min(15rem, calc(100vw - 2rem))" }}
                  >
                    <div className="flex items-baseline justify-between mb-2">
                      <span className="text-[#9ca3af] text-xs font-semibold uppercase tracking-wide">
                        Tempo
                      </span>
                      <span className="text-[#d9a231] text-sm font-bold tabular-nums">
                        {tempo} BPM
                      </span>
                    </div>
                    <input
                      type="range"
                      min={40}
                      max={220}
                      step={5}
                      value={tempo}
                      onChange={(e) => onTempoChange(Number(e.target.value))}
                      aria-label="Tempo in BPM"
                      className="w-full h-7 cursor-pointer accent-[#d9a231]"
                    />
                    <div className="flex items-center justify-between text-[11px] text-[#9ca3af] tabular-nums mt-1">
                      <span>40</span>
                      <div className="flex items-center gap-1.5">
                        <button
                          type="button"
                          onClick={() => onTempoChange(Math.max(40, tempo - 5))}
                          className="rounded px-2 py-0.5 text-xs font-semibold text-white hover:bg-white/10"
                          style={{
                            backgroundColor: "rgba(31, 41, 55, 0.8)",
                            border: "1px solid #374151",
                          }}
                        >
                          −5
                        </button>
                        <button
                          type="button"
                          onClick={() => onTempoChange(Math.min(220, tempo + 5))}
                          className="rounded px-2 py-0.5 text-xs font-semibold text-white hover:bg-white/10"
                          style={{
                            backgroundColor: "rgba(31, 41, 55, 0.8)",
                            border: "1px solid #374151",
                          }}
                        >
                          +5
                        </button>
                      </div>
                      <span>220</span>
                    </div>
                  </div>
                )}

                <button
                  type="button"
                  onClick={() => onTempoChange(Math.max(40, tempo - 5))}
                  aria-label="Decrease tempo"
                  className="hidden sm:flex w-10 h-10 rounded-[8px] text-white hover:bg-white/10 items-center justify-center transition-colors shrink-0"
                  style={{
                    backgroundColor: "transparent",
                    border: "1px solid #374151",
                    color: "#ffffff",
                  }}
                >
                  <Minus className="w-4 h-4" />
                </button>

                <button
                  type="button"
                  onClick={() => setShowTempoPopup((v) => !v)}
                  aria-haspopup="true"
                  aria-expanded={showTempoPopup}
                  aria-label={`Tempo ${tempo} BPM, click to adjust`}
                  className="w-16 h-12 rounded-[8px] flex flex-col items-center justify-center transition-colors hover:bg-[#1f2937] shrink-0"
                  style={{
                    backgroundColor: "rgba(31, 41, 55, 0.6)",
                    border: "1px solid #374151",
                  }}
                >
                  <span className="text-[14px] font-bold text-white leading-5 tabular-nums">
                    {tempo}
                  </span>
                  <span className="text-[8px] font-bold uppercase tracking-wider text-[#6b7280] leading-3">
                    BPM
                  </span>
                </button>

                <button
                  type="button"
                  onClick={() => onTempoChange(Math.min(220, tempo + 5))}
                  aria-label="Increase tempo"
                  className="hidden sm:flex w-10 h-10 rounded-[8px] text-white hover:bg-white/10 items-center justify-center transition-colors shrink-0"
                  style={{
                    backgroundColor: "transparent",
                    border: "1px solid #374151",
                    color: "#ffffff",
                  }}
                >
                  <Plus className="w-4 h-4" />
                </button>
              </div>
            )}

            {(onTempoChange || hasStudioToggles) && (
              <div className="hidden sm:block w-px h-8 bg-[#374151] mx-0.5 shrink-0" />
            )}

            {studioToggleItems.length > 0 && (
              <div className="hidden md:flex items-center gap-1.5">
                {studioToggleItems.map((item) => {
                  const Icon = item.icon;
                  return (
                    <button
                      key={item.id}
                      type="button"
                      onClick={item.onClick}
                      title={item.label}
                      aria-label={item.ariaLabel}
                      aria-pressed={item.id === "mixer" ? undefined : item.active}
                      className="w-10 h-10 rounded-[8px] flex items-center justify-center transition-colors hover:bg-white/10 shrink-0"
                      style={{
                        backgroundColor: item.active
                          ? "rgba(217, 162, 49, 0.18)"
                          : "transparent",
                        color: item.active ? "#f5d08a" : "#d1d5db",
                        border: item.active
                          ? "1px solid #d9a231"
                          : "1px solid #374151",
                      }}
                    >
                      <Icon className="w-4 h-4" />
                    </button>
                  );
                })}
              </div>
            )}
          </div>

          {/* Center: Prev / 48px White Play-Pause FAB / Next */}
          <div className="flex justify-center items-center gap-2 sm:gap-6">
            <button
              type="button"
              onClick={() =>
                hasPrevious &&
                !isPlaying &&
                goToLesson(navItems[currentIndex - 1])
              }
              disabled={!hasPrevious || isPlaying}
              aria-label="Previous lesson"
              className="p-1.5 sm:p-2 text-white hover:text-[#d9a231] disabled:opacity-35 disabled:cursor-not-allowed transition-colors"
              style={{
                backgroundColor: "transparent",
                border: "none",
              }}
            >
              <Rewind className="w-5 h-5 sm:w-7 sm:h-7 fill-current" />
            </button>

            <button
              type="button"
              onClick={handlePrimaryPlayPause}
              aria-label={isPlaying ? "Pause" : "Play"}
              className="w-12 h-12 rounded-full shadow-lg flex items-center justify-center hover:scale-105 active:scale-95 transition-transform shrink-0"
              style={{
                backgroundColor: "#fefefe",
                color: "#121820",
                border: "none",
              }}
            >
              {isPlaying ? (
                <Pause className="w-5 h-5 fill-[#121820] text-[#121820]" />
              ) : (
                <Play className="w-5 h-5 fill-[#121820] text-[#121820] ml-0.5" />
              )}
            </button>

            <button
              type="button"
              disabled={!hasNext || isPlaying}
              onClick={() =>
                hasNext && !isPlaying && goToLesson(navItems[currentIndex + 1])
              }
              aria-label="Next lesson"
              className="p-1.5 sm:p-2 text-white hover:text-[#d9a231] disabled:opacity-35 disabled:cursor-not-allowed transition-colors"
              style={{
                backgroundColor: "transparent",
                border: "none",
              }}
            >
              <FastForward className="w-5 h-5 sm:w-7 sm:h-7 fill-current" />
            </button>

            {onRestart && isPlaying && (
              <button
                type="button"
                onClick={onRestart}
                aria-label="Restart from section start"
                title="Restart section"
                className="hidden sm:flex w-9 h-9 rounded-[8px] items-center justify-center text-white/80 hover:text-white hover:bg-white/10 transition-colors"
                style={{
                  backgroundColor: "transparent",
                  border: "1px solid #374151",
                }}
              >
                <RotateCcw className="w-4 h-4" />
              </button>
            )}
          </div>

          {/* Right: Warm Gold Mode Pill + Gear Settings */}
          <div className="flex justify-end items-center gap-1.5 sm:gap-3">
            <button
              type="button"
              onClick={cycleMode}
              disabled={!onPracticeModeChange}
              title={
                onPracticeModeChange
                  ? "Click to switch practice mode"
                  : undefined
              }
              className="rounded-[8px] px-3 sm:px-5 py-2 text-white font-bold text-xs sm:text-sm flex items-center gap-1.5 sm:gap-2 transition-all hover:brightness-95 shrink-0 disabled:opacity-80"
              style={{
                backgroundColor: "#d9a231",
                color: "#ffffff",
                border: "none",
              }}
            >
              <BookOpen className="w-4 h-4 shrink-0" />
              <span className="capitalize">{practiceMode}</span>
            </button>

            <button
              type="button"
              onClick={() =>
                onOpenMixer ? onOpenMixer() : setOpenDialogue(!openDialogue)
              }
              aria-label="Audio Mixer and Settings"
              title="Audio Mixer & Settings"
              className="w-9 h-9 sm:w-10 sm:h-10 rounded-[8px] text-white/90 hover:text-white hover:bg-white/10 flex items-center justify-center transition-colors shrink-0"
              style={{
                backgroundColor: "transparent",
                border: "none",
              }}
            >
              <Settings className="w-5 h-5 sm:w-6 sm:h-6" strokeWidth={1.75} />
            </button>
          </div>
        </div>
      </footer>

      {/* Count-Off Overlay */}
      {countdown !== null && (
        <div
          style={{
            position: "fixed",
            inset: 0,
            background: "rgba(10, 10, 12, 0.48)",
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
              border: "3px solid #d9a231",
              boxShadow: "0 0 40px rgba(217, 162, 49, 0.38)",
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
                color: "#d9a231",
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
              border: "1px solid rgba(217, 162, 49, 0.35)",
              maxHeight: "90vh",
              overflowY: "auto",
              boxShadow: "0 24px 64px rgba(0, 0, 0, 0.6)",
            }}
          >
            {/* Header */}
            <div style={{ textAlign: "center", marginBottom: "20px" }}>
              <div
                style={{
                  width: 60,
                  height: 60,
                  borderRadius: "50%",
                  background:
                    popupTrophy !== "none"
                      ? "rgba(217, 162, 49, 0.16)"
                      : "rgba(255, 255, 255, 0.08)",
                  border:
                    popupTrophy !== "none"
                      ? "1.5px solid #d9a231"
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
                        ? "#d9a231"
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
              <p style={{ fontSize: 13, color: "#d9a231", fontWeight: 600 }}>
                {popupTrophy !== "none"
                  ? `${popupTrophyMeta.label} Earned!`
                  : "Keep Practicing — Reach 80% for Bronze"}
              </p>
            </div>

            {/* Score cards */}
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

            {/* Correct / Incorrect */}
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

            {/* Actions */}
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
                    background: "#d9a231",
                    color: "#ffffff",
                    fontSize: 13,
                    fontWeight: 700,
                    cursor: "pointer",
                  }}
                  onClick={() => {
                    setShowScorePopup(false);
                    goToLesson(navItems[currentIndex + 1]);
                  }}
                >
                  Next →
                </button>
              )}

              <button
                type="button"
                style={{
                  padding: 12,
                  borderRadius: 10,
                  border: "1px solid rgba(217,162,49,0.4)",
                  background:
                    hasNext && score >= 80
                      ? "rgba(217,162,49,0.12)"
                      : "#d9a231",
                  color: hasNext && score >= 80 ? "#F5E29C" : "#ffffff",
                  fontSize: 13,
                  fontWeight: 700,
                  cursor: "pointer",
                }}
                onClick={() => router.push(backHref)}
              >
                {backLabel}
              </button>
            </div>
          </div>
        </div>
      )}
    </>
  );
}
