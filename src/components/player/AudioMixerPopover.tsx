"use client";

import React from "react";
import {
  Music,
  Sliders,
  Volume2,
  VolumeX,
  X,
  Piano,
  Timer,
  Radio,
  Cable,
} from "lucide-react";
import type {
  MixerPreset,
  MixerSettings,
} from "@/lib/audio/syncedAccompanimentEngine";
import type { BackingStyle, HandMode } from "@/types/keynata";

export interface AudioMixerPopoverProps {
  isOpen: boolean;
  onClose: () => void;
  mixer: MixerSettings;
  onUpdateMixer: (patch: Partial<MixerSettings>) => void;
  onApplyPreset: (preset: MixerPreset) => void;
  midiConnectedName?: string | null;
  midiOutputName?: string | null;
  backingStyle?: BackingStyle;
  onBackingStyleChange?: (style: BackingStyle) => void;
}

const PRESETS: Array<{ id: MixerPreset; label: string }> = [
  { id: "default", label: "Default" },
  { id: "piano_only", label: "Piano Only" },
  { id: "metronome_only", label: "Metronome" },
  { id: "no_piano", label: "Backing Only" },
];

const HAND_OPTIONS: Array<{ id: HandMode; label: string }> = [
  { id: "both", label: "Both" },
  { id: "right", label: "Right" },
  { id: "left", label: "Left" },
];

const BACKING_STYLES: Array<{ id: BackingStyle; label: string }> = [
  { id: "full_band", label: "Full Band (Guitar & Drums)" },
  { id: "acoustic_band", label: "Acoustic Band" },
  { id: "jazz_soft", label: "Jazz Trio" },
  { id: "classical", label: "Classical" },
  { id: "warm_pad", label: "Warm Pad" },
  { id: "piano_duet", label: "Piano Duet" },
];

