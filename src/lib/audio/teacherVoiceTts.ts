"use client";

export interface TeacherSpeakOptions {
  rate?: number;
  pitch?: number;
  volume?: number;
  voice?: string;
  onStart?: () => void;
  onEnd?: () => void;
}

const DEFAULT_NEURAL_VOICE = "en-US-AvaNeural";

const PREFERRED_BROWSER_VOICE_PATTERNS = [
  /ava.*natural/i,
  /aria.*natural/i,
  /jenny.*natural/i,
  /samantha/i,
  /karen/i,
  /ava/i,
  /google us english/i,
  /microsoft aria/i,
  /microsoft jenny/i,
  /serena/i,
  /natural/i,
];

/**
 * Hybrid Studio Human Voice Engine for Professor Maya.
 *
 * Primary: Real human neural speech (en-US-AvaNeural MP3) synthesized via `/api/teacher-tts`
 * with client-side Blob caching and prefetching so transitions are zero-latency and consistent
 * across all browsers & operating systems.
 *
 * Fallback: Graceful browser Web Speech synthesis if offline or unreachable.
 */
class TeacherVoiceTts {
  private muted = false;
  private cachedVoice: SpeechSynthesisVoice | null = null;
  private listeners = new Set<(speaking: boolean) => void>();
  private speaking = false;

  private audioCache = new Map<string, string>();
  private inflightFetches = new Map<string, Promise<string | null>>();
  private activeAudio: HTMLAudioElement | null = null;
  private activeSessionId = 0;

  isSupported(): boolean {
    return typeof window !== "undefined";
  }

  isMuted(): boolean {
    return this.muted;
  }

  setMuted(next: boolean): void {
    this.muted = next;
    if (next) {
      this.stop();
    }
  }

  isSpeaking(): boolean {
    return this.speaking;
  }

  subscribeSpeaking(cb: (speaking: boolean) => void): () => void {
    this.listeners.add(cb);
    cb(this.speaking);
    return () => {
      this.listeners.delete(cb);
    };
  }

  private emitSpeaking(val: boolean): void {
    if (this.speaking === val) return;
    this.speaking = val;
    this.listeners.forEach((fn) => fn(val));
  }

  private cacheKey(text: string, voice: string, rate: number): string {
    return `${voice}|${rate.toFixed(2)}|${text}`;
  }

  private async fetchNeuralAudioUrl(
    text: string,
    voice = DEFAULT_NEURAL_VOICE,
    rate = 0.96,
  ): Promise<string | null> {
    if (typeof window === "undefined") return null;
    const clean = text.replace(/\s+/g, " ").trim();
    if (!clean) return null;

    const key = this.cacheKey(clean, voice, rate);
    const cached = this.audioCache.get(key);
    if (cached) return cached;

    const inflight = this.inflightFetches.get(key);
    if (inflight) return inflight;

    const promise = (async () => {
      try {
        const controller = new AbortController();
        const timer = setTimeout(() => controller.abort(), 7000);
        const res = await fetch("/api/teacher-tts", {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({ text: clean, voice, rate }),
          signal: controller.signal,
        });
        clearTimeout(timer);

        if (!res.ok) return null;
        const blob = await res.blob();
        if (blob.size < 256) return null;

        const url = URL.createObjectURL(blob);
        if (this.audioCache.size > 40) {
          const oldest = this.audioCache.entries().next().value;
          if (oldest) {
            URL.revokeObjectURL(oldest[1]);
            this.audioCache.delete(oldest[0]);
          }
        }
        this.audioCache.set(key, url);
        return url;
      } catch {
        return null;
      } finally {
        this.inflightFetches.delete(key);
      }
    })();

    this.inflightFetches.set(key, promise);
    return promise;
  }

  /** Pre-warm natural human neural MP3 audio so chapter changes speak instantly with 0 lag. */
  prefetch(text: string, rate = 0.96, voice = DEFAULT_NEURAL_VOICE): void {
    const clean = text.replace(/\s+/g, " ").trim();
    if (!clean) return;
    void this.fetchNeuralAudioUrl(clean, voice, rate);
  }

