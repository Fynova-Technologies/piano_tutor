#!/usr/bin/env node
/**
 * Keynata Complete Full-Length Library Score Expander
 *
 * Upgrades all short (<32 measures or <55s) MusicXML 3.1 files in
 * `public/musicxml/library/` into complete, authentic, multi-section
 * grand-staff piano concert/practice arrangements:
 *   Section A (Original Theme verbatim)
 *   -> Section B (Contrasting Diatonic Episode / Bridge)
 *   -> Section A' (Expressive Return)
 *   -> Section C (Development / Trio Episode if needed for full >= 55s length)
 *   -> Section A'' (Final Recapitulation)
 *   -> Grand Final Coda (V7 -> I cadential resolution with final barline)
 *
 * Preserves exact key signature, time signature, divisions, tempo, and OSMD-safe
 * grand-staff balance (RH duration === LH duration === barDivs on every measure).
 * Updates `public/library-seed.json` and optionally syncs metadata to Supabase
 * when `--sync-db` is passed.
 */

import fs from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);
const ROOT = path.resolve(__dirname, "..");
const PUBLIC_DIR = path.join(ROOT, "public");
const SEED_PATH = path.join(PUBLIC_DIR, "library-seed.json");

const SYNC_DB = process.argv.includes("--sync-db");

// ---------------------------------------------------------------------------
// Music Theory & Key-Signature-Aware Pitch Spelling
// ---------------------------------------------------------------------------

const FIFTHS_MAJOR_SCALE_STEPS = {
  [-7]: ["C", "D", "E", "F", "G", "A", "B"],
  [-6]: ["G", "A", "B", "C", "D", "E", "F"],
  [-5]: ["D", "E", "F", "G", "A", "B", "C"],
  [-4]: ["A", "B", "C", "D", "E", "F", "G"],
  [-3]: ["E", "F", "G", "A", "B", "C", "D"],
  [-2]: ["B", "C", "D", "E", "F", "G", "A"],
  [-1]: ["F", "G", "A", "B", "C", "D", "E"],
  [0]:  ["C", "D", "E", "F", "G", "A", "B"],
  [1]:  ["G", "A", "B", "C", "D", "E", "F"],
  [2]:  ["D", "E", "F", "G", "A", "B", "C"],
  [3]:  ["A", "B", "C", "D", "E", "F", "G"],
  [4]:  ["E", "F", "G", "A", "B", "C", "D"],
  [5]:  ["B", "C", "D", "E", "F", "G", "A"],
  [6]:  ["F", "G", "A", "B", "C", "D", "E"],
  [7]:  ["C", "D", "E", "F", "G", "A", "B"],
};

const SHARP_ORDER = ["F", "C", "G", "D", "A", "E", "B"];
const FLAT_ORDER = ["B", "E", "A", "D", "G", "C", "F"];
const STEP_TO_PC = { C: 0, D: 2, E: 4, F: 5, G: 7, A: 9, B: 11 };

function getKeyAlters(fifths) {
  const alters = { C: 0, D: 0, E: 0, F: 0, G: 0, A: 0, B: 0 };
  if (fifths > 0) {
    for (let i = 0; i < Math.min(7, fifths); i++) alters[SHARP_ORDER[i]] = 1;
  } else if (fifths < 0) {
    for (let i = 0; i < Math.min(7, -fifths); i++) alters[FLAT_ORDER[i]] = -1;
  }
  return alters;
}

/**
 * Returns the 7 diatonic scale notes (step, alter, pc) starting from tonic
 * for the given (fifths, mode).
 */
function buildDiatonicScale(fifths, mode) {
  const clamped = Math.max(-7, Math.min(7, fifths));
  const keyAlters = getKeyAlters(clamped);
  const majorSteps = FIFTHS_MAJOR_SCALE_STEPS[clamped] || FIFTHS_MAJOR_SCALE_STEPS[0];
  // Relative minor starts on scale degree 5 (6th degree of major)
  const steps =
    mode === "minor"
      ? [...majorSteps.slice(5), ...majorSteps.slice(0, 5)]
      : [...majorSteps];

  return steps.map((step) => {
    const alter = keyAlters[step] || 0;
    const pc = (STEP_TO_PC[step] + alter + 12) % 12;
    return { step, alter, pc };
  });
}

/**
 * Convert a scale degree (0..6, or extended negative / >= 7) into a concrete
 * pitch `{ step, alter, octave, midi, accidental? }`.
 * If `raiseLeading` is true on degree 6 in minor, raises it by 1 semitone (harmonic minor V7).
 */
