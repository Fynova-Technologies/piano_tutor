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

interface SensitivityPreset {
  minRms: number;
  rmsAboveAmbient: number;
  minPeakDb: number;
  minSnrDb: number;
  minAmbientLiftDb: number;
  minOnsetJumpDb: number;
  minScore: number;
}

const SENSITIVITY_PRESETS: Record<MicSensitivity, SensitivityPreset> = {
  // Distant quiet acoustic piano (1.5–3m away) in a quiet room
  high: {
    minRms: 0.0038,
    rmsAboveAmbient: 2.35,
    minPeakDb: -76,
    minSnrDb: 9.5,
    minAmbientLiftDb: 9.5,
    minOnsetJumpDb: 6.5,
    minScore: 24.0,
  },
  // Recommended default: crisp real-piano recognition with rock-solid ambient fan/AC hum immunity
  medium: {
    minRms: 0.0065,
    rmsAboveAmbient: 2.65,
    minPeakDb: -68,
    minSnrDb: 11.0,
    minAmbientLiftDb: 11.5,
    minOnsetJumpDb: 7.5,
    minScore: 28.0,
  },
  // Noisy rooms or close digital/upright piano
  low: {
    minRms: 0.012,
    rmsAboveAmbient: 3.1,
    minPeakDb: -58,
    minSnrDb: 13.0,
    minAmbientLiftDb: 13.5,
    minOnsetJumpDb: 9.0,
    minScore: 34.0,
  },
};

/**
 * Anti-Phantom Real-Piano Microphone Pitch & Chord Detector.
 *
 * Prevents false triggers when nobody is playing via 4 independent physical gates:
 *   1. 52 Hz high-pass filter stripping AC rumble & desk thumps.
 *   2. Continuous adaptive room ambient calibration (`ambientRms` + per-bin `ambientFreqDb`):
 *      automatically learns and subtracts steady ceiling fans, laptop fans, and 50/60 Hz mains
 *      harmonics (100/150/200/250/300 Hz) so steady room noise NEVER fires phantom red/green dots.
 *   3. Percussive piano-hammer onset gate: requires a genuine fresh attack (RMS rise OR sharp
 *      harmonic jump >= +7 dB over recent frames) before emitting a new note-on.
 *   4. 8192-point FFT with 75th-percentile local spectral floor + parabolic sub-bin cent accuracy
 *      (<= 42 cents) + multi-harmonic confirmation + anti-subharmonic octave protection.
 */
export class MicPitchDetector {
  private audioCtx: AudioContext | null = null;
  private stream: MediaStream | null = null;
  private source: MediaStreamAudioSourceNode | null = null;
  private highpass: BiquadFilterNode | null = null;
  private analyser: AnalyserNode | null = null;
  private timeBuf: Float32Array<ArrayBuffer> | null = null;
  private freqDbBuf: Float32Array<ArrayBuffer> | null = null;
  private ambientFreqDb: Float32Array<ArrayBuffer> | null = null;
  private prevFreqDb: Float32Array<ArrayBuffer> | null = null;
  private rafId: number | null = null;
  private running = false;
  private callbacks: MicPitchDetectorCallbacks | null = null;
  private sensitivity: MicSensitivity = "medium";

  // Adaptive ambient & onset state
  private warmupFrames = 0;
  private ambientRms = 0.0025;
  private shortAvgRms = 0.0025;
  private prevRms = 0;
  private lastOnsetAt = 0;

  private noteFrames = new Map<number, number>();
  private noteOnsetSeenAt = new Map<number, number>();
  private lastFiredAt = new Map<number, number>();
  private activeSustainedNotes = new Set<number>();
  private silentFrames = 0;

  setSensitivity(level: MicSensitivity): void {
    this.sensitivity = level;
  }

