"use client";

import { useCallback, useEffect, useMemo, useState } from "react";
import Link from "next/link";
import { usePathname, useRouter } from "next/navigation";
import { createBrowserClient } from "@supabase/ssr";

type ClassroomOption = {
  id: string;
  name: string;
};

type StudentOption = {
  classroomId: string;
  studentId: string;
  name: string;
};

type LessonOption = {
  id: string;
  title: string;
};

type AssignmentRow = {
  id: string;
  classroomId: string;
  classroomName: string;
  studentId: string;
  studentName: string;
  lessonId: string;
  lessonTitle: string;
  dueDate: string | null;
  status: string;
  submissionId: string | null;
};

const STATUS_BADGE: Record<string, string> = {
  assigned: "bg-[#ECECEC] text-[#555]",
  in_progress: "bg-amber-100 text-amber-900",
  submitted: "bg-[#581845]/10 text-[#581845]",
  completed: "bg-emerald-100 text-emerald-900",
  overdue: "bg-red-100 text-red-900",
};

function getErrorMessage(err: unknown, fallback: string): string {
  const supabaseErr = err as { message?: string } | null;
  if (supabaseErr?.message) return supabaseErr.message;
  if (err instanceof Error && err.message) return err.message;
  return fallback;
}

export default function TeacherAssignmentsPage() {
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

  const [teacherId, setTeacherId] = useState<string | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [feedbackBanner, setFeedbackBanner] = useState<{
    type: "success" | "error";
    text: string;
  } | null>(null);

  const [classrooms, setClassrooms] = useState<ClassroomOption[]>([]);
  const [students, setStudents] = useState<StudentOption[]>([]);
  const [lessons, setLessons] = useState<LessonOption[]>([]);
  const [assignments, setAssignments] = useState<AssignmentRow[]>([]);

  const [filterClassroom, setFilterClassroom] = useState<string>("all");
  const [filterStatus, setFilterStatus] = useState<string>("all");

  const [selectedClassroomId, setSelectedClassroomId] = useState("");
  const [selectedStudentId, setSelectedStudentId] = useState("");
  const [selectedLessonId, setSelectedLessonId] = useState("");
  const [dueDate, setDueDate] = useState("");
  const [creating, setCreating] = useState(false);

  const loadData = useCallback(
    async (uid: string) => {
      const [classRes, lessonRes, assignRes] = await Promise.all([
        supabase
          .from("classrooms")
          .select("id, name")
          .eq("teacher_id", uid)
          .order("created_at", { ascending: false }),
        supabase
          .from("teacher_lessons")
          .select("id, title")
          .eq("teacher_id", uid)
          .order("created_at", { ascending: false }),
        supabase
          .from("assignments")
          .select("id, classroom_id, student_id, lesson_id, due_date, status")
          .eq("teacher_id", uid)
          .order("due_date", { ascending: true }),
      ]);

      if (classRes.error) throw classRes.error;
      if (lessonRes.error) throw lessonRes.error;
      if (assignRes.error) throw assignRes.error;

      const classroomList = (classRes.data ?? []).map((c) => ({
        id: c.id,
        name: c.name ?? "Classroom",
      }));
      const lessonList = (lessonRes.data ?? []).map((l) => ({
        id: l.id,
        title: l.title ?? "Untitled lesson",
      }));

      setClassrooms(classroomList);
      setLessons(lessonList);

      if (classroomList.length > 0 && !selectedClassroomId) {
        setSelectedClassroomId(classroomList[0].id);
      }
      if (lessonList.length > 0 && !selectedLessonId) {
        setSelectedLessonId(lessonList[0].id);
      }

      const classroomIds = classroomList.map((c) => c.id);
      let csRows: { classroom_id: string; student_id: string }[] = [];
      if (classroomIds.length > 0) {
        const { data: csData, error: csErr } = await supabase
          .from("classroom_students")
          .select("classroom_id, student_id")
          .in("classroom_id", classroomIds);
        if (csErr) throw csErr;
        csRows = csData ?? [];
      }

      const allStudentIds = Array.from(
        new Set([
          ...csRows.map((r) => r.student_id),
          ...(assignRes.data ?? []).map((a) => a.student_id),
        ])
      );

      let profileNames: Record<string, string> = {};
      if (allStudentIds.length > 0) {
        const { data: pData, error: pErr } = await supabase
          .from("profiles")
          .select("id, full_name")
          .in("id", allStudentIds);
        if (pErr) throw pErr;
        profileNames = Object.fromEntries(
          (pData ?? []).map((p) => [p.id, p.full_name ?? "Unnamed student"])
        );
      }

      setStudents(
        csRows.map((r) => ({
          classroomId: r.classroom_id,
          studentId: r.student_id,
          name: profileNames[r.student_id] ?? "Unnamed student",
        }))
      );

      const assignmentIds = (assignRes.data ?? []).map((a) => a.id);
      let submissionByAssignment: Record<string, string> = {};
      if (assignmentIds.length > 0) {
        const { data: subRows } = await supabase
          .from("submissions")
          .select("id, assignment_id")
          .in("assignment_id", assignmentIds);
        submissionByAssignment = Object.fromEntries(
          (subRows ?? []).map((s) => [s.assignment_id, s.id])
        );
      }

      const classMap = Object.fromEntries(classroomList.map((c) => [c.id, c.name]));
      const lessonMap = Object.fromEntries(lessonList.map((l) => [l.id, l.title]));

      setAssignments(
        (assignRes.data ?? []).map((a) => ({
          id: a.id,
          classroomId: a.classroom_id,
          classroomName: classMap[a.classroom_id] ?? "Classroom",
          studentId: a.student_id,
          studentName: profileNames[a.student_id] ?? "Unnamed student",
          lessonId: a.lesson_id,
          lessonTitle: lessonMap[a.lesson_id] ?? "Untitled lesson",
          dueDate: a.due_date,
          status: a.status ?? "assigned",
          submissionId: submissionByAssignment[a.id] ?? null,
        }))
      );
    },
    [supabase, selectedClassroomId, selectedLessonId]
  );

  useEffect(() => {
    let active = true;
    let redirecting = false;

    async function init() {
      setLoading(true);
      setError(null);
      try {
        const { data: authData, error: authError } = await supabase.auth.getUser();
        const authUser = authData.user;
        if (authError || !authUser) {
          redirecting = true;
          router.replace(
            `/login?redirect=${encodeURIComponent(pathname || "/teacher/assignments")}`
          );
          return;
        }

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

        if (!active) return;
        setTeacherId(authUser.id);
        await loadData(authUser.id);
      } catch (err) {
        if (active) setError(getErrorMessage(err, "Failed to load assignments."));
      } finally {
        if (active && !redirecting) setLoading(false);
      }
    }

    void init();
    return () => {
      active = false;
    };
  }, [supabase, router, pathname, loadData]);

  const studentsInSelectedClassroom = useMemo(
    () => students.filter((s) => s.classroomId === selectedClassroomId),
    [students, selectedClassroomId]
  );

  useEffect(() => {
    if (
      selectedStudentId &&
      selectedStudentId !== "all" &&
      !studentsInSelectedClassroom.some((s) => s.studentId === selectedStudentId)
    ) {
      setSelectedStudentId("");
    }
  }, [studentsInSelectedClassroom, selectedStudentId]);

  const handleCreateAssignment = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!teacherId) return;
    setFeedbackBanner(null);

    if (!selectedClassroomId || !selectedLessonId) {
      setFeedbackBanner({
        type: "error",
        text: "Select both a classroom and a lesson first.",
      });
      return;
    }

    const targets =
      selectedStudentId === "all"
        ? studentsInSelectedClassroom.map((s) => s.studentId)
        : selectedStudentId
          ? [selectedStudentId]
          : [];

    if (targets.length === 0) {
      setFeedbackBanner({
        type: "error",
        text: "Select a student in this classroom to assign the lesson.",
      });
      return;
    }

    setCreating(true);
    try {
      const payload = targets.map((studentId) => ({
        teacher_id: teacherId,
        classroom_id: selectedClassroomId,
        student_id: studentId,
        lesson_id: selectedLessonId,
        due_date: dueDate || null,
        status: "assigned",
      }));
      const { error: insertError } = await supabase.from("assignments").insert(payload);
      if (insertError) throw insertError;

      setDueDate("");
      setFeedbackBanner({
        type: "success",
        text:
          targets.length === 1
            ? "Assignment created."
            : `Assigned to ${targets.length} students.`,
      });
      await loadData(teacherId);
    } catch (err) {
      setFeedbackBanner({
        type: "error",
        text: getErrorMessage(err, "Could not create assignment."),
      });
    } finally {
      setCreating(false);
    }
  };

  const handleMarkCompleted = async (assignmentId: string) => {
    if (!teacherId) return;
    try {
      const { error: updateErr } = await supabase
        .from("assignments")
        .update({ status: "completed" })
        .eq("id", assignmentId)
        .eq("teacher_id", teacherId);
      if (updateErr) throw updateErr;
      setAssignments((prev) =>
        prev.map((a) => (a.id === assignmentId ? { ...a, status: "completed" } : a))
      );
    } catch (err) {
      setFeedbackBanner({
        type: "error",
        text: getErrorMessage(err, "Could not update assignment status."),
      });
    }
  };

  const filteredAssignments = assignments.filter((a) => {
    if (filterClassroom !== "all" && a.classroomId !== filterClassroom) return false;
    if (filterStatus !== "all" && a.status !== filterStatus) return false;
    return true;
  });

  if (loading || !teacherId) {
    return (
      <div className="min-h-screen bg-[#F8F6F1] flex items-center justify-center">
        <div className="flex flex-col items-center gap-3">
          <div className="h-12 w-12 rounded-full border-2 border-[#D4AF37] border-t-transparent animate-spin" />
          <p className="text-[#6E6E73] text-sm font-medium">Loading assignments…</p>
        </div>
      </div>
    );
  }

  return (
    <div className="min-h-screen bg-[#F8F6F1] pb-16">
      <div className="max-w-5xl mx-auto px-4 sm:px-6 py-8 sm:py-10 space-y-8">
        <header className="flex flex-col sm:flex-row sm:items-end sm:justify-between gap-4">
          <div>
            <Link
              href="/teacher"
              className="text-sm font-medium text-[#581845] no-underline hover:underline"
            >
              ← Back to dashboard
            </Link>
            <h1 className="text-2xl sm:text-3xl font-semibold text-[#0A0A0B] mt-2 font-poppins">
              Assignments
            </h1>
            <p className="text-[#6E6E73] text-sm mt-1">
              Assign lessons to students and track progress across all your classrooms.
            </p>
          </div>
          <Link
            href="/teacher/lessons"
            className="inline-flex items-center justify-center rounded-full bg-[#D4AF37] text-[#0A0A0B] px-5 py-2.5 text-sm font-semibold no-underline hover:opacity-95 transition-opacity self-start sm:self-auto"
          >
            + Upload lesson
          </Link>
        </header>

        {error && (
          <div className="rounded-xl border border-red-200 bg-red-50 px-4 py-3 text-sm text-red-800">
            {error}
          </div>
        )}

        {/* Create assignment */}
        <section className="rounded-2xl border border-[#E8E4DC] bg-[#FEFEFE] p-6 sm:p-8 shadow-sm">
          <h2 className="text-lg font-semibold text-[#0A0A0B] mb-1">Assign a lesson</h2>
          <p className="text-sm text-[#6E6E73] mb-5">
            Choose a classroom, student, lesson, and optional due date.
          </p>

          {feedbackBanner && (
            <div
              className={`mb-4 rounded-xl px-4 py-3 text-sm border ${
                feedbackBanner.type === "success"
                  ? "bg-emerald-50 border-emerald-200 text-emerald-800"
                  : "bg-red-50 border-red-200 text-red-700"
              }`}
            >
              {feedbackBanner.text}
            </div>
          )}

          {lessons.length === 0 || classrooms.length === 0 ? (
            <div className="rounded-xl border border-dashed border-[#D4AF37]/40 bg-[#FFFDF8] px-4 py-5 text-sm text-[#6E6E73]">
              {classrooms.length === 0
                ? "Create a classroom on your Teacher Dashboard before assigning lessons."
                : "Upload at least one lesson first on the Teacher Lessons page before assigning it."}
            </div>
          ) : (
            <form onSubmit={handleCreateAssignment} className="grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
              <div>
                <label className="block text-xs font-semibold uppercase tracking-wide text-[#6E6E73] mb-1.5">
                  Classroom
                </label>
                <select
                  value={selectedClassroomId}
                  onChange={(e) => setSelectedClassroomId(e.target.value)}
                  className="w-full px-3 py-2.5 rounded-xl border border-[#E8E4DC] bg-[#FAFAF8] text-sm text-[#151517]"
                >
                  {classrooms.map((c) => (
                    <option key={c.id} value={c.id}>
                      {c.name}
                    </option>
                  ))}
                </select>
              </div>

              <div>
                <label className="block text-xs font-semibold uppercase tracking-wide text-[#6E6E73] mb-1.5">
                  Student
                </label>
                <select
                  value={selectedStudentId}
                  onChange={(e) => setSelectedStudentId(e.target.value)}
                  className="w-full px-3 py-2.5 rounded-xl border border-[#E8E4DC] bg-[#FAFAF8] text-sm text-[#151517]"
                >
                  <option value="">Select student…</option>
                  {studentsInSelectedClassroom.length > 1 && (
                    <option value="all">
                      All students ({studentsInSelectedClassroom.length})
                    </option>
                  )}
                  {studentsInSelectedClassroom.map((s) => (
                    <option key={s.studentId} value={s.studentId}>
                      {s.name}
                    </option>
                  ))}
                </select>
              </div>

              <div>
                <label className="block text-xs font-semibold uppercase tracking-wide text-[#6E6E73] mb-1.5">
                  Lesson
                </label>
                <select
                  value={selectedLessonId}
                  onChange={(e) => setSelectedLessonId(e.target.value)}
                  className="w-full px-3 py-2.5 rounded-xl border border-[#E8E4DC] bg-[#FAFAF8] text-sm text-[#151517]"
                >
                  {lessons.map((l) => (
                    <option key={l.id} value={l.id}>
                      {l.title}
                    </option>
                  ))}
                </select>
              </div>

              <div>
                <label className="block text-xs font-semibold uppercase tracking-wide text-[#6E6E73] mb-1.5">
                  Due date (optional)
                </label>
                <input
                  type="date"
                  value={dueDate}
                  onChange={(e) => setDueDate(e.target.value)}
                  className="w-full px-3 py-2.5 rounded-xl border border-[#E8E4DC] bg-[#FAFAF8] text-sm text-[#151517]"
                />
              </div>

              <div className="sm:col-span-2 lg:col-span-4">
                <button
                  type="submit"
                  disabled={creating || studentsInSelectedClassroom.length === 0}
                  className="rounded-full bg-[#581845] text-white px-6 py-2.5 text-sm font-semibold hover:bg-[#4F163E] disabled:opacity-60 transition-colors"
                >
                  {creating ? "Assigning…" : "Assign lesson"}
                </button>
              </div>
            </form>
          )}
        </section>

        {/* Filter & list */}
        <section className="rounded-2xl border border-[#E8E4DC] bg-[#FEFEFE] p-6 sm:p-8 shadow-sm">
          <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 mb-5">
            <h2 className="text-lg font-semibold text-[#0A0A0B]">
              All assignments ({filteredAssignments.length})
            </h2>
            <div className="flex flex-wrap gap-2">
              <select
                aria-label="Filter by classroom"
                value={filterClassroom}
                onChange={(e) => setFilterClassroom(e.target.value)}
                className="px-3 py-2 rounded-xl border border-[#E8E4DC] bg-[#FAFAF8] text-xs font-medium text-[#151517]"
              >
                <option value="all">All classrooms</option>
                {classrooms.map((c) => (
                  <option key={c.id} value={c.id}>
                    {c.name}
                  </option>
                ))}
              </select>
              <select
                aria-label="Filter by status"
                value={filterStatus}
                onChange={(e) => setFilterStatus(e.target.value)}
                className="px-3 py-2 rounded-xl border border-[#E8E4DC] bg-[#FAFAF8] text-xs font-medium text-[#151517]"
              >
                <option value="all">All statuses</option>
                <option value="assigned">Assigned</option>
                <option value="in_progress">In progress</option>
                <option value="submitted">Submitted</option>
                <option value="completed">Completed</option>
              </select>
            </div>
          </div>

          {filteredAssignments.length === 0 ? (
            <div className="rounded-xl border border-dashed border-[#D4AF37]/40 bg-[#FFFDF8] px-4 py-6 text-center">
              <p className="text-sm text-[#6E6E73]">No matching assignments found.</p>
            </div>
          ) : (
            <ul className="space-y-3 list-none pl-0 m-0">
              {filteredAssignments.map((a) => (
                <li
                  key={a.id}
                  className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 rounded-xl border border-[#ECECEC] bg-[#FAFAF8] p-4"
                >
                  <div className="min-w-0">
                    <p className="font-semibold text-[#151517] truncate">{a.lessonTitle}</p>
                    <p className="text-xs text-[#6E6E73] mt-0.5 truncate">
                      {a.studentName} · {a.classroomName}
                    </p>
                  </div>
                  <div className="flex flex-wrap items-center gap-2 shrink-0">
                    <span
                      className={`text-[11px] font-semibold px-2.5 py-0.5 rounded-full ${
                        STATUS_BADGE[a.status] ?? "bg-[#ECECEC] text-[#555]"
                      }`}
                    >
                      {a.status.replace("_", " ")}
                    </span>
                    <span className="text-xs text-[#6E6E73]">
                      {a.dueDate
                        ? `Due ${new Date(a.dueDate).toLocaleDateString(undefined, {
                            month: "short",
                            day: "numeric",
                          })}`
                        : "No due date"}
                    </span>
                    {a.submissionId && (
                      <Link
                        href={`/teacher/submissions/${a.submissionId}`}
                        className="text-xs font-semibold text-[#581845] no-underline hover:underline ml-1"
                      >
                        Review submission →
                      </Link>
                    )}
                    {a.status !== "completed" && (
                      <button
                        type="button"
                        onClick={() => handleMarkCompleted(a.id)}
                        className="text-xs font-medium text-emerald-700 hover:underline ml-1"
                      >
                        Mark complete
                      </button>
                    )}
                  </div>
                </li>
              ))}
            </ul>
          )}
        </section>
      </div>
    </div>
  );
}
