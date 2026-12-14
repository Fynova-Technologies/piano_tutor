/* eslint-disable @typescript-eslint/no-explicit-any */
// ==========================================
// Beat-wise Cursor - MEASURE-BASED APPROACH
// ==========================================
// 🎯 FIXED: Timestamp mismatch between beats (absolute) and voice entries (relative)

import { Fraction } from "opensheetmusicdisplay";
import React from "react";

interface Beat {
  index: number;
  measureIndex: number;
  beatInMeasure: number;
  timestamp: Fraction;
  staffEntryX?: number;
  staffEntryY?: number;
  systemHeight?: number;
  expectedNotes: number[];
  /** Notes (OSMD halfTones) that START on this beat (excluding held & tied-stop notes). */
  startNotes?: number[];
  isNoteStart?: boolean;
  noteDuration?: number;
    measureLeft?: number;
  measureRight?: number;
   /** Notes (OSMD halfTones) that START on this beat, split by hand. */
  startByHand?: { left: number[]; right: number[] };
  /** Notes (OSMD halfTones) sounding on this beat (including held), split by hand. */
  activeByHand?: { left: number[]; right: number[] };
}

function collectMeasurePositions(
  osmd: any
): Map<number, { x: number; width: number; y: number; height: number }> {
  const map = new Map();
  const graphicSheet = osmd.GraphicSheet;

  if (!graphicSheet?.MeasureList) {
    return map;
  }

  let unitInPixels = 10;
  if (osmd.drawer?.backend) {
    const innerElement = osmd.drawer.backend.getInnerElement?.();
    if (innerElement?.offsetWidth && graphicSheet.ParentMusicSheet?.pageWidth) {
      unitInPixels = innerElement.offsetWidth / graphicSheet.ParentMusicSheet.pageWidth;
    }
  }

  console.log("🔍 === COLLECTING MEASURE POSITIONS ===");
  console.log(`Unit conversion: ${unitInPixels.toFixed(2)} px/unit`);

  const systemGeometry = new Map<any, { top: number; height: number }>();
  // top-level, alongside getUnitInPixels


  function getSystemStaveBounds(measureList: any[]): { top: number; bottom: number } | null {
  let top = Infinity;
  let bottom = -Infinity;

  for (const measure of measureList || []) {
    const stave = measure?.stave;
    if (stave?.getYForLine && stave?.getBottomY) {
      const staveTop = stave.getYForLine(0);
      const staveBottom = stave.getBottomY();
      if (staveTop < top) top = staveTop;
      if (staveBottom > bottom) bottom = staveBottom;
    }
  }

  return top === Infinity ? null : { top, bottom };
}



  function getSystemGeometry(musicSystem: any) {
    if (!musicSystem) return { top: 0, height: 100 };
    if (systemGeometry.has(musicSystem)) return systemGeometry.get(musicSystem)!;

    let top = 0, height = 100;
    if (musicSystem.StaffLines?.length > 0) {
      const firstStaff = musicSystem.StaffLines[0];
      const lastStaff = musicSystem.StaffLines[musicSystem.StaffLines.length - 1];
      const firstY = (firstStaff.PositionAndShape?.AbsolutePosition?.y ?? 0) * unitInPixels;
      const lastY = (lastStaff.PositionAndShape?.AbsolutePosition?.y ?? 0) * unitInPixels;
      const lastHeight = (lastStaff.PositionAndShape?.Size?.height ?? 40) * unitInPixels;
      top = firstY;
      height = lastY + lastHeight - firstY + 20;
    }
    const geo = { top, height };
    systemGeometry.set(musicSystem, geo);
    return geo;
  }

  for (let measureIdx = 0; measureIdx < graphicSheet.MeasureList.length; measureIdx++) {
    const measureList = graphicSheet.MeasureList[measureIdx];
    if (!measureList || measureList.length === 0) continue;

    // ✅ Find first non-null measure instead of blindly taking [0]
    const measure = measureList.find((m: any) => m != null);
    if (!measure) continue;  // ← This was the missing guard

    const position = measure.PositionAndShape?.AbsolutePosition;
    const size = measure.PositionAndShape?.Size;

    if (!position?.x || !size?.width) continue;

     const musicSystem = measure.ParentMusicSystem;
const bounds = getSystemStaveBounds(measureList);
const xBounds = getRealMeasureXBounds(measureList); // ← new

let topY: number, sysHeight: number;
if (bounds) {
  topY = bounds.top - 10;
  sysHeight = bounds.bottom - bounds.top + 20;
} else {
  const geo = getSystemGeometry(musicSystem);
  topY = geo.top;
  sysHeight = geo.height;
}

let xPixels: number, widthPixels: number;
if (xBounds) {
  xPixels = xBounds.left;
  widthPixels = xBounds.right - xBounds.left;
} else {
  xPixels = position.x * unitInPixels;      // fallback only
  widthPixels = size.width * unitInPixels;  // fallback only
}

map.set(measureIdx, {
  x: xPixels,
  width: widthPixels,
  y: topY,
  height: sysHeight,
});


    let systemHeight = 100;
    let systemTopY = 0;

    if (musicSystem?.StaffLines?.length > 0) {
      const firstStaff = musicSystem.StaffLines[0];
      const lastStaff =
        musicSystem.StaffLines[musicSystem.StaffLines.length - 1];
      const firstY =
        (firstStaff.PositionAndShape?.AbsolutePosition?.y ?? 0) * unitInPixels;
      const lastY =
        (lastStaff.PositionAndShape?.AbsolutePosition?.y ?? 0) * unitInPixels;
      const lastHeight =
        (lastStaff.PositionAndShape?.Size?.height ?? 40) * unitInPixels;
      systemTopY = firstY;
      // eslint-disable-next-line @typescript-eslint/no-unused-vars
      systemHeight = lastY + lastHeight - firstY + 20;
    }


    // const { top, height } = getSystemGeometry(measure.ParentMusicSystem);

    // map.set(measureIdx, {
    //   x: xPixels,
    //   width: widthPixels,
    //   y: top,
    //   height: height,
    // });

    if (measureIdx < 10) {
      console.log(
        `Measure ${measureIdx}: X=${xPixels.toFixed(1)}px, Width=${widthPixels.toFixed(1)}px, Y=${systemTopY.toFixed(1)}px`
      );
      
    }
  }

  console.log(`✅ Collected ${map.size} measure positions`);
  return map;
}



// top-level helper, near the other functions
function getUnitInPixels(osmd: any): number {
  let unitInPixels = 10;
  const graphicSheet = osmd.GraphicSheet;
  if (osmd.drawer?.backend) {
    const innerElement = osmd.drawer.backend.getInnerElement?.();
    if (innerElement?.offsetWidth && graphicSheet?.ParentMusicSheet?.pageWidth) {
      unitInPixels = innerElement.offsetWidth / graphicSheet.ParentMusicSheet.pageWidth;
    }
  }
  return unitInPixels;
}

function getCursorX(
  beatAnchors: Map<number, any[]>,
  measure: number,
  localTime: number
) {
  const anchors = beatAnchors.get(measure);
  if (!anchors || anchors.length < 2) {
    console.warn(
      `⚠️ Measure ${measure}: Insufficient anchors (${anchors?.length || 0})`
    );
    return null;
  }

  // Find the segment we're in
  for (let i = 0; i < anchors.length - 1; i++) {
    const a = anchors[i];
    const b = anchors[i + 1];

    if (localTime >= a.t && localTime <= b.t) {
      // Interpolate between the two anchors
      const p = (localTime - a.t) / (b.t - a.t);
      const x = a.x + (b.x - a.x) * p;

      if (i === 0 && localTime < 0.001) {
        console.log(
          `🎯 Measure ${measure} at t=${localTime.toFixed(3)}: interpolated x=${x.toFixed(1)} (anchor at t=${a.t}, x=${a.x.toFixed(1)})`
        );
      }

      return x;
    }
  }

  // Improved fallback: handle times before first anchor or after last anchor
  const firstAnchor = anchors[0];
  const lastAnchor = anchors[anchors.length - 1];

  if (localTime < firstAnchor.t) {
    console.warn(
      `⚠️ Measure ${measure}: localTime ${localTime.toFixed(3)} < first anchor ${firstAnchor.t.toFixed(3)}, using first anchor x=${firstAnchor.x.toFixed(1)}`
    );
    return firstAnchor.x;
  }

  if (localTime > lastAnchor.t) {
    console.warn(
      `⚠️ Measure ${measure}: localTime ${localTime.toFixed(3)} > last anchor ${lastAnchor.t.toFixed(3)}, using last anchor x=${lastAnchor.x.toFixed(1)}`
    );
    return lastAnchor.x;
  }

  console.error(
    `❌ Measure ${measure}: Failed to find position for t=${localTime.toFixed(3)}`
  );
  return firstAnchor.x;
}

export interface QuantizationInfo {
  /** Smallest written subdivision detected in the score (quarter-note units). */
  minSubdivisionQuarters: number;
  /** Adaptive user-input quantization grid (quarter-note units: 0.25 = 16th, 0.125 = 32nd, 0.0625 = 64th). */
  gridQuarters: number;
  /** Human-readable subdivision label. */
  gridLabel: "16th" | "32nd" | "64th";
}

