import type { PracticeSession } from "@/datastore/sessionstorage";
import type { AnalyticsSnapshot } from "./types";
import { aggregateHandInsights } from "@/lib/practiceSessions/handinsights";
import { buildWeakAreas } from "@/lib/practiceSessions/weakAreas";
import { buildSheetGuidance } from "@/lib/practiceSessions/sheetguidance";

function ymdLocal(ts: number): string {
  const d = new Date(ts);
  const y = d.getFullYear();
  const m = String(d.getMonth() + 1).padStart(2, "0");
  const day = String(d.getDate()).padStart(2, "0");
  return `${y}-${m}-${day}`;
}

/** Days with at least one session ending that local day, anchored to today or yesterday (DST-safe). */
function computeStreakFromSessions(endedAts: number[]): number {
  if (endedAts.length === 0) return 0;
  const daySet = new Set(endedAts.map((t) => ymdLocal(t)));

  const today = ymdLocal(Date.now());
  const yestDate = new Date();
  yestDate.setDate(yestDate.getDate() - 1);
  const yesterday = ymdLocal(yestDate.getTime());

  const anchor = daySet.has(today) ? today : daySet.has(yesterday) ? yesterday : null;
  if (!anchor) return 0;

  let streak = 0;
  const cursor = new Date(`${anchor}T12:00:00`);
  while (daySet.has(ymdLocal(cursor.getTime()))) {
    streak++;
    cursor.setDate(cursor.getDate() - 1);
  }
  return streak;
}

/** Deterministic snapshot from persisted practice sessions (no new writes). */
export function buildAnalyticsSnapshot(sessions: PracticeSession[]): AnalyticsSnapshot {
  const sorted = [...sessions].sort((a, b) => b.endedAt - a.endedAt);
  const sessionCount = sorted.length;

  const streakDays = computeStreakFromSessions(sorted.map((s) => s.endedAt));

  const recentScores = sorted.slice(0, 12).map((s) => ({
    at: new Date(s.endedAt).toISOString(),
    score: s.performance.score,
    title: s.lesson.title,
    attempts: s.performance.attempts,
  }));

  const byLesson: Record<string, { sum: number; n: number }> = {};
  for (const s of sorted) {
    const key = `${s.lesson.source} · ${s.lesson.title}`;
    if (!byLesson[key]) byLesson[key] = { sum: 0, n: 0 };
    byLesson[key].sum += s.performance.score;
    byLesson[key].n += 1;
  }

  const scoresByLesson: Record<string, { avgScore: number; sessions: number }> = {};
  for (const [k, v] of Object.entries(byLesson)) {
    scoresByLesson[k] = { avgScore: Math.round(v.sum / v.n), sessions: v.n };
  }

  const overallAvgScore =
    sessionCount > 0
      ? Math.round(
          sorted.reduce((acc, s) => acc + s.performance.score, 0) / sessionCount
        )
      : 0;

  const totalPracticeMinutes =
    Math.round(sorted.reduce((acc, s) => acc + s.durationSec, 0) / 60) || 0;

  const lastSessionAt =
    sorted[0] != null ? new Date(sorted[0].endedAt).toISOString() : null;

  const last7 = sorted.slice(0, 7);
  const prior = sorted.slice(7);
  const prevAvg =
    prior.length > 0
      ? Math.round(
          prior.reduce((a, s) => a + s.performance.score, 0) / prior.length
        )
      : null;

  const recentAvgScore =
    last7.length > 0
      ? Math.round(
          last7.reduce((a, s) => a + s.performance.score, 0) / last7.length
        )
      : overallAvgScore;

  const handInsights = aggregateHandInsights(sorted);
  const weakAreas = buildWeakAreas(sorted, handInsights);
  const sheetGuidance = buildSheetGuidance(weakAreas, sessionCount);

  // Real session count within the last calendar week — distinct from "last7"
  // above, which is the 7 most recent sessions regardless of date and exists
  // only to compute recentAvgScore.
  const sevenDaysAgoMs = Date.now() - 7 * 86400000;
  const sessionsLast7Days = sorted.filter((s) => s.endedAt >= sevenDaysAgoMs).length;

  // Average session length, not total — "totalPracticeMinutes" above is the
  // lifetime sum and isn't meant for a week-over-week comparison.
  const recentAvgPracticeMinutes =
    last7.length > 0
      ? Math.round(last7.reduce((a, s) => a + s.durationSec, 0) / last7.length / 60)
      : 0;
  const previousAvgPracticeMinutes =
    prior.length > 0
      ? Math.round(prior.reduce((a, s) => a + s.durationSec, 0) / prior.length / 60)
      : null;

  return {
    generatedAt: new Date().toISOString(),
    sessionCount,
    streakDays,
    recentScores,
    scoresByLesson,
    overallAvgScore,
    recentAvgScore,
    totalPracticeMinutes,
    lastSessionAt,
    previousPeriodAvgScore: prevAvg,
    handInsights,
    weakAreas,
    sheetGuidance,
    sessionsLast7Days,
    recentAvgPracticeMinutes,
    previousAvgPracticeMinutes,
  };
}