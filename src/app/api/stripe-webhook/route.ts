// app/api/stripe-webhook/route.ts
import { NextResponse } from "next/server";
import Stripe from "stripe";
import { createClient, type SupabaseClient } from "@supabase/supabase-js";
import {
  resolvePlanFromPriceOrMeta,
  type PlanTier,
} from "@/lib/stripe/subscription";

function getStripeClient(): Stripe | null {
  const key = process.env.STRIPE_SECRET_KEY?.trim();
  if (!key) return null;
  return new Stripe(key, {
    apiVersion: "2025-09-30.clover",
  });
}

function getSupabaseAdmin(): SupabaseClient | null {
  const url = process.env.NEXT_PUBLIC_SUPABASE_URL?.trim();
  const serviceKey = process.env.SUPABASE_SERVICE_ROLE_KEY?.trim();
  if (!url || !serviceKey) return null;
  return createClient(url, serviceKey, {
    auth: { persistSession: false, autoRefreshToken: false },
  });
}

function resolveStripeId(
  value: string | { id: string } | null | undefined
): string | null {
  if (!value) return null;
  return typeof value === "string" ? value : value.id ?? null;
}

function getSubscriptionEndDate(subscription: Stripe.Subscription): string | null {
  const itemEnd = subscription.items?.data?.[0]?.current_period_end;
  const legacyEnd = (
    subscription as unknown as { current_period_end?: number }
  ).current_period_end;
  const unix = itemEnd ?? legacyEnd;
  return typeof unix === "number" && Number.isFinite(unix)
    ? new Date(unix * 1000).toISOString()
    : null;
}

function isMissingColumnError(err: { code?: string; message?: string } | null): boolean {
  if (!err) return false;
  return (
    err.code === "42703" ||
    err.code === "PGRST204" ||
    /column .* does not exist/i.test(err.message || "")
  );
}

async function resolveUserIdForSubscription(
  supabase: SupabaseClient,
  opts: {
    metadataUserId?: string | null;
    subscriptionId?: string | null;
    customerId?: string | null;
  }
): Promise<string | null> {
  if (opts.metadataUserId) return opts.metadataUserId;

  if (opts.subscriptionId) {
    const { data, error } = await supabase
      .from("user_usage")
      .select("user_id")
      .eq("stripe_subscription_id", opts.subscriptionId)
      .maybeSingle();
    if (error) throw error;
    if (data?.user_id) return data.user_id;
  }

  if (opts.customerId) {
    const { data, error } = await supabase
      .from("user_usage")
      .select("user_id")
      .eq("stripe_customer_id", opts.customerId)
      .maybeSingle();
    if (error) throw error;
    if (data?.user_id) return data.user_id;
  }

  return null;
}

async function recordBillingHistorySafe(
  supabase: SupabaseClient,
  entry: {
    userId: string;
    planName: string;
    amount: number;
    status: string;
    sessionId?: string | null;
    invoiceId?: string | null;
  }
): Promise<void> {
  // Check idempotency by stripe_session_id / invoice_id if schema supports them
  if (entry.invoiceId) {
    const { data, error } = await supabase
      .from("billing_history")
      .select("id")
      .eq("invoice_id", entry.invoiceId)
      .maybeSingle();
    if (!error && data) return;
    if (error && !isMissingColumnError(error)) {
      throw error;
    }
  }

  if (entry.sessionId) {
    const { data, error } = await supabase
      .from("billing_history")
      .select("id")
      .eq("stripe_session_id", entry.sessionId)
      .maybeSingle();
    if (!error && data) return;
    if (error && !isMissingColumnError(error)) {
      throw error;
    }
  }

  // Fallback deduplication within a 10-minute window for schemas without reference ID columns
  const tenMinutesAgo = new Date(Date.now() - 10 * 60 * 1000).toISOString();
  const { data: recentRows, error: recentErr } = await supabase
    .from("billing_history")
    .select("id")
    .eq("user_id", entry.userId)
    .eq("plan_name", entry.planName)
    .eq("amount", entry.amount)
    .eq("status", entry.status)
    .gte("created_at", tenMinutesAgo)
    .limit(1);

  if (recentErr) throw recentErr;
  if (Array.isArray(recentRows) && recentRows.length > 0) return;

  const fullRow: Record<string, unknown> = {
    user_id: entry.userId,
    plan_name: entry.planName,
    amount: entry.amount,
    status: entry.status,
  };
  if (entry.sessionId) fullRow.stripe_session_id = entry.sessionId;
  if (entry.invoiceId) fullRow.invoice_id = entry.invoiceId;

  const { error: insertErr } = await supabase
    .from("billing_history")
    .insert(fullRow);

  if (!insertErr) return;

  // Unique conflict means another concurrent retry already recorded it
  if (insertErr.code === "23505") return;

  if (isMissingColumnError(insertErr)) {
    const { error: fallbackErr } = await supabase.from("billing_history").insert({
      user_id: entry.userId,
      plan_name: entry.planName,
      amount: entry.amount,
      status: entry.status,
    });
    if (fallbackErr && fallbackErr.code !== "23505") {
      throw fallbackErr;
    }
    return;
  }

  throw insertErr;
}

export async function POST(req: Request) {
  const stripe = getStripeClient();
  const webhookSecret = process.env.STRIPE_WEBHOOK_SECRET?.trim();
  const supabase = getSupabaseAdmin();

  if (!stripe || !webhookSecret || !supabase) {
    return NextResponse.json(
      { error: "Stripe webhook is not configured in this environment." },
      { status: 503 }
    );
  }

  const sig = req.headers.get("stripe-signature");
  if (!sig) {
    return NextResponse.json(
      { error: "Missing stripe-signature header" },
      { status: 400 }
    );
  }

  const payload = await req.text();
  let event: Stripe.Event;

  try {
    event = stripe.webhooks.constructEvent(payload, sig, webhookSecret);
  } catch (err) {
    console.error("Stripe signature verification failed:", err);
    return NextResponse.json({ error: "Invalid signature" }, { status: 400 });
  }

  try {
    switch (event.type) {
      case "checkout.session.completed": {
        const session = event.data.object as Stripe.Checkout.Session;
        const userId =
          session.metadata?.userId || session.client_reference_id || null;

        if (!userId) {
          return NextResponse.json(
            { error: "No userId in metadata" },
            { status: 400 }
          );
        }

        const customerId = resolveStripeId(session.customer);
        const subscriptionId = resolveStripeId(session.subscription);
        const invoiceId = resolveStripeId(session.invoice);
        let subscriptionEndDate: string | null = null;
        let priceId: string | null = null;

        if (subscriptionId) {
          const subscription = await stripe.subscriptions.retrieve(subscriptionId);
          subscriptionEndDate = getSubscriptionEndDate(subscription);
          priceId = subscription.items?.data?.[0]?.price?.id ?? null;
        }

        const planName = resolvePlanFromPriceOrMeta(
          priceId,
          session.metadata?.planName
        );

        const { error: upsertError } = await supabase
          .from("user_usage")
          .upsert(
            {
              user_id: userId,
              is_subscribed: true,
              stripe_customer_id: customerId,
              stripe_subscription_id: subscriptionId,
              plan_name: planName,
              subscription_end_date: subscriptionEndDate,
            },
            { onConflict: "user_id" }
          );

        if (upsertError) {
          console.error("user_usage upsert failed:", upsertError.message);
          return NextResponse.json(
            { error: "Failed to persist subscription status" },
            { status: 500 }
          );
        }

        await recordBillingHistorySafe(supabase, {
          userId,
          planName,
          amount: (session.amount_total ?? 0) / 100,
          status: "paid",
          sessionId: session.id,
          invoiceId,
        });
        break;
      }

      case "invoice.paid": {
        const invoice = event.data.object as Stripe.Invoice;
        const customerId = resolveStripeId(invoice.customer);
        const subscriptionId = resolveStripeId(
          (invoice as unknown as { subscription?: string | { id: string } | null })
            .subscription ?? invoice.parent?.subscription_details?.subscription
        );

        let subscriptionEndDate: string | null = null;
        let priceId: string | null = null;
        let metaUserId: string | null = null;
        let metaPlanName: string | null = null;

        if (subscriptionId) {
          const subscription = await stripe.subscriptions.retrieve(subscriptionId);
          subscriptionEndDate = getSubscriptionEndDate(subscription);
          priceId = subscription.items?.data?.[0]?.price?.id ?? null;
          metaUserId = subscription.metadata?.userId ?? null;
          metaPlanName = subscription.metadata?.planName ?? null;
        }

        const userId = await resolveUserIdForSubscription(supabase, {
          metadataUserId: metaUserId,
          subscriptionId,
          customerId,
        });

        if (userId) {
          const planName = resolvePlanFromPriceOrMeta(priceId, metaPlanName);
          const { error: updateErr } = await supabase
            .from("user_usage")
            .upsert(
              {
                user_id: userId,
                is_subscribed: true,
                stripe_customer_id: customerId,
                stripe_subscription_id: subscriptionId,
                plan_name: planName,
                subscription_end_date: subscriptionEndDate,
              },
              { onConflict: "user_id" }
            );

          if (updateErr) {
            console.error("invoice.paid user_usage update failed:", updateErr.message);
            return NextResponse.json(
              { error: "Failed to update subscription renewal" },
              { status: 500 }
            );
          }

          if ((invoice.amount_paid ?? 0) > 0) {
            await recordBillingHistorySafe(supabase, {
              userId,
              planName,
              amount: (invoice.amount_paid ?? 0) / 100,
              status: "paid",
              invoiceId: invoice.id,
            });
          }
        }
        break;
      }

      case "invoice.payment_failed": {
        const invoice = event.data.object as Stripe.Invoice;
        const customerId = resolveStripeId(invoice.customer);
        const subscriptionId = resolveStripeId(
          (invoice as unknown as { subscription?: string | { id: string } | null })
            .subscription ?? invoice.parent?.subscription_details?.subscription
        );

        if (subscriptionId || customerId) {
          const query = supabase
            .from("user_usage")
            .update({ is_subscribed: false });
          const { error: failErr } = subscriptionId
            ? await query.eq("stripe_subscription_id", subscriptionId)
            : await query.eq("stripe_customer_id", customerId!);

          if (failErr) {
            console.error(
              "invoice.payment_failed update failed:",
              failErr.message
            );
            return NextResponse.json(
              { error: "Failed to update payment status" },
              { status: 500 }
            );
          }
        }
        break;
      }

      case "customer.subscription.updated": {
        const subscription = event.data.object as Stripe.Subscription;
        const customerId = resolveStripeId(subscription.customer);
        const subscriptionId = subscription.id;
        const isActive =
          subscription.status === "active" ||
          subscription.status === "trialing";
        const priceId = subscription.items?.data?.[0]?.price?.id ?? null;
        const planName: PlanTier = isActive
          ? resolvePlanFromPriceOrMeta(priceId, subscription.metadata?.planName)
          : "prelude";
        const subscriptionEndDate = getSubscriptionEndDate(subscription);

        const userId = await resolveUserIdForSubscription(supabase, {
          metadataUserId: subscription.metadata?.userId ?? null,
          subscriptionId,
          customerId,
        });

        if (userId) {
          const { error: updErr } = await supabase
            .from("user_usage")
            .upsert(
              {
                user_id: userId,
                is_subscribed: isActive,
                stripe_customer_id: customerId,
                stripe_subscription_id: subscriptionId,
                plan_name: planName,
                subscription_end_date: subscriptionEndDate,
              },
              { onConflict: "user_id" }
            );

          if (updErr) {
            console.error(
              "customer.subscription.updated failed:",
              updErr.message
            );
            return NextResponse.json(
              { error: "Failed to update subscription" },
              { status: 500 }
            );
          }
        } else if (customerId) {
          const { error: updErr } = await supabase
            .from("user_usage")
            .update({
              is_subscribed: isActive,
              stripe_subscription_id: subscriptionId,
              plan_name: planName,
              subscription_end_date: subscriptionEndDate,
            })
            .eq("stripe_customer_id", customerId);

          if (updErr) {
            console.error(
              "customer.subscription.updated fallback failed:",
              updErr.message
            );
            return NextResponse.json(
              { error: "Failed to update subscription" },
              { status: 500 }
            );
          }
        }
        break;
      }

      case "customer.subscription.deleted": {
        const subscription = event.data.object as Stripe.Subscription;
        const customerId = resolveStripeId(subscription.customer);
        const subscriptionId = subscription.id;

        const updatePayload = {
          is_subscribed: false,
          plan_name: "prelude" as PlanTier,
          stripe_subscription_id: null,
        };

        const { error: delErr } = subscriptionId
          ? await supabase
              .from("user_usage")
              .update(updatePayload)
              .eq("stripe_subscription_id", subscriptionId)
          : customerId
            ? await supabase
                .from("user_usage")
                .update(updatePayload)
                .eq("stripe_customer_id", customerId)
            : { error: null };

        if (delErr) {
          console.error("customer.subscription.deleted failed:", delErr.message);
          return NextResponse.json(
            { error: "Failed to revoke deleted subscription" },
            { status: 500 }
          );
        }
        break;
      }

      default:
        break;
    }

    return NextResponse.json({ received: true });
  } catch (err) {
    console.error("Stripe webhook handler crashed:", err);
    return NextResponse.json(
      { error: "Webhook processing failed" },
      { status: 500 }
    );
  }
}