export function computeAdaptiveQuantizationGrid(
  minSubdivisionQuarters: number,
): QuantizationInfo {
  const safeMin =
    Number.isFinite(minSubdivisionQuarters) && minSubdivisionQuarters > 0
      ? minSubdivisionQuarters
      : 1;
  // Pieces demanding 32nd notes (<= ~0.19 quarter, e.g. 0.125 = 32nd, 0.0625 = 64th)
  // -> quantize user input to 64th note (0.0625 quarter)
  if (safeMin < 0.19) {
    return {
      minSubdivisionQuarters: safeMin,
      gridQuarters: 0.0625,
      gridLabel: "64th",
    };
  }
  // Pieces demanding 16th notes (~0.19 .. < 0.42 quarter, e.g. 0.25 = 16th, 0.333 = 8th triplet)
  // -> quantize user input to 32nd note (0.125 quarter)
  if (safeMin < 0.42) {
    return {
      minSubdivisionQuarters: safeMin,
      gridQuarters: 0.125,
      gridLabel: "32nd",
    };
  }
  // Easier pieces whose smallest subdivision is quarter (1.0), half (2.0), whole (4.0),
  // or 8th note (0.5) -> quantize user input to 16th note (0.25 quarter)
  return {
    minSubdivisionQuarters: safeMin,
    gridQuarters: 0.25,
    gridLabel: "16th",
  };
}

export interface RealTimeBeatPosition {
  x: number;
  y: number;
  systemHeight: number;
  measureIndex: number;
  measureLeft?: number;
  measureRight?: number;
  localFraction: number;
  beatIndex: number;
}

interface BuiltTimelineResult {
  beats: Beat[];
  measureStarts: number[];
  measureDurations: number[];
  measurePositions: Map<number, { x: number; width: number; y: number; height: number }>;
  beatAnchors: Map<number, { t: number; x: number }[]>;
  restOnlyMeasures: Set<number>;
  quantizationInfo: QuantizationInfo;
}

function buildBeatTimeline(osmd: any): BuiltTimelineResult {
  const beats: Beat[] = [];
  const sheet = osmd.Sheet;

  if (!sheet?.SourceMeasures) {
    console.error("❌ No source measures found");
    return {
      beats,
      measureStarts: [],
      measureDurations: [],
      measurePositions: new Map(),
      beatAnchors: new Map(),
      restOnlyMeasures: new Set(),
      quantizationInfo: computeAdaptiveQuantizationGrid(1),
    };
  }

  const measures = sheet.SourceMeasures;
  const measurePositions = collectMeasurePositions(osmd);

  // Compute measure start times & exact durations (in whole-note units)
  const measureStarts: number[] = [];
  const measureDurations: number[] = [];
  let t = 0;
  for (let i = 0; i < measures.length; i++) {
    measureStarts[i] = t;
    const m = measures[i];
    let dur: number;
    if (m.Duration?.RealValue != null && m.Duration.RealValue > 0) {
      dur = m.Duration.RealValue;
    } else {
      const ts = m.ActiveTimeSignature || { Numerator: 4, Denominator: 4 };
      dur = ts.Numerator * (1 / ts.Denominator);
    }
    measureDurations[i] = Math.max(dur, 1 / 64);
    t += measureDurations[i];
  }

const graphicalEntries = collectGraphicalEntries(osmd, measureStarts);
const { anchors: beatAnchors, restOnlyMeasures } = buildBeatAnchors(osmd, graphicalEntries, measurePositions); // ← continuous cross-barline anchors

  // ✅ Step 1: Collect all note onset absolute times from cursor iterator
  const noteOnsetTimes = new Set<string>();

  if (osmd.cursor) {
    osmd.cursor.reset();
    const iterator = osmd.cursor.Iterator;
    let safety = 0;

    while (!iterator.EndReached && safety < 10000) {
      safety++;
      const measureIndex = iterator.CurrentMeasureIndex;
      const currentVoiceEntries = iterator.CurrentVoiceEntries;

      if (currentVoiceEntries?.length > 0) {
        let hasOnset = false;
        let onsetRelTime = currentVoiceEntries[0].Timestamp?.RealValue ?? 0;

        for (const voiceEntry of currentVoiceEntries) {
          for (const note of voiceEntry.Notes || []) {
            const isRest = note.isRest?.() || note.IsRest || false;
            const isTieStop = Boolean(note.NoteTie && note.NoteTie.StartNote !== note);
            if (typeof note.halfTone === "number" && !isRest && !isTieStop) {
              hasOnset = true;
              onsetRelTime = voiceEntry.Timestamp?.RealValue ?? onsetRelTime;
              break;
            }
          }
          if (hasOnset) break;
        }

        if (hasOnset) {
          const absTime = measureStarts[measureIndex] + onsetRelTime;
          noteOnsetTimes.add(absTime.toFixed(6));
        }
      }

      iterator.moveToNext();
    }

    osmd.cursor.hide();
  }

  console.log(`🎼 Found ${noteOnsetTimes.size} unique note onsets`);

  // ✅ Step 2: Build merged timeline — beat grid + note onsets
  // Collect all unique absolute times
  const allTimestamps = new Map<string, { absTime: number; measureIndex: number; isNoteOnset: boolean }>();

  for (let m = 0; m < measures.length; m++) {
  const measure = measures[m];
  const ts = measure.ActiveTimeSignature || { Numerator: 4, Denominator: 4 };
  const beatsPerMeasure = ts.Numerator;
  const beatDuration = 1 / ts.Denominator;

  for (let b = 0; b < beatsPerMeasure; b++) {
    const absTime = measureStarts[m] + b * beatDuration;
    const key = absTime.toFixed(6);
    if (!allTimestamps.has(key)) {
      allTimestamps.set(key, {
        absTime,
        measureIndex: m,
        isNoteOnset: noteOnsetTimes.has(key),
      });
    }
  }
}

  // Add note onsets that fall between beats (subdivisions like 8th/16th notes)
  if (osmd.cursor) {
    osmd.cursor.reset();
    const iterator = osmd.cursor.Iterator;
    let safety = 0;

    while (!iterator.EndReached && safety < 10000) {
      safety++;
      const measureIndex = iterator.CurrentMeasureIndex;
      const currentVoiceEntries = iterator.CurrentVoiceEntries;

      if (currentVoiceEntries?.length > 0) {
        let hasOnset = false;
        let onsetRelTime = currentVoiceEntries[0].Timestamp?.RealValue ?? 0;

        for (const voiceEntry of currentVoiceEntries) {
          for (const note of voiceEntry.Notes || []) {
            const isRest = note.isRest?.() || note.IsRest || false;
            const isTieStop = Boolean(note.NoteTie && note.NoteTie.StartNote !== note);
            if (typeof note.halfTone === "number" && !isRest && !isTieStop) {
              hasOnset = true;
              onsetRelTime = voiceEntry.Timestamp?.RealValue ?? onsetRelTime;
              break;
            }
          }
          if (hasOnset) break;
        }

        if (hasOnset) {
          const absTime = measureStarts[measureIndex] + onsetRelTime;
          const key = absTime.toFixed(6);

          if (!allTimestamps.has(key)) {
            allTimestamps.set(key, {
              absTime,
              measureIndex,
              isNoteOnset: true,
            });
          }
        }
      }

      iterator.moveToNext();
    }

    osmd.cursor.hide();
  }

  // ✅ Step 3: Sort all timestamps and build Beat objects
  const sortedEntries = [...allTimestamps.values()].sort(
    (a, b) => a.absTime - b.absTime
  );

  let beatIndex = 0;

  

  for (const entry of sortedEntries) {
    const { absTime, measureIndex, isNoteOnset } = entry;
  const measure = measures[measureIndex];
  const ts = measure.ActiveTimeSignature || { Numerator: 4, Denominator: 4 };
  const beatDuration = 1 / ts.Denominator;
  const relTime = absTime - measureStarts[measureIndex];
  const beatInMeasure = relTime / beatDuration;

  const measureDuration = measure.Duration?.RealValue ?? ts.Numerator * (1 / ts.Denominator);
  const localTime = relTime / measureDuration;

  const x = getCursorX(beatAnchors, measureIndex, localTime);
  const measurePos = measurePositions.get(measureIndex);

  const beat: Beat = {
    index: beatIndex++,
    measureIndex,
    beatInMeasure,
    timestamp: new Fraction(Math.round(absTime * 1920), 1920),
    expectedNotes: [],
    isNoteStart: isNoteOnset,
    noteDuration: 0,
    measureLeft: measurePos?.x,
    measureRight: measurePos ? measurePos.x + measurePos.width : undefined,
  };

  if (x != null && measurePos && x > measurePos.x + 5) {
    beat.staffEntryX = x;
    beat.staffEntryY = measurePos.y;
    beat.systemHeight = measurePos.height;
  } else if (measurePos) {
    const clamped = Math.max(0, Math.min(1, localTime));
    beat.staffEntryX = measurePos.x + measurePos.width * clamped;
    beat.staffEntryY = measurePos.y;
    beat.systemHeight = measurePos.height;
  }

  beats.push(beat);
}

  console.log(`✅ Built ${beats.length} merged beats (grid + onsets)`);
  const minSubdivisionQuarters = enrichBeatsWithNotes(osmd, beats);
  const quantizationInfo = computeAdaptiveQuantizationGrid(minSubdivisionQuarters);
  return {
    beats,
    measureStarts,
    measureDurations,
    measurePositions,
    beatAnchors,
    restOnlyMeasures,
    quantizationInfo,
  };
}

