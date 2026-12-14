import * as Tone from "tone";
import { midiToNoteName } from "@/lib/musicxml/parseScoreTimeline";
import { useAudioSettingsStore } from "@/store/audioSettingsStore";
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
    const merged: MixerSettings = { ...DEFAULT_MIXER_SETTINGS, ...parsed };
    // Self-heal previously poisoned all-muted localStorage states so songs never start silent
    const allChannelsMuted =
      merged.accompanimentVolume <= 0 &&
      merged.guidePianoVolume <= 0 &&
      merged.metronomeVolume <= 0 &&
      merged.countOffVolume <= 0;
    if (merged.masterVolume <= 0 || allChannelsMuted) {
      const healed = {
        ...DEFAULT_MIXER_SETTINGS,
        handMode: merged.handMode ?? "both",
      };
      try {
        localStorage.setItem(MIXER_STORAGE_KEY, JSON.stringify(healed));
      } catch {
        /* ignore */
      }
      return healed;
    }
    return merged;
  } catch {
    return { ...DEFAULT_MIXER_SETTINGS };
  }
}

export class SyncedAccompanimentEngine {
  private mixer: MixerSettings = loadStoredMixer();
  private mixerListeners = new Set<
    (m: MixerSettings, meta?: { persist: boolean }) => void
  >();

  private initialized = false;
  private masterGain: Tone.Gain | null = null;
  private accompanimentGain: Tone.Gain | null = null;
  private guidePianoGain: Tone.Gain | null = null;
  private userPianoGain: Tone.Gain | null = null;
  private metronomeGain: Tone.Gain | null = null;
  private countOffGain: Tone.Gain | null = null;

  private chordSynth: Tone.PolySynth | null = null;
  private bassSynth: Tone.PolySynth | null = null;
  private guitarSynth: Tone.PolySynth | null = null;
  private accompFilter: Tone.Filter | null = null;
  private bassFilter: Tone.Filter | null = null;
  private guitarFilter: Tone.Filter | null = null;

  private guideFallbackSynth: Tone.PolySynth | null = null;
  private guideSampler: Tone.Sampler | null = null;
  private guideSamplerLoaded = false;

  private userFallbackSynth: Tone.PolySynth | null = null;
  private userSampler: Tone.Sampler | null = null;
  private userSamplerLoaded = false;

  private status: EngineStatus = "stopped";
  private managingAudio = false;
  private sessionToken = 0;
  private timeline: ParsedScoreTimeline | null = null;
  private hasLeftNotes = false;
  private bpm = 100;
  private startBeatOffset = 0;
  private endBeat = 4;
  private startAudioTime = 0;
  private smoothAudioTime: number | null = null;
  private lastSmoothPerfMs = 0;
  private pausedBeatOffset = 0;
  private scheduledEndBeat = 0;
  private backingStyle: BackingStyle = "full_band";

  private schedulerTimer: ReturnType<typeof setInterval> | null = null;
  private uiTimers: ReturnType<typeof setTimeout>[] = [];
  private activeClickNodes: AudioNode[] = [];
  private noiseBuffer: AudioBuffer | null = null;
  private crashNoiseBuffer: AudioBuffer | null = null;
  private endFired = false;

  private onCountInTickCb?: (remainingBeats: number | null) => void;
  private onPlaybackStartCb?: () => void;
  private onEndCb?: () => void;

  getStatus(): EngineStatus {
    return this.status;
  }

  isPaused(): boolean {
    return this.status === "paused";
  }

  getPausedBeatOffset(): number {
    return this.pausedBeatOffset;
  }

  isManagingAudio(): boolean {
    return this.managingAudio;
  }

  getMixer(): MixerSettings {
    return { ...this.mixer };
  }

  subscribeMixer(
    listener: (m: MixerSettings, meta?: { persist: boolean }) => void,
  ): () => void {
    this.mixerListeners.add(listener);
    return () => {
      this.mixerListeners.delete(listener);
    };
  }

  private emitMixer(persist = true): void {
    const snap = this.getMixer();
    if (persist && typeof window !== "undefined") {
      try {
        localStorage.setItem(MIXER_STORAGE_KEY, JSON.stringify(snap));
      } catch {
        /* ignore quota errors */
      }
    }
    this.mixerListeners.forEach((fn) => fn(snap, { persist }));
  }

