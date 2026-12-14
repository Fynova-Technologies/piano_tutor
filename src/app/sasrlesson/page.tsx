/* eslint-disable @typescript-eslint/no-unused-vars */
/* eslint-disable @typescript-eslint/no-explicit-any */
"use client";

import React, { Suspense, useEffect, useRef, useState } from "react";
import { OpenSheetMusicDisplay } from "opensheetmusicdisplay";
import * as Tone from "tone";
import { Sampler } from "tone";
import SasrPlayControls from "../../features/components/sasrplaycontrol";
import { useSearchParams } from "next/navigation";
import { BeatCursor } from "@/features/playback/beatcursor";
import { saveSession} from "@/datastore/sessionstorage";
import { sasrDataStore } from "../../datastore/sasrdatastore";
import { usePlaybackAudioSync } from "@/hooks/audio/usePlaybackAudioSync";
import { useInstrumentSamplerVolume } from "@/hooks/audio/useInstrumentSamplerVolume";
import { getSupabaseBrowserClient } from "@/lib/supabase/browserclient";
import { useLessonPlayCount } from "@/hooks/useplaycount";
import { extractMusicXmlFromMxlBuffer } from "@/lib/musicxml/buildMxl";
import { prepareMusicXmlForOsmd } from "@/lib/musicxml/musicxmlPipeline";
import { syncedAccompanimentEngine } from "@/lib/audio/syncedAccompanimentEngine";

function isZipBuffer(buf: ArrayBuffer): boolean {
  if (buf.byteLength < 2) return false;
  const view = new Uint8Array(buf, 0, 2);
  return view[0] === 0x50 && view[1] === 0x4b; // "PK"
}

function buildMusicXmlCandidateUrls(fileName: string): string[] {
  const candidates: string[] = [];
  const trimmed = fileName.trim() || "1A/Wholenotes.mxl";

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
    if (!cleanRel.includes("/") && cleanRel.toLowerCase().endsWith(".mxl")) {
      candidates.push(`/songs/1A/${cleanRel}`);
    }
  }

  candidates.push(`https://cdn-dataforpiano.netlify.app/songs/${cleanRel}`);
  return Array.from(new Set(candidates));
}


const SASR_LEVEL_ORDER = ["Beginner", "Intermediate", "Advanced", "Professional"] as const;
const SASR_LOCAL_PROGRESS_KEY = "keynata_sasr_level_progress_v1";

type GuestSasrLevelProgressRow = {
  level: string;
  high_score: number;
  high_points: number;
  last_score: number;
  last_points: number;
  unlocked: boolean;
  updated_at: string;
};

function normalizeSasrLevel(raw: string): string {
  const lower = raw.trim().toLowerCase();
  return SASR_LEVEL_ORDER.find((l) => l.toLowerCase() === lower) ?? "";
}

function maxPointsForSasrLevel(level: string): number {
  const idx = SASR_LEVEL_ORDER.indexOf(level as (typeof SASR_LEVEL_ORDER)[number]);
  return 200 * Math.pow(2, idx < 0 ? 0 : idx);
}

function saveGuestSasrLevelProgress(
  level: string,
  score: number,
): { persisted: boolean; unlockedNext: boolean } {
  if (typeof window === "undefined") return { persisted: false, unlockedNext: false };
  const normalized = normalizeSasrLevel(level);
  if (!normalized) return { persisted: false, unlockedNext: false };

  try {
    const raw = localStorage.getItem(SASR_LOCAL_PROGRESS_KEY);
    const existing: GuestSasrLevelProgressRow[] = raw ? JSON.parse(raw) : [];
    const map = new Map<string, GuestSasrLevelProgressRow>();
    if (Array.isArray(existing)) {
      for (const row of existing) {
        if (row?.level) map.set(row.level, row);
      }
    }
    const nowIso = new Date().toISOString();
    if (!map.has("Beginner")) {
      map.set("Beginner", {
        level: "Beginner",
        high_score: 0,
        high_points: 0,
        last_score: 0,
        last_points: 0,
        unlocked: true,
        updated_at: nowIso,
      });
    }

    const prev = map.get(normalized);
    const points = Math.round((score / 100) * maxPointsForSasrLevel(normalized));
    map.set(normalized, {
      level: normalized,
      high_score: Math.max(prev?.high_score ?? 0, score),
      high_points: Math.max(prev?.high_points ?? 0, points),
      last_score: score,
      last_points: points,
      unlocked: true,
      updated_at: nowIso,
    });

    let unlockedNext = false;
    const idx = SASR_LEVEL_ORDER.indexOf(normalized as (typeof SASR_LEVEL_ORDER)[number]);
    const nextLevel =
      idx >= 0 && idx < SASR_LEVEL_ORDER.length - 1 ? SASR_LEVEL_ORDER[idx + 1] : null;
    if (score >= 100 && nextLevel) {
      const prevNext = map.get(nextLevel);
      map.set(nextLevel, {
        level: nextLevel,
        high_score: prevNext?.high_score ?? 0,
        high_points: prevNext?.high_points ?? 0,
        last_score: prevNext?.last_score ?? 0,
        last_points: prevNext?.last_points ?? 0,
        unlocked: true,
        updated_at: nowIso,
      });
      unlockedNext = true;
    }

    localStorage.setItem(SASR_LOCAL_PROGRESS_KEY, JSON.stringify(Array.from(map.values())));
    return { persisted: true, unlockedNext };
  } catch {
    return { persisted: false, unlockedNext: false };
  }
}

interface PlayedNote {
  midi: number;
  timestamp: number;
  cursorStep: number;
  wasCorrect: boolean;
  graphicalNotes?: any[];
}