function collectGraphicalEntries(osmd: any, measureStarts: number[]) {
  const entries: {
    time: number;
    absTime: number;
    x: number;
    y: number;
    height: number;
    measureIndex: number;
  }[] = [];

  const sheet = osmd.GraphicSheet;
  if (!sheet?.MeasureList) return entries;

  const unit =
    osmd.drawer.backend.getInnerElement().offsetWidth /
    sheet.ParentMusicSheet.pageWidth;

  console.log("🔍 === COLLECTING GRAPHICAL ENTRIES ===");

  for (let m = 0; m < sheet.MeasureList.length; m++) {
    const staffMeasures = sheet.MeasureList[m];
    console.log(`📏 Measure ${m}:`);

    for (const measure of staffMeasures || []) {
  if (!measure || !measure.PositionAndShape) continue;

  const measureX = measure.PositionAndShape.AbsolutePosition.x * unit;
  let measureWidth = measure.PositionAndShape.Size.width * unit;

  const rightBarline = measure.RightBarLine?.PositionAndShape?.AbsolutePosition?.x;
  if (rightBarline != null) {
    measureWidth = rightBarline * unit - measureX;
  }

  const system = measure.ParentMusicSystem;
  const top = system.StaffLines[0].PositionAndShape.AbsolutePosition.y * unit;
  const bottomStaff = system.StaffLines[system.StaffLines.length - 1];
  const bottom = (bottomStaff.PositionAndShape.AbsolutePosition.y + bottomStaff.PositionAndShape.Size.height) * unit;
  const height = bottom - top + 20;

  const sourceMeasure = sheet.ParentMusicSheet?.SourceMeasures?.[m];
  let measureDuration = 0;
  if (sourceMeasure?.Duration?.RealValue != null) {
    measureDuration = sourceMeasure.Duration.RealValue;
  } else {
    const ts = sourceMeasure?.ActiveTimeSignature;
    measureDuration = ts ? ts.Numerator * (1 / ts.Denominator) : 1;
  }

  console.log(`  staffEntries count: ${measure.staffEntries?.length || 0}`);

  for (const staffEntry of measure.staffEntries || []) {
    const localTime = staffEntry.sourceStaffEntry?.Timestamp?.RealValue;
    if (localTime == null) continue;

    const pos = staffEntry.PositionAndShape?.AbsolutePosition;
    if (!pos) continue;

    let hasActualNote = false;
    let x = pos.x * unit;

    for (const gve of staffEntry.graphicalVoiceEntries || []) {
      for (const note of gve.notes || []) {
        const isRest = note.sourceNote?.isRest?.() || note.sourceNote?.IsRest || false;
        if (isRest) continue;

        hasActualNote = true;

        const vfNote = Array.isArray(note?.vfnote) ? note.vfnote[0] : note?.vfnote;
        const noteEl: SVGGraphicsElement | null = vfNote?.attrs?.el ?? null;
        if (noteEl) {
          const notehead =
            (noteEl.querySelector(".vf-notehead") as SVGGraphicsElement) ??
            (noteEl.querySelector("path") as SVGGraphicsElement) ??
            (noteEl.querySelector("use") as SVGGraphicsElement);
          try {
            const bbox = (notehead ?? noteEl).getBBox();
            x = bbox.x + bbox.width / 2;
          } catch {}
        }
        break;
      }
      if (hasActualNote) break;
    }

    if (!hasActualNote) {
      console.log(`  ⏭️ Skipping rest at t=${localTime.toFixed(3)}, x=${(pos.x * unit).toFixed(1)}px`);
      continue;
    }

    const absTime = measureStarts[m] + localTime;
    const normalizedTime = localTime / measureDuration;

    entries.push({
      time: normalizedTime,
      absTime,
      x,
      y: top,
      height,
      measureIndex: m,
    });

    console.log(`  ✅ Note at t=${normalizedTime.toFixed(3)} (local=${localTime.toFixed(3)}), x=${x.toFixed(1)}px (bbox-based)`);
  }

  // ✅ Measure end — now runs exactly ONCE per measure, regardless of notes vs rests
  let measureEndX = measureX + measureWidth; // fallback: logical
  const realBounds = getRealMeasureXBounds([measure]);
  if (realBounds) {
    measureEndX = realBounds.right;
  }

  entries.push({
    time: 1,
    absTime: measureStarts[m] + measureDuration,
    x: measureEndX,
    y: top,
    height,
    measureIndex: m,
  });

  console.log(`  📍 Added measure end at x=${measureEndX.toFixed(1)}`);
}
  }

  console.log(`✅ Total entries before dedup: ${entries.length}`);

  // Remove duplicates
  const seen = new Set<string>();
  const filtered = entries.filter((e) => {
    const key = `${e.measureIndex}_${e.time.toFixed(4)}`;
    if (seen.has(key)) return false;
    seen.add(key);
    return true;
  });

  console.log(`✅ After deduplication: ${filtered.length} entries`);
  return filtered;
}

function getRealMeasureXBounds(measureList: any[]): { left: number; right: number } | null {
  for (const measure of measureList || []) {
    const stave = measure?.stave;
    if (stave?.x != null && stave?.width != null) {
      return { left: stave.x, right: stave.x + stave.width };
    }
  }
  return null;
}

function buildBeatAnchors(
  osmd: any,
  graphicalEntries: any[],
  measurePositions?: Map<number, { x: number; width: number; y: number; height: number }>,
) {
  const anchors = new Map<number, { t: number; x: number }[]>();
  const restOnlyMeasures = new Set<number>();
  const byMeasure = new Map<number, any[]>();

  for (const e of graphicalEntries) {
    if (!byMeasure.has(e.measureIndex)) {
      byMeasure.set(e.measureIndex, []);
    }
    byMeasure.get(e.measureIndex)!.push(e);
  }

  const graphicSheet = osmd.GraphicSheet;
  let unitInPixels = 10;
  if (osmd.drawer?.backend) {
    const innerElement = osmd.drawer.backend.getInnerElement?.();
    if (
      innerElement?.offsetWidth &&
      graphicSheet?.ParentMusicSheet?.pageWidth
    ) {
      unitInPixels =
        innerElement.offsetWidth / graphicSheet.ParentMusicSheet.pageWidth;
    }
  }

  for (const [m, list] of byMeasure) {
    // Merge entries with same time (take leftmost X)
    const merged = new Map<number, number>();
    for (const e of list) {
      const t = Number(e.time.toFixed(4));
      if (!merged.has(t)) {
        merged.set(t, e.x);
      } else {
        merged.set(t, Math.min(merged.get(t)!, e.x));
      }
    }

    const mergedList = [...merged.entries()].map(([t, x]) => ({
      time: t,
      x,
    }));
    list.length = 0;
    list.push(...mergedList);

    // Sort by local time
    list.sort((a, b) => a.time - b.time);

    const arr: { t: number; x: number }[] = [];

    const measureEnd = list.find((e) => Math.abs(e.time - 1) < 0.0001);
    const notes = list.filter((e) => Math.abs(e.time - 1) >= 0.0001);

    if (notes.length === 0) {
      restOnlyMeasures.add(m);
      const measureRow = graphicSheet?.MeasureList?.[m];
      const xBounds = getRealMeasureXBounds(measureRow);

      let startX: number, endXFallback: number;
      if (xBounds) {
        startX = xBounds.left;
        endXFallback = xBounds.right;
      } else {
        const measurePos = measureRow?.[0]?.PositionAndShape;
        if (!measurePos?.AbsolutePosition?.x || !measurePos?.Size?.width) continue;
        startX = measurePos.AbsolutePosition.x * unitInPixels;
        endXFallback = startX + measurePos.Size.width * unitInPixels;
      }

      const endX = measureEnd ? measureEnd.x : endXFallback;
      // Clean beat-1 inset matching standard note spacing (no 40px dead zone jump!)
      const startInset = Math.min(unitInPixels * 1.5, Math.max(4, (endX - startX) * 0.12));
      arr.push({ t: 0, x: startX + startInset });
      arr.push({ t: 1, x: Math.max(startX + startInset + 1, endX - unitInPixels * 0.35) });
      anchors.set(m, arr);
      continue;
    }

    const firstNote = notes[0];
    const lastNote = notes[notes.length - 1];

    // Add measure start anchor (t=0) if needed
    if (firstNote.time > 0.0001) {
      const measureRow = graphicSheet?.MeasureList?.[m];
      const xBounds = getRealMeasureXBounds(measureRow);
      const barX = xBounds
        ? xBounds.left
        : (measureRow?.[0]?.PositionAndShape?.AbsolutePosition?.x ?? 0) * unitInPixels;
      arr.push({ t: 0, x: barX + unitInPixels * 1.2 });
    }

    // Add all note anchors
    for (const note of notes) {
      arr.push({ t: note.time, x: note.x });
    }

    // Add measure end anchor (t=1) if needed
    if (lastNote.time < 0.999) {
      if (measureEnd) {
        arr.push({ t: 1, x: measureEnd.x });
      } else if (notes.length >= 2) {
        const secondLast = notes[notes.length - 2];
        const spacing =
          (lastNote.x - secondLast.x) /
          (lastNote.time - secondLast.time);
        const endX = lastNote.x + spacing * (1 - lastNote.time);
        arr.push({ t: 1, x: endX });
      } else if (notes.length === 1) {
        const measureRow = graphicSheet?.MeasureList?.[m];
        const xBounds = getRealMeasureXBounds(measureRow);
        const measureEndX = xBounds
          ? xBounds.right
          : ((measureRow?.[0]?.PositionAndShape?.AbsolutePosition?.x ?? 0) +
              (measureRow?.[0]?.PositionAndShape?.Size?.width ?? 0)) *
            unitInPixels;
        arr.push({ t: 1, x: measureEndX - unitInPixels * 0.4 });
      }
    }

    if (arr.length >= 2) {
      anchors.set(m, arr);
    }
  }

  // SECOND PASS: Seamless cross-barline C0 continuity + monotonic X guarantee!
  // Whenever measure m and measure m+1 sit on the SAME staff line, stitch measure m's
  // end anchor (t=1.0) directly to measure m+1's beat-1 start anchor (t=0.0) so the
  // playhead glides RIGHT THROUGH every barline with ZERO freeze and ZERO teleport jump!
  const measureIndices = [...anchors.keys()].sort((a, b) => a - b);
  for (const m of measureIndices) {
    const curArr = anchors.get(m);
    if (!curArr || curArr.length < 2) continue;

    // Enforce monotonic non-decreasing X within measure m
    for (let i = 1; i < curArr.length; i++) {
      if (curArr[i].x < curArr[i - 1].x) {
        curArr[i].x = curArr[i - 1].x;
      }
    }

    const nextArr = anchors.get(m + 1);
    const curPos = measurePositions?.get(m);
    const nextPos = measurePositions?.get(m + 1);
    const sameSystemLine = Boolean(
      curPos &&
        nextPos &&
        Math.abs(curPos.y - nextPos.y) < 14 &&
        nextPos.x >= curPos.x - 4,
    );

    const lastIdx = curArr.length - 1;
    if (sameSystemLine && nextArr && nextArr.length >= 1 && Math.abs(curArr[lastIdx].t - 1) < 0.001) {
      const targetNextX = nextArr[0].x;
      if (targetNextX >= curArr[lastIdx - 1].x) {
        curArr[lastIdx].x = targetNextX;
      }
    } else if (!sameSystemLine && curPos && Math.abs(curArr[lastIdx].t - 1) < 0.001) {
      // Last measure on a staff line: glide cleanly all the way to the right barline
      const rightBarX = curPos.x + curPos.width - unitInPixels * 0.35;
      if (rightBarX >= curArr[lastIdx - 1].x) {
        curArr[lastIdx].x = rightBarX;
      }
    }
  }

  return { anchors, restOnlyMeasures };
}

