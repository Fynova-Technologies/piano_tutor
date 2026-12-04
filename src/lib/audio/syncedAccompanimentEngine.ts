import * as Tone from "tone";
import { midiToNoteName } from "@/lib/musicxml/parseScoreTimeline";
import type {
  BackingStyle,
  HandMode,
  ParsedScoreTimeline,
} from "@/types/keynata";

export type MixerPreset = "default" | "piano_only" | "metronome_only" | "no_piano";

export interface MixerSettings {
  masterVolume: number; // 0..100
  accompanimentVolume: number; // 0..100
  guidePianoVolume: number; // 0..100
  metronomeVolume: number; // 0..100
  countOffVolume: number; // 0..100
  preset: MixerPreset;
  handMode: HandMode;
}

export const DEFAULT_MIXER_SETTINGS: MixerSettings = {
  masterVolume: 85,
  accompanimentVolume: 70,
  guidePianoVolume: 75,
  metronomeVolume: 65,
  countOffVolume: 80,
  preset: "default",
  handMode: "both",
};

export const MIXER_PRESET_VALUES: Record<
  MixerPreset,
  Pick<
    MixerSettings,
    "accompanimentVolume" | "guidePianoVolume" | "metronomeVolume" | "countOffVolume"
  >
> = {
  default: {
    accompanimentVolume: 70,
    guidePianoVolume: 75,
    metronomeVolume: 65,
    countOffVolume: 80,
  },
  piano_only: {
    accompanimentVolume: 0,
    guidePianoVolume: 90,
    metronomeVolume: 0,
    countOffVolume: 75,
  },
  metronome_only: {
    accompanimentVolume: 0,
    guidePianoVolume: 0,
    metronomeVolume: 85,
    countOffVolume: 85,
  },
  no_piano: {
    accompanimentVolume: 75,
    guidePianoVolume: 0,
    metronomeVolume: 70,
    countOffVolume: 80,
  },
};

export type EngineStatus = "stopped" | "counting_in" | "playing" | "paused";

export interface SyncedPlaybackOptions {
  timeline: ParsedScoreTimeline;
  bpm: number;
  startBeat?: number;
  endBeat?: number;
  countInEnabled?: boolean;
  backingStyle?: BackingStyle;
  handMode?: HandMode;
  onCountInTick?: (remainingBeats: number | null) => void;
  onPlaybackStart?: () => void;
  onEnd?: () => void;
}

const MIXER_STORAGE_KEY = "keynata_audio_mixer_v1";

const SALAMANDER_URLS: Record<string, string> = {
  A0: "A0.mp3",
  C1: "C1.mp3",
  "D#1": "Ds1.mp3",
  "F#1": "Fs1.mp3",
  A1: "A1.mp3",
  C2: "C2.mp3",
  "D#2": "Ds2.mp3",
  "F#2": "Fs2.mp3",
  A2: "A2.mp3",
  C3: "C3.mp3",
  "D#3": "Ds3.mp3",
  "F#3": "Fs3.mp3",
  A3: "A3.mp3",
  C4: "C4.mp3",
  "D#4": "Ds4.mp3",
  "F#4": "Fs4.mp3",
  A4: "A4.mp3",
  C5: "C5.mp3",
  "D#5": "Ds5.mp3",
  "F#5": "Fs5.mp3",
  A5: "A5.mp3",
  C6: "C6.mp3",
  "D#6": "Ds6.mp3",
  "F#6": "Fs6.mp3",
  A6: "A6.mp3",
  C7: "C7.mp3",
  "D#7": "Ds7.mp3",
  "F#7": "Fs7.mp3",
  A7: "A7.mp3",
  C8: "C8.mp3",
};

const SALAMANDER_BASE_URL = "https://tonejs.github.io/audio/salamander/";
const LOOKAHEAD_SEC = 0.12;
const SCHEDULER_TICK_MS = 25;

function loadStoredMixer(): MixerSettings {
  if (typeof window === "undefined") return { ...DEFAULT_MIXER_SETTINGS };
  try {
    const raw = localStorage.getItem(MIXER_STORAGE_KEY);
    if (!raw) return { ...DEFAULT_MIXER_SETTINGS };
    const parsed = JSON.parse(raw) as Partial<MixerSettings>;
    return { ...DEFAULT_MIXER_SETTINGS, ...parsed };
  } catch {
    return { ...DEFAULT_MIXER_SETTINGS };
  }
}

