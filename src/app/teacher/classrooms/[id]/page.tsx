"use client";

import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { useParams } from "next/navigation";
import Link from "next/link";
import { createBrowserClient } from "@supabase/ssr";
import { useClassroomDashboardData } from "@/hooks/useClassroomDashboard";
import { useClassroomMaterials } from "@/hooks/useClassroomMaterial";

const statusStyles: Record<string, string> = {
  active: "bg-emerald-100 text-emerald-900",
  pending: "bg-amber-100 text-amber-900",
};

const assignmentStatusStyles: Record<string, string> = {
  assigned: "bg-[#ECECEC] text-[#555]",
  in_progress: "bg-amber-100 text-amber-900",
  submitted: "bg-[#581845]/10 text-[#581845]",
  completed: "bg-emerald-100 text-emerald-900",
};

function formatFileSize(bytes: number | null): string {
  if (!bytes) return "";
  if (bytes < 1024 * 1024) return `${Math.round(bytes / 1024)} KB`;
  return `${(bytes / (1024 * 1024)).toFixed(1)} MB`;
}

function MaterialRow({
  material,
  onRename,
  onReplace,
  onDelete,
  onDownload,
  onValidationError,
}: {
  material: ReturnType<typeof useClassroomMaterials>["materials"][number];
  onRename: (id: string, newName: string) => Promise<void>;
  onReplace: (id: string, file: File) => Promise<void>;
  onDelete: (id: string) => Promise<void>;
  onDownload: (storagePath: string) => Promise<void>;
  onValidationError: (message: string) => void;
}) {
  const [editing, setEditing] = useState(false);
  const [nameInput, setNameInput] = useState(material.fileName);
  const replaceInputRef = useRef<HTMLInputElement>(null);

  const commitRename = async () => {
    const trimmed = nameInput.trim();
    if (!trimmed) {
      onValidationError("File name cannot be empty.");
      return;
    }
    await onRename(material.id, trimmed);
    setEditing(false);
  };

  return (
    <li className="flex items-center justify-between gap-3 rounded-lg border border-[#ECECEC] bg-[#FAFAF8] px-3 py-2.5">
      <div className="min-w-0 flex-1">
        {editing ? (
          <div className="flex items-center gap-2">
            <input
              autoFocus
              value={nameInput}
              onChange={(e) => setNameInput(e.target.value)}
              onKeyDown={async (e) => {
                if (e.key === "Enter") {
                  await commitRename();
                } else if (e.key === "Escape") {
                  setNameInput(material.fileName);
                  setEditing(false);
                }
              }}
              className="flex-1 px-2 py-1 rounded-md border border-[#E8E4DC] bg-white text-sm text-[#151517] focus:outline-none focus:ring-2 focus:ring-[#D4AF37]/40"
            />
            <button
              type="button"
              onClick={commitRename}
              className="text-xs font-semibold text-[#581845] hover:underline"
            >
              Save
            </button>
            <button
              type="button"
              onClick={() => {
                setNameInput(material.fileName);
                setEditing(false);
              }}
              className="text-xs text-[#6E6E73] hover:underline"
            >
              Cancel
            </button>
          </div>
        ) : (
          <>
            <p className="text-sm font-medium text-[#151517] truncate">{material.fileName}</p>
            <p className="text-xs text-[#6E6E73]">{formatFileSize(material.fileSize)}</p>
          </>
        )}
      </div>

      {!editing && (
        <div className="flex items-center gap-2 shrink-0">
          <button
            type="button"
            onClick={() => onDownload(material.storagePath)}
            className="text-xs font-medium text-[#581845] hover:underline"
          >
            Download
          </button>
          <button
            type="button"
            onClick={() => {
              setNameInput(material.fileName);
              setEditing(true);
            }}
            className="text-xs font-medium text-[#6E6E73] hover:underline"
          >
            Rename
          </button>
          <button
            type="button"
            onClick={() => replaceInputRef.current?.click()}
            className="text-xs font-medium text-[#6E6E73] hover:underline"
          >
            Replace
          </button>
          <input
            ref={replaceInputRef}
            type="file"
            accept=".pdf,.doc,.docx,.ppt,.pptx"
            className="hidden"
            onChange={async (e) => {
              const file = e.target.files?.[0];
              if (file) await onReplace(material.id, file);
              e.target.value = "";
            }}
          />
          <button
            type="button"
            onClick={() => onDelete(material.id)}
            className="text-xs font-medium text-red-600 hover:underline"
          >
            Delete
          </button>
        </div>
      )}
    </li>
  );
}