function handOfNote(osmd: any, note: any): "left" | "right" {
  const staff = note?.ParentStaffEntry?.ParentStaff;
  if (!staff) return "right";
  const idx = staff.idInMusicSheet ?? (osmd.Sheet?.Staves ?? []).indexOf(staff);
  return idx > 0 ? "left" : "right";
}

function enrichBeatsWithNotes(osmd: any, beats: Beat[]): number {
  if (!osmd.cursor) {
    console.error("❌ OSMD cursor not available");
    return 1;
  }

  console.log("=== 🔧 ENRICHING BEATS WITH NOTES ===");

  // Calculate measure start times for absolute time conversion
  const measures = osmd.Sheet?.SourceMeasures || [];
  const measureStarts: number[] = [];
  let t = 0;
  for (let i = 0; i < measures.length; i++) {
    measureStarts[i] = t;
    const m = measures[i];
    if (m.Duration?.RealValue != null) {
      t += m.Duration.RealValue;
    } else {
      const ts = m.ActiveTimeSignature || { Numerator: 4, Denominator: 4 };
      t += ts.Numerator * (1 / ts.Denominator);
    }
  }

  osmd.cursor.reset();
  const iterator = osmd.cursor.Iterator;

  interface NoteEventInfo {
    absoluteTime: number;
    halfTone: number;
    duration: number;
    hand: "left" | "right";
    isTieStop: boolean;
  }

  const allNoteEvents: NoteEventInfo[] = [];
  let safetyCounter = 0;
  const MAX_ITERATIONS = 10000;

  while (!iterator.EndReached && safetyCounter < MAX_ITERATIONS) {
    safetyCounter++;

    const currentVoiceEntries = iterator.CurrentVoiceEntries;
    const measureIndex = iterator.CurrentMeasureIndex;

    if (currentVoiceEntries && currentVoiceEntries.length > 0) {
      const firstEntry = currentVoiceEntries[0];
      const fallbackTimestamp = firstEntry.Timestamp?.RealValue ?? 0;

      for (const voiceEntry of currentVoiceEntries) {
        const relativeTime = voiceEntry.Timestamp?.RealValue ?? fallbackTimestamp;
        const absoluteTime = measureStarts[measureIndex] + relativeTime;

        for (const note of voiceEntry.Notes || []) {
          const halfTone = note.halfTone;
          const isRest = note.isRest?.() || note.IsRest || false;
          if (typeof halfTone !== "number" || isRest) continue;

          const duration = note.Length?.RealValue ?? 0;
          const hand = handOfNote(osmd, note);
          const isTieStop = Boolean(note.NoteTie && note.NoteTie.StartNote !== note);

          allNoteEvents.push({
            absoluteTime,
            halfTone,
            duration,
            hand,
            isTieStop,
          });
        }
      }
    }

    iterator.moveToNext();
  }

  const EPSILON = 1e-6;

  console.log("🎹 === ASSIGNING NOTES TO BEATS ===");
  console.log(`Total per-note events collected: ${allNoteEvents.length}`);

  for (const beat of beats) {
    const beatTime = beat.timestamp.RealValue;
    const activeNotes: number[] = [];
    const startNotes: number[] = [];
    let isStart = false;
    let noteDuration = 0;
    const activeByHand = { left: [] as number[], right: [] as number[] };
    const startByHand = { left: [] as number[], right: [] as number[] };

    for (const noteEvent of allNoteEvents) {
      const entryStart = noteEvent.absoluteTime;
      const entryEnd = entryStart + noteEvent.duration;
      const isAtStart = Math.abs(beatTime - entryStart) < EPSILON;
      const isSounding =
        (beatTime >= entryStart - EPSILON && beatTime < entryEnd - EPSILON) ||
        (isAtStart && noteEvent.duration <= EPSILON);

      if (isSounding) {
        if (!activeByHand[noteEvent.hand].includes(noteEvent.halfTone)) {
          activeByHand[noteEvent.hand].push(noteEvent.halfTone);
        }
        if (!activeNotes.includes(noteEvent.halfTone)) {
          activeNotes.push(noteEvent.halfTone);
        }

        if (isAtStart && !noteEvent.isTieStop) {
          if (!startByHand[noteEvent.hand].includes(noteEvent.halfTone)) {
            startByHand[noteEvent.hand].push(noteEvent.halfTone);
          }
          if (!startNotes.includes(noteEvent.halfTone)) {
            startNotes.push(noteEvent.halfTone);
          }
          isStart = true;
          if (noteEvent.duration > noteDuration) {
            noteDuration = noteEvent.duration;
          }
        }
      }
    }

    beat.expectedNotes = activeNotes;
    beat.startNotes = startNotes;
    beat.activeByHand = activeByHand;
    beat.startByHand = startByHand;
    beat.isNoteStart = isStart;
    beat.noteDuration = noteDuration;

    if (activeNotes.length > 0 && beat.index < 20) {
      console.log(
        `🎵 Beat ${beat.index} (t=${beatTime.toFixed(4)}, measure ${beat.measureIndex}, beat ${beat.beatInMeasure}): notes=[${activeNotes.join(",")}], isStart=${isStart}, duration=${noteDuration.toFixed(4)}`
      );
    }
  }

  const validBeats = beats.filter(
    (b) => b.staffEntryX && b.staffEntryX > 0
  ).length;
  const uniqueXPositions = new Set(
    beats.map((b) => b.staffEntryX).filter((x) => x !== undefined && x > 0)
  );
  const beatsWithNotes = beats.filter(
    (b) => b.expectedNotes.length > 0
  ).length;

  console.log(`✅ Enrichment complete:`);
  console.log(`  - ${validBeats}/${beats.length} beats have valid positions`);
  console.log(`  - ${uniqueXPositions.size} unique X positions found`);
  console.log(`  - ${beatsWithNotes} beats have expected notes`);

  // Detect the score's smallest written musical subdivision (in quarter-note units)
  // across non-rest note durations and inter-onset gaps (ignoring <128th grace artifacts).
  let minSubdivisionQuarters = Infinity;
  const uniqueOnsetQuarters: number[] = [];
  for (const ev of allNoteEvents) {
    if (ev.isTieStop) continue;
    const durQ = ev.duration * 4;
    if (durQ >= 0.03 && durQ < minSubdivisionQuarters) {
      minSubdivisionQuarters = durQ;
    }
    uniqueOnsetQuarters.push(ev.absoluteTime * 4);
  }
  uniqueOnsetQuarters.sort((a, b) => a - b);
  for (let i = 1; i < uniqueOnsetQuarters.length; i++) {
    const gapQ = uniqueOnsetQuarters[i] - uniqueOnsetQuarters[i - 1];
    if (gapQ >= 0.03 && gapQ < minSubdivisionQuarters) {
      minSubdivisionQuarters = gapQ;
    }
  }
  const resolvedMinSubdivision = Number.isFinite(minSubdivisionQuarters)
    ? minSubdivisionQuarters
    : 1;

  osmd.cursor.hide();
  return resolvedMinSubdivision;
}

