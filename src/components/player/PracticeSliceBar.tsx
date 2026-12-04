"use client";

import React from "react";
import {
  Maximize2,
  Minimize2,
  Printer,
  Repeat,
  ZoomIn,
  ZoomOut,
} from "lucide-react";
import type {
  HandMode,
  ParsedScoreTimeline,
  PracticeMode,
  PracticeSlice,
  SliceMode,
} from "@/types/keynata";

export interface PracticeSliceBarProps {
  practiceMode: PracticeMode;
  onPracticeModeChange: (mode: PracticeMode) => void;
  sliceMode: SliceMode;
  onSliceModeChange: (mode: SliceMode) => void;
  slices: ParsedScoreTimeline["slices"] | null;
  activeSliceId: string;
  onSelectSlice: (slice: PracticeSlice) => void;
  loopEnabled: boolean;
  onToggleLoop: () => void;
  handMode: HandMode;
  onHandModeChange: (hand: HandMode) => void;
  zoom: number;
  onZoomChange: (zoom: number) => void;
  isFullscreen: boolean;
  onToggleFullscreen: () => void;
  onPrint?: () => void;
  disabled?: boolean;
}

const PRACTICE_MODES: Array<{
  id: PracticeMode;
  label: string;
  desc: string;
}> = [
  {
    id: "learn",
    label: "Learn",
    desc: "Slower guided practice with accompaniment",
  },
  {
    id: "practice",
    label: "Practice",
    desc: "Pauses on each note until you play it",
  },
  {
    id: "play",
    label: "Play",
    desc: "Full play-along with scoring",
  },
];

const SLICE_MODES: Array<{ id: SliceMode; label: string }> = [
  { id: "whole", label: "Whole" },
  { id: "chopped", label: "Sections" },
  { id: "minced", label: "Short" },
];

