"use client";

import { useEffect, useMemo, useState } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import {
  Award,
  Flame,
  PlayCircle,
  Sparkles,
  Target,
  Trophy,
  Users,
  Video,
} from "lucide-react";
import ContinueLearning from "@/components/Dashboard/countinueLearning";
import Favorite from "@/components/Dashboard/favorites";
import MusicCategories from "@/components/Dashboard/musicCategories";
import AiAnalysisDashboardCard from "@/components/Dashboard/aiAnalysisDashboardCard";
import Footer from "@/features/home/footer";
import { useAuth } from "@/utils/Authsegment";
import {
  isQualifyingChallengeSession,
  readCreditedChallengeIds,
  writeCreditedChallengeIds,
  type ChallengeMatcherCatalog,
} from "@/datastore/sessionstorage";
import { getMergedPracticeSessions } from "@/lib/practiceSessions/merge";
import {
  getDailyPracticeGoal,
  upsertDailyPracticeGoal,
  type DailyPracticeGoalData,
} from "@/utils/userprogress/progressService";

const GOAL_OPTIONS = [10, 15, 20, 30, 45];
const STREAK_MILESTONES = [7, 14, 30, 45, 60];

const QUICK_VIDEO_GUIDES = [
  {
    id: "quick-tour",
    title: "Quick Tour",
    duration: "2 min",
    desc: "See how Method lessons, Technique drills, and Songs work together.",
  },
  {
    id: "keyboard-setup",
    title: "Connect Your Piano",
    duration: "3 min",
    desc: "Plug in a USB or Bluetooth keyboard, or practice right on screen.",
  },
  {
    id: "practice-modes",
    title: "Learn, Wait & Play Modes",
    duration: "4 min",
    desc: "Slow down tough spots and practice at your own pace.",
  },
  {
    id: "sasr-sight-reading",
    title: "Sight-Reading Test",
    duration: "3 min",
    desc: "Build daily reading fluency with short timed pieces.",
  },
];

function ymdLocal(ts: number): string {
  const d = new Date(ts);
  const y = d.getFullYear();
  const m = String(d.getMonth() + 1).padStart(2, "0");
  const day = String(d.getDate()).padStart(2, "0");
  return `${y}-${m}-${day}`;
}

function computeStreakStats(days: Set<string>): { current: number; best: number } {
  if (days.size === 0) return { current: 0, best: 0 };

  const today = ymdLocal(Date.now());
  const yestDate = new Date();
  yestDate.setDate(yestDate.getDate() - 1);
  const yesterday = ymdLocal(yestDate.getTime());

  let current = 0;
  const anchor = days.has(today) ? today : days.has(yesterday) ? yesterday : null;
  if (anchor) {
    const cursor = new Date(`${anchor}T12:00:00`);
    while (days.has(ymdLocal(cursor.getTime()))) {
      current += 1;
      cursor.setDate(cursor.getDate() - 1);
    }
  }

  const sorted = Array.from(days).sort();
  let best = 0;
  let run = 0;
  let prevTime: number | null = null;

  for (const key of sorted) {
    const t = new Date(`${key}T12:00:00`).getTime();
    if (prevTime !== null && Math.round((t - prevTime) / 86_400_000) === 1) {
      run += 1;
    } else {
      run = 1;
    }
    if (run > best) best = run;
    prevTime = t;
  }

  return { current, best };
}

