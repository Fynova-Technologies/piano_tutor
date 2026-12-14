"use client";

import React, { useEffect, useMemo, useRef, useState } from "react";
import Link from "next/link";
import {
  Award,
  ChevronDown,
  ChevronLeft,
  ChevronRight,
  Star,
} from "lucide-react";
import {
  Area,
  AreaChart,
  Bar,
  BarChart,
  CartesianGrid,
  Cell,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from "recharts";
import { getSessions, type PracticeSession } from "@/datastore/sessionstorage";
import { getMergedPracticeSessions } from "@/lib/practiceSessions/merge";
import { getSupabaseBrowserClient } from "@/lib/supabase/browserclient";
import Footer from "@/features/home/footer";

type ViewMode = "week" | "month";

type LevelProgressRow = {
  level: string;
  high_score: number;
  high_points: number;
  last_score: number;
  last_points: number;
  unlocked: boolean;
  updated_at: string;
};

interface SupabasePracticeSessionRow {
  id: string;
  started_at: string;
  ended_at: string;
  duration_sec: number;
  lesson_uid: string;
  lesson_id: string;
  lesson_title: string;
  lesson_source: string;
  attempts: number;
  score: number;
  accuracy: number;
  correct_notes: number;
  incorrect_notes: number;
  total_scoreable: number;
  session_category?: PracticeSession["sessionCategory"];
  lesson_file?: string;
  tempo_bpm?: number;
  completion_status?: PracticeSession["completionStatus"];
  weak_areas?: PracticeSession["weakAreas"];
  mistake_events?: PracticeSession["mistakeEvents"];
  ai_feedback_snapshot?: PracticeSession["aiFeedbackSnapshot"];
  progress_metrics?: PracticeSession["progressMetrics"];
}

interface CalendarCell {
  key: string;
  dayNumber: number;
  inCurrentMonth: boolean;
}

const WEEKDAY_FULL = [
  "Sunday",
  "Monday",
  "Tuesday",
  "Wednesday",
  "Thursday",
  "Friday",
  "Saturday",
] as const;

const MONTHS_SHORT = [
  "Jan",
  "Feb",
  "Mar",
  "Apr",
  "May",
  "Jun",
  "Jul",
  "Aug",
  "Sep",
  "Oct",
  "Nov",
  "Dec",
] as const;

const GHOST_SASR_DATA = [
  { dateLabel: "05/22", score: 85 },
  { dateLabel: "05/23", score: 58 },
  { dateLabel: "05/24", score: 12 },
  { dateLabel: "05/25", score: 22 },
  { dateLabel: "05/26", score: 63 },
  { dateLabel: "05/27", score: 49 },
  { dateLabel: "05/28", score: 42 },
  { dateLabel: "05/29", score: 28 },
];

function ymdKey(ts: number): string {
  const d = new Date(ts);
  return `${d.getFullYear()}-${d.getMonth() + 1}-${d.getDate()}`;
}

function buildWeeklyActivity(sessions: PracticeSession[]) {
  const map: Record<string, { totalSec: number; count: number }> = {};
  WEEKDAY_FULL.forEach((d) => {
    map[d] = { totalSec: 0, count: 0 };
  });

  const now = new Date();
  const startOfWeek = new Date(now);
  startOfWeek.setDate(now.getDate() - now.getDay());
  startOfWeek.setHours(0, 0, 0, 0);
  const endOfWeek = new Date(startOfWeek);
  endOfWeek.setDate(startOfWeek.getDate() + 7);

  sessions.forEach((s) => {
    const d = new Date(s.startedAt);
    if (d >= startOfWeek && d < endOfWeek) {
      const label = WEEKDAY_FULL[d.getDay()];
      map[label].totalSec += Math.max(0, s.durationSec ?? 0);
      map[label].count += 1;
    }
  });

  return WEEKDAY_FULL.map((label) => {
    const entry = map[label];
    const minutes =
      entry.count > 0 ? Math.max(1, Math.round(entry.totalSec / 60)) : 0;
    return { label, minutes };
  });
}

function buildMonthlyActivity(sessions: PracticeSession[]) {
  const map: Record<string, { totalSec: number; count: number }> = {};
  MONTHS_SHORT.forEach((m) => {
    map[m] = { totalSec: 0, count: 0 };
  });

  const now = new Date();
  const startOfYear = new Date(now.getFullYear(), 0, 1);

  sessions.forEach((s) => {
    const d = new Date(s.startedAt);
    if (d >= startOfYear) {
      const label = MONTHS_SHORT[d.getMonth()];
      map[label].totalSec += Math.max(0, s.durationSec ?? 0);
      map[label].count += 1;
    }
  });

  return MONTHS_SHORT.map((label) => {
    const entry = map[label];
    const minutes =
      entry.count > 0 ? Math.max(1, Math.round(entry.totalSec / 60)) : 0;
    return { label, minutes };
  });
}

function buildCalendarCells(anchorDate: Date): CalendarCell[] {
  const year = anchorDate.getFullYear();
  const month = anchorDate.getMonth();
  const firstDayIndex = new Date(year, month, 1).getDay();
  const daysInMonth = new Date(year, month + 1, 0).getDate();
  const daysInPrevMonth = new Date(year, month, 0).getDate();

  const cells: CalendarCell[] = [];

  for (let i = firstDayIndex - 1; i >= 0; i--) {
    const prevDay = daysInPrevMonth - i;
    const d = new Date(year, month - 1, prevDay);
    cells.push({
      key: `prev-${d.getFullYear()}-${d.getMonth() + 1}-${prevDay}`,
      dayNumber: prevDay,
      inCurrentMonth: false,
    });
  }

  for (let day = 1; day <= daysInMonth; day++) {
    cells.push({
      key: `${year}-${month + 1}-${day}`,
      dayNumber: day,
      inCurrentMonth: true,
    });
  }

  const remainder = cells.length % 7;
  if (remainder > 0) {
    const trailingCount = 7 - remainder;
    for (let day = 1; day <= trailingCount; day++) {
      const d = new Date(year, month + 1, day);
      cells.push({
        key: `next-${d.getFullYear()}-${d.getMonth() + 1}-${day}`,
        dayNumber: day,
        inCurrentMonth: false,
      });
    }
  }

  return cells;
}

function formatShortMmDd(ts: number): string {
  const d = new Date(ts);
  const mm = String(d.getMonth() + 1).padStart(2, "0");
  const dd = String(d.getDate()).padStart(2, "0");
  return `${mm}/${dd}`;
}

function isTimestampInRange(ts: number, range: ViewMode): boolean {
  const now = new Date();
  if (range === "week") {
    const start = new Date(now);
    start.setDate(now.getDate() - now.getDay());
    start.setHours(0, 0, 0, 0);
    const end = new Date(start);
    end.setDate(start.getDate() + 7);
    return ts >= start.getTime() && ts < end.getTime();
  }
  const start = new Date(now.getFullYear(), now.getMonth(), 1);
  const end = new Date(now.getFullYear(), now.getMonth() + 1, 1);
  return ts >= start.getTime() && ts < end.getTime();
}

function TrackBarBackground(props: {
  x?: number | string;
  y?: number | string;
  width?: number | string;
  height?: number | string;
}) {
  const x = Number(props.x ?? 0);
  const y = Number(props.y ?? 0);
  const width = Number(props.width ?? 0);
  const height = Number(props.height ?? 0);
  if (!width || !height) return null;
  return <rect x={x} y={y} width={width} height={height} fill="#F1F2F6" rx={4} />;
}

function MinutesBarLabel(props: {
  x?: number | string;
  y?: number | string;
  width?: number | string;
  value?: number | string;
}) {
  const val = Number(props.value ?? 0);
  if (!val) return null;
  const x = Number(props.x ?? 0);
  const y = Number(props.y ?? 0);
  const width = Number(props.width ?? 0);
  return (
    <text
      x={x + width / 2}
      y={y - 6}
      fill="#535356"
      textAnchor="middle"
      fontSize={9}
      fontWeight={500}
    >
      {val} min
    </text>
  );
}

function RangeDropdown({
  value,
  onChange,
  ariaLabel,
}: {
  value: ViewMode;
  onChange: (next: ViewMode) => void;
  ariaLabel: string;
}) {
  const [open, setOpen] = useState(false);
  const containerRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    if (!open) return;
    const handleOutside = (e: MouseEvent) => {
      if (containerRef.current && !containerRef.current.contains(e.target as Node)) {
        setOpen(false);
      }
    };
    const handleKey = (e: KeyboardEvent) => {
      if (e.key === "Escape") setOpen(false);
    };
    document.addEventListener("mousedown", handleOutside);
    window.addEventListener("keydown", handleKey);
    return () => {
      document.removeEventListener("mousedown", handleOutside);
      window.removeEventListener("keydown", handleKey);
    };
  }, [open]);

  return (
    <div ref={containerRef} className="relative">
      <button
        type="button"
        aria-label={ariaLabel}
        aria-expanded={open}
        aria-haspopup="listbox"
        onClick={() => setOpen((prev) => !prev)}
        className="inline-flex items-center gap-2 bg-[#EAEAEB]! hover:bg-[#E0E0E2]! rounded-lg px-3.5 py-1.5 text-xs font-medium text-[#151517] transition-colors"
      >
        <span>{value === "week" ? "Week" : "Month"}</span>
        <ChevronDown
          className={`w-3.5 h-3.5 text-[#151517] transition-transform ${
            open ? "rotate-180" : ""
          }`}
          strokeWidth={2.5}
        />
      </button>

      {open && (
        <div
          role="listbox"
          aria-label={ariaLabel}
          className="absolute right-0 mt-1.5 w-28 rounded-xl bg-white border border-[#E5E5E7] shadow-lg py-1 z-30"
        >
          {(["week", "month"] as const).map((opt) => {
            const active = value === opt;
            return (
              <button
                key={opt}
                type="button"
                role="option"
                aria-selected={active}
                onClick={() => {
                  onChange(opt);
                  setOpen(false);
                }}
                className={`w-full text-left px-3.5 py-1.5 text-xs transition-colors ${
                  active
                    ? "bg-[#F2F3F7]! font-semibold text-[#151517]"
                    : "bg-white! hover:bg-[#F8F6F1]! font-medium text-[#535356]"
                }`}
              >
                {opt === "week" ? "Week" : "Month"}
              </button>
            );
          })}
        </div>
      )}
    </div>
  );
}