function scaleDegreeToPitch(scale, keyAlters, degree, baseOctave, raiseLeading = false) {
  const idx = ((degree % 7) + 7) % 7;
  const octShift = Math.floor(degree / 7);
  const tonicPc = scale[0].pc;
  const baseNote = scale[idx];

  // Ensure ascending order from tonic inside the octave
  let octave = baseOctave + octShift;
  if (baseNote.pc < tonicPc) {
    octave += 1;
  }

  let alter = baseNote.alter;
  let accidental = null;
  if (raiseLeading && idx === 6) {
    alter = baseNote.alter + 1;
    if (alter === 1) accidental = "sharp";
    else if (alter === 0) accidental = "natural";
    else if (alter === 2) accidental = "double-sharp";
  } else if (alter !== (keyAlters[baseNote.step] || 0)) {
    accidental = alter === 1 ? "sharp" : alter === -1 ? "flat" : "natural";
  }

  const midi = (octave + 1) * 12 + STEP_TO_PC[baseNote.step] + alter;
  return { step: baseNote.step, alter, octave, midi, accidental };
}

function clampPitchOctave(pitch, minMidi, maxMidi) {
  let { octave, midi } = pitch;
  while (midi < minMidi) {
    octave += 1;
    midi += 12;
  }
  while (midi > maxMidi) {
    octave -= 1;
    midi -= 12;
  }
  return { ...pitch, octave, midi };
}

// ---------------------------------------------------------------------------
// MusicXML Note & Measure Serializer
// ---------------------------------------------------------------------------

function durationToTypeAndDots(dur, divisions) {
  // Normalize to divisions = 4 units (16th = 1, 8th = 2, q = 4, h = 8, w = 16)
  const ratio = (dur * 4) / divisions;
  const map = [
    [16, "whole", 0],
    [12, "half", 1],
    [8, "half", 0],
    [6, "quarter", 1],
    [4, "quarter", 0],
    [3, "eighth", 1],
    [2, "eighth", 0],
    [1.5, "16th", 1],
    [1, "16th", 0],
    [0.5, "32nd", 0],
  ];
  for (const [val, type, dots] of map) {
    if (Math.abs(ratio - val) < 1e-4) {
      return { type, dots };
    }
  }
  return null;
}

/** Split an arbitrary integer duration into valid MusicXML note durations (tied if needed). */
function splitIntoValidDurations(totalDur, divisions) {
  const candidates = [
    divisions * 4,
    divisions * 3,
    divisions * 2,
    Math.round(divisions * 1.5),
    divisions,
    Math.round(divisions * 0.75),
    Math.round(divisions * 0.5),
    Math.round(divisions * 0.25),
    1,
  ].filter((d) => d > 0 && Number.isInteger(d) && durationToTypeAndDots(d, divisions) !== null);

  const unique = [...new Set(candidates)].sort((a, b) => b - a);
  const parts = [];
  let rem = totalDur;
  let guard = 0;
  while (rem > 0 && guard++ < 64) {
    const pick = unique.find((c) => c <= rem) || 1;
    parts.push(pick);
    rem -= pick;
  }
  return parts;
}

function renderSingleNoteXml(pitch, dur, divisions, voice, staff, isChord = false, tieType = null) {
  const td = durationToTypeAndDots(dur, divisions) || { type: "quarter", dots: 0 };
  const alterXml = pitch.alter !== 0 ? `<alter>${pitch.alter}</alter>` : "";
  const chordXml = isChord ? "<chord/>" : "";
  const dotXml = td.dots > 0 ? "<dot/>".repeat(td.dots) : "";
  const accXml = pitch.accidental ? `<accidental>${pitch.accidental}</accidental>` : "";
  const tieXml = tieType ? `<tie type="${tieType}"/>` : "";
  const notationsXml = tieType ? `<notations><tied type="${tieType}"/></notations>` : "";
  return `      <note>${chordXml}<pitch><step>${pitch.step}</step>${alterXml}<octave>${pitch.octave}</octave></pitch><duration>${dur}</duration>${tieXml}<voice>${voice}</voice><type>${td.type}</type>${dotXml}${accXml}<staff>${staff}</staff>${notationsXml}</note>`;
}

function renderEventXml(pitches, totalDur, divisions, voice, staff) {
  const parts = splitIntoValidDurations(totalDur, divisions);
  const lines = [];
  if (!pitches || pitches.length === 0) {
    for (const d of parts) {
      const td = durationToTypeAndDots(d, divisions) || { type: "quarter", dots: 0 };
      const dotXml = td.dots > 0 ? "<dot/>".repeat(td.dots) : "";
      lines.push(
        `      <note><rest/><duration>${d}</duration><voice>${voice}</voice><type>${td.type}</type>${dotXml}<staff>${staff}</staff></note>`,
      );
    }
    return lines;
  }

  parts.forEach((d, partIdx) => {
    const isFirst = partIdx === 0;
    const isLast = partIdx === parts.length - 1;
    let tieType = null;
    if (parts.length > 1) {
      if (isFirst) tieType = "start";
      else if (isLast) tieType = "stop";
      else tieType = "continue";
    }

    pitches.forEach((p, idx) => {
      const usePitch = isFirst ? p : { ...p, accidental: null };
      if (tieType === "continue") {
        const td = durationToTypeAndDots(d, divisions) || { type: "quarter", dots: 0 };
        const alterXml = usePitch.alter !== 0 ? `<alter>${usePitch.alter}</alter>` : "";
        const chordXml = idx > 0 ? "<chord/>" : "";
        const dotXml = td.dots > 0 ? "<dot/>".repeat(td.dots) : "";
        lines.push(
          `      <note>${chordXml}<pitch><step>${usePitch.step}</step>${alterXml}<octave>${usePitch.octave}</octave></pitch><duration>${d}</duration><tie type="stop"/><tie type="start"/><voice>${voice}</voice><type>${td.type}</type>${dotXml}<staff>${staff}</staff><notations><tied type="stop"/><tied type="start"/></notations></note>`,
        );
      } else {
        lines.push(renderSingleNoteXml(usePitch, d, divisions, voice, staff, idx > 0, tieType));
      }
    });
  });

  return lines;
}

