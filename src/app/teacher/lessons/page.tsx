"use client";

import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import Link from "next/link";
import { usePathname, useRouter } from "next/navigation";
import { createBrowserClient } from "@supabase/ssr";

type TeacherLesson = {
  id: string;
  title: string;
  description: string | null;
  pdf_url: string | null;
  created_at: string;
};

const MATERIALS_BUCKET = "classroom-materials";

function getErrorMessage(err: unknown, fallback: string): string {
  const supabaseErr = err as { message?: string } | null;
  if (supabaseErr?.message) return supabaseErr.message;
  if (err instanceof Error && err.message) return err.message;
  return fallback;
}

export default function TeacherLessonsPage() {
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
  const [lessons, setLessons] = useState<TeacherLesson[]>([]);
  const [error, setError] = useState<string | null>(null);
  const [statusMessage, setStatusMessage] = useState<{
    type: "success" | "error";
    text: string;
  } | null>(null);

  const [title, setTitle] = useState("");
  const [description, setDescription] = useState("");
  const [pdfUrl, setPdfUrl] = useState("");
  const [selectedFile, setSelectedFile] = useState<File | null>(null);
  const [saving, setSaving] = useState(false);
  const [deletingId, setDeletingId] = useState<string | null>(null);
  const fileInputRef = useRef<HTMLInputElement>(null);

  const loadLessons = useCallback(
    async (uid: string) => {
      const { data, error: fetchError } = await supabase
        .from("teacher_lessons")
        .select("id, title, description, pdf_url, created_at")
        .eq("teacher_id", uid)
        .order("created_at", { ascending: false });
      if (fetchError) throw fetchError;
      setLessons((data ?? []) as TeacherLesson[]);
    },
    [supabase]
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
          router.replace(`/login?redirect=${encodeURIComponent(pathname || "/teacher/lessons")}`);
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
        await loadLessons(authUser.id);
      } catch (err) {
        if (active) setError(getErrorMessage(err, "Failed to load lessons."));
      } finally {
        if (active && !redirecting) setLoading(false);
      }
    }

    void init();
    return () => {
      active = false;
    };
  }, [supabase, router, pathname, loadLessons]);

  const handleCreateLesson = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!teacherId) return;
    const cleanTitle = title.trim();
    if (!cleanTitle) {
      setStatusMessage({ type: "error", text: "Please enter a lesson title." });
      return;
    }

    setSaving(true);
    setStatusMessage(null);
    try {
      let resolvedPdfUrl = pdfUrl.trim() || null;

      if (selectedFile) {
        const storagePath = `lessons/${teacherId}/${crypto.randomUUID()}-${selectedFile.name}`;
        const { error: uploadError } = await supabase.storage
          .from(MATERIALS_BUCKET)
          .upload(storagePath, selectedFile);
        if (uploadError) throw uploadError;

        const { data: signedData, error: signedError } = await supabase.storage
          .from(MATERIALS_BUCKET)
          .createSignedUrl(storagePath, 60 * 60 * 24 * 365);

        if (signedError || !signedData?.signedUrl) {
          const { data: pubData } = supabase.storage
            .from(MATERIALS_BUCKET)
            .getPublicUrl(storagePath);
          resolvedPdfUrl = pubData?.publicUrl ?? resolvedPdfUrl;
        } else {
          resolvedPdfUrl = signedData.signedUrl;
        }
      }

      const { error: insertError } = await supabase.from("teacher_lessons").insert({
        teacher_id: teacherId,
        title: cleanTitle,
        description: description.trim() || null,
        pdf_url: resolvedPdfUrl,
      });
      if (insertError) throw insertError;

      setTitle("");
      setDescription("");
      setPdfUrl("");
      setSelectedFile(null);
      if (fileInputRef.current) fileInputRef.current.value = "";
      setStatusMessage({ type: "success", text: "Lesson uploaded and ready to assign." });
      await loadLessons(teacherId);
    } catch (err) {
      setStatusMessage({
        type: "error",
        text: getErrorMessage(err, "Could not create lesson."),
      });
    } finally {
      setSaving(false);
    }
  };

  const handleDeleteLesson = async (lessonId: string) => {
    if (!teacherId) return;
    setDeletingId(lessonId);
    setStatusMessage(null);
    try {
      const { error: deleteError } = await supabase
        .from("teacher_lessons")
        .delete()
        .eq("id", lessonId)
        .eq("teacher_id", teacherId);
      if (deleteError) throw deleteError;
      setLessons((prev) => prev.filter((l) => l.id !== lessonId));
      setStatusMessage({ type: "success", text: "Lesson deleted." });
    } catch (err) {
      setStatusMessage({
        type: "error",
        text: getErrorMessage(err, "Could not delete lesson."),
      });
    } finally {
      setDeletingId(null);
    }
  };

  if (loading || !teacherId) {
    return (
      <div className="min-h-screen bg-[#F8F6F1] flex items-center justify-center">
        <div className="flex flex-col items-center gap-3">
          <div className="h-12 w-12 rounded-full border-2 border-[#D4AF37] border-t-transparent animate-spin" />
          <p className="text-[#6E6E73] text-sm font-medium">Loading lessons…</p>
        </div>
      </div>
    );
  }

  return (
    <div className="min-h-screen bg-[#F8F6F1] pb-16">
      <div className="max-w-4xl mx-auto px-4 sm:px-6 py-8 sm:py-10 space-y-8">
        <header className="flex flex-col sm:flex-row sm:items-end sm:justify-between gap-4">
          <div>
            <Link
              href="/teacher"
              className="text-sm font-medium text-[#581845] no-underline hover:underline"
            >
              ← Back to dashboard
            </Link>
            <h1 className="text-2xl sm:text-3xl font-semibold text-[#0A0A0B] mt-2 font-poppins">
              Teacher lessons
            </h1>
            <p className="text-[#6E6E73] text-sm mt-1">
              Create and manage lessons with sheet music and notes to assign to your classrooms.
            </p>
          </div>
          <Link
            href="/teacher/assignments"
            className="inline-flex items-center justify-center rounded-full border border-[#0A0A0B]/15 bg-white text-[#151517] px-5 py-2.5 text-sm font-medium no-underline hover:bg-[#f5f3ee] transition-colors self-start sm:self-auto"
          >
            Manage assignments →
          </Link>
        </header>

        {error && (
          <div className="rounded-xl border border-red-200 bg-red-50 px-4 py-3 text-sm text-red-800">
            {error}
          </div>
        )}

        {/* Create / Upload Lesson */}
        <section className="rounded-2xl border border-[#E8E4DC] bg-[#FEFEFE] p-6 sm:p-8 shadow-sm">
          <h2 className="text-lg font-semibold text-[#0A0A0B] mb-1">Upload a new lesson</h2>
          <p className="text-sm text-[#6E6E73] mb-5">
            Attach a PDF/score file or link and write practice guidance for students.
          </p>

          {statusMessage && (
            <div
              className={`mb-4 rounded-xl px-4 py-3 text-sm border ${
                statusMessage.type === "success"
                  ? "bg-emerald-50 border-emerald-200 text-emerald-800"
                  : "bg-red-50 border-red-200 text-red-700"
              }`}
            >
              {statusMessage.text}
            </div>
          )}

          <form onSubmit={handleCreateLesson} className="space-y-4">
            <div>
              <label
                htmlFor="lesson-title"
                className="block text-xs font-semibold uppercase tracking-wide text-[#6E6E73] mb-1.5"
              >
                Lesson title *
              </label>
              <input
                id="lesson-title"
                type="text"
                required
                value={title}
                onChange={(e) => setTitle(e.target.value)}
                placeholder="e.g. C Major Scale & Arpeggio — Week 3"
                className="w-full px-4 py-2.5 rounded-xl border border-[#E8E4DC] bg-[#FAFAF8] text-sm text-[#151517] placeholder-[#AEAEB2] focus:outline-none focus:ring-2 focus:ring-[#D4AF37]/40 focus:border-[#D4AF37]"
              />
            </div>

            <div>
              <label
                htmlFor="lesson-desc"
                className="block text-xs font-semibold uppercase tracking-wide text-[#6E6E73] mb-1.5"
              >
                Practice notes & instructions
              </label>
              <textarea
                id="lesson-desc"
                rows={3}
                value={description}
                onChange={(e) => setDescription(e.target.value)}
                placeholder="Focus on even eighth notes at ♩ = 72, hands separate before hands together."
                className="w-full px-4 py-2.5 rounded-xl border border-[#E8E4DC] bg-[#FAFAF8] text-sm text-[#151517] placeholder-[#AEAEB2] focus:outline-none focus:ring-2 focus:ring-[#D4AF37]/40 focus:border-[#D4AF37]"
              />
            </div>

            <div className="grid gap-4 sm:grid-cols-2">
              <div>
                <label
                  htmlFor="lesson-url"
                  className="block text-xs font-semibold uppercase tracking-wide text-[#6E6E73] mb-1.5"
                >
                  Sheet music / PDF URL (optional)
                </label>
                <input
                  id="lesson-url"
                  type="url"
                  value={pdfUrl}
                  onChange={(e) => setPdfUrl(e.target.value)}
                  placeholder="https://..."
                  className="w-full px-4 py-2.5 rounded-xl border border-[#E8E4DC] bg-[#FAFAF8] text-sm text-[#151517] placeholder-[#AEAEB2] focus:outline-none focus:ring-2 focus:ring-[#D4AF37]/40 focus:border-[#D4AF37]"
                />
              </div>

              <div>
                <label
                  htmlFor="lesson-file"
                  className="block text-xs font-semibold uppercase tracking-wide text-[#6E6E73] mb-1.5"
                >
                  Or upload a PDF / MusicXML file
                </label>
                <input
                  id="lesson-file"
                  ref={fileInputRef}
                  type="file"
                  accept=".pdf,.mxl,.musicxml,.xml,.doc,.docx"
                  onChange={(e) => setSelectedFile(e.target.files?.[0] ?? null)}
                  className="w-full text-sm text-[#6E6E73] file:mr-3 file:rounded-full file:border-0 file:bg-[#F5F3EE] file:px-4 file:py-2 file:text-xs file:font-semibold file:text-[#151517] hover:file:bg-[#EAE5DA]"
                />
              </div>
            </div>

            <div className="pt-1">
              <button
                type="submit"
                disabled={saving}
                className="rounded-full bg-[#D4AF37] text-[#0A0A0B] px-6 py-2.5 text-sm font-semibold hover:opacity-95 disabled:opacity-60 transition-opacity"
              >
                {saving ? "Saving lesson…" : "Save lesson"}
              </button>
            </div>
          </form>
        </section>

        {/* Lesson List */}
        <section className="rounded-2xl border border-[#E8E4DC] bg-[#FEFEFE] p-6 sm:p-8 shadow-sm">
          <div className="flex items-center justify-between mb-4">
            <h2 className="text-lg font-semibold text-[#0A0A0B]">
              Your lesson library ({lessons.length})
            </h2>
          </div>

          {lessons.length === 0 ? (
            <div className="rounded-xl border border-dashed border-[#D4AF37]/40 bg-[#FFFDF8] px-4 py-6 text-center">
              <p className="text-sm text-[#6E6E73]">
                No lessons uploaded yet. Add your first lesson above to assign it to students.
              </p>
            </div>
          ) : (
            <ul className="space-y-3 list-none pl-0 m-0">
              {lessons.map((lesson) => (
                <li
                  key={lesson.id}
                  className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 rounded-xl border border-[#ECECEC] bg-[#FAFAF8] p-4"
                >
                  <div className="min-w-0">
                    <p className="font-semibold text-[#151517] truncate">{lesson.title}</p>
                    {lesson.description && (
                      <p className="text-sm text-[#6E6E73] mt-1 line-clamp-2">
                        {lesson.description}
                      </p>
                    )}
                    <div className="flex flex-wrap items-center gap-3 mt-2 text-xs text-[#AEAEB2]">
                      <span>
                        Created{" "}
                        {new Date(lesson.created_at).toLocaleDateString(undefined, {
                          month: "short",
                          day: "numeric",
                          year: "numeric",
                        })}
                      </span>
                      {lesson.pdf_url && (
                        <a
                          href={lesson.pdf_url}
                          target="_blank"
                          rel="noreferrer"
                          className="font-medium text-[#581845] hover:underline"
                        >
                          View attached file →
                        </a>
                      )}
                    </div>
                  </div>
                  <div className="flex items-center gap-3 shrink-0">
                    <button
                      type="button"
                      disabled={deletingId === lesson.id}
                      onClick={() => handleDeleteLesson(lesson.id)}
                      className="text-xs font-semibold text-red-600 hover:underline disabled:opacity-50"
                    >
                      {deletingId === lesson.id ? "Deleting…" : "Delete"}
                    </button>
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
