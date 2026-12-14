"use client";

import { useCallback, useEffect, useMemo, useState } from "react";
import { usePathname, useRouter } from "next/navigation";
import { createBrowserClient } from "@supabase/ssr";

export interface ClassroomStudent {
  id: string; // classroom_students.id
  studentId: string;
  name: string;
  email: string;
  status: "active" | "pending";
  joinedAt: string;
}

interface ClassroomDashboardData {
  loading: boolean;
  error: string | null;
  classroomName: string;
  classCode: string;
  students: ClassroomStudent[];
  inviteStudent: (email: string) => Promise<{ success: boolean; message: string }>;
  refresh: () => void;
}

function getErrorMessage(err: unknown, fallback: string): string {
  const supabaseErr = err as { message?: string } | null;
  if (supabaseErr?.message) return supabaseErr.message;
  if (err instanceof Error && err.message) return err.message;
  return fallback;
}

export function useClassroomDashboardData(classroomId: string): ClassroomDashboardData {
  const router = useRouter();
  const pathname = usePathname();
  const supabase = useMemo(
    () =>
      createBrowserClient(
        process.env.NEXT_PUBLIC_SUPABASE_URL!,
        process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY!
      ),
    []
  );

  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [classroomName, setClassroomName] = useState("");
  const [classCode, setClassCode] = useState("");
  const [students, setStudents] = useState<ClassroomStudent[]>([]);
  const [reloadKey, setReloadKey] = useState(0);
  const refresh = useCallback(() => setReloadKey((k) => k + 1), []);

  useEffect(() => {
    if (!classroomId) return;
    let isMounted = true;
    let redirecting = false;

    async function load() {
      setLoading(true);
      setError(null);
      try {
        const { data: authData, error: authError } = await supabase.auth.getUser();
        if (authError || !authData.user) {
          redirecting = true;
          const target = pathname || `/teacher/classrooms/${classroomId}`;
          router.replace(`/login?redirect=${encodeURIComponent(target)}`);
          return;
        }
        const authUser = authData.user;

        const { data: profile, error: profileError } = await supabase
          .from("profiles")
          .select("role")
          .eq("id", authUser.id)
          .maybeSingle();

        if (!profileError && profile?.role !== "teacher") {
          redirecting = true;
          router.replace("/student-classes");
          return;
        }

        const { data: classroom, error: classroomError } = await supabase
          .from("classrooms")
          .select("name, class_code, teacher_id")
          .eq("id", classroomId)
          .single();
        if (classroomError) throw classroomError;

        if (!classroom || classroom.teacher_id !== authUser.id) {
          redirecting = true;
          router.replace("/teacher");
          return;
        }

        if (isMounted) {
          setClassroomName(classroom.name ?? "Classroom");
          setClassCode(classroom.class_code ?? "");
        }

        const { data: csRows, error: csError } = await supabase
          .from("classroom_students")
          .select("id, student_id, status, created_at")
          .eq("classroom_id", classroomId)
          .order("created_at", { ascending: false });
        if (csError) throw csError;

        const studentIds = (csRows ?? []).map((r) => r.student_id);
        let profilesMap: Record<string, { name: string; email: string }> = {};
        if (studentIds.length) {
          const { data: profilesData, error: profilesError } = await supabase
            .from("profiles")
            .select("id, full_name, email")
            .in("id", studentIds);

          if (profilesError) {
            const { data: fallbackData, error: fallbackError } = await supabase
              .from("profiles")
              .select("id, full_name")
              .in("id", studentIds);
            if (fallbackError) throw fallbackError;
            profilesMap = Object.fromEntries(
              (fallbackData ?? []).map((p) => [
                p.id,
                { name: p.full_name ?? "Unnamed student", email: "" },
              ])
            );
          } else {
            profilesMap = Object.fromEntries(
              (profilesData ?? []).map((p) => [
                p.id,
                { name: p.full_name ?? "Unnamed student", email: p.email ?? "" },
              ])
            );
          }
        }

        const studentSummaries: ClassroomStudent[] = (csRows ?? []).map((r) => ({
          id: r.id,
          studentId: r.student_id,
          name: profilesMap[r.student_id]?.name ?? "Unnamed student",
          email: profilesMap[r.student_id]?.email ?? "",
          status: r.status,
          joinedAt: r.created_at,
        }));
        if (isMounted) setStudents(studentSummaries);
      } catch (err) {
        console.error("useClassroomDashboardData error:", err);
        if (isMounted) setError(getErrorMessage(err, "Failed to load classroom"));
      } finally {
        if (isMounted && !redirecting) setLoading(false);
      }
    }

    load();

    return () => {
      isMounted = false;
    };
  }, [supabase, classroomId, reloadKey, router, pathname]);

  const inviteStudent = useCallback(
    async (email: string) => {
      try {
        const { error: rpcError } = await supabase.rpc("invite_student_to_classroom", {
          p_classroom_id: classroomId,
          p_student_email: email.trim(),
        });
        if (rpcError) throw rpcError;
        refresh();
        return { success: true, message: "Invite sent." };
      } catch (err) {
        return {
          success: false,
          message: getErrorMessage(err, "Couldn't send invite"),
        };
      }
    },
    [supabase, classroomId, refresh]
  );

  return { loading, error, classroomName, classCode, students, inviteStudent, refresh };
}
