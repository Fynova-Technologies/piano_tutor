// app/api/create-checkout-session/route.ts
import { NextResponse } from "next/server";
import Stripe from "stripe";
import { createClient } from "@supabase/supabase-js";
import { createServerSupabase } from "@/lib/supabase/server";
import {
  getAllowedPriceIdPlanMap,
  getUserSubscription,
} from "@/lib/stripe/subscription";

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
    priceId:
      process.env.NEXT_PUBLIC_STRIPE_SONATA_PRICE_ID?.trim() ||
      "price_1TdktsAliuvzuFLSeCMhQAId",
  },
  {
    id: "concerto",
    name: "Concerto",
    monthlyPrice: 49,
    annualPrice: 34,
    currency: "usd",
    priceId:
      process.env.NEXT_PUBLIC_STRIPE_CONCERTO_PRICE_ID?.trim() ||
      "price_1TdkwYAliuvzuFLSGNY6yOn2",
  },
];

function getStripeClient(): Stripe | null {
  const key = process.env.STRIPE_SECRET_KEY?.trim();
  if (!key) return null;
  return new Stripe(key, {
    apiVersion: "2025-09-30.clover",
  });
}

async function getExistingStripeCustomerId(
  userId: string,
  rlsClient: Awaited<ReturnType<typeof createServerSupabase>>
): Promise<string | null> {
  const url = process.env.NEXT_PUBLIC_SUPABASE_URL?.trim();
  const serviceKey = process.env.SUPABASE_SERVICE_ROLE_KEY?.trim();
  const reader =
    url && serviceKey
      ? createClient(url, serviceKey, {
          auth: { persistSession: false, autoRefreshToken: false },
        })
      : rlsClient;

  const { data } = await reader
    .from("user_usage")
    .select("stripe_customer_id")
    .eq("user_id", userId)
    .maybeSingle();

  const cid = data?.stripe_customer_id;
  return typeof cid === "string" && cid.trim().startsWith("cus_")
    ? cid.trim()
    : null;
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
          "Stripe billing is not configured yet. Enjoy Keynata Prelude free lessons in the meantime.",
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

    let body: { priceId?: unknown };
    try {
      body = (await req.json()) as { priceId?: unknown };
    } catch {
      return NextResponse.json(
        { error: "Invalid request payload." },
        { status: 400 }
      );
    }

    const priceId = typeof body?.priceId === "string" ? body.priceId.trim() : "";
    if (!priceId) {
      return NextResponse.json(
        { error: "Missing priceId for checkout session." },
        { status: 400 }
      );
    }

    const allowedPlans = getAllowedPriceIdPlanMap();
    const serverPlanName = allowedPlans.get(priceId);
    if (!serverPlanName) {
      return NextResponse.json(
        { error: "Invalid or unsupported priceId." },
        { status: 400 }
      );
    }

    const existingCustomerId = await getExistingStripeCustomerId(
      user.id,
      supabase
    );

    const baseUrl =
      process.env.NEXT_PUBLIC_BASE_URL?.trim() || new URL(req.url).origin;

    const checkoutSession = await stripe.checkout.sessions.create({
      mode: "subscription",
      ...(existingCustomerId
        ? { customer: existingCustomerId }
        : { customer_email: user.email }),
      client_reference_id: user.id,
      metadata: {
        userId: user.id,
        planName: serverPlanName,
      },
      subscription_data: {
        metadata: {
          userId: user.id,
          planName: serverPlanName,
        },
      },
      line_items: [{ price: priceId, quantity: 1 }],
      success_url: `${baseUrl}/dashboard?success=true`,
      cancel_url: `${baseUrl}/pricing`,
    });

    return NextResponse.json({ url: checkoutSession.url });
  } catch (err) {
    console.error("Checkout error:", err);
    return NextResponse.json(
      { error: "Failed to create checkout session" },
      { status: 500 }
    );
  }
}
