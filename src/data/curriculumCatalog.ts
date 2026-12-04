import type {
  CurriculumLesson,
  CurriculumUnit,
} from "@/types/keynata";
import topLessonsRaw from "../../public/topLessons.json";

export interface CurriculumUnitMeta {
  id: string;
  fkid: string;
  code: string;
  levelNumber: number;
  sectionLetter: "A" | "B" | "C" | "D" | "E";
  title: string;
  bookTitle: string;
  description: string;
  category: "method_lesson" | "technique_lesson";
  imageUrl: string;
  unlocked: boolean;
  completed: boolean;
  lessonCount: number;
}

export type MinimalCurriculumLesson = Pick<
  CurriculumLesson,
  "id" | "lessontitle" | "link" | "file" | "source"
> &
  Partial<CurriculumLesson>;

export type MinimalCurriculumUnit = {
  fkid: string;
  code?: string;
  title?: string;
  unitlessons: MinimalCurriculumLesson[];
} & Partial<Omit<CurriculumUnit, "unitlessons">>;

export const METHOD_UNITS_META: CurriculumUnitMeta[] =
  (topLessonsRaw as { topLessons: CurriculumUnitMeta[] }).topLessons;

export const TECHNIQUE_UNITS_META: CurriculumUnitMeta[] = [
  {
    id: "1", fkid: "1", code: "1A", levelNumber: 1, sectionLetter: "A", title: "1A",
    bookTitle: "Technique 1A — Rhythm Pulse & Finger Awareness",
    description: "Develop steady pulse, high-vs-low ear discrimination, and relaxed five-finger touch.",
    category: "technique_lesson", imageUrl: "/songs/s1.jpg", unlocked: true, completed: false, lessonCount: 7,
  },
  {
    id: "2", fkid: "2", code: "1B", levelNumber: 1, sectionLetter: "B", title: "1B",
    bookTitle: "Technique 1B — Pentascales & Finger Evenness",
    description: "Build smooth finger transfer in C and G positions with clean dynamic balance.",
    category: "technique_lesson", imageUrl: "/songs/s2.jpg", unlocked: false, completed: false, lessonCount: 6,
  },
  {
    id: "3", fkid: "3", code: "1C", levelNumber: 1, sectionLetter: "C", title: "1C",
    bookTitle: "Technique 1C — Skips, Staccato & Wrist Bounce",
    description: "Develop bouncy staccato wrist release and accurate 3rd-interval skips.",
    category: "technique_lesson", imageUrl: "/songs/s3.jpg", unlocked: false, completed: false, lessonCount: 7,
  },
  {
    id: "4", fkid: "4", code: "1D", levelNumber: 1, sectionLetter: "D", title: "1D",
    bookTitle: "Technique 1D — Left-Hand Fluency & Harmonic 5ths",
    description: "Strengthen left-hand clarity and steady harmonic 5th chord drops.",
    category: "technique_lesson", imageUrl: "/songs/s4.jpg", unlocked: false, completed: false, lessonCount: 6,
  },
  {
    id: "5", fkid: "5", code: "1E", levelNumber: 1, sectionLetter: "E", title: "1E",
    bookTitle: "Technique 1E — Dynamics & Level 1 Technique Mastery",
    description: "Control loud and soft touch independently across both hands to complete Level 1.",
    category: "technique_lesson", imageUrl: "/songs/s5.jpg", unlocked: false, completed: false, lessonCount: 6,
  },
  {
    id: "6", fkid: "6", code: "2A", levelNumber: 2, sectionLetter: "A", title: "2A",
    bookTitle: "Technique 2A — Major & Minor Pentascales",
    description: "Cycle fluidly through bright Major and expressive Minor five-finger shapes.",
    category: "technique_lesson", imageUrl: "/songs/s1.jpg", unlocked: false, completed: false, lessonCount: 7,
  },
  {
    id: "7", fkid: "7", code: "2B", levelNumber: 2, sectionLetter: "B", title: "2B",
    bookTitle: "Technique 2B — Blocked & Broken Triads",
    description: "Shape crisp blocked triads and rolling broken triads with wrist rotation.",
    category: "technique_lesson", imageUrl: "/songs/s2.jpg", unlocked: false, completed: false, lessonCount: 7,
  },
  {
    id: "8", fkid: "8", code: "2C", levelNumber: 2, sectionLetter: "C", title: "2C",
    bookTitle: "Technique 2C — Legato vs Staccato Touch",
    description: "Master drop-roll two-note slurs and crisp contrast between legato and staccato.",
    category: "technique_lesson", imageUrl: "/songs/s3.jpg", unlocked: false, completed: false, lessonCount: 6,
  },
  {
    id: "9", fkid: "9", code: "2D", levelNumber: 2, sectionLetter: "D", title: "2D",
    bookTitle: "Technique 2D — Interval Drills & Primary Cadences Prep",
    description: "Strengthen 4th, 5th, and 6th interval accuracy plus smooth I–IV–V7 chord shifts.",
    category: "technique_lesson", imageUrl: "/songs/s4.jpg", unlocked: false, completed: false, lessonCount: 6,
  },
  {
    id: "10", fkid: "10", code: "2E", levelNumber: 2, sectionLetter: "E", title: "2E",
    bookTitle: "Technique 2E — Thumb-Under Prep & Level 2 Mastery",
    description: "Prepare smooth thumb pivots for full scales while locking in Level 2 chord agility.",
    category: "technique_lesson", imageUrl: "/songs/s5.jpg", unlocked: false, completed: false, lessonCount: 6,
  },
  {
    id: "11", fkid: "11", code: "3A", levelNumber: 3, sectionLetter: "A", title: "3A",
    bookTitle: "Technique 3A — One-Octave Major Scales & Thumb Drills",
    description: "Master 1-octave C, G, and F Major scales hands separately and hands together.",
    category: "technique_lesson", imageUrl: "/songs/s1.jpg", unlocked: false, completed: false, lessonCount: 7,
  },
  {
    id: "12", fkid: "12", code: "3B", levelNumber: 3, sectionLetter: "B", title: "3B",
    bookTitle: "Technique 3B — D, Bb Major Scales & Primary Cadences",
    description: "Add D and Bb Major 1-octave scales with full I–IV–I–V7–I harmonic cadences.",
    category: "technique_lesson", imageUrl: "/songs/s2.jpg", unlocked: false, completed: false, lessonCount: 7,
  },
  {
    id: "13", fkid: "13", code: "3C", levelNumber: 3, sectionLetter: "C", title: "3C",
    bookTitle: "Technique 3C — Harmonic Minor Scales & Scale Ninja",
    description: "Conquer A, E, and D Harmonic Minor scales with exotic raised 7th intervals.",
    category: "technique_lesson", imageUrl: "/songs/s3.jpg", unlocked: false, completed: false, lessonCount: 6,
  },
  {
    id: "14", fkid: "14", code: "3D", levelNumber: 3, sectionLetter: "D", title: "3D",
    bookTitle: "Technique 3D — Alberti Velocity & A, Eb Major Scales",
    description: "Build effortless Classical Alberti rotation alongside A and Eb Major 1-octave scales.",
    category: "technique_lesson", imageUrl: "/songs/s4.jpg", unlocked: false, completed: false, lessonCount: 6,
  },
  {
    id: "15", fkid: "15", code: "3E", levelNumber: 3, sectionLetter: "E", title: "3E",
    bookTitle: "Technique 3E — E Major, C Minor & Level 3 Mastery",
    description: "Conquer 4-sharp E Major, 3-flat C Minor, and 1-octave arpeggios for Level 3 graduation.",
    category: "technique_lesson", imageUrl: "/songs/s5.jpg", unlocked: false, completed: false, lessonCount: 6,
  },
  {
    id: "16", fkid: "16", code: "4A", levelNumber: 4, sectionLetter: "A", title: "4A",
    bookTitle: "Technique 4A — Triad Inversions & 2-Octave Major Arpeggios",
    description: "Fluidly span two octaves on major arpeggios and cycle all three triad inversions.",
    category: "technique_lesson", imageUrl: "/songs/s1.jpg", unlocked: false, completed: false, lessonCount: 7,
  },
  {
    id: "17", fkid: "17", code: "4B", levelNumber: 4, sectionLetter: "B", title: "4B",
    bookTitle: "Technique 4B — Minor Arpeggios & 2-Octave Scales",
    description: "Extend major scales across two full octaves and master minor 2-octave arpeggios.",
    category: "technique_lesson", imageUrl: "/songs/s2.jpg", unlocked: false, completed: false, lessonCount: 6,
  },
  {
    id: "18", fkid: "18", code: "4C", levelNumber: 4, sectionLetter: "C", title: "4C",
    bookTitle: "Technique 4C — Hanon Finger Independence Studies",
    description: "Strengthen weak 4th and 5th fingers with classic Hanon Virtuoso Pianist drills.",
    category: "technique_lesson", imageUrl: "/songs/s3.jpg", unlocked: false, completed: false, lessonCount: 7,
  },
  {
    id: "19", fkid: "19", code: "4D", levelNumber: 4, sectionLetter: "D", title: "4D",
    bookTitle: "Technique 4D — Chromatic Scales & Extended Cadences",
    description: "Master half-step chromatic fingering (1-3-1-3-1-2-3) and rich secondary cadences.",
    category: "technique_lesson", imageUrl: "/songs/s4.jpg", unlocked: false, completed: false, lessonCount: 6,
  },
  {
    id: "20", fkid: "20", code: "4E", levelNumber: 4, sectionLetter: "E", title: "4E",
    bookTitle: "Technique 4E — Scale Ninja Intermediate & Level 4 Finale",
    description: "Push two-octave scale speed and broken-chord agility to Level 4 graduation tempo.",
    category: "technique_lesson", imageUrl: "/songs/s5.jpg", unlocked: false, completed: false, lessonCount: 6,
  },
  {
    id: "21", fkid: "21", code: "5A", levelNumber: 5, sectionLetter: "A", title: "5A",
    bookTitle: "Technique 5A — Dominant 7th & Diminished Arpeggios",
    description: "Span four-note Dominant 7th and Diminished 7th chords smoothly across two octaves.",
    category: "technique_lesson", imageUrl: "/songs/s1.jpg", unlocked: false, completed: false, lessonCount: 7,
  },
  {
    id: "22", fkid: "22", code: "5B", levelNumber: 5, sectionLetter: "B", title: "5B",
    bookTitle: "Technique 5B — Czerny Velocity Studies",
    description: "Build crisp 16th-note fluency in both right and left hands using Czerny-style patterns.",
    category: "technique_lesson", imageUrl: "/songs/s2.jpg", unlocked: false, completed: false, lessonCount: 6,
  },
  {
    id: "23", fkid: "23", code: "5C", levelNumber: 5, sectionLetter: "C", title: "5C",
    bookTitle: "Technique 5C — Trills, Mordents & Baroque Ornaments",
    description: "Develop balanced trill oscillation and crisp upper/lower mordent ornaments.",
    category: "technique_lesson", imageUrl: "/songs/s3.jpg", unlocked: false, completed: false, lessonCount: 7,
  },
  {
    id: "24", fkid: "24", code: "5D", levelNumber: 5, sectionLetter: "D", title: "5D",
    bookTitle: "Technique 5D — 3-Against-2 Polyrhythm & Syncopation",
    description: "Split your rhythmic focus effortlessly between duple and triple subdivisions.",
    category: "technique_lesson", imageUrl: "/songs/s4.jpg", unlocked: false, completed: false, lessonCount: 6,
  },
  {
    id: "25", fkid: "25", code: "5E", levelNumber: 5, sectionLetter: "E", title: "5E",
    bookTitle: "Technique 5E — Level 5 Speed & Control Certification",
    description: "Prove mastery across 2-octave scales, 7th arpeggios, and Hanon velocity sprints.",
    category: "technique_lesson", imageUrl: "/songs/s5.jpg", unlocked: false, completed: false, lessonCount: 6,
  },
  {
    id: "26", fkid: "26", code: "6A", levelNumber: 6, sectionLetter: "A", title: "6A",
    bookTitle: "Technique 6A — Contrary-Motion 2-Octave Scales",
    description: "Command symmetric contrary-motion scales across two octaves in sharp and flat keys.",
    category: "technique_lesson", imageUrl: "/songs/s1.jpg", unlocked: false, completed: false, lessonCount: 7,
  },
  {
    id: "27", fkid: "27", code: "6B", levelNumber: 6, sectionLetter: "B", title: "6B",
    bookTitle: "Technique 6B — Parallel 3rds & 6ths Double-Note Studies",
    description: "Achieve smooth legato finger substitution on double 3rds and flowing parallel 6ths.",
    category: "technique_lesson", imageUrl: "/songs/s2.jpg", unlocked: false, completed: false, lessonCount: 6,
  },
  {
    id: "28", fkid: "28", code: "6C", levelNumber: 6, sectionLetter: "C", title: "6C",
    bookTitle: "Technique 6C — Octave Staccato & Span Studies",
    description: "Build fast, tension-free wrist octaves, repeated octaves, and broken octave spans.",
    category: "technique_lesson", imageUrl: "/songs/s3.jpg", unlocked: false, completed: false, lessonCount: 6,
  },
  {
    id: "29", fkid: "29", code: "6D", levelNumber: 6, sectionLetter: "D", title: "6D",
    bookTitle: "Technique 6D — Advanced Sight-Reading & Modulating Cadences",
    description: "Sharpen Sight-Reading Samurai reflexes across dense textures and rapid key shifts.",
    category: "technique_lesson", imageUrl: "/songs/s4.jpg", unlocked: false, completed: false, lessonCount: 7,
  },
  {
    id: "30", fkid: "30", code: "6E", levelNumber: 6, sectionLetter: "E", title: "6E",
    bookTitle: "Technique 6E — Grand Virtuoso Certification",
    description: "Complete your Keynata Technique journey with Scale Ninja & Hanon Master tests.",
    category: "technique_lesson", imageUrl: "/songs/s5.jpg", unlocked: false, completed: false, lessonCount: 6,
  },
];

