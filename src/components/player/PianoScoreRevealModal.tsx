"use client";

import React, { useEffect, useRef, useState } from "react";
import {
  ArrowRight,
  Award,
  CheckCircle2,
  Music2,
  RotateCcw,
  Sparkles,
  Trophy,
  Video,
  X,
  XCircle,
} from "lucide-react";
import { syncedAccompanimentEngine } from "@/lib/audio/syncedAccompanimentEngine";
import { computeTrophy, type TrophyTier } from "@/types/keynata";

export interface PianoScoreRevealModalProps {
  isOpen: boolean;
  courseTitle: string;
  score: number;
  highScore: number;
  lastScore: number | null;
  correctCount: number;
  mistakeCount: number;
  hasNextLesson: boolean;
  onRetry: () => void;
  onNextLesson?: () => void;
  onWatchVideo?: () => void;
  onDone: () => void;
}

const LOADER_WHITE_KEYS = 14; // 2 clean octaves of ivory keys
const LOADER_BLACK_POSITIONS = [0, 1, 3, 4, 5, 7, 8, 10, 11, 12]; // 2-3-2-3 octave pattern

const LOADING_MESSAGES = [
  "Analyzing rhythm & timing…",
  "Highlighting green & red notes on your score…",
  "Calculating your Keynata trophy…",
];

function getTrophyCopy(tier: TrophyTier, score: number) {
  if (score >= 100) {
    return {
      title: "Perfect 100% Performance!",
      subtitle: "Gold Trophy Earned — every single note locked in!",
      accent: "#B8861B",
      ring: "#D9A741",
      bg: "#FBF3E0",
      border: "#E8C978",
    };
  }
  if (tier === "gold") {
    return {
      title: "Gold Trophy Earned!",
      subtitle: "Concert-level control & timing — ready for the next lesson!",
      accent: "#B8861B",
      ring: "#D9A741",
      bg: "#FBF3E0",
      border: "#E8C978",
    };
  }
  if (tier === "silver") {
    return {
      title: "Silver Trophy Earned!",
      subtitle: "So close to Gold — reach 96% to upgrade your trophy.",
      accent: "#475569",
      ring: "#64748B",
      bg: "#F1F5F9",
      border: "#CBD5E1",
    };
  }
  if (tier === "bronze") {
    return {
      title: "Bronze Trophy Earned!",
      subtitle: "Lesson passed! Check any red notes below and aim for 90% Silver.",
      accent: "#B45309",
      ring: "#D97706",
      bg: "#FEF3C7",
      border: "#F59E0B",
    };
  }
  return {
    title: "Nice Warm-Up — Keep Going!",
    subtitle: "Inspect the green & red notes on your sheet below, then try again for 80%+ Bronze.",
    accent: "#4B5563",
    ring: "#9CA3AF",
    bg: "#F3F4F6",
    border: "#D1D5DB",
  };
}

/**
 * Creative Inline Piano-Marvel-Style Score & Trophy Showcase Banner.
 *
 * Renders seamlessly inline right above the annotated green/red sheet music (no blocking modal
 * prompt!) after fullscreen automatically exits at the end of a piece:
 *   Stage 1 (~1.05s): Animated ebony & gold Piano-Key Glissando tally strip.
 *   Stage 2: Rising circular score ring, animated Trophy Crest, 14-key accuracy visualizer,
 *            Bronze/Silver/Gold milestone track, and instant Replay / Next Lesson controls.
 */