export class BeatCursor {
  private osmd: any;
  private beats: Beat[];
  private measureStarts: number[] = [];
  private measureDurations: number[] = [];
  private measurePositions: Map<number, { x: number; width: number; y: number; height: number }> = new Map();
  private beatAnchors: Map<number, { t: number; x: number }[]> = new Map();
  private restOnlyMeasures: Set<number> = new Set();
  private quantizationInfo: QuantizationInfo = computeAdaptiveQuantizationGrid(1);
  private currentBeatIndex: number = 0;
  private lastContinuousQuarterBeat: number | null = null;
  private cursorElement: SVGGElement | null = null;
  private cursorBandEl: SVGRectElement | null = null;
  private cursorNeedleEl: SVGLineElement | null = null;
  private cursorWidth: number = 16;
  private cursorHeight: number = 120;
  private cursorX: number = 0;
  private cursorY: number = 0;
  private isVisible: boolean = true;
  private isPlaying: boolean = false;
  private transposeOffset: number = 0;
  private unitInPixels: number = 10;
  private cursorAnimFrame: number | null = null;
  private flashResetTimer: ReturnType<typeof setTimeout> | null = null;
  private lineWrapFadeStartMs: number | null = null;
  private lastRenderedSystemY: number | null = null;
  private lastSystemY: number | null = null;

private findScrollableParent(el: HTMLElement | null): HTMLElement | null {
  let cur: HTMLElement | null = el;
  while (cur && cur !== document.body && cur !== document.documentElement) {
    const style = typeof window !== "undefined" ? window.getComputedStyle(cur) : null;
    const overflowY = style?.overflowY ?? "";
    if (
      (overflowY === "auto" || overflowY === "scroll") &&
      cur.scrollHeight > cur.clientHeight + 8
    ) {
      return cur;
    }
    cur = cur.parentElement;
  }
  return null;
}

private scrollToSystemIfChanged(currentY: number, systemHeight = 120) {
  if (this.lastSystemY !== null && Math.abs(currentY - this.lastSystemY) <= 12) {
    return;
  }
  this.lastSystemY = currentY;
  if (!this.cursorElement || typeof window === "undefined") return;

  const container = this.osmd.container as HTMLElement | null;
  const scrollHost = this.findScrollableParent(container);
  if (scrollHost && container) {
    const hostRect = scrollHost.getBoundingClientRect();
    const svg = this.osmd.drawer?.backend?.getSvgElement?.() as SVGSVGElement | null;
    const svgRect = svg?.getBoundingClientRect();
    if (!svgRect) return;

    // Position of this system relative to scrollHost content top
    const systemTopInHost = svgRect.top - hostRect.top + scrollHost.scrollTop + currentY;
    const systemBottomInHost = systemTopInHost + systemHeight;
    const viewTop = scrollHost.scrollTop;
    const viewBottom = viewTop + scrollHost.clientHeight;

    // Only scroll smoothly when the new system is outside the comfortable vertical band
    if (systemTopInHost < viewTop + 20 || systemBottomInHost > viewBottom - 48) {
      const targetTop = Math.max(
        0,
        systemTopInHost - Math.max(24, (scrollHost.clientHeight - systemHeight) * 0.35),
      );
      scrollHost.scrollTo({ top: targetTop, behavior: "smooth" });
    }
    return;
  }

  // Fallback for full-page scroll: only scroll if system is actually near/outside viewport
  const rect = this.cursorElement.getBoundingClientRect();
  const vh = window.innerHeight || 800;
  if (rect.top < 64 || rect.bottom > vh - 96) {
    try {
      this.cursorElement.scrollIntoView({
        behavior: "smooth",
        block: "center",
        inline: "nearest",
      });
    } catch {
      /* ignore */
    }
  }
}

private applyCursorTransform(centerX: number, topY: number, height: number, width?: number) {
  if (!this.cursorElement || !this.cursorBandEl || !this.cursorNeedleEl) return;
  const w = width ?? this.cursorWidth;
  if (Math.abs(w - this.cursorWidth) > 0.25) {
    this.cursorWidth = w;
    this.cursorBandEl.setAttribute("x", (-w / 2).toFixed(2));
    this.cursorBandEl.setAttribute("width", w.toFixed(2));
  }
  if (Math.abs(height - this.cursorHeight) > 0.25) {
    this.cursorHeight = height;
    this.cursorBandEl.setAttribute("height", height.toFixed(2));
    this.cursorNeedleEl.setAttribute("y2", height.toFixed(2));
  }
  this.cursorX = centerX;
  this.cursorY = topY;
  this.cursorElement.setAttribute(
    "transform",
    `translate(${centerX.toFixed(2)}, ${topY.toFixed(2)})`,
  );
}

private applyPlayheadStyle(mode: "steady" | "correct" | "incorrect" | "rest" | "sustain") {
  if (!this.cursorBandEl || !this.cursorNeedleEl) return;
  if (mode === "correct") {
    this.cursorBandEl.setAttribute("fill", "rgba(34, 197, 94, 0.24)");
    this.cursorBandEl.setAttribute("stroke", "rgba(34, 197, 94, 0.55)");
    this.cursorNeedleEl.setAttribute("stroke", "#16a34a");
  } else if (mode === "incorrect") {
    this.cursorBandEl.setAttribute("fill", "rgba(239, 68, 68, 0.24)");
    this.cursorBandEl.setAttribute("stroke", "rgba(239, 68, 68, 0.55)");
    this.cursorNeedleEl.setAttribute("stroke", "#dc2626");
  } else if (mode === "rest") {
    this.cursorBandEl.setAttribute("fill", "rgba(212, 168, 83, 0.10)");
    this.cursorBandEl.setAttribute("stroke", "rgba(212, 168, 83, 0.30)");
    this.cursorNeedleEl.setAttribute("stroke", "rgba(202, 138, 4, 0.72)");
  } else if (mode === "sustain") {
    this.cursorBandEl.setAttribute("fill", "rgba(212, 168, 83, 0.14)");
    this.cursorBandEl.setAttribute("stroke", "rgba(212, 168, 83, 0.38)");
    this.cursorNeedleEl.setAttribute("stroke", "rgba(217, 119, 6, 0.85)");
  } else {
    // Steady crisp playhead glow
    this.cursorBandEl.setAttribute("fill", "rgba(212, 168, 83, 0.18)");
    this.cursorBandEl.setAttribute("stroke", "rgba(212, 168, 83, 0.45)");
    this.cursorNeedleEl.setAttribute("stroke", "#D97706");
  }
}

private animateCursorTo(targetCenterX: number, targetTopY: number, targetWidth: number, targetHeight: number, duration = 90) {
  if (!this.cursorElement) return;
  if (this.cursorAnimFrame) cancelAnimationFrame(this.cursorAnimFrame);

  const startX = this.cursorX;
  const startY = this.cursorY;
  const startWidth = this.cursorWidth;
  const startHeight = this.cursorHeight;
  const startTime = performance.now();

  const easeOutCubic = (t: number) => 1 - Math.pow(1 - t, 3);

  const step = (now: number) => {
    const t = Math.min((now - startTime) / duration, 1);
    const e = easeOutCubic(t);

    this.applyCursorTransform(
      startX + (targetCenterX - startX) * e,
      startY + (targetTopY - startY) * e,
      startHeight + (targetHeight - startHeight) * e,
      startWidth + (targetWidth - startWidth) * e,
    );

    if (t < 1) {
      this.cursorAnimFrame = requestAnimationFrame(step);
    } else {
      this.cursorAnimFrame = null;
    }
  };

  this.cursorAnimFrame = requestAnimationFrame(step);
}



  constructor(osmd: any) {
    this.osmd = osmd;
    this.transposeOffset = 12; // ✅ ADD THIS LINE - OSMD halfTone = midi - 12, always
    this.unitInPixels = getUnitInPixels(osmd); // ← add this
    if (!osmd.cursor) {
      console.error("❌ OSMD cursor not initialized");
      this.beats = [];
      return;
    }

    const built = buildBeatTimeline(osmd);
    this.beats = built.beats;
    this.measureStarts = built.measureStarts;
    this.measureDurations = built.measureDurations;
    this.measurePositions = built.measurePositions;
    this.beatAnchors = built.beatAnchors;
    this.restOnlyMeasures = built.restOnlyMeasures;
    this.quantizationInfo = built.quantizationInfo;
    this.createCursorElement();

    console.log(
      `✅ BeatCursor ready: ${this.beats.length} beats (min subdivision=${this.quantizationInfo.minSubdivisionQuarters}q -> ${this.quantizationInfo.gridLabel} quantization grid)`,
    );
    console.log(
      `First 8 X positions: [${this.beats
        .slice(0, 8)
        .map((b) => b.staffEntryX?.toFixed(1) || "N/A")
        .join(", ")}]`
    );
  }

