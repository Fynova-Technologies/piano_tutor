"use client";

export interface TeacherSpeakOptions {
  rate?: number;
  pitch?: number;
  volume?: number;
  onStart?: () => void;
  onEnd?: () => void;
}

const PREFERRED_VOICE_PATTERNS = [
  /samantha/i,
  /karen/i,
  /ava/i,
  /allison/i,
  /google us english/i,
  /microsoft aria/i,
  /microsoft jenny/i,
  /daniel/i,
  /serena/i,
  /natural/i,
];

class TeacherVoiceTts {
  private muted = false;
  private cachedVoice: SpeechSynthesisVoice | null = null;
  private listeners = new Set<(speaking: boolean) => void>();
  private speaking = false;

  isSupported(): boolean {
    return typeof window !== "undefined" && "speechSynthesis" in window;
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

  private pickBestVoice(): SpeechSynthesisVoice | null {
    if (!this.isSupported()) return null;
    const voices = window.speechSynthesis.getVoices();
    if (!voices || voices.length === 0) return this.cachedVoice;

    const enVoices = voices.filter((v) =>
      v.lang.toLowerCase().startsWith("en"),
    );
    const pool = enVoices.length > 0 ? enVoices : voices;

    for (const pattern of PREFERRED_VOICE_PATTERNS) {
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

  speak(text: string, options: TeacherSpeakOptions = {}): void {
    if (!this.isSupported() || this.muted) return;
    const clean = text.replace(/\s+/g, " ").trim();
    if (!clean) return;

    try {
      window.speechSynthesis.cancel();
      const utterance = new SpeechSynthesisUtterance(clean);
      const voice = this.pickBestVoice();
      if (voice) utterance.voice = voice;
      utterance.lang = voice?.lang || "en-US";
      utterance.rate = options.rate ?? 0.96;
      utterance.pitch = options.pitch ?? 1.02;
      utterance.volume = options.volume ?? 0.92;

      utterance.onstart = () => {
        this.emitSpeaking(true);
        options.onStart?.();
      };
      utterance.onend = () => {
        this.emitSpeaking(false);
        options.onEnd?.();
      };
      utterance.onerror = () => {
        this.emitSpeaking(false);
        options.onEnd?.();
      };

      window.speechSynthesis.speak(utterance);
    } catch {
      this.emitSpeaking(false);
    }
  }

  stop(): void {
    if (!this.isSupported()) return;
    try {
      window.speechSynthesis.cancel();
    } catch {
      /* ignore */
    }
    this.emitSpeaking(false);
  }
}

export const teacherVoiceTts = new TeacherVoiceTts();