  updateMixer(
    patch: Partial<MixerSettings>,
    opts?: { persist?: boolean },
  ): MixerSettings {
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
    this.emitMixer(opts?.persist ?? true);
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

    // Warm Rhodes / strings accompaniment voice + Bass + Guitar + Guide fallback
    this.accompFilter = new Tone.Filter(1950, "lowpass").connect(
      this.accompanimentGain,
    );
    this.bassFilter = new Tone.Filter(680, "lowpass").connect(
      this.accompanimentGain,
    );
    this.guitarFilter = new Tone.Filter({
      frequency: 2450,
      type: "lowpass",
      Q: 1.2,
    }).connect(this.accompanimentGain);
    this.createPlaybackSynths();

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

    // Build crisp noise buffer (for snare, hi-hat, brush) + longer crash cymbal noise buffer
    const shortLen = Math.floor(rawCtx.sampleRate * 0.22);
    const shortBuf = rawCtx.createBuffer(1, shortLen, rawCtx.sampleRate);
    const shortData = shortBuf.getChannelData(0);
    for (let i = 0; i < shortLen; i++) {
      shortData[i] = Math.random() * 2 - 1;
    }
    this.noiseBuffer = shortBuf;

    const crashLen = Math.floor(rawCtx.sampleRate * 1.15);
    const crashBuf = rawCtx.createBuffer(1, crashLen, rawCtx.sampleRate);
    const crashData = crashBuf.getChannelData(0);
    for (let i = 0; i < crashLen; i++) {
      crashData[i] = (Math.random() * 2 - 1) * Math.exp(-i / (crashLen * 0.34));
    }
    this.crashNoiseBuffer = crashBuf;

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

  private createPlaybackSynths(): void {
    if (this.accompFilter) {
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
    }

    if (this.bassFilter) {
      this.bassSynth = new Tone.PolySynth(Tone.Synth, {
        oscillator: { type: "fatsawtooth", count: 2, spread: 8 },
        envelope: {
          attack: 0.012,
          decay: 0.24,
          sustain: 0.42,
          release: 0.35,
        },
        volume: -10,
      }).connect(this.bassFilter);
      this.bassSynth.maxPolyphony = 6;
    }

    if (this.guitarFilter) {
      this.guitarSynth = new Tone.PolySynth(Tone.Synth, {
        oscillator: { type: "sawtooth" },
        envelope: {
          attack: 0.004,
          decay: 0.34,
          sustain: 0.14,
          release: 0.42,
        },
        volume: -13,
      }).connect(this.guitarFilter);
      this.guitarSynth.maxPolyphony = 24;
    }

    if (this.guidePianoGain) {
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
    }
  }

  private rebuildPlaybackSynths(): void {
    if (!this.initialized) return;
    try {
      this.chordSynth?.dispose();
    } catch {
      /* ignore */
    }
    try {
      this.bassSynth?.dispose();
    } catch {
      /* ignore */
    }
    try {
      this.guitarSynth?.dispose();
    } catch {
      /* ignore */
    }
    try {
      this.guideFallbackSynth?.dispose();
    } catch {
      /* ignore */
    }
    this.chordSynth = null;
    this.bassSynth = null;
    this.guitarSynth = null;
    this.guideFallbackSynth = null;
    this.createPlaybackSynths();
  }

  private silenceOutputBuses(): void {
    if (!this.initialized) return;
    try {
      const rawCtx = this.getRawContext();
      const now = rawCtx.currentTime;
      const muteBus = (node: Tone.Gain | null) => {
        if (!node) return;
        try {
          node.gain.cancelScheduledValues(now);
          node.gain.setValueAtTime(0, now);
        } catch {
          node.gain.value = 0;
        }
      };
      muteBus(this.accompanimentGain);
      muteBus(this.guidePianoGain);
      muteBus(this.metronomeGain);
      muteBus(this.countOffGain);
    } catch {
      /* ignore audio context errors */
    }
  }

  private applyMixerGains(forceActiveBuses = false): void {
    if (!this.initialized) return;
    const rawCtx = this.getRawContext();
    const now = rawCtx.currentTime;
    const setGain = (node: Tone.Gain | null, pct: number) => {
      if (!node) return;
      const g = clampVol(pct) / 100;
      try {
        node.gain.cancelScheduledValues(now);
        node.gain.setTargetAtTime(g, now, 0.015);
      } catch {
        node.gain.value = g;
      }
    };
    setGain(this.masterGain, this.mixer.masterVolume);
    const instrumentMuted = useAudioSettingsStore.getState().instrument.muted;
    setGain(this.userPianoGain, instrumentMuted ? 0 : 95);

    const busesActive =
      forceActiveBuses ||
      this.status === "playing" ||
      this.status === "counting_in";
    if (!busesActive) {
      this.silenceOutputBuses();
      return;
    }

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
      this.smoothAudioTime = ctx.currentTime;
      this.lastSmoothPerfMs = performance.now();
      this.scheduledEndBeat = Math.max(this.scheduledEndBeat, beat);
    }
    this.bpm = clamped;
  }

