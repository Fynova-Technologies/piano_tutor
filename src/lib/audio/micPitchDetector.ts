"use client";

import { midiToNoteName } from "@/lib/musicxml/parseScoreTimeline";

export type MicDetectorStatus =
  | "idle"
  | "requesting"
  | "connected"
  | "denied"
  | "unsupported"
  | "error";

export interface MicPitchInfo {
  midi: number;
  noteName: string;
  frequency: number;
  clarity: number;
}

export interface MicPitchDetectorCallbacks {
  onNoteOn: (midi: number, frequency: number) => void;
  onLevel?: (level: number) => void;
  onPitchInfo?: (info: MicPitchInfo | null) => void;
  onStatusChange?: (status: MicDetectorStatus, message?: string) => void;
  /** Optional supplier of expected MIDI notes at the active beat for polyphonic chord accuracy. */
  getExpectedNotes?: () => number[];
}

const MIN_MIDI = 28; // E1 (41.2 Hz)
const MAX_MIDI = 96; // C7 (2093 Hz)

function midiToFreq(midi: number): number {
  return 440 * Math.pow(2, (midi - 69) / 12);
}

/**
 * High-accuracy Piano Spectral Harmonic Pitch & Chord Detector.
 * Uses an 8192-point FFT with local background-floor subtraction, weighted harmonic
 * summation (f, 2f, 3f, 4f) with sub-harmonic anti-octave-error protection, adaptive
 * ambient noise calibration, and polyphonic expected-note verification.
 */
export class MicPitchDetector {
  private audioCtx: AudioContext | null = null;
  private stream: MediaStream | null = null;
  private analyser: AnalyserNode | null = null;
  private source: MediaStreamAudioSourceNode | null = null;
  private timeBuf: Float32Array<ArrayBuffer> | null = null;
  private freqDbBuf: Float32Array<ArrayBuffer> | null = null;
  private magBuf: Float32Array | null = null;
  private rafId: number | null = null;
  private running = false;
  private callbacks: MicPitchDetectorCallbacks | null = null;

  // Adaptive ambient noise calibration & onset tracking
  private calibrationFrames = 0;
  private noiseRmsAccum = 0;
  private noiseFloorRms = 0.012;
  private prevRms = 0;
  private prevSpectralEnergy = 0;

  // Per-note debounce & frame stability
  private noteFrames = new Map<number, number>();
  private lastFiredAt = new Map<number, number>();
  private activeSustainedNotes = new Set<number>();

  async start(callbacks: MicPitchDetectorCallbacks): Promise<boolean> {
    this.stop();
    this.callbacks = callbacks;

    if (
      typeof window === "undefined" ||
      !navigator.mediaDevices ||
      !navigator.mediaDevices.getUserMedia
    ) {
      callbacks.onStatusChange?.(
        "unsupported",
        "Microphone audio input is not supported in this browser.",
      );
      return false;
    }

    callbacks.onStatusChange?.("requesting");

    try {
      const stream = await navigator.mediaDevices.getUserMedia({
        audio: {
          echoCancellation: false,
          noiseSuppression: false,
          autoGainControl: false,
        },
      });

      const AudioCtx =
        window.AudioContext ||
        (window as unknown as { webkitAudioContext: typeof AudioContext })
          .webkitAudioContext;
      const ctx = new AudioCtx();
      if (ctx.state === "suspended") {
        await ctx.resume();
      }

      const source = ctx.createMediaStreamSource(stream);
      const analyser = ctx.createAnalyser();
      analyser.fftSize = 8192; // ~5.4 Hz resolution for accurate piano semitones
      analyser.smoothingTimeConstant = 0.25;
      source.connect(analyser);

      stream.getAudioTracks().forEach((track) => {
        track.onended = () => {
          if (this.running) {
            this.stop();
            this.callbacks?.onStatusChange?.(
              "error",
              "Microphone was disconnected. Please reconnect it.",
            );
          }
        };
      });

      this.stream = stream;
      this.audioCtx = ctx;
      this.source = source;
      this.analyser = analyser;
      this.timeBuf = new Float32Array(new ArrayBuffer(analyser.fftSize * 4));
      this.freqDbBuf = new Float32Array(
        new ArrayBuffer(analyser.frequencyBinCount * 4),
      );
      this.magBuf = new Float32Array(analyser.frequencyBinCount);

      this.running = true;
      this.calibrationFrames = 0;
      this.noiseRmsAccum = 0;
      this.noiseFloorRms = 0.012;
      this.prevRms = 0;
      this.prevSpectralEnergy = 0;
      this.noteFrames.clear();
      this.lastFiredAt.clear();
      this.activeSustainedNotes.clear();

      callbacks.onStatusChange?.("connected");
      this.loop();
      return true;
    } catch (err) {
      const name = err instanceof DOMException ? err.name : "";
      if (name === "NotAllowedError" || name === "PermissionDeniedError") {
        callbacks.onStatusChange?.(
          "denied",
          "Microphone access was blocked. Allow microphone permission in your browser settings and try again.",
        );
      } else if (name === "NotFoundError" || name === "DevicesNotFoundError") {
        callbacks.onStatusChange?.(
          "error",
          "No microphone detected. Plug in a microphone or enable your device mic.",
        );
      } else {
        callbacks.onStatusChange?.(
          "error",
          "Could not start microphone input. Check your audio device and retry.",
        );
      }
      this.stop();
      return false;
    }
  }

