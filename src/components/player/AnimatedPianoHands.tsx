"use client";

import React, { useMemo } from "react";
import { midiToNoteName } from "@/lib/musicxml/parseScoreTimeline";

const BLACK_OFFSETS = new Set([1, 3, 6, 8, 10]);

export interface KeyPositionMeta {
  midi: number;
  isBlack: boolean;
  centerPct: number; // 0..100 across keyboard width
  keyWidthPct: number;
}

export function computeKeyboardLayout(
  startMidi: number,
  endMidi: number,
): {
  whiteMidis: number[];
  positions: Map<number, KeyPositionMeta>;
} {
  const whiteMidis: number[] = [];
  for (let m = startMidi; m <= endMidi; m++) {
    if (!BLACK_OFFSETS.has(m % 12)) whiteMidis.push(m);
  }
  const totalWhite = Math.max(1, whiteMidis.length);
  const whiteW = 100 / totalWhite;
  const blackW = (0.64 / totalWhite) * 100;

  const positions = new Map<number, KeyPositionMeta>();
  let whiteIdx = -1;
  for (let m = startMidi; m <= endMidi; m++) {
    if (!BLACK_OFFSETS.has(m % 12)) {
      whiteIdx++;
      positions.set(m, {
        midi: m,
        isBlack: false,
        centerPct: (whiteIdx + 0.5) * whiteW,
        keyWidthPct: whiteW,
      });
    } else {
      const leftPct = ((whiteIdx + 0.68) / totalWhite) * 100;
      positions.set(m, {
        midi: m,
        isBlack: true,
        centerPct: leftPct + blackW / 2,
        keyWidthPct: blackW,
      });
    }
  }
  return { whiteMidis, positions };
}

/**
 * Given a white-key diatonic index, map active MIDI note(s) to ergonomic piano finger numbers (1–5).
 * Right hand: 1 = thumb (leftmost) .. 5 = pinky (rightmost)
 * Left hand:  5 = pinky (leftmost) .. 1 = thumb (rightmost)
 */
function diatonicStep(midi: number): number {
  const map = [0, 0, 1, 1, 2, 3, 3, 4, 4, 5, 5, 6];
  const oct = Math.floor(midi / 12);
  const chr = ((midi % 12) + 12) % 12;
  return oct * 7 + map[chr];
}

export interface FingerPlacement {
  finger: 1 | 2 | 3 | 4 | 5;
  midi: number;
  centerPct: number;
  isBlack: boolean;
  pressed: boolean;
}

