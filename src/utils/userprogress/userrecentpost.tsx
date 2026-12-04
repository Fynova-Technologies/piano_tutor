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

function readGuestRecentLessons(): RecentLesson[] {
  if (typeof window === "undefined") return [];
  try {
    const raw = localStorage.getItem(GUEST_RECENT_KEY);
    if (!raw) return [];
    const parsed = JSON.parse(raw);
    return Array.isArray(parsed) ? (parsed as RecentLesson[]) : [];
  } catch {
    return [];
  }
}

function writeGuestRecentLessons(lessons: RecentLesson[]): void {
  if (typeof window === "undefined") return;
  try {
    localStorage.setItem(GUEST_RECENT_KEY, JSON.stringify(lessons.slice(0, 10)));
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
        .limit(10);

      if (error) {
        console.warn("[useRecentLessons] fetch error:", error.message);
      } else {
        setRecentLessons((data as RecentLesson[]) ?? []);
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
          const next = [
            guestEntry,
            ...existing.filter(
              (r) =>
                !(
                  r.lesson_id === params.lesson_id &&
                  r.fkid === params.fkid &&
                  (r.category ?? null) === (params.category ?? null)
                )
            ),
          ].slice(0, 10);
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
          iscompleted: params.isCompleted ?? false, // ← now actually persisted
        };

        const { error } = await supabase
          .from("recent_lessons")
          .upsert(row, { onConflict: "user_id,lesson_id" });

        if (error) {
          console.warn("[useRecentLessons] upsert error:", error.message);
        } else {
          setRecentLessons((prev) =>
            [
              { id: params.lesson_id, ...row } as unknown as RecentLesson,
              ...prev.filter((r) => r.lesson_id !== params.lesson_id),
            ].slice(0, 10)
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