"use client";

import { Suspense, useEffect, useState } from "react";
import { useSearchParams } from "next/navigation";
import { LessonPracticeWorkspace } from "@/features/lessons/LessonPracticeWorkspace";
import { useLessons } from "@/utils/userprogress/lessonprogress";
import { useTechniques } from "@/utils/userprogress/techniqueContext";
import type {
  BackingStyle,
  CurriculumLesson,
  PracticeMode,
  SliceMode,
} from "@/types/keynata";

function parsePracticeMode(raw: string | null): PracticeMode {
  const v = (raw || "").toLowerCase();
  if (v === "learn" || v === "practice" || v === "play") return v;
  return "play";
}

function parseSliceMode(raw: string | null): SliceMode {
  const v = (raw || "").toLowerCase();
  if (v === "whole" || v === "chopped" || v === "minced") return v;
  return "whole";
}

function OfficialLessonInner() {
  const searchParams = useSearchParams();
  const rawTitle = searchParams.get("title") || "";
  const rawFile = searchParams.get("file") || "";
  const rawSource = searchParams.get("source") || "";
  const lessonId =
    searchParams.get("lessonid") || searchParams.get("lessonId") || "1";
  const fkid = searchParams.get("fkid") || searchParams.get("id") || "1";
  const category =
    searchParams.get("category") === "technique_lesson" ||
    rawSource.toLowerCase().includes("technique")
      ? "technique_lesson"
      : "method_lesson";

  const practiceMode = parsePracticeMode(searchParams.get("mode"));
  const sliceMode = parseSliceMode(searchParams.get("cursor"));

  const [lessonMeta, setLessonMeta] = useState<Partial<CurriculumLesson> | null>(
    null,
  );
  const [unitMeta, setUnitMeta] = useState<{
    code?: string;
    bookTitle?: string;
    imageUrl?: string;
  } | null>(null);

  useEffect(() => {
    let active = true;
    async function loadMeta() {
      try {
        const endpoint =
          category === "technique_lesson"
            ? "/techniques.json"
            : "/unitLessonsData2.json";
        const res = await fetch(endpoint);
        if (!res.ok) return;
        const json = await res.json();
        const units =
          category === "technique_lesson"
            ? json?.Techniques ?? []
            : json?.Lessons ?? [];
        // eslint-disable-next-line @typescript-eslint/no-explicit-any
        const unit = units.find((u: any) => String(u.fkid) === String(fkid));
        if (!unit || !active) return;

        setUnitMeta({
          code: unit.code || unit.title,
          bookTitle: unit.bookTitle,
          imageUrl: unit.imageUrl,
        });

        const matched = (unit.unitlessons ?? []).find(
          // eslint-disable-next-line @typescript-eslint/no-explicit-any
          (l: any) =>
            String(l.id) === String(lessonId) ||
            (rawFile && l.file === rawFile),
        );
        if (matched && active) {
          setLessonMeta(matched);
        }
      } catch {
        /* ignore optional metadata enrichment errors */
      }
    }
    void loadMeta();
    return () => {
      active = false;
    };
  }, [category, fkid, lessonId, rawFile]);

  const { markComplete } = useLessons();
  const { completeLesson: completeTechnique } = useTechniques();

  const onPerfectScore =
    category === "technique_lesson"
      ? (lid: string, fk?: string) => completeTechnique(fk ?? fkid ?? "1", lid)
      : (lid: string, fk?: string) => markComplete(fk ?? fkid ?? "1", lid);

  const courseTitle = rawTitle || lessonMeta?.lessontitle || "Lesson";
  const fileName = rawFile || lessonMeta?.file || "1A/Wholenotes.mxl";
  const source =
    rawSource ||
    lessonMeta?.source ||
    `${category === "technique_lesson" ? "Technique" : "Method"}-${unitMeta?.code || fkid}`;
  const lessonUid = `${source}-${lessonId}`;

  const subtitle = lessonMeta?.subtitle || undefined;

  return (
    <LessonPracticeWorkspace
      key={`${category}-${fkid}-${lessonId}-${fileName}`}
      cdnFileName={fileName}
      externalXml={null}
      xmlRenderKey={0}
      courseTitle={courseTitle}
      subtitle={subtitle}
      lessonSource={source}
      lessonId={lessonId}
      displayFileName={fileName}
      lessonUid={lessonUid}
      sessionCategory={category}
      fkid={fkid}
      onPerfectScore={onPerfectScore}
      initialPracticeMode={practiceMode}
      initialSliceMode={sliceMode}
      initialBpm={lessonMeta?.bpm}
      initialBackingStyle={
        category === "method_lesson"
          ? lessonMeta?.backingStyle === "jazz_soft"
            ? "jazz_soft"
            : "full_band"
          : (lessonMeta?.backingStyle as BackingStyle | undefined) ?? "full_band"
      }
      videoUrl={lessonMeta?.videoUrl ?? null}
      videoDurationSec={lessonMeta?.videoDurationSec}
      videoChapters={lessonMeta?.videoChapters}
      instructorNotes={lessonMeta?.instructorNotes}
      focusSkills={lessonMeta?.focusSkills}
      coverImage={unitMeta?.imageUrl}
      difficultyLabel={lessonMeta?.level}
    />
  );
}

export default function LessonsPage() {
  return (
    <Suspense
      fallback={
        <div className="p-8 text-center text-black/60">Loading lesson…</div>
      }
    >
      <OfficialLessonInner />
    </Suspense>
  );
}
