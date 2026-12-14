/* eslint-disable @typescript-eslint/no-unused-vars */
/* eslint-disable @typescript-eslint/no-explicit-any */
"use client";

import React, { Suspense, useEffect, useRef, useState } from "react";
import { OpenSheetMusicDisplay } from "opensheetmusicdisplay";
import * as Tone from "tone";
import { Sampler } from "tone";
import CursorControls from "@/features/components/cursorcontrols";
import { useRouter, useSearchParams } from "next/navigation";
import { BeatCursor, type RealTimeBeatPosition } from "@/features/playback/beatcursor";
import { saveSession } from "@/datastore/sessionstorage";

interface PlayedNote {
  midi: number;
  timestamp: number;
  cursorStep: number;
  wasCorrect: boolean;
  graphicalNotes?: any[];
}

function LibraryPlayerContent() {
  const router = useRouter();
  const searchparams = useSearchParams();

  // ── Read from query params ──────────────────────────────────────────────────
  const courseTitle = searchparams.get("title") || "Lesson";
  // file param comes from the JSON, e.g. "/library/Arabesque_L._66_No._1_in_E_Major.mxl"
  // This is served directly from Next.js public folder
  const fileName = searchparams.get("file") || "";
  const source = searchparams.get("source") || "library";

  // Redirect cleanly to /library if visited without a file parameter
  useEffect(() => {
    if (!fileName) {
      router.replace("/library");
    }
  }, [fileName, router]);

  // The xml URL to load into OSMD — served from /public via Next.js static serving
  const xml = fileName;

  // ── Refs & State (unchanged from your implementation) ──────────────────────
  const containerRef = useRef<HTMLDivElement | null>(null);
  const osmdRef = useRef<any>(null);
  const hasInitializedOSMD = useRef(false);
  const scoreableNotesRef = useRef(0);
  const sessionStartRef = useRef<number | null>(null);
  const attemptCountRef = useRef(0);
  const samplerRef = useRef<Sampler | null>(null);
  const midiInRef = useRef<MIDIInput | null>(null);
  const beatCursorRef = useRef<BeatCursor | null>(null);
  const playModeRef = useRef<boolean>(false);
  const currentStepNotesRef = useRef<number[]>([]);
  const currentCursorStepRef = useRef<number>(0);
  const playbackMidiGuard = useRef<number>(0);
  const totalStepsRef = useRef(0);
  const correctStepsRef = useRef(0);
  const incorrectNotesRef = useRef(0);
  const scoredStepsRef = useRef<Set<number>>(new Set());
  const playedNotesRef = useRef<PlayedNote[]>([]);
  const activeHighlightsRef = useRef<Set<any>>(new Set());
  const playbackIntervalRef = useRef<NodeJS.Timeout | null>(null);
  const rafRef = useRef<number | null>(null);
  const beatStartTimeRef = useRef<number>(0);
  const playbackStartPerfRef = useRef<number>(0);
  const playbackStartQuarterRef = useRef<number>(0);
  const lastPitchHitPerfRef = useRef<Map<number, number>>(new Map());
  const beatHitNotesRef = useRef<Map<number, Set<number>>>(new Map());
  const beatAdvancedRef = useRef<boolean>(false);
  const tempoRef = useRef(100);
  const highScoreRef = useRef<number | null>(null);
  const initTimeoutRef = useRef<ReturnType<typeof setTimeout> | null>(null);
  const resizeTimeoutRef = useRef<ReturnType<typeof setTimeout> | null>(null);
  const fileNameRef = useRef(fileName);
  const courseTitleRef = useRef(courseTitle);
  const sourceRef = useRef(source);
  const lessonIdRef = useRef(searchparams.get("lessonid") || "0");
  fileNameRef.current = fileName;
  courseTitleRef.current = courseTitle;
  sourceRef.current = source;
  lessonIdRef.current = searchparams.get("lessonid") || "0";

  const startPlaybackRef = useRef<() => void>(() => {});
  const pausePlaybackRef = useRef<() => void>(() => {});
  const trackAndHighlightNoteRef = useRef<(midi: number) => void>(() => {});

  const [isPlaying, setIsPlaying] = useState(false);
  const [playIndex, setPlayIndex] = useState(0);
  const [totalSteps, setTotalSteps] = useState(0);
  const [midiOutputs, setMidiOutputs] = useState<MIDIOutput[]>([]);
  const [currentStepNotes, setCurrentStepNotes] = useState<number[]>([]);
  const [score, setScore] = useState<number | null>(null);
  const [countdown, setCountdown] = useState<number | null>(null);
  const [highScore, setHighScore] = useState<number | null>(null);
  const [lastScore, setLastScore] = useState<number | null>(null);
  const [currentBeatIndex, setCurrentBeatIndex] = useState<number>(0);
  const [tempo, setTempo] = useState(100);
  const [showScorePopup, setShowScorePopup] = useState(false);

  useEffect(() => {
    tempoRef.current = tempo;
  }, [tempo]);

  // ── Persist high/last score scoped by piece ──────────────────────────────────
  useEffect(() => {
    const scope = encodeURIComponent(fileName || courseTitle || "default");
    const highKey = `keynata_musiclibrary_highScore:${scope}`;
    const lastKey = `keynata_musiclibrary_lastScore:${scope}`;

    highScoreRef.current = null;
    setHighScore(null);
    setLastScore(null);

    try {
      const hsStr = localStorage.getItem(highKey);
      const lsStr = localStorage.getItem(lastKey);
      if (hsStr !== null) {
        const hs = Number(hsStr);
        if (!Number.isNaN(hs)) {
          highScoreRef.current = hs;
          setHighScore(hs);
        }
      }
      if (lsStr !== null) {
        const ls = Number(lsStr);
        if (!Number.isNaN(ls)) setLastScore(ls);
      }
    } catch {
      // ignore storage errors
    }
  }, [fileName, courseTitle]);

  // ── Inject highlight CSS ────────────────────────────────────────────────────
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

  // ── OSMD init — loads xml from public folder ────────────────────────────────
  useEffect(() => {
    attemptCountRef.current = 0;

    if (!containerRef.current) return;
    if (hasInitializedOSMD.current) {
      console.log("⚠️ OSMD already initialized, skipping");
      return;
    }

    if (!xml) {
      console.warn("No file param provided");
      return;
    }

    const osmd = new OpenSheetMusicDisplay(containerRef.current, {
      backend: "svg",
      autoResize: true,
      drawingParameters: "default",
      followCursor: false,
      drawTitle: false,
      drawSubtitle: false,
      drawComposer: false,
      drawLyricist: false,
    });

    let cancelled = false;

    (async () => {
      try {
        // xml is e.g. "/library/Canon_in_D.mxl" — Next.js serves this from /public
        await osmd.load(xml);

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
        hasInitializedOSMD.current = true;

        if (osmd.cursor) osmd.cursor.hide();

        if (initTimeoutRef.current) clearTimeout(initTimeoutRef.current);
        initTimeoutRef.current = setTimeout(() => {
          initTimeoutRef.current = null;
          if (cancelled || !osmdRef.current) return;

          try {
            const beatCursor = new BeatCursor(osmdRef.current);
            beatCursorRef.current = beatCursor;

            const totalBeats = beatCursor.getTotalBeats();
            setTotalSteps(totalBeats);
            totalStepsRef.current = totalBeats;
            setCurrentBeatIndex(0);
            currentCursorStepRef.current = 0;

            const expectedMIDI = beatCursor.getCurrentExpectedMIDI();
            setCurrentStepNotes(expectedMIDI);
            currentStepNotesRef.current = expectedMIDI;

            console.log(`✅ Beat cursor initialized: ${totalBeats} beats`);
          } catch (error) {
            console.warn("⚠️ Failed to create beat cursor:", error);
          }
        }, 200);
      } catch (e) {
        console.warn("OSMD load/render error:", e);
      }
    })();

    const onResize = () => {
      try {
        if (!osmdRef.current) return;
        osmd.render();

        if (resizeTimeoutRef.current) clearTimeout(resizeTimeoutRef.current);
        resizeTimeoutRef.current = setTimeout(() => {
          resizeTimeoutRef.current = null;
          if (cancelled || !beatCursorRef.current || !osmdRef.current) return;
          const currentIndex = beatCursorRef.current.getCurrentIndex();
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
      window.removeEventListener("resize", onResize);
      if (initTimeoutRef.current) {
        clearTimeout(initTimeoutRef.current);
        initTimeoutRef.current = null;
      }
      if (resizeTimeoutRef.current) {
        clearTimeout(resizeTimeoutRef.current);
        resizeTimeoutRef.current = null;
      }
      if (beatCursorRef.current) {
        beatCursorRef.current.destroy();
        beatCursorRef.current = null;
      }
      osmdRef.current = null;
      hasInitializedOSMD.current = false;
    };
  }, [xml]);

  // ── Sampler setup ───────────────────────────────────────────────────────────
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
          A7: "A7.mp3", C8: "C8.mp3",
        },
        baseUrl: "https://tonejs.github.io/audio/salamander/",
        release: 1,
      }).toDestination();

      for (let i = 0; i < 200; i++) {
        if (sampler.loaded) break;
        await new Promise((r) => setTimeout(r, 50));
      }

      if (!mounted) { try { sampler.dispose(); } catch (e) {} return; }
      samplerRef.current = sampler;
    }
    createSampler();
    return () => { mounted = false; };
  }, []);

  // ── MIDI setup ──────────────────────────────────────────────────────────────
  useEffect(() => {
    if (!("requestMIDIAccess" in navigator)) return;
    let active = true;

    navigator.requestMIDIAccess({ sysex: false }).then((m) => {
      if (!active) return;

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

          if (isNoteOn && playModeRef.current) {
            trackAndHighlightNoteRef.current(key);
          }
        };
      }
    }).catch((e) => console.warn("No MIDI access", e));

    return () => {
      active = false;
      try { if (midiInRef.current) midiInRef.current.onmidimessage = null; } catch {}
    };
  }, []);

  // ── Keyboard handler ────────────────────────────────────────────────────────
  useEffect(() => {
    const keyToMidi: Record<string, number> = {
      a: 60, w: 61, s: 62, e: 63, d: 64, f: 65,
      t: 66, g: 67, y: 68, h: 69, u: 70, j: 71, k: 72,
    };

    const onKey = async (ev: KeyboardEvent) => {
      const targetTag = (ev.target as HTMLElement | null)?.tagName;
      if (targetTag === "INPUT" || targetTag === "TEXTAREA" || targetTag === "SELECT") {
        return;
      }

      if (ev.code === "Space") {
        if (ev.repeat) return;
        ev.preventDefault();
        if (playModeRef.current) pausePlaybackRef.current();
        else startPlaybackRef.current();
        return;
      }

      const midiNote = keyToMidi[ev.key.toLowerCase()];
      if (midiNote && !ev.repeat) {
        ev.preventDefault();
        if (samplerRef.current && Tone.context.state !== "running") await Tone.start();
        if (samplerRef.current) samplerRef.current.triggerAttackRelease(midiToName(midiNote), "8n");
        if (playModeRef.current) trackAndHighlightNoteRef.current(midiNote);
      }
    };

    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, []);

  const countdownIntervalRef = useRef<ReturnType<typeof setInterval> | null>(null);

  function clearCountdownInterval() {
    if (countdownIntervalRef.current) {
      clearInterval(countdownIntervalRef.current);
      countdownIntervalRef.current = null;
    }
    setCountdown(null);
  }

  // ── Playback ────────────────────────────────────────────────────────────────
  function startPlayback() {
    if (!beatCursorRef.current) return;

    clearCountdownInterval();
    if (rafRef.current) { cancelAnimationFrame(rafRef.current); rafRef.current = null; }
    if (playbackIntervalRef.current) { clearInterval(playbackIntervalRef.current); playbackIntervalRef.current = null; }

    clearAllTracking();
    attemptCountRef.current += 1;
    beatCursorRef.current.reset();
    setCurrentBeatIndex(0);
    currentCursorStepRef.current = 0;
    setPlayIndex(0);
    setIsPlaying(true);
    playModeRef.current = true;

    const totalBeats = beatCursorRef.current.getTotalBeats();
    let scoreableCount = 0;
    beatAdvancedRef.current = false;
    beatStartTimeRef.current = 0;

    for (let i = 0; i < totalBeats; i++) {
      const beat = beatCursorRef.current.getBeatAt(i);
      if (beat?.isNoteStart && beat.expectedNotes.length > 0) scoreableCount++;
    }

    totalStepsRef.current = totalBeats;
    scoreableNotesRef.current = scoreableCount;
    correctStepsRef.current = 0;
    incorrectNotesRef.current = 0;
    scoredStepsRef.current.clear();

    const expectedMIDI = beatCursorRef.current.getCurrentExpectedMIDI();
    setCurrentStepNotes(expectedMIDI);
    currentStepNotesRef.current = expectedMIDI;
    sessionStartRef.current = Date.now();

    setCountdown(3);
    let countdownValue = 3;
    countdownIntervalRef.current = setInterval(() => {
      countdownValue--;
      setCountdown(countdownValue);
      if (countdownValue <= 0) {
        clearCountdownInterval();
        if (!playModeRef.current) return;
        if (beatCursorRef.current) beatCursorRef.current.startPlayback();
        startAutomaticPlayback();
      }
    }, 1000);
  }

  function getCurrentRealTimeQuarterBeat(): number {
    const bc = beatCursorRef.current;
    if (!bc) return 0;
    if (!playModeRef.current || playbackStartPerfRef.current <= 0) {
      const curBeat = bc.getBeatAt(currentCursorStepRef.current);
      return curBeat ? curBeat.timestamp.RealValue * 4 : 0;
    }
    const elapsedSec = Math.max(0, (performance.now() - playbackStartPerfRef.current) / 1000);
    return playbackStartQuarterRef.current + elapsedSec * (Math.max(30, tempoRef.current) / 60);
  }

  function startAutomaticPlayback() {
    if (playbackIntervalRef.current) { clearInterval(playbackIntervalRef.current); playbackIntervalRef.current = null; }
    if (rafRef.current) { cancelAnimationFrame(rafRef.current); rafRef.current = null; }

    const bc = beatCursorRef.current;
    if (!bc) return;
    const totalBeats = bc.getTotalBeats();
    if (totalBeats === 0) return;

    const startIdx = bc.getCurrentIndex();
    const startBeat = bc.getBeatAt(startIdx);
    const lastBeat = bc.getBeatAt(totalBeats - 1);
    const startQuarter = startBeat ? startBeat.timestamp.RealValue * 4 : 0;
    const endQuarter =
      (lastBeat ? lastBeat.timestamp.RealValue * 4 : startQuarter) +
      bc.getBeatDurationInQuarters(totalBeats - 1);

    beatStartTimeRef.current = performance.now();
    playbackStartPerfRef.current = performance.now();
    playbackStartQuarterRef.current = startQuarter;

    function tick() {
      if (!playModeRef.current || !beatCursorRef.current) return;

      const cursor = beatCursorRef.current;
      const currentQBeat = getCurrentRealTimeQuarterBeat();

      if (currentQBeat >= endQuarter - 0.015) {
        rafRef.current = null;
        handleEndOfPiece();
        return;
      }

      // Smooth 60fps real-time unquantized playhead
      cursor.setContinuousQuarterBeat(currentQBeat);

      let targetIdx = currentCursorStepRef.current;
      for (let i = 0; i < totalBeats; i++) {
        const b = cursor.getBeatAt(i);
        if (!b) continue;
        if (b.timestamp.RealValue * 4 <= currentQBeat + 0.012) {
          targetIdx = i;
        } else {
          break;
        }
      }

      if (targetIdx !== currentCursorStepRef.current) {
        currentCursorStepRef.current = targetIdx;
        setCurrentBeatIndex(targetIdx);
        setPlayIndex(targetIdx);
        const beat = cursor.getBeatAt(targetIdx);
        const nextMIDI = (beat?.expectedNotes ?? []).map((ht: number) => ht + 12);
        setCurrentStepNotes(nextMIDI);
        currentStepNotesRef.current = nextMIDI;
        cursor.setDefaultColor(targetIdx);
      }

      rafRef.current = requestAnimationFrame(tick);
    }
    rafRef.current = requestAnimationFrame(tick);
  }

  function pausePlayback() {
    clearCountdownInterval();
    setIsPlaying(false);
    playModeRef.current = false;
    if (rafRef.current) { cancelAnimationFrame(rafRef.current); rafRef.current = null; }
    if (playbackIntervalRef.current) { clearInterval(playbackIntervalRef.current); playbackIntervalRef.current = null; }
    if (beatCursorRef.current) beatCursorRef.current.stopPlayback();
  }

  function handleEndOfPiece() {
    clearCountdownInterval();
    setIsPlaying(false);
    playModeRef.current = false;
    if (rafRef.current) { cancelAnimationFrame(rafRef.current); rafRef.current = null; }
    if (beatCursorRef.current) beatCursorRef.current.stopPlayback();

    const correct = correctStepsRef.current;
    const incorrect = incorrectNotesRef.current;
    const scoreable = scoreableNotesRef.current;
    let finalScore = 0;

    if (scoreable > 0) {
      const precision = correct + incorrect > 0 ? correct / (correct + incorrect) : 0;
      const recall = correct / scoreable;
      finalScore = Math.round(precision * recall * 100);
    }

    const activeFileName = fileNameRef.current;
    const activeTitle = courseTitleRef.current;
    const activeSource = sourceRef.current;
    const activeLessonId = lessonIdRef.current;
    const scope = encodeURIComponent(activeFileName || activeTitle || "default");
    const highKey = `keynata_musiclibrary_highScore:${scope}`;
    const lastKey = `keynata_musiclibrary_lastScore:${scope}`;

    setScore(finalScore);
    setLastScore(finalScore);
    try {
      localStorage.setItem(lastKey, finalScore.toString());
    } catch {
      // ignore storage errors
    }

    const prevHigh = highScoreRef.current;
    if (prevHigh === null || finalScore > prevHigh) {
      highScoreRef.current = finalScore;
      setHighScore(finalScore);
      try {
        localStorage.setItem(highKey, finalScore.toString());
      } catch {
        // ignore storage errors
      }
    }

    const endTime = Date.now();
    const startTime = sessionStartRef.current ?? endTime;
    const durationSec = Math.round((endTime - startTime) / 1000);
    const accuracy = scoreableNotesRef.current > 0
      ? Math.round((correctStepsRef.current / scoreableNotesRef.current) * 100)
      : 0;

    const lessonUID = `${activeSource}-${activeLessonId}`;

    saveSession({
      id: crypto.randomUUID(),
      startedAt: startTime,
      endedAt: endTime,
      durationSec,
      sessionCategory: "music_library",
      lessonFile: activeFileName || undefined,
      tempoBpm: tempoRef.current,
      lesson: { uid: lessonUID, id: activeLessonId, title: activeTitle, source: activeSource },
      performance: {
        attempts: Math.max(1, attemptCountRef.current),
        score: finalScore,
        accuracy,
        correctNotes: correctStepsRef.current,
        incorrectNotes: incorrectNotesRef.current,
        totalScoreable: scoreableNotesRef.current,
      },
    });
  }

  useEffect(() => {
    const onVisibility = () => {
      if (document.visibilityState === "hidden" && playModeRef.current) {
        pausePlaybackRef.current();
      }
    };
    const onGlobalPause = () => {
      if (playModeRef.current) pausePlaybackRef.current();
    };
    document.addEventListener("visibilitychange", onVisibility);
    window.addEventListener("keynata:visibility-pause", onGlobalPause);
    return () => {
      document.removeEventListener("visibilitychange", onVisibility);
      window.removeEventListener("keynata:visibility-pause", onGlobalPause);
      if (countdownIntervalRef.current) {
        clearInterval(countdownIntervalRef.current);
        countdownIntervalRef.current = null;
      }
      if (playbackIntervalRef.current) {
        clearInterval(playbackIntervalRef.current);
        playbackIntervalRef.current = null;
      }
      if (rafRef.current) {
        cancelAnimationFrame(rafRef.current);
        rafRef.current = null;
      }
      playModeRef.current = false;
      beatCursorRef.current?.stopPlayback();
      try {
        samplerRef.current?.dispose();
        samplerRef.current = null;
      } catch {
        /* ignore */
      }
    };
  }, []);

  // ── Real-time unquantized note tracking ─────────────────────────────────────
  function trackAndHighlightNote(midi: number) {
    const bc = beatCursorRef.current;
    if (!bc || !playModeRef.current) return;

    const nowPerf = performance.now();
    const prevSamePitch = lastPitchHitPerfRef.current.get(midi);
    if (prevSamePitch != null && nowPerf - prevSamePitch < 40) return;
    lastPitchHitPerfRef.current.set(midi, nowPerf);

    const exactQuarterBeat = getCurrentRealTimeQuarterBeat();
    const { position: rtPos } = bc.getQuantizedPositionForQuarterBeat(exactQuarterBeat);
    const liveBeatIdx = rtPos?.beatIndex ?? currentCursorStepRef.current;
    const liveBeat = bc.getBeatAt(liveBeatIdx);
    if (!liveBeat) return;

    const totalBeats = bc.getTotalBeats();
    const TIMING_WINDOW_QUARTERS = 0.38;
    let matchedBeatIdx: number | null = null;
    let matchedBeatObj = liveBeat;
    let matchedExpected: number[] = [];
    let bestDist = Infinity;

    for (let idx = 0; idx < totalBeats; idx++) {
      const candidate = bc.getBeatAt(idx);
      if (!candidate?.isNoteStart) continue;
      const candQuarter = candidate.timestamp.RealValue * 4;
      const d = Math.abs(candQuarter - exactQuarterBeat);
      if (d > TIMING_WINDOW_QUARTERS) {
        if (candQuarter > exactQuarterBeat + TIMING_WINDOW_QUARTERS) break;
        continue;
      }
      if (d >= bestDist) continue;
      const candNotes = (candidate.startNotes ?? candidate.expectedNotes ?? []).map(
        (ht: number) => ht + 12,
      );
      if (!candNotes.includes(midi)) continue;
      if (beatHitNotesRef.current.get(idx)?.has(midi)) continue;

      bestDist = d;
      matchedBeatIdx = idx;
      matchedBeatObj = candidate;
      matchedExpected = candNotes;
    }

    if (matchedBeatIdx !== null) {
      const hitSet = beatHitNotesRef.current.get(matchedBeatIdx) ?? new Set<number>();
      hitSet.add(midi);
      beatHitNotesRef.current.set(matchedBeatIdx, hitSet);
      if (
        matchedExpected.every((exp) => hitSet.has(exp)) &&
        !scoredStepsRef.current.has(matchedBeatIdx)
      ) {
        scoredStepsRef.current.add(matchedBeatIdx);
        correctStepsRef.current += 1;
      }
      bc.flashCorrect();
      const graphicalNotes = bc.findGraphicalNotesAtBeatIndex(matchedBeatIdx, midi);
      playedNotesRef.current.push({ midi, timestamp: Date.now(), cursorStep: matchedBeatIdx, wasCorrect: true, graphicalNotes });
      drawFeedbackDot(osmdRef.current, midi, true, matchedBeatObj, graphicalNotes, rtPos);
      return;
    }

    incorrectNotesRef.current += 1;
    bc.flashIncorrect();
    playedNotesRef.current.push({ midi, timestamp: Date.now(), cursorStep: liveBeatIdx, wasCorrect: false, graphicalNotes: [] });
    drawFeedbackDot(osmdRef.current, midi, false, liveBeat, [], rtPos);
  }

  startPlaybackRef.current = startPlayback;
  pausePlaybackRef.current = pausePlayback;
  trackAndHighlightNoteRef.current = trackAndHighlightNote;

  function midiToName(num: number) {
    const octave = Math.floor(num / 12) - 1;
    const names = ["C","C#","D","D#","E","F","F#","G","G#","A","A#","B"];
    return names[(num % 12 + 12) % 12] + octave;
  }

  function midiToNoteName(midi: number): string {
    const noteNames = ["C","C#","D","D#","E","F","F#","G","G#","A","A#","B"];
    return `${noteNames[midi % 12]}${Math.floor(midi / 12) - 1}`;
  }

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
        const vfNote = Array.isArray(gNote?.vfnote) ? gNote.vfnote[0] : gNote?.vfnote ?? gNote?.VexFlowNote;
        const noteEl: SVGGraphicsElement | null = vfNote?.attrs?.el ?? null;
        if (!noteEl) continue;
        const notehead =
          (noteEl.querySelector(".vf-notehead") as SVGGraphicsElement) ??
          (noteEl.querySelector("path") as SVGGraphicsElement) ??
          (noteEl.querySelector("use") as SVGGraphicsElement);
        const bbox = (notehead ?? noteEl).getBBox();
        const el = document.createElementNS("http://www.w3.org/2000/svg", "circle");
        el.setAttribute("cx", (realTimePos?.x ?? (bbox.x + bbox.width / 2)).toString());
        el.setAttribute("cy", (bbox.y + bbox.height / 2).toString());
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

    const clampedMeasureIdx = Math.max(0, Math.min(measureList.length - 1, resolvedMeasureIdx));
    const currentMeasureRow = measureList[clampedMeasureIdx];
    const currentSystemStaffLines: any[] = [];
    for (let s = 0; s < (currentMeasureRow?.length ?? 0); s++) {
      currentSystemStaffLines[s] = currentMeasureRow[s]?.parentStaffLine ?? null;
    }

    const systemStavesBySlot: any[] = [];
    for (let s = 0; s < (currentMeasureRow?.length ?? 0); s++) {
      const targetStaffLine = currentSystemStaffLines[s];
      for (let m = 0; m < measureList.length; m++) {
        const ms = measureList[m]?.[s];
        if (!ms) continue;
        if (targetStaffLine && ms.parentStaffLine !== targetStaffLine) continue;
        if (ms.stave?.y != null) { systemStavesBySlot[s] = ms.stave; break; }
        for (const se of ms.staffEntries ?? []) {
          for (const gve of se.graphicalVoiceEntries ?? []) {
            for (const gn of gve.notes ?? []) {
              const vf = Array.isArray(gn.vfnote) ? gn.vfnote[0] : gn.vfnote;
              if (vf?.stave?.y != null) { systemStavesBySlot[s] = vf.stave; break; }
            }
            if (systemStavesBySlot[s]) break;
          }
          if (systemStavesBySlot[s]) break;
        }
        if (systemStavesBySlot[s]) break;
      }
    }

    const sortedStaves = systemStavesBySlot.filter(Boolean).sort((a, b) => a.y - b.y);
    const trebleStaveObj = sortedStaves[0];
    const bassStaveObj = sortedStaves[sortedStaves.length - 1];
    if (!trebleStaveObj) return;

    const nD = halfToneToDiatonic(osmdHT);
    let cy: number;

    if (bassStaveObj && bassStaveObj.y !== trebleStaveObj?.y && osmdHT < 48) {
      const bassTopLineY = bassStaveObj.getYForLine(0);
      const bassStep = (bassStaveObj.getYForLine(4) - bassTopLineY) / 4 / 2;
      cy = bassTopLineY + (halfToneToDiatonic(43) - nD) * bassStep + bassStep * 0.9;
    } else {
      const trebleTopLineY = trebleStaveObj.getYForLine(0);
      const trebleStep = (trebleStaveObj.getYForLine(4) - trebleTopLineY) / 4 / 2;
      cy = trebleTopLineY + (halfToneToDiatonic(64) - nD) * trebleStep + trebleStep * 0.95;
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
    dot.classList.add(isCorrect ? "midi-ghost-note-correct" : "midi-ghost-note-incorrect");
    svg.appendChild(dot);
    activeHighlightsRef.current.add(dot);
  }

  function clearAllTracking() {
    playedNotesRef.current = [];
    lastPitchHitPerfRef.current.clear();
    beatHitNotesRef.current.clear();
    activeHighlightsRef.current.forEach((element) => {
      try { if (element.parentNode) element.parentNode.removeChild(element); } catch (e) {}
    });
    activeHighlightsRef.current.clear();
  }

  function getCurrentBeatInfo() {
    if (!beatCursorRef.current) return null;
    const beat = beatCursorRef.current.getCurrentBeat();
    if (!beat) return null;
    return {
      beatIndex: beat.index,
      measure: beat.measureIndex + 1,
      beatInMeasure: beat.beatInMeasure + 1,
      expectedNotes: beatCursorRef.current.getCurrentExpectedMIDI().map((m) => midiToNoteName(m)).join(", "),
    };
  }

  const progressPercent = totalSteps
    ? Math.round((currentBeatIndex / Math.max(1, totalSteps - 1)) * 100)
    : 0;

  // ── UI ──────────────────────────────────────────────────────────────────────
  return (
    <>
      <CursorControls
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
          if (!beatCursorRef.current || totalSteps <= 0) return;
          const rect = e.currentTarget.getBoundingClientRect();
          if (rect.width <= 0) return;
          const percent = Math.max(0, Math.min(1, (e.clientX - rect.left) / rect.width));
          const targetBeat = Math.max(0, Math.min(totalSteps - 1, Math.floor(percent * totalSteps)));

          beatCursorRef.current.setPosition(targetBeat);
          beatStartTimeRef.current = performance.now();
          beatAdvancedRef.current = false;
          setCurrentBeatIndex(targetBeat);
          currentCursorStepRef.current = targetBeat;
          setPlayIndex(targetBeat);
          const expectedMIDI = beatCursorRef.current.getCurrentExpectedMIDI();
          setCurrentStepNotes(expectedMIDI);
          currentStepNotesRef.current = expectedMIDI;
        }}
        containerRef={containerRef}
        countdown={countdown}
        progressPercent={progressPercent}
        courseTitle={courseTitle}
        onPlay={() => {
          if (playModeRef.current) pausePlayback();
          else startPlayback();
        }}
        onPause={pausePlayback}
        incorrectNotesRef={incorrectNotesRef}
        showScorePopup={showScorePopup}
        setShowScorePopup={setShowScorePopup}
      />

      {/* Debug Panel */}
      <div
        style={{
          position: "fixed",
          top: "10px",
          right: "10px",
          background: "rgba(0,0,0,0.8)",
          color: "white",
          padding: "10px",
          borderRadius: "6px",
          fontSize: "12px",
          fontFamily: "monospace",
          zIndex: 10000,
          maxWidth: "280px",
        }}
      >
        {(() => {
          const info = getCurrentBeatInfo();
          const currentScore = scoreableNotesRef.current > 0
            ? Math.round((correctStepsRef.current / scoreableNotesRef.current) * 100)
            : 0;
          const penalty = incorrectNotesRef.current * 5;
          const projectedScore = Math.max(0, currentScore - penalty);

          return info ? (
            <>
              <div style={{ fontWeight: "bold", marginBottom: "8px", borderBottom: "1px solid #444", paddingBottom: "4px" }}>
                🎵 Current Position
              </div>
              <div>Beat: {info.beatIndex + 1}/{totalSteps}</div>
              <div>Measure: {info.measure}, Beat: {info.beatInMeasure}</div>
              <div>Expected: {info.expectedNotes || "Rest"}</div>

              <div style={{ marginTop: "10px", fontWeight: "bold", borderTop: "1px solid #444", paddingTop: "8px", borderBottom: "1px solid #444", paddingBottom: "4px" }}>
                📊 Scoring
              </div>
              <div>Scoreable Notes: {scoreableNotesRef.current}</div>
              <div style={{ color: "#4caf50" }}>✓ Correct: {correctStepsRef.current}</div>
              <div style={{ color: "#f44336" }}>✗ Incorrect: {incorrectNotesRef.current}</div>
              <div style={{ marginTop: "4px", paddingTop: "4px", borderTop: "1px solid #333" }}>
                Base Score: {currentScore}%
              </div>
              <div>Penalty: -{penalty}%</div>
              <div style={{ fontWeight: "bold", color: projectedScore >= 80 ? "#4caf50" : projectedScore >= 60 ? "#ff9800" : "#f44336" }}>
                Score: {projectedScore}%
              </div>

              <div style={{ marginTop: "10px", borderTop: "1px solid #444", paddingTop: "8px" }}>
                <div style={{ fontSize: "11px" }}>
                  <div style={{ color: "#ffd700" }}>🏆 High: {highScore !== null ? `${highScore}%` : "None"}</div>
                  <div style={{ color: "#90caf9", marginTop: "2px" }}>📝 Last: {lastScore !== null ? `${lastScore}%` : "None"}</div>
                </div>
              </div>

              <div style={{ marginTop: "10px", borderTop: "1px solid #444", paddingTop: "8px" }}>
                <label style={{ display: "block", marginBottom: "4px" }}>Tempo: {tempo} BPM</label>
                <input
                  type="range"
                  min="40"
                  max="200"
                  value={tempo}
                  onChange={(e) => setTempo(Number(e.target.value))}
                  style={{ width: "100%" }}
                  disabled={isPlaying}
                />
              </div>

              {/* File info */}
              <div style={{ marginTop: "10px", borderTop: "1px solid #444", paddingTop: "8px", fontSize: "10px", color: "#64748b", wordBreak: "break-all" }}>
                📄 {fileName.split("/").pop()}
              </div>
            </>
          ) : (
            <div>
              {xml ? "Loading score…" : "⚠️ No file specified"}
            </div>
          );
        })()}
      </div>
    </>
  );
}

export default function LibraryPlayPage() {
  return (
    <Suspense fallback={<div>Loading...</div>}>
      <LibraryPlayerContent />
    </Suspense>
  );
}