export class SyncedAccompanimentEngine {
  private mixer: MixerSettings = loadStoredMixer();
  private mixerListeners = new Set<(m: MixerSettings) => void>();

  private initialized = false;
  private masterGain: Tone.Gain | null = null;
  private accompanimentGain: Tone.Gain | null = null;
  private guidePianoGain: Tone.Gain | null = null;
  private userPianoGain: Tone.Gain | null = null;
  private metronomeGain: Tone.Gain | null = null;
  private countOffGain: Tone.Gain | null = null;

  private chordSynth: Tone.PolySynth | null = null;
  private bassSynth: Tone.PolySynth | null = null;
  private accompFilter: Tone.Filter | null = null;
  private bassFilter: Tone.Filter | null = null;

  private guideFallbackSynth: Tone.PolySynth | null = null;
  private guideSampler: Tone.Sampler | null = null;
  private guideSamplerLoaded = false;

  private userFallbackSynth: Tone.PolySynth | null = null;
  private userSampler: Tone.Sampler | null = null;
  private userSamplerLoaded = false;

  private status: EngineStatus = "stopped";
  private managingAudio = false;
  private timeline: ParsedScoreTimeline | null = null;
  private hasLeftNotes = false;
  private bpm = 100;
  private startBeatOffset = 0;
  private endBeat = 4;
  private startAudioTime = 0;
  private pausedBeatOffset = 0;
  private scheduledEndBeat = 0;
  private backingStyle: BackingStyle = "classical";

  private schedulerTimer: ReturnType<typeof setInterval> | null = null;
  private uiTimers: ReturnType<typeof setTimeout>[] = [];
  private activeClickNodes: AudioNode[] = [];
  private noiseBuffer: AudioBuffer | null = null;
  private endFired = false;

  private onCountInTickCb?: (remainingBeats: number | null) => void;
  private onPlaybackStartCb?: () => void;
  private onEndCb?: () => void;

  getStatus(): EngineStatus {
    return this.status;
  }

  isManagingAudio(): boolean {
    return this.managingAudio;
  }

  getMixer(): MixerSettings {
    return { ...this.mixer };
  }

  subscribeMixer(listener: (m: MixerSettings) => void): () => void {
    this.mixerListeners.add(listener);
    return () => {
      this.mixerListeners.delete(listener);
    };
  }

  private emitMixer(): void {
    const snap = this.getMixer();
    if (typeof window !== "undefined") {
      try {
        localStorage.setItem(MIXER_STORAGE_KEY, JSON.stringify(snap));
      } catch {
        /* ignore quota errors */
      }
    }
    this.mixerListeners.forEach((fn) => fn(snap));
  }

  updateMixer(patch: Partial<MixerSettings>): MixerSettings {
    this.mixer = {
      ...this.mixer,
      ...patch,
      masterVolume: clampVol(patch.masterVolume ?? this.mixer.masterVolume),
      accompanimentVolume: clampVol(
        patch.accompanimentVolume ?? this.mixer.accompanimentVolume,
      ),
      guidePianoVolume: clampVol(
        patch.guidePianoVolume ?? this.mixer.guidePianoVolume,
      ),
      metronomeVolume: clampVol(
        patch.metronomeVolume ?? this.mixer.metronomeVolume,
      ),
      countOffVolume: clampVol(patch.countOffVolume ?? this.mixer.countOffVolume),
    };
    this.applyMixerGains();
    this.emitMixer();
    return this.getMixer();
  }

  applyPreset(preset: MixerPreset): MixerSettings {
    const vals = MIXER_PRESET_VALUES[preset];
    return this.updateMixer({
      ...vals,
      preset,
    });
  }

  private getRawContext(): AudioContext {
    return Tone.getContext().rawContext as AudioContext;
  }

  private safeToneTime(when?: number): number {
    const floor = Tone.now() + 0.006;
    if (when === undefined || !Number.isFinite(when)) return floor;
    return Math.max(floor, when);
  }