function SasrLesson() {
  const [uploadedMusicXML, setUploadedMusicXML] = useState<string | null>(null);
  const [uploadLoading, setUploadLoading] = useState(false);
  const [uploadError, setUploadError] = useState<string | null>(null);
  const [showUploadPanel, setShowUploadPanel] = useState(true);
  const samplerRef = useRef<Sampler | null>(null);
  const searchparams = useSearchParams();
  const courseTitle = searchparams.get("title") || "Lesson";
  const rawFile = searchparams.get("file") || "1A/Wholenotes.mxl";
  const fileName = rawFile.trim() || "1A/Wholenotes.mxl";
  const source = searchparams.get("source") || "Method-1A";
  const lessonId = searchparams.get("lessonid") || "0";
  const lessonLevel = searchparams.get("level") || "";
  const lessonUID = `SASR-${lessonLevel}-${lessonId}`;
  const { playCount } = useLessonPlayCount(lessonUID);
  const scoreableNotesRef = useRef(0);
  // Session timing
  const sessionStartRef = useRef<number | null>(null);
  // Session attempts (restarts / replays)
  const attemptCountRef = useRef(0);
  const xml = uploadedMusicXML;
  const containerRef = useRef<HTMLDivElement | null>(null);
  const osmdRef = useRef<any>(null);  
  // playback state
  const [isPlaying, setIsPlaying] = useState(false);
  const [playIndex, setPlayIndex] = useState(0);
  const [totalSteps, setTotalSteps] = useState(0);
  const [midiOutputs, setMidiOutputs] = useState<MIDIOutput[]>([]);
  const midiInRef = useRef<MIDIInput | null>(null);
  const [currentStepNotes, setCurrentStepNotes] = useState<number[]>([]);
  const currentStepNotesRef = useRef<number[]>([]);
  const playbackMidiGuard = useRef<number>(0);
  const playModeRef = useRef<boolean>(false);
  // ===== SCORING STATE =====
  const [score, setScore] = useState<number | null>(null);
  const totalStepsRef = useRef(0);
  const correctStepsRef = useRef(0);
  const incorrectNotesRef = useRef(0);
  const [countdown, setCountdown] = useState<number | null>(null);
  const [highScore, setHighScore] = useState<number | null>(null);
  const [lastScore, setLastScore] = useState<number | null>(null);
  const scoredStepsRef = useRef<Set<number>>(new Set());
  const currentCursorStepRef = useRef<number>(0);
  const playedNotesRef = useRef<PlayedNote[]>([]);
  const activeHighlightsRef = useRef<Set<any>>(new Set());
  const beatCursorRef = useRef<BeatCursor | null>(null);
  const [currentBeatIndex, setCurrentBeatIndex] = useState<number>(0);

  // ✅ NEW: Mistake tracking and popup state
  const [showScorePopup, setShowScorePopup] = useState(false);
  const [prevHighScore, setPrevHighScore] = useState<number | null>(null);
  const [isNewHighScore, setIsNewHighScore] = useState(false);
  const [nextLevelUnlocked, setNextLevelUnlocked] = useState(false);
  const totalMistakesRef = useRef(0); // ✅ CHANGED: Track total mistakes, not consecutive
  const [mistakeCountState, setMistakeCountState] = useState(0); // ✅ State for UI updates
  const MAX_MISTAKES = 3;
  const tempoRef = useRef(120);
  const [tempo, setTempo] = useState(120);

  // ===== SASR LEVEL PROGRESS (Supabase) =====
  const supabase = getSupabaseBrowserClient();
  const userIdRef = useRef<string | null>(null);


  usePlaybackAudioSync({
    isPlaying,
    isCountingIn: countdown !== null,
    tempo,
  });
  useInstrumentSamplerVolume(samplerRef);

  useEffect(() => {
    tempoRef.current = tempo;
  }, [tempo]);

  // Grab the authenticated user once on mount so we have it ready
  // by the time a session finishes and we need to record level progress.
  useEffect(() => {
    let active = true;
    supabase.auth.getSession().then(({ data, error }: any) => {
      if (!active) return;
      if (error) {
        console.warn("Failed to get session for SASR scoring:", error);
        return;
      }
      userIdRef.current = data.session?.user?.id ?? null;
    });
    return () => {
      active = false;
    };
  }, [supabase]);

  // Multi-source MusicXML / .mxl loader
  useEffect(() => {
    let cancelled = false;

    async function loadScoreXml() {
      setUploadLoading(true);
      setUploadError(null);
      setUploadedMusicXML(null);

      const candidates = buildMusicXmlCandidateUrls(fileName);
      let loadedXml: string | null = null;

      for (const url of candidates) {
        try {
          const res = await fetch(url, { cache: "no-store" });
          if (!res.ok) continue;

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
        console.warn("Could not load SASR sheet music for:", fileName);
        setUploadError("Could not load sheet music.");
      }
      setUploadLoading(false);
    }

    void loadScoreXml();
    return () => {
      cancelled = true;
    };
  }, [fileName]);

  useEffect(() => {
    const hsStr = localStorage.getItem("highScore");
    const lsStr = localStorage.getItem("lastScore");
    
    // Only set if the value actually exists in localStorage
    if (hsStr !== null) {
      const hs = Number(hsStr);
      if (!Number.isNaN(hs)) setHighScore(hs);
    }
    
    if (lsStr !== null) {
      const ls = Number(lsStr);
      if (!Number.isNaN(ls)) setLastScore(ls);
    }
  }, []);
  
  useEffect(() => {
    const id = "osmd-midi-highlight-styles";
    if (document.getElementById(id)) return;
    const style = document.createElement("style");
    style.id = id;
    style.innerHTML = `
      .vf-note-highlight * { fill: red !important; stroke: red !important; filter: drop-shadow(0 0 6px red) !important; }
      .vf-note-correct * { fill: #4caf50 !important; stroke: #4caf50 !important; filter: drop-shadow(0 0 6px #4caf50) !important; }
      .vf-note-incorrect * { fill: #f44336 !important; stroke: #f44336 !important; filter: drop-shadow(0 0 6px #f44336) !important; }
      .midi-dot { pointer-events: none; }
      .midi-ghost-note-correct { fill: rgba(76, 175, 80, 0.8); stroke: #4caf50; }
      .midi-ghost-note-incorrect { fill: rgba(244, 67, 54, 0.8); stroke: #f44336; }
      .measure-highlight { fill: rgba(255, 255, 0, 0.12); }
      .measure-border-highlight { stroke: rgba(255, 165, 0, 0.8); stroke-width: 2px; fill: none; }
      .progress-bar { width: 100%; height: 10px; background: #eee; border-radius: 6px; overflow: hidden; cursor: pointer; }
      .progress-fill { height: 100%; background: linear-gradient(90deg,#4caf50,#8bc34a); width: 0%; }
    `;
    document.head.appendChild(style);
  }, []);

  // ========== FIXED OSMD SETUP ==========
  useEffect(() => {
    attemptCountRef.current = 0;

    if (!xml || !containerRef.current) return;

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
      autoResize: true,
      drawingParameters: "default",
      followCursor: false,
      pageBackgroundColor: "#FFFFFF",
      drawTitle: false,
      drawSubtitle: false,
      drawComposer: false,
      drawLyricist: false,
    });

    let cancelled = false;
    let initTimer: ReturnType<typeof setTimeout> | null = null;
    let resizeTimer: ReturnType<typeof setTimeout> | null = null;

    (async () => {
      try {
        await osmd.load(xml);
        if (cancelled) return;

        const rules = osmd.EngravingRules;
        rules.MinimumDistanceBetweenSystems = 5;
        rules.MeasureLeftMargin = 12;
        rules.MeasureRightMargin = 12;
        rules.ClefLeftMargin = 12;
        rules.ClefRightMargin = 12;
        rules.PageLeftMargin = 4;
        rules.KeyRightMargin = 6;
        rules.MinNoteDistance = 6;
        rules.VoiceSpacingMultiplierVexflow = 2.25;
        rules.StaffHeight = 12;
        rules.RenderTitle = false;
        rules.RenderSubtitle = false;

        await osmd.render();

        if (cancelled) return;

        osmdRef.current = osmd;

        // Hide default cursor
        if (osmd.cursor) {
          osmd.cursor.hide();
        }

        // IMPORTANT: Wait for render to complete and layout to stabilize
        initTimer = setTimeout(() => {
          if (cancelled || !osmdRef.current) return;

          try {
            const beatCursor = new BeatCursor(osmdRef.current);
            beatCursorRef.current = beatCursor;

            const totalBeats = beatCursor.getTotalBeats();
            setTotalSteps(totalBeats);
            totalStepsRef.current = totalBeats;
            setCurrentBeatIndex(0);
            currentCursorStepRef.current = 0;

            // Update current step notes
            const expectedMIDI = beatCursor.getCurrentExpectedMIDI();
            setCurrentStepNotes(expectedMIDI);
            currentStepNotesRef.current = expectedMIDI;
          } catch (error) {
            console.warn("Failed to create beat cursor:", error);
          }
        }, 200);
      } catch (e) {
        console.warn("OSMD load/render error:", e);
        if (!cancelled) {
          setUploadError("Could not load sheet music.");
        }
      }
    })();

    const onResize = () => {
      try {
        if (cancelled || !osmdRef.current) return;
        osmd.render();

        if (resizeTimer) clearTimeout(resizeTimer);
        resizeTimer = setTimeout(() => {
          if (cancelled || !beatCursorRef.current || !osmdRef.current) return;
          const currentIndex = beatCursorRef.current.getCurrentIndex();

          // Recreate cursor element after render (SVG gets replaced)
          beatCursorRef.current.destroy();
          const newCursor = new BeatCursor(osmdRef.current);
          newCursor.setPosition(currentIndex);
          beatCursorRef.current = newCursor;

          setTotalSteps(newCursor.getTotalBeats());

          const expectedMIDI = newCursor.getCurrentExpectedMIDI();
          setCurrentStepNotes(expectedMIDI);
          currentStepNotesRef.current = expectedMIDI;
        }, 200);
      } catch (e) {
        console.warn("Resize error:", e);
      }
    };

    window.addEventListener("resize", onResize);

    return () => {
      cancelled = true;
      if (initTimer) clearTimeout(initTimer);
      if (resizeTimer) clearTimeout(resizeTimer);
      window.removeEventListener("resize", onResize);
      try {
        if (beatCursorRef.current) {
          beatCursorRef.current.destroy();
          beatCursorRef.current = null;
        }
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
  }, [xml]);

  // ========== SAMPLER SETUP ==========
  useEffect(() => {
    let mounted = true;
    async function createSampler() {
      const sampler = new Sampler({
        urls: {
          A0: "A0.mp3", C1: "C1.mp3", "D#1": "Ds1.mp3", "F#1": "Fs1.mp3",
          A1: "A1.mp3", C2: "C2.mp3", "D#2": "Ds2.mp3", "F#2": "Fs2.mp3",
          A2: "A2.mp3", C3: "C3.mp3", "D#3": "Ds3.mp3", "F#3": "Fs3.mp3",
          A3: "A3.mp3", C4: "C4.mp3", "D#4": "Ds4.mp3", "F#4": "Fs4.mp3",
          A4: "A4.mp3", C5: "C5.mp3", "D#5": "Ds5.mp3", "F#5": "Fs5.mp3",
          A5: "A5.mp3", C6: "C6.mp3", "D#6": "Ds6.mp3", "F#6": "Fs6.mp3",
          A6: "A6.mp3", C7: "C7.mp3", "D#7": "Ds7.mp3", "F#7": "Fs7.mp3",
          A7: "A7.mp3", C8: "C8.mp3"
        },
        baseUrl: "https://tonejs.github.io/audio/salamander/",
        release: 1
      }).toDestination();

      for (let i = 0; i < 200; i++) {
        if (sampler.loaded) break;
        await new Promise(r => setTimeout(r, 50));
      }

      if (!mounted) { 
        try { sampler.dispose(); } catch (e) {}
        return; 
      }
      samplerRef.current = sampler;
    }

    createSampler();
    return () => {
      mounted = false;
      try {
        samplerRef.current?.dispose();
        samplerRef.current = null;
      } catch {
        /* ignore */
      }
    };
  }, []);

  // ========== MIDI SETUP ==========
  useEffect(() => {
    if (!("requestMIDIAccess" in navigator)) return;
    let active = true;
    let midiAccess: MIDIAccess | null = null;

    navigator.requestMIDIAccess({ sysex: false })
      .then((m) => {
        if (!active) return;
        midiAccess = m;
        
        const outs: MIDIOutput[] = [];
        m.outputs.forEach((o) => outs.push(o));
        setMidiOutputs(outs);

        let inputCount = 0;
        for (const input of m.inputs.values()) {
          inputCount++;
          if (inputCount === 1) midiInRef.current = input;
          
          input.onmidimessage = async (ev) => {
            const [status, key, velocity] = ev.data as Uint8Array;
            const isNoteOn = (status & 0xf0) === 0x90 && velocity > 0;

            if (playbackMidiGuard.current > 0) return;

            if (isNoteOn) {
              try {
                if (Tone.getContext().state !== "running") {
                  await Tone.start();
                }

                if (samplerRef.current && samplerRef.current.loaded) {
                  const noteName = midiToName(key);
                  samplerRef.current.triggerAttackRelease(noteName, "8n", Tone.now());
                } else {
                  void syncedAccompanimentEngine.playUserNote(key, 0.35).catch(() => {});
                }
              } catch {
                /* ignore audio errors */
              }

              if (playModeRef.current) {
                trackAndHighlightNote(key);
              }
            }
          };
        }
      })
      .catch((e) => console.warn("No MIDI access", e));

    return () => {
      active = false;
      try {
        if (midiInRef.current) midiInRef.current.onmidimessage = null;
      } catch {}
    };
  }, []);

  const progressPercent = totalSteps ? Math.round((currentBeatIndex / Math.max(1, totalSteps - 1)) * 100) : 0;
  
  function midiToName(num: number) {
    const octave = Math.floor(num / 12) - 1;
    const names = ["C", "C#", "D", "D#", "E", "F", "F#", "G", "G#", "A", "A#", "B"];
    return names[(num % 12 + 12) % 12] + octave;
  }

  // ========== KEYBOARD HANDLER ==========
  useEffect(() => {
    const keyToMidi: Record<string, number> = {
      'a': 60, 'w': 61, 's': 62, 'e': 63, 'd': 64, 'f': 65,
      't': 66, 'g': 67, 'y': 68, 'h': 69, 'u': 70, 'j': 71, 'k': 72,
    };

    const onKey = async (ev: KeyboardEvent) => {
      const targetTag = (ev.target as HTMLElement | null)?.tagName;
      if (targetTag === "INPUT" || targetTag === "TEXTAREA" || targetTag === "SELECT") {
        return;
      }

      if (ev.code === "Space") {
        if (ev.repeat) return;
        ev.preventDefault();
        if (playModeRef.current) {
          pausePlayback();
        } else {
          startPlayback();
        }
        return;
      }

      const midiNote = keyToMidi[ev.key.toLowerCase()];
      if (midiNote && !ev.repeat) {
        ev.preventDefault();

        try {
          if (Tone.getContext().state !== "running") {
            await Tone.start();
          }

          if (samplerRef.current && samplerRef.current.loaded) {
            const noteName = midiToName(midiNote);
            samplerRef.current.triggerAttackRelease(noteName, "8n", Tone.now());
          } else {
            void syncedAccompanimentEngine.playUserNote(midiNote, 0.35).catch(() => {});
          }
        } catch {
          /* ignore audio errors */
        }

        if (playModeRef.current) {
          trackAndHighlightNote(midiNote);
        }
      }
    };
    
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [isPlaying]);

  // ========== PLAYBACK CONTROL ==========
  const playbackTimerRef = useRef<ReturnType<typeof setTimeout> | null>(null);
  const countdownIntervalRef = useRef<NodeJS.Timeout | null>(null);

  // Stop all SASR timers & audio cleanly on unmount or tab hide
  useEffect(() => {
    const handleVisibility = () => {
      if (document.visibilityState === "hidden" && playModeRef.current) {
        pausePlayback();
      }
    };
    const handleGlobalPause = () => {
      if (playModeRef.current) pausePlayback();
    };
    document.addEventListener("visibilitychange", handleVisibility);
    window.addEventListener("keynata:visibility-pause", handleGlobalPause);
    return () => {
      document.removeEventListener("visibilitychange", handleVisibility);
      window.removeEventListener("keynata:visibility-pause", handleGlobalPause);
      if (countdownIntervalRef.current) {
        clearInterval(countdownIntervalRef.current);
        countdownIntervalRef.current = null;
      }
      if (playbackTimerRef.current) {
        clearTimeout(playbackTimerRef.current);
        playbackTimerRef.current = null;
      }
      playModeRef.current = false;
      beatCursorRef.current?.stopPlayback();
      syncedAccompanimentEngine.stop();
    };
  }, []);

function clearCountdown() {
  if (countdownIntervalRef.current) {
    clearInterval(countdownIntervalRef.current);
    countdownIntervalRef.current = null;
  }
  setCountdown(null);
}

function playSubtleNoteCue(midiList: number[]) {
  if (!midiList.length) return;
  try {
    if (Tone.getContext().state !== "running") {
      void Tone.start();
    }
    const targetMidi = midiList[0];
    if (samplerRef.current && samplerRef.current.loaded) {
      samplerRef.current.triggerAttackRelease(
        midiToName(targetMidi),
        "8n",
        Tone.now(),
        0.24,
      );
    } else {
      void syncedAccompanimentEngine
        .playUserNote(targetMidi, 0.2)
        .catch(() => {});
    }
  } catch {
    /* ignore audio feedback error */
  }
}

function startPlayback() {
  if (!beatCursorRef.current) {
    console.warn("Beat cursor not ready yet");
    return;
  }

  // Clear any existing countdown or playback loop before starting
  clearCountdown();
  if (playbackTimerRef.current) {
    clearTimeout(playbackTimerRef.current);
    playbackTimerRef.current = null;
  }

  try {
    void Tone.start();
    void syncedAccompanimentEngine.ensureInitialized().catch(() => {});
  } catch {
    /* ignore audio unlock error */
  }

  clearAllTracking();
  setScore(null);
  setNextLevelUnlocked(false);
  setIsNewHighScore(false);
  // New attempt starts
  attemptCountRef.current += 1;

  // ✅ Reset mistake counter
  totalMistakesRef.current = 0; // ✅ CHANGED: Reset total mistakes
  setMistakeCountState(0); // ✅ Reset state for UI

  beatCursorRef.current.reset();

  setCurrentBeatIndex(0);
  currentCursorStepRef.current = 0;
  setPlayIndex(0);

  setIsPlaying(true);
  playModeRef.current = true;

  // 🎯 Count scoreable notes (beats with isNoteStart = true)
  const totalBeats = beatCursorRef.current.getTotalBeats();
  let scoreableCount = 0;

  for (let i = 0; i < totalBeats; i++) {
    const beat = beatCursorRef.current.getBeatAt(i);
    if (beat?.isNoteStart && beat.expectedNotes.length > 0) {
      scoreableCount++;
    }
  }

  totalStepsRef.current = totalBeats; // For progress bar
  scoreableNotesRef.current = scoreableCount; // For score calculation
  correctStepsRef.current = 0;
  incorrectNotesRef.current = 0;
  scoredStepsRef.current.clear();

  const expectedMIDI = beatCursorRef.current.getCurrentExpectedMIDI();
  setCurrentStepNotes(expectedMIDI);
  currentStepNotesRef.current = expectedMIDI;
  sessionStartRef.current = Date.now();

  clearCountdown();
  setCountdown(3);
  let countdownValue = 3;
  countdownIntervalRef.current = setInterval(() => {
    countdownValue--;
    setCountdown(countdownValue);

    if (countdownValue <= 0) {
      clearCountdown();

      if (beatCursorRef.current) {
        beatCursorRef.current.startPlayback();
        const firstBeat = beatCursorRef.current.getBeatAt(0);
        if (firstBeat?.isNoteStart) {
          playSubtleNoteCue(beatCursorRef.current.getCurrentExpectedMIDI());
        }
      }

      startAutomaticPlayback();
    }
  }, 1000);
}

  function startAutomaticPlayback() {
    if (playbackTimerRef.current) {
      clearTimeout(playbackTimerRef.current);
      playbackTimerRef.current = null;
    }

    const scheduleNextBeat = () => {
      if (!playModeRef.current || !beatCursorRef.current) return;

      const currentIdx = beatCursorRef.current.getCurrentIndex();
      const durQuarters = beatCursorRef.current.getBeatDurationInQuarters(currentIdx);
      const beatDurationMs = Math.max(
        20,
        durQuarters * (60 / Math.max(30, tempoRef.current)) * 1000,
      );

      playbackTimerRef.current = setTimeout(() => {
        playbackTimerRef.current = null;
        if (!playModeRef.current || !beatCursorRef.current) return;

        const moved = beatCursorRef.current.next(Math.min(180, beatDurationMs * 0.5));
        if (moved) {
          const newIndex = beatCursorRef.current.getCurrentIndex();

          // Sync all state variables
          setCurrentBeatIndex(newIndex);
          currentCursorStepRef.current = newIndex;
          setPlayIndex(newIndex);

          const expectedMIDI = beatCursorRef.current.getCurrentExpectedMIDI();
          setCurrentStepNotes(expectedMIDI);
          currentStepNotesRef.current = expectedMIDI;

          const beat = beatCursorRef.current.getBeatAt(newIndex);
          if (beat?.isNoteStart && expectedMIDI.length > 0) {
            playSubtleNoteCue(expectedMIDI);
          }

          scheduleNextBeat();
        } else {
          void handleEndOfPiece();
        }
      }, beatDurationMs);
    };

    scheduleNextBeat();
  }

  function pausePlayback() {
    clearCountdown();
    setIsPlaying(false);
    playModeRef.current = false;
    
    if (playbackTimerRef.current) {
      clearTimeout(playbackTimerRef.current);
      playbackTimerRef.current = null;
    }
    
    if (beatCursorRef.current) {
      beatCursorRef.current.stopPlayback();
    }
    
    console.log("⏸️ Playback paused");
  }

  // ✅ NEW: Function to stop playback due to mistakes
  async function stopPlaybackDueToMistakes() {
    console.log(`🛑 Stopping playback - ${MAX_MISTAKES} mistakes reached`);
    
    setIsPlaying(false);
    playModeRef.current = false;
    
    if (playbackTimerRef.current) {
      clearTimeout(playbackTimerRef.current);
      playbackTimerRef.current = null;
    }
    
    if (beatCursorRef.current) {
      beatCursorRef.current.stopPlayback();
    }
    
    // Calculate and show score
    await calculateAndShowScore();
  }

  // ✅ NEW: Separate function to calculate and show score
  async function calculateAndShowScore() {
    const baseScore = scoreableNotesRef.current > 0
      ? (correctStepsRef.current / scoreableNotesRef.current) * 100
      : 0;
    
    const incorrectPenalty = incorrectNotesRef.current * 5;
    const finalScore = Math.min(100, Math.max(0, Math.round(baseScore - incorrectPenalty)));
    const previousHigh = highScore;
    const beatPreviousBest = previousHigh === null || finalScore > previousHigh;

    console.log('📊 Score Update:', {
      currentHighScore: previousHigh,
      currentLastScore: lastScore,
      newScore: finalScore,
      willUpdateHighScore: beatPreviousBest
    });

    setPrevHighScore(previousHigh);
    setIsNewHighScore(beatPreviousBest && finalScore > 0);
    setScore(finalScore);
    setLastScore(finalScore);
    localStorage.setItem("lastScore", finalScore.toString());
    
    if (beatPreviousBest) {
      console.log(`🏆 NEW HIGH SCORE! ${finalScore} (previous: ${previousHigh})`);
      setHighScore(finalScore);
      localStorage.setItem("highScore", finalScore.toString());
    } else {
      console.log(`📊 Score ${finalScore} did not beat high score of ${previousHigh}`);
    }

    const endTime = Date.now();
    const startTime = sessionStartRef.current ?? endTime;
    const durationSec = Math.round((endTime - startTime) / 1000);

    const accuracy = scoreableNotesRef.current > 0
      ? Math.min(100, Math.max(0, Math.round((correctStepsRef.current / scoreableNotesRef.current) * 100)))
      : 0;

    // const lessonId = searchparams.get("lessonid") || "0";
    // const lessonUID = `SASR-${lessonId}`;
    // const lessonLevel = searchparams.get("level") || "";

    const session = {
      id: crypto.randomUUID(),
      startedAt: startTime,
      endedAt: endTime,
      durationSec,
      sessionCategory: "sasr" as const,
      tempoBpm: tempoRef.current,
      lesson: {
        uid: lessonUID,
        id: lessonId,
        title: courseTitle,
        source: "SASR",
      },
      performance: {
        attempts: Math.max(1, attemptCountRef.current),
        score: finalScore,
        accuracy,
        correctNotes: correctStepsRef.current,
        incorrectNotes: incorrectNotesRef.current,
        totalScoreable: scoreableNotesRef.current,
      },
    };

    saveSession(session);
    await sasrDataStore.saveSession({
    title: courseTitle,
    date: new Date().toISOString(),
    score: finalScore,
    totalBeats: totalStepsRef.current,
    correctBeats: correctStepsRef.current,
    mistakeCount: totalMistakesRef.current,
    mistakes: [], // populate from mistakeEventsRef if you want detail
    completedFully: totalMistakesRef.current < MAX_MISTAKES,
    tempo: tempoRef.current,
  });

    // ===== SASR LEVEL PROGRESS: record high score + check unlock =====
    const currentUserId = userIdRef.current;
    const normalizedLevel = normalizeSasrLevel(lessonLevel);
    let unlockedNext = false;

    if (currentUserId && normalizedLevel) {
      const { error: rpcError } = await supabase.rpc('record_sasr_level_score', {
        p_user_id: currentUserId,
        p_level: normalizedLevel,
        p_score: finalScore,
      });

      if (rpcError) {
        console.warn("Failed to record SASR level progress:", rpcError);
      } else {
        const idx = SASR_LEVEL_ORDER.indexOf(
          normalizedLevel as (typeof SASR_LEVEL_ORDER)[number],
        );
        const hasNextLevel = idx >= 0 && idx < SASR_LEVEL_ORDER.length - 1;
        if (finalScore >= 100 && hasNextLevel) {
          unlockedNext = true;
          console.log("🔓 100% scored — next level should now be unlocked");
        }
      }
    } else if (!currentUserId && normalizedLevel) {
      const res = saveGuestSasrLevelProgress(normalizedLevel, finalScore);
      unlockedNext = res.unlockedNext;
    } else {
      console.warn("No valid level param on this lesson URL — skipping SASR level progress update");
    }
    setNextLevelUnlocked(unlockedNext);

    // ✅ Show popup
    setShowScorePopup(true);
    
    console.log(`Correct notes: ${correctStepsRef.current}/${scoreableNotesRef.current}`);
    console.log(`Incorrect notes: ${incorrectNotesRef.current}`);
    console.log(`Base score: ${baseScore.toFixed(1)}%`);
    console.log(`Penalty: -${incorrectPenalty}%`);
    console.log(`Final score: ${finalScore}%`);
  }

async function handleEndOfPiece() {
  setIsPlaying(false);
  playModeRef.current = false;
  
  if (playbackTimerRef.current) {
    clearTimeout(playbackTimerRef.current);
    playbackTimerRef.current = null;
  }
  
  if (beatCursorRef.current) {
    beatCursorRef.current.stopPlayback();
  }
  
  await calculateAndShowScore();
}

  useEffect(() => {
  return () => {
    if (playbackTimerRef.current) clearTimeout(playbackTimerRef.current);
    if (countdownIntervalRef.current) clearInterval(countdownIntervalRef.current);
  };
}, []);

  // ========== NOTE TRACKING ==========
  function trackAndHighlightNote(midi: number) {
  const actualCurrentBeatIndex = currentCursorStepRef.current;
  
  console.log('🔍 trackAndHighlightNote called:', {
    midi,
    playModeActive: playModeRef.current,
    cursorExists: !!beatCursorRef.current,
    currentBeatIndex: actualCurrentBeatIndex
  });
  
  if (!beatCursorRef.current || !playModeRef.current) {
    console.log('⚠️ Ignoring note - not in play mode or no cursor');
    return;
  }

  const currentBeat = beatCursorRef.current.getBeatAt(actualCurrentBeatIndex);
  if (!currentBeat) {
    console.log('❌ No beat found at index', actualCurrentBeatIndex);
    return;
  }
  
  const expectedMIDI = currentBeat.expectedNotes.map(ht => ht + 12);
  const noteName = midiToNoteName(midi);
  const expectedNames = expectedMIDI.map(m => midiToNoteName(m)).join(', ');
  
  const isNoteStart = currentBeat.isNoteStart === true;
  const exactMatch = expectedMIDI.includes(midi);
  const isCorrect = exactMatch && isNoteStart;

  // 🚫 Prevent double scoring
  if (scoredStepsRef.current.has(actualCurrentBeatIndex)) {
    return;
  }

  
  console.log('🎹 Note pressed:', {
    played: `${noteName} (${midi})`,
    beat: actualCurrentBeatIndex,
    beatX: currentBeat?.staffEntryX?.toFixed(2),
    expected: expectedNames || 'Rest',
    expectedMIDI: expectedMIDI,
    isNoteStart: isNoteStart
  });
    
  // ✅ SCORING LOGIC with mistake tracking (TOTAL, not consecutive)
  if (isNoteStart) {
    scoredStepsRef.current.add(actualCurrentBeatIndex);

    if (isCorrect) {
      correctStepsRef.current += 1;
      // ✅ CHANGED: Don't reset mistake counter on correct notes
      console.log(`✅ CORRECT: ${correctStepsRef.current}`);
    } else {
      incorrectNotesRef.current += 1;
      totalMistakesRef.current += 1; // ✅ CHANGED: Increment total mistake counter
      setMistakeCountState(totalMistakesRef.current); // ✅ Update state immediately for UI
      console.log(`❌ INCORRECT at beat ${actualCurrentBeatIndex} (Total Mistakes: ${totalMistakesRef.current}/${MAX_MISTAKES})`);
      
      // ✅ Check if max mistakes reached
      if (totalMistakesRef.current >= MAX_MISTAKES) {
        stopPlaybackDueToMistakes();
        return; // Stop processing this note
      }
    }

  } else if (!exactMatch) {
    // Wrong note during sustain
    incorrectNotesRef.current += 1;
    totalMistakesRef.current += 1; // ✅ CHANGED: Count all mistakes
    setMistakeCountState(totalMistakesRef.current); // ✅ Update state immediately for UI
    console.log(`❌ Wrong sustain note (Total Mistakes: ${totalMistakesRef.current}/${MAX_MISTAKES})`);
    
    // ✅ Check if max mistakes reached
    if (totalMistakesRef.current >= MAX_MISTAKES) {
      stopPlaybackDueToMistakes();
      return;
    }
  }
  
  // Find graphical notes for highlighting
  let graphicalNotes: any[] = [];
  
  if (isCorrect) {
    graphicalNotes = beatCursorRef.current.findGraphicalNotesAtCurrentBeat(midi);
    console.log(`🔍 Found ${graphicalNotes.length} graphical notes for highlighting`);
  }
  
  const playedNote: PlayedNote = {
    midi,
    timestamp: Date.now(),
    cursorStep: actualCurrentBeatIndex,
    wasCorrect: isCorrect,
    graphicalNotes: graphicalNotes
  };
  
  playedNotesRef.current.push(playedNote);
  
  if (!isNoteStart && exactMatch) {
    console.log(`⚠️ Correct note but wrong timing (continuation beat) - marking as incorrect`);
  }
  
  console.log(`${isCorrect ? '✅' : '❌'} Drawing feedback`);
  
  drawFeedbackDot(osmdRef.current, midi, isCorrect, currentBeat, graphicalNotes);
}

  function midiToNoteName(midi: number): string {
    const noteNames = ['C', 'C#', 'D', 'D#', 'E', 'F', 'F#', 'G', 'G#', 'A', 'A#', 'B'];
    const octave = Math.floor(midi / 12) - 1;
    const noteName = noteNames[midi % 12];
    return `${noteName}${octave}`;
  }

function drawFeedbackDot(
  osmd: any,
  midi: number,
  isCorrect: boolean,
  beat: any,
  graphicalNotes?: any[]
) {
  if (!osmd?.drawer?.backend) return;

  const svg = osmd.drawer.backend.getSvgElement();
  if (!svg) return;

  const graphicSheet = osmd.GraphicSheet;
  const measureList = graphicSheet.MeasureList;

  let unitInPixels = 10;
  const innerElement = osmd.drawer?.backend?.getInnerElement?.();
  if (innerElement?.offsetWidth && graphicSheet?.ParentMusicSheet?.pageWidth) {
    unitInPixels = innerElement.offsetWidth / graphicSheet.ParentMusicSheet.pageWidth;
  }

  /* ===============================
     METHOD 1 — Correct Notes (VexFlow getBBox)
  =============================== */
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
      const cx = bbox.x + bbox.width / 2;
      const cy = bbox.y + bbox.height / 2;

      const el = document.createElementNS("http://www.w3.org/2000/svg", "circle");
      el.setAttribute("cx", cx.toString());
      el.setAttribute("cy", cy.toString());
      el.setAttribute("r", "5");
      el.classList.add("midi-ghost-note-correct");
      el.setAttribute("stroke-width", "2");
      svg.appendChild(el);
      activeHighlightsRef.current.add(el);
    }
    return;
  }

  /* ===============================
     METHOD 2 — Incorrect Notes (stave pitch projection)
  =============================== */
  if (!beat?.staffEntryX) return;

  const osmdHT = midi - 12;
  const EPSILON = 1e-6;
  const beatTime = beat.timestamp?.RealValue ?? 0;

  function halfToneToDiatonic(ht: number): number {
    const map = [0, 0, 1, 1, 2, 3, 3, 4, 4, 5, 5, 6];
    const oct = Math.floor(ht / 12);
    const chr = ((ht % 12) + 12) % 12;
    return oct * 7 + map[chr];
  }

  // Resolve staffIndex by pitch range
  const numStavesTotal = measureList[0]?.length ?? 1;
  let staffIndex = 0;

  const staffPitchRanges: { min: number; max: number }[] = [];
  for (let s = 0; s < numStavesTotal; s++) {
    let min = Infinity, max = -Infinity;
    for (let m = 0; m < measureList.length; m++) {
      for (const se of measureList[m]?.[s]?.staffEntries ?? []) {
        for (const gve of se.graphicalVoiceEntries ?? []) {
          for (const gn of gve.notes ?? []) {
            const ht = gn.sourceNote?.halfTone;
            if (ht == null || gn.sourceNote?.isRest?.()) continue;
            if (ht < min) min = ht;
            if (ht > max) max = ht;
          }
        }
      }
    }
    staffPitchRanges[s] = { min, max };
  }

  let bestDist = Infinity;
  for (let s = 0; s < staffPitchRanges.length; s++) {
    const { min, max } = staffPitchRanges[s];
    if (min === Infinity) continue;
    const mid = (min + max) / 2;
    const dist = Math.abs(mid - osmdHT);
    if (dist < bestDist) {
      bestDist = dist;
      staffIndex = s;
    }
  }

  // Get parentStaffLine for current system
  const targetMeasure = measureList[beat.measureIndex]?.[staffIndex];
  const parentStaffLine = targetMeasure?.parentStaffLine;

  // Find best anchor note
  type NoteRef = { ht: number; y: number; beatDist: number; vf: any };
  let bestAnchor: NoteRef | null = null;

  for (let m = 0; m < measureList.length; m++) {
    const measure = measureList[m]?.[staffIndex];
    if (!measure || measure.parentStaffLine !== parentStaffLine) continue;

    for (const staffEntry of measure.staffEntries ?? []) {
      const entryBeat = staffEntry.sourceStaffEntry?.Timestamp?.RealValue;
      if (entryBeat == null) continue;
      const dist = Math.abs(entryBeat - beatTime);

      for (const gve of staffEntry.graphicalVoiceEntries ?? []) {
        for (const gn of gve.notes ?? []) {
          if (gn.sourceNote?.isRest?.()) continue;
          const ht = gn.sourceNote?.halfTone;
          if (ht == null) continue;

          const vf = Array.isArray(gn.vfnote) ? gn.vfnote[0] : gn.vfnote;
          if (!vf) continue;

          const noteEl: SVGGraphicsElement | null = vf?.attrs?.el ?? null;
          if (!noteEl) continue;

          const notehead =
            (noteEl.querySelector(".vf-notehead") as SVGGraphicsElement) ??
            (noteEl.querySelector("path") as SVGGraphicsElement) ??
            (noteEl.querySelector("use") as SVGGraphicsElement);

          const bbox = (notehead ?? noteEl).getBBox();
          const anchorCenterY = bbox.y + bbox.height / 2;

          if (!bestAnchor || dist < bestAnchor.beatDist - EPSILON) {
            bestAnchor = { ht, y: anchorCenterY, beatDist: dist, vf };
          }
        }
      }
    }
  }

  if (!bestAnchor) {
    console.warn("No anchor for incorrect note");
    return;
  }

  // Get stave references for current system
  const currentMeasureRow = measureList[beat.measureIndex];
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

  const TREBLE_STAFF_LINES = 4;
  const trebleLineGap = (trebleStaveObj.getBottomY() - trebleStaveObj.getYForLine(0)) / TREBLE_STAFF_LINES;
  const trebleStep = trebleLineGap / 2;

  const nD = halfToneToDiatonic(osmdHT);
  let cy: number;

  if (bassStaveObj && bassStaveObj.y !== trebleStaveObj?.y && osmdHT < 48) {
    const bassTopLineY = bassStaveObj.getYForLine(0);
    const bassStep = (bassStaveObj.getYForLine(4) - bassTopLineY) / 4 / 2;
    cy = bassTopLineY + (halfToneToDiatonic(43) - nD) * bassStep + bassStep * 0.9;
  } else {
    const trebleTopLineY = trebleStaveObj.getYForLine(0);
    const trebleStep2 = (trebleStaveObj.getYForLine(4) - trebleTopLineY) / 4 / 2;
    cy = trebleTopLineY + (halfToneToDiatonic(64) - nD) * trebleStep2 + trebleStep2 * 0.95;
  }

  const cx = beat.staffEntryX;

  const dot = document.createElementNS("http://www.w3.org/2000/svg", "circle");
  dot.setAttribute("cx", cx.toString());
  dot.setAttribute("cy", cy.toString());
  dot.setAttribute("r", "5");
  dot.setAttribute("fill", "red");
  dot.setAttribute("opacity", "1");
  dot.classList.add("midi-ghost-note-incorrect");
  svg.appendChild(dot);
  activeHighlightsRef.current.add(dot);
}

function clearAllTracking() {
  playedNotesRef.current = [];
  
  activeHighlightsRef.current.forEach((element) => {
    try {
      if (element.parentNode) {
        element.parentNode.removeChild(element);
      }
    } catch (e) {
      console.warn('Failed to remove highlight:', e);
    }
  });
  
  activeHighlightsRef.current.clear();
  console.log('🧹 Cleared all tracking and highlights');
}

  function getCurrentBeatInfo() {
    if (!beatCursorRef.current) return null;
    
    const beat = beatCursorRef.current.getCurrentBeat();
    if (!beat) return null;
    
    return {
      beatIndex: beat.index,
      measure: beat.measureIndex + 1,
      beatInMeasure: beat.beatInMeasure + 1,
      expectedNotes: beatCursorRef.current.getCurrentExpectedMIDI()
        .map(m => midiToNoteName(m))
        .join(', ')
    };
  }

  // ========== UI ==========
  return (
    <>
      {uploadError && (
        <div className="bg-red-50 border-b border-red-200 px-4 py-2 text-center text-sm text-red-700">
          {uploadError}
        </div>
      )}
      <SasrPlayControls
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
          const rect = e.currentTarget.getBoundingClientRect();
          const x = e.clientX - rect.left;
          const percent = x / rect.width;
          const targetBeat = Math.floor(percent * totalSteps);
          
          if (beatCursorRef.current) {
            beatCursorRef.current.setPosition(targetBeat);
            
            setCurrentBeatIndex(targetBeat);
            currentCursorStepRef.current = targetBeat;
            setPlayIndex(targetBeat);
            
            const expectedMIDI = beatCursorRef.current.getCurrentExpectedMIDI();
            setCurrentStepNotes(expectedMIDI);
            currentStepNotesRef.current = expectedMIDI;
            
            console.log(`📍 Seeked to beat ${targetBeat}`);
          }
        }}
        containerRef={containerRef}
        countdown={countdown}
        progressPercent={progressPercent}
        courseTitle={courseTitle}
        mistakeCount={mistakeCountState}
        maxMistakes={MAX_MISTAKES}
        playCount={playCount}
  tempo={tempo}
  onPlay={startPlayback}
  onPause={pausePlayback}
  onTempoChange={(bpm) => {
    setTempo(bpm);
    tempoRef.current = bpm;
  }}
      />
      
      {/* ✅ NEW: Score Popup */}
      {showScorePopup && (
        <div style={{
          position: 'fixed',
          top: 0,
          left: 0,
          right: 0,
          bottom: 0,
          background: 'rgba(0, 0, 0, 0.7)',
          display: 'flex',
          alignItems: 'center',
          justifyContent: 'center',
          zIndex: 10001
        }}>
          <div style={{
            background: 'white',
            borderRadius: '12px',
            padding: '40px',
            maxWidth: '500px',
            width: '90%',
            boxShadow: '0 10px 40px rgba(0,0,0,0.3)',
            textAlign: 'center'
          }}>
            <h2 style={{ margin: '0 0 20px 0', fontSize: '32px', color: '#333' }}>
              {totalMistakesRef.current >= MAX_MISTAKES ? '🛑 Practice Stopped' : '🎉 Complete!'}
            </h2>
            
            {totalMistakesRef.current >= MAX_MISTAKES && (
              <p style={{ 
                fontSize: '18px', 
                color: '#f44336', 
                marginBottom: '20px',
                fontWeight: 'bold'
              }}>
                {MAX_MISTAKES} mistakes made - Keep practicing!
              </p>
            )}
            
            <div style={{
              fontSize: '64px',
              fontWeight: 'bold',
              color: (score ?? 0) >= 80 ? '#4caf50' : (score ?? 0) >= 60 ? '#ff9800' : '#f44336',
              margin: '20px 0'
            }}>
              {score ?? 0}%
            </div>
            
            <div style={{ fontSize: '16px', color: '#666', marginBottom: '30px' }}>
              <div style={{ marginBottom: '10px' }}>
                <span style={{ color: '#4caf50' }}>✓ Correct: {correctStepsRef.current}</span>
                {' / '}
                <span style={{ color: '#f44336' }}>✗ Incorrect: {incorrectNotesRef.current}</span>
              </div>
              <div>Total Scoreable Notes: {scoreableNotesRef.current}</div>
              
              {isNewHighScore && (
                <div style={{ 
                  marginTop: '15px', 
                  fontSize: '20px', 
                  color: '#ffd700',
                  fontWeight: 'bold'
                }}>
                  🏆 NEW HIGH SCORE!
                </div>
              )}
              
              {prevHighScore !== null && (
                <div style={{ marginTop: '10px', fontSize: '14px' }}>
                  Previous High Score: {prevHighScore}%
                </div>
              )}

              {nextLevelUnlocked && (
                <div style={{
                  marginTop: '15px',
                  fontSize: '18px',
                  color: '#4caf50',
                  fontWeight: 'bold'
                }}>
                  🔓 Next level unlocked!
                </div>
              )}
            </div>
            
            <div style={{ display: 'flex', gap: '10px', justifyContent: 'center' }}>
              <button
                onClick={() => {
                  setShowScorePopup(false);
                  startPlayback();
                }}
                style={{
                  padding: '12px 24px',
                  fontSize: '16px',
                  background: '#4caf50',
                  color: 'white',
                  border: 'none',
                  borderRadius: '6px',
                  cursor: 'pointer',
                  fontWeight: 'bold'
                }}
              >
                Try Again
              </button>
              
              <button
                onClick={() => setShowScorePopup(false)}
                style={{
                  padding: '12px 24px',
                  fontSize: '16px',
                  background: '#666',
                  color: 'white',
                  border: 'none',
                  borderRadius: '6px',
                  cursor: 'pointer'
                }}
              >
                Close
              </button>
            </div>
          </div>
        </div>
      )}
    </>
  );
}

export default function Test2HybridFull() {
  return (
    <Suspense fallback={<div>Loading...</div>}>
      <SasrLesson />
    </Suspense>
  );
}