/* eslint-disable @typescript-eslint/no-explicit-any */
"use client";
import {
  createContext,
  useCallback,
  useContext,
  useEffect,
  useRef,
  useState,
  type ReactNode,
} from "react";
import { useAuth } from "../Authsegment";
import { computeTrophy, type LessonScoreRecord, type TrophyTier } from "@/types/keynata";
import {
  findMatchingScoreRecord,
  fkidToUnitCode,
  getUserLessonScores,
  getUserProgress,
  getUserUnitProgress,
  markUnitCompleted,
  readLocalLessonScores,
  unitCodeToLevel,
  unlockUnit,
  upsertLessonScore,
  upsertProgress,
} from "./progressService";

const LOCAL_METHOD_DONE_KEY = "keynata_method_completed_v1";

type User = { id: string };
type Lesson = {
  id: string;
  lessontitle: string;
  completed?: boolean;
  highScore?: number;
  lastScore?: number;
  trophy?: TrophyTier;
  [key: string]: any;
};
type Unit = {
  fkid: string;
  unitlessons: Lesson[];
  code?: string;
  levelNumber?: number;
  bookTitle?: string;
  description?: string;
  [key: string]: any;
};
type TopLesson = {
  id: string;
  fkid: string;
  title: string;
  description?: string;
  imageUrl?: string;
  unlocked: boolean;
  completed: boolean;
  last_accessed?: string | null;
  [key: string]: any;
};

type TrophyStats = {
  gold: number;
  silver: number;
  bronze: number;
  totalEarned: number;
  totalLessons: number;
};

type LessonsContextType = {
  lessons: Unit[];
  topLessons: TopLesson[];
  loading: boolean;
  error: string | null;
  markComplete: (fkid: string, lessonId: string) => Promise<void>;
  markIncomplete: (fkid: string, lessonId: string) => Promise<void>;
  getUnitProgress: (fkid: string) => number;
  getOverallProgress: () => number;
  accessUnit: (fkid: string) => Promise<void>;
  getTrophyStats: () => TrophyStats;
  refreshProgress: () => Promise<void>;
};

const LessonsContext = createContext<LessonsContextType | undefined>(undefined);

function isMethodLessonDone(l: Lesson): boolean {
  return Boolean(l.completed) || (l.highScore ?? 0) >= 80;
}

function readLocalMethodDone(): Record<string, boolean> {
  if (typeof window === "undefined") return {};
  try {
    const raw = localStorage.getItem(LOCAL_METHOD_DONE_KEY);
    return raw ? JSON.parse(raw) : {};
  } catch {
    return {};
  }
}

function writeLocalMethodDone(fkid: string, lessonId: string, done: boolean) {
  if (typeof window === "undefined") return;
  try {
    const map = readLocalMethodDone();
    map[`${fkid}:${lessonId}`] = done;
    localStorage.setItem(LOCAL_METHOD_DONE_KEY, JSON.stringify(map));
  } catch {
    // ignore
  }
}

function buildScoreMap(
  dbScores: LessonScoreRecord[],
  localScores: Record<string, LessonScoreRecord>
): Map<string, LessonScoreRecord> {
  const map = new Map<string, LessonScoreRecord>();
  for (const [k, rec] of Object.entries(localScores)) {
    map.set(k, rec);
    map.set(rec.lesson_uid, rec);
  }
  for (const rec of dbScores) {
    const existing = map.get(rec.lesson_uid);
    if (!existing || rec.high_score >= existing.high_score) {
      map.set(rec.lesson_uid, rec);
    }
  }
  return map;
}

