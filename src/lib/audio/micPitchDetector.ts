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
}

/**
 * Lightweight real-time monophonic piano pitch detector using Web Audio AnalyserNode
 * and a YIN-style normalized difference function (optimized for piano range A1–C7).
 */
function detectPitchYIN(
  buffer: Float32Array,
  sampleRate: number,
): { frequency: number; clarity: number; rms: number } | null {
  const n = buffer.length;
  let sumSq = 0;
  for (let i = 0; i < n; i++) {
    sumSq += buffer[i] * buffer[i];
  }
  const rms = Math.sqrt(sumSq / n);
  if (rms < 0.014) {
    return null;
  }

  const minFreq = 55; // A1
  const maxFreq = 2100; // ~C7
  const minTau = Math.max(2, Math.floor(sampleRate / maxFreq));
  const maxTau = Math.min(Math.floor(n / 2) - 1, Math.ceil(sampleRate / minFreq));
  if (maxTau <= minTau) return null;

  const diff = new Float32Array(maxTau + 1);
  const halfN = Math.floor(n / 2);

  for (let tau = minTau; tau <= maxTau; tau++) {
    let sum = 0;
    for (let j = 0; j < halfN; j++) {
      const delta = buffer[j] - buffer[j + tau];
      sum += delta * delta;
    }
    diff[tau] = sum;
  }

  // Cumulative mean normalized difference (YIN step 3)
  const cmnd = new Float32Array(maxTau + 1);
  cmnd[0] = 1;
  let runningSum = 0;
  for (let tau = 1; tau <= maxTau; tau++) {
    runningSum += diff[tau];
    cmnd[tau] = runningSum > 0 ? (diff[tau] * tau) / runningSum : 1;
  }

  // Absolute threshold search (YIN step 4)
  const threshold = 0.16;
  let bestTau = -1;
  for (let tau = minTau; tau <= maxTau; tau++) {
    if (cmnd[tau] < threshold) {
      while (tau + 1 <= maxTau && cmnd[tau + 1] < cmnd[tau]) {
        tau++;
      }
      bestTau = tau;
      break;
    }
  }

  if (bestTau === -1) {
    // Fallback to global minimum if clarity is decent
    let minVal = 1;
    for (let tau = minTau; tau <= maxTau; tau++) {
      if (cmnd[tau] < minVal) {
        minVal = cmnd[tau];
        bestTau = tau;
      }
    }
    if (bestTau === -1 || minVal > 0.28) return null;
  }

  const clarity = Math.max(0, Math.min(1, 1 - cmnd[bestTau]));
  if (clarity < 0.72) return null;

  // Parabolic interpolation around bestTau
  let refinedTau = bestTau;
  if (bestTau > minTau && bestTau < maxTau) {
    const s0 = cmnd[bestTau - 1];
    const s1 = cmnd[bestTau];
    const s2 = cmnd[bestTau + 1];
    const denom = 2 * s1 - s2 - s0;
    if (Math.abs(denom) > 1e-6) {
      refinedTau = bestTau + (s2 - s0) / (2 * denom);
    }
  }

  const frequency = sampleRate / refinedTau;
  if (!Number.isFinite(frequency) || frequency < minFreq || frequency > maxFreq) {
    return null;
  }

  return { frequency, clarity, rms };
}

function frequencyToMidi(frequency: number): number {
  return Math.round(69 + 12 * Math.log2(frequency / 440));
}

export class MicPitchDetector {
  private audioCtx: AudioContext | null = null;
  private stream: MediaStream | null = null;
  private analyser: AnalyserNode | null = null;
  private source: MediaStreamAudioSourceNode | null = null;
  private buffer: Float32Array<ArrayBuffer> | null = null;
  private rafId: number | null = null;
  private running = false;
  private callbacks: MicPitchDetectorCallbacks | null = null;

  private candidateMidi: number | null = null;
  private candidateFrames = 0;
  private lastTriggeredMidi: number | null = null;
  private lastTriggeredAt = 0;
  private prevRms = 0;
  private silentFrames = 0;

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
      analyser.fftSize = 4096;
      analyser.smoothingTimeConstant = 0.15;
      source.connect(analyser);

      // Watch for device disconnection (unplugged USB mic)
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
      this.buffer = new Float32Array(new ArrayBuffer(analyser.fftSize * 4));
      this.running = true;
      this.candidateMidi = null;
      this.candidateFrames = 0;
      this.lastTriggeredMidi = null;
      this.lastTriggeredAt = 0;
      this.prevRms = 0;
      this.silentFrames = 0;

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

  private loop = () => {
    if (!this.running || !this.analyser || !this.buffer || !this.audioCtx) {
      return;
    }

    this.analyser.getFloatTimeDomainData(this.buffer);

    // Compute quick RMS level for live meter
    let sumSq = 0;
    for (let i = 0; i < this.buffer.length; i += 4) {
      sumSq += this.buffer[i] * this.buffer[i];
    }
    const rms = Math.sqrt(sumSq / (this.buffer.length / 4));
    const normalizedLevel = Math.min(1, rms * 7.5);
    this.callbacks?.onLevel?.(normalizedLevel);

    const detected = detectPitchYIN(this.buffer, this.audioCtx.sampleRate);
    if (!detected) {
      this.silentFrames++;
      if (this.silentFrames > 5) {
        this.candidateMidi = null;
        this.candidateFrames = 0;
        this.lastTriggeredMidi = null;
        this.callbacks?.onPitchInfo?.(null);
      }
      this.prevRms = rms;
      this.rafId = requestAnimationFrame(this.loop);
      return;
    }

    this.silentFrames = 0;
    const midi = frequencyToMidi(detected.frequency);
    if (midi >= 21 && midi <= 108) {
      this.callbacks?.onPitchInfo?.({
        midi,
        noteName: midiToNoteName(midi),
        frequency: detected.frequency,
        clarity: detected.clarity,
      });

      if (midi === this.candidateMidi) {
        this.candidateFrames++;
      } else {
        this.candidateMidi = midi;
        this.candidateFrames = 1;
      }

      const now = performance.now();
      const isFreshAttack = rms > this.prevRms * 1.38 && rms > 0.025;
      const cooldownPassed = now - this.lastTriggeredAt > 260;

      if (this.candidateFrames >= 2) {
        const shouldFire =
          midi !== this.lastTriggeredMidi ||
          (isFreshAttack && cooldownPassed);
        if (shouldFire) {
          this.lastTriggeredMidi = midi;
          this.lastTriggeredAt = now;
          this.callbacks?.onNoteOn(midi, detected.frequency);
        }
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
    this.buffer = null;
  }
}
