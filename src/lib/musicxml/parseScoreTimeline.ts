import type {
  ParsedScoreTimeline,
  PracticeSlice,
  ScoreMeasureInfo,
  ScoreNoteEvent,
} from "@/types/keynata";

const STEP_SEMITONES: Record<string, number> = {
  C: 0,
  D: 2,
  E: 4,
  F: 5,
  G: 7,
  A: 9,
  B: 11,
};

const NOTE_NAMES = [
  "C",
  "C#",
  "D",
  "Eb",
  "E",
  "F",
  "F#",
  "G",
  "Ab",
  "A",
  "Bb",
  "B",
];

const FIFTHS_TO_MAJOR_KEY: Record<number, string> = {
  [-7]: "Cb Major",
  [-6]: "Gb Major",
  [-5]: "Db Major",
  [-4]: "Ab Major",
  [-3]: "Eb Major",
  [-2]: "Bb Major",
  [-1]: "F Major",
  [0]: "C Major",
  [1]: "G Major",
  [2]: "D Major",
  [3]: "A Major",
  [4]: "E Major",
  [5]: "B Major",
  [6]: "F# Major",
  [7]: "C# Major",
};

export function midiToNoteName(midi: number): string {
  const safe = Math.max(0, Math.min(127, Math.round(midi)));
  const octave = Math.floor(safe / 12) - 1;
  return `${NOTE_NAMES[safe % 12]}${octave}`;
}

export function keyFifthsToLabel(fifths: number): string {
  const clamped = Math.max(-7, Math.min(7, Math.round(fifths)));
  return FIFTHS_TO_MAJOR_KEY[clamped] ?? "C Major";
}

function getDirectChildText(parent: Element, tagName: string): string | null {
  for (let i = 0; i < parent.children.length; i++) {
    const child = parent.children[i];
    if (child.tagName.toLowerCase() === tagName.toLowerCase()) {
      return child.textContent?.trim() ?? null;
    }
  }
  return null;
}

function getDirectChild(parent: Element, tagName: string): Element | null {
  for (let i = 0; i < parent.children.length; i++) {
    const child = parent.children[i];
    if (child.tagName.toLowerCase() === tagName.toLowerCase()) {
      return child;
    }
  }
  return null;
}

function hasDirectChild(parent: Element, tagName: string): boolean {
  return getDirectChild(parent, tagName) !== null;
}

function parseTempoFromMeasure(measureEl: Element): number | null {
  const sounds = measureEl.getElementsByTagName("sound");
  for (let i = 0; i < sounds.length; i++) {
    const tempoAttr = sounds[i].getAttribute("tempo");
    if (tempoAttr) {
      const parsed = Number(tempoAttr);
      if (Number.isFinite(parsed) && parsed >= 25 && parsed <= 280) {
        return Math.round(parsed);
      }
    }
  }

  const perMinutes = measureEl.getElementsByTagName("per-minute");
  for (let i = 0; i < perMinutes.length; i++) {
    const raw = perMinutes[i].textContent?.trim();
    if (raw) {
      const parsed = Number(raw);
      if (Number.isFinite(parsed) && parsed >= 25 && parsed <= 280) {
        return Math.round(parsed);
      }
    }
  }

  return null;
}

function checkIsTieStop(noteEl: Element): boolean {
  for (let i = 0; i < noteEl.children.length; i++) {
    const c = noteEl.children[i];
    if (c.tagName.toLowerCase() === "tie" && c.getAttribute("type") === "stop") {
      return true;
    }
    if (c.tagName.toLowerCase() === "notations") {
      const tieds = c.getElementsByTagName("tied");
      for (let j = 0; j < tieds.length; j++) {
        if (tieds[j].getAttribute("type") === "stop") return true;
      }
    }
  }
  return false;
}

interface ChordCandidate {
  rootPc: number;
  quality: ScoreMeasureInfo["chordQuality"];
  intervals: number[];
  diatonicWeight: number;
}