  async ensureInitialized(): Promise<AudioContext> {
    await Tone.start();
    const toneCtx = Tone.getContext();
    toneCtx.lookAhead = 0.02;
    const rawCtx = toneCtx.rawContext as AudioContext;
    if (rawCtx.state === "suspended") {
      await rawCtx.resume();
    }

    if (this.initialized) {
      this.applyMixerGains();
      return rawCtx;
    }

    this.masterGain = new Tone.Gain(this.mixer.masterVolume / 100).toDestination();
    this.accompanimentGain = new Tone.Gain(
      this.mixer.accompanimentVolume / 100,
    ).connect(this.masterGain);
    this.guidePianoGain = new Tone.Gain(
      this.mixer.guidePianoVolume / 100,
    ).connect(this.masterGain);
    this.userPianoGain = new Tone.Gain(0.95).connect(this.masterGain);
    this.metronomeGain = new Tone.Gain(
      this.mixer.metronomeVolume / 100,
    ).connect(this.masterGain);
    this.countOffGain = new Tone.Gain(
      this.mixer.countOffVolume / 100,
    ).connect(this.masterGain);

    // Warm Rhodes / strings accompaniment voice
    this.accompFilter = new Tone.Filter(1950, "lowpass").connect(
      this.accompanimentGain,
    );
    this.chordSynth = new Tone.PolySynth(Tone.Synth, {
      oscillator: { type: "triangle" },
      envelope: {
        attack: 0.025,
        decay: 0.35,
        sustain: 0.42,
        release: 0.85,
      },
      volume: -12,
    }).connect(this.accompFilter);
    this.chordSynth.maxPolyphony = 16;

    // Warm upright/acoustic bass voice (polyphonic to prevent monotonic start-time throws)
    this.bassFilter = new Tone.Filter(900, "lowpass").connect(
      this.accompanimentGain,
    );
    this.bassSynth = new Tone.PolySynth(Tone.Synth, {
      oscillator: { type: "triangle" },
      envelope: {
        attack: 0.015,
        decay: 0.25,
        sustain: 0.38,
        release: 0.45,
      },
      volume: -9,
    }).connect(this.bassFilter);
    this.bassSynth.maxPolyphony = 6;

    // Immediate piano fallback synths (zero network wait)
    this.guideFallbackSynth = new Tone.PolySynth(Tone.Synth, {
      oscillator: { type: "triangle" },
      envelope: {
        attack: 0.008,
        decay: 0.45,
        sustain: 0.25,
        release: 0.9,
      },
      volume: -6,
    }).connect(this.guidePianoGain);
    this.guideFallbackSynth.maxPolyphony = 16;

    this.userFallbackSynth = new Tone.PolySynth(Tone.Synth, {
      oscillator: { type: "triangle" },
      envelope: {
        attack: 0.006,
        decay: 0.45,
        sustain: 0.28,
        release: 0.9,
      },
      volume: -5,
    }).connect(this.userPianoGain);
    this.userFallbackSynth.maxPolyphony = 16;

    // Build short filtered brush/noise buffer for soft rhythmic pulse
    const length = Math.floor(rawCtx.sampleRate * 0.05);
    const buffer = rawCtx.createBuffer(1, length, rawCtx.sampleRate);
    const data = buffer.getChannelData(0);
    for (let i = 0; i < length; i++) {
      data[i] = (Math.random() * 2 - 1) * Math.exp(-i / (length * 0.25));
    }
    this.noiseBuffer = buffer;

    // Load Salamander Grand Piano samplers asynchronously without blocking
    this.guideSampler = new Tone.Sampler({
      urls: SALAMANDER_URLS,
      baseUrl: SALAMANDER_BASE_URL,
      release: 0.9,
      onload: () => {
        this.guideSamplerLoaded = true;
      },
    }).connect(this.guidePianoGain);

    this.userSampler = new Tone.Sampler({
      urls: SALAMANDER_URLS,
      baseUrl: SALAMANDER_BASE_URL,
      release: 0.9,
      onload: () => {
        this.userSamplerLoaded = true;
      },
    }).connect(this.userPianoGain);

    this.initialized = true;
    this.applyMixerGains();
    return rawCtx;
  }

