/* eslint-disable @typescript-eslint/no-unused-vars */
"use client";
import React, { useEffect, useRef, useState } from "react";
import pauseCursor from "../playback/pausecursor";
import { OpenSheetMusicDisplay } from "opensheetmusicdisplay";
import { FontAwesomeIcon } from "@fortawesome/react-fontawesome";
import { faPlay, faPause } from "@fortawesome/free-solid-svg-icons";
import Image from "next/image";
import { useSearchParams, useRouter } from "next/navigation";
import OptionPopup from "@/components/optionPopup";
import { usePlaybackAudioSync } from "@/hooks/audio/usePlaybackAudioSync";
import {
  ArrowLeft,
  Award,
  Keyboard,
  RotateCcw,
  Sliders,
  Video,
} from "lucide-react";
import {
  computeTrophy,
  type HandMode,
  type PracticeMode,
  type TrophyTier,
} from "@/types/keynata";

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
  lessonCategory?:
    | "method_lesson"
    | "technique_lesson"
    | "library_song"
    | "user_sheet"
    | "recovery_drill";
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
        bg: "rgba(212, 175, 55, 0.16)",
        fg: "#9A7410",
        border: "rgba(212, 175, 55, 0.55)",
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

  const sourceParam = searchParams.get("source") || "";
  const categoryParam = props.lessonCategory || searchParams.get("category") || "";
  const isTechnique =
    categoryParam === "technique_lesson" ||
    sourceParam.toLowerCase().includes("technique");
  const isLibrary =
    categoryParam === "library_song" || sourceParam === "library";
  const isUserSheet = categoryParam === "user_sheet";
  const isRecovery = categoryParam === "recovery_drill";

  const backHref = isTechnique
    ? "/techniques"
    : isLibrary
      ? "/library"
      : isUserSheet
        ? "/my-sheet"
        : isRecovery
          ? "/recovery"
          : "/method";
  const backLabel = isTechnique
    ? "Back to Techniques"
    : isLibrary
      ? "Back to Library"
      : isUserSheet
        ? "Back to My Sheets"
        : isRecovery
          ? "Back to Recovery"
          : "Back to Method";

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
  } = props;

  usePlaybackAudioSync({
    isPlaying,
    isCountingIn: countdown !== null,
    tempo,
    externalMetronome: Boolean(onOpenMixer),
  });

  useEffect(() => {
    if (isPlaying) setShowTempoPopup(false);
  }, [isPlaying]);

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
            const seed = await res.json();
            const songs = Array.isArray(seed)
              ? seed
              : Array.isArray(seed?.songs)
                ? seed.songs
                : [];
            if (active && songs.length > 0) {
              setNavItems(
                // eslint-disable-next-line @typescript-eslint/no-explicit-any
                songs.map((s: any) => ({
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
            const list = await fallbackRes.json();
            if (active && Array.isArray(list)) {
              setNavItems(
                // eslint-disable-next-line @typescript-eslint/no-explicit-any
                list.map((s: any) => ({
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
          const data = await res.json();
          const unit = (data?.Techniques ?? []).find(
            // eslint-disable-next-line @typescript-eslint/no-explicit-any
            (u: any) => String(u.fkid) === String(unitId),
          );
          if (active && unit?.unitlessons) {
            setNavItems(
              // eslint-disable-next-line @typescript-eslint/no-explicit-any
              unit.unitlessons.map((l: any) => ({
                id: String(l.id),
                fkid: String(unit.fkid),
                lessontitle: l.lessontitle,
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
        const data = await res.json();
        const unit = (data?.Lessons ?? []).find(
          // eslint-disable-next-line @typescript-eslint/no-explicit-any
          (u: any) => String(u.fkid) === String(unitId),
        );
        if (active && unit?.unitlessons) {
          setNavItems(
            // eslint-disable-next-line @typescript-eslint/no-explicit-any
            unit.unitlessons.map((l: any) => ({
              id: String(l.id),
              fkid: String(unit.fkid),
              lessontitle: l.lessontitle,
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
  const popupTrophy = computeTrophy(props.score);
  const popupTrophyMeta = trophyBadgeMeta(popupTrophy);

  const cycleMode = () => {
    if (!onPracticeModeChange) return;
    const order: PracticeMode[] = ["learn", "practice", "play"];
    const next = order[(order.indexOf(practiceMode) + 1) % order.length];
    onPracticeModeChange(next);
  };

  return (
    <>
      {/* Top Studio Header Bar */}
      <div
        className="bg-[#FEFEFE] w-full flex flex-col lg:flex-row lg:justify-between lg:items-center gap-2.5 px-3 sm:px-5 md:px-7 py-2.5 border-b border-black/10"
        style={{ boxShadow: "0 1px 0 rgba(10, 10, 11, 0.06)" }}
      >
        {/* Left: Back + Title */}
        <div className="flex items-center gap-2.5 min-w-0 flex-1">
          <button
            type="button"
            onClick={() => router.push(backHref)}
            aria-label={backLabel}
            className="inline-flex items-center gap-1.5 rounded-xl px-2.5 py-1.5 text-xs font-semibold text-[#0A0A0B] hover:bg-black/5 shrink-0 transition-colors"
            style={{
              backgroundColor: "#F4F1E8",
              border: "1px solid rgba(10, 10, 11, 0.12)",
            }}
          >
            <ArrowLeft className="h-3.5 w-3.5" />
            <span className="hidden sm:inline">Back</span>
          </button>

          <span className="text-[#0A0A0B] font-semibold text-sm sm:text-base md:text-xl font-inter truncate min-w-0">
            {courseTitle}
          </span>
        </div>

        {/* Right: Score Stats + Video / Keys / Mixer Quick Toggles */}
        <div className="flex items-center justify-between lg:justify-end gap-3 overflow-x-auto">
          <div className="flex items-center gap-x-3 sm:gap-x-5 min-w-max">
            {activeTrophy !== "none" && (
              <span
                className="inline-flex items-center gap-1 rounded-full px-2.5 py-1 text-[11px] font-semibold"
                style={{
                  backgroundColor: trophyMeta.bg,
                  color: trophyMeta.fg,
                  border: `1px solid ${trophyMeta.border}`,
                }}
              >
                <Award className="h-3.5 w-3.5" />
                {trophyMeta.label}
              </span>
            )}
            <div className="flex items-center gap-1.5">
              <Image src="/Frame.svg" width={20} height={16} alt="" className="shrink-0" />
              <span className="font-semibold text-sm md:text-lg primary-color-text font-inter tabular-nums">
                {highScore}%
              </span>
              <span className="font-medium text-black/60 text-[11px] md:text-xs whitespace-nowrap">
                Best
              </span>
            </div>
            <div className="flex items-center gap-1.5">
              <Image
                src="/SVGRepo_iconCarrier (1).svg"
                width={18}
                height={16}
                alt=""
                className="shrink-0"
              />
              <span className="font-semibold text-sm md:text-lg primary-color-text font-inter tabular-nums">
                {lastScore != null ? `${lastScore}%` : "—"}
              </span>
              <span className="font-medium text-black/60 text-[11px] md:text-xs whitespace-nowrap">
                Last
              </span>
            </div>
            <div className="flex items-center gap-1.5">
              <Image
                src="/autoplay (1).svg"
                width={20}
                height={16}
                alt=""
                className="shrink-0"
              />
              <span className="font-semibold text-sm md:text-lg primary-color-text font-inter tabular-nums">
                {playCount}
              </span>
              <span className="font-medium text-black/60 text-[11px] md:text-xs whitespace-nowrap">
                Plays
              </span>
            </div>
          </div>

          {/* Quick studio panel toggles */}
          {(onToggleVideo || onToggleVirtualKeys || onOpenMixer) && (
            <div className="flex items-center gap-1.5 shrink-0">
              {onToggleVideo && (
                <button
                  type="button"
                  onClick={onToggleVideo}
                  aria-pressed={videoOpen}
                  className="inline-flex items-center gap-1.5 rounded-xl px-2.5 py-1.5 text-xs font-semibold transition-all"
                  style={{
                    backgroundColor: videoOpen ? "#0A0A0B" : "#F4F1E8",
                    color: videoOpen ? "#D4AF37" : "#0A0A0B",
                    border: videoOpen
                      ? "1px solid #D4AF37"
                      : "1px solid rgba(10,10,11,0.14)",
                  }}
                >
                  <Video className="h-3.5 w-3.5" />
                  <span className="hidden sm:inline">Video</span>
                </button>
              )}
              {onToggleVirtualKeys && (
                <button
                  type="button"
                  onClick={onToggleVirtualKeys}
                  aria-pressed={virtualKeysOpen}
                  className="inline-flex items-center gap-1.5 rounded-xl px-2.5 py-1.5 text-xs font-semibold transition-all"
                  style={{
                    backgroundColor: virtualKeysOpen ? "#0A0A0B" : "#F4F1E8",
                    color: virtualKeysOpen ? "#D4AF37" : "#0A0A0B",
                    border: virtualKeysOpen
                      ? "1px solid #D4AF37"
                      : "1px solid rgba(10,10,11,0.14)",
                  }}
                >
                  <Keyboard className="h-3.5 w-3.5" />
                  <span className="hidden sm:inline">Keys</span>
                </button>
              )}
              {onOpenMixer && (
                <button
                  type="button"
                  onClick={onOpenMixer}
                  className="inline-flex items-center gap-1.5 rounded-xl px-2.5 py-1.5 text-xs font-semibold transition-all"
                  style={{
                    backgroundColor: "#0A0A0B",
                    color: "#F8F6F1",
                    border: "1px solid rgba(212,175,55,0.4)",
                  }}
                >
                  <Sliders className="h-3.5 w-3.5 text-[#D4AF37]" />
                  <span className="hidden sm:inline">Mixer</span>
                </button>
              )}
            </div>
          )}
        </div>
      </div>

      {/* Main Workspace Stage */}
      <section
        className="w-full flex-1 box-border"
        style={{
          background: "#F8F6F1",
          paddingBottom: "calc(5.25rem + env(safe-area-inset-bottom, 0px) + 24px)",
        }}
      >
        <div
          className={`w-full mx-auto box-border px-3 sm:px-5 md:px-8 py-3 sm:py-4 space-y-3 ${
            isFullscreen ? "max-w-full" : "max-w-[1800px]"
          }`}
        >
          {/* Practice / Slice Bar */}
          {topOverlaySlot}

          {/* Progress bar */}
          <div className="flex items-center gap-3">
            <div
              className="progress-bar flex-1"
              onClick={(e) => onProgressClick(e, osmdRef, setPlayIndex)}
              title="Click to seek inside the active section"
            >
              <div
                className="progress-fill transition-[width] duration-75"
                style={{ width: `${Math.max(0, Math.min(100, progressPercent))}%` }}
              />
            </div>
            <span className="text-[11px] font-mono text-black/60 tabular-nums shrink-0">
              {Math.max(0, Math.min(100, progressPercent))}%
            </span>
          </div>

          {/* Wait Mode Live Prompt */}
          {waitingPrompt && (
            <div
              className="inline-flex items-center rounded-xl px-4 py-2 text-xs font-semibold shadow-sm"
              style={{
                backgroundColor: "#141418",
                color: "#E9D282",
                border: "1px solid rgba(212, 175, 55, 0.45)",
              }}
            >
              {waitingPrompt}
            </div>
          )}

          {/* Sheet Music + Side Video Session */}
          <div className="flex flex-col lg:flex-row items-start gap-4">
            <div className="w-full flex-1 min-w-0 space-y-3">
              <div
                className="mx-auto box-border w-full rounded-2xl shadow-sm"
                style={{
                  background: "#FFFFFF",
                  border: "1px solid rgba(10, 10, 11, 0.12)",
                  overflowX: "auto",
                  overflowY: "visible",
                }}
              >
                {loadingSheet && (
                  <div className="p-10 text-center space-y-2">
                    <div className="inline-block h-6 w-6 animate-spin rounded-full border-2 border-[#D4AF37] border-t-transparent" />
                    <p className="text-sm text-black/60">
                      Loading sheet music…
                    </p>
                  </div>
                )}

                {sheetError && !loadingSheet && (
                  <div className="p-8 text-center space-y-3">
                    <p className="text-sm font-medium text-red-600">{sheetError}</p>
                    {onRetryLoad && (
                      <button
                        type="button"
                        onClick={onRetryLoad}
                        className="inline-flex items-center gap-1.5 rounded-full px-4 py-2 text-xs font-semibold"
                        style={{
                          backgroundColor: "#D4AF37",
                          color: "#0A0A0B",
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
                    padding: "16px",
                    background: "#FFFFFF",
                    display: loadingSheet || sheetError ? "none" : "block",
                  }}
                />
              </div>

              {/* Virtual Piano Keyboard docked cleanly above the fixed bottom transport bar */}
              {bottomKeyboardSlot && (
                <div className="sticky bottom-[88px] z-20 pb-2">
                  {bottomKeyboardSlot}
                </div>
              )}
            </div>

            {/* Side-by-side Video Session Panel */}
            {sidePanelSlot}
          </div>
        </div>
      </section>

      {openDialogue && (
        <OptionPopup
          openDialogue={openDialogue}
          setOpenDialogue={setOpenDialogue}
        />
      )}

      {/* Fixed Bottom Transport Bar */}
      <div className="fixed bottom-0 left-0 right-0 z-50 bg-[#0A0A0B] border-t border-white/10 px-3 md:px-6 grid grid-cols-[1fr_auto_1fr] items-center gap-2 h-[calc(5rem+env(safe-area-inset-bottom,0px))] pb-[env(safe-area-inset-bottom,0px)]">
        {/* Left — Tempo (interactive even while playing!) */}
        <div className="flex items-center min-w-0">
          {onTempoChange && (
            <>
              <div ref={tempoWrapRef} className="relative md:hidden">
                {showTempoPopup && (
                  <div
                    className="absolute bottom-full left-0 mb-3 rounded-xl bg-[#0A0A0B] border border-white/15 shadow-lg p-3"
                    style={{ width: "min(14rem, calc(100vw - 1.5rem))" }}
                  >
                    <div className="flex items-baseline justify-between mb-1">
                      <span className="text-white/60 text-xs font-medium">
                        Tempo
                      </span>
                      <span className="text-white text-sm font-semibold tabular-nums">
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
                      className="w-full h-8 cursor-pointer accent-[#D4AF37]"
                    />
                    <div className="flex justify-between text-[10px] text-white/50 tabular-nums">
                      <span>40</span>
                      <span>220</span>
                    </div>
                    <div className="absolute -bottom-1.5 left-6 h-3 w-3 rotate-45 bg-[#0A0A0B] border-r border-b border-white/15" />
                  </div>
                )}

                <button
                  type="button"
                  onClick={() => setShowTempoPopup((v) => !v)}
                  aria-haspopup="true"
                  aria-expanded={showTempoPopup}
                  aria-label={`Tempo ${tempo} BPM, tap to adjust`}
                  className="h-10 rounded-lg px-2.5 text-[#0A0A0B] tabular-nums leading-tight text-center"
                  style={{ backgroundColor: "#FFFFFF" }}
                >
                  <span className="block text-sm font-semibold">{tempo}</span>
                  <span className="block text-[10px] font-medium">BPM</span>
                </button>
              </div>

              <div className="hidden md:flex items-center gap-1.5">
                <button
                  type="button"
                  className="h-9 w-9 shrink-0 rounded-lg text-white text-lg font-medium hover:bg-white/10"
                  style={{
                    backgroundColor: "rgba(255,255,255,0.06)",
                    border: "1px solid rgba(255,255,255,0.25)",
                  }}
                  onClick={() => onTempoChange(Math.max(40, tempo - 5))}
                  aria-label="Decrease tempo"
                >
                  −
                </button>
                <div className="rounded-lg bg-white px-2.5 py-2 text-sm font-semibold text-[#0A0A0B] tabular-nums min-w-[4.75rem] text-center">
                  {tempo} BPM
                </div>
                <button
                  type="button"
                  className="h-9 w-9 shrink-0 rounded-lg text-white text-lg font-medium hover:bg-white/10"
                  style={{
                    backgroundColor: "rgba(255,255,255,0.06)",
                    border: "1px solid rgba(255,255,255,0.25)",
                  }}
                  onClick={() => onTempoChange(Math.min(220, tempo + 5))}
                  aria-label="Increase tempo"
                >
                  +
                </button>
              </div>
            </>
          )}
        </div>

        {/* Center — Prev / Play-Pause / Next */}
        <div className="flex justify-center items-center gap-1 sm:gap-3 md:gap-5">
          <button
            type="button"
            className="bg-transparent p-2 border-0 outline-none appearance-none disabled:opacity-40 disabled:cursor-not-allowed"
            onClick={() =>
              hasPrevious && !isPlaying && goToLesson(navItems[currentIndex - 1])
            }
            disabled={!hasPrevious || isPlaying}
            aria-label="Previous lesson"
          >
            <Image
              src="/skip_previous_filled.svg"
              alt=""
              width={32}
              height={32}
              className="h-7 w-7 md:h-8 md:w-8"
            />
          </button>

          {isPlaying ? (
            <button
              type="button"
              className="flex h-14 w-14 shrink-0 items-center justify-center rounded-full cursor-pointer shadow-md"
              style={{
                backgroundColor: "#D4AF37",
                border: "2px solid #F7E5A3",
              }}
              onClick={() => {
                if (onPause) {
                  onPause();
                } else {
                  pauseCursor(osmdRef, setCountdown, setIsPlaying, playModeRef);
                }
              }}
              aria-label="Pause"
            >
              <FontAwesomeIcon icon={faPause} size="lg" color="#0A0A0B" />
            </button>
          ) : (
            <button
              type="button"
              className="flex h-14 w-14 shrink-0 items-center justify-center rounded-full cursor-pointer shadow-md"
              style={{
                backgroundColor: "#FFFFFF",
                border: "2px solid #D4AF37",
              }}
              onClick={() => onPlay()}
              aria-label="Play"
            >
              <FontAwesomeIcon icon={faPlay} size="lg" color="#0A0A0B" />
            </button>
          )}

          <button
            type="button"
            className="bg-transparent p-2 border-0 outline-none appearance-none disabled:opacity-40 disabled:cursor-not-allowed"
            disabled={!hasNext || isPlaying}
            onClick={() =>
              hasNext && !isPlaying && goToLesson(navItems[currentIndex + 1])
            }
            aria-label="Next lesson"
          >
            <Image
              src="/skip_next_filled.png"
              width={32}
              height={32}
              alt=""
              className="h-7 w-7 md:h-8 md:w-8"
            />
          </button>

          {onRestart && isPlaying && (
            <button
              type="button"
              onClick={onRestart}
              aria-label="Restart from section start"
              className="hidden sm:flex h-9 w-9 items-center justify-center rounded-full text-white/80 hover:text-white"
              style={{
                backgroundColor: "rgba(255,255,255,0.08)",
                border: "1px solid rgba(255,255,255,0.18)",
              }}
            >
              <RotateCcw className="h-4 w-4" />
            </button>
          )}
        </div>

        {/* Right — Active Mode Pill + Mixer/Settings */}
        <div className="flex justify-end items-center gap-1.5 md:gap-2">
          <button
            type="button"
            onClick={cycleMode}
            className="h-9 px-3 rounded-2xl flex items-center justify-center gap-1.5 text-xs sm:text-sm font-semibold shrink-0"
            style={{
              backgroundColor: "#D4AF37",
              color: "#0A0A0B",
              border: "1px solid #b8922c",
            }}
          >
            <Image src="/icon.svg" width={14} height={10} alt="" />
            <span className="capitalize">{practiceMode}</span>
          </button>

          <button
            type="button"
            className="p-1.5 md:p-2 rounded-lg hover:bg-white/10 shrink-0"
            onClick={() =>
              onOpenMixer ? onOpenMixer() : setOpenDialogue(!openDialogue)
            }
            aria-label="Audio Mixer and Settings"
          >
            <Image
              src="/settings.svg"
              width={34}
              height={34}
              alt=""
              className="h-8 w-8 cursor-pointer"
            />
          </button>
        </div>
      </div>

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
              background: "rgba(15, 15, 18, 0.92)",
              border: "3px solid #D4AF37",
              boxShadow: "0 0 40px rgba(212, 175, 55, 0.38)",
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
                color: "#D4AF37",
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
              background: "#121216",
              color: "#F8F6F1",
              borderRadius: "20px",
              padding: "24px 22px",
              width: "100%",
              maxWidth: "440px",
              border: "1px solid rgba(212, 175, 55, 0.35)",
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
                      ? "rgba(212, 175, 55, 0.16)"
                      : "rgba(255, 255, 255, 0.08)",
                  border:
                    popupTrophy !== "none"
                      ? "1.5px solid #D4AF37"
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
                        ? "#D4AF37"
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
              <p style={{ fontSize: 13, color: "#D4AF37", fontWeight: 600 }}>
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
                { label: "Score", value: `${props.score}%` },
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
                  {props.correctStepsRef.current}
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
                  {props.incorrectNotesRef.current}
                </p>
              </div>
            </div>

            {/* Actions */}
            <div
              style={{
                display: "grid",
                gridTemplateColumns:
                  hasNext && props.score >= 80 ? "1fr 1fr 1fr" : "1fr 1fr",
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
                  props.setShowScorePopup(false);
                  props.setScore(null);
                  props.onPlay();
                }}
              >
                Retry
              </button>

              {hasNext && props.score >= 80 && (
                <button
                  type="button"
                  style={{
                    padding: 12,
                    borderRadius: 10,
                    border: "none",
                    background: "#D4AF37",
                    color: "#0A0A0B",
                    fontSize: 13,
                    fontWeight: 700,
                    cursor: "pointer",
                  }}
                  onClick={() => {
                    props.setShowScorePopup(false);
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
                  border: "1px solid rgba(212,175,55,0.4)",
                  background:
                    hasNext && props.score >= 80
                      ? "rgba(212,175,55,0.12)"
                      : "#D4AF37",
                  color:
                    hasNext && props.score >= 80 ? "#F5E29C" : "#0A0A0B",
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
