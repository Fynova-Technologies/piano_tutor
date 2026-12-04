/* eslint-disable @typescript-eslint/no-explicit-any */
"use client";

import React, { useEffect, useMemo, useState } from "react";
import { useRouter } from "next/navigation";
import { motion } from "framer-motion";
import {
  Award,
  CheckCircle2,
  Play,
  Sparkles,
  Trophy,
  Video,
} from "lucide-react";
import { useMediaQuery } from "@/components/MediaQuery/useMediaQueryHook";
import { useLessons } from "@/utils/userprogress/lessonprogress";
import { useRecentLessons } from "@/utils/userprogress/userrecentpost";
import { fkidToUnitCode, unitCodeToLevel } from "@/utils/userprogress/progressService";
import type { TrophyTier } from "@/types/keynata";
import Footer from "@/features/home/footer";

type StatusFilter = "all" | "remaining" | "mastered";

function getTrophyMeta(trophy?: TrophyTier) {
  if (trophy === "gold") {
    return {
      label: "Gold",
      ring: "border-[#D4AF37]/50 bg-[#D4AF37]/15 text-[#9B7812]",
      iconColor: "text-[#D4AF37]",
    };
  }
  if (trophy === "silver") {
    return {
      label: "Silver",
      ring: "border-slate-300 bg-slate-100 text-slate-700",
      iconColor: "text-slate-400",
    };
  }
  if (trophy === "bronze") {
    return {
      label: "Bronze",
      ring: "border-amber-300 bg-amber-50 text-amber-800",
      iconColor: "text-amber-600",
    };
  }
  return null;
}

function deriveUnitTrophy(unitLessons: any[]): TrophyTier {
  if (!unitLessons.length) return "none";
  const scores = unitLessons.map((l) => l.highScore ?? (l.completed ? 100 : 0));
  const mastered = unitLessons.filter((l) => l.completed || (l.highScore ?? 0) >= 80).length;
  if (mastered < unitLessons.length) return "none";
  const minScore = Math.min(...scores);
  if (minScore >= 96) return "gold";
  if (minScore >= 90) return "silver";
  return "bronze";
}

