import { loadCountInSound } from "@/utils/loadCountInSound";
import { useAudioSettingsStore } from "@/store/audioSettingsStore";
import { metronomeService } from "./metronomeService";

class CountdownSoundService {
  private buffersRef: { current: (AudioBuffer | null)[] } = {
    current: [null, null, null, null],
  };
  private loaded = false;
  private activeTimeouts: ReturnType<typeof setTimeout>[] = [];
  private activeSources: AudioBufferSourceNode[] = [];
  private runToken = 0;

  private async ensureBuffers(): Promise<void> {
    const ctx = await metronomeService.ensureAudioContext();
    if (this.loaded && this.buffersRef.current.every(Boolean)) return;
    await loadCountInSound(ctx, {
      current: this.buffersRef.current,
    } as { current: (AudioBuffer | null)[] });
    this.loaded = this.buffersRef.current.every(Boolean);
  }

  stop(): void {
    this.runToken += 1;
    this.activeTimeouts.forEach(clearTimeout);
    this.activeTimeouts = [];

    this.activeSources.forEach((source) => {
      try {
        source.stop();
      } catch {
        /* already stopped */
      }
      try {
        source.disconnect();
      } catch {
        /* already disconnected */
      }
    });
    this.activeSources = [];
  }

  async playCountIn(bpm: number, stepMs: number, onComplete?: () => void): Promise<void> {
    this.stop();
    const token = this.runToken;
    const enabled = useAudioSettingsStore.getState().getEffectiveVolume("countdown");
    if (enabled <= 0) {
      onComplete?.();
      return;
    }
    await this.ensureBuffers();
    if (token !== this.runToken) return;
    const ctx = await metronomeService.ensureAudioContext();
    if (token !== this.runToken) return;
    const gain = useAudioSettingsStore.getState().getEffectiveVolume("countdown");
    const now = ctx.currentTime;

    for (let i = 0; i < 4; i++) {
      const beatTime = now + (i * stepMs) / 1000;
      const buffer = this.buffersRef.current[i];
      if (!buffer) continue;
      const source = ctx.createBufferSource();
      source.buffer = buffer;
      const gainNode = ctx.createGain();
      gainNode.gain.value = gain;
      source.connect(gainNode);
      gainNode.connect(ctx.destination);
      source.start(beatTime);
      this.activeSources.push(source);
    }

    const totalMs = stepMs * 4;
    const t = setTimeout(() => {
      if (token !== this.runToken) return;
      onComplete?.();
    }, totalMs);
    this.activeTimeouts.push(t);
  }

  playClickAt(time: number, countInIndex: number): void {
    const gain = useAudioSettingsStore.getState().getEffectiveVolume("countdown");
    if (gain <= 0) return;
    const token = this.runToken;
    void this.ensureBuffers().then(async () => {
      if (token !== this.runToken) return;
      const ctx = await metronomeService.ensureAudioContext();
      if (token !== this.runToken) return;
      const buffer = this.buffersRef.current[countInIndex];
      if (!buffer) return;
      const source = ctx.createBufferSource();
      source.buffer = buffer;
      const gainNode = ctx.createGain();
      gainNode.gain.value = gain;
      source.connect(gainNode);
      gainNode.connect(ctx.destination);
      source.start(Math.max(ctx.currentTime + 0.004, time));
      this.activeSources.push(source);
    });
  }
}

export const countdownSoundService = new CountdownSoundService();