  /**
   * Returns exact quarter-note beat position phase-locked to AudioContext.currentTime
   * via a microsecond-smooth performance.now() PLL so 60/120fps playheads glide with
   * ZERO audio-quantum staircase stutter while maintaining zero cumulative drift.
   */
  getCurrentQuarterBeat(): number {
    if (!this.initialized) return this.pausedBeatOffset;
    if (this.status === "counting_in") {
      return this.startBeatOffset;
    }
    if (this.status === "playing") {
      const ctx = this.getRawContext();
      const rawAudioTime = ctx.currentTime;
      const nowPerf = performance.now();

      if (this.smoothAudioTime === null || this.lastSmoothPerfMs <= 0) {
        this.smoothAudioTime = rawAudioTime;
        this.lastSmoothPerfMs = nowPerf;
      } else {
        const dtSec = Math.max(0, Math.min(0.1, (nowPerf - this.lastSmoothPerfMs) / 1000));
        this.lastSmoothPerfMs = nowPerf;
        const predicted = this.smoothAudioTime + dtSec;
        const drift = rawAudioTime - predicted;
        if (Math.abs(drift) > 0.08) {
          this.smoothAudioTime = rawAudioTime;
        } else {
          this.smoothAudioTime = predicted + drift * 0.14;
        }
      }

      const elapsedSec = Math.max(0, this.smoothAudioTime - this.startAudioTime);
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
    const token = ++this.sessionToken;

    const ctx = await this.ensureInitialized();
    // Guard against Pause / Stop / Unmount triggered while AudioContext was resuming
    if (token !== this.sessionToken) return;

    this.managingAudio = true;
    this.timeline = opts.timeline;
    this.hasLeftNotes = opts.timeline.notes.some((n) => n.hand === "left");
    this.bpm = Math.max(30, Math.min(240, Math.round(opts.bpm || opts.timeline.bpm || 100)));
    this.backingStyle = opts.backingStyle ?? "classical";
    if (opts.handMode) {
      this.mixer = { ...this.mixer, handMode: opts.handMode };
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
    this.smoothAudioTime = null;
    this.lastSmoothPerfMs = 0;
    this.applyMixerGains(true);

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
          if (token !== this.sessionToken || this.status !== "counting_in") return;
          this.onCountInTickCb?.(remaining);
        }, delayMs);
        this.uiTimers.push(t);
      }