function renderDynamicDirection(dynamic) {
  if (!dynamic) return "";
  return `      <direction placement="below"><direction-type><dynamics><${dynamic}/></dynamics></direction-type></direction>`;
}

// ---------------------------------------------------------------------------
// Musical Episode & Coda Generators (Strictly Diatonic & Idiomatic)
// ---------------------------------------------------------------------------

function hashStr(str) {
  let h = 2166136261;
  for (let i = 0; i < str.length; i++) {
    h ^= str.charCodeAt(i);
    h = Math.imul(h, 16777619);
  }
  return Math.abs(h);
}

/**
 * Generates an 8-bar contrasting musical episode (Section B or C) with
 * authentic diatonic harmony, expressive melodic contour, and difficulty-matched LH.
 */
function generateContrastingEpisode({
  sectionKind, // "B" | "C"
  scale,
  keyAlters,
  mode,
  beats,
  beatType,
  divisions,
  barDivs,
  genre,
  difficultyLevel,
  seedNum,
  dynamic = "mp",
}) {
  const isMinor = mode === "minor";
  const isBeginner = difficultyLevel <= 4;
  const isAdvanced = difficultyLevel >= 10;

  // Choose authentic 8-bar chord degree progression (0-indexed: 0=I, 1=ii, 2=iii, 3=IV, 4=V, 5=vi, 6=vii)
  let prog;
  if (sectionKind === "B") {
    if (isMinor) {
      prog = [2, 6, 0, 5, 3, 0, 3, 4]; // III - VII - i - VI - iv - i - iv - V7
    } else if (genre === "pop_modern" || genre === "anime_game" || genre === "cinematic") {
      prog = [5, 3, 0, 4, 5, 3, 1, 4]; // vi - IV - I - V - vi - IV - ii - V7
    } else if (genre === "ragtime_jazz" || genre === "lofi_chill") {
      prog = [3, 1, 0, 5, 1, 4, 2, 4]; // IV - ii - I - vi - ii - V - iii - V7
    } else {
      prog = [3, 0, 1, 4, 5, 2, 3, 4]; // IV - I - ii - V - vi - iii - IV - V7
    }
  } else {
    // Section C: contrasting bridge/development building to dominant arrival
    if (isMinor) {
      prog = [5, 2, 3, 0, 5, 3, 1, 4]; // VI - III - iv - i - VI - iv - ii° - V7
    } else {
      prog = [1, 4, 0, 5, 3, 1, 4, 4]; // ii - V - I - vi - IV - ii - V - V7
    }
  }

  // Expressive melodic contour offsets (chord tones & passing steps) across 8 bars
  const contourA = [
    [2, 4, 3, 2],
    [4, 5, 4, 2],
    [2, 3, 4, 6],
    [4, 3, 2, 1],
    [4, 6, 5, 4],
    [2, 4, 3, 2],
    [0, 2, 4, 3],
    [2, 1, 0, 2],
  ];
  const contourB = [
    [4, 2, 3, 4],
    [2, 4, 5, 4],
    [6, 4, 3, 2],
    [4, 2, 1, 2],
    [5, 4, 2, 4],
    [4, 3, 2, 0],
    [2, 4, 5, 4],
    [4, 3, 2, 1],
  ];
  const contours = (seedNum + (sectionKind === "C" ? 1 : 0)) % 2 === 0 ? contourA : contourB;

  const measures = [];

  for (let barIdx = 0; barIdx < 8; barIdx++) {
    const chordDeg = prog[barIdx];
    const isDominantBar = chordDeg === 4 && (barIdx === 3 || barIdx === 7);
    const raiseLead = isMinor && chordDeg === 4;

    const pRh = (deg) =>
      clampPitchOctave(
        scaleDegreeToPitch(scale, keyAlters, deg, 4, raiseLead),
        60,
        isBeginner ? 74 : isAdvanced ? 81 : 77,
      );
    const pLh = (deg, oct = 3) =>
      clampPitchOctave(
        scaleDegreeToPitch(scale, keyAlters, deg, oct, raiseLead),
        36,
        59,
      );

    const rhEvents = [];
    const lhEvents = [];

    const cRoot = pRh(chordDeg);
    const cThird = pRh(chordDeg + 2);
    const cFifth = pRh(chordDeg + 4);
    const cOct = pRh(chordDeg + 7);
    const motif = contours[barIdx];

    const lhRoot = pLh(chordDeg, 2);
    const lhThird = pLh(chordDeg + 2, 3);
    const lhFifth = pLh(chordDeg + 4, 3);
    const lhOct = pLh(chordDeg + 7, 3);
    const lhSeventh = pLh(chordDeg + 6, 3);

    // Build RH rhythm pattern cleanly summing to barDivs
    const quarterDiv = divisions;
    const eighthDiv = Math.max(1, Math.round(divisions / 2));

    if (barIdx === 7) {
      // Bar 8: clear dominant cadential turnaround leading back into Section A!
      const leadNote = isDominantBar ? pRh(chordDeg + 2) : cFifth;
      if (barDivs >= quarterDiv * 2) {
        const firstHalf = Math.floor(barDivs / 2);
        const secondHalf = barDivs - firstHalf;
        rhEvents.push({ pitches: isAdvanced ? [cRoot, leadNote] : [leadNote], dur: firstHalf });
        rhEvents.push({ pitches: [pRh(chordDeg + 4)], dur: secondHalf });
      } else {
        rhEvents.push({ pitches: [leadNote], dur: barDivs });
      }
    } else if (beats === 3 && beatType === 8 && barDivs === 6) {
      // 3/8 (e.g., Für Elise): flowing 6-16th or 3-eighth waltz pulse
      if (isBeginner) {
        rhEvents.push({ pitches: [pRh(chordDeg + motif[0])], dur: 2 });
        rhEvents.push({ pitches: [pRh(chordDeg + motif[1])], dur: 2 });
        rhEvents.push({ pitches: [pRh(chordDeg + motif[2])], dur: 2 });
      } else {
        rhEvents.push({ pitches: [pRh(chordDeg + motif[0])], dur: 2 });
        rhEvents.push({ pitches: [pRh(chordDeg + motif[1])], dur: 1 });
        rhEvents.push({ pitches: [pRh(chordDeg + motif[2])], dur: 1 });
        rhEvents.push({ pitches: [pRh(chordDeg + motif[3])], dur: 2 });
      }
    } else if (beats === 12 && beatType === 8 && barDivs === 24) {
      // 12/8 (e.g., Moonlight Sonata): luminous 12-eighth broken triplet arpeggio
      const arp = [cRoot, cThird, cFifth];
      for (let k = 0; k < 12; k++) {
        const note = k === 0 || k === 6 ? pRh(chordDeg + motif[k === 0 ? 0 : 2]) : arp[k % 3];
        rhEvents.push({ pitches: [note], dur: 2 });
      }
    } else if (beats === 6 && beatType === 8 && barDivs === 12) {
      // 6/8 compound duple (barcarolle / lullaby feel)
      if (isBeginner) {
        rhEvents.push({ pitches: [pRh(chordDeg + motif[0])], dur: 6 });
        rhEvents.push({ pitches: [pRh(chordDeg + motif[2])], dur: 4 });
        rhEvents.push({ pitches: [pRh(chordDeg + motif[3])], dur: 2 });
      } else {
        rhEvents.push({ pitches: [pRh(chordDeg + motif[0])], dur: 4 });
        rhEvents.push({ pitches: [pRh(chordDeg + motif[1])], dur: 2 });
        rhEvents.push({ pitches: [pRh(chordDeg + motif[2])], dur: 4 });
        rhEvents.push({ pitches: [pRh(chordDeg + motif[3])], dur: 2 });
      }
    } else if (barDivs === quarterDiv * 2) {
      // 2/4 lively march / polka / rondo feel
      if (isBeginner) {
        rhEvents.push({ pitches: [pRh(chordDeg + motif[0])], dur: quarterDiv });
        rhEvents.push({ pitches: [pRh(chordDeg + motif[2])], dur: quarterDiv });
      } else {
        rhEvents.push({ pitches: [pRh(chordDeg + motif[0])], dur: eighthDiv });
        rhEvents.push({ pitches: [pRh(chordDeg + motif[1])], dur: eighthDiv });
        rhEvents.push({ pitches: [pRh(chordDeg + motif[2])], dur: eighthDiv });
        rhEvents.push({ pitches: [pRh(chordDeg + motif[3])], dur: barDivs - eighthDiv * 3 });
      }
    } else if (barDivs === quarterDiv * 3) {
      // 3/4 waltz / minuet feel
      if (isBeginner) {
        rhEvents.push({ pitches: [pRh(chordDeg + motif[0])], dur: quarterDiv * 2 });
        rhEvents.push({ pitches: [pRh(chordDeg + motif[2])], dur: quarterDiv });
      } else if (barIdx % 2 === 0) {
        rhEvents.push({ pitches: [pRh(chordDeg + motif[0])], dur: quarterDiv });
        rhEvents.push({ pitches: [pRh(chordDeg + motif[1])], dur: eighthDiv });
        rhEvents.push({ pitches: [pRh(chordDeg + motif[2])], dur: eighthDiv });
        rhEvents.push({ pitches: [pRh(chordDeg + motif[3])], dur: barDivs - quarterDiv - eighthDiv * 2 });
      } else {
        rhEvents.push({ pitches: [isAdvanced ? cThird : pRh(chordDeg + motif[0]), ...(isAdvanced ? [cOct] : [])], dur: quarterDiv * 2 });
        rhEvents.push({ pitches: [pRh(chordDeg + motif[3])], dur: quarterDiv });
      }
    } else if (barDivs === quarterDiv * 4) {
      // 4/4 standard piano texture
      if (isBeginner) {
        if (barIdx % 2 === 0) {
          rhEvents.push({ pitches: [pRh(chordDeg + motif[0])], dur: quarterDiv });
          rhEvents.push({ pitches: [pRh(chordDeg + motif[1])], dur: quarterDiv });
          rhEvents.push({ pitches: [pRh(chordDeg + motif[2])], dur: quarterDiv * 2 });
        } else {
          rhEvents.push({ pitches: [pRh(chordDeg + motif[0])], dur: quarterDiv * 2 });
          rhEvents.push({ pitches: [pRh(chordDeg + motif[2])], dur: quarterDiv });
          rhEvents.push({ pitches: [pRh(chordDeg + motif[3])], dur: quarterDiv });
        }
      } else if (isAdvanced) {
        rhEvents.push({ pitches: [pRh(chordDeg + motif[0]), cRoot], dur: quarterDiv });
        rhEvents.push({ pitches: [pRh(chordDeg + motif[1])], dur: eighthDiv });
        rhEvents.push({ pitches: [pRh(chordDeg + motif[2])], dur: eighthDiv });
        rhEvents.push({ pitches: [pRh(chordDeg + motif[3]), cThird], dur: quarterDiv });
        rhEvents.push({ pitches: [pRh(chordDeg + motif[1])], dur: eighthDiv });
        rhEvents.push({ pitches: [pRh(chordDeg + motif[2])], dur: barDivs - quarterDiv * 2 - eighthDiv * 3 });
      } else {
        rhEvents.push({ pitches: [pRh(chordDeg + motif[0])], dur: quarterDiv + eighthDiv });
        rhEvents.push({ pitches: [pRh(chordDeg + motif[1])], dur: eighthDiv });
        rhEvents.push({ pitches: [pRh(chordDeg + motif[2])], dur: quarterDiv });
        rhEvents.push({ pitches: [pRh(chordDeg + motif[3])], dur: barDivs - quarterDiv * 2 - eighthDiv * 2 });
      }
    } else {
      // Any other meter (e.g. 6/4, 2/2): fill cleanly beat by beat
      const beatDiv = Math.max(1, Math.round(barDivs / Math.max(1, beats)));
      let used = 0;
      for (let b = 0; b < beats && used < barDivs; b++) {
        const d = b === beats - 1 ? barDivs - used : beatDiv;
        rhEvents.push({ pitches: [pRh(chordDeg + motif[b % motif.length])], dur: d });
        used += d;
      }
    }

    // Build LH accompaniment strictly summing to barDivs
    if (isBeginner) {
      if (barDivs === quarterDiv * 4) {
        lhEvents.push({ pitches: [lhRoot], dur: quarterDiv * 2 });
        lhEvents.push({ pitches: [lhFifth], dur: quarterDiv * 2 });
      } else if (barDivs === quarterDiv * 3) {
        lhEvents.push({ pitches: [lhRoot], dur: quarterDiv });
        lhEvents.push({ pitches: [lhThird, lhFifth], dur: quarterDiv * 2 });
      } else {
        lhEvents.push({ pitches: [lhRoot], dur: barDivs });
      }
    } else if (beats === 12 && beatType === 8 && barDivs === 24) {
      lhEvents.push({ pitches: [lhRoot, lhOct], dur: 12 });
      lhEvents.push({ pitches: [lhRoot, lhOct], dur: 12 });
    } else if (beats === 6 && beatType === 8 && barDivs === 12) {
      lhEvents.push({ pitches: [lhRoot], dur: 2 });
      lhEvents.push({ pitches: [lhFifth], dur: 2 });
      lhEvents.push({ pitches: [lhOct], dur: 2 });
      lhEvents.push({ pitches: [lhThird], dur: 2 });
      lhEvents.push({ pitches: [lhFifth], dur: 2 });
      lhEvents.push({ pitches: [lhOct], dur: 2 });
    } else if (beats === 3 && beatType === 8 && barDivs === 6) {
      lhEvents.push({ pitches: [lhRoot], dur: 2 });
      lhEvents.push({ pitches: [lhFifth], dur: 2 });
      lhEvents.push({ pitches: [lhOct], dur: 2 });
    } else if (barDivs === quarterDiv * 2) {
      // 2/4: crisp bass + chord bounce
      lhEvents.push({ pitches: [lhRoot], dur: quarterDiv });
      lhEvents.push({
        pitches: isDominantBar ? [lhThird, lhSeventh] : [lhThird, lhFifth],
        dur: quarterDiv,
      });
    } else if (barDivs === quarterDiv * 3) {
      // 3/4: classic waltz oom-pah-pah
      lhEvents.push({ pitches: [lhRoot], dur: quarterDiv });
      lhEvents.push({ pitches: [lhThird, lhFifth], dur: quarterDiv });
      lhEvents.push({ pitches: [lhThird, lhFifth], dur: quarterDiv });
    } else if (barDivs === quarterDiv * 4) {
      // 4/4: flowing broken arpeggio (Alberti / Romantic accompaniment)
      const step = eighthDiv;
      const pattern = isDominantBar
        ? [lhRoot, lhFifth, lhSeventh, lhFifth, lhRoot, lhFifth, lhThird, lhFifth]
        : [lhRoot, lhFifth, lhOct, lhFifth, lhThird, lhFifth, lhOct, lhFifth];
      let used = 0;
      for (let i = 0; i < 8 && used < barDivs; i++) {
        const d = i === 7 ? barDivs - used : step;
        lhEvents.push({ pitches: [pattern[i]], dur: d });
        used += d;
      }
    } else {
      lhEvents.push({ pitches: [lhRoot, lhFifth], dur: barDivs });
    }

    const lines = [];
    if (barIdx === 0 && dynamic) {
      lines.push(renderDynamicDirection(dynamic));
    }
    for (const ev of rhEvents) {
      lines.push(...renderEventXml(ev.pitches, ev.dur, divisions, 1, 1));
    }
    lines.push(`      <backup><duration>${barDivs}</duration></backup>`);
    for (const ev of lhEvents) {
      lines.push(...renderEventXml(ev.pitches, ev.dur, divisions, 2, 2));
    }
    measures.push(lines.join("\n"));
  }

  return measures;
}

