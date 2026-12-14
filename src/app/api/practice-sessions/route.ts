/**
 * GET  /api/practice-sessions
 * POST /api/practice-sessions
 *
 * Reads/writes `public.practice_session_records` — the richer per-session table
 * (mistake_events, weak_areas, rhythm_inaccuracy, etc.) that:
 *   - `lib/practiceSessions/merge.ts` (`getMergedPracticeSessions`) reads from (GET)
 *   - `app/api/recovery-lessons/route.ts` reads mistake summaries from
 *   - `app/api/practice/generate-recovery/route.ts` reads per-lesson mistakes from
 *
 * NOTE: this is separate from `practice_sessions` (written client-side by
 * `syncToSupabase.ts`). That table only carries score/accuracy — no mistake_events
 * shape rich enough for recovery generation. Do not merge the two without checking
 * every consumer above.
 *
 * DB requirement: a unique constraint on (user_id, client_session_id) is needed for
 * the upsert below to be idempotent on replays:
 *
 *   alter table public.practice_session_records
 *     add constraint practice_session_records_user_client_uidx
 *     unique (user_id, client_session_id);
 *
 * RLS: this route uses the server (cookie-aware) Supabase client and always scopes
 * reads/writes to auth.uid(), so standard "user can only touch their own rows" RLS
 * policies on practice_session_records are assumed.
 */
import { NextResponse } from "next/server";
import { createServerSupabase } from "@/lib/supabase/server";
import { sessionToRecordPayload } from "@/lib/practiceSessions/mapSession";
import type { PracticeSession } from "@/datastore/sessionstorage";
import type { PracticeSessionRecordRow } from "@/lib/practiceSessions/types";

export const runtime = "nodejs";

function isValidSessionPayload(raw: unknown): raw is PracticeSession {
  if (!raw || typeof raw !== "object") return false;
  const s = raw as Record<string, unknown>;
  if (typeof s.id !== "string" || !s.id.trim()) return false;

  const lesson = s.lesson as Record<string, unknown> | undefined;
  if (
    !lesson ||
    typeof lesson !== "object" ||
    typeof lesson.uid !== "string" ||
    typeof lesson.id !== "string" ||
    typeof lesson.title !== "string" ||
    typeof lesson.source !== "string"
  ) {
    return false;
  }

  const perf = s.performance as Record<string, unknown> | undefined;
  if (
    !perf ||
    typeof perf !== "object" ||
    typeof perf.score !== "number" ||
    !Number.isFinite(perf.score) ||
    typeof perf.attempts !== "number" ||
    !Number.isFinite(perf.attempts)
  ) {
    return false;
  }

  const startMs = Number(s.startedAt);
  const endMs = Number(s.endedAt);
  if (
    !Number.isFinite(startMs) ||
    !Number.isFinite(endMs) ||
    Number.isNaN(new Date(startMs).getTime()) ||
    Number.isNaN(new Date(endMs).getTime())
  ) {
    return false;
  }

  if (
    typeof s.durationSec !== "number" ||
    !Number.isFinite(s.durationSec) ||
    s.durationSec < 0
  ) {
    return false;
  }

  return true;
}

export async function GET() {
  try {
    const supabase = await createServerSupabase();
    const {
      data: { user },
    } = await supabase.auth.getUser();

    if (!user) {
      // Not signed in: merge.ts falls back to local-only sessions on a non-200.
      return NextResponse.json(
        { ok: false, code: "UNAUTHORIZED", message: "Sign in required" },
        { status: 401 }
      );
    }

    const { data, error } = await supabase
      .from("practice_session_records")
      .select("*")
      .eq("user_id", user.id)
      .order("ended_at", { ascending: false })
      .limit(200);

    if (error) {
      console.error("practice-sessions GET", error);
      return NextResponse.json(
        { ok: false, code: "DB_ERROR", message: "Failed to load practice sessions" },
        { status: 500 }
      );
    }

    return NextResponse.json({
      ok: true,
      sessions: (data ?? []) as PracticeSessionRecordRow[],
    });
  } catch (e) {
    console.error("practice-sessions GET crashed:", e);
    return NextResponse.json(
      { ok: false, message: "Failed to load practice sessions" },
      { status: 500 }
    );
  }
}

export async function POST(req: Request) {
  try {
    const supabase = await createServerSupabase();
    const {
      data: { user },
    } = await supabase.auth.getUser();

    if (!user) {
      // Fire-and-forget caller (saveSession) should just drop this silently.
      return NextResponse.json(
        { ok: false, code: "UNAUTHORIZED", message: "Sign in required" },
        { status: 401 }
      );
    }

    let body: { session?: unknown };
    try {
      body = (await req.json()) as { session?: unknown };
    } catch {
      return NextResponse.json(
        { ok: false, code: "BAD_REQUEST", message: "Expected JSON body" },
        { status: 400 }
      );
    }

    if (!isValidSessionPayload(body?.session)) {
      return NextResponse.json(
        { ok: false, code: "BAD_REQUEST", message: "Invalid session payload" },
        { status: 400 }
      );
    }

    const rawPayload = sessionToRecordPayload(body.session);
    const payload = {
      ...rawPayload,
      duration_sec: Math.max(0, Math.round(rawPayload.duration_sec)),
      attempts: Math.max(1, Math.round(rawPayload.attempts)),
      score: Math.max(0, Math.min(100, Math.round(rawPayload.score))),
      accuracy_pct:
        rawPayload.accuracy_pct != null
          ? Math.max(0, Math.min(100, Math.round(rawPayload.accuracy_pct)))
          : null,
      correct_notes:
        rawPayload.correct_notes != null
          ? Math.max(0, Math.round(rawPayload.correct_notes))
          : null,
      incorrect_notes:
        rawPayload.incorrect_notes != null
          ? Math.max(0, Math.round(rawPayload.incorrect_notes))
          : null,
      total_scoreable:
        rawPayload.total_scoreable != null
          ? Math.max(0, Math.round(rawPayload.total_scoreable))
          : null,
      tempo_bpm:
        rawPayload.tempo_bpm != null
          ? Math.max(20, Math.min(300, Math.round(rawPayload.tempo_bpm)))
          : null,
    };

    const { data, error } = await supabase
      .from("practice_session_records")
      .upsert(
        { ...payload, user_id: user.id },
        { onConflict: "user_id,client_session_id" }
      )
      .select("id")
      .maybeSingle();

    if (error) {
      console.error("practice-sessions POST", error);
      return NextResponse.json(
        { ok: false, code: "DB_ERROR", message: "Failed to save practice session" },
        { status: 500 }
      );
    }

    return NextResponse.json({ ok: true, id: data?.id ?? null });
  } catch (e) {
    console.error("practice-sessions POST crashed:", e);
    return NextResponse.json(
      { ok: false, message: "Failed to save practice session" },
      { status: 500 }
    );
  }
}
