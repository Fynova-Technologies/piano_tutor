"use client";

import { useEffect, useMemo, useState } from "react";
import Link from "next/link";
import { useParams, usePathname, useRouter } from "next/navigation";
import { createBrowserClient } from "@supabase/ssr";

type SubmissionDetail = {
  id: string;
  assignmentId: string;
  studentName: string;
  classroomName: string;
  classroomId: string;
  lessonTitle: string;
  lessonDescription: string | null;
  pdfUrl: string | null;
  notes: string | null;
  recordingUrl: string | null;
  submittedAt: string;
  assignmentStatus: string;
};

function getErrorMessage(err: unknown, fallback: string): string {
  const supabaseErr = err as { message?: string } | null;
  if (supabaseErr?.message) return supabaseErr.message;
  if (err instanceof Error && err.message) return err.message;
  return fallback;
}

function isSafeExternalUrl(url: string | null): url is string {
  if (!url) return false;
  try {
    const parsed = new URL(url);
    return parsed.protocol === "http:" || parsed.protocol === "https:";
  } catch {
    return false;
  }
}

export default function TeacherSubmissionDetailPage() {
  const params = useParams<{ id: string }>();
  const submissionId = params.id;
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
  const [detail, setDetail] = useState<SubmissionDetail | null>(null);

  const [hasExistingFeedback, setHasExistingFeedback] = useState(false);
  const [rating, setRating] = useState<number>(5);
  const [comments, setComments] = useState("");
  const [saving, setSaving] = useState(false);
  const [saveMessage, setSaveMessage] = useState<{
    type: "success" | "error";
    text: string;
  } | null>(null);

  useEffect(() => {
    if (!submissionId) return;
    let active = true;
    let redirecting = false;

    async function load() {
      setLoading(true);
      setError(null);
      try {
        const { data: authData, error: authError } = await supabase.auth.getUser();
        const authUser = authData.user;
        if (authError || !authUser) {
          redirecting = true;
          router.replace(
            `/login?redirect=${encodeURIComponent(
              pathname || `/teacher/submissions/${submissionId}`
            )}`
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

        const { data: submission, error: subErr } = await supabase
          .from("submissions")
          .select("id, assignment_id, student_id, notes, recording_url, submitted_at")
          .eq("id", submissionId)
          .single();
        if (subErr) throw subErr;

        const { data: assignment, error: assignErr } = await supabase
          .from("assignments")
          .select("id, teacher_id, classroom_id, student_id, lesson_id, status")
          .eq("id", submission.assignment_id)
          .single();
        if (assignErr) throw assignErr;

        if (assignment.teacher_id !== authUser.id) {
          redirecting = true;
          router.replace("/teacher");
          return;
        }

        const [classroomRes, studentRes, lessonRes, feedbackRes] = await Promise.all([
          supabase
            .from("classrooms")
            .select("name")
            .eq("id", assignment.classroom_id)
            .maybeSingle(),
          supabase
            .from("profiles")
            .select("full_name")
            .eq("id", submission.student_id || assignment.student_id)
            .maybeSingle(),
          supabase
            .from("teacher_lessons")
            .select("title, description, pdf_url")
            .eq("id", assignment.lesson_id)
            .maybeSingle(),
          supabase
            .from("feedback")
            .select("comments, rating")
            .eq("submission_id", submissionId)
            .maybeSingle(),
        ]);

        if (!active) return;

        setTeacherId(authUser.id);
        setDetail({
          id: submission.id,
          assignmentId: assignment.id,
          studentName: studentRes.data?.full_name ?? "Student",
          classroomName: classroomRes.data?.name ?? "Classroom",
          classroomId: assignment.classroom_id,
          lessonTitle: lessonRes.data?.title ?? "Assigned lesson",
          lessonDescription: lessonRes.data?.description ?? null,
          pdfUrl: lessonRes.data?.pdf_url ?? null,
          notes: submission.notes ?? null,
          recordingUrl: submission.recording_url ?? null,
          submittedAt: submission.submitted_at,
          assignmentStatus: assignment.status ?? "submitted",
        });

        if (feedbackRes.data) {
          setHasExistingFeedback(true);
          setComments(feedbackRes.data.comments ?? "");
          if (typeof feedbackRes.data.rating === "number") {
            setRating(feedbackRes.data.rating);
          }
        }
      } catch (err) {
        if (active) setError(getErrorMessage(err, "Could not load submission."));
      } finally {
        if (active && !redirecting) setLoading(false);
      }
    }

    void load();
    return () => {
      active = false;
    };
  }, [supabase, submissionId, router, pathname]);

  const handleSaveFeedback = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!detail || !teacherId) return;
    if (!comments.trim()) {
      setSaveMessage({ type: "error", text: "Please write feedback comments for the student." });
      return;
    }

    setSaving(true);
    setSaveMessage(null);
    try {
      if (hasExistingFeedback) {
        const { error: updateErr } = await supabase
          .from("feedback")
          .update({
            comments: comments.trim(),
            rating,
          })
          .eq("submission_id", detail.id);
        if (updateErr) throw updateErr;
      } else {
        const { error: insertErr } = await supabase.from("feedback").insert({
          submission_id: detail.id,
          teacher_id: teacherId,
          comments: comments.trim(),
          rating,
        });
        if (insertErr) throw insertErr;
        setHasExistingFeedback(true);
      }

      const { error: assignUpdateErr } = await supabase
        .from("assignments")
        .update({ status: "completed" })
        .eq("id", detail.assignmentId)
        .eq("teacher_id", teacherId);
      if (!assignUpdateErr) {
        setDetail((prev) => (prev ? { ...prev, assignmentStatus: "completed" } : prev));
      }

      setSaveMessage({ type: "success", text: "Feedback saved and shared with the student." });
    } catch (err) {
      setSaveMessage({
        type: "error",
        text: getErrorMessage(err, "Failed to save feedback."),
      });
    } finally {
      setSaving(false);
    }
  };

  if (loading) {
    return (
      <div className="min-h-screen bg-[#F8F6F1] flex items-center justify-center">
        <div className="flex flex-col items-center gap-3">
          <div className="h-12 w-12 rounded-full border-2 border-[#D4AF37] border-t-transparent animate-spin" />
          <p className="text-[#6E6E73] text-sm font-medium">Loading submission…</p>
        </div>
      </div>
    );
  }

  return (
    <div className="min-h-screen bg-[#F8F6F1] pb-16">
      <div className="max-w-3xl mx-auto px-4 sm:px-6 py-8 sm:py-10 space-y-6">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <Link
            href="/teacher"
            className="text-sm font-medium text-[#581845] no-underline hover:underline"
          >
            ← Back to dashboard
          </Link>
          {detail?.classroomId && (
            <Link
              href={`/teacher/classrooms/${detail.classroomId}`}
              className="text-sm font-medium text-[#6E6E73] no-underline hover:text-[#151517]"
            >
              Open classroom →
            </Link>
          )}
        </div>

        {error && (
          <div className="rounded-xl border border-red-200 bg-red-50 px-4 py-3 text-sm text-red-800">
            {error}
          </div>
        )}

        {detail && (
          <>
            <section className="rounded-2xl border border-[#E8E4DC] bg-[#FEFEFE] p-6 sm:p-8 shadow-sm">
              <div className="flex flex-wrap items-start justify-between gap-3">
                <div>
                  <p className="text-xs font-semibold uppercase tracking-wide text-[#6E6E73]">
                    {detail.classroomName}
                  </p>
                  <h1 className="text-2xl font-semibold text-[#0A0A0B] mt-1 font-poppins">
                    {detail.lessonTitle}
                  </h1>
                  <p className="text-sm text-[#6E6E73] mt-1">
                    Submitted by <strong className="text-[#151517]">{detail.studentName}</strong> on{" "}
                    {new Date(detail.submittedAt).toLocaleString()}
                  </p>
                </div>
                <span className="text-xs font-semibold uppercase px-3 py-1 rounded-full bg-[#581845]/10 text-[#581845]">
                  {detail.assignmentStatus.replace("_", " ")}
                </span>
              </div>

              {detail.lessonDescription && (
                <p className="text-sm text-[#6E6E73] mt-4 border-t border-[#ECECEC] pt-4">
                  {detail.lessonDescription}
                </p>
              )}

              {isSafeExternalUrl(detail.pdfUrl) && (
                <a
                  href={detail.pdfUrl}
                  target="_blank"
                  rel="noreferrer"
                  className="inline-block mt-3 text-sm font-medium text-[#581845] hover:underline"
                >
                  Open lesson sheet music →
                </a>
              )}

              <div className="mt-6 rounded-xl border border-[#ECECEC] bg-[#FAFAF8] p-4 space-y-2">
                <p className="text-xs font-semibold uppercase tracking-wide text-[#6E6E73]">
                  Student notes & recording
                </p>
                <p className="text-sm text-[#151517]">
                  {detail.notes || "No practice notes submitted."}
                </p>
                {isSafeExternalUrl(detail.recordingUrl) ? (
                  <a
                    href={detail.recordingUrl}
                    target="_blank"
                    rel="noreferrer"
                    className="inline-block text-sm font-semibold text-[#581845] hover:underline"
                  >
                    Listen to student recording →
                  </a>
                ) : (
                  <p className="text-xs text-[#AEAEB2]">No recording link attached.</p>
                )}
              </div>
            </section>

            <section className="rounded-2xl border border-[#E8E4DC] bg-[#FEFEFE] p-6 sm:p-8 shadow-sm">
              <h2 className="text-lg font-semibold text-[#0A0A0B] mb-1">
                {hasExistingFeedback ? "Update your feedback" : "Give feedback"}
              </h2>
              <p className="text-sm text-[#6E6E73] mb-5">
                Rate the performance and share encouragement or next practice steps.
              </p>

              {saveMessage && (
                <div
                  className={`mb-4 rounded-xl px-4 py-3 text-sm border ${
                    saveMessage.type === "success"
                      ? "bg-emerald-50 border-emerald-200 text-emerald-800"
                      : "bg-red-50 border-red-200 text-red-700"
                  }`}
                >
                  {saveMessage.text}
                </div>
              )}

              <form onSubmit={handleSaveFeedback} className="space-y-4">
                <div>
                  <p className="text-xs font-semibold uppercase tracking-wide text-[#6E6E73] mb-2">
                    Rating
                  </p>
                  <div className="flex items-center gap-1.5">
                    {[1, 2, 3, 4, 5].map((star) => (
                      <button
                        key={star}
                        type="button"
                        onClick={() => setRating(star)}
                        aria-label={`Rate ${star} out of 5`}
                        className={`text-2xl leading-none transition-transform hover:scale-110 ${
                          star <= rating ? "text-[#D4AF37]" : "text-[#D8D4CA]"
                        }`}
                      >
                        ★
                      </button>
                    ))}
                    <span className="ml-2 text-xs font-medium text-[#6E6E73]">
                      {rating} / 5
                    </span>
                  </div>
                </div>

                <div>
                  <label
                    htmlFor="teacher-feedback-comments"
                    className="block text-xs font-semibold uppercase tracking-wide text-[#6E6E73] mb-1.5"
                  >
                    Feedback comments
                  </label>
                  <textarea
                    id="teacher-feedback-comments"
                    rows={4}
                    required
                    value={comments}
                    onChange={(e) => setComments(e.target.value)}
                    placeholder="Great steady tempo in measures 1–8! Keep your left hand wrist relaxed on bar 10."
                    className="w-full px-4 py-3 rounded-xl border border-[#E8E4DC] bg-[#FAFAF8] text-sm text-[#151517] placeholder-[#AEAEB2] focus:outline-none focus:ring-2 focus:ring-[#D4AF37]/40 focus:border-[#D4AF37]"
                  />
                </div>

                <button
                  type="submit"
                  disabled={saving}
                  className="rounded-full bg-[#581845] text-white px-6 py-2.5 text-sm font-semibold hover:bg-[#4F163E] disabled:opacity-60 transition-colors"
                >
                  {saving
                    ? "Saving…"
                    : hasExistingFeedback
                      ? "Update feedback"
                      : "Submit feedback"}
                </button>
              </form>
            </section>
          </>
        )}
      </div>
    </div>
  );
}
