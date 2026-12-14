/**
 * GET /api/recovery-lessons
 * History of AI-generated recovery drills + recent source-lesson options from practice_session_records.
 */
import { NextResponse } from "next/server";
import { createServerSupabase } from "@/lib/supabase/server";

export const runtime = "nodejs";

export async function GET() {
  try {
    const supabase = await createServerSupabase();
    const {
      data: { user },
    } = await supabase.auth.getUser();

    if (!user) {
      return NextResponse.json(
        { ok: false, code: "UNAUTHORIZED", message: "Sign in required" },
        { status: 401 }
      );
    }

    const { data: recoveryRows, error: rErr } = await supabase
      .from("recovery_generated_lessons")
      .select(
        "id, source_lesson_uid, source_lesson_title, source_lesson_source, title, created_at, meta"
      )
      .eq("user_id", user.id)
      .order("created_at", { ascending: false })
      .limit(40);

    if (rErr) {
      console.error("recovery-lessons select", rErr);
      return NextResponse.json(
        { ok: false, message: "Failed to load recovery lessons", code: "DB_ERROR" },
        { status: 500 }
      );
    }

    const { data: sessionRows, error: sErr } = await supabase
      .from("practice_session_records")
      .select(
        "lesson_uid, lesson_title, lesson_source, session_category, ended_at, score, mistake_events"
      )
      .eq("user_id", user.id)
      .order("ended_at", { ascending: false })
      .limit(80);

    if (sErr) {
      console.error("recovery-lessons sessions", sErr);
    }

    const seen = new Set<string>();
    const sourceOptions: {
      lessonUid: string;
      lessonTitle: string;
      lessonSource: string;
      lastSessionAt: string;
      recentScore: number | null;
    }[] = [];

    for (const row of sessionRows ?? []) {
      const uid = row.lesson_uid;
      if (
        !uid ||
        row.session_category === "recovery_drill" ||
        uid.startsWith("recovery-") ||
        seen.has(uid)
      ) {
        continue;
      }
      seen.add(uid);
      sourceOptions.push({
        lessonUid: uid,
        lessonTitle: row.lesson_title ?? "",
        lessonSource: row.lesson_source ?? "",
        lastSessionAt: row.ended_at,
        recentScore: row.score ?? null,
      });
      if (sourceOptions.length >= 24) break;
    }

    const recoveryList = recoveryRows ?? [];
    const recoveryStatsMap = new Map<
      string,
      { high_score: number | null; last_score: number | null; times_played: number }
    >();

    if (recoveryList.length > 0) {
      const recoveryUids = recoveryList.map((r) => `recovery-gen-${r.id}`);
      const { data: drillPlays, error: dpErr } = await supabase
        .from("practice_session_records")
        .select("lesson_uid, score, ended_at")
        .eq("user_id", user.id)
        .in("lesson_uid", recoveryUids)
        .order("ended_at", { ascending: false });

      if (dpErr) {
        console.error("recovery-lessons drill play stats", dpErr);
      } else {
        for (const play of drillPlays ?? []) {
          const uid = play.lesson_uid;
          if (!uid) continue;
          const numericScore =
            typeof play.score === "number" && Number.isFinite(play.score)
              ? play.score
              : null;
          const prev = recoveryStatsMap.get(uid);
          if (!prev) {
            recoveryStatsMap.set(uid, {
              high_score: numericScore,
              last_score: numericScore,
              times_played: 1,
            });
          } else {
            prev.times_played += 1;
            if (numericScore != null) {
              prev.high_score =
                prev.high_score != null
                  ? Math.max(prev.high_score, numericScore)
                  : numericScore;
            }
          }
        }
      }
    }

    const enrichedRecoveryLessons = recoveryList.map((row) => {
      const stats = recoveryStatsMap.get(`recovery-gen-${row.id}`);
      return {
        ...row,
        high_score: stats ? stats.high_score : null,
        last_score: stats ? stats.last_score : null,
        times_played: stats ? stats.times_played : 0,
      };
    });

    const mistakeSummary = (sessionRows ?? [])
      .filter(
        (row) =>
          row.session_category !== "recovery_drill" &&
          !row.lesson_uid?.startsWith("recovery-")
      )
      .slice(0, 12)
      .map((row) => {
        const ev = row.mistake_events;
        const n = Array.isArray(ev) ? ev.length : 0;
        return {
          lessonUid: row.lesson_uid,
          endedAt: row.ended_at,
          mistakeEventCount: n,
          score: row.score,
        };
      });

    return NextResponse.json({
      ok: true,
      recoveryLessons: enrichedRecoveryLessons,
      sourceOptions,
      recentMistakeSummary: mistakeSummary,
    });
  } catch (e) {
    console.error("recovery-lessons GET crashed:", e);
    return NextResponse.json(
      { ok: false, message: "Failed to load recovery lessons" },
      { status: 500 }
    );
  }
}