function buildDiatonicCandidates(keyFifths: number): ChordCandidate[] {
  const majorTonic = ((keyFifths * 7) % 12 + 12) % 12;
  const minorTonic = (majorTonic + 9) % 12;

  const majorDegrees: Array<{
    offset: number;
    quality: ScoreMeasureInfo["chordQuality"];
    intervals: number[];
    weight: number;
  }> = [
    { offset: 0, quality: "major", intervals: [0, 4, 7], weight: 1.4 },
    { offset: 7, quality: "dominant7", intervals: [0, 4, 7, 10], weight: 1.25 },
    { offset: 5, quality: "major", intervals: [0, 4, 7], weight: 1.2 },
    { offset: 9, quality: "minor", intervals: [0, 3, 7], weight: 1.1 },
    { offset: 2, quality: "minor", intervals: [0, 3, 7], weight: 1.0 },
    { offset: 4, quality: "minor", intervals: [0, 3, 7], weight: 0.9 },
    { offset: 11, quality: "diminished", intervals: [0, 3, 6], weight: 0.65 },
  ];

  const candidates: ChordCandidate[] = majorDegrees.map((d) => ({
    rootPc: (majorTonic + d.offset) % 12,
    quality: d.quality,
    intervals: d.intervals,
    diatonicWeight: d.weight,
  }));

  // Support minor key dominant (e.g. E7 in A minor) and minor iv / tonic variations
  const minorDominantPc = (minorTonic + 7) % 12;
  if (!candidates.some((c) => c.rootPc === minorDominantPc && c.quality === "dominant7")) {
    candidates.push({
      rootPc: minorDominantPc,
      quality: "dominant7",
      intervals: [0, 4, 7, 10],
      diatonicWeight: 0.95,
    });
  }
  if (!candidates.some((c) => c.rootPc === minorTonic && c.quality === "minor")) {
    candidates.push({
      rootPc: minorTonic,
      quality: "minor",
      intervals: [0, 3, 7],
      diatonicWeight: 1.05,
    });
  }

  return candidates;
}

function buildChordVoicing(
  rootPc: number,
  intervals: number[],
): { chordRootMidi: number; chordNotesMidi: number[] } {
  // Bass root in warm low-mid register F2 (41) .. E3 (52)
  let chordRootMidi = 36 + rootPc;
  if (chordRootMidi < 41) chordRootMidi += 12;

  // Close mid-register accompaniment voicing around C4 (52 .. 68)
  const chordNotesMidi = intervals.map((interval) => {
    let note = 48 + ((rootPc + interval) % 12);
    if (note < 52) note += 12;
    return note;
  });

  // Sort ascending for pleasant voice-leading
  chordNotesMidi.sort((a, b) => a - b);

  return { chordRootMidi, chordNotesMidi };
}

