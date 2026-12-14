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
  getUserTechniqueProgress,
  getUserTechniqueUnitProgress,
  markTechniqueUnitCompleted,
  readLocalLessonScores,
  unitCodeToLevel,
  unlockTechniqueUnit,
  upsertLessonScore,
  upsertTechniqueProgress,
} from "./progressService";

const LOCAL_TECH_DONE_KEY = "keynata_technique_completed_v1";

type User = { id: string };
type TechLesson = {
  id: string;
  lessontitle?: string;
  completed?: boolean;
  highScore?: number;
  lastScore?: number;
  trophy?: TrophyTier;
  [key: string]: any;
};
type TechUnit = {
  fkid: string;
  code?: string;
  levelNumber?: number;
  bookTitle?: string;
  description?: string;
  unitlessons: TechLesson[];
  [key: string]: any;
};
type TechUnitStatus = {
  fkid: string;
  unlocked: boolean;
  completed: boolean;
  last_accessed?: string | null;
};

type TrophyStats = {
  gold: number;
  silver: number;
  bronze: number;
  totalEarned: number;
  totalLessons: number;
};

type TechniquesContextType = {
  techniques: TechUnit[];
  unitStatus: Record<string, { unlocked: boolean; completed: boolean }>;
  loading: boolean;
  error: string | null;
  completeLesson: (fkid: string, lessonId: string) => Promise<void>;
  isCompleted: (fkid: string, lessonId: string) => boolean;
  isUnitComplete: (fkid: string) => boolean;
  getUnitProgress: (fkid: string) => number;
  accessUnit: (fkid: string) => Promise<void>;
  getOverallProgress: () => number;
  getTrophyStats: () => TrophyStats;
  refreshProgress: () => Promise<void>;
};

const TechniquesContext = createContext<TechniquesContextType | undefined>(undefined);

function readLocalTechDone(): Record<string, boolean> {
  if (typeof window === "undefined") return {};
  try {
    const raw = localStorage.getItem(LOCAL_TECH_DONE_KEY);
    return raw ? JSON.parse(raw) : {};
  } catch {
    return {};
  }
}

