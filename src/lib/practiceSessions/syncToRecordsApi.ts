import type { PracticeSession } from "@/datastore/sessionstorage";
import { getSupabaseBrowserClient } from "@/lib/supabase/browserclient";

/**
 * Pushes sessions to POST /api/practice-sessions -> practice_session_records.
 * Mirrors the retry-queue pattern in `syncToSupabase.ts`, kept as a separate queue
 * since it targets a different table with a different shape.
 */
type QueuedRecord = {
  session: PracticeSession;
  retries: number;
};

const MAX_RETRIES = 5;
const BASE_DELAY_MS = 2000;

const pendingQueue: QueuedRecord[] = [];
let flushTimer: ReturnType<typeof setTimeout> | null = null;

function isNonRetryableStatus(status: number): boolean {
  return status >= 400 && status < 500 && status !== 408 && status !== 429;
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
    data: { session: authSession },
  } = await getSupabaseBrowserClient().auth.getSession();

  if (!authSession?.user) {
    // Guest user — sessions are already persisted in localStorage; skip cloud sync.
    pendingQueue.length = 0;
    return;
  }

  const batch = pendingQueue.splice(0, pendingQueue.length);
  let maxRetryDelay = 0;

  for (const item of batch) {
    try {
      const res = await fetch("/api/practice-sessions", {
        method: "POST",
        credentials: "include",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ session: item.session }),
      });

      if (res.status === 401) {
        // Not signed in — drop silently, don't requeue forever for guests.
        continue;
      }

      if (isNonRetryableStatus(res.status)) {
        console.warn("practice_session_records non-retryable failure, dropping:", res.status);
        continue;
      }

      if (!res.ok) {
        const nextRetries = item.retries + 1;
        if (nextRetries <= MAX_RETRIES) {
          pendingQueue.push({ session: item.session, retries: nextRetries });
          maxRetryDelay = Math.max(maxRetryDelay, BASE_DELAY_MS * Math.pow(2, nextRetries - 1));
        } else {
          console.warn("practice_session_records max retries exceeded, dropping:", res.status);
        }
      }
    } catch (e) {
      const nextRetries = item.retries + 1;
      if (nextRetries <= MAX_RETRIES) {
        pendingQueue.push({ session: item.session, retries: nextRetries });
        maxRetryDelay = Math.max(maxRetryDelay, BASE_DELAY_MS * Math.pow(2, nextRetries - 1));
      } else {
        console.warn("practice_session_records max retries exceeded, dropping:", e);
      }
    }
  }

  if (pendingQueue.length > 0) {
    scheduleFlush(maxRetryDelay || BASE_DELAY_MS);
  }
}

/** Call this from saveSession() — fire and forget */
export function queuePracticeRecordSync(session: PracticeSession) {
  pendingQueue.push({ session, retries: 0 });
  scheduleFlush(BASE_DELAY_MS);
}