function inferMeasureChord(
  measureNotes: ScoreNoteEvent[],
  measureStartBeat: number,
  keyFifths: number,
  previousMeasure: ScoreMeasureInfo | null,
  measureIndex = 0,
  totalMeasures = 8,
): {
  chordRootMidi: number;
  chordQuality: ScoreMeasureInfo["chordQuality"];
  chordNotesMidi: number[];
} {
  const candidates = buildDiatonicCandidates(keyFifths);
  const isFinalBar = measureIndex >= totalMeasures - 1;

  // Musical Piano-Marvel-style pop cadence cycle for rest bars & single-note beginner bars
  // (0=I, 4=V, 5=vi, 3=IV, 1=ii)
  const popCadenceOrder = [0, 4, 5, 4, 3, 1, 0, 4];

  if (measureNotes.length === 0) {
    // Give rest bars real musical motion (e.g. V or IV turnaround) instead of freezing on one static chord!
    const targetIdx = isFinalBar
      ? 0
      : popCadenceOrder[measureIndex % popCadenceOrder.length];
    const cand = candidates[targetIdx] ?? candidates[0];
    const { chordRootMidi, chordNotesMidi } = buildChordVoicing(
      cand.rootPc,
      cand.intervals,
    );
    return {
      chordRootMidi,
      chordQuality: cand.quality,
      chordNotesMidi,
    };
  }

  const pcWeights = new Map<number, number>();
  let lowestMidi = Infinity;
  let lowestDownbeatMidi = Infinity;

  for (const n of measureNotes) {
    const pc = ((n.midi % 12) + 12) % 12;
    const isDownbeat = Math.abs(n.startBeat - measureStartBeat) < 0.15;
    const handMultiplier = n.hand === "left" ? 1.8 : 1.0;
    const beatMultiplier = isDownbeat ? 2.1 : 1.0;
    const durWeight = Math.max(0.25, Math.min(4, n.durationBeats));
    const w = durWeight * handMultiplier * beatMultiplier;
    pcWeights.set(pc, (pcWeights.get(pc) ?? 0) + w);

    if (n.midi < lowestMidi) lowestMidi = n.midi;
    if (isDownbeat && n.midi < lowestDownbeatMidi) lowestDownbeatMidi = n.midi;
  }

  // Beginner single-pitch measures (e.g. Whole Notes / Quarter Notes all on C4):
  // Reharmonize across bars with consonant I / vi / IV chords that CONTAIN the student's note!
  if (pcWeights.size === 1) {
    const onlyPc = [...pcWeights.keys()][0];
    if (isFinalBar) {
      const tonicCand = candidates[0];
      if (tonicCand.intervals.some((iv) => (tonicCand.rootPc + iv) % 12 === onlyPc)) {
        const v = buildChordVoicing(tonicCand.rootPc, tonicCand.intervals);
        return { chordRootMidi: v.chordRootMidi, chordQuality: tonicCand.quality, chordNotesMidi: v.chordNotesMidi };
      }
    }
    const preferredOrder = [
      popCadenceOrder[measureIndex % popCadenceOrder.length],
      0,
      5,
      3,
      4,
      1,
      2,
    ];
    for (const cIdx of preferredOrder) {
      const cand = candidates[cIdx];
      if (!cand) continue;
      if (cand.intervals.some((iv) => (cand.rootPc + iv) % 12 === onlyPc)) {
        const v = buildChordVoicing(cand.rootPc, cand.intervals);
        return { chordRootMidi: v.chordRootMidi, chordQuality: cand.quality, chordNotesMidi: v.chordNotesMidi };
      }
    }
  }

  const bassMidi = Number.isFinite(lowestDownbeatMidi) ? lowestDownbeatMidi : lowestMidi;
  const bassPc = Number.isFinite(bassMidi) ? ((bassMidi % 12) + 12) % 12 : -1;

  let bestCandidate = candidates[0];
  let bestScore = -Infinity;

  for (const cand of candidates) {
    const chordPcs = cand.intervals.map((iv) => (cand.rootPc + iv) % 12);
    let score = cand.diatonicWeight;

    for (const [pc, w] of pcWeights.entries()) {
      const idx = chordPcs.indexOf(pc);
      if (idx === 0) score += w * 3.0;
      else if (idx === 1) score += w * 2.2;
      else if (idx === 2) score += w * 1.8;
      else if (idx === 3) score += w * 1.1;
      else score -= w * 1.4;
    }

    if (bassPc === cand.rootPc) {
      score += 2.6;
    }

    // Gentle voice-leading continuity bonus if staying on same root across quiet bars
    if (previousMeasure && previousMeasure.chordRootMidi % 12 === cand.rootPc) {
      score += 0.2;
    }

    if (score > bestScore) {
      bestScore = score;
      bestCandidate = cand;
    }
  }

  const { chordRootMidi, chordNotesMidi } = buildChordVoicing(
    bestCandidate.rootPc,
    bestCandidate.intervals,
  );
  return {
    chordRootMidi,
    chordQuality: bestCandidate.quality,
    chordNotesMidi,
  };
}

function buildPracticeSlices(measures: ScoreMeasureInfo[]): {
  whole: PracticeSlice[];
  chopped: PracticeSlice[];
  minced: PracticeSlice[];
} {
  const n = measures.length;
  if (n === 0) {
    return {
      whole: [
        {
          id: "whole-1",
          label: "Full Piece",
          mode: "whole",
          startMeasure: 0,
          endMeasure: 0,
          startBeat: 0,
          endBeat: 4,
        },
      ],
      chopped: [],
      minced: [],
    };
  }

  const totalBeats =
    measures[n - 1].startBeat + measures[n - 1].durationBeats;

  const whole: PracticeSlice[] = [
    {
      id: "whole-1",
      label: `Full Piece (M1–M${n})`,
      mode: "whole",
      startMeasure: 0,
      endMeasure: n - 1,
      startBeat: 0,
      endBeat: totalBeats,
    },
  ];

  // Chopped: 2 to 4 large musical sections
  const chopped: PracticeSlice[] = [];
  const targetSections = n <= 3 ? 1 : n <= 8 ? 2 : n <= 14 ? 3 : 4;
  if (targetSections === 1) {
    chopped.push({
      id: "chopped-1",
      label: `Section 1 (M1–M${n})`,
      mode: "chopped",
      startMeasure: 0,
      endMeasure: n - 1,
      startBeat: measures[0].startBeat,
      endBeat: totalBeats,
    });
  } else {
    const chunkSize = Math.ceil(n / targetSections);
    for (let s = 0; s < targetSections; s++) {
      const startM = s * chunkSize;
      if (startM >= n) break;
      const endM = Math.min(n - 1, (s + 1) * chunkSize - 1);
      chopped.push({
        id: `chopped-${s + 1}`,
        label: `Part ${s + 1} (M${startM + 1}–M${endM + 1})`,
        mode: "chopped",
        startMeasure: startM,
        endMeasure: endM,
        startBeat: measures[startM].startBeat,
        endBeat: measures[endM].startBeat + measures[endM].durationBeats,
      });
    }
  }

  // Minced: micro-drills (1–2 measures for compact pieces, 3–4 measures for long pieces)
  const minced: PracticeSlice[] = [];
  const microSize = n <= 2 ? 1 : n <= 24 ? 2 : n <= 48 ? 4 : Math.ceil(n / 12);
  let idx = 1;
  for (let startM = 0; startM < n; startM += microSize) {
    const endM = Math.min(n - 1, startM + microSize - 1);
    const label =
      startM === endM ? `M${startM + 1}` : `M${startM + 1}–M${endM + 1}`;
    minced.push({
      id: `minced-${idx}`,
      label,
      mode: "minced",
      startMeasure: startM,
      endMeasure: endM,
      startBeat: measures[startM].startBeat,
      endBeat: measures[endM].startBeat + measures[endM].durationBeats,
    });
    idx++;
  }

  return { whole, chopped, minced };
}