  findClosestGraphicalNoteAtBeat(midi: number): any | null {
    const beat = this.getCurrentBeat();
    if (!beat) return null;

    const targetHT = midi - this.transposeOffset;
    const graphicSheet = this.osmd.GraphicSheet;
    const measureList = graphicSheet.MeasureList?.[beat.measureIndex];
    if (!measureList) return null;

    let best = null;
    let min = Infinity;

    for (const measure of measureList) {
      for (const staffEntry of measure.staffEntries || []) {
        for (const gve of staffEntry.graphicalVoiceEntries || []) {
          for (const gn of gve.notes || []) {
            const ht = gn.sourceNote?.halfTone;
            if (ht == null) continue;
            const d = Math.abs(ht - targetHT);
            if (d < min) {
              min = d;
              best = gn;
            }
          }
        }
      }
    }

    return best;
  }

  private createCursorElement() {
    const svg = this.osmd.drawer?.backend?.getSvgElement?.();
    if (!svg) {
      console.error("❌ No SVG element found");
      return;
    }

    const existing = document.getElementById("custom-beat-cursor");
    if (existing) existing.remove();

    const g = document.createElementNS("http://www.w3.org/2000/svg", "g");
    g.setAttribute("id", "custom-beat-cursor");
    g.style.pointerEvents = "none";

    const initW = Math.max(12, this.unitInPixels * 1.5);
    const band = document.createElementNS("http://www.w3.org/2000/svg", "rect");
    band.setAttribute("x", (-initW / 2).toFixed(2));
    band.setAttribute("y", "0");
    band.setAttribute("width", initW.toFixed(2));
    band.setAttribute("height", "120");
    band.setAttribute("rx", "3");
    band.setAttribute("ry", "3");
    band.setAttribute("stroke-width", "1.2");

    const needle = document.createElementNS("http://www.w3.org/2000/svg", "line");
    needle.setAttribute("x1", "0");
    needle.setAttribute("y1", "0");
    needle.setAttribute("x2", "0");
    needle.setAttribute("y2", "120");
    needle.setAttribute("stroke-width", "2");
    needle.setAttribute("stroke-linecap", "round");

    g.appendChild(band);
    g.appendChild(needle);
    svg.appendChild(g);

    this.cursorElement = g;
    this.cursorBandEl = band;
    this.cursorNeedleEl = needle;
    this.cursorWidth = initW;
    this.cursorHeight = 120;
    this.applyPlayheadStyle("steady");
    this.updateCursorPosition();
  }

private updateCursorPosition(animate: boolean = false, animMs?: number) {  
  if (!this.cursorElement) return;
  if (!this.isVisible) {
    this.cursorElement.setAttribute("display", "none");
    return;
  }

  const beat = this.beats[this.currentBeatIndex];
  if (!beat?.staffEntryX || beat.staffEntryX <= 0) return;

  this.cursorElement.setAttribute("display", "block");
  this.cursorElement.setAttribute("opacity", "1");

  const width = Math.max(12, this.unitInPixels * 1.5);
  const centerX = beat.staffEntryX;
  const topY = (beat.staffEntryY ?? 0) - 8;
  const height = (beat.systemHeight ?? 100) + 16;

  if (animate) {
    this.animateCursorTo(centerX, topY, width, height, animMs ?? 90);
  } else {
    if (this.cursorAnimFrame) {
      cancelAnimationFrame(this.cursorAnimFrame);
      this.cursorAnimFrame = null;
    }
    this.applyCursorTransform(centerX, topY, height, width);
  }

  this.lastRenderedSystemY = beat.staffEntryY ?? 0;
  this.scrollIntoView(centerX);
  this.scrollToSystemIfChanged(beat.staffEntryY ?? 0, beat.systemHeight ?? 100);
}

  private scrollIntoView(x: number) {
    const container = this.osmd.container;
    if (!container) return;

    const containerWidth = container.clientWidth;
    const scrollLeft = container.scrollLeft;
    const scrollRight = scrollLeft + containerWidth;
    const padding = Math.min(150, containerWidth * 0.2);

    if (x < scrollLeft + padding) {
      container.scrollLeft = Math.max(0, x - padding);
    } else if (x > scrollRight - padding) {
      container.scrollLeft = x - containerWidth + padding;
    }
  }

  next(animMs?: number): boolean {
  if (this.currentBeatIndex >= this.beats.length - 1) {
    return false;
  }
  this.currentBeatIndex++;
  this.updateCursorPosition(true, animMs);
  return true;
}

  previous(): boolean {
    if (this.currentBeatIndex <= 0) {
      console.log(`⚠️ Already at first beat`);
      return false;
    }
    this.currentBeatIndex--;
    console.log(`⬅️ Moved to beat ${this.currentBeatIndex}`);
    this.updateCursorPosition();
    return true;
  }

  reset() {
    this.currentBeatIndex = 0;
    this.lastContinuousQuarterBeat = null;
    this.isPlaying = false;
    console.log(`🔄 Reset to beat 0`);
    this.updateCursorPosition();
  }

  refreshPositions() {
    console.log(`🔄 Refreshing positions for all beats...`);
    this.unitInPixels = getUnitInPixels(this.osmd); // ← add this
    const built = buildBeatTimeline(this.osmd);
    const newBeats = built.beats;

    // Preserve note data
    for (let i = 0; i < Math.min(this.beats.length, newBeats.length); i++) {
      newBeats[i].expectedNotes = this.beats[i].expectedNotes;
      newBeats[i].startNotes = this.beats[i].startNotes;
      newBeats[i].isNoteStart = this.beats[i].isNoteStart;
      newBeats[i].noteDuration = this.beats[i].noteDuration;
      newBeats[i].startByHand = this.beats[i].startByHand;
      newBeats[i].activeByHand = this.beats[i].activeByHand;
    }

    this.beats = newBeats;
    this.measureStarts = built.measureStarts;
    this.measureDurations = built.measureDurations;
    this.measurePositions = built.measurePositions;
    this.beatAnchors = built.beatAnchors;
    this.restOnlyMeasures = built.restOnlyMeasures;
    this.quantizationInfo = built.quantizationInfo;
    this.updateCursorPosition();
  }

  /** Returns the score's adaptive quantization grid (16th / 32nd / 64th) based on smallest written subdivision. */
  getQuantizationInfo(): QuantizationInfo {
    return this.quantizationInfo;
  }

  /**
   * Quantizes a raw real-time quarter-note timestamp to the score's adaptive musical grid
   * aligned to each measure's barline:
   *  - Quarter-note / easier pieces -> 16th note (0.25 quarter)
   *  - 16th-note pieces -> 32nd note (0.125 quarter)
   *  - 32nd-note (or faster) pieces -> 64th note (0.0625 quarter)
   */
  quantizeQuarterBeat(rawQuarterBeat: number): number {
    const safeQ = Math.max(0, rawQuarterBeat);
    const gridQ = this.quantizationInfo.gridQuarters;
    if (this.measureStarts.length === 0) {
      return Math.round(safeQ / gridQ) * gridQ;
    }

    const absTime = safeQ / 4;
    const lastIdx = this.measureStarts.length - 1;
    let measureIndex = lastIdx;
    for (let m = 0; m <= lastIdx; m++) {
      const mStart = this.measureStarts[m];
      const mEnd = mStart + (this.measureDurations[m] ?? 1);
      if (absTime < mEnd - 1e-6 || m === lastIdx) {
        measureIndex = m;
        break;
      }
    }

    const mStartQ = (this.measureStarts[measureIndex] ?? 0) * 4;
    const mDurQ = Math.max(gridQ, (this.measureDurations[measureIndex] ?? 1) * 4);
    const localQ = Math.max(0, safeQ - mStartQ);
    const snappedLocalQ = Math.round(localQ / gridQ) * gridQ;

    // If rounding crosses cleanly onto the next barline, snap to the start of measure m+1
    if (snappedLocalQ >= mDurQ - 1e-6 && measureIndex < lastIdx) {
      return (this.measureStarts[measureIndex + 1] ?? (mStartQ + mDurQ) / 4) * 4;
    }
    return mStartQ + Math.min(mDurQ, snappedLocalQ);
  }

  /** Computes the adaptive quantized beat timestamp and exact SVG position on the musical grid. */
  getQuantizedPositionForQuarterBeat(rawQuarterBeat: number): {
    quantizedQuarter: number;
    gridQuarters: number;
    gridLabel: "16th" | "32nd" | "64th";
    position: RealTimeBeatPosition | null;
  } {
    const quantizedQuarter = this.quantizeQuarterBeat(rawQuarterBeat);
    return {
      quantizedQuarter,
      gridQuarters: this.quantizationInfo.gridQuarters,
      gridLabel: this.quantizationInfo.gridLabel,
      position: this.getRealTimePositionForQuarterBeat(quantizedQuarter),
    };
  }

