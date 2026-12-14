"use client";

import { useEffect, useState } from "react";
import { useRouter } from "next/navigation";

const PRICE_IDS = {
  sonata_monthly: "price_1TdktsAliuvzuFLSeCMhQAId",
  sonata_annual: "price_1TdkzTAliuvzuFLSER8W026i",
  concerto_monthly: "price_1TdkwYAliuvzuFLSGNY6yOn2",
  concerto_annual: "price_1TdkyVAliuvzuFLSjsPqJsNk",
};

const TIER: Record<string, number> = { prelude: 0, sonata: 1, concerto: 2 };

type Feature = { text: string; included: boolean };

type Plan = {
  name: string;
  tag: string | null;
  description: string;
  price: number;
  period: string;
  priceId?: string;
  features: Feature[];
  cta: string;
  ctaStyle: "outline" | "gold";
};

const PLANS: { monthly: Plan[]; annual: Plan[] } = {
  monthly: [
    {
      name: "Prelude",
      tag: null,
      description: "Perfect for curious beginners exploring the instrument.",
      price: 0,
      period: "/ forever",
      features: [
        { text: "Free song library", included: true },
        { text: "Beginner Method & Technique", included: true },
        { text: "Wait Mode & backing tracks", included: true },
        { text: "On-screen & keyboard play", included: true },
        { text: "Instant performance feedback", included: false },
        { text: "Progress analytics & certificates", included: false },
      ],
      cta: "Get Started Free",
      ctaStyle: "outline",
    },
    {
      name: "Sonata",
      tag: "Most Popular",
      description: "For serious learners committed to real progress.",
      price: 19,
      period: "/ month",
      priceId: PRICE_IDS.sonata_monthly,
      features: [
        { text: "Full song library", included: true },
        { text: "All 30 Method & Technique units", included: true },
        { text: "Wait Mode & video lessons", included: true },
        { text: "Sight-reading & smart drills", included: true },
        { text: "Progress analytics dashboard", included: true },
        { text: "Completion trophies & certificates", included: true },
      ],
      cta: "Start 14-Day Trial",
      ctaStyle: "gold",
    },
    {
      name: "Concerto",
      tag: null,
      description: "For teachers, studios, and multi-student households.",
      price: 49,
      period: "/ month",
      priceId: PRICE_IDS.concerto_monthly,
      features: [
        { text: "Up to 8 student seats", included: true },
        { text: "Everything in Sonata", included: true },
        { text: "Teacher studio & classrooms", included: true },
        { text: "Shared repertoire library", included: true },
        { text: "Group Play & progress reports", included: true },
        { text: "Priority support", included: true },
      ],
      cta: "Get Concerto",
      ctaStyle: "outline",
    },
  ],
  annual: [
    {
      name: "Prelude",
      tag: null,
      description: "Perfect for curious beginners exploring the instrument.",
      price: 0,
      period: "/ forever",
      features: [
        { text: "Free song library", included: true },
        { text: "Beginner Method & Technique", included: true },
        { text: "Wait Mode & backing tracks", included: true },
        { text: "On-screen & keyboard play", included: true },
        { text: "Instant performance feedback", included: false },
        { text: "Progress analytics & certificates", included: false },
      ],
      cta: "Get Started Free",
      ctaStyle: "outline",
    },
    {
      name: "Sonata",
      tag: "Most Popular",
      description: "For serious learners committed to real progress.",
      price: 13,
      period: "/ month",
      priceId: PRICE_IDS.sonata_annual,
      features: [
        { text: "Full song library", included: true },
        { text: "All 30 Method & Technique units", included: true },
        { text: "Wait Mode & video lessons", included: true },
        { text: "Sight-reading & smart drills", included: true },
        { text: "Progress analytics dashboard", included: true },
        { text: "Completion trophies & certificates", included: true },
      ],
      cta: "Start 14-Day Trial",
      ctaStyle: "gold",
    },
    {
      name: "Concerto",
      tag: null,
      description: "For teachers, studios, and multi-student households.",
      price: 34,
      period: "/ month",
      priceId: PRICE_IDS.concerto_annual,
      features: [
        { text: "Up to 8 student seats", included: true },
        { text: "Everything in Sonata", included: true },
        { text: "Teacher studio & classrooms", included: true },
        { text: "Shared repertoire library", included: true },
        { text: "Group Play & progress reports", included: true },
        { text: "Priority support", included: true },
      ],
      cta: "Get Concerto",
      ctaStyle: "outline",
    },
  ],
};

