/* eslint-disable @typescript-eslint/no-explicit-any */
import { getSupabaseBrowserClient } from "@/lib/supabase/browserclient";
import { computeTrophy, type LessonScoreRecord, type TrophyTier } from "@/types/keynata";

export const LOCAL_SCORE_PREFIX = "keynata_score:";
const LOCAL_DAILY_GOAL_KEY = "keynata_daily_goal_v1";

export const UNIT_CODES_30: string[] = [
  "1A", "1B", "1C", "1D", "1E",
  "2A", "2B", "2C", "2D", "2E",
  "3A", "3B", "3C", "3D", "3E",
  "4A", "4B", "4C", "4D", "4E",
  "5A", "5B", "5C", "5D", "5E",
  "6A", "6B", "6C", "6D", "6E",
];

export function fkidToUnitCode(fkid: string | number, fallbackIndex = 0): string {
  const num = Number(fkid);
  if (Number.isFinite(num) && num >= 1 && num <= UNIT_CODES_30.length) {
    return UNIT_CODES_30[num - 1];
  }
  return UNIT_CODES_30[fallbackIndex] ?? String(fkid);
}

export function unitCodeToLevel(code: string): number {
  const match = /^(\d+)[A-E]/i.exec(code.trim());
  return match ? Math.min(6, Math.max(1, Number(match[1]))) : 1;
}

export interface DailyPracticeGoalData {
  dailyGoalMinutes: number;
  currentStreakDays: number;
  bestStreakDays: number;
  lastPracticeDate: string | null;
  challengeTickets: number;
}

const DEFAULT_DAILY_GOAL: DailyPracticeGoalData = {
  dailyGoalMinutes: 15,
  currentStreakDays: 0,
  bestStreakDays: 0,
  lastPracticeDate: null,
  challengeTickets: 0,
};

function normalizeScoreRecord(key: string, raw: any): LessonScoreRecord | null {
  if (!raw || typeof raw !== "object") return null;
  const lessonUid = String(raw.lesson_uid ?? raw.lessonUid ?? key.replace(LOCAL_SCORE_PREFIX, ""));
  if (!lessonUid) return null;
  const highScore = Number(raw.high_score ?? raw.highScore ?? 0) || 0;
  const lastScore = Number(raw.last_score ?? raw.lastScore ?? highScore) || 0;
  const trophy: TrophyTier =
    raw.trophy && ["none", "bronze", "silver", "gold"].includes(raw.trophy)
      ? raw.trophy
      : computeTrophy(highScore);
  const category = raw.category ?? "method_lesson";

  return {
    lesson_uid: lessonUid,
    fkid: String(raw.fkid ?? "1"),
    lesson_id: String(raw.lesson_id ?? raw.lessonId ?? "1"),
    category,
    high_score: highScore,
    last_score: lastScore,
    play_count: Number(raw.play_count ?? raw.playCount ?? 1) || 1,
    trophy,
    completed: Boolean(raw.completed ?? highScore >= 80),
    best_tempo_bpm: Number(raw.best_tempo_bpm ?? raw.bestTempoBpm ?? 100) || 100,
    updated_at: raw.updated_at ?? raw.updatedAt ?? new Date().toISOString(),
  };
}

export function readLocalLessonScores(): Record<string, LessonScoreRecord> {
  if (typeof window === "undefined") return {};
  const result: Record<string, LessonScoreRecord> = {};
  try {
    for (let i = 0; i < localStorage.length; i++) {
      const k = localStorage.key(i);
      if (!k || !k.startsWith(LOCAL_SCORE_PREFIX)) continue;
      const rawStr = localStorage.getItem(k);
      if (!rawStr) continue;
      try {
        const parsed = JSON.parse(rawStr);
        const norm = normalizeScoreRecord(k, parsed);
        if (norm) result[norm.lesson_uid] = norm;
      } catch {
        // Ignore malformed local score entry
      }
    }
  } catch {
    // localStorage unavailable
  }
  return result;
}

export function writeLocalLessonScore(record: LessonScoreRecord): LessonScoreRecord {
  const high = Math.max(0, Math.min(100, Math.round(record.high_score)));
  const last = Math.max(0, Math.min(100, Math.round(record.last_score)));
  let merged: LessonScoreRecord = {
    ...record,
    high_score: high,
    last_score: last,
    trophy: computeTrophy(high),
    completed: Boolean(record.completed || high >= 80),
    updated_at: new Date().toISOString(),
  };

  if (typeof window !== "undefined") {
    try {
      const existingRaw = localStorage.getItem(`${LOCAL_SCORE_PREFIX}${record.lesson_uid}`);
      if (existingRaw) {
        const existing = normalizeScoreRecord(record.lesson_uid, JSON.parse(existingRaw));
        if (existing) {
          const bestHigh = Math.max(existing.high_score, high);
          merged = {
            ...merged,
            high_score: bestHigh,
            play_count: Math.max(existing.play_count, record.play_count),
            trophy: computeTrophy(bestHigh),
            completed: Boolean(existing.completed || merged.completed || bestHigh >= 80),
            best_tempo_bpm: Math.max(existing.best_tempo_bpm, record.best_tempo_bpm),
          };
        }
      }
      localStorage.setItem(`${LOCAL_SCORE_PREFIX}${record.lesson_uid}`, JSON.stringify(merged));
    } catch {
      // Ignore storage quota errors
    }
  }
  return merged;
}