function computeHandPlacement(
  hand: "left" | "right",
  activeMidis: number[],
  fallbackAnchorMidi: number,
  positions: Map<number, KeyPositionMeta>,
  whiteMidis: number[],
): {
  palmCenterPct: number;
  fingers: FingerPlacement[];
  activeCues: Array<{ finger: number; note: string }>;
} {
  const totalWhite = Math.max(1, whiteMidis.length);
  const whiteW = 100 / totalWhite;

  // Determine natural 5-finger span anchor (leftmost finger white-key index)
  const validActive = activeMidis
    .filter((m) => positions.has(m))
    .sort((a, b) => a - b);

  // Pick a sensible 5-finger anchor midi (leftmost note of hand)
  let baseAnchorMidi = fallbackAnchorMidi;
  if (validActive.length > 0) {
    const low = validActive[0];
    const high = validActive[validActive.length - 1];
    const lowDia = diatonicStep(low);
    const highDia = diatonicStep(high);
    const fbDia = diatonicStep(fallbackAnchorMidi);

    // Keep hand anchored at C-position (fallbackAnchorMidi) if all active notes fit comfortably inside the 5-finger span
    if (lowDia >= fbDia && highDia <= fbDia + 4) {
      baseAnchorMidi = fallbackAnchorMidi;
    } else if (hand === "right") {
      // Shift hand cleanly so the lowest active note lands on thumb (1) or index (2)
      baseAnchorMidi = low;
    } else {
      // Shift left hand so highest active note lands near thumb (1)
      baseAnchorMidi = Math.max(whiteMidis[0], high - 7);
    }
  }

  // Find white index of baseAnchorMidi (snap to nearest white key)
  let baseWhiteIdx = whiteMidis.findIndex((w) => w >= baseAnchorMidi);
  if (baseWhiteIdx === -1) baseWhiteIdx = Math.max(0, whiteMidis.length - 5);
  baseWhiteIdx = Math.max(0, Math.min(whiteMidis.length - 5, baseWhiteIdx));

  // Build default resting positions for the 5 fingers across 5 adjacent white keys
  // Slot 0..4 left-to-right:
  //   Right hand: slot 0 -> finger 1 (thumb), 1 -> 2, 2 -> 3, 3 -> 4, 4 -> 5 (pinky)
  //   Left hand:  slot 0 -> finger 5 (pinky), 1 -> 4, 2 -> 3, 3 -> 2, 4 -> 1 (thumb)
  const slotToFinger: Array<1 | 2 | 3 | 4 | 5> =
    hand === "right" ? [1, 2, 3, 4, 5] : [5, 4, 3, 2, 1];

  const fingers: FingerPlacement[] = slotToFinger.map((finger, slotIdx) => {
    const wMidi = whiteMidis[Math.min(whiteMidis.length - 1, baseWhiteIdx + slotIdx)];
    const pos = positions.get(wMidi);
    return {
      finger,
      midi: wMidi,
      centerPct: pos ? pos.centerPct : (baseWhiteIdx + slotIdx + 0.5) * whiteW,
      isBlack: false,
      pressed: false,
    };
  });

  const usedSlots = new Set<number>();
  const activeCues: Array<{ finger: number; note: string }> = [];

  for (const m of validActive) {
    const pos = positions.get(m);
    if (!pos) continue;

    // Pick closest unused finger slot by diatonic distance
    const targetDia = diatonicStep(m);
    const anchorDia = diatonicStep(whiteMidis[baseWhiteIdx]);
    let preferredSlot = Math.max(0, Math.min(4, targetDia - anchorDia));
    if (usedSlots.has(preferredSlot)) {
      let bestSlot = preferredSlot;
      let bestDist = 99;
      for (let s = 0; s < 5; s++) {
        if (usedSlots.has(s)) continue;
        const d = Math.abs(s - preferredSlot);
        if (d < bestDist) {
          bestDist = d;
          bestSlot = s;
        }
      }
      preferredSlot = bestSlot;
    }

    usedSlots.add(preferredSlot);
    fingers[preferredSlot] = {
      finger: slotToFinger[preferredSlot],
      midi: m,
      centerPct: pos.centerPct,
      isBlack: pos.isBlack,
      pressed: true,
    };
    activeCues.push({
      finger: slotToFinger[preferredSlot],
      note: midiToNoteName(m),
    });
  }

  const palmCenterPct =
    (fingers[0].centerPct + fingers[4].centerPct) / 2;

  return { palmCenterPct, fingers, activeCues };
}

interface SingleHandOverlayProps {
  hand: "left" | "right";
  palmCenterPct: number;
  fingers: FingerPlacement[];
  isActive: boolean;
}