  /**
   * Maps ANY continuous, unquantized quarter-note beat timestamp (16th, 32nd, 64th,
   * triplet, arpeggio, rubato — zero beat quantization) to its exact SVG X coordinate,
   * system Y/height, and measure index using OSMD's real graphical note & barline anchors.
   */
  getRealTimePositionForQuarterBeat(quarterBeat: number): RealTimeBeatPosition | null {
    if (this.measureStarts.length === 0 || this.beats.length === 0) return null;

    const absTime = Math.max(0, quarterBeat) / 4; // OSMD timestamps are in whole notes (1.0 = 4 quarters)
    const lastIdx = this.measureStarts.length - 1;

    // Locate exact measure containing absTime
    let measureIndex = lastIdx;
    for (let m = 0; m <= lastIdx; m++) {
      const mStart = this.measureStarts[m];
      const mEnd = mStart + (this.measureDurations[m] ?? 1);
      if (absTime < mEnd - 1e-6 || m === lastIdx) {
        measureIndex = m;
        break;
      }
    }

    const mStart = this.measureStarts[measureIndex] ?? 0;
    const mDur = Math.max(1 / 64, this.measureDurations[measureIndex] ?? 1);
    const localFraction = Math.max(0, Math.min(1, (absTime - mStart) / mDur));

    const measurePos = this.measurePositions.get(measureIndex);
    let x: number | null = null;

    const anchors = this.beatAnchors.get(measureIndex);
    if (anchors && anchors.length >= 2) {
      // Pure piecewise-linear interpolation across exact note & barline anchors (zero quantization!)
      if (localFraction <= anchors[0].t) {
        x = anchors[0].x;
      } else if (localFraction >= anchors[anchors.length - 1].t) {
        x = anchors[anchors.length - 1].x;
      } else {
        for (let i = 0; i < anchors.length - 1; i++) {
          const a = anchors[i];
          const b = anchors[i + 1];
          if (localFraction >= a.t && localFraction <= b.t) {
            const span = b.t - a.t;
            const p = span > 1e-7 ? (localFraction - a.t) / span : 0;
            x = a.x + (b.x - a.x) * p;
            break;
          }
        }
      }
    }

    if (x == null && measurePos) {
      x = measurePos.x + measurePos.width * localFraction;
    }

    // Find nearest discrete beat index for reference (scoring/metadata)
    let beatIndex = this.currentBeatIndex;
    let bestDist = Infinity;
    for (let i = 0; i < this.beats.length; i++) {
      const bt = this.beats[i].timestamp.RealValue;
      const d = Math.abs(bt - absTime);
      if (d < bestDist) {
        bestDist = d;
        beatIndex = i;
      } else if (bt > absTime) {
        break;
      }
    }

    const refBeat = this.beats[beatIndex] ?? this.beats[0];
    const resolvedX = x ?? refBeat?.staffEntryX;
    if (resolvedX == null || !Number.isFinite(resolvedX)) return null;

    return {
      x: resolvedX,
      y: measurePos?.y ?? refBeat?.staffEntryY ?? 0,
      systemHeight: measurePos?.height ?? refBeat?.systemHeight ?? 100,
      measureIndex,
      measureLeft: measurePos?.x ?? refBeat?.measureLeft,
      measureRight: measurePos ? measurePos.x + measurePos.width : refBeat?.measureRight,
      localFraction,
      beatIndex,
    };
  }

  /**
   * Smoothly positions the visual playhead cursor at the exact continuous real-time
   * quarter-note position (60/120fps, zero barline clamping stall, smooth line-wrap transition).
   */
  setContinuousQuarterBeat(quarterBeat: number): RealTimeBeatPosition | null {
    const rt = this.getRealTimePositionForQuarterBeat(quarterBeat);
    if (!rt) return null;
    this.currentBeatIndex = rt.beatIndex;
    this.lastContinuousQuarterBeat = quarterBeat;
    if (!this.cursorElement || !this.isVisible) return rt;

    if (this.cursorAnimFrame) {
      cancelAnimationFrame(this.cursorAnimFrame);
      this.cursorAnimFrame = null;
    }

    this.cursorElement.setAttribute("display", "block");

    // Graceful opacity fade-in across system/line wraps (instead of hard visual pop)
    const nowPerf = performance.now();
    if (
      this.lastRenderedSystemY !== null &&
      Math.abs(rt.y - this.lastRenderedSystemY) > 12
    ) {
      this.lineWrapFadeStartMs = nowPerf;
    }
    this.lastRenderedSystemY = rt.y;

    if (this.lineWrapFadeStartMs !== null) {
      const elapsed = nowPerf - this.lineWrapFadeStartMs;
      if (elapsed < 110) {
        const alpha = 0.35 + 0.65 * (elapsed / 110);
        this.cursorElement.setAttribute("opacity", alpha.toFixed(2));
      } else {
        this.cursorElement.setAttribute("opacity", "1");
        this.lineWrapFadeStartMs = null;
      }
    } else {
      this.cursorElement.setAttribute("opacity", "1");
    }

    const width = Math.max(12, this.unitInPixels * 1.5);
    const topY = rt.y - 8;
    const height = rt.systemHeight + 16;

    // Position centered directly on rt.x with ZERO per-measure barline clamping!
    this.applyCursorTransform(rt.x, topY, height, width);

    this.scrollIntoView(rt.x);
    this.scrollToSystemIfChanged(rt.y, rt.systemHeight);
    return rt;
  }

  /** Find graphical notes matching `midiNote` at any specific beat index (not only currentBeatIndex). */
  findGraphicalNotesAtBeatIndex(beatIndex: number, midiNote: number, staffIndexFilter?: number): any[] {
    const beat = this.beats[beatIndex];
    if (!beat) return [];

    const osmdHalfTone = midiNote - this.transposeOffset;
    const graphicSheet = this.osmd.GraphicSheet;
    const measures = this.osmd.Sheet?.SourceMeasures || [];

    const measureStartTime =
      this.measureStarts[beat.measureIndex] ??
      (() => {
        let acc = 0;
        for (let i = 0; i < beat.measureIndex; i++) {
          const m = measures[i];
          acc +=
            m.Duration?.RealValue ??
            m.ActiveTimeSignature.Numerator * (1 / m.ActiveTimeSignature.Denominator);
        }
        return acc;
      })();

    const beatTime = beat.timestamp.RealValue;
    const EPSILON = 1e-2;
    const matchingNotes: any[] = [];
    const measureList = graphicSheet.MeasureList?.[beat.measureIndex];
    if (!measureList) return [];

    for (let staffIdx = 0; staffIdx < measureList.length; staffIdx++) {
      if (staffIndexFilter !== undefined && staffIdx !== staffIndexFilter) continue;
      const measure = measureList[staffIdx];
      if (!measure) continue;

      for (const staffEntry of measure.staffEntries || []) {
        const relativeTime = staffEntry.sourceStaffEntry?.Timestamp?.RealValue;
        if (relativeTime == null) continue;
        const absoluteEntryTime = measureStartTime + relativeTime;
        if (Math.abs(absoluteEntryTime - beatTime) > EPSILON) continue;

        for (const gve of staffEntry.graphicalVoiceEntries || []) {
          for (const gn of gve.notes || []) {
            const halfTone = gn.sourceNote?.halfTone;
            const isRest = gn.sourceNote?.isRest?.() || gn.sourceNote?.IsRest || false;
            if (isRest) continue;
            if (halfTone === osmdHalfTone) {
              matchingNotes.push(gn);
            }
          }
        }
      }
    }

    return matchingNotes;
  }

  getCurrentBeat(): Beat | null {
    return this.beats[this.currentBeatIndex] || null;
  }

  getBeatAt(index: number): Beat | null {
    return this.beats[index] || null;
  }

  getStaffCount(): number {
  return this.osmd.Sheet?.Staves?.length ?? 1;
}

getHandNotesForBeat(index: number) {
  const beat = this.beats[index];
  if (!beat) return null;
  const toMidi = (a?: number[]) => (a ?? []).map((ht) => ht + this.transposeOffset);
  return {
    isNoteStart: beat.isNoteStart === true,
    start: { left: toMidi(beat.startByHand?.left), right: toMidi(beat.startByHand?.right) },
    active: { left: toMidi(beat.activeByHand?.left), right: toMidi(beat.activeByHand?.right) },
  };
}

  getTotalBeats(): number {
    return this.beats.length;
  }

  getCurrentIndex(): number {
    return this.currentBeatIndex;
  }

  getBeatDurationInQuarters(beatIndex: number): number {
  const beat = this.beats[beatIndex];
  const next = this.beats[beatIndex + 1];
  if (!beat || !next) return 1; // fallback: one quarter note

  // timestamp.RealValue: 1.0 = whole note, so ×4 converts to quarter-note units
  const diff = (next.timestamp.RealValue - beat.timestamp.RealValue) * 4;
  return Math.max(diff, 0.0625); // guard against 0/negative
}

  setPosition(beatIndex: number) {
    if (beatIndex >= 0 && beatIndex < this.beats.length) {
      this.currentBeatIndex = beatIndex;
      this.lastContinuousQuarterBeat = null;
      console.log(`📍 Set position to beat ${beatIndex}`);
      this.updateCursorPosition();
    } else {
      console.error(
        `❌ Invalid beat index: ${beatIndex} (valid range: 0-${this.beats.length - 1})`
      );
    }
  }

  show() {
    this.isVisible = true;
    console.log(`👁️ Showing cursor`);
    this.updateCursorPosition();
  }

  hide() {
    this.isVisible = false;
    console.log(`🙈 Hiding cursor`);
    if (this.cursorElement) {
      this.cursorElement.setAttribute("display", "none");
    }
  }

  