  private applyMixerGains(): void {
    if (!this.initialized) return;
    const rawCtx = this.getRawContext();
    const now = rawCtx.currentTime;
    const setGain = (node: Tone.Gain | null, pct: number) => {
      if (!node) return;
      const g = clampVol(pct) / 100;
      try {
        node.gain.setTargetAtTime(g, now, 0.02);
      } catch {
        node.gain.value = g;
      }
    };
    setGain(this.masterGain, this.mixer.masterVolume);
    setGain(this.accompanimentGain, this.mixer.accompanimentVolume);
    setGain(this.guidePianoGain, this.mixer.guidePianoVolume);
    setGain(this.metronomeGain, this.mixer.metronomeVolume);
    setGain(this.countOffGain, this.mixer.countOffVolume);
  }

  setBackingStyle(style: BackingStyle): void {
    this.backingStyle = style;
  }

  setHandMode(mode: HandMode): void {
    this.updateMixer({ handMode: mode });
  }

  setBpm(nextBpm: number): void {
    const clamped = Math.max(30, Math.min(240, Math.round(nextBpm)));
    if (clamped === this.bpm) return;
    if (this.status === "playing") {
      const ctx = this.getRawContext();
      const beat = this.getCurrentQuarterBeat();
      this.startBeatOffset = beat;
      this.startAudioTime = ctx.currentTime;
      this.scheduledEndBeat = Math.max(this.scheduledEndBeat, beat);
    }
    this.bpm = clamped;
  }

  /** Returns exact quarter-note beat position anchored directly to AudioContext.currentTime. */
  getCurrentQuarterBeat(): number {
    if (!this.initialized) return this.pausedBeatOffset;
    if (this.status === "counting_in") {
      return this.startBeatOffset;
    }
    if (this.status === "playing") {
      const ctx = this.getRawContext();
      const elapsedSec = Math.max(0, ctx.currentTime - this.startAudioTime);
      return this.startBeatOffset + elapsedSec * (this.bpm / 60);
    }
    return this.pausedBeatOffset;
  }

  private audioTimeForBeat(beat: number): number {
    return this.startAudioTime + (beat - this.startBeatOffset) * (60 / this.bpm);
  }

  private beatAtAudioTime(audioTime: number): number {
    return this.startBeatOffset + (audioTime - this.startAudioTime) * (this.bpm / 60);
  }

  async start(opts: SyncedPlaybackOptions): Promise<void> {
    this.stopInternal(false);

    const ctx = await this.ensureInitialized();
    this.managingAudio = true;

    this.timeline = opts.timeline;
    this.hasLeftNotes = opts.timeline.notes.some((n) => n.hand === "left");
    this.bpm = Math.max(30, Math.min(240, Math.round(opts.bpm || opts.timeline.bpm || 100)));
    this.backingStyle = opts.backingStyle ?? "classical";
    if (opts.handMode) {
      this.mixer = { ...this.mixer, handMode: opts.handMode };
      this.applyMixerGains();
    }

    const startBeat = Math.max(0, opts.startBeat ?? 0);
    const endBeat = Math.max(
      startBeat + 0.5,
      opts.endBeat ?? opts.timeline.totalBeats,
    );
    this.startBeatOffset = startBeat;
    this.endBeat = endBeat;
    this.pausedBeatOffset = startBeat;
    this.scheduledEndBeat = startBeat;
    this.endFired = false;

    this.onCountInTickCb = opts.onCountInTick;
    this.onPlaybackStartCb = opts.onPlaybackStart;
    this.onEndCb = opts.onEnd;

    const countInEnabled = opts.countInEnabled ?? true;
    const beatsPerMeasure = Math.max(1, opts.timeline.beatsPerMeasure || 4);
    const beatType = Math.max(1, opts.timeline.beatType || 4);
    const clickQuarters = 4 / beatType;
    const clickSec = clickQuarters * (60 / this.bpm);

    const scheduleBase = ctx.currentTime + 0.05;
    const countInClicks = countInEnabled ? beatsPerMeasure : 0;
    const countInDurationSec = countInClicks * clickSec;

    this.startAudioTime = scheduleBase + countInDurationSec;

    if (countInClicks > 0) {
      this.status = "counting_in";
      this.onCountInTickCb?.(countInClicks);

      for (let i = 0; i < countInClicks; i++) {
        const clickTime = scheduleBase + i * clickSec;
        if (this.countOffGain) {
          this.scheduleWoodClick(clickTime, this.countOffGain, i === 0);
        }
        const delayMs = Math.max(0, (clickTime - ctx.currentTime) * 1000);
        const remaining = countInClicks - i;
        const t = setTimeout(() => {
          if (this.status !== "counting_in") return;
          this.onCountInTickCb?.(remaining);
        }, delayMs);
        this.uiTimers.push(t);
      }

      const startDelayMs = Math.max(0, (this.startAudioTime - ctx.currentTime) * 1000);
      const startTimer = setTimeout(() => {
        if (this.status !== "counting_in") return;
        this.status = "playing";
        this.onCountInTickCb?.(null);
        this.onPlaybackStartCb?.();
      }, startDelayMs);
      this.uiTimers.push(startTimer);
    } else {
      this.status = "playing";
      this.onCountInTickCb?.(null);
      this.onPlaybackStartCb?.();
    }

    // Start single-clock lookahead scheduler immediately so Beat 0 lands sample-accurately
    this.tickScheduler();
    this.schedulerTimer = setInterval(this.tickScheduler, SCHEDULER_TICK_MS);
  }

