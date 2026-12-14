// lib/stripe/subscription.ts
import { createClient } from "@supabase/supabase-js";

export type PlanTier = "prelude" | "sonata" | "concerto";
export type PaidPlanTier = Exclude<PlanTier, "prelude">;

const DEFAULT_SONATA_MONTHLY_PRICE_ID = "price_1TdktsAliuvzuFLSeCMhQAId";
const DEFAULT_SONATA_ANNUAL_PRICE_ID = "price_1TdkzTAliuvzuFLSER8W026i";
const DEFAULT_CONCERTO_MONTHLY_PRICE_ID = "price_1TdkwYAliuvzuFLSGNY6yOn2";
const DEFAULT_CONCERTO_ANNUAL_PRICE_ID = "price_1TdkyVAliuvzuFLSjsPqJsNk";

export function normalizePlanTier(raw: unknown): PlanTier | null {
  const value = String(raw || "").toLowerCase().trim();
  if (value === "prelude" || value === "free") return "prelude";
  if (value === "sonata" || value === "pro" || value === "premium") return "sonata";
  if (value === "concerto" || value === "studio") return "concerto";
  return null;
}

export function getAllowedPriceIdPlanMap(): Map<string, PaidPlanTier> {
  const map = new Map<string, PaidPlanTier>();

  const sonataIds = [
    process.env.NEXT_PUBLIC_STRIPE_SONATA_PRICE_ID?.trim(),
    process.env.STRIPE_SONATA_PRICE_ID?.trim(),
    process.env.NEXT_PUBLIC_STRIPE_SONATA_MONTHLY_PRICE_ID?.trim(),
    process.env.NEXT_PUBLIC_STRIPE_SONATA_ANNUAL_PRICE_ID?.trim(),
    process.env.STRIPE_SONATA_ANNUAL_PRICE_ID?.trim(),
    DEFAULT_SONATA_MONTHLY_PRICE_ID,
    DEFAULT_SONATA_ANNUAL_PRICE_ID,
  ];
  for (const id of sonataIds) {
    if (id) map.set(id, "sonata");
  }

  const concertoIds = [
    process.env.NEXT_PUBLIC_STRIPE_CONCERTO_PRICE_ID?.trim(),
    process.env.STRIPE_CONCERTO_PRICE_ID?.trim(),
    process.env.NEXT_PUBLIC_STRIPE_CONCERTO_MONTHLY_PRICE_ID?.trim(),
    process.env.NEXT_PUBLIC_STRIPE_CONCERTO_ANNUAL_PRICE_ID?.trim(),
    process.env.STRIPE_CONCERTO_ANNUAL_PRICE_ID?.trim(),
    DEFAULT_CONCERTO_MONTHLY_PRICE_ID,
    DEFAULT_CONCERTO_ANNUAL_PRICE_ID,
  ];
  for (const id of concertoIds) {
    if (id) map.set(id, "concerto");
  }

  return map;
}

export function resolvePlanFromPriceOrMeta(
  priceId?: string | null,
  rawMetaPlan?: unknown
): PaidPlanTier {
  if (priceId) {
    const fromPrice = getAllowedPriceIdPlanMap().get(priceId.trim());
    if (fromPrice) return fromPrice;
  }
  const normalizedMeta = normalizePlanTier(rawMetaPlan);
  if (normalizedMeta === "concerto" || normalizedMeta === "sonata") {
    return normalizedMeta;
  }
  return "sonata";
}

export async function getUserSubscription(
  userId: string
): Promise<{ isSubscribed: boolean; plan: PlanTier | null }> {
  const url = process.env.NEXT_PUBLIC_SUPABASE_URL?.trim();
  const serviceRoleKey = process.env.SUPABASE_SERVICE_ROLE_KEY?.trim();

  if (!url || !serviceRoleKey) {
    return { isSubscribed: false, plan: null };
  }

  const supabase = createClient(url, serviceRoleKey, {
    auth: { persistSession: false, autoRefreshToken: false },
  });

  const { data, error } = await supabase
    .from("user_usage")
    .select("is_subscribed, plan_name")
    .eq("user_id", userId)
    .maybeSingle();

  if (error) {
    console.error("getUserSubscription error:", error.message);
    return { isSubscribed: false, plan: null };
  }

  const isSubscribed = data?.is_subscribed === true;
  if (!isSubscribed) {
    return { isSubscribed: false, plan: null };
  }

  const normalized = normalizePlanTier(data?.plan_name);
  return {
    isSubscribed: true,
    plan: normalized && normalized !== "prelude" ? normalized : "sonata",
  };
}
