"use client";

import React from "react";
import {
  AlertTriangle,
  Cable,
  CheckCircle2,
  Headphones,
  Keyboard,
  Mic,
  Piano,
  RefreshCw,
  VolumeX,
  X,
} from "lucide-react";
import type {
  MicDetectorStatus,
  MicPitchInfo,
  MicSensitivity,
} from "@/lib/audio/micPitchDetector";

export type PianoInputMode = "midi" | "audio" | "virtual";
export type AudioSpeakerMode = "acoustic" | "headphones";
export type InputModalView =
  | "choose"
  | "midi_disconnected"
  | "audio_disconnected"
  | "audio_ready";

export type MidiConnectionStatus =
  | "checking"
  | "connected"
  | "disconnected"
  | "denied"
  | "unsupported";

export const INPUT_MODE_STORAGE_KEY = "keynata_input_mode_v1";

export function readSavedInputMode(): PianoInputMode | null {
  if (typeof window === "undefined") return null;
  try {
    const raw = localStorage.getItem(INPUT_MODE_STORAGE_KEY);
    if (raw === "midi" || raw === "audio" || raw === "virtual") return raw;
    return null;
  } catch {
    return null;
  }
}

export function writeSavedInputMode(mode: PianoInputMode): void {
  if (typeof window === "undefined") return;
  try {
    localStorage.setItem(INPUT_MODE_STORAGE_KEY, mode);
  } catch {
    /* ignore */
  }
}

export interface InputSetupModalProps {
  isOpen: boolean;
  view: InputModalView;
  selectedMode: PianoInputMode | null;
  midiStatus: MidiConnectionStatus;
  midiDeviceName: string | null;
  midiError: string | null;
  reconnectingMidi: boolean;
  micStatus: MicDetectorStatus;
  micError: string | null;
  micLevel: number;
  micPitch: MicPitchInfo | null;
  audioSpeakerMode: AudioSpeakerMode;
  micSensitivity: MicSensitivity;
  onChangeAudioSpeakerMode: (mode: AudioSpeakerMode) => void;
  onChangeMicSensitivity: (level: MicSensitivity) => void;
  onSelectMidi: () => void;
  onSelectAudio: () => void;
  onSelectVirtual: () => void;
  onReconnectMidi: () => void;
  onReconnectMic: () => void;
  onConfirmAudioReady: () => void;
  onContinueWithoutInput?: () => void;
  onClose: () => void;
}

