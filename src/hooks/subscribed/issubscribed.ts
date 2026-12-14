/* eslint-disable @typescript-eslint/no-explicit-any */
"use client";

import { useEffect, useState } from "react";
import { getSupabaseBrowserClient } from "@/lib/supabase/browserclient";

export function useSubscription() {
  const [loading, setLoading] = useState(true);
  const [isAuthenticated, setIsAuthenticated] = useState(false);
  const [isSubscribed, setIsSubscribed] = useState(false);

  useEffect(() => {
    let cancelled = false;
    let initialResolved = false;
    let lastCheckedUid: string | null | undefined = undefined;
    const supabase = getSupabaseBrowserClient();

    async function checkUser(userId: string | undefined) {
      if (cancelled) return;

      if (!userId) {
        setIsAuthenticated(false);
        setIsSubscribed(false);
        setLoading(false);
        return;
      }

      setIsAuthenticated(true);

      const { data, error } = await supabase
        .from("user_usage")
        .select("is_subscribed")
        .eq("user_id", userId)
        .maybeSingle();

      if (cancelled) return;

      if (error && error.code !== "PGRST116") {
        console.warn("Subscription fetch error:", error);
      }

      setIsSubscribed(data?.is_subscribed === true);
      setLoading(false);
    }

    const {
      data: { subscription },
    } = supabase.auth.onAuthStateChange(
      (event: string, session: { user?: { id?: string } } | null) => {
        if (cancelled) return;
        const uid = session?.user?.id ?? null;
        if (
          event === "INITIAL_SESSION" &&
          initialResolved &&
          uid === lastCheckedUid
        ) {
          return;
        }
        initialResolved = true;
        lastCheckedUid = uid;
        void checkUser(uid ?? undefined);
      }
    );

    supabase.auth
      .getSession()
      .then(({ data: { session } }: any) => {
        if (cancelled || initialResolved) return;
        initialResolved = true;
        const uid = session?.user?.id ?? null;
        lastCheckedUid = uid;
        void checkUser(uid ?? undefined);
      })
      .catch(() => {
        if (cancelled || initialResolved) return;
        initialResolved = true;
        lastCheckedUid = null;
        void checkUser(undefined);
      });

    return () => {
      cancelled = true;
      subscription.unsubscribe();
    };
  }, []);

  return {
    loading,
    isReady: loading === false,
    isAuthenticated,
    isSubscribed,
  };
}