export function AudioMixerPopover({
  isOpen,
  onClose,
  mixer,
  onUpdateMixer,
  onApplyPreset,
  midiConnectedName,
  backingStyle = "classical",
  onBackingStyleChange,
}: AudioMixerPopoverProps) {
  if (!isOpen) return null;

  const faders: Array<{
    key:
      | "masterVolume"
      | "accompanimentVolume"
      | "guidePianoVolume"
      | "metronomeVolume"
      | "countOffVolume";
    label: string;
    icon: React.ReactNode;
  }> = [
    {
      key: "masterVolume",
      label: "Master",
      icon: <Volume2 className="h-3.5 w-3.5 text-[#D4AF37]" />,
    },
    {
      key: "accompanimentVolume",
      label: "Backing",
      icon: <Music className="h-3.5 w-3.5 text-[#D4AF37]" />,
    },
    {
      key: "guidePianoVolume",
      label: "Guide Piano",
      icon: <Piano className="h-3.5 w-3.5 text-[#D4AF37]" />,
    },
    {
      key: "metronomeVolume",
      label: "Metronome",
      icon: <Timer className="h-3.5 w-3.5 text-[#D4AF37]" />,
    },
    {
      key: "countOffVolume",
      label: "Count-In",
      icon: <Radio className="h-3.5 w-3.5 text-[#D4AF37]" />,
    },
  ];

  return (
    <div
      className="fixed inset-0 z-[75] flex items-center justify-center p-3 sm:p-5"
      style={{ backgroundColor: "rgba(5, 5, 7, 0.72)", backdropFilter: "blur(5px)" }}
      onClick={onClose}
    >
      <div
        className="w-full max-w-lg rounded-2xl overflow-hidden shadow-2xl max-h-[calc(100vh-48px)] overflow-y-auto"
        style={{
          backgroundColor: "#111114",
          border: "1px solid rgba(212, 175, 55, 0.32)",
          color: "#F8F6F1",
          colorScheme: "dark",
        }}
        onClick={(e) => e.stopPropagation()}
      >
        {/* Header */}
        <div
          className="flex items-center justify-between px-4 py-3"
          style={{
            background: "linear-gradient(90deg, #16161B 0%, #1F1B12 100%)",
            borderBottom: "1px solid rgba(255,255,255,0.08)",
          }}
        >
          <div className="flex items-center gap-2.5">
            <span
              className="flex h-8 w-8 items-center justify-center rounded-xl"
              style={{
                backgroundColor: "rgba(212, 175, 55, 0.16)",
                color: "#D4AF37",
              }}
            >
              <Sliders className="h-4 w-4" />
            </span>
            <h2 className="text-base font-semibold text-white">Sound Mixer</h2>
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label="Close mixer"
            className="rounded-lg p-1.5 text-white/70 hover:text-white transition-colors"
            style={{ backgroundColor: "rgba(255,255,255,0.06)" }}
          >
            <X className="h-4 w-4" />
          </button>
        </div>

        <div className="p-4 space-y-3.5">
          {/* Presets */}
          <div>
            <p className="text-[11px] font-semibold uppercase tracking-wider text-white/55 mb-1.5">
              Presets
            </p>
            <div className="grid grid-cols-2 sm:grid-cols-4 gap-2">
              {PRESETS.map((p) => {
                const active = mixer.preset === p.id;
                return (
                  <button
                    key={p.id}
                    type="button"
                    onClick={() => onApplyPreset(p.id)}
                    className="rounded-xl px-2.5 py-2 text-xs font-semibold transition-all text-center"
                    style={{
                      backgroundColor: active
                        ? "#D4AF37"
                        : "rgba(255, 255, 255, 0.05)",
                      color: active ? "#0A0A0B" : "#F8F6F1",
                      border: active
                        ? "1px solid #D4AF37"
                        : "1px solid rgba(255, 255, 255, 0.1)",
                    }}
                  >
                    {p.label}
                  </button>
                );
              })}
            </div>
          </div>

          {/* Faders */}
          <div className="space-y-2">
            {faders.map((f) => {
              const val = mixer[f.key];
              const isMuted = val === 0;
              return (
                <div
                  key={f.key}
                  className="rounded-xl px-3 py-2"
                  style={{
                    backgroundColor: "rgba(255, 255, 255, 0.03)",
                    border: "1px solid rgba(255, 255, 255, 0.07)",
                  }}
                >
                  <div className="flex items-center justify-between gap-2 mb-1">
                    <div className="flex items-center gap-2 min-w-0">
                      {f.icon}
                      <span className="text-xs font-semibold text-white">
                        {f.label}
                      </span>
                    </div>
                    <div className="flex items-center gap-2 shrink-0">
                      <button
                        type="button"
                        onClick={() =>
                          onUpdateMixer({
                            [f.key]: isMuted ? 75 : 0,
                          })
                        }
                        className="rounded p-1 text-white/60 hover:text-white"
                        aria-label={isMuted ? `Unmute ${f.label}` : `Mute ${f.label}`}
                      >
                        {isMuted ? (
                          <VolumeX className="h-3.5 w-3.5 text-red-400" />
                        ) : (
                          <Volume2 className="h-3.5 w-3.5 text-white/75" />
                        )}
                      </button>
                      <span className="w-9 text-right text-xs font-mono font-semibold text-[#E9D282] tabular-nums">
                        {val}%
                      </span>
                    </div>
                  </div>
                  <input
                    type="range"
                    min={0}
                    max={100}
                    step={1}
                    value={val}
                    onChange={(e) =>
                      onUpdateMixer({
                        [f.key]: Number(e.target.value),
                      })
                    }
                    aria-label={f.label}
                    className="w-full h-2 cursor-pointer accent-[#D4AF37]"
                  />
                </div>
              );
            })}
          </div>

          {/* Hands */}
          <div>
            <p className="text-[11px] font-semibold uppercase tracking-wider text-white/55 mb-2">
              Hands
            </p>
            <div className="grid grid-cols-3 gap-2">
              {HAND_OPTIONS.map((opt) => {
                const active = mixer.handMode === opt.id;
                return (
                  <button
                    key={opt.id}
                    type="button"
                    onClick={() => onUpdateMixer({ handMode: opt.id })}
                    className="rounded-xl py-2 px-3 text-xs font-semibold transition-all"
                    style={{
                      backgroundColor: active
                        ? "rgba(212, 175, 55, 0.2)"
                        : "rgba(255, 255, 255, 0.04)",
                      color: active ? "#E9D282" : "rgba(255,255,255,0.75)",
                      border: active
                        ? "1px solid #D4AF37"
                        : "1px solid rgba(255, 255, 255, 0.1)",
                    }}
                  >
                    {opt.label}
                  </button>
                );
              })}
            </div>
          </div>

          {/* Style */}
          {onBackingStyleChange && (
            <div>
              <p className="text-[11px] font-semibold uppercase tracking-wider text-white/55 mb-2">
                Style
              </p>
              <div className="flex flex-wrap gap-1.5">
                {BACKING_STYLES.map((st) => {
                  const active = backingStyle === st.id;
                  return (
                    <button
                      key={st.id}
                      type="button"
                      onClick={() => onBackingStyleChange(st.id)}
                      className="rounded-full px-3 py-1 text-[11px] font-medium transition-all"
                      style={{
                        backgroundColor: active
                          ? "#D4AF37"
                          : "rgba(255,255,255,0.06)",
                        color: active ? "#0A0A0B" : "rgba(255,255,255,0.8)",
                        border: active
                          ? "1px solid #D4AF37"
                          : "1px solid rgba(255,255,255,0.12)",
                      }}
                    >
                      {st.label}
                    </button>
                  );
                })}
              </div>
            </div>
          )}

          {/* Keyboard Connection */}
          <div
            className="flex items-center gap-2 rounded-xl px-3.5 py-2.5 text-xs"
            style={{
              backgroundColor: midiConnectedName
                ? "rgba(46, 204, 113, 0.1)"
                : "rgba(255, 255, 255, 0.04)",
              border: midiConnectedName
                ? "1px solid rgba(46, 204, 113, 0.35)"
                : "1px solid rgba(255, 255, 255, 0.1)",
            }}
          >
            <Cable
              className="h-4 w-4 shrink-0"
              style={{ color: midiConnectedName ? "#2ECC71" : "#D4AF37" }}
            />
            <span className="truncate font-medium">
              {midiConnectedName
                ? `Keyboard: ${midiConnectedName}`
                : "On-screen piano ready"}
            </span>
          </div>
        </div>
      </div>
    </div>
  );
}
