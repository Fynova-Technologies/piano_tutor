/* eslint-disable @typescript-eslint/no-explicit-any */
"use client";

import { useEffect, useMemo, useState } from "react";
import Image from "next/image";
import { useRouter } from "next/navigation";
import {
  Award,
  BookOpen,
  ChevronLeft,
  ChevronRight,
  Clock,
  Flame,
  Printer,
  Target,
  Trophy,
} from "lucide-react";
import SasrReport from "@/features/components/sasrreport";
import ActivityChart from "@/features/components/activitychart";
import { getSessions, type PracticeSession } from "@/datastore/sessionstorage";
import { getMergedPracticeSessions } from "@/lib/practiceSessions/merge";
import { getSupabaseBrowserClient } from "@/lib/supabase/browserclient";
import { useLessons } from "@/utils/userprogress/lessonprogress";
import { useTechniques } from "@/utils/userprogress/techniqueContext";
import {
  getDailyPracticeGoal,
  getUserLessonScores,
  readLocalLessonScores,
  upsertDailyPracticeGoal,
  type DailyPracticeGoalData,
} from "@/utils/userprogress/progressService";
import Footer from "@/features/home/footer";

const supabase = getSupabaseBrowserClient();

type ViewMode = "week" | "month";
type ReportTab = "activity" | "streaks" | "sasr" | "achievements";

const STREAK_MILESTONES = [7, 14, 30, 45, 60];
const GOAL_OPTIONS = [10, 15, 20, 30, 45];

function ymdKey(ts: number): string {
  const d = new Date(ts);
  return `${d.getFullYear()}-${d.getMonth() + 1}-${d.getDate()}`;
}

function ymdSortable(ts: number): string {
  const d = new Date(ts);
  const m = String(d.getMonth() + 1).padStart(2, "0");
  const day = String(d.getDate()).padStart(2, "0");
  return `${d.getFullYear()}-${m}-${day}`;
}

function buildWeeklyActivity(
  sessions: { startedAt: number; performance: { score: number } }[]
) {
  const days = ["Sun", "Mon", "Tue", "Wed", "Thu", "Fri", "Sat"];
  const map: Record<string, { total: number; count: number }> = {};
  days.forEach((d) => (map[d] = { total: 0, count: 0 }));

  const now = new Date();
  const startOfWeek = new Date(now);
  startOfWeek.setDate(now.getDate() - now.getDay());
  startOfWeek.setHours(0, 0, 0, 0);
  const endOfWeek = new Date(startOfWeek);
  endOfWeek.setDate(startOfWeek.getDate() + 7);

  sessions.forEach((s) => {
    const d = new Date(s.startedAt);
    if (d >= startOfWeek && d < endOfWeek) {
      const label = days[d.getDay()];
      map[label].total += s.performance?.score ?? 0;
      map[label].count += 1;
    }
  });

  return days.map((day) => ({
    day,
    score: map[day].count > 0 ? Math.round(map[day].total / map[day].count) : 0,
  }));
}

function buildMonthlyActivity(
  sessions: { startedAt: number; performance: { score: number } }[]
) {
  const months = [
    "Jan", "Feb", "Mar", "Apr", "May", "Jun",
    "Jul", "Aug", "Sep", "Oct", "Nov", "Dec",
  ];
  const map: Record<string, { total: number; count: number }> = {};
  months.forEach((m) => (map[m] = { total: 0, count: 0 }));

  const now = new Date();
  const startOfYear = new Date(now.getFullYear(), 0, 1);

  sessions.forEach((s) => {
    const d = new Date(s.startedAt);
    if (d >= startOfYear) {
      const label = months[d.getMonth()];
      map[label].total += s.performance?.score ?? 0;
      map[label].count += 1;
    }
  });

  return months.map((month) => ({
    month,
    score: map[month].count > 0 ? Math.round(map[month].total / map[month].count) : 0,
  }));
}

