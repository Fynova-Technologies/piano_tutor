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
  featured?: boolean;
};

const PLANS: { monthly: Plan[]; annual: Plan[] } = {
  monthly: [
    {
      name: "Prelude",
      tag: null,
      description: "Explore the instrument.",
      price: 0,
      period: "/ forever",
      features: [
        { text: "Free song library", included: true },
        { text: "Beginner Method & Technique", included: true },
        { text: "Wait Mode & backing tracks", included: true },
        { text: "On-screen & keyboard play", included: true },
      ],
      cta: "Get Started Free",
    },
    {
      name: "Sonata",
      tag: "Most Popular",
      description: "Full studio mastery.",
      price: 19,
      period: "/ month",
      priceId: PRICE_IDS.sonata_monthly,
      featured: true,
      features: [
        { text: "Full song library", included: true },
        { text: "All 30 Method & Technique units", included: true },
        { text: "Wait Mode & video lessons", included: true },
        { text: "Sight-reading & smart drills", included: true },
      ],
      cta: "Start 14-Day Trial",
    },
    {
      name: "Concerto",
      tag: null,
      description: "Studios & classrooms.",
      price: 49,
      period: "/ month",
      priceId: PRICE_IDS.concerto_monthly,
      features: [
        { text: "Up to 8 student seats", included: true },
        { text: "Everything in Sonata", included: true },
        { text: "Teacher studio & classrooms", included: true },
        { text: "Group Play & progress reports", included: true },
      ],
      cta: "Get Concerto",
    },
  ],
  annual: [
    {
      name: "Prelude",
      tag: null,
      description: "Explore the instrument.",
      price: 0,
      period: "/ forever",
      features: [
        { text: "Free song library", included: true },
        { text: "Beginner Method & Technique", included: true },
        { text: "Wait Mode & backing tracks", included: true },
        { text: "On-screen & keyboard play", included: true },
      ],
      cta: "Get Started Free",
    },
    {
      name: "Sonata",
      tag: "Most Popular",
      description: "Full studio mastery.",
      price: 13,
      period: "/ month",
      priceId: PRICE_IDS.sonata_annual,
      featured: true,
      features: [
        { text: "Full song library", included: true },
        { text: "All 30 Method & Technique units", included: true },
        { text: "Wait Mode & video lessons", included: true },
        { text: "Sight-reading & smart drills", included: true },
      ],
      cta: "Start 14-Day Trial",
    },
    {
      name: "Concerto",
      tag: null,
      description: "Studios & classrooms.",
      price: 34,
      period: "/ month",
      priceId: PRICE_IDS.concerto_annual,
      features: [
        { text: "Up to 8 student seats", included: true },
        { text: "Everything in Sonata", included: true },
        { text: "Teacher studio & classrooms", included: true },
        { text: "Group Play & progress reports", included: true },
      ],
      cta: "Get Concerto",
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
        if (data.error) {
          setLoggedIn(false);
          setUserPlan(null);
          setAuthChecked(false);
          return;
        }
        setLoggedIn(Boolean(data.loggedIn));
        setUserPlan(data.plan ?? null);
        setAuthChecked(true);
      })
      .catch(() => {
        if (!cancelled) setAuthChecked(false);
      });
    return () => {
      cancelled = true;
    };
  }, []);

  const activePlans = annual ? PLANS.annual : PLANS.monthly;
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
      window.location.href = "/login";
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
        window.location.href = "/login";
        return;
      }
      if (!res.ok) {
        setError(data.error || "Something went wrong. Please try again.");
        return;
      }
      if (data.url) {
        window.location.href = data.url;
      }
    } catch (err) {
      console.error("Checkout error:", err);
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
          className="w-full rounded-full border border-[#D4AF37]/50 text-[#E8C97A] font-inter text-xs tracking-[0.18em] uppercase font-semibold py-3.5 cursor-default flex items-center justify-center gap-2"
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
          className="w-full rounded-full border border-white/[0.08] text-[#8F887D] font-inter text-xs tracking-[0.18em] uppercase py-3.5 cursor-default"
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
          className="w-full rounded-full border border-white/[0.14] hover:border-[#D4AF37]/60 text-[#F4EFE6] hover:text-[#E8C97A] font-inter text-xs tracking-[0.18em] uppercase font-medium py-3.5 transition-colors duration-200"
        >
          {plan.cta}
        </button>
      );
    }

    const label =
      authChecked && loggedIn && userPlan && planTierValue > userTierValue
        ? `Upgrade to ${plan.name}`
        : plan.cta;

    const isGold = Boolean(plan.featured);

    return (
      <button
        type="button"
        onClick={() => handleCheckout(plan)}
        disabled={loadingPlan === plan.name || !authChecked}
        className={
          isGold
            ? "w-full rounded-full bg-gradient-to-r from-[#D4AF37] to-[#E8C97A] hover:brightness-110 disabled:opacity-60 disabled:cursor-not-allowed text-[#050507] font-inter text-xs tracking-[0.18em] uppercase font-semibold py-3.5 transition-all duration-200 shadow-[0_0_24px_rgba(212,175,55,0.28)] flex items-center justify-center gap-2"
            : "w-full rounded-full border border-white/[0.14] hover:border-[#D4AF37]/60 disabled:opacity-60 disabled:cursor-not-allowed text-[#F4EFE6] hover:text-[#E8C97A] font-inter text-xs tracking-[0.18em] uppercase font-medium py-3.5 transition-colors duration-200 flex items-center justify-center gap-2"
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
    <div className="bg-[#050507] px-5 sm:px-8 py-24 md:py-32">
      <div className="max-w-7xl mx-auto">
        {/* Header */}
        <div className="text-center mb-10">
          <p className="font-dm-mono text-[10px] tracking-[0.35em] uppercase text-[#D4AF37] mb-4">
            MEMBERSHIP
          </p>
          <h2 className="font-playfair text-4xl sm:text-5xl font-bold text-[#F4EFE6] tracking-tight">
            Three <em className="italic text-[#D4AF37] font-semibold">Clear</em> Tiers.
          </h2>
          <p className="font-inter text-sm text-[#8F887D] mt-3">
            Begin free. Upgrade anytime.
          </p>
        </div>

        {/* Monthly / Annual Glass Pill Switch */}
        <div className="flex justify-center mb-12">
          <div className="inline-flex items-center p-1 rounded-full bg-white/[0.025] backdrop-blur-xl border border-white/[0.08]">
            <button
              type="button"
              onClick={() => setAnnual(false)}
              className={`font-inter text-xs tracking-[0.14em] uppercase px-5 py-2 rounded-full transition-all duration-200 ${
                !annual
                  ? "bg-white/[0.09] text-[#F4EFE6] font-medium"
                  : "text-[#8F887D] hover:text-[#F4EFE6]"
              }`}
            >
              Monthly
            </button>
            <button
              type="button"
              onClick={() => setAnnual(true)}
              className={`inline-flex items-center gap-2 font-inter text-xs tracking-[0.14em] uppercase px-5 py-2 rounded-full transition-all duration-200 ${
                annual
                  ? "bg-white/[0.09] text-[#F4EFE6] font-medium"
                  : "text-[#8F887D] hover:text-[#F4EFE6]"
              }`}
            >
              <span>Annual</span>
              <span className="font-dm-mono text-[10px] px-2 py-0.5 rounded-full bg-[#D4AF37]/20 text-[#E8C97A] border border-[#D4AF37]/30">
                −35%
              </span>
            </button>
          </div>
        </div>

        {error && (
          <div className="max-w-2xl mx-auto mb-8 bg-red-500/10 border border-red-500/30 text-red-300 text-xs text-center py-3 px-4 rounded-xl">
            {error}
          </div>
        )}

        {/* 3 Tier Cards */}
        <div className="grid grid-cols-1 md:grid-cols-3 gap-6 text-left">
          {activePlans.map((plan) => {
            const planTierValue = TIER[plan.name.toLowerCase()] ?? 0;
            const isCurrentPlan =
              authChecked && loggedIn && Boolean(userPlan) && planTierValue === userTierValue;
            const isHighlighted = isCurrentPlan || Boolean(plan.featured);

            return (
              <div
                key={plan.name}
                className={`relative rounded-2xl p-8 flex flex-col justify-between backdrop-blur-xl border transition-colors duration-300 ${
                  isHighlighted
                    ? "bg-white/[0.04] border-[#D4AF37]/45 border-t-2 border-t-[#D4AF37] shadow-[0_24px_60px_rgba(212,175,55,0.08)]"
                    : "bg-white/[0.025] border-white/[0.08] hover:border-[#D4AF37]/40"
                }`}
                style={
                  isHighlighted
                    ? {
                        backgroundImage:
                          "radial-gradient(ellipse 80% 45% at 50% 0%, rgba(212,175,55,0.12), transparent 70%)",
                      }
                    : undefined
                }
              >
                <div>
                  <div className="flex items-center justify-between gap-3 mb-4 min-h-6">
                    <h3 className="font-playfair text-2xl font-bold text-[#F4EFE6]">
                      {plan.name}
                    </h3>
                    {plan.tag && (
                      <span className="font-dm-mono text-[10px] tracking-[0.15em] uppercase px-2.5 py-1 rounded-full bg-[#D4AF37]/15 text-[#E8C97A] border border-[#D4AF37]/35">
                        {plan.tag}
                      </span>
                    )}
                  </div>

                  <p className="font-inter text-xs text-[#8F887D] mb-7">{plan.description}</p>

                  <div className="flex items-baseline gap-1.5 mb-7">
                    <span className="font-dm-mono text-sm text-[#D4AF37]">$</span>
                    <span className="font-dm-mono text-5xl font-normal text-[#F4EFE6] tracking-tight">
                      {plan.price}
                    </span>
                    <span className="font-dm-mono text-xs text-[#8F887D]">{plan.period}</span>
                  </div>

                  <div className="h-px bg-white/[0.06] mb-6" />

                  <ul className="flex flex-col gap-3.5 p-0 m-0 list-none">
                    {plan.features.map((f) => (
                      <li key={f.text} className="flex items-center gap-3">
                        <span
                          className={`font-dm-mono text-xs leading-none shrink-0 ${
                            f.included ? "text-[#D4AF37]" : "text-[#8F887D]/35"
                          }`}
                        >
                          {f.included ? "✦" : "—"}
                        </span>
                        <span
                          className={`font-inter text-xs ${
                            f.included ? "text-[#F4EFE6]/90" : "text-[#8F887D]/50"
                          }`}
                        >
                          {f.text}
                        </span>
                      </li>
                    ))}
                  </ul>
                </div>

                <div className="mt-8">{renderCta(plan)}</div>
              </div>
            );
          })}
        </div>
      </div>
    </div>
  );
}