  /** Local peak magnitude above neighborhood floor around target Hz (tolerates ±28 cents drift). */
  private samplePeakAboveFloor(
    mag: Float32Array,
    freqHz: number,
    binHz: number,
  ): number {
    const exactBin = freqHz / binHz;
    const center = Math.round(exactBin);
    if (center < 2 || center >= mag.length - 3) return 0;

    // Allow ±1.6% frequency tolerance (handles slight acoustic piano detuning/inharmonicity)
    const span = Math.max(1, Math.min(3, Math.round((freqHz * 0.016) / binHz)));
    let peak = 0;
    for (let b = Math.max(1, center - span); b <= Math.min(mag.length - 1, center + span); b++) {
      if (mag[b] > peak) peak = mag[b];
    }

    // Estimate local spectral floor around this harmonic so broadband clicks/noise get rejected
    let floorSum = 0;
    let floorCount = 0;
    const bgInner = span + 3;
    const bgOuter = span + 9;
    for (let offset = bgInner; offset <= bgOuter; offset++) {
      if (center - offset >= 1) {
        floorSum += mag[center - offset];
        floorCount++;
      }
      if (center + offset < mag.length) {
        floorSum += mag[center + offset];
        floorCount++;
      }
    }
    const localFloor = floorCount > 0 ? floorSum / floorCount : 0;
    return Math.max(0, peak - localFloor * 1.25);
  }

  private scorePianoNote(
    mag: Float32Array,
    midi: number,
    binHz: number,
  ): number {
    const f0 = midiToFreq(midi);
    const h1 = this.samplePeakAboveFloor(mag, f0, binHz);
    const h2 = this.samplePeakAboveFloor(mag, f0 * 2, binHz);
    const h3 = this.samplePeakAboveFloor(mag, f0 * 3, binHz);
    const h4 = this.samplePeakAboveFloor(mag, f0 * 4, binHz);

    // Require genuine fundamental presence (or strong h2+h3 on low bass notes where piano fundamental is softer)
    const isLowBass = midi < 48;
    if (!isLowBass && h1 < 0.0025) {
      return 0;
    }
    if (isLowBass && h1 < 0.0012 && h2 < 0.003) {
      return 0;
    }

    let score = h1 * 1.05 + h2 * 0.72 + h3 * 0.45 + h4 * 0.25;

    // Anti-subharmonic protection: if h2 dominates h1 dramatically AND h3 is weak,
    // this candidate is likely one octave BELOW the true note!
    if (!isLowBass && h2 > h1 * 2.6 && h3 < h1 * 0.85) {
      score *= 0.32;
    }

    return score;
  }

  private loop = () => {
    if (
      !this.running ||
      !this.analyser ||
      !this.timeBuf ||
      !this.freqDbBuf ||
      !this.magBuf ||
      !this.audioCtx
    ) {
      return;
    }

    this.analyser.getFloatTimeDomainData(this.timeBuf);
    let sumSq = 0;
    for (let i = 0; i < this.timeBuf.length; i += 4) {
      sumSq += this.timeBuf[i] * this.timeBuf[i];
    }
    const rms = Math.sqrt(sumSq / (this.timeBuf.length / 4));
    const normalizedLevel = Math.min(1, rms * 8);
    this.callbacks?.onLevel?.(normalizedLevel);

    // First 20 frames (~330ms): calibrate ambient room noise floor
    if (this.calibrationFrames < 20) {
      this.calibrationFrames++;
      this.noiseRmsAccum += rms;
      this.noiseFloorRms = Math.max(
        0.008,
        Math.min(0.04, (this.noiseRmsAccum / this.calibrationFrames) * 1.6),
      );
      this.prevRms = rms;
      this.rafId = requestAnimationFrame(this.loop);
      return;
    }

    const rmsGate = Math.max(0.011, this.noiseFloorRms * 1.5);
    if (rms < rmsGate) {
      this.noteFrames.clear();
      this.activeSustainedNotes.clear();
      this.callbacks?.onPitchInfo?.(null);
      this.prevRms = rms;
      this.prevSpectralEnergy = 0;
      this.rafId = requestAnimationFrame(this.loop);
      return;
    }

    // Convert FFT dB bins into linear magnitudes (focused up to ~4.8 kHz)
    this.analyser.getFloatFrequencyData(this.freqDbBuf);
    const sampleRate = this.audioCtx.sampleRate;
    const binHz = sampleRate / this.analyser.fftSize;
    const maxUsefulBin = Math.min(
      this.freqDbBuf.length - 1,
      Math.ceil(5000 / binHz),
    );

    let totalSpectralEnergy = 0;
    for (let b = 0; b <= maxUsefulBin; b++) {
      const db = this.freqDbBuf[b];
      const lin = db > -95 ? Math.pow(10, db / 20) : 0;
      this.magBuf[b] = lin;
      totalSpectralEnergy += lin;
    }

    // Score all piano keys
    const keyScores = new Map<number, number>();
    let bestMidi = -1;
    let bestScore = 0;
    let secondScore = 0;

    for (let m = MIN_MIDI; m <= MAX_MIDI; m++) {
      const s = this.scorePianoNote(this.magBuf, m, binHz);
      if (s > 0) {
        keyScores.set(m, s);
        if (s > bestScore) {
          secondScore = bestScore;
          bestScore = s;
          bestMidi = m;
        } else if (s > secondScore) {
          secondScore = s;
        }
      }
    }

    // Spectral sharpness check: reject broadband percussive clicks (metronome/taps)
    const minSalience = Math.max(0.014, rms * 0.28);
    if (bestMidi === -1 || bestScore < minSalience) {
      this.noteFrames.clear();
      this.callbacks?.onPitchInfo?.(null);
      this.prevRms = rms;
      this.prevSpectralEnergy = totalSpectralEnergy;
      this.rafId = requestAnimationFrame(this.loop);
      return;
    }

    const clarity = Math.min(
      1,
      bestScore / Math.max(0.001, bestScore + secondScore * 0.5),
    );
    this.callbacks?.onPitchInfo?.({
      midi: bestMidi,
      noteName: midiToNoteName(bestMidi),
      frequency: midiToFreq(bestMidi),
      clarity,
    });

    const now = performance.now();
    const isFreshAttack =
      rms > this.prevRms * 1.28 ||
      totalSpectralEnergy > this.prevSpectralEnergy * 1.28;

    const expectedNotes = this.callbacks?.getExpectedNotes?.() ?? [];
    const candidatesToEmit = new Set<number>();

    // 1. Polyphonic check for expected notes (lets acoustic 2- and 3-note chords register cleanly!)
    for (const exp of expectedNotes) {
      const directScore = keyScores.get(exp) ?? 0;
      const octaveUp = keyScores.get(exp + 12) ?? 0;
      const octaveDown = keyScores.get(exp - 12) ?? 0;
      const effectiveScore = Math.max(
        directScore,
        directScore > minSalience * 0.35
          ? Math.max(octaveUp, octaveDown) * 0.85
          : 0,
      );

      if (effectiveScore >= Math.max(minSalience * 0.78, bestScore * 0.42)) {
        candidatesToEmit.add(exp);
      }
    }

    // 2. If no expected note matched, emit the dominant detected pitch (flags real mistakes accurately!)
    if (candidatesToEmit.size === 0 && bestScore >= minSalience * 1.15) {
      candidatesToEmit.add(bestMidi);
    }

    // Update consecutive frame stability counters
    for (const key of Array.from(this.noteFrames.keys())) {
      if (!candidatesToEmit.has(key)) {
        this.noteFrames.delete(key);
        this.activeSustainedNotes.delete(key);
      }
    }

    for (const midi of candidatesToEmit) {
      const frames = (this.noteFrames.get(midi) ?? 0) + 1;
      this.noteFrames.set(midi, frames);

      const lastAt = this.lastFiredAt.get(midi) ?? 0;
      const elapsed = now - lastAt;
      const wasSustained = this.activeSustainedNotes.has(midi);

      // Fire after 2 stable frames (~32ms), re-triggering on repeated notes when a fresh hammer attack occurs
      const shouldFire =
        frames >= 2 &&
        ((!wasSustained && elapsed > 180) ||
          (isFreshAttack && elapsed > 280));

      if (shouldFire) {
        this.lastFiredAt.set(midi, now);
        this.activeSustainedNotes.add(midi);
        this.callbacks?.onNoteOn(midi, midiToFreq(midi));
      }
    }

    this.prevRms = rms;
    this.prevSpectralEnergy = totalSpectralEnergy;
    this.rafId = requestAnimationFrame(this.loop);
  };

  stop(): void {
    this.running = false;
    if (this.rafId !== null) {
      cancelAnimationFrame(this.rafId);
      this.rafId = null;
    }
    try {
      this.source?.disconnect();
    } catch {
      /* ignore */
    }
    this.source = null;
    this.analyser = null;
    if (this.stream) {
      this.stream.getTracks().forEach((t) => {
        t.onended = null;
        t.stop();
      });
      this.stream = null;
    }
    if (this.audioCtx) {
      void this.audioCtx.close().catch(() => {});
      this.audioCtx = null;
    }
    this.timeBuf = null;
    this.freqDbBuf = null;
    this.magBuf = null;
    this.noteFrames.clear();
    this.activeSustainedNotes.clear();
  }
}