type TeacherLessonOption = {
  id: string;
  title: string;
};

type ClassroomAssignmentSummary = {
  id: string;
  lessonTitle: string;
  studentName: string;
  dueDate: string | null;
  status: string;
};

export default function ClassroomDashboardPage() {
  const params = useParams<{ id: string }>();
  const classroomId = params.id;
  const { loading, error, classroomName, classCode, students, inviteStudent } =
    useClassroomDashboardData(classroomId);

  const {
    materials,
    uploadMaterial,
    renameMaterial,
    replaceMaterial,
    deleteMaterial,
    getDownloadUrl,
  } = useClassroomMaterials(classroomId);

  const supabase = useMemo(
    () =>
      createBrowserClient(
        process.env.NEXT_PUBLIC_SUPABASE_URL!,
        process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY!
      ),
    []
  );

  const [email, setEmail] = useState("");
  const [inviteSubmitting, setInviteSubmitting] = useState(false);
  const [inviteMessage, setInviteMessage] = useState<{
    type: "success" | "error";
    text: string;
  } | null>(null);

  const [uploading, setUploading] = useState(false);
  const [uploadMessage, setUploadMessage] = useState<{
    type: "success" | "error";
    text: string;
  } | null>(null);
  const uploadInputRef = useRef<HTMLInputElement>(null);
  const [copiedCode, setCopiedCode] = useState(false);

  // Assign Lesson modal & classroom assignments
  const [assignModalOpen, setAssignModalOpen] = useState(false);
  const [lessons, setLessons] = useState<TeacherLessonOption[]>([]);
  const [classroomAssignments, setClassroomAssignments] = useState<ClassroomAssignmentSummary[]>([]);
  const [selectedLessonId, setSelectedLessonId] = useState("");
  const [selectedStudentId, setSelectedStudentId] = useState("");
  const [dueDate, setDueDate] = useState("");
  const [assigning, setAssigning] = useState(false);
  const [assignMessage, setAssignMessage] = useState<{
    type: "success" | "error";
    text: string;
  } | null>(null);

  const loadClassroomAssignmentsAndLessons = useCallback(async () => {
    if (!classroomId) return;
    const { data: authData } = await supabase.auth.getUser();
    const uid = authData.user?.id;
    if (!uid) return;

    const [lessonRes, assignRes] = await Promise.all([
      supabase
        .from("teacher_lessons")
        .select("id, title")
        .eq("teacher_id", uid)
        .order("created_at", { ascending: false }),
      supabase
        .from("assignments")
        .select("id, lesson_id, student_id, due_date, status")
        .eq("classroom_id", classroomId)
        .eq("teacher_id", uid)
        .order("due_date", { ascending: true }),
    ]);

    const lessonOpts = (lessonRes.data ?? []).map((l) => ({
      id: l.id,
      title: l.title ?? "Untitled lesson",
    }));
    setLessons(lessonOpts);
    if (lessonOpts.length > 0) {
      setSelectedLessonId((prev) => prev || lessonOpts[0].id);
    }

    const lessonMap = Object.fromEntries(lessonOpts.map((l) => [l.id, l.title]));
    const studentMap = Object.fromEntries(students.map((s) => [s.studentId, s.name]));

    setClassroomAssignments(
      (assignRes.data ?? []).map((a) => ({
        id: a.id,
        lessonTitle: lessonMap[a.lesson_id] ?? "Untitled lesson",
        studentName: studentMap[a.student_id] ?? "Student",
        dueDate: a.due_date,
        status: a.status ?? "assigned",
      }))
    );
  }, [supabase, classroomId, students]);

  useEffect(() => {
    if (!loading) {
      void loadClassroomAssignmentsAndLessons();
    }
  }, [loading, loadClassroomAssignmentsAndLessons]);

  const handleInvite = async () => {
    if (!email.trim()) return;
    setInviteSubmitting(true);
    setInviteMessage(null);
    const result = await inviteStudent(email);
    setInviteMessage({ type: result.success ? "success" : "error", text: result.message });
    if (result.success) setEmail("");
    setInviteSubmitting(false);
  };

  const handleUpload = async (file: File) => {
    setUploading(true);
    setUploadMessage(null);
    const result = await uploadMaterial(file);
    setUploadMessage({ type: result.success ? "success" : "error", text: result.message });
    setUploading(false);
  };

  const handleDownload = async (storagePath: string) => {
    const url = await getDownloadUrl(storagePath);
    if (url) window.open(url, "_blank");
    else setUploadMessage({ type: "error", text: "Couldn't generate download link." });
  };

  const handleAssignLesson = async (e: React.FormEvent) => {
    e.preventDefault();
    setAssignMessage(null);

    if (!selectedLessonId) {
      setAssignMessage({ type: "error", text: "Please select a lesson." });
      return;
    }

    const targets =
      selectedStudentId === "all"
        ? students.map((s) => s.studentId)
        : selectedStudentId
          ? [selectedStudentId]
          : [];

    if (targets.length === 0) {
      setAssignMessage({ type: "error", text: "Please choose a student." });
      return;
    }

    setAssigning(true);
    try {
      const { data: authData, error: authErr } = await supabase.auth.getUser();
      if (authErr || !authData.user) throw new Error("Not signed in");

      const payload = targets.map((studentId) => ({
        teacher_id: authData.user!.id,
        classroom_id: classroomId,
        student_id: studentId,
        lesson_id: selectedLessonId,
        due_date: dueDate || null,
        status: "assigned",
      }));

      const { error: insertErr } = await supabase.from("assignments").insert(payload);
      if (insertErr) throw insertErr;

      setDueDate("");
      setAssignModalOpen(false);
      setAssignMessage(null);
      await loadClassroomAssignmentsAndLessons();
    } catch (err) {
      const eObj = err as { message?: string } | null;
      setAssignMessage({
        type: "error",
        text: eObj?.message || (err instanceof Error ? err.message : "Failed to assign lesson."),
      });
    } finally {
      setAssigning(false);
    }
  };

  if (loading) {
    return (
      <div className="min-h-screen bg-[#F8F6F1] flex items-center justify-center">
        <div className="flex flex-col items-center gap-3">
          <div className="h-12 w-12 rounded-full border-2 border-[#D4AF37] border-t-transparent animate-spin" />
          <p className="text-[#6E6E73] text-sm font-medium">Loading classroom…</p>
        </div>
      </div>
    );
  }

  return (
    <div className="min-h-screen bg-[#F8F6F1] pb-16">
      <div className="max-w-4xl mx-auto px-4 sm:px-6 py-8 sm:py-10 space-y-8">
        <div className="flex flex-col sm:flex-row sm:items-end justify-between gap-4">
          <div>
            <Link
              href="/teacher"
              className="text-sm font-medium text-[#581845] no-underline hover:underline"
            >
              ← Back to dashboard
            </Link>
            <h1 className="text-2xl sm:text-3xl font-semibold text-[#0A0A0B] mt-2 font-poppins">
              {classroomName}
            </h1>
          </div>
          <button
            type="button"
            onClick={() => {
              setAssignMessage(null);
              if (students.length === 1) setSelectedStudentId(students[0].studentId);
              setAssignModalOpen(true);
            }}
            className="self-start sm:self-auto px-5 py-2.5 rounded-full text-sm font-semibold bg-[#581845] text-white hover:bg-[#4F163E] transition-colors"
          >
            Assign lesson
          </button>
        </div>

        {error && (
          <div className="rounded-xl border border-red-200 bg-red-50 px-4 py-3 text-sm text-red-800">
            {error}
          </div>
        )}

        {/* Class code */}
        <section className="rounded-2xl border border-[#D4AF37]/40 bg-gradient-to-br from-[#FFFDF5] to-[#F8F6F1] p-6 shadow-sm flex flex-col sm:flex-row sm:items-center justify-between gap-4">
          <div>
            <h3 className="text-sm font-semibold uppercase tracking-wide text-[#6E6E73]">
              Class code
            </h3>
            <p className="text-3xl font-bold text-[#581845] tracking-widest mt-1 font-mono">
              {classCode}
            </p>
            <p className="text-sm text-[#6E6E73] mt-1">
              Students can join instantly by entering this code — no invite needed.
            </p>
          </div>
          <button
            type="button"
            onClick={async () => {
              try {
                await navigator.clipboard?.writeText(classCode);
                setCopiedCode(true);
                window.setTimeout(() => setCopiedCode(false), 1800);
              } catch {
                /* ignore clipboard permission issues */
              }
            }}
            className="self-start sm:self-center px-5 py-2.5 rounded-full text-sm font-semibold bg-[#D4AF37] text-[#0A0A0B] hover:opacity-95 transition-opacity whitespace-nowrap"
          >
            {copiedCode ? "Copied!" : "Copy code"}
          </button>
        </section>

        {/* Classroom assignments */}
        <section className="rounded-2xl border border-[#E8E4DC] bg-[#FEFEFE] p-6 shadow-sm">
          <div className="flex items-start justify-between gap-3 mb-4">
            <div>
              <h3 className="text-lg font-semibold text-[#0A0A0B]">Classroom assignments</h3>
              <p className="text-sm text-[#6E6E73] mt-1">
                Lessons assigned to students in this classroom.
              </p>
            </div>
            <button
              type="button"
              onClick={() => {
                setAssignMessage(null);
                if (students.length === 1) setSelectedStudentId(students[0].studentId);
                setAssignModalOpen(true);
              }}
              className="shrink-0 text-sm font-medium text-[#581845] hover:underline"
            >
              + Assign lesson
            </button>
          </div>

          {classroomAssignments.length === 0 ? (
            <div className="rounded-xl border border-dashed border-[#D4AF37]/40 bg-[#FFFDF8] px-4 py-5 text-center">
              <p className="text-sm text-[#6E6E73]">
                No assignments in this classroom yet. Click &ldquo;Assign lesson&rdquo; above.
              </p>
            </div>
          ) : (
            <ul className="space-y-2 list-none pl-0 m-0">
              {classroomAssignments.map((a) => (
                <li
                  key={a.id}
                  className="flex items-center justify-between gap-3 rounded-lg border border-[#ECECEC] bg-[#FAFAF8] px-3 py-2.5"
                >
                  <div className="min-w-0">
                    <p className="text-sm font-medium text-[#151517] truncate">{a.lessonTitle}</p>
                    <p className="text-xs text-[#6E6E73] truncate">{a.studentName}</p>
                  </div>
                  <div className="flex items-center gap-2 shrink-0">
                    <span
                      className={`text-[11px] font-semibold px-2 py-0.5 rounded-full ${
                        assignmentStatusStyles[a.status] ?? "bg-[#ECECEC] text-[#555]"
                      }`}
                    >
                      {a.status.replace("_", " ")}
                    </span>
                    <span className="text-xs text-[#6E6E73]">
                      {a.dueDate
                        ? new Date(a.dueDate).toLocaleDateString(undefined, {
                            month: "short",
                            day: "numeric",
                          })
                        : "No due date"}
                    </span>
                  </div>
                </li>
              ))}
            </ul>
          )}
        </section>

        {/* Notes & syllabus */}
        <section className="rounded-2xl border border-[#E8E4DC] bg-[#FEFEFE] p-6 shadow-sm">
          <div className="flex items-start justify-between gap-3 mb-4">
            <div>
              <h3 className="text-lg font-semibold text-[#0A0A0B]">Notes & syllabus</h3>
              <p className="text-sm text-[#6E6E73] mt-1">
                PDFs, Word docs, or slides for this classroom. Students can view and download, not edit.
              </p>
            </div>
            <button
              type="button"
              onClick={() => uploadInputRef.current?.click()}
              disabled={uploading}
              className="shrink-0 px-4 py-2 rounded-full text-sm font-semibold bg-[#D4AF37] text-[#0A0A0B] hover:opacity-95 disabled:opacity-60 transition-opacity whitespace-nowrap"
            >
              {uploading ? "Uploading…" : "Upload file"}
            </button>
            <input
              ref={uploadInputRef}
              type="file"
              accept=".pdf,.doc,.docx,.ppt,.pptx"
              className="hidden"
              onChange={async (e) => {
                const file = e.target.files?.[0];
                if (file) await handleUpload(file);
                e.target.value = "";
              }}
            />
          </div>

          {uploadMessage && (
            <p
              className={`text-sm mb-3 ${
                uploadMessage.type === "success" ? "text-emerald-700" : "text-red-600"
              }`}
            >
              {uploadMessage.text}
            </p>
          )}

          {materials.length === 0 ? (
            <div className="rounded-xl border border-dashed border-[#D4AF37]/40 bg-[#FFFDF8] px-4 py-5 text-center">
              <p className="text-sm text-[#6E6E73]">
                No files yet. Upload a syllabus or notes to share with students.
              </p>
            </div>
          ) : (
            <ul className="space-y-2 list-none pl-0 m-0">
              {materials.map((m) => (
                <MaterialRow
                  key={m.id}
                  material={m}
                  onValidationError={(msg) => setUploadMessage({ type: "error", text: msg })}
                  onRename={async (id, newName) => {
                    const res = await renameMaterial(id, newName);
                    setUploadMessage({
                      type: res.success ? "success" : "error",
                      text: res.message,
                    });
                  }}
                  onReplace={async (id, file) => {
                    const res = await replaceMaterial(id, file);
                    setUploadMessage({
                      type: res.success ? "success" : "error",
                      text: res.message,
                    });
                  }}
                  onDelete={async (id) => {
                    const res = await deleteMaterial(id);
                    setUploadMessage({
                      type: res.success ? "success" : "error",
                      text: res.message,
                    });
                  }}
                  onDownload={handleDownload}
                />
              ))}
            </ul>
          )}
        </section>

        {/* Invite student */}
        <section className="rounded-2xl border border-[#E8E4DC] bg-[#FEFEFE] p-6 shadow-sm">
          <h3 className="text-lg font-semibold text-[#0A0A0B] mb-1">Invite a student</h3>
          <p className="text-sm text-[#6E6E73] mb-4">
            Enter the email they signed up with. They&apos;ll show as pending until they accept.
          </p>
          <div className="flex flex-col sm:flex-row gap-2">
            <input
              type="email"
              value={email}
              onChange={(e) => setEmail(e.target.value)}
              placeholder="student@email.com"
              className="flex-1 px-4 py-2.5 rounded-xl border border-[#E8E4DC] bg-[#FAFAF8] text-sm text-[#151517] placeholder-[#AEAEB2] focus:outline-none focus:ring-2 focus:ring-[#D4AF37]/40 focus:border-[#D4AF37]"
              onKeyDown={(e) => {
                if (e.key === "Enter") handleInvite();
              }}
            />
            <button
              type="button"
              onClick={handleInvite}
              disabled={inviteSubmitting}
              className="px-5 py-2.5 rounded-full text-sm font-semibold bg-[#D4AF37] text-[#0A0A0B] hover:opacity-95 disabled:opacity-60 transition-opacity whitespace-nowrap"
            >
              {inviteSubmitting ? "Sending…" : "Send invite"}
            </button>
          </div>
          {inviteMessage && (
            <p
              className={`text-sm mt-2 ${
                inviteMessage.type === "success" ? "text-emerald-700" : "text-red-600"
              }`}
            >
              {inviteMessage.text}
            </p>
          )}
        </section>

        {/* Students */}
        <section className="rounded-2xl border border-[#E8E4DC] bg-[#FEFEFE] p-6 sm:p-8 shadow-sm">
          <h3 className="text-lg font-semibold text-[#0A0A0B] mb-4">Students in this classroom</h3>
          {students.length === 0 ? (
            <div className="rounded-xl border border-dashed border-[#D4AF37]/40 bg-[#FFFDF8] px-4 py-5 text-center">
              <p className="text-sm text-[#6E6E73]">No students yet. Invite your first one above.</p>
            </div>
          ) : (
            <ul className="space-y-2 list-none pl-0 m-0">
              {students.map((s) => (
                <li
                  key={s.id}
                  className="flex items-center justify-between gap-3 rounded-lg px-3 py-2.5 border border-transparent hover:border-[#E8E4DC] hover:bg-[#F5F3EE] transition-colors"
                >
                  <div className="min-w-0">
                    <p className="text-sm font-medium text-[#151517] truncate">{s.name}</p>
                    <p className="text-xs text-[#6E6E73] truncate">{s.email}</p>
                  </div>
                  <span
                    className={`shrink-0 text-[11px] font-semibold px-2 py-0.5 rounded-full ${statusStyles[s.status]}`}
                  >
                    {s.status === "active" ? "Active" : "Pending"}
                  </span>
                </li>
              ))}
            </ul>
          )}
        </section>
      </div>

      {/* Assign Lesson Modal */}
      {assignModalOpen && (
        <div
          className="fixed inset-0 z-50 flex items-center justify-center bg-black/40 px-4"
          onClick={() => setAssignModalOpen(false)}
        >
          <div
            className="w-full max-w-md rounded-2xl bg-[#FEFEFE] p-6 shadow-xl"
            onClick={(e) => e.stopPropagation()}
          >
            <h2 className="text-lg font-semibold text-[#0A0A0B] mb-1">Assign lesson</h2>
            <p className="text-sm text-[#6E6E73] mb-4">
              Select a lesson and student in {classroomName}.
            </p>

            {lessons.length === 0 ? (
              <div className="space-y-4">
                <p className="text-sm text-[#6E6E73]">
                  You haven&apos;t uploaded any lessons yet. Create a lesson first, then return
                  here to assign it.
                </p>
                <div className="flex justify-end gap-2">
                  <button
                    type="button"
                    onClick={() => setAssignModalOpen(false)}
                    className="px-4 py-2 rounded-full text-sm font-medium text-[#6E6E73] hover:bg-[#F5F3EE]"
                  >
                    Close
                  </button>
                  <Link
                    href="/teacher/lessons"
                    className="px-5 py-2 rounded-full text-sm font-semibold bg-[#D4AF37] text-[#0A0A0B] no-underline hover:opacity-95"
                  >
                    Go to lessons →
                  </Link>
                </div>
              </div>
            ) : (
              <form onSubmit={handleAssignLesson} className="space-y-4">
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
                    Student
                  </label>
                  <select
                    value={selectedStudentId}
                    onChange={(e) => setSelectedStudentId(e.target.value)}
                    className="w-full px-3 py-2.5 rounded-xl border border-[#E8E4DC] bg-[#FAFAF8] text-sm text-[#151517]"
                  >
                    <option value="">Select student…</option>
                    {students.length > 1 && (
                      <option value="all">All students ({students.length})</option>
                    )}
                    {students.map((s) => (
                      <option key={s.studentId} value={s.studentId}>
                        {s.name}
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

                {assignMessage && (
                  <p
                    className={`text-sm ${
                      assignMessage.type === "success" ? "text-emerald-700" : "text-red-600"
                    }`}
                  >
                    {assignMessage.text}
                  </p>
                )}

                <div className="flex justify-end gap-2 pt-2">
                  <button
                    type="button"
                    onClick={() => setAssignModalOpen(false)}
                    className="px-4 py-2 rounded-full text-sm font-medium text-[#6E6E73] hover:bg-[#F5F3EE]"
                  >
                    Cancel
                  </button>
                  <button
                    type="submit"
                    disabled={assigning || students.length === 0}
                    className="px-5 py-2 rounded-full text-sm font-semibold bg-[#581845] text-white hover:bg-[#4F163E] disabled:opacity-60"
                  >
                    {assigning ? "Assigning…" : "Assign"}
                  </button>
                </div>
              </form>
            )}
          </div>
        </div>
      )}
    </div>
  );
}