export function getUnitMeta(
  category: "method_lesson" | "technique_lesson",
  fkidOrCode: string
): CurriculumUnitMeta | undefined {
  const list =
    category === "technique_lesson" ? TECHNIQUE_UNITS_META : METHOD_UNITS_META;
  const q = String(fkidOrCode).trim().toUpperCase();
  return list.find(
    (u) => String(u.fkid) === q || u.code.toUpperCase() === q
  );
}

function normalizeFilePath(f?: string | null): string {
  if (!f) return "";
  return f.trim().replace(/^\/+/, "").toLowerCase();
}

export function findLessonByParams<TUnit extends MinimalCurriculumUnit>(
  units: TUnit[],
  params: {
    fkid?: string | null;
    unitCode?: string | null;
    lessonId?: string | null;
    file?: string | null;
    title?: string | null;
  }
): {
  unit: TUnit | null;
  lesson: TUnit["unitlessons"][number] | null;
  lessonIndex: number;
} {
  if (!Array.isArray(units) || units.length === 0) {
    return { unit: null, lesson: null, lessonIndex: -1 };
  }

  const fkidQ = params.fkid?.trim() ?? "";
  const codeQ = params.unitCode?.trim().toUpperCase() ?? "";
  const lessonIdQ = params.lessonId?.trim() ?? "";
  const fileQ = normalizeFilePath(params.file);
  const titleQ = params.title?.trim().toLowerCase() ?? "";

  let unit: TUnit | null = null;
  if (fkidQ || codeQ) {
    unit =
      units.find(
        (u) =>
          (fkidQ && String(u.fkid) === fkidQ) ||
          (codeQ && (u.code?.toUpperCase() === codeQ || u.title?.toUpperCase() === codeQ))
      ) ?? null;
  }

  if (unit) {
    const idx = unit.unitlessons.findIndex((l) => {
      if (fileQ && normalizeFilePath(l.file) === fileQ) return true;
      if (lessonIdQ && String(l.id) === lessonIdQ) return true;
      if (titleQ && l.lessontitle.trim().toLowerCase() === titleQ) return true;
      return false;
    });
    if (idx !== -1) {
      return { unit, lesson: unit.unitlessons[idx], lessonIndex: idx };
    }
  }

  // Fallback global search across all units (file match is globally unique)
  if (fileQ) {
    for (const u of units) {
      const idx = u.unitlessons.findIndex((l) => normalizeFilePath(l.file) === fileQ);
      if (idx !== -1) return { unit: u, lesson: u.unitlessons[idx], lessonIndex: idx };
    }
  }

  if (titleQ) {
    for (const u of units) {
      const idx = u.unitlessons.findIndex(
        (l) => l.lessontitle.trim().toLowerCase() === titleQ
      );
      if (idx !== -1) return { unit: u, lesson: u.unitlessons[idx], lessonIndex: idx };
    }
  }

  return { unit, lesson: null, lessonIndex: -1 };
}

