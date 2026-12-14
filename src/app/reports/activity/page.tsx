/* eslint-disable @typescript-eslint/no-explicit-any */
'use client';
import { usePathname } from "next/navigation";
import Image from "next/image";
import { useState, useMemo, useEffect } from "react";
import { ArrowUpDown } from "lucide-react";
import { getSessions, PracticeSession } from "@/datastore/sessionstorage";
import { getMergedPracticeSessions } from "@/lib/practiceSessions/merge";
import { getSupabaseBrowserClient } from "@/lib/supabase/browserclient";
const supabase = getSupabaseBrowserClient();

type RangeType = "week" | "month" | "3month" | "custom";

// ── Date range filter ──────────────────────────────────────────────
function isInRange(
  timestamp: number,
  range: RangeType,
  customFrom: string,
  customTo: string
): boolean {
  const now = new Date();

  if (range === "week") {
    const start = new Date(now);
    const diff = (now.getDay() + 6) % 7;
    start.setDate(now.getDate() - diff);
    start.setHours(0, 0, 0, 0);
    const end = new Date(start);
    end.setDate(start.getDate() + 7);
    return timestamp >= start.getTime() && timestamp < end.getTime();
  }
  if (range === "month") {
    const start = new Date(now.getFullYear(), now.getMonth(), 1);
    return timestamp >= start.getTime();
  }
  if (range === "3month") {
    const start = new Date(now);
    start.setMonth(now.getMonth() - 3);
    return timestamp >= start.getTime();
  }
  if (range === "custom" && customFrom && customTo) {
    // "T00:00:00" makes the date parse as local time instead of UTC
    const start = new Date(`${customFrom}T00:00:00`).getTime();
    const end = new Date(`${customTo}T00:00:00`).getTime() + 86_400_000; // inclusive end
    return timestamp >= start && timestamp < end;
  }
  return true;
}