export default function DashboardPage() {
  const router = useRouter();
  const { user } = useAuth() as unknown as { user: { id: string } | null };

  const [goalData, setGoalData] = useState<DailyPracticeGoalData>({
    dailyGoalMinutes: 15,
    currentStreakDays: 0,
    bestStreakDays: 0,
    lastPracticeDate: null,
    challengeTickets: 0,
  });
  const [minutesToday, setMinutesToday] = useState(0);
  const [computedStreak, setComputedStreak] = useState({ current: 0, best: 0 });
  const [groupCode, setGroupCode] = useState("");
  const [savingGoal, setSavingGoal] = useState(false);

  useEffect(() => {
    let active = true;

    async function loadDashboardStats() {
      const [sessions, storedGoal, challengeCatalogRes] = await Promise.all([
        getMergedPracticeSessions(),
        getDailyPracticeGoal(user?.id),
        fetch("/api/library-catalog?collection=seasonal-folk-challenge").catch(() => null),
      ]);

      if (!active) return;

      let extraCatalog: ChallengeMatcherCatalog | undefined;
      if (challengeCatalogRes && challengeCatalogRes.ok) {
        try {
          const catJson = (await challengeCatalogRes.json()) as {
            songs?: Array<{ id?: string; title?: string; musicxml_url?: string }>;
          };
          const songs = Array.isArray(catJson?.songs) ? catJson.songs : [];
          if (songs.length > 0) {
            extraCatalog = {
              ids: new Set(songs.map((s) => (s.id ?? "").trim().toLowerCase()).filter(Boolean)),
              titles: new Set(songs.map((s) => (s.title ?? "").trim().toLowerCase()).filter(Boolean)),
              files: new Set(
                songs.map((s) => (s.musicxml_url ?? "").trim().toLowerCase()).filter(Boolean)
              ),
            };
          }
        } catch {
          // ignore malformed response, static matcher still applies
        }
      }

      const todayKey = ymdLocal(Date.now());
      const yestDate = new Date();
      yestDate.setDate(yestDate.getDate() - 1);
      const yesterdayKey = ymdLocal(yestDate.getTime());

      let secToday = 0;
      const daySet = new Set<string>();

      for (const s of sessions) {
        const ts = s.endedAt || s.startedAt;
        if (!ts) continue;
        const key = ymdLocal(ts);
        daySet.add(key);
        if (key === todayKey) {
          secToday += s.durationSec ?? 0;
        }
      }

      const streak = computeStreakStats(daySet);
      const minsToday = Math.round(secToday / 60);

      const storedLastDate = storedGoal.lastPracticeDate
        ? storedGoal.lastPracticeDate.slice(0, 10)
        : null;
      const storedStreakActive =
        storedLastDate === todayKey || storedLastDate === yesterdayKey;
      const effectiveStoredCurrent = storedStreakActive ? storedGoal.currentStreakDays : 0;

      const nextCurrent = Math.max(streak.current, effectiveStoredCurrent);
      const nextBest = Math.max(streak.best, storedGoal.bestStreakDays, nextCurrent);

      const qualifyingChallengeSessions = sessions.filter((s) =>
        isQualifyingChallengeSession(s, extraCatalog)
      );
      let resolvedGoal = storedStreakActive
        ? storedGoal
        : { ...storedGoal, currentStreakDays: nextCurrent, bestStreakDays: nextBest };

      if (qualifyingChallengeSessions.length > storedGoal.challengeTickets) {
        const credited = readCreditedChallengeIds(user?.id);
        for (const qs of qualifyingChallengeSessions) {
          credited.add(qs.id);
        }
        writeCreditedChallengeIds(user?.id, credited);
        const nextTickets = Math.max(
          storedGoal.challengeTickets,
          qualifyingChallengeSessions.length
        );
        resolvedGoal = await upsertDailyPracticeGoal(user?.id, {
          challengeTickets: nextTickets,
          currentStreakDays: nextCurrent,
          bestStreakDays: nextBest,
        });
      }

      if (!active) return;

      setMinutesToday(minsToday);
      setComputedStreak({
        current: nextCurrent,
        best: nextBest,
      });
      setGoalData(resolvedGoal);
    }

    void loadDashboardStats();
    return () => {
      active = false;
    };
  }, [user?.id]);

  const handleGoalChange = async (minutes: number) => {
    setSavingGoal(true);
    setGoalData((prev) => ({ ...prev, dailyGoalMinutes: minutes }));
    const updated = await upsertDailyPracticeGoal(user?.id, {
      dailyGoalMinutes: minutes,
      currentStreakDays: computedStreak.current,
      bestStreakDays: computedStreak.best,
    });
    setGoalData(updated);
    setSavingGoal(false);
  };

  const goalPct = useMemo(() => {
    if (!goalData.dailyGoalMinutes) return 0;
    return Math.min(100, Math.round((minutesToday / goalData.dailyGoalMinutes) * 100));
  }, [minutesToday, goalData.dailyGoalMinutes]);

  const ringRadius = 38;
  const ringCircumference = 2 * Math.PI * ringRadius;
  const ringOffset = ringCircumference - (goalPct / 100) * ringCircumference;

  const handleQuickJoinGroup = (e: React.FormEvent) => {
    e.preventDefault();
    const clean = groupCode.trim().toUpperCase();
    if (clean) {
      router.push(`/group-play?code=${encodeURIComponent(clean)}`);
    } else {
      router.push("/group-play");
    }
  };

  return (
    <div className="min-h-screen bg-[#F8F6F1] text-[#151517] font-[family-name:var(--font-geist-sans)]">
      <div className="max-w-[1380px] mx-auto px-4 md:px-8 py-6 space-y-8">
        {/* 1. 2x2 Bento Grid (Music Library / Sight Reading / Method Lessons / Technique Lessons) */}
        <MusicCategories />

        {/* 2. AI Performance Analysis Banner */}
        <div className="[&>div]:mt-0">
          <AiAnalysisDashboardCard />
        </div>

        {/* 3. Continue Learning (5-column card row) */}
        <ContinueLearning />

        {/* 4. Favorites (white cards with diagonal gold Premium ribbon) */}
        <Favorite />

        {/* 5. Extra Keynata Widgets (Daily Goal, Streak, Group Play, Quick Video Guides) */}
        <section
          aria-label="Practice Tools and Goals"
          className="rounded-3xl bg-[#FEFEFE]/80 border border-[#EAE6DD] p-5 sm:p-7 space-y-6 shadow-sm"
        >
          <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2">
            <div>
              <h2 className="text-xl font-bold text-[#151517]">
                Practice Goals & Community
              </h2>
              <p className="text-xs text-[#6E6E73] mt-0.5">
                Track daily minutes, build your streak, join live rooms, or watch quick guides.
              </p>
            </div>
          </div>

          {/* Daily Practice Goal + Practice Streak Row */}
          <div className="grid grid-cols-1 lg:grid-cols-2 gap-6 text-left">
            {/* Daily Practice Goal & Minutes Today */}
            <div className="rounded-2xl bg-[#151517] text-white p-6 border border-[#D4AF37]/25 shadow-sm flex flex-col justify-between gap-5">
              <div className="flex items-center justify-between gap-4">
                <div className="space-y-1">
                  <div className="inline-flex items-center gap-1.5 text-[11px] font-semibold uppercase tracking-[0.2em] text-[#D4AF37]">
                    <Target className="w-3.5 h-3.5" />
                    Daily Practice Goal
                  </div>
                  <h3 className="font-playfair text-2xl font-bold text-white">
                    {minutesToday} / {goalData.dailyGoalMinutes} min today
                  </h3>
                  <p className="text-xs text-white/65">
                    {minutesToday >= goalData.dailyGoalMinutes
                      ? "Goal reached today! Keep the momentum going."
                      : `${Math.max(0, goalData.dailyGoalMinutes - minutesToday)} minutes left to hit today’s goal.`}
                  </p>
                </div>

                {/* Gold Progress Ring */}
                <div className="relative shrink-0 flex items-center justify-center w-[96px] h-[96px]">
                  <svg width="96" height="96" className="-rotate-90">
                    <circle
                      cx="48"
                      cy="48"
                      r={ringRadius}
                      stroke="rgba(255,255,255,0.12)"
                      strokeWidth="8"
                      fill="transparent"
                    />
                    <circle
                      cx="48"
                      cy="48"
                      r={ringRadius}
                      stroke="#D4AF37"
                      strokeWidth="8"
                      strokeLinecap="round"
                      strokeDasharray={ringCircumference}
                      strokeDashoffset={ringOffset}
                      fill="transparent"
                      className="transition-all duration-500"
                    />
                  </svg>
                  <span className="absolute text-sm font-bold text-[#D4AF37] tabular-nums">
                    {goalPct}%
                  </span>
                </div>
              </div>

              <div className="pt-3 border-t border-white/10 flex flex-wrap items-center justify-between gap-3">
                <span className="text-xs text-white/60">
                  Daily target {savingGoal ? "(saving…)" : ""}
                </span>
                <div className="flex flex-wrap gap-1.5">
                  {GOAL_OPTIONS.map((mins) => {
                    const active = goalData.dailyGoalMinutes === mins;
                    return (
                      <button
                        key={mins}
                        type="button"
                        onClick={() => void handleGoalChange(mins)}
                        className={`rounded-full px-3 py-1 text-xs font-semibold border! transition-colors ${
                          active
                            ? "bg-[#D4AF37]! text-[#151517] border-[#D4AF37]!"
                            : "bg-white/5! text-white/80 border-white/15! hover:border-[#D4AF37]!"
                        }`}
                      >
                        {mins}m
                      </button>
                    );
                  })}
                </div>
              </div>
            </div>

            {/* Practice Streak + Milestones */}
            <div className="rounded-2xl bg-white p-6 border border-[#EAE6DD] shadow-sm flex flex-col justify-between gap-5">
              <div className="flex items-start justify-between gap-4">
                <div>
                  <div className="inline-flex items-center gap-1.5 text-[11px] font-semibold uppercase tracking-[0.2em] text-[#8E6F18]">
                    <Flame className="w-3.5 h-3.5 text-[#D4AF37]" />
                    Practice Streak
                  </div>
                  <div className="mt-2 flex items-baseline gap-6">
                    <div>
                      <span className="font-playfair text-3xl sm:text-4xl font-bold text-[#151517] tabular-nums">
                        {computedStreak.current}
                      </span>
                      <span className="ml-1.5 text-sm font-medium text-[#6E6E73]">
                        day streak
                      </span>
                    </div>
                    <div className="border-l border-[#EAE6DD] pl-5">
                      <span className="text-xl font-bold text-[#151517] tabular-nums">
                        {computedStreak.best}d
                      </span>
                      <span className="block text-[11px] text-[#6E6E73]">
                        Best Streak
                      </span>
                    </div>
                  </div>
                </div>

                <Link
                  href="/reports"
                  className="rounded-full bg-[#F8F6F1]! border! border-[#E6E0D4]! px-3.5 py-1.5 text-xs font-semibold text-[#151517] no-underline hover:border-[#D4AF37]!"
                >
                  Full Streak Log →
                </Link>
              </div>

              <div className="pt-3 border-t border-[#EEE9DE]">
                <p className="text-xs font-medium text-[#6E6E73] mb-2.5">
                  Consistency Milestones
                </p>
                <div className="flex flex-wrap gap-2">
                  {STREAK_MILESTONES.map((days) => {
                    const unlocked = computedStreak.best >= days;
                    return (
                      <span
                        key={days}
                        className={`inline-flex items-center gap-1.5 rounded-full px-3 py-1 text-xs font-semibold border ${
                          unlocked
                            ? "bg-[#D4AF37]/20 border-[#D4AF37] text-[#7A5D0F]"
                            : "bg-[#F8F6F1] border-[#E6E0D4] text-[#8E8E93]"
                        }`}
                      >
                        <Award
                          className={`w-3.5 h-3.5 ${
                            unlocked ? "text-[#D4AF37]" : "text-[#C5C0B5]"
                          }`}
                        />
                        {days}-Day
                      </span>
                    );
                  })}
                </div>
              </div>
            </div>
          </div>

          {/* Group Play Quick-Join Bar & Monthly Classical Challenge */}
          <div className="grid grid-cols-1 lg:grid-cols-12 gap-6 text-left">
            {/* Group Play Quick-Join */}
            <div className="lg:col-span-7 rounded-2xl bg-[#151517] text-white p-6 border border-[#D4AF37]/20 shadow-sm flex flex-col justify-between gap-4">
              <div>
                <div className="inline-flex items-center gap-1.5 text-[11px] font-semibold uppercase tracking-[0.2em] text-[#D4AF37]">
                  <Users className="w-3.5 h-3.5" />
                  Group Play
                </div>
                <h3 className="font-playfair text-xl sm:text-2xl font-bold mt-1">
                  Practice Together
                </h3>
                <p className="text-xs text-white/65 mt-1">
                  Enter a 6-character class code to join, or host your own room.
                </p>
              </div>

              <form
                onSubmit={handleQuickJoinGroup}
                className="flex flex-col sm:flex-row gap-2.5"
              >
                <input
                  type="text"
                  maxLength={6}
                  value={groupCode}
                  onChange={(e) => setGroupCode(e.target.value.toUpperCase())}
                  placeholder="CLASS CODE"
                  className="flex-1 rounded-full border border-white/20 bg-white/5 px-4 py-2.5 text-sm font-mono tracking-widest text-white placeholder:text-white/40 focus:border-[#D4AF37] focus:outline-none"
                />
                <button
                  type="submit"
                  className="rounded-full bg-[#D4AF37]! px-5 py-2.5 text-xs font-bold uppercase tracking-wider text-[#151517] hover:bg-[#e3c252]! transition-colors"
                >
                  Join Room
                </button>
                <Link
                  href="/group-play"
                  className="inline-flex items-center justify-center rounded-full border! border-white/25! bg-white/5! px-5 py-2.5 text-xs font-semibold text-white no-underline hover:border-[#D4AF37]!"
                >
                  Host Room
                </Link>
              </form>
            </div>

            {/* Monthly Classical Challenge */}
            <div className="lg:col-span-5 rounded-2xl bg-gradient-to-br from-[#2B1F0B] via-[#17130D] to-[#151517] text-white p-6 border border-[#D4AF37]/35 shadow-sm flex flex-col justify-between gap-4">
              <div className="flex items-start justify-between gap-3">
                <div>
                  <div className="inline-flex items-center gap-1.5 text-[11px] font-semibold uppercase tracking-[0.2em] text-[#D4AF37]">
                    <Trophy className="w-3.5 h-3.5" />
                    Monthly Challenge
                  </div>
                  <h3 className="font-playfair text-xl sm:text-2xl font-bold mt-1">
                    Classical & Folk Pieces
                  </h3>
                  <p className="text-xs text-white/70 mt-1 leading-relaxed">
                    Score 80%+ on featured pieces to earn monthly tickets.
                  </p>
                </div>
                <div className="shrink-0 rounded-xl bg-[#D4AF37]/15 border border-[#D4AF37]/40 px-3 py-2 text-center">
                  <Sparkles className="w-4 h-4 text-[#D4AF37] mx-auto" />
                  <p className="text-sm font-bold text-[#D4AF37] mt-0.5 tabular-nums">
                    {goalData.challengeTickets}
                  </p>
                  <p className="text-[9px] uppercase tracking-wider text-white/60">
                    Tickets
                  </p>
                </div>
              </div>

              <Link
                href="/library?collection=seasonal-folk-challenge"
                className="inline-flex items-center justify-center gap-2 rounded-full bg-[#D4AF37]! px-5 py-2.5 text-xs font-bold uppercase tracking-wider text-[#151517] no-underline hover:bg-[#e3c252]! transition-colors self-start"
              >
                Open Challenge Pieces →
              </Link>
            </div>
          </div>

          {/* Quick-Start Video Guides Row */}
          <div className="rounded-2xl bg-white border border-[#EAE6DD] p-5 sm:p-6 shadow-sm text-left">
            <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2 mb-4">
              <div className="flex items-center gap-2">
                <Video className="w-5 h-5 text-[#D4AF37]" />
                <h3 className="font-playfair text-xl font-bold text-[#151517]">
                  Quick Video Guides
                </h3>
              </div>
              <Link
                href="/videos"
                className="text-xs font-semibold text-[#8E6F18] no-underline hover:underline"
              >
                Browse All Videos →
              </Link>
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-3.5">
              {QUICK_VIDEO_GUIDES.map((guide) => (
                <Link
                  key={guide.id}
                  href={`/videos?topic=${guide.id}`}
                  className="group rounded-xl border! border-[#EAE6DD]! bg-[#F8F6F1]! p-4 no-underline hover:border-[#D4AF37]! hover:bg-[#FDF8E8]! transition-all flex flex-col justify-between gap-2"
                >
                  <div className="flex items-center justify-between gap-2">
                    <PlayCircle className="w-5 h-5 text-[#D4AF37] group-hover:scale-110 transition-transform" />
                    <span className="text-[11px] font-medium text-[#6E6E73]">
                      {guide.duration}
                    </span>
                  </div>
                  <div>
                    <p className="font-semibold text-sm text-[#151517]">
                      {guide.title}
                    </p>
                    <p className="text-xs text-[#6E6E73] mt-1 leading-relaxed">
                      {guide.desc}
                    </p>
                  </div>
                </Link>
              ))}
            </div>
          </div>
        </section>
      </div>
      <Footer />
    </div>
  );
}
