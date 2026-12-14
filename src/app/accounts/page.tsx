import { redirect } from "next/navigation";
import { createServerSupabase } from "@/lib/supabase/server";
import AccountPageUI from "@/components/account/accountpageui";

export default async function AccountPage() {
  const supabase = await createServerSupabase();

  const {
    data: { user },
    error: userError,
  } = await supabase.auth.getUser();

  if (userError || !user) {
    redirect("/login?redirect=/accounts");
  }

  const [
    { data: profile },
    { data: usage },
    { data: billingRows },
    { data: musicSheets },
    { data: enrolledRows },
  ] = await Promise.all([
    supabase.from("profiles").select("*").eq("id", user.id).maybeSingle(),
    supabase
      .from("user_usage")
      .select("is_subscribed, plan_name, subscription_end_date, stripe_customer_id")
      .eq("user_id", user.id)
      .maybeSingle(),
    supabase
      .from("billing_history")
      .select("created_at, plan_name, amount, status")
      .eq("user_id", user.id)
      .order("created_at", { ascending: false }),
    supabase
      .from("user_music_sheets")
      .select(
        "id, title, composer, file_name, file_size, measures, time_signature, tempo_bpm, created_at"
      )
      .eq("user_id", user.id)
      .order("created_at", { ascending: false }),
    supabase
      .from("classroom_students")
      .select("classroom_id")
      .eq("student_id", user.id),
  ]);

  let teacherSummary = "None";
  try {
    const classroomIds = (enrolledRows ?? [])
      .map((r: { classroom_id?: string | null }) => r.classroom_id)
      .filter((id): id is string => Boolean(id));
    if (classroomIds.length > 0) {
      const { data: classrooms } = await supabase
        .from("classrooms")
        .select("id, name, teacher_id")
        .in("id", classroomIds);
      const teacherIds = Array.from(
        new Set(
          (classrooms ?? [])
            .map((c: { teacher_id?: string | null }) => c.teacher_id)
            .filter((id): id is string => Boolean(id))
        )
      );
      let teacherNames: Record<string, string> = {};
      if (teacherIds.length > 0) {
        const { data: teachers } = await supabase
          .from("profiles")
          .select("id, full_name")
          .in("id", teacherIds);
        teacherNames = Object.fromEntries(
          (teachers ?? []).map((t: { id: string; full_name?: string | null }) => [
            t.id,
            t.full_name || "Teacher",
          ])
        );
      }
      const labels = (classrooms ?? []).map(
        (c: { name?: string | null; teacher_id?: string | null }) => {
          const tName = c.teacher_id ? teacherNames[c.teacher_id] : null;
          return tName ? `${tName} (${c.name || "Classroom"})` : c.name || "Classroom";
        }
      );
      if (labels.length > 0) {
        teacherSummary = labels.join(", ");
      }
    }
  } catch {
    teacherSummary = "None";
  }

  const subscription = {
    plan: usage?.is_subscribed ? usage.plan_name : "Free Trial",
    status: usage?.is_subscribed ? "Active" : "Inactive",
    renew_date: usage?.subscription_end_date
      ? new Date(usage.subscription_end_date).toLocaleDateString()
      : "N/A",
    planName: usage?.plan_name ?? null,
    isSubscribed: usage?.is_subscribed ?? false,
  };

  const invoices = (billingRows ?? []).map(
    (row: { created_at: string; amount: number; status: string }) => ({
      date: new Date(row.created_at).toLocaleDateString(),
      invoice_no: row.created_at ? `INV-${new Date(row.created_at).getTime()}` : "—",
      amount: row.amount,
      status: row.status,
    })
  );

  return (
    <AccountPageUI
      user={user}
      profile={profile}
      subscription={subscription}
      musicSheets={musicSheets ?? []}
      invoices={invoices}
      teacherSummary={teacherSummary}
    />
  );
}
