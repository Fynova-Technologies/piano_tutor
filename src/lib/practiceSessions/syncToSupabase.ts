import type { PracticeSession } from "@/datastore/sessionstorage";
import { getSupabaseBrowserClient } from "@/lib/supabase/browserclient";

const supabase = getSupabaseBrowserClient();

// Retry queue — survives brief network hiccups
const pendingQueue: PracticeSession[] = [];
let flushScheduled = false;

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

function scheduleFlush() {
  if (flushScheduled) return;
  flushScheduled = true;
  setTimeout(flushQueue, 2000); // small delay so rapid saves batch nicely
}

async function flushQueue() {
  flushScheduled = false;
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

  const rows = batch.map((s) => ({
    id: s.id,
    user_id: user.id,
    started_at: new Date(s.startedAt).toISOString(),
    ended_at: new Date(s.endedAt).toISOString(),
    duration_sec: s.durationSec,

    lesson_uid: s.lesson.uid,
    lesson_id: s.lesson.id,
    lesson_title: s.lesson.title,
    lesson_source: s.lesson.source,

    attempts: s.performance.attempts,
    score: s.performance.score,
    accuracy: s.performance.accuracy ?? null,
    correct_notes: s.performance.correctNotes ?? null,
    incorrect_notes: s.performance.incorrectNotes ?? null,
    total_scoreable: s.performance.totalScoreable ?? null,

    session_category: s.sessionCategory ?? null,
    lesson_file: s.lessonFile ?? null,
    tempo_bpm: s.tempoBpm ?? null,
    completion_status: s.completionStatus ?? null,
    weak_areas: s.weakAreas ?? null,
    mistake_events: s.mistakeEvents ?? null,
    ai_feedback_snapshot: s.aiFeedbackSnapshot ?? null,
    progress_metrics: s.progressMetrics ?? null,
  }));

  const { error } = await supabase
    .from("practice_sessions")
    .upsert(rows, { onConflict: "id" }); // upsert = safe to retry

  if (error) {
    console.warn("Supabase sync failed:", error.message);
    // Re-queue failed batch so it retries
    pendingQueue.unshift(...batch);
    scheduleFlush();
  }
}

/** Call this from saveSession() — fire and forget */
export function queuePracticeSessionSync(session: PracticeSession) {
  pendingQueue.push(session);
  scheduleFlush();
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