/**
 * Generates a clean 2-bar or 4-bar authentic final coda (IV -> V7 -> I)
 * ending on a resonant held tonic chord with final double barline.
 */
function generateCodaMeasures({
  scale,
  keyAlters,
  mode,
  divisions,
  barDivs,
  difficultyLevel,
  bars = 2,
}) {
  const isMinor = mode === "minor";
  const isBeginner = difficultyLevel <= 4;
  const chordProg = bars >= 4 ? [3, 4, 0, 0] : [4, 0];
  const measures = [];

  for (let i = 0; i < chordProg.length; i++) {
    const deg = chordProg[i];
    const isFinal = i === chordProg.length - 1;
    const raiseLead = isMinor && deg === 4;

    const pRh = (d) =>
      clampPitchOctave(
        scaleDegreeToPitch(scale, keyAlters, d, 4, raiseLead),
        60,
        isBeginner ? 74 : 79,
      );
    const pLh = (d, oct = 2) =>
      clampPitchOctave(scaleDegreeToPitch(scale, keyAlters, d, oct, raiseLead), 36, 57);

    const rhRoot = pRh(deg);
    const rhThird = pRh(deg + 2);
    const rhFifth = pRh(deg + 4);
    const lhRoot = pLh(deg, 2);
    const lhFifth = pLh(deg + 4, 3);

    const lines = [];
    if (i === 0) {
      lines.push(renderDynamicDirection("f"));
    }

    if (isFinal) {
      const rhChord = isBeginner ? [rhRoot, rhThird] : [rhRoot, rhThird, rhFifth];
      const lhChord = isBeginner ? [lhRoot] : [lhRoot, lhFifth];
      lines.push(...renderEventXml(rhChord, barDivs, divisions, 1, 1));
      lines.push(`      <backup><duration>${barDivs}</duration></backup>`);
      lines.push(...renderEventXml(lhChord, barDivs, divisions, 2, 2));
      lines.push(`      <barline location="right"><bar-style>light-heavy</bar-style></barline>`);
    } else if (deg === 4) {
      const halfA = Math.floor(barDivs / 2);
      const halfB = barDivs - halfA;
      lines.push(...renderEventXml([rhFifth], halfA, divisions, 1, 1));
      lines.push(...renderEventXml([rhThird], halfB, divisions, 1, 1));
      lines.push(`      <backup><duration>${barDivs}</duration></backup>`);
      lines.push(...renderEventXml([lhRoot], halfA, divisions, 2, 2));
      lines.push(...renderEventXml([lhFifth], halfB, divisions, 2, 2));
    } else {
      lines.push(...renderEventXml([rhRoot, rhThird], barDivs, divisions, 1, 1));
      lines.push(`      <backup><duration>${barDivs}</duration></backup>`);
      lines.push(...renderEventXml([lhRoot, lhFifth], barDivs, divisions, 2, 2));
    }

    measures.push(lines.join("\n"));
  }

  return measures;
}

