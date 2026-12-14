/* eslint-disable @typescript-eslint/no-unused-vars */
/* eslint-disable @typescript-eslint/no-explicit-any */
"use client";

import React, { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { OpenSheetMusicDisplay } from "opensheetmusicdisplay";
import CursorControls from "@/features/components/cursorcontrols";
import { BeatCursor, type RealTimeBeatPosition } from "@/features/playback/beatcursor";
import { saveSession } from "@/datastore/sessionstorage";
import { prepareMusicXmlForOsmd } from "@/lib/musicxml/musicxmlPipeline";
import { extractMusicXmlFromMxlBuffer } from "@/lib/musicxml/buildMxl";
import {
  midiToNoteName,
  parseScoreTimeline,
} from "@/lib/musicxml/parseScoreTimeline";
import {
  syncedAccompanimentEngine,
  type MixerPreset,
  type MixerSettings,
} from "@/lib/audio/syncedAccompanimentEngine";
import { teacherVoiceTts } from "@/lib/audio/teacherVoiceTts";
import { usePlaybackStore } from "@/store/playbackStore";
import { useRecentLessons } from "@/utils/userprogress/userrecentpost";
import {
  createHandTracker,
  finalizeHandStats,
  recordHandPress,
} from "@/lib/practiceSessions/handstats";
import { useLessonPlayCount } from "@/hooks/useplaycount";
import { getSupabaseBrowserClient } from "@/lib/supabase/browserclient";
import {
  LessonVideoPanel,
  readAutoShowLessonVideo,
  writeAutoShowLessonVideo,
} from "@/components/player/LessonVideoPanel";
import { AudioMixerPopover } from "@/components/player/AudioMixerPopover";
import { VirtualPianoKeyboard } from "@/components/player/VirtualPianoKeyboard";
import { PracticeSliceBar } from "@/components/player/PracticeSliceBar";
import {
  InputSetupModal,
  readSavedInputMode,
  writeSavedInputMode,
  type AudioSpeakerMode,
  type InputModalView,
  type MidiConnectionStatus,
  type PianoInputMode,
} from "@/components/player/InputSetupModal";
import {
  MicPitchDetector,
  type MicDetectorStatus,
  type MicPitchInfo,
  type MicSensitivity,
} from "@/lib/audio/micPitchDetector";
import {
  computeTrophy,
  type BackingStyle,
  type HandMode,
  type LessonVideoChapter,
  type ParsedScoreTimeline,
  type PracticeMode,
  type PracticeSlice,
  type SliceMode,
  type TrophyTier,
} from "@/types/keynata";

interface PlayedNote {
  midi: number;
  timestamp: number;
  cursorStep: number;
  wasCorrect: boolean;
  graphicalNotes?: any[];
  /** Exact unquantized AudioContext quarter-beat when the key was struck (zero quantization). */
  exactQuarterBeat?: number;
  exactMeasureIndex?: number;
}

interface StoredLessonScore {
  lesson_uid?: string;
  fkid?: string;
  lesson_id?: string;
  category?: string;
  high_score?: number;
  last_score?: number;
  play_count?: number;
  best_tempo_bpm?: number;
  updated_at?: string;
  highScore: number;
  lastScore: number;
  playCount: number;
  trophy: TrophyTier;
  completed: boolean;
  bestTempoBpm: number;
  updatedAt?: string;
}

/** Shared OSMD + BeatCursor + synced accompaniment workspace for Method, Technique, Library, Recovery & User Sheets. */
export type LessonPracticeWorkspaceProps = {
  cdnFileName: string | null;
  externalXml: string | null;
  /** Increment when injecting new XML so OSMD remounts reliably. */
  xmlRenderKey: number;
  courseTitle: string;
  lessonSource: string;
  lessonId: string;
  displayFileName: string;
  lessonUid: string;
  sessionCategory:
    | "method_lesson"
    | "recovery_drill"
    | "technique_lesson"
    | "user_sheet"
    | "library_song";
  onPerfectScore?: (lessonId: string, fkid?: string) => void | Promise<void>;
  fkid: string;
  onPlaybackStart?: () => void;
  // Optional Piano Marvel parity metadata
  songId?: string | null;
  initialPracticeMode?: PracticeMode;
  initialSliceMode?: SliceMode;
  initialBpm?: number;
  initialBackingStyle?: BackingStyle;
  videoUrl?: string | null;
  backingAudioUrl?: string | null;
  videoDurationSec?: number;
  videoChapters?: LessonVideoChapter[];
  instructorNotes?: string;
  focusSkills?: string[];
  subtitle?: string;
  coverImage?: string;
  difficultyLabel?: string;
};

function isZipBuffer(buf: ArrayBuffer): boolean {
  if (buf.byteLength < 2) return false;
  const view = new Uint8Array(buf, 0, 2);
  return view[0] === 0x50 && view[1] === 0x4b; // "PK"
}

function buildMusicXmlCandidateUrls(
  cdnFileName: string | null,
  songId?: string | null,
): string[] {
  const candidates: string[] = [];
  if (songId) {
    candidates.push(
      `/api/library-catalog/${encodeURIComponent(songId)}/musicxml`,
    );
  }
  if (!cdnFileName) return candidates;

  const trimmed = cdnFileName.trim();
  if (!trimmed) return candidates;

  if (
    trimmed.startsWith("http://") ||
    trimmed.startsWith("https://") ||
    trimmed.startsWith("/api/")
  ) {
    candidates.push(trimmed);
    return candidates;
  }

  const cleanRel = trimmed.replace(/^\/+/, "");
  if (trimmed.startsWith("/")) {
    candidates.push(trimmed);
  } else if (
    cleanRel.startsWith("musicxml/") ||
    cleanRel.startsWith("songs/") ||
    cleanRel.startsWith("library/")
  ) {
    candidates.push(`/${cleanRel}`);
  } else {
    const isLegacyMxl =
      cleanRel.toLowerCase().endsWith(".mxl") || cleanRel.startsWith("1A/");
    candidates.push(
      ...(isLegacyMxl
        ? [`/songs/${cleanRel}`, `/musicxml/${cleanRel}`]
        : [`/musicxml/${cleanRel}`, `/songs/${cleanRel}`]),
      `/library/${cleanRel}`,
    );
  }

  // CDN fallback for legacy relative paths
  candidates.push(`https://cdn-dataforpiano.netlify.app/songs/${cleanRel}`);
  return Array.from(new Set(candidates));
}

function readLocalLessonScore(lessonUid: string): StoredLessonScore | null {
  if (typeof window === "undefined" || !lessonUid) return null;
  try {
    const raw = localStorage.getItem(`keynata_score:${lessonUid}`);
    if (raw) {
      const parsed = JSON.parse(raw) as Partial<StoredLessonScore>;
      const hs = Number(parsed.high_score ?? parsed.highScore ?? 0) || 0;
      const ls = Number(parsed.last_score ?? parsed.lastScore ?? hs) || 0;
      const pc = Number(parsed.play_count ?? parsed.playCount ?? 0) || 0;
      const bt = Number(parsed.best_tempo_bpm ?? parsed.bestTempoBpm ?? 100) || 100;
      return {
        ...parsed,
        highScore: hs,
        lastScore: ls,
        playCount: pc,
        trophy: parsed.trophy ?? computeTrophy(hs),
        completed: Boolean(parsed.completed ?? hs >= 80),
        bestTempoBpm: bt,
        updatedAt: parsed.updated_at ?? parsed.updatedAt,
      };
    }
    const legacyHigh = localStorage.getItem(`highScore:${lessonUid}`);
    const legacyLast = localStorage.getItem(`lastScore:${lessonUid}`);
    const legacyPlays = localStorage.getItem(`playCount:${lessonUid}`);
    if (legacyHigh !== null || legacyLast !== null) {
      const hs = Number(legacyHigh ?? 0) || 0;
      const ls = Number(legacyLast ?? hs) || 0;
      return {
        highScore: hs,
        lastScore: ls,
        playCount: Number(legacyPlays ?? 0) || 0,
        trophy: computeTrophy(hs),
        completed: hs >= 80,
        bestTempoBpm: 100,
      };
    }
  } catch {
    /* ignore malformed storage */
  }
  return null;
}

function writeLocalLessonScore(
  lessonUid: string,
  scoreRecord: StoredLessonScore,
): void {
  if (typeof window === "undefined" || !lessonUid) return;
  try {
    const payload: StoredLessonScore = {
      ...scoreRecord,
      lesson_uid: scoreRecord.lesson_uid ?? lessonUid,
      high_score: scoreRecord.high_score ?? scoreRecord.highScore,
      last_score: scoreRecord.last_score ?? scoreRecord.lastScore,
      play_count: scoreRecord.play_count ?? scoreRecord.playCount,
      best_tempo_bpm: scoreRecord.best_tempo_bpm ?? scoreRecord.bestTempoBpm,
      updated_at: scoreRecord.updated_at ?? scoreRecord.updatedAt ?? new Date().toISOString(),
    };
    localStorage.setItem(
      `keynata_score:${lessonUid}`,
      JSON.stringify(payload),
    );
  } catch {
    /* ignore quota errors */
  }
}

export function LessonPracticeWorkspace({
  cdnFileName,
  externalXml,
  xmlRenderKey,
  courseTitle,
  lessonSource: source,
  lessonId,
  displayFileName: fileName,
  lessonUid,
  sessionCategory,
  onPerfectScore,
  onPlaybackStart,
  fkid,
  songId = null,
  initialPracticeMode = "play",
  initialSliceMode = "whole",
  initialBpm,
  initialBackingStyle = "classical",
  videoUrl = null,
  backingAudioUrl = null,
  videoDurationSec,
  videoChapters,
  instructorNotes,
  focusSkills,
  subtitle,
  coverImage,
  difficultyLabel,
}: LessonPracticeWorkspaceProps) {
  const [uploadedMusicXML, setUploadedMusicXML] = useState<string | null>(null);
  const [uploadLoading, setUploadLoading] = useState(false);
  const [uploadError, setUploadError] = useState<string | null>(null);
  const [reloadNonce, setReloadNonce] = useState(0);

  const [scoreTimeline, setScoreTimeline] = useState<ParsedScoreTimeline | null>(
    null,
  );
  const scoreTimelineRef = useRef<ParsedScoreTimeline | null>(null);

  const containerRef = useRef<HTMLDivElement | null>(null);
  const scoreableNotesRef = useRef(0);
  const sessionStartRef = useRef<number | null>(null);
  const attemptCountRef = useRef(0);
  const osmdRef = useRef<any>(null);

  const [isPlaying, setIsPlaying] = useState(false);
  const [isPaused, setIsPaused] = useState(false);
  const isPausedRef = useRef<boolean>(false);
  const pausedQuarterRef = useRef<number | null>(null);
  const pausedBeatIdxRef = useRef<number | null>(null);
  const isStartingRef = useRef<boolean>(false);
  const pausePlaybackRef = useRef<() => void>(() => {});
  const [playIndex, setPlayIndex] = useState(0);
  const [totalSteps, setTotalSteps] = useState(0);
  const [midiOutputs, setMidiOutputs] = useState<MIDIOutput[]>([]);
  const [midiInputName, setMidiInputName] = useState<string | null>(null);
  const midiInputNameRef = useRef<string | null>(null);
  const midiInRef = useRef<MIDIInput | null>(null);
  const [currentStepNotes, setCurrentStepNotes] = useState<number[]>([]);
  const [expectedRightNotes, setExpectedRightNotes] = useState<number[]>([]);
  const [expectedLeftNotes, setExpectedLeftNotes] = useState<number[]>([]);
  const currentStepNotesRef = useRef<number[]>([]);
  const playbackMidiGuard = useRef<number>(0);
  const playModeRef = useRef<boolean>(false);

  // Scoring & Trophy State (strictly scoped to lessonUid)
  const [score, setScore] = useState<number | null>(null);
  const totalStepsRef = useRef(0);
  const correctStepsRef = useRef(0);
  const incorrectNotesRef = useRef(0);
  const scoredStepsRef = useRef<Set<number>>(new Set());
  const currentCursorStepRef = useRef<number>(0);
  const playedNotesRef = useRef<PlayedNote[]>([]);
  const activeHighlightsRef = useRef<Set<any>>(new Set());
  const beatCursorRef = useRef<BeatCursor | null>(null);
  const [currentBeatIndex, setCurrentBeatIndex] = useState<number>(0);

  const [tempo, setTempo] = useState<number>(initialBpm ?? 100);
  const tempoRef = useRef<number>(initialBpm ?? 100);
  const baseTempoRef = useRef<number>(initialBpm ?? 100);

  const rafRef = useRef<number | null>(null);
  const playbackRunIdRef = useRef<number>(0);
  const [countdown, setCountdown] = useState<number | null>(null);
  const [highScore, setHighScore] = useState<number | null>(null);
  const [lastScore, setLastScore] = useState<number | null>(null);
  const [localPlayCount, setLocalPlayCount] = useState<number>(0);
  const [trophy, setTrophy] = useState<TrophyTier>("none");
  const [showScorePopup, setShowScorePopup] = useState(false);

  const { playCount: supabasePlayCount } = useLessonPlayCount(lessonUid);
  const effectivePlayCount = Math.max(supabasePlayCount, localPlayCount);

  // Piano Marvel Player Parity States
  const [practiceMode, setPracticeMode] =
    useState<PracticeMode>(initialPracticeMode);
  const practiceModeRef = useRef<PracticeMode>(initialPracticeMode);
  const [sliceMode, setSliceMode] = useState<SliceMode>(initialSliceMode);
  const sliceModeRef = useRef<SliceMode>(initialSliceMode);
  const [activeSliceId, setActiveSliceId] = useState<string>("");
  const activeSliceIdRef = useRef<string>("");
  const sliceRangeRef = useRef<{
    startBeatIdx: number;
    endBeatIdx: number;
    startQuarter: number;
    endQuarter: number;
    startMeasure: number;
    endMeasure: number;
  }>({
    startBeatIdx: 0,
    endBeatIdx: 0,
    startQuarter: 0,
    endQuarter: 4,
    startMeasure: 0,
    endMeasure: 0,
  });

  const [loopEnabled, setLoopEnabled] = useState(false);
  const loopEnabledRef = useRef(false);
  const [sheetZoom, setSheetZoom] = useState(1.0);
  const [isFullscreen, setIsFullscreen] = useState(false);
  const [mixerOpen, setMixerOpen] = useState(false);
  const [mixer, setMixer] = useState<MixerSettings>(() =>
    syncedAccompanimentEngine.getMixer(),
  );
  const [backingStyle, setBackingStyle] =
    useState<BackingStyle>(initialBackingStyle);
  const [virtualKeysOpen, setVirtualKeysOpen] = useState(false);
  const [correctFlashNotes, setCorrectFlashNotes] = useState<number[]>([]);
  const [wrongFlashNotes, setWrongFlashNotes] = useState<number[]>([]);
  const [waitingPrompt, setWaitingPrompt] = useState<string | null>(null);

  const [dontAutoShowVideo, setDontAutoShowVideo] = useState<boolean>(
    () => !readAutoShowLessonVideo(),
  );
  // Keep initial play screen clean & uncluttered; opens Teaching Video when user clicks "Video"
  const [videoOpen, setVideoOpen] = useState<boolean>(false);

  // Input Mode (MIDI vs Audio Microphone vs On-Screen Keys) & Live Connection State
  const [inputMode, setInputMode] = useState<PianoInputMode | null>(null);
  const inputModeRef = useRef<PianoInputMode | null>(null);
  const [inputModalOpen, setInputModalOpen] = useState(false);
  const [inputModalView, setInputModalView] = useState<InputModalView>("choose");
  const [midiStatus, setMidiStatus] = useState<MidiConnectionStatus>("checking");
  const midiStatusRef = useRef<MidiConnectionStatus>("checking");
  const [midiError, setMidiError] = useState<string | null>(null);
  const [reconnectingMidi, setReconnectingMidi] = useState(false);
  const midiAccessRef = useRef<MIDIAccess | null>(null);
  const prevMidiConnectedRef = useRef<boolean>(false);

  const [micStatus, setMicStatus] = useState<MicDetectorStatus>("idle");
  const micStatusRef = useRef<MicDetectorStatus>("idle");
  const [micError, setMicError] = useState<string | null>(null);
  const [micLevel, setMicLevel] = useState(0);
  const [micPitch, setMicPitch] = useState<MicPitchInfo | null>(null);
  const [audioSpeakerMode, setAudioSpeakerMode] =
    useState<AudioSpeakerMode>("headphones");
  const audioSpeakerModeRef = useRef<AudioSpeakerMode>("headphones");
  const [micSensitivity, setMicSensitivity] = useState<MicSensitivity>("medium");
  const micSensitivityRef = useRef<MicSensitivity>("medium");
  const countdownRef = useRef<number | null>(null);
  const micDetectorRef = useRef<MicPitchDetector | null>(null);
  const customAudioElRef = useRef<HTMLAudioElement | null>(null);
  const bypassedInputPromptRef = useRef<boolean>(false);
  const pendingPlayAfterInputRef = useRef<boolean>(false);

  const waitCollectedNotesRef = useRef<Set<number>>(new Set());
  const waitBurstRef = useRef<{ beatIdx: number; startPerf: number; count: number } | null>(null);
  const lastPitchHitPerfRef = useRef<Map<number, number>>(new Map());
  const beatHitNotesRef = useRef<Map<number, Set<number>>>(new Map());
  const drawFeedbackDotRef = useRef<
    (
      osmd: any,
      midi: number,
      isCorrect: boolean,
      beat: any,
      graphicalNotes?: any[],
      realTimePos?: RealTimeBeatPosition | null,
    ) => void
  >(() => {});
  const mistakeEventsRef = useRef<
    import("@/datastore/sessionstorage").PracticeMistakeEvent[]
  >([]);
  const handTrackerRef = useRef(createHandTracker());

  const markCompleteRef = useRef<
    ((fk: string, lid: string) => Promise<void>) | undefined
  >(undefined);
  const onPerfectScoreRef = useRef(onPerfectScore);
  const { saveRecentLesson } = useRecentLessons();
  const resizeTimeoutRef = useRef<NodeJS.Timeout | null>(null);
  const xml = uploadedMusicXML;

  useEffect(() => {
    onPerfectScoreRef.current = onPerfectScore;
  }, [onPerfectScore]);

  useEffect(() => {
    practiceModeRef.current = practiceMode;
  }, [practiceMode]);

  useEffect(() => {
    loopEnabledRef.current = loopEnabled;
  }, [loopEnabled]);

  useEffect(() => {
    tempoRef.current = tempo;
    syncedAccompanimentEngine.setBpm(tempo);
  }, [tempo]);

  useEffect(() => {
    setBackingStyle(initialBackingStyle);
  }, [initialBackingStyle]);

  useEffect(() => {
    syncedAccompanimentEngine.setBackingStyle(backingStyle);
  }, [backingStyle]);

  // Subscribe to mixer updates & guarantee fresh player views never start completely muted
  useEffect(() => {
    const cur = syncedAccompanimentEngine.getMixer();
    const allMuted =
      cur.masterVolume <= 0 ||
      (cur.accompanimentVolume <= 0 &&
        cur.guidePianoVolume <= 0 &&
        cur.metronomeVolume <= 0 &&
        cur.countOffVolume <= 0);
    if (allMuted) {
      syncedAccompanimentEngine.updateMixer({
        masterVolume: cur.masterVolume > 0 ? cur.masterVolume : 85,
        accompanimentVolume: 70,
        guidePianoVolume: 75,
        metronomeVolume: 65,
        countOffVolume: 80,
        preset: "default",
      });
    }
    return syncedAccompanimentEngine.subscribeMixer((next) => {
      setMixer(next);
    });
  }, []);

  const setPausedState = useCallback((val: boolean) => {
    isPausedRef.current = val;
    setIsPaused(val);
  }, []);

  const stopPlaybackClean = useCallback(() => {
    playbackRunIdRef.current += 1;
    isStartingRef.current = false;
    syncedAccompanimentEngine.stop();
    teacherVoiceTts.stop();
    if (customAudioElRef.current) {
      customAudioElRef.current.pause();
      try {
        customAudioElRef.current.currentTime = 0;
      } catch {
        /* ignore */
      }
    }
    if (rafRef.current) {
      cancelAnimationFrame(rafRef.current);
      rafRef.current = null;
    }
    setCountdown(null);
    setWaitingPrompt(null);
    setIsPlaying(false);
    playModeRef.current = false;
    setPausedState(false);
    pausedQuarterRef.current = null;
    pausedBeatIdxRef.current = null;
    beatCursorRef.current?.stopPlayback();
    usePlaybackStore.getState().stop();
  }, [setPausedState]);

  // Cleanup audio, mic, custom backing sound, TTS & RAF on unmount
  useEffect(() => {
    return () => {
      stopPlaybackClean();
      micDetectorRef.current?.stop();
      micDetectorRef.current = null;
      if (customAudioElRef.current) {
        customAudioElRef.current.pause();
        customAudioElRef.current = null;
      }
    };
  }, [stopPlaybackClean]);

  // Stop previous lesson audio immediately whenever lesson/song route params change in-place
  useEffect(() => {
    stopPlaybackClean();
    setVideoOpen(false);
    setShowScorePopup(false);
  }, [lessonUid, cdnFileName, songId, stopPlaybackClean]);

  // Sync custom uploaded backing track volume with mixer settings
  useEffect(() => {
    if (!customAudioElRef.current) return;
    const vol = Math.max(
      0,
      Math.min(1, (mixer.masterVolume / 100) * (mixer.accompanimentVolume / 100)),
    );
    customAudioElRef.current.volume = vol;
  }, [mixer.masterVolume, mixer.accompanimentVolume]);

  useEffect(() => {
    inputModeRef.current = inputMode;
  }, [inputMode]);

  useEffect(() => {
    midiStatusRef.current = midiStatus;
  }, [midiStatus]);

  useEffect(() => {
    micStatusRef.current = micStatus;
  }, [micStatus]);

  useEffect(() => {
    countdownRef.current = countdown;
  }, [countdown]);

  useEffect(() => {
    audioSpeakerModeRef.current = audioSpeakerMode;
  }, [audioSpeakerMode]);

  useEffect(() => {
    micSensitivityRef.current = micSensitivity;
    micDetectorRef.current?.setSensitivity(micSensitivity);
  }, [micSensitivity]);

  // First-time input check: ask user MIDI vs Audio on first entry to the player
  useEffect(() => {
    const saved = readSavedInputMode();
    if (saved) {
      setInputMode(saved);
      inputModeRef.current = saved;
      if (saved === "virtual") {
        setVirtualKeysOpen(true);
      }
    } else {
      setInputModalView("choose");
      setInputModalOpen(true);
    }
  }, []);

  // Load per-lesson score (localStorage + Supabase lesson_scores)
  useEffect(() => {
    let active = true;
    const local = readLocalLessonScore(lessonUid);
    if (local) {
      setHighScore(local.highScore);
      setLastScore(local.lastScore);
      setLocalPlayCount(local.playCount);
      setTrophy(local.trophy ?? computeTrophy(local.highScore));
    } else {
      setHighScore(null);
      setLastScore(null);
      setLocalPlayCount(0);
      setTrophy("none");
    }

    (async () => {
      if (!lessonUid) return;
      try {
        const supabase = getSupabaseBrowserClient();
        const {
          data: { session },
        } = await supabase.auth.getSession();
        const user = session?.user;
        if (!user || !active) return;

        const { data, error } = await supabase
          .from("lesson_scores")
          .select("high_score, last_score, play_count, trophy")
          .eq("user_id", user.id)
          .eq("lesson_uid", lessonUid)
          .maybeSingle();

        if (!active || error || !data) return;

        const dbHigh = Number(data.high_score ?? 0);
        const dbLast = Number(data.last_score ?? 0);
        const dbPlays = Number(data.play_count ?? 0);
        const bestHigh = Math.max(local?.highScore ?? 0, dbHigh);
        const bestPlays = Math.max(local?.playCount ?? 0, dbPlays);
        const bestTrophy = computeTrophy(bestHigh);

        setHighScore(bestHigh);
        setLastScore(local ? local.lastScore : dbLast);
        setLocalPlayCount(bestPlays);
        setTrophy(bestTrophy);
      } catch {
        /* ignore if lesson_scores table is not yet provisioned */
      }
    })();

    return () => {
      active = false;
    };
  }, [lessonUid]);

  // Multi-source MusicXML loader (API -> local public paths -> CDN, handling .mxl & raw XML)
  useEffect(() => {
    if (externalXml != null && typeof externalXml === "string" && externalXml.trim()) {
      return;
    }
    if (!cdnFileName && !songId) return;

    let cancelled = false;

    async function loadScoreXml() {
      setUploadLoading(true);
      setUploadError(null);

      const candidates = buildMusicXmlCandidateUrls(cdnFileName, songId);
      let loadedXml: string | null = null;

      for (const url of candidates) {
        try {
          const res = await fetch(url, { cache: "no-store" });
          if (!res.ok) {
            continue;
          }

          const buffer = await res.arrayBuffer();
          let rawText: string;

          if (
            isZipBuffer(buffer) ||
            url.toLowerCase().endsWith(".mxl") ||
            url.toLowerCase().endsWith(".zip")
          ) {
            rawText = await extractMusicXmlFromMxlBuffer(buffer);
          } else {
            rawText = new TextDecoder().decode(buffer);
          }

          if (
            !rawText ||
            (!rawText.includes("<score-partwise") &&
              !rawText.includes("<score-timewise") &&
              !rawText.includes("<part-list"))
          ) {
            continue;
          }

          loadedXml = prepareMusicXmlForOsmd(rawText);
          break;
        } catch {
          // try next candidate
        }
      }

      if (cancelled) return;

      if (loadedXml) {
        setUploadedMusicXML(loadedXml);
      } else {
        setUploadError("Could not load sheet music.");
      }
      setUploadLoading(false);
    }

    void loadScoreXml();
    return () => {
      cancelled = true;
    };
  }, [cdnFileName, songId, externalXml, reloadNonce]);

  // External XML updates (Recovery drills / My Sheet uploads)
  useEffect(() => {
    if (externalXml == null || typeof externalXml !== "string" || !externalXml.trim()) {
      return;
    }
    setUploadError(null);
    setUploadLoading(false);
    setUploadedMusicXML(prepareMusicXmlForOsmd(externalXml));
    stopPlaybackClean();
    setPlayIndex(0);
    setCurrentBeatIndex(0);
    currentCursorStepRef.current = 0;
    setScore(null);
    setShowScorePopup(false);
    setWaitingPrompt(null);
    mistakeEventsRef.current = [];
    handTrackerRef.current = createHandTracker();
    scoredStepsRef.current.clear();
    correctStepsRef.current = 0;
    incorrectNotesRef.current = 0;
  }, [externalXml, xmlRenderKey, stopPlaybackClean]);

  // Parse timeline whenever XML updates
  useEffect(() => {
    if (!xml) {
      setScoreTimeline(null);
      scoreTimelineRef.current = null;
      return;
    }
    const parsed = parseScoreTimeline(xml, {
      title: courseTitle,
      bpm: initialBpm,
    });
    setScoreTimeline(parsed);
    scoreTimelineRef.current = parsed;

    const targetBpm = initialBpm ?? parsed.bpm ?? 100;
    baseTempoRef.current = targetBpm;
    const effectiveTempo =
      practiceModeRef.current === "learn"
        ? Math.max(45, Math.round(targetBpm * 0.8))
        : targetBpm;
    setTempo(effectiveTempo);
    tempoRef.current = effectiveTempo;

    if (!playModeRef.current) {
      const modeSlices =
        parsed.slices[sliceModeRef.current] ?? parsed.slices.whole;
      const firstSlice = modeSlices[0] ?? parsed.slices.whole[0];
      if (firstSlice) {
        setActiveSliceId(firstSlice.id);
        activeSliceIdRef.current = firstSlice.id;
      }
    }
  }, [xml, courseTitle, initialBpm]);

  // Inject OSMD highlight styles
  useEffect(() => {
    const id = "osmd-midi-highlight-styles";
    if (document.getElementById(id)) return;
    const style = document.createElement("style");
    style.id = id;
    style.innerHTML = `
      .vf-note-highlight * { fill: #D4AF37 !important; stroke: #D4AF37 !important; filter: drop-shadow(0 0 6px #D4AF37) !important; }
      .vf-note-correct * { fill: #22c55e !important; stroke: #22c55e !important; filter: drop-shadow(0 0 6px #22c55e) !important; }
      .vf-note-incorrect * { fill: #ef4444 !important; stroke: #ef4444 !important; filter: drop-shadow(0 0 6px #ef4444) !important; }
      .midi-dot { pointer-events: none; }
      .midi-ghost-note-correct { fill: rgba(34, 197, 94, 0.85); stroke: #16a34a; }
      .midi-ghost-note-incorrect { fill: rgba(239, 68, 68, 0.85); stroke: #dc2626; }
      .slice-measure-highlight { fill: rgba(212, 175, 55, 0.11); pointer-events: none; }
      .progress-bar { width: 100%; height: 9px; background: #e5e2d8; border-radius: 999px; overflow: hidden; cursor: pointer; }
      .progress-fill { height: 100%; background: linear-gradient(90deg, #B88E1E, #D4AF37); width: 0%; }
    `;
    document.head.appendChild(style);
  }, []);

  // Helper: extract hand-filtered MIDI notes at a BeatCursor index
  const getHandExpectedMidi = useCallback(
    (beatIdx: number, handOverride?: HandMode): number[] => {
      const bc = beatCursorRef.current;
      if (!bc) return [];
      const activeHand = handOverride ?? mixer.handMode;
      const handInfo = bc.getHandNotesForBeat(beatIdx);
      const staffCount = bc.getStaffCount();
      if (!handInfo || staffCount <= 1 || activeHand === "both") {
        const beat = bc.getBeatAt(beatIdx);
        if (beat?.startNotes) {
          return beat.startNotes.map((ht) => ht + 12);
        }
        if (handInfo) {
          return Array.from(new Set([...handInfo.start.left, ...handInfo.start.right]));
        }
        return [];
      }
      if (activeHand === "right") {
        return handInfo.start.right.length > 0
          ? handInfo.start.right
          : [];
      }
      return handInfo.start.left.length > 0 ? handInfo.start.left : [];
    },
    [mixer.handMode],
  );

  // Sync expected hand notes to Virtual Keyboard state
  const syncExpectedDisplayForBeat = useCallback(
    (beatIdx: number) => {
      const bc = beatCursorRef.current;
      if (!bc) return;
      const handInfo = bc.getHandNotesForBeat(beatIdx);
      const staffCount = bc.getStaffCount();
      if (handInfo && staffCount > 1) {
        setExpectedRightNotes(handInfo.start.right);
        setExpectedLeftNotes(handInfo.start.left);
      } else {
        const beat = bc.getBeatAt(beatIdx);
        const all = (beat?.startNotes ?? beat?.expectedNotes ?? []).map((ht) => ht + 12);
        setExpectedRightNotes(all);
        setExpectedLeftNotes([]);
      }
      const filtered = getHandExpectedMidi(beatIdx);
      setCurrentStepNotes(filtered);
      currentStepNotesRef.current = filtered;
    },
    [getHandExpectedMidi],
  );

  // Refresh displayed target notes when hand isolation changes
  useEffect(() => {
    if (beatCursorRef.current) {
      syncExpectedDisplayForBeat(currentCursorStepRef.current);
    }
  }, [mixer.handMode, syncExpectedDisplayForBeat]);

  // Resolve BeatCursor index bounds & SVG highlight for the active PracticeSlice
  const drawSliceSvgOverlay = useCallback(
    (startMeasure: number, endMeasure: number, isWhole: boolean) => {
      const osmd = osmdRef.current;
      const svg = osmd?.drawer?.backend?.getSvgElement?.() as
        | SVGSVGElement
        | undefined;
      if (!svg) return;
      svg.querySelectorAll(".slice-measure-highlight").forEach((el) => el.remove());
      if (isWhole) return;

      const bc = beatCursorRef.current;
      if (!bc) return;
      const total = bc.getTotalBeats();
      const measureBoxes = new Map<
        number,
        { left: number; right: number; top: number; height: number }
      >();

      for (let i = 0; i < total; i++) {
        const b = bc.getBeatAt(i);
        if (!b) continue;
        if (b.measureIndex < startMeasure || b.measureIndex > endMeasure) continue;
        if (b.measureLeft == null || b.measureRight == null) continue;
        measureBoxes.set(b.measureIndex, {
          left: b.measureLeft,
          right: b.measureRight,
          top: (b.staffEntryY ?? 10) - 8,
          height: (b.systemHeight ?? 100) + 16,
        });
      }

      for (const box of measureBoxes.values()) {
        const rect = document.createElementNS("http://www.w3.org/2000/svg", "rect");
        rect.setAttribute("x", box.left.toString());
        rect.setAttribute("y", box.top.toString());
        rect.setAttribute("width", Math.max(10, box.right - box.left).toString());
        rect.setAttribute("height", box.height.toString());
        rect.setAttribute("rx", "4");
        rect.classList.add("slice-measure-highlight");
        svg.insertBefore(rect, svg.firstChild);
      }
    },
    [],
  );

  const applyActiveSliceToCursor = useCallback(
    (slice: PracticeSlice | null) => {
      const bc = beatCursorRef.current;
      const tl = scoreTimelineRef.current;
      if (!bc) return;

      const totalBeats = bc.getTotalBeats();
      if (totalBeats === 0) return;

      if (!slice || slice.mode === "whole") {
        const firstBeat = bc.getBeatAt(0);
        const lastBeat = bc.getBeatAt(totalBeats - 1);
        const lastDurQuarters = bc.getBeatDurationInQuarters(totalBeats - 1);
        const startQ = firstBeat ? firstBeat.timestamp.RealValue * 4 : 0;
        const endQ = tl
          ? tl.totalBeats
          : lastBeat
            ? lastBeat.timestamp.RealValue * 4 + lastDurQuarters
            : 4;
        sliceRangeRef.current = {
          startBeatIdx: 0,
          endBeatIdx: totalBeats,
          startQuarter: startQ,
          endQuarter: endQ,
          startMeasure: 0,
          endMeasure: Math.max(0, (tl?.totalMeasures ?? 1) - 1),
        };
        if (!playModeRef.current) {
          bc.setPosition(0);
          setCurrentBeatIndex(0);
          currentCursorStepRef.current = 0;
          setPlayIndex(0);
          syncExpectedDisplayForBeat(0);
        }
        drawSliceSvgOverlay(0, 0, true);
        return;
      }

      let startIdx = 0;
      let foundStart = false;
      let endIdx = totalBeats;

      for (let i = 0; i < totalBeats; i++) {
        const b = bc.getBeatAt(i);
        if (!b) continue;
        if (!foundStart && b.measureIndex >= slice.startMeasure) {
          startIdx = i;
          foundStart = true;
        }
        if (b.measureIndex > slice.endMeasure) {
          endIdx = i;
          break;
        }
      }

      const startBeatObj = bc.getBeatAt(startIdx);
      const startQ = startBeatObj ? startBeatObj.timestamp.RealValue * 4 : slice.startBeat;
      const endBeatObj = bc.getBeatAt(endIdx);
      const endQ = endBeatObj
        ? endBeatObj.timestamp.RealValue * 4
        : tl?.measures[slice.endMeasure]
          ? tl.measures[slice.endMeasure].startBeat +
            tl.measures[slice.endMeasure].durationBeats
          : slice.endBeat;

      sliceRangeRef.current = {
        startBeatIdx: startIdx,
        endBeatIdx: Math.max(startIdx + 1, endIdx),
        startQuarter: startQ,
        endQuarter: Math.max(startQ + 0.5, endQ),
        startMeasure: slice.startMeasure,
        endMeasure: slice.endMeasure,
      };

      if (!playModeRef.current) {
        bc.setPosition(startIdx);
        setCurrentBeatIndex(startIdx);
        currentCursorStepRef.current = startIdx;
        setPlayIndex(startIdx);
        syncExpectedDisplayForBeat(startIdx);
      }
      drawSliceSvgOverlay(slice.startMeasure, slice.endMeasure, false);
    },
    [drawSliceSvgOverlay, syncExpectedDisplayForBeat],
  );

  // Sync sliceRangeRef whenever activeSliceId or sliceMode changes
  const activeSlice = useMemo<PracticeSlice | null>(() => {
    if (!scoreTimeline) return null;
    const list = scoreTimeline.slices[sliceMode] ?? [];
    return (
      list.find((s) => s.id === activeSliceId) ??
      list[0] ??
      scoreTimeline.slices.whole[0] ??
      null
    );
  }, [scoreTimeline, sliceMode, activeSliceId]);

  const activeSliceRef = useRef<PracticeSlice | null>(activeSlice);
  const applyActiveSliceToCursorRef = useRef(applyActiveSliceToCursor);
  const drawSliceSvgOverlayRef = useRef(drawSliceSvgOverlay);
  const syncExpectedDisplayForBeatRef = useRef(syncExpectedDisplayForBeat);

  useEffect(() => {
    sliceModeRef.current = sliceMode;
    activeSliceIdRef.current = activeSliceId;
    activeSliceRef.current = activeSlice;
    applyActiveSliceToCursorRef.current = applyActiveSliceToCursor;
    drawSliceSvgOverlayRef.current = drawSliceSvgOverlay;
    syncExpectedDisplayForBeatRef.current = syncExpectedDisplayForBeat;
  }, [
    sliceMode,
    activeSliceId,
    activeSlice,
    applyActiveSliceToCursor,
    drawSliceSvgOverlay,
    syncExpectedDisplayForBeat,
  ]);

  useEffect(() => {
    applyActiveSliceToCursor(activeSlice);
  }, [activeSlice, applyActiveSliceToCursor]);

  // ========== OSMD: full rebuild when MusicXML or Zoom changes ==========
  useEffect(() => {
    attemptCountRef.current = 0;
    if (!xml || typeof xml !== "string") return;
    if (!containerRef.current) return;

    let cancelled = false;

    try {
      if (beatCursorRef.current) {
        beatCursorRef.current.destroy();
        beatCursorRef.current = null;
      }
    } catch {
      /* ignore */
    }
    try {
      if (osmdRef.current) {
        osmdRef.current.clear?.();
        osmdRef.current = null;
      }
    } catch {
      /* ignore */
    }
    containerRef.current.innerHTML = "";

    const osmd = new OpenSheetMusicDisplay(containerRef.current, {
      backend: "svg",
      autoResize: false,
      drawingParameters: "default",
      followCursor: false,
      pageBackgroundColor: "#FFFFFF",
      drawTitle: false,
      drawSubtitle: false,
      drawComposer: false,
      drawLyricist: false,
      drawPartNames: false,
      drawPartAbbreviations: false,
      drawCredits: false,
      drawMeasureNumbers: true,
      measureNumberInterval: 4,
    });

    (async () => {
      try {
        await osmd.load(xml);
        if (cancelled) return;

        const rules = osmd.EngravingRules;
        rules.RenderPartNames = false;
        rules.RenderPartAbbreviations = false;
        rules.NewSystemAtXMLNewSystemAttribute = false;
        rules.NewPageAtXMLNewPageAttribute = false;
        rules.MinimumDistanceBetweenSystems = 7.5;
        rules.BetweenStaffDistance = 6.5;
        rules.MeasureLeftMargin = 10;
        rules.MeasureRightMargin = 10;
        rules.ClefLeftMargin = 10;
        rules.ClefRightMargin = 10;
        rules.PageLeftMargin = 2;
        rules.PageRightMargin = 2;
        rules.PageTopMargin = 2;
        rules.SystemLeftMargin = 0;
        rules.SystemRightMargin = 0;
        rules.KeyRightMargin = 6;
        rules.MinNoteDistance = 6;
        rules.VoiceSpacingMultiplierVexflow = 2.0;
        rules.LyricsYMarginToBottomLine = 0.7;
        rules.StaffHeight = 11.5;
        rules.RenderTitle = false;
        rules.RenderSubtitle = false;
        osmd.Zoom = sheetZoom;

        await osmd.render();
        if (cancelled) return;

        osmdRef.current = osmd;
        if (osmd.cursor) {
          osmd.cursor.hide();
        }

        setTimeout(() => {
          if (cancelled || !osmdRef.current) return;

          try {
            const beatCursor = new BeatCursor(osmdRef.current);
            beatCursorRef.current = beatCursor;

            const totalBeats = beatCursor.getTotalBeats();
            setTotalSteps(totalBeats);
            totalStepsRef.current = totalBeats;

            const tl = scoreTimelineRef.current;
            const sm = sliceModeRef.current;
            const currentSlice = tl
              ? (tl.slices[sm].find((s) => s.id === activeSliceIdRef.current) ??
                  tl.slices[sm][0] ??
                  tl.slices.whole[0] ??
                  null)
              : null;
            applyActiveSliceToCursorRef.current(currentSlice);
          } catch (error) {
            console.warn("Failed to create BeatCursor:", error);
          }

          const svgEl = containerRef.current?.querySelector("svg");
          if (svgEl) {
            const bbox = svgEl.getBBox();
            if (bbox.height > 0) {
              svgEl.setAttribute("height", `${bbox.height + 20}`);
              svgEl.setAttribute(
                "viewBox",
                `0 0 ${svgEl.getAttribute("width")} ${bbox.height + 20}`,
              );
            }
          }
        }, 160);
      } catch (e) {
        console.warn("OSMD load/render error:", e);
        if (!cancelled) {
          setUploadError("Could not load sheet music.");
        }
      }
    })();

    let lastRenderedWidth = containerRef.current.clientWidth;

    const onResize = () => {
      const el = containerRef.current;
      if (!el) return;
      const nextWidth = Math.round(el.clientWidth);
      // Ignore vertical height changes and ~15px scrollbar toggles (e.g. showing/hiding virtual piano)
      // so OSMD doesn't unnecessarily re-render and wipe played green/red notehead highlights!
      if (nextWidth <= 0 || Math.abs(nextWidth - lastRenderedWidth) <= 24) {
        return;
      }
      if (resizeTimeoutRef.current) clearTimeout(resizeTimeoutRef.current);
      resizeTimeoutRef.current = setTimeout(() => {
        if (cancelled || !osmdRef.current || !containerRef.current) return;
        const confirmedWidth = Math.round(containerRef.current.clientWidth);
        if (
          confirmedWidth <= 0 ||
          Math.abs(confirmedWidth - lastRenderedWidth) <= 24
        ) {
          return;
        }
        lastRenderedWidth = confirmedWidth;
        try {
          osmd.render();
          requestAnimationFrame(() => {
            if (cancelled || !beatCursorRef.current || !osmdRef.current) return;
            const currentIndex = beatCursorRef.current.getCurrentIndex();
            beatCursorRef.current.destroy();
            const newCursor = new BeatCursor(osmdRef.current);
            newCursor.setPosition(currentIndex);
            beatCursorRef.current = newCursor;
            setTotalSteps(newCursor.getTotalBeats());
            syncExpectedDisplayForBeatRef.current(currentIndex);
            const curSlice = activeSliceRef.current;
            if (curSlice) {
              drawSliceSvgOverlayRef.current(
                curSlice.startMeasure,
                curSlice.endMeasure,
                curSlice.mode === "whole",
              );
            }
            // Re-draw all played dots (both green & red) at their exact unquantized real-time positions
            if (playedNotesRef.current.length > 0 && osmdRef.current) {
              activeHighlightsRef.current.clear();
              for (const pn of playedNotesRef.current) {
                const beat = newCursor.getBeatAt(pn.cursorStep);
                if (!beat) continue;
                const rtPos =
                  pn.exactQuarterBeat != null
                    ? newCursor.getRealTimePositionForQuarterBeat(pn.exactQuarterBeat)
                    : null;
                const gns = pn.wasCorrect
                  ? newCursor.findGraphicalNotesAtBeatIndex(pn.cursorStep, pn.midi)
                  : [];
                drawFeedbackDotRef.current(
                  osmdRef.current,
                  pn.midi,
                  pn.wasCorrect,
                  beat,
                  gns,
                  rtPos,
                );
              }
              newCursor.setPosition(currentIndex);
            }
          });
        } catch (e) {
          console.warn("Resize error:", e);
        }
      }, 240);
    };

    window.addEventListener("resize", onResize);
    const resizeObserver = new ResizeObserver(onResize);
    if (containerRef.current) {
      resizeObserver.observe(containerRef.current);
    }

    return () => {
      cancelled = true;
      if (resizeTimeoutRef.current) clearTimeout(resizeTimeoutRef.current);
      window.removeEventListener("resize", onResize);
      resizeObserver.disconnect();
      try {
        beatCursorRef.current?.destroy();
        beatCursorRef.current = null;
      } catch {
        /* ignore */
      }
      try {
        osmdRef.current?.clear?.();
        osmdRef.current = null;
      } catch {
        /* ignore */
      }
    };
  }, [xml, xmlRenderKey, sheetZoom]);

  // ========== MIDI SETUP & LIVE RECONNECT ==========
  const bindMidiAccess = useCallback((m: MIDIAccess) => {
    midiAccessRef.current = m;
    const outs: MIDIOutput[] = [];
    m.outputs.forEach((o) => {
      if (o.state === "connected") outs.push(o);
    });
    setMidiOutputs(outs);

    let firstInput: MIDIInput | null = null;
    let firstInputName: string | null = null;
    for (const input of m.inputs.values()) {
      if (input.state !== "connected") {
        try {
          input.onmidimessage = null;
        } catch {
          /* ignore */
        }
        continue;
      }
      if (!firstInput) {
        firstInput = input;
        firstInputName = input.name || "MIDI Keyboard";
      }
      input.onmidimessage = (ev) => {
        const [status, key, velocity] = ev.data as Uint8Array;
        const isNoteOn = (status & 0xf0) === 0x90 && velocity > 0;
        if (playbackMidiGuard.current > 0) return;
        if (isNoteOn && playModeRef.current) {
          trackAndHighlightNoteRef.current(key);
        }
      };
    }

    midiInRef.current = firstInput;
    setMidiInputName(firstInputName);
    midiInputNameRef.current = firstInputName;

    const nowConnected = Boolean(firstInput);
    const wasConnected = prevMidiConnectedRef.current;
    prevMidiConnectedRef.current = nowConnected;

    if (nowConnected) {
      setMidiStatus("connected");
      midiStatusRef.current = "connected";
      setMidiError(null);
      bypassedInputPromptRef.current = false;
    } else {
      setMidiStatus("disconnected");
      midiStatusRef.current = "disconnected";
      // If user chose MIDI and their keyboard was unplugged mid-session, pause & prompt reconnect
      if (wasConnected && inputModeRef.current === "midi") {
        if (playModeRef.current) {
          pausePlaybackRef.current();
        }
        setInputModalView("midi_disconnected");
        setInputModalOpen(true);
      }
    }
    return nowConnected;
  }, []);

  const scanMidiDevices = useCallback(
    async (manual = false): Promise<boolean> => {
      if (
        typeof navigator === "undefined" ||
        !("requestMIDIAccess" in navigator)
      ) {
        setMidiStatus("unsupported");
        midiStatusRef.current = "unsupported";
        setMidiError(
          "Your browser does not support MIDI connections. Try Chrome or Edge, or switch to Audio (Microphone).",
        );
        return false;
      }

      if (manual) {
        setReconnectingMidi(true);
        setMidiError(null);
      }

      try {
        // Request fresh access on manual reconnect so newly plugged ports are detected
        const access =
          !manual && midiAccessRef.current
            ? midiAccessRef.current
            : await navigator.requestMIDIAccess({ sysex: false });

        access.onstatechange = () => {
          bindMidiAccess(access);
        };
        const found = bindMidiAccess(access);
        if (manual && !found) {
          setMidiError(
            "Still no MIDI keyboard detected. Check your USB/Bluetooth connection and power, then try Reconnect again.",
          );
        }
        return found;
      } catch (err) {
        const msg =
          err instanceof Error && err.name === "SecurityError"
            ? "MIDI permission was blocked by the browser. Allow MIDI access in site settings and retry."
            : "Could not access MIDI devices. Check browser permissions or switch to Audio (Microphone).";
        setMidiStatus("denied");
        midiStatusRef.current = "denied";
        setMidiError(msg);
        return false;
      } finally {
        if (manual) {
          setTimeout(() => setReconnectingMidi(false), 350);
        }
      }
    },
    [bindMidiAccess],
  );

  useEffect(() => {
    void scanMidiDevices(false);
    return () => {
      try {
        if (midiInRef.current) midiInRef.current.onmidimessage = null;
        if (midiAccessRef.current) midiAccessRef.current.onstatechange = null;
      } catch {
        /* ignore */
      }
    };
  }, [scanMidiDevices]);

  // ========== MICROPHONE AUDIO PITCH INPUT ==========
  const stopMicInput = useCallback(() => {
    micDetectorRef.current?.stop();
    micDetectorRef.current = null;
    setMicLevel(0);
    setMicPitch(null);
    setMicStatus("idle");
    micStatusRef.current = "idle";
  }, []);

  const applyAudioSpeakerIsolation = useCallback((mode: AudioSpeakerMode) => {
    setAudioSpeakerMode(mode);
    audioSpeakerModeRef.current = mode;
    if (mode === "acoustic") {
      // Optional Quiet Speakers mode: mute playback speakers transiently (never persist 0% into localStorage!)
      syncedAccompanimentEngine.updateMixer(
        {
          guidePianoVolume: 0,
          accompanimentVolume: 0,
          metronomeVolume: 0,
          countOffVolume: 0,
        },
        { persist: false },
      );
    } else {
      // Full Audio (Default): keep backing track, guide piano, metronome & count-in cleanly audible
      const cur = syncedAccompanimentEngine.getMixer();
      syncedAccompanimentEngine.updateMixer({
        masterVolume: cur.masterVolume > 0 ? cur.masterVolume : 85,
        guidePianoVolume: cur.guidePianoVolume > 0 ? cur.guidePianoVolume : 75,
        accompanimentVolume:
          cur.accompanimentVolume > 0 ? cur.accompanimentVolume : 70,
        metronomeVolume: cur.metronomeVolume > 0 ? cur.metronomeVolume : 65,
        countOffVolume: cur.countOffVolume > 0 ? cur.countOffVolume : 80,
      });
    }
  }, []);

  const startMicInput = useCallback(async (): Promise<boolean> => {
    if (!micDetectorRef.current) {
      micDetectorRef.current = new MicPitchDetector();
    }
    setMicError(null);
    const ok = await micDetectorRef.current.start({
      sensitivity: micSensitivityRef.current,
      onNoteOn: (midi) => {
        if (playModeRef.current && inputModeRef.current === "audio") {
          trackAndHighlightNoteRef.current(midi);
        }
      },
      onLevel: (lvl) => setMicLevel(lvl),
      onPitchInfo: (info) => setMicPitch(info),
      isPaused: () =>
        (typeof document !== "undefined" && document.hidden) ||
        countdownRef.current !== null ||
        syncedAccompanimentEngine.getStatus() === "counting_in",
      getExpectedNotes: () => {
        const bc = beatCursorRef.current;
        if (!bc || !playModeRef.current) return currentStepNotesRef.current;
        const curIdx = bc.getCurrentIndex();
        const combined = new Set<number>();
        for (const offset of [0, 1]) {
          const idx = curIdx + offset;
          if (idx >= 0 && idx < bc.getTotalBeats()) {
            const b = bc.getBeatAt(idx);
            if (b?.isNoteStart) {
              for (const m of getHandExpectedMidi(idx)) combined.add(m);
            }
          }
        }
        return combined.size > 0
          ? Array.from(combined)
          : currentStepNotesRef.current;
      },
      onStatusChange: (status, message) => {
        setMicStatus(status);
        micStatusRef.current = status;
        if (message) setMicError(message);
        if (
          (status === "error" || status === "denied") &&
          inputModeRef.current === "audio"
        ) {
          setInputModalView("audio_disconnected");
          setInputModalOpen(true);
        }
      },
    });
    if (ok) {
      bypassedInputPromptRef.current = false;
      applyAudioSpeakerIsolation(audioSpeakerModeRef.current);
    }
    return ok;
  }, [applyAudioSpeakerIsolation, getHandExpectedMidi]);

  // ========== FULLSCREEN HELPERS (AUTO-FULLSCREEN ON PLAY) ==========
  const enterFullscreen = useCallback(() => {
    setIsFullscreen(true);
    if (
      typeof document !== "undefined" &&
      !document.fullscreenElement &&
      typeof document.documentElement.requestFullscreen === "function"
    ) {
      void document.documentElement.requestFullscreen().catch(() => {
        /* Immersive CSS full-viewport mode remains active even if native Fullscreen API is blocked */
      });
    }
  }, []);

  const exitFullscreen = useCallback(() => {
    setIsFullscreen(false);
    if (
      typeof document !== "undefined" &&
      document.fullscreenElement &&
      typeof document.exitFullscreen === "function"
    ) {
      void document.exitFullscreen().catch(() => {
        /* ignore */
      });
    }
  }, []);

  const toggleFullscreen = useCallback(() => {
    if (isFullscreen) {
      exitFullscreen();
    } else {
      enterFullscreen();
    }
  }, [enterFullscreen, exitFullscreen, isFullscreen]);

  // Keep React fullscreen state synced if user exits native browser fullscreen via Esc
  useEffect(() => {
    if (typeof document === "undefined") return;
    const onFsChange = () => {
      if (!document.fullscreenElement) {
        setIsFullscreen(false);
      }
    };
    document.addEventListener("fullscreenchange", onFsChange);
    return () => document.removeEventListener("fullscreenchange", onFsChange);
  }, []);

  // ========== PLAYBACK & WAIT MODE ENGINE ==========
  const clearAllTracking = useCallback(() => {
    playedNotesRef.current = [];
    waitCollectedNotesRef.current.clear();
    waitBurstRef.current = null;
    lastPitchHitPerfRef.current.clear();
    beatHitNotesRef.current.clear();
    handTrackerRef.current = createHandTracker();
    activeHighlightsRef.current.forEach((element) => {
      try {
        if (element.parentNode) element.parentNode.removeChild(element);
      } catch {
        /* ignore */
      }
    });
    activeHighlightsRef.current.clear();
  }, []);

  const flashVirtualKey = useCallback((midi: number, isCorrect: boolean) => {
    if (isCorrect) {
      setCorrectFlashNotes((prev) =>
        prev.includes(midi) ? prev : [...prev, midi],
      );
      setTimeout(() => {
        setCorrectFlashNotes((prev) => prev.filter((m) => m !== midi));
      }, 320);
    } else {
      setWrongFlashNotes((prev) =>
        prev.includes(midi) ? prev : [...prev, midi],
      );
      setTimeout(() => {
        setWrongFlashNotes((prev) => prev.filter((m) => m !== midi));
      }, 360);
    }
  }, []);

  const findNextWaitBeat = useCallback(
    (fromIndex: number, endBeatIdx: number): number | null => {
      for (let i = fromIndex; i < endBeatIdx; i++) {
        const b = beatCursorRef.current?.getBeatAt(i);
        if (!b?.isNoteStart) continue;
        const notes = getHandExpectedMidi(i);
        if (notes.length > 0) return i;
      }
      return null;
    },
    [getHandExpectedMidi],
  );

  const handleEndOfPiece = useCallback(async () => {
    playbackRunIdRef.current += 1;
    isStartingRef.current = false;
    syncedAccompanimentEngine.stop();
    if (customAudioElRef.current) {
      customAudioElRef.current.pause();
      customAudioElRef.current.currentTime = 0;
    }
    setIsPlaying(false);
    playModeRef.current = false;
    setPausedState(false);
    pausedQuarterRef.current = null;
    pausedBeatIdxRef.current = null;
    setCountdown(null);
    setWaitingPrompt(null);

    if (rafRef.current) {
      cancelAnimationFrame(rafRef.current);
      rafRef.current = null;
    }

    beatCursorRef.current?.stopPlayback();

    const correct = correctStepsRef.current;
    const incorrect = incorrectNotesRef.current;
    const scoreable = scoreableNotesRef.current;

    let finalScore = 0;
    if (scoreable > 0) {
      const precision =
        correct + incorrect > 0 ? correct / (correct + incorrect) : 0;
      const recall = correct / scoreable;
      finalScore = Math.round(precision * recall * 100);
    }

    const earnedTrophy = computeTrophy(finalScore);
    const prevRecord = readLocalLessonScore(lessonUid);
    const nextHigh = Math.max(prevRecord?.highScore ?? 0, finalScore);
    const nextPlayCount = (prevRecord?.playCount ?? 0) + 1;
    const nextTrophy = computeTrophy(nextHigh);
    const nextCompleted = (prevRecord?.completed ?? false) || finalScore >= 80;

    setScore(finalScore);
    setLastScore(finalScore);
    setHighScore(nextHigh);
    setLocalPlayCount(nextPlayCount);
    setTrophy(nextTrophy);
    // Automatically exit fullscreen when the piece completes so the learner immediately sees
    // the creative inline Trophy Reveal AND their green/red annotated sheet music below!
    exitFullscreen();
    setShowScorePopup(true);
    if (typeof window !== "undefined") {
      window.scrollTo({ top: 0, behavior: "smooth" });
    }

    writeLocalLessonScore(lessonUid, {
      lesson_uid: lessonUid,
      fkid: fkid || "1",
      lesson_id: lessonId || "0",
      category: sessionCategory,
      highScore: nextHigh,
      lastScore: finalScore,
      playCount: nextPlayCount,
      trophy: nextTrophy,
      completed: nextCompleted,
      bestTempoBpm: Math.max(prevRecord?.bestTempoBpm ?? 0, tempoRef.current),
      updatedAt: new Date().toISOString(),
    });

    // Persist to Supabase `lesson_scores`
    try {
      const supabase = getSupabaseBrowserClient();
      const {
        data: { session },
      } = await supabase.auth.getSession();
      const user = session?.user;
      if (user && lessonUid) {
        await supabase.from("lesson_scores").upsert(
          {
            user_id: user.id,
            lesson_uid: lessonUid,
            fkid: fkid || "1",
            lesson_id: lessonId || "0",
            category: sessionCategory,
            high_score: nextHigh,
            last_score: finalScore,
            play_count: nextPlayCount,
            trophy: nextTrophy,
            completed: nextCompleted,
            best_tempo_bpm: Math.max(
              prevRecord?.bestTempoBpm ?? 0,
              tempoRef.current,
            ),
            updated_at: new Date().toISOString(),
          },
          { onConflict: "user_id,lesson_uid" },
        );
      }
    } catch {
      /* gracefully ignore if offline or table missing */
    }

    // Unlock / complete in Method or Technique progress when passing score (>= 80% Bronze+)
    if (
      finalScore >= 80 &&
      sessionCategory !== "recovery_drill" &&
      sessionCategory !== "user_sheet" &&
      sessionCategory !== "library_song"
    ) {
      try {
        await onPerfectScoreRef.current?.(lessonId || "0", fkid ?? "1");
      } catch {
        /* ignore */
      }
    }

    const endTime = Date.now();
    const startTime = sessionStartRef.current ?? endTime;
    const durationSec = Math.max(1, Math.round((endTime - startTime) / 1000));
    const accuracy =
      scoreableNotesRef.current > 0
        ? Math.round(
            (correctStepsRef.current / scoreableNotesRef.current) * 100,
          )
        : 0;

    const handStats = beatCursorRef.current
      ? finalizeHandStats(handTrackerRef.current, beatCursorRef.current)
      : null;

    saveSession({
      id: crypto.randomUUID(),
      startedAt: startTime,
      endedAt: endTime,
      durationSec,
      sessionCategory,
      lessonFile: fileName || undefined,
      tempoBpm: tempoRef.current,
      lesson: {
        uid: lessonUid,
        id: lessonId,
        title: courseTitle,
        source,
      },
      performance: {
        attempts: Math.max(1, attemptCountRef.current),
        score: finalScore,
        accuracy,
        correctNotes: correctStepsRef.current,
        incorrectNotes: incorrectNotesRef.current,
        totalScoreable: scoreableNotesRef.current,
      },
      mistakeEvents: [...mistakeEventsRef.current],
      progressMetrics: handStats ? { handStats } : undefined,
    });

    if (
      sessionCategory === "method_lesson" ||
      sessionCategory === "technique_lesson"
    ) {
      const resolvedImage =
        coverImage ||
        (sessionCategory === "technique_lesson"
          ? "/Techniques.png"
          : "/piano.jpg");
      void saveRecentLesson({
        lesson_id: lessonId,
        lesson_title: courseTitle,
        file: fileName,
        unit_id: lessonId,
        fkid,
        source,
        course_title: courseTitle,
        image_url: resolvedImage,
        category: sessionCategory,
        progress: finalScore,
        isCompleted: finalScore >= 80,
      });
    }
  }, [
    courseTitle,
    coverImage,
    exitFullscreen,
    fileName,
    fkid,
    lessonId,
    lessonUid,
    saveRecentLesson,
    sessionCategory,
    setPausedState,
    source,
  ]);

  const startRafSyncLoop = useCallback(
    (
      runId: number,
      startBeatIdx: number,
      endBeatIdx: number,
      endQuarter: number,
      onLoopRestart: () => void,
    ) => {
      if (rafRef.current) {
        cancelAnimationFrame(rafRef.current);
        rafRef.current = null;
      }

      const tick = () => {
        if (playbackRunIdRef.current !== runId || !playModeRef.current) {
          rafRef.current = null;
          return;
        }

        const engineStatus = syncedAccompanimentEngine.getStatus();
        if (engineStatus === "stopped" || engineStatus === "paused") {
          rafRef.current = null;
          return;
        }
        if (engineStatus === "counting_in") {
          rafRef.current = requestAnimationFrame(tick);
          return;
        }

        const currentQBeat = syncedAccompanimentEngine.getCurrentQuarterBeat();
        if (currentQBeat >= endQuarter - 0.015) {
          rafRef.current = null;
          if (loopEnabledRef.current) {
            onLoopRestart();
          } else {
            void handleEndOfPiece();
          }
          return;
        }

        const cursor = beatCursorRef.current;
        if (cursor) {
          const liveRange = sliceRangeRef.current;
          const activeStartIdx =
            liveRange.endBeatIdx > liveRange.startBeatIdx
              ? liveRange.startBeatIdx
              : startBeatIdx;
          const activeEndIdx =
            liveRange.endBeatIdx > liveRange.startBeatIdx
              ? liveRange.endBeatIdx
              : endBeatIdx;
          let targetIdx = currentCursorStepRef.current;
          const clampedStart = Math.max(0, activeStartIdx);
          const clampedEnd = Math.min(cursor.getTotalBeats(), activeEndIdx);

          // Find exact beat matching the audio clock (zero cumulative drift)
          for (let i = clampedStart; i < clampedEnd; i++) {
            const b = cursor.getBeatAt(i);
            if (!b) continue;
            const bQuarter = b.timestamp.RealValue * 4;
            if (bQuarter <= currentQBeat + 0.012) {
              targetIdx = i;
            } else {
              break;
            }
          }

          // Glide the visual playhead continuously in real time (60fps, zero quarter-note stepping)
          cursor.setContinuousQuarterBeat(currentQBeat);

          const prevIdx = currentCursorStepRef.current;
          if (targetIdx !== prevIdx && targetIdx >= clampedStart && targetIdx < clampedEnd) {
            currentCursorStepRef.current = targetIdx;
            setCurrentBeatIndex(targetIdx);
            setPlayIndex(targetIdx);
            syncExpectedDisplayForBeat(targetIdx);
            cursor.setDefaultColor(targetIdx);
          }
        }

        rafRef.current = requestAnimationFrame(tick);
      };

      rafRef.current = requestAnimationFrame(tick);
    },
    [handleEndOfPiece, syncExpectedDisplayForBeat],
  );

  const startSyncedPlayback = useCallback(
    async (withCountIn: boolean) => {
      const runId = ++playbackRunIdRef.current;

      let bc = beatCursorRef.current;
      if (!bc) {
        for (let w = 0; w < 10 && !beatCursorRef.current; w++) {
          if (playbackRunIdRef.current !== runId) return;
          await new Promise<void>((resolve) => setTimeout(resolve, 50));
        }
        if (playbackRunIdRef.current !== runId) return;
        bc = beatCursorRef.current;
      }

      const tl = scoreTimelineRef.current;
      if (!bc && !tl) return;

      // Always ensure sliceRangeRef reflects the full loaded timeline before starting playback
      // so stale initial defaults (endQuarter: 4) can NEVER prematurely exit a piece!
      if (
        bc &&
        (sliceRangeRef.current.endBeatIdx === 0 ||
          (sliceModeRef.current === "whole" &&
            tl &&
            sliceRangeRef.current.endQuarter < tl.totalBeats - 0.25))
      ) {
        applyActiveSliceToCursorRef.current(activeSliceRef.current);
      }

      const fallbackSlice = activeSliceRef.current;
      const {
        startBeatIdx,
        endBeatIdx,
        startQuarter,
        endQuarter,
      } = bc
        ? sliceRangeRef.current
        : {
            startBeatIdx: 0,
            endBeatIdx: 0,
            startQuarter: fallbackSlice ? fallbackSlice.startBeat : 0,
            endQuarter: fallbackSlice
              ? fallbackSlice.endBeat
              : Math.max(0.5, tl?.totalBeats ?? 4),
          };

      clearAllTracking();
      mistakeEventsRef.current = [];
      attemptCountRef.current += 1;

      if (bc) {
        bc.setPosition(startBeatIdx);
        setCurrentBeatIndex(startBeatIdx);
        currentCursorStepRef.current = startBeatIdx;
        setPlayIndex(startBeatIdx);
        syncExpectedDisplayForBeat(startBeatIdx);
      }

      // Compute scoreable beats inside active slice for active hand
      let scoreableCount = 0;
      if (bc) {
        for (let i = startBeatIdx; i < endBeatIdx; i++) {
          const beat = bc.getBeatAt(i);
          if (beat?.isNoteStart && getHandExpectedMidi(i).length > 0) {
            scoreableCount++;
          }
        }
      } else if (tl) {
        scoreableCount = tl.notes.filter(
          (n) =>
            !n.isTieStop &&
            n.startBeat >= startQuarter - 0.01 &&
            n.startBeat < endQuarter - 0.01,
        ).length;
      }

      totalStepsRef.current = bc
        ? Math.max(1, endBeatIdx - startBeatIdx)
        : Math.max(1, scoreableCount);
      scoreableNotesRef.current = scoreableCount;
      correctStepsRef.current = 0;
      incorrectNotesRef.current = 0;
      scoredStepsRef.current.clear();

      setShowScorePopup(false);
      setScore(null);
      setPausedState(false);
      pausedQuarterRef.current = null;
      pausedBeatIdxRef.current = null;
      setIsPlaying(true);
      playModeRef.current = true;
      sessionStartRef.current = Date.now();

      // PRACTICE MODE (Wait Mode)
      if (practiceModeRef.current === "practice" && bc) {
        syncedAccompanimentEngine.stop();
        setCountdown(null);
        bc.startPlayback();
        const firstWait = findNextWaitBeat(startBeatIdx, endBeatIdx);
        if (firstWait === null) {
          void handleEndOfPiece();
          return;
        }
        bc.setPosition(firstWait);
        bc.setDefaultColor(firstWait);
        setCurrentBeatIndex(firstWait);
        currentCursorStepRef.current = firstWait;
        setPlayIndex(firstWait);
        syncExpectedDisplayForBeat(firstWait);
        waitCollectedNotesRef.current.clear();
        const firstExpected = getHandExpectedMidi(firstWait);
        const names = firstExpected.map(midiToNoteName);
        setWaitingPrompt(`Play ${names.join(" + ")}`);
        if (!midiInputNameRef.current && inputModeRef.current !== "audio") {
          setVirtualKeysOpen(true);
        }
        // In Acoustic Audio Mic mode, NEVER play the answer note out of the laptop speakers (prevents mic self-trigger!)
        if (
          firstExpected.length > 0 &&
          !(
            inputModeRef.current === "audio" &&
            audioSpeakerModeRef.current === "acoustic"
          )
        ) {
          void syncedAccompanimentEngine.playUserNote(firstExpected[0], 0.35);
        }
        return;
      }

      // LEARN & PLAY MODES: Single-clock AudioContext master clock
      setWaitingPrompt(null);
      if (rafRef.current) {
        cancelAnimationFrame(rafRef.current);
        rafRef.current = null;
      }

      const fallbackTl =
        tl ??
        parseScoreTimeline("", { title: courseTitle, bpm: tempoRef.current });

      try {
        await syncedAccompanimentEngine.start({
          timeline: fallbackTl,
          bpm: tempoRef.current,
          startBeat: startQuarter,
          endBeat: endQuarter,
          countInEnabled: withCountIn,
          backingStyle,
          handMode: mixer.handMode,
          onCountInTick: (remaining) => {
            if (playbackRunIdRef.current !== runId) return;
            setCountdown(remaining);
          },
          onPlaybackStart: () => {
            if (playbackRunIdRef.current !== runId) return;
            beatCursorRef.current?.startPlayback();
            beatCursorRef.current?.setDefaultColor(startBeatIdx);
            if (backingAudioUrl) {
              try {
                if (!customAudioElRef.current || customAudioElRef.current.src !== backingAudioUrl) {
                  customAudioElRef.current = new Audio(backingAudioUrl);
                }
                const el = customAudioElRef.current;
                el.currentTime = Math.max(0, (startQuarter * 60) / Math.max(40, tempoRef.current));
                const liveMixer = syncedAccompanimentEngine.getMixer();
                el.volume = Math.max(
                  0,
                  Math.min(1, (liveMixer.masterVolume / 100) * (liveMixer.accompanimentVolume / 100)),
                );
                void el.play().catch(() => {});
              } catch {
                /* ignore audio play errors */
              }
            }
          },
        });
      } catch (err) {
        console.warn("Synced playback start failed:", err);
        if (playbackRunIdRef.current === runId) {
          syncedAccompanimentEngine.stop();
          setCountdown(null);
          setWaitingPrompt(null);
          setIsPlaying(false);
          playModeRef.current = false;
          beatCursorRef.current?.stopPlayback();
        }
        return;
      }

      if (playbackRunIdRef.current !== runId || !playModeRef.current) {
        return;
      }

      startRafSyncLoop(runId, startBeatIdx, endBeatIdx, endQuarter, () => {
        void startSyncedPlayback(false);
      });
    },
    [
      backingAudioUrl,
      backingStyle,
      clearAllTracking,
      courseTitle,
      findNextWaitBeat,
      getHandExpectedMidi,
      handleEndOfPiece,
      mixer.handMode,
      setPausedState,
      startRafSyncLoop,
      syncExpectedDisplayForBeat,
    ],
  );

  const resumeSyncedPlayback = useCallback(async () => {
    const runId = ++playbackRunIdRef.current;
    const bc = beatCursorRef.current;
    const tl = scoreTimelineRef.current;
    if (!bc && !tl) return;

    const fallbackSlice = activeSliceRef.current;
    const { startBeatIdx, endBeatIdx, startQuarter, endQuarter } = bc
      ? sliceRangeRef.current
      : {
          startBeatIdx: 0,
          endBeatIdx: 0,
          startQuarter: fallbackSlice ? fallbackSlice.startBeat : 0,
          endQuarter: fallbackSlice
            ? fallbackSlice.endBeat
            : Math.max(0.5, tl?.totalBeats ?? 4),
        };

    // Ensure scoreable count is populated even if user seeked via progress bar before first Play
    if (scoreableNotesRef.current === 0) {
      let scoreableCount = 0;
      if (bc) {
        for (let i = startBeatIdx; i < endBeatIdx; i++) {
          const beat = bc.getBeatAt(i);
          if (beat?.isNoteStart && getHandExpectedMidi(i).length > 0) {
            scoreableCount++;
          }
        }
      } else if (tl) {
        scoreableCount = tl.notes.filter(
          (n) =>
            !n.isTieStop &&
            n.startBeat >= startQuarter - 0.01 &&
            n.startBeat < endQuarter - 0.01,
        ).length;
      }
      scoreableNotesRef.current = scoreableCount;
      totalStepsRef.current = bc
        ? Math.max(1, endBeatIdx - startBeatIdx)
        : Math.max(1, scoreableCount);
    }

    if (!sessionStartRef.current) {
      sessionStartRef.current = Date.now();
    }

    setShowScorePopup(false);
    setCountdown(null);
    setPausedState(false);
    setIsPlaying(true);
    playModeRef.current = true;

    // WAIT MODE RESUME: restore exact paused beat without losing score/highlights
    if (practiceModeRef.current === "practice" && bc) {
      syncedAccompanimentEngine.stop();
      const targetIdx = Math.max(
        startBeatIdx,
        Math.min(
          Math.max(startBeatIdx, endBeatIdx - 1),
          pausedBeatIdxRef.current ?? currentCursorStepRef.current,
        ),
      );
      const resumeWait = findNextWaitBeat(targetIdx, endBeatIdx);
      if (resumeWait === null) {
        void handleEndOfPiece();
        return;
      }
      bc.startPlayback();
      bc.setPosition(resumeWait);
      bc.setDefaultColor(resumeWait);
      setCurrentBeatIndex(resumeWait);
      currentCursorStepRef.current = resumeWait;
      setPlayIndex(resumeWait);
      syncExpectedDisplayForBeat(resumeWait);
      const expected = getHandExpectedMidi(resumeWait);
      setWaitingPrompt(`Play ${expected.map(midiToNoteName).join(" + ")}`);
      return;
    }

    // LEARN & PLAY MODE RESUME: pick up cleanly at exact paused quarter beat with zero count-in
    setWaitingPrompt(null);
    const resumeQuarter = Math.max(
      startQuarter,
      Math.min(
        endQuarter - 0.04,
        pausedQuarterRef.current ?? syncedAccompanimentEngine.getPausedBeatOffset(),
      ),
    );
    const fallbackTl =
      tl ??
      parseScoreTimeline("", { title: courseTitle, bpm: tempoRef.current });

    try {
      const resumed = await syncedAccompanimentEngine.resume({
        bpm: tempoRef.current,
        backingStyle,
        handMode: mixer.handMode,
        fromBeat: resumeQuarter,
        endBeat: endQuarter,
      });

      if (playbackRunIdRef.current !== runId || !playModeRef.current) return;

      if (!resumed) {
        await syncedAccompanimentEngine.start({
          timeline: fallbackTl,
          bpm: tempoRef.current,
          startBeat: resumeQuarter,
          endBeat: endQuarter,
          countInEnabled: false,
          backingStyle,
          handMode: mixer.handMode,
        });
      }
    } catch (err) {
      console.warn("Synced playback resume failed:", err);
      if (playbackRunIdRef.current === runId) {
        stopPlaybackClean();
      }
      return;
    }

    if (playbackRunIdRef.current !== runId || !playModeRef.current) return;

    beatCursorRef.current?.startPlayback();
    beatCursorRef.current?.setDefaultColor(currentCursorStepRef.current);

    if (backingAudioUrl) {
      try {
        if (!customAudioElRef.current || customAudioElRef.current.src !== backingAudioUrl) {
          customAudioElRef.current = new Audio(backingAudioUrl);
        }
        const el = customAudioElRef.current;
        el.currentTime = Math.max(
          0,
          (resumeQuarter * 60) / Math.max(40, tempoRef.current),
        );
        const liveMixer = syncedAccompanimentEngine.getMixer();
        el.volume = Math.max(
          0,
          Math.min(
            1,
            (liveMixer.masterVolume / 100) * (liveMixer.accompanimentVolume / 100),
          ),
        );
        void el.play().catch(() => {});
      } catch {
        /* ignore audio play errors */
      }
    }

    startRafSyncLoop(runId, startBeatIdx, endBeatIdx, endQuarter, () => {
      void startSyncedPlayback(false);
    });
  }, [
    backingAudioUrl,
    backingStyle,
    courseTitle,
    findNextWaitBeat,
    getHandExpectedMidi,
    handleEndOfPiece,
    mixer.handMode,
    setPausedState,
    startRafSyncLoop,
    startSyncedPlayback,
    stopPlaybackClean,
    syncExpectedDisplayForBeat,
  ]);

  const launchPlaybackNow = useCallback(
    (forceFresh = false) => {
      pendingPlayAfterInputRef.current = false;
      teacherVoiceTts.stop();
      setVideoOpen(false);
      enterFullscreen();
      onPlaybackStart?.();
      if (!forceFresh && isPausedRef.current) {
        void resumeSyncedPlayback();
      } else {
        setPausedState(false);
        pausedQuarterRef.current = null;
        pausedBeatIdxRef.current = null;
        void startSyncedPlayback(true);
      }
    },
    [
      enterFullscreen,
      onPlaybackStart,
      resumeSyncedPlayback,
      setPausedState,
      startSyncedPlayback,
    ],
  );

  const startPlayback = useCallback(async () => {
    if (isStartingRef.current || playModeRef.current) return;
    isStartingRef.current = true;
    try {
      const mode = inputModeRef.current;

      // 1. If user hasn't picked MIDI vs Audio yet, ask first
      if (!mode) {
        pendingPlayAfterInputRef.current = true;
        setInputModalView("choose");
        setInputModalOpen(true);
        return;
      }

      // 2. If MIDI is selected but NOT connected (and user hasn't chosen "Continue without MIDI"), prompt reconnect
      if (
        mode === "midi" &&
        midiStatusRef.current !== "connected" &&
        !bypassedInputPromptRef.current
      ) {
        const found = await scanMidiDevices(false);
        if (!found) {
          pendingPlayAfterInputRef.current = true;
          setInputModalView("midi_disconnected");
          setInputModalOpen(true);
          return;
        }
      }

      // 3. If Audio (Mic) is selected and not connected yet, request/connect mic first
      if (
        mode === "audio" &&
        micStatusRef.current !== "connected" &&
        !bypassedInputPromptRef.current
      ) {
        const ok = await startMicInput();
        if (!ok) {
          pendingPlayAfterInputRef.current = true;
          setInputModalView("audio_disconnected");
          setInputModalOpen(true);
          return;
        }
      }

      launchPlaybackNow();
    } finally {
      isStartingRef.current = false;
    }
  }, [launchPlaybackNow, scanMidiDevices, startMicInput]);

  // Input Modal Selection Handlers
  const handleSelectMidiMode = useCallback(async () => {
    stopMicInput();
    // Restore default studio mixer volumes when leaving acoustic speaker-muted mic mode
    syncedAccompanimentEngine.applyPreset("default");
    bypassedInputPromptRef.current = false;
    setInputMode("midi");
    inputModeRef.current = "midi";
    writeSavedInputMode("midi");

    const connected = await scanMidiDevices(true);
    if (connected) {
      setInputModalOpen(false);
      if (pendingPlayAfterInputRef.current) {
        launchPlaybackNow();
      }
    } else {
      setInputModalView("midi_disconnected");
      setInputModalOpen(true);
    }
  }, [launchPlaybackNow, scanMidiDevices, stopMicInput]);

  const handleSelectAudioMode = useCallback(async () => {
    bypassedInputPromptRef.current = false;
    setInputMode("audio");
    inputModeRef.current = "audio";
    writeSavedInputMode("audio");

    const ok = await startMicInput();
    if (ok) {
      // Show live Piano Mic Test Tuner so the player can strike a real piano key and confirm detection!
      setInputModalView("audio_ready");
      setInputModalOpen(true);
    } else {
      setInputModalView("audio_disconnected");
      setInputModalOpen(true);
    }
  }, [startMicInput]);

  const handleConfirmAudioReady = useCallback(() => {
    setInputModalOpen(false);
    if (pendingPlayAfterInputRef.current) {
      launchPlaybackNow();
    }
  }, [launchPlaybackNow]);

  const handleSelectVirtualMode = useCallback(() => {
    stopMicInput();
    syncedAccompanimentEngine.applyPreset("default");
    bypassedInputPromptRef.current = true;
    setInputMode("virtual");
    inputModeRef.current = "virtual";
    writeSavedInputMode("virtual");
    setVirtualKeysOpen(true);
    setInputModalOpen(false);
    if (pendingPlayAfterInputRef.current) {
      launchPlaybackNow();
    }
  }, [launchPlaybackNow, stopMicInput]);

  const handleReconnectMidi = useCallback(async () => {
    const connected = await scanMidiDevices(true);
    if (connected) {
      setInputModalOpen(false);
      if (pendingPlayAfterInputRef.current) {
        launchPlaybackNow();
      }
    }
  }, [launchPlaybackNow, scanMidiDevices]);

  const handleReconnectMic = useCallback(async () => {
    const ok = await startMicInput();
    if (ok) {
      setInputModalView("audio_ready");
      setInputModalOpen(true);
    }
  }, [startMicInput]);

  const handleContinueWithoutInput = useCallback(() => {
    bypassedInputPromptRef.current = true;
    setInputModalOpen(false);
    if (pendingPlayAfterInputRef.current) {
      launchPlaybackNow();
    }
  }, [launchPlaybackNow]);

  const pausePlayback = useCallback(() => {
    playbackRunIdRef.current += 1;
    isStartingRef.current = false;

    if (rafRef.current) {
      cancelAnimationFrame(rafRef.current);
      rafRef.current = null;
    }

    const wasCountingIn =
      countdownRef.current !== null ||
      syncedAccompanimentEngine.getStatus() === "counting_in";

    // Pausing during 4-3-2-1 count-in cancels cleanly back to Ready state
    if (wasCountingIn) {
      stopPlaybackClean();
      return;
    }

    if (playModeRef.current) {
      if (practiceModeRef.current === "practice") {
        syncedAccompanimentEngine.stop();
        pausedBeatIdxRef.current = currentCursorStepRef.current;
        pausedQuarterRef.current = null;
        setWaitingPrompt(null);
      } else {
        const exactQ = syncedAccompanimentEngine.getCurrentQuarterBeat();
        syncedAccompanimentEngine.pause();
        pausedQuarterRef.current = exactQ;
        pausedBeatIdxRef.current = currentCursorStepRef.current;
        if (customAudioElRef.current) {
          customAudioElRef.current.pause();
        }
      }
      setCountdown(null);
      setIsPlaying(false);
      playModeRef.current = false;
      setPausedState(true);
      beatCursorRef.current?.stopPlayback();
      return;
    }

    // Safety silence even if already paused/stopped
    syncedAccompanimentEngine.pause();
    if (customAudioElRef.current) {
      customAudioElRef.current.pause();
    }
    setCountdown(null);
  }, [setPausedState, stopPlaybackClean]);

  useEffect(() => {
    pausePlaybackRef.current = pausePlayback;
  }, [pausePlayback]);

  // Auto-pause lesson cleanly when browser tab goes hidden or window loses visibility
  useEffect(() => {
    const handleTabPause = () => {
      if (playModeRef.current) {
        pausePlaybackRef.current();
      }
      teacherVoiceTts.stop();
    };
    const onVisibility = () => {
      if (document.visibilityState === "hidden") {
        handleTabPause();
      }
    };
    document.addEventListener("visibilitychange", onVisibility);
    window.addEventListener("keynata:visibility-pause", handleTabPause);
    return () => {
      document.removeEventListener("visibilitychange", onVisibility);
      window.removeEventListener("keynata:visibility-pause", handleTabPause);
    };
  }, []);

  const restartSection = useCallback(() => {
    stopPlaybackClean();
    launchPlaybackNow(true);
  }, [launchPlaybackNow, stopPlaybackClean]);

  // ========== REAL-TIME UNQUANTIZED NOTE TRACKING & SCORING ==========
  const trackAndHighlightNote = useCallback(
    (midi: number) => {
      const bc = beatCursorRef.current;
      if (!bc || !playModeRef.current) return;

      const nowPerf = performance.now();
      const isAudioMic = inputModeRef.current === "audio";

      // Guard ONLY against electrical key switch bounce / duplicate mic frames, NEVER quantize
      // intentional rapid 16th/32nd/64th re-strikes or arpeggios.
      const minBounceMs = isAudioMic ? 95 : 40;
      const prevSamePitchPerf = lastPitchHitPerfRef.current.get(midi);
      if (prevSamePitchPerf != null && nowPerf - prevSamePitchPerf < minBounceMs) {
        return;
      }
      lastPitchHitPerfRef.current.set(midi, nowPerf);

      const actualBeatIdx = bc.getCurrentIndex();
      const currentBeat = bc.getBeatAt(actualBeatIdx);
      if (!currentBeat) return;

      const matchExpectedNote = (
        playedMidi: number,
        expectedList: number[],
      ): number | null => {
        if (expectedList.includes(playedMidi)) return playedMidi;
        // Acoustic piano microphones occasionally emphasize the 2nd harmonic (±12 semitones)
        if (isAudioMic) {
          const octMatch = expectedList.find(
            (exp) => Math.abs(exp - playedMidi) === 12,
          );
          if (octMatch !== undefined) return octMatch;
        }
        return null;
      };

      const expectedForHand = getHandExpectedMidi(actualBeatIdx);
      const isNoteStart = currentBeat.isNoteStart === true;
      const directMatchedMidi = matchExpectedNote(midi, expectedForHand);
      const exactMatch = directMatchedMidi !== null;
      const isCorrect = exactMatch && isNoteStart;

      // WAIT MODE (Practice — transport paused waiting for student at actualBeatIdx)
      if (practiceModeRef.current === "practice") {
        // Compute unquantized visual spread when student rolls an arpeggio or plays sequential
        // notes while waiting on this beat (simultaneous notes within 28ms align as a chord;
        // sequential notes spread smoothly rightward by real elapsed time!).
        const prevBurst = waitBurstRef.current;
        if (!prevBurst || prevBurst.beatIdx !== actualBeatIdx) {
          waitBurstRef.current = { beatIdx: actualBeatIdx, startPerf: nowPerf, count: 0 };
        }
        const burst = waitBurstRef.current!;
        const elapsedBurstMs = Math.max(0, nowPerf - burst.startPerf);
        const quarterMs = (60 / Math.max(30, tempoRef.current)) * 1000;
        const nextBeatObj = bc.getBeatAt(actualBeatIdx + 1);
        const beatSpanPx =
          nextBeatObj?.staffEntryX != null &&
          currentBeat.staffEntryX != null &&
          nextBeatObj.measureIndex === currentBeat.measureIndex &&
          nextBeatObj.staffEntryX > currentBeat.staffEntryX
            ? nextBeatObj.staffEntryX - currentBeat.staffEntryX
            : currentBeat.measureRight != null && currentBeat.staffEntryX != null
              ? Math.max(18, (currentBeat.measureRight - currentBeat.staffEntryX) * 0.65)
              : 48;
        const beatDurQuarters = Math.max(0.25, bc.getBeatDurationInQuarters(actualBeatIdx));
        const gridQ = bc.getQuantizationInfo().gridQuarters;
        const elapsedQuarters = elapsedBurstMs / quarterMs;
        const quantizedElapsedQ =
          elapsedBurstMs <= 28 ? 0 : Math.round(elapsedQuarters / gridQ) * gridQ;
        const waitOffsetPx =
          quantizedElapsedQ <= 0
            ? 0
            : Math.min(beatSpanPx * 0.85, (quantizedElapsedQ / beatDurQuarters) * beatSpanPx);
        const waitRealTimePos: RealTimeBeatPosition | null =
          currentBeat.staffEntryX != null
            ? {
                x: currentBeat.staffEntryX + waitOffsetPx,
                y: currentBeat.staffEntryY ?? 0,
                systemHeight: currentBeat.systemHeight ?? 100,
                measureIndex: currentBeat.measureIndex,
                measureLeft: currentBeat.measureLeft,
                measureRight: currentBeat.measureRight,
                localFraction: 0,
                beatIndex: actualBeatIdx,
              }
            : null;
        burst.count += 1;

        const handInfo = bc.getHandNotesForBeat(actualBeatIdx);
        const pressHand = handInfo
          ? recordHandPress(
              handTrackerRef.current,
              actualBeatIdx,
              isCorrect && directMatchedMidi !== null ? directMatchedMidi : midi,
              handInfo,
            )
          : undefined;

        if (isCorrect && directMatchedMidi !== null) {
          const hitMidi = directMatchedMidi;
          waitCollectedNotesRef.current.add(hitMidi);
          flashVirtualKey(hitMidi, true);
          bc.flashCorrect();

          const graphicalNotes = bc.findGraphicalNotesAtBeatIndex(actualBeatIdx, hitMidi);
          playedNotesRef.current.push({
            midi: hitMidi,
            timestamp: Date.now(),
            cursorStep: actualBeatIdx,
            wasCorrect: true,
            graphicalNotes,
            exactQuarterBeat: currentBeat.timestamp.RealValue * 4,
            exactMeasureIndex: currentBeat.measureIndex,
          });
          drawFeedbackDot(
            osmdRef.current,
            hitMidi,
            true,
            currentBeat,
            graphicalNotes,
            waitRealTimePos,
          );

          const allHit = expectedForHand.every((exp) =>
            waitCollectedNotesRef.current.has(exp),
          );

          if (allHit) {
            if (!scoredStepsRef.current.has(actualBeatIdx)) {
              scoredStepsRef.current.add(actualBeatIdx);
              correctStepsRef.current += 1;
            }
            waitBurstRef.current = null;
            const { startBeatIdx, endBeatIdx } = sliceRangeRef.current;
            const nextWait = findNextWaitBeat(actualBeatIdx + 1, endBeatIdx);
            if (nextWait === null) {
              if (loopEnabledRef.current) {
                const loopFirst = findNextWaitBeat(startBeatIdx, endBeatIdx);
                if (loopFirst !== null) {
                  clearAllTracking();
                  bc.setPosition(loopFirst);
                  bc.setDefaultColor(loopFirst);
                  setCurrentBeatIndex(loopFirst);
                  currentCursorStepRef.current = loopFirst;
                  setPlayIndex(loopFirst);
                  syncExpectedDisplayForBeat(loopFirst);
                  const names = getHandExpectedMidi(loopFirst).map(midiToNoteName);
                  setWaitingPrompt(`Play ${names.join(" + ")}`);
                }
              } else {
                void handleEndOfPiece();
              }
            } else {
              waitCollectedNotesRef.current.clear();
              bc.setPosition(nextWait);
              bc.setDefaultColor(nextWait);
              setCurrentBeatIndex(nextWait);
              currentCursorStepRef.current = nextWait;
              setPlayIndex(nextWait);
              syncExpectedDisplayForBeat(nextWait);
              const names = getHandExpectedMidi(nextWait).map(midiToNoteName);
              setWaitingPrompt(`Play ${names.join(" + ")}`);
            }
          }
        } else {
          incorrectNotesRef.current += 1;
          flashVirtualKey(midi, false);
          bc.flashIncorrect();
          mistakeEventsRef.current.push({
            at: Date.now(),
            cursorStep: actualBeatIdx,
            expectedMidi: [...expectedForHand],
            playedMidi: midi,
            kind: "wrong_pitch",
            measureIndex: currentBeat.measureIndex,
            hand: pressHand,
          });
          playedNotesRef.current.push({
            midi,
            timestamp: Date.now(),
            cursorStep: actualBeatIdx,
            wasCorrect: false,
            graphicalNotes: [],
            exactQuarterBeat: currentBeat.timestamp.RealValue * 4,
            exactMeasureIndex: currentBeat.measureIndex,
          });
          drawFeedbackDot(osmdRef.current, midi, false, currentBeat, [], waitRealTimePos);
        }
        return;
      }

      // LEARN / PLAY MODE: ADAPTIVE MUSICAL SUBDIVISION QUANTIZATION
      // (quarter-note / easier pieces -> 16th; 16th pieces -> 32nd; 32nd+ pieces -> 64th)
      const exactQuarterBeat = syncedAccompanimentEngine.getCurrentQuarterBeat();
      const { quantizedQuarter, position: rtPos } =
        bc.getQuantizedPositionForQuarterBeat(exactQuarterBeat);
      const liveBeatIdx = rtPos?.beatIndex ?? actualBeatIdx;
      const liveBeatObj = bc.getBeatAt(liveBeatIdx) ?? currentBeat;

      const { startBeatIdx, endBeatIdx } = sliceRangeRef.current;
      const totalBeats = bc.getTotalBeats();
      const clampedMin = Math.max(0, startBeatIdx);
      const clampedMax = Math.min(totalBeats - 1, Math.max(startBeatIdx, endBeatIdx - 1));

      // Search all scoreable beats in the active slice within a real-time musical timing window
      // (±0.38 quarter beats) sorted by SMALLEST continuous time distance — works identically
      // for 4/4 whole/quarter notes AND rapid 16th/32nd/64th note runs!
      const TIMING_WINDOW_QUARTERS = 0.38;
      let matchedBeatIdx: number | null = null;
      let matchedMidi: number | null = null;
      let matchedBeatObj = liveBeatObj;
      let matchedExpected: number[] = [];
      let bestTimeDist = Infinity;

      for (let candidateIdx = clampedMin; candidateIdx <= clampedMax; candidateIdx++) {
        const candidateBeat = bc.getBeatAt(candidateIdx);
        if (!candidateBeat?.isNoteStart) continue;

        const candidateQuarter = candidateBeat.timestamp.RealValue * 4;
        const timeDist = Math.abs(candidateQuarter - exactQuarterBeat);
        if (timeDist > TIMING_WINDOW_QUARTERS) {
          if (candidateQuarter > exactQuarterBeat + TIMING_WINDOW_QUARTERS) break;
          continue;
        }
        if (timeDist >= bestTimeDist) continue;

        const candidateExpected = getHandExpectedMidi(candidateIdx);
        if (candidateExpected.length === 0) continue;

        const mHit = matchExpectedNote(midi, candidateExpected);
        if (mHit === null) continue;

        const alreadyHitNotes = beatHitNotesRef.current.get(candidateIdx);
        if (alreadyHitNotes?.has(mHit)) continue;

        bestTimeDist = timeDist;
        matchedBeatIdx = candidateIdx;
        matchedMidi = mHit;
        matchedBeatObj = candidateBeat;
        matchedExpected = candidateExpected;
      }

      if (matchedBeatIdx !== null && matchedMidi !== null) {
        const matchedHandInfo = bc.getHandNotesForBeat(matchedBeatIdx);
        if (matchedHandInfo) {
          recordHandPress(
            handTrackerRef.current,
            matchedBeatIdx,
            matchedMidi,
            matchedHandInfo,
          );
        }

        const hitSet = beatHitNotesRef.current.get(matchedBeatIdx) ?? new Set<number>();
        hitSet.add(matchedMidi);
        beatHitNotesRef.current.set(matchedBeatIdx, hitSet);

        const allExpectedHit = matchedExpected.every((exp) => hitSet.has(exp));
        if (allExpectedHit && !scoredStepsRef.current.has(matchedBeatIdx)) {
          scoredStepsRef.current.add(matchedBeatIdx);
          correctStepsRef.current += 1;
        }
        bc.flashCorrect();
        flashVirtualKey(matchedMidi, true);

        const graphicalNotes = bc.findGraphicalNotesAtBeatIndex(matchedBeatIdx, matchedMidi);
        playedNotesRef.current.push({
          midi: matchedMidi,
          timestamp: Date.now(),
          cursorStep: matchedBeatIdx,
          wasCorrect: true,
          graphicalNotes,
          exactQuarterBeat: quantizedQuarter,
          exactMeasureIndex: rtPos?.measureIndex ?? matchedBeatObj.measureIndex,
        });
        // Plot green dot at adaptive quantized grid X (16th / 32nd / 64th)
        drawFeedbackDot(
          osmdRef.current,
          matchedMidi,
          true,
          matchedBeatObj,
          graphicalNotes,
          rtPos,
        );
        return;
      }

      // Genuine wrong pitch or stray extra 16th/32nd/64th note — NEVER quantized into a chord!
      const liveHandInfo = bc.getHandNotesForBeat(liveBeatIdx);
      const pressHand = liveHandInfo
        ? recordHandPress(
            handTrackerRef.current,
            liveBeatIdx,
            midi,
            liveHandInfo,
          )
        : undefined;

      incorrectNotesRef.current += 1;
      mistakeEventsRef.current.push({
        at: Date.now(),
        cursorStep: liveBeatIdx,
        expectedMidi: [...getHandExpectedMidi(liveBeatIdx)],
        playedMidi: midi,
        kind: liveBeatObj.isNoteStart ? "wrong_pitch" : "timing_or_extra_note",
        measureIndex: rtPos?.measureIndex ?? liveBeatObj.measureIndex,
        hand: pressHand,
      });
      bc.flashIncorrect();
      flashVirtualKey(midi, false);

      playedNotesRef.current.push({
        midi,
        timestamp: Date.now(),
        cursorStep: liveBeatIdx,
        wasCorrect: false,
        graphicalNotes: [],
        exactQuarterBeat: quantizedQuarter,
        exactMeasureIndex: rtPos?.measureIndex ?? liveBeatObj.measureIndex,
      });
      // Plot red dot at adaptive quantized grid X (16th / 32nd / 64th)
      drawFeedbackDot(osmdRef.current, midi, false, liveBeatObj, [], rtPos);
    },
    [
      clearAllTracking,
      findNextWaitBeat,
      flashVirtualKey,
      getHandExpectedMidi,
      handleEndOfPiece,
      syncExpectedDisplayForBeat,
    ],
  );

  const trackAndHighlightNoteRef = useRef(trackAndHighlightNote);
  useEffect(() => {
    trackAndHighlightNoteRef.current = trackAndHighlightNote;
  }, [trackAndHighlightNote]);

  // ========== QWERTY KEYBOARD HANDLER ==========
  useEffect(() => {
    const keyToMidi: Record<string, number> = {
      a: 60,
      w: 61,
      s: 62,
      e: 63,
      d: 64,
      f: 65,
      t: 66,
      g: 67,
      y: 68,
      h: 69,
      u: 70,
      j: 71,
      k: 72,
    };

    const onKey = (ev: KeyboardEvent) => {
      const targetTag = (ev.target as HTMLElement | null)?.tagName;
      if (
        targetTag === "INPUT" ||
        targetTag === "TEXTAREA" ||
        targetTag === "SELECT"
      ) {
        return;
      }

      if (ev.code === "Space") {
        if (ev.repeat) return;
        if (videoOpen || inputModalOpen || mixerOpen) return;
        ev.preventDefault();
        if (playModeRef.current) {
          pausePlayback();
        } else {
          void startPlayback();
        }
        return;
      }

      if (ev.key === "Escape" && isFullscreen) {
        exitFullscreen();
        return;
      }

      const midiNote = keyToMidi[ev.key.toLowerCase()];
      if (midiNote && !ev.repeat) {
        ev.preventDefault();
        void syncedAccompanimentEngine.playUserNote(midiNote, 0.45);
        if (playModeRef.current) {
          trackAndHighlightNoteRef.current(midiNote);
        }
      }
    };

    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [
    exitFullscreen,
    inputModalOpen,
    isFullscreen,
    mixerOpen,
    pausePlayback,
    startPlayback,
    videoOpen,
  ]);

  // Virtual Piano Key Click
  const handleVirtualKeyPlay = useCallback((midi: number) => {
    void syncedAccompanimentEngine.playUserNote(midi, 0.45);
    if (playModeRef.current) {
      trackAndHighlightNoteRef.current(midi);
    }
  }, []);

  // Practice mode switch handler
  const handlePracticeModeChange = useCallback(
    (nextMode: PracticeMode) => {
      stopPlaybackClean();
      setPracticeMode(nextMode);
      if (nextMode === "learn") {
        const slower = Math.max(45, Math.round(baseTempoRef.current * 0.8));
        setTempo(slower);
      } else if (nextMode === "play") {
        setTempo(baseTempoRef.current);
      }
    },
    [stopPlaybackClean],
  );

  const handleSliceModeChange = useCallback(
    (mode: SliceMode) => {
      stopPlaybackClean();
      setSliceMode(mode);
      const list = scoreTimelineRef.current?.slices[mode] ?? [];
      if (list[0]) {
        setActiveSliceId(list[0].id);
      }
    },
    [stopPlaybackClean],
  );

  const handleSelectSlice = useCallback(
    (slice: PracticeSlice) => {
      stopPlaybackClean();
      setActiveSliceId(slice.id);
    },
    [stopPlaybackClean],
  );

  // Fullscreen scroll lock
  useEffect(() => {
    if (!isFullscreen) return;
    const prev = document.body.style.overflow;
    document.body.style.overflow = "hidden";
    return () => {
      document.body.style.overflow = prev;
    };
  }, [isFullscreen]);

  // Real-Time Unquantized SVG Feedback Dot Renderer (BOTH correct & mistake dots use exact real-time X!)
  function drawFeedbackDot(
    osmd: any,
    midi: number,
    isCorrect: boolean,
    beat: any,
    graphicalNotes?: any[],
    realTimePos?: RealTimeBeatPosition | null,
  ) {
    if (!osmd?.drawer?.backend) return;
    const svg = osmd.drawer.backend.getSvgElement();
    if (!svg) return;

    const graphicSheet = osmd.GraphicSheet;
    const measureList = graphicSheet?.MeasureList;
    if (!measureList?.length) return;

    const resolvedX = realTimePos?.x ?? beat?.staffEntryX;
    const resolvedMeasureIdx = realTimePos?.measureIndex ?? beat?.measureIndex ?? 0;

    if (isCorrect && graphicalNotes?.length) {
      for (const gNote of graphicalNotes) {
        const vfNote = Array.isArray(gNote?.vfnote)
          ? gNote.vfnote[0]
          : gNote?.vfnote ?? gNote?.VexFlowNote;
        const noteEl: SVGGraphicsElement | null = vfNote?.attrs?.el ?? null;
        if (!noteEl) continue;

        const notehead =
          (noteEl.querySelector(".vf-notehead") as SVGGraphicsElement) ??
          (noteEl.querySelector("path") as SVGGraphicsElement) ??
          (noteEl.querySelector("use") as SVGGraphicsElement);

        const bbox = (notehead ?? noteEl).getBBox();
        // Use unquantized real-time X when available so early/late/arpeggiated hits render where played!
        const cx = realTimePos?.x ?? (bbox.x + bbox.width / 2);
        const cy = bbox.y + bbox.height / 2;

        const el = document.createElementNS(
          "http://www.w3.org/2000/svg",
          "circle",
        );
        el.setAttribute("cx", cx.toString());
        el.setAttribute("cy", cy.toString());
        el.setAttribute("r", "4.5");
        el.setAttribute("fill", "#22c55e");
        el.setAttribute("stroke", "#ffffff");
        el.setAttribute("stroke-width", "1.2");
        el.style.pointerEvents = "none";
        el.classList.add("midi-ghost-note-correct");
        svg.appendChild(el);
        activeHighlightsRef.current.add(el);
      }
      return;
    }

    if (resolvedX == null || !Number.isFinite(resolvedX)) return;

    const osmdHT = midi - 12;

    function halfToneToDiatonic(ht: number): number {
      const map = [0, 0, 1, 1, 2, 3, 3, 4, 4, 5, 5, 6];
      const oct = Math.floor(ht / 12);
      const chr = ((ht % 12) + 12) % 12;
      return oct * 7 + map[chr];
    }

    const clampedMeasureIdx = Math.max(
      0,
      Math.min(measureList.length - 1, resolvedMeasureIdx),
    );
    const currentMeasureRow = measureList[clampedMeasureIdx];
    const systemStavesBySlot: any[] = [];
    const currentSystemStaffLines: any[] = [];
    for (let s = 0; s < (currentMeasureRow?.length ?? 0); s++) {
      currentSystemStaffLines[s] = currentMeasureRow[s]?.parentStaffLine ?? null;
    }

    for (let s = 0; s < (currentMeasureRow?.length ?? 0); s++) {
      const targetStaffLine = currentSystemStaffLines[s];
      for (let m = 0; m < measureList.length; m++) {
        const ms = measureList[m]?.[s];
        if (!ms) continue;
        if (targetStaffLine && ms.parentStaffLine !== targetStaffLine) continue;
        if (ms.stave?.y != null) {
          systemStavesBySlot[s] = ms.stave;
          break;
        }
        for (const se of ms.staffEntries ?? []) {
          for (const gve of se.graphicalVoiceEntries ?? []) {
            for (const gn of gve.notes ?? []) {
              const vf = Array.isArray(gn.vfnote) ? gn.vfnote[0] : gn.vfnote;
              if (vf?.stave?.y != null) {
                systemStavesBySlot[s] = vf.stave;
                break;
              }
            }
            if (systemStavesBySlot[s]) break;
          }
          if (systemStavesBySlot[s]) break;
        }
        if (systemStavesBySlot[s]) break;
      }
    }

    const sortedStaves = systemStavesBySlot
      .filter(Boolean)
      .sort((a, b) => a.y - b.y);
    const trebleStaveObj = sortedStaves[0];
    const bassStaveObj = sortedStaves[sortedStaves.length - 1];
    if (!trebleStaveObj) return;

    const nD = halfToneToDiatonic(osmdHT);
    let cy: number;

    if (bassStaveObj && bassStaveObj.y !== trebleStaveObj.y && osmdHT < 48) {
      const bassTopLineY = bassStaveObj.getYForLine(0);
      const bassStep = (bassStaveObj.getYForLine(4) - bassTopLineY) / 4 / 2;
      cy =
        bassTopLineY +
        (halfToneToDiatonic(43) - nD) * bassStep +
        bassStep * 0.9;
    } else {
      const trebleTopLineY = trebleStaveObj.getYForLine(0);
      const trebleStep =
        (trebleStaveObj.getYForLine(4) - trebleTopLineY) / 4 / 2;
      cy =
        trebleTopLineY +
        (halfToneToDiatonic(64) - nD) * trebleStep +
        trebleStep * 0.95;
    }

    const dot = document.createElementNS("http://www.w3.org/2000/svg", "circle");
    dot.setAttribute("cx", resolvedX.toString());
    dot.setAttribute("cy", cy.toString());
    dot.setAttribute("r", "4.5");
    dot.setAttribute("fill", isCorrect ? "#22c55e" : "#ef4444");
    dot.setAttribute("stroke", "#ffffff");
    dot.setAttribute("stroke-width", "1.2");
    dot.setAttribute("opacity", "1");
    dot.style.pointerEvents = "none";
    dot.classList.add(
      isCorrect ? "midi-ghost-note-correct" : "midi-ghost-note-incorrect",
    );
    svg.appendChild(dot);
    activeHighlightsRef.current.add(dot);

    // Subtle sharp indicator on black-key chromatic pitches so fast chromatic runs stay readable
    const chromaticClass = ((midi % 12) + 12) % 12;
    if (!isCorrect && [1, 3, 6, 8, 10].includes(chromaticClass)) {
      const acc = document.createElementNS("http://www.w3.org/2000/svg", "text");
      acc.setAttribute("x", (resolvedX - 8.5).toString());
      acc.setAttribute("y", (cy + 3.2).toString());
      acc.setAttribute("font-size", "9");
      acc.setAttribute("font-weight", "700");
      acc.setAttribute("fill", "#dc2626");
      acc.style.pointerEvents = "none";
      acc.textContent = "♯";
      svg.appendChild(acc);
      activeHighlightsRef.current.add(acc);
    }
  }
  drawFeedbackDotRef.current = drawFeedbackDot;

  const { startBeatIdx, endBeatIdx } = sliceRangeRef.current;
  const sliceLen = Math.max(1, endBeatIdx - startBeatIdx);
  const progressPercent = totalSteps
    ? Math.round(
        ((currentBeatIndex - startBeatIdx) / Math.max(1, sliceLen - 1)) * 100,
      )
    : 0;

  const showTeachingVideo = sessionCategory === "method_lesson";

  const wrapperClass = isFullscreen
    ? "fixed inset-0 z-[70] flex flex-col bg-[#FAF8F4] overflow-hidden"
    : "flex flex-col w-full flex-1";

  return (
    <div className={wrapperClass}>
      <CursorControls
        onPlay={() => {
          if (playModeRef.current) {
            pausePlayback();
          } else {
            void startPlayback();
          }
        }}
        isPaused={isPaused}
        onPause={pausePlayback}
        onStop={stopPlaybackClean}
        onRestart={restartSection}
        showScorePopup={showScorePopup}
        setShowScorePopup={setShowScorePopup}
        isPlaying={isPlaying}
        setIsPlaying={setIsPlaying}
        osmdRef={osmdRef}
        playModeRef={playModeRef}
        totalStepsRef={totalStepsRef}
        correctStepsRef={correctStepsRef}
        scoredStepsRef={scoredStepsRef}
        currentCursorStepRef={currentCursorStepRef}
        currentStepNotesRef={currentStepNotesRef}
        setPlayIndex={setPlayIndex}
        playIndex={currentBeatIndex}
        totalSteps={totalSteps}
        midiOutputs={midiOutputs}
        midiInRef={midiInRef}
        playbackMidiGuard={playbackMidiGuard}
        setCountdown={setCountdown}
        setHighScore={setHighScore}
        setLastScore={setLastScore}
        score={score ?? 0}
        highScore={highScore ?? 0}
        lastScore={lastScore}
        setCurrentStepNotes={setCurrentStepNotes}
        setScore={setScore}
        onProgressClick={(e) => {
          if (isPlaying) return;
          const rect = e.currentTarget.getBoundingClientRect();
          const x = e.clientX - rect.left;
          const percent = Math.max(0, Math.min(1, x / rect.width));
          const sStart = sliceRangeRef.current.startBeatIdx;
          const sEnd = sliceRangeRef.current.endBeatIdx || totalStepsRef.current;
          const targetBeat = Math.min(
            sEnd - 1,
            sStart + Math.floor(percent * (sEnd - sStart)),
          );
          if (beatCursorRef.current && targetBeat >= 0) {
            beatCursorRef.current.setPosition(targetBeat);
            setCurrentBeatIndex(targetBeat);
            currentCursorStepRef.current = targetBeat;
            setPlayIndex(targetBeat);
            syncExpectedDisplayForBeat(targetBeat);
            const targetBeatObj = beatCursorRef.current.getBeatAt(targetBeat);
            if (targetBeat > sStart && targetBeatObj) {
              pausedBeatIdxRef.current = targetBeat;
              pausedQuarterRef.current = targetBeatObj.timestamp.RealValue * 4;
              setPausedState(true);
            } else {
              pausedBeatIdxRef.current = null;
              pausedQuarterRef.current = null;
              setPausedState(false);
            }
          }
        }}
        containerRef={containerRef}
        countdown={countdown}
        progressPercent={progressPercent}
        courseTitle={courseTitle}
        incorrectNotesRef={incorrectNotesRef}
        scoreableNotesRef={scoreableNotesRef}
        playCount={effectivePlayCount}
        tempo={tempo}
        onTempoChange={(nextBpm) => {
          setTempo(nextBpm);
          baseTempoRef.current = nextBpm;
        }}
        practiceMode={practiceMode}
        onPracticeModeChange={handlePracticeModeChange}
        handMode={mixer.handMode}
        trophy={trophy}
        lessonSubtitle={subtitle || difficultyLabel}
        lessonOverline={
          focusSkills?.[0]
            ? focusSkills[0].toUpperCase()
            : subtitle
              ? subtitle.toUpperCase()
              : source.replace(/[-_]/g, " ").toUpperCase()
        }
        lessonCategory={sessionCategory}
        waitingPrompt={waitingPrompt}
        videoOpen={showTeachingVideo ? videoOpen : false}
        onToggleVideo={
          showTeachingVideo
            ? () => {
                if (!videoOpen) {
                  if (playModeRef.current) pausePlayback();
                  setVideoOpen(true);
                } else {
                  teacherVoiceTts.stop();
                  setVideoOpen(false);
                }
              }
            : undefined
        }
        virtualKeysOpen={virtualKeysOpen}
        onToggleVirtualKeys={() => setVirtualKeysOpen((v) => !v)}
        onOpenMixer={() => setMixerOpen(true)}
        isFullscreen={isFullscreen}
        onToggleFullscreen={toggleFullscreen}
        loadingSheet={uploadLoading}
        sheetError={uploadError}
        onRetryLoad={() => setReloadNonce((n) => n + 1)}
        activeSliceLabel={activeSlice?.label}
        masterVolume={mixer.masterVolume}
        onMasterVolumeChange={(vol) =>
          syncedAccompanimentEngine.updateMixer({ masterVolume: vol })
        }
        metronomeVolume={mixer.metronomeVolume}
        onToggleMetronome={() =>
          syncedAccompanimentEngine.updateMixer({
            metronomeVolume: mixer.metronomeVolume > 0 ? 0 : 65,
          })
        }
        inputMode={inputMode}
        midiStatus={midiStatus}
        midiDeviceName={midiInputName}
        micStatus={micStatus}
        micPitch={micPitch}
        onOpenInputSetup={() => {
          if (playModeRef.current) pausePlayback();
          pendingPlayAfterInputRef.current = false;
          setInputModalView(
            inputMode === "audio" && micStatus === "connected"
              ? "audio_ready"
              : "choose",
          );
          setInputModalOpen(true);
        }}
        onReconnectMidi={() => {
          if (playModeRef.current) pausePlayback();
          pendingPlayAfterInputRef.current = false;
          setInputModalView("midi_disconnected");
          setInputModalOpen(true);
          void scanMidiDevices(true);
        }}
        topOverlaySlot={
          <PracticeSliceBar
            practiceMode={practiceMode}
            onPracticeModeChange={handlePracticeModeChange}
            sliceMode={sliceMode}
            onSliceModeChange={handleSliceModeChange}
            slices={scoreTimeline?.slices ?? null}
            activeSliceId={activeSlice?.id ?? ""}
            onSelectSlice={handleSelectSlice}
            loopEnabled={loopEnabled}
            onToggleLoop={() => setLoopEnabled((v) => !v)}
            handMode={mixer.handMode}
            onHandModeChange={(hand) =>
              syncedAccompanimentEngine.updateMixer({ handMode: hand })
            }
            zoom={sheetZoom}
            onZoomChange={setSheetZoom}
            isFullscreen={isFullscreen}
            onToggleFullscreen={toggleFullscreen}
            disabled={isPlaying}
          />
        }
        sidePanelSlot={
          showTeachingVideo ? (
            <LessonVideoPanel
              isOpen={videoOpen}
              onClose={() => setVideoOpen(false)}
              title={courseTitle}
              subtitle={subtitle}
              source={source}
              bpm={tempo}
              timeSignature={
                scoreTimeline
                  ? `${scoreTimeline.beatsPerMeasure}/${scoreTimeline.beatType}`
                  : undefined
              }
              focusSkills={focusSkills}
              instructorNotes={instructorNotes}
              videoUrl={videoUrl}
              videoDurationSec={videoDurationSec}
              videoChapters={videoChapters}
              timeline={scoreTimeline}
              dontAutoShow={dontAutoShowVideo}
              onToggleDontAutoShow={(checked) => {
                setDontAutoShowVideo(checked);
                writeAutoShowLessonVideo(!checked);
              }}
              onStartPractice={() => {
                void startPlayback();
              }}
            />
          ) : null
        }
        bottomKeyboardSlot={
          <VirtualPianoKeyboard
            isOpen={virtualKeysOpen}
            onClose={() => setVirtualKeysOpen(false)}
            expectedNotes={currentStepNotes}
            expectedRightNotes={expectedRightNotes}
            expectedLeftNotes={expectedLeftNotes}
            correctFlashNotes={correctFlashNotes}
            wrongFlashNotes={wrongFlashNotes}
            handMode={mixer.handMode}
            onNotePlay={handleVirtualKeyPlay}
          />
        }
      />

      <AudioMixerPopover
        isOpen={mixerOpen}
        onClose={() => setMixerOpen(false)}
        mixer={mixer}
        onUpdateMixer={(patch) => {
          syncedAccompanimentEngine.updateMixer(patch);
        }}
        onApplyPreset={(preset: MixerPreset) => {
          syncedAccompanimentEngine.applyPreset(preset);
        }}
        midiConnectedName={midiInputName}
        midiOutputName={midiOutputs[0]?.name ?? null}
        backingStyle={backingStyle}
        onBackingStyleChange={setBackingStyle}
      />

      <InputSetupModal
        isOpen={inputModalOpen}
        view={inputModalView}
        selectedMode={inputMode}
        midiStatus={midiStatus}
        midiDeviceName={midiInputName}
        midiError={midiError}
        reconnectingMidi={reconnectingMidi}
        micStatus={micStatus}
        micError={micError}
        micLevel={micLevel}
        micPitch={micPitch}
        audioSpeakerMode={audioSpeakerMode}
        micSensitivity={micSensitivity}
        onChangeAudioSpeakerMode={applyAudioSpeakerIsolation}
        onChangeMicSensitivity={setMicSensitivity}
        onSelectMidi={() => void handleSelectMidiMode()}
        onSelectAudio={() => void handleSelectAudioMode()}
        onSelectVirtual={handleSelectVirtualMode}
        onReconnectMidi={() => void handleReconnectMidi()}
        onReconnectMic={() => void handleReconnectMic()}
        onConfirmAudioReady={handleConfirmAudioReady}
        onContinueWithoutInput={handleContinueWithoutInput}
        onClose={() => {
          pendingPlayAfterInputRef.current = false;
          setInputModalOpen(false);
        }}
      />
    </div>
  );
}
