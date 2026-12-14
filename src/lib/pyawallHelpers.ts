import { getSupabaseBrowserClient } from "@/lib/supabase/browserclient";

const ONE_DAY_MS = 24 * 60 * 60 * 1000;
const FREE_DAILY_PLAY_LIMIT = 5;

export async function getUserUsage() {
  const supabase = getSupabaseBrowserClient();
  const {
    data: { user },
  } = await supabase.auth.getUser();
  if (!user) return null;

  const { data, error } = await supabase
    .from("user_usage")
    .select("*")
    .eq("user_id", user.id)
    .single();

  // If user doesn't exist in table, create entry
  if (error && error.code === "PGRST116") {
    const { data: newData } = await supabase
      .from("user_usage")
      .insert({ user_id: user.id })
      .select()
      .single();
    return newData ?? null;
  }

  if (error || !data) {
    return null;
  }

  const now = new Date();
  const lastResetMs = data.last_reset ? new Date(data.last_reset).getTime() : 0;

  // Reset play count when the 24-hour window has elapsed
  if (!Number.isFinite(lastResetMs) || now.getTime() - lastResetMs >= ONE_DAY_MS) {
    const nowIso = now.toISOString();
    const { data: resetRow } = await supabase
      .from("user_usage")
      .update({ play_count: 0, last_reset: nowIso })
      .eq("user_id", user.id)
      .select()
      .maybeSingle();

    return resetRow ?? { ...data, play_count: 0, last_reset: nowIso };
  }

  return data;
}

export async function recordPlay() {
  const supabase = getSupabaseBrowserClient();
  const {
    data: { user },
  } = await supabase.auth.getUser();
  if (!user) return { paywalled: false, error: "User not logged in" };

  const usage = await getUserUsage();
  if (!usage) return { paywalled: false, error: "Couldn't get user" };

  const now = new Date();
  const lastResetMs = usage.last_reset ? new Date(usage.last_reset).getTime() : 0;
  let playCount = typeof usage.play_count === "number" ? usage.play_count : 0;

  // Reset if 24h passed
  if (!Number.isFinite(lastResetMs) || now.getTime() - lastResetMs >= ONE_DAY_MS) {
    playCount = 0;
    await supabase
      .from("user_usage")
      .update({ play_count: 0, last_reset: now.toISOString() })
      .eq("user_id", user.id);
  }

  // Check if paywalled
  if (!usage.is_subscribed && playCount >= FREE_DAILY_PLAY_LIMIT) {
    return { paywalled: true, count: playCount };
  }

  // Increment play count
  const { data, error } = await supabase
    .from("user_usage")
    .update({ play_count: playCount + 1 })
    .eq("user_id", user.id)
    .select()
    .single();

  if (error) return { paywalled: false, error: "Failed to record play" };

  return { paywalled: false, count: data.play_count };
}
