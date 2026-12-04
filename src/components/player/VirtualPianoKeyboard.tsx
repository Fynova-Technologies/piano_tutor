"use client";

import React, { useMemo, useState } from "react";
import { ChevronLeft, ChevronRight, Keyboard, X } from "lucide-react";
import { midiToNoteName } from "@/lib/musicxml/parseScoreTimeline";
import type { HandMode } from "@/types/keynata";

export interface VirtualPianoKeyboardProps {
  isOpen: boolean;
  onClose?: () => void;
  expectedNotes: number[];
  expectedRightNotes?: number[];
  expectedLeftNotes?: number[];
  correctFlashNotes?: number[];
  wrongFlashNotes?: number[];
  handMode?: HandMode;
  onNotePlay: (midi: number) => void;
}

const BLACK_OFFSETS = new Set([1, 3, 6, 8, 10]);

const QWERTY_MAP: Record<number, string> = {
  60: "A",
  61: "W",
  62: "S",
  63: "E",
  64: "D",
  65: "F",
  66: "T",
  67: "G",
  68: "Y",
  69: "H",
  70: "U",
  71: "J",
  72: "K",
};

export function VirtualPianoKeyboard({
  isOpen,
  onClose,
  expectedNotes,
  expectedRightNotes = [],
  expectedLeftNotes = [],
  correctFlashNotes = [],
  wrongFlashNotes = [],
  onNotePlay,
}: VirtualPianoKeyboardProps) {
  const [baseOctave, setBaseOctave] = useState(3); // C3 (48) .. C6 (84)
  const [pressedMidis, setPressedMidis] = useState<Set<number>>(new Set());

  const startMidi = (baseOctave + 1) * 12; // e.g. oct 3 -> 48 (C3)
  const endMidi = startMidi + 36; // 3 full octaves + top C (37 keys)

  const { whiteKeys, blackKeys } = useMemo(() => {
    const whites: number[] = [];
    const blacks: Array<{ midi: number; whiteIndexBefore: number }> = [];
    let whiteCount = 0;

    for (let m = startMidi; m <= endMidi; m++) {
      if (BLACK_OFFSETS.has(m % 12)) {
        blacks.push({ midi: m, whiteIndexBefore: whiteCount - 1 });
      } else {
        whites.push(m);
        whiteCount++;
      }
    }
    return { whiteKeys: whites, blackKeys: blacks };
  }, [startMidi, endMidi]);

  if (!isOpen) return null;

  const outOfRangeNote = expectedNotes.find(
    (m) => m < startMidi || m > endMidi,
  );

  const handlePress = (midi: number) => {
    setPressedMidis((prev) => {
      const next = new Set(prev);
      next.add(midi);
      return next;
    });
    onNotePlay(midi);
  };

  const handleRelease = (midi: number) => {
    setPressedMidis((prev) => {
      if (!prev.has(midi)) return prev;
      const next = new Set(prev);
      next.delete(midi);
      return next;
    });
  };

  const getKeyVisual = (midi: number, isBlack: boolean) => {
    const isCorrect = correctFlashNotes.includes(midi);
    const isWrong = wrongFlashNotes.includes(midi);
    const isExpected = expectedNotes.includes(midi);
    const isPressed = pressedMidis.has(midi);
    const isRight = expectedRightNotes.includes(midi);
    const isLeft = expectedLeftNotes.includes(midi);

    if (isCorrect) {
      return {
        bg: isBlack ? "#16A34A" : "#22C55E",
        text: "#FFFFFF",
        ring: "#15803D",
      };
    }
    if (isWrong) {
      return {
        bg: isBlack ? "#DC2626" : "#EF4444",
        text: "#FFFFFF",
        ring: "#991B1B",
      };
    }
    if (isExpected) {
      return {
        bg: isBlack ? "#B88E1E" : "#D4AF37",
        text: "#0A0A0B",
        ring: "#D4AF37",
      };
    }
    if (isPressed) {
      return {
        bg: isBlack ? "#3A3A44" : "#E5DEC9",
        text: isBlack ? "#FFFFFF" : "#0A0A0B",
        ring: "transparent",
      };
    }
    return {
      bg: isBlack ? "#141418" : "#FFFFFF",
      text: isBlack ? "rgba(255,255,255,0.65)" : "#4A4A52",
      ring: "transparent",
      handBadge: isRight ? "R" : isLeft ? "L" : null,
    };
  };

  return (
    <div
      className="w-full rounded-2xl overflow-hidden shadow-lg"
      style={{
        backgroundColor: "#0E0E11",
        border: "1px solid rgba(212, 175, 55, 0.25)",
        color: "#F8F6F1",
      }}
    >
      {/* Top Toolbar */}
      <div
        className="flex items-center justify-between gap-2 px-3 sm:px-4 py-1.5"
        style={{
          backgroundColor: "#151519",
          borderBottom: "1px solid rgba(255,255,255,0.08)",
        }}
      >
        <div className="flex items-center gap-2">
          <Keyboard className="h-4 w-4 text-[#D4AF37]" />
          <span className="text-xs font-semibold text-white">Piano</span>
        </div>

        <div className="flex items-center gap-2">
          {expectedNotes.length > 0 && (
            <button
              type="button"
              onClick={() => {
                if (outOfRangeNote != null) {
                  setBaseOctave(
                    Math.max(1, Math.min(5, Math.floor(outOfRangeNote / 12) - 2)),
                  );
                }
              }}
              title={outOfRangeNote != null ? "Jump to note" : undefined}
              className={`rounded-full px-2.5 py-0.5 text-[11px] font-mono font-semibold ${
                outOfRangeNote != null ? "cursor-pointer" : "cursor-default"
              }`}
              style={{
                backgroundColor: "rgba(212,175,55,0.2)",
                color: "#E9D282",
                border: "1px solid rgba(212,175,55,0.45)",
              }}
            >
              {expectedNotes.map(midiToNoteName).join(" · ")}
            </button>
          )}

          <div className="flex items-center gap-1">
            <button
              type="button"
              onClick={() => setBaseOctave((o) => Math.max(1, o - 1))}
              disabled={baseOctave <= 1}
              aria-label="Octave down"
              className="h-7 w-7 rounded-lg flex items-center justify-center text-white disabled:opacity-35"
              style={{
                backgroundColor: "rgba(255,255,255,0.08)",
                border: "1px solid rgba(255,255,255,0.12)",
              }}
            >
              <ChevronLeft className="h-4 w-4" />
            </button>
            <span className="text-[11px] font-mono text-white/75 px-1">
              Oct {baseOctave}
            </span>
            <button
              type="button"
              onClick={() => setBaseOctave((o) => Math.min(5, o + 1))}
              disabled={baseOctave >= 5}
              aria-label="Octave up"
              className="h-7 w-7 rounded-lg flex items-center justify-center text-white disabled:opacity-35"
              style={{
                backgroundColor: "rgba(255,255,255,0.08)",
                border: "1px solid rgba(255,255,255,0.12)",
              }}
            >
              <ChevronRight className="h-4 w-4" />
            </button>
          </div>

          {onClose && (
            <button
              type="button"
              onClick={onClose}
              aria-label="Hide virtual piano"
              className="h-7 w-7 rounded-lg flex items-center justify-center text-white/70 hover:text-white"
              style={{ backgroundColor: "rgba(255,255,255,0.06)" }}
            >
              <X className="h-3.5 w-3.5" />
            </button>
          )}
        </div>
      </div>

      {/* Keyboard Bed */}
      <div className="p-2 sm:p-3 overflow-x-auto">
        <div
          className="relative mx-auto h-32 sm:h-36 min-w-[640px] select-none rounded-xl overflow-hidden"
          style={{
            backgroundColor: "#070709",
            border: "1px solid rgba(255,255,255,0.12)",
          }}
        >
          {/* White keys */}
          <div className="flex h-full w-full">
            {whiteKeys.map((midi) => {
              const vis = getKeyVisual(midi, false);
              const isPressed = pressedMidis.has(midi);
              const noteLabel = midiToNoteName(midi);
              const qwerty = QWERTY_MAP[midi];
              const isC = midi % 12 === 0;
              const isExpected = expectedNotes.includes(midi);

              return (
                <button
                  key={midi}
                  type="button"
                  onPointerDown={(e) => {
                    e.preventDefault();
                    handlePress(midi);
                  }}
                  onPointerUp={() => handleRelease(midi)}
                  onPointerLeave={() => handleRelease(midi)}
                  onPointerCancel={() => handleRelease(midi)}
                  aria-label={`Piano key ${noteLabel}`}
                  className="relative flex-1 h-full flex flex-col items-center justify-end pb-1.5 touch-none transition-colors"
                  style={{
                    backgroundColor: vis.bg,
                    borderRight: "1px solid #C9C4B8",
                    boxShadow: isPressed
                      ? "inset 0 4px 10px rgba(0,0,0,0.35)"
                      : isExpected
                        ? "inset 0 -4px 0 #99791D"
                        : "inset 0 -3px 0 rgba(0,0,0,0.08)",
                    transform: isPressed ? "translateY(1px)" : "none",
                  }}
                >
                  {qwerty && (
                    <span
                      className="text-[9px] font-mono mb-0.5 rounded px-1"
                      style={{
                        color: isExpected ? "#0A0A0B" : "#7A7A85",
                        backgroundColor: isExpected
                          ? "rgba(255,255,255,0.45)"
                          : "rgba(0,0,0,0.05)",
                      }}
                    >
                      {qwerty}
                    </span>
                  )}
                  <span
                    className="text-[10px] leading-none"
                    style={{
                      color: vis.text,
                      fontWeight: isC || isExpected ? 700 : 500,
                    }}
                  >
                    {isC || isExpected ? noteLabel : noteLabel.replace(/\d+/, "")}
                  </span>
                </button>
              );
            })}
          </div>

          {/* Black keys */}
          {blackKeys.map(({ midi, whiteIndexBefore }) => {
            const vis = getKeyVisual(midi, true);
            const isPressed = pressedMidis.has(midi);
            const totalWhite = whiteKeys.length;
            const leftPct = ((whiteIndexBefore + 0.66) / totalWhite) * 100;
            const widthPct = (0.66 / totalWhite) * 100;
            const qwerty = QWERTY_MAP[midi];
            const isExpected = expectedNotes.includes(midi);

            return (
              <button
                key={midi}
                type="button"
                onPointerDown={(e) => {
                  e.preventDefault();
                  e.stopPropagation();
                  handlePress(midi);
                }}
                onPointerUp={() => handleRelease(midi)}
                onPointerLeave={() => handleRelease(midi)}
                onPointerCancel={() => handleRelease(midi)}
                aria-label={`Piano key ${midiToNoteName(midi)}`}
                className="absolute top-0 z-10 h-[61%] rounded-b-md flex flex-col items-center justify-end pb-1.5 touch-none transition-colors"
                style={{
                  left: `${leftPct}%`,
                  width: `${widthPct}%`,
                  backgroundColor: vis.bg,
                  border: isExpected
                    ? "1.5px solid #F7E29B"
                    : "1px solid #000000",
                  boxShadow: isPressed
                    ? "inset 0 2px 6px rgba(0,0,0,0.6)"
                    : "0 3px 6px rgba(0,0,0,0.5)",
                }}
              >
                {qwerty && (
                  <span
                    className="text-[8px] font-mono leading-none"
                    style={{ color: isExpected ? "#0A0A0B" : "rgba(255,255,255,0.6)" }}
                  >
                    {qwerty}
                  </span>
                )}
              </button>
            );
          })}
        </div>
      </div>
    </div>
  );
}