function computeStreakMetrics(dayKeys: Set<string>): { current: number; best: number } {
  if (!dayKeys.size) return { current: 0, best: 0 };

  const today = ymdSortable(Date.now());
  const yest = new Date();
  yest.setDate(yest.getDate() - 1);
  const yesterday = ymdSortable(yest.getTime());

  let current = 0;
  const anchor = dayKeys.has(today)
    ? today
    : dayKeys.has(yesterday)
      ? yesterday
      : null;

  if (anchor) {
    const cursor = new Date(`${anchor}T12:00:00`);
    while (dayKeys.has(ymdSortable(cursor.getTime()))) {
      current += 1;
      cursor.setDate(cursor.getDate() - 1);
    }
  }

  const sorted = Array.from(dayKeys).sort();
  let best = 0;
  let run = 0;
  let prev: number | null = null;

  for (const key of sorted) {
    const ts = new Date(`${key}T12:00:00`).getTime();
    if (prev !== null && Math.round((ts - prev) / 86_400_000) === 1) {
      run += 1;
    } else {
      run = 1;
    }
    if (run > best) best = run;
    prev = ts;
  }

  return { current, best };
}

function formatPracticeSource(source?: string): string {
  if (!source) return "Keynata";
  const upper = source.toUpperCase();
  if (upper === "SASR") return "Sight-Reading";
  if (source.toLowerCase() === "library") return "Music Library";
  return source.replace(/^(Method|Technique)-/i, "$1 ");
}

type LevelProgressRow = {
  level: string;
  high_score: number;
  high_points: number;
  last_score: number;
  last_points: number;
  unlocked: boolean;
  updated_at: string;
};