export function PracticeSliceBar({
  practiceMode,
  onPracticeModeChange,
  sliceMode,
  onSliceModeChange,
  slices,
  activeSliceId,
  onSelectSlice,
  loopEnabled,
  onToggleLoop,
  handMode,
  onHandModeChange,
  zoom,
  onZoomChange,
  isFullscreen,
  onToggleFullscreen,
  onPrint,
  disabled = false,
}: PracticeSliceBarProps) {
  const sliceList: PracticeSlice[] = slices ? slices[sliceMode] ?? [] : [];
  const activeSlice =
    sliceList.find((s) => s.id === activeSliceId) ?? sliceList[0] ?? null;

  const loopTooltip = activeSlice
    ? `Loop M${activeSlice.startMeasure + 1}–M${activeSlice.endMeasure + 1}`
    : "Loop section";

  return (
    <div
      className="w-full rounded-2xl px-3 sm:px-4 py-2.5 shadow-sm space-y-2"
      style={{
        backgroundColor: "#141418",
        border: "1px solid rgba(212, 175, 55, 0.25)",
        color: "#F8F6F1",
      }}
    >
      {/* Top Row: Practice Modes + Hand Mode + Sheet Utilities */}
      <div className="flex flex-wrap items-center justify-between gap-2.5">
        {/* 3 Practice Modes */}
        <div className="flex flex-wrap items-center gap-1.5">
          {PRACTICE_MODES.map((m) => {
            const active = practiceMode === m.id;
            return (
              <button
                key={m.id}
                type="button"
                disabled={disabled}
                onClick={() => onPracticeModeChange(m.id)}
                title={m.desc}
                className="inline-flex items-center rounded-xl px-3.5 py-1.5 text-xs font-semibold transition-all disabled:opacity-50"
                style={{
                  backgroundColor: active
                    ? "#D4AF37"
                    : "rgba(255, 255, 255, 0.06)",
                  color: active ? "#0A0A0B" : "#F8F6F1",
                  border: active
                    ? "1px solid #D4AF37"
                    : "1px solid rgba(255, 255, 255, 0.12)",
                }}
              >
                {m.label}
              </button>
            );
          })}
        </div>

        {/* Right Utilities: Both | RH | LH, Loop, Zoom, Print, Fullscreen */}
        <div className="flex flex-wrap items-center gap-1.5">
          <div
            className="inline-flex rounded-xl p-0.5"
            style={{
              backgroundColor: "rgba(255,255,255,0.05)",
              border: "1px solid rgba(255,255,255,0.1)",
            }}
          >
            {(
              [
                { id: "both", label: "Both" },
                { id: "right", label: "RH" },
                { id: "left", label: "LH" },
              ] as const
            ).map((h) => {
              const active = handMode === h.id;
              return (
                <button
                  key={h.id}
                  type="button"
                  onClick={() => onHandModeChange(h.id)}
                  className="rounded-lg px-2 py-1 text-[11px] font-semibold transition-all"
                  style={{
                    backgroundColor: active ? "#D4AF37" : "transparent",
                    color: active ? "#0A0A0B" : "rgba(255,255,255,0.75)",
                  }}
                >
                  {h.label}
                </button>
              );
            })}
          </div>

          <button
            type="button"
            onClick={onToggleLoop}
            title={loopTooltip}
            className="inline-flex items-center gap-1.5 rounded-xl px-2.5 py-1.5 text-[11px] font-semibold transition-all"
            style={{
              backgroundColor: loopEnabled
                ? "rgba(46, 204, 113, 0.2)"
                : "rgba(255, 255, 255, 0.06)",
              color: loopEnabled ? "#6EE7B7" : "rgba(255,255,255,0.8)",
              border: loopEnabled
                ? "1px solid rgba(46, 204, 113, 0.5)"
                : "1px solid rgba(255, 255, 255, 0.12)",
            }}
          >
            <Repeat className="h-3.5 w-3.5" />
            <span>Loop</span>
          </button>

          <div
            className="inline-flex items-center gap-1 rounded-xl px-1.5 py-1"
            style={{
              backgroundColor: "rgba(255,255,255,0.06)",
              border: "1px solid rgba(255,255,255,0.1)",
            }}
          >
            <button
              type="button"
              onClick={() => onZoomChange(Math.max(0.7, +(zoom - 0.1).toFixed(2)))}
              disabled={zoom <= 0.7}
              aria-label="Zoom out"
              className="p-0.5 text-white/75 hover:text-white disabled:opacity-35"
            >
              <ZoomOut className="h-3.5 w-3.5" />
            </button>
            <span className="text-[11px] font-mono tabular-nums text-white/90 min-w-[36px] text-center">
              {Math.round(zoom * 100)}%
            </span>
            <button
              type="button"
              onClick={() => onZoomChange(Math.min(1.4, +(zoom + 0.1).toFixed(2)))}
              disabled={zoom >= 1.4}
              aria-label="Zoom in"
              className="p-0.5 text-white/75 hover:text-white disabled:opacity-35"
            >
              <ZoomIn className="h-3.5 w-3.5" />
            </button>
          </div>

          <button
            type="button"
            onClick={() => (onPrint ? onPrint() : window.print())}
            title="Print"
            aria-label="Print sheet music"
            className="rounded-xl p-1.5 text-white/80 hover:text-white transition-colors"
            style={{
              backgroundColor: "rgba(255,255,255,0.06)",
              border: "1px solid rgba(255,255,255,0.1)",
            }}
          >
            <Printer className="h-3.5 w-3.5" />
          </button>

          <button
            type="button"
            onClick={onToggleFullscreen}
            title={isFullscreen ? "Exit Fullscreen" : "Fullscreen"}
            aria-label={isFullscreen ? "Exit fullscreen" : "Fullscreen"}
            className="rounded-xl p-1.5 text-white/80 hover:text-white transition-colors"
            style={{
              backgroundColor: "rgba(255,255,255,0.06)",
              border: "1px solid rgba(255,255,255,0.1)",
            }}
          >
            {isFullscreen ? (
              <Minimize2 className="h-3.5 w-3.5" />
            ) : (
              <Maximize2 className="h-3.5 w-3.5" />
            )}
          </button>
        </div>
      </div>

      {/* Bottom Row: Whole | Sections | Short + Section Chips when active */}
      <div
        className="flex flex-wrap items-center gap-2 pt-2"
        style={{ borderTop: "1px solid rgba(255,255,255,0.08)" }}
      >
        <div
          className="inline-flex rounded-xl p-0.5 shrink-0"
          style={{
            backgroundColor: "rgba(255,255,255,0.05)",
            border: "1px solid rgba(255,255,255,0.1)",
          }}
        >
          {SLICE_MODES.map((sm) => {
            const active = sliceMode === sm.id;
            return (
              <button
                key={sm.id}
                type="button"
                disabled={disabled}
                onClick={() => onSliceModeChange(sm.id)}
                className="rounded-lg px-2.5 py-1 text-[11px] font-semibold transition-all disabled:opacity-50"
                style={{
                  backgroundColor: active ? "#D4AF37" : "transparent",
                  color: active ? "#0A0A0B" : "rgba(255,255,255,0.75)",
                }}
              >
                {sm.label}
              </button>
            );
          })}
        </div>

        {sliceMode !== "whole" && sliceList.length > 0 && (
          <div className="flex flex-wrap items-center gap-1.5 min-w-0">
            {sliceList.map((slice) => {
              const isSelected = activeSlice?.id === slice.id;
              return (
                <button
                  key={slice.id}
                  type="button"
                  disabled={disabled}
                  onClick={() => onSelectSlice(slice)}
                  className="rounded-full px-2.5 py-1 text-[11px] font-medium transition-all disabled:opacity-50"
                  style={{
                    backgroundColor: isSelected
                      ? "rgba(212, 175, 55, 0.22)"
                      : "rgba(255, 255, 255, 0.05)",
                    color: isSelected ? "#F5E29C" : "rgba(255,255,255,0.78)",
                    border: isSelected
                      ? "1px solid #D4AF37"
                      : "1px solid rgba(255,255,255,0.1)",
                  }}
                >
                  {slice.label}
                </button>
              );
            })}
          </div>
        )}
      </div>
    </div>
  );
}
