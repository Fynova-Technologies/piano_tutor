// lib/preferences/supabase.ts
// Helpers for loading and saving user_preferences in Supabase + localStorage fallback.

import { getSupabaseBrowserClient } from "@/lib/supabase/browserclient";
import {
  buildUnifiedPreferencesDocument,
  extractUserPreferences,
  loadLocalUserPreferences,
  saveLocalUserPreferences,
  userPreferencesToAppPreferences,
  USER_PREFERENCES_KEY,
  PREFERENCES_KEY,
} from "@/lib/userSettings/preferencesSettings";
import {
  setPreferencesCache,
  setUserPreferencesCache,
} from "@/lib/settings/settingsCache";
import { UserPreferences } from "@/types/preferences";

function hasLocalStoredPreferences(): boolean {
  if (typeof window === "undefined") return false;
  try {
    return (
      localStorage.getItem(USER_PREFERENCES_KEY) !== null ||
      localStorage.getItem(PREFERENCES_KEY) !== null
    );
  } catch {
    return false;
  }
}

/** Load from Supabase (when signed in) or localStorage (guest/offline fallback). */
export async function loadPreferences(): Promise<UserPreferences> {
  const localPrefs = loadLocalUserPreferences();

  try {
    const supabase = getSupabaseBrowserClient();
    const {
      data: { user },
      error: authError,
    } = await supabase.auth.getUser();

    if (authError || !user) {
      return localPrefs;
    }

    const { data, error } = await supabase
      .from("user_preferences")
      .select("preferences, updated_at")
      .eq("user_id", user.id)
      .maybeSingle();

    if (error) {
      throw error;
    }

    if (!data?.preferences) {
      if (hasLocalStoredPreferences()) {
        // Preserve guest preferences and seed cloud row for newly signed-in user
        const doc = buildUnifiedPreferencesDocument(localPrefs);
        await supabase
          .from("user_preferences")
          .upsert(
            {
              user_id: user.id,
              preferences: doc,
              updated_at: new Date().toISOString(),
            },
            { onConflict: "user_id" }
          );
      }
      return localPrefs;
    }

    const merged = extractUserPreferences(data.preferences);
    saveLocalUserPreferences(merged);
    setUserPreferencesCache(user.id, merged, data.updated_at ?? null);
    setPreferencesCache(
      user.id,
      userPreferencesToAppPreferences(merged),
      data.updated_at ?? null
    );
    return merged;
  } catch {
    return localPrefs;
  }
}

/** Upsert preferences to localStorage (always) and Supabase (when signed in). */
export async function savePreferences(
  preferences: UserPreferences
): Promise<void> {
  saveLocalUserPreferences(preferences);

  const supabase = getSupabaseBrowserClient();
  const {
    data: { user },
    error: authError,
  } = await supabase.auth.getUser();

  if (authError) {
    // Missing session is expected for guest users; real errors shouldn't block local guest save
    if (authError.name === "AuthSessionMissingError") return;
    throw authError;
  }

  if (!user) return;

  const unifiedDoc = buildUnifiedPreferencesDocument(preferences);
  const { data, error } = await supabase
    .from("user_preferences")
    .upsert(
      {
        user_id: user.id,
        preferences: unifiedDoc,
        updated_at: new Date().toISOString(),
      },
      { onConflict: "user_id" }
    )
    .select("updated_at")
    .maybeSingle();

  if (error) {
    throw error;
  }

  const updatedAt = data?.updated_at ?? null;
  setUserPreferencesCache(user.id, preferences, updatedAt);
  setPreferencesCache(
    user.id,
    userPreferencesToAppPreferences(preferences),
    updatedAt
  );
}