export default function ReportsPage() {
  const router = useRouter();
  const { lessons, getTrophyStats: getMethodTrophies } = useLessons();
  const { techniques, getTrophyStats: getTechTrophies } = useTechniques();

  const [activeTab, setActiveTab] = useState<ReportTab>("activity");
  const [levelProgress, setLevelProgress] = useState<LevelProgressRow[]>([]);
  const [userId, setUserId] = useState<string | null>(null);
  const [viewMode, setViewMode] = useState<ViewMode>("week");
  const [sasrRange, setSasrRange] = useState<"week" | "month">("month");
  const [playedDays, setPlayedDays] = useState<Set<string>>(new Set());
  const [calendarDays, setCalendarDays] = useState<(string | null)[]>([]);
  const [currentDate, setCurrentDate] = useState(new Date());
  const [sessions, setSessions] = useState<PracticeSession[]>([]);
  const [loading, setLoading] = useState(true);
  const [goalData, setGoalData] = useState<DailyPracticeGoalData>({
    dailyGoalMinutes: 15,
    currentStreakDays: 0,
    bestStreakDays: 0,
    lastPracticeDate: null,
    challengeTickets: 0,
  });
  const [libraryTrophyCount, setLibraryTrophyCount] = useState(0);
  const [libraryLearnedCount, setLibraryLearnedCount] = useState(0);

  useEffect(() => {
    let active = true;

    async function loadAllData() {
      try {
        const { data: sessionData } = await supabase.auth.getSession();
        const uid = sessionData.session?.user?.id ?? null;
        if (active) setUserId(uid);

        // Fetch Supabase SASR progress + practice_sessions + local merged sessions
        const [sasrRes, sbSessionsRes, mergedSessions, goal, dbScores] =
          await Promise.all([
            uid
              ? supabase
                  .from("user_sasr_level_progress")
                  .select(
                    "level, high_score, high_points, last_score, last_points, unlocked, updated_at"
                  )
                  .eq("user_id", uid)
              : Promise.resolve({ data: [] as LevelProgressRow[] }),
            uid
              ? supabase
                  .from("practice_sessions")
                  .select("*")
                  .order("started_at", { ascending: false })
              : Promise.resolve({ data: [] as any[] }),
            getMergedPracticeSessions(),
            getDailyPracticeGoal(uid),
            getUserLessonScores(uid ?? undefined),
          ]);

        if (!active) return;

        if (sasrRes?.data) {
          setLevelProgress(sasrRes.data as LevelProgressRow[]);
        }

        const mappedSb: PracticeSession[] = (sbSessionsRes?.data ?? []).map(
          (r: any) => ({
            id: r.id,
            startedAt: new Date(r.started_at).getTime(),
            endedAt: new Date(r.ended_at).getTime(),
            durationSec: r.duration_sec,
            lesson: {
              uid: r.lesson_uid,
              id: r.lesson_id,
              title: r.lesson_title,
              source: r.lesson_source,
            },
            performance: {
              attempts: r.attempts,
              score: r.score,
              accuracy: r.accuracy,
              correctNotes: r.correct_notes,
              incorrectNotes: r.incorrect_notes,
              totalScoreable: r.total_scoreable,
            },
            sessionCategory: r.session_category,
            lessonFile: r.lesson_file,
            tempoBpm: r.tempo_bpm,
            completionStatus: r.completion_status,
            weakAreas: r.weak_areas,
            mistakeEvents: r.mistake_events,
            aiFeedbackSnapshot: r.ai_feedback_snapshot,
            progressMetrics: r.progress_metrics,
          })
        );

        const byId = new Map<string, PracticeSession>();
        for (const s of getSessions()) byId.set(s.id, s);
        for (const s of mergedSessions) byId.set(s.id, s);
        for (const s of mappedSb) byId.set(s.id, s);

        const combined = Array.from(byId.values()).sort(
          (a, b) => b.startedAt - a.startedAt
        );
        setSessions(combined);
        setGoalData(goal);

        const daysSet = new Set<string>();
        combined.forEach((s) => {
          if (s.startedAt) daysSet.add(ymdKey(s.startedAt));
        });
        setPlayedDays(daysSet);

        const localScoreMap = readLocalLessonScores();
        const combinedScores = new Map(Object.entries(localScoreMap));
        for (const rec of dbScores) combinedScores.set(rec.lesson_uid, rec);

        let libTrophies = 0;
        let libLearned = 0;
        for (const rec of combinedScores.values()) {
          if (
            rec.category !== "method_lesson" &&
            rec.category !== "technique_lesson"
          ) {
            if (rec.trophy !== "none") libTrophies += 1;
            if (rec.completed || rec.high_score >= 80) libLearned += 1;
          }
        }
        setLibraryTrophyCount(libTrophies);
        setLibraryLearnedCount(libLearned);
      } finally {
        if (active) setLoading(false);
      }
    }

    void loadAllData();
    return () => {
      active = false;
    };
  }, []);

  useEffect(() => {
    const year = currentDate.getFullYear();
    const month = currentDate.getMonth();
    const firstDayIndex = new Date(year, month, 1).getDay();
    const totalDays = new Date(year, month + 1, 0).getDate();
    const days: (string | null)[] = [];
    for (let i = 0; i < firstDayIndex; i++) days.push(null);
    for (let i = 1; i <= totalDays; i++) {
      const d = new Date(year, month, i);
      days.push(`${d.getFullYear()}-${d.getMonth() + 1}-${d.getDate()}`);
    }
    setCalendarDays(days);
  }, [currentDate]);

  const mostRecentRow = levelProgress.reduce<LevelProgressRow | null>(
    (latest, row) => {
      if (!latest) return row;
      return new Date(row.updated_at) > new Date(latest.updated_at) ? row : latest;
    },
    null
  );
  const lastScore = mostRecentRow?.last_points ?? 0;
  const highScore =
    levelProgress.length > 0
      ? Math.max(...levelProgress.map((row) => row.high_points))
      : 0;

  const activityData =
    viewMode === "week"
      ? buildWeeklyActivity(sessions)
      : buildMonthlyActivity(sessions);

  const sasrSessions = sessions.filter(
    (s) => s.lesson?.source?.toUpperCase() === "SASR"
  );
  const hasSasrData = sasrSessions.length > 0;
  const attempts = sasrSessions.length;

  const sortableDaySet = useMemo(() => {
    const set = new Set<string>();
    sessions.forEach((s) => {
      const ts = s.endedAt || s.startedAt;
      if (ts) set.add(ymdSortable(ts));
    });
    return set;
  }, [sessions]);

  const streakMetrics = useMemo(() => {
    const computed = computeStreakMetrics(sortableDaySet);
    return {
      current: Math.max(computed.current, goalData.currentStreakDays),
      best: Math.max(
        computed.best,
        goalData.bestStreakDays,
        computed.current
      ),
    };
  }, [sortableDaySet, goalData]);

  const totalPracticeMinutes = useMemo(() => {
    const sec = sessions.reduce((acc, s) => acc + (s.durationSec ?? 0), 0);
    return Math.round(sec / 60);
  }, [sessions]);

  const todayMinutes = useMemo(() => {
    const todayStr = ymdSortable(Date.now());
    const sec = sessions
      .filter((s) => ymdSortable(s.endedAt || s.startedAt) === todayStr)
      .reduce((acc, s) => acc + (s.durationSec ?? 0), 0);
    return Math.round(sec / 60);
  }, [sessions]);

  const methodTrophies = getMethodTrophies();
  const techTrophies = getTechTrophies();
  const totalTrophiesEarned =
    methodTrophies.totalEarned + techTrophies.totalEarned + libraryTrophyCount;

  const totalLearned = useMemo(() => {
    const mDone = lessons
      .flatMap((u) => u.unitlessons)
      .filter((l) => l.completed).length;
    const tDone = techniques
      .flatMap((u) => u.unitlessons)
      .filter((l) => l.completed).length;
    return mDone + tDone + libraryLearnedCount;
  }, [lessons, techniques, libraryLearnedCount]);

  const handleGoalUpdate = async (mins: number) => {
    setGoalData((prev) => ({ ...prev, dailyGoalMinutes: mins }));
    const updated = await upsertDailyPracticeGoal(userId, {
      dailyGoalMinutes: mins,
      currentStreakDays: streakMetrics.current,
      bestStreakDays: streakMetrics.best,
    });
    setGoalData(updated);
  };

  const monthLabel = currentDate.toLocaleString("default", {
    month: "long",
    year: "numeric",
  });
  const today = new Date();
  const todayKey = `${today.getFullYear()}-${today.getMonth() + 1}-${today.getDate()}`;

  const tabs: { id: ReportTab; label: string }[] = [
    { id: "activity", label: "My Activity" },
    { id: "streaks", label: "Streaks & Goals" },
    { id: "sasr", label: "Sight-Reading" },
    { id: "achievements", label: "Achievements" },
  ];

  return (
    <>
      <div className="min-h-screen bg-[#F8F6F1] py-8 px-4 sm:px-8 lg:px-14">
        <div className="max-w-7xl mx-auto space-y-6">
          {/* Header + Print Report */}
          <div className="rounded-3xl bg-[#0A0A0B] text-white p-6 sm:p-8 border border-[#D4AF37]/25 shadow-lg">
            <div className="flex flex-col md:flex-row md:items-center justify-between gap-4">
              <div>
                <p className="text-[11px] font-semibold uppercase tracking-[0.22em] text-[#D4AF37]">
                  Progress Reports
                </p>
                <h1 className="font-playfair text-3xl sm:text-4xl font-bold mt-1">
                  Practice & Progress
                </h1>
                <p className="text-sm text-white/65 mt-1">
                  Track your daily practice, sight-reading growth, and trophies.
                </p>
              </div>
              <button
                type="button"
                onClick={() => window.print()}
                className="print:hidden inline-flex items-center justify-center gap-2 rounded-full bg-[#D4AF37]! px-5 py-2.5 text-xs font-bold uppercase tracking-wider text-[#0A0A0B] hover:bg-[#e3c252]! transition-colors self-start md:self-auto"
              >
                <Printer className="w-4 h-4" />
                Print Report
              </button>
            </div>

            {/* Lifetime Achievements Summary Bar */}
            <div className="mt-6 grid grid-cols-2 lg:grid-cols-4 gap-3.5">
              <div className="rounded-2xl bg-white/5 border border-white/10 p-4">
                <div className="flex items-center gap-2 text-xs text-white/60">
                  <BookOpen className="w-4 h-4 text-[#D4AF37]" />
                  Pieces Learned
                </div>
                <p className="text-2xl font-bold text-white mt-1.5 tabular-nums">
                  {totalLearned}
                </p>
              </div>
              <div className="rounded-2xl bg-white/5 border border-white/10 p-4">
                <div className="flex items-center gap-2 text-xs text-white/60">
                  <Clock className="w-4 h-4 text-[#D4AF37]" />
                  Practice Time
                </div>
                <p className="text-2xl font-bold text-white mt-1.5 tabular-nums">
                  {totalPracticeMinutes} min
                </p>
              </div>
              <div className="rounded-2xl bg-white/5 border border-white/10 p-4">
                <div className="flex items-center gap-2 text-xs text-white/60">
                  <Trophy className="w-4 h-4 text-[#D4AF37]" />
                  Trophies Earned
                </div>
                <p className="text-2xl font-bold text-[#D4AF37] mt-1.5 tabular-nums">
                  {totalTrophiesEarned}
                </p>
              </div>
              <div className="rounded-2xl bg-white/5 border border-white/10 p-4">
                <div className="flex items-center gap-2 text-xs text-white/60">
                  <Flame className="w-4 h-4 text-[#D4AF37]" />
                  Best Streak
                </div>
                <p className="text-2xl font-bold text-white mt-1.5 tabular-nums">
                  {streakMetrics.best} days
                </p>
              </div>
            </div>
          </div>

          {/* Tabbed Reports Bar */}
          <div className="print:hidden flex flex-wrap gap-2 rounded-2xl bg-[#FEFEFE] border border-[#E6E0D4] p-2 shadow-sm">
            {tabs.map((tab) => {
              const active = activeTab === tab.id;
              return (
                <button
                  key={tab.id}
                  type="button"
                  onClick={() => setActiveTab(tab.id)}
                  className={`flex-1 min-w-[130px] rounded-xl px-4 py-2.5 text-sm font-semibold transition-all border! ${
                    active
                      ? "bg-[#0A0A0B]! text-[#D4AF37] border-[#0A0A0B]!"
                      : "bg-transparent! text-[#535356] border-transparent! hover:bg-[#F8F6F1]!"
                  }`}
                >
                  {tab.label}
                </button>
              );
            })}
          </div>

          {/* TAB: My Activity */}
          {activeTab === "activity" && (
            <div className="space-y-6">
              <div className="grid md:grid-cols-2 gap-6 w-full">
                <div className="bg-white shadow-sm rounded-2xl p-5 border border-[#E6E0D4]">
                  <ActivityChart
                    sessionCount={sessions.length}
                    loading={loading}
                    data={activityData}
                    viewMode={viewMode}
                    onViewModeChange={setViewMode}
                    onViewReports={() => router.push("/reports/activity")}
                  />
                </div>

                <div className="bg-white shadow-sm rounded-2xl p-5 border border-[#E6E0D4]">
                  <div className="flex justify-between items-center mb-2">
                    <h2 className="text-[#151517] text-[16px] font-medium">
                      Sight-Reading Progress
                    </h2>
                    <div className="relative">
                      <select
                        value={sasrRange}
                        onChange={(e) =>
                          setSasrRange(e.target.value as "week" | "month")
                        }
                        className="bg-[#E4E4E4] rounded-lg px-4 py-2 pr-8 text-sm text-[#151517] cursor-pointer appearance-none border-none outline-none"
                      >
                        <option value="week">Week</option>
                        <option value="month">Month</option>
                      </select>
                      <Image
                        src="/Icon3.svg"
                        alt="dropdown"
                        width={14}
                        height={12}
                        className="absolute right-3 top-1/2 -translate-y-1/2 pointer-events-none"
                      />
                    </div>
                  </div>
                  <div className="h-75 mt-8">
                    <SasrReport
                      sessions={sessions}
                      loading={loading}
                      range={sasrRange}
                    />
                  </div>
                  {hasSasrData && (
                    <div className="text-center mt-4">
                      <button
                        type="button"
                        onClick={() => router.push("/reports/sasr")}
                        className="bg-[#D4AF37]! text-[#151517] font-medium text-[14px] px-6 py-3 rounded-2xl transition flex items-center justify-center gap-2 mx-auto"
                      >
                        View Reports
                        <Image
                          src="/icon2.svg"
                          alt="arrow"
                          width={16}
                          height={16}
                          className="inline-block ml-1"
                        />
                      </button>
                    </div>
                  )}
                </div>
              </div>

              {/* Recent Session History */}
              <div className="bg-white rounded-2xl border border-[#E6E0D4] p-6 shadow-sm">
                <div className="flex items-center justify-between mb-4">
                  <h3 className="font-playfair text-xl font-bold text-[#0A0A0B]">
                    Recent Practice Log
                  </h3>
                  <button
                    type="button"
                    onClick={() => router.push("/reports/activity")}
                    className="text-xs font-semibold text-[#8E6F18] hover:underline"
                  >
                    Detailed Activity Log →
                  </button>
                </div>
                {sessions.length === 0 ? (
                  <p className="text-sm text-[#6E6E73] py-4">
                    Finish a lesson or song to see your practice history here.
                  </p>
                ) : (
                  <div className="divide-y divide-[#EEE9DE]">
                    {sessions.slice(0, 8).map((s) => (
                      <div
                        key={s.id}
                        className="py-3 flex flex-col sm:flex-row sm:items-center justify-between gap-2"
                      >
                        <div>
                          <p className="text-sm font-semibold text-[#0A0A0B]">
                            {s.lesson?.title || "Practice Session"}
                          </p>
                          <p className="text-xs text-[#6E6E73]">
                            {formatPracticeSource(s.lesson?.source)} ·{" "}
                            {Math.max(1, Math.round((s.durationSec ?? 0) / 60))} min ·{" "}
                            {new Date(s.startedAt).toLocaleDateString()}
                          </p>
                        </div>
                        <div className="flex items-center gap-3">
                          <span className="rounded-full bg-[#FAF8F4] border border-[#E6E0D4] px-3 py-1 text-xs font-bold text-[#0A0A0B] tabular-nums">
                            {s.performance?.score ?? 0}%
                          </span>
                        </div>
                      </div>
                    ))}
                  </div>
                )}
              </div>
            </div>
          )}

          {/* TAB: Streaks & Goals */}
          {activeTab === "streaks" && (
            <div className="grid grid-cols-1 lg:grid-cols-12 gap-6 items-start">
              {/* Streak Calendar */}
              <div className="lg:col-span-5 bg-white shadow-sm rounded-2xl p-6 border border-[#E6E0D4]">
                <div className="flex justify-between items-center mb-4">
                  <h3 className="font-medium text-[16px] text-[#151517]">
                    Practice Calendar
                  </h3>
                  <div className="flex items-center gap-3">
                    <span className="text-[13px] font-medium text-[#151517]">
                      {monthLabel}
                    </span>
                    <ChevronLeft
                      className="w-5 h-5 text-[#151517] cursor-pointer"
                      onClick={() =>
                        setCurrentDate((prev) => {
                          const d = new Date(prev);
                          d.setMonth(d.getMonth() - 1);
                          return d;
                        })
                      }
                      strokeWidth={2.5}
                    />
                    <ChevronRight
                      className="w-5 h-5 text-[#151517] cursor-pointer"
                      onClick={() =>
                        setCurrentDate((prev) => {
                          const d = new Date(prev);
                          d.setMonth(d.getMonth() + 1);
                          return d;
                        })
                      }
                      strokeWidth={2.5}
                    />
                  </div>
                </div>

                <div className="grid grid-cols-7 text-xs text-[#6E6E73] mb-2 text-center">
                  <div>Sun</div>
                  <div>Mon</div>
                  <div>Tue</div>
                  <div>Wed</div>
                  <div>Thu</div>
                  <div>Fri</div>
                  <div>Sat</div>
                </div>

                <div className="grid grid-cols-7 border-[0.35px] border-[#D6CFC0]">
                  {calendarDays.map((day, i) => {
                    if (!day) {
                      return (
                        <div
                          key={i}
                          className="h-12 border-[0.35px] border-[#E6E0D4]"
                        />
                      );
                    }
                    const played = playedDays.has(day);
                    const isToday = day === todayKey;
                    const dayNumber = parseInt(day.split("-")[2], 10);

                    return (
                      <div
                        key={day}
                        className={`h-12 flex flex-col items-center justify-center ${
                          isToday
                            ? "bg-[#0A0A0B] text-[#D4AF37]"
                            : played
                              ? "border border-[#D4AF37] bg-[#FDF8E8]"
                              : "border-[0.35px] border-[#E6E0D4]"
                        }`}
                      >
                        <span
                          className={`text-sm ${
                            isToday ? "text-[#D4AF37] font-bold" : "text-[#151517]"
                          }`}
                        >
                          {dayNumber}
                        </span>
                        {played && <span className="text-[10px] leading-none">⭐</span>}
                      </div>
                    );
                  })}
                </div>
              </div>

              {/* Daily Goal + 7 / 14 / 30 / 45 / 60-Day Milestones */}
              <div className="lg:col-span-7 space-y-6">
                <div className="bg-white rounded-2xl p-6 border border-[#E6E0D4] shadow-sm space-y-4">
                  <div className="flex items-center justify-between">
                    <div className="flex items-center gap-2">
                      <Target className="w-5 h-5 text-[#D4AF37]" />
                      <h3 className="font-playfair text-xl font-bold text-[#0A0A0B]">
                        Daily Practice Goal
                      </h3>
                    </div>
                    <span className="text-sm font-bold text-[#0A0A0B] tabular-nums">
                      {todayMinutes} / {goalData.dailyGoalMinutes} min today
                    </span>
                  </div>
                  <div className="h-3 w-full rounded-full bg-[#EFECE3] overflow-hidden">
                    <div
                      className="h-full rounded-full bg-[#D4AF37] transition-all"
                      style={{
                        width: `${Math.min(
                          100,
                          Math.round(
                            (todayMinutes / Math.max(1, goalData.dailyGoalMinutes)) *
                              100
                          )
                        )}%`,
                      }}
                    />
                  </div>
                  <div className="flex flex-wrap items-center justify-between gap-3 pt-2">
                    <span className="text-xs text-[#6E6E73]">
                      Adjust your daily target:
                    </span>
                    <div className="flex flex-wrap gap-1.5">
                      {GOAL_OPTIONS.map((mins) => (
                        <button
                          key={mins}
                          type="button"
                          onClick={() => void handleGoalUpdate(mins)}
                          className={`rounded-full px-3.5 py-1 text-xs font-semibold border! ${
                            goalData.dailyGoalMinutes === mins
                              ? "bg-[#0A0A0B]! text-[#D4AF37] border-[#0A0A0B]!"
                              : "bg-[#FAF8F4]! text-[#535356] border-[#E6E0D4]!"
                          }`}
                        >
                          {mins} min
                        </button>
                      ))}
                    </div>
                  </div>
                </div>

                <div className="bg-white rounded-2xl p-6 border border-[#E6E0D4] shadow-sm space-y-4">
                  <div className="flex items-center justify-between">
                    <div>
                      <h3 className="font-playfair text-xl font-bold text-[#0A0A0B]">
                        Streak Milestones
                      </h3>
                      <p className="text-xs text-[#6E6E73] mt-0.5">
                        Current Streak: {streakMetrics.current}d · Best Streak:{" "}
                        {streakMetrics.best}d
                      </p>
                    </div>
                    <Flame className="w-6 h-6 text-[#D4AF37]" />
                  </div>

                  <div className="grid grid-cols-2 sm:grid-cols-5 gap-3">
                    {STREAK_MILESTONES.map((days) => {
                      const unlocked = streakMetrics.best >= days;
                      return (
                        <div
                          key={days}
                          className={`rounded-2xl border p-4 text-center ${
                            unlocked
                              ? "border-[#D4AF37] bg-[#FDF8E8]"
                              : "border-[#E6E0D4] bg-[#FAF8F4] opacity-75"
                          }`}
                        >
                          <Award
                            className={`w-6 h-6 mx-auto mb-1.5 ${
                              unlocked ? "text-[#D4AF37]" : "text-[#B5B0A6]"
                            }`}
                          />
                          <p className="text-sm font-bold text-[#0A0A0B]">
                            {days} Days
                          </p>
                          <p className="text-[10px] uppercase tracking-wider text-[#6E6E73] mt-0.5">
                            {unlocked ? "Unlocked" : "Locked"}
                          </p>
                        </div>
                      );
                    })}
                  </div>
                </div>
              </div>
            </div>
          )}

          {/* TAB: Sight-Reading */}
          {activeTab === "sasr" && (
            <div className="grid grid-cols-1 lg:grid-cols-12 gap-6 items-start">
              <div className="lg:col-span-8 bg-white shadow-sm rounded-2xl p-6 border border-[#E6E0D4]">
                <div className="flex justify-between items-center mb-4">
                  <h2 className="text-[#151517] text-lg font-bold">
                    Sight-Reading Growth
                  </h2>
                  <select
                    value={sasrRange}
                    onChange={(e) =>
                      setSasrRange(e.target.value as "week" | "month")
                    }
                    className="bg-[#E4E4E4] rounded-lg px-4 py-2 text-sm text-[#151517] cursor-pointer"
                  >
                    <option value="week">Week</option>
                    <option value="month">Month</option>
                  </select>
                </div>
                <div className="h-[300px]">
                  <SasrReport
                    sessions={sessions}
                    loading={loading}
                    range={sasrRange}
                  />
                </div>
              </div>

              <div className="lg:col-span-4 bg-white shadow-sm rounded-2xl p-6 border border-[#E6E0D4]">
                <div className="flex justify-between items-center mb-4">
                  <h3 className="font-semibold text-[16px] text-[#151517]">
                    Sight Reading
                  </h3>
                  <div className="bg-[#EFECE3] py-1.5 px-3.5 rounded-full text-[#151517] text-xs font-semibold">
                    {attempts} Attempts
                  </div>
                </div>

                <div className="space-y-3 mt-6">
                  <div className="bg-[#FAF8F4] border border-[#E6E0D4] rounded-xl p-4 flex justify-between items-center">
                    <div className="flex items-center gap-2 text-sm text-[#151517]">
                      <Image src="/Frame.svg" height={18} width={18} alt="award" />
                      Highest Score
                    </div>
                    <span className="text-lg font-bold text-[#0A0A0B]">
                      {highScore}
                    </span>
                  </div>
                  <div className="bg-[#FAF8F4] border border-[#E6E0D4] rounded-xl p-4 flex justify-between items-center">
                    <div className="flex items-center gap-2 text-sm text-[#151517]">
                      <Image
                        src="/assets/Star.svg"
                        height={18}
                        width={18}
                        alt="last score"
                      />
                      Last Score
                    </div>
                    <span className="text-lg font-bold text-[#0A0A0B]">
                      {lastScore}
                    </span>
                  </div>
                </div>

                <button
                  type="button"
                  onClick={() => router.push("/reports/sasr")}
                  className="mt-6 w-full bg-[#D4AF37]! text-[#0A0A0B] font-semibold text-sm px-6 py-3 rounded-full flex items-center justify-center gap-2 hover:bg-[#e3c252]!"
                >
                  View Sight-Reading Report
                  <Image src="/icon2.svg" alt="arrow" width={16} height={16} />
                </button>
              </div>
            </div>
          )}

          {/* TAB: Achievements */}
          {activeTab === "achievements" && (
            <div className="grid grid-cols-1 md:grid-cols-3 gap-6">
              <div className="bg-white rounded-2xl border border-[#E6E0D4] p-6 shadow-sm space-y-3">
                <h3 className="font-playfair text-xl font-bold text-[#0A0A0B]">
                  Method Trophies
                </h3>
                <p className="text-xs text-[#6E6E73]">
                  {methodTrophies.totalLessons} lessons total
                </p>
                <div className="space-y-2 pt-2">
                  <div className="flex justify-between text-sm">
                    <span>🥇 Gold (96%+)</span>
                    <span className="font-bold">{methodTrophies.gold}</span>
                  </div>
                  <div className="flex justify-between text-sm">
                    <span>🥈 Silver (90%+)</span>
                    <span className="font-bold">{methodTrophies.silver}</span>
                  </div>
                  <div className="flex justify-between text-sm">
                    <span>🥉 Bronze (80%+)</span>
                    <span className="font-bold">{methodTrophies.bronze}</span>
                  </div>
                </div>
              </div>

              <div className="bg-white rounded-2xl border border-[#E6E0D4] p-6 shadow-sm space-y-3">
                <h3 className="font-playfair text-xl font-bold text-[#0A0A0B]">
                  Technique Trophies
                </h3>
                <p className="text-xs text-[#6E6E73]">
                  {techTrophies.totalLessons} drills total
                </p>
                <div className="space-y-2 pt-2">
                  <div className="flex justify-between text-sm">
                    <span>🥇 Gold (96%+)</span>
                    <span className="font-bold">{techTrophies.gold}</span>
                  </div>
                  <div className="flex justify-between text-sm">
                    <span>🥈 Silver (90%+)</span>
                    <span className="font-bold">{techTrophies.silver}</span>
                  </div>
                  <div className="flex justify-between text-sm">
                    <span>🥉 Bronze (80%+)</span>
                    <span className="font-bold">{techTrophies.bronze}</span>
                  </div>
                </div>
              </div>

              <div className="bg-[#0A0A0B] text-white rounded-2xl border border-[#D4AF37]/30 p-6 shadow-sm space-y-3">
                <h3 className="font-playfair text-xl font-bold text-[#D4AF37]">
                  Summary
                </h3>
                <p className="text-xs text-white/65">
                  Songs & practice streak
                </p>
                <div className="space-y-2 pt-2 text-sm">
                  <div className="flex justify-between">
                    <span className="text-white/75">Songs Learned</span>
                    <span className="font-bold">{libraryLearnedCount}</span>
                  </div>
                  <div className="flex justify-between">
                    <span className="text-white/75">Song Trophies</span>
                    <span className="font-bold">{libraryTrophyCount}</span>
                  </div>
                  <div className="flex justify-between">
                    <span className="text-white/75">Current Streak</span>
                    <span className="font-bold">{streakMetrics.current}d</span>
                  </div>
                  <div className="flex justify-between">
                    <span className="text-white/75">Best Streak</span>
                    <span className="font-bold text-[#D4AF37]">
                      {streakMetrics.best}d
                    </span>
                  </div>
                </div>
              </div>
            </div>
          )}
        </div>
      </div>
      <Footer />
    </>
  );
}
