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
  "Listening back to your rhythm & pitch…",
  "Scoring note accuracy across every measure…",
  "Tallying your Keynata trophy…",
];

function getTrophyCopy(tier: TrophyTier, score: number) {
  if (score >= 100) {
    return {
      title: "Perfect Performance!",
      subtitle: "Gold Trophy Earned · 100% Mastery",
      accent: "#D9A741",
      bg: "#FBF3E0",
      border: "#E8C978",
    };
  }
  if (tier === "gold") {
    return {
      title: "Gold Trophy Earned!",
      subtitle: "Outstanding control and musical timing",
      accent: "#C89426",
      bg: "#FBF3E0",
      border: "#E8C978",
    };
  }
  if (tier === "silver") {
    return {
      title: "Silver Trophy Earned!",
      subtitle: "Almost at Gold — reach 96% to upgrade",
      accent: "#475569",
      bg: "#F1F5F9",
      border: "#CBD5E1",
    };
  }
  if (tier === "bronze") {
    return {
      title: "Bronze Trophy Earned!",
      subtitle: "Lesson passed — aim for 90% for Silver",
      accent: "#B45309",
      bg: "#FEF3C7",
      border: "#F59E0B",
    };
  }
  return {
    title: "Keep Practicing!",
    subtitle: "Reach 80% or higher to earn your Bronze Trophy",
    accent: "#6B7280",
    bg: "#F3F4F6",
    border: "#D1D5DB",
  };
}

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

  const clampedScore = Math.max(0, Math.min(100, Math.round(score)));
  const tier = computeTrophy(clampedScore);
  const trophyCopy = getTrophyCopy(tier, clampedScore);
  const isNewBest = clampedScore > 0 && clampedScore >= highScore;

  // Stage 1: Piano Marvel-inspired piano-key calculating wave (~1.25s) -> Stage 2: animated score reveal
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
    setLoaderProgress(6);
    chimePlayedRef.current = false;

    const startWall = performance.now();
    const EVAL_DURATION_MS = 1250;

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
    }, 85);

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

  // Stage 2: Smooth score count-up + warm celebratory piano arpeggio chime on pass (>=80%)
  useEffect(() => {
    if (!isOpen || phase !== "revealed") return;

    if (!chimePlayedRef.current) {
      chimePlayedRef.current = true;
      const arpeggio =
        clampedScore >= 96
          ? [60, 64, 67, 72, 76]
          : clampedScore >= 80
            ? [60, 64, 67, 72]
            : [60, 64, 67];
      arpeggio.forEach((midi, idx) => {
        setTimeout(() => {
          void syncedAccompanimentEngine.playUserNote(midi, 0.36);
        }, idx * 85);
      });
    }

    const animStart = performance.now();
    const COUNT_MS = 650;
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
    return () => cancelAnimationFrame(rafId);
  }, [isOpen, phase, clampedScore]);

  if (!isOpen) return null;

  // Circular SVG score gauge geometry
  const radius = 58;
  const circumference = 2 * Math.PI * radius;
  const strokeDashoffset =
    circumference - (circumference * displayScore) / 100;

  return (
    <div
      className="fixed inset-0 z-[99998] flex items-center justify-center p-4"
      style={{
        backgroundColor: "rgba(18, 20, 26, 0.56)",
        backdropFilter: "blur(7px)",
      }}
      role="dialog"
      aria-modal="true"
      aria-label="Lesson Score Summary"
    >
      <div className="w-full max-w-[490px] rounded-3xl bg-[#FAF8F4] border border-[#E8E2D6] shadow-[0_28px_72px_rgba(0,0,0,0.32)] overflow-hidden">
        {/* Signature Keynata Decorative Ebony & Ivory Piano Key Strip */}
        <div className="relative h-9 w-full bg-white border-b border-[#E8E2D6] overflow-hidden select-none">
          <div className="flex h-full w-full">
            {Array.from({ length: LOADER_WHITE_KEYS }).map((_, idx) => {
              const filled =
                phase === "evaluating"
                  ? idx === activeWaveKey ||
                    idx === (activeWaveKey + LOADER_WHITE_KEYS - 1) % LOADER_WHITE_KEYS
                  : idx / LOADER_WHITE_KEYS < displayScore / 100;
              return (
                <div
                  key={idx}
                  className="flex-1 h-full border-r border-[#EAE5DC] last:border-r-0 transition-colors duration-150"
                  style={{
                    backgroundColor: filled ? "#F5E2AC" : "#FFFFFF",
                  }}
                />
              );
            })}
          </div>
          {LOADER_BLACK_POSITIONS.map((whiteIdx) => (
            <div
              key={whiteIdx}
              className="absolute top-0 h-[58%] rounded-b-[3px] bg-[#17171A] shadow-xs"
              style={{
                left: `${((whiteIdx + 0.68) / LOADER_WHITE_KEYS) * 100}%`,
                width: `${(0.62 / LOADER_WHITE_KEYS) * 100}%`,
              }}
            />
          ))}
        </div>

        {/* STAGE 1: Piano-Themed Calculating / Loading Animation */}
        {phase === "evaluating" ? (
          <div className="px-7 py-10 text-center space-y-6">
            <div className="mx-auto flex h-16 w-16 items-center justify-center rounded-2xl bg-[#FBF3E0] border border-[#EED79C] shadow-xs">
              <Music2 className="h-8 w-8 text-[#C89426] animate-bounce" />
            </div>

            <div className="space-y-1.5">
              <p className="text-[11px] font-bold uppercase tracking-[0.12em] text-[#A67A28]">
                Scoring Performance
              </p>
              <h3 className="text-xl font-bold text-[#17171A]">
                {courseTitle}
              </h3>
              <p className="text-xs text-[#6E6E73]">
                {LOADING_MESSAGES[loaderMsgIdx]}
              </p>
            </div>

            {/* Animated Piano-Key Glissando Keyboard Loader */}
            <div className="mx-auto max-w-[340px] rounded-2xl bg-[#15171D] p-2.5 shadow-inner border border-[#2B2F3B]">
              <div className="relative h-16 w-full flex overflow-hidden rounded-lg">
                {Array.from({ length: LOADER_WHITE_KEYS }).map((_, idx) => {
                  const isLead = idx === activeWaveKey;
                  const isTrail =
                    idx ===
                    (activeWaveKey + LOADER_WHITE_KEYS - 1) % LOADER_WHITE_KEYS;
                  return (
                    <div
                      key={idx}
                      className="flex-1 h-full border-r border-black/20 last:border-r-0 rounded-b-sm transition-all duration-100"
                      style={{
                        backgroundColor: isLead
                          ? "#D9A741"
                          : isTrail
                            ? "#F3DA92"
                            : "#FAFAFA",
                        transform: isLead ? "translateY(2px)" : "translateY(0)",
                      }}
                    />
                  );
                })}
                {LOADER_BLACK_POSITIONS.map((whiteIdx) => (
                  <div
                    key={whiteIdx}
                    className="absolute top-0 h-[56%] rounded-b-sm bg-[#12141A]"
                    style={{
                      left: `${((whiteIdx + 0.68) / LOADER_WHITE_KEYS) * 100}%`,
                      width: `${(0.62 / LOADER_WHITE_KEYS) * 100}%`,
                    }}
                  />
                ))}
              </div>
            </div>

            {/* Slim Gold Evaluating Bar */}
            <div className="mx-auto max-w-[280px] space-y-1.5">
              <div className="h-2 w-full rounded-full bg-[#ECE7DC] overflow-hidden">
                <div
                  className="h-full rounded-full transition-[width] duration-100"
                  style={{
                    width: `${loaderProgress}%`,
                    background: "linear-gradient(90deg, #C89426, #E5BC5B)",
                  }}
                />
              </div>
              <p className="text-[11px] font-semibold tabular-nums text-[#8E8980]">
                {loaderProgress}%
              </p>
            </div>
          </div>
        ) : (
          /* STAGE 2: Warm Keynata Score & Trophy Celebration Reveal */
          <div className="relative px-6 py-6 space-y-5">
            <button
              type="button"
              onClick={onDone}
              aria-label="Close score summary"
              className="absolute top-4 right-4 rounded-xl p-1.5 text-[#8E8980] hover:text-[#17171A] hover:bg-[#EFECE6] transition-colors"
              style={{ backgroundColor: "transparent", border: "none" }}
            >
              <X className="w-4 h-4" />
            </button>
            {/* Score Gauge + Trophy Header */}
            <div className="flex flex-col items-center text-center">
              <div className="relative flex items-center justify-center">
                <svg
                  width="144"
                  height="144"
                  viewBox="0 0 144 144"
                  className="-rotate-90"
                >
                  <circle
                    cx="72"
                    cy="72"
                    r={radius}
                    fill="#FFFFFF"
                    stroke="#EFECE6"
                    strokeWidth="10"
                  />
                  <circle
                    cx="72"
                    cy="72"
                    r={radius}
                    fill="none"
                    stroke={
                      clampedScore >= 80
                        ? "#D9A741"
                        : "#9CA3AF"
                    }
                    strokeWidth="10"
                    strokeLinecap="round"
                    strokeDasharray={circumference}
                    strokeDashoffset={strokeDashoffset}
                    style={{ transition: "stroke-dashoffset 80ms linear" }}
                  />
                </svg>

                <div className="absolute inset-0 flex flex-col items-center justify-center">
                  <span className="text-[34px] font-extrabold text-[#17171A] tabular-nums leading-none">
                    {displayScore}%
                  </span>
                  <span className="mt-1 inline-flex items-center gap-1 text-[11px] font-bold uppercase tracking-wider text-[#A67A28]">
                    {tier !== "none" ? (
                      <>
                        <Trophy className="w-3 h-3" />
                        {tier}
                      </>
                    ) : (
                      "Score"
                    )}
                  </span>
                </div>
              </div>

              <div className="mt-3 space-y-1">
                <div className="inline-flex items-center gap-1.5 rounded-full px-3 py-1 text-xs font-bold"
                  style={{
                    backgroundColor: trophyCopy.bg,
                    color: trophyCopy.accent,
                    border: `1px solid ${trophyCopy.border}`,
                  }}
                >
                  {tier !== "none" ? (
                    <Award className="w-3.5 h-3.5" />
                  ) : (
                    <Sparkles className="w-3.5 h-3.5" />
                  )}
                  <span>{trophyCopy.title}</span>
                  {isNewBest && (
                    <span className="ml-1 rounded-full bg-[#D9A741] px-2 py-0.5 text-[10px] text-white">
                      New Best
                    </span>
                  )}
                </div>
                <h3 className="text-lg font-bold text-[#17171A]">
                  {courseTitle}
                </h3>
                <p className="text-xs text-[#6E6E73]">{trophyCopy.subtitle}</p>
              </div>
            </div>

            {/* Piano Marvel-style Trophy Milestone Bar (Bronze 80 / Silver 90 / Gold 96) */}
            <div className="rounded-2xl bg-white border border-[#EFECE6] p-3.5 space-y-2">
              <div className="relative h-2.5 w-full rounded-full bg-[#F1EDE4] overflow-hidden">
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
                {/* Milestone ticks at 80%, 90%, 96% */}
                {[80, 90, 96].map((mark) => (
                  <span
                    key={mark}
                    className="absolute top-0 bottom-0 w-[2px] bg-white/90"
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
                <span className={clampedScore >= 96 ? "text-[#C89426]" : ""}>
                  96% Gold
                </span>
              </div>
            </div>

            {/* Clean Ivory Stats Row */}
            <div className="grid grid-cols-4 gap-2">
              <div className="rounded-xl bg-white border border-[#EFECE6] p-2.5 text-center">
                <p className="text-[10px] font-semibold uppercase tracking-wide text-[#8E8980]">
                  Best
                </p>
                <p className="text-base font-bold text-[#17171A] tabular-nums mt-0.5">
                  {highScore}%
                </p>
              </div>
              <div className="rounded-xl bg-white border border-[#EFECE6] p-2.5 text-center">
                <p className="text-[10px] font-semibold uppercase tracking-wide text-[#8E8980]">
                  Last
                </p>
                <p className="text-base font-bold text-[#17171A] tabular-nums mt-0.5">
                  {lastScore !== null ? `${lastScore}%` : "—"}
                </p>
              </div>
              <div className="rounded-xl bg-[#ECFDF5] border border-[#BBF7D0] p-2.5 text-center">
                <p className="text-[10px] font-semibold uppercase tracking-wide text-[#15803D] inline-flex items-center gap-0.5">
                  <CheckCircle2 className="w-2.5 h-2.5" />
                  Hit
                </p>
                <p className="text-base font-bold text-[#15803D] tabular-nums mt-0.5">
                  {correctCount}
                </p>
              </div>
              <div className="rounded-xl bg-[#FEF2F2] border border-[#FECACA] p-2.5 text-center">
                <p className="text-[10px] font-semibold uppercase tracking-wide text-[#B91C1C] inline-flex items-center gap-0.5">
                  <XCircle className="w-2.5 h-2.5" />
                  Missed
                </p>
                <p className="text-base font-bold text-[#B91C1C] tabular-nums mt-0.5">
                  {mistakeCount}
                </p>
              </div>
            </div>

            {/* Actions */}
            <div className="flex flex-wrap items-center gap-2.5 pt-1">
              <button
                type="button"
                onClick={onRetry}
                className="flex-1 inline-flex items-center justify-center gap-1.5 rounded-xl px-4 py-3 text-xs font-bold transition-colors hover:bg-[#F1EDE4]"
                style={{
                  backgroundColor: "#FFFFFF",
                  color: "#17171A",
                  border: "1px solid #E5DFD3",
                }}
              >
                <RotateCcw className="w-3.5 h-3.5" />
                Try Again
              </button>

              {clampedScore < 80 && onWatchVideo && (
                <button
                  type="button"
                  onClick={onWatchVideo}
                  className="flex-1 inline-flex items-center justify-center gap-1.5 rounded-xl px-4 py-3 text-xs font-bold transition-all hover:brightness-95"
                  style={{
                    backgroundColor: "#FBF3E0",
                    color: "#9A6F1E",
                    border: "1px solid #EED79C",
                  }}
                >
                  <Video className="w-3.5 h-3.5" />
                  Watch Guide
                </button>
              )}

              {hasNextLesson && clampedScore >= 80 && onNextLesson ? (
                <button
                  type="button"
                  onClick={onNextLesson}
                  className="flex-1 inline-flex items-center justify-center gap-1.5 rounded-xl px-4 py-3 text-xs font-bold shadow-sm transition-all hover:brightness-95"
                  style={{
                    backgroundColor: "#D9A741",
                    color: "#FFFFFF",
                    border: "none",
                  }}
                >
                  Next Lesson
                  <ArrowRight className="w-3.5 h-3.5" />
                </button>
              ) : (
                <button
                  type="button"
                  onClick={onDone}
                  className="flex-1 inline-flex items-center justify-center gap-1.5 rounded-xl px-4 py-3 text-xs font-bold shadow-sm transition-all hover:brightness-95"
                  style={{
                    backgroundColor: "#D9A741",
                    color: "#FFFFFF",
                    border: "none",
                  }}
                >
                  Done
                </button>
              )}
            </div>
          </div>
        )}
      </div>
    </div>
  );
}