  private pickBestBrowserVoice(): SpeechSynthesisVoice | null {
    if (typeof window === "undefined" || !("speechSynthesis" in window)) {
      return null;
    }
    const voices = window.speechSynthesis.getVoices();
    if (!voices || voices.length === 0) return this.cachedVoice;

    const enVoices = voices.filter((v) =>
      v.lang.toLowerCase().startsWith("en"),
    );
    const pool = enVoices.length > 0 ? enVoices : voices;

    for (const pattern of PREFERRED_BROWSER_VOICE_PATTERNS) {
      const match = pool.find((v) => pattern.test(v.name));
      if (match) {
        this.cachedVoice = match;
        return match;
      }
    }

    const usDefault =
      pool.find((v) => v.lang === "en-US" && v.localService) ??
      pool.find((v) => v.lang === "en-US") ??
      pool[0] ??
      null;
    this.cachedVoice = usDefault;
    return usDefault;
  }

  private speakBrowserFallback(
    clean: string,
    sessionId: number,
    options: TeacherSpeakOptions,
  ): void {
    if (
      typeof window === "undefined" ||
      !("speechSynthesis" in window) ||
      this.muted ||
      sessionId !== this.activeSessionId
    ) {
      options.onEnd?.();
      return;
    }

    try {
      window.speechSynthesis.cancel();
      const utterance = new SpeechSynthesisUtterance(clean);
      const voice = this.pickBestBrowserVoice();
      if (voice) utterance.voice = voice;
      utterance.lang = voice?.lang || "en-US";
      utterance.rate = options.rate ?? 0.95;
      utterance.pitch = options.pitch ?? 1.02;
      utterance.volume = options.volume ?? 0.95;

      utterance.onstart = () => {
        if (sessionId !== this.activeSessionId) return;
        this.emitSpeaking(true);
        options.onStart?.();
      };
      utterance.onend = () => {
        if (sessionId !== this.activeSessionId) return;
        this.emitSpeaking(false);
        options.onEnd?.();
      };
      utterance.onerror = () => {
        if (sessionId !== this.activeSessionId) return;
        this.emitSpeaking(false);
        options.onEnd?.();
      };

      window.speechSynthesis.speak(utterance);
    } catch {
      this.emitSpeaking(false);
      options.onEnd?.();
    }
  }

  speak(text: string, options: TeacherSpeakOptions = {}): void {
    if (!this.isSupported() || this.muted) return;
    const clean = text.replace(/\s+/g, " ").trim();
    if (!clean) return;

    this.stop();
    const sessionId = ++this.activeSessionId;
    const voice = options.voice ?? DEFAULT_NEURAL_VOICE;
    const rate = options.rate ?? 0.96;

    void (async () => {
      const url = await this.fetchNeuralAudioUrl(clean, voice, rate);
      if (this.muted || sessionId !== this.activeSessionId) return;

      if (!url) {
        this.speakBrowserFallback(clean, sessionId, options);
        return;
      }

      try {
        const audio = new Audio(url);
        audio.volume = Math.max(0, Math.min(1, options.volume ?? 0.95));
        this.activeAudio = audio;

        audio.onplay = () => {
          if (sessionId !== this.activeSessionId) return;
          this.emitSpeaking(true);
          options.onStart?.();
        };
        audio.onended = () => {
          if (sessionId !== this.activeSessionId) return;
          if (this.activeAudio === audio) this.activeAudio = null;
          this.emitSpeaking(false);
          options.onEnd?.();
        };
        audio.onerror = () => {
          if (sessionId !== this.activeSessionId) return;
          if (this.activeAudio === audio) this.activeAudio = null;
          this.speakBrowserFallback(clean, sessionId, options);
        };

        await audio.play();
      } catch {
        if (sessionId !== this.activeSessionId) return;
        this.speakBrowserFallback(clean, sessionId, options);
      }
    })();
  }

  stop(): void {
    this.activeSessionId += 1;
    if (this.activeAudio) {
      try {
        this.activeAudio.pause();
        this.activeAudio.currentTime = 0;
        this.activeAudio.onplay = null;
        this.activeAudio.onended = null;
        this.activeAudio.onerror = null;
      } catch {
        /* ignore */
      }
      this.activeAudio = null;
    }
    if (typeof window !== "undefined" && "speechSynthesis" in window) {
      try {
        window.speechSynthesis.cancel();
      } catch {
        /* ignore */
      }
    }
    this.emitSpeaking(false);
  }
}

export const teacherVoiceTts = new TeacherVoiceTts();
