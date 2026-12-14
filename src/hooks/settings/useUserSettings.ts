"use client";

import { useCallback, useEffect, useRef, useState } from "react";
import { useAuth } from "@/utils/Authsegment";
import { getSupabaseBrowserClient } from "@/lib/supabase/browserclient";
import { clearSettingsCache } from "@/lib/settings/settingsCache";
import {
  fetchInstrumentSettings,
  fetchUserPreferences,
  upsertInstrumentSettings,
  upsertUserPreferences,
  type SettingsFetchResult,
} from "@/lib/settings/supabaseSync";
import {
  INSTRUMENT_SETTINGS_KEY,
  loadInstrumentSettings,
  saveInstrumentSettings,
  type InstrumentSettings,
} from "@/lib/userSettings/instrumentSettings";
import {
  PREFERENCES_KEY,
  loadPreferences,
  savePreferences,
  type AppPreferences,
} from "@/lib/userSettings/preferencesSettings";

export type SyncStatus = "idle" | "loading" | "saving" | "saved" | "error";

let authCacheListenerBound = false;
function ensureSignOutCacheListener() {
  if (authCacheListenerBound || typeof window === "undefined") return;
  try {
    const supabase = getSupabaseBrowserClient();
    authCacheListenerBound = true;
    supabase.auth.onAuthStateChange((event: string) => {
      if (event === "SIGNED_OUT") {
        clearSettingsCache();
      }
    });
  } catch {
    // ignore if browser client env is not initialized
  }
}

type UsePersistedSettingsOptions<T> = {
  storageKey: string;
  loadLocal: () => T;
  saveLocal: (value: T) => void;
  fetchRemote: (userId: string) => Promise<SettingsFetchResult<T>>;
  upsertRemote: (userId: string, value: T) => Promise<unknown>;
  debounceMs?: number;
};

function hasStoredLocalValue(storageKey: string): boolean {
  if (typeof window === "undefined") return false;
  try {
    return localStorage.getItem(storageKey) !== null;
  } catch {
    return false;
  }
}