interface RawMeasureBucket {
  measureNumber: number;
  beatsPerMeasure: number;
  beatType: number;
  keyFifths: number;
  isImplicit: boolean;
  maxCursorQuarter: number;
  rawNotes: Array<{
    midi: number;
    relBeat: number;
    durationBeats: number;
    hand: "right" | "left";
    voice: string;
    isTieStop?: boolean;
  }>;
}

export function parseScoreTimeline(
  xmlText: string,
  fallbackMeta?: { title?: string; bpm?: number },
): ParsedScoreTimeline {
  const defaultBpm = fallbackMeta?.bpm && fallbackMeta.bpm > 0 ? fallbackMeta.bpm : 100;
  const defaultTitle = fallbackMeta?.title || "Untitled Lesson";

  if (!xmlText || typeof DOMParser === "undefined") {
    return buildFallbackTimeline(defaultTitle, defaultBpm);
  }

  try {
    const parser = new DOMParser();
    const doc = parser.parseFromString(xmlText, "application/xml");
    if (doc.querySelector("parsererror")) {
      return buildFallbackTimeline(defaultTitle, defaultBpm);
    }

    const workTitle = doc.querySelector("work > work-title")?.textContent?.trim();
    const movementTitle = doc.querySelector("movement-title")?.textContent?.trim();
    const rawTitle = workTitle || movementTitle || "";
    const title =
      rawTitle && rawTitle.toLowerCase() !== "untitled score"
        ? rawTitle
        : defaultTitle;

    const partEls = Array.from(doc.querySelectorAll("score-partwise > part"));
    if (partEls.length === 0) {
      return buildFallbackTimeline(title, defaultBpm);
    }

    let globalBpm: number | null = null;
    let firstBeats = 4;
    let firstBeatType = 4;
    let firstKeyFifths = 0;
    let capturedFirstAttributes = false;

    const buckets: RawMeasureBucket[] = [];

    partEls.forEach((partEl, partIndex) => {
      let divisions = 1;
      let beatsPerMeasure = 4;
      let beatType = 4;
      let keyFifths = 0;

      const measureEls = Array.from(partEl.children).filter(
        (el) => el.tagName.toLowerCase() === "measure",
      );

      measureEls.forEach((measureEl, mIdx) => {
        if (!buckets[mIdx]) {
          const numAttr = Number(measureEl.getAttribute("number"));
          buckets[mIdx] = {
            measureNumber: Number.isFinite(numAttr) && numAttr >= 0 ? numAttr : mIdx + 1,
            beatsPerMeasure,
            beatType,
            keyFifths,
            isImplicit: measureEl.getAttribute("implicit") === "yes",
            maxCursorQuarter: 0,
            rawNotes: [],
          };
        }

        const bucket = buckets[mIdx];
        if (measureEl.getAttribute("implicit") === "yes") {
          bucket.isImplicit = true;
        }

        const detectedTempo = parseTempoFromMeasure(measureEl);
        if (detectedTempo && globalBpm === null) {
          globalBpm = detectedTempo;
        }

        let cursorDiv = 0;
        let lastNoteStartDiv = 0;

        for (let ci = 0; ci < measureEl.children.length; ci++) {
          const child = measureEl.children[ci];
          const tag = child.tagName.toLowerCase();

          if (tag === "attributes") {
            const divText = getDirectChildText(child, "divisions");
            if (divText) {
              const d = Number(divText);
              if (Number.isFinite(d) && d > 0) divisions = d;
            }

            const keyEl = getDirectChild(child, "key");
            if (keyEl) {
              const fifthsText = getDirectChildText(keyEl, "fifths");
              if (fifthsText !== null) {
                const f = Number(fifthsText);
                if (Number.isFinite(f)) keyFifths = f;
              }
            }

            const timeEl = getDirectChild(child, "time");
            if (timeEl) {
              const bText = getDirectChildText(timeEl, "beats");
              const btText = getDirectChildText(timeEl, "beat-type");
              if (bText && btText) {
                const b = Number(bText);
                const bt = Number(btText);
                if (Number.isFinite(b) && b > 0) beatsPerMeasure = b;
                if (Number.isFinite(bt) && bt > 0) beatType = bt;
              }
            }

            if (partIndex === 0 || timeEl) {
              bucket.beatsPerMeasure = beatsPerMeasure;
              bucket.beatType = beatType;
            }
            if (partIndex === 0 || keyEl) {
              bucket.keyFifths = keyFifths;
            }

            if (!capturedFirstAttributes) {
              firstBeats = beatsPerMeasure;
              firstBeatType = beatType;
              firstKeyFifths = keyFifths;
              capturedFirstAttributes = true;
            }
          } else if (tag === "direction") {
            if (globalBpm === null) {
              const sounds = child.getElementsByTagName("sound");
              for (let si = 0; si < sounds.length; si++) {
                const tAttr = Number(sounds[si].getAttribute("tempo"));
                if (Number.isFinite(tAttr) && tAttr >= 25 && tAttr <= 280) {
                  globalBpm = Math.round(tAttr);
                  break;
                }
              }
            }
          } else if (tag === "backup") {
            const durText = getDirectChildText(child, "duration");
            const dur = durText ? Number(durText) : 0;
            if (Number.isFinite(dur) && dur > 0) {
              cursorDiv = Math.max(0, cursorDiv - dur);
            }
          } else if (tag === "forward") {
            const durText = getDirectChildText(child, "duration");
            const dur = durText ? Number(durText) : 0;
            if (Number.isFinite(dur) && dur > 0) {
              cursorDiv += dur;
              lastNoteStartDiv = cursorDiv;
              bucket.maxCursorQuarter = Math.max(
                bucket.maxCursorQuarter,
                cursorDiv / divisions,
              );
            }
          } else if (tag === "note") {
            const isGrace = hasDirectChild(child, "grace");
            const isChord = hasDirectChild(child, "chord");
            const isRest = hasDirectChild(child, "rest");
            const durText = getDirectChildText(child, "duration");
            const durDiv = durText ? Number(durText) : 0;
            const validDurDiv = Number.isFinite(durDiv) && durDiv > 0 ? durDiv : 0;

            let noteStartDiv: number;
            if (isGrace) {
              noteStartDiv = cursorDiv;
            } else if (isChord) {
              noteStartDiv = lastNoteStartDiv;
            } else {
              noteStartDiv = cursorDiv;
              lastNoteStartDiv = cursorDiv;
              cursorDiv += validDurDiv;
              bucket.maxCursorQuarter = Math.max(
                bucket.maxCursorQuarter,
                cursorDiv / divisions,
              );
            }

            if (isRest) continue;

            const pitchEl = getDirectChild(child, "pitch");
            if (!pitchEl) continue;

            const step = getDirectChildText(pitchEl, "step")?.toUpperCase();
            const octaveText = getDirectChildText(pitchEl, "octave");
            const alterText = getDirectChildText(pitchEl, "alter");
            if (!step || !(step in STEP_SEMITONES) || octaveText === null) continue;

            const octave = Number(octaveText);
            const alter = alterText !== null ? Number(alterText) : 0;
            if (!Number.isFinite(octave) || !Number.isFinite(alter)) continue;

            const midi = (octave + 1) * 12 + STEP_SEMITONES[step] + alter;
            if (midi < 0 || midi > 127) continue;

            const staffText = getDirectChildText(child, "staff");
            const staffNum = staffText ? Number(staffText) : 1;
            const hand: "right" | "left" =
              partIndex > 0 || staffNum >= 2 ? "left" : "right";

            const voice = getDirectChildText(child, "voice") || "1";
            const relBeat = noteStartDiv / divisions;
            const durationBeats = isGrace
              ? 0.15
              : Math.max(0.125, validDurDiv / divisions);
            const isTieStop = checkIsTieStop(child);

            bucket.rawNotes.push({
              midi,
              relBeat,
              durationBeats,
              hand,
              voice,
              ...(isTieStop ? { isTieStop: true } : {}),
            });
          }
        }
      });
    });

    if (buckets.length === 0) {
      return buildFallbackTimeline(title, globalBpm ?? defaultBpm);
    }

    const notes: ScoreNoteEvent[] = [];
    const measures: ScoreMeasureInfo[] = [];
    let runningBeat = 0;

    for (let mIdx = 0; mIdx < buckets.length; mIdx++) {
      const b = buckets[mIdx];
      const nominalQuarters = b.beatsPerMeasure * (4 / b.beatType);
      const isShortPickup =
        (b.isImplicit || mIdx === 0) &&
        b.maxCursorQuarter > 0 &&
        b.maxCursorQuarter < nominalQuarters - 0.05;

      const durationBeats = isShortPickup
        ? b.maxCursorQuarter
        : nominalQuarters;

      const measureNotes: ScoreNoteEvent[] = [];
      for (const rn of b.rawNotes) {
        const evt: ScoreNoteEvent = {
          midi: rn.midi,
          startBeat: runningBeat + rn.relBeat,
          durationBeats: rn.durationBeats,
          measureIndex: mIdx,
          hand: rn.hand,
          voice: rn.voice,
          ...(rn.isTieStop ? { isTieStop: true } : {}),
        };
        measureNotes.push(evt);
        notes.push(evt);
      }

      const prevMeasure = measures.length > 0 ? measures[measures.length - 1] : null;
      const chord = inferMeasureChord(
        measureNotes,
        runningBeat,
        b.keyFifths,
        prevMeasure,
        mIdx,
        buckets.length,
      );

      measures.push({
        measureIndex: mIdx,
        measureNumber: b.measureNumber,
        startBeat: runningBeat,
        durationBeats,
        beatsPerMeasure: b.beatsPerMeasure,
        beatType: b.beatType,
        chordRootMidi: chord.chordRootMidi,
        chordQuality: chord.chordQuality,
        chordNotesMidi: chord.chordNotesMidi,
      });

      runningBeat += durationBeats;
    }

    notes.sort((a, b) => a.startBeat - b.startBeat || a.midi - b.midi);

    // Extend duration of tied-start notes across barlines/beats while preserving isTieStop flags
    const activeTies = new Map<string, ScoreNoteEvent>();
    for (const evt of notes) {
      const key = `${evt.hand}:${evt.midi}`;
      if (evt.isTieStop) {
        const origin = activeTies.get(key);
        if (origin) {
          origin.durationBeats += evt.durationBeats;
        }
      } else {
        activeTies.set(key, evt);
      }
    }

    const slices = buildPracticeSlices(measures);

    return {
      title,
      bpm: globalBpm ?? defaultBpm,
      beatsPerMeasure: firstBeats,
      beatType: firstBeatType,
      keyFifths: firstKeyFifths,
      totalBeats: runningBeat,
      totalMeasures: measures.length,
      notes,
      measures,
      slices,
    };
  } catch {
    return buildFallbackTimeline(defaultTitle, defaultBpm);
  }
}

function buildFallbackTimeline(title: string, bpm: number): ParsedScoreTimeline {
  const { chordRootMidi, chordNotesMidi } = buildChordVoicing(0, [0, 4, 7]);
  const measures: ScoreMeasureInfo[] = [
    {
      measureIndex: 0,
      measureNumber: 1,
      startBeat: 0,
      durationBeats: 4,
      beatsPerMeasure: 4,
      beatType: 4,
      chordRootMidi,
      chordQuality: "major",
      chordNotesMidi,
    },
  ];
  return {
    title,
    bpm,
    beatsPerMeasure: 4,
    beatType: 4,
    keyFifths: 0,
    totalBeats: 4,
    totalMeasures: 1,
    notes: [],
    measures,
    slices: buildPracticeSlices(measures),
  };
}
