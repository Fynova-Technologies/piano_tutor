/* eslint-disable @typescript-eslint/no-explicit-any */
"use client";

import React, { useEffect, useMemo, useRef, useState } from "react";
import Image from "next/image";
import { useRouter } from "next/navigation";
import { motion } from "motion/react";
import { Check, Music2, Play, Trophy } from "lucide-react";
import { useTechniques } from "@/utils/userprogress/techniqueContext";
import { useRecentLessons } from "@/utils/userprogress/userrecentpost";
import { fkidToUnitCode, unitCodeToLevel } from "@/utils/userprogress/progressService";
import type { TrophyTier } from "@/types/keynata";
import Footer from "@/features/home/footer";

type StatusFilter = "all" | "remaining" | "mastered";

function getTrophyLabel(trophy?: TrophyTier) {
  if (trophy === "gold") return "Gold";
  if (trophy === "silver") return "Silver";
  if (trophy === "bronze") return "Bronze";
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

function cleanTechniqueBookTitle(rawTitle: string): string {
  return rawTitle.replace(/^Techniques?\s*(Book|Unit)?\s*[1-6]?[A-E]?\s*[—–-]\s*/i, "");
}

export default function TechniquesPage() {
  const router = useRouter();
  const {
    techniques,
    loading,
    error,
    isCompleted,
    accessUnit,
    getUnitProgress,
  } = useTechniques();
  const { saveRecentLesson } = useRecentLessons();

  const [selectedFkid, setSelectedFkid] = useState<string>("");
  const [statusFilter, setStatusFilter] = useState<StatusFilter>("all");
  const keyRefs = useRef<Record<string, HTMLDivElement | null>>({});
  const scrollContainerRef = useRef<HTMLDivElement | null>(null);

  const normalizedUnits = useMemo(() => {
    return techniques.map((unit, idx) => {
      const fkid = String(unit.fkid);
      const code = unit.code ?? fkidToUnitCode(fkid, idx);
      const levelNumber = unit.levelNumber ?? unitCodeToLevel(code);
      const bookTitle = unit.bookTitle ?? `Technique ${code}`;
      const description =
        unit.description ??
        `Focused scales, rhythm accuracy, finger independence, and articulation for ${code}.`;
      const unitlessons = unit.unitlessons ?? [];
      const doneCount = unitlessons.filter(
        (l) =>
          isCompleted(fkid, String(l.id)) ||
          Boolean(l.completed) ||
          (l.highScore ?? 0) >= 80
      ).length;
      const progressPct = getUnitProgress(fkid);
      const trophy = deriveUnitTrophy(unitlessons);

      return {
        ...unit,
        fkid,
        code,
        levelNumber,
        bookTitle,
        description,
        doneCount,
        totalCount: unitlessons.length,
        progressPct,
        trophy,
      };
    });
  }, [techniques, isCompleted, getUnitProgress]);

  const availableLevels = useMemo(() => {
    const set = new Set<number>(normalizedUnits.map((u) => u.levelNumber));
    return [1, 2, 3, 4, 5, 6].map((lvl) => ({
      level: lvl,
      available: set.has(lvl),
    }));
  }, [normalizedUnits]);

  useEffect(() => {
    if (!normalizedUnits.length) return;
    if (!selectedFkid || !normalizedUnits.some((u) => u.fkid === selectedFkid)) {
      setSelectedFkid(normalizedUnits[0].fkid);
    }
  }, [normalizedUnits, selectedFkid]);

  const activeUnit = useMemo(() => {
    return (
      normalizedUnits.find((u) => u.fkid === selectedFkid) ??
      normalizedUnits[0] ??
      null
    );
  }, [normalizedUnits, selectedFkid]);

  const nextLessonTarget = useMemo(() => {
    if (activeUnit) {
      const inUnit = activeUnit.unitlessons.find(
        (l) =>
          !isCompleted(activeUnit.fkid, String(l.id)) &&
          !l.completed &&
          (l.highScore ?? 0) < 80
      );
      if (inUnit) return { unit: activeUnit, lesson: inUnit };
    }
    for (const unit of normalizedUnits) {
      const candidate = unit.unitlessons.find(
        (l) =>
          !isCompleted(unit.fkid, String(l.id)) &&
          !l.completed &&
          (l.highScore ?? 0) < 80
      );
      if (candidate) return { unit, lesson: candidate };
    }
    if (activeUnit?.unitlessons?.[0]) {
      return { unit: activeUnit, lesson: activeUnit.unitlessons[0] };
    }
    return null;
  }, [activeUnit, normalizedUnits, isCompleted]);

  const handleOpenLesson = (unit: (typeof normalizedUnits)[number], lesson: any) => {
    const title = lesson.lessontitle ?? `Drill ${lesson.id}`;
    const source = lesson.source ?? `Technique-${unit.code}`;

    void saveRecentLesson({
      lesson_id: String(lesson.id),
      lesson_title: title,
      file: lesson.file,
      unit_id: String(lesson.id),
      fkid: unit.fkid,
      source,
      course_title: `Technique ${unit.code}`,
      image_url: "/assets/C1.png",
      category: "technique_lesson",
      progress: lesson.highScore ?? (lesson.completed ? 100 : 0),
      isCompleted: Boolean(
        lesson.completed || isCompleted(unit.fkid, String(lesson.id))
      ),
    });

    const params = new URLSearchParams({
      id: unit.fkid,
      fkid: unit.fkid,
      lessonid: String(lesson.id),
      title,
      file: lesson.file ?? "",
      source,
      category: "technique_lesson",
      unitId: String(lesson.id),
    });
    router.push(`/lessons?${params.toString()}`);
  };

  const handleSelectUnit = (fkid: string, scrollKey = false) => {
    setSelectedFkid(fkid);
    void accessUnit(fkid);
    if (scrollKey && scrollContainerRef.current && keyRefs.current[fkid]) {
      scrollContainerRef.current.scrollTo({
        top: Math.max(0, keyRefs.current[fkid]!.offsetTop - 8),
        behavior: "smooth",
      });
    }
  };

  const handleJumpLevel = (lvl: number) => {
    const first = normalizedUnits.find((u) => u.levelNumber === lvl);
    if (first) {
      handleSelectUnit(first.fkid, true);
    }
  };

  const displayedLessons = useMemo(() => {
    const list = activeUnit?.unitlessons ?? [];
    if (!activeUnit) return list;
    if (statusFilter === "mastered") {
      return list.filter(
        (l) =>
          isCompleted(activeUnit.fkid, String(l.id)) ||
          Boolean(l.completed) ||
          (l.highScore ?? 0) >= 80
      );
    }
    if (statusFilter === "remaining") {
      return list.filter(
        (l) =>
          !isCompleted(activeUnit.fkid, String(l.id)) &&
          !l.completed &&
          (l.highScore ?? 0) < 80
      );
    }
    return list;
  }, [activeUnit, statusFilter, isCompleted]);

  const currentLessonId = activeUnit?.unitlessons.find(
    (l) =>
      !isCompleted(activeUnit.fkid, String(l.id)) &&
      !l.completed &&
      (l.highScore ?? 0) < 80
  )?.id;

  return (
    <div className="min-h-screen bg-[#F8F6F1] text-[#151517] flex flex-col">
      <div className="flex-1 w-full max-w-[1380px] mx-auto px-4 md:px-8 py-6 md:py-8">
        {error && (
          <div className="mb-6 rounded-2xl border border-red-200 bg-red-50 px-5 py-3.5 text-sm text-red-800">
            Unable to load technique drills right now: {error}
          </div>
        )}

        <div className="flex flex-col lg:flex-row gap-6 lg:gap-8 items-start">
          {/* Left Panel: Piano Techniques Card with Level Quick-Jump & Vertical Piano Keyboard */}
          <aside className="bg-[#FEFEFE] border border-[#E5E5E5] rounded-2xl shadow-sm p-5 w-full lg:w-[310px] xl:w-[340px] shrink-0">
            <div className="flex items-center justify-between gap-2 mb-3">
              <h1 className="text-xl font-bold bg-gradient-to-r from-[#D4AF37] to-[#978448] bg-clip-text text-transparent">
                Piano Techniques
              </h1>
              <span className="rounded-full bg-[#F8F6F1] border border-[#E5E5E5] px-2.5 py-0.5 text-[11px] font-semibold text-[#6E6E73]">
                1A–6E
              </span>
            </div>

            {/* Compact Level Quick-Jump Row */}
            <div className="grid grid-cols-6 gap-1 mb-4">
              {availableLevels.map(({ level, available }) => {
                const isLevelActive = activeUnit?.levelNumber === level;
                return (
                  <button
                    key={level}
                    type="button"
                    disabled={!available}
                    onClick={() => handleJumpLevel(level)}
                    className={`rounded-lg py-1.5 text-[11px] font-semibold border! transition-colors ${
                      isLevelActive
                        ? "bg-[#1C1C1E]! text-[#D4AF37] border-[#1C1C1E]!"
                        : available
                          ? "bg-[#F8F6F1]! text-[#535356] border-[#E5E5E5]! hover:border-[#D4AF37]!"
                          : "bg-gray-100! text-gray-400 border-gray-200! cursor-not-allowed opacity-60"
                    }`}
                  >
                    Lvl {level}
                  </button>
                );
              })}
            </div>

            {/* Vertical Piano Keyboard */}
            {loading ? (
              <div className="h-[360px] lg:h-[640px] rounded-xl border-[3px] border-black bg-[#FAF8F4] flex items-center justify-center">
                <span className="text-sm font-medium text-[#9B7812] animate-pulse">
                  Loading keyboard…
                </span>
              </div>
            ) : (
              <div className="border-[3px] border-black rounded-xl overflow-hidden bg-[#0A0A0B]">
                <div
                  ref={scrollContainerRef}
                  className="relative max-h-[380px] lg:max-h-[680px] overflow-y-auto scrollbar-hide divide-y divide-[#D6D6D8] bg-[#FEFEFE]"
                >
                  {normalizedUnits.map((unit, index) => {
                    const whiteKeyInOctave = index % 7;
                    const showBlackKey =
                      whiteKeyInOctave !== 3 &&
                      whiteKeyInOctave !== 6 &&
                      index !== normalizedUnits.length - 1;
                    const isSelected = activeUnit?.fkid === unit.fkid;
                    const isAllDone =
                      unit.totalCount > 0 && unit.doneCount >= unit.totalCount;

                    return (
                      <div
                        key={unit.fkid}
                        ref={(el) => {
                          keyRefs.current[unit.fkid] = el;
                        }}
                        className="relative"
                      >
                        <motion.div
                          role="button"
                          tabIndex={0}
                          initial={false}
                          animate={{
                            backgroundColor: isSelected ? "#D9A231" : "#FEFEFE",
                          }}
                          whileHover={
                            isSelected ? undefined : { backgroundColor: "#F4F1EA" }
                          }
                          transition={{ duration: 0.18 }}
                          onClick={() => handleSelectUnit(unit.fkid)}
                          onKeyDown={(e) => {
                            if (e.key === "Enter" || e.key === " ") {
                              e.preventDefault();
                              handleSelectUnit(unit.fkid);
                            }
                          }}
                          className={`relative h-[54px] w-full flex items-center justify-end pr-3 pl-[48%] cursor-pointer select-none focus:outline-none ${
                            isSelected
                              ? "shadow-[inset_0_-2px_6px_rgba(0,0,0,0.18)]"
                              : "shadow-[inset_0_-3px_6px_rgba(10,37,64,0.14)]"
                          }`}
                        >
                          {/* Right-aligned Completion Check/Count + Unit Badge */}
                          <div className="flex items-center gap-2">
                            {isAllDone ? (
                              <span
                                className={`inline-flex items-center gap-0.5 text-[11px] font-semibold ${
                                  isSelected ? "text-white" : "text-[#1F9D55]"
                                }`}
                                title="Unit complete"
                              >
                                <Check className="w-3.5 h-3.5 stroke-[2.5]" />
                              </span>
                            ) : (
                              <span
                                className={`text-[11px] font-medium tabular-nums ${
                                  isSelected ? "text-white/95" : "text-[#6E6E73]"
                                }`}
                              >
                                {unit.doneCount}/{unit.totalCount}
                              </span>
                            )}

                            <span
                              className={`min-w-[40px] px-2.5 py-1 rounded-[4px] text-center text-sm font-bold tracking-tight transition-colors ${
                                isSelected
                                  ? "bg-[#B5821B]/50 text-white border border-white/30"
                                  : "bg-[#E8E8E9] text-[#151517] shadow-[inset_0_-1.5px_3px_rgba(10,37,64,0.22)]"
                              }`}
                            >
                              {unit.code}
                            </span>
                          </div>
                        </motion.div>

                        {/* Protruding Black Key on Left Edge */}
                        {showBlackKey && (
                          <div
                            aria-hidden="true"
                            className="pointer-events-none absolute left-0 bottom-0 translate-y-1/2 z-10 h-[30px] w-[46%] rounded-r-[6px] bg-[#0A0A0B] shadow-[inset_0_-2px_4px_rgba(255,255,255,0.12),0_3px_6px_rgba(0,0,0,0.45)]"
                          />
                        )}
                      </div>
                    );
                  })}
                </div>
              </div>
            )}
          </aside>

          {/* Right Panel: Selected Technique Unit Header + Drill Stack */}
          <section className="flex-1 min-w-0 w-full space-y-4">
            {loading ? (
              <div className="bg-[#FEFEFE] border border-[#E5E5E5] rounded-2xl shadow-sm p-10 text-center">
                <span className="text-[#9B7812] font-medium animate-pulse">
                  Loading technique drills…
                </span>
              </div>
            ) : !activeUnit ? (
              <div className="bg-[#FEFEFE] border border-[#E5E5E5] rounded-2xl shadow-sm p-10 text-center text-sm text-[#6E6E73]">
                No technique units available.
              </div>
            ) : (
              <>
                {/* Top White Header Card */}
                <div className="bg-[#FEFEFE] border border-[#E5E5E5] rounded-2xl shadow-sm px-6 py-5">
                  <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
                    <div className="min-w-0">
                      <div className="flex flex-wrap items-center gap-3">
                        <h2 className="text-2xl sm:text-[32px] tracking-tight text-[#0A0A0B] leading-tight">
                          <span className="font-medium">Techniques</span>{" "}
                          <span className="font-bold">- {activeUnit.code}</span>
                        </h2>
                        <span className="rounded-full bg-[#F8F6F1] border border-[#E5E5E5] px-3 py-1 text-xs font-semibold text-[#535356] tabular-nums">
                          {activeUnit.doneCount} / {activeUnit.totalCount} Completed
                        </span>
                        {getTrophyLabel(activeUnit.trophy) && (
                          <span className="inline-flex items-center gap-1 rounded-full bg-[#D4AF37]/15 border border-[#D4AF37]/40 px-2.5 py-1 text-xs font-semibold text-[#8E6F18]">
                            <Trophy className="w-3.5 h-3.5 text-[#D4AF37]" />
                            {getTrophyLabel(activeUnit.trophy)}
                          </span>
                        )}
                      </div>
                      <p className="text-sm text-[#6E6E73] mt-1.5 leading-relaxed">
                        {cleanTechniqueBookTitle(activeUnit.bookTitle)} — {activeUnit.description}
                      </p>
                    </div>

                    {nextLessonTarget && (
                      <button
                        type="button"
                        onClick={() =>
                          handleOpenLesson(
                            nextLessonTarget.unit,
                            nextLessonTarget.lesson
                          )
                        }
                        className="shrink-0 inline-flex items-center justify-center gap-2 rounded-full bg-[#D4AF37]! hover:bg-[#e3c252]! px-4 py-2 text-xs font-semibold text-[#151517] shadow-sm transition-colors"
                      >
                        <Play className="w-3.5 h-3.5 fill-current" />
                        Continue Next Drill
                      </button>
                    )}
                  </div>

                  {/* Subtle Filter Tabs */}
                  <div className="mt-4 pt-3 border-t border-[#EFECE6] flex flex-wrap items-center justify-between gap-2">
                    <div className="flex gap-1.5">
                      {(
                        [
                          { id: "all", label: "All Drills" },
                          { id: "remaining", label: "Incomplete" },
                          { id: "mastered", label: "Completed" },
                        ] as const
                      ).map((tab) => (
                        <button
                          key={tab.id}
                          type="button"
                          onClick={() => setStatusFilter(tab.id)}
                          className={`rounded-full px-3.5 py-1 text-xs font-medium border! transition-colors ${
                            statusFilter === tab.id
                              ? "bg-[#1C1C1E]! text-white border-[#1C1C1E]!"
                              : "bg-[#F8F6F1]! text-[#535356] border-[#E5E5E5]! hover:border-[#D4AF37]!"
                          }`}
                        >
                          {tab.label}
                        </button>
                      ))}
                    </div>
                    <span className="text-xs text-[#6E6E73] tabular-nums">
                      Unit Progress: {activeUnit.progressPct}%
                    </span>
                  </div>
                </div>

                {/* Vertical Stack of Technique Drill Rows */}
                <div className="bg-[#FEFEFE] border border-[#E5E5E5] rounded-2xl shadow-sm p-4 sm:p-5">
                  {displayedLessons.length === 0 ? (
                    <div className="py-10 text-center text-sm text-[#6E6E73]">
                      No drills match this filter in {activeUnit.code}.
                    </div>
                  ) : (
                    <ul className="space-y-2 list-none p-0 m-0">
                      {displayedLessons.map((lesson) => {
                        const isMastered =
                          isCompleted(activeUnit.fkid, String(lesson.id)) ||
                          Boolean(lesson.completed) ||
                          (lesson.highScore ?? 0) >= 80;
                        const isInProgress =
                          !isMastered &&
                          ((lesson.lastScore ?? 0) > 0 ||
                            lesson.id === currentLessonId);
                        const title = lesson.lessontitle ?? `Drill ${lesson.id}`;
                        const subtitle =
                          lesson.subtitle ??
                          `${lesson.keySignature ?? "C Major"} · ${lesson.bpm ?? 88} BPM`;

                        if (isInProgress) {
                          return (
                            <li
                              key={lesson.id}
                              role="button"
                              tabIndex={0}
                              onClick={() => handleOpenLesson(activeUnit, lesson)}
                              onKeyDown={(e) => {
                                if (e.key === "Enter" || e.key === " ") {
                                  e.preventDefault();
                                  handleOpenLesson(activeUnit, lesson);
                                }
                              }}
                              className="group cursor-pointer rounded-xl bg-gradient-to-r from-[#D9A231] to-[#C89422] px-4 py-3 flex items-center justify-between gap-3 shadow-sm hover:brightness-105 transition-all"
                            >
                              <div className="flex items-center gap-3.5 min-w-0">
                                <div className="w-9 h-9 rounded-full bg-white/95 shadow-xs shrink-0 flex items-center justify-center">
                                  <Image
                                    src="/Layer_1.png"
                                    width={24}
                                    height={24}
                                    alt="Current drill"
                                    className="w-6 h-6 object-contain"
                                  />
                                </div>
                                <div className="min-w-0">
                                  <h3 className="text-[15px] font-semibold text-white leading-snug truncate">
                                    {lesson.id}. {title}
                                  </h3>
                                  <p className="text-xs text-white/85 truncate">
                                    {subtitle}
                                  </p>
                                </div>
                              </div>

                              <span className="shrink-0 rounded-full bg-[#1C1C1E] px-4 py-1.5 text-xs font-semibold text-white whitespace-nowrap">
                                In Progress
                              </span>
                            </li>
                          );
                        }

                        if (isMastered) {
                          return (
                            <li
                              key={lesson.id}
                              role="button"
                              tabIndex={0}
                              onClick={() => handleOpenLesson(activeUnit, lesson)}
                              onKeyDown={(e) => {
                                if (e.key === "Enter" || e.key === " ") {
                                  e.preventDefault();
                                  handleOpenLesson(activeUnit, lesson);
                                }
                              }}
                              className="group cursor-pointer rounded-xl border border-[#E6E6E6] bg-white hover:bg-[#FAF8F4] px-4 py-3 flex items-center justify-between gap-3 transition-colors"
                            >
                              <div className="flex items-center gap-3.5 min-w-0">
                                <div className="w-9 h-9 shrink-0 flex items-center justify-center">
                                  <Image
                                    src="/star-3.svg"
                                    width={40}
                                    height={40}
                                    alt="Completed medal"
                                    className="w-9 h-9 object-contain"
                                  />
                                </div>
                                <div className="min-w-0">
                                  <h3 className="text-[15px] font-semibold text-[#151517] group-hover:text-[#8E6F18] transition-colors leading-snug truncate">
                                    {lesson.id}. {title}
                                  </h3>
                                  <p className="text-xs text-[#6E6E73] truncate">
                                    {subtitle}
                                  </p>
                                </div>
                              </div>

                              <div className="flex items-center gap-2.5 shrink-0">
                                {typeof lesson.highScore === "number" && (
                                  <span className="hidden sm:inline text-xs font-semibold text-[#6E6E73] tabular-nums">
                                    {lesson.highScore}%
                                  </span>
                                )}
                                <span className="inline-flex items-center gap-1 rounded-full bg-[#2ECC71]/15 border border-[#2ECC71]/35 px-3.5 py-1.5 text-xs font-semibold text-[#1F9D55] whitespace-nowrap">
                                  <Check className="w-3.5 h-3.5 stroke-[2.5]" />
                                  Completed
                                </span>
                              </div>
                            </li>
                          );
                        }

                        return (
                          <li
                            key={lesson.id}
                            role="button"
                            tabIndex={0}
                            onClick={() => handleOpenLesson(activeUnit, lesson)}
                            onKeyDown={(e) => {
                              if (e.key === "Enter" || e.key === " ") {
                                e.preventDefault();
                                handleOpenLesson(activeUnit, lesson);
                              }
                            }}
                            className="group cursor-pointer rounded-xl border border-[#E5E5E5] bg-white hover:border-[#D4AF37]/60 hover:bg-[#FCFBF7] px-4 py-3 flex items-center justify-between gap-3 transition-colors"
                          >
                            <div className="flex items-center gap-3.5 min-w-0">
                              <div className="w-9 h-9 rounded-full bg-[#F5F3EE] text-[#8E8E93] group-hover:text-[#9B7812] flex items-center justify-center shrink-0 transition-colors">
                                <Music2 className="w-4 h-4" />
                              </div>
                              <div className="min-w-0">
                                <h3 className="text-[15px] font-medium text-[#151517] group-hover:text-[#8E6F18] transition-colors leading-snug truncate">
                                  {lesson.id}. {title}
                                </h3>
                                <p className="text-xs text-[#6E6E73] truncate">
                                  {subtitle}
                                </p>
                              </div>
                            </div>

                            <span className="shrink-0 rounded-full border border-[#D4D4D8] bg-white px-4 py-1.5 text-xs font-medium text-[#3C3C43] group-hover:border-[#D4AF37] group-hover:text-[#151517] whitespace-nowrap transition-colors">
                              Incomplete
                            </span>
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
      <Footer />
    </div>
  );
}
