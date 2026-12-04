"use client";

import Image from "next/image";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { Clock } from "lucide-react";
import { useRecentLessons, type RecentLesson } from "@/utils/userprogress/userrecentpost";

const COVER_IMAGES = [
  "/assets/C1.png",
  "/assets/c2.jpg",
  "/assets/c3.jpg",
  "/assets/c4.jpg",
  "/assets/c5.jpg",
];

function buildLessonHref(lesson: RecentLesson): string {
  const params = new URLSearchParams({
    id: lesson.fkid,
    fkid: lesson.fkid,
    lessonid: lesson.lesson_id,
    unitId: lesson.unit_id || lesson.lesson_id,
    title: lesson.lesson_title,
    file: lesson.file ?? "",
    source: lesson.source ?? "Method-1A",
    category: lesson.category ?? "method_lesson",
  });
  return `/lessons?${params.toString()}`;
}

export default function ContinueLearning() {
  const router = useRouter();
  const { recentLessons, loading } = useRecentLessons();

  if (loading) {
    return (
      <section aria-label="Continue Learning" className="w-full">
        <div className="flex items-center justify-between mb-4">
          <h2 className="text-2xl font-bold text-[#151517] tracking-tight">
            Continue Learning
          </h2>
        </div>
        <div className="grid grid-cols-1 sm:grid-cols-2 md:grid-cols-3 lg:grid-cols-5 gap-5">
          {Array.from({ length: 5 }).map((_, i) => (
            <div key={i} className="space-y-2.5">
              <div className="aspect-[4/3] w-full rounded-xl bg-[#EAE5D9] animate-pulse" />
              <div className="h-4 w-3/4 rounded bg-[#EAE5D9] animate-pulse" />
              <div className="h-3 w-1/2 rounded bg-[#EAE5D9] animate-pulse" />
            </div>
          ))}
        </div>
      </section>
    );
  }

  if (!recentLessons.length) {
    return (
      <section aria-label="Continue Learning" className="w-full">
        <div className="flex items-center justify-between mb-4">
          <h2 className="text-2xl font-bold text-[#151517] tracking-tight">
            Continue Learning
          </h2>
        </div>

        <div className="w-full rounded-2xl border-2 border-dashed border-[#D6CFC0] bg-[#FEFEFE]/70 px-6 py-8 sm:px-10">
          <div className="flex flex-col sm:flex-row items-center justify-center gap-6">
            <div className="shrink-0 opacity-85 w-[110px] sm:w-[150px]">
              <Image
                src="/assets/e714d056aefcec618d35aa8e15bece97e6384878.png"
                alt="Piano bench illustration"
                width={300}
                height={300}
                className="w-full h-auto"
              />
            </div>

            <div className="flex flex-col items-center sm:items-start text-center sm:text-left gap-2">
              <h3 className="text-[#151517] text-lg font-bold leading-snug">
                No lessons in progress
              </h3>
              <p className="text-[#6E6E73] text-sm leading-relaxed max-w-sm">
                Start your first Method lesson or Technique drill to pick up right where you left off.
              </p>
              <button
                type="button"
                onClick={() => router.push("/method")}
                className="mt-1 inline-flex items-center gap-2 rounded-full bg-[#D4AF37]! hover:bg-[#e3c252]! transition-colors text-[#151517] text-sm font-semibold px-5 py-2 shadow-sm"
              >
                Browse Lessons
                <span aria-hidden="true">›</span>
              </button>
            </div>
          </div>
        </div>
      </section>
    );
  }

  return (
    <section aria-label="Continue Learning" className="w-full">
      <div className="flex items-center justify-between gap-4 mb-4">
        <h2 className="text-2xl font-bold text-[#151517] tracking-tight">
          Continue Learning
        </h2>
        <Link
          href="/method"
          className="text-sm font-medium text-[#8E6F18] hover:text-[#6E540E] no-underline"
        >
          All lessons ›
        </Link>
      </div>

      <div className="grid grid-cols-1 sm:grid-cols-2 md:grid-cols-3 lg:grid-cols-5 gap-5">
        {recentLessons.slice(0, 5).map((lesson, index) => {
          const coverImage =
            lesson.image_url &&
            lesson.image_url !== "<image_url>" &&
            lesson.image_url.startsWith("/")
              ? lesson.image_url
              : COVER_IMAGES[index % COVER_IMAGES.length];

          const rawProgress = lesson.iscompleted
            ? 100
            : Math.min(100, Math.max(0, Math.round(lesson.progress ?? 0)));
          const barWidth = lesson.iscompleted ? 100 : Math.max(rawProgress, 8);
          const categoryLabel =
            lesson.category === "technique_lesson" ? "Technique" : "Method";
          const unitLabel = lesson.course_title
            ? `${categoryLabel} · ${lesson.course_title}`
            : categoryLabel;

          return (
            <button
              key={`${lesson.id}-${lesson.lesson_id}`}
              type="button"
              onClick={() => router.push(buildLessonHref(lesson))}
              className="group text-left flex flex-col w-full focus:outline-none focus-visible:ring-2 focus-visible:ring-[#D4AF37] rounded-xl"
            >
              {/* Top Media Container */}
              <div className="relative aspect-[4/3] w-full rounded-xl overflow-hidden bg-[#151517] shadow-sm group-hover:shadow-md transition-shadow">
                <Image
                  src={coverImage}
                  alt={lesson.lesson_title}
                  fill
                  sizes="(max-width: 640px) 100vw, (max-width: 1024px) 33vw, 260px"
                  className="object-cover transition-transform duration-300 group-hover:scale-105"
                />
                <div className="absolute inset-0 bg-gradient-to-t from-black/85 via-black/35 to-black/10 transition-opacity duration-300 group-hover:opacity-95" />

                {/* Progress Overlay */}
                <div className="absolute inset-x-0 bottom-0 p-3 space-y-1.5">
                  <p className="text-[10px] font-medium text-white/90 tracking-wide">
                    Your progress
                  </p>
                  <div className="flex items-center justify-between gap-2">
                    <span className="text-sm font-bold text-[#D4AF37] tabular-nums">
                      {lesson.iscompleted
                        ? "100% complete"
                        : rawProgress > 0
                          ? `${rawProgress}% complete`
                          : "In progress"}
                    </span>
                    <span className="inline-flex items-center gap-1 text-[10px] font-medium text-white/80 shrink-0">
                      <Clock className="w-2.5 h-2.5" />
                      {formatRelativeTime(lesson.played_at)}
                    </span>
                  </div>
                  <div className="h-1.5 w-full rounded-full bg-white/25 overflow-hidden">
                    <div
                      className="h-full rounded-full bg-[#D4AF37] transition-all duration-500"
                      style={{ width: `${barWidth}%` }}
                    />
                  </div>
                </div>
              </div>

              {/* Below Cover: Title + Subtitle */}
              <div className="pt-2.5 px-0.5 w-full">
                <h3 className="text-[15px] font-semibold text-[#151517] leading-snug line-clamp-1 group-hover:text-[#9B7812] transition-colors">
                  {lesson.lesson_title}
                </h3>
                <p className="text-xs text-[#6E6E73] mt-0.5 line-clamp-1">
                  {unitLabel}
                </p>
              </div>
            </button>
          );
        })}
      </div>
    </section>
  );
}

function formatRelativeTime(iso: string): string {
  const diff = Date.now() - new Date(iso).getTime();
  if (!Number.isFinite(diff) || diff < 0) return "just now";
  const mins = Math.floor(diff / 60_000);
  if (mins < 1) return "just now";
  if (mins < 60) return `${mins}m ago`;
  const hrs = Math.floor(mins / 60);
  if (hrs < 24) return `${hrs}h ago`;
  const days = Math.floor(hrs / 24);
  return `${days}d ago`;
}
