import type { PracticeSession } from "@/datastore/sessionstorage";
import { getSupabaseBrowserClient } from "@/lib/supabase/browserclient";

const supabase = getSupabaseBrowserClient();

type QueuedSession = {
  session: PracticeSession;
  retries: number;
};

const MAX_RETRIES = 5;
const BASE_DELAY_MS = 2000;

// Retry queue — survives brief network hiccups
const pendingQueue: QueuedSession[] = [];
let flushTimer: ReturnType<typeof setTimeout> | null = null;

// ✅ Lightweight pub/sub: lets other parts of the app (e.g. useLessonPlayCount)
// react to "a session was queued for sync" without needing a promise back from
// queuePracticeSessionSync, and without saveSession()'s call site needing to
// know anything about play counts.
type SessionQueuedListener = (session: PracticeSession) => void;
const sessionQueuedListeners = new Set<SessionQueuedListener>();

export function onSessionQueued(listener: SessionQueuedListener): () => void {
  sessionQueuedListeners.add(listener);
  return () => {
    sessionQueuedListeners.delete(listener);
  };
}

function isNonRetryableSupabaseError(
  error: { code?: string; message?: string },
  status?: number
): boolean {
  if (typeof status === "number" && status >= 400 && status < 500 && status !== 408 && status !== 429) {
    return true;
  }
  const code = String(error.code ?? "");
  if (/^(42501|42P01|42703|22|23|PGRST[123])/i.test(code)) {
    return true;
  }
  const msg = (error.message ?? "").toLowerCase();
  return (
    msg.includes("row-level security") ||
    msg.includes("permission denied") ||
    msg.includes("schema cache") ||
    msg.includes("violates")
  );
}

function scheduleFlush(delayMs = BASE_DELAY_MS) {
  if (flushTimer !== null) return;
  flushTimer = setTimeout(() => {
    flushTimer = null;
    void flushQueue();
  }, delayMs);
}

async function flushQueue() {
  if (pendingQueue.length === 0) return;

  const {
    data: { session },
  } = await supabase.auth.getSession();
  const user = session?.user;
  if (!user) {
    // Guest user — sessions are already persisted in localStorage; skip cloud sync.
    pendingQueue.length = 0;
    return;
  }

  const batch = pendingQueue.splice(0, pendingQueue.length);

  const roundInt = (v: number): number => Math.round(Number.isFinite(v) ? v : 0);
  const roundOptInt = (v: number | null | undefined): number | null =>
    v != null && Number.isFinite(v) ? Math.round(v) : null;

  const rows = batch.map(({ session: s }) => ({
    id: s.id,
    user_id: user.id,
    started_at: new Date(s.startedAt).toISOString(),
    ended_at: new Date(s.endedAt).toISOString(),
    duration_sec: Math.max(0, roundInt(s.durationSec)),

    lesson_uid: s.lesson.uid,
    lesson_id: s.lesson.id,
    lesson_title: s.lesson.title,
    lesson_source: s.lesson.source,

    attempts: Math.max(1, roundInt(s.performance.attempts)),
    score: roundInt(s.performance.score),
    accuracy: roundOptInt(s.performance.accuracy),
    correct_notes: roundOptInt(s.performance.correctNotes),
    incorrect_notes: roundOptInt(s.performance.incorrectNotes),
    total_scoreable: roundOptInt(s.performance.totalScoreable),

    session_category: s.sessionCategory ?? null,
    lesson_file: s.lessonFile ?? null,
    tempo_bpm: roundOptInt(s.tempoBpm),
    completion_status: s.completionStatus ?? null,
    weak_areas: s.weakAreas ?? null,
    mistake_events: s.mistakeEvents ?? null,
    ai_feedback_snapshot: s.aiFeedbackSnapshot ?? null,
    progress_metrics: s.progressMetrics ?? null,
  }));

  try {
    const { error, status } = await supabase
      .from("practice_sessions")
      .upsert(rows, { onConflict: "id" }); // upsert = safe to retry

    if (error) {
      if (isNonRetryableSupabaseError(error, status)) {
        console.warn("Supabase sync non-retryable error, dropping batch:", error.message);
        return;
      }

      console.warn("Supabase sync failed:", error.message);
      let maxDelay = 0;
      const retryable: QueuedSession[] = [];
      for (const item of batch) {
        const nextRetries = item.retries + 1;
        if (nextRetries <= MAX_RETRIES) {
          retryable.push({ session: item.session, retries: nextRetries });
          maxDelay = Math.max(maxDelay, BASE_DELAY_MS * Math.pow(2, nextRetries - 1));
        }
      }
      if (retryable.length > 0) {
        pendingQueue.unshift(...retryable);
        scheduleFlush(maxDelay || BASE_DELAY_MS);
      } else {
        console.warn("Supabase sync max retries exceeded, dropping batch.");
      }
    }
  } catch (e) {
    console.warn("Supabase sync exception:", e);
    let maxDelay = 0;
    const retryable: QueuedSession[] = [];
    for (const item of batch) {
      const nextRetries = item.retries + 1;
      if (nextRetries <= MAX_RETRIES) {
        retryable.push({ session: item.session, retries: nextRetries });
        maxDelay = Math.max(maxDelay, BASE_DELAY_MS * Math.pow(2, nextRetries - 1));
      }
    }
    if (retryable.length > 0) {
      pendingQueue.unshift(...retryable);
      scheduleFlush(maxDelay || BASE_DELAY_MS);
    }
  }
}

/** Call this from saveSession() — fire and forget */
export function queuePracticeSessionSync(session: PracticeSession) {
  pendingQueue.push({ session, retries: 0 });
  scheduleFlush(BASE_DELAY_MS);
  // ✅ notify listeners (e.g. useLessonPlayCount) that this session was queued
  sessionQueuedListeners.forEach((listener) => listener(session));
}

/** Optional: fetch a user's full session history from Supabase */
export async function fetchSessionsFromSupabase(): Promise<PracticeSession[]> {
  // current — relies entirely on RLS
  const {
    data: { session },
  } = await supabase.auth.getSession();
  const user = session?.user;
  if (!user) return [];
  
  const { data, error } = await supabase
    .from("practice_sessions")
    .select("*")
    .eq("user_id", user.id)
    .order("started_at", { ascending: false });

  

  if (error || !data) return [];

  

  // eslint-disable-next-line @typescript-eslint/no-explicit-any
  return data.map((r: { id: any; started_at: string | number | Date; ended_at: string | number | Date; duration_sec: any; lesson_uid: any; lesson_id: any; lesson_title: any; lesson_source: any; attempts: any; score: any; accuracy: any; correct_notes: any; incorrect_notes: any; total_scoreable: any; session_category: any; lesson_file: any; tempo_bpm: any; completion_status: any; weak_areas: any; mistake_events: any; ai_feedback_snapshot: any; progress_metrics: any; }) => ({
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
}