function writeLocalTechDone(fkid: string, lessonId: string, done: boolean) {
  if (typeof window === "undefined") return;
  try {
    const map = readLocalTechDone();
    map[`${fkid}:${lessonId}`] = done;
    localStorage.setItem(LOCAL_TECH_DONE_KEY, JSON.stringify(map));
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

export function TechniquesProvider({ children }: { children: ReactNode }) {
  const { user } = useAuth() as unknown as { user: User | null };
  const [techniques, setTechniques] = useState<TechUnit[]>([]);
  const [progressMap, setProgressMap] = useState<Record<string, Record<string, boolean>>>({});
  const [unitStatus, setUnitStatus] = useState<
    Record<string, { unlocked: boolean; completed: boolean }>
  >({});
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const techniquesRef = useRef<TechUnit[]>([]);
  techniquesRef.current = techniques;
  const progressMapRef = useRef<Record<string, Record<string, boolean>>>({});
  progressMapRef.current = progressMap;
  const loadSeqRef = useRef(0);

  const loadAll = useCallback(
    async (isCancelled?: () => boolean) => {
      const seq = ++loadSeqRef.current;
      const stale = () => Boolean(isCancelled?.()) || loadSeqRef.current !== seq;

      try {
        setError(null);
        const res = await fetch("/techniques.json", { cache: "no-store" });
        if (stale()) return;
        if (!res.ok) {
          throw new Error(`Failed to load /techniques.json (${res.status})`);
        }
        const data = await res.json();
        if (stale()) return;
        const rawUnits: TechUnit[] = data.Techniques ?? [];

        const localScores = readLocalLessonScores();
        const localDoneMap = readLocalTechDone();

        let progressRows: any[] = [];
        let unitRows: TechUnitStatus[] = [];
        let lessonScoresData: LessonScoreRecord[] = [];

        if (user?.id) {
          [progressRows, unitRows, lessonScoresData] = await Promise.all([
            getUserTechniqueProgress(user.id),
            getUserTechniqueUnitProgress(user.id),
            getUserLessonScores(user.id),
          ]);
          if (stale()) return;
        }

        const scoreMap = buildScoreMap(lessonScoresData, localScores);

        const map: Record<string, Record<string, boolean>> = {};
        progressRows.forEach((row: any) => {
          const fk = String(row.fkid);
          if (!map[fk]) map[fk] = {};
          map[fk][String(row.lesson_id)] = Boolean(row.completed);
        });

        const mergedUnits: TechUnit[] = rawUnits.map((unit, idx) => {
          const fkid = String(unit.fkid ?? idx + 1);
          const code = unit.code ?? fkidToUnitCode(fkid, idx);
          if (!map[fkid]) map[fkid] = {};

          const unitlessons = (unit.unitlessons ?? []).map((lesson) => {
            const lid = String(lesson.id);
            const scoreRec = findMatchingScoreRecord(
              scoreMap,
              "technique_lesson",
              fkid,
              lid,
              lesson.source
            );
            const dbDone = map[fkid][lid] === true;
            const localDone = localDoneMap[`${fkid}:${lid}`] === true;
            const completed = Boolean(dbDone || scoreRec?.completed || localDone);
            if (completed) map[fkid][lid] = true;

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
          });

          return {
            ...unit,
            fkid,
            code,
            levelNumber: unit.levelNumber ?? unitCodeToLevel(code),
            bookTitle: unit.bookTitle ?? `Technique ${code}`,
            description: unit.description ?? `Technical mastery drills for ${code}.`,
            unitlessons,
          };
        });

        if (stale()) return;
        setTechniques(mergedUnits);
        setProgressMap(map);

        const status: Record<string, { unlocked: boolean; completed: boolean }> = {};
        mergedUnits.forEach((u, idx) => {
          const record = unitRows.find((r) => String(r.fkid) === String(u.fkid));
          const allDone =
            u.unitlessons.length > 0 &&
            u.unitlessons.every((l) => Boolean(l.completed) || (l.highScore ?? 0) >= 80);
          const prevUnit = idx > 0 ? mergedUnits[idx - 1] : null;
          const prevAllDone =
            Boolean(prevUnit?.unitlessons.length) &&
            prevUnit!.unitlessons.every((l) => Boolean(l.completed) || (l.highScore ?? 0) >= 80);
          status[u.fkid] = {
            unlocked: record?.unlocked ?? (idx === 0 || allDone || prevAllDone),
            completed: Boolean(record?.completed || allDone),
          };
        });
        setUnitStatus(status);

        if (
          user?.id &&
          mergedUnits[0] &&
          !unitRows.find((r) => String(r.fkid) === String(mergedUnits[0].fkid))
        ) {
          await unlockTechniqueUnit(user.id, mergedUnits[0].fkid);
        }
      } catch (err) {
        if (!stale()) {
          setError(err instanceof Error ? err.message : String(err));
        }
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
    setUnitStatus((prev) => ({
      ...prev,
      [fkid]: { unlocked: true, completed: prev[fkid]?.completed ?? false },
    }));
    if (!user?.id) return;
    if (unitStatus[fkid]?.unlocked) return;
    await unlockTechniqueUnit(user.id, fkid);
  };

  const completeLesson = async (fkid: string, lessonId: string) => {
    const fk = String(fkid);
    const lid = String(lessonId);
    writeLocalTechDone(fk, lid, true);

    const targetUnit = techniquesRef.current.find((u) => String(u.fkid) === fk);
    const targetLesson = targetUnit?.unitlessons.find(
      (l) => String(l.id) === lid
    );
    const uid = targetLesson?.source
      ? `${targetLesson.source}-${lid}`
      : `technique-${fk}-${lid}`;

    await upsertLessonScore(user?.id, {
      lesson_uid: uid,
      fkid: fk,
      lesson_id: lid,
      category: "technique_lesson",
      high_score: Math.max(targetLesson?.highScore ?? 0, 100),
      last_score: 100,
      play_count: 1,
      trophy: "gold",
      completed: true,
      best_tempo_bpm: targetLesson?.bpm ?? 100,
    });

    if (user?.id) {
      await upsertTechniqueProgress(user.id, fk, lid, true);
    }

    const updatedMap = {
      ...progressMapRef.current,
      [fk]: { ...(progressMapRef.current[fk] ?? {}), [lid]: true },
    };
    setProgressMap(updatedMap);
    setTechniques((prev) =>
      prev.map((u) =>
        String(u.fkid) === fk
          ? {
              ...u,
              unitlessons: u.unitlessons.map((l) =>
                String(l.id) === lid
                  ? {
                      ...l,
                      completed: true,
                      highScore: Math.max(l.highScore ?? 0, 100),
                      trophy: "gold",
                    }
                  : l
              ),
            }
          : u
      )
    );

    const totalLessons = targetUnit?.unitlessons.length ?? 0;
    const completedLessons =
      targetUnit?.unitlessons.filter(
        (l) =>
          updatedMap[fk]?.[String(l.id)] ||
          Boolean(l.completed) ||
          (l.highScore ?? 0) >= 80
      ).length ?? 0;
    const allDone = totalLessons > 0 && completedLessons === totalLessons;

    if (allDone) {
      if (user?.id) {
        await markTechniqueUnitCompleted(user.id, fk);
      }

      const idx = techniquesRef.current.findIndex((u) => String(u.fkid) === fk);
      const nextUnit = techniquesRef.current[idx + 1];
      if (nextUnit && user?.id) await unlockTechniqueUnit(user.id, nextUnit.fkid);

      setUnitStatus((prev) => ({
        ...prev,
        [fk]: { unlocked: true, completed: true },
        ...(nextUnit ? { [nextUnit.fkid]: { unlocked: true, completed: false } } : {}),
      }));
    }
  };

  const isCompleted = (fkid: string, lessonId: string) =>
    progressMap[String(fkid)]?.[String(lessonId)] === true;

  const isDrillDone = (fkidStr: string, lesson: TechLesson) =>
    isCompleted(fkidStr, String(lesson.id)) ||
    Boolean(lesson.completed) ||
    (lesson.highScore ?? 0) >= 80;

  const isUnitComplete = (fkid: string) => {
    const fk = String(fkid);
    const unit = techniques.find((u) => String(u.fkid) === fk);
    if (!unit?.unitlessons?.length) return false;
    return unit.unitlessons.every((l) => isDrillDone(fk, l));
  };

  const getUnitProgress = (fkid: string) => {
    const fk = String(fkid);
    const unit = techniques.find((u) => String(u.fkid) === fk);
    if (!unit?.unitlessons?.length) return 0;
    const done = unit.unitlessons.filter((l) => isDrillDone(fk, l)).length;
    return Math.round((done / unit.unitlessons.length) * 100);
  };

  const getOverallProgress = () => {
    let total = 0;
    let done = 0;
    techniques.forEach((unit) => {
      const fk = String(unit.fkid);
      unit.unitlessons.forEach((lesson) => {
        total += 1;
        if (isDrillDone(fk, lesson)) done += 1;
      });
    });
    if (!total) return 0;
    return Math.round((done / total) * 100);
  };

  const getTrophyStats = (): TrophyStats => {
    const all = techniques.flatMap((u) => u.unitlessons);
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
    <TechniquesContext.Provider
      value={{
        techniques,
        unitStatus,
        loading,
        error,
        completeLesson,
        isCompleted,
        isUnitComplete,
        getUnitProgress,
        accessUnit,
        getOverallProgress,
        getTrophyStats,
        refreshProgress,
      }}
    >
      {children}
    </TechniquesContext.Provider>
  );
}

export const useTechniques = () => {
  const ctx = useContext(TechniquesContext);
  if (!ctx) throw new Error("useTechniques must be used inside TechniquesProvider");
  return ctx;
};