  pause(): void {
    if (this.status === "playing" || this.status === "counting_in") {
      this.pausedBeatOffset = this.getCurrentQuarterBeat();
      this.status = "paused";
    }
    this.clearTimersAndVoices();
    this.onCountInTickCb?.(null);
  }

  stop(): void {
    this.stopInternal(true);
  }

  private stopInternal(resetOffset: boolean): void {
    this.clearTimersAndVoices();
    this.status = "stopped";
    this.managingAudio = false;
    this.onCountInTickCb?.(null);
    if (resetOffset) {
      this.pausedBeatOffset = 0;
      this.startBeatOffset = 0;
    }
  }

  private clearTimersAndVoices(): void {
    if (this.schedulerTimer) {
      clearInterval(this.schedulerTimer);
      this.schedulerTimer = null;
    }
    for (const t of this.uiTimers) {
      clearTimeout(t);
    }
    this.uiTimers = [];

    for (const node of this.activeClickNodes) {
      try {
        if ("stop" in node && typeof (node as AudioScheduledSourceNode).stop === "function") {
          (node as AudioScheduledSourceNode).stop();
        }
        node.disconnect();
      } catch {
        /* already finished */
      }
    }
    this.activeClickNodes = [];

    try {
      this.chordSynth?.releaseAll();
      this.guideFallbackSynth?.releaseAll();
      this.guideSampler?.releaseAll();
      this.bassSynth?.releaseAll();
    } catch {
      /* ignore release errors */
    }
  }

  async playUserNote(midi: number, durationSec = 0.45): Promise<void> {
    try {
      await this.ensureInitialized();
      const noteName = midiToNoteName(midi);
      const when = Tone.now();
      if (this.userSamplerLoaded && this.userSampler) {
        try {
          this.userSampler.triggerAttackRelease(noteName, durationSec, when, 0.9);
          return;
        } catch (err) {
          console.warn("userSampler trigger failed, falling back to synth:", err);
        }
      }
      this.userFallbackSynth?.triggerAttackRelease(
        noteName,
        durationSec,
        Tone.now(),
        0.85,
      );
    } catch (err) {
      console.warn("playUserNote failed:", err);
    }
  }

  private triggerGuideNote(midi: number, durationSec: number, when: number, velocity = 0.72): void {
    const noteName = midiToNoteName(midi);
    const safeWhen = this.safeToneTime(when);
    if (this.guideSamplerLoaded && this.guideSampler) {
      try {
        this.guideSampler.triggerAttackRelease(noteName, durationSec, safeWhen, velocity);
        return;
      } catch (err) {
        console.warn("guideSampler trigger failed, falling back to synth:", err);
      }
    }
    try {
      this.guideFallbackSynth?.triggerAttackRelease(
        noteName,
        durationSec,
        safeWhen,
        velocity,
      );
    } catch (err) {
      console.warn("guideFallbackSynth trigger failed:", err);
    }
  }

