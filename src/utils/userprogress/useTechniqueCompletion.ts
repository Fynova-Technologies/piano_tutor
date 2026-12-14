/* eslint-disable @typescript-eslint/no-explicit-any */
import { useEffect, useState, useCallback } from "react";
import { getSupabaseBrowserClient } from "@/lib/supabase/browserclient";
import {
  markTechniqueUnitCompleted,
  unlockTechniqueUnit,
  upsertLessonScore,
  upsertTechniqueProgress,
} from "./progressService";

const LOCAL_TECH_DONE_KEY = "keynata_technique_completed_v1";
const LOCAL_TECH_UNIT_KEY = "keynata_technique_units_guest_v1";

function readLocalTechDone(): Record<string, boolean> {
  if (typeof window === "undefined") return {};
  try {
    const raw = localStorage.getItem(LOCAL_TECH_DONE_KEY);
    const parsed = raw ? JSON.parse(raw) : {};
    return parsed && typeof parsed === "object" && !Array.isArray(parsed)
      ? (parsed as Record<string, boolean>)
      : {};
  } catch {
    return {};
  }
}

function writeLocalTechDone(fkid: string, lessonId: string, done: boolean): Record<string, boolean> {
  const map = readLocalTechDone();
  map[`${fkid}:${lessonId}`] = done;
  if (typeof window !== "undefined") {
    try {
      localStorage.setItem(LOCAL_TECH_DONE_KEY, JSON.stringify(map));
    } catch {
      // ignore storage quota errors
    }
  }
  return map;
}

function writeGuestUnitStatus(fkid: string, status: { unlocked?: boolean; completed?: boolean }) {
  if (typeof window === "undefined") return;
  try {
    const raw = localStorage.getItem(LOCAL_TECH_UNIT_KEY);
    const parsed = raw ? JSON.parse(raw) : {};
    const map = parsed && typeof parsed === "object" && !Array.isArray(parsed) ? parsed : {};
    map[fkid] = { ...(map[fkid] ?? {}), ...status };
    localStorage.setItem(LOCAL_TECH_UNIT_KEY, JSON.stringify(map));
  } catch {
    // ignore storage quota errors
  }
}

export function useTechniqueCompletion() {
  const [userId, setUserId] = useState<string | null>(null);

  useEffect(() => {
    const supabase = getSupabaseBrowserClient();
    let active = true;
    supabase.auth.getSession().then(({ data }: any) => {
      if (active) setUserId(data.session?.user?.id ?? null);
    });
    const {
      data: { subscription },
    } = supabase.auth.onAuthStateChange((_event: any, session: any) => {
      if (active) setUserId(session?.user?.id ?? null);
    });
    return () => {
      active = false;
      subscription.unsubscribe();
    };
  }, []);

  const completeTechnique = useCallback(
    async (lessonId: string, fkid?: string) => {
      if (!fkid) return;
      const fk = String(fkid);
      const lid = String(lessonId);
      const localDoneMap = writeLocalTechDone(fk, lid, true);

      const supabase = getSupabaseBrowserClient();
      let activeUserId = userId;
      if (!activeUserId) {
        const { data } = await supabase.auth.getSession();
        activeUserId = data.session?.user?.id ?? null;
      }

      const techniquesRes = await fetch("/techniques.json")
        .then((r) => (r.ok ? r.json() : { Techniques: [] }))
        .catch(() => ({ Techniques: [] }));
      const units: any[] = techniquesRes?.Techniques ?? [];
      const unitIdx = units.findIndex((u: any) => String(u.fkid) === fk);
      const unit = unitIdx >= 0 ? units[unitIdx] : undefined;
      const targetLesson = unit?.unitlessons?.find((l: any) => String(l.id) === lid);
      const uid = targetLesson?.source
        ? `${targetLesson.source}-${lid}`
        : `technique-${fk}-${lid}`;

      await upsertLessonScore(activeUserId, {
        lesson_uid: uid,
        fkid: fk,
        lesson_id: lid,
        category: "technique_lesson",
        high_score: 80,
        last_score: 80,
        play_count: 1,
        trophy: "bronze",
        completed: true,
        best_tempo_bpm: targetLesson?.bpm ?? 100,
      });

      if (!activeUserId) {
        const allDone =
          Boolean(unit?.unitlessons?.length) &&
          unit.unitlessons.every((l: any) => localDoneMap[`${fk}:${String(l.id)}`] === true);
        if (allDone) {
          writeGuestUnitStatus(fk, { unlocked: true, completed: true });
          const nextUnit = units[unitIdx + 1];
          if (nextUnit) {
            writeGuestUnitStatus(String(nextUnit.fkid), { unlocked: true });
          }
        }
        return;
      }

      await upsertTechniqueProgress(activeUserId, fk, lid, true);

      const { data: progressRows } = await supabase
        .from("technique_progress")
        .select("lesson_id, completed")
        .eq("user_id", activeUserId)
        .eq("fkid", fk);

      const completedIds = new Set(
        (progressRows ?? [])
          .filter((r: { completed: any }) => r.completed)
          .map((r: { lesson_id: any }) => String(r.lesson_id))
      );
      completedIds.add(lid);
      const allDone =
        Boolean(unit?.unitlessons?.length) &&
        unit.unitlessons.every((l: any) => completedIds.has(String(l.id)));

      if (allDone) {
        await markTechniqueUnitCompleted(activeUserId, fk);
        const nextUnit = units[unitIdx + 1];
        if (nextUnit) {
          await unlockTechniqueUnit(activeUserId, String(nextUnit.fkid));
        }
      }
    },
    [userId]
  );

  return { completeTechnique };
}