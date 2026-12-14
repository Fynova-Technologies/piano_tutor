import { NextResponse } from "next/server";
import { createServerSupabase } from "@/lib/supabase/server";

export async function POST(req: Request) {
  const supabase = await createServerSupabase();
  const {
    data: { user },
    error,
  } = await supabase.auth.getUser();

  if (error || !user) {
    return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
  }

  let body: { first_name?: unknown; last_name?: unknown; phone?: unknown };
  try {
    body = (await req.json()) as {
      first_name?: unknown;
      last_name?: unknown;
      phone?: unknown;
    };
  } catch {
    return NextResponse.json(
      { error: "Invalid request body" },
      { status: 400 }
    );
  }

  const first_name =
    typeof body.first_name === "string"
      ? body.first_name.trim().slice(0, 120)
      : "";
  const last_name =
    typeof body.last_name === "string"
      ? body.last_name.trim().slice(0, 120)
      : "";
  const full_name = [first_name, last_name].filter(Boolean).join(" ").trim();

  const upsertPayload: Record<string, unknown> = {
    id: user.id,
    first_name,
    last_name,
    full_name,
  };

  if (body.phone !== undefined) {
    upsertPayload.phone =
      typeof body.phone === "string" ? body.phone.trim().slice(0, 40) : null;
  }

  const { data, error: updateError } = await supabase
    .from("profiles")
    .upsert(upsertPayload, { onConflict: "id" })
    .select()
    .maybeSingle();

  if (updateError) {
    console.error("profile/update failed:", updateError.message);
    return NextResponse.json(
      { error: "Failed to update profile" },
      { status: 500 }
    );
  }

  return NextResponse.json({ profile: data });
}