  private scheduleWoodClick(time: number, destinationGain: Tone.Gain, isAccent: boolean): void {
    try {
      const ctx = this.getRawContext();
      const t = Math.max(ctx.currentTime + 0.005, time);
      const osc = ctx.createOscillator();
      const clickGain = ctx.createGain();

      osc.type = isAccent ? "triangle" : "sine";
      osc.frequency.setValueAtTime(isAccent ? 1175 : 830, t);
      osc.frequency.exponentialRampToValueAtTime(isAccent ? 740 : 560, t + 0.035);

      const peak = isAccent ? 0.52 : 0.3;
      clickGain.gain.setValueAtTime(0.0001, t);
      clickGain.gain.linearRampToValueAtTime(peak, t + 0.003);
      clickGain.gain.exponentialRampToValueAtTime(0.0001, t + 0.055);

      osc.connect(clickGain);
      Tone.connect(clickGain, destinationGain);

      osc.start(t);
      osc.stop(t + 0.065);
      this.activeClickNodes.push(osc);
      if (this.activeClickNodes.length > 48) {
        this.activeClickNodes.splice(0, this.activeClickNodes.length - 48);
      }
    } catch (err) {
      console.warn("scheduleWoodClick failed:", err);
    }
  }

  private scheduleBrushPulse(time: number, intensity = 0.06): void {
    if (!this.noiseBuffer || !this.accompanimentGain) return;
    try {
      const ctx = this.getRawContext();
      const t = Math.max(ctx.currentTime + 0.005, time);
      const src = ctx.createBufferSource();
      src.buffer = this.noiseBuffer;

      const filter = ctx.createBiquadFilter();
      filter.type = "bandpass";
      filter.frequency.value = 3200;
      filter.Q.value = 1.2;

      const g = ctx.createGain();
      g.gain.setValueAtTime(Math.max(0.0001, intensity), t);
      g.gain.exponentialRampToValueAtTime(0.0001, t + 0.045);

      src.connect(filter);
      filter.connect(g);
      Tone.connect(g, this.accompanimentGain);
      src.start(t);
      src.stop(t + 0.05);
      this.activeClickNodes.push(src);
      if (this.activeClickNodes.length > 48) {
        this.activeClickNodes.splice(0, this.activeClickNodes.length - 48);
      }
    } catch (err) {
      console.warn("scheduleBrushPulse failed:", err);
    }
  }

  private tickScheduler = (): void => {
    try {
      if (
        (this.status !== "playing" && this.status !== "counting_in") ||
        !this.timeline
      ) {
        return;
      }

      const ctx = this.getRawContext();
      const windowEndAudio = ctx.currentTime + LOOKAHEAD_SEC;

      if (this.status === "playing" && !this.endFired) {
        const endAudio = this.audioTimeForBeat(this.endBeat);
        if (ctx.currentTime >= endAudio + 0.04) {
          this.endFired = true;
          this.onEndCb?.();
          return;
        }
      }

      if (windowEndAudio <= this.startAudioTime) {
        return;
      }

      const fromBeat = this.scheduledEndBeat;
      const rawToBeat = this.beatAtAudioTime(windowEndAudio);
      const toBeat = Math.min(this.endBeat, rawToBeat);

      if (toBeat <= fromBeat + 1e-6) {
        return;
      }

      this.scheduledEndBeat = toBeat;
      this.scheduleWindow(fromBeat, toBeat);
    } catch (err) {
      console.warn("tickScheduler error:", err);
    }
  };