export default function PricingSection() {
  const router = useRouter();
  const [annual, setAnnual] = useState(false);
  const [loadingPlan, setLoadingPlan] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);

  const [authChecked, setAuthChecked] = useState(false);
  const [loggedIn, setLoggedIn] = useState(false);
  const [userPlan, setUserPlan] = useState<string | null>(null);

  useEffect(() => {
    let cancelled = false;
    fetch("/api/create-checkout-session")
      .then((r) => r.json())
      .then((data) => {
        if (cancelled) return;
        if (data?.error) {
          setLoggedIn(false);
          setUserPlan(null);
          setAuthChecked(true);
          return;
        }
        setLoggedIn(Boolean(data?.loggedIn));
        setUserPlan(data?.plan ?? null);
        setAuthChecked(true);
      })
      .catch(() => {
        if (!cancelled) {
          setLoggedIn(false);
          setUserPlan(null);
          setAuthChecked(true);
        }
      });
    return () => {
      cancelled = true;
    };
  }, []);

  const active = annual ? PLANS.annual : PLANS.monthly;
  const userTierValue = userPlan ? TIER[userPlan] ?? -1 : -1;

  async function handleCheckout(plan: Plan) {
    setError(null);

    if (!plan.priceId || plan.price === 0) {
      router.push("/dashboard");
      return;
    }

    if (!authChecked) {
      setError("Still checking your account, please try again in a moment.");
      return;
    }

    if (!loggedIn) {
      window.location.href = "/login?redirect=/pricing";
      return;
    }

    setLoadingPlan(plan.name);
    try {
      const res = await fetch("/api/create-checkout-session", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          priceId: plan.priceId,
          planName: plan.name.toLowerCase(),
        }),
      });

      const data = await res.json();

      if (res.status === 401) {
        window.location.href = "/login?redirect=/pricing";
        return;
      }
      if (!res.ok) {
        setError(data.error || "Something went wrong. Please try again.");
        return;
      }
      if (data.url) {
        window.location.href = data.url;
      } else {
        setError("Unable to start checkout session. Please try again.");
      }
    } catch {
      setError("Network error. Please try again.");
    } finally {
      setLoadingPlan(null);
    }
  }

  function renderCta(plan: Plan) {
    const planTierValue = TIER[plan.name.toLowerCase()] ?? 0;
    const isFree = plan.price === 0;

    if (authChecked && loggedIn && userPlan && planTierValue === userTierValue) {
      return (
        <button
          type="button"
          disabled
          className="w-full border border-[#C9A84C]/50 text-[#C9A84C] text-xs tracking-[0.2em] uppercase font-semibold rounded-full py-3.5 cursor-default flex items-center justify-center gap-2"
        >
          ✦ Current Plan
        </button>
      );
    }

    if (authChecked && loggedIn && userPlan && planTierValue < userTierValue) {
      return (
        <button
          type="button"
          disabled
          className="w-full border border-[#2A2A2A] text-[#6E6A63] text-xs tracking-[0.2em] uppercase font-medium rounded-full py-3.5 cursor-default"
        >
          {isFree
            ? "Included"
            : `Included in ${userPlan[0].toUpperCase()}${userPlan.slice(1)}`}
        </button>
      );
    }

    if (isFree) {
      return (
        <button
          type="button"
          onClick={() => handleCheckout(plan)}
          className="w-full border border-[#3A3A3A] hover:border-[#C9A84C] text-[#D8D2C6] hover:text-[#C9A84C] text-xs tracking-[0.2em] uppercase font-medium rounded-full py-3.5 transition-colors duration-200"
        >
          {plan.cta}
        </button>
      );
    }

    const label =
      authChecked && loggedIn && userPlan && planTierValue > userTierValue
        ? `Upgrade to ${plan.name}`
        : plan.cta;

    const isGold = plan.ctaStyle === "gold";
    return (
      <button
        type="button"
        onClick={() => handleCheckout(plan)}
        disabled={loadingPlan === plan.name || !authChecked}
        className={
          isGold
            ? "w-full bg-[#D4AF37] hover:bg-[#C49A3C] disabled:opacity-60 disabled:cursor-not-allowed text-[#151517] text-xs tracking-[0.2em] uppercase font-semibold rounded-full py-3.5 transition-colors duration-200 flex items-center justify-center gap-2"
            : "w-full border border-[#3A3A3A] hover:border-[#C9A84C] disabled:opacity-60 disabled:cursor-not-allowed text-[#D8D2C6] hover:text-[#C9A84C] text-xs tracking-[0.2em] uppercase font-medium rounded-full py-3.5 transition-colors duration-200 flex items-center justify-center gap-2"
        }
      >
        {!authChecked ? (
          <>
            <span className="w-3.5 h-3.5 border-2 border-current/40 border-t-current rounded-full animate-spin" />
            Checking...
          </>
        ) : loadingPlan === plan.name ? (
          <>Redirecting...</>
        ) : (
          label
        )}
      </button>
    );
  }

  return (
    <div className="bg-[#0A0A0B] border-y border-white/[0.06] px-6 py-20 md:py-28">
      <div className="max-w-5xl mx-auto">
        {/* Header */}
        <div className="text-center mb-10">
          <p className="text-[#C9A84C] text-[10px] font-medium tracking-[0.32em] uppercase mb-4">
            PRICING
          </p>
          <h2 className="font-playfair text-4xl sm:text-5xl md:text-[54px] font-bold text-[#F2ECE0] leading-[1.1] mb-4">
            Simple, <br className="hidden md:block" />
            <em className="italic text-[#C49A3C]">Honest</em> Plans
          </h2>
          <p className="text-[#B9B9B9] text-sm sm:text-base">
            No hidden fees. No instrument required to start. Cancel any time.
          </p>
        </div>

        {/* Monthly / Annual Toggle */}
        <div className="flex items-center justify-center gap-4 mb-12">
          <span
            className={`text-xs tracking-[0.2em] uppercase font-medium ${
              !annual ? "text-[#F2ECE0]" : "text-[#8A7A65]"
            }`}
          >
            Monthly
          </span>
          <button
            type="button"
            aria-label="Toggle annual billing"
            aria-pressed={annual}
            onClick={() => setAnnual((v) => !v)}
            className="relative w-11 h-6 rounded-full bg-[#C9A84C] transition-colors duration-300"
          >
            <span
              className={`absolute top-1 left-1 w-4 h-4 rounded-full bg-white shadow transition-transform duration-300 ${
                annual ? "translate-x-5" : "translate-x-0"
              }`}
            />
          </button>
          <span
            className={`text-xs tracking-[0.2em] uppercase font-medium ${
              annual ? "text-[#F2ECE0]" : "text-[#8A8078]"
            }`}
          >
            Annual
          </span>
          <span className="bg-[#C9A84C]/20 text-[#C9A84C] text-[10px] tracking-[0.15em] uppercase font-bold px-2.5 py-1 rounded-full">
            Save 35%
          </span>
        </div>

        {error && (
          <div className="mb-6 bg-red-500/10 border border-red-500/30 text-red-400 text-xs text-center py-3 px-4 rounded-xl">
            {error}
          </div>
        )}

        {/* Unified 3-Tier Pricing Table */}
        <div className="bg-[#0F0D0B] border border-[#F2ECE0]/10 rounded-2xl overflow-hidden grid grid-cols-1 md:grid-cols-3 divide-y md:divide-y-0 md:divide-x divide-[#2A2A2A] text-left">
          {active.map((plan) => {
            const planTierValue = TIER[plan.name.toLowerCase()] ?? 0;
            const isCurrentPlan =
              authChecked &&
              loggedIn &&
              Boolean(userPlan) &&
              planTierValue === userTierValue;

            const cardBg = isCurrentPlan
              ? "#1E1A0D"
              : plan.tag
              ? "#161310"
              : "transparent";

            return (
              <div
                key={plan.name}
                className="p-8 flex flex-col gap-6 relative"
                style={{ backgroundColor: cardBg }}
              >
                {plan.tag && (
                  <div className="absolute top-6 left-8">
                    <span className="bg-[#D4AF37] text-[#151517] text-[9px] tracking-[0.15em] uppercase font-bold px-2.5 py-1 rounded-full">
                      {plan.tag}
                    </span>
                  </div>
                )}

                <div className={plan.tag ? "mt-7" : ""}>
                  <h3 className="text-[#F2ECE0] font-playfair font-bold text-2xl mb-2">
                    {plan.name}
                  </h3>
                  <p className="text-[#9E978D] text-xs leading-relaxed">
                    {plan.description}
                  </p>
                </div>

                <div className="flex items-end gap-1">
                  <span className="text-[#C49A3C] text-sm font-medium self-start mt-2">
                    $
                  </span>
                  <span className="text-[#F2ECE0] font-bold text-6xl leading-none">
                    {plan.price}
                  </span>
                  <span className="text-[#787269] text-xs mb-2 ml-1">
                    {plan.period}
                  </span>
                </div>

                <div className="h-px bg-[#F2ECE0]/10" />

                <ul className="flex p-0 flex-col gap-3 flex-1 list-none m-0">
                  {plan.features.map((f) => (
                    <li key={f.text} className="flex items-center gap-3">
                      {f.included ? (
                        <span className="text-[#C9A84C] text-sm leading-none shrink-0">
                          ✦
                        </span>
                      ) : (
                        <span className="w-3.5 h-px bg-[#3A3A3A] shrink-0 ml-0.5" />
                      )}
                      <span
                        className={`text-xs ${
                          f.included ? "text-[#C9C2B6]" : "text-[#58534C]"
                        }`}
                      >
                        {f.text}
                      </span>
                    </li>
                  ))}
                </ul>

                <div className="mt-2">{renderCta(plan)}</div>
              </div>
            );
          })}
        </div>
      </div>
    </div>
  );
}