export function getAdjacentLessons<TUnit extends MinimalCurriculumUnit>(
  units: TUnit[],
  params: {
    fkid?: string | null;
    unitCode?: string | null;
    lessonId?: string | null;
    file?: string | null;
    title?: string | null;
  }
): {
  unit: TUnit | null;
  currentIndex: number;
  prevLesson: TUnit["unitlessons"][number] | null;
  prevUnit: TUnit | null;
  nextLesson: TUnit["unitlessons"][number] | null;
  nextUnit: TUnit | null;
} {
  const { unit, lessonIndex } = findLessonByParams(units, params);
  if (!unit || lessonIndex === -1) {
    return {
      unit: unit ?? null,
      currentIndex: -1,
      prevLesson: null,
      prevUnit: null,
      nextLesson: null,
      nextUnit: null,
    };
  }

  const unitIdx = units.findIndex((u) => String(u.fkid) === String(unit.fkid));

  let prevLesson: TUnit["unitlessons"][number] | null = null;
  let prevUnit: TUnit | null = null;
  if (lessonIndex > 0) {
    prevLesson = unit.unitlessons[lessonIndex - 1];
    prevUnit = unit;
  } else if (unitIdx > 0) {
    const pu = units[unitIdx - 1];
    if (pu && pu.unitlessons.length > 0) {
      prevUnit = pu;
      prevLesson = pu.unitlessons[pu.unitlessons.length - 1];
    }
  }

  let nextLesson: TUnit["unitlessons"][number] | null = null;
  let nextUnit: TUnit | null = null;
  if (lessonIndex < unit.unitlessons.length - 1) {
    nextLesson = unit.unitlessons[lessonIndex + 1];
    nextUnit = unit;
  } else if (unitIdx !== -1 && unitIdx < units.length - 1) {
    const nu = units[unitIdx + 1];
    if (nu && nu.unitlessons.length > 0) {
      nextUnit = nu;
      nextLesson = nu.unitlessons[0];
    }
  }

  return {
    unit,
    currentIndex: lessonIndex,
    prevLesson,
    prevUnit,
    nextLesson,
    nextUnit,
  };
}

export function buildLessonHref(
  lesson: MinimalCurriculumLesson,
  fkidOverride?: string
): string {
  const fkid = fkidOverride ?? lesson.fkid ?? "1";
  const category = lesson.category ?? "method_lesson";
  const params = new URLSearchParams({
    id: String(fkid),
    fkid: String(fkid),
    lessonid: String(lesson.id),
    unitId: String(lesson.id),
    title: lesson.lessontitle,
    file: lesson.file ?? "",
    source: lesson.source ?? (category === "technique_lesson" ? `Technique-${fkid}` : `Method-${fkid}`),
    category,
  });
  return `${lesson.link || "/lessons"}?${params.toString()}`;
}
