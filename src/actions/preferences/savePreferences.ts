"use server";
// actions/preferences/savePreferences.ts
// Server Action fallback — the client hook handles autosave normally.

import { cookies } from "next/headers";
import { createServerClient } from "@supabase/ssr";
import { buildUnifiedPreferencesDocument } from "@/lib/userSettings/preferencesSettings";
import { UserPreferences } from "@/types/preferences";

export async function savePreferencesAction(
  preferences: UserPreferences
): Promise<{ success: boolean; error?: string }> {
  try {
    const supabaseUrl = process.env.NEXT_PUBLIC_SUPABASE_URL?.trim();
    const supabaseAnonKey = process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY?.trim();
    if (!supabaseUrl || !supabaseAnonKey) {
      return { success: false, error: "Supabase is not configured" };
    }

    const cookieStore = await cookies();

    const supabase = createServerClient(supabaseUrl, supabaseAnonKey, {
      cookies: {
        getAll() {
          return cookieStore.getAll();
        },
        setAll(cookiesToSet) {
          cookiesToSet.forEach(({ name, value, options }) =>
            cookieStore.set(name, value, options)
          );
        },
      },
    });

    const {
      data: { user },
    } = await supabase.auth.getUser();

    if (!user) return { success: false, error: "Not authenticated" };

    const unifiedDoc = buildUnifiedPreferencesDocument(preferences);
    const { error } = await supabase.from("user_preferences").upsert(
      {
        user_id: user.id,
        preferences: unifiedDoc,
        updated_at: new Date().toISOString(),
      },
      { onConflict: "user_id" }
    );

    if (error) return { success: false, error: error.message };

    return { success: true };
  } catch (err) {
    return {
      success: false,
      error: err instanceof Error ? err.message : "Unknown error",
    };
  }
}