export function findMatchingScoreRecord(
  scoreMap: Map<string, LessonScoreRecord>,
  category: "method_lesson" | "technique_lesson",
  fkid: string,
  lessonId: string,
  source?: string
): LessonScoreRecord | undefined {
  const candidates = [
    source ? `${source}-${lessonId}` : "",
    `${category}:${fkid}:${lessonId}`,
    `${category === "method_lesson" ? "method" : "technique"}-${fkid}-${lessonId}`,
    `${fkid}-${lessonId}`,
  ].filter(Boolean);

  for (const key of candidates) {
    const found = scoreMap.get(key);
    if (found) return found;
  }

  for (const rec of scoreMap.values()) {
    if (
      rec.category === category &&
      String(rec.fkid) === String(fkid) &&
      String(rec.lesson_id) === String(lessonId)
    ) {
      return rec;
    }
  }
  return undefined;
}

export async function getUserProgress(userId: string | undefined) {
  if (!userId) return [];
  try {
    const { data, error } = await getSupabaseBrowserClient()
      .from("user_progress")
      .select("*")
      .eq("user_id", userId);
    if (error) return [];
    return data ?? [];
  } catch {
    return [];
  }
}

export async function upsertProgress(
  userId: string,
  fkid: string,
  lessonId: string,
  completed: boolean
) {
  const { error } = await getSupabaseBrowserClient()
    .from("user_progress")
    .upsert(
      {
        user_id: userId,
        fkid,
        lesson_id: lessonId,
        completed,
        completed_at: completed ? new Date().toISOString() : null,
      },
      { onConflict: "user_id,fkid,lesson_id" }
    );
  if (error) throw error;
}

export async function getUserTechniqueProgress(userId: string | undefined) {
  if (!userId) return [];
  try {
    const { data, error } = await getSupabaseBrowserClient()
      .from("technique_progress")
      .select("*")
      .eq("user_id", userId);
    if (error) return [];
    return data ?? [];
  } catch {
    return [];
  }
}

export async function upsertTechniqueProgress(
  userId: string,
  fkid: string,
  lessonId: string,
  completed: boolean
) {
  await getSupabaseBrowserClient().from("technique_progress").upsert(
    {
      user_id: userId,
      fkid,
      lesson_id: lessonId,
      completed,
      completed_at: completed ? new Date().toISOString() : null,
      updated_at: new Date().toISOString(),
    },
    { onConflict: "user_id,fkid,lesson_id" }
  );
}

export async function getUserUnitProgress(userId: string | undefined) {
  if (!userId) return [];
  try {
    const { data, error } = await getSupabaseBrowserClient()
      .from("user_unit_progress")
      .select("*")
      .eq("user_id", userId);
    if (error) return [];
    return data ?? [];
  } catch {
    return [];
  }
}

// fkid is the single unit key — no more unit_id
export async function unlockUnit(userId: string, fkid: string) {
  const { error } = await getSupabaseBrowserClient()
    .from("user_unit_progress")
    .upsert(
      {
        user_id: userId,
        fkid,
        unlocked: true,
        last_accessed: new Date().toISOString(),
      },
      { onConflict: "user_id,fkid" }
    );
  if (error) throw error;
}

export async function markUnitCompleted(userId: string, fkid: string) {
  const { error } = await getSupabaseBrowserClient()
    .from("user_unit_progress")
    .upsert(
      {
        user_id: userId,
        fkid,
        unlocked: true,
        completed: true,
        last_accessed: new Date().toISOString(),
      },
      { onConflict: "user_id,fkid" }
    );
  if (error) throw error;
}

export async function getUserTechniqueUnitProgress(userId: string | undefined) {
  if (!userId) return [];
  try {
    const { data, error } = await getSupabaseBrowserClient()
      .from("technique_unit_progress")
      .select("*")
      .eq("user_id", userId);
    if (error) return [];
    return data ?? [];
  } catch {
    return [];
  }
}

export async function unlockTechniqueUnit(userId: string, fkid: string) {
  try {
    await getSupabaseBrowserClient().from("technique_unit_progress").upsert(
      { user_id: userId, fkid, unlocked: true, last_accessed: new Date().toISOString() },
      { onConflict: "user_id,fkid" }
    );
  } catch {
    // Graceful no-op
  }
}

