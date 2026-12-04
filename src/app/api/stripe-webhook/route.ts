/* eslint-disable @typescript-eslint/no-explicit-any */
// app/api/stripe-webhook/route.ts
import { NextResponse } from "next/server";
import Stripe from "stripe";
import { createClient } from "@supabase/supabase-js";

function getStripeClient(): Stripe | null {
  const key = process.env.STRIPE_SECRET_KEY;
  if (!key) return null;
  return new Stripe(key, {
    apiVersion: "2025-09-30.clover",
  });
}

function getSupabaseAdmin() {
  return createClient(
    process.env.NEXT_PUBLIC_SUPABASE_URL!,
    process.env.SUPABASE_SERVICE_ROLE_KEY!
  );
}

export async function POST(req: Request) {
  const stripe = getStripeClient();
  if (!stripe || !process.env.STRIPE_WEBHOOK_SECRET) {
    return NextResponse.json(
      { error: "Stripe webhook is not configured in this environment." },
      { status: 503 }
    );
  }
  const supabase = getSupabaseAdmin();

  const payload = await req.text();
  const sig = req.headers.get("stripe-signature");

  let event: Stripe.Event;

  try {
    event = stripe.webhooks.constructEvent(
      payload,
      sig!,
      process.env.STRIPE_WEBHOOK_SECRET!
    );
  } catch (err: any) {
    console.error("❌ Signature failed:", err.message);
    return NextResponse.json({ error: "Invalid signature" }, { status: 400 });
  }

  console.log("✅ Webhook event:", event.type);

  try {
    if (event.type === "checkout.session.completed") {
  const session = event.data.object as Stripe.Checkout.Session;
  const userId = session.metadata?.userId;

  if (!userId) {
    console.error("❌ No userId in session metadata");
    return NextResponse.json({ error: "No userId in metadata" }, { status: 400 });
  }

  let subscriptionEndDate: string | null = null;

  if (session.subscription) {
    const subscription = await stripe.subscriptions.retrieve(
      session.subscription as string
    );
    // ✅ post-Basil: current_period_end lives on the subscription ITEM, not the subscription itself
    const periodEndUnix = subscription.items.data[0]?.current_period_end;
    if (periodEndUnix) {
      subscriptionEndDate = new Date(periodEndUnix * 1000).toISOString();
    }
  }

  const { data, error: updateError } = await supabase
    .from("user_usage")
    .upsert(
      {
        user_id: userId,
        is_subscribed: true,
        stripe_customer_id: session.customer as string,
        stripe_subscription_id: session.subscription as string,
        plan_name: session.metadata?.planName ?? "pro",
        subscription_end_date: subscriptionEndDate, // ✅ now populated
      },
      { onConflict: "user_id" }
    )
    .select();

  if (updateError) {
    console.error("❌ Supabase error:", updateError.message);
    return NextResponse.json({ error: updateError.message }, { status: 500 });
  }
  console.log("✅ Rows upserted:", data);

  // ... billing_history insert stays the same

console.log("📝 Attempting billing_history insert for user:", userId);

const { error: billingError } = await supabase.from("billing_history").insert({
  user_id: userId,
  plan_name: session.metadata?.planName ?? "pro",
  amount: (session.amount_total ?? 0) / 100,
  status: "paid",
});

if (billingError) {
  console.error("❌ billing_history insert failed:", billingError.message);
} else {
  console.log("✅ billing_history insert succeeded");
}

    } else if (event.type === "customer.subscription.deleted") {
      const subscription = event.data.object as Stripe.Subscription;
      await supabase
        .from("user_usage")
        .update({ is_subscribed: false, plan_name: "free" })
        .eq("stripe_customer_id", subscription.customer as string);
    }

    return NextResponse.json({ received: true });

  } catch (err: any) {
    console.error("❌ Handler crashed:", err.message);
    return NextResponse.json({ error: err.message }, { status: 500 });
  }
}