function usePersistedSettings<T>({
  storageKey,
  loadLocal,
  saveLocal,
  fetchRemote,
  upsertRemote,
  debounceMs = 600,
}: UsePersistedSettingsOptions<T>) {
  const auth = useAuth();
  const userId = auth?.user?.id ?? null;

  const [value, setValue] = useState<T>(loadLocal);
  const [ready, setReady] = useState(false);
  const [syncStatus, setSyncStatus] = useState<SyncStatus>("idle");
  const [error, setError] = useState<string | null>(null);

  const valueRef = useRef(value);
  valueRef.current = value;

  const upsertRemoteRef = useRef(upsertRemote);
  upsertRemoteRef.current = upsertRemote;

  const prevUserIdRef = useRef<string | null>(userId);
  const isMountedRef = useRef(true);
  const timerRef = useRef<ReturnType<typeof setTimeout> | null>(null);
  const statusTimerRef = useRef<ReturnType<typeof setTimeout> | null>(null);
  const pendingWriteRef = useRef<{ uid: string; next: T } | null>(null);

  useEffect(() => {
    ensureSignOutCacheListener();
  }, []);

  useEffect(() => {
    const prevUid = prevUserIdRef.current;
    if (prevUid && prevUid !== userId) {
      clearSettingsCache(prevUid);
    }
    prevUserIdRef.current = userId;
  }, [userId]);

  useEffect(() => {
    isMountedRef.current = true;
    return () => {
      isMountedRef.current = false;
      if (timerRef.current) {
        clearTimeout(timerRef.current);
        timerRef.current = null;
      }
      if (statusTimerRef.current) {
        clearTimeout(statusTimerRef.current);
        statusTimerRef.current = null;
      }
      if (pendingWriteRef.current) {
        const pending = pendingWriteRef.current;
        pendingWriteRef.current = null;
        void upsertRemoteRef.current(pending.uid, pending.next).catch(() => {});
      }
    };
  }, []);

  useEffect(() => {
    let cancelled = false;

    async function hydrate() {
      setSyncStatus("loading");
      setError(null);

      const local = loadLocal();
      setValue(local);

      if (!userId) {
        if (!cancelled) {
          setReady(true);
          setSyncStatus("idle");
        }
        return;
      }

      try {
        const remote = await fetchRemote(userId);
        if (cancelled) return;

        if (remote.source === "default") {
          setValue(local);
          saveLocal(local);
          if (hasStoredLocalValue(storageKey)) {
            void upsertRemoteRef.current(userId, local).catch(() => {});
          }
        } else {
          setValue(remote.data);
          saveLocal(remote.data);
        }
        setSyncStatus("idle");
      } catch (e) {
        if (!cancelled) {
          setError(
            e instanceof Error ? e.message : "Failed to load settings",
          );
          setSyncStatus("error");
        }
      } finally {
        if (!cancelled) setReady(true);
      }
    }

    setReady(false);
    void hydrate();

    return () => {
      cancelled = true;
    };
  }, [userId, storageKey, loadLocal, saveLocal, fetchRemote]);

  const schedulePersist = useCallback(
    (uid: string, next: T) => {
      pendingWriteRef.current = { uid, next };
      setSyncStatus("saving");
      setError(null);

      if (timerRef.current) clearTimeout(timerRef.current);
      if (statusTimerRef.current) clearTimeout(statusTimerRef.current);

      timerRef.current = setTimeout(async () => {
        timerRef.current = null;
        const pending = pendingWriteRef.current;
        if (!pending) return;
        pendingWriteRef.current = null;

        try {
          await upsertRemoteRef.current(pending.uid, pending.next);
          if (!isMountedRef.current) return;
          setSyncStatus("saved");
          statusTimerRef.current = setTimeout(() => {
            if (isMountedRef.current) {
              setSyncStatus((s) => (s === "saved" ? "idle" : s));
            }
          }, 2000);
        } catch (e) {
          if (!isMountedRef.current) return;
          setSyncStatus("error");
          setError(e instanceof Error ? e.message : "Failed to save settings");
        }
      }, debounceMs);
    },
    [debounceMs],
  );

  const update = useCallback(
    (patch: Partial<T> | ((prev: T) => T)) => {
      setValue((prev) => {
        const next =
          typeof patch === "function"
            ? (patch as (p: T) => T)(prev)
            : ({ ...prev, ...patch } as T);
        saveLocal(next);
        if (userId) schedulePersist(userId, next);
        return next;
      });
    },
    [userId, saveLocal, schedulePersist],
  );

  const flush = useCallback(async () => {
    if (!userId) return;
    if (timerRef.current) {
      clearTimeout(timerRef.current);
      timerRef.current = null;
    }
    pendingWriteRef.current = null;
    setSyncStatus("saving");
    try {
      await upsertRemoteRef.current(userId, valueRef.current);
      if (isMountedRef.current) setSyncStatus("saved");
    } catch (e) {
      if (isMountedRef.current) {
        setSyncStatus("error");
        setError(e instanceof Error ? e.message : "Failed to save settings");
      }
    }
  }, [userId]);

  return {
    value,
    update,
    ready,
    syncStatus,
    error,
    userId,
    flush,
  };
}

export function useInstrumentSettingsPersisted() {
  return usePersistedSettings<InstrumentSettings>({
    storageKey: INSTRUMENT_SETTINGS_KEY,
    loadLocal: loadInstrumentSettings,
    saveLocal: saveInstrumentSettings,
    fetchRemote: fetchInstrumentSettings,
    upsertRemote: upsertInstrumentSettings,
  });
}

export function useUserPreferencesPersisted() {
  return usePersistedSettings<AppPreferences>({
    storageKey: PREFERENCES_KEY,
    loadLocal: loadPreferences,
    saveLocal: savePreferences,
    fetchRemote: fetchUserPreferences,
    upsertRemote: upsertUserPreferences,
  });
}

/** Combined access for pages that need both instrument + app preferences. */
export function useUserSettings() {
  const instrument = useInstrumentSettingsPersisted();
  const preferences = useUserPreferencesPersisted();

  const ready = instrument.ready && preferences.ready;
  const syncStatus: SyncStatus =
    instrument.syncStatus === "saving" ||
    preferences.syncStatus === "saving"
      ? "saving"
      : instrument.syncStatus === "loading" ||
          preferences.syncStatus === "loading"
        ? "loading"
        : instrument.syncStatus === "error" ||
            preferences.syncStatus === "error"
          ? "error"
          : instrument.syncStatus === "saved" ||
              preferences.syncStatus === "saved"
            ? "saved"
            : "idle";

  return {
    instrument,
    preferences,
    ready,
    syncStatus,
  };
}