export async function markTechniqueUnitCompleted(userId: string, fkid: string) {
  try {
    await getSupabaseBrowserClient().from("technique_unit_progress").upsert(
      { user_id: userId, fkid, completed: true, unlocked: true },
      { onConflict: "user_id,fkid" }
    );
  } catch {
    // Graceful no-op
  }
}

export async function getUserLessonScores(
  userId: string | undefined
): Promise<LessonScoreRecord[]> {
  if (!userId) return [];
  try {
    const { data, error } = await getSupabaseBrowserClient()
      .from("lesson_scores")
      .select("*")
      .eq("user_id", userId);
    if (error || !data) return [];
    return data
      .map((row: any) => normalizeScoreRecord(row.lesson_uid ?? "", row))
      .filter((r: LessonScoreRecord | null): r is LessonScoreRecord => r !== null);
  } catch {
    return [];
  }
}

export async function upsertLessonScore(
  userId: string | null | undefined,
  record: LessonScoreRecord
): Promise<void> {
  const merged = writeLocalLessonScore(record);
  if (!userId) return;

  try {
    await getSupabaseBrowserClient()
      .from("lesson_scores")
      .upsert(
        {
          user_id: userId,
          lesson_uid: merged.lesson_uid,
          fkid: merged.fkid,
          lesson_id: merged.lesson_id,
          category: merged.category,
          high_score: merged.high_score,
          last_score: merged.last_score,
          play_count: merged.play_count,
          trophy: merged.trophy,
          completed: merged.completed,
          best_tempo_bpm: merged.best_tempo_bpm,
          updated_at: merged.updated_at ?? new Date().toISOString(),
        },
        { onConflict: "user_id,lesson_uid" }
      );
  } catch {
    // Gracefully no-op if lesson_scores table is unavailable
  }
}

function readLocalDailyGoal(userId?: string | null): DailyPracticeGoalData {
  if (typeof window === "undefined") return { ...DEFAULT_DAILY_GOAL };
  try {
    const raw = localStorage.getItem(`${LOCAL_DAILY_GOAL_KEY}:${userId ?? "guest"}`);
    if (!raw) return { ...DEFAULT_DAILY_GOAL };
    return { ...DEFAULT_DAILY_GOAL, ...JSON.parse(raw) };
  } catch {
    return { ...DEFAULT_DAILY_GOAL };
  }
}

function writeLocalDailyGoal(userId: string | null | undefined, data: DailyPracticeGoalData) {
  if (typeof window === "undefined") return;
  try {
    localStorage.setItem(`${LOCAL_DAILY_GOAL_KEY}:${userId ?? "guest"}`, JSON.stringify(data));
  } catch {
    // Ignore
  }
}

export async function getDailyPracticeGoal(
  userId?: string | null
): Promise<DailyPracticeGoalData> {
  const local = readLocalDailyGoal(userId);
  if (!userId) return local;

  try {
    const { data, error } = await getSupabaseBrowserClient()
      .from("daily_practice_goals")
      .select("*")
      .eq("user_id", userId)
      .maybeSingle();

    if (error || !data) return local;

    const merged: DailyPracticeGoalData = {
      dailyGoalMinutes: Number(data.daily_goal_minutes ?? local.dailyGoalMinutes) || 15,
      currentStreakDays: Math.max(
        Number(data.current_streak_days ?? 0),
        local.currentStreakDays
      ),
      bestStreakDays: Math.max(Number(data.best_streak_days ?? 0), local.bestStreakDays),
      lastPracticeDate: data.last_practice_date ?? local.lastPracticeDate,
      challengeTickets: Math.max(Number(data.challenge_tickets ?? 0), local.challengeTickets),
    };
    writeLocalDailyGoal(userId, merged);
    return merged;
  } catch {
    return local;
  }
}

export async function upsertDailyPracticeGoal(
  userId: string | null | undefined,
  patch: Partial<DailyPracticeGoalData>
): Promise<DailyPracticeGoalData> {
  const current = readLocalDailyGoal(userId);
  const next: DailyPracticeGoalData = { ...current, ...patch };
  writeLocalDailyGoal(userId, next);

  if (userId) {
    try {
      await getSupabaseBrowserClient()
        .from("daily_practice_goals")
        .upsert(
          {
            user_id: userId,
            daily_goal_minutes: next.dailyGoalMinutes,
            current_streak_days: next.currentStreakDays,
            best_streak_days: next.bestStreakDays,
            last_practice_date: next.lastPracticeDate,
            challenge_tickets: next.challengeTickets,
            updated_at: new Date().toISOString(),
          },
          { onConflict: "user_id" }
        );
    } catch {
      // Graceful fallback if table unavailable
    }
  }
  return next;
}
