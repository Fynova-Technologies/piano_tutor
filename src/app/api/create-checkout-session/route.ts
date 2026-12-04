/* eslint-disable @typescript-eslint/no-explicit-any */
// app/api/create-checkout-session/route.ts
import { NextResponse } from "next/server";
import Stripe from "stripe";
import { createServerSupabase } from "@/lib/supabase/server";
import { getUserSubscription } from "@/lib/stripe/subscription";

const FALLBACK_KEYNATA_PLANS = [
  {
    id: "prelude",
    name: "Prelude",
    monthlyPrice: 0,
    annualPrice: 0,
    currency: "usd",
    priceId: null,
  },
  {
    id: "sonata",
    name: "Sonata",
    monthlyPrice: 19,
    annualPrice: 13,
    currency: "usd",
    priceId: "price_1TdktsAliuvzuFLSeCMhQAId",
  },
  {
    id: "concerto",
    name: "Concerto",
    monthlyPrice: 49,
    annualPrice: 34,
    currency: "usd",
    priceId: "price_1TdkwYAliuvzuFLSGNY6yOn2",
  },
];

function getStripeClient(): Stripe | null {
  const key = process.env.STRIPE_SECRET_KEY?.trim();
  if (!key) return null;
  return new Stripe(key, {
    apiVersion: "2025-09-30.clover",
  });
}

export async function GET() {
  const configured = Boolean(process.env.STRIPE_SECRET_KEY?.trim());
  let loggedIn = false;
  let plan: string | null = null;

  try {
    const supabase = await createServerSupabase();
    const {
      data: { user },
      error,
    } = await supabase.auth.getUser();

    if (!error && user) {
      loggedIn = true;
      try {
        const sub = await getUserSubscription(user.id);
        plan = sub.plan;
      } catch {
        plan = null;
      }
    }
  } catch {
    // Gracefully fall back when Supabase env/session is unavailable
  }

  return NextResponse.json({
    loggedIn,
    plan,
    configured,
    prices: FALLBACK_KEYNATA_PLANS,
  });
}

export async function POST(req: Request) {
  const stripe = getStripeClient();
  if (!stripe) {
    return NextResponse.json(
      {
        error:
          "Stripe billing is not configured yet (STRIPE_SECRET_KEY missing). Enjoy Keynata Prelude free lessons in the meantime.",
        configured: false,
      },
      { status: 503 }
    );
  }

  try {
    const supabase = await createServerSupabase();
    const {
      data: { user },
      error,
    } = await supabase.auth.getUser();

    if (error || !user) {
      return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
    }

    const { priceId, planName } = await req.json();
    if (!priceId) {
      return NextResponse.json(
        { error: "Missing priceId for checkout session." },
        { status: 400 }
      );
    }

    const baseUrl =
      process.env.NEXT_PUBLIC_BASE_URL?.trim() || new URL(req.url).origin;

    const checkoutSession = await stripe.checkout.sessions.create({
      mode: "subscription",
      customer_email: user.email,
      metadata: {
        userId: user.id,
        planName: planName ?? "sonata",
      },
      line_items: [{ price: priceId, quantity: 1 }],
      success_url: `${baseUrl}/dashboard?success=true`,
      cancel_url: `${baseUrl}/pricing`,
    });

    return NextResponse.json({ url: checkoutSession.url });
  } catch (err: any) {
    console.error("Checkout error:", err?.message ?? err);
    return NextResponse.json(
      { error: err?.message ?? "Failed to create checkout session" },
      { status: 500 }
    );
  }
}