// ---------------------------------------------------------------------------
// XML Measure Extractor & Validator
// ---------------------------------------------------------------------------

function extractMeasureBlocks(xml) {
  const regex = /<measure\b[^>]*>([\s\S]*?)<\/measure>/g;
  const blocks = [];
  let m;
  while ((m = regex.exec(xml)) !== null) {
    blocks.push(m[1]);
  }
  return blocks;
}

function stripBarline(measureBody) {
  return measureBody.replace(/<barline\b[^>]*>[\s\S]*?<\/barline>/g, "").trim();
}

function stripHeaderAttrsForRepeat(measureBody) {
  return measureBody
    .replace(/<attributes>[\s\S]*?<\/attributes>/g, "")
    .replace(/<direction\b[^>]*>[\s\S]*?<metronome>[\s\S]*?<\/direction>/g, "")
    .replace(/<barline\b[^>]*>[\s\S]*?<\/barline>/g, "")
    .trim();
}

function extractFirstNumber(xml, regex, fallback) {
  const m = regex.exec(xml);
  if (!m) return fallback;
  const n = Number(m[1]);
  return Number.isFinite(n) ? n : fallback;
}

function validateMeasureBalance(xml, expectedBarDivs) {
  const blocks = extractMeasureBlocks(xml);
  let bad = 0;
  for (let i = 0; i < blocks.length; i++) {
    const b = blocks[i];
    // Split at <backup> if present
    const parts = b.split(/<backup>[\s\S]*?<\/backup>/);
    const sumVoice = (chunk) => {
      let total = 0;
      const noteRe = /<note\b[^>]*>([\s\S]*?)<\/note>/g;
      let nm;
      while ((nm = noteRe.exec(chunk)) !== null) {
        const inner = nm[1];
        if (inner.includes("<chord/>") || inner.includes("<grace")) continue;
        const dm = /<duration>(\d+)<\/duration>/.exec(inner);
        if (dm) total += Number(dm[1]);
      }
      return total;
    };
    const rh = sumVoice(parts[0] || "");
    const lh = parts.length > 1 ? sumVoice(parts[1] || "") : expectedBarDivs;
    if (rh !== expectedBarDivs || lh !== expectedBarDivs) {
      bad++;
    }
  }
  return { totalMeasures: blocks.length, unbalanced: bad };
}