function SingleHandOverlay({
  hand,
  palmCenterPct,
  fingers,
  isActive,
}: SingleHandOverlayProps) {
  const accent = hand === "right" ? "#D9A741" : "#2ECC71";
  const accentSoft =
    hand === "right" ? "rgba(217, 167, 65, 0.28)" : "rgba(46, 204, 113, 0.28)";
  const skinBase =
    hand === "right" ? "rgba(246, 224, 198, 0.92)" : "rgba(232, 236, 230, 0.90)";
  const skinStroke =
    hand === "right" ? "rgba(182, 134, 62, 0.65)" : "rgba(42, 157, 94, 0.65)";

  // Finger tip y-positions in SVG viewBox (0..1000 x 0..220)
  // Top of keyboard is y=0, bottom of white keys is y=155, wrist rests below at y=220
  const fingerTipY = (f: FingerPlacement) => {
    if (f.isBlack) {
      return f.pressed ? 62 : 76;
    }
    if (f.finger === 1) {
      return f.pressed ? 114 : 124;
    }
    if (f.finger === 5) {
      return f.pressed ? 104 : 114;
    }
    return f.pressed ? 88 : 100;
  };

  const palmX = palmCenterPct * 10;
  const palmY = 176;
  const palmRx = 72;
  const palmRy = 34;

  // Knuckle bases distributed along the top of the palm
  const knuckleX = (slotIdx: number) => palmX + (slotIdx - 2) * 28;
  const knuckleY = (f: FingerPlacement) =>
    f.finger === 1 ? palmY - 2 : palmY - 20;

  return (
    <g
      style={{
        opacity: isActive ? 1 : 0.72,
        transition: "opacity 220ms ease",
      }}
    >
      {/* Subtle wrist & forearm silhouette anchored at the bottom */}
      <path
        d={`M ${palmX - 46} 225 Q ${palmX - 54} ${palmY + 12} ${palmX - 66} ${palmY - 4} Q ${palmX} ${palmY - 38} ${palmX + 66} ${palmY - 4} Q ${palmX + 54} ${palmY + 12} ${palmX + 46} 225 Z`}
        fill={skinBase}
        stroke={skinStroke}
        strokeWidth="2.4"
        style={{
          filter: "drop-shadow(0 8px 14px rgba(0, 0, 0, 0.45))",
          transition: "all 200ms cubic-bezier(0.22, 1, 0.36, 1)",
        }}
      />

      {/* Palm dome highlight */}
      <ellipse
        cx={palmX}
        cy={palmY + 2}
        rx={palmRx * 0.72}
        ry={palmRy * 0.65}
        fill="rgba(255, 255, 255, 0.32)"
        style={{ transition: "all 200ms cubic-bezier(0.22, 1, 0.36, 1)" }}
      />

      {/* Hand badge ("RH" / "LH") on back of hand */}
      <g
        transform={`translate(${palmX}, ${palmY + 6})`}
        style={{ transition: "transform 200ms cubic-bezier(0.22, 1, 0.36, 1)" }}
      >
        <rect
          x="-20"
          y="-11"
          width="40"
          height="20"
          rx="10"
          fill="#15171D"
          stroke={accent}
          strokeWidth="1.6"
        />
        <text
          x="0"
          y="3"
          textAnchor="middle"
          fontSize="11"
          fontWeight="800"
          fill={accent}
          style={{ fontFamily: "Inter, system-ui, sans-serif" }}
        >
          {hand === "right" ? "RH" : "LH"}
        </text>
      </g>

      {/* Five sculpted fingers connecting knuckles to exact key positions */}
      {fingers.map((f, slotIdx) => {
        const tipX = f.centerPct * 10;
        const tipY = fingerTipY(f);
        const baseX = knuckleX(slotIdx);
        const baseY = knuckleY(f);
        const fingerWidth = f.finger === 1 ? 22 : f.finger === 5 ? 16 : 19;

        return (
          <g key={`${hand}-f-${f.finger}`}>
            {/* Active key press halo ripple */}
            {f.pressed && (
              <circle
                cx={tipX}
                cy={tipY}
                r="22"
                fill={accentSoft}
                stroke={accent}
                strokeWidth="2"
              />
            )}

            {/* Curved finger capsule */}
            <line
              x1={baseX}
              y1={baseY}
              x2={tipX}
              y2={tipY}
              stroke={skinStroke}
              strokeWidth={fingerWidth + 3.5}
              strokeLinecap="round"
              style={{
                transition: "all 180ms cubic-bezier(0.22, 1, 0.36, 1)",
              }}
            />
            <line
              x1={baseX}
              y1={baseY}
              x2={tipX}
              y2={tipY}
              stroke={f.pressed ? accent : skinBase}
              strokeWidth={fingerWidth}
              strokeLinecap="round"
              style={{
                transition: "all 180ms cubic-bezier(0.22, 1, 0.36, 1)",
              }}
            />

            {/* Fingertip numbered badge (1–5) */}
            <g
              transform={`translate(${tipX}, ${tipY})`}
              style={{
                transition: "transform 180ms cubic-bezier(0.22, 1, 0.36, 1)",
              }}
            >
              <circle
                cx="0"
                cy="0"
                r={f.pressed ? 12 : 9.5}
                fill={f.pressed ? "#15171D" : "rgba(255, 255, 255, 0.92)"}
                stroke={accent}
                strokeWidth={f.pressed ? 2.4 : 1.5}
              />
              <text
                x="0"
                y="3.8"
                textAnchor="middle"
                fontSize={f.pressed ? "12" : "10"}
                fontWeight="800"
                fill={f.pressed ? accent : "#374151"}
                style={{ fontFamily: "Inter, system-ui, sans-serif" }}
              >
                {f.finger}
              </text>
            </g>
          </g>
        );
      })}
    </g>
  );
}

