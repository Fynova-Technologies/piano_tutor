import * as Tone from "tone";
import { usePlaybackStore, type PlaybackStatus } from "@/store/playbackStore";
import { useAudioSettingsStore, type AudioCategory } from "@/store/audioSettingsStore";
import { loadInstrumentSettings } from "@/lib/userSettings/instrumentSettings";
import { backgroundMusicService } from "./backgroundMusicService";
import { metronomeService } from "./metronomeService";
import { countdownSoundService } from "./countdownSoundService";
import { syncedAccompanimentEngine } from "./syncedAccompanimentEngine";
import { teacherVoiceTts } from "./teacherVoiceTts";
import OnPlayClick from "@/hooks/onPlayClick";

let initialized = false;
let unsubscribePlayback: (() => void) | null = null;
let unsubscribeAudioSettings: (() => void) | null = null;
let unsubscribeMixer: (() => void) | null = null;
let isSyncingStores = false;

function handlePlaybackChange(
  status: PlaybackStatus,
  tempo: number,
  _countInEnabled: boolean,
  metronomeMode: "internal" | "external",
): void {
  // Never play legacy unsynced background music (jungle-waves.mp3) during lessons.
  backgroundMusicService.stop();

  // When syncedAccompanimentEngine owns the lesson session, it drives metronome,
  // accompaniment, guide piano, and count-off on a single AudioContext clock.
  if (syncedAccompanimentEngine.isManagingAudio()) {
    metronomeService.stop();
    return;
  }

  switch (status) {
    case "counting_in":
      if (metronomeMode === "internal") {
        metronomeService.stop();
      }
      break;
    case "playing":
      countdownSoundService.stop();
      if (metronomeMode === "internal") {
        metronomeService.start(tempo);
      }
      break;
    case "paused":
    case "stopped":
    default:
      metronomeService.stop();
      countdownSoundService.stop();
      break;
  }
}

export function initAudioEngine(): () => void {
  if (initialized) {
    return () => disposeAudioEngine();
  }
  initialized = true;
  unsubscribePlayback?.();
  unsubscribePlayback = null;
  unsubscribeAudioSettings?.();
  unsubscribeAudioSettings = null;
  unsubscribeMixer?.();
  unsubscribeMixer = null;

  const inst = loadInstrumentSettings();
  usePlaybackStore.getState().setCountInEnabled(inst.metronomeCountIn);
  usePlaybackStore.getState().setTempo(inst.metronomeDefaultBpm);

  const audioContextRef = { current: null as AudioContext | null };
  const countInBuffers = {
    current: [null, null, null, null] as (AudioBuffer | null)[],
  };

  void metronomeService.ensureAudioContext().then((ctx) => {
    audioContextRef.current = ctx;
    const playClick = OnPlayClick({
      audioContextRef,
      countInBuffers,
      getMetronomeGain: () =>
        useAudioSettingsStore.getState().getEffectiveVolume("metronome"),
      getCountdownGain: () =>
        useAudioSettingsStore.getState().getEffectiveVolume("countdown"),
      onCountInClick: (time, index) =>
        countdownSoundService.playClickAt(time, index),
    });
    metronomeService.setPlayClick(playClick);
    metronomeService.setAudioContext(ctx);
  });

  // Bridge global audio settings & syncedAccompanimentEngine bidirectionally
  unsubscribeAudioSettings = useAudioSettingsStore.subscribe((state, prev) => {
    if (isSyncingStores) return;
    if (
      state.background === prev.background &&
      state.instrument === prev.instrument &&
      state.metronome === prev.metronome &&
      state.countdown === prev.countdown
    ) {
      return;
    }
    isSyncingStores = true;
    try {
      syncedAccompanimentEngine.updateMixer({
        accompanimentVolume: state.background.muted ? 0 : state.background.volume,
        guidePianoVolume: state.instrument.muted ? 0 : state.instrument.volume,
        metronomeVolume: state.metronome.muted ? 0 : state.metronome.volume,
        countOffVolume: state.countdown.muted ? 0 : state.countdown.volume,
      });
    } finally {
      isSyncingStores = false;
    }
  });

  unsubscribeMixer = syncedAccompanimentEngine.subscribeMixer((next, meta) => {
    if (isSyncingStores) return;
    if (meta && !meta.persist) return;
    isSyncingStores = true;
    try {
      const store = useAudioSettingsStore.getState();
      const syncChannel = (
        category: AudioCategory,
        vol: number,
        preserveMuteAtZero = false,
      ) => {
        const cur = store[category];
        const nextMuted = vol > 0 ? false : preserveMuteAtZero ? cur.muted : false;
        if (cur.volume !== vol || cur.muted !== nextMuted) {
          store.setChannel(category, { volume: vol, muted: nextMuted });
        }
      };
      syncChannel("background", next.accompanimentVolume);
      syncChannel("instrument", next.guidePianoVolume, true);
      syncChannel("metronome", next.metronomeVolume);
      syncChannel("countdown", next.countOffVolume);
    } finally {
      isSyncingStores = false;
    }
  });

  const { status, tempo, countInEnabled, metronomeMode } =
    usePlaybackStore.getState();
  handlePlaybackChange(status, tempo, countInEnabled, metronomeMode);

  unsubscribePlayback = usePlaybackStore.subscribe((state, prev) => {
    if (
      state.status === prev.status &&
      state.tempo === prev.tempo &&
      state.countInEnabled === prev.countInEnabled &&
      state.metronomeMode === prev.metronomeMode
    ) {
      return;
    }
    if (
      state.status === "playing" &&
      state.tempo !== prev.tempo &&
      state.metronomeMode === "internal" &&
      !syncedAccompanimentEngine.isManagingAudio()
    ) {
      metronomeService.updateTempo(state.tempo);
    }
    handlePlaybackChange(
      state.status,
      state.tempo,
      state.countInEnabled,
      state.metronomeMode,
    );
  });

  return () => disposeAudioEngine();
}

/**
 * Hard global kill-switch for every audio engine & scheduled transport in Keynata.
 * Called on route changes, page unload, and teardown so NOTHING can keep running in the background.
 */
export function stopAllGlobalAudio(): void {
  syncedAccompanimentEngine.stop();
  metronomeService.stop();
  backgroundMusicService.stop();
  countdownSoundService.stop();
  teacherVoiceTts.stop();
  try {
    const transport = Tone.getTransport();
    transport.stop();
    transport.cancel();
  } catch {
    /* Tone may not have been initialized yet */
  }
  usePlaybackStore.getState().stop();
}

export function disposeAudioEngine(): void {
  initialized = false;
  unsubscribePlayback?.();
  unsubscribePlayback = null;
  unsubscribeAudioSettings?.();
  unsubscribeAudioSettings = null;
  unsubscribeMixer?.();
  unsubscribeMixer = null;
  stopAllGlobalAudio();
  void backgroundMusicService.dispose();
}

export function notifyPlaybackStarted(opts?: {
  countingIn?: boolean;
  tempo?: number;
}): void {
  const store = usePlaybackStore.getState();
  if (opts?.tempo !== undefined) store.setTempo(opts.tempo);
  store.setStatus(opts?.countingIn ? "counting_in" : "playing");
}

export function notifyPlaybackPaused(): void {
  usePlaybackStore.getState().setStatus("paused");
}

export function notifyPlaybackStopped(): void {
  usePlaybackStore.getState().stop();
}