  private scheduleWindow(fromBeat: number, toBeat: number): void {
    try {
      if (!this.timeline) return;
      const ctx = this.getRawContext();
      const secPerQuarter = 60 / this.bpm;
      const EPS = 1e-5;

      // 1. Schedule Metronome + Accompaniment per Measure
      for (const measure of this.timeline.measures) {
        const mEnd = measure.startBeat + measure.durationBeats;
        if (mEnd <= fromBeat - EPS || measure.startBeat >= toBeat - EPS) {
          continue;
        }

        const qPerWrittenBeat = 4 / Math.max(1, measure.beatType);
        const numBeats = Math.max(1, measure.beatsPerMeasure);

        for (let b = 0; b < numBeats; b++) {
          const beatPos = measure.startBeat + b * qPerWrittenBeat;
          if (beatPos >= mEnd - EPS) break;
          if (beatPos < fromBeat - EPS || beatPos >= toBeat - EPS) continue;
          if (beatPos < this.startBeatOffset - EPS || beatPos >= this.endBeat - EPS) {
            continue;
          }

          const eventTime = Math.max(ctx.currentTime + 0.004, this.audioTimeForBeat(beatPos));

          // Metronome click on every beat (accented on beat 1)
          if (this.metronomeGain && this.mixer.metronomeVolume > 0) {
            this.scheduleWoodClick(eventTime, this.metronomeGain, b === 0);
          }

          // Accompaniment pattern locked to chordRootMidi + chordNotesMidi
          if (
            this.backingStyle !== "metronome_only" &&
            this.mixer.accompanimentVolume > 0
          ) {
            this.scheduleAccompanimentBeat(
              measure,
              b,
              numBeats,
              qPerWrittenBeat,
              secPerQuarter,
              eventTime,
            );
          }
        }
      }

      // 2. Schedule Beat-Locked Guide Piano notes
      if (this.mixer.guidePianoVolume > 0) {
        const handMode = this.mixer.handMode;
        for (const note of this.timeline.notes) {
          if (note.startBeat < fromBeat - EPS) continue;
          if (note.startBeat >= toBeat - EPS) break;
          if (
            note.startBeat < this.startBeatOffset - EPS ||
            note.startBeat >= this.endBeat - EPS
          ) {
            continue;
          }
          if (note.isTieStop) continue;

          if (this.hasLeftNotes) {
            if (handMode === "right" && note.hand !== "right") continue;
            if (handMode === "left" && note.hand !== "left") continue;
          }

          const clampedBeats = Math.min(
            note.durationBeats,
            Math.max(0.15, this.endBeat - note.startBeat),
          );
          const durSec = Math.max(
            0.08,
            Math.min(4.0, clampedBeats * secPerQuarter * 0.92),
          );
          const when = Math.max(
            ctx.currentTime + 0.004,
            this.audioTimeForBeat(note.startBeat),
          );
          this.triggerGuideNote(note.midi, durSec, when, 0.72);
        }
      }
    } catch (err) {
      console.warn("scheduleWindow error:", err);
    }
  }