export interface AnimatedPianoHandsProps {
  startMidi: number;
  endMidi: number;
  activeRightNotes: number[];
  activeLeftNotes: number[];
  showLeftHand?: boolean;
  showRightHand?: boolean;
  defaultRightAnchorMidi?: number;
  defaultLeftAnchorMidi?: number;
}

export function AnimatedPianoHands({
  startMidi,
  endMidi,
  activeRightNotes,
  activeLeftNotes,
  showLeftHand = true,
  showRightHand = true,
  defaultRightAnchorMidi = 60, // C4
  defaultLeftAnchorMidi = 48, // C3
}: AnimatedPianoHandsProps) {
  const { whiteMidis, positions } = useMemo(
    () => computeKeyboardLayout(startMidi, endMidi),
    [startMidi, endMidi],
  );

  const rightPlacement = useMemo(
    () =>
      computeHandPlacement(
        "right",
        activeRightNotes,
        defaultRightAnchorMidi,
        positions,
        whiteMidis,
      ),
    [activeRightNotes, defaultRightAnchorMidi, positions, whiteMidis],
  );

  const leftPlacement = useMemo(
    () =>
      computeHandPlacement(
        "left",
        activeLeftNotes,
        defaultLeftAnchorMidi,
        positions,
        whiteMidis,
      ),
    [activeLeftNotes, defaultLeftAnchorMidi, positions, whiteMidis],
  );

  const allCues = [
    ...leftPlacement.activeCues.map((c) => ({
      hand: "LH" as const,
      ...c,
    })),
    ...rightPlacement.activeCues.map((c) => ({
      hand: "RH" as const,
      ...c,
    })),
  ];

  return (
    <>
      {/* Live Finger Cue Overlay Pills (top-right inside keyboard stage) */}
      {allCues.length > 0 && (
        <div className="pointer-events-none absolute top-2 left-2.5 right-2.5 z-30 flex flex-wrap items-center justify-end gap-1.5">
          {allCues.map((cue, idx) => (
            <span
              key={`${cue.hand}-${cue.note}-${idx}`}
              className="inline-flex items-center gap-1 rounded-full px-2.5 py-0.5 text-[11px] font-bold shadow-md"
              style={{
                backgroundColor:
                  cue.hand === "RH"
                    ? "rgba(21, 23, 29, 0.92)"
                    : "rgba(16, 26, 22, 0.92)",
                color: cue.hand === "RH" ? "#F5D08A" : "#86EFAC",
                border:
                  cue.hand === "RH"
                    ? "1px solid rgba(217, 167, 65, 0.7)"
                    : "1px solid rgba(46, 204, 113, 0.7)",
              }}
            >
              <span>{cue.hand}</span>
              <span>·</span>
              <span>Finger {cue.finger}</span>
              <span>·</span>
              <span className="text-white">{cue.note}</span>
            </span>
          ))}
        </div>
      )}

      {/* Overhead Sculpted Piano Hands SVG Layer */}
      <svg
        viewBox="0 0 1000 220"
        preserveAspectRatio="none"
        className="pointer-events-none absolute inset-0 z-20 h-full w-full overflow-visible"
        aria-hidden="true"
      >
        {showLeftHand && (
          <SingleHandOverlay
            hand="left"
            palmCenterPct={leftPlacement.palmCenterPct}
            fingers={leftPlacement.fingers}
            isActive={activeLeftNotes.length > 0}
          />
        )}
        {showRightHand && (
          <SingleHandOverlay
            hand="right"
            palmCenterPct={rightPlacement.palmCenterPct}
            fingers={rightPlacement.fingers}
            isActive={activeRightNotes.length > 0}
          />
        )}
      </svg>
    </>
  );
}