function normalizeUnitsWithTopLessons(rawUnits: any[], rawTop: any[]): TopLesson[] {
  const topByFkid = new Map<string, any>();
  for (const t of rawTop ?? []) {
    topByFkid.set(String(t.fkid), t);
  }

  return (rawUnits ?? []).map((u, idx) => {
    const fkid = String(u.fkid ?? idx + 1);
    const existing = topByFkid.get(fkid);
    const code = u.code ?? existing?.code ?? existing?.title ?? fkidToUnitCode(fkid, idx);
    return {
      ...(existing ?? {}),
      id: existing?.id ?? fkid,
      fkid,
      code,
      levelNumber: u.levelNumber ?? existing?.levelNumber ?? unitCodeToLevel(code),
      title: existing?.title ?? code,
      bookTitle: u.bookTitle ?? existing?.bookTitle ?? `Method ${code}`,
      description:
        u.description ??
        existing?.description ??
        `Structured Keynata Method curriculum for ${code}.`,
      imageUrl: existing?.imageUrl ?? u.imageUrl ?? "/assets/C1.png",
      unlocked: existing?.unlocked ?? false,
      completed: existing?.completed ?? false,
      last_accessed: existing?.last_accessed ?? null,
    };
  });
}

function mergeLessonsData(
  rawUnits: any[],
  progressRows: any[],
  scoreMap: Map<string, LessonScoreRecord>,
  localDoneMap: Record<string, boolean>
): Unit[] {
  return (rawUnits ?? []).map((unit, idx) => {
    const fkid = String(unit.fkid ?? idx + 1);
    const code = unit.code ?? fkidToUnitCode(fkid, idx);
    return {
      ...unit,
      fkid,
      code,
      levelNumber: unit.levelNumber ?? unitCodeToLevel(code),
      unitlessons: (unit.unitlessons ?? []).map((lesson: any) => {
        const progressRow = progressRows?.find(
          (p) =>
            String(p.fkid) === fkid &&
            String(p.lesson_id) === String(lesson.id)
        );
        const scoreRec = findMatchingScoreRecord(
          scoreMap,
          "method_lesson",
          fkid,
          String(lesson.id),
          lesson.source
        );
        const localDone = Boolean(localDoneMap[`${fkid}:${lesson.id}`]);
        const completed = Boolean(
          progressRow?.completed || scoreRec?.completed || localDone
        );
        const highScore =
          scoreRec?.high_score ??
          (typeof lesson.highScore === "number" ? lesson.highScore : undefined) ??
          (completed ? 100 : undefined);
        const lastScore =
          scoreRec?.last_score ??
          (typeof lesson.lastScore === "number" ? lesson.lastScore : undefined);
        const trophy: TrophyTier =
          scoreRec?.trophy ??
          (highScore !== undefined
            ? computeTrophy(highScore)
            : completed
              ? "gold"
              : "none");

        return {
          ...lesson,
          fkid,
          unitCode: lesson.unitCode ?? code,
          completed,
          highScore,
          lastScore,
          trophy,
        };
      }),
    };
  });
}