  destroy() {
    if (this.cursorAnimFrame) {
      cancelAnimationFrame(this.cursorAnimFrame);
      this.cursorAnimFrame = null;
    }
    if (this.flashResetTimer) {
      clearTimeout(this.flashResetTimer);
      this.flashResetTimer = null;
    }
    this.isPlaying = false;
    if (this.cursorElement) {
      this.cursorElement.remove();
      this.cursorElement = null;
    }
    this.cursorBandEl = null;
    this.cursorNeedleEl = null;
    if (this.osmd.cursor) {
      this.osmd.cursor.hide();
    }
    console.log(`🗑️ Cursor destroyed`);
  }

  startPlayback() {
    this.isPlaying = true;
    this.updateCursorPosition();
  }

  stopPlayback() {
    if (this.cursorAnimFrame) {
      cancelAnimationFrame(this.cursorAnimFrame);
      this.cursorAnimFrame = null;
    }
    this.isPlaying = false;
    if (this.lastContinuousQuarterBeat != null) {
      this.setContinuousQuarterBeat(this.lastContinuousQuarterBeat);
    } else {
      this.updateCursorPosition();
    }
  }

  getCurrentExpectedNotes(): number[] {
    const beat = this.getCurrentBeat();
    return beat?.expectedNotes || [];
  }

  getCurrentExpectedMIDI(): number[] {
    return this.getCurrentExpectedNotes().map(
      (ht) => ht + this.transposeOffset
    );
  }

  isCurrentBeatNoteStart(): boolean {
    const beat = this.getCurrentBeat();
    return beat?.isNoteStart ?? false;
  }

findGraphicalNotesAtCurrentBeat(midiNote: number, staffIndexFilter?: number): any[] {
  const beat = this.getCurrentBeat();
  if (!beat) return [];

  const osmdHalfTone = midiNote - this.transposeOffset;

  const graphicSheet = this.osmd.GraphicSheet;
  const measures = this.osmd.Sheet?.SourceMeasures || [];

  let measureStartTime = 0;
  for (let i = 0; i < beat.measureIndex; i++) {
    const m = measures[i];
    measureStartTime += m.Duration?.RealValue ??
      (m.ActiveTimeSignature.Numerator * (1 / m.ActiveTimeSignature.Denominator));
  }

  const beatTime = beat.timestamp.RealValue;
  const EPSILON = 1e-2;
  const matchingNotes: any[] = [];

  const measureList = graphicSheet.MeasureList?.[beat.measureIndex];
  if (!measureList) return [];

  for (let staffIdx = 0; staffIdx < measureList.length; staffIdx++) {
    // ✅ Skip staves we don't want
    if (staffIndexFilter !== undefined && staffIdx !== staffIndexFilter) continue;

    const measure = measureList[staffIdx];

    for (const staffEntry of measure.staffEntries || []) {
      const relativeTime = staffEntry.sourceStaffEntry?.Timestamp?.RealValue;
      if (relativeTime == null) continue;

      const absoluteEntryTime = measureStartTime + relativeTime;
      if (Math.abs(absoluteEntryTime - beatTime) > EPSILON) continue;

      for (const gve of staffEntry.graphicalVoiceEntries || []) {
        for (const gn of gve.notes || []) {
          const halfTone = gn.sourceNote?.halfTone;
          const isRest = gn.sourceNote?.isRest?.() || gn.sourceNote?.IsRest || false;
          if (isRest) continue;

          if (halfTone === osmdHalfTone) {
            matchingNotes.push(gn);
          }
        }
      }
    }
  }

  return matchingNotes;
}

setInterpolatedPosition(progress: number) {
  if (!this.cursorElement) return;

  const currentBeat = this.beats[this.currentBeatIndex];
  const nextBeat = this.beats[this.currentBeatIndex + 1];
  if (!currentBeat?.staffEntryX) return;

  const margin = this.unitInPixels * 0.5;

  const widthFor = (beat: Beat) => {
    let w = this.unitInPixels * 2.5;
    if (beat.measureLeft != null && beat.measureRight != null) {
      const available = beat.measureRight - beat.measureLeft - margin * 2;
      if (available > 0 && available < w) w = available;
    }
    return w;
  };

  const clampX = (rawX: number, beat: Beat, width: number) => {
    let x = rawX;
    if (beat.measureLeft != null) x = Math.max(x, beat.measureLeft + margin);
    if (beat.measureRight != null) x = Math.min(x, beat.measureRight - width - margin);
    return x;
  };

  const currentWidth = widthFor(currentBeat);
  const currentX = clampX(currentBeat.staffEntryX - currentWidth / 2, currentBeat, currentWidth);

  const nextX = (nextBeat?.staffEntryX && nextBeat.staffEntryY === currentBeat.staffEntryY)
    ? clampX(nextBeat.staffEntryX - widthFor(nextBeat) / 2, nextBeat, widthFor(nextBeat))
    : currentX;

  // ✅ progress already goes 0→1 across the full beat — no early arrival
  const interpolatedX = currentX + (nextX - currentX) * progress + currentWidth / 2;
  this.applyCursorTransform(interpolatedX, (currentBeat.staffEntryY ?? 0) - 8, (currentBeat.systemHeight ?? 100) + 16, currentWidth);
}

flashCorrect() {
  if (!this.cursorElement) return;
  this.applyPlayheadStyle("correct");
  if (this.flashResetTimer) clearTimeout(this.flashResetTimer);
  this.flashResetTimer = setTimeout(() => {
    this.flashResetTimer = null;
    this.applyPlayheadStyle("steady");
  }, 180);
}

flashIncorrect() {
  if (!this.cursorElement) return;
  this.applyPlayheadStyle("incorrect");
  if (this.flashResetTimer) clearTimeout(this.flashResetTimer);
  this.flashResetTimer = setTimeout(() => {
    this.flashResetTimer = null;
    this.applyPlayheadStyle("steady");
  }, 200);
}

setDefaultColor(beatIndex: number) {
  if (!this.cursorElement) return;
  if (this.flashResetTimer) return; // Don't clobber active green/red hit pulse
  const beat = this.beats[beatIndex];
  if (!beat) return;

  if (beat.isNoteStart && beat.expectedNotes.length > 0) {
    this.applyPlayheadStyle("steady");
  } else if (beat.expectedNotes.length > 0) {
    this.applyPlayheadStyle("sustain");
  } else {
    this.applyPlayheadStyle("rest");
  }
}

getExpectedNotesByStaff(): { treble: number[], bass: number[] } {
  const beat = this.getCurrentBeat();
  if (!beat) return { treble: [], bass: [] };

  const graphicSheet = this.osmd.GraphicSheet;
  const measures = this.osmd.Sheet?.SourceMeasures || [];

  let measureStartTime = 0;
  for (let i = 0; i < beat.measureIndex; i++) {
    const m = measures[i];
    measureStartTime += m.Duration?.RealValue ??
      (m.ActiveTimeSignature.Numerator * (1 / m.ActiveTimeSignature.Denominator));
  }

  const beatTime = beat.timestamp.RealValue;
  const EPSILON = 1e-2;
  const measureList = graphicSheet.MeasureList?.[beat.measureIndex];

  const result = { treble: [] as number[], bass: [] as number[] };
  if (!measureList) return result;

  for (let staffIdx = 0; staffIdx < measureList.length; staffIdx++) {
    const measure = measureList[staffIdx];
    for (const staffEntry of measure.staffEntries || []) {
      const relativeTime = staffEntry.sourceStaffEntry?.Timestamp?.RealValue;
      if (relativeTime == null) continue;
      if (Math.abs(measureStartTime + relativeTime - beatTime) > EPSILON) continue;

      for (const gve of staffEntry.graphicalVoiceEntries || []) {
        for (const gn of gve.notes || []) {
          const ht = gn.sourceNote?.halfTone;
          const isRest = gn.sourceNote?.isRest?.() || gn.sourceNote?.IsRest || false;
          if (isRest || ht == null) continue;
          const midi = ht + this.transposeOffset;
          if (staffIdx === 0) result.treble.push(midi);
          else result.bass.push(midi);
        }
      }
    }
  }
  return result;
}
}



export function useBeatCursor(
  osmdRef: React.MutableRefObject<any>
) {
  const [beatCursor, setBeatCursor] = React.useState<BeatCursor | null>(null);
  const [currentBeatIndex, setCurrentBeatIndex] = React.useState(0);
  const [totalBeats, setTotalBeats] = React.useState(0);

  React.useEffect(() => {
  const osmd = osmdRef.current;
  
  
  


  if (!osmd || !osmd.Sheet || !osmd.GraphicSheet) {
    console.log("⏳ OSMD not ready yet...");
    return;
  }

  console.log("🎬 Initializing BeatCursor AFTER OSMD ready");

  const cursor = new BeatCursor(osmd);
  setBeatCursor(cursor);
  setTotalBeats(cursor.getTotalBeats());

  return () => {
    cursor.destroy();
  };
}, [osmdRef.current?.GraphicSheet]);

  const next = () => {
    if (beatCursor?.next()) {
      setCurrentBeatIndex(beatCursor.getCurrentIndex());
    }
  };  

  const previous = () => {
    if (beatCursor?.previous()) {
      setCurrentBeatIndex(beatCursor.getCurrentIndex());
    }
  };


  const reset = () => {
    beatCursor?.reset();
    setCurrentBeatIndex(0);
  };

  const refreshPositions = () => {
    beatCursor?.refreshPositions();
  };



  return {
    beatCursor,
    currentBeatIndex,
    totalBeats,
    next,
    previous,
    reset,
    refreshPositions,
  };
}