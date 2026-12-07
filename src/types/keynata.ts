/**
 * Canonical shared types for Keynata (Method, Technique, Music Library DB,
 * Unified Audio/MusicXML Practice Engine, and Progress/Gamification).
 */

export type AccessTier = "free" | "paid";
export type LicenseType = "public_domain" | "original" | "licensed";
export type DifficultyTier = "beginner" | "intermediate" | "advanced" | "professional";
export type TrophyTier = "none" | "bronze" | "silver" | "gold";
export type PracticeMode = "learn" | "practice" | "play"; // Prepare (Learn), Wait Mode (Practice), Assess (Play)
export type HandMode = "both" | "right" | "left";
export type SliceMode = "whole" | "chopped" | "minced";
export type BackingStyle =
  | "full_band"
  | "acoustic_band"
  | "classical"
  | "warm_pad"
  | "jazz_soft"
  | "metronome_only"
  | "piano_duet";

export interface LessonVideoChapter {
  timeSec: number;
  label: string;
  tip: string;
}

export interface CurriculumLesson {
  id: string;
  fkid: string; // unit id "1".."30"
  unitCode: string; // "1A".."6E"
  lessontitle: string;
  subtitle?: string;
  link: string; // "/lessons"
  file: string; // relative path under /musicxml/... or /songs/...
  source: string; // e.g. "Method-1A" or "Technique-1A"
  category: "method_lesson" | "technique_lesson";
  level: string; // "Beginner" | "Intermediate" | "Advanced" | "Professional"
  difficultyRank: number; // 1..6
  bpm: number;
  timeSignature: string; // e.g. "4/4", "3/4", "6/8"
  keySignature: string; // e.g. "C Major", "G Major"
  measures: number;
  focusSkills: string[];
  backingStyle: BackingStyle;
  videoUrl?: string;
  videoDurationSec?: number;
  videoChapters?: LessonVideoChapter[];
  instructorNotes?: string;
  completed?: boolean;
  highScore?: number;
  lastScore?: number;
  trophy?: TrophyTier;
}

export interface CurriculumUnit {
  id: string;
  fkid: string;
  code: string; // "1A".."6E"
  levelNumber: number; // 1..6
  sectionLetter: "A" | "B" | "C" | "D" | "E";
  title: string; // e.g. "1A"
  bookTitle: string; // e.g. "Method Book 1 — Foundations & Middle C"
  description: string;
  category: "method_lesson" | "technique_lesson";
  imageUrl?: string;
  unlocked?: boolean;
  completed?: boolean;
  unitlessons: CurriculumLesson[];
}

export interface LibraryCollection {
  id: string;
  slug: string;
  title: string;
  subtitle: string;
  description?: string;
  category: string; // "classical" | "technique_ninja" | "sight_reading" | "folk" | "seasonal" | "challenge" | "jazz"
  access_tier: AccessTier;
  level_min: number;
  level_max: number;
  cover_image: string;
  is_featured: boolean;
  sort_order: number;
  song_count?: number;
}

export interface LibrarySong {
  id: string;
  slug: string;
  title: string;
  subtitle: string;
  composer: string;
  arranger?: string;
  genre: string; // "classical" | "romantic" | "baroque" | "ragtime_jazz" | "folk_traditional" | "seasonal" | "etude_technique" | "sight_reading"
  difficulty_level: number; // 1..18 (Piano Marvel scale)
  difficulty_tier: DifficultyTier;
  access_tier: AccessTier; // "free" | "paid"
  license_type: LicenseType; // "public_domain" | "original" | "licensed"
  public_domain_source?: string; // e.g. "Public Domain — J.S. Bach (1725)"
  musicxml_url: string; // local /library/*.mxl or /musicxml/library/*.musicxml or remote URL or /api/library-catalog/[id]/musicxml
  musicxml_content?: string | null;
  tempo_bpm: number;
  time_signature: string;
  key_signature: string;
  measures_count: number;
  duration_sec?: number;
  video_url?: string | null;
  audio_url?: string | null;
  backing_style: BackingStyle;
  cover_image: string;
  collection_slugs: string[];
  tags: string[];
  external_source_id?: string | null;
  rating: number;
  is_new: boolean;
  is_featured: boolean;
  published: boolean;
  created_at?: string;
  updated_at?: string;
}

export interface LibrarySyncSource {
  id: string;
  name: string;
  source_type: "public_domain_feed" | "external_supabase" | "custom_cms" | "builtin_seed";
  feed_url: string;
  is_active: boolean;
  last_synced_at?: string | null;
  songs_synced: number;
}

export interface LessonScoreRecord {
  lesson_uid: string;
  fkid: string;
  lesson_id: string;
  category: "method_lesson" | "technique_lesson" | "library_song" | "user_sheet" | "recovery_drill";
  high_score: number;
  last_score: number;
  play_count: number;
  trophy: TrophyTier;
  completed: boolean;
  best_tempo_bpm: number;
  updated_at?: string;
}

export interface ScoreNoteEvent {
  midi: number;
  startBeat: number; // in quarter notes from start of piece
  durationBeats: number;
  measureIndex: number; // 0-based
  hand: "right" | "left";
  voice: string;
  isTieStop?: boolean;
}

export interface ScoreMeasureInfo {
  measureIndex: number; // 0-based
  measureNumber: number; // 1-based
  startBeat: number;
  durationBeats: number;
  beatsPerMeasure: number;
  beatType: number;
  chordRootMidi: number; // bass root pitch for accompaniment
  chordQuality: "major" | "minor" | "dominant7" | "diminished";
  chordNotesMidi: number[];
}

export interface PracticeSlice {
  id: string;
  label: string;
  mode: SliceMode;
  startMeasure: number; // 0-based inclusive
  endMeasure: number; // 0-based inclusive
  startBeat: number;
  endBeat: number;
}

export interface ParsedScoreTimeline {
  title: string;
  bpm: number;
  beatsPerMeasure: number;
  beatType: number;
  keyFifths: number;
  totalBeats: number;
  totalMeasures: number;
  notes: ScoreNoteEvent[];
  measures: ScoreMeasureInfo[];
  slices: {
    whole: PracticeSlice[];
    chopped: PracticeSlice[];
    minced: PracticeSlice[];
  };
}

export function computeTrophy(score: number): TrophyTier {
  if (score >= 96) return "gold";
  if (score >= 90) return "silver";
  if (score >= 80) return "bronze";
  return "none";
}