export default function ReportsPage() {
  const supabase = useMemo(() => getSupabaseBrowserClient(), []);

  const [levelProgress, setLevelProgress] = useState<LevelProgressRow[]>([]);
  const [viewMode, setViewMode] = useState<ViewMode>("week");
  const [sasrRange, setSasrRange] = useState<ViewMode>("month");
  const [playedDays, setPlayedDays] = useState<Set<string>>(new Set());
  const [currentDate, setCurrentDate] = useState<Date | null>(null);
  const [todayKey, setTodayKey] = useState<string | null>(null);
  const [sessions, setSessions] = useState<PracticeSession[]>([]);
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    const now = new Date();
    setCurrentDate(now);
    setTodayKey(ymdKey(now.getTime()));
  }, []);

  useEffect(() => {
    let active = true;

    async function loadAllData() {
      try {
        const { data: sessionData } = await supabase.auth.getSession();
        const uid = sessionData.session?.user?.id ?? null;

        const [sasrRes, sbSessionsRes, mergedSessions] = await Promise.all([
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
                .eq("user_id", uid)
                .order("started_at", { ascending: false })
            : Promise.resolve({ data: [] as SupabasePracticeSessionRow[] }),
          getMergedPracticeSessions(),
        ]);

        if (!active) return;

        if (sasrRes?.data) {
          setLevelProgress(sasrRes.data as LevelProgressRow[]);
        }

        const mappedSb: PracticeSession[] = (
          (sbSessionsRes?.data ?? []) as SupabasePracticeSessionRow[]
        ).map((r) => ({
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
        }));

        const byId = new Map<string, PracticeSession>();
        for (const s of getSessions()) byId.set(s.id, s);
        for (const s of mergedSessions) byId.set(s.id, s);
        for (const s of mappedSb) byId.set(s.id, s);

        const combined = Array.from(byId.values()).sort(
          (a, b) => b.startedAt - a.startedAt
        );
        setSessions(combined);

        const daysSet = new Set<string>();
        combined.forEach((s) => {
          if (s.startedAt) daysSet.add(ymdKey(s.startedAt));
        });
        setPlayedDays(daysSet);
      } catch {
        // Guest-safe fallback with local sessions
        if (!active) return;
        const localOnly = getSessions().sort((a, b) => b.startedAt - a.startedAt);
        setSessions(localOnly);
        const daysSet = new Set<string>();
        localOnly.forEach((s) => {
          if (s.startedAt) daysSet.add(ymdKey(s.startedAt));
        });
        setPlayedDays(daysSet);
      } finally {
        if (active) setLoading(false);
      }
    }

    void loadAllData();
    return () => {
      active = false;
    };
  }, [supabase]);

  const activityData = useMemo(
    () =>
      viewMode === "week"
        ? buildWeeklyActivity(sessions)
        : buildMonthlyActivity(sessions),
    [sessions, viewMode]
  );

  const hasActivityMinutes = useMemo(
    () => activityData.some((d) => d.minutes > 0),
    [activityData]
  );

  const activityMax = useMemo(() => {
    const peak = Math.max(100, ...activityData.map((d) => d.minutes));
    return Math.ceil(peak / 20) * 20;
  }, [activityData]);

  const activityTicks = useMemo(() => {
    const step = activityMax <= 100 ? 20 : Math.ceil(activityMax / 5 / 10) * 10;
    const ticks: number[] = [];
    for (let v = 0; v <= activityMax; v += step) ticks.push(v);
    return ticks;
  }, [activityMax]);

  const sasrSessions = useMemo(
    () => sessions.filter((s) => s.lesson?.source?.toUpperCase() === "SASR"),
    [sessions]
  );

  const sasrChartData = useMemo(() => {
    const dailyMap = new Map<
      string,
      { total: number; count: number; ts: number }
    >();

    sasrSessions.forEach((session) => {
      const ts = session.endedAt || session.startedAt;
      if (!ts || !isTimestampInRange(ts, sasrRange)) return;
      const dateLabel = formatShortMmDd(ts);
      const prev = dailyMap.get(dateLabel);
      const score = session.performance?.score ?? 0;
      if (prev) {
        prev.total += score;
        prev.count += 1;
      } else {
        dailyMap.set(dateLabel, { total: score, count: 1, ts });
      }
    });

    return Array.from(dailyMap.entries())
      .map(([dateLabel, info]) => ({
        dateLabel,
        score: Math.round(info.total / info.count),
        ts: info.ts,
      }))
      .sort((a, b) => a.ts - b.ts);
  }, [sasrSessions, sasrRange]);

  const mostRecentRow = levelProgress.reduce<LevelProgressRow | null>(
    (latest, row) => {
      if (!latest) return row;
      return new Date(row.updated_at) > new Date(latest.updated_at) ? row : latest;
    },
    null
  );

  const hasSasrPoints = levelProgress.length > 0;
  const attempts = sasrSessions.length;
  const highScore = hasSasrPoints
    ? Math.max(...levelProgress.map((row) => row.high_points))
    : sasrSessions.length > 0
      ? Math.max(...sasrSessions.map((s) => s.performance?.score ?? 0))
      : 0;

  const lastScore = hasSasrPoints
    ? (mostRecentRow?.last_points ?? 0)
    : (sasrSessions.length > 0 ? sasrSessions[0].performance?.score ?? 0 : 0);

  const formatSasrStat = (value: number) => {
    if (hasSasrPoints) return `${value} pts`;
    if (sasrSessions.length > 0) return `${value}%`;
    return "0";
  };

  const calendarCells = useMemo(
    () => (currentDate ? buildCalendarCells(currentDate) : []),
    [currentDate]
  );

  const monthLabel = currentDate
    ? currentDate.toLocaleString("en-US", {
        month: "long",
        year: "numeric",
      })
    : "—";

  const prevMonth = () => {
    setCurrentDate((prev) => {
      const base = prev ?? new Date();
      return new Date(base.getFullYear(), base.getMonth() - 1, 1);
    });
  };

  const nextMonth = () => {
    setCurrentDate((prev) => {
      const base = prev ?? new Date();
      return new Date(base.getFullYear(), base.getMonth() + 1, 1);
    });
  };

  return (
    <div className="min-h-screen bg-[#F8F6F1] flex flex-col">
      <div className="flex-1 max-w-[1312px] w-full mx-auto px-4 sm:px-8 py-8">
        {/* Row 1: Activity Chart & SASR Growth Report */}
        <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
          {/* Left Card: Activity Chart */}
          <section className="bg-white rounded-2xl border border-[#DFDFDF] shadow-[0_4px_16px_rgba(0,0,0,0.06)] p-6 flex flex-col justify-between">
            <div>
              <div className="flex items-center justify-between gap-4 mb-4">
                <h2 className="text-[16px] font-medium text-[#151517]">
                  Activity Chart
                </h2>

                <RangeDropdown
                  ariaLabel="Activity chart range"
                  value={viewMode}
                  onChange={setViewMode}
                />
              </div>

              <div className="relative h-[260px] w-full">
                {loading ? (
                  <div className="h-full flex items-center justify-center text-xs text-[#6E6E73]">
                    Loading activity…
                  </div>
                ) : (
                  <>
                    <ResponsiveContainer width="100%" height="100%">
                      <BarChart
                        data={activityData}
                        margin={{ top: 22, right: 8, left: -24, bottom: 0 }}
                      >
                        <CartesianGrid
                          stroke="#E5E7EB"
                          strokeDasharray="3 3"
                          vertical
                          horizontal
                        />
                        <XAxis
                          dataKey="label"
                          axisLine={false}
                          tickLine={false}
                          tick={{ fill: "#3A3A3C", fontSize: 11 }}
                          interval={0}
                        />
                        <YAxis
                          axisLine={false}
                          tickLine={false}
                          tick={{ fill: "#6E6E73", fontSize: 11 }}
                          domain={[0, activityMax]}
                          ticks={activityTicks}
                        />
                        <Tooltip
                          formatter={(val) => [`${val ?? 0} min`, "Practice Time"]}
                          contentStyle={{
                            borderRadius: 12,
                            border: "1px solid #E5E7EB",
                            fontSize: 12,
                          }}
                        />
                        <Bar
                          dataKey="minutes"
                          radius={[12, 12, 0, 0]}
                          maxBarSize={46}
                          background={<TrackBarBackground />}
                          label={<MinutesBarLabel />}
                        >
                          {activityData.map((_, idx) => (
                            <Cell key={`bar-${idx}`} fill="#6E3B60" />
                          ))}
                        </Bar>
                      </BarChart>
                    </ResponsiveContainer>

                    {!hasActivityMinutes && (
                      <div className="absolute inset-0 flex flex-col items-center justify-center pointer-events-none">
                        <div className="pointer-events-auto rounded-2xl bg-white/90 backdrop-blur-xs border border-[#E5E5E7] px-5 py-3 text-center shadow-xs">
                          <p className="text-xs font-semibold text-[#151517]">
                            No practice recorded yet this {viewMode}
                          </p>
                          <Link
                            href="/lessons"
                            className="inline-block mt-1 text-xs font-medium text-[#6E3B60] hover:underline"
                          >
                            Start a lesson ›
                          </Link>
                        </div>
                      </div>
                    )}
                  </>
                )}
              </div>
            </div>

            <div className="mt-5 flex justify-center">
              <Link
                href="/reports/activity"
                className="inline-flex items-center justify-center gap-2 rounded-full bg-gradient-to-r! from-[#FFD700] via-[#FFCC33] to-[#FFEC8B] text-[#151517] font-medium text-[13px] px-6 py-2.5 shadow-xs no-underline hover:opacity-95 transition-opacity"
              >
                View Reports
                <ChevronRight className="w-4 h-4" strokeWidth={2.2} />
              </Link>
            </div>
          </section>

          {/* Right Card: SASR Growth Report */}
          <section className="bg-white rounded-2xl border border-[#DFDFDF] shadow-[0_4px_16px_rgba(0,0,0,0.06)] p-6 flex flex-col justify-between">
            <div>
              <div className="flex items-center justify-between gap-4 mb-4">
                <div>
                  <h2 className="text-[16px] font-medium text-[#151517]">
                    SASR Growth Report
                  </h2>
                  <p className="text-[11px] text-[#6E6E73]">Daily Accuracy (%)</p>
                </div>

                <RangeDropdown
                  ariaLabel="SASR chart range"
                  value={sasrRange}
                  onChange={setSasrRange}
                />
              </div>

              <div className="relative h-[260px] w-full">
                {loading ? (
                  <div className="h-full flex items-center justify-center text-xs text-[#6E6E73]">
                    Loading sight-reading growth…
                  </div>
                ) : sasrChartData.length > 0 ? (
                  <ResponsiveContainer width="100%" height="100%">
                    <AreaChart
                      data={sasrChartData}
                      margin={{ top: 18, right: 12, left: -12, bottom: 0 }}
                    >
                      <defs>
                        <linearGradient
                          id="sasrPlumArea"
                          x1="0"
                          y1="0"
                          x2="0"
                          y2="1"
                        >
                          <stop offset="5%" stopColor="#581845" stopOpacity={0.45} />
                          <stop offset="95%" stopColor="#581845" stopOpacity={0.02} />
                        </linearGradient>
                      </defs>
                      <CartesianGrid
                        stroke="#E5E7EB"
                        strokeDasharray="3 3"
                        vertical
                        horizontal
                      />
                      <XAxis
                        dataKey="dateLabel"
                        axisLine={false}
                        tickLine={false}
                        tick={{ fill: "#3A3A3C", fontSize: 11 }}
                      />
                      <YAxis
                        axisLine={false}
                        tickLine={false}
                        tick={{ fill: "#6E6E73", fontSize: 11 }}
                        domain={[0, 100]}
                        ticks={[0, 20, 40, 60, 80, 100]}
                        tickFormatter={(val) => `${val}%`}
                      />
                      <Tooltip
                        formatter={(val) => [`${val ?? 0}%`, "SASR Accuracy"]}
                        contentStyle={{
                          borderRadius: 12,
                          border: "1px solid #E5E7EB",
                          fontSize: 12,
                        }}
                      />
                      <Area
                        type="monotone"
                        dataKey="score"
                        stroke="#581845"
                        strokeWidth={2}
                        fill="url(#sasrPlumArea)"
                        dot={{
                          r: 4,
                          fill: "#ffffff",
                          stroke: "#581845",
                          strokeWidth: 2,
                        }}
                        activeDot={{
                          r: 5,
                          fill: "#581845",
                          stroke: "#ffffff",
                          strokeWidth: 2,
                        }}
                      />
                    </AreaChart>
                  </ResponsiveContainer>
                ) : (
                  <>
                    <div
                      className="absolute inset-0 opacity-20 pointer-events-none"
                      aria-hidden="true"
                    >
                      <ResponsiveContainer width="100%" height="100%">
                        <AreaChart
                          data={GHOST_SASR_DATA}
                          margin={{ top: 18, right: 12, left: -24, bottom: 0 }}
                        >
                          <defs>
                            <linearGradient
                              id="sasrGhostArea"
                              x1="0"
                              y1="0"
                              x2="0"
                              y2="1"
                            >
                              <stop
                                offset="5%"
                                stopColor="#581845"
                                stopOpacity={0.4}
                              />
                              <stop
                                offset="95%"
                                stopColor="#581845"
                                stopOpacity={0.02}
                              />
                            </linearGradient>
                          </defs>
                          <CartesianGrid
                            stroke="#E5E7EB"
                            strokeDasharray="3 3"
                            vertical
                            horizontal
                          />
                          <XAxis
                            dataKey="dateLabel"
                            axisLine={false}
                            tickLine={false}
                            tick={{ fill: "#3A3A3C", fontSize: 11 }}
                          />
                          <YAxis
                            axisLine={false}
                            tickLine={false}
                            tick={{ fill: "#6E6E73", fontSize: 11 }}
                            domain={[0, 100]}
                            ticks={[0, 20, 40, 60, 80, 100]}
                          />
                          <Area
                            type="monotone"
                            dataKey="score"
                            stroke="#581845"
                            strokeWidth={2}
                            fill="url(#sasrGhostArea)"
                            dot={{
                              r: 3.5,
                              fill: "#ffffff",
                              stroke: "#581845",
                              strokeWidth: 1.5,
                            }}
                          />
                        </AreaChart>
                      </ResponsiveContainer>
                    </div>

                    <div className="relative z-10 h-full flex flex-col items-center justify-center">
                      <div className="rounded-2xl bg-white/90 backdrop-blur-xs border border-[#E5E5E7] px-5 py-3 text-center shadow-xs">
                        <p className="text-xs font-semibold text-[#151517]">
                          No sight-reading scores yet
                        </p>
                        <Link
                          href="/sasr"
                          className="inline-block mt-1 text-xs font-medium text-[#581845] hover:underline"
                        >
                          Take SASR assessment ›
                        </Link>
                      </div>
                    </div>
                  </>
                )}
              </div>
            </div>

            <div className="mt-5 flex justify-center">
              <Link
                href="/reports/sasr"
                className="inline-flex items-center justify-center gap-2 rounded-full bg-gradient-to-r! from-[#FFD700] via-[#FFCC33] to-[#FFEC8B] text-[#151517] font-medium text-[13px] px-6 py-2.5 shadow-xs no-underline hover:opacity-95 transition-opacity"
              >
                View Reports
                <ChevronRight className="w-4 h-4" strokeWidth={2.2} />
              </Link>
            </div>
          </section>
        </div>

        {/* Row 2: Streak Calendar & Sight Reading Summary */}
        <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-12 gap-6 mt-6">
          {/* Left: Streak Card */}
          <section className="lg:col-span-4 bg-white rounded-2xl border border-[#DFDFDF] shadow-[0_4px_16px_rgba(0,0,0,0.06)] p-6">
            <div className="flex items-center justify-between gap-2 mb-4">
              <h3 className="text-[16px] font-medium text-[#151517]">Streak</h3>

              <div className="flex items-center gap-1.5">
                <span className="text-[13px] font-medium text-[#151517] mr-1">
                  {monthLabel}
                </span>
                <button
                  type="button"
                  onClick={prevMonth}
                  aria-label="Previous month"
                  className="p-1 rounded-md hover:bg-[#F2F3F7]! text-[#151517] transition-colors"
                >
                  <ChevronLeft className="w-4 h-4" strokeWidth={2.4} />
                </button>
                <button
                  type="button"
                  onClick={nextMonth}
                  aria-label="Next month"
                  className="p-1 rounded-md hover:bg-[#F2F3F7]! text-[#151517] transition-colors"
                >
                  <ChevronRight className="w-4 h-4" strokeWidth={2.4} />
                </button>
              </div>
            </div>

            <div className="grid grid-cols-7 text-[11px] font-medium text-[#151517] mb-2 text-center">
              <div>Sun</div>
              <div>Mon</div>
              <div>Tue</div>
              <div>Wed</div>
              <div>Thu</div>
              <div>Fri</div>
              <div>Sat</div>
            </div>

            <div className="grid grid-cols-7 border-t border-l border-[#E5E5E7] rounded-lg overflow-hidden">
              {calendarCells.length === 0
                ? Array.from({ length: 35 }).map((_, idx) => (
                    <div
                      key={`placeholder-${idx}`}
                      className="h-10 border-r border-b border-[#E5E5E7] bg-white"
                    />
                  ))
                : calendarCells.map((cell) => {
                    if (!cell.inCurrentMonth) {
                      return (
                        <div
                          key={cell.key}
                          className="h-10 border-r border-b border-[#E5E5E7] flex items-center justify-center text-xs text-[#B0B0B5] bg-[#FAFAFB]"
                        >
                          {cell.dayNumber}
                        </div>
                      );
                    }

                    const isToday = todayKey !== null && cell.key === todayKey;
                    const played = playedDays.has(cell.key);

                    return (
                      <div
                        key={cell.key}
                        title={
                          played
                            ? `Day ${cell.dayNumber} — Practiced`
                            : `Day ${cell.dayNumber}`
                        }
                        className={`h-10 border-r border-b border-[#E5E5E7] flex items-center justify-center text-xs transition-colors ${
                          isToday
                            ? "bg-[#581845] text-white font-semibold"
                            : "bg-white text-[#151517]"
                        }`}
                      >
                        {isToday ? (
                          <span>{cell.dayNumber}</span>
                        ) : played ? (
                          <Star
                            className="w-4 h-4 fill-[#FFD700] text-[#FFD700]"
                            aria-label={`Practiced day ${cell.dayNumber}`}
                          />
                        ) : (
                          <span>{cell.dayNumber}</span>
                        )}
                      </div>
                    );
                  })}
            </div>
          </section>

          {/* Right: Sight Reading Card */}
          <section className="lg:col-span-4 bg-white rounded-2xl border border-[#DFDFDF] shadow-[0_4px_16px_rgba(0,0,0,0.06)] p-6 flex flex-col justify-between">
            <div>
              <div className="flex items-center justify-between gap-2">
                <div>
                  <h3 className="text-[16px] font-medium text-[#151517]">
                    Sight Reading
                  </h3>
                  <p className="text-[11px] text-[#6E6E73]">
                    {hasSasrPoints ? "SASR Points" : "Accuracy (%)"}
                  </p>
                </div>
                <span className="rounded-xl bg-[#EAEAEB] px-3.5 py-1.5 text-xs font-medium text-[#151517]">
                  {attempts} Attempts
                </span>
              </div>

              <div className="bg-[#F2F3F7] rounded-xl p-4 space-y-3 mt-6">
                <div className="flex items-center justify-between">
                  <div className="flex items-center gap-2.5 text-sm text-[#151517]">
                    <Award className="w-4 h-4 text-[#151517]" strokeWidth={1.9} />
                    <span>Highest Score</span>
                  </div>
                  <span className="text-base font-medium text-[#151517] tabular-nums">
                    {formatSasrStat(highScore)}
                  </span>
                </div>

                <div className="flex items-center justify-between">
                  <div className="flex items-center gap-2.5 text-sm text-[#151517]">
                    <Star className="w-4 h-4 text-[#151517]" strokeWidth={1.9} />
                    <span>Last Score</span>
                  </div>
                  <span className="text-base font-medium text-[#151517] tabular-nums">
                    {formatSasrStat(lastScore)}
                  </span>
                </div>
              </div>
            </div>

            <div className="mt-6 flex justify-center">
              <Link
                href="/reports/sasr"
                className="inline-flex items-center justify-center gap-2 rounded-full bg-gradient-to-r! from-[#FFD700] via-[#FFCC33] to-[#FFEC8B] text-[#151517] font-medium text-[13px] px-6 py-2.5 shadow-xs no-underline hover:opacity-95 transition-opacity"
              >
                View Reports
                <ChevronRight className="w-4 h-4" strokeWidth={2.2} />
              </Link>
            </div>
          </section>
        </div>
      </div>

      <Footer />
    </div>
  );
}
