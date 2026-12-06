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

const HAND_OPTIONS: ReadonlyArray<{ id: HandMode; label: string }> = [
  { id: "both", label: "Both" },
  { id: "right", label: "RH" },
  { id: "left", label: "LH" },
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
    <div className="w-full bg-white border border-[#f3f4f6] rounded-[12px] shadow-[0_1px_2px_rgba(0,0,0,0.04)] px-3.5 py-2 space-y-2">
      {/* Primary Utility Row: Mode + Length + Hand/Zoom/Actions */}
      <div className="flex flex-wrap items-center justify-between gap-2">
        <div className="flex flex-wrap items-center gap-2">
          {/* Practice Mode Segmented Group */}
          <div
            role="group"
            aria-label="Practice mode"
            className="inline-flex items-center bg-[#f3f4f6] rounded-lg p-1 gap-0.5"
          >
            {PRACTICE_MODES.map((m) => {
              const active = practiceMode === m.id;
              return (
                <button
                  key={m.id}
                  type="button"
                  disabled={disabled}
                  onClick={() => onPracticeModeChange(m.id)}
                  title={m.desc}
                  aria-pressed={active}
                  className={`inline-flex items-center rounded-md px-3 py-1 text-xs transition-all disabled:opacity-50 ${
                    active
                      ? "bg-[#d9a231] text-white font-semibold shadow-xs"
                      : "text-[#374151] font-medium hover:text-[#111827] hover:bg-white/60"
                  }`}
                  style={{
                    backgroundColor: active ? "#d9a231" : "transparent",
                    color: active ? "#ffffff" : "#374151",
                    border: "none",
                  }}
                >
                  {m.label}
                </button>
              );
            })}
          </div>

          {/* Length Segmented Group */}
          <div
            role="group"
            aria-label="Practice length"
            className="inline-flex items-center bg-[#f3f4f6] rounded-lg p-1 gap-0.5"
          >
            {SLICE_MODES.map((sm) => {
              const active = sliceMode === sm.id;
              return (
                <button
                  key={sm.id}
                  type="button"
                  disabled={disabled}
                  onClick={() => onSliceModeChange(sm.id)}
                  aria-pressed={active}
                  className={`inline-flex items-center rounded-md px-2.5 py-1 text-xs transition-all disabled:opacity-50 ${
                    active
                      ? "bg-[#d9a231] text-white font-semibold shadow-xs"
                      : "text-[#374151] font-medium hover:text-[#111827] hover:bg-white/60"
                  }`}
                  style={{
                    backgroundColor: active ? "#d9a231" : "transparent",
                    color: active ? "#ffffff" : "#374151",
                    border: "none",
                  }}
                >
                  {sm.label}
                </button>
              );
            })}
          </div>
        </div>

        {/* Right Controls: Hands, Loop, Zoom, Print, Fullscreen */}
        <div className="flex flex-wrap items-center gap-1.5">
          <div
            role="group"
            aria-label="Hand focus"
            className="inline-flex items-center bg-[#f3f4f6] rounded-lg p-1 gap-0.5"
          >
            {HAND_OPTIONS.map((h) => {
              const active = handMode === h.id;
              return (
                <button
                  key={h.id}
                  type="button"
                  onClick={() => onHandModeChange(h.id)}
                  aria-pressed={active}
                  className={`rounded-md px-2.5 py-1 text-[11px] transition-all ${
                    active
                      ? "bg-[#d9a231] text-white font-semibold shadow-xs"
                      : "text-[#374151] font-medium hover:text-[#111827] hover:bg-white/60"
                  }`}
                  style={{
                    backgroundColor: active ? "#d9a231" : "transparent",
                    color: active ? "#ffffff" : "#374151",
                    border: "none",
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
            aria-pressed={loopEnabled}
            className="inline-flex items-center gap-1.5 rounded-lg px-2.5 py-1.5 text-xs font-semibold transition-all hover:brightness-95"
            style={{
              backgroundColor: loopEnabled ? "#fff7ed" : "#f9fafb",
              color: loopEnabled ? "#b47b16" : "#374151",
              border: loopEnabled
                ? "1px solid #d9a231"
                : "1px solid #e5e7eb",
            }}
          >
            <Repeat className="h-3.5 w-3.5" />
            <span>Loop</span>
          </button>

          <div className="inline-flex items-center gap-1.5 shrink-0">
            <div className="inline-flex items-center gap-1 bg-[#f3f4f6] rounded-lg px-1.5 py-1">
              <button
                type="button"
                onClick={() =>
                  onZoomChange(Math.max(0.7, +(zoom - 0.1).toFixed(2)))
                }
                disabled={zoom <= 0.7}
                aria-label="Zoom out"
                className="p-1 rounded-md text-[#374151] hover:text-[#111827] disabled:opacity-35 transition-colors"
                style={{ backgroundColor: "transparent", border: "none" }}
              >
                <ZoomOut className="h-3.5 w-3.5" />
              </button>
              <span className="text-[11px] font-semibold tabular-nums text-[#111827] min-w-[34px] text-center">
                {Math.round(zoom * 100)}%
              </span>
              <button
                type="button"
                onClick={() =>
                  onZoomChange(Math.min(1.4, +(zoom + 0.1).toFixed(2)))
                }
                disabled={zoom >= 1.4}
                aria-label="Zoom in"
                className="p-1 rounded-md text-[#374151] hover:text-[#111827] disabled:opacity-35 transition-colors"
                style={{ backgroundColor: "transparent", border: "none" }}
              >
                <ZoomIn className="h-3.5 w-3.5" />
              </button>
            </div>

            <button
              type="button"
              onClick={() => (onPrint ? onPrint() : window.print())}
              title="Print"
              aria-label="Print sheet music"
              className="rounded-lg p-1.5 text-[#374151] hover:text-[#111827] transition-all hover:brightness-95"
              style={{
                backgroundColor: "#f9fafb",
                color: "#374151",
                border: "1px solid #e5e7eb",
              }}
            >
              <Printer className="h-3.5 w-3.5" />
            </button>

            <button
              type="button"
              onClick={onToggleFullscreen}
              title={isFullscreen ? "Exit Fullscreen" : "Fullscreen"}
              aria-label={isFullscreen ? "Exit fullscreen" : "Fullscreen"}
              className="rounded-lg p-1.5 text-[#374151] hover:text-[#111827] transition-all hover:brightness-95"
              style={{
                backgroundColor: isFullscreen ? "#fff7ed" : "#f9fafb",
                color: isFullscreen ? "#b47b16" : "#374151",
                border: isFullscreen
                  ? "1px solid #d9a231"
                  : "1px solid #e5e7eb",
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
      </div>

      {/* Section Chips Row (only shown when Sections or Short is active) */}
      {sliceMode !== "whole" && sliceList.length > 0 && (
        <div className="flex flex-wrap items-center gap-1.5 pt-2 border-t border-[#f3f4f6]">
          {sliceList.map((slice) => {
            const isSelected = activeSlice?.id === slice.id;
            return (
              <button
                key={slice.id}
                type="button"
                disabled={disabled}
                onClick={() => onSelectSlice(slice)}
                aria-pressed={isSelected}
                className="rounded-full px-3 py-1 text-[11px] font-semibold transition-all disabled:opacity-50 hover:brightness-95"
                style={{
                  backgroundColor: isSelected ? "#d9a231" : "#f9fafb",
                  color: isSelected ? "#ffffff" : "#374151",
                  border: isSelected
                    ? "1px solid #d9a231"
                    : "1px solid #e5e7eb",
                }}
              >
                {slice.label}
              </button>
            );
          })}
        </div>
      )}
    </div>
  );
}
