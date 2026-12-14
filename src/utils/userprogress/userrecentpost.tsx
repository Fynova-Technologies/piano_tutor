// utils/userprogress/userrecentpost.ts
"use client";
import { useEffect, useState, useCallback, useRef } from "react";
import { getSupabaseBrowserClient } from "@/lib/supabase/browserclient";

export type RecentLesson = {
  id: string;
  lesson_id: string;
  lesson_title: string;
  file: string | null;
  unit_id: string;
  fkid: string;
  source: string;
  course_title: string;
  image_url: string | null;
  progress: number;
  played_at: string;
  category?: "method_lesson" | "technique_lesson" | null;
  iscompleted: boolean; // ← added
};

const GUEST_RECENT_KEY = "keynata_recent_lessons_guest_v1";

function recentCompositeKey(entry: {
  category?: string | null;
  fkid?: string | null;
  lesson_id: string;
}): string {
  return `${entry.category ?? ""}::${entry.fkid ?? ""}::${entry.lesson_id}`;
}

function deduplicateRecentLessons(list: RecentLesson[]): RecentLesson[] {
  const seen = new Set<string>();
  const out: RecentLesson[] = [];
  for (const item of list) {
    const key = recentCompositeKey(item);
    if (seen.has(key)) continue;
    seen.add(key);
    out.push({ ...item, id: item.id || key });
    if (out.length >= 10) break;
  }
  return out;
}

function readGuestRecentLessons(): RecentLesson[] {
  if (typeof window === "undefined") return [];
  try {
    const raw = localStorage.getItem(GUEST_RECENT_KEY);
    if (!raw) return [];
    const parsed = JSON.parse(raw);
    return Array.isArray(parsed)
      ? deduplicateRecentLessons(parsed as RecentLesson[])
      : [];
  } catch {
    return [];
  }
}

function writeGuestRecentLessons(lessons: RecentLesson[]): void {
  if (typeof window === "undefined") return;
  try {
    localStorage.setItem(
      GUEST_RECENT_KEY,
      JSON.stringify(deduplicateRecentLessons(lessons))
    );
  } catch {
    // ignore storage quota errors
  }
}

export function useRecentLessons() {
  const supabaseRef = useRef(getSupabaseBrowserClient());
  const supabase = supabaseRef.current;

  const [recentLessons, setRecentLessons] = useState<RecentLesson[]>([]);
  const [loading, setLoading] = useState(true);

  const fetchRecentLessons = useCallback(async () => {
    setLoading(true);
    try {
      const {
        data: { session },
      } = await supabase.auth.getSession();

      if (!session?.user) {
        setRecentLessons(readGuestRecentLessons());
        return;
      }

      const user = session.user;

      const { data, error } = await supabase
        .from("recent_lessons")
        .select("*")
        .eq("user_id", user.id)
        .order("played_at", { ascending: false })
        .limit(30);

      if (error) {
        console.warn("[useRecentLessons] fetch error:", error.message);
      } else {
        setRecentLessons(
          deduplicateRecentLessons((data as RecentLesson[]) ?? [])
        );
      }
    } catch (err) {
      console.warn("[useRecentLessons] fetch exception:", err);
    } finally {
      setLoading(false);
    }
  }, [supabase]);

  const saveRecentLesson = useCallback(
    async (params: {
      lesson_id: string;
      lesson_title: string;
      file?: string;
      unit_id: string;
      fkid: string;
      source?: string;
      course_title: string;
      image_url?: string;
      progress?: number;
      category?: "method_lesson" | "technique_lesson" | null;
      isCompleted?: boolean;
    }) => {
      try {
        const {
          data: { session },
        } = await supabase.auth.getSession();

        const playedAt = new Date().toISOString();
        const entryKey = recentCompositeKey({
          category: params.category ?? null,
          fkid: params.fkid,
          lesson_id: params.lesson_id,
        });

        if (!session?.user) {
          const guestEntry: RecentLesson = {
            id: `guest-${params.category ?? "lesson"}-${params.fkid}-${params.lesson_id}`,
            lesson_id: params.lesson_id,
            lesson_title: params.lesson_title,
            file: params.file ?? null,
            unit_id: params.unit_id,
            fkid: params.fkid,
            source: params.source ?? "",
            course_title: params.course_title,
            image_url: params.image_url ?? null,
            progress: params.progress ?? 0,
            played_at: playedAt,
            category: params.category ?? null,
            iscompleted: params.isCompleted ?? false,
          };
          const existing = readGuestRecentLessons();
          const next = deduplicateRecentLessons([
            guestEntry,
            ...existing.filter((r) => recentCompositeKey(r) !== entryKey),
          ]);
          writeGuestRecentLessons(next);
          setRecentLessons(next);
          return;
        }

        const user = session.user;

        const row = {
          user_id: user.id,
          lesson_id: params.lesson_id,
          lesson_title: params.lesson_title,
          file: params.file ?? null,
          unit_id: params.unit_id,
          fkid: params.fkid,
          source: params.source ?? "",
          course_title: params.course_title,
          image_url: params.image_url ?? null,
          progress: params.progress ?? 0,
          played_at: playedAt,
          category: params.category ?? null,
          iscompleted: params.isCompleted ?? false,
        };

        let { error } = await supabase
          .from("recent_lessons")
          .upsert(row, { onConflict: "user_id,category,fkid,lesson_id" });

        if (error) {
          let existingQuery = supabase
            .from("recent_lessons")
            .select("id")
            .eq("user_id", user.id)
            .eq("fkid", params.fkid)
            .eq("lesson_id", params.lesson_id);

          existingQuery =
            params.category != null
              ? existingQuery.eq("category", params.category)
              : existingQuery.is("category", null);

          const { data: existingRows } = await existingQuery.limit(1);
          const existingId = existingRows?.[0]?.id as string | undefined;

          if (existingId) {
            const updateRes = await supabase
              .from("recent_lessons")
              .update(row)
              .eq("id", existingId);
            error = updateRes.error;
          } else {
            const insertRes = await supabase.from("recent_lessons").insert(row);
            if (insertRes.error && insertRes.error.code === "23505") {
              const fallbackRes = await supabase
                .from("recent_lessons")
                .upsert(row, { onConflict: "user_id,lesson_id" });
              error = fallbackRes.error;
            } else {
              error = insertRes.error;
            }
          }
        }

        if (error) {
          console.warn("[useRecentLessons] upsert error:", error.message);
        } else {
          setRecentLessons((prev) =>
            deduplicateRecentLessons([
              { id: entryKey, ...row } as unknown as RecentLesson,
              ...prev.filter((r) => recentCompositeKey(r) !== entryKey),
            ])
          );
        }
      } catch (err) {
        console.warn("[useRecentLessons] unexpected error:", err);
      }
    },
    [supabase]
  );

  useEffect(() => {
    fetchRecentLessons();
  }, [fetchRecentLessons]);

  return {
    recentLessons,
    loading,
    saveRecentLesson,
    refetch: fetchRecentLessons,
  };
}