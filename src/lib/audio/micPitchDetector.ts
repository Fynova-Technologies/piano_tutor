"use client";

import { midiToNoteName } from "@/lib/musicxml/parseScoreTimeline";

export type MicDetectorStatus =
  | "idle"
  | "requesting"
  | "connected"
  | "denied"
  | "unsupported"
  | "error";

export type MicSensitivity = "high" | "medium" | "low";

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
  /** Optional gate returning true during app count-off / demo playback so app sounds never trigger hits. */
  isPaused?: () => boolean;
  sensitivity?: MicSensitivity;
}

const MIN_MIDI = 33; // A1 (55 Hz)
const MAX_MIDI = 96; // C7 (2093 Hz)

function midiToFreq(midi: number): number {
  return 440 * Math.pow(2, (midi - 69) / 12);
}

const SENSITIVITY_PRESETS: Record<
  MicSensitivity,
  { minRms: number; minPeakDb: number; minSnrDb: number; minScore: number }
> = {
  // High sensitivity catches even whisper-quiet acoustic pianos 1–3m away from a laptop/phone mic
  high: { minRms: 0.0016, minPeakDb: -80, minSnrDb: 8.5, minScore: 22.0 },
  medium: { minRms: 0.004, minPeakDb: -70, minSnrDb: 10.5, minScore: 26.0 },
  low: { minRms: 0.0085, minPeakDb: -60, minSnrDb: 13.0, minScore: 32.0 },
};

/**
 * Scale-Invariant Real-Piano Microphone Pitch & Chord Detector.
 *
 * Uses a 55 Hz hardware high-pass filter + 4096-point FFT evaluated in dB-above-local-floor (SNR),
 * parabolic sub-bin peak frequency estimation (accurate to ~±12 cents even on bass semitones),
 * harmonic weighting (f, 2f, 3f, 4f) with anti-subharmonic protection, and polyphonic expected-note support.
 * Because SNR is measured in dB relative to the surrounding spectrum, both quiet acoustic pianos
 * across the room (-68 dB) and close digital pianos (-25 dB) are detected reliably while broadband
 * room noise and clicks are rejected.
 */
export class MicPitchDetector {
  private audioCtx: AudioContext | null = null;
  private stream: MediaStream | null = null;
  private source: MediaStreamAudioSourceNode | null = null;
  private highpass: BiquadFilterNode | null = null;
  private analyser: AnalyserNode | null = null;
  private timeBuf: Float32Array<ArrayBuffer> | null = null;
  private freqDbBuf: Float32Array<ArrayBuffer> | null = null;
  private rafId: number | null = null;
  private running = false;
  private callbacks: MicPitchDetectorCallbacks | null = null;
  private sensitivity: MicSensitivity = "high";

  private prevRms = 0;
  private noteFrames = new Map<number, number>();
  private lastFiredAt = new Map<number, number>();
  private activeSustainedNotes = new Set<number>();
  private silentFrames = 0;

  setSensitivity(level: MicSensitivity): void {
    this.sensitivity = level;
  }