      const startDelayMs = Math.max(0, (this.startAudioTime - ctx.currentTime) * 1000);
      const startTimer = setTimeout(() => {
        if (token !== this.sessionToken || this.status !== "counting_in") return;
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

  /**
   * Resumes a paused session from the exact quarter-note beat without restarting count-in
   * or resetting progress. Returns false if no resumable paused session exists.
   */
  async resume(opts?: {
    bpm?: number;
    backingStyle?: BackingStyle;
    handMode?: HandMode;
    fromBeat?: number;
    endBeat?: number;
    onEnd?: () => void;
  }): Promise<boolean> {
    if (!this.timeline || this.status !== "paused") {
      return false;
    }

    const token = ++this.sessionToken;
    const ctx = await this.ensureInitialized();
    if (token !== this.sessionToken || !this.timeline) {
      return false;
    }

    if (opts?.bpm !== undefined) {
      this.bpm = Math.max(30, Math.min(240, Math.round(opts.bpm)));
    }
    if (opts?.backingStyle !== undefined) {
      this.backingStyle = opts.backingStyle;
    }
    if (opts?.handMode !== undefined) {
      this.mixer = { ...this.mixer, handMode: opts.handMode };
    }
    if (opts?.endBeat !== undefined) {
      this.endBeat = Math.max(0.5, opts.endBeat);
    }
    if (opts?.onEnd !== undefined) {
      this.onEndCb = opts.onEnd;
    }

    const resumeBeat = Math.max(
      0,
      Math.min(this.endBeat - 0.04, opts?.fromBeat ?? this.pausedBeatOffset),
    );
    this.startBeatOffset = resumeBeat;
    this.pausedBeatOffset = resumeBeat;
    this.scheduledEndBeat = resumeBeat;
    this.startAudioTime = ctx.currentTime + 0.04;
    this.smoothAudioTime = null;
    this.lastSmoothPerfMs = 0;
    this.endFired = false;
    this.managingAudio = true;
    this.status = "playing";
    this.applyMixerGains(true);

    this.tickScheduler();
    this.schedulerTimer = setInterval(this.tickScheduler, SCHEDULER_TICK_MS);
    return true;
  }

  pause(): void {
    this.sessionToken += 1;
    if (this.status === "counting_in") {
      // Pausing mid count-in cleanly cancels to stopped so next Play starts fresh
      this.stopInternal(false);
      return;
    }
    if (this.status === "playing") {
      this.pausedBeatOffset = this.getCurrentQuarterBeat();
      this.status = "paused";
    }
    this.smoothAudioTime = null;
    this.lastSmoothPerfMs = 0;
    this.managingAudio = false;
    this.clearTimersAndVoices();
    this.onCountInTickCb?.(null);
  }

  stop(): void {
    this.stopInternal(true);
  }

  private stopInternal(resetOffset: boolean): void {
    this.sessionToken += 1;
    this.status = "stopped";
    this.smoothAudioTime = null;
    this.lastSmoothPerfMs = 0;
    this.managingAudio = false;
    this.clearTimersAndVoices();
    this.onCountInTickCb?.(null);
    if (resetOffset) {
      this.pausedBeatOffset = 0;
      this.startBeatOffset = 0;
      this.timeline = null;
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

    // Immediately mute all playback output buses so zero future-scheduled notes can sound
    this.silenceOutputBuses();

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
      const now = Tone.now();
      this.guideSampler?.releaseAll(now);
    } catch {
      /* ignore sampler release errors */
    }

    // Dispose & recreate lightweight playback synths so previously scheduled future
    // WebAudio attacks (e.g. half-beat guitar strums or bass hits) are permanently purged
    this.rebuildPlaybackSynths();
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

  private trackNode(node: AudioNode): void {
    this.activeClickNodes.push(node);
    if (this.activeClickNodes.length > 96) {
      this.activeClickNodes.splice(0, this.activeClickNodes.length - 96);
    }
  }

  private scheduleKickDrum(time: number, intensity = 0.55): void {
    if (!this.accompanimentGain) return;
    try {
      const ctx = this.getRawContext();
      const t = Math.max(ctx.currentTime + 0.005, time);

      // Punchy low body sweep (148 Hz -> 46 Hz)
      const osc = ctx.createOscillator();
      const g = ctx.createGain();
      osc.type = "sine";
      osc.frequency.setValueAtTime(148, t);
      osc.frequency.exponentialRampToValueAtTime(46, t + 0.075);

      g.gain.setValueAtTime(0.0001, t);
      g.gain.linearRampToValueAtTime(intensity, t + 0.004);
      g.gain.exponentialRampToValueAtTime(0.0001, t + 0.21);

      osc.connect(g);
      Tone.connect(g, this.accompanimentGain);
      osc.start(t);
      osc.stop(t + 0.23);
      this.trackNode(osc);

      // Subtle beater click for laptop speaker clarity
      const clickOsc = ctx.createOscillator();
      const clickGain = ctx.createGain();
      clickOsc.type = "triangle";
      clickOsc.frequency.setValueAtTime(2100, t);
      clickOsc.frequency.exponentialRampToValueAtTime(420, t + 0.012);
      clickGain.gain.setValueAtTime(intensity * 0.18, t);
      clickGain.gain.exponentialRampToValueAtTime(0.0001, t + 0.016);
      clickOsc.connect(clickGain);
      Tone.connect(clickGain, this.accompanimentGain);
      clickOsc.start(t);
      clickOsc.stop(t + 0.02);
      this.trackNode(clickOsc);
    } catch {
      /* ignore transient drum errors */
    }
  }

  private scheduleSnareDrum(time: number, intensity = 0.32, isRim = false): void {
    if (!this.accompanimentGain || !this.noiseBuffer) return;
    try {
      const ctx = this.getRawContext();
      const t = Math.max(ctx.currentTime + 0.005, time);

      if (isRim) {
        // Warm acoustic side-stick / rim click for gentle ballads & waltzes
        const rim = ctx.createOscillator();
        const g = ctx.createGain();
        rim.type = "triangle";
        rim.frequency.setValueAtTime(1020, t);
        rim.frequency.exponentialRampToValueAtTime(520, t + 0.025);
        g.gain.setValueAtTime(intensity * 0.52, t);
        g.gain.exponentialRampToValueAtTime(0.0001, t + 0.042);
        rim.connect(g);
        Tone.connect(g, this.accompanimentGain);
        rim.start(t);
        rim.stop(t + 0.05);
        this.trackNode(rim);
        return;
      }

      // Snare wire noise burst
      const src = ctx.createBufferSource();
      src.buffer = this.noiseBuffer;
      const hp = ctx.createBiquadFilter();
      hp.type = "bandpass";
      hp.frequency.value = 2150;
      hp.Q.value = 0.85;
      const ng = ctx.createGain();
      ng.gain.setValueAtTime(intensity * 0.78, t);
      ng.gain.exponentialRampToValueAtTime(0.0001, t + 0.145);
      src.connect(hp);
      hp.connect(ng);
      Tone.connect(ng, this.accompanimentGain);
      src.start(t);
      src.stop(t + 0.16);
      this.trackNode(src);

      // Drum shell punch (195 Hz -> 125 Hz)
      const body = ctx.createOscillator();
      const bg = ctx.createGain();
      body.type = "triangle";
      body.frequency.setValueAtTime(195, t);
      body.frequency.exponentialRampToValueAtTime(125, t + 0.055);
      bg.gain.setValueAtTime(intensity * 0.55, t);
      bg.gain.exponentialRampToValueAtTime(0.0001, t + 0.095);
      body.connect(bg);
      Tone.connect(bg, this.accompanimentGain);
      body.start(t);
      body.stop(t + 0.11);
      this.trackNode(body);
    } catch {
      /* ignore transient drum errors */
    }
  }

  private scheduleHiHat(time: number, isOpen = false, intensity = 0.14): void {
    if (!this.accompanimentGain || !this.noiseBuffer) return;
    try {
      const ctx = this.getRawContext();
      const t = Math.max(ctx.currentTime + 0.005, time);
      const src = ctx.createBufferSource();
      src.buffer = this.noiseBuffer;

      const hp = ctx.createBiquadFilter();
      hp.type = "highpass";
      hp.frequency.value = isOpen ? 6200 : 7600;

      const g = ctx.createGain();
      const dur = isOpen ? 0.17 : 0.036;
      g.gain.setValueAtTime(Math.max(0.0001, intensity), t);
      g.gain.exponentialRampToValueAtTime(0.0001, t + dur);

      src.connect(hp);
      hp.connect(g);
      Tone.connect(g, this.accompanimentGain);
      src.start(t);
      src.stop(t + dur + 0.015);
      this.trackNode(src);
    } catch {
      /* ignore */
    }
  }

  private scheduleCrashCymbal(time: number, intensity = 0.14): void {
    if (!this.accompanimentGain || !this.crashNoiseBuffer) return;
    try {
      const ctx = this.getRawContext();
      const t = Math.max(ctx.currentTime + 0.005, time);
      const src = ctx.createBufferSource();
      src.buffer = this.crashNoiseBuffer;

      const hp = ctx.createBiquadFilter();
      hp.type = "highpass";
      hp.frequency.value = 4400;

      const g = ctx.createGain();
      g.gain.setValueAtTime(0.0001, t);
      g.gain.linearRampToValueAtTime(intensity, t + 0.012);
      g.gain.exponentialRampToValueAtTime(0.0001, t + 0.95);

      src.connect(hp);
      hp.connect(g);
      Tone.connect(g, this.accompanimentGain);
      src.start(t);
      src.stop(t + 1.0);
      this.trackNode(src);
    } catch {
      /* ignore */
    }
  }

  private scheduleGuitarStrum(
    chordRootMidi: number,
    chordMidis: number[],
    when: number,
    durSec: number,
    direction: "down" | "up" = "down",
    velocity = 0.42,
  ): void {
    if (!this.guitarSynth || chordMidis.length === 0) return;
    try {
      // Build realistic 4-5 string acoustic guitar voicing (E3..G5)
      const rootInGuitar = chordRootMidi < 48 ? chordRootMidi + 12 : chordRootMidi;
      const voicingSet = new Set<number>([rootInGuitar]);
      for (const m of chordMidis) {
        let gNote = m;
        while (gNote < 52) gNote += 12;
        while (gNote > 74) gNote -= 12;
        voicingSet.add(gNote);
      }
      // Add upper octave shimmer string for fullness
      const top = Math.max(...voicingSet);
      if (top + 5 <= 76 && voicingSet.size < 4) voicingSet.add(top + 5);
      const strings = [...voicingSet].sort((a, b) => a - b);
      const ordered = direction === "down" ? strings : [...strings].reverse();

      const strumStepSec = direction === "down" ? 0.015 : 0.011;
      const safeBase = this.safeToneTime(when);

      ordered.forEach((midi, idx) => {
        const noteTime = safeBase + idx * strumStepSec;
        const stringVel = Math.max(
          0.12,
          velocity * (direction === "down" ? 1 - idx * 0.08 : 0.85 - idx * 0.06),
        );
        this.guitarSynth?.triggerAttackRelease(
          midiToNoteName(midi),
          Math.max(0.14, Math.min(1.6, durSec)),
          noteTime,
          stringVel,
        );
      });
    } catch {
      /* ignore transient strum errors */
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
      g.gain.exponentialRampToValueAtTime(0.0001, t + 0.055);

      src.connect(filter);
      filter.connect(g);
      Tone.connect(g, this.accompanimentGain);
      src.start(t);
      src.stop(t + 0.065);
      this.trackNode(src);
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
      const octName = midiToNoteName(measure.chordRootMidi + 12);
      const chordNames = measure.chordNotesMidi.map((m) => midiToNoteName(m));
      const upperVoicing = chordNames.slice(0, 3);
      const beatSec = qPerWrittenBeat * secPerQuarter;
      const halfBeat = beatSec * 0.5;
      const totalMeasures = this.timeline?.totalMeasures ?? 8;
      const isFinalBar = measure.measureIndex >= totalMeasures - 1;
      const isPhraseDownbeat = measure.measureIndex % 4 === 0 || isFinalBar;

      // FULL BAND / ACOUSTIC BAND (Piano Marvel-style Guitar + Drum Kit + Electric Bass + Warm Rhodes Pad!)
      if (this.backingStyle === "full_band" || this.backingStyle === "acoustic_band") {
        const isAcoustic = this.backingStyle === "acoustic_band";
        const isGentle = isAcoustic || this.bpm < 72;

        // 3/4 Waltz Band (Acoustic Guitar + Soft Kick/Rim Drums + Upright Bass + Strings/Pad)
        if (beatsPerMeasure === 3 && measure.beatType === 4) {
          if (beatInMeasure === 0) {
            this.scheduleKickDrum(when, isAcoustic ? 0.36 : 0.48);
            if (isPhraseDownbeat) this.scheduleCrashCymbal(when, 0.1);
            this.bassSynth.triggerAttackRelease(rootName, beatSec * 1.4, safeWhen, 0.68);
            this.scheduleGuitarStrum(
              measure.chordRootMidi,
              measure.chordNotesMidi,
              when,
              beatSec * 1.4,
              "down",
              0.44,
            );
            if (chordNames.length > 0) {
              this.chordSynth.triggerAttackRelease(chordNames, beatSec * 2.7, safeWhen, 0.22);
            }
          } else {
            this.scheduleSnareDrum(when, beatInMeasure === 1 ? 0.2 : 0.16, true);
            this.scheduleHiHat(when, false, 0.1);
            this.scheduleGuitarStrum(
              measure.chordRootMidi,
              measure.chordNotesMidi,
              when,
              beatSec * 0.75,
              beatInMeasure === 1 ? "up" : "down",
              beatInMeasure === 1 ? 0.3 : 0.24,
            );
            if (beatInMeasure === 2 && !isFinalBar) {
              this.bassSynth.triggerAttackRelease(fifthName, beatSec * 0.75, safeWhen, 0.42);
            }
          }
          return;
        }

        // 6/8 Ballad Band (Warm Kick/Rim + Rolling Guitar Arpeggio + Bass + Lush Pad)
        if (beatsPerMeasure === 6 && measure.beatType === 8) {
          if (beatInMeasure === 0) {
            this.scheduleKickDrum(when, 0.48);
            if (isPhraseDownbeat) this.scheduleCrashCymbal(when, 0.11);
            this.bassSynth.triggerAttackRelease(rootName, beatSec * 2.6, safeWhen, 0.68);
            this.scheduleGuitarStrum(
              measure.chordRootMidi,
              measure.chordNotesMidi,
              when,
              beatSec * 2.4,
              "down",
              0.42,
            );
            if (chordNames.length > 0) {
              this.chordSynth.triggerAttackRelease(chordNames, beatSec * 5.2, safeWhen, 0.22);
            }
          } else if (beatInMeasure === 3) {
            this.scheduleSnareDrum(when, 0.26, isGentle);
            this.scheduleHiHat(when, false, 0.11);
            this.bassSynth.triggerAttackRelease(fifthName, beatSec * 2.2, safeWhen, 0.52);
            this.scheduleGuitarStrum(
              measure.chordRootMidi,
              measure.chordNotesMidi,
              when,
              beatSec * 2.0,
              "up",
              0.32,
            );
          } else {
            this.scheduleHiHat(when, false, 0.08);
            const arpegIdx = beatInMeasure % Math.max(1, measure.chordNotesMidi.length);
            const gNote = measure.chordNotesMidi[arpegIdx];
            if (gNote && this.guitarSynth) {
              this.guitarSynth.triggerAttackRelease(
                midiToNoteName(gNote < 52 ? gNote + 12 : gNote),
                beatSec * 1.1,
                safeWhen,
                0.24,
              );
            }
          }
          return;
        }

        // 4/4 or 2/4 Full Studio Pop/Rock Band (Kick, Snare, 8th Hi-Hat, Crash, Strummed Guitar, Groove Bass, Rhodes Pad)
        if (isFinalBar && beatInMeasure === 0) {
          // Celebratory final-bar tonic ring-out with crash cymbal!
          this.scheduleKickDrum(when, 0.56);
          this.scheduleCrashCymbal(when, 0.16);
          const barSec = Math.max(0.8, measure.durationBeats * secPerQuarter * 0.92);
          this.bassSynth.triggerAttackRelease(rootName, barSec, safeWhen, 0.72);
          this.scheduleGuitarStrum(
            measure.chordRootMidi,
            measure.chordNotesMidi,
            when,
            barSec,
            "down",
            0.48,
          );
          if (chordNames.length > 0) {
            this.chordSynth.triggerAttackRelease(chordNames, barSec, safeWhen, 0.26);
          }
          return;
        }
        if (isFinalBar && beatInMeasure > 0) {
          return;
        }

        if (beatInMeasure === 0) {
          // Beat 1: Kick + Hi-Hat (+ Crash on phrase start) + Bass Root + Guitar Down-Strum + Warm Rhodes Pad
          this.scheduleKickDrum(when, isAcoustic ? 0.42 : 0.54);
          this.scheduleHiHat(when, false, 0.13);
          this.scheduleHiHat(when + halfBeat, false, 0.075);
          if (isPhraseDownbeat) {
            this.scheduleCrashCymbal(when, isAcoustic ? 0.09 : 0.13);
          }
          this.bassSynth.triggerAttackRelease(rootName, beatSec * 1.4, safeWhen, 0.72);
          this.scheduleGuitarStrum(
            measure.chordRootMidi,
            measure.chordNotesMidi,
            when,
            beatSec * 1.35,
            "down",
            0.44,
          );
          if (chordNames.length > 0) {
            this.chordSynth.triggerAttackRelease(
              chordNames,
              Math.max(0.4, measure.durationBeats * secPerQuarter * 0.88),
              safeWhen,
              0.2,
            );
          }
        } else if (beatInMeasure === 1) {
          // Beat 2: Crisp Snare + Hi-Hat + Guitar Down + Up-strum on "&" of 2!
          this.scheduleSnareDrum(when, isAcoustic ? 0.22 : 0.3, isGentle);
          this.scheduleHiHat(when, false, 0.11);
          this.scheduleHiHat(when + halfBeat, false, 0.08);
          this.scheduleGuitarStrum(
            measure.chordRootMidi,
            measure.chordNotesMidi,
            when,
            beatSec * 0.55,
            "down",
            0.26,
          );
          this.scheduleGuitarStrum(
            measure.chordRootMidi,
            measure.chordNotesMidi,
            when + halfBeat,
            beatSec * 0.75,
            "up",
            0.32,
          );
          if (!isAcoustic) {
            this.bassSynth.triggerAttackRelease(
              octName,
              beatSec * 0.45,
              this.safeToneTime(when + halfBeat),
              0.38,
            );
          }
        } else if (beatInMeasure === 2) {
          // Beat 3: Kick + Syncopated Kick pickup on "&" of 3 + Bass Fifth + Guitar Up-strum on "&" of 3
          this.scheduleKickDrum(when, isAcoustic ? 0.36 : 0.48);
          this.scheduleHiHat(when, false, 0.12);
          this.scheduleHiHat(when + halfBeat, false, 0.085);
          if (!isAcoustic) {
            this.scheduleKickDrum(when + halfBeat, 0.32);
          }
          this.bassSynth.triggerAttackRelease(fifthName, beatSec * 1.2, safeWhen, 0.6);
          this.scheduleGuitarStrum(
            measure.chordRootMidi,
            measure.chordNotesMidi,
            when + halfBeat,
            beatSec * 0.8,
            "up",
            0.34,
          );
        } else {
          // Beat 4: Snare + Guitar Down-Up + Subtle Fill on phrase turnaround (every 4th bar or bar before finale)
          const isTurnaround =
            measure.measureIndex % 4 === 3 ||
            measure.measureIndex === totalMeasures - 2;
          this.scheduleSnareDrum(when, isAcoustic ? 0.22 : 0.32, isGentle);
          this.scheduleHiHat(when, false, 0.11);
          this.scheduleHiHat(when + halfBeat, isTurnaround && !isAcoustic, 0.11);
          if (isTurnaround && !isAcoustic) {
            this.scheduleSnareDrum(when + halfBeat, 0.2, false);
          }
          this.scheduleGuitarStrum(
            measure.chordRootMidi,
            measure.chordNotesMidi,
            when,
            beatSec * 0.55,
            "down",
            0.3,
          );
          this.scheduleGuitarStrum(
            measure.chordRootMidi,
            measure.chordNotesMidi,
            when + halfBeat,
            beatSec * 0.5,
            "up",
            0.25,
          );
          this.bassSynth.triggerAttackRelease(
            rootName,
            beatSec * 0.45,
            this.safeToneTime(when + halfBeat),
            0.46,
          );
        }
        return;
      }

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
        // Upgraded Jazz Trio: Swung Ride/Hi-Hat + Walking Bass + Mellow Guitar/Rhodes Comping
        const swingOffset = beatSec * 0.66;
        if (beatInMeasure === 0) {
          this.scheduleKickDrum(when, 0.28);
          this.scheduleHiHat(when, false, 0.09);
          this.bassSynth.triggerAttackRelease(rootName, beatSec * 0.9, safeWhen, 0.7);
          this.scheduleGuitarStrum(
            measure.chordRootMidi,
            measure.chordNotesMidi,
            when,
            beatSec * 1.1,
            "down",
            0.28,
          );
          if (chordNames.length > 0) {
            this.chordSynth.triggerAttackRelease(chordNames, beatSec * 1.4, safeWhen, 0.3);
          }
        } else if (beatInMeasure === 1) {
          this.scheduleHiHat(when, false, 0.13);
          this.scheduleHiHat(when + swingOffset, false, 0.08);
          this.bassSynth.triggerAttackRelease(
            midiToNoteName(measure.chordRootMidi + 4),
            beatSec * 0.85,
            safeWhen,
            0.5,
          );
          this.scheduleBrushPulse(when, 0.065);
        } else if (beatInMeasure === 2) {
          this.scheduleHiHat(when, false, 0.09);
          this.bassSynth.triggerAttackRelease(fifthName, beatSec * 0.9, safeWhen, 0.6);
          this.scheduleGuitarStrum(
            measure.chordRootMidi,
            measure.chordNotesMidi,
            when + swingOffset,
            beatSec * 0.65,
            "up",
            0.24,
          );
          if (chordNames.length > 0) {
            this.chordSynth.triggerAttackRelease(chordNames, beatSec * 1.2, safeWhen, 0.26);
          }
        } else {
          this.scheduleHiHat(when, false, 0.13);
          this.scheduleHiHat(when + swingOffset, false, 0.08);
          this.bassSynth.triggerAttackRelease(
            midiToNoteName(measure.chordRootMidi + 2),
            beatSec * 0.8,
            safeWhen,
            0.48,
          );
          this.scheduleBrushPulse(when, 0.06);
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
      this.guitarSynth?.dispose();
      this.accompFilter?.dispose();
      this.bassFilter?.dispose();
      this.guitarFilter?.dispose();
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