  private scheduleAccompanimentBeat(
    measure: ParsedScoreTimeline["measures"][number],
    beatInMeasure: number,
    beatsPerMeasure: number,
    qPerWrittenBeat: number,
    secPerQuarter: number,
    when: number,
  ): void {
    if (!this.chordSynth || !this.bassSynth) return;

    try {
      const safeWhen = this.safeToneTime(when);
      const rootName = midiToNoteName(measure.chordRootMidi);
      const fifthName = midiToNoteName(measure.chordRootMidi + 7);
      const chordNames = measure.chordNotesMidi.map((m) => midiToNoteName(m));
      const upperVoicing = chordNames.slice(0, 3);
      const beatSec = qPerWrittenBeat * secPerQuarter;

      if (this.backingStyle === "warm_pad") {
        if (beatInMeasure === 0) {
          const barSec = Math.max(0.3, measure.durationBeats * secPerQuarter * 0.92);
          this.bassSynth.triggerAttackRelease(rootName, barSec * 0.9, safeWhen, 0.65);
          if (chordNames.length > 0) {
            this.chordSynth.triggerAttackRelease(chordNames, barSec, safeWhen, 0.36);
          }
        }
        return;
      }

      if (this.backingStyle === "jazz_soft") {
        if (beatInMeasure === 0) {
          this.bassSynth.triggerAttackRelease(rootName, beatSec * 0.9, safeWhen, 0.7);
          if (chordNames.length > 0) {
            this.chordSynth.triggerAttackRelease(chordNames, beatSec * 1.4, safeWhen, 0.34);
          }
        } else if (beatInMeasure === 1) {
          this.bassSynth.triggerAttackRelease(
            midiToNoteName(measure.chordRootMidi + 4),
            beatSec * 0.85,
            safeWhen,
            0.48,
          );
          this.scheduleBrushPulse(when, 0.055);
        } else if (beatInMeasure === 2) {
          this.bassSynth.triggerAttackRelease(fifthName, beatSec * 0.9, safeWhen, 0.58);
          if (chordNames.length > 0) {
            this.chordSynth.triggerAttackRelease(chordNames, beatSec * 1.2, safeWhen, 0.28);
          }
        } else {
          this.bassSynth.triggerAttackRelease(
            midiToNoteName(measure.chordRootMidi + 2),
            beatSec * 0.8,
            safeWhen,
            0.45,
          );
          this.scheduleBrushPulse(when, 0.05);
        }
        return;
      }

      // "classical" or "piano_duet": time-signature-aware musical accompaniment
      if (beatsPerMeasure === 3 && measure.beatType === 4) {
        // Waltz 3/4 feel
        if (beatInMeasure === 0) {
          this.bassSynth.triggerAttackRelease(rootName, beatSec * 1.4, safeWhen, 0.72);
          if (upperVoicing.length > 0) {
            this.chordSynth.triggerAttackRelease(upperVoicing, beatSec * 0.7, safeWhen, 0.26);
          }
        } else if (upperVoicing.length > 0) {
          this.chordSynth.triggerAttackRelease(
            upperVoicing,
            beatSec * 0.65,
            safeWhen,
            beatInMeasure === 1 ? 0.28 : 0.22,
          );
        }
        return;
      }

      if (beatsPerMeasure === 6 && measure.beatType === 8) {
        // Compound 6/8 rolling accompaniment
        if (beatInMeasure === 0) {
          this.bassSynth.triggerAttackRelease(rootName, beatSec * 2.4, safeWhen, 0.7);
          if (upperVoicing.length > 0) {
            this.chordSynth.triggerAttackRelease(upperVoicing, beatSec * 1.6, safeWhen, 0.32);
          }
        } else if (beatInMeasure === 3) {
          this.bassSynth.triggerAttackRelease(fifthName, beatSec * 2.2, safeWhen, 0.55);
          if (upperVoicing.length > 0) {
            this.chordSynth.triggerAttackRelease(upperVoicing, beatSec * 1.6, safeWhen, 0.28);
          }
        } else if (beatInMeasure === 2 || beatInMeasure === 5) {
          const top = chordNames[chordNames.length - 1] ?? chordNames[0];
          if (top) {
            this.chordSynth.triggerAttackRelease(top, beatSec * 0.8, safeWhen, 0.18);
          }
        }
        return;
      }

      // 4/4, 2/4, or general meters
      if (beatInMeasure === 0) {
        this.bassSynth.triggerAttackRelease(rootName, beatSec * 1.65, safeWhen, 0.72);
        if (chordNames.length > 0) {
          this.chordSynth.triggerAttackRelease(chordNames, beatSec * 1.7, safeWhen, 0.34);
        }
      } else if (beatInMeasure === 2 && beatsPerMeasure >= 4) {
        this.bassSynth.triggerAttackRelease(fifthName, beatSec * 1.5, safeWhen, 0.56);
        if (upperVoicing.length > 0) {
          this.chordSynth.triggerAttackRelease(upperVoicing, beatSec * 1.5, safeWhen, 0.28);
        }
      } else {
        const top = chordNames[chordNames.length - 1] ?? chordNames[0];
        if (top) {
          this.chordSynth.triggerAttackRelease(top, beatSec * 0.75, safeWhen, 0.16);
        }
        if (this.backingStyle === "classical") {
          this.scheduleBrushPulse(when, 0.032);
        }
      }
    } catch (err) {
      console.warn("scheduleAccompanimentBeat error:", err);
    }
  }

  dispose(): void {
    this.stop();
    try {
      this.chordSynth?.dispose();
      this.bassSynth?.dispose();
      this.accompFilter?.dispose();
      this.bassFilter?.dispose();
      this.guideFallbackSynth?.dispose();
      this.guideSampler?.dispose();
      this.userFallbackSynth?.dispose();
      this.userSampler?.dispose();
      this.accompanimentGain?.dispose();
      this.guidePianoGain?.dispose();
      this.userPianoGain?.dispose();
      this.metronomeGain?.dispose();
      this.countOffGain?.dispose();
      this.masterGain?.dispose();
    } catch {
      /* ignore disposal cleanup errors */
    }
    this.initialized = false;
  }
}

function clampVol(v: number): number {
  if (!Number.isFinite(v)) return 0;
  return Math.max(0, Math.min(100, Math.round(v)));
}

export const syncedAccompanimentEngine = new SyncedAccompanimentEngine();