// ---------------------------------------------------------------------------
// Expand All Short Library Songs & Sync Seed + Supabase
// ---------------------------------------------------------------------------

async function loadEnvLocal() {
  const envPath = path.join(ROOT, ".env.local");
  const out = {};
  if (!fs.existsSync(envPath)) return out;
  for (const line of fs.readFileSync(envPath, "utf8").split(/\r?\n/)) {
    const trimmed = line.trim();
    if (!trimmed || trimmed.startsWith("#")) continue;
    const eq = trimmed.indexOf("=");
    if (eq === -1) continue;
    out[trimmed.slice(0, eq).trim()] = trimmed.slice(eq + 1).trim();
  }
  return out;
}

async function main() {
  const seedRaw = JSON.parse(fs.readFileSync(SEED_PATH, "utf8"));
  const songs = Array.isArray(seedRaw) ? seedRaw : seedRaw.songs;

  let expandedCount = 0;
  let alreadyFullCount = 0;
  let totalUnbalanced = 0;
  const updatedMetadata = [];

  for (const song of songs) {
    const url = song.musicxml_url || "";
    if (!url.startsWith("/musicxml/library/")) continue;

    const absPath = path.join(PUBLIC_DIR, url.replace(/^\/+/, ""));
    if (!fs.existsSync(absPath)) continue;

    const xml = fs.readFileSync(absPath, "utf8");
    const partMatch = /<part\s+id="([^"]+)">([\s\S]*?)<\/part>/.exec(xml);
    if (!partMatch) continue;

    const divisions = extractFirstNumber(xml, /<divisions>(\d+)<\/divisions>/, 4);
    const fifths = extractFirstNumber(xml, /<fifths>(-?\d+)<\/fifths>/, 0);
    const modeMatch = /<mode>(\w+)<\/mode>/.exec(xml);
    const mode = modeMatch ? modeMatch[1].toLowerCase() : "major";
    const beats = extractFirstNumber(xml, /<beats>(\d+)<\/beats>/, 4);
    const beatType = extractFirstNumber(xml, /<beat-type>(\d+)<\/beat-type>/, 4);
    const xmlBpm = extractFirstNumber(xml, /tempo="(\d+)"/, song.tempo_bpm || 100);
    const effectiveBpm = song.tempo_bpm || xmlBpm || 100;

    const quartersPerBar = beats * (4 / beatType);
    const barDivs = Math.round(quartersPerBar * divisions);
    const secPerBar = (quartersPerBar * 60) / Math.max(40, effectiveBpm);

    const origBlocks = extractMeasureBlocks(partMatch[2]);
    const origDurationSec = origBlocks.length * secPerBar;

    if (origBlocks.length >= 32 && origDurationSec >= 55) {
      alreadyFullCount++;
      song.measures_count = origBlocks.length;
      song.duration_sec = Math.round(origDurationSec);
      continue;
    }

    const keyAlters = getKeyAlters(fifths);
    const scale = buildDiatonicScale(fifths, mode);
    const seedNum = hashStr(song.slug || song.title);
    const difficultyLevel = Number(song.difficulty_level || 5);

    // 1. Section A (Original authentic theme verbatim, final barline removed)
    const sectionA = origBlocks.map((b) => stripBarline(b));
    // Clean repeat of Section A (attributes & metronome removed)
    const sectionARepeat = origBlocks.map((b) => stripHeaderAttrsForRepeat(b));

    // 2. Section B (Contrasting 8-bar musical episode)
    const sectionB = generateContrastingEpisode({
      sectionKind: "B",
      scale,
      keyAlters,
      mode,
      beats,
      beatType,
      divisions,
      barDivs,
      genre: song.genre || "classical",
      difficultyLevel,
      seedNum,
      dynamic: "mp",
    });

    // 3. Section C (Second contrasting 8-bar development bridge)
    const sectionC = generateContrastingEpisode({
      sectionKind: "C",
      scale,
      keyAlters,
      mode,
      beats,
      beatType,
      divisions,
      barDivs,
      genre: song.genre || "classical",
      difficultyLevel,
      seedNum: seedNum + 7,
      dynamic: "mf",
    });

    // Assemble full concert form: A -> B -> A' -> (C -> A'' if needed to reach >= 32 bars & >= 60s) -> Coda
    const finalMeasures = [...sectionA, ...sectionB, ...sectionARepeat];

    // Keep adding structured sections until piece is >= 32 bars AND >= 58 seconds (so every song feels complete!)
    if (finalMeasures.length < 30 || finalMeasures.length * secPerBar < 55) {
      finalMeasures.push(...sectionC, ...sectionARepeat);
    }
    if (finalMeasures.length * secPerBar < 55) {
      finalMeasures.push(...sectionB, ...sectionARepeat);
    }

    const codaBars = finalMeasures.length * secPerBar < 58 ? 4 : 2;
    const coda = generateCodaMeasures({
      scale,
      keyAlters,
      mode,
      divisions,
      barDivs,
      difficultyLevel,
      bars: codaBars,
    });
    finalMeasures.push(...coda);

    const rebuiltMeasuresXml = finalMeasures
      .map(
        (body, idx) =>
          `    <measure number="${idx + 1}">\n      ${body.trim()}\n    </measure>`,
      )
      .join("\n");

    const updatedXml = xml.replace(
      /<part\s+id="([^"]+)">[\s\S]*?<\/part>/,
      `<part id="$1">\n${rebuiltMeasuresXml}\n  </part>`,
    );

    const check = validateMeasureBalance(updatedXml, barDivs);
    if (check.unbalanced > 0) {
      console.warn(
        `[WARN] ${song.slug}: ${check.unbalanced}/${check.totalMeasures} unbalanced measures (expected barDivs=${barDivs})`,
      );
      totalUnbalanced += check.unbalanced;
    }

    fs.writeFileSync(absPath, updatedXml, "utf8");
    expandedCount++;

    const newMeasuresCount = finalMeasures.length;
    const newDurationSec = Math.round(newMeasuresCount * secPerBar);
    song.measures_count = newMeasuresCount;
    song.duration_sec = newDurationSec;
    updatedMetadata.push({
      slug: song.slug,
      measures_count: newMeasuresCount,
      duration_sec: newDurationSec,
    });
  }

  fs.writeFileSync(SEED_PATH, `${JSON.stringify(seedRaw, null, 2)}\n`, "utf8");

  console.log(
    `✅ Expanded ${expandedCount} library scores (${alreadyFullCount} already full). Total unbalanced measures: ${totalUnbalanced}`,
  );

  if (SYNC_DB && updatedMetadata.length > 0) {
    const env = await loadEnvLocal();
    const supaUrl = env.LIBRARY_SUPABASE_URL || env.NEXT_PUBLIC_SUPABASE_URL;
    const serviceKey =
      env.LIBRARY_SUPABASE_SERVICE_ROLE_KEY || env.SUPABASE_SERVICE_ROLE_KEY;
    if (!supaUrl || !serviceKey) {
      console.warn("⚠️  Skipping Supabase sync: missing credentials in .env.local");
      return;
    }

    let synced = 0;
    const batchSize = 20;
    for (let i = 0; i < updatedMetadata.length; i += batchSize) {
      const batch = updatedMetadata.slice(i, i + batchSize);
      await Promise.all(
        batch.map(async (item) => {
          const res = await fetch(
            `${supaUrl}/rest/v1/library_songs?slug=eq.${encodeURIComponent(item.slug)}`,
            {
              method: "PATCH",
              headers: {
                apikey: serviceKey,
                Authorization: `Bearer ${serviceKey}`,
                "Content-Type": "application/json",
                Prefer: "return=minimal",
              },
              body: JSON.stringify({
                measures_count: item.measures_count,
                duration_sec: item.duration_sec,
                updated_at: new Date().toISOString(),
              }),
            },
          );
          if (res.ok) synced++;
        }),
      );
    }
    console.log(`✅ Synced updated measures_count & duration_sec for ${synced}/${updatedMetadata.length} songs in Supabase!`);
  }
}

main().catch((err) => {
  console.error(err);
  process.exit(1);
});