export function InputSetupModal({
  isOpen,
  view,
  selectedMode,
  midiStatus,
  midiDeviceName,
  midiError,
  reconnectingMidi,
  micStatus,
  micError,
  micLevel,
  micPitch,
  audioSpeakerMode,
  micSensitivity,
  onChangeAudioSpeakerMode,
  onChangeMicSensitivity,
  onSelectMidi,
  onSelectAudio,
  onSelectVirtual,
  onReconnectMidi,
  onReconnectMic,
  onConfirmAudioReady,
  onContinueWithoutInput,
  onClose,
}: InputSetupModalProps) {
  if (!isOpen) return null;

  const isMidiConnected = midiStatus === "connected" && Boolean(midiDeviceName);
  const isMicConnected = micStatus === "connected";

  return (
    <div
      className="fixed inset-0 z-[90] flex items-center justify-center p-4"
      style={{
        backgroundColor: "rgba(18, 20, 26, 0.52)",
        backdropFilter: "blur(6px)",
      }}
      role="dialog"
      aria-modal="true"
      aria-label="Piano Input Setup"
      onClick={onClose}
    >
      <div
        className="w-full max-w-[560px] rounded-3xl bg-[#FAF8F4] border border-[#E9E4DA] shadow-[0_24px_60px_rgba(0,0,0,0.22)] overflow-hidden"
        onClick={(e) => e.stopPropagation()}
      >
        {/* Top Header */}
        <div className="flex items-start justify-between gap-4 px-6 pt-6 pb-4 bg-white border-b border-[#EFECE6]">
          <div className="space-y-1">
            {view === "choose" && (
              <>
                <span className="inline-flex items-center gap-1.5 rounded-full bg-[#FBF3E0] text-[#A67A28] px-2.5 py-0.5 text-[11px] font-semibold">
                  <Piano className="w-3 h-3" />
                  Input Setup
                </span>
                <h2 className="text-xl font-bold text-[#151517] leading-snug">
                  How are you playing today?
                </h2>
                <p className="text-xs sm:text-sm text-[#6E6E73]">
                  Choose whether Keynata listens via MIDI keyboard or your real piano microphone.
                </p>
              </>
            )}

            {view === "midi_disconnected" && (
              <>
                <span className="inline-flex items-center gap-1.5 rounded-full bg-[#FEF3C7] text-[#B45309] px-2.5 py-0.5 text-[11px] font-semibold">
                  <AlertTriangle className="w-3 h-3" />
                  MIDI Not Connected
                </span>
                <h2 className="text-xl font-bold text-[#151517] leading-snug">
                  No MIDI Keyboard Detected
                </h2>
                <p className="text-xs sm:text-sm text-[#6E6E73]">
                  You selected MIDI input, but no digital piano is currently connected.
                </p>
              </>
            )}

            {view === "audio_disconnected" && (
              <>
                <span className="inline-flex items-center gap-1.5 rounded-full bg-[#FEF3C7] text-[#B45309] px-2.5 py-0.5 text-[11px] font-semibold">
                  <AlertTriangle className="w-3 h-3" />
                  Microphone Needed
                </span>
                <h2 className="text-xl font-bold text-[#151517] leading-snug">
                  Microphone Not Connected
                </h2>
                <p className="text-xs sm:text-sm text-[#6E6E73]">
                  Enable microphone access so Keynata can hear your real piano.
                </p>
              </>
            )}

            {view === "audio_ready" && (
              <>
                <span className="inline-flex items-center gap-1.5 rounded-full bg-[#ECFDF5] text-[#15803D] px-2.5 py-0.5 text-[11px] font-semibold">
                  <CheckCircle2 className="w-3 h-3" />
                  Microphone Listening
                </span>
                <h2 className="text-xl font-bold text-[#151517] leading-snug">
                  Test Your Real Piano
                </h2>
                <p className="text-xs sm:text-sm text-[#6E6E73]">
                  Play any key on your piano right now to confirm Keynata hears your instrument clearly.
                </p>
              </>
            )}
          </div>

          <button
            type="button"
            onClick={onClose}
            aria-label="Close input setup"
            className="rounded-xl p-2 text-[#6E6E73] hover:text-[#151517] hover:bg-[#F3EFE7] transition-colors shrink-0"
            style={{ backgroundColor: "transparent", border: "none" }}
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        {/* Body */}
        <div className="p-6 space-y-4">
          {view === "choose" && (
            <>
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3.5">
                {/* Option 1: MIDI Keyboard */}
                <button
                  type="button"
                  onClick={onSelectMidi}
                  className={`group text-left rounded-2xl p-4 transition-all flex flex-col justify-between gap-4 border ${
                    selectedMode === "midi"
                      ? "bg-white border-[#D9A741] ring-2 ring-[#D9A741]/25 shadow-sm"
                      : "bg-white border-[#EAE5DC] hover:border-[#D9A741] shadow-[0_2px_8px_rgba(0,0,0,0.03)]"
                  }`}
                  style={{ backgroundColor: "#FFFFFF" }}
                >
                  <div className="space-y-3">
                    <div className="flex items-center justify-between gap-2">
                      <span className="flex h-11 w-11 items-center justify-center rounded-xl bg-[#FBF3E0] text-[#C89426]">
                        <Cable className="w-5 h-5" />
                      </span>
                      <span className="rounded-full bg-[#FBF3E0] text-[#9A6F1E] px-2.5 py-0.5 text-[10px] font-bold uppercase tracking-wide">
                        Most Accurate
                      </span>
                    </div>

                    <div>
                      <h3 className="text-[15px] font-bold text-[#151517]">
                        MIDI Connection
                      </h3>
                      <p className="text-xs text-[#6E6E73] mt-1 leading-relaxed">
                        Connect your digital piano via USB or Bluetooth for exact note &amp; chord tracking.
                      </p>
                    </div>
                  </div>

                  <div className="pt-2 border-t border-[#F3EFE7] flex items-center justify-between gap-2">
                    {isMidiConnected ? (
                      <span className="inline-flex items-center gap-1.5 text-[11px] font-semibold text-[#15803D] truncate">
                        <CheckCircle2 className="w-3.5 h-3.5 shrink-0" />
                        <span className="truncate">{midiDeviceName}</span>
                      </span>
                    ) : (
                      <span className="inline-flex items-center gap-1.5 text-[11px] font-medium text-[#B45309]">
                        <span className="h-2 w-2 rounded-full bg-[#F59E0B]" />
                        {midiStatus === "checking"
                          ? "Checking MIDI…"
                          : "Not connected yet"}
                      </span>
                    )}
                    <span className="text-xs font-semibold text-[#C89426] group-hover:translate-x-0.5 transition-transform">
                      Select →
                    </span>
                  </div>
                </button>

                {/* Option 2: Audio (Microphone) */}
                <button
                  type="button"
                  onClick={onSelectAudio}
                  className={`group text-left rounded-2xl p-4 transition-all flex flex-col justify-between gap-4 border ${
                    selectedMode === "audio"
                      ? "bg-white border-[#D9A741] ring-2 ring-[#D9A741]/25 shadow-sm"
                      : "bg-white border-[#EAE5DC] hover:border-[#D9A741] shadow-[0_2px_8px_rgba(0,0,0,0.03)]"
                  }`}
                  style={{ backgroundColor: "#FFFFFF" }}
                >
                  <div className="space-y-3">
                    <div className="flex items-center justify-between gap-2">
                      <span className="flex h-11 w-11 items-center justify-center rounded-xl bg-[#F2F4F8] text-[#374151]">
                        <Mic className="w-5 h-5" />
                      </span>
                      <span className="rounded-full bg-[#F3F4F6] text-[#4B5563] px-2.5 py-0.5 text-[10px] font-bold uppercase tracking-wide">
                        Real Piano
                      </span>
                    </div>

                    <div>
                      <h3 className="text-[15px] font-bold text-[#151517]">
                        Audio (Microphone)
                      </h3>
                      <p className="text-xs text-[#6E6E73] mt-1 leading-relaxed">
                        Play your acoustic or digital piano in the room with real-time pitch &amp; rhythm recognition.
                      </p>
                    </div>
                  </div>

                  <div className="pt-2 border-t border-[#F3EFE7] flex items-center justify-between gap-2">
                    {isMicConnected ? (
                      <span className="inline-flex items-center gap-1.5 text-[11px] font-semibold text-[#15803D]">
                        <CheckCircle2 className="w-3.5 h-3.5 shrink-0" />
                        Mic active{micPitch ? ` · ${micPitch.noteName}` : ""}
                      </span>
                    ) : (
                      <span className="inline-flex items-center gap-1.5 text-[11px] font-medium text-[#6E6E73]">
                        <span className="h-2 w-2 rounded-full bg-[#9CA3AF]" />
                        {micStatus === "requesting"
                          ? "Requesting mic…"
                          : "Live piano tuner"}
                      </span>
                    )}
                    <span className="text-xs font-semibold text-[#C89426] group-hover:translate-x-0.5 transition-transform">
                      Select →
                    </span>
                  </div>
                </button>
              </div>

              {/* Subtle on-screen keyboard option */}
              <div className="flex items-center justify-between gap-3 rounded-2xl bg-white border border-[#EFECE6] px-4 py-3">
                <div className="flex items-center gap-2.5 min-w-0">
                  <Keyboard className="w-4 h-4 text-[#8A857C] shrink-0" />
                  <span className="text-xs text-[#6E6E73]">
                    No piano nearby right now?
                  </span>
                </div>
                <button
                  type="button"
                  onClick={onSelectVirtual}
                  className="text-xs font-semibold text-[#151517] hover:text-[#B8861B] whitespace-nowrap transition-colors"
                  style={{ backgroundColor: "transparent", border: "none" }}
                >
                  Use On-Screen Piano Keys →
                </button>
              </div>
            </>
          )}

          {view === "audio_ready" && (
            <div className="space-y-4">
              {/* Live Piano Tuner Card */}
              <div className="rounded-2xl bg-white border border-[#E5DFD3] p-4 space-y-3">
                <div className="flex items-center justify-between gap-3">
                  <div className="flex items-center gap-2.5">
                    <span
                      className={`flex h-10 w-10 items-center justify-center rounded-xl transition-colors ${
                        micPitch
                          ? "bg-[#ECFDF5] text-[#15803D]"
                          : "bg-[#FBF3E0] text-[#C89426]"
                      }`}
                    >
                      <Mic className="w-5 h-5" />
                    </span>
                    <div>
                      <p className="text-xs font-semibold uppercase tracking-wider text-[#8E8980]">
                        Live Piano Recognition
                      </p>
                      <p className="text-base font-bold text-[#151517]">
                        {micPitch
                          ? `Hearing: ${micPitch.noteName} (${Math.round(micPitch.frequency)} Hz)`
                          : "Play any key on your piano…"}
                      </p>
                    </div>
                  </div>
                  {micPitch && (
                    <span className="rounded-xl bg-[#ECFDF5] border border-[#BBF7D0] px-3 py-1.5 text-lg font-extrabold text-[#15803D] tabular-nums">
                      {micPitch.noteName}
                    </span>
                  )}
                </div>

                {/* Live Sound Meter */}
                <div className="space-y-1">
                  <div className="h-2.5 w-full rounded-full bg-[#EFECE6] overflow-hidden">
                    <div
                      className="h-full rounded-full transition-[width] duration-75"
                      style={{
                        width: `${Math.max(3, Math.round(micLevel * 100))}%`,
                        backgroundColor: micPitch ? "#16A34A" : "#D9A741",
                      }}
                    />
                  </div>
                  <p className="text-[11px] text-[#6E6E73]">
                    Auto-calibrates room noise &amp; fans in 0.3s so background hum never triggers false notes — strike a real piano key to confirm!
                  </p>
                </div>
              </div>

              {/* Audio Playback Option (Full Audio ON by default, optional Quiet Speakers for acoustic room mic) */}
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
                <button
                  type="button"
                  onClick={() => onChangeAudioSpeakerMode("headphones")}
                  className="text-left rounded-2xl p-3.5 transition-all"
                  style={{
                    backgroundColor:
                      audioSpeakerMode === "headphones" ? "#FBF3E0" : "#FFFFFF",
                    border:
                      audioSpeakerMode === "headphones"
                        ? "1.5px solid #D9A741"
                        : "1px solid #EAE5DC",
                  }}
                >
                  <div className="flex items-center gap-2 text-xs font-bold text-[#151517]">
                    <Headphones className="w-4 h-4 text-[#C89426]" />
                    <span>Full Audio (Recommended)</span>
                  </div>
                  <p className="text-[11px] text-[#6E6E73] mt-1 leading-snug">
                    Keeps backing music, guide piano &amp; metronome playing clearly while listening to your piano.
                  </p>
                </button>

                <button
                  type="button"
                  onClick={() => onChangeAudioSpeakerMode("acoustic")}
                  className="text-left rounded-2xl p-3.5 transition-all"
                  style={{
                    backgroundColor:
                      audioSpeakerMode === "acoustic" ? "#FBF3E0" : "#FFFFFF",
                    border:
                      audioSpeakerMode === "acoustic"
                        ? "1.5px solid #D9A741"
                        : "1px solid #EAE5DC",
                  }}
                >
                  <div className="flex items-center gap-2 text-xs font-bold text-[#151517]">
                    <VolumeX className="w-4 h-4 text-[#C89426]" />
                    <span>Quiet Mode (Mute Speakers)</span>
                  </div>
                  <p className="text-[11px] text-[#6E6E73] mt-1 leading-snug">
                    Optional: mutes app audio for this session only if loud speakers interfere with your room mic.
                  </p>
                </button>
              </div>

              {/* Mic Sensitivity Preset */}
              <div className="flex items-center justify-between gap-3 rounded-2xl bg-white border border-[#EFECE6] px-4 py-2.5">
                <span className="text-xs font-semibold text-[#374151]">
                  Mic Sensitivity
                </span>
                <div className="inline-flex items-center gap-1 rounded-lg bg-[#F3F4F6] p-1">
                  {(["high", "medium", "low"] as MicSensitivity[]).map((lvl) => {
                    const active = micSensitivity === lvl;
                    return (
                      <button
                        key={lvl}
                        type="button"
                        onClick={() => onChangeMicSensitivity(lvl)}
                        className="rounded-md px-3 py-1 text-[11px] font-semibold capitalize transition-colors"
                        style={{
                          backgroundColor: active ? "#D9A741" : "transparent",
                          color: active ? "#FFFFFF" : "#4B5563",
                          border: "none",
                        }}
                      >
                        {lvl}
                      </button>
                    );
                  })}
                </div>
              </div>

              <div className="flex items-center gap-2.5 pt-1">
                <button
                  type="button"
                  onClick={onSelectMidi}
                  className="rounded-xl px-4 py-3 text-xs font-semibold transition-colors hover:bg-[#F3EFE7]"
                  style={{
                    backgroundColor: "#FFFFFF",
                    color: "#374151",
                    border: "1px solid #E5DFD3",
                  }}
                >
                  Switch to MIDI
                </button>
                <button
                  type="button"
                  onClick={onConfirmAudioReady}
                  className="flex-1 inline-flex items-center justify-center gap-2 rounded-xl px-4 py-3 text-sm font-bold shadow-sm hover:brightness-95 transition-all"
                  style={{
                    backgroundColor: "#D9A741",
                    color: "#FFFFFF",
                    border: "none",
                  }}
                >
                  <CheckCircle2 className="w-4 h-4" />
                  Ready — Start Playing
                </button>
              </div>
            </div>
          )}

          {view === "midi_disconnected" && (
            <div className="space-y-4">
              <div className="rounded-2xl bg-white border border-[#F3DFB4] p-4 space-y-3">
                <div className="flex items-center gap-3">
                  <span className="flex h-10 w-10 shrink-0 items-center justify-center rounded-xl bg-[#FEF3C7] text-[#B45309]">
                    <Cable className="w-5 h-5" />
                  </span>
                  <div>
                    <p className="text-sm font-bold text-[#151517]">
                      {isMidiConnected
                        ? `Connected: ${midiDeviceName}`
                        : "Waiting for your MIDI keyboard…"}
                    </p>
                    <p className="text-xs text-[#6E6E73]">
                      {midiError ||
                        (midiStatus === "unsupported"
                          ? "This browser does not support MIDI. Try Chrome/Edge or switch to Audio (Microphone)."
                          : "Check the quick steps below and press Reconnect.")}
                    </p>
                  </div>
                </div>

                {!isMidiConnected && (
                  <ul className="space-y-1.5 pl-1 text-xs text-[#4B5563]">
                    <li className="flex items-center gap-2">
                      <span className="h-1.5 w-1.5 rounded-full bg-[#D9A741]" />
                      Power on your digital piano or MIDI controller.
                    </li>
                    <li className="flex items-center gap-2">
                      <span className="h-1.5 w-1.5 rounded-full bg-[#D9A741]" />
                      Plug in the USB-MIDI cable securely or pair via Bluetooth MIDI.
                    </li>
                    <li className="flex items-center gap-2">
                      <span className="h-1.5 w-1.5 rounded-full bg-[#D9A741]" />
                      Allow MIDI device permission if your browser prompts you.
                    </li>
                  </ul>
                )}
              </div>

              <div className="flex flex-col sm:flex-row items-stretch sm:items-center gap-2.5">
                <button
                  type="button"
                  onClick={onReconnectMidi}
                  disabled={reconnectingMidi}
                  className="flex-1 inline-flex items-center justify-center gap-2 rounded-xl px-4 py-3 text-sm font-bold shadow-sm transition-all hover:brightness-95 disabled:opacity-60"
                  style={{
                    backgroundColor: "#D9A741",
                    color: "#FFFFFF",
                    border: "none",
                  }}
                >
                  <RefreshCw
                    className={`w-4 h-4 ${reconnectingMidi ? "animate-spin" : ""}`}
                  />
                  {reconnectingMidi
                    ? "Scanning MIDI…"
                    : isMidiConnected
                      ? "Start Playing"
                      : "Reconnect MIDI"}
                </button>

                <button
                  type="button"
                  onClick={onSelectAudio}
                  className="inline-flex items-center justify-center gap-2 rounded-xl px-4 py-3 text-sm font-semibold transition-colors hover:bg-[#F3EFE7]"
                  style={{
                    backgroundColor: "#FFFFFF",
                    color: "#151517",
                    border: "1px solid #E5DFD3",
                  }}
                >
                  <Mic className="w-4 h-4 text-[#C89426]" />
                  Switch to Audio
                </button>
              </div>

              {onContinueWithoutInput && !isMidiConnected && (
                <div className="flex items-center justify-between pt-1 text-xs">
                  <button
                    type="button"
                    onClick={onSelectVirtual}
                    className="font-medium text-[#6E6E73] hover:text-[#151517] transition-colors"
                    style={{ backgroundColor: "transparent", border: "none" }}
                  >
                    Use On-Screen Piano Keys
                  </button>
                  <button
                    type="button"
                    onClick={onContinueWithoutInput}
                    className="font-semibold text-[#9A6F1E] hover:underline"
                    style={{ backgroundColor: "transparent", border: "none" }}
                  >
                    Continue without MIDI →
                  </button>
                </div>
              )}
            </div>
          )}

          {view === "audio_disconnected" && (
            <div className="space-y-4">
              <div className="rounded-2xl bg-white border border-[#F3DFB4] p-4 space-y-3">
                <div className="flex items-center gap-3">
                  <span className="flex h-10 w-10 shrink-0 items-center justify-center rounded-xl bg-[#FEF3C7] text-[#B45309]">
                    <Mic className="w-5 h-5" />
                  </span>
                  <div className="min-w-0 flex-1">
                    <p className="text-sm font-bold text-[#151517]">
                      {isMicConnected
                        ? "Microphone Connected & Listening"
                        : "Microphone Permission Required"}
                    </p>
                    <p className="text-xs text-[#6E6E73]">
                      {micError ||
                        "Allow browser microphone access and place your device near your piano."}
                    </p>
                  </div>
                </div>
              </div>

              <div className="flex flex-col sm:flex-row items-stretch sm:items-center gap-2.5">
                <button
                  type="button"
                  onClick={onReconnectMic}
                  disabled={micStatus === "requesting"}
                  className="flex-1 inline-flex items-center justify-center gap-2 rounded-xl px-4 py-3 text-sm font-bold shadow-sm transition-all hover:brightness-95 disabled:opacity-60"
                  style={{
                    backgroundColor: "#D9A741",
                    color: "#FFFFFF",
                    border: "none",
                  }}
                >
                  <RefreshCw
                    className={`w-4 h-4 ${micStatus === "requesting" ? "animate-spin" : ""}`}
                  />
                  {micStatus === "requesting"
                    ? "Connecting Mic…"
                    : isMicConnected
                      ? "Start Playing"
                      : "Reconnect Microphone"}
                </button>

                <button
                  type="button"
                  onClick={onSelectMidi}
                  className="inline-flex items-center justify-center gap-2 rounded-xl px-4 py-3 text-sm font-semibold transition-colors hover:bg-[#F3EFE7]"
                  style={{
                    backgroundColor: "#FFFFFF",
                    color: "#151517",
                    border: "1px solid #E5DFD3",
                  }}
                >
                  <Cable className="w-4 h-4 text-[#C89426]" />
                  Switch to MIDI
                </button>
              </div>

              {onContinueWithoutInput && !isMicConnected && (
                <div className="flex items-center justify-between pt-1 text-xs">
                  <button
                    type="button"
                    onClick={onSelectVirtual}
                    className="font-medium text-[#6E6E73] hover:text-[#151517] transition-colors"
                    style={{ backgroundColor: "transparent", border: "none" }}
                  >
                    Use On-Screen Piano Keys
                  </button>
                  <button
                    type="button"
                    onClick={onContinueWithoutInput}
                    className="font-semibold text-[#9A6F1E] hover:underline"
                    style={{ backgroundColor: "transparent", border: "none" }}
                  >
                    Continue without Mic →
                  </button>
                </div>
              )}
            </div>
          )}
        </div>
      </div>
    </div>
  );
}