  async start(callbacks: MicPitchDetectorCallbacks): Promise<boolean> {
    this.stop();
    this.callbacks = callbacks;
    this.sensitivity = callbacks.sensitivity ?? "medium";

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

      const binCount = analyser.frequencyBinCount;
      this.stream = stream;
      this.audioCtx = ctx;
      this.source = source;
      this.highpass = highpass;
      this.analyser = analyser;
      this.timeBuf = new Float32Array(new ArrayBuffer(analyser.fftSize * 4));
      this.freqDbBuf = new Float32Array(new ArrayBuffer(binCount * 4));
      this.ambientFreqDb = new Float32Array(new ArrayBuffer(binCount * 4));
      this.prevFreqDb = new Float32Array(new ArrayBuffer(binCount * 4));
      this.ambientFreqDb.fill(-95);
      this.prevFreqDb.fill(-95);

      this.running = true;
      this.warmupFrames = 0;
      this.ambientRms = 0.0025;
      this.shortAvgRms = 0.0025;
      this.prevRms = 0;
      this.lastOnsetAt = 0;
      this.silentFrames = 0;
      this.noteFrames.clear();
      this.noteOnsetSeenAt.clear();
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
   * Measure a harmonic peak's dB prominence above BOTH:
   *   (a) the surrounding 75th-percentile spectral floor (rejects broadband noise), AND
   *   (b) the room's learned per-bin ambient spectrum (rejects steady fan / AC / 50Hz mains hum),
   * while checking parabolic sub-bin alignment (<= 42 cents) and frame-over-frame spectral jump.
   */
  private measureHarmonicSnr(
    freqDb: Float32Array,
    ambientDb: Float32Array,
    prevDb: Float32Array,
    targetHz: number,
    binHz: number,
    minPeakDb: number,
  ): { snrDb: number; ambientLiftDb: number; jumpDb: number; peakDb: number } {
    const exactBin = targetHz / binHz;
    const center = Math.round(exactBin);
    if (center < 2 || center >= freqDb.length - 3) {
      return { snrDb: 0, ambientLiftDb: 0, jumpDb: 0, peakDb: -120 };
    }

    // Tight search window: ±2.6% (~±44 cents, strictly less than half a semitone = 50 cents!)
    const maxOffset = Math.max(
      1,
      Math.min(3, Math.floor((targetHz * 0.026) / binHz)),
    );
    let bestBin = center;
    let peakDb = -140;
    for (
      let b = Math.max(1, center - maxOffset);
      b <= Math.min(freqDb.length - 2, center + maxOffset);
      b++
    ) {
      if (freqDb[b] > peakDb) {
        peakDb = freqDb[b];
        bestBin = b;
      }
    }

    if (peakDb < minPeakDb) {
      return { snrDb: 0, ambientLiftDb: 0, jumpDb: 0, peakDb };
    }

    // Parabolic sub-bin frequency check so a neighbor semitone (e.g. C#4) can't falsely score as C4
    const leftDb = freqDb[bestBin - 1];
    const rightDb = freqDb[bestBin + 1];
    const denom = leftDb - 2 * peakDb + rightDb;
    let refinedBin = bestBin;
    if (Math.abs(denom) > 0.001) {
      const delta = Math.max(
        -0.5,
        Math.min(0.5, (0.5 * (leftDb - rightDb)) / denom),
      );
      refinedBin = bestBin + delta;
    }
    const peakHz = refinedBin * binHz;
    const centsOff = Math.abs(1200 * Math.log2(peakHz / targetHz));
    if (centsOff > 42) {
      return { snrDb: 0, ambientLiftDb: 0, jumpDb: 0, peakDb };
    }

    // 75th-percentile local spectral floor from bins 6..18 away (~35–105 Hz on both sides)
    const floorVals: number[] = [];
    for (let d = 6; d <= 18; d++) {
      if (bestBin - d >= 1) floorVals.push(freqDb[bestBin - d]);
      if (bestBin + d < freqDb.length) floorVals.push(freqDb[bestBin + d]);
    }
    floorVals.sort((a, b) => a - b);
    const localFloorDb =
      floorVals.length > 0
        ? floorVals[Math.floor(floorVals.length * 0.75)]
        : -95;

    const localSnrDb = Math.max(0, peakDb - localFloorDb);
    const ambientLiftDb = Math.max(0, peakDb - ambientDb[bestBin]);
    const jumpDb = peakDb - prevDb[bestBin];
    // Effective prominence requires standing out from BOTH local noise AND learned room hum!
    const snrDb = Math.min(localSnrDb, ambientLiftDb);

    return { snrDb, ambientLiftDb, jumpDb, peakDb };
  }

  private scorePianoKeyDb(
    freqDb: Float32Array,
    ambientDb: Float32Array,
    prevDb: Float32Array,
    midi: number,
    binHz: number,
    preset: SensitivityPreset,
  ): { score: number; maxJumpDb: number } {
    const f0 = midiToFreq(midi);
    const h1 = this.measureHarmonicSnr(
      freqDb,
      ambientDb,
      prevDb,
      f0,
      binHz,
      preset.minPeakDb,
    );
    const h2 = this.measureHarmonicSnr(
      freqDb,
      ambientDb,
      prevDb,
      f0 * 2,
      binHz,
      preset.minPeakDb - 4,
    );
    const h3 = this.measureHarmonicSnr(
      freqDb,
      ambientDb,
      prevDb,
      f0 * 3,
      binHz,
      preset.minPeakDb - 6,
    );
    const h4 = this.measureHarmonicSnr(
      freqDb,
      ambientDb,
      prevDb,
      f0 * 4,
      binHz,
      preset.minPeakDb - 8,
    );

    const isLowBass = midi < 48; // Below C3, acoustic piano fundamentals are softer than 2nd/3rd harmonics
    if (!isLowBass && h1.snrDb < preset.minSnrDb * 0.85) {
      return { score: 0, maxJumpDb: 0 };
    }
    if (
      isLowBass &&
      h1.snrDb < preset.minSnrDb * 0.55 &&
      h2.snrDb < preset.minSnrDb * 0.9
    ) {
      return { score: 0, maxJumpDb: 0 };
    }

    // Must rise clearly above the room's learned ambient spectrum on primary harmonic(s)
    const primaryLift = isLowBass
      ? Math.max(h1.ambientLiftDb, h2.ambientLiftDb)
      : h1.ambientLiftDb;
    if (primaryLift < preset.minAmbientLiftDb) {
      return { score: 0, maxJumpDb: 0 };
    }

    // Multi-harmonic tonality confirmation (rejects single-bin random spikes & narrow hum)
    const activeHarmonics =
      (h1.snrDb >= preset.minSnrDb * 0.7 ? 1 : 0) +
      (h2.snrDb >= preset.minSnrDb * 0.7 ? 1 : 0) +
      (h3.snrDb >= preset.minSnrDb * 0.7 ? 1 : 0) +
      (h4.snrDb >= preset.minSnrDb * 0.7 ? 1 : 0);

    const isHighTreble = midi >= 78;
    if (activeHarmonics < 2 && !(isHighTreble && h1.snrDb >= preset.minSnrDb * 1.7)) {
      return { score: 0, maxJumpDb: 0 };
    }

    let score =
      h1.snrDb * 1.15 + h2.snrDb * 0.75 + h3.snrDb * 0.45 + h4.snrDb * 0.2;

    // Anti-subharmonic protection: C5 creates energy at C4's h2 & h4 with weak h1 & h3
    if (!isLowBass && h2.snrDb > h1.snrDb + 10 && h3.snrDb < preset.minSnrDb * 0.5) {
      score *= 0.35;
    }

    const maxJumpDb = Math.max(h1.jumpDb, h2.jumpDb);
    return { score, maxJumpDb };
  }

  private loop = () => {
    if (
      !this.running ||
      !this.analyser ||
      !this.timeBuf ||
      !this.freqDbBuf ||
      !this.ambientFreqDb ||
      !this.prevFreqDb ||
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

    this.analyser.getFloatFrequencyData(this.freqDbBuf);
    const now = performance.now();

    // Fast room noise-floor calibration during the first ~18 frames (~300ms) after mic opens
    if (this.warmupFrames < 18) {
      this.warmupFrames++;
      const alpha = this.warmupFrames === 1 ? 1.0 : 0.25;
      this.ambientRms =
        this.warmupFrames === 1
          ? Math.max(0.0008, rms)
          : this.ambientRms * (1 - alpha) + rms * alpha;
      this.shortAvgRms = this.ambientRms;
      for (let i = 0; i < this.freqDbBuf.length; i++) {
        this.ambientFreqDb[i] =
          this.warmupFrames === 1
            ? this.freqDbBuf[i]
            : this.ambientFreqDb[i] * (1 - alpha) + this.freqDbBuf[i] * alpha;
      }
      this.prevFreqDb.set(this.freqDbBuf);
      this.prevRms = rms;
      this.rafId = requestAnimationFrame(this.loop);
      return;
    }

    // Pause pitch triggering during app count-off / demo chimes so app sounds never self-trigger
    if (this.callbacks?.isPaused?.()) {
      this.noteFrames.clear();
      this.noteOnsetSeenAt.clear();
      this.activeSustainedNotes.clear();
      this.prevFreqDb.set(this.freqDbBuf);
      this.prevRms = rms;
      this.rafId = requestAnimationFrame(this.loop);
      return;
    }

    const preset = SENSITIVITY_PRESETS[this.sensitivity];
    const effectiveMinRms = Math.max(
      preset.minRms,
      this.ambientRms * preset.rmsAboveAmbient,
    );

    // Track RMS onset surge (sharp piano hammer attack!)
    const isRmsSurge =
      rms > Math.max(this.shortAvgRms, this.prevRms) * 1.28 &&
      rms >= effectiveMinRms;
    if (isRmsSurge) {
      this.lastOnsetAt = now;
    }

    // Continuously adapt room ambient floor when signal is quiet/ambient (learns fans/AC/hum!)
    if (rms < effectiveMinRms) {
      const slowAlpha = 0.045;
      this.ambientRms = Math.max(
        0.0008,
        this.ambientRms * (1 - slowAlpha) + rms * slowAlpha,
      );
      for (let i = 0; i < this.freqDbBuf.length; i++) {
        this.ambientFreqDb[i] =
          this.ambientFreqDb[i] * (1 - slowAlpha) +
          this.freqDbBuf[i] * slowAlpha;
      }
      this.shortAvgRms = this.shortAvgRms * 0.8 + rms * 0.2;

      this.silentFrames++;
      if (this.silentFrames > 3) {
        this.noteFrames.clear();
        this.noteOnsetSeenAt.clear();
        this.activeSustainedNotes.clear();
        this.callbacks?.onPitchInfo?.(null);
      }
      this.prevFreqDb.set(this.freqDbBuf);
      this.prevRms = rms;
      this.rafId = requestAnimationFrame(this.loop);
      return;
    }

    this.silentFrames = 0;
    this.shortAvgRms = this.shortAvgRms * 0.85 + rms * 0.15;

    const binHz = this.audioCtx.sampleRate / this.analyser.fftSize;
    const keyScores = new Map<number, number>();
    const keyJumps = new Map<number, number>();
    let bestMidi = -1;
    let bestScore = 0;
    let secondScore = 0;

    for (let m = MIN_MIDI; m <= MAX_MIDI; m++) {
      const { score, maxJumpDb } = this.scorePianoKeyDb(
        this.freqDbBuf,
        this.ambientFreqDb,
        this.prevFreqDb,
        m,
        binHz,
        preset,
      );
      if (score > 0) {
        keyScores.set(m, score);
        keyJumps.set(m, maxJumpDb);
        if (maxJumpDb >= preset.minOnsetJumpDb) {
          this.noteOnsetSeenAt.set(m, now);
        }
        if (score > bestScore) {
          secondScore = bestScore;
          bestScore = score;
          bestMidi = m;
        } else if (score > secondScore) {
          secondScore = score;
        }
      }
    }

    if (bestMidi === -1 || bestScore < preset.minScore) {
      // Very slow upward drift adaptation if steady loud noise isn't tonal piano music
      if (!isRmsSurge && now - this.lastOnsetAt > 700) {
        this.ambientRms = this.ambientRms * 0.97 + rms * 0.03;
      }
      this.noteFrames.clear();
      this.callbacks?.onPitchInfo?.(null);
      this.prevFreqDb.set(this.freqDbBuf);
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

    const expectedNotes = this.callbacks?.getExpectedNotes?.() ?? [];
    const candidatesToEmit = new Set<number>();

    // 1. Polyphonic chord check for expected notes
    for (const exp of expectedNotes) {
      const sExact = keyScores.get(exp) ?? 0;
      const sOctUp = keyScores.get(exp + 12) ?? 0;
      const sOctDn = keyScores.get(exp - 12) ?? 0;
      const bestExp = Math.max(sExact, sOctUp * 0.85, sOctDn * 0.85);
      if (bestExp >= Math.max(preset.minScore * 0.85, bestScore * 0.58)) {
        candidatesToEmit.add(exp);
      }
    }

    // 2. Always allow a freshly-struck real piano note (including arpeggiated notes & mistakes
    //    played while an earlier expected note is still sustaining!) to enter candidates.
    const bestNoteJumpAt = Math.max(
      this.noteOnsetSeenAt.get(bestMidi) ?? 0,
      this.noteOnsetSeenAt.get(bestMidi + 12) ?? 0,
      this.noteOnsetSeenAt.get(bestMidi - 12) ?? 0,
    );
    const bestHasFreshAttack = now - bestNoteJumpAt <= 180;
    if (
      bestScore >= preset.minScore &&
      (candidatesToEmit.size === 0 || (bestHasFreshAttack && !this.activeSustainedNotes.has(bestMidi)))
    ) {
      candidatesToEmit.add(bestMidi);
    }

    // Reset counters for notes no longer sounding
    for (const key of Array.from(this.noteFrames.keys())) {
      if (!candidatesToEmit.has(key)) {
        this.noteFrames.delete(key);
        this.activeSustainedNotes.delete(key);
      }
    }

    const recentGlobalOnset = now - this.lastOnsetAt <= 200;

    for (const midi of candidatesToEmit) {
      const frames = (this.noteFrames.get(midi) ?? 0) + 1;
      this.noteFrames.set(midi, frames);

      const lastAt = this.lastFiredAt.get(midi) ?? 0;
      const elapsed = now - lastAt;
      const wasSustained = this.activeSustainedNotes.has(midi);

      const noteJumpAt = Math.max(
        this.noteOnsetSeenAt.get(midi) ?? 0,
        this.noteOnsetSeenAt.get(midi + 12) ?? 0,
        this.noteOnsetSeenAt.get(midi - 12) ?? 0,
      );
      const hasRecentNoteOnset = now - noteJumpAt <= 180;
      const hasFreshAttack = recentGlobalOnset || hasRecentNoteOnset;

      // Require 2 stable frames (~32ms) AND a genuine piano hammer attack (onset)!
      // Faster re-attack window (95ms / 160ms) captures real-time 16th-note runs & arpeggios
      // while steady room hum/fans without an attack will NEVER emit phantom red/green dots.
      const shouldFire =
        frames >= 2 &&
        hasFreshAttack &&
        ((!wasSustained && elapsed > 95) || (isRmsSurge && elapsed > 160));

      if (shouldFire) {
        this.lastFiredAt.set(midi, now);
        this.activeSustainedNotes.add(midi);
        this.callbacks?.onNoteOn(midi, midiToFreq(midi));
      }
    }

    this.prevFreqDb.set(this.freqDbBuf);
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
    this.ambientFreqDb = null;
    this.prevFreqDb = null;
    this.noteFrames.clear();
    this.noteOnsetSeenAt.clear();
    this.activeSustainedNotes.clear();
  }
}
