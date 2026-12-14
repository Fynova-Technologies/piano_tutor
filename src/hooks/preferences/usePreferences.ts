"use client";
// hooks/preferences/usePreferences.ts

import { useState, useEffect, useCallback, useRef } from "react";
import {
  UserPreferences,
  DEFAULT_PREFERENCES,
} from "@/types/preferences";
import {
  loadPreferences,
  savePreferences,
} from "@/lib/preferences/supabase";
import { loadLocalUserPreferences } from "@/lib/userSettings/preferencesSettings";

type SaveStatus = "idle" | "saving" | "saved" | "error";

interface UsePreferencesReturn {
  preferences: UserPreferences;
  updatePreferences: <K extends keyof UserPreferences>(
    section: K,
    value: Partial<UserPreferences[K]>
  ) => void;
  saveStatus: SaveStatus;
  loading: boolean;
}

const DEBOUNCE_MS = 800;

export function usePreferences(): UsePreferencesReturn {
  const [preferences, setPreferences] =
    useState<UserPreferences>(DEFAULT_PREFERENCES);
  const [loading, setLoading] = useState(true);
  const [saveStatus, setSaveStatus] = useState<SaveStatus>("idle");

  const pendingRef = useRef<UserPreferences | null>(null);
  const timerRef = useRef<ReturnType<typeof setTimeout> | null>(null);
  const statusTimerRef = useRef<ReturnType<typeof setTimeout> | null>(null);
  const isMountedRef = useRef(true);

  useEffect(() => {
    isMountedRef.current = true;
    let cancelled = false;

    setPreferences(loadLocalUserPreferences());

    loadPreferences()
      .then((prefs) => {
        if (!cancelled) setPreferences(prefs);
      })
      .catch(() => {})
      .finally(() => {
        if (!cancelled) setLoading(false);
      });

    return () => {
      cancelled = true;
      isMountedRef.current = false;
      if (timerRef.current) {
        clearTimeout(timerRef.current);
        timerRef.current = null;
      }
      if (statusTimerRef.current) {
        clearTimeout(statusTimerRef.current);
        statusTimerRef.current = null;
      }
      if (pendingRef.current) {
        const toFlush = pendingRef.current;
        pendingRef.current = null;
        void savePreferences(toFlush).catch(() => {});
      }
    };
  }, []);

  // Debounced save
  const scheduleSave = useCallback((next: UserPreferences) => {
    pendingRef.current = next;
    setSaveStatus("saving");

    if (timerRef.current) clearTimeout(timerRef.current);
    if (statusTimerRef.current) clearTimeout(statusTimerRef.current);

    timerRef.current = setTimeout(async () => {
      timerRef.current = null;
      if (!pendingRef.current) return;
      const toSave = pendingRef.current;
      pendingRef.current = null;
      try {
        await savePreferences(toSave);
        if (!isMountedRef.current) return;
        setSaveStatus("saved");
        statusTimerRef.current = setTimeout(() => {
          if (isMountedRef.current) setSaveStatus("idle");
        }, 1500);
      } catch {
        if (isMountedRef.current) setSaveStatus("error");
      }
    }, DEBOUNCE_MS);
  }, []);

  // Optimistic update + schedule persist
  const updatePreferences = useCallback(
    <K extends keyof UserPreferences>(
      section: K,
      value: Partial<UserPreferences[K]>
    ) => {
      setPreferences((prev) => {
        const next: UserPreferences = {
          ...prev,
          [section]: {
            ...(prev[section] as object),
            ...value,
          },
        };
        scheduleSave(next);
        return next;
      });
    },
    [scheduleSave]
  );

  return { preferences, updatePreferences, saveStatus, loading };
}
