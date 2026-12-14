"use client";

import { useState } from "react";
import { getSupabaseBrowserClient } from "@/lib/supabase/browserclient";

export default function PaywallButton() {
  const [loading, setLoading] = useState(false);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);

  const handleUpgrade = async () => {
    setErrorMsg(null);
    setLoading(true);
    try {
      const supabase = getSupabaseBrowserClient();
      const {
        data: { user },
      } = await supabase.auth.getUser();

      if (!user) {
        window.location.href = "/login?redirect=/pricing";
        return;
      }

      const priceId = process.env.NEXT_PUBLIC_STRIPE_SONATA_PRICE_ID?.trim();
      if (!priceId) {
        window.location.href = "/pricing";
        return;
      }

      const res = await fetch("/api/create-checkout-session", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ priceId }),
      });

      if (res.status === 401) {
        window.location.href = "/login?redirect=/pricing";
        return;
      }

      const data = (await res.json().catch(() => ({}))) as {
        url?: unknown;
        error?: unknown;
      };

      if (!res.ok || typeof data.url !== "string" || !data.url) {
        setErrorMsg(
          typeof data.error === "string"
            ? data.error
            : "Unable to start checkout. Please try from the pricing page."
        );
        return;
      }

      window.location.href = data.url;
    } catch {
      setErrorMsg("Network error while starting checkout.");
    } finally {
      setLoading(false);
    }
  };

  return (
    <div className="flex flex-col items-center">
      <button
        type="button"
        onClick={handleUpgrade}
        disabled={loading}
        className="bg-yellow-500 hover:bg-yellow-600 disabled:opacity-60 text-white font-semibold px-5 py-3 rounded-lg mt-4 transition-colors"
      >
        {loading ? "Redirecting…" : "Upgrade to Premium 🎹"}
      </button>
      {errorMsg && (
        <p className="mt-2 text-xs text-red-600" role="alert">
          {errorMsg}
        </p>
      )}
    </div>
  );
}