export function LessonsProvider({ children }: { children: ReactNode }) {
  const { user } = useAuth() as unknown as { user: User | null };
  const [lessons, setLessons] = useState<Unit[]>([]);
  const [topLessons, setTopLessons] = useState<TopLesson[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const lessonsRef = useRef<Unit[]>([]);
  lessonsRef.current = lessons;
  const loadSeqRef = useRef(0);

  const loadAll = useCallback(
    async (isCancelled?: () => boolean): Promise<Unit[] | null> => {
      const seq = ++loadSeqRef.current;
      const stale = () => Boolean(isCancelled?.()) || loadSeqRef.current !== seq;

      try {
        setError(null);
        const [lessonsRes, topRes] = await Promise.all([
          fetch("/unitLessonsData2.json", { cache: "no-store" }),
          fetch("/topLessons.json", { cache: "no-store" }).catch(() => null),
        ]);

        if (stale()) return null;

        if (!lessonsRes.ok) {
          throw new Error(`Failed to load /unitLessonsData2.json (${lessonsRes.status})`);
        }

        const lessonsData = await lessonsRes.json();
        const topData = topRes && topRes.ok ? await topRes.json() : { topLessons: [] };
        if (stale()) return null;

        const rawUnits = lessonsData.Lessons ?? [];
        const rawTop = topData.topLessons ?? [];

        const localScores = readLocalLessonScores();
        const localDoneMap = readLocalMethodDone();

        if (user?.id) {
          const [unitProgressData, progressData, lessonScoresData] = await Promise.all([
            getUserUnitProgress(user.id),
            getUserProgress(user.id),
            getUserLessonScores(user.id),
          ]);

          if (stale()) return null;

          const scoreMap = buildScoreMap(lessonScoresData, localScores);
          const mergedUnits = mergeLessonsData(
            rawUnits,
            progressData,
            scoreMap,
            localDoneMap
          );
          setLessons(mergedUnits);

          const baseTop = normalizeUnitsWithTopLessons(rawUnits, rawTop);
          const mergedTop = baseTop.map((unitMeta, idx) => {
            const record = unitProgressData?.find(
              (p: any) => String(p.fkid) === String(unitMeta.fkid)
            );
            const matchingUnit = mergedUnits.find(
              (u) => String(u.fkid) === String(unitMeta.fkid)
            );
            const prevUnit = idx > 0 ? mergedUnits[idx - 1] : null;
            const prevAllDone =
              Boolean(prevUnit?.unitlessons.length) &&
              prevUnit!.unitlessons.every(isMethodLessonDone);
            const allDone =
              Boolean(matchingUnit?.unitlessons.length) &&
              matchingUnit!.unitlessons.every(isMethodLessonDone);
            return {
              ...unitMeta,
              unlocked: record?.unlocked ?? (idx === 0 || prevAllDone),
              completed: Boolean(record?.completed || allDone),
              last_accessed: record?.last_accessed ?? null,
            };
          });
          setTopLessons(mergedTop);
          return mergedUnits;
        } else {
          const scoreMap = buildScoreMap([], localScores);
          const mergedUnits = mergeLessonsData(rawUnits, [], scoreMap, localDoneMap);
          setLessons(mergedUnits);

          const baseTop = normalizeUnitsWithTopLessons(rawUnits, rawTop);
          setTopLessons(
            baseTop.map((unitMeta, idx) => {
              const matchingUnit = mergedUnits.find(
                (u) => String(u.fkid) === String(unitMeta.fkid)
              );
              const prevUnit = idx > 0 ? mergedUnits[idx - 1] : null;
              const prevAllDone =
                Boolean(prevUnit?.unitlessons.length) &&
                prevUnit!.unitlessons.every(isMethodLessonDone);
              const allDone =
                Boolean(matchingUnit?.unitlessons.length) &&
                matchingUnit!.unitlessons.every(isMethodLessonDone);
              return {
                ...unitMeta,
                unlocked: idx === 0 || allDone || prevAllDone,
                completed: allDone,
              };
            })
          );
          return mergedUnits;
        }
      } catch (err) {
        if (!stale()) {
          setError(err instanceof Error ? err.message : String(err));
        }
        return null;
      } finally {
        if (!stale()) {
          setLoading(false);
        }
      }
    },
    [user?.id]
  );

  useEffect(() => {
    let cancelled = false;
    void loadAll(() => cancelled);
    return () => {
      cancelled = true;
    };
  }, [loadAll]);

  const accessUnit = async (fkid: string) => {
    setTopLessons((prev) =>
      prev.map((l) =>
        String(l.fkid) === String(fkid) ? { ...l, unlocked: true } : l
      )
    );
    if (user?.id) {
      try {
        await unlockUnit(user.id, fkid);
      } catch {
        // Keep optimistic UI state
      }
    }
  };

  const markComplete = async (fkid: string, lessonId: string) => {
    writeLocalMethodDone(fkid, lessonId, true);

    const targetUnit = lessonsRef.current.find((u) => String(u.fkid) === String(fkid));
    const targetLesson = targetUnit?.unitlessons.find(
      (l) => String(l.id) === String(lessonId)
    );
    const uid = targetLesson?.source
      ? `${targetLesson.source}-${lessonId}`
      : `method-${fkid}-${lessonId}`;

    await upsertLessonScore(user?.id, {
      lesson_uid: uid,
      fkid: String(fkid),
      lesson_id: String(lessonId),
      category: "method_lesson",
      high_score: Math.max(targetLesson?.highScore ?? 0, 100),
      last_score: 100,
      play_count: 1,
      trophy: "gold",
      completed: true,
      best_tempo_bpm: targetLesson?.bpm ?? 100,
    });

    if (user?.id) {
      try {
        await upsertProgress(user.id, fkid, lessonId, true);
      } catch {
        // Ignore DB error if offline
      }
    }

    const freshUnits = (await loadAll()) ?? lessonsRef.current;

    const unitIdx = freshUnits.findIndex((u) => String(u.fkid) === String(fkid));
    const updatedUnit = unitIdx >= 0 ? freshUnits[unitIdx] : undefined;
    const total = updatedUnit?.unitlessons.length ?? 0;
    const doneCount =
      updatedUnit?.unitlessons.filter(
        (l) => isMethodLessonDone(l) || String(l.id) === String(lessonId)
      ).length ?? 0;

    if (total > 0 && doneCount >= total) {
      const nextUnit = unitIdx >= 0 ? freshUnits[unitIdx + 1] : undefined;

      setTopLessons((prev) =>
        prev.map((t) => {
          if (String(t.fkid) === String(fkid)) {
            return { ...t, unlocked: true, completed: true };
          }
          if (nextUnit && String(t.fkid) === String(nextUnit.fkid)) {
            return { ...t, unlocked: true };
          }
          return t;
        })
      );

      if (user?.id) {
        try {
          await markUnitCompleted(user.id, fkid);
          if (nextUnit) {
            await unlockUnit(user.id, nextUnit.fkid);
          }
        } catch {
          // ignore
        }
      }
    }
  };

  const markIncomplete = async (fkid: string, lessonId: string) => {
    writeLocalMethodDone(fkid, lessonId, false);
    setLessons((prev) =>
      prev.map((unit) =>
        String(unit.fkid) === String(fkid)
          ? {
              ...unit,
              unitlessons: unit.unitlessons.map((l) =>
                String(l.id) === String(lessonId) ? { ...l, completed: false } : l
              ),
            }
          : unit
      )
    );
    if (user?.id) {
      try {
        await upsertProgress(user.id, fkid, lessonId, false);
      } catch {
        // ignore
      }
    }
  };

  const getUnitProgress = (fkid: string) => {
    const unit = lessons.find((u) => String(u.fkid) === String(fkid));
    if (!unit?.unitlessons?.length) return 0;
    const done = unit.unitlessons.filter(isMethodLessonDone).length;
    return Math.round((done / unit.unitlessons.length) * 100);
  };

  const getOverallProgress = () => {
    const all = lessons.flatMap((u) => u.unitlessons);
    if (!all.length) return 0;
    const done = all.filter(isMethodLessonDone).length;
    return Math.round((done / all.length) * 100);
  };

  const getTrophyStats = (): TrophyStats => {
    const all = lessons.flatMap((u) => u.unitlessons);
    let gold = 0;
    let silver = 0;
    let bronze = 0;
    for (const l of all) {
      if (l.trophy === "gold") gold += 1;
      else if (l.trophy === "silver") silver += 1;
      else if (l.trophy === "bronze") bronze += 1;
    }
    return {
      gold,
      silver,
      bronze,
      totalEarned: gold + silver + bronze,
      totalLessons: all.length,
    };
  };

  const refreshProgress = useCallback(async () => {
    await loadAll();
  }, [loadAll]);

  return (
    <LessonsContext.Provider
      value={{
        lessons,
        topLessons,
        loading,
        error,
        markComplete,
        markIncomplete,
        getUnitProgress,
        getOverallProgress,
        accessUnit,
        getTrophyStats,
        refreshProgress,
      }}
    >
      {children}
    </LessonsContext.Provider>
  );
}

export const useLessons = () => {
  const ctx = useContext(LessonsContext);
  if (!ctx) throw new Error("useLessons must be used inside LessonsProvider");
  return ctx;
};
