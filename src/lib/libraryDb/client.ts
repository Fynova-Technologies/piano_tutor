import { createClient, type SupabaseClient } from "@supabase/supabase-js";
import { timingSafeEqual } from "crypto";
import { createServerSupabase } from "@/lib/supabase/server";

export type LibraryDbMode = "external_library_db" | "dedicated_supabase_tables";

export interface LibraryDbConfig {
  mode: LibraryDbMode;
  url: string | null;
  anonKey: string | null;
  serviceRoleKey: string | null;
  isConfigured: boolean;
  hasServiceRole: boolean;
}

export interface LibraryAdminVerification {
  authorized: boolean;
  method: "admin_key" | "supabase_session" | "none";
  actor?: string;
  reason?: string;
}

let cachedReadClient: { cacheKey: string; client: SupabaseClient } | null = null;
let cachedAdminClient: { cacheKey: string; client: SupabaseClient } | null = null;

function safeEqual(a: string, b: string): boolean {
  const bufA = Buffer.from(a, "utf8");
  const bufB = Buffer.from(b, "utf8");
  if (bufA.length !== bufB.length) return false;
  return timingSafeEqual(bufA, bufB);
}

export function getLibraryAdminApiKey(): string | null {
  const key = process.env.LIBRARY_ADMIN_API_KEY?.trim();
  return key ? key : null;
}

export function getLibraryDbMode(): LibraryDbMode {
  const extUrl = process.env.LIBRARY_SUPABASE_URL?.trim();
  const extKey =
    process.env.LIBRARY_SUPABASE_SERVICE_ROLE_KEY?.trim() ||
    process.env.LIBRARY_SUPABASE_ANON_KEY?.trim();

  if (extUrl && extKey) {
    return "external_library_db";
  }
  return "dedicated_supabase_tables";
}

export function getLibraryDbConfig(): LibraryDbConfig {
  const mode = getLibraryDbMode();

  if (mode === "external_library_db") {
    const url = process.env.LIBRARY_SUPABASE_URL?.trim() || null;
    const anonKey = process.env.LIBRARY_SUPABASE_ANON_KEY?.trim() || null;
    const serviceRoleKey = process.env.LIBRARY_SUPABASE_SERVICE_ROLE_KEY?.trim() || null;

    return {
      mode,
      url,
      anonKey,
      serviceRoleKey,
      isConfigured: Boolean(url && (anonKey || serviceRoleKey)),
      hasServiceRole: Boolean(serviceRoleKey),
    };
  }

  const url = process.env.NEXT_PUBLIC_SUPABASE_URL?.trim() || null;
  const anonKey = process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY?.trim() || null;
  const serviceRoleKey = process.env.SUPABASE_SERVICE_ROLE_KEY?.trim() || null;

  return {
    mode,
    url,
    anonKey,
    serviceRoleKey,
    isConfigured: Boolean(url && (anonKey || serviceRoleKey)),
    hasServiceRole: Boolean(serviceRoleKey),
  };
}

/**
 * Read-only client targeting either the external Music Library Supabase DB
 * or the main project's dedicated `library_songs` / `library_collections` tables.
 */
export function getLibraryReadClient(): SupabaseClient | null {
  const cfg = getLibraryDbConfig();
  const key = cfg.anonKey || cfg.serviceRoleKey;
  if (!cfg.url || !key) return null;

  const cacheKey = `${cfg.mode}:${cfg.url}:${key.slice(0, 16)}`;
  if (cachedReadClient?.cacheKey === cacheKey) {
    return cachedReadClient.client;
  }

  const client = createClient(cfg.url, key, {
    auth: { persistSession: false, autoRefreshToken: false },
  });
  cachedReadClient = { cacheKey, client };
  return client;
}

/**
 * Service-role admin client for catalog mutations, syncs, and storage uploads.
 * Requires a configured service role key and never falls back to the anon key.
 */
export function getLibraryAdminClient(): SupabaseClient | null {
  const cfg = getLibraryDbConfig();
  const key = cfg.serviceRoleKey;
  if (!cfg.url || !key) return null;

  const cacheKey = `${cfg.mode}:${cfg.url}:admin:${key.slice(0, 16)}`;
  if (cachedAdminClient?.cacheKey === cacheKey) {
    return cachedAdminClient.client;
  }

  const client = createClient(cfg.url, key, {
    auth: { persistSession: false, autoRefreshToken: false },
  });
  cachedAdminClient = { cacheKey, client };
  return client;
}

/**
 * Authorizes third-party CMS callers via `x-library-admin-key` (or Bearer key)
 * OR an authenticated Supabase session with `app_metadata.role === "admin"`,
 * `profiles.role === "admin"`, or allowlisted admin email.
 */
export async function verifyLibraryAdminRequest(req: Request): Promise<LibraryAdminVerification> {
  const expectedKey = getLibraryAdminApiKey();
  const headerKey = req.headers.get("x-library-admin-key")?.trim();
  const authHeader = req.headers.get("authorization")?.trim();
  const bearerToken = authHeader?.toLowerCase().startsWith("bearer ")
    ? authHeader.slice(7).trim()
    : undefined;

  if (headerKey) {
    if (expectedKey && safeEqual(headerKey, expectedKey)) {
      return { authorized: true, method: "admin_key", actor: "x-library-admin-key" };
    }
    return { authorized: false, method: "none", reason: "Invalid x-library-admin-key header" };
  }

  if (bearerToken && expectedKey && safeEqual(bearerToken, expectedKey)) {
    return { authorized: true, method: "admin_key", actor: "bearer-admin-key" };
  }

  try {
    const supabase = await createServerSupabase();
    const {
      data: { user },
    } = bearerToken
      ? await supabase.auth.getUser(bearerToken)
      : await supabase.auth.getUser();

    if (!user) {
      return {
        authorized: false,
        method: "none",
        reason: "Missing x-library-admin-key or authenticated admin session",
      };
    }

    const adminEmails = (process.env.LIBRARY_ADMIN_EMAILS || "")
      .split(",")
      .map((s) => s.trim().toLowerCase())
      .filter(Boolean);

    if (user.email && adminEmails.includes(user.email.toLowerCase())) {
      return {
        authorized: true,
        method: "supabase_session",
        actor: user.email,
      };
    }

    const appMetaRole = String(user.app_metadata?.role || "").toLowerCase();
    if (appMetaRole === "admin") {
      return {
        authorized: true,
        method: "supabase_session",
        actor: user.email || user.id,
      };
    }

    const { data: profile } = await supabase
      .from("profiles")
      .select("role")
      .eq("id", user.id)
      .maybeSingle();

    const profileRole = String(profile?.role || "").toLowerCase();
    if (profileRole === "admin") {
      return {
        authorized: true,
        method: "supabase_session",
        actor: user.email || user.id,
      };
    }

    return {
      authorized: false,
      method: "none",
      reason: "Authenticated user does not have admin permissions",
    };
  } catch {
    return {
      authorized: false,
      method: "none",
      reason: "Unable to verify session or admin API key",
    };
  }
}