export default function MethodPage() {
  const router = useRouter();
  const isMobile = useMediaQuery("(max-width: 768px)");
  const {
    lessons,
    topLessons,
    loading,
    error,
    accessUnit,
    getUnitProgress,
    getOverallProgress,
    getTrophyStats,
  } = useLessons();
  const { saveRecentLesson } = useRecentLessons();

  const [selectedFkid, setSelectedFkid] = useState<string>("");
  const [activeLevel, setActiveLevel] = useState<number | "all">("all");
  const [statusFilter, setStatusFilter] = useState<StatusFilter>("all");

  const normalizedUnits = useMemo(() => {
    const topByFkid = new Map(topLessons.map((t) => [String(t.fkid), t]));
    return lessons.map((unit, idx) => {
      const fkid = String(unit.fkid);
      const top = topByFkid.get(fkid);
      const code = unit.code ?? top?.code ?? top?.title ?? fkidToUnitCode(fkid, idx);
      const levelNumber = unit.levelNumber ?? top?.levelNumber ?? unitCodeToLevel(code);
      const bookTitle =
        unit.bookTitle ?? top?.bookTitle ?? top?.description ?? `Method Unit ${code}`;
      const description =
        unit.description ??
        top?.description ??
        `Structured repertoire, rhythm reading, and guided technique for ${code}.`;
      const progressPct = getUnitProgress(fkid);
      const trophy = deriveUnitTrophy(unit.unitlessons ?? []);
      return {
        ...unit,
        fkid,
        code,
        levelNumber,
        bookTitle,
        description,
        imageUrl: top?.imageUrl ?? unit.imageUrl ?? "/assets/C1.png",
        progressPct,
        trophy,
      };
    });
  }, [lessons, topLessons, getUnitProgress]);

  const availableLevels = useMemo(() => {
    const set = new Set<number>(normalizedUnits.map((u) => u.levelNumber));
    return [1, 2, 3, 4, 5, 6].map((lvl) => ({
      level: lvl,
      available: set.has(lvl),
      units: normalizedUnits.filter((u) => u.levelNumber === lvl),
    }));
  }, [normalizedUnits]);

  const filteredUnits = useMemo(() => {
    if (activeLevel === "all") return normalizedUnits;
    return normalizedUnits.filter((u) => u.levelNumber === activeLevel);
  }, [normalizedUnits, activeLevel]);

  useEffect(() => {
    if (!normalizedUnits.length) return;
    if (!selectedFkid || !normalizedUnits.some((u) => u.fkid === selectedFkid)) {
      setSelectedFkid(normalizedUnits[0].fkid);
    }
  }, [normalizedUnits, selectedFkid]);

  const activeUnit = useMemo(() => {
    return (
      normalizedUnits.find((u) => u.fkid === selectedFkid) ??
      filteredUnits[0] ??
      normalizedUnits[0] ??
      null
    );
  }, [normalizedUnits, filteredUnits, selectedFkid]);

  const nextLessonTarget = useMemo(() => {
    for (const unit of normalizedUnits) {
      const candidate = unit.unitlessons.find((l) => !l.completed);
      if (candidate) return { unit, lesson: candidate };
    }
    if (normalizedUnits[0]?.unitlessons?.[0]) {
      return { unit: normalizedUnits[0], lesson: normalizedUnits[0].unitlessons[0] };
    }
    return null;
  }, [normalizedUnits]);

  const overallProgress = getOverallProgress();
  const trophyStats = getTrophyStats();

  const handleOpenLesson = (unit: (typeof normalizedUnits)[number], lesson: any) => {
    void saveRecentLesson({
      lesson_id: String(lesson.id),
      lesson_title: lesson.lessontitle,
      file: lesson.file,
      unit_id: String(lesson.id),
      fkid: unit.fkid,
      source: lesson.source ?? `Method-${unit.code}`,
      course_title: unit.code,
      image_url: unit.imageUrl ?? "/assets/C1.png",
      category: "method_lesson",
      progress: lesson.highScore ?? (lesson.completed ? 100 : 0),
      isCompleted: Boolean(lesson.completed),
    });

    const params = new URLSearchParams({
      id: unit.fkid,
      fkid: unit.fkid,
      lessonid: String(lesson.id),
      title: lesson.lessontitle,
      file: lesson.file ?? "",
      source: lesson.source ?? `Method-${unit.code}`,
      category: "method_lesson",
      unitId: String(lesson.id),
    });
    router.push(`/lessons?${params.toString()}`);
  };

  const handleSelectUnit = (fkid: string) => {
    setSelectedFkid(fkid);
    void accessUnit(fkid);
  };

  const handleSelectLevel = (lvl: number | "all") => {
    setActiveLevel(lvl);
    if (lvl !== "all") {
      const first = normalizedUnits.find((u) => u.levelNumber === lvl);
      if (first) handleSelectUnit(first.fkid);
    }
  };

  const displayedLessons = useMemo(() => {
    const list = activeUnit?.unitlessons ?? [];
    if (statusFilter === "mastered") {
      return list.filter((l) => l.completed || (l.highScore ?? 0) >= 80);
    }
    if (statusFilter === "remaining") {
      return list.filter((l) => !l.completed && (l.highScore ?? 0) < 80);
    }
    return list;
  }, [activeUnit, statusFilter]);

  const currentLessonId = activeUnit?.unitlessons.find((l) => !l.completed)?.id;

  return (
    <>
      <div className="min-h-screen bg-[#F8F6F1] text-[#0A0A0B] py-10 px-4 sm:px-8 lg:px-14">
        <div className="max-w-7xl mx-auto space-y-8">
          {/* Top Luxury Obsidian Overview */}
          <section className="relative overflow-hidden rounded-3xl bg-[#0A0A0B] text-[#F8F6F1] p-6 sm:p-8 lg:p-10 shadow-xl border border-[#D4AF37]/25">
            <div className="pointer-events-none absolute -top-24 -right-24 h-72 w-72 rounded-full bg-[#D4AF37]/15 blur-3xl" />
            <div className="pointer-events-none absolute -bottom-24 -left-16 h-64 w-64 rounded-full bg-[#D4AF37]/10 blur-3xl" />

            <div className="relative flex flex-col lg:flex-row lg:items-center lg:justify-between gap-8">
              <div className="space-y-4 max-w-2xl">
                <div className="inline-flex items-center gap-2 rounded-full border border-[#D4AF37]/40 bg-[#D4AF37]/10 px-3.5 py-1 text-xs font-semibold uppercase tracking-[0.2em] text-[#D4AF37]">
                  <Sparkles className="w-3.5 h-3.5" />
                  Method Curriculum
                </div>
                <h1 className="font-playfair text-3xl sm:text-4xl lg:text-5xl font-bold tracking-tight text-white">
                  From First Note to{" "}
                  <span className="italic text-[#D4AF37]">Concert Mastery</span>
                </h1>
                <p className="text-sm sm:text-base text-white/70 leading-relaxed">
                  Step-by-step piano lessons from beginner to concert level.
                </p>

                {/* Overall progress bar */}
                <div className="pt-2 space-y-2">
                  <div className="flex items-center justify-between text-xs sm:text-sm">
                    <span className="text-white/75 font-medium">
                      Overall Progress
                    </span>
                    <span className="font-bold text-[#D4AF37] tabular-nums">
                      {overallProgress}% ·{" "}
                      {
                        normalizedUnits
                          .flatMap((u) => u.unitlessons)
                          .filter((l) => l.completed).length
                      }
                      /{trophyStats.totalLessons || 0} Lessons
                    </span>
                  </div>
                  <div className="h-2.5 w-full rounded-full bg-white/10 overflow-hidden">
                    <div
                      className="h-full rounded-full bg-gradient-to-r from-[#C9A84C] via-[#E5C76B] to-[#D4AF37] transition-all duration-500"
                      style={{ width: `${Math.min(100, overallProgress)}%` }}
                    />
                  </div>
                </div>
              </div>

              {/* Trophy summary + Continue CTA */}
              <div className="flex flex-col sm:flex-row lg:flex-col items-stretch sm:items-center lg:items-end justify-between gap-4 shrink-0">
                <div className="grid grid-cols-3 gap-2.5">
                  <div className="rounded-2xl border border-[#D4AF37]/30 bg-white/5 px-4 py-3 text-center">
                    <Trophy className="w-4 h-4 text-[#D4AF37] mx-auto mb-1" />
                    <p className="text-lg font-bold text-white tabular-nums">
                      {trophyStats.gold}
                    </p>
                    <p className="text-[10px] uppercase tracking-wider text-white/55">
                      Gold 96%+
                    </p>
                  </div>
                  <div className="rounded-2xl border border-slate-400/30 bg-white/5 px-4 py-3 text-center">
                    <Award className="w-4 h-4 text-slate-300 mx-auto mb-1" />
                    <p className="text-lg font-bold text-white tabular-nums">
                      {trophyStats.silver}
                    </p>
                    <p className="text-[10px] uppercase tracking-wider text-white/55">
                      Silver 90%+
                    </p>
                  </div>
                  <div className="rounded-2xl border border-amber-500/30 bg-white/5 px-4 py-3 text-center">
                    <Award className="w-4 h-4 text-amber-500 mx-auto mb-1" />
                    <p className="text-lg font-bold text-white tabular-nums">
                      {trophyStats.bronze}
                    </p>
                    <p className="text-[10px] uppercase tracking-wider text-white/55">
                      Bronze 80%+
                    </p>
                  </div>
                </div>

                {nextLessonTarget && (
                  <button
                    type="button"
                    onClick={() =>
                      handleOpenLesson(nextLessonTarget.unit, nextLessonTarget.lesson)
                    }
                    className="inline-flex items-center justify-center gap-2.5 rounded-full bg-[#D4AF37]! px-6 py-3 text-sm font-bold text-[#0A0A0B] shadow-lg hover:bg-[#e3c252]! transition-all"
                  >
                    <Play className="w-4 h-4 fill-current" />
                    Continue Next Lesson ({nextLessonTarget.unit.code}.
                    {nextLessonTarget.lesson.id})
                  </button>
                )}
              </div>
            </div>
          </section>

          {error && (
            <div className="rounded-2xl border border-red-300 bg-red-50 px-5 py-4 text-sm text-red-800">
              Unable to load full curriculum right now: {error}
            </div>
          )}

          {/* Level Filter Strip + 30-Trophy Ladder */}
          <section className="rounded-3xl bg-[#FEFEFE] border border-[#E6E0D4] p-5 sm:p-6 shadow-sm space-y-5">
            <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
              <div>
                <h2 className="font-playfair text-xl font-bold text-[#0A0A0B]">
                  {normalizedUnits.length}-Unit Trophy Ladder
                </h2>
              </div>

              {/* Level Filter Strip */}
              <div className="flex flex-wrap gap-1.5">
                <button
                  type="button"
                  onClick={() => handleSelectLevel("all")}
                  className={`rounded-full px-3.5 py-1.5 text-xs font-semibold transition-all border! ${
                    activeLevel === "all"
                      ? "bg-[#0A0A0B]! text-[#D4AF37] border-[#0A0A0B]!"
                      : "bg-[#F8F6F1]! text-[#535356] border-[#E6E0D4]! hover:border-[#D4AF37]!"
                  }`}
                >
                  All Levels
                </button>
                {availableLevels.map(({ level, available }) => (
                  <button
                    key={level}
                    type="button"
                    disabled={!available}
                    onClick={() => handleSelectLevel(level)}
                    className={`rounded-full px-3.5 py-1.5 text-xs font-semibold transition-all border! ${
                      activeLevel === level
                        ? "bg-[#D4AF37]! text-[#0A0A0B] border-[#D4AF37]!"
                        : available
                          ? "bg-[#F8F6F1]! text-[#151517] border-[#E6E0D4]! hover:border-[#D4AF37]!"
                          : "bg-gray-100! text-gray-400 border-gray-200! cursor-not-allowed opacity-60"
                    }`}
                  >
                    Level {level}
                  </button>
                ))}
              </div>
            </div>

            {/* Dynamic Trophy Ladder Grid */}
            {loading ? (
              <div className="grid grid-cols-3 sm:grid-cols-5 md:grid-cols-10 gap-2.5">
                {Array.from({ length: 10 }).map((_, i) => (
                  <div
                    key={i}
                    className="h-16 rounded-2xl bg-[#F2EFE8] animate-pulse"
                  />
                ))}
              </div>
            ) : (
              <div className="grid grid-cols-3 sm:grid-cols-5 md:grid-cols-6 lg:grid-cols-10 gap-2.5">
                {filteredUnits.map((unit) => {
                  const isSelected = activeUnit?.fkid === unit.fkid;
                  const trophyMeta = getTrophyMeta(unit.trophy);
                  return (
                    <button
                      key={unit.fkid}
                      type="button"
                      onClick={() => handleSelectUnit(unit.fkid)}
                      className={`group relative flex flex-col justify-between rounded-2xl p-3 text-left transition-all border! ${
                        isSelected
                          ? "bg-[#0A0A0B]! text-white border-[#D4AF37]! shadow-md"
                          : "bg-[#FAF8F4]! text-[#151517] border-[#E6E0D4]! hover:border-[#D4AF37]!"
                      }`}
                    >
                      <div className="flex items-center justify-between gap-1">
                        <span
                          className={`text-sm font-bold ${
                            isSelected ? "text-[#D4AF37]" : "text-[#0A0A0B]"
                          }`}
                        >
                          {unit.code}
                        </span>
                        {trophyMeta ? (
                          <Trophy className={`w-3.5 h-3.5 ${trophyMeta.iconColor}`} />
                        ) : unit.progressPct > 0 ? (
                          <span className="h-2 w-2 rounded-full bg-[#D4AF37]" />
                        ) : null}
                      </div>
                      <div className="mt-2">
                        <div className="h-1.5 w-full rounded-full bg-black/10 overflow-hidden">
                          <div
                            className="h-full rounded-full bg-[#D4AF37] transition-all"
                            style={{ width: `${unit.progressPct}%` }}
                          />
                        </div>
                        <span
                          className={`block mt-1 text-[10px] tabular-nums ${
                            isSelected ? "text-white/70" : "text-[#6E6E73]"
                          }`}
                        >
                          {unit.progressPct}%
                        </span>
                      </div>
                    </button>
                  );
                })}
              </div>
            )}
          </section>

          {/* Main Workspace: Signature Piano Key Selector + Selected Unit Lessons */}
          <div className="grid grid-cols-1 lg:grid-cols-12 gap-8 items-start">
            {/* Left: Interactive Piano-Key Unit Selector */}
            <aside className="lg:col-span-4 rounded-3xl bg-[#FEFEFE] border border-[#E6E0D4] p-5 sm:p-6 shadow-sm">
              <div className="flex items-center justify-between mb-4">
                <h2 className="font-playfair text-xl font-bold text-[#0A0A0B]">
                  Piano Keys
                </h2>
                <span className="text-xs font-medium text-[#8A7638]">
                  {filteredUnits.length} {filteredUnits.length === 1 ? "Unit" : "Units"}
                </span>
              </div>

              {loading ? (
                <div className="py-12 text-center text-[#D4AF37] font-medium animate-pulse">
                  Loading piano keyboard…
                </div>
              ) : (
                <div
                  className={
                    isMobile
                      ? "flex w-full bg-[#0A0A0B] p-2 rounded-2xl overflow-x-auto scrollbar-hide gap-1"
                      : "max-h-[680px] overflow-y-auto pr-1 rounded-2xl border-4 border-[#0A0A0B] bg-[#0A0A0B] p-2 space-y-0.5"
                  }
                >
                  {filteredUnits.map((unit, index) => {
                    const whiteKeyInOctave = index % 7;
                    const showBlackKey = !(
                      whiteKeyInOctave === 2 || whiteKeyInOctave === 6
                    );
                    const isSelected = activeUnit?.fkid === unit.fkid;
                    const trophyMeta = getTrophyMeta(unit.trophy);

                    return (
                      <div key={unit.fkid} className="relative">
                        <motion.div
                          initial={false}
                          animate={{
                            backgroundColor: isSelected ? "#F5E9C3" : "#FEFEFE",
                          }}
                          whileHover={
                            isSelected
                              ? undefined
                              : { backgroundColor: "#F2EFE6" }
                          }
                          transition={{ duration: 0.25 }}
                          onClick={() => handleSelectUnit(unit.fkid)}
                          className={
                            isMobile
                              ? "relative p-3 flex flex-col items-center justify-between cursor-pointer min-w-[96px] h-[200px] rounded-b-xl shadow-[inset_0_-3px_6px_rgba(0,0,0,0.16)]"
                              : "relative cursor-pointer w-full flex items-center justify-between px-4 py-3.5 rounded-r-xl shadow-[inset_0_-2px_5px_rgba(0,0,0,0.14)]"
                          }
                        >
                          {showBlackKey && index !== filteredUnits.length - 1 && (
                            <div
                              className={
                                isMobile
                                  ? "absolute right-0 top-0 translate-x-1/2 z-10 w-[28px] h-[112px] bg-[#0A0A0B] rounded-b-md pointer-events-none"
                                  : "absolute left-0 bottom-0 translate-y-1/2 z-10 w-[44%] h-[22px] bg-[#0A0A0B] rounded-r-md pointer-events-none shadow-sm"
                              }
                            />
                          )}

                          <div
                            className={
                              isMobile
                                ? "mt-auto flex flex-col items-center gap-1"
                                : "ml-auto flex items-center gap-2.5"
                            }
                          >
                            {!isMobile && (
                              <span className="text-xs text-[#6E6E73] font-medium truncate max-w-[115px]">
                                {unit.progressPct}%
                              </span>
                            )}
                            {trophyMeta && (
                              <Trophy
                                className={`w-4 h-4 ${trophyMeta.iconColor}`}
                              />
                            )}
                            <span
                              className={`font-bold rounded-lg px-3 py-1.5 text-xs shadow-sm transition-colors ${
                                isSelected
                                  ? "bg-[#D4AF37] text-[#0A0A0B]"
                                  : "bg-[#EAE6DC] text-[#0A0A0B]"
                              }`}
                            >
                              {unit.code}
                            </span>
                          </div>
                        </motion.div>
                      </div>
                    );
                  })}
                </div>
              )}
            </aside>

            {/* Right: Selected Unit Header + Lesson Rows */}
            <section className="lg:col-span-8 space-y-5">
              {loading ? (
                <div className="rounded-3xl bg-[#FEFEFE] border border-[#E6E0D4] p-10 text-center">
                  <span className="text-[#D4AF37] font-medium animate-pulse">
                    Loading lessons…
                  </span>
                </div>
              ) : !activeUnit ? (
                <div className="rounded-3xl bg-[#FEFEFE] border border-[#E6E0D4] p-10 text-center text-[#6E6E73]">
                  No method units found.
                </div>
              ) : (
                <>
                  {/* Unit Header */}
                  <div className="rounded-3xl bg-[#FEFEFE] border border-[#E6E0D4] p-6 sm:p-8 shadow-sm">
                    <div className="flex flex-col sm:flex-row sm:items-start justify-between gap-4">
                      <div>
                        <div className="flex items-center gap-2.5 mb-2">
                          <span className="rounded-full bg-[#0A0A0B] text-[#D4AF37] px-3 py-1 text-xs font-bold">
                            Level {activeUnit.levelNumber} · Unit {activeUnit.code}
                          </span>
                          <span className="text-xs font-medium text-[#6E6E73]">
                            {activeUnit.unitlessons.length} Lessons
                          </span>
                        </div>
                        <h2 className="font-playfair text-2xl sm:text-3xl font-bold text-[#0A0A0B]">
                          Method {activeUnit.code} — {activeUnit.bookTitle.replace(/^Method\s*(Book|Unit)?\s*[1-6]?[A-E]?\s*[—–-]\s*/i, "")}
                        </h2>
                        <p className="text-sm text-[#6E6E73] mt-2 leading-relaxed max-w-2xl">
                          {activeUnit.description}
                        </p>
                      </div>

                      <div className="shrink-0 rounded-2xl bg-[#FAF8F4] border border-[#E6E0D4] px-5 py-3 text-center min-w-[120px]">
                        <p className="text-[11px] uppercase tracking-wider text-[#6E6E73] font-semibold">
                          Unit Progress
                        </p>
                        <p className="text-2xl font-bold text-[#0A0A0B] mt-0.5 tabular-nums">
                          {activeUnit.progressPct}%
                        </p>
                      </div>
                    </div>

                    {/* Status filter */}
                    <div className="mt-5 pt-4 border-t border-[#EEE9DE] flex flex-wrap items-center justify-between gap-3">
                      <div className="flex gap-1.5">
                        {(
                          [
                            { id: "all", label: "All Lessons" },
                            { id: "remaining", label: "Remaining" },
                            { id: "mastered", label: "Completed" },
                          ] as const
                        ).map((tab) => (
                          <button
                            key={tab.id}
                            type="button"
                            onClick={() => setStatusFilter(tab.id)}
                            className={`rounded-full px-3.5 py-1.5 text-xs font-semibold border! transition-colors ${
                              statusFilter === tab.id
                                ? "bg-[#0A0A0B]! text-white border-[#0A0A0B]!"
                                : "bg-[#FAF8F4]! text-[#535356] border-[#E6E0D4]! hover:border-[#D4AF37]!"
                            }`}
                          >
                            {tab.label}
                          </button>
                        ))}
                      </div>
                      <span className="text-xs text-[#6E6E73]">
                        80%+ Bronze · 90%+ Silver · 96%+ Gold
                      </span>
                    </div>
                  </div>

                  {/* Lesson Rows */}
                  <div className="rounded-3xl bg-[#FEFEFE] border border-[#E6E0D4] p-4 sm:p-6 shadow-sm">
                    {displayedLessons.length === 0 ? (
                      <div className="py-10 text-center text-sm text-[#6E6E73]">
                        No lessons match this filter in Unit {activeUnit.code}.
                      </div>
                    ) : (
                      <ul className="space-y-3 list-none p-0 m-0">
                        {displayedLessons.map((lesson) => {
                          const isMastered =
                            Boolean(lesson.completed) || (lesson.highScore ?? 0) >= 80;
                          const isInProgress =
                            !isMastered &&
                            ((lesson.lastScore ?? 0) > 0 ||
                              lesson.id === currentLessonId);
                          const trophyMeta = getTrophyMeta(lesson.trophy);
                          const bpm = lesson.bpm ?? 80;
                          const keySig = lesson.keySignature ?? "C Major";

                          return (
                            <li
                              key={lesson.id}
                              onClick={() => handleOpenLesson(activeUnit, lesson)}
                              className={`group cursor-pointer rounded-2xl border p-4 transition-all flex flex-col sm:flex-row sm:items-center justify-between gap-4 ${
                                isInProgress
                                  ? "bg-[#FDF8E8] border-[#D4AF37] shadow-sm"
                                  : "bg-[#FAF8F4]/70 border-[#ECE7DC] hover:border-[#D4AF37] hover:bg-[#FDF9EE]"
                              }`}
                            >
                              <div className="flex items-start gap-3.5 min-w-0">
                                {/* Index / Trophy Circle */}
                                <div
                                  className={`mt-0.5 flex h-10 w-10 shrink-0 items-center justify-center rounded-xl font-bold text-sm ${
                                    isMastered
                                      ? "bg-emerald-100 text-emerald-800 border border-emerald-200"
                                      : isInProgress
                                        ? "bg-[#D4AF37] text-[#0A0A0B]"
                                        : "bg-[#EAE6DC] text-[#151517]"
                                  }`}
                                >
                                  {isMastered ? (
                                    <CheckCircle2 className="w-5 h-5" />
                                  ) : (
                                    lesson.id
                                  )}
                                </div>

                                <div className="min-w-0 space-y-1">
                                  <div className="flex flex-wrap items-center gap-2">
                                    <h3 className="text-base font-bold text-[#0A0A0B] group-hover:text-[#8E6F18] transition-colors">
                                      {lesson.id}. {lesson.lessontitle}
                                    </h3>
                                    <span className="inline-flex items-center gap-1 rounded-full bg-[#0A0A0B]/5 border border-[#0A0A0B]/10 px-2.5 py-0.5 text-[11px] font-medium text-[#3C3C43]">
                                      <Video className="w-3 h-3 text-[#B68E1E]" />
                                      Video
                                    </span>
                                  </div>

                                  <p className="text-xs text-[#6E6E73]">
                                    {keySig} · {bpm} BPM
                                  </p>
                                </div>
                              </div>

                              {/* Right: High Score + Trophy + Status Pill */}
                              <div className="flex items-center justify-between sm:justify-end gap-3 shrink-0 pt-2 sm:pt-0 border-t sm:border-t-0 border-[#ECE7DC]">
                                {typeof lesson.highScore === "number" && (
                                  <div className="text-right">
                                    <p className="text-[10px] uppercase tracking-wider text-[#6E6E73] font-semibold">
                                      High Score
                                    </p>
                                    <p className="text-sm font-bold text-[#0A0A0B] tabular-nums">
                                      {lesson.highScore}%
                                    </p>
                                  </div>
                                )}

                                {trophyMeta && (
                                  <span
                                    title={`${trophyMeta.label} Trophy`}
                                    className={`inline-flex items-center gap-1 rounded-full border px-2.5 py-1 text-xs font-semibold ${trophyMeta.ring}`}
                                  >
                                    <Trophy
                                      className={`w-3.5 h-3.5 ${trophyMeta.iconColor}`}
                                    />
                                    {trophyMeta.label}
                                  </span>
                                )}

                                <span
                                  className={`rounded-full px-4 py-1.5 text-xs font-semibold whitespace-nowrap border ${
                                    isMastered
                                      ? "bg-emerald-500/15 border-emerald-500/30 text-emerald-900"
                                      : isInProgress
                                        ? "bg-[#0A0A0B] border-[#0A0A0B] text-[#D4AF37]"
                                        : "bg-white border-[#D4CFC3] text-[#151517] group-hover:bg-[#D4AF37] group-hover:border-[#D4AF37]"
                                  }`}
                                >
                                  {isMastered
                                    ? "Completed"
                                    : isInProgress
                                      ? "In Progress"
                                      : "Start"}
                                </span>
                              </div>
                            </li>
                          );
                        })}
                      </ul>
                    )}
                  </div>
                </>
              )}
            </section>
          </div>
        </div>
      </div>
      <Footer />
    </>
  );
}