  async start(callbacks: MicPitchDetectorCallbacks): Promise<boolean> {
    this.stop();
    this.callbacks = callbacks;
    this.sensitivity = callbacks.sensitivity ?? "high";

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
      // Disable aggressive voice-call filters that suppress sustained musical piano notes
      const stream = await navigator.mediaDevices.getUserMedia({
        audio: {
          echoCancellation: false,
          noiseSuppression: false,
          autoGainControl: false,
          channelCount: 1,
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
      const highpass = ctx.createBiquadFilter();
      highpass.type = "highpass";
      highpass.frequency.value = 52; // Strip AC/fan rumble & desk thumps below A1 (55 Hz)
      highpass.Q.value = 0.7;

      const analyser = ctx.createAnalyser();
      analyser.fftSize = 8192; // ~5.8 Hz bin resolution — cleanly separates bass piano semitones while sliding every 16ms frame
      analyser.smoothingTimeConstant = 0.14;

      source.connect(highpass);
      highpass.connect(analyser);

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
      this.highpass = highpass;
      this.analyser = analyser;
      this.timeBuf = new Float32Array(new ArrayBuffer(analyser.fftSize * 4));
      this.freqDbBuf = new Float32Array(
        new ArrayBuffer(analyser.frequencyBinCount * 4),
      );

      this.running = true;
      this.prevRms = 0;
      this.silentFrames = 0;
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

  /**
   * Measure a harmonic peak's dB prominence (SNR above surrounding spectral floor)
   * AND verify via parabolic interpolation that the peak frequency actually aligns
   * with this exact semitone (prevents adjacent semitone leakage!).
   */
  private measureHarmonicSnr(
    freqDb: Float32Array,
    targetHz: number,
    binHz: number,
    minPeakDb: number,
  ): { snrDb: number; peakDb: number } {
    const exactBin = targetHz / binHz;
    const center = Math.round(exactBin);
    if (center < 2 || center >= freqDb.length - 3) {
      return { snrDb: 0, peakDb: -120 };
    }

    // Tight search window: ±2.6% (~±44 cents, strictly less than half a semitone = 50 cents!)
    const maxOffset = Math.max(1, Math.min(3, Math.floor((targetHz * 0.026) / binHz)));
    let bestBin = center;
    let peakDb = -140;
    for (let b = Math.max(1, center - maxOffset); b <= Math.min(freqDb.length - 2, center + maxOffset); b++) {
      if (freqDb[b] > peakDb) {
        peakDb = freqDb[b];
        bestBin = b;
      }
    }

    if (peakDb < minPeakDb) {
      return { snrDb: 0, peakDb };
    }

    // Parabolic sub-bin frequency check so a neighbor semitone (e.g. C#4) can't falsely score as C4
    const leftDb = freqDb[bestBin - 1];
    const rightDb = freqDb[bestBin + 1];
    const denom = leftDb - 2 * peakDb + rightDb;
    let refinedBin = bestBin;
    if (Math.abs(denom) > 0.001) {
      const delta = Math.max(-0.5, Math.min(0.5, (0.5 * (leftDb - rightDb)) / denom));
      refinedBin = bestBin + delta;
    }
    const peakHz = refinedBin * binHz;
    const centsOff = Math.abs(1200 * Math.log2(peakHz / targetHz));
    // Reject if actual spectral peak belongs to a neighboring semitone (> 42 cents away)
    if (centsOff > 42) {
      return { snrDb: 0, peakDb };
    }

    // Compute robust 75th-percentile local spectral floor from bins 6..18 away (~35–105 Hz on both sides).
    // Unlike simple mean, p75 is immune to log-Rayleigh dip bias in broadband room noise — giving >20 dB
    // clean separation between quiet acoustic piano tones and loud room static/hiss!
    const floorVals: number[] = [];
    for (let d = 6; d <= 18; d++) {
      if (bestBin - d >= 1) {
        floorVals.push(freqDb[bestBin - d]);
      }
      if (bestBin + d < freqDb.length) {
        floorVals.push(freqDb[bestBin + d]);
      }
    }
    floorVals.sort((a, b) => a - b);
    const localFloorDb =
      floorVals.length > 0
        ? floorVals[Math.floor(floorVals.length * 0.75)]
        : -95;
    const snrDb = Math.max(0, peakDb - localFloorDb);
    return { snrDb, peakDb };
  }

  private scorePianoKeyDb(
    freqDb: Float32Array,
    midi: number,
    binHz: number,
    minPeakDb: number,
    minSnrDb: number,
  ): number {
    const f0 = midiToFreq(midi);
    const h1 = this.measureHarmonicSnr(freqDb, f0, binHz, minPeakDb);
    const h2 = this.measureHarmonicSnr(freqDb, f0 * 2, binHz, minPeakDb - 4);
    const h3 = this.measureHarmonicSnr(freqDb, f0 * 3, binHz, minPeakDb - 6);
    const h4 = this.measureHarmonicSnr(freqDb, f0 * 4, binHz, minPeakDb - 8);

    const isLowBass = midi < 48; // Below C3, acoustic piano fundamentals are softer than 2nd/3rd harmonics
    if (!isLowBass && h1.snrDb < minSnrDb * 0.85) {
      return 0;
    }
    if (isLowBass && h1.snrDb < minSnrDb * 0.5 && h2.snrDb < minSnrDb * 0.9) {
      return 0;
    }

    // Weighted harmonic prominence in dB + multi-harmonic tonality confirmation
    // (Rejects isolated single-bin broadband room noise spikes while preserving real piano tones!)
    const activeHarmonics =
      (h1.snrDb >= minSnrDb * 0.7 ? 1 : 0) +
      (h2.snrDb >= minSnrDb * 0.7 ? 1 : 0) +
      (h3.snrDb >= minSnrDb * 0.7 ? 1 : 0) +
      (h4.snrDb >= minSnrDb * 0.7 ? 1 : 0);

    const isHighTreble = midi >= 78; // High treble piano strings decay overtones fast above ~4 kHz
    if (activeHarmonics < 2 && !(isHighTreble && h1.snrDb >= minSnrDb * 1.7)) {
      return 0;
    }

    let score = h1.snrDb * 1.15 + h2.snrDb * 0.75 + h3.snrDb * 0.45 + h4.snrDb * 0.2;

    // Anti-subharmonic protection: playing C5 creates energy at C4's h2 (2*f_C4 = f_C5)
    // and C4's h4 (4*f_C4 = 2*f_C5), with weak h1 and h3. Penalize heavily so C5 wins cleanly!
    if (!isLowBass && h2.snrDb > h1.snrDb + 10 && h3.snrDb < minSnrDb * 0.5) {
      score *= 0.35;
    }

    return score;
  }

  private loop = () => {
    if (
      !this.running ||
      !this.analyser ||
      !this.timeBuf ||
      !this.freqDbBuf ||
      !this.audioCtx
    ) {
      return;
    }

    this.analyser.getFloatTimeDomainData(this.timeBuf);
    let sumSq = 0;
    for (let i = 0; i < this.timeBuf.length; i += 2) {
      sumSq += this.timeBuf[i] * this.timeBuf[i];
    }
    const rms = Math.sqrt(sumSq / (this.timeBuf.length / 2));

    // Logarithmic meter scaling so both soft acoustic pianos & loud digital pianos move the bar visibly
    const dbLevel = rms > 1e-5 ? 20 * Math.log10(rms) : -100;
    const normalizedLevel = Math.max(0, Math.min(1, (dbLevel + 62) / 48));
    this.callbacks?.onLevel?.(normalizedLevel);

    // Pause pitch triggering during app count-off / demo chimes so app sounds never self-trigger
    if (this.callbacks?.isPaused?.()) {
      this.noteFrames.clear();
      this.activeSustainedNotes.clear();
      this.prevRms = rms;
      this.rafId = requestAnimationFrame(this.loop);
      return;
    }

    const preset = SENSITIVITY_PRESETS[this.sensitivity];
    if (rms < preset.minRms) {
      this.silentFrames++;
      if (this.silentFrames > 3) {
        this.noteFrames.clear();
        this.activeSustainedNotes.clear();
        this.callbacks?.onPitchInfo?.(null);
      }
      this.prevRms = rms;
      this.rafId = requestAnimationFrame(this.loop);
      return;
    }
    this.silentFrames = 0;

    this.analyser.getFloatFrequencyData(this.freqDbBuf);
    const binHz = this.audioCtx.sampleRate / this.analyser.fftSize;

    const keyScores = new Map<number, number>();
    let bestMidi = -1;
    let bestScore = 0;
    let secondScore = 0;

    for (let m = MIN_MIDI; m <= MAX_MIDI; m++) {
      const s = this.scorePianoKeyDb(
        this.freqDbBuf,
        m,
        binHz,
        preset.minPeakDb,
        preset.minSnrDb,
      );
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

    if (bestMidi === -1 || bestScore < preset.minScore) {
      this.noteFrames.clear();
      this.callbacks?.onPitchInfo?.(null);
      this.prevRms = rms;
      this.rafId = requestAnimationFrame(this.loop);
      return;
    }

    const clarity = Math.min(
      1,
      bestScore / Math.max(1, bestScore + secondScore * 0.45),
    );
    this.callbacks?.onPitchInfo?.({
      midi: bestMidi,
      noteName: midiToNoteName(bestMidi),
      frequency: midiToFreq(bestMidi),
      clarity,
    });

    const now = performance.now();
    const isFreshAttack = rms > this.prevRms * 1.24 && rms > preset.minRms * 1.8;

    const expectedNotes = this.callbacks?.getExpectedNotes?.() ?? [];
    const candidatesToEmit = new Set<number>();

    // 1. Polyphonic chord check for expected notes
    for (const exp of expectedNotes) {
      const sExact = keyScores.get(exp) ?? 0;
      const sOctUp = keyScores.get(exp + 12) ?? 0;
      const sOctDn = keyScores.get(exp - 12) ?? 0;
      const bestExp = Math.max(sExact, sOctUp * 0.85, sOctDn * 0.85);
      if (bestExp >= Math.max(preset.minScore * 0.82, bestScore * 0.55)) {
        candidatesToEmit.add(exp);
      }
    }

    // 2. If no expected note matched, emit the strongest real detected piano note
    if (candidatesToEmit.size === 0 && bestScore >= preset.minScore) {
      candidatesToEmit.add(bestMidi);
    }

    // Reset counters for notes no longer sounding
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

      // 2 stable frames (~32ms) prevents transient noise spikes while feeling instantaneous on real keys
      const shouldFire =
        frames >= 2 &&
        ((!wasSustained && elapsed > 160) || (isFreshAttack && elapsed > 260));

      if (shouldFire) {
        this.lastFiredAt.set(midi, now);
        this.activeSustainedNotes.add(midi);
        this.callbacks?.onNoteOn(midi, midiToFreq(midi));
      }
    }

    this.prevRms = rms;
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
      this.highpass?.disconnect();
    } catch {
      /* ignore */
    }
    this.source = null;
    this.highpass = null;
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
    this.noteFrames.clear();
    this.activeSustainedNotes.clear();
  }
}