export function PianoScoreRevealModal({
  isOpen,
  courseTitle,
  score,
  highScore,
  lastScore,
  correctCount,
  mistakeCount,
  hasNextLesson,
  onRetry,
  onNextLesson,
  onWatchVideo,
  onDone,
}: PianoScoreRevealModalProps) {
  const [phase, setPhase] = useState<"evaluating" | "revealed">("evaluating");
  const [activeWaveKey, setActiveWaveKey] = useState(0);
  const [loaderMsgIdx, setLoaderMsgIdx] = useState(0);
  const [loaderProgress, setLoaderProgress] = useState(0);
  const [displayScore, setDisplayScore] = useState(0);
  const chimePlayedRef = useRef(false);
  const chimeTimersRef = useRef<ReturnType<typeof setTimeout>[]>([]);

  const clampedScore = Math.max(0, Math.min(100, Math.round(score)));
  const tier = computeTrophy(clampedScore);
  const trophyCopy = getTrophyCopy(tier, clampedScore);
  const isNewBest = clampedScore > 0 && clampedScore >= highScore;

  // Stage 1: Sleek inline piano-key glissando (~1.05s) -> Stage 2: animated trophy & score reveal
  useEffect(() => {
    if (!isOpen) {
      setPhase("evaluating");
      setActiveWaveKey(0);
      setLoaderMsgIdx(0);
      setLoaderProgress(0);
      setDisplayScore(0);
      chimePlayedRef.current = false;
      return;
    }

    setPhase("evaluating");
    setDisplayScore(0);
    setLoaderProgress(8);
    chimePlayedRef.current = false;

    const startWall = performance.now();
    const EVAL_DURATION_MS = 1050;

    const waveTimer = setInterval(() => {
      setActiveWaveKey((k) => (k + 1) % LOADER_WHITE_KEYS);
      const elapsed = performance.now() - startWall;
      const pct = Math.min(100, Math.round((elapsed / EVAL_DURATION_MS) * 100));
      setLoaderProgress(pct);
      setLoaderMsgIdx(
        Math.min(
          LOADING_MESSAGES.length - 1,
          Math.floor((elapsed / EVAL_DURATION_MS) * LOADING_MESSAGES.length),
        ),
      );
    }, 75);

    const revealTimer = setTimeout(() => {
      clearInterval(waveTimer);
      setLoaderProgress(100);
      setPhase("revealed");
    }, EVAL_DURATION_MS);

    return () => {
      clearInterval(waveTimer);
      clearTimeout(revealTimer);
    };
  }, [isOpen, clampedScore]);

  // Stage 2: Smooth score count-up + warm celebratory piano arpeggio chime
  useEffect(() => {
    const clearChimes = () => {
      for (const t of chimeTimersRef.current) clearTimeout(t);
      chimeTimersRef.current = [];
    };

    if (!isOpen || phase !== "revealed") {
      clearChimes();
      return;
    }

    if (!chimePlayedRef.current) {
      chimePlayedRef.current = true;
      clearChimes();
      const arpeggio =
        clampedScore >= 96
          ? [60, 64, 67, 72, 76]
          : clampedScore >= 80
            ? [60, 64, 67, 72]
            : [60, 64, 67];
      arpeggio.forEach((midi, idx) => {
        const t = setTimeout(() => {
          void syncedAccompanimentEngine.playUserNote(midi, 0.34);
        }, idx * 80);
        chimeTimersRef.current.push(t);
      });
    }

    const animStart = performance.now();
    const COUNT_MS = 620;
    let rafId = 0;

    const tick = (now: number) => {
      const t = Math.min(1, (now - animStart) / COUNT_MS);
      const eased = 1 - Math.pow(1 - t, 3);
      setDisplayScore(Math.round(eased * clampedScore));
      if (t < 1) {
        rafId = requestAnimationFrame(tick);
      }
    };
    rafId = requestAnimationFrame(tick);
    return () => {
      cancelAnimationFrame(rafId);
      clearChimes();
    };
  }, [isOpen, phase, clampedScore]);

  if (!isOpen) return null;

  // Compact circular SVG score gauge geometry
  const radius = 38;
  const circumference = 2 * Math.PI * radius;
  const strokeDashoffset =
    circumference - (circumference * displayScore) / 100;

  // Key visualizer breakdown across 14 miniature piano keys
  const greenKeys = Math.round((displayScore / 100) * LOADER_WHITE_KEYS);
  const redKeys =
    mistakeCount > 0 && greenKeys < LOADER_WHITE_KEYS
      ? Math.min(LOADER_WHITE_KEYS - greenKeys, Math.max(1, Math.min(3, mistakeCount)))
      : 0;

  return (
    <section
      aria-label="Performance Score Summary"
      className="w-full rounded-2xl overflow-hidden border border-[#E6DEC9] shadow-[0_10px_30px_rgba(217,167,65,0.14)] bg-gradient-to-br from-[#FFFDF9] via-[#FAF6EC] to-[#F6EFE0]"
    >
      {/* Top Signature Ebony & Ivory Animated Key Ribbon */}
      <div className="relative h-6 w-full bg-white border-b border-[#EAE3D2] overflow-hidden select-none">
        <div className="flex h-full w-full">
          {Array.from({ length: LOADER_WHITE_KEYS }).map((_, idx) => {
            let fill = "#FFFFFF";
            if (phase === "evaluating") {
              if (idx === activeWaveKey) fill = "#D9A741";
              else if (
                idx ===
                (activeWaveKey + LOADER_WHITE_KEYS - 1) % LOADER_WHITE_KEYS
              ) {
                fill = "#F3DC9E";
              }
            } else if (idx < greenKeys) {
              fill = clampedScore >= 96 ? "#F3D37A" : "#A7F3D0";
            } else if (idx < greenKeys + redKeys) {
              fill = "#FECACA";
            }
            return (
              <div
                key={idx}
                className="flex-1 h-full border-r border-[#EAE5DC] last:border-r-0 transition-colors duration-150"
                style={{ backgroundColor: fill }}
              />
            );
          })}
        </div>
        {LOADER_BLACK_POSITIONS.map((whiteIdx) => (
          <div
            key={whiteIdx}
            className="absolute top-0 h-[56%] rounded-b-[2px] bg-[#17171A]"
            style={{
              left: `${((whiteIdx + 0.68) / LOADER_WHITE_KEYS) * 100}%`,
              width: `${(0.58 / LOADER_WHITE_KEYS) * 100}%`,
            }}
          />
        ))}
      </div>

      {phase === "evaluating" ? (
        /* STAGE 1: Sleek Inline Piano-Key Tally Wave (Non-blocking!) */
        <div className="px-5 py-4 flex flex-col sm:flex-row items-center justify-between gap-4">
          <div className="flex items-center gap-3.5">
            <span className="flex h-11 w-11 shrink-0 items-center justify-center rounded-xl bg-[#17171A] text-[#D9A741] shadow-sm">
              <Music2 className="w-5 h-5 animate-bounce" />
            </span>
            <div>
              <p className="text-[11px] font-bold uppercase tracking-[0.12em] text-[#A67A28]">
                Scoring Performance · {courseTitle}
              </p>
              <p className="text-sm font-semibold text-[#17171A]">
                {LOADING_MESSAGES[loaderMsgIdx]}
              </p>
            </div>
          </div>

          <div className="w-full sm:w-64 flex items-center gap-3">
            <div className="h-2.5 flex-1 rounded-full bg-[#EAE3D2] overflow-hidden">
              <div
                className="h-full rounded-full transition-[width] duration-75"
                style={{
                  width: `${loaderProgress}%`,
                  background: "linear-gradient(90deg, #C89426, #E5BC5B)",
                }}
              />
            </div>
            <span className="text-xs font-bold tabular-nums text-[#8E6F18] w-9 text-right">
              {loaderProgress}%
            </span>
          </div>
        </div>
      ) : (
        /* STAGE 2: Creative Inline Piano-Marvel Trophy & Sheet-Feedback Stage */
        <div className="relative px-5 py-4 sm:px-6 sm:py-5">
          <button
            type="button"
            onClick={onDone}
            aria-label="Hide score banner"
            className="absolute top-3 right-3 rounded-lg p-1.5 text-[#8E8980] hover:text-[#17171A] hover:bg-white/80 transition-colors"
            style={{ backgroundColor: "transparent", border: "none" }}
          >
            <X className="w-4 h-4" />
          </button>

          <div className="flex flex-col lg:flex-row lg:items-center justify-between gap-5 pr-6">
            {/* Left: Rising Circular Score Gauge + Trophy Crest */}
            <div className="flex items-center gap-4">
              <div className="relative flex items-center justify-center shrink-0">
                <svg
                  width="92"
                  height="92"
                  viewBox="0 0 92 92"
                  className="-rotate-90"
                >
                  <circle
                    cx="46"
                    cy="46"
                    r={radius}
                    fill="#FFFFFF"
                    stroke="#ECE6D8"
                    strokeWidth="7"
                  />
                  <circle
                    cx="46"
                    cy="46"
                    r={radius}
                    fill="none"
                    stroke={trophyCopy.ring}
                    strokeWidth="7"
                    strokeLinecap="round"
                    strokeDasharray={circumference}
                    strokeDashoffset={strokeDashoffset}
                    style={{ transition: "stroke-dashoffset 75ms linear" }}
                  />
                </svg>
                <div className="absolute inset-0 flex flex-col items-center justify-center">
                  <span className="text-[22px] font-extrabold text-[#17171A] tabular-nums leading-none">
                    {displayScore}%
                  </span>
                  <span className="mt-0.5 inline-flex items-center gap-0.5 text-[9px] font-bold uppercase tracking-wider text-[#A67A28]">
                    {tier !== "none" ? (
                      <>
                        <Trophy className="w-2.5 h-2.5" />
                        {tier}
                      </>
                    ) : (
                      "Score"
                    )}
                  </span>
                </div>
              </div>

              <div className="space-y-1 min-w-0">
                <div className="flex flex-wrap items-center gap-1.5">
                  <span
                    className="inline-flex items-center gap-1 rounded-full px-2.5 py-0.5 text-[11px] font-bold"
                    style={{
                      backgroundColor: trophyCopy.bg,
                      color: trophyCopy.accent,
                      border: `1px solid ${trophyCopy.border}`,
                    }}
                  >
                    {tier !== "none" ? (
                      <Award className="w-3 h-3" />
                    ) : (
                      <Sparkles className="w-3 h-3" />
                    )}
                    {trophyCopy.title}
                  </span>
                  {isNewBest && (
                    <span className="rounded-full bg-[#D9A741] px-2 py-0.5 text-[10px] font-bold text-white">
                      New Best
                    </span>
                  )}
                </div>
                <p className="text-xs text-[#5E5B55] leading-snug">
                  {trophyCopy.subtitle}
                </p>
                <div className="flex flex-wrap items-center gap-2 pt-0.5 text-[11px] font-semibold">
                  <span className="inline-flex items-center gap-1 rounded-md bg-[#ECFDF5] border border-[#BBF7D0] px-2 py-0.5 text-[#15803D] tabular-nums">
                    <CheckCircle2 className="w-3 h-3" />
                    {correctCount} Hit
                  </span>
                  <span className="inline-flex items-center gap-1 rounded-md bg-[#FEF2F2] border border-[#FECACA] px-2 py-0.5 text-[#B91C1C] tabular-nums">
                    <XCircle className="w-3 h-3" />
                    {mistakeCount} Missed
                  </span>
                  <span className="rounded-md bg-white border border-[#EAE3D2] px-2 py-0.5 text-[#4B5563] tabular-nums">
                    Best {highScore}%{lastScore !== null ? ` · Last ${lastScore}%` : ""}
                  </span>
                </div>
              </div>
            </div>

            {/* Center: Piano Marvel Bronze / Silver / Gold Trophy Milestone Track */}
            <div className="flex-1 max-w-[300px] space-y-1.5">
              <div className="relative h-2.5 w-full rounded-full bg-[#EBE4D4] overflow-hidden">
                <div
                  className="h-full rounded-full transition-[width] duration-300"
                  style={{
                    width: `${displayScore}%`,
                    background:
                      clampedScore >= 80
                        ? "linear-gradient(90deg, #C89426, #E5BC5B)"
                        : "#9CA3AF",
                  }}
                />
                {[80, 90, 96].map((mark) => (
                  <span
                    key={mark}
                    className="absolute top-0 bottom-0 w-[2px] bg-white/95"
                    style={{ left: `${mark}%` }}
                  />
                ))}
              </div>
              <div className="flex items-center justify-between text-[10px] font-semibold text-[#8E8980] tabular-nums">
                <span>0%</span>
                <span className={clampedScore >= 80 ? "text-[#B45309]" : ""}>
                  80% Bronze
                </span>
                <span className={clampedScore >= 90 ? "text-[#475569]" : ""}>
                  90% Silver
                </span>
                <span className={clampedScore >= 96 ? "text-[#B8861B]" : ""}>
                  96% Gold
                </span>
              </div>
              <p className="text-[11px] text-[#7A756D]">
                Green &amp; red note feedback is marked right on your score below.
              </p>
            </div>

            {/* Right: Instant Action Controls */}
            <div className="flex flex-wrap items-center gap-2 shrink-0">
              <button
                type="button"
                onClick={onRetry}
                className="inline-flex items-center gap-1.5 rounded-xl px-4 py-2.5 text-xs font-bold transition-colors hover:bg-[#F3ECE0]"
                style={{
                  backgroundColor: "#FFFFFF",
                  color: "#17171A",
                  border: "1px solid #E2D9C6",
                }}
              >
                <RotateCcw className="w-3.5 h-3.5" />
                Play Again
              </button>

              {clampedScore < 80 && onWatchVideo && (
                <button
                  type="button"
                  onClick={onWatchVideo}
                  className="inline-flex items-center gap-1.5 rounded-xl px-4 py-2.5 text-xs font-bold transition-all hover:brightness-95"
                  style={{
                    backgroundColor: "#FBF3E0",
                    color: "#9A6F1E",
                    border: "1px solid #EED79C",
                  }}
                >
                  <Video className="w-3.5 h-3.5" />
                  Coach Maya
                </button>
              )}

              {hasNextLesson && clampedScore >= 80 && onNextLesson && (
                <button
                  type="button"
                  onClick={onNextLesson}
                  className="inline-flex items-center gap-1.5 rounded-xl px-5 py-2.5 text-xs font-bold shadow-sm transition-all hover:brightness-95"
                  style={{
                    backgroundColor: "#D9A741",
                    color: "#FFFFFF",
                    border: "none",
                  }}
                >
                  Next Lesson
                  <ArrowRight className="w-3.5 h-3.5" />
                </button>
              )}
            </div>
          </div>
        </div>
      )}
    </section>
  );
}

export const PianoScoreRevealBanner = PianoScoreRevealModal;