async function fetchAllSessionsFromSupabase(): Promise<PracticeSession[]> {
  const {
    data: { session },
  } = await supabase.auth.getSession();

  if (!session?.user) {
    return getSessions();
  }

  const [sbRes, mergedSessions] = await Promise.all([
    supabase
      .from("practice_sessions")
      .select("*")
      .eq("user_id", session.user.id)
      .order("started_at", { ascending: false }),
    getMergedPracticeSessions(),
  ]);

  const { data, error } = sbRes;
  if (error) {
    console.warn("Failed to fetch sessions:", error.message);
  }

  const mappedSb: PracticeSession[] = (data ?? []).map((r: any) => ({
    id: r.id,
    startedAt: new Date(r.started_at).getTime(),
    endedAt: new Date(r.ended_at).getTime(),
    durationSec: r.duration_sec ?? 0,
    lesson: {
      uid: r.lesson_uid ?? "",
      id: r.lesson_id ?? "",
      title: r.lesson_title ?? "Untitled",
      source: r.lesson_source ?? "",
    },
    performance: {
      attempts: r.attempts ?? 1,
      score: r.score ?? 0,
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
  for (const s of mappedSb) byId.set(s.id, s);
  for (const s of mergedSessions) byId.set(s.id, s);
  return Array.from(byId.values()).sort((a, b) => b.startedAt - a.startedAt);
}

export default function ActivitiesReportPage() {
  const pathname = usePathname();
  const breadcrumbs = pathname.split('/').filter((segment) => segment);
  const [query, setQuery] = useState("");
  const [sessions, setSessions] = useState<PracticeSession[]>([]);
  const [loading, setLoading] = useState(true);
  const itemsPerPage = 5;
  const [currentPage, setCurrentPage] = useState(1);
  const startIndex = (currentPage - 1) * itemsPerPage;

  const [range, setRange] = useState<RangeType>("week");
  const [customFrom, setCustomFrom] = useState("");
  const [customTo, setCustomTo] = useState("");
  const [sortField, setSortField] = useState<"date" | "timespent" | "score">("date");
  const [sortDirection, setSortDirection] = useState<"asc" | "desc">("desc");

  useEffect(() => {
    fetchAllSessionsFromSupabase()
      .then(setSessions)
      .finally(() => setLoading(false));
  }, []);

  function formatTime(sec: number) {
    const m = Math.floor(sec / 60);
    const s = sec % 60;
    return `${m}m ${s}s`;
  }

  const rangedSessions = useMemo(
    () => sessions.filter((s) => isInRange(s.startedAt, range, customFrom, customTo)),
    [sessions, range, customFrom, customTo]
  );

  const totalTime = useMemo(
    () => rangedSessions.reduce((sum, s) => sum + s.durationSec, 0),
    [rangedSessions]
  );

  const lessonStats = useMemo(() => {
    const map: Record<string, any> = {};

    rangedSessions.forEach((s) => {
      const uid = s.lesson?.uid ?? "";
      const lessonId = s.lesson?.id ?? "";
      const title = s.lesson?.title ?? "Untitled";
      const source = s.lesson?.source ?? "";
      const key = uid || `${lessonId}__${source}`;
      if (!map[key]) {
        map[key] = {
          id: key,
          lessonId,
          title,
          source,
          category: s.sessionCategory ?? "unspecified",
          date: s.startedAt,
          attempt: 0,
          timespent: 0,
          scoreSum: 0,
          count: 0,
        };
      }
      if (s.startedAt > map[key].date) map[key].date = s.startedAt;
      map[key].attempt   += s.performance?.attempts ?? 0;
      map[key].timespent += s.durationSec ?? 0;
      map[key].scoreSum  += s.performance?.score ?? 0;
      map[key].count     += 1;
    });

    return Object.values(map).map((l: any) => ({
      ...l,
      score: l.count > 0 ? Math.round(l.scoreSum / l.count) : 0,
    }));
  }, [rangedSessions]);

  const filteredLessons = useMemo(() => {
    const q = query.toLowerCase();
    const filtered = lessonStats.filter(
      (l: any) =>
        (l.title ?? "").toLowerCase().includes(q) ||
        (l.source ?? "").toLowerCase().includes(q) ||
        (l.category ?? "").toLowerCase().includes(q)
    );

    return [...filtered].sort((a: any, b: any) => {
      const cmp =
        sortField === "date"
          ? a.date - b.date
          : sortField === "timespent"
            ? a.timespent - b.timespent
            : a.score - b.score;
      return sortDirection === "asc" ? cmp : -cmp;
    });
  }, [lessonStats, query, sortField, sortDirection]);

  function handleSort(field: "date" | "timespent" | "score") {
    if (sortField === field) {
      setSortDirection((d) => (d === "asc" ? "desc" : "asc"));
    } else {
      setSortField(field);
      setSortDirection("desc");
    }
  }

  // Reset to page 1 when filters or sort change
  useEffect(() => { setCurrentPage(1); }, [query, range, customFrom, customTo, sortField, sortDirection]);

  const currentItems = filteredLessons.slice(startIndex, startIndex + itemsPerPage);
  const totalPages   = Math.ceil(filteredLessons.length / itemsPerPage);

  // ✅ Print the current report (browser print dialog)
  const handlePrint = () => {
    window.print();
  };

  // ✅ Download the currently filtered table as a CSV file
  const handleDownloadCSV = () => {
    if (filteredLessons.length === 0) return;

    const headers = ["Title", "Source", "Category", "Date", "Attempts", "Time Spent", "Score"];

    const escapeCell = (value: string | number) => {
      const str = String(value ?? "");
      // Wrap in quotes and escape embedded quotes if the value contains a comma, quote, or newline
      return /[",\n]/.test(str) ? `"${str.replace(/"/g, '""')}"` : str;
    };

    const rows = filteredLessons.map((l: any) => [
      l.title,
      l.source,
      l.category.replace(/_/g, " "),
      new Date(l.date).toLocaleDateString(),
      l.attempt,
      formatTime(l.timespent),
      `${l.score}%`,
    ]);

    const csvContent = [headers, ...rows]
      .map((row) => row.map(escapeCell).join(","))
      .join("\n");

    const blob = new Blob([csvContent], { type: "text/csv;charset=utf-8;" });
    const url = URL.createObjectURL(blob);
    const link = document.createElement("a");
    link.href = url;
    link.download = `activity-report-${range}-${new Date().toISOString().split("T")[0]}.csv`;
    document.body.appendChild(link);
    link.click();
    document.body.removeChild(link);
    URL.revokeObjectURL(url);
  };

  return (
    <div className="p-4 sm:p-8 lg:p-16 bg-[#F8F6F1] min-h-screen">
      {/* Breadcrumb */}
      <div className="gap-2 p-2 flex items-center">
        <span className="text-lg sm:text-2xl text-[#6E6E73] font-medium">
          {breadcrumbs[0]?.[0]?.toUpperCase() + breadcrumbs[0]?.slice(1) || "Dashboard"}
        </span>
        <Image src="/Vector.svg" alt="arrow" width={8} height={8} className="inline-block mx-2" />
        <span className="text-lg sm:text-2xl text-[#151517] font-medium">My Activity</span>
      </div>

      {/* ── Main table card ────────────────────────────────────────── */}
      <div className="bg-[#FEFEFE] w-full rounded-2xl p-4 sm:p-6 mt-4">
        {/* Header totals */}
        <div className="flex flex-col sm:flex-row sm:justify-between gap-4 pt-4">
          <div className="flex flex-col gap-4 p-4 sm:p-6 border-b border-[#E3E3E3] text-[#151517] text-[16px] sm:text-[18px] font-medium">
            <span>Lessons : {loading ? "…" : lessonStats.length}</span>
            <span>Total Time : {Math.round(totalTime / 60)} Mins</span>
          </div>
          <div className="text-[#151517] space-x-8 px-4 sm:px-0">
            <Image
              src="/downloadbutton.svg"
              alt="download"
              width={21}
              height={21}
              className="inline-block cursor-pointer"
              onClick={handleDownloadCSV}
            />
            <Image
              src="/printreport.svg"
              alt="print"
              width={21}
              height={21}
              className="inline-block cursor-pointer"
              onClick={handlePrint}
            />
          </div>
        </div>

        {/* Search + Range filter */}
        <div className="flex flex-col sm:flex-row justify-between gap-3 mt-4">
          <div className="relative w-full max-w-md ml-0 sm:ml-4">
            <input
              type="text"
              placeholder="Quick Search"
              value={query}
              onChange={(e) => setQuery(e.target.value)}
              className="w-full rounded-lg border border-[#E8E8E9] bg-[#FEFEFE] px-4 py-2 pl-10 text-[#151517] placeholder-[#B9B9B9]"
            />
            <Image src="/searchicon.svg" alt="search" width={14} height={14} className="absolute left-3 top-1/2 transform -translate-y-1/2" />
          </div>

          <div className="relative">
            <select
              value={range}
              onChange={(e) => setRange(e.target.value as RangeType)}
              className="appearance-none rounded-lg border border-[#E8E8E9] bg-[#FEFEFE] px-4 py-2 pr-10 text-[#151517] text-[14px] font-medium hover:bg-gray-500/60 focus:outline-none w-full sm:w-auto"
            >
              <option value="week">Week</option>
              <option value="month">Month</option>
              <option value="3month">3 Months</option>
              <option value="custom">Custom</option>
            </select>
            <Image src="/Icon3.svg" alt="dropdown" width={12} height={12} className="absolute right-3 top-1/2 transform -translate-y-1/2 pointer-events-none" />
          </div>
        </div>

        {/* Custom date range */}
        {range === "custom" && (
          <div className="flex flex-col sm:flex-row gap-4 mt-4 ml-0 sm:ml-4">
            <div>
              <label className="block text-sm font-medium text-gray-700 mb-1">From</label>
              <input
                type="date"
                value={customFrom}
                max={customTo || undefined}
                onChange={(e) => setCustomFrom(e.target.value)}
                className="w-full sm:w-auto rounded-lg border border-[#E8E8E9] px-3 py-2 text-sm focus:outline-none focus:ring-2 focus:ring-purple-500"
              />
            </div>
            <div>
              <label className="block text-sm font-medium text-gray-700 mb-1">To</label>
              <input
                type="date"
                value={customTo}
                min={customFrom || undefined}
                onChange={(e) => setCustomTo(e.target.value)}
                className="w-full sm:w-auto rounded-lg border border-[#E8E8E9] px-3 py-2 text-sm focus:outline-none focus:ring-2 focus:ring-purple-500"
              />
            </div>
          </div>
        )}

        {/* Table */}
        <div className="mt-6 ml-0 sm:ml-4">
          <div className="rounded-xl border bg-white">
            <div className="overflow-x-auto">
              <table className="w-full border-collapse min-w-[640px]">
                <thead className="text-sm text-gray-500 border-b border-[#DEDEDE]">
                  <tr>
                    <th className="px-6 py-4 text-left font-medium">Title</th>
                    <th className="px-6 py-4 text-left font-medium">Source</th>
                    <th className="px-6 py-4 text-left font-medium">Category</th>
                    <th className="px-6 py-4 text-left font-medium">
                      <button
                        type="button"
                        onClick={() => handleSort("date")}
                        className="flex items-center gap-1 hover:text-gray-700"
                      >
                        Date <ArrowUpDown className="h-4 w-4" />
                      </button>
                    </th>
                    <th className="px-6 py-4 text-left font-medium">Attempts</th>
                    <th className="px-6 py-4 text-left font-medium">
                      <button
                        type="button"
                        onClick={() => handleSort("timespent")}
                        className="flex items-center gap-1 hover:text-gray-700"
                      >
                        Time Spent <ArrowUpDown className="h-4 w-4" />
                      </button>
                    </th>
                    <th className="px-6 py-4 text-left font-medium">
                      <button
                        type="button"
                        onClick={() => handleSort("score")}
                        className="flex items-center gap-1 hover:text-gray-700"
                      >
                        Score <ArrowUpDown className="h-4 w-4" />
                      </button>
                    </th>
                  </tr>
                </thead>

                <tbody>
                  {loading ? (
                    <tr>
                      <td colSpan={7} className="px-6 py-8 text-center text-gray-400">
                        Loading sessions…
                      </td>
                    </tr>
                  ) : currentItems.length === 0 ? (
                    <tr>
                      <td colSpan={7} className="px-6 py-8 text-center text-gray-400">
                        No results found
                      </td>
                    </tr>
                  ) : (
                    currentItems.map((lesson) => (
                      <tr
                        key={lesson.id}
                        className="border-b border-gray-200 text-sm last:border-none odd:bg-white even:bg-[#F7F7F7] hover:bg-gray-100 transition"
                      >
                        <td className="px-6 py-4 font-medium text-gray-900">{lesson.title}</td>
                        <td className="px-6 py-4 text-gray-700">{lesson.source}</td>
                        <td className="px-6 py-4 text-gray-500 capitalize text-xs">
                          {lesson.category.replace(/_/g, " ")}
                        </td>
                        <td className="px-6 py-4 text-gray-700">
                          {new Date(lesson.date).toLocaleDateString()}
                        </td>
                        <td className="px-6 py-4 text-gray-700">{lesson.attempt}</td>
                        <td className="px-6 py-4 text-gray-700">{formatTime(lesson.timespent)}</td>
                        <td className="px-6 py-4 font-medium text-gray-900">{lesson.score}%</td>
                      </tr>
                    ))
                  )}
                </tbody>
              </table>
            </div>

            {/* Pagination */}
            <div className="flex justify-end gap-6 px-6 py-4 mr-4 sm:mr-16">
              <button
                onClick={() => setCurrentPage((p) => p - 1)}
                disabled={currentPage === 1}
                className="disabled:opacity-50 text-[14px] text-[#09090B] font-medium"
              >
                Previous
              </button>
              <button
                onClick={() => setCurrentPage((p) => p + 1)}
                disabled={currentPage >= totalPages}
                className="disabled:opacity-50 text-[14px] text-[#09090B] font-medium"
              >
                Next
              </button>
            </div>
          </div>
        </div>
      </div>
    </div>
  );
}