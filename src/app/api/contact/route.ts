import { NextRequest, NextResponse } from "next/server";
import { createClient } from "@supabase/supabase-js";
import { createServerSupabase } from "@/lib/supabase/server";

type ContactPayload = {
  name: string;
  email: string;
  subject?: string;
  message: string;
};

const EMAIL_RE = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;
const RATE_WINDOW_MS = 60_000;
const RATE_MAX_SUBMISSIONS = 10;
const contactBuckets = new Map<string, { count: number; resetAt: number }>();

function isRateLimited(req: NextRequest): boolean {
  const ip =
    req.headers.get("x-forwarded-for")?.split(",")[0]?.trim() ||
    req.headers.get("x-real-ip")?.trim() ||
    "unknown";
  const now = Date.now();
  if (contactBuckets.size > 1000) {
    for (const [k, v] of contactBuckets) {
      if (v.resetAt <= now) contactBuckets.delete(k);
    }
  }
  const bucket = contactBuckets.get(ip);
  if (!bucket || bucket.resetAt <= now) {
    contactBuckets.set(ip, { count: 1, resetAt: now + RATE_WINDOW_MS });
    return false;
  }
  bucket.count += 1;
  return bucket.count > RATE_MAX_SUBMISSIONS;
}

function isMissingTableError(err: { code?: string; message?: string } | null): boolean {
  if (!err) return false;
  return (
    err.code === "42P01" ||
    err.code === "PGRST205" ||
    /does not exist|Could not find the table/i.test(err.message || "")
  );
}

async function deliverViaResend(payload: ContactPayload): Promise<boolean> {
  const apiKey = process.env.RESEND_API_KEY?.trim();
  const inbox = process.env.CONTACT_INBOX_EMAIL?.trim();
  if (!apiKey || !inbox) return false;

  const from =
    process.env.CONTACT_FROM_EMAIL?.trim() || "Keynata <contact@keynata.app>";

  const res = await fetch("https://api.resend.com/emails", {
    method: "POST",
    headers: {
      Authorization: `Bearer ${apiKey}`,
      "Content-Type": "application/json",
    },
    body: JSON.stringify({
      from,
      to: inbox,
      reply_to: payload.email,
      subject: payload.subject || `New contact form message from ${payload.name}`,
      text: `From: ${payload.name} <${payload.email}>\n\n${payload.message}`,
    }),
  });

  if (!res.ok) {
    throw new Error(`Email delivery failed with HTTP ${res.status}`);
  }
  return true;
}

async function persistToSupabaseContactTable(
  payload: ContactPayload
): Promise<"inserted" | "no_table"> {
  const url = process.env.NEXT_PUBLIC_SUPABASE_URL?.trim();
  const serviceKey = process.env.SUPABASE_SERVICE_ROLE_KEY?.trim();
  const anonKey = process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY?.trim();

  if (!url || (!serviceKey && !anonKey) || url.includes("your-project.supabase.co")) {
    return "no_table";
  }

  const supabase = serviceKey
    ? createClient(url, serviceKey, {
        auth: { persistSession: false, autoRefreshToken: false },
      })
    : await createServerSupabase();

  const { error } = await supabase.from("contact_messages").insert({
    name: payload.name,
    email: payload.email,
    subject: payload.subject || "",
    message: payload.message,
  });

  if (!error) return "inserted";
  if (isMissingTableError(error)) return "no_table";

  throw new Error(error.message || "Failed to store contact message");
}

export async function POST(req: NextRequest) {
  if (isRateLimited(req)) {
    return NextResponse.json(
      { error: "Too many messages sent. Please wait a moment and try again." },
      { status: 429 }
    );
  }

  let body: Partial<ContactPayload>;
  try {
    body = (await req.json()) as Partial<ContactPayload>;
  } catch {
    return NextResponse.json({ error: "Invalid request body" }, { status: 400 });
  }

  const name = typeof body?.name === "string" ? body.name.trim() : "";
  const email = typeof body?.email === "string" ? body.email.trim() : "";
  const subject = typeof body?.subject === "string" ? body.subject.trim() : "";
  const message = typeof body?.message === "string" ? body.message.trim() : "";

  if (!name || !email || !message) {
    return NextResponse.json(
      { error: "Name, email, and message are required." },
      { status: 400 }
    );
  }

  if (
    name.length > 120 ||
    email.length > 254 ||
    subject.length > 200 ||
    message.length > 5000
  ) {
    return NextResponse.json(
      { error: "One or more fields exceed the maximum allowed length." },
      { status: 400 }
    );
  }

  if (!EMAIL_RE.test(email)) {
    return NextResponse.json(
      { error: "That doesn't look like a valid email address." },
      { status: 400 }
    );
  }

  const cleanPayload: ContactPayload = { name, email, subject, message };

  try {
    const emailed = await deliverViaResend(cleanPayload);
    if (emailed) {
      return NextResponse.json({ success: true });
    }

    const dbStatus = await persistToSupabaseContactTable(cleanPayload);
    if (dbStatus === "inserted") {
      return NextResponse.json({ success: true });
    }

    return NextResponse.json(
      {
        error:
          "Contact form delivery is not configured yet. Please email hello@keynata.app directly.",
      },
      { status: 503 }
    );
  } catch (err) {
    console.error(
      "Contact submission error:",
      err instanceof Error ? err.message : "unknown_error"
    );
    return NextResponse.json(
      { error: "Couldn't send your message right now. Please try again shortly." },
      { status: 500 }
    );
  }
}
