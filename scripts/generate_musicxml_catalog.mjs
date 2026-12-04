#!/usr/bin/env node
/**
 * Keynata Comprehensive MusicXML 3.1 Catalog & Curriculum Generator
 *
 * Generates:
 *  - public/musicxml/method/{1A..6E}/*.musicxml   (Method 1A #11-20 + 1B..6E)
 *  - public/musicxml/technique/{1A..6E}/*.musicxml (Technique 1A..6E)
 *  - public/musicxml/library/*.musicxml            (28 Public Domain piano scores)
 *  - public/unitLessonsData2.json                  (30 Method units, 223 lessons)
 *  - public/topLessons.json                        (30 Method unit selectors)
 *  - public/techniques.json                        (30 Technique units, ~195 drills)
 *  - public/library-seed.json                      (8 collections, 43 library pieces)
 *
 * All generated MusicXML files conform strictly to MusicXML 3.1 Partwise,
 * grand staff (<staves>2</staves>, G2 + F4), <divisions>4</divisions>,
 * balanced per-measure beat durations on both staves, and OSMD-safe markup.
 */

import fs from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);
const ROOT = path.resolve(__dirname, "..");
const PUBLIC_DIR = path.join(ROOT, "public");

// ---------------------------------------------------------------------------
// 1. Music Theory, Pitch Spelling & Key Signatures
// ---------------------------------------------------------------------------

const KEY_SIGNATURES = {
  "C Major":  { fifths: 0,  mode: "major", tonicPc: 0,  alters: {}, preferFlats: false, scale: [0, 2, 4, 5, 7, 9, 11] },
  "G Major":  { fifths: 1,  mode: "major", tonicPc: 7,  alters: { F: 1 }, preferFlats: false, scale: [7, 9, 11, 0, 2, 4, 6] },
  "D Major":  { fifths: 2,  mode: "major", tonicPc: 2,  alters: { F: 1, C: 1 }, preferFlats: false, scale: [2, 4, 6, 7, 9, 11, 1] },
  "A Major":  { fifths: 3,  mode: "major", tonicPc: 9,  alters: { F: 1, C: 1, G: 1 }, preferFlats: false, scale: [9, 11, 1, 2, 4, 6, 8] },
  "E Major":  { fifths: 4,  mode: "major", tonicPc: 4,  alters: { F: 1, C: 1, G: 1, D: 1 }, preferFlats: false, scale: [4, 6, 8, 9, 11, 1, 3] },
  "F Major":  { fifths: -1, mode: "major", tonicPc: 5,  alters: { B: -1 }, preferFlats: true, scale: [5, 7, 9, 10, 0, 2, 4] },
  "Bb Major": { fifths: -2, mode: "major", tonicPc: 10, alters: { B: -1, E: -1 }, preferFlats: true, scale: [10, 0, 2, 3, 5, 7, 9] },
  "Eb Major": { fifths: -3, mode: "major", tonicPc: 3,  alters: { B: -1, E: -1, A: -1 }, preferFlats: true, scale: [3, 5, 7, 8, 10, 0, 2] },
  "Ab Major": { fifths: -4, mode: "major", tonicPc: 8,  alters: { B: -1, E: -1, A: -1, D: -1 }, preferFlats: true, scale: [8, 10, 0, 1, 3, 5, 7] },
  "A Minor":  { fifths: 0,  mode: "minor", tonicPc: 9,  alters: {}, preferFlats: false, scale: [9, 11, 0, 2, 4, 5, 7], leadingPc: 8 },
  "E Minor":  { fifths: 1,  mode: "minor", tonicPc: 4,  alters: { F: 1 }, preferFlats: false, scale: [4, 6, 7, 9, 11, 0, 2], leadingPc: 3 },
  "B Minor":  { fifths: 2,  mode: "minor", tonicPc: 11, alters: { F: 1, C: 1 }, preferFlats: false, scale: [11, 1, 2, 4, 6, 7, 9], leadingPc: 10 },
  "C# Minor": { fifths: 4,  mode: "minor", tonicPc: 1,  alters: { F: 1, C: 1, G: 1, D: 1 }, preferFlats: false, scale: [1, 3, 4, 6, 8, 9, 11], leadingPc: 0 },
  "D Minor":  { fifths: -1, mode: "minor", tonicPc: 2,  alters: { B: -1 }, preferFlats: true, scale: [2, 4, 5, 7, 9, 10, 0], leadingPc: 1 },
  "G Minor":  { fifths: -2, mode: "minor", tonicPc: 7,  alters: { B: -1, E: -1 }, preferFlats: true, scale: [7, 9, 10, 0, 2, 3, 5], leadingPc: 6 },
  "C Minor":  { fifths: -3, mode: "minor", tonicPc: 0,  alters: { B: -1, E: -1, A: -1 }, preferFlats: true, scale: [0, 2, 3, 5, 7, 8, 10], leadingPc: 11 },
};

const STEP_BASE_PC = { C: 0, D: 2, E: 4, F: 5, G: 7, A: 9, B: 11 };

const SHARP_NAMES = ["C", "C#", "D", "D#", "E", "F", "F#", "G", "G#", "A", "A#", "B"];
const FLAT_NAMES  = ["C", "Db", "D", "Eb", "E", "F", "Gb", "G", "Ab", "A", "Bb", "B"];

// Key-specific pitch class spelling maps so scales & melodies never misspell leading tones or key degrees
const KEY_PC_SPELL = {
  "C Major":  ["C", "C#", "D", "Eb", "E", "F", "F#", "G", "G#", "A", "Bb", "B"],
  "G Major":  ["C", "C#", "D", "D#", "E", "F", "F#", "G", "G#", "A", "Bb", "B"],
  "D Major":  ["C", "C#", "D", "D#", "E", "F", "F#", "G", "G#", "A", "A#", "B"],
  "A Major":  ["C", "C#", "D", "D#", "E", "F", "F#", "G", "G#", "A", "A#", "B"],
  "E Major":  ["C", "C#", "D", "D#", "E", "F", "F#", "G", "G#", "A", "A#", "B"],
  "F Major":  ["C", "Db", "D", "Eb", "E", "F", "F#", "G", "Ab", "A", "Bb", "B"],
  "Bb Major": ["C", "Db", "D", "Eb", "E", "F", "Gb", "G", "Ab", "A", "Bb", "B"],
  "Eb Major": ["C", "Db", "D", "Eb", "E", "F", "Gb", "G", "Ab", "A", "Bb", "B"],
  "Ab Major": ["C", "Db", "D", "Eb", "E", "F", "Gb", "G", "Ab", "A", "Bb", "B"],
  "A Minor":  ["C", "C#", "D", "D#", "E", "F", "F#", "G", "G#", "A", "Bb", "B"],
  "E Minor":  ["C", "C#", "D", "D#", "E", "F", "F#", "G", "G#", "A", "Bb", "B"],
  "B Minor":  ["C", "C#", "D", "D#", "E", "F", "F#", "G", "G#", "A", "A#", "B"],
  "C# Minor": ["C", "C#", "D", "D#", "E", "F", "F#", "G", "G#", "A", "A#", "B"],
  "D Minor":  ["C", "C#", "D", "Eb", "E", "F", "F#", "G", "Ab", "A", "Bb", "B"],
  "G Minor":  ["C", "C#", "D", "Eb", "E", "F", "F#", "G", "Ab", "A", "Bb", "B"],
  "C Minor":  ["C", "Db", "D", "Eb", "E", "F", "F#", "G", "Ab", "A", "Bb", "B"],
};

function parseNoteToken(token) {
  const m = /^([A-Ga-g])(#|b|x|bb)?(-?\d)$/.exec(token.trim());
  if (!m) throw new Error(`Invalid note token: "${token}"`);
  const step = m[1].toUpperCase();
  const accStr = m[2] || "";
  const octave = Number(m[3]);
  const alter = accStr === "#" ? 1 : accStr === "b" ? -1 : accStr === "x" ? 2 : accStr === "bb" ? -2 : 0;
  const midi = (octave + 1) * 12 + STEP_BASE_PC[step] + alter;
  return { step, alter, octave, midi };
}

function midiToToken(midi, keySignature = "C Major") {
  const pc = ((midi % 12) + 12) % 12;
  const octave = Math.floor(midi / 12) - 1;
  const table = KEY_PC_SPELL[keySignature] || SHARP_NAMES;
  const name = table[pc];
  return `${name}${octave}`;
}

function noteNameToMidi(token) {
  return parseNoteToken(token).midi;
}

function degreeToMidi(keySignature, degree, octaveOffset = 0, baseOctave = 4) {
  const key = KEY_SIGNATURES[keySignature] || KEY_SIGNATURES["C Major"];
  const idx = ((degree % 7) + 7) % 7;
  const extraOct = Math.floor(degree / 7);
  const pc = key.scale[idx];
  const tonicPc = key.tonicPc;
  const wrap = pc < tonicPc ? 1 : 0;
  return (baseOctave + octaveOffset + extraOct + wrap + 1) * 12 + pc;
}

function triadForDegree(keySignature, degree, baseOctave = 3, harmonicMinor = false) {
  const key = KEY_SIGNATURES[keySignature] || KEY_SIGNATURES["C Major"];
  const getScaleMidi = (deg) => {
    let m = degreeToMidi(keySignature, deg, 0, baseOctave);
    if (harmonicMinor && key.mode === "minor" && ((deg % 7) + 7) % 7 === 6) {
      m += 1;
    }
    return m;
  };
  return [getScaleMidi(degree), getScaleMidi(degree + 2), getScaleMidi(degree + 4)];
}

function seventhForDegree(keySignature, degree, baseOctave = 3, harmonicMinor = true) {
  const tri = triadForDegree(keySignature, degree, baseOctave, harmonicMinor);
  const key = KEY_SIGNATURES[keySignature] || KEY_SIGNATURES["C Major"];
  let sev = degreeToMidi(keySignature, degree + 6, 0, baseOctave);
  if (harmonicMinor && key.mode === "minor" && (((degree + 6) % 7) + 7) % 7 === 6) {
    sev += 1;
  }
  return [...tri, sev];
}

// ---------------------------------------------------------------------------
// 2. MusicXML 3.1 Builder & Validator (divisions = 4)
// ---------------------------------------------------------------------------

const DUR_TO_TYPE = {
  1:  { type: "16th",    dots: 0 },
  2:  { type: "eighth",  dots: 0 },
  3:  { type: "eighth",  dots: 1 },
  4:  { type: "quarter", dots: 0 },
  6:  { type: "quarter", dots: 1 },
  8:  { type: "half",    dots: 0 },
  12: { type: "half",    dots: 1 },
  16: { type: "whole",   dots: 0 },
};

function splitIntoStandardDurs(total) {
  const allowed = [16, 12, 8, 6, 4, 3, 2, 1];
  const parts = [];
  let rem = total;
  while (rem > 0) {
    const d = allowed.find((a) => a <= rem);
    if (!d) throw new Error(`Cannot decompose duration ${total}`);
    parts.push(d);
    rem -= d;
  }
  return parts;
}

function xmlEscape(s) {
  return String(s)
    .replace(/&/g, "&amp;")
    .replace(/</g, "&lt;")
    .replace(/>/g, "&gt;")
    .replace(/"/g, "&quot;")
    .replace(/'/g, "&apos;");
}

function accidentalName(alter) {
  if (alter === 1) return "sharp";
  if (alter === -1) return "flat";
  if (alter === 0) return "natural";
  if (alter === 2) return "double-sharp";
  if (alter === -2) return "flat-flat";
  return null;
}

function renderStaffMeasureXml({ events, staff, voice, measureDivs, keyInfo, keySignature }) {
  const activeAlters = new Map();
  const getBarAlter = (step, octave) => {
    const k = `${step}${octave}`;
    if (activeAlters.has(k)) return activeAlters.get(k);
    return keyInfo.alters[step] ?? 0;
  };

  if (!events || events.length === 0) {
    const typeTag = measureDivs === 16 ? "<type>whole</type>" : "";
    return {
      xml: `      <note><rest measure="yes"/><duration>${measureDivs}</duration><voice>${voice}</voice>${typeTag}<staff>${staff}</staff></note>\n`,
      totalDur: measureDivs,
    };
  }

  let totalDur = 0;
  let xml = "";

  for (const ev of events) {
    if (ev.dyn) {
      xml += `      <direction placement="${staff === 1 ? "below" : "above"}"><direction-type><dynamics><${ev.dyn}/></dynamics></direction-type><staff>${staff}</staff></direction>\n`;
    }

    const d = ev.d;
    if (!DUR_TO_TYPE[d]) {
      // Auto-split composite durations cleanly (ties for notes, sequential rests for rests)
      const chunks = splitIntoStandardDurs(d);
      if (ev.r) {
        for (const cd of chunks) {
          const meta = DUR_TO_TYPE[cd];
          const dotXml = meta.dots ? "<dot/>" : "";
          xml += `      <note><rest/><duration>${cd}</duration><voice>${voice}</voice><type>${meta.type}</type>${dotXml}<staff>${staff}</staff></note>\n`;
        }
      } else {
        chunks.forEach((cd, ci) => {
          const tie = chunks.length > 1
            ? ci === 0 ? "start" : ci === chunks.length - 1 ? "stop" : "continue"
            : ev.tie;
          xml += renderSingleEventNote({ ...ev, d: cd, tie }, staff, voice, getBarAlter, activeAlters, keySignature);
        });
      }
      totalDur += d;
      continue;
    }

    if (ev.r) {
      const meta = DUR_TO_TYPE[d];
      const dotXml = meta.dots ? "<dot/>" : "";
      const restAttr = d === measureDivs && events.length === 1 ? ' measure="yes"' : "";
      xml += `      <note><rest${restAttr}/><duration>${d}</duration><voice>${voice}</voice><type>${meta.type}</type>${dotXml}<staff>${staff}</staff></note>\n`;
      totalDur += d;
      continue;
    }

    xml += renderSingleEventNote(ev, staff, voice, getBarAlter, activeAlters, keySignature);
    totalDur += d;
  }

  return { xml, totalDur };
}

function renderSingleEventNote(ev, staff, voice, getBarAlter, activeAlters, keySignature) {
  const meta = DUR_TO_TYPE[ev.d];
  const dotXml = meta.dots ? "<dot/>" : "";
  const rawList = Array.isArray(ev.n) ? ev.n : [ev.n];
  let out = "";

  rawList.forEach((rawPitch, idx) => {
    const tok = typeof rawPitch === "number" ? midiToToken(rawPitch, keySignature) : rawPitch;
    const { step, alter, octave } = parseNoteToken(tok);
    const isChord = idx > 0;
    const prevAlter = getBarAlter(step, octave);
    let accXml = "";
    if (alter !== prevAlter) {
      const acc = accidentalName(alter);
      if (acc) accXml = `<accidental>${acc}</accidental>`;
      activeAlters.set(`${step}${octave}`, alter);
    }

    const tieXml =
      ev.tie === "start" ? '<tie type="start"/>' :
      ev.tie === "stop" ? '<tie type="stop"/>' :
      ev.tie === "continue" ? '<tie type="stop"/><tie type="start"/>' : "";

    const notationParts = [];
    if (ev.tie === "start") notationParts.push('<tied type="start"/>');
    if (ev.tie === "stop") notationParts.push('<tied type="stop"/>');
    if (ev.tie === "continue") notationParts.push('<tied type="stop"/><tied type="start"/>');
    if (ev.slur === "start") notationParts.push('<slur type="start" number="1"/>');
    if (ev.slur === "stop") notationParts.push('<slur type="stop" number="1"/>');
    if (ev.staccato) notationParts.push("<articulations><staccato/></articulations>");
    if (ev.f && idx === 0) notationParts.push(`<technical><fingering>${ev.f}</fingering></technical>`);
    const notationsXml = notationParts.length ? `<notations>${notationParts.join("")}</notations>` : "";

    out += `      <note>${isChord ? "<chord/>" : ""}<pitch><step>${step}</step>${alter !== 0 ? `<alter>${alter}</alter>` : ""}<octave>${octave}</octave></pitch><duration>${ev.d}</duration>${tieXml}<voice>${voice}</voice><type>${meta.type}</type>${dotXml}${accXml}<staff>${staff}</staff>${notationsXml}</note>\n`;
  });

  return out;
}

function parseTimeSig(ts) {
  const [b, bt] = String(ts || "4/4").split("/").map(Number);
  return { beats: b || 4, beatType: bt || 4 };
}

function buildScoreXml({
  title,
  composer = "Keynata Conservatory",
  keySignature = "C Major",
  timeSignature = "4/4",
  bpm = 100,
  measures,
}) {
  const keyInfo = KEY_SIGNATURES[keySignature] || KEY_SIGNATURES["C Major"];
  const { beats, beatType } = parseTimeSig(timeSignature);
  const divisions = 4;
  const measureDivs = (beats * 16) / beatType;
  if (!Number.isInteger(measureDivs) || measureDivs <= 0) {
    throw new Error(`Invalid timeSignature ${timeSignature} for ${title}`);
  }

  let measuresXml = "";
  measures.forEach((m, idx) => {
    const mNum = idx + 1;
    const rh = renderStaffMeasureXml({
      events: m.rh,
      staff: 1,
      voice: 1,
      measureDivs,
      keyInfo,
      keySignature,
    });
    if (rh.totalDur !== measureDivs) {
      throw new Error(`Measure ${mNum} RH duration mismatch in "${title}": expected ${measureDivs}, got ${rh.totalDur}`);
    }

    const lh = renderStaffMeasureXml({
      events: m.lh,
      staff: 2,
      voice: 2,
      measureDivs,
      keyInfo,
      keySignature,
    });
    if (lh.totalDur !== measureDivs) {
      throw new Error(`Measure ${mNum} LH duration mismatch in "${title}": expected ${measureDivs}, got ${lh.totalDur}`);
    }

    const attrs = idx === 0
      ? `      <attributes>
        <divisions>${divisions}</divisions>
        <key><fifths>${keyInfo.fifths}</fifths><mode>${keyInfo.mode}</mode></key>
        <time><beats>${beats}</beats><beat-type>${beatType}</beat-type></time>
        <staves>2</staves>
        <clef number="1"><sign>G</sign><line>2</line></clef>
        <clef number="2"><sign>F</sign><line>4</line></clef>
      </attributes>
      <direction placement="above">
        <direction-type>
          <metronome><beat-unit>quarter</beat-unit><per-minute>${bpm}</per-minute></metronome>
        </direction-type>
        <sound tempo="${bpm}"/>
      </direction>\n`
      : "";

    const finalBar = idx === measures.length - 1
      ? `      <barline location="right"><bar-style>light-heavy</bar-style></barline>\n`
      : "";

    measuresXml += `    <measure number="${mNum}">\n${attrs}${rh.xml}      <backup><duration>${measureDivs}</duration></backup>\n${lh.xml}${finalBar}    </measure>\n`;
  });

  const xml = `<?xml version="1.0" encoding="UTF-8"?>
<score-partwise version="3.1">
  <work>
    <work-title>${xmlEscape(title)}</work-title>
  </work>
  <identification>
    <creator type="composer">${xmlEscape(composer)}</creator>
    <encoding>
      <software>Keynata MusicXML Generator 3.1</software>
    </encoding>
  </identification>
  <part-list>
    <score-part id="P1">
      <part-name>Piano</part-name>
      <score-instrument id="P1-I1">
        <instrument-name>Piano</instrument-name>
      </score-instrument>
      <midi-instrument id="P1-I1">
        <midi-channel>1</midi-channel>
        <midi-program>1</midi-program>
      </midi-instrument>
    </score-part>
  </part-list>
  <part id="P1">
${measuresXml}  </part>
</score-partwise>
`;

  validateMusicXmlDoc(xml, title);
  return xml;
}

function validateMusicXmlDoc(xml, label) {
  if (!xml.startsWith('<?xml version="1.0" encoding="UTF-8"?>')) {
    throw new Error(`Invalid XML declaration in ${label}`);
  }
  if (!xml.includes('<score-partwise version="3.1">') || !xml.trim().endsWith("</score-partwise>")) {
    throw new Error(`Invalid score-partwise wrapper in ${label}`);
  }
  if (!xml.includes("<staves>2</staves>")) {
    throw new Error(`Missing grand staff <staves>2</staves> in ${label}`);
  }
  const openN = (xml.match(/<note>/g) || []).length;
  const closeN = (xml.match(/<\/note>/g) || []).length;
  if (openN === 0 || openN !== closeN) {
    throw new Error(`Unbalanced <note> tags in ${label} (${openN}/${closeN})`);
  }
  const pitched = (xml.match(/<pitch>/g) || []).length;
  if (pitched === 0) {
    throw new Error(`No pitched notes in ${label}`);
  }
}

// ---------------------------------------------------------------------------
// 3. Musical Composition & Pattern Generators
// ---------------------------------------------------------------------------

function slugify(s) {
  return s
    .toLowerCase()
    .replace(/&/g, "and")
    .replace(/[^a-z0-9]+/g, "-")
    .replace(/^-+|-+$/g, "");
}

function hashString(str) {
  let h = 2166136261;
  for (let i = 0; i < str.length; i++) {
    h ^= str.charCodeAt(i);
    h = Math.imul(h, 16777619);
  }
  return h >>> 0;
}

function evNote(n, d = 4, extra = {}) {
  return { n, d, ...extra };
}
function evRest(d = 4) {
  return { r: true, d };
}

function buildRhPattern(style, chordDegs, keySignature, measureDivs, barIndex, totalBars, seed, registerOffset = 0) {
  const isFinal = barIndex === totalBars - 1;
  const isHalfCadence = barIndex === Math.floor(totalBars / 2) - 1;
  const baseOct = 4 + registerOffset;
  const deg = chordDegs[0];
  const tri = triadForDegree(keySignature, deg, baseOct, true);
  const nextDeg = chordDegs[1] ?? deg;
  const stepUp = (d) => degreeToMidi(keySignature, d, 0, baseOct);
  const scaleStep = (offset) => degreeToMidi(keySignature, deg + offset, 0, baseOct);

  if (isFinal) {
    const tonic = degreeToMidi(keySignature, 0, 0, baseOct);
    if (measureDivs === 16) return [evNote(stepUp(1), 4), evNote(stepUp(2), 4), evNote(tonic, 8)];
    if (measureDivs === 12) return [evNote(tonic, 12)];
    if (measureDivs === 8)  return [evNote(tonic, 8)];
    if (measureDivs === 6)  return [evNote(tonic, 6)];
  }

  const pick = (seed + barIndex * 3) % 4;

  switch (style) {
    case "whole_half": {
      if (measureDivs === 16) {
        return barIndex % 2 === 0
          ? [evNote(tri[0], 16)]
          : [evNote(tri[0], 8), evNote(tri[2 % 3], 8)];
      }
      if (measureDivs === 12) return [evNote(tri[0], 8), evNote(tri[1], 4)];
      return [evNote(tri[0], measureDivs)];
    }

    case "quarter_melody": {
      if (measureDivs === 16) {
        const contour = pick === 0
          ? [scaleStep(0), scaleStep(1), scaleStep(2), scaleStep(1)]
          : pick === 1
          ? [tri[0], tri[1], tri[2], tri[1]]
          : pick === 2
          ? [scaleStep(2), scaleStep(1), scaleStep(0), scaleStep(2)]
          : [tri[2], scaleStep(3), scaleStep(2), tri[0]];
        return isHalfCadence
          ? [evNote(contour[0], 4), evNote(contour[1], 4), evNote(stepUp(4), 8)]
          : contour.map((m) => evNote(m, 4));
      }
      if (measureDivs === 12) {
        return [evNote(tri[0], 4), evNote(scaleStep(1), 4), evNote(tri[1], 4)];
      }
      return [evNote(tri[0], 4), evNote(tri[1], 4)];
    }

    case "eighth_flow": {
      if (measureDivs === 16) {
        const notes = pick % 2 === 0
          ? [
              [scaleStep(0), 4], [scaleStep(1), 2], [scaleStep(2), 2],
              [scaleStep(3), 4], [scaleStep(2), 2], [scaleStep(1), 2],
            ]
          : [
              [tri[0], 2], [scaleStep(1), 2], [tri[1], 2], [scaleStep(3), 2],
              [tri[2], 4], [tri[1], 4],
            ];
        return notes.map(([m, d]) => evNote(m, d));
      }
      if (measureDivs === 12) {
        return [
          evNote(scaleStep(0), 2), evNote(scaleStep(1), 2),
          evNote(scaleStep(2), 2), evNote(scaleStep(1), 2),
          evNote(tri[0], 4),
        ];
      }
      return [
        evNote(scaleStep(0), 2), evNote(scaleStep(1), 2),
        evNote(scaleStep(2), 2), evNote(tri[0], 2),
      ];
    }

    case "dotted_lyrical": {
      if (measureDivs === 16) {
        return [
          evNote(tri[2], 6), evNote(scaleStep(3), 2),
          evNote(tri[1], 4), evNote(tri[0], 4),
        ];
      }
      if (measureDivs === 12) {
        return barIndex % 2 === 0
          ? [evNote(tri[0], 6), evNote(tri[1], 2), evNote(tri[2], 4)]
          : [evNote(tri[2], 4), evNote(tri[1], 4), evNote(tri[0], 4)];
      }
      return [evNote(tri[0], 6), evNote(tri[1], 2)];
    }

    case "compound_68": {
      // 12 divs
      return pick % 2 === 0
        ? [
            evNote(tri[0], 2), evNote(scaleStep(1), 2), evNote(tri[1], 2),
            evNote(tri[2], 4), evNote(tri[1], 2),
          ]
        : [evNote(tri[0], 6), evNote(tri[2], 4), evNote(tri[1], 2)];
    }

    case "syncopated_rag": {
      if (measureDivs === 16) {
        return [
          evNote(tri[0], 2), evNote(tri[1], 4), evNote(tri[2], 2),
          evNote(scaleStep(3), 2), evNote(tri[2], 4), evNote(tri[1], 2),
        ];
      }
      return [evNote(tri[0], 2), evNote(tri[1], 4), evNote(tri[2], 2)];
    }

    case "sixteenth_run": {
      if (measureDivs === 16) {
        return [
          evNote(scaleStep(0), 1), evNote(scaleStep(1), 1), evNote(scaleStep(2), 1), evNote(scaleStep(3), 1),
          evNote(scaleStep(4), 1), evNote(scaleStep(3), 1), evNote(scaleStep(2), 1), evNote(scaleStep(1), 1),
          evNote(tri[0], 4), evNote(tri[2], 4),
        ];
      }
      if (measureDivs === 8) {
        return [
          evNote(scaleStep(0), 1), evNote(scaleStep(1), 1), evNote(scaleStep(2), 1), evNote(scaleStep(3), 1),
          evNote(tri[2], 2), evNote(tri[1], 2),
        ];
      }
      return [
        evNote(scaleStep(0), 1), evNote(scaleStep(1), 1), evNote(scaleStep(2), 1), evNote(scaleStep(3), 1),
        evNote(tri[2], 4), evNote(tri[0], 4),
      ];
    }

    case "two_voice_chords": {
      if (measureDivs === 16) {
        return [
          evNote([tri[0], tri[2]], 8),
          evNote([tri[1], degreeToMidi(keySignature, deg + 4, 0, baseOct)], 4),
          evNote([tri[0], tri[2]], 4),
        ];
      }
      if (measureDivs === 12) {
        return [evNote([tri[0], tri[2]], 8), evNote([tri[1], tri[2]], 4)];
      }
      return [evNote([tri[0], tri[2]], 4), evNote([tri[1], tri[2]], measureDivs - 4)];
    }

    case "octave_melody": {
      const top = tri[0] + 12;
      if (measureDivs === 16) {
        return [
          evNote([tri[0], top], 4), evNote([tri[1], tri[1] + 12], 4),
          evNote([tri[2], tri[2] + 12], 4), evNote([tri[1], tri[1] + 12], 4),
        ];
      }
      return [evNote([tri[0], top], 4), evNote([tri[1], tri[1] + 12], measureDivs - 4)];
    }

    case "counterpoint": {
      const alt = stepUp(nextDeg + 2);
      if (measureDivs === 16) {
        return barIndex % 2 === 0
          ? [
              evNote(scaleStep(0), 4), evNote(scaleStep(2), 2), evNote(scaleStep(3), 2),
              evNote(scaleStep(4), 4), evNote(alt, 4),
            ]
          : [
              evNote(scaleStep(4), 2), evNote(scaleStep(3), 2), evNote(scaleStep(2), 2), evNote(scaleStep(1), 2),
              evNote(scaleStep(0), 4), evNote(tri[1], 4),
            ];
      }
      if (measureDivs === 12) {
        return [evNote(scaleStep(0), 4), evNote(scaleStep(2), 4), evNote(scaleStep(1), 4)];
      }
      return [evNote(scaleStep(0), 2), evNote(scaleStep(1), 2), evNote(scaleStep(2), 2), evNote(scaleStep(1), 2)];
    }

    default: {
      return [evNote(tri[0], measureDivs)];
    }
  }
}

function buildLhPattern(style, chordDegs, keySignature, measureDivs, barIndex, totalBars) {
  const isFinal = barIndex === totalBars - 1;
  const deg = chordDegs[0];
  const tri = triadForDegree(keySignature, deg, 3, true);
  const root2 = tri[0] - 12 >= 36 ? tri[0] - 12 : tri[0];

  if (isFinal) {
    const tonicTri = triadForDegree(keySignature, 0, 3, true);
    if (style === "rest") return [];
    if (measureDivs === 16) return [evNote([tonicTri[0], tonicTri[2]], 16)];
    if (measureDivs === 12) return [evNote([tonicTri[0], tonicTri[2]], 12)];
    return [evNote(tonicTri[0], measureDivs)];
  }

  switch (style) {
    case "rest":
      return [];

    case "whole_bass":
      return [evNote(tri[0], measureDivs)];

    case "half_dyads":
      if (measureDivs === 16) return [evNote([tri[0], tri[2]], 8), evNote([tri[1], tri[2]], 8)];
      if (measureDivs === 12) return [evNote([tri[0], tri[2]], 8), evNote(tri[1], 4)];
      return [evNote([tri[0], tri[2]], measureDivs)];

    case "quarter_walk":
      if (measureDivs === 16) {
        return [evNote(tri[0], 4), evNote(tri[1], 4), evNote(tri[2], 4), evNote(tri[1], 4)];
      }
      if (measureDivs === 12) {
        return [evNote(tri[0], 4), evNote(tri[1], 4), evNote(tri[2], 4)];
      }
      return [evNote(tri[0], 4), evNote(tri[2], 4)];

    case "waltz":
      // 3/4 (12 divs): Bass on 1, dyad on 2 & 3
      return [
        evNote(root2, 4),
        evNote([tri[1], tri[2]], 4, { staccato: true }),
        evNote([tri[1], tri[2]], 4, { staccato: true }),
      ];

    case "alberti":
      if (measureDivs === 16) {
        return [
          evNote(tri[0], 2), evNote(tri[2], 2), evNote(tri[1], 2), evNote(tri[2], 2),
          evNote(tri[0], 2), evNote(tri[2], 2), evNote(tri[1], 2), evNote(tri[2], 2),
        ];
      }
      if (measureDivs === 12) {
        return [
          evNote(tri[0], 2), evNote(tri[2], 2), evNote(tri[1], 2),
          evNote(tri[2], 2), evNote(tri[1], 2), evNote(tri[2], 2),
        ];
      }
      return [evNote(tri[0], 2), evNote(tri[2], 2), evNote(tri[1], 2), evNote(tri[2], 2)];

    case "broken_chord":
      if (measureDivs === 16) {
        return [
          evNote(root2, 4), evNote(tri[2], 4),
          evNote(tri[0] + 12 <= 60 ? tri[0] + 12 : tri[1], 4), evNote(tri[2], 4),
        ];
      }
      if (measureDivs === 12) {
        return [
          evNote(root2, 2), evNote(tri[1], 2), evNote(tri[2], 2),
          evNote(tri[0] + 12 <= 60 ? tri[0] + 12 : tri[2], 2), evNote(tri[2], 2), evNote(tri[1], 2),
        ];
      }
      return [evNote(root2, 2), evNote(tri[1], 2), evNote(tri[2], 2), evNote(tri[1], 2)];

    case "arpeggio_sweep":
      if (measureDivs === 16) {
        return [
          evNote(root2, 2), evNote(tri[2] - 12 >= 40 ? tri[2] - 12 : tri[1], 2),
          evNote(tri[0], 2), evNote(tri[1], 2),
          evNote(tri[2], 4), evNote(tri[1], 4),
        ];
      }
      if (measureDivs === 12) {
        return [evNote(root2, 4), evNote(tri[1], 4), evNote(tri[2], 4)];
      }
      return [evNote(root2, 2), evNote(tri[1], 2), evNote(tri[2], 2), evNote(tri[1], 2)];

    case "stride":
      if (measureDivs === 16) {
        return [
          evNote(root2, 4), evNote([tri[0], tri[1], tri[2]], 4, { staccato: true }),
          evNote(tri[2] - 12 >= 36 ? tri[2] - 12 : tri[2], 4), evNote([tri[0], tri[1], tri[2]], 4, { staccato: true }),
        ];
      }
      return [evNote(root2, 4), evNote([tri[0], tri[1], tri[2]], 4, { staccato: true })];

    case "blues_shuffle": {
      const sixth = tri[2] + 2;
      if (measureDivs === 16) {
        return [
          evNote([root2, tri[2] - 12 >= 38 ? tri[2] - 12 : tri[2]], 4),
          evNote([root2, sixth - 12 >= 40 ? sixth - 12 : sixth], 4),
          evNote([root2, tri[2] - 12 >= 38 ? tri[2] - 12 : tri[2]], 4),
          evNote([root2, sixth - 12 >= 40 ? sixth - 12 : sixth], 4),
        ];
      }
      return [evNote(tri[0], 4), evNote(tri[2], 4)];
    }

    case "blocked_chords":
      return [evNote(tri, measureDivs)];

    case "counterpoint":
      if (measureDivs === 16) {
        return barIndex % 2 === 0
          ? [evNote(tri[0], 8), evNote(tri[1], 4), evNote(tri[2], 4)]
          : [evNote(tri[0], 4), evNote(tri[1], 4), evNote(tri[2], 4), evNote(tri[1], 4)];
      }
      if (measureDivs === 12) {
        return [evNote(tri[0], 4), evNote(tri[2], 4), evNote(tri[1], 4)];
      }
      return [evNote(tri[0], 2), evNote(tri[1], 2), evNote(tri[2], 2), evNote(tri[1], 2)];

    case "octave_drive":
      if (measureDivs === 16) {
        return [
          evNote([root2, tri[0]], 4, { staccato: true }), evNote([root2, tri[0]], 4, { staccato: true }),
          evNote([root2, tri[0]], 4, { staccato: true }), evNote([root2, tri[0]], 4, { staccato: true }),
        ];
      }
      return [evNote([root2, tri[0]], 4), evNote([root2, tri[0]], measureDivs - 4)];

    default:
      return [evNote(tri[0], measureDivs)];
  }
}

function composeProgressedPiece({
  title,
  composer = "Keynata Conservatory",
  keySignature = "C Major",
  timeSignature = "4/4",
  bpm = 96,
  measureCount = 8,
  progression = [0, 3, 4, 0, 0, 3, 4, 0],
  rhStyle = "quarter_melody",
  lhStyle = "half_dyads",
  registerOffset = 0,
}) {
  const { beats, beatType } = parseTimeSig(timeSignature);
  const measureDivs = (beats * 16) / beatType;
  const seed = hashString(`${title}-${keySignature}`);
  const measures = [];

  for (let i = 0; i < measureCount; i++) {
    const deg = progression[i % progression.length];
    const nextDeg = progression[(i + 1) % progression.length];
    measures.push({
      rh: buildRhPattern(rhStyle, [deg, nextDeg], keySignature, measureDivs, i, measureCount, seed, registerOffset),
      lh: buildLhPattern(lhStyle, [deg, nextDeg], keySignature, measureDivs, i, measureCount),
    });
  }

  return buildScoreXml({ title, composer, keySignature, timeSignature, bpm, measures });
}

// Specialized Technique Generators (Scales, Pentascales, Arpeggios, Hanon, Cadences, Rhythm)
function composePentascale({ title, keySignature, bpm, handMode = "both", harmonicMinor = false, staccato = false }) {
  const getNote = (deg, oct) => {
    let m = degreeToMidi(keySignature, deg, 0, oct);
    if (harmonicMinor && deg === 6) m += 1;
    return m;
  };
  const asc = [0, 1, 2, 3, 4];
  const desc = [4, 3, 2, 1, 0];
  const rhUp = asc.map((d, i) => evNote(getNote(d, 4), 4, { f: i + 1, staccato }));
  const rhDown = desc.map((d, i) => evNote(getNote(d, 4), 4, { f: 5 - i, staccato }));
  const lhUp = asc.map((d, i) => evNote(getNote(d, 3), 4, { f: 5 - i, staccato }));
  const lhDown = desc.map((d, i) => evNote(getNote(d, 3), 4, { f: i + 1, staccato }));

  const triRh = triadForDegree(keySignature, 0, 4, harmonicMinor);
  const triLh = triadForDegree(keySignature, 0, 3, harmonicMinor);
  const domRh = triadForDegree(keySignature, 4, 4, harmonicMinor);
  const domLh = triadForDegree(keySignature, 4, 3, harmonicMinor);

  const restBar = [];
  const rhOn = handMode !== "left";
  const lhOn = handMode !== "right";

  const measures = [
    { rh: rhOn ? rhUp : restBar, lh: lhOn ? lhUp : restBar },
    { rh: rhOn ? [evNote(getNote(4, 4), 4), evNote(getNote(3, 4), 4), evNote(getNote(2, 4), 4), evNote(getNote(1, 4), 4)] : restBar,
      lh: lhOn ? [evNote(getNote(4, 3), 4), evNote(getNote(3, 3), 4), evNote(getNote(2, 3), 4), evNote(getNote(1, 3), 4)] : restBar },
    { rh: rhOn ? [evNote(getNote(0, 4), 4), evNote(getNote(2, 4), 4), evNote(getNote(4, 4), 4), evNote(getNote(2, 4), 4)] : restBar,
      lh: lhOn ? [evNote(getNote(0, 3), 4), evNote(getNote(2, 3), 4), evNote(getNote(4, 3), 4), evNote(getNote(2, 3), 4)] : restBar },
    { rh: rhOn ? [evNote(triRh, 8), evNote(domRh, 8)] : restBar,
      lh: lhOn ? [evNote(triLh, 8), evNote(domLh, 8)] : restBar },
    { rh: rhOn ? rhUp : restBar, lh: lhOn ? lhUp : restBar },
    { rh: rhOn ? rhDown : restBar, lh: lhOn ? lhDown : restBar },
    { rh: rhOn ? [evNote(getNote(0, 4), 4), evNote(getNote(4, 4), 4), evNote(getNote(2, 4), 4), evNote(getNote(4, 4), 4)] : restBar,
      lh: lhOn ? [evNote(getNote(0, 3), 4), evNote(getNote(4, 3), 4), evNote(getNote(2, 3), 4), evNote(getNote(4, 3), 4)] : restBar },
    { rh: rhOn ? [evNote(triRh, 16)] : restBar,
      lh: lhOn ? [evNote(triLh, 16)] : restBar },
  ];

  // Fix measure 1 & 2 (5-note asc -> 4 notes in bar 1, 5th in bar 2)
  measures[0] = {
    rh: rhOn ? rhUp.slice(0, 4) : restBar,
    lh: lhOn ? lhUp.slice(0, 4) : restBar,
  };
  measures[4] = {
    rh: rhOn ? rhUp.slice(0, 4) : restBar,
    lh: lhOn ? lhUp.slice(0, 4) : restBar,
  };
  measures[5] = {
    rh: rhOn ? rhDown.slice(0, 4) : restBar,
    lh: lhOn ? lhDown.slice(0, 4) : restBar,
  };

  return buildScoreXml({ title, composer: "Keynata Technique", keySignature, timeSignature: "4/4", bpm, measures });
}

function composeScale({ title, keySignature, bpm, octaves = 1, handMode = "both", contrary = false, harmonicMinor = false, fast = false }) {
  const key = KEY_SIGNATURES[keySignature] || KEY_SIGNATURES["C Major"];
  const noteAt = (deg, baseOct) => {
    const idx = ((deg % 7) + 7) % 7;
    const octAdd = Math.floor(deg / 7);
    let m = degreeToMidi(keySignature, idx, octAdd, baseOct);
    if (harmonicMinor && key.mode === "minor" && idx === 6) m += 1;
    return m;
  };

  const rhFinger1Oct = keySignature === "F Major" ? [1, 2, 3, 4, 1, 2, 3, 4] : [1, 2, 3, 1, 2, 3, 4, 5];
  const lhFinger1Oct = [5, 4, 3, 2, 1, 3, 2, 1];
  const stepDur = fast ? 2 : 4;
  const totalSteps = octaves === 2 ? 15 : 8;

  const seqUp = Array.from({ length: totalSteps }, (_, i) => i);
  const seqDown = Array.from({ length: totalSteps }, (_, i) => totalSteps - 1 - i);
  const fullSeq = [...seqUp, ...seqDown.slice(1), 0]; // 16 notes for 1-oct (or 30 -> pad to 32)

  const rhNotes = [];
  const lhNotes = [];

  if (octaves === 1) {
    // 16 notes total (4 bars of quarters, or 2 bars of eighths repeated)
    const pattern = [0, 1, 2, 3, 4, 5, 6, 7, 7, 6, 5, 4, 3, 2, 1, 0];
    const rhF = [...rhFinger1Oct, ...[...rhFinger1Oct].reverse()];
    const lhF = [...lhFinger1Oct, ...[...lhFinger1Oct].reverse()];
    pattern.forEach((deg, idx) => {
      rhNotes.push(evNote(noteAt(deg, 4), stepDur, { f: rhF[idx] }));
      const lhDeg = contrary ? -deg : deg;
      lhNotes.push(evNote(noteAt(lhDeg, contrary ? 4 : 3), stepDur, { f: lhF[idx] }));
    });
  } else {
    // 2 octaves: 15 up + 14 down + 1 tonic + 2 cadence notes = 32 steps
    const pat = [...seqUp, ...seqDown, 0, 0];
    pat.forEach((deg) => {
      rhNotes.push(evNote(noteAt(deg, 4), 2));
      const lhDeg = contrary ? -deg : deg;
      lhNotes.push(evNote(noteAt(lhDeg, contrary ? 4 : 2), 2));
    });
  }

  // Chunk into 16-div measures
  const measures = [];
  const chunkEvents = (arr) => {
    const out = [];
    let cur = [];
    let sum = 0;
    for (const ev of arr) {
      cur.push(ev);
      sum += ev.d;
      if (sum === 16) {
        out.push(cur);
        cur = [];
        sum = 0;
      }
    }
    return out;
  };

  const rhBars = chunkEvents(rhNotes);
  const lhBars = chunkEvents(lhNotes);
  const count = Math.max(rhBars.length, lhBars.length);
  for (let i = 0; i < count; i++) {
    measures.push({
      rh: handMode === "left" ? [] : rhBars[i] || [],
      lh: handMode === "right" ? [] : lhBars[i] || [],
    });
  }

  // Add closing cadence bars for a complete musical workout (total 6-8 measures)
  const triRh = triadForDegree(keySignature, 0, 4, harmonicMinor);
  const domRh = seventhForDegree(keySignature, 4, 4, harmonicMinor).slice(0, 3);
  const triLh = triadForDegree(keySignature, 0, 3, harmonicMinor);
  const domLh = triadForDegree(keySignature, 4, 2, harmonicMinor);

  if (fast && octaves === 1) {
    // Repeat scale once more in higher energy + cadence
    measures.push(...measures.map((m) => ({ rh: [...m.rh], lh: [...m.lh] })));
  }
  measures.push({
    rh: handMode === "left" ? [] : [evNote(triRh, 8), evNote(domRh, 8)],
    lh: handMode === "right" ? [] : [evNote(triLh, 8), evNote(domLh, 8)],
  });
  measures.push({
    rh: handMode === "left" ? [] : [evNote(triRh, 16)],
    lh: handMode === "right" ? [] : [evNote(triLh, 16)],
  });

  return buildScoreXml({ title, composer: "Keynata Technique", keySignature, timeSignature: "4/4", bpm, measures });
}

function composeArpeggio({ title, keySignature, bpm, octaves = 2, kind = "major", handMode = "both" }) {
  const key = KEY_SIGNATURES[keySignature] || KEY_SIGNATURES["C Major"];
  const rootMidi = (4 + 1) * 12 + key.tonicPc;
  const intervals =
    kind === "minor" ? [0, 3, 7] :
    kind === "dom7"  ? [0, 4, 7, 10] :
    kind === "dim7"  ? [0, 3, 6, 9] :
    [0, 4, 7];

  const buildNotes = (baseRoot) => {
    const up = [];
    for (let o = 0; o < octaves; o++) {
      for (const iv of intervals) up.push(baseRoot + o * 12 + iv);
    }
    up.push(baseRoot + octaves * 12);
    const down = [...up].slice(0, -1).reverse();
    return [...up, ...down];
  };

  const rhSeq = buildNotes(rootMidi);
  const lhSeq = buildNotes(rootMidi - 12);

  // Pad to multiple of 8 eighths (16 divs) per bar
  const padToBars = (seq) => {
    const bars = [];
    for (let i = 0; i < seq.length; i += 8) {
      const slice = seq.slice(i, i + 8);
      if (slice.length === 8) {
        bars.push(slice.map((m) => evNote(m, 2)));
      } else {
        const used = slice.length * 2;
        const rem = 16 - used;
        const bar = slice.map((m) => evNote(m, 2));
        if (rem > 0) {
          if (DUR_TO_TYPE[rem]) {
            bar.push(evNote(seq[0], rem));
          } else {
            bar.push(evNote(seq[0], 8));
            if (rem - 8 > 0) bar.push(evRest(rem - 8));
          }
        }
        bars.push(bar);
      }
    }
    return bars;
  };

  const rhBars = padToBars(rhSeq);
  const lhBars = padToBars(lhSeq);
  const measures = rhBars.map((_, i) => ({
    rh: handMode === "left" ? [] : rhBars[i],
    lh: handMode === "right" ? [] : lhBars[i],
  }));

  const chordRh = intervals.map((iv) => rootMidi + iv);
  const chordLh = intervals.map((iv) => rootMidi - 12 + iv);
  measures.push({
    rh: handMode === "left" ? [] : [evNote(chordRh, 8), evNote(chordRh, 8)],
    lh: handMode === "right" ? [] : [evNote(chordLh, 8), evNote(chordLh, 8)],
  });
  measures.push({
    rh: handMode === "left" ? [] : [evNote(chordRh, 16)],
    lh: handMode === "right" ? [] : [evNote(chordLh, 16)],
  });

  return buildScoreXml({ title, composer: "Keynata Technique", keySignature, timeSignature: "4/4", bpm, measures });
}

function composeCadence({ title, keySignature, bpm, extended = false }) {
  const m = (deg, oct, harm = true) => triadForDegree(keySignature, deg, oct, harm);
  const s = (deg, oct, harm = true) => seventhForDegree(keySignature, deg, oct, harm);
  const rootNote = (deg, oct) => degreeToMidi(keySignature, deg, 0, oct);

  const measures = extended
    ? [
        { rh: [evNote(m(0, 4), 8), evNote(m(5, 4), 8)], lh: [evNote(rootNote(0, 3), 8), evNote(rootNote(5, 2), 8)] },
        { rh: [evNote(s(1, 4), 8), evNote(s(4, 4), 8)], lh: [evNote(rootNote(1, 3), 8), evNote(rootNote(4, 2), 8)] },
        { rh: [evNote(m(0, 4), 8), evNote(m(3, 4), 8)], lh: [evNote(rootNote(0, 3), 8), evNote(rootNote(3, 3), 8)] },
        { rh: [evNote(s(4, 4), 8), evNote(m(0, 4), 8)], lh: [evNote(rootNote(4, 2), 8), evNote(rootNote(0, 3), 8)] },
        { rh: [evNote(m(0, 4), 4), evNote(m(3, 4), 4), evNote(s(4, 4), 8)], lh: [evNote(m(0, 3), 4), evNote(m(3, 3), 4), evNote(m(4, 2), 8)] },
        { rh: [evNote(m(0, 4), 16)], lh: [evNote(m(0, 3), 16)] },
      ]
    : [
        { rh: [evNote(m(0, 4), 8), evNote(m(3, 4), 8)], lh: [evNote(rootNote(0, 3), 8), evNote(rootNote(3, 3), 8)] },
        { rh: [evNote(m(0, 4), 8), evNote(s(4, 4), 8)], lh: [evNote(rootNote(0, 3), 8), evNote(rootNote(4, 2), 8)] },
        { rh: [evNote(m(0, 4), 16)], lh: [evNote(m(0, 3), 16)] },
        { rh: [evNote(m(0, 4), 4), evNote(m(3, 4), 4), evNote(m(0, 4), 4), evNote(s(4, 4), 4)], lh: [evNote(m(0, 3), 8), evNote(m(4, 2), 8)] },
        { rh: [evNote(m(0, 4), 8), evNote(m(3, 4), 8)], lh: [evNote(m(0, 3), 8), evNote(m(3, 3), 8)] },
        { rh: [evNote(m(0, 4), 16)], lh: [evNote(m(0, 3), 16)] },
      ];

  return buildScoreXml({ title, composer: "Keynata Technique", keySignature, timeSignature: "4/4", bpm, measures });
}

function composeHanonPattern({ title, keySignature = "C Major", bpm = 96, variant = 1, measuresCount = 8 }) {
  // Authentic Hanon patterns in sixteenth notes (4/4 or 2/4 -> 4/4)
  const patAsc =
    variant === 1 ? [0, 2, 3, 4, 5, 4, 3, 2] :
    variant === 2 ? [0, 2, 5, 4, 3, 4, 2, 3] :
    variant === 3 ? [0, 4, 3, 2, 1, 2, 3, 4] :
    [0, 1, 3, 2, 4, 3, 2, 1];

  const measures = [];
  for (let m = 0; m < measuresCount; m++) {
    const startDeg = m < measuresCount / 2 ? m : measuresCount - 1 - m;
    const rh = [];
    const lh = [];
    for (let rep = 0; rep < 2; rep++) {
      const degOff = startDeg + rep;
      for (const p of patAsc) {
        rh.push(evNote(degreeToMidi(keySignature, degOff + p, 0, 4), 1));
        lh.push(evNote(degreeToMidi(keySignature, degOff + p, 0, 3), 1));
      }
    }
    if (m === measuresCount - 1) {
      measures.push({
        rh: [evNote(degreeToMidi(keySignature, 0, 0, 4), 16)],
        lh: [evNote(degreeToMidi(keySignature, 0, 0, 3), 16)],
      });
    } else {
      measures.push({ rh, lh });
    }
  }

  return buildScoreXml({ title, composer: "Keynata Technique", keySignature, timeSignature: "4/4", bpm, measures });
}

function composeRhythmOrEarDrill({ title, keySignature = "C Major", bpm = 80, kind = "rhythm_mixed" }) {
  const n = (d, oct = 4) => degreeToMidi(keySignature, d, 0, oct);
  let measures = [];
  if (kind === "rhythm_whole_half") {
    measures = [
      { rh: [evNote(n(0), 16)], lh: [] },
      { rh: [evNote(n(0), 8), evRest(8)], lh: [] },
      { rh: [], lh: [evNote(n(0, 3), 16)] },
      { rh: [], lh: [evNote(n(0, 3), 8), evNote(n(4, 3), 8)] },
      { rh: [evNote(n(2), 8), evNote(n(0), 8)], lh: [evNote(n(0, 3), 16)] },
      { rh: [evNote(n(0), 16)], lh: [evNote(n(0, 3), 16)] },
    ];
  } else if (kind === "ear_high_low") {
    measures = [
      { rh: [evNote(n(4, 5), 8), evNote(n(0, 5), 8)], lh: [] },
      { rh: [], lh: [evNote(n(0, 3), 8), evNote(n(4, 2), 8)] },
      { rh: [evNote(n(2, 5), 4), evNote(n(4, 5), 4), evRest(8)], lh: [evRest(8), evNote(n(0, 3), 4), evNote(n(4, 2), 4)] },
      { rh: [evNote([n(0, 4), n(4, 4)], 8), evRest(8)], lh: [evRest(8), evNote([n(0, 3), n(4, 3)], 8)] },
      { rh: [evNote(n(0, 5), 16)], lh: [evNote(n(0, 3), 16)] },
    ];
  } else if (kind === "polyrhythm_3_2") {
    // 6/8 (12 divs): RH dotted-quarter duplets (3+3+3+3? Wait: 6/8 has 12 divs: RH 3+3+3+3 = 4 eighths-ish, actually 4 dotted-eighths = 3+3+3+3 = 12 divs against LH 2+2+2+2+2+2 = six 8ths, or RH 4+4+4 against LH 6+6 -> true 3 against 2!)
    return buildScoreXml({
      title,
      composer: "Keynata Technique",
      keySignature,
      timeSignature: "6/8",
      bpm,
      measures: [
        { rh: [evNote(n(0), 4), evNote(n(2), 4), evNote(n(4), 4)], lh: [evNote(n(0, 3), 6), evNote(n(4, 2), 6)] },
        { rh: [evNote(n(3), 4), evNote(n(2), 4), evNote(n(1), 4)], lh: [evNote(n(3, 3), 6), evNote(n(0, 3), 6)] },
        { rh: [evNote(n(4), 4), evNote(n(2), 4), evNote(n(0), 4)], lh: [evNote(n(4, 2), 6), evNote(n(0, 3), 6)] },
        { rh: [evNote(n(1), 4), evNote(n(2), 4), evNote(n(3), 4)], lh: [evNote(n(4, 2), 6), evNote(n(4, 2), 6)] },
        { rh: [evNote(n(0), 4), evNote(n(2), 4), evNote(n(4), 4)], lh: [evNote(n(0, 3), 6), evNote(n(2, 3), 6)] },
        { rh: [evNote(n(0), 12)], lh: [evNote([n(0, 3), n(4, 3)], 12)] },
      ],
    });
  } else {
    measures = [
      { rh: [evNote(n(0), 4), evNote(n(1), 4), evNote(n(2), 2), evNote(n(3), 2), evNote(n(4), 4)], lh: [evNote(n(0, 3), 8), evNote(n(4, 2), 8)] },
      { rh: [evNote(n(4), 2), evNote(n(3), 2), evNote(n(2), 4), evNote(n(1), 4), evNote(n(0), 4)], lh: [evNote(n(3, 3), 8), evNote(n(0, 3), 8)] },
      { rh: [evNote(n(0), 6), evNote(n(2), 2), evNote(n(4), 4), evRest(4)], lh: [evNote(n(0, 3), 4), evNote(n(4, 2), 4), evNote(n(0, 3), 8)] },
      { rh: [evNote(n(3), 2), evNote(n(2), 2), evNote(n(1), 2), evNote(n(2), 2), evNote(n(0), 8)], lh: [evNote(n(4, 2), 8), evNote(n(0, 3), 8)] },
      { rh: [evNote(n(0), 2), evNote(n(1), 2), evNote(n(2), 2), evNote(n(3), 2), evNote(n(4), 4), evNote(n(2), 4)], lh: [evNote(n(0, 3), 4), evNote(n(2, 3), 4), evNote(n(4, 3), 8)] },
      { rh: [evNote(n(0), 16)], lh: [evNote([n(0, 3), n(4, 3)], 16)] },
    ];
  }
  return buildScoreXml({ title, composer: "Keynata Technique", keySignature, timeSignature: "4/4", bpm, measures });
}

// ---------------------------------------------------------------------------
// 4. Unit Definitions (30 Units: 1A..6E)
// ---------------------------------------------------------------------------

const LEVELS = [1, 2, 3, 4, 5, 6];
const SECTIONS = ["A", "B", "C", "D", "E"];
const COVERS = ["/songs/s1.jpg", "/songs/s2.jpg", "/songs/s3.jpg", "/songs/s4.jpg", "/songs/s5.jpg"];

function difficultyLabel(levelNum) {
  if (levelNum <= 2) return "Beginner";
  if (levelNum <= 4) return "Intermediate";
  if (levelNum === 5) return "Advanced";
  return "Professional";
}

function makeChapters(focus, keySignature, bpm, durationSec = 75) {
  return [
    {
      timeSec: 0,
      label: "Hand Position & Key Overview",
      tip: `Locate ${keySignature} landmarks and relax your wrists before starting at ${bpm} BPM.`,
    },
    {
      timeSec: Math.round(durationSec * 0.35),
      label: `Mastering ${focus[0] || "Core Pattern"}`,
      tip: `Keep your eyes ahead of the cursor and practice ${focus[1] || "each hand separately"} in Practice Wait Mode first.`,
    },
    {
      timeSec: Math.round(durationSec * 0.7),
      label: "Tempo & Assessment Prep",
      tip: `Lock in with the beat-synced accompaniment and aim for 96%+ accuracy for a Gold trophy.`,
    },
  ];
}

// ---------------------------------------------------------------------------
// 5. Method Curriculum 1A (20 Lessons) + 1B..6E (29 Units x 7 = 203 Lessons)
// ---------------------------------------------------------------------------

function buildMethod1ALessons() {
  const existing10 = [
    {
      id: "1",
      lessontitle: "Whole Notes & Whole Rests",
      subtitle: "4-beat Middle C pulse and silent counting",
      file: "/songs/1A/Wholenotes.mxl",
      bpm: 60,
      measures: 9,
      focusSkills: ["Whole Notes", "Whole Rests", "Middle C"],
      backingStyle: "warm_pad",
      instructorNotes: "Hold Middle C with right-hand thumb (finger 1) for 4 full beats, then lift cleanly during the whole rest.",
    },
    {
      id: "2",
      lessontitle: "Half Notes & Half Rests",
      subtitle: "Counting 2-beat minims and rests",
      file: "/songs/1A/HalfRestHalfNotes.mxl",
      bpm: 68,
      measures: 10,
      focusSkills: ["Half Notes", "Half Rests", "Steady Pulse"],
      backingStyle: "warm_pad",
      instructorNotes: "Count '1-2' for each half note and '3-4' for each half rest sitting on the middle staff line.",
    },
    {
      id: "3",
      lessontitle: "Quarter Notes",
      subtitle: "Steady 1-beat crotchet rhythm on Middle C",
      file: "/songs/1A/QuarterNotes.mxl",
      bpm: 72,
      measures: 8,
      focusSkills: ["Quarter Notes", "Right Hand C", "Beat Alignment"],
      backingStyle: "classical",
      instructorNotes: "Drop gently from the forearm on every click so each quarter note matches the beat cursor.",
    },
    {
      id: "4",
      lessontitle: "C Song",
      subtitle: "Combining whole, half, and quarter notes on C4",
      file: "/songs/1A/CSong.mxl",
      bpm: 76,
      measures: 8,
      focusSkills: ["Mixed Rhythms", "Middle C", "Sight Counting"],
      backingStyle: "classical",
      instructorNotes: "Read ahead by half a measure to spot switches between quarter notes and sustained half notes.",
    },
    {
      id: "5",
      lessontitle: "Not the C Song",
      subtitle: "Stepping cleanly between C4 and D4",
      file: "/songs/1A/NotCsong.mxl",
      bpm: 76,
      measures: 9,
      focusSkills: ["Pitch Reading", "C & D Steps", "Finger 1 & 2"],
      backingStyle: "classical",
      instructorNotes: "Notice Middle C has a ledger line while D hangs just below the bottom treble staff line.",
    },
    {
      id: "6",
      lessontitle: "Whole Notes (R&L)",
      subtitle: "Treble Middle C and Bass C3 in whole notes",
      file: "/songs/1A/WholeNotes(R&L).mxl",
      bpm: 66,
      measures: 9,
      focusSkills: ["Two Hands", "Grand Staff", "Whole Notes"],
      backingStyle: "warm_pad",
      instructorNotes: "Keep both hands resting lightly over C position so your eyes can track top and bottom staves.",
    },
    {
      id: "7",
      lessontitle: "Half Notes (R&L)",
      subtitle: "Alternating right and left hand half notes",
      file: "/songs/1A/halfNotes(R&L).mxl",
      bpm: 72,
      measures: 9,
      focusSkills: ["Alternating Hands", "Half Notes", "Treble & Bass"],
      backingStyle: "classical",
      instructorNotes: "Pass the melody seamlessly from treble staff to bass staff without pausing on the barline.",
    },
    {
      id: "8",
      lessontitle: "Quarter Notes (R&L)",
      subtitle: "Hand-to-hand quarter note handoffs",
      file: "/songs/1A/Quarter(R&L).mxl",
      bpm: 76,
      measures: 8,
      focusSkills: ["Two Hands", "Quarter Notes", "Hand Independence"],
      backingStyle: "classical",
      instructorNotes: "Prepare the incoming hand during the final beat of the active hand's phrase.",
    },
    {
      id: "9",
      lessontitle: "Quarter Notes (R&L) No. 2",
      subtitle: "Faster grand staff transitions with rests",
      file: "/songs/1A/Quarter(R&L)no2.mxl",
      bpm: 80,
      measures: 8,
      focusSkills: ["Two Hands", "Rhythm Reading", "Rest Precision"],
      backingStyle: "classical",
      instructorNotes: "Release cleanly on every rest and keep curved fingertips ready over C and G.",
    },
    {
      id: "10",
      lessontitle: "C Song (R&L)",
      subtitle: "Classic C Song motif shared across both clefs",
      file: "/songs/1A/CSong(R&L).mxl",
      bpm: 84,
      measures: 8,
      focusSkills: ["Clef Switching", "Mixed Rhythms", "Two Hands"],
      backingStyle: "piano_duet",
      instructorNotes: "Use Practice Wait Mode if a staff switch surprises you, then switch to Play Mode at 84 BPM.",
    },
  ];

  // Generated lessons 11..20 for 1A
  const generated10 = [
    {
      id: "11",
      lessontitle: "C Song (Two Hands)",
      subtitle: "Playing right and left hands simultaneously on C",
      bpm: 84,
      focusSkills: ["Simultaneous Hands", "Octave Unison", "Dynamic Balance"],
      backingStyle: "piano_duet",
      instructorNotes: "Strike C4 and C3 at the exact same millisecond—listen for one unified, ringing tone.",
      xml: () => buildScoreXml({
        title: "C Song (Two Hands)",
        keySignature: "C Major",
        timeSignature: "4/4",
        bpm: 84,
        measures: [
          { rh: [evNote("C4", 4, { f: 1 }), evNote("C4", 4), evNote("C4", 8)], lh: [evNote("C3", 4, { f: 5 }), evNote("C3", 4), evNote("C3", 8)] },
          { rh: [evNote("C4", 4), evNote("D4", 4, { f: 2 }), evNote("E4", 8, { f: 3 })], lh: [evNote("C3", 8), evNote("G3", 8, { f: 1 })] },
          { rh: [evNote("E4", 4), evNote("D4", 4), evNote("C4", 8)], lh: [evNote("C3", 4), evNote("G3", 4), evNote("C3", 8)] },
          { rh: [evNote("C4", 8), evRest(8)], lh: [evNote("C3", 8), evNote("G3", 8)] },
          { rh: [evNote("C4", 4), evNote("C4", 4), evNote("D4", 4), evNote("E4", 4)], lh: [evNote("C3", 4), evNote("C3", 4), evNote("G3", 8)] },
          { rh: [evNote("E4", 4), evNote("D4", 4), evNote("C4", 4), evNote("D4", 4)], lh: [evNote("C3", 8), evNote("G3", 8)] },
          { rh: [evNote("E4", 4), evNote("D4", 4), evNote("C4", 8)], lh: [evNote("G3", 4), evNote( "G3", 4), evNote("C3", 8)] },
          { rh: [evNote("C4", 16)], lh: [evNote("C3", 16)] },
        ],
      }),
    },
    {
      id: "12",
      lessontitle: "Copycat",
      subtitle: "Call-and-response 3-note phrases between RH and LH",
      bpm: 84,
      focusSkills: ["Call & Response", "C-D-E Pattern", "Mirror Reading"],
      backingStyle: "classical",
      instructorNotes: "Right hand introduces each 1-bar motif while left hand echoes the exact pitch names an octave lower.",
      xml: () => buildScoreXml({
        title: "Copycat",
        keySignature: "C Major",
        timeSignature: "4/4",
        bpm: 84,
        measures: [
          { rh: [evNote("C4", 4, { f: 1 }), evNote("D4", 4, { f: 2 }), evNote("E4", 8, { f: 3 })], lh: [] },
          { rh: [], lh: [evNote("C3", 4, { f: 5 }), evNote("D3", 4, { f: 4 }), evNote("E3", 8, { f: 3 })] },
          { rh: [evNote("E4", 4), evNote("D4", 4), evNote("C4", 8)], lh: [] },
          { rh: [], lh: [evNote("E3", 4), evNote("D3", 4), evNote("C3", 8)] },
          { rh: [evNote("C4", 4), evNote("E4", 4), evNote("D4", 4), evNote("C4", 4)], lh: [] },
          { rh: [], lh: [evNote("C3", 4), evNote("E3", 4), evNote("D3", 4), evNote("C3", 4)] },
          { rh: [evNote("C4", 4), evNote("D4", 4), evNote("E4", 4), evNote("D4", 4)], lh: [evNote("C3", 8), evNote("G3", 8)] },
          { rh: [evNote("C4", 16)], lh: [evNote("C3", 16)] },
        ],
      }),
    },
    {
      id: "13",
      lessontitle: "Copycat (Eighth Notes)",
      subtitle: "Introducing running eighth-note echoes",
      bpm: 78,
      focusSkills: ["Eighth Notes", "Subdivision", "Echo Phrasing"],
      backingStyle: "classical",
      instructorNotes: "Count '1-and 2-and 3 4' steadily so paired eighth notes remain completely even.",
      xml: () => buildScoreXml({
        title: "Copycat (Eighth Notes)",
        keySignature: "C Major",
        timeSignature: "4/4",
        bpm: 78,
        measures: [
          { rh: [evNote("C4", 2), evNote("D4", 2), evNote("E4", 4), evNote("C4", 8)], lh: [] },
          { rh: [], lh: [evNote("C3", 2), evNote("D3", 2), evNote("E3", 4), evNote("C3", 8)] },
          { rh: [evNote("E4", 2), evNote("D4", 2), evNote("C4", 2), evNote("D4", 2), evNote("E4", 8)], lh: [] },
          { rh: [], lh: [evNote("E3", 2), evNote("D3", 2), evNote("C3", 2), evNote( "D3", 2), evNote("E3", 8)] },
          { rh: [evNote("C4", 2), evNote("C4", 2), evNote("D4", 2), evNote("D4", 2), evNote("E4", 4), evNote("C4", 4)], lh: [evNote("C3", 8), evNote("G3", 8)] },
          { rh: [evNote("E4", 2), evNote("F4", 2), evNote("G4", 4), evNote("E4", 4), evNote("D4", 4)], lh: [evNote("C3", 8), evNote("G3", 8)] },
          { rh: [evNote("C4", 2), evNote("D4", 2), evNote("E4", 2), evNote("D4", 2), evNote("C4", 8)], lh: [evNote("G3", 8), evNote("C3", 8)] },
          { rh: [evNote("C4", 16)], lh: [evNote("C3", 16)] },
        ],
      }),
    },
    {
      id: "14",
      lessontitle: "Eighth Notes",
      subtitle: "Steady eighth-note subdivisions across 5 fingers",
      bpm: 76,
      focusSkills: ["Eighth-Note Pulse", "Five-Finger Scale", "Wrist Relaxation"],
      backingStyle: "classical",
      instructorNotes: "Keep your fingers close to the keys and avoid bouncing the wrist on consecutive eighth notes.",
      xml: () => buildScoreXml({
        title: "Eighth Notes",
        keySignature: "C Major",
        timeSignature: "4/4",
        bpm: 76,
        measures: [
          { rh: [evNote("C4", 2), evNote("D4", 2), evNote("E4", 2), evNote("F4", 2), evNote("G4", 4), evNote("E4", 4)], lh: [evNote("C3", 8), evNote("G3", 8)] },
          { rh: [evNote("G4", 2), evNote("F4", 2), evNote("E4", 2), evNote("D4", 2), evNote("C4", 8)], lh: [evNote("C3", 8), evNote("C3", 8)] },
          { rh: [evNote("C4", 4), evNote("E4", 4), evNote("G4", 4), evNote("E4", 4)], lh: [evNote("C3", 2), evNote("D3", 2), evNote("E3", 2), evNote("F3", 2), evNote("G3", 8)] },
          { rh: [evNote("D4", 4), evNote("F4", 4), evNote("E4", 4), evNote("D4", 4)], lh: [evNote("G3", 2), evNote("F3", 2), evNote( "E3", 2), evNote("D3", 2), evNote("C3", 8)] },
          { rh: [evNote("C4", 2), evNote("D4", 2), evNote("E4", 2), evNote("D4", 2), evNote("C4", 2), evNote("D4", 2), evNote("E4", 4)], lh: [evNote("C3", 8), evNote("G3", 8)] },
          { rh: [evNote("G4", 2), evNote("F4", 2), evNote("E4", 2), evNote("D4", 2), evNote("E4", 4), evNote("G4", 4)], lh: [evNote("F3", 8), evNote("G3", 8)] },
          { rh: [evNote("E4", 2), evNote("D4", 2), evNote("C4", 2), evNote("D4", 2), evNote("E4", 4), evNote("D4", 4)], lh: [evNote("C3", 8), evNote("G3", 8)] },
          { rh: [evNote("C4", 16)], lh: [evNote(["C3", "G3"], 16)] },
        ],
      }),
    },
    {
      id: "15",
      lessontitle: "C Song Eighth Notes",
      subtitle: "C Song theme energized with eighth-note patterns",
      bpm: 80,
      focusSkills: ["Rhythmic Variation", "Eighth & Quarter Mix", "Two Hands"],
      backingStyle: "piano_duet",
      instructorNotes: "Feel the upbeat lightness on each pair of eighth notes leading into the long half-note landings.",
      xml: () => buildScoreXml({
        title: "C Song Eighth Notes",
        keySignature: "C Major",
        timeSignature: "4/4",
        bpm: 80,
        measures: [
          { rh: [evNote("C4", 2), evNote("C4", 2), evNote("C4", 4), evNote("C4", 2), evNote("D4", 2), evNote("E4", 4)], lh: [evNote("C3", 8), evNote("C3", 8)] },
          { rh: [evNote("E4", 2), evNote("D4", 2), evNote("C4", 4), evNote("D4", 8)], lh: [evNote("C3", 8), evNote("G3", 8)] },
          { rh: [evNote("C4", 2), evNote("D4", 2), evNote("E4", 2), evNote("F4", 2), evNote("G4", 8)], lh: [evNote("C3", 8), evNote("E3", 8)] },
          { rh: [evNote("G4", 2), evNote("F4", 2), evNote("E4", 2), evNote("D4", 2), evNote("C4", 8)], lh: [evNote("G3", 8), evNote("C3", 8)] },
          { rh: [evNote("C4", 4), evNote("C4", 2), evNote("D4", 2), evNote("E4", 4), evNote("C4", 4)], lh: [evNote("C3", 2), evNote("C3", 2), evNote("C3", 4), evNote("G3", 8)] },
          { rh: [evNote("D4", 4), evNote("D4", 2), evNote("E4", 2), evNote("F4", 4), evNote("D4", 4)], lh: [evNote("G3", 2), evNote("G3", 2), evNote("G3", 4), evNote("F3", 8)] },
          { rh: [evNote("E4", 2), evNote("F4", 2), evNote("G4", 4), evNote("E4", 2), evNote("D4", 2), evNote("C4", 4)], lh: [evNote("C3", 8), evNote("G3", 8)] },
          { rh: [evNote("C4", 16)], lh: [evNote(["C3", "E3", "G3"], 16)] },
        ],
      }),
    },
    {
      id: "16",
      lessontitle: "Flash Cards (RH vs LH) 1",
      subtitle: "Landmark recognition: Treble C4/G4 vs Bass C3/F3",
      bpm: 72,
      focusSkills: ["Landmark Notes", "Clef Recognition", "Sight Reading"],
      backingStyle: "metronome_only",
      instructorNotes: "Identify whether each landmark sits on the Treble G-line, Bass F-line, or Middle C before pressing the key.",
      xml: () => buildScoreXml({
        title: "Flash Cards (RH vs LH) 1",
        keySignature: "C Major",
        timeSignature: "4/4",
        bpm: 72,
        measures: [
          { rh: [evNote("C4", 8), evNote("G4", 8)], lh: [] },
          { rh: [], lh: [evNote("F3", 8), evNote("C3", 8)] },
          { rh: [evNote("G4", 8), evNote("C4", 8)], lh: [] },
          { rh: [], lh: [evNote("C3", 8), evNote("F3", 8)] },
          { rh: [evNote("C4", 8), evRest(8)], lh: [evRest(8), evNote("F3", 8)] },
          { rh: [evNote("G4", 8), evRest(8)], lh: [evRest(8), evNote("C3", 8)] },
          { rh: [evNote("C4", 4), evNote("G4", 4), evNote("C4", 8)], lh: [evNote("C3", 8), evNote("F3", 8)] },
          { rh: [evNote("C4", 16)], lh: [evNote("C3", 16)] },
        ],
      }),
    },
    {
      id: "17",
      lessontitle: "Flash Cards (RH vs LH) 2",
      subtitle: "Line and space steps across C-D-E and Bass A-B-C",
      bpm: 76,
      focusSkills: ["Line & Space Reading", "Stepwise Sight-Reading", "Clef Switching"],
      backingStyle: "metronome_only",
      instructorNotes: "Watch the direction of the noteheads (up vs down) rather than guessing finger numbers.",
      xml: () => buildScoreXml({
        title: "Flash Cards (RH vs LH) 2",
        keySignature: "C Major",
        timeSignature: "4/4",
        bpm: 76,
        measures: [
          { rh: [evNote("C4", 4), evNote("D4", 4), evNote("E4", 4), evNote("D4", 4)], lh: [] },
          { rh: [], lh: [evNote("C3", 4), evNote("D3", 4), evNote("E3", 4), evNote("D3", 4)] },
          { rh: [evNote("E4", 4), evNote("F4", 4), evNote("G4", 8)], lh: [] },
          { rh: [], lh: [evNote("E3", 4), evNote("F3", 4), evNote("G3", 8)] },
          { rh: [evNote("G4", 4), evNote("F4", 4), evRest(8)], lh: [evRest(8), evNote("F3", 4), evNote("E3", 4)] },
          { rh: [evNote("E4", 4), evNote("D4", 4), evRest(8)], lh: [evRest(8), evNote("D3", 4), evNote("C3", 4)] },
          { rh: [evNote("C4", 4), evNote("E4", 4), evNote("G4", 8)], lh: [evNote("C3", 4), evNote("E3", 4), evNote("G3", 8)] },
          { rh: [evNote("C4", 16)], lh: [evNote("C3", 16)] },
        ],
      }),
    },
    {
      id: "18",
      lessontitle: "Flash Cards (RH vs LH) 3",
      subtitle: "Skipping intervals (3rds & 5ths) in Treble and Bass",
      bpm: 80,
      focusSkills: ["Skips of 3rds", "5th Landmarks", "Flash Reading"],
      backingStyle: "metronome_only",
      instructorNotes: "Spot line-to-line and space-to-space skips (C–E–G) instantly without counting note by note.",
      xml: () => buildScoreXml({
        title: "Flash Cards (RH vs LH) 3",
        keySignature: "C Major",
        timeSignature: "4/4",
        bpm: 80,
        measures: [
          { rh: [evNote("C4", 4), evNote("E4", 4), evNote("G4", 8)], lh: [] },
          { rh: [], lh: [evNote("C3", 4), evNote("E3", 4), evNote("G3", 8)] },
          { rh: [evNote("G4", 4), evNote("E4", 4), evNote("C4", 8)], lh: [] },
          { rh: [], lh: [evNote("G3", 4), evNote("E3", 4), evNote("C3", 8)] },
          { rh: [evNote("D4", 4), evNote("F4", 4), evRest(8)], lh: [evRest(8), evNote("D3", 4), evNote("F3", 4)] },
          { rh: [evNote("E4", 4), evNote("G4", 4), evRest(8)], lh: [evRest(8), evNote("E3", 4), evNote("C3", 4)] },
          { rh: [evNote("C4", 4), evNote("G4", 4), evNote("E4", 4), evNote("C4", 4)], lh: [evNote("C3", 8), evNote("G3", 8)] },
          { rh: [evNote("C4", 16)], lh: [evNote("C3", 16)] },
        ],
      }),
    },
    {
      id: "19",
      lessontitle: "Flash Cards (RH vs LH) 4",
      subtitle: "Rapid 5-finger sight-reading transitions",
      bpm: 82,
      focusSkills: ["Sight-Reading Reflex", "Mixed Intervals", "Coordination"],
      backingStyle: "classical",
      instructorNotes: "Use Practice Wait Mode once to check every skip, then push for smooth rhythm in Play Mode.",
      xml: () => buildScoreXml({
        title: "Flash Cards (RH vs LH) 4",
        keySignature: "C Major",
        timeSignature: "4/4",
        bpm: 82,
        measures: [
          { rh: [evNote("E4", 4), evNote("C4", 4), evNote("D4", 4), evNote("F4", 4)], lh: [evNote("C3", 8), evNote("G3", 8)] },
          { rh: [evNote("G4", 4), evNote("E4", 4), evNote("F4", 4), evNote("D4", 4)], lh: [evNote("C3", 8), evNote("G3", 8)] },
          { rh: [evNote("C4", 8), evRest(8)], lh: [evNote("C3", 4), evNote("E3", 4), evNote("G3", 4), evNote("E3", 4)] },
          { rh: [evRest(8), evNote("G4", 4), evNote("F4", 4)], lh: [evNote("D3", 4), evNote("F3", 4), evNote("G3", 8)] },
          { rh: [evNote("E4", 4), evNote("G4", 4), evNote("D4", 4), evNote("F4", 4)], lh: [evNote("C3", 4), evNote("E3", 4), evNote("G3", 8)] },
          { rh: [evNote("C4", 4), evNote("D4", 4), evNote("E4", 4), evNote("G4", 4)], lh: [evNote("C3", 8), evNote("E3", 8)] },
          { rh: [evNote("F4", 4), evNote("E4", 4), evNote("D4", 4), evNote("D4", 4)], lh: [evNote("F3", 8), evNote("G3", 8)] },
          { rh: [evNote("C4", 16)], lh: [evNote(["C3", "G3"], 16)] },
        ],
      }),
    },
    {
      id: "20",
      lessontitle: "Flash Cards (RH vs LH) 5",
      subtitle: "Unit 1A Capstone: Whole, half, quarter & eighth fluency",
      bpm: 86,
      focusSkills: ["Unit 1A Mastery", "All Note Values", "Grand Staff Reading"],
      backingStyle: "piano_duet",
      instructorNotes: "Your 1A graduation exam! Keep both hands poised over C position and earn Gold (96%+) to unlock 1B.",
      xml: () => buildScoreXml({
        title: "Flash Cards (RH vs LH) 5",
        keySignature: "C Major",
        timeSignature: "4/4",
        bpm: 86,
        measures: [
          { rh: [evNote("C4", 4), evNote("D4", 2), evNote("E4", 2), evNote("F4", 4), evNote("G4", 4)], lh: [evNote("C3", 8), evNote("G3", 8)] },
          { rh: [evNote("G4", 4), evNote("E4", 4), evNote("C4", 8)], lh: [evNote("C3", 4), evNote("E3", 4), evNote("G3", 8)] },
          { rh: [evNote("D4", 2), evNote("E4", 2), evNote("F4", 4), evNote("E4", 4), evNote("D4", 4)], lh: [evNote("G3", 8), evNote("F3", 8)] },
          { rh: [evNote("C4", 8), evRest(8)], lh: [evNote("C3", 2), evNote("D3", 2), evNote("E3", 2), evNote("F3", 2), evNote("G3", 8)] },
          { rh: [evNote("E4", 4), evNote("G4", 4), evNote("F4", 4), evNote("D4", 4)], lh: [evNote("C3", 4), evNote("E3", 4), evNote("G3", 8)] },
          { rh: [evNote("C4", 2), evNote("E4", 2), evNote("G4", 4), evNote("E4", 4), evNote("C4", 4)], lh: [evNote("C3", 8), evNote("G3", 8)] },
          { rh: [evNote("D4", 4), evNote("E4", 4), evNote("F4", 4), evNote("D4", 4)], lh: [evNote("F3", 8), evNote("G3", 8)] },
          { rh: [evNote("C4", 16)], lh: [evNote(["C3", "E3", "G3"], 16)] },
        ],
      }),
    },
  ];

  const lessons = [
    ...existing10.map((l) => ({
      id: l.id,
      fkid: "1",
      unitCode: "1A",
      lessontitle: l.lessontitle,
      subtitle: l.subtitle,
      link: "/lessons",
      file: l.file,
      source: "Method-1A",
      category: "method_lesson",
      level: "Beginner",
      difficultyRank: 1,
      bpm: l.bpm,
      timeSignature: "4/4",
      keySignature: "C Major",
      measures: l.measures,
      focusSkills: l.focusSkills,
      backingStyle: l.backingStyle,
      videoDurationSec: 65,
      videoChapters: makeChapters(l.focusSkills, "C Major", l.bpm, 65),
      instructorNotes: l.instructorNotes,
      completed: false,
    })),
  ];

  for (const g of generated10) {
    const slug = slugify(g.lessontitle);
    const relFile = `/musicxml/method/1A/${slug}.musicxml`;
    writeFileEnsuringDir(path.join(PUBLIC_DIR, relFile), g.xml());
    lessons.push({
      id: g.id,
      fkid: "1",
      unitCode: "1A",
      lessontitle: g.lessontitle,
      subtitle: g.subtitle,
      link: "/lessons",
      file: relFile,
      source: "Method-1A",
      category: "method_lesson",
      level: "Beginner",
      difficultyRank: 1,
      bpm: g.bpm,
      timeSignature: "4/4",
      keySignature: "C Major",
      measures: 8,
      focusSkills: g.focusSkills,
      backingStyle: g.backingStyle,
      videoDurationSec: 75,
      videoChapters: makeChapters(g.focusSkills, "C Major", g.bpm, 75),
      instructorNotes: g.instructorNotes,
      completed: false,
    });
  }

  return lessons;
}

// Specs for Method Units 1B through 6E (fkid "2".."30")
const METHOD_UNIT_SPECS = [
  // LEVEL 1 (1B..1E)
  {
    code: "1B", levelNumber: 1, sectionLetter: "B",
    bookTitle: "Method Book 1B — Middle C Five-Finger Mastery",
    description: "Build confident C4–G4 and C3–G3 five-finger reading with classic folk melodies.",
    lessons: [
      { title: "Five-Finger Mountain Climb", sub: "Ascending and descending C–G steps", key: "C Major", ts: "4/4", bpm: 84, rh: "quarter_melody", lh: "whole_bass", prog: [0,0,4,0,0,3,4,0], skills: ["5-Finger C", "Stepwise Motion", "Legato"] },
      { title: "Hot Cross Buns", sub: "Classic E–D–C three-note folk tune", key: "C Major", ts: "4/4", bpm: 88, rh: "eighth_flow", lh: "half_dyads", prog: [0,0,0,0,4,4,0,0], skills: ["E-D-C Motif", "Half Notes", "Steady Pulse"] },
      { title: "Mary Had a Little Lamb", sub: "Classic five-finger melody with harmonic bass", key: "C Major", ts: "4/4", bpm: 92, rh: "quarter_melody", lh: "half_dyads", prog: [0,4,0,0,0,4,4,0], skills: ["5-Finger Melody", "Two-Hand Balance", "Phrasing"] },
      { title: "Ode to Joy (Five-Finger)", sub: "Beethoven's famous theme in Middle C position", key: "C Major", ts: "4/4", bpm: 92, rh: "quarter_melody", lh: "half_dyads", prog: [0,4,0,4,0,4,0,0], skills: ["Ode to Joy", "3rd & Step Reading", "Left Hand Support"] },
      { title: "Five-Finger Echoes", sub: "Left hand lead echoed by right hand melody", key: "C Major", ts: "4/4", bpm: 86, rh: "eighth_flow", lh: "quarter_walk", prog: [0,3,4,0,0,3,4,0], skills: ["Hand Trading", "Bass Clef C3-G3", "Listening"] },
      { title: "Gentle Breeze in C", sub: "Smooth legato slurs across five fingers", key: "C Major", ts: "3/4", bpm: 84, rh: "dotted_lyrical", lh: "waltz", prog: [0,3,4,0,0,3,4,0], skills: ["3/4 Intro", "Legato Touch", "Waltz Support"] },
      { title: "Unit 1B Showcase", sub: "Combining steps, skips, and dynamic contrast", key: "C Major", ts: "4/4", bpm: 96, rh: "eighth_flow", lh: "quarter_walk", prog: [0,3,4,0,5,3,4,0], skills: ["Level 1B Review", "Two Hands", "Accuracy"] },
    ],
  },
  {
    code: "1C", levelNumber: 1, sectionLetter: "C",
    bookTitle: "Method Book 1C — G Position & Skips",
    description: "Shift comfortably into G position (G4–D5 / G3–D4) and read melodic skips of 3rds.",
    lessons: [
      { title: "Welcome to G Position", sub: "Finding G4 and G3 landmarks on the grand staff", key: "G Major", ts: "4/4", bpm: 84, rh: "whole_half", lh: "whole_bass", prog: [0,0,4,0,0,3,4,0], skills: ["G Position", "Treble G4", "Bass G3"] },
      { title: "Lightly Row", sub: "Traditional German folk song in G Major", key: "G Major", ts: "4/4", bpm: 92, rh: "quarter_melody", lh: "half_dyads", prog: [0,4,0,4,0,3,4,0], skills: ["Skips of 3rds", "G Major", "Phrase Breathing"] },
      { title: "Go Tell Aunt Rhody", sub: "Flowing stepwise and skipping melody in G", key: "G Major", ts: "4/4", bpm: 90, rh: "quarter_melody", lh: "half_dyads", prog: [0,0,4,0,3,0,4,0], skills: ["Folk Melody", "Repeated Notes", "Steady Tempo"] },
      { title: "Skipping Stones", sub: "Line-to-line and space-to-space 3rd patterns", key: "G Major", ts: "4/4", bpm: 94, rh: "eighth_flow", lh: "quarter_walk", prog: [0,3,4,0,0,3,4,0], skills: ["Harmonic 3rds", "Melodic Skips", "Finger 1-3-5"] },
      { title: "Bass Clef Explorer", sub: "Left hand leads the melody in G3–D4", key: "G Major", ts: "4/4", bpm: 88, rh: "whole_half", lh: "quarter_walk", prog: [0,4,3,0,0,4,4,0], skills: ["Bass Melody", "F# Key Signature", "LH Strength"] },
      { title: "G Major Hopscotch", sub: "Playful staccato skips and gentle landings", key: "G Major", ts: "2/4", bpm: 96, rh: "eighth_flow", lh: "stride", prog: [0,4,0,4,3,0,4,0], skills: ["2/4 Meter", "Crisp Touch", "Upbeat Rhythm"] },
      { title: "Unit 1C Showcase", sub: "Two-hand dialogue in G five-finger position", key: "G Major", ts: "4/4", bpm: 96, rh: "eighth_flow", lh: "half_dyads", prog: [0,3,4,0,0,3,4,0], skills: ["G Position Mastery", "Sight Reading", "Dynamics"] },
    ],
  },
  {
    code: "1D", levelNumber: 1, sectionLetter: "D",
    bookTitle: "Method Book 1D — Steps, Skips & Bass Fluency",
    description: "Strengthen bass clef reading, harmonic 5ths, and seamless two-hand accompaniment.",
    lessons: [
      { title: "Stepping Stones in C", sub: "2nds ascending and descending across both hands", key: "C Major", ts: "4/4", bpm: 88, rh: "quarter_melody", lh: "quarter_walk", prog: [0,1,4,0,0,3,4,0], skills: ["2nds Reading", "Contrary Motion", "Even Touch"] },
      { title: "Harmonic Fifths Drone", sub: "Open fifths in the left hand supporting melody", key: "C Major", ts: "4/4", bpm: 88, rh: "eighth_flow", lh: "half_dyads", prog: [0,0,3,0,4,3,4,0], skills: ["Harmonic 5ths", "C-G Anchor", "Voicing"] },
      { title: "Good King Wenceslas", sub: "Regal folk tune featuring bass accompaniment", key: "C Major", ts: "4/4", bpm: 96, rh: "quarter_melody", lh: "half_dyads", prog: [0,3,0,4,0,3,4,0], skills: ["Folk Standard", "Chordal Support", "Articulation"] },
      { title: "Skipping Rope Dance", sub: "Alternating 3rds in both treble and bass", key: "F Major", ts: "4/4", bpm: 92, rh: "eighth_flow", lh: "quarter_walk", prog: [0,3,4,0,0,3,4,0], skills: ["F Position Intro", "Bb Awareness", "Skips"] },
      { title: "Low Bass Caravan", sub: "Building rich tone in the bass clef register", key: "A Minor", ts: "4/4", bpm: 86, rh: "whole_half", lh: "quarter_walk", prog: [0,3,4,0,0,3,4,0], skills: ["Minor Color", "Bass Fluency", "A Minor"] },
      { title: "Echoes in D Minor", sub: "Expressive call-and-response in D five-finger", key: "D Minor", ts: "4/4", bpm: 84, rh: "quarter_melody", lh: "half_dyads", prog: [0,3,4,0,0,3,4,0], skills: ["Minor Pentascale", "Dynamic Control", "Bass Reading"] },
      { title: "Unit 1D Showcase", sub: "Full grand staff reading with steps, skips, and 5ths", key: "C Major", ts: "4/4", bpm: 98, rh: "eighth_flow", lh: "quarter_walk", prog: [0,3,4,0,5,3,4,0], skills: ["Bass Clef Mastery", "5ths & 3rds", "Tempo Control"] },
    ],
  },
  {
    code: "1E", levelNumber: 1, sectionLetter: "E",
    bookTitle: "Method Book 1E — Dynamics & Easy Folk Tunes",
    description: "Bring music alive with piano/forte phrasing and beloved beginner folk favorites.",
    lessons: [
      { title: "Twinkle Twinkle Little Star", sub: "Classic Mozart folk melody with steady bass", key: "C Major", ts: "4/4", bpm: 96, rh: "quarter_melody", lh: "half_dyads", prog: [0,3,0,4,0,4,0,0], skills: ["Twinkle Motif", "6ths/5ths", "Phrasing"] },
      { title: "London Bridge", sub: "Dotted rhythms and playful bass harmony", key: "C Major", ts: "4/4", bpm: 100, rh: "dotted_lyrical", lh: "half_dyads", prog: [0,4,0,4,0,4,0,0], skills: ["Dotted Quarter", "Folk Groove", "Finger 4-5"] },
      { title: "Jingle Bells (Beginner)", sub: "Crisp repeated notes and joyful chorus", key: "C Major", ts: "4/4", bpm: 104, rh: "quarter_melody", lh: "quarter_walk", prog: [0,0,3,4,0,0,4,0], skills: ["Repeated Notes", "Bright Touch", "Chorus Form"] },
      { title: "Quiet Boat Song", sub: "Singing piano (p) and mezzo-forte (mf) waves", key: "G Major", ts: "3/4", bpm: 86, rh: "dotted_lyrical", lh: "waltz", prog: [0,3,4,0,0,3,4,0], skills: ["Dynamics p/mf", "3/4 Flow", "G Major"] },
      { title: "Row, Row, Row Your Boat", sub: "Cheerful 6/8 feel simplified into easy pulses", key: "C Major", ts: "4/4", bpm: 96, rh: "eighth_flow", lh: "half_dyads", prog: [0,0,0,4,0,3,4,0], skills: ["Canon Feel", "Rhythmic Lift", "Eighths"] },
      { title: "Dynamic Echoes Study", sub: "Contrasting forte phrases with soft echoes", key: "F Major", ts: "4/4", bpm: 92, rh: "quarter_melody", lh: "half_dyads", prog: [0,3,4,0,0,3,4,0], skills: ["Forte vs Piano", "Wrist Weight", "F Major"] },
      { title: "Level 1 Graduation Etude", sub: "Celebrate Level 1 with full-range 5-finger music", key: "C Major", ts: "4/4", bpm: 102, rh: "eighth_flow", lh: "quarter_walk", prog: [0,3,4,0,5,1,4,0], skills: ["Level 1 Capstone", "Dynamics", "Sight Reading"] },
    ],
  },

  // LEVEL 2 (2A..2E)
  {
    code: "2A", levelNumber: 2, sectionLetter: "A",
    bookTitle: "Method Book 2A — Grand Staff Fluency & Intervals",
    description: "Recognize harmonic & melodic 2nds, 3rds, 4ths, and 5ths at sight across the grand staff.",
    lessons: [
      { title: "Interval Promenade", sub: "Reading 2nds, 3rds, 4ths, and 5ths in sequence", key: "C Major", ts: "4/4", bpm: 92, rh: "quarter_melody", lh: "half_dyads", prog: [0,1,3,4,0,3,4,0], skills: ["Intervals 2nd-5th", "Sight Reading", "Hand Span"] },
      { title: "Fourth & Fifth Fanfare", sub: "Strong harmonic 4ths and 5ths in both hands", key: "G Major", ts: "4/4", bpm: 96, rh: "two_voice_chords", lh: "quarter_walk", prog: [0,3,4,0,0,3,4,0], skills: ["4ths & 5ths", "Chord Balance", "G Major"] },
      { title: "Parallel & Contrary Mirror", sub: "Symmetric motion outward from Middle C", key: "C Major", ts: "4/4", bpm: 94, rh: "eighth_flow", lh: "counterpoint", prog: [0,2,3,4,0,3,4,0], skills: ["Contrary Motion", "Two-Hand Sync", "Independence"] },
      { title: "Grand Staff Chorale", sub: "Four-note texture split cleanly across treble and bass", key: "F Major", ts: "4/4", bpm: 84, rh: "two_voice_chords", lh: "half_dyads", prog: [0,3,1,4,0,5,4,0], skills: ["Chorale Voicing", "Legato Chords", "F Major"] },
      { title: "Interval Echoes in A Minor", sub: "Distinguishing major and minor 3rds by ear and eye", key: "A Minor", ts: "4/4", bpm: 92, rh: "quarter_melody", lh: "half_dyads", prog: [0,3,4,0,5,3,4,0], skills: ["Minor 3rds", "A Minor", "Interval Ear"] },
      { title: "Folk Dance in 2/4", sub: "Crisp rhythmic intervals at lively tempo", key: "C Major", ts: "2/4", bpm: 104, rh: "eighth_flow", lh: "stride", prog: [0,4,0,4,3,0,4,0], skills: ["2/4 Groove", "3rds & 5ths", "Wrist Bounce"] },
      { title: "Unit 2A Grand Staff Showcase", sub: "Interval mastery showcase across C and G", key: "G Major", ts: "4/4", bpm: 100, rh: "eighth_flow", lh: "quarter_walk", prog: [0,3,4,0,5,1,4,0], skills: ["Grand Staff Fluency", "Intervals", "Play Mode"] },
    ],
  },
  {
    code: "2B", levelNumber: 2, sectionLetter: "B",
    bookTitle: "Method Book 2B — Ties & Dotted Rhythms",
    description: "Master dotted half notes, dotted quarter + eighth pairs, and tied phrases across barlines.",
    lessons: [
      { title: "Dotted Half Horizon", sub: "Counting 3-beat dotted halves in 3/4 and 4/4", key: "C Major", ts: "3/4", bpm: 88, rh: "dotted_lyrical", lh: "waltz", prog: [0,3,4,0,0,3,4,0], skills: ["Dotted Half", "3/4 Counting", "Legato"] },
      { title: "Dotted Quarter Bounce", sub: "Long-short dotted quarter + eighth rhythm", key: "G Major", ts: "4/4", bpm: 92, rh: "dotted_lyrical", lh: "half_dyads", prog: [0,3,4,0,5,3,4,0], skills: ["Dotted Quarter", "Subdivision", "G Major"] },
      { title: "Brahms' Lullaby (Simplified)", sub: "Tender 3/4 dotted phrases with rocking bass", key: "F Major", ts: "3/4", bpm: 80, rh: "dotted_lyrical", lh: "waltz", prog: [0,0,4,0,3,0,4,0], skills: ["Cantabile", "3/4 Lilt", "F Major"] },
      { title: "Scarborough Fair Motif", sub: "Modal Dorian flavor with graceful dotted half notes", key: "D Minor", ts: "3/4", bpm: 88, rh: "dotted_lyrical", lh: "broken_chord", prog: [0,6,0,4,0,6,4,0], skills: ["Modal Ear", "D Minor", "Phrase Arch"] },
      { title: "Tied Barline Bridges", sub: "Sustaining melodic notes smoothly across measures", key: "C Major", ts: "4/4", bpm: 92, rh: "dotted_lyrical", lh: "quarter_walk", prog: [0,5,3,4,0,5,4,0], skills: ["Ties", "Syncopation Prep", "Sustain"] },
      { title: "Morning Sunrise", sub: "Flowing dotted melodies with broken left-hand support", key: "G Major", ts: "4/4", bpm: 94, rh: "dotted_lyrical", lh: "broken_chord", prog: [0,4,5,3,0,3,4,0], skills: ["Broken Chords", "Dotted Rhythm", "Balance"] },
      { title: "Unit 2B Rhythm Showcase", sub: "Dotted quarters, dotted halves, and smooth ties", key: "C Major", ts: "3/4", bpm: 96, rh: "dotted_lyrical", lh: "waltz", prog: [0,1,4,0,5,3,4,0], skills: ["Rhythmic Accuracy", "3/4 Mastery", "Expression"] },
    ],
  },
  {
    code: "2C", levelNumber: 2, sectionLetter: "C",
    bookTitle: "Method Book 2C — 3/4 Waltz & Accompaniment",
    description: "Perform graceful Viennese oom-pah-pah waltzes with light, buoyant left-hand chords.",
    lessons: [
      { title: "First Waltz in C", sub: "Bass root on beat 1, light dyads on beats 2 & 3", key: "C Major", ts: "3/4", bpm: 96, rh: "dotted_lyrical", lh: "waltz", prog: [0,0,4,0,3,0,4,0], skills: ["Waltz Bass", "Beat 1 Weight", "3/4 Groove"] },
      { title: "Lavender's Blue", sub: "Charming English waltz with leaping 6ths", key: "G Major", ts: "3/4", bpm: 100, rh: "quarter_melody", lh: "waltz", prog: [0,3,4,0,0,3,4,0], skills: ["G Major Waltz", "Melodic 6ths", "Light Chords"] },
      { title: "Skating on Ice", sub: "Gliding arpeggio-like waltz gestures", key: "F Major", ts: "3/4", bpm: 104, rh: "eighth_flow", lh: "waltz", prog: [0,3,4,0,5,1,4,0], skills: ["Smooth Legato", "F Major", "Dynamic Swell"] },
      { title: "Viennese Breeze", sub: "Crisp staccato left hand beneath singing right hand", key: "C Major", ts: "3/4", bpm: 108, rh: "eighth_flow", lh: "waltz", prog: [0,4,3,0,1,4,0,0], skills: ["Touch Contrast", "RH Singing Tone", "LH Staccato"] },
      { title: "Candlelight Waltz in Am", sub: "Expressive minor-key waltz with gentle rubato feel", key: "A Minor", ts: "3/4", bpm: 94, rh: "dotted_lyrical", lh: "waltz", prog: [0,3,4,0,5,3,4,0], skills: ["A Minor Waltz", "Expression", "Pedal Prep"] },
      { title: "Carousel Spin", sub: "Playful flowing 8ths in 3/4 meter", key: "G Major", ts: "3/4", bpm: 106, rh: "eighth_flow", lh: "waltz", prog: [0,5,3,4,0,3,4,0], skills: ["8th Notes in 3/4", "Wrist Circle", "Balance"] },
      { title: "Unit 2C Waltz Recital", sub: "Complete 12-measure waltz performance", key: "C Major", ts: "3/4", bpm: 108, rh: "dotted_lyrical", lh: "waltz", prog: [0,3,4,0,5,1,4,0,0,3,4,0], skills: ["Waltz Mastery", "12-Bar Form", "Performance"], measures: 12 },
    ],
  },
  {
    code: "2D", levelNumber: 2, sectionLetter: "D",
    bookTitle: "Method Book 2D — Primary Chords I–IV–V7 (C & G)",
    description: "Play blocked and broken primary triads I, IV, and V7 smoothly in C Major and G Major.",
    lessons: [
      { title: "C Major Primary March", sub: "Blocked I–IV–V7–I chords in left hand", key: "C Major", ts: "4/4", bpm: 96, rh: "quarter_melody", lh: "blocked_chords", prog: [0,3,4,0,0,3,4,0], skills: ["I-IV-V7 in C", "Blocked Chords", "Voice Leading"] },
      { title: "Broken Triad Etude", sub: "Rolling I–IV–V7–I triads beneath a bright melody", key: "C Major", ts: "4/4", bpm: 98, rh: "eighth_flow", lh: "broken_chord", prog: [0,3,4,0,5,3,4,0], skills: ["Broken Chords", "LH Arpeggio", "Smooth Shifting"] },
      { title: "G Major Pastoral", sub: "Primary chords I–IV–V7 in G Major", key: "G Major", ts: "4/4", bpm: 94, rh: "dotted_lyrical", lh: "blocked_chords", prog: [0,3,4,0,0,3,4,0], skills: ["I-IV-V7 in G", "F# Reading", "Chord Balance"] },
      { title: "Yankee Doodle", sub: "Lively American tune harmonized with I–IV–V7", key: "C Major", ts: "2/4", bpm: 108, rh: "eighth_flow", lh: "stride", prog: [0,0,4,0,0,3,4,0], skills: ["2/4 Stride", "Folk Harmony", "Tempo"] },
      { title: "Aura Lee", sub: "Warm lyrical ballad with broken primary chords", key: "G Major", ts: "4/4", bpm: 88, rh: "quarter_melody", lh: "broken_chord", prog: [0,3,4,0,0,3,4,0], skills: ["Cantabile", "Chord Transitions", "G Major"] },
      { title: "Two-Hand Chord Groove", sub: "Trading I–IV–V7 chords rhythmically between hands", key: "C Major", ts: "4/4", bpm: 102, rh: "two_voice_chords", lh: "quarter_walk", prog: [0,3,4,0,3,4,0,0], skills: ["RH Chords", "Syncopated Feel", "Coordination"] },
      { title: "Unit 2D Harmony Showcase", sub: "Combining blocked & broken I–IV–V7 progressions", key: "G Major", ts: "4/4", bpm: 104, rh: "eighth_flow", lh: "broken_chord", prog: [0,3,4,0,5,3,4,0], skills: ["Chord Fluency", "Cadences", "2D Capstone"] },
    ],
  },
  {
    code: "2E", levelNumber: 2, sectionLetter: "E",
    bookTitle: "Method Book 2E — F Major & Level 2 Mastery",
    description: "Add the B-flat key signature, play I–IV–V7 in F Major, and conquer your Level 2 recital.",
    lessons: [
      { title: "F Major Meadow", sub: "Introducing B-flat in the key signature", key: "F Major", ts: "4/4", bpm: 92, rh: "quarter_melody", lh: "half_dyads", prog: [0,3,4,0,0,3,4,0], skills: ["F Major", "Bb Key Sig", "5-Finger Shift"] },
      { title: "Alouette", sub: "Bright French-Canadian folk tune in F Major", key: "F Major", ts: "4/4", bpm: 104, rh: "eighth_flow", lh: "blocked_chords", prog: [0,4,0,4,0,3,4,0], skills: ["I-V7 in F", "Lively 8ths", "Articulation"] },
      { title: "Can-Can (Easy Piano)", sub: "Offenbach's exuberant galop melody", key: "C Major", ts: "2/4", bpm: 112, rh: "eighth_flow", lh: "stride", prog: [0,4,0,4,3,0,4,0], skills: ["Fast 2/4", "Offenbach", "Finger Agility"] },
      { title: "F Major Waltz", sub: "I–IV–V7 chords in flowing 3/4 time", key: "F Major", ts: "3/4", bpm: 98, rh: "dotted_lyrical", lh: "waltz", prog: [0,3,4,0,5,3,4,0], skills: ["F Major Chords", "3/4 Waltz", "Bb Control"] },
      { title: "Ode to Joy (Harmonized)", sub: "Two-hand arrangement with full I–IV–V7 bass", key: "C Major", ts: "4/4", bpm: 104, rh: "quarter_melody", lh: "broken_chord", prog: [0,4,0,4,0,4,0,0], skills: ["Classic Theme", "Broken Bass", "Phrasing"] },
      { title: "Alpine Echoes", sub: "Dynamic terraced echoes in F and C", key: "F Major", ts: "4/4", bpm: 96, rh: "two_voice_chords", lh: "broken_chord", prog: [0,3,4,0,0,3,4,0], skills: ["f/p Echoes", "Chord Voicing", "F Major"] },
      { title: "Level 2 Recital Finale", sub: "12-measure showcase across F, C, and G harmonies", key: "F Major", ts: "4/4", bpm: 104, rh: "eighth_flow", lh: "broken_chord", prog: [0,3,4,0,5,1,4,0,0,3,4,0], skills: ["Level 2 Capstone", "Primary Chords", "Fluency"], measures: 12 },
    ],
  },

  // LEVEL 3 (3A..3E)
  {
    code: "3A", levelNumber: 3, sectionLetter: "A",
    bookTitle: "Method Book 3A — Scales & Thumb Crossings",
    description: "Break out of 5-finger positions using smooth thumb-under and finger-over crossings.",
    lessons: [
      { title: "Smooth Thumb Crossing", sub: "1-2-3-1 ascending and 3-2-1 descending in C", key: "C Major", ts: "4/4", bpm: 92, rh: "eighth_flow", lh: "half_dyads", prog: [0,3,4,0,0,3,4,0], skills: ["Thumb-Under", "Legato Shift", "Full Octave"] },
      { title: "Ascending Cascade", sub: "Full octave melodic lines across C Major", key: "C Major", ts: "4/4", bpm: 98, rh: "eighth_flow", lh: "broken_chord", prog: [0,5,3,4,0,1,4,0], skills: ["Octave Span", "Wrist Supple", "C Scale"] },
      { title: "Scale Melody in C", sub: "Turning the C Major scale into a soaring song", key: "C Major", ts: "4/4", bpm: 100, rh: "eighth_flow", lh: "quarter_walk", prog: [0,3,4,0,5,3,4,0], skills: ["Scalar Melody", "Thumb Pivot", "Balance"] },
      { title: "Scale Melody in G", sub: "G Major octave scale with F# finger crossings", key: "G Major", ts: "4/4", bpm: 98, rh: "eighth_flow", lh: "broken_chord", prog: [0,3,4,0,0,3,4,0], skills: ["G Scale", "F# Crossing", "LH 3-Over-1"] },
      { title: "Contrary Scale Song", sub: "Mirror-image scale motion in both hands", key: "C Major", ts: "4/4", bpm: 96, rh: "eighth_flow", lh: "counterpoint", prog: [0,3,4,0,0,3,4,0], skills: ["Contrary Scales", "Synchronized Thumbs", "Coordination"] },
      { title: "Octave Hop in F", sub: "Thumb-under 1-2-3-4-1 pattern for F Major", key: "F Major", ts: "4/4", bpm: 94, rh: "eighth_flow", lh: "broken_chord", prog: [0,3,4,0,5,1,4,0], skills: ["F Scale Fingering", "4th Finger Pivot", "Bb"] },
      { title: "Unit 3A Scale Showcase", sub: "Expressive scale passages in 12 measures", key: "G Major", ts: "4/4", bpm: 104, rh: "eighth_flow", lh: "broken_chord", prog: [0,3,4,0,5,1,4,0,0,3,4,0], skills: ["Scale Fluency", "Thumb Crossing", "Tone"], measures: 12 },
    ],
  },
  {
    code: "3B", levelNumber: 3, sectionLetter: "B",
    bookTitle: "Method Book 3B — 6/8 Meter & Compound Groove",
    description: "Feel the rolling two-beats-per-bar sway of 6/8 compound duple time.",
    lessons: [
      { title: "Six-Eight Sway", sub: "Counting 1-2-3 4-5-6 with dotted-quarter feel", key: "C Major", ts: "6/8", bpm: 84, rh: "compound_68", lh: "broken_chord", prog: [0,3,4,0,0,3,4,0], skills: ["6/8 Meter", "Compound Pulse", "Eighth Subdivisions"] },
      { title: "Row Your Boat (6/8 Groove)", sub: "Authentic rolling 6/8 compound feel", key: "G Major", ts: "6/8", bpm: 92, rh: "compound_68", lh: "broken_chord", prog: [0,0,4,0,0,3,4,0], skills: ["6/8 Rhythm", "G Major", "Light Lilt"] },
      { title: "Barcarolle on the Lagoon", sub: "Gondola song with swaying 6/8 broken chords", key: "F Major", ts: "6/8", bpm: 78, rh: "compound_68", lh: "broken_chord", prog: [0,5,3,4,0,3,4,0], skills: ["Venetian Boat Song", "Legato 6/8", "F Major"] },
      { title: "Irish Washerwoman Motif", sub: "Sprightly traditional jig in 6/8 time", key: "G Major", ts: "6/8", bpm: 104, rh: "compound_68", lh: "quarter_walk", prog: [0,4,0,4,3,0,4,0], skills: ["Jig Rhythm", "Agility", "6/8 Accents"] },
      { title: "Greensleeves (6/8 Study)", sub: "Classic Renaissance melody in compound triple lilt", key: "A Minor", ts: "6/8", bpm: 82, rh: "compound_68", lh: "broken_chord", prog: [0,6,0,4,0,6,4,0], skills: ["Minor 6/8", "Expressive Lilt", "A Minor"] },
      { title: "Shepherd's Pipe", sub: "Pastoral drone bass beneath pastoral 6/8 reeds", key: "D Minor", ts: "6/8", bpm: 88, rh: "compound_68", lh: "broken_chord", prog: [0,3,4,0,0,3,4,0], skills: ["Pastoral 6/8", "D Minor", "Voicing"] },
      { title: "Unit 3B 6/8 Showcase", sub: "Full 12-bar compound meter concertino", key: "G Major", ts: "6/8", bpm: 96, rh: "compound_68", lh: "broken_chord", prog: [0,3,4,0,5,1,4,0,0,3,4,0], skills: ["6/8 Mastery", "Dynamic Shaping", "Sight Reading"], measures: 12 },
    ],
  },
  {
    code: "3C", levelNumber: 3, sectionLetter: "C",
    bookTitle: "Method Book 3C — Key Signatures (G, D, F, Bb)",
    description: "Read 1-sharp, 2-sharp, 1-flat, and 2-flat key signatures instinctively.",
    lessons: [
      { title: "D Major Fanfare", sub: "Mastering F# and C# in bright D Major", key: "D Major", ts: "4/4", bpm: 100, rh: "quarter_melody", lh: "blocked_chords", prog: [0,3,4,0,0,3,4,0], skills: ["D Major (2#)", "F# & C#", "Chord Drive"] },
      { title: "Minuet in D", sub: "Elegant Baroque 3/4 dance with two sharps", key: "D Major", ts: "3/4", bpm: 104, rh: "eighth_flow", lh: "waltz", prog: [0,3,4,0,5,1,4,0], skills: ["Baroque Phrasing", "D Major", "3/4 Grace"] },
      { title: "Bb Major Serenade", sub: "Warm, velvety tone with Bb and Eb", key: "Bb Major", ts: "4/4", bpm: 88, rh: "dotted_lyrical", lh: "broken_chord", prog: [0,3,4,0,5,3,4,0], skills: ["Bb Major (2b)", "Bb & Eb", "Cantabile"] },
      { title: "Sharp & Flat Patrol", sub: "Agile sight-reading in G Major and F Major style", key: "G Major", ts: "4/4", bpm: 104, rh: "eighth_flow", lh: "quarter_walk", prog: [0,1,4,0,5,3,4,0], skills: ["Key Awareness", "Accidental Discipline", "Agility"] },
      { title: "F Major Pastorale", sub: "Lyrical melody with smooth thumb shifts on Bb", key: "F Major", ts: "3/4", bpm: 92, rh: "dotted_lyrical", lh: "waltz", prog: [0,3,4,0,0,3,4,0], skills: ["F Major", "3/4 Balance", "Legato"] },
      { title: "Bb Waltz in Three", sub: "Dancing comfortably across black keys Bb and Eb", key: "Bb Major", ts: "3/4", bpm: 100, rh: "eighth_flow", lh: "waltz", prog: [0,3,4,0,5,1,4,0], skills: ["Black Key Comfort", "Bb Major", "Wrist Alignment"] },
      { title: "Unit 3C Key Signature Showcase", sub: "12-measure D Major brilliance piece", key: "D Major", ts: "4/4", bpm: 106, rh: "eighth_flow", lh: "broken_chord", prog: [0,3,4,0,5,1,4,0,0,3,4,0], skills: ["Key Signatures", "D Major", "3C Capstone"], measures: 12 },
    ],
  },
  {
    code: "3D", levelNumber: 3, sectionLetter: "D",
    bookTitle: "Method Book 3D — Alberti Bass & Classical Style",
    description: "Master the signature Mozart and Clementi 1–5–3–5 Alberti bass accompaniment.",
    lessons: [
      { title: "Alberti Etude in C", sub: "Light rolling C–G–E–G left-hand pattern", key: "C Major", ts: "4/4", bpm: 100, rh: "quarter_melody", lh: "alberti", prog: [0,3,4,0,0,3,4,0], skills: ["Alberti Bass", "LH Wrist Rotation", "RH Balance"] },
      { title: "Mozart-Style Theme in C", sub: "Singing Classical phrases over quiet Alberti 8ths", key: "C Major", ts: "4/4", bpm: 108, rh: "eighth_flow", lh: "alberti", prog: [0,4,0,4,0,3,4,0], skills: ["Classical Voicing", "Alberti Control", "Phrasing"] },
      { title: "Alberti in G Major", sub: "Alberti patterns shifted into G Major (F#)", key: "G Major", ts: "4/4", bpm: 104, rh: "quarter_melody", lh: "alberti", prog: [0,3,4,0,5,1,4,0], skills: ["G Major Alberti", "LH Evenness", "Dynamics"] },
      { title: "Clementi-Style Allegro", sub: "Crisp classical articulation and brisk tempo", key: "C Major", ts: "4/4", bpm: 114, rh: "eighth_flow", lh: "alberti", prog: [0,4,0,4,3,0,4,0], skills: ["Allegro Pulse", "Alberti Speed", "Finger Clarity"] },
      { title: "Alberti in F Major", sub: "Shaping classical phrasing with Bb key signature", key: "F Major", ts: "4/4", bpm: 100, rh: "dotted_lyrical", lh: "alberti", prog: [0,3,4,0,5,1,4,0], skills: ["F Major Alberti", "Cantabile RH", "Soft LH"] },
      { title: "Afternoon Rondo", sub: "Bouncy 2/4 Classical rondo with Alberti bass", key: "G Major", ts: "2/4", bpm: 112, rh: "eighth_flow", lh: "alberti", prog: [0,4,0,4,3,0,4,0], skills: ["2/4 Alberti", "Rondo Character", "Articulation"] },
      { title: "Unit 3D Classical Showcase", sub: "12-measure Sonatina exposition study", key: "C Major", ts: "4/4", bpm: 114, rh: "eighth_flow", lh: "alberti", prog: [0,3,4,0,5,1,4,0,0,3,4,0], skills: ["Alberti Mastery", "Sonatina Form", "3D Capstone"], measures: 12 },
    ],
  },
  {
    code: "3E", levelNumber: 3, sectionLetter: "E",
    bookTitle: "Method Book 3E — Classical Minuets & Sonatinas",
    description: "Perform multi-phrase Baroque minuets and Classical sonatina movements.",
    lessons: [
      { title: "Minuet in G Study", sub: "Independent Baroque counterpoint in 3/4", key: "G Major", ts: "3/4", bpm: 108, rh: "eighth_flow", lh: "counterpoint", prog: [0,3,4,0,5,1,4,0], skills: ["Baroque Minuet", "Two-Part Balance", "G Major"] },
      { title: "Sonatina in C — Spiritoso", sub: "Crisp broken-triad motifs and classical cadences", key: "C Major", ts: "4/4", bpm: 116, rh: "eighth_flow", lh: "alberti", prog: [0,4,0,4,3,1,4,0], skills: ["Sonatina Style", "Alberti & Chords", "Dynamics"] },
      { title: "Bourrée Rhythm Study", sub: "Energetic Baroque dance in brisk 2/4", key: "E Minor", ts: "2/4", bpm: 112, rh: "eighth_flow", lh: "counterpoint", prog: [0,3,4,0,5,3,4,0], skills: ["Bourrée", "E Minor", "Non-Legato Bass"] },
      { title: "Classical Dialogue", sub: "Question-and-answer phrases trading clefs", key: "D Major", ts: "4/4", bpm: 106, rh: "eighth_flow", lh: "counterpoint", prog: [0,3,4,0,5,1,4,0], skills: ["Phrase Shaping", "D Major", "Two-Hand Dialogue"] },
      { title: "Minuet in D Minor", sub: "Expressive Baroque minor-key minuet", key: "D Minor", ts: "3/4", bpm: 102, rh: "eighth_flow", lh: "waltz", prog: [0,3,4,0,5,3,4,0], skills: ["D Minor", "Baroque Ornament", "3/4 Poise"] },
      { title: "Sonatina Finale in G", sub: "Bright 16th-note flourishes over Alberti bass", key: "G Major", ts: "2/4", bpm: 112, rh: "sixteenth_run", lh: "alberti", prog: [0,4,0,4,3,0,4,0], skills: ["16th-Note Runs", "Classical Finish", "G Major"] },
      { title: "Level 3 Recital Sonatina", sub: "12-measure complete Sonatina Allegro capstone", key: "C Major", ts: "4/4", bpm: 116, rh: "eighth_flow", lh: "alberti", prog: [0,4,0,4,3,1,4,0,0,3,4,0], skills: ["Level 3 Capstone", "Classical Style", "Articulation"], measures: 12 },
    ],
  },

  // LEVEL 4 (4A..4E)
  {
    code: "4A", levelNumber: 4, sectionLetter: "A",
    bookTitle: "Method Book 4A — Chord Inversions & Broken Accompaniments",
    description: "Use root, 1st, and 2nd inversion triads for smooth, minimal-motion voice leading.",
    lessons: [
      { title: "Inversion Flow Etude", sub: "Connecting C–F/C–G7/B–C with minimal hand jumps", key: "C Major", ts: "4/4", bpm: 100, rh: "two_voice_chords", lh: "broken_chord", prog: [0,3,4,0,0,3,4,0], skills: ["Chord Inversions", "Voice Leading", "Minimal Motion"] },
      { title: "Broken Chord Prelude", sub: "Rolling 8th-note inversions creating lush harmony", key: "G Major", ts: "4/4", bpm: 96, rh: "dotted_lyrical", lh: "arpeggio_sweep", prog: [0,5,3,4,0,5,4,0], skills: ["Arpeggiated LH", "1st Inversion", "G Major"] },
      { title: "Flowing Arpeggio Song", sub: "Sweeping left-hand chords crossing an octave", key: "F Major", ts: "3/4", bpm: 94, rh: "dotted_lyrical", lh: "broken_chord", prog: [0,3,4,0,5,1,4,0], skills: ["Octave Sweeps", "F Major", "Pedal Feel"] },
      { title: "Harmonic Sequence Study", sub: "Descending circle-of-fifths chord inversions", key: "C Major", ts: "4/4", bpm: 102, rh: "two_voice_chords", lh: "arpeggio_sweep", prog: [0,5,1,4,2,5,1,0], skills: ["Circle of 5ths", "Inversion Chains", "Ear Training"] },
      { title: "Romantic Etude Prep", sub: "Right-hand triad melody over warm broken bass", key: "D Major", ts: "4/4", bpm: 94, rh: "two_voice_chords", lh: "broken_chord", prog: [0,5,3,4,0,3,4,0], skills: ["Top-Note Voicing", "D Major", "Broken Triad"] },
      { title: "Inversion Waltz", sub: "Smooth bass-line inversions in 3/4 time", key: "Bb Major", ts: "3/4", bpm: 100, rh: "dotted_lyrical", lh: "waltz", prog: [0,3,4,0,5,1,4,0], skills: ["Bb Major", "Bass Line Step", "Waltz Balance"] },
      { title: "Unit 4A Inversion Showcase", sub: "12-measure sweeping broken-chord masterpiece", key: "C Major", ts: "4/4", bpm: 104, rh: "two_voice_chords", lh: "arpeggio_sweep", prog: [0,5,3,4,2,1,4,0,0,3,4,0], skills: ["Inversion Mastery", "Arpeggio Flow", "4A Capstone"], measures: 12 },
    ],
  },
  {
    code: "4B", levelNumber: 4, sectionLetter: "B",
    bookTitle: "Method Book 4B — Syncopation & Light Jazz Swing",
    description: "Add rhythmic groove with tied off-beats, walking bass, and soulful 7th chords.",
    lessons: [
      { title: "Jazz Cat Walk", sub: "Walking bass quarter notes with syncopated RH", key: "C Major", ts: "4/4", bpm: 108, rh: "syncopated_rag", lh: "quarter_walk", prog: [0,5,1,4,0,5,1,0], skills: ["Walking Bass", "Syncopation", "Jazz Groove"] },
      { title: "Swingin' Fifths", sub: "Off-beat rhythmic punches over bluesy 5ths", key: "G Major", ts: "4/4", bpm: 104, rh: "syncopated_rag", lh: "blues_shuffle", prog: [0,0,3,0,4,3,0,4], skills: ["Shuffle Feel", "Off-Beat Accents", "G Major"] },
      { title: "Syncopated Rag Prep", sub: "Early ragtime syncopation in crisp 2/4", key: "C Major", ts: "2/4", bpm: 96, rh: "syncopated_rag", lh: "stride", prog: [0,4,0,4,3,0,4,0], skills: ["Ragtime Syncopation", "Stride LH", "2/4"] },
      { title: "Blue Note Riff", sub: "Classic 12-bar blues groove in F", key: "F Major", ts: "4/4", bpm: 100, rh: "syncopated_rag", lh: "blues_shuffle", prog: [0,0,0,0,3,3,0,0,4,3,0,4], skills: ["12-Bar Blues", "F7-Bb7-C7", "Groove"], measures: 12 },
      { title: "Autumn Groove", sub: "Circle-of-fifths jazz progression in A Minor", key: "A Minor", ts: "4/4", bpm: 102, rh: "syncopated_rag", lh: "quarter_walk", prog: [1,4,0,3,1,4,0,0], skills: ["ii-V-i Jazz", "Walking Bass", "Syncopation"] },
      { title: "Bossa Nova Breeze", sub: "Anticipated syncopated melodies with smooth bass", key: "C Major", ts: "4/4", bpm: 108, rh: "syncopated_rag", lh: "broken_chord", prog: [0,1,4,0,5,1,4,0], skills: ["Anticipation", "Bossa Feel", "Voicing"] },
      { title: "Unit 4B Jazz Showcase", sub: "12-measure jazz-pop piano showcase", key: "C Major", ts: "4/4", bpm: 112, rh: "syncopated_rag", lh: "stride", prog: [0,5,1,4,2,5,1,4,0,3,4,0], skills: ["Syncopation Mastery", "Jazz Rhythm", "4B Capstone"], measures: 12 },
    ],
  },
  {
    code: "4C", levelNumber: 4, sectionLetter: "C",
    bookTitle: "Method Book 4C — Natural & Harmonic Minor Keys",
    description: "Explore dramatic minor sonorities, raised 7th leading tones, and fiery minor dances.",
    lessons: [
      { title: "A Minor Lament", sub: "Natural and harmonic minor with G# leading tone", key: "A Minor", ts: "4/4", bpm: 88, rh: "dotted_lyrical", lh: "broken_chord", prog: [0,3,4,0,5,1,4,0], skills: ["A Harmonic Minor", "G# Accidental", "Lyricism"] },
      { title: "E Minor Elegy", sub: "Expressive E Minor cantabile with D# tension", key: "E Minor", ts: "3/4", bpm: 92, rh: "dotted_lyrical", lh: "waltz", prog: [0,3,4,0,5,3,4,0], skills: ["E Minor (1#)", "D# Leading Tone", "3/4 Expression"] },
      { title: "D Minor Toccata Study", sub: "Dramatic baroque drive with C# harmonic minor", key: "D Minor", ts: "4/4", bpm: 112, rh: "sixteenth_run", lh: "alberti", prog: [0,3,4,0,5,3,4,0], skills: ["D Harmonic Minor", "16th Drive", "C# Accidental"] },
      { title: "Spanish Caravan", sub: "Andalusian i–bVII–bVI–V cadence in A Minor", key: "A Minor", ts: "3/4", bpm: 108, rh: "eighth_flow", lh: "waltz", prog: [0,6,5,4,0,6,4,0], skills: ["Andalusian Cadence", "Flamenco Drama", "Dynamics"] },
      { title: "Gypsy Violin Dance", sub: "Lively minor 2/4 dance with crisp staccato", key: "D Minor", ts: "2/4", bpm: 116, rh: "eighth_flow", lh: "stride", prog: [0,4,0,4,3,0,4,0], skills: ["Minor 2/4", "Crisp Accents", "D Minor"] },
      { title: "C Minor Nocturne Prep", sub: "Rich dark chords in 3 flats (Bb, Eb, Ab)", key: "C Minor", ts: "4/4", bpm: 84, rh: "dotted_lyrical", lh: "arpeggio_sweep", prog: [0,3,4,0,5,3,4,0], skills: ["C Minor (3b)", "B-Natural Leading Tone", "Pedaling"] },
      { title: "Unit 4C Minor Showcase", sub: "12-measure dramatic minor concert piece", key: "A Minor", ts: "4/4", bpm: 108, rh: "eighth_flow", lh: "arpeggio_sweep", prog: [0,3,4,0,5,1,4,0,0,3,4,0], skills: ["Minor Mastery", "Harmonic Minor", "4C Capstone"], measures: 12 },
    ],
  },
  {
    code: "4D", levelNumber: 4, sectionLetter: "D",
    bookTitle: "Method Book 4D — Romantic Expression & Cantabile",
    description: "Project a singing right-hand melody above shimmering Romantic left-hand arpeggios.",
    lessons: [
      { title: "Evening Nocturne", sub: "Wide-interval left hand under long lyrical lines", key: "F Major", ts: "4/4", bpm: 78, rh: "dotted_lyrical", lh: "arpeggio_sweep", prog: [0,5,3,4,0,1,4,0], skills: ["Cantabile Touch", "LH Arpeggios", "Voicing"] },
      { title: "Schumann-Style Song", sub: "Warm chordal middle voices and tender melody", key: "G Major", ts: "4/4", bpm: 88, rh: "two_voice_chords", lh: "broken_chord", prog: [0,3,1,4,0,5,4,0], skills: ["Schumann Style", "Inner Voices", "Legato"] },
      { title: "Chopin-Style Cantabile", sub: "Expressive rubato-friendly waltz phrasing", key: "E Minor", ts: "3/4", bpm: 96, rh: "dotted_lyrical", lh: "waltz", prog: [0,3,4,0,5,1,4,0], skills: ["Chopin Waltz Feel", "LH Leap Control", "E Minor"] },
      { title: "Twilight Romance", sub: "Flowing 6/8 barcarolle with gentle dynamic swells", key: "Eb Major", ts: "6/8", bpm: 76, rh: "compound_68", lh: "broken_chord", prog: [0,5,3,4,0,3,4,0], skills: ["Eb Major (3b)", "6/8 Cantabile", "Crescendo"] },
      { title: "Melodic Sketch in D", sub: "Singing thumb melody and delicate accompaniment", key: "D Major", ts: "4/4", bpm: 90, rh: "dotted_lyrical", lh: "alberti", prog: [0,5,3,4,0,1,4,0], skills: ["D Major", "Dynamic Taper", "Phrase Arch"] },
      { title: "Consolation in Bb", sub: "Liszt/Mendelssohn-inspired peaceful song without words", key: "Bb Major", ts: "4/4", bpm: 80, rh: "two_voice_chords", lh: "arpeggio_sweep", prog: [0,3,4,0,5,1,4,0], skills: ["Song Without Words", "Bb Major", "Pedal Glow"] },
      { title: "Unit 4D Romantic Showcase", sub: "12-measure expressive Romantic mini-ballade", key: "E Minor", ts: "3/4", bpm: 98, rh: "dotted_lyrical", lh: "waltz", prog: [0,3,4,0,5,1,4,0,0,3,4,0], skills: ["Romantic Style", "Voicing", "4D Capstone"], measures: 12 },
    ],
  },
  {
    code: "4E", levelNumber: 4, sectionLetter: "E",
    bookTitle: "Method Book 4E — Intermediate Repertoire Showcase",
    description: "Synthesize inversions, minor drama, syncopation, and Romantic touch for Level 4 mastery.",
    lessons: [
      { title: "Burgmüller-Style Etude", sub: "Agile wrist chords and sweeping 16th figures", key: "A Minor", ts: "2/4", bpm: 118, rh: "sixteenth_run", lh: "stride", prog: [0,4,0,4,3,0,4,0], skills: ["16th Velocity", "A Minor", "Crisp Chords"] },
      { title: "Tarantella in A Minor", sub: "Whirling 6/8 Italian folk dance at brisk speed", key: "A Minor", ts: "6/8", bpm: 120, rh: "compound_68", lh: "broken_chord", prog: [0,3,4,0,0,3,4,0], skills: ["Fast 6/8", "Tarantella Drive", "Finger Clarity"] },
      { title: "Jazz Ballad in F", sub: "Warm seventh harmonies and soulful syncopation", key: "F Major", ts: "4/4", bpm: 82, rh: "syncopated_rag", lh: "broken_chord", prog: [0,5,1,4,0,3,4,0], skills: ["Jazz Voicing", "Rubato Feel", "F Major"] },
      { title: "Allegro Brillante in D", sub: "Classical virtuosity with sparkling scales", key: "D Major", ts: "4/4", bpm: 120, rh: "sixteenth_run", lh: "alberti", prog: [0,3,4,0,5,1,4,0], skills: ["Classical Speed", "Alberti Precision", "D Major"] },
      { title: "Autumn Reverie", sub: "Layered melody with rich harmonic motion", key: "G Minor", ts: "4/4", bpm: 86, rh: "two_voice_chords", lh: "arpeggio_sweep", prog: [0,3,4,0,5,3,4,0], skills: ["G Minor (2b)", "F# Leading Tone", "Singing Tone"] },
      { title: "Ragtime Carousel", sub: "Clean stride leaps and sparkling syncopations", key: "G Major", ts: "2/4", bpm: 100, rh: "syncopated_rag", lh: "stride", prog: [0,4,0,4,3,0,4,0], skills: ["Stride Accuracy", "Syncopation", "G Major"] },
      { title: "Level 4 Concert Recital", sub: "12-measure comprehensive Level 4 finale", key: "A Minor", ts: "4/4", bpm: 112, rh: "sixteenth_run", lh: "broken_chord", prog: [0,3,4,0,5,1,4,0,0,3,4,0], skills: ["Level 4 Capstone", "Technique + Artistry", "Fluency"], measures: 12 },
    ],
  },

  // LEVEL 5 (5A..5E)
  {
    code: "5A", levelNumber: 5, sectionLetter: "A",
    bookTitle: "Method Book 5A — Two-Part Counterpoint",
    description: "Develop true hand independence with Bach-style imitative voices and Baroque canons.",
    lessons: [
      { title: "Two-Part Invention in C", sub: "Imitative subject passed between right and left hands", key: "C Major", ts: "4/4", bpm: 96, rh: "counterpoint", lh: "counterpoint", prog: [0,4,5,2,3,0,4,0], skills: ["Counterpoint", "Imitation", "Hand Independence"] },
      { title: "Baroque Canon in G", sub: "Left hand trails right hand by one phrase", key: "G Major", ts: "4/4", bpm: 98, rh: "counterpoint", lh: "counterpoint", prog: [0,3,4,0,5,1,4,0], skills: ["Canon Writing", "Equal Hands", "G Major"] },
      { title: "Contrasting Voices in Dm", sub: "Legato upper voice against detached Baroque bass", key: "D Minor", ts: "4/4", bpm: 94, rh: "counterpoint", lh: "quarter_walk", prog: [0,3,4,0,5,1,4,0], skills: ["Dual Articulation", "D Minor", "Polyphony"] },
      { title: "Fughetta Subject in Am", sub: "Crisp rhythmic subject and tonal answer", key: "A Minor", ts: "4/4", bpm: 102, rh: "counterpoint", lh: "counterpoint", prog: [0,4,0,3,1,4,0,0], skills: ["Fugue Prep", "A Minor", "Clarity"] },
      { title: "Baroque Two-Part Gigue", sub: "Dancing 6/8 counterpoint in both staves", key: "F Major", ts: "6/8", bpm: 108, rh: "compound_68", lh: "counterpoint", prog: [0,3,4,0,5,1,4,0], skills: ["Baroque 6/8", "F Major", "Independent Lines"] },
      { title: "Invention in E Minor", sub: "Interweaving 8th-note motifs in harmonic minor", key: "E Minor", ts: "4/4", bpm: 96, rh: "counterpoint", lh: "counterpoint", prog: [0,3,4,0,5,3,4,0], skills: ["E Minor", "D# Resolution", "Voice Balance"] },
      { title: "Unit 5A Polyphonic Showcase", sub: "12-measure two-part Baroque showcase", key: "C Major", ts: "4/4", bpm: 104, rh: "counterpoint", lh: "counterpoint", prog: [0,4,5,2,3,1,4,0,0,3,4,0], skills: ["Counterpoint Mastery", "Bach Prep", "5A Capstone"], measures: 12 },
    ],
  },
  {
    code: "5B", levelNumber: 5, sectionLetter: "B",
    bookTitle: "Method Book 5B — Expressive Pedaling & Arpeggiated Textures",
    description: "Create shimmering Impressionist and Romantic washes using wide broken-chord sonorities.",
    lessons: [
      { title: "Debussy-Style Mist", sub: "Pentatonic colors floating over open fifths", key: "G Major", ts: "4/4", bpm: 78, rh: "dotted_lyrical", lh: "arpeggio_sweep", prog: [0,5,3,4,0,5,3,0], skills: ["Impressionist Color", "Half-Pedal Feel", "Soft Touch"] },
      { title: "Romantic Pedaling Study", sub: "Synchronized legatissimo chord changes", key: "Eb Major", ts: "3/4", bpm: 82, rh: "two_voice_chords", lh: "broken_chord", prog: [0,5,3,4,0,1,4,0], skills: ["Syncopated Pedal", "Eb Major", "Warmth"] },
      { title: "Harp Arpeggio Etude", sub: "Hand-over-hand shimmering arpeggio waves", key: "C Major", ts: "4/4", bpm: 92, rh: "eighth_flow", lh: "arpeggio_sweep", prog: [0,5,3,4,0,1,4,0], skills: ["Seamless Arpeggio", "Tone Color", "Fluid Wrists"] },
      { title: "Nocturne in Eb", sub: "Expressive Chopin-inspired melody over wide bass", key: "Eb Major", ts: "4/4", bpm: 72, rh: "dotted_lyrical", lh: "broken_chord", prog: [0,3,4,0,5,1,4,0], skills: ["Nocturne Style", "Eb Major", "Dynamic Shaping"] },
      { title: "Water Reflections", sub: "Rippling broken chords in A Major (3 sharps)", key: "A Major", ts: "6/8", bpm: 80, rh: "compound_68", lh: "arpeggio_sweep", prog: [0,5,3,4,0,3,4,0], skills: ["A Major (3#)", "6/8 Flow", "Delicate Touch"] },
      { title: "Cathedral Chimes", sub: "Resonant stacked fifths and bell-like octaves", key: "D Major", ts: "4/4", bpm: 76, rh: "octave_melody", lh: "arpeggio_sweep", prog: [0,5,3,4,0,3,4,0], skills: ["Octave Voicing", "Pedal Resonance", "D Major"] },
      { title: "Unit 5B Impressionist Showcase", sub: "12-measure shimmering concert prelude", key: "Eb Major", ts: "4/4", bpm: 84, rh: "two_voice_chords", lh: "arpeggio_sweep", prog: [0,5,3,4,2,1,4,0,0,3,4,0], skills: ["Pedal Artistry", "Texture", "5B Capstone"], measures: 12 },
    ],
  },
  {
    code: "5C", levelNumber: 5, sectionLetter: "C",
    bookTitle: "Method Book 5C — Ragtime, Stride & Blues Grooves",
    description: "Command classic American stride piano, Joplin-style syncopations, and 12-bar blues.",
    lessons: [
      { title: "Maple Leaf Stride", sub: "Crisp bass-chord stride leaps in Ab/C style", key: "C Major", ts: "2/4", bpm: 96, rh: "syncopated_rag", lh: "stride", prog: [0,4,0,4,3,0,4,0], skills: ["Stride Leaps", "Ragtime Feel", "Thumb Accuracy"] },
      { title: "12-Bar Blues Shuffle", sub: "Authentic 12-bar blues in C with driving LH shuffle", key: "C Major", ts: "4/4", bpm: 108, rh: "syncopated_rag", lh: "blues_shuffle", prog: [0,0,0,0,3,3,0,0,4,3,0,4], skills: ["12-Bar Blues", "Blues Shuffle", "Swing Groove"], measures: 12 },
      { title: "Entertainer Syncopation", sub: "Tied-over ragtime rhythms and cheerful chords", key: "C Major", ts: "2/4", bpm: 92, rh: "syncopated_rag", lh: "stride", prog: [0,3,4,0,5,1,4,0], skills: ["Joplin Syncopation", "2/4 Precision", "Playfulness"] },
      { title: "Boogie-Woogie Bass", sub: "Driving 8-beat bass ostinato under bluesy RH chords", key: "G Major", ts: "4/4", bpm: 116, rh: "two_voice_chords", lh: "blues_shuffle", prog: [0,0,3,0,4,3,0,4], skills: ["Boogie Stamina", "G Major", "Hand Split"] },
      { title: "Jazz Chord Voicings", sub: "Smooth ii7–V7–Imaj7 jazz ballad accompaniment", key: "F Major", ts: "4/4", bpm: 92, rh: "syncopated_rag", lh: "broken_chord", prog: [1,4,0,5,1,4,0,0], skills: ["ii-V-I", "Jazz Extensions", "F Major"] },
      { title: "Harlem Stride Sprint", sub: "Fast stride alternations with sparkling octaves", key: "Bb Major", ts: "2/4", bpm: 104, rh: "octave_melody", lh: "stride", prog: [0,4,0,4,3,0,4,0], skills: ["Bb Stride", "Octave Accuracy", "Brisk 2/4"] },
      { title: "Unit 5C Ragtime & Blues Finale", sub: "12-measure concert ragtime-jazz showcase", key: "C Major", ts: "4/4", bpm: 112, rh: "syncopated_rag", lh: "stride", prog: [0,5,1,4,3,3,0,0,4,3,0,4], skills: ["Rag & Blues Mastery", "Stride", "5C Capstone"], measures: 12 },
    ],
  },
  {
    code: "5D", levelNumber: 5, sectionLetter: "D",
    bookTitle: "Method Book 5D — 16th-Note Velocity & Articulation",
    description: "Build effortless Czerny-style finger speed, clean staccato, and crystal articulation.",
    lessons: [
      { title: "Czerny Velocity Study", sub: "Sparkling 16th-note runs over steady harmonic support", key: "C Major", ts: "4/4", bpm: 104, rh: "sixteenth_run", lh: "alberti", prog: [0,3,4,0,5,1,4,0], skills: ["16th Velocity", "Finger Economy", "Czerny"] },
      { title: "Toccatina in C", sub: "Crisp non-legato drive and rapid dynamic shifts", key: "C Major", ts: "2/4", bpm: 108, rh: "sixteenth_run", lh: "stride", prog: [0,4,0,4,3,0,4,0], skills: ["Toccata Touch", "2/4 Speed", "Articulation"] },
      { title: "Perpetual Motion", sub: "Unbroken stream of agile 16th notes in G Major", key: "G Major", ts: "4/4", bpm: 104, rh: "sixteenth_run", lh: "quarter_walk", prog: [0,3,4,0,5,1,4,0], skills: ["Moto Perpetuo", "G Major", "Stamina"] },
      { title: "Crisp Staccato Etude", sub: "Bouncing wrist staccato across chords and runs", key: "D Major", ts: "2/4", bpm: 112, rh: "sixteenth_run", lh: "stride", prog: [0,4,0,4,3,0,4,0], skills: ["Wrist Staccato", "D Major", "Precision"] },
      { title: "Baroque Semiquaver Study", sub: "Ornamented 16th-note Bach-style sequence", key: "A Minor", ts: "4/4", bpm: 96, rh: "sixteenth_run", lh: "counterpoint", prog: [0,3,4,0,5,1,4,0], skills: ["Baroque 16ths", "A Minor", "Finger Equality"] },
      { title: "Velocity in F Major", sub: "Clean 16th-note runs navigating Bb cleanly", key: "F Major", ts: "4/4", bpm: 108, rh: "sixteenth_run", lh: "alberti", prog: [0,3,4,0,5,1,4,0], skills: ["F Major Runs", "Thumb Smoothness", "Clarity"] },
      { title: "Unit 5D Virtuoso Velocity", sub: "12-measure high-speed articulation capstone", key: "C Major", ts: "4/4", bpm: 116, rh: "sixteenth_run", lh: "alberti", prog: [0,3,4,0,5,1,4,0,0,3,4,0], skills: ["16th Mastery", "Velocity", "5D Capstone"], measures: 12 },
    ],
  },
  {
    code: "5E", levelNumber: 5, sectionLetter: "E",
    bookTitle: "Method Book 5E — Dramatic Phrasing & Level 5 Repertoire",
    description: "Combine Beethoven drama, sweeping arpeggios, and crisp phrasing to graduate Level 5.",
    lessons: [
      { title: "Beethoven-Style Bagatelle", sub: "Sudden forte/piano contrasts and crisp motifs", key: "C Major", ts: "2/4", bpm: 116, rh: "sixteenth_run", lh: "alberti", prog: [0,4,0,4,3,0,4,0], skills: ["Subito Piano", "Beethoven", "Energy"] },
      { title: "Dramatic Prelude in Cm", sub: "Stormy C Minor broken octaves and bold chords", key: "C Minor", ts: "4/4", bpm: 96, rh: "octave_melody", lh: "octave_drive", prog: [0,3,4,0,5,3,4,0], skills: ["C Minor", "Octave Power", "Drama"] },
      { title: "Scherzo in D Major", sub: "Playful syncopated Beethoven scherzo rhythms", key: "D Major", ts: "3/4", bpm: 120, rh: "eighth_flow", lh: "waltz", prog: [0,4,3,0,5,1,4,0], skills: ["Scherzo", "D Major", "3/4 Drive"] },
      { title: "Romantic Waltz in Am", sub: "Sweeping Chopin-style waltz across three octaves", key: "A Minor", ts: "3/4", bpm: 116, rh: "dotted_lyrical", lh: "waltz", prog: [0,3,4,0,5,1,4,0], skills: ["Waltz Phrasing", "A Minor", "LH Leaps"] },
      { title: "Passionate Etude in Em", sub: "Sixteenth-note tempest over bold harmonic bass", key: "E Minor", ts: "4/4", bpm: 108, rh: "sixteenth_run", lh: "arpeggio_sweep", prog: [0,3,4,0,5,3,4,0], skills: ["E Minor", "Expressive Speed", "Balance"] },
      { title: "Heroic March in Eb", sub: "Stately octave theme with rich Romantic harmony", key: "Eb Major", ts: "4/4", bpm: 104, rh: "octave_melody", lh: "blocked_chords", prog: [0,3,4,0,5,1,4,0], skills: ["Eb Major", "Octaves", "Bold Chords"] },
      { title: "Level 5 Concert Study", sub: "12-measure virtuosic Level 5 graduation piece", key: "C Minor", ts: "4/4", bpm: 112, rh: "sixteenth_run", lh: "octave_drive", prog: [0,3,4,0,5,1,4,0,0,3,4,0], skills: ["Level 5 Capstone", "Drama + Speed", "Mastery"], measures: 12 },
    ],
  },

  // LEVEL 6 (6A..6E)
  {
    code: "6A", levelNumber: 6, sectionLetter: "A",
    bookTitle: "Method Book 6A — Bach Polyphony & Baroque Dances",
    description: "Refine polyphonic mastery across Preludes, Gigues, Courantes, and Partita dances.",
    lessons: [
      { title: "Prelude in C Minor Study", sub: "Driving Baroque 16ths in three-flat minor counterpoint", key: "C Minor", ts: "4/4", bpm: 108, rh: "sixteenth_run", lh: "counterpoint", prog: [0,3,4,0,5,1,4,0], skills: ["Bach Prelude", "C Minor", "Baroque Drive"] },
      { title: "Gigue in E Minor", sub: "Lively compound 6/8 contrapuntal dance", key: "E Minor", ts: "6/8", bpm: 118, rh: "compound_68", lh: "counterpoint", prog: [0,3,4,0,5,1,4,0], skills: ["Gigue", "E Minor", "6/8 Counterpoint"] },
      { title: "Courante in D Major", sub: "Crisp running 3/4 Baroque dance passages", key: "D Major", ts: "3/4", bpm: 116, rh: "eighth_flow", lh: "counterpoint", prog: [0,3,4,0,5,1,4,0], skills: ["Courante", "D Major", "Polyphony"] },
      { title: "Two-Part Ricercar", sub: "Learned imitative Baroque counterpoint in B Minor", key: "B Minor", ts: "4/4", bpm: 98, rh: "counterpoint", lh: "counterpoint", prog: [0,3,4,0,5,3,4,0], skills: ["B Minor (2#)", "Imitative Voices", "Clarity"] },
      { title: "Partita Allemande", sub: "Flowing, expressive opening dance in A Minor", key: "A Minor", ts: "4/4", bpm: 92, rh: "sixteenth_run", lh: "counterpoint", prog: [0,3,4,0,5,1,4,0], skills: ["Allemande", "Ornaments", "A Minor"] },
      { title: "Baroque Fantasia in Dm", sub: "Dramatic harmonic sequences and running figures", key: "D Minor", ts: "4/4", bpm: 112, rh: "sixteenth_run", lh: "arpeggio_sweep", prog: [0,5,3,4,1,4,0,0], skills: ["Fantasia", "D Minor", "Voice Projection"] },
      { title: "Unit 6A Baroque Capstone", sub: "12-measure polyphonic concert fughetta", key: "C Minor", ts: "4/4", bpm: 112, rh: "sixteenth_run", lh: "counterpoint", prog: [0,3,4,0,5,1,4,0,0,3,4,0], skills: ["Baroque Mastery", "Polyphony", "6A Capstone"], measures: 12 },
    ],
  },
  {
    code: "6B", levelNumber: 6, sectionLetter: "B",
    bookTitle: "Method Book 6B — Mozart & Beethoven Sonata Studies",
    description: "Command high-velocity Classical sonata allegro themes, sforzandos, and dramatic bass.",
    lessons: [
      { title: "Mozart-Style Allegro K.545 Study", sub: "Crystalline scale runs and effortless Alberti bass", key: "C Major", ts: "4/4", bpm: 126, rh: "sixteenth_run", lh: "alberti", prog: [0,4,0,4,3,1,4,0], skills: ["Mozart Clarity", "Fast Scales", "Alberti"] },
      { title: "Beethoven Pathétique Motif", sub: "Solemn C Minor chords followed by urgent allegro", key: "C Minor", ts: "4/4", bpm: 116, rh: "octave_melody", lh: "octave_drive", prog: [0,3,4,0,5,3,4,0], skills: ["Pathétique Drama", "Octaves", "C Minor"] },
      { title: "Sonata Exposition in G", sub: "Contrasting first and second classical themes", key: "G Major", ts: "4/4", bpm: 122, rh: "sixteenth_run", lh: "alberti", prog: [0,4,0,4,5,1,4,0], skills: ["Sonata Form", "G Major", "Dynamic Contrast"] },
      { title: "Classical Rondo Finale", sub: "Sparkling 2/4 rondo with crisp finger velocity", key: "D Major", ts: "2/4", bpm: 124, rh: "sixteenth_run", lh: "stride", prog: [0,4,0,4,3,0,4,0], skills: ["Rondo Finale", "D Major", "Staccato"] },
      { title: "Appassionata Bass Drive", sub: "Propulsive minor-key accompaniment beneath bold octaves", key: "D Minor", ts: "4/4", bpm: 120, rh: "octave_melody", lh: "alberti", prog: [0,3,4,0,5,3,4,0], skills: ["Beethoven Drive", "D Minor", "Stamina"] },
      { title: "Haydn-Style Variations", sub: "Witty classical phrasing and ornament runs in A Major", key: "A Major", ts: "2/4", bpm: 116, rh: "sixteenth_run", lh: "alberti", prog: [0,4,0,4,3,0,4,0], skills: ["A Major (3#)", "Haydn Wit", "Agility"] },
      { title: "Unit 6B Sonata Capstone", sub: "12-measure Sonata Allegro concert movement", key: "C Major", ts: "4/4", bpm: 126, rh: "sixteenth_run", lh: "alberti", prog: [0,4,0,4,3,1,4,0,0,3,4,0], skills: ["Sonata Mastery", "Classical Technique", "6B Capstone"], measures: 12 },
    ],
  },
  {
    code: "6C", levelNumber: 6, sectionLetter: "C",
    bookTitle: "Method Book 6C — Chopin & Romantic Lyricism",
    description: "Shape long, singing bel-canto melodies above sweeping Romantic bass spans.",
    lessons: [
      { title: "Nocturne in Bbm Study", sub: "Poetic cantabile melody over wide Romantic chords", key: "G Minor", ts: "4/4", bpm: 78, rh: "dotted_lyrical", lh: "arpeggio_sweep", prog: [0,3,4,0,5,1,4,0], skills: ["Bel Canto", "Wide LH", "Pedal Glow"] },
      { title: "Chopin Prelude in Em Study", sub: "Chromatic chord shifts beneath pleading melody", key: "E Minor", ts: "4/4", bpm: 68, rh: "dotted_lyrical", lh: "blocked_chords", prog: [0,3,1,4,0,5,4,0], skills: ["Chromatic Harmony", "E Minor", "Voicing"] },
      { title: "Waltz Brillante in Eb", sub: "Sparkling salon waltz with sweeping leaps", key: "Eb Major", ts: "3/4", bpm: 124, rh: "eighth_flow", lh: "waltz", prog: [0,3,4,0,5,1,4,0], skills: ["Waltz Brillante", "Eb Major", "LH Leaps"] },
      { title: "Mazurka in A Minor", sub: "Polish folk dance accents on beats 2 and 3", key: "A Minor", ts: "3/4", bpm: 112, rh: "dotted_lyrical", lh: "waltz", prog: [0,3,4,0,5,3,4,0], skills: ["Mazurka Rhythm", "A Minor", "Rubato"] },
      { title: "Ballade Narrative in Gm", sub: "Compound 6/8 storytelling from whisper to climax", key: "G Minor", ts: "6/8", bpm: 84, rh: "compound_68", lh: "arpeggio_sweep", prog: [0,5,3,4,0,1,4,0], skills: ["6/8 Narrative", "G Minor", "Dynamic Range"] },
      { title: "Etude in E Major", sub: "Cantabile right hand with rich inner harmonic voices", key: "E Major", ts: "4/4", bpm: 76, rh: "two_voice_chords", lh: "broken_chord", prog: [0,5,3,4,0,1,4,0], skills: ["E Major (4#)", "Inner Voices", "Legato"] },
      { title: "Unit 6C Romantic Capstone", sub: "12-measure Chopin-inspired concert nocturne", key: "G Minor", ts: "4/4", bpm: 86, rh: "dotted_lyrical", lh: "arpeggio_sweep", prog: [0,5,3,4,2,1,4,0,0,3,4,0], skills: ["Romantic Mastery", "Cantabile", "6C Capstone"], measures: 12 },
    ],
  },
  {
    code: "6D", levelNumber: 6, sectionLetter: "D",
    bookTitle: "Method Book 6D — Debussy & Impressionist Colors",
    description: "Blend shimmering Impressionist harmonies, whole-tone washes, and bell-like sonorities.",
    lessons: [
      { title: "Arabesque Flow Study", sub: "Graceful 4-sharp E Major arabesques and flowing bass", key: "E Major", ts: "4/4", bpm: 112, rh: "eighth_flow", lh: "arpeggio_sweep", prog: [0,5,3,4,0,3,4,0], skills: ["E Major (4#)", "Arabesque Flow", "Smooth Crossings"] },
      { title: "Sunken Cathedral Chords", sub: "Resonant parallel chords emerging from deep bass", key: "C Major", ts: "4/4", bpm: 72, rh: "two_voice_chords", lh: "octave_drive", prog: [0,4,5,3,1,4,0,0], skills: ["Parallel Chords", "Bell Resonance", "Voicing"] },
      { title: "Pentatonic Reverie", sub: "Luminous Impressionist textures in Ab Major (4 flats)", key: "Ab Major", ts: "3/4", bpm: 84, rh: "dotted_lyrical", lh: "broken_chord", prog: [0,5,3,4,0,1,4,0], skills: ["Ab Major (4b)", "Pentatonic Touch", "Pedal"] },
      { title: "Clair de Lune Texture", sub: "Moonlit 6/8 harmonies in warm flat-key colors", key: "Ab Major", ts: "6/8", bpm: 70, rh: "compound_68", lh: "arpeggio_sweep", prog: [0,5,3,4,0,3,4,0], skills: ["Impressionism", "6/8 Atmosphere", "Tone Control"] },
      { title: "Modal Prelude in C#m", sub: "Atmospheric four-sharp prelude with rich chord layers", key: "C# Minor", ts: "4/4", bpm: 82, rh: "two_voice_chords", lh: "arpeggio_sweep", prog: [0,3,4,0,5,3,4,0], skills: ["C# Minor (4#)", "Layered Dynamics", "Touch"] },
      { title: "Reflets dans l'Eau", sub: "Liquid cascades and delicate upper-register sparkle", key: "Eb Major", ts: "4/4", bpm: 96, rh: "sixteenth_run", lh: "arpeggio_sweep", prog: [0,5,3,4,0,3,4,0], skills: ["Liquid Runs", "Eb Major", "Pianissimo"] },
      { title: "Unit 6D Impressionist Capstone", sub: "12-measure Impressionist concert tableau", key: "E Major", ts: "4/4", bpm: 108, rh: "eighth_flow", lh: "arpeggio_sweep", prog: [0,5,3,4,2,1,4,0,0,3,4,0], skills: ["Impressionist Mastery", "Tone Palette", "6D Capstone"], measures: 12 },
    ],
  },
  {
    code: "6E", levelNumber: 6, sectionLetter: "E",
    bookTitle: "Method Book 6E — Concert Virtuoso & Sight-Reading Mastery",
    description: "Command concert octaves, rapid modulatory patterns, and full conservatory artistry.",
    lessons: [
      { title: "Octave Bravura Etude", sub: "Powerful wrist octaves across both hands", key: "C Minor", ts: "4/4", bpm: 116, rh: "octave_melody", lh: "octave_drive", prog: [0,3,4,0,5,3,4,0], skills: ["Concert Octaves", "Wrist Flexibility", "Power"] },
      { title: "Modulating Fantasia", sub: "Fast harmonic shifts and chromatic colorings", key: "A Major", ts: "4/4", bpm: 114, rh: "sixteenth_run", lh: "arpeggio_sweep", prog: [0,5,1,4,2,5,4,0], skills: ["Harmonic Reading", "A Major", "Quick Shifts"] },
      { title: "Virtuoso Arpeggio Toccata", sub: "Dazzling 16th-note runs driven by steady bass", key: "D Minor", ts: "4/4", bpm: 124, rh: "sixteenth_run", lh: "octave_drive", prog: [0,3,4,0,5,1,4,0], skills: ["Toccata Speed", "D Minor", "Endurance"] },
      { title: "Concert Waltz in E Major", sub: "Brilliant salon waltz across four sharps", key: "E Major", ts: "3/4", bpm: 128, rh: "eighth_flow", lh: "waltz", prog: [0,3,4,0,5,1,4,0], skills: ["E Major", "Bravura Waltz", "3/4 Poise"] },
      { title: "Grand Polyphonic Etude", sub: "Four-voice texture balanced across both staves", key: "G Minor", ts: "4/4", bpm: 108, rh: "two_voice_chords", lh: "counterpoint", prog: [0,4,5,3,1,4,0,0], skills: ["Polyphonic Control", "G Minor", "Voicing"] },
      { title: "Sight-Reading Samurai Finale", sub: "Complex rhythms, key changes, and wide leaps", key: "Bb Major", ts: "4/4", bpm: 116, rh: "syncopated_rag", lh: "arpeggio_sweep", prog: [0,5,1,4,2,3,4,0], skills: ["Master Sight-Reading", "Bb Major", "Precision"] },
      { title: "Level 6 Capstone Concerto", sub: "16-measure grand finale celebrating full Keynata mastery", key: "C Major", ts: "4/4", bpm: 124, rh: "octave_melody", lh: "arpeggio_sweep", prog: [0,3,4,0,5,1,4,0,2,5,3,4,0,3,4,0], skills: ["Concert Mastery", "Octaves & Runs", "Graduation"], measures: 16 },
    ],
  },
];

function buildMethodCatalog() {
  const units = [];
  const topLessons = [];

  // 1A
  const unit1ALessons = buildMethod1ALessons();
  const unit1AMeta = {
    id: "1",
    fkid: "1",
    code: "1A",
    levelNumber: 1,
    sectionLetter: "A",
    title: "1A",
    bookTitle: "Method Book 1A — Foundations & Middle C",
    description: "Whole, half, quarter, and eighth note rhythms on Middle C with right, left, and alternating hands.",
    category: "method_lesson",
    imageUrl: COVERS[0],
    unlocked: true,
    completed: false,
    lessonCount: unit1ALessons.length,
  };
  units.push({ ...unit1AMeta, unitlessons: unit1ALessons });
  topLessons.push(unit1AMeta);

  // 1B..6E
  METHOD_UNIT_SPECS.forEach((spec, idx) => {
    const fkid = String(idx + 2); // 2..30
    const levelName = difficultyLabel(spec.levelNumber);
    const backingDefault = spec.levelNumber <= 2 ? "classical" : spec.levelNumber === 4 ? "warm_pad" : "classical";

    const unitLessons = spec.lessons.map((l, lIdx) => {
      const lessonId = String(lIdx + 1);
      const slug = slugify(l.title);
      const relFile = `/musicxml/method/${spec.code}/${slug}.musicxml`;
      const xml = composeProgressedPiece({
        title: l.title,
        composer: `Keynata Method ${spec.code}`,
        keySignature: l.key,
        timeSignature: l.ts,
        bpm: l.bpm,
        measureCount: l.measures || 8,
        progression: l.prog,
        rhStyle: l.rh,
        lhStyle: l.lh,
      });
      writeFileEnsuringDir(path.join(PUBLIC_DIR, relFile), xml);

      const backing =
        l.lh === "blues_shuffle" || l.rh === "syncopated_rag" ? "jazz_soft" :
        l.lh === "waltz" || l.lh === "arpeggio_sweep" ? "warm_pad" :
        backingDefault;

      const durSec = Math.round(((l.measures || 8) * 4 * 60) / l.bpm) + 40;
      return {
        id: lessonId,
        fkid,
        unitCode: spec.code,
        lessontitle: l.title,
        subtitle: l.sub,
        link: "/lessons",
        file: relFile,
        source: `Method-${spec.code}`,
        category: "method_lesson",
        level: levelName,
        difficultyRank: spec.levelNumber,
        bpm: l.bpm,
        timeSignature: l.ts,
        keySignature: l.key,
        measures: l.measures || 8,
        focusSkills: l.skills,
        backingStyle: backing,
        videoDurationSec: durSec,
        videoChapters: makeChapters(l.skills, l.key, l.bpm, durSec),
        instructorNotes: `${l.sub}. Keep steady rhythm in ${l.ts} (${l.key}) at ${l.bpm} BPM using Practice Wait Mode before Play assessment.`,
        completed: false,
      };
    });

    const cover = COVERS[(idx + 1) % COVERS.length];
    const meta = {
      id: fkid,
      fkid,
      code: spec.code,
      levelNumber: spec.levelNumber,
      sectionLetter: spec.sectionLetter,
      title: spec.code,
      bookTitle: spec.bookTitle,
      description: spec.description,
      category: "method_lesson",
      imageUrl: cover,
      unlocked: false,
      completed: false,
      lessonCount: unitLessons.length,
    };

    units.push({ ...meta, unitlessons: unitLessons });
    topLessons.push(meta);
  });

  return { units, topLessons };
}

// ---------------------------------------------------------------------------
// 6. Technique Curriculum — 30 Units (1A..6E)
// ---------------------------------------------------------------------------

const TECHNIQUE_UNIT_SPECS = [
  // LEVEL 1
  {
    code: "1A", levelNumber: 1, sectionLetter: "A",
    bookTitle: "Technique 1A — Rhythm Pulse & Finger Awareness",
    description: "Develop steady pulse, high-vs-low ear discrimination, and relaxed five-finger touch.",
    drills: [
      { title: "Rhythm Drill: Whole & Half Pulse", sub: "Steady 4-beat and 2-beat counting", key: "C Major", bpm: 72, gen: (t) => composeRhythmOrEarDrill({ title: t, bpm: 72, kind: "rhythm_whole_half" }), skills: ["Whole & Half Notes", "Internal Pulse", "Rest Counting"] },
      { title: "Rhythm Drill: Quarter & Eighth Mix", sub: "Alternating quarter notes and even eighths", key: "C Major", bpm: 78, gen: (t) => composeRhythmOrEarDrill({ title: t, bpm: 78, kind: "rhythm_mixed" }), skills: ["Subdivision", "Quarter vs Eighth", "Metronome Lock"] },
      { title: "Ear Training: High, Low & Both", sub: "Distinguishing treble, bass, and two-hand sonorities", key: "C Major", bpm: 76, gen: (t) => composeRhythmOrEarDrill({ title: t, bpm: 76, kind: "ear_high_low" }), skills: ["Ear Training", "Register Awareness", "Clef Matching"] },
      { title: "C Pentascale Right Hand", sub: "Even finger weight 1-2-3-4-5 on C4–G4", key: "C Major", bpm: 84, gen: (t) => composePentascale({ title: t, keySignature: "C Major", bpm: 84, handMode: "right" }), skills: ["RH Pentascale", "Finger 4-5 Strength", "Curved Fingers"] },
      { title: "C Pentascale Left Hand", sub: "Even finger weight 5-4-3-2-1 on C3–G3", key: "C Major", bpm: 84, gen: (t) => composePentascale({ title: t, keySignature: "C Major", bpm: 84, handMode: "left" }), skills: ["LH Pentascale", "Pinky Support", "Thumb Release"] },
      { title: "C Pentascale Hands Together", sub: "Parallel coordination across both hands", key: "C Major", bpm: 80, gen: (t) => composePentascale({ title: t, keySignature: "C Major", bpm: 80, handMode: "both" }), skills: ["Parallel Motion", "Two-Hand Sync", "Even Tone"] },
      { title: "Alternating Hand Finger Taps", sub: "Relaxed forearm drops passing between RH & LH", key: "C Major", bpm: 86, gen: (t) => composeProgressedPiece({ title: t, keySignature: "C Major", bpm: 86, progression: [0,4,0,4,0,3,4,0], rhStyle: "quarter_melody", lhStyle: "quarter_walk" }), skills: ["Coordination", "Arm Weight", "Relaxation"] },
    ],
  },
  {
    code: "1B", levelNumber: 1, sectionLetter: "B",
    bookTitle: "Technique 1B — Pentascales & Finger Evenness",
    description: "Build smooth finger transfer in C and G positions with clean dynamic balance.",
    drills: [
      { title: "G Pentascale Right Hand", sub: "Five-finger strength from G4 to D5", key: "G Major", bpm: 88, gen: (t) => composePentascale({ title: t, keySignature: "G Major", bpm: 88, handMode: "right" }), skills: ["G Position RH", "Finger Evenness", "Legato"] },
      { title: "G Pentascale Left Hand", sub: "Five-finger strength from G3 to D4", key: "G Major", bpm: 88, gen: (t) => composePentascale({ title: t, keySignature: "G Major", bpm: 88, handMode: "left" }), skills: ["G Position LH", "Wrist Stability", "Tone"] },
      { title: "G Pentascale Hands Together", sub: "Synchronized G Major five-finger ascent & descent", key: "G Major", bpm: 84, gen: (t) => composePentascale({ title: t, keySignature: "G Major", bpm: 84, handMode: "both" }), skills: ["Two-Hand G", "Parallel Balance", "Focus"] },
      { title: "F Pentascale (Bb Control)", sub: "Shaping hand bridge comfortably over Bb", key: "F Major", bpm: 84, gen: (t) => composePentascale({ title: t, keySignature: "F Major", bpm: 84, handMode: "both" }), skills: ["F Major Pentascale", "Bb Reach", "Finger 4"] },
      { title: "Rhythm Drill: Syncopated Claps", sub: "Dotted quarter and eighth rhythmic independence", key: "C Major", bpm: 84, gen: (t) => composeRhythmOrEarDrill({ title: t, bpm: 84, kind: "rhythm_mixed" }), skills: ["Rhythmic Precision", "Counting", "Dotted Feel"] },
      { title: "Thumb & Pinky Balance", sub: "Preventing heavy thumbs and weak 5th fingers", key: "C Major", bpm: 88, gen: (t) => composePentascale({ title: t, keySignature: "C Major", bpm: 88, handMode: "both" }), skills: ["Thumb Lightness", "5th Finger Arch", "Voicing"] },
    ],
  },
  {
    code: "1C", levelNumber: 1, sectionLetter: "C",
    bookTitle: "Technique 1C — Skips, Staccato & Wrist Bounce",
    description: "Develop bouncy staccato wrist release and accurate 3rd-interval skips.",
    drills: [
      { title: "Staccato C Pentascale", sub: "Crisp fingertip bounce across 5 notes", key: "C Major", bpm: 92, gen: (t) => composePentascale({ title: t, keySignature: "C Major", bpm: 92, staccato: true }), skills: ["Wrist Staccato", "Clean Release", "Agility"] },
      { title: "Staccato G Pentascale", sub: "Light, energetic staccato in G position", key: "G Major", bpm: 92, gen: (t) => composePentascale({ title: t, keySignature: "G Major", bpm: 92, staccato: true }), skills: ["G Major Staccato", "Hand Arch", "Bounce"] },
      { title: "3rd-Interval Skip Drill", sub: "Accurate finger 1-3 and 3-5 skips", key: "C Major", bpm: 90, gen: (t) => composeProgressedPiece({ title: t, keySignature: "C Major", bpm: 90, progression: [0,2,4,0,0,3,4,0], rhStyle: "quarter_melody", lhStyle: "quarter_walk" }), skills: ["Skips of 3rds", "Finger Spacing", "Accuracy"] },
      { title: "D Pentascale Introduction", sub: "Playing F# smoothly with middle finger 3", key: "D Major", bpm: 86, gen: (t) => composePentascale({ title: t, keySignature: "D Major", bpm: 86, handMode: "both" }), skills: ["D Pentascale", "F# Bridge", "Both Hands"] },
      { title: "A Minor Pentascale Touch", sub: "Comparing dark minor 3rd against bright major", key: "A Minor", bpm: 86, gen: (t) => composePentascale({ title: t, keySignature: "A Minor", bpm: 86, handMode: "both" }), skills: ["Minor Pentascale", "Ear Contrast", "Evenness"] },
      { title: "Ear Training: Steps vs Skips", sub: "Melodic interval recognition across both clefs", key: "C Major", bpm: 82, gen: (t) => composeRhythmOrEarDrill({ title: t, bpm: 82, kind: "ear_high_low" }), skills: ["Interval Ear", "Pitch Direction", "Sight Reading"] },
      { title: "G Position Alternating Hands", sub: "Clean handoffs between G4–D5 and G3–D4", key: "G Major", bpm: 90, gen: (t) => composeProgressedPiece({ title: t, keySignature: "G Major", bpm: 90, progression: [0,4,0,4,0,3,4,0], rhStyle: "quarter_melody", lhStyle: "quarter_walk" }), skills: ["G Position", "Hand Trading", "Smoothness"] },
    ],
  },
  {
    code: "1D", levelNumber: 1, sectionLetter: "D",
    bookTitle: "Technique 1D — Left-Hand Fluency & Harmonic 5ths",
    description: "Strengthen left-hand clarity and steady harmonic 5th chord drops.",
    drills: [
      { title: "Left-Hand Strength Builder", sub: "Bass clef agility from C3 to G3", key: "C Major", bpm: 90, gen: (t) => composePentascale({ title: t, keySignature: "C Major", bpm: 90, handMode: "left" }), skills: ["LH Agility", "Bass Reading", "Equal Fingers"] },
      { title: "Harmonic 5th Chord Drops", sub: "Balanced 5-1 finger drops without stiffness", key: "C Major", bpm: 88, gen: (t) => composeCadence({ title: t, keySignature: "C Major", bpm: 88 }), skills: ["5th Span", "Arm Weight", "Simultaneous Strike"] },
      { title: "D Minor Pentascale", sub: "Expressive five-finger minor drill", key: "D Minor", bpm: 86, gen: (t) => composePentascale({ title: t, keySignature: "D Minor", bpm: 86, handMode: "both" }), skills: ["D Minor", "Minor 3rd", "Relaxed Thumb"] },
      { title: "E Minor Pentascale", sub: "Navigating F# cleanly with fingers 2 and 4", key: "E Minor", bpm: 86, gen: (t) => composePentascale({ title: t, keySignature: "E Minor", bpm: 86, handMode: "both" }), skills: ["E Minor", "F# Shape", "Even Tone"] },
      { title: "Cross-Hand Rhythm Coordination", sub: "Holding bass half notes while treble plays quarters", key: "C Major", bpm: 92, gen: (t) => composeProgressedPiece({ title: t, keySignature: "C Major", bpm: 92, progression: [0,3,4,0,0,3,4,0], rhStyle: "quarter_melody", lhStyle: "half_dyads" }), skills: ["Two-Hand Rhythm", "Independence", "Control"] },
      { title: "Bass Clef Cadence Prep", sub: "Root bass motion I–IV–V–I in F Major", key: "F Major", bpm: 88, gen: (t) => composeCadence({ title: t, keySignature: "F Major", bpm: 88 }), skills: ["F Major Cadence", "Bass Leaps", "Root Tone"] },
    ],
  },
  {
    code: "1E", levelNumber: 1, sectionLetter: "E",
    bookTitle: "Technique 1E — Dynamics & Level 1 Technique Mastery",
    description: "Control loud and soft touch independently across both hands to complete Level 1.",
    drills: [
      { title: "A Major Pentascale", sub: "Bright C# middle-finger alignment in A Major", key: "A Major", bpm: 90, gen: (t) => composePentascale({ title: t, keySignature: "A Major", bpm: 90, handMode: "both" }), skills: ["A Pentascale", "C# Position", "Tone"] },
      { title: "Dynamic Swell Pentascale", sub: "Gradual crescendo ascending, diminuendo descending", key: "C Major", bpm: 92, gen: (t) => composePentascale({ title: t, keySignature: "C Major", bpm: 92, handMode: "both" }), skills: ["Crescendo", "Diminuendo", "Arm Weight"] },
      { title: "Two-Hand Balance Drill", sub: "Loud singing right hand over whisper-soft left hand", key: "G Major", bpm: 92, gen: (t) => composeProgressedPiece({ title: t, keySignature: "G Major", bpm: 92, progression: [0,3,4,0,0,3,4,0], rhStyle: "quarter_melody", lhStyle: "half_dyads" }), skills: ["Hand Voicing", "RH Projecting", "Soft LH"] },
      { title: "Quick Finger Repetition", sub: "Changing fingers or rebounding gently on repeated notes", key: "C Major", bpm: 96, gen: (t) => composeRhythmOrEarDrill({ title: t, bpm: 96, kind: "rhythm_mixed" }), skills: ["Repeated Notes", "Wrist Spring", "Agility"] },
      { title: "Level 1 Triad Preview", sub: "Blocking solid C, F, and G root triads", key: "C Major", bpm: 88, gen: (t) => composeCadence({ title: t, keySignature: "C Major", bpm: 88 }), skills: ["Triad Shape", "1-3-5 Fingers", "Clean Attack"] },
      { title: "Level 1 Technique Finale", sub: "Pentascales, skips, and rhythms combined", key: "G Major", bpm: 98, gen: (t) => composeProgressedPiece({ title: t, keySignature: "G Major", bpm: 98, progression: [0,3,4,0,5,1,4,0], rhStyle: "eighth_flow", lhStyle: "quarter_walk" }), skills: ["Level 1 Mastery", "Coordination", "Fluency"] },
    ],
  },

  // LEVEL 2
  {
    code: "2A", levelNumber: 2, sectionLetter: "A",
    bookTitle: "Technique 2A — Major & Minor Pentascales",
    description: "Cycle fluidly through bright Major and expressive Minor five-finger shapes.",
    drills: [
      { title: "C Major & C Minor Pentascales", sub: "Flattening the 3rd cleanly between major and minor", key: "C Minor", bpm: 92, gen: (t) => composePentascale({ title: t, keySignature: "C Minor", bpm: 92, handMode: "both" }), skills: ["Parallel Minor", "Eb Transition", "Ear Contrast"] },
      { title: "G Major & G Minor Pentascales", sub: "Shifting effortlessly from B to Bb in G position", key: "G Minor", bpm: 92, gen: (t) => composePentascale({ title: t, keySignature: "G Minor", bpm: 92, handMode: "both" }), skills: ["G Minor", "Finger 3 Adjustment", "Evenness"] },
      { title: "D Major & D Minor Pentascales", sub: "Switching F# and F-natural on finger 3", key: "D Minor", bpm: 94, gen: (t) => composePentascale({ title: t, keySignature: "D Minor", bpm: 94, handMode: "both" }), skills: ["D Minor", "3rd Finger Precision", "Clarity"] },
      { title: "E Major Pentascale", sub: "Black-key alignment over F# and G#", key: "E Major", bpm: 90, gen: (t) => composePentascale({ title: t, keySignature: "E Major", bpm: 90, handMode: "both" }), skills: ["E Major", "F# & G#", "Forward Hand"] },
      { title: "Harmonic 2nds & 3rds Drill", sub: "Crisp consecutive double-note intervals", key: "C Major", bpm: 90, gen: (t) => composeProgressedPiece({ title: t, keySignature: "C Major", bpm: 90, progression: [0,1,3,4,0,3,4,0], rhStyle: "two_voice_chords", lhStyle: "half_dyads" }), skills: ["Double Notes", "2nds & 3rds", "Release"] },
      { title: "Melodic 4ths & 5ths Jump", sub: "Rapid interval distance accuracy", key: "G Major", bpm: 94, gen: (t) => composeProgressedPiece({ title: t, keySignature: "G Major", bpm: 94, progression: [0,3,4,0,0,3,4,0], rhStyle: "quarter_melody", lhStyle: "quarter_walk" }), skills: ["4ths & 5ths", "Spatial Feel", "G Major"] },
      { title: "F Major & F Minor Pentascales", sub: "Switching cleanly between A-natural and Ab", key: "F Major", bpm: 92, gen: (t) => composePentascale({ title: t, keySignature: "F Major", bpm: 92, handMode: "both" }), skills: ["F Pentascale", "Bb Key Sig", "Finger 3"] },
    ],
  },
  {
    code: "2B", levelNumber: 2, sectionLetter: "B",
    bookTitle: "Technique 2B — Blocked & Broken Triads",
    description: "Shape crisp blocked triads and rolling broken triads with wrist rotation.",
    drills: [
      { title: "C Major Blocked & Broken Triads", sub: "1-3-5 chord blocking followed by rolling arpeggio", key: "C Major", bpm: 92, gen: (t) => composeArpeggio({ title: t, keySignature: "C Major", bpm: 92, octaves: 1, kind: "major" }), skills: ["Blocked Triads", "Broken Triads", "1-3-5 Arch"] },
      { title: "G Major Blocked & Broken Triads", sub: "Building clean G-B-D triads in both hands", key: "G Major", bpm: 92, gen: (t) => composeArpeggio({ title: t, keySignature: "G Major", bpm: 92, octaves: 1, kind: "major" }), skills: ["G Major Triad", "Simultaneous Release", "Rotation"] },
      { title: "F Major Blocked & Broken Triads", sub: "Solid F-A-C chords with balanced voicing", key: "F Major", bpm: 92, gen: (t) => composeArpeggio({ title: t, keySignature: "F Major", bpm: 92, octaves: 1, kind: "major" }), skills: ["F Major Triad", "Broken Chords", "Wrist Roll"] },
      { title: "A Minor Triad Etude", sub: "Expressive A-C-E minor triad control", key: "A Minor", bpm: 94, gen: (t) => composeArpeggio({ title: t, keySignature: "A Minor", bpm: 94, octaves: 1, kind: "minor" }), skills: ["Minor Triad", "A Minor", "Touch"] },
      { title: "D Minor Triad Etude", sub: "Balanced D-F-A triads across both staves", key: "D Minor", bpm: 94, gen: (t) => composeArpeggio({ title: t, keySignature: "D Minor", bpm: 94, octaves: 1, kind: "minor" }), skills: ["D Minor Triad", "Finger Bridge", "Coordination"] },
      { title: "Hands Together Triad Progression", sub: "I–IV–V–I triad shifting smoothly", key: "C Major", bpm: 96, gen: (t) => composeCadence({ title: t, keySignature: "C Major", bpm: 96 }), skills: ["Triad Shifts", "I-IV-V-I", "Chord Tone"] },
      { title: "Bb Major Blocked & Broken Triads", sub: "Shaping Bb-D-F triads with thumb on black key", key: "Bb Major", bpm: 90, gen: (t) => composeArpeggio({ title: t, keySignature: "Bb Major", bpm: 90, octaves: 1, kind: "major" }), skills: ["Bb Triad", "Thumb Black Key", "Balance"] },
    ],
  },
  {
    code: "2C", levelNumber: 2, sectionLetter: "C",
    bookTitle: "Technique 2C — Legato vs Staccato Touch",
    description: "Master drop-roll two-note slurs and crisp contrast between legato and staccato.",
    drills: [
      { title: "Staccato Wrist Bounce", sub: "Light rebounding staccato across C & G", key: "C Major", bpm: 98, gen: (t) => composePentascale({ title: t, keySignature: "C Major", bpm: 98, staccato: true }), skills: ["Wrist Bounce", "Staccato", "Zero Tension"] },
      { title: "Two-Note Slur Drop-Roll", sub: "Weight drop on note 1, upward wrist float on note 2", key: "G Major", bpm: 92, gen: (t) => composeProgressedPiece({ title: t, keySignature: "G Major", bpm: 92, progression: [0,3,4,0,0,3,4,0], rhStyle: "eighth_flow", lhStyle: "waltz", timeSignature: "3/4" }), skills: ["Two-Note Slurs", "Drop-Roll", "Phrasing"] },
      { title: "Contrast Touch Etude", sub: "Legato melody in RH over staccato LH waltz", key: "C Major", bpm: 100, gen: (t) => composeProgressedPiece({ title: t, keySignature: "C Major", bpm: 100, timeSignature: "3/4", progression: [0,3,4,0,5,1,4,0], rhStyle: "dotted_lyrical", lhStyle: "waltz" }), skills: ["Dual Touch", "Legato vs Staccato", "3/4"] },
      { title: "Waltz Chord Lightness", sub: "Keeping beats 2 and 3 feather-light in 3/4", key: "F Major", bpm: 102, gen: (t) => composeProgressedPiece({ title: t, keySignature: "F Major", bpm: 102, timeSignature: "3/4", progression: [0,3,4,0,0,3,4,0], rhStyle: "quarter_melody", lhStyle: "waltz" }), skills: ["Feather Light LH", "Waltz Groove", "F Major"] },
      { title: "Staccato Triad Jumps", sub: "Quick staccato triad hops up the keyboard", key: "D Major", bpm: 96, gen: (t) => composeArpeggio({ title: t, keySignature: "D Major", bpm: 96, octaves: 1, kind: "major" }), skills: ["Triad Hops", "D Major", "Precision"] },
      { title: "Articulation Ninja Sprint", sub: "Rapid switching between smooth runs and crisp chords", key: "G Major", bpm: 104, gen: (t) => composeProgressedPiece({ title: t, keySignature: "G Major", bpm: 104, timeSignature: "2/4", progression: [0,4,0,4,3,0,4,0], rhStyle: "eighth_flow", lhStyle: "stride" }), skills: ["Touch Agility", "2/4 Sprint", "Focus"] },
    ],
  },
  {
    code: "2D", levelNumber: 2, sectionLetter: "D",
    bookTitle: "Technique 2D — Interval Drills & Primary Cadences Prep",
    description: "Strengthen 4th, 5th, and 6th interval accuracy plus smooth I–IV–V7 chord shifts.",
    drills: [
      { title: "Interval Jump Accuracy (C)", sub: "Reading 2nds through 6ths from Middle C", key: "C Major", bpm: 94, gen: (t) => composeProgressedPiece({ title: t, keySignature: "C Major", bpm: 94, progression: [0,3,4,0,5,1,4,0], rhStyle: "two_voice_chords", lhStyle: "quarter_walk" }), skills: ["6ths Reading", "Interval Span", "C Major"] },
      { title: "G Major Cadence Prep", sub: "I–IV–I–V7–I chord progression in G Major", key: "G Major", bpm: 92, gen: (t) => composeCadence({ title: t, keySignature: "G Major", bpm: 92 }), skills: ["G Major Cadence", "V7 Resolution", "LH Bass"] },
      { title: "F Major Cadence Prep", sub: "I–IV–I–V7–I chord progression in F Major", key: "F Major", bpm: 92, gen: (t) => composeCadence({ title: t, keySignature: "F Major", bpm: 92 }), skills: ["F Major Cadence", "Bb Control", "Smooth Shifts"] },
      { title: "Bb Major Pentascale", sub: "Navigating two flats smoothly in both hands", key: "Bb Major", bpm: 90, gen: (t) => composePentascale({ title: t, keySignature: "Bb Major", bpm: 90, handMode: "both" }), skills: ["Bb Major", "Bb & Eb", "Thumb-Pinky"] },
      { title: "Eb Major Pentascale", sub: "Three-flat black-key hand positioning", key: "Eb Major", bpm: 88, gen: (t) => composePentascale({ title: t, keySignature: "Eb Major", bpm: 88, handMode: "both" }), skills: ["Eb Major", "3-Flat Comfort", "Arch"] },
      { title: "Broken 6ths & 5ths Workout", sub: "Rocking wrist rotation on wide intervals", key: "C Major", bpm: 96, gen: (t) => composeProgressedPiece({ title: t, keySignature: "C Major", bpm: 96, progression: [0,3,4,0,0,3,4,0], rhStyle: "eighth_flow", lhStyle: "broken_chord" }), skills: ["Wrist Rotation", "Wide Intervals", "Relaxation"] },
    ],
  },
  {
    code: "2E", levelNumber: 2, sectionLetter: "E",
    bookTitle: "Technique 2E — Thumb-Under Prep & Level 2 Mastery",
    description: "Prepare smooth thumb pivots for full scales while locking in Level 2 chord agility.",
    drills: [
      { title: "3-Finger Thumb Pivot", sub: "Tucking thumb cleanly under finger 3 (C-D-E-F)", key: "C Major", bpm: 92, gen: (t) => composeScale({ title: t, keySignature: "C Major", bpm: 92, octaves: 1, handMode: "right" }), skills: ["Thumb Pivot", "1-2-3-1", "Legato Shift"] },
      { title: "Left-Hand 3-Over-1 Pivot", sub: "Crossing finger 3 smoothly over thumb descending", key: "C Major", bpm: 92, gen: (t) => composeScale({ title: t, keySignature: "C Major", bpm: 92, octaves: 1, handMode: "left" }), skills: ["LH Crossing", "3-Over-1", "Bass Smoothness"] },
      { title: "Primary Cadence Sprint", sub: "Rapid I–IV–I–V7–I across C Major", key: "C Major", bpm: 100, gen: (t) => composeCadence({ title: t, keySignature: "C Major", bpm: 100 }), skills: ["Cadence Speed", "Chord Memory", "Voice Leading"] },
      { title: "Broken Chord Endurance", sub: "Continuous 8th-note broken triads in G", key: "G Major", bpm: 100, gen: (t) => composeProgressedPiece({ title: t, keySignature: "G Major", bpm: 100, progression: [0,5,3,4,0,1,4,0], rhStyle: "eighth_flow", lhStyle: "alberti" }), skills: ["Alberti Prep", "8th Stamina", "G Major"] },
      { title: "E Minor Arpeggio Drill", sub: "1-octave E-G-B broken & blocked triads", key: "E Minor", bpm: 94, gen: (t) => composeArpeggio({ title: t, keySignature: "E Minor", bpm: 94, octaves: 1, kind: "minor" }), skills: ["E Minor", "Arpeggio Sweep", "Finger 2"] },
      { title: "Level 2 Technique Finale", sub: "Scales, triads, and intervals combined", key: "F Major", bpm: 100, gen: (t) => composeScale({ title: t, keySignature: "F Major", bpm: 100, octaves: 1, handMode: "both" }), skills: ["Level 2 Capstone", "1-Octave Scale", "Accuracy"] },
    ],
  },

  // LEVEL 3
  {
    code: "3A", levelNumber: 3, sectionLetter: "A",
    bookTitle: "Technique 3A — One-Octave Major Scales & Thumb Drills",
    description: "Master 1-octave C, G, and F Major scales hands separately and hands together.",
    drills: [
      { title: "C Major Scale (1 Octave RH)", sub: "Crisp 1-2-3-1-2-3-4-5 fingering", key: "C Major", bpm: 96, gen: (t) => composeScale({ title: t, keySignature: "C Major", bpm: 96, octaves: 1, handMode: "right" }), skills: ["C Scale RH", "Thumb Under", "Even 4ths"] },
      { title: "C Major Scale (1 Octave LH)", sub: "Crisp 5-4-3-2-1-3-2-1 fingering", key: "C Major", bpm: 96, gen: (t) => composeScale({ title: t, keySignature: "C Major", bpm: 96, octaves: 1, handMode: "left" }), skills: ["C Scale LH", "3-Over-1", "Bass Tone"] },
      { title: "C Major Scale (Hands Together)", sub: "Synchronized 1-octave C scale + cadence", key: "C Major", bpm: 92, gen: (t) => composeScale({ title: t, keySignature: "C Major", bpm: 92, octaves: 1, handMode: "both" }), skills: ["Hands Together", "Thumb Sync", "Cadence"] },
      { title: "G Major Scale (Hands Together)", sub: "Clean F# on finger 4 RH and finger 2 LH", key: "G Major", bpm: 94, gen: (t) => composeScale({ title: t, keySignature: "G Major", bpm: 94, octaves: 1, handMode: "both" }), skills: ["G Scale HT", "F# Crossing", "Legato"] },
      { title: "F Major Scale (Hands Together)", sub: "Standard 1-2-3-4-1-2-3-4 RH fingering over Bb", key: "F Major", bpm: 92, gen: (t) => composeScale({ title: t, keySignature: "F Major", bpm: 92, octaves: 1, handMode: "both" }), skills: ["F Scale HT", "4th Finger Bb", "Fingering"] },
      { title: "Smooth Scale Connection", sub: "Eighth-note scale flow without accents on thumb crossings", key: "C Major", bpm: 100, gen: (t) => composeScale({ title: t, keySignature: "C Major", bpm: 100, octaves: 1, handMode: "both", fast: true }), skills: ["No-Bump Thumb", "Speed Prep", "Evenness"] },
      { title: "G Major Scale (1 Octave RH & LH Solo)", sub: "Focused F# thumb preparation separately", key: "G Major", bpm: 96, gen: (t) => composeScale({ title: t, keySignature: "G Major", bpm: 96, octaves: 1, handMode: "right" }), skills: ["G Scale RH", "F# Finger 4", "Control"] },
    ],
  },
  {
    code: "3B", levelNumber: 3, sectionLetter: "B",
    bookTitle: "Technique 3B — D, Bb Major Scales & Primary Cadences",
    description: "Add D and Bb Major 1-octave scales with full I–IV–I–V7–I harmonic cadences.",
    drills: [
      { title: "D Major Scale (Hands Together)", sub: "1-octave scale navigating F# and C#", key: "D Major", bpm: 94, gen: (t) => composeScale({ title: t, keySignature: "D Major", bpm: 94, octaves: 1, handMode: "both" }), skills: ["D Major Scale", "F# & C#", "HT Sync"] },
      { title: "Bb Major Scale (Hands Together)", sub: "Black-key thumb pivots in Bb Major", key: "Bb Major", bpm: 90, gen: (t) => composeScale({ title: t, keySignature: "Bb Major", bpm: 90, octaves: 1, handMode: "both" }), skills: ["Bb Major Scale", "Black-Key Pivot", "HT Sync"] },
      { title: "C Major Primary Cadence", sub: "I–IV–I–V7–I chord cadence mastery", key: "C Major", bpm: 96, gen: (t) => composeCadence({ title: t, keySignature: "C Major", bpm: 96 }), skills: ["Primary Cadence", "V7 Resolution", "C Major"] },
      { title: "D Major Primary Cadence", sub: "I–IV–I–V7–I chords in two sharps", key: "D Major", bpm: 94, gen: (t) => composeCadence({ title: t, keySignature: "D Major", bpm: 94 }), skills: ["D Major Chords", "Voice Leading", "A7-D"] },
      { title: "Bb Major Primary Cadence", sub: "I–IV–I–V7–I chords in two flats", key: "Bb Major", bpm: 92, gen: (t) => composeCadence({ title: t, keySignature: "Bb Major", bpm: 92 }), skills: ["Bb Major Chords", "F7-Bb", "Smooth Shift"] },
      { title: "Scale Ninja: C Major Sprint", sub: "Brisk 8th-note Scale Ninja challenge in C!", key: "C Major", bpm: 112, gen: (t) => composeScale({ title: t, keySignature: "C Major", bpm: 112, octaves: 1, handMode: "both", fast: true }), skills: ["Scale Ninja", "Speed 112 BPM", "C Major"] },
      { title: "G Major Primary Cadence", sub: "I–IV–I–V7–I resolution with D7", key: "G Major", bpm: 96, gen: (t) => composeCadence({ title: t, keySignature: "G Major", bpm: 96 }), skills: ["G Major Cadence", "D7-G", "Voice Leading"] },
    ],
  },
  {
    code: "3C", levelNumber: 3, sectionLetter: "C",
    bookTitle: "Technique 3C — Harmonic Minor Scales & Scale Ninja",
    description: "Conquer A, E, and D Harmonic Minor scales with exotic raised 7th intervals.",
    drills: [
      { title: "A Harmonic Minor Scale", sub: "Augmented 2nd stretch F–G#–A smoothly connected", key: "A Minor", bpm: 92, gen: (t) => composeScale({ title: t, keySignature: "A Minor", bpm: 92, octaves: 1, handMode: "both", harmonicMinor: true }), skills: ["A Harmonic Minor", "G# Stretch", "Both Hands"] },
      { title: "E Harmonic Minor Scale", sub: "Navigating F# and raised D# smoothly", key: "E Minor", bpm: 92, gen: (t) => composeScale({ title: t, keySignature: "E Minor", bpm: 92, octaves: 1, handMode: "both", harmonicMinor: true }), skills: ["E Harmonic Minor", "D# Leading Tone", "HT"] },
      { title: "D Harmonic Minor Scale", sub: "Bb to C# interval control in both hands", key: "D Minor", bpm: 92, gen: (t) => composeScale({ title: t, keySignature: "D Minor", bpm: 92, octaves: 1, handMode: "both", harmonicMinor: true }), skills: ["D Harmonic Minor", "Bb-C# Shift", "HT"] },
      { title: "A Minor Harmonic Cadence", sub: "i–iv–i–V7–i with raised G# in dominant E7", key: "A Minor", bpm: 96, gen: (t) => composeCadence({ title: t, keySignature: "A Minor", bpm: 96 }), skills: ["Minor Cadence", "E7-Am", "Leading Tone"] },
      { title: "Scale Ninja: G Major Sprint", sub: "Brisk 8th-note Scale Ninja challenge in G!", key: "G Major", bpm: 112, gen: (t) => composeScale({ title: t, keySignature: "G Major", bpm: 112, octaves: 1, handMode: "both", fast: true }), skills: ["Scale Ninja", "G Major", "Speed"] },
      { title: "Scale Ninja: F Major Sprint", sub: "Brisk 8th-note Scale Ninja challenge in F!", key: "F Major", bpm: 108, gen: (t) => composeScale({ title: t, keySignature: "F Major", bpm: 108, octaves: 1, handMode: "both", fast: true }), skills: ["Scale Ninja", "F Major", "Bb Speed"] },
    ],
  },
  {
    code: "3D", levelNumber: 3, sectionLetter: "D",
    bookTitle: "Technique 3D — Alberti Velocity & A, Eb Major Scales",
    description: "Build effortless Classical Alberti rotation alongside A and Eb Major 1-octave scales.",
    drills: [
      { title: "A Major Scale (Hands Together)", sub: "Three sharps (F#, C#, G#) at smooth tempo", key: "A Major", bpm: 92, gen: (t) => composeScale({ title: t, keySignature: "A Major", bpm: 92, octaves: 1, handMode: "both" }), skills: ["A Major (3#)", "Finger Alignment", "HT"] },
      { title: "Eb Major Scale (Hands Together)", sub: "Three flats (Bb, Eb, Ab) thumb crossings", key: "Eb Major", bpm: 90, gen: (t) => composeScale({ title: t, keySignature: "Eb Major", bpm: 90, octaves: 1, handMode: "both" }), skills: ["Eb Major (3b)", "Thumb on G/C", "HT"] },
      { title: "Alberti Wrist Rotation (C)", sub: "Relaxed forearm rotation on 8th-note Alberti", key: "C Major", bpm: 108, gen: (t) => composeProgressedPiece({ title: t, keySignature: "C Major", bpm: 108, progression: [0,3,4,0,0,3,4,0], rhStyle: "quarter_melody", lhStyle: "alberti" }), skills: ["Alberti Speed", "Forearm Rotation", "LH Control"] },
      { title: "Alberti Wrist Rotation (G)", sub: "Clean classical rotation with F# accidental control", key: "G Major", bpm: 108, gen: (t) => composeProgressedPiece({ title: t, keySignature: "G Major", bpm: 108, progression: [0,3,4,0,0,3,4,0], rhStyle: "quarter_melody", lhStyle: "alberti" }), skills: ["G Major Alberti", "Soft LH", "Evenness"] },
      { title: "D Minor Harmonic Cadence", sub: "i–iv–i–V7–i resolution with C#", key: "D Minor", bpm: 94, gen: (t) => composeCadence({ title: t, keySignature: "D Minor", bpm: 94 }), skills: ["D Minor", "A7-Dm", "Chord Span"] },
      { title: "Scale Ninja: D Major Sprint", sub: "Brisk 8th-note D Major Scale Ninja sprint", key: "D Major", bpm: 112, gen: (t) => composeScale({ title: t, keySignature: "D Major", bpm: 112, octaves: 1, handMode: "both", fast: true }), skills: ["Scale Ninja", "D Major", "112 BPM"] },
    ],
  },
  {
    code: "3E", levelNumber: 3, sectionLetter: "E",
    bookTitle: "Technique 3E — E Major, C Minor & Level 3 Mastery",
    description: "Conquer 4-sharp E Major, 3-flat C Minor, and 1-octave arpeggios for Level 3 graduation.",
    drills: [
      { title: "E Major Scale (Hands Together)", sub: "Four sharps with standard C-scale fingering", key: "E Major", bpm: 92, gen: (t) => composeScale({ title: t, keySignature: "E Major", bpm: 92, octaves: 1, handMode: "both" }), skills: ["E Major (4#)", "Black Key Bridges", "HT"] },
      { title: "C Harmonic Minor Scale", sub: "Three flats with natural B leading tone", key: "C Minor", bpm: 90, gen: (t) => composeScale({ title: t, keySignature: "C Minor", bpm: 90, octaves: 1, handMode: "both", harmonicMinor: true }), skills: ["C Harmonic Minor", "Ab-B Stretch", "HT"] },
      { title: "G Harmonic Minor Scale", sub: "Two flats with raised F# leading tone", key: "G Minor", bpm: 90, gen: (t) => composeScale({ title: t, keySignature: "G Minor", bpm: 90, octaves: 1, handMode: "both", harmonicMinor: true }), skills: ["G Harmonic Minor", "Eb-F# Shift", "HT"] },
      { title: "C Major 1-Octave Arpeggio", sub: "Smooth thumb-under preparation across C-E-G-C", key: "C Major", bpm: 96, gen: (t) => composeArpeggio({ title: t, keySignature: "C Major", bpm: 96, octaves: 1, kind: "major" }), skills: ["1-Oct Arpeggio", "Thumb Tuck", "C Major"] },
      { title: "A Minor 1-Octave Arpeggio", sub: "Clean A-C-E-A arpeggiated sweep", key: "A Minor", bpm: 96, gen: (t) => composeArpeggio({ title: t, keySignature: "A Minor", bpm: 96, octaves: 1, kind: "minor" }), skills: ["Minor Arpeggio", "A Minor", "Wrist Follow"] },
      { title: "Scale Ninja: A Minor Sprint", sub: "Fast 1-octave harmonic minor sprint!", key: "A Minor", bpm: 112, gen: (t) => composeScale({ title: t, keySignature: "A Minor", bpm: 112, octaves: 1, handMode: "both", harmonicMinor: true, fast: true }), skills: ["Scale Ninja", "Harmonic Minor", "Level 3 Finale"] },
    ],
  },

  // LEVEL 4
  {
    code: "4A", levelNumber: 4, sectionLetter: "A",
    bookTitle: "Technique 4A — Triad Inversions & 2-Octave Major Arpeggios",
    description: "Fluidly span two octaves on major arpeggios and cycle all three triad inversions.",
    drills: [
      { title: "Triad Inversions: C–F–G Sequence", sub: "Root, 1st, and 2nd inversions ascending", key: "C Major", bpm: 96, gen: (t) => composeCadence({ title: t, keySignature: "C Major", bpm: 96, extended: true }), skills: ["Triad Inversions", "1st & 2nd Inv", "Fingering 1-2-5"] },
      { title: "C Major 2-Octave Arpeggio", sub: "Fluid 1-2-3-1-2-3-5 across two full octaves", key: "C Major", bpm: 92, gen: (t) => composeArpeggio({ title: t, keySignature: "C Major", bpm: 92, octaves: 2, kind: "major" }), skills: ["2-Octave Arpeggio", "Lateral Wrist", "C Major"] },
      { title: "G Major 2-Octave Arpeggio", sub: "Seamless two-octave G-B-D sweep", key: "G Major", bpm: 92, gen: (t) => composeArpeggio({ title: t, keySignature: "G Major", bpm: 92, octaves: 2, kind: "major" }), skills: ["G Major 2-Oct", "Elbow Lead", "Legato"] },
      { title: "F Major 2-Octave Arpeggio", sub: "Smooth white-key F-A-C two-octave sweep", key: "F Major", bpm: 92, gen: (t) => composeArpeggio({ title: t, keySignature: "F Major", bpm: 92, octaves: 2, kind: "major" }), skills: ["F Major 2-Oct", "Thumb Crossing", "Tone"] },
      { title: "D Major 2-Octave Arpeggio", sub: "Aiming finger 2 cleanly onto F# center", key: "D Major", bpm: 90, gen: (t) => composeArpeggio({ title: t, keySignature: "D Major", bpm: 90, octaves: 2, kind: "major" }), skills: ["Black-Key Center", "D Major", "2-Octave"] },
      { title: "A Major 2-Octave Arpeggio", sub: "Balancing finger 2 on C# across two octaves", key: "A Major", bpm: 90, gen: (t) => composeArpeggio({ title: t, keySignature: "A Major", bpm: 90, octaves: 2, kind: "major" }), skills: ["A Major 2-Oct", "C# Center", "Poise"] },
      { title: "Triad Inversions: G–C–D Sequence", sub: "Smooth G major root, 1st, and 2nd inversions", key: "G Major", bpm: 94, gen: (t) => composeCadence({ title: t, keySignature: "G Major", bpm: 94, extended: true }), skills: ["G Triad Inversions", "Voice Leading", "F#"] },
    ],
  },
  {
    code: "4B", levelNumber: 4, sectionLetter: "B",
    bookTitle: "Technique 4B — Minor Arpeggios & 2-Octave Scales",
    description: "Extend major scales across two full octaves and master minor 2-octave arpeggios.",
    drills: [
      { title: "A Minor 2-Octave Arpeggio", sub: "Clean A-C-E sweep across two octaves", key: "A Minor", bpm: 94, gen: (t) => composeArpeggio({ title: t, keySignature: "A Minor", bpm: 94, octaves: 2, kind: "minor" }), skills: ["Am 2-Octave", "Lateral Glide", "Balance"] },
      { title: "E Minor 2-Octave Arpeggio", sub: "Effortless two-octave E-G-B arpeggio", key: "E Minor", bpm: 94, gen: (t) => composeArpeggio({ title: t, keySignature: "E Minor", bpm: 94, octaves: 2, kind: "minor" }), skills: ["Em 2-Octave", "Smooth Thumb", "Even Tone"] },
      { title: "D Minor 2-Octave Arpeggio", sub: "Even white-key D-F-A arpeggios", key: "D Minor", bpm: 94, gen: (t) => composeArpeggio({ title: t, keySignature: "D Minor", bpm: 94, octaves: 2, kind: "minor" }), skills: ["Dm 2-Octave", "Hand Alignment", "Control"] },
      { title: "C Major 2-Octave Scale", sub: "Two-octave ascending & descending scale + cadence", key: "C Major", bpm: 96, gen: (t) => composeScale({ title: t, keySignature: "C Major", bpm: 96, octaves: 2, handMode: "both" }), skills: ["2-Octave Scale", "4th Finger Cross", "C Major"] },
      { title: "G Major 2-Octave Scale", sub: "Two-octave G scale keeping F# crisp", key: "G Major", bpm: 96, gen: (t) => composeScale({ title: t, keySignature: "G Major", bpm: 96, octaves: 2, handMode: "both" }), skills: ["G Major 2-Oct", "F# 4th Finger", "Velocity"] },
      { title: "F Major 2-Octave Scale", sub: "Two-octave F scale navigating Bb twice cleanly", key: "F Major", bpm: 94, gen: (t) => composeScale({ title: t, keySignature: "F Major", bpm: 94, octaves: 2, handMode: "both" }), skills: ["F Major 2-Oct", "Bb Pivot", "Legato"] },
    ],
  },
  {
    code: "4C", levelNumber: 4, sectionLetter: "C",
    bookTitle: "Technique 4C — Hanon Finger Independence Studies",
    description: "Strengthen weak 4th and 5th fingers with classic Hanon Virtuoso Pianist drills.",
    drills: [
      { title: "Hanon Pattern No. 1 (C Major)", sub: "Classic 1-2-3-4-5 interval stretch ascending/descending", key: "C Major", bpm: 92, gen: (t) => composeHanonPattern({ title: t, keySignature: "C Major", bpm: 92, variant: 1 }), skills: ["Hanon #1", "Finger Independence", "16th Evenness"] },
      { title: "Hanon Pattern No. 2 (3-4-5 Focus)", sub: "Strengthening fingers 3, 4, and 5", key: "C Major", bpm: 92, gen: (t) => composeHanonPattern({ title: t, keySignature: "C Major", bpm: 92, variant: 2 }), skills: ["Hanon #2", "Ring Finger", "Articulation"] },
      { title: "Hanon Pattern No. 3 (Thumb Stretch)", sub: "Elastic 1-5 expansion without tension", key: "G Major", bpm: 90, gen: (t) => composeHanonPattern({ title: t, keySignature: "G Major", bpm: 90, variant: 3 }), skills: ["Hanon #3", "Thumb Stretch", "G Major"] },
      { title: "Hanon Pattern No. 4 (Alternating)", sub: "Clean finger precision across both hands", key: "F Major", bpm: 90, gen: (t) => composeHanonPattern({ title: t, keySignature: "F Major", bpm: 90, variant: 4 }), skills: ["Hanon #4", "F Major", "Equal Touch"] },
      { title: "D Major 2-Octave Scale", sub: "Two-octave scale mastery in two sharps", key: "D Major", bpm: 96, gen: (t) => composeScale({ title: t, keySignature: "D Major", bpm: 96, octaves: 2, handMode: "both" }), skills: ["D Major 2-Oct", "F# & C#", "Flow"] },
      { title: "A Minor 2-Octave Harmonic Scale", sub: "Two-octave minor scale with raised G#", key: "A Minor", bpm: 92, gen: (t) => composeScale({ title: t, keySignature: "A Minor", bpm: 92, octaves: 2, handMode: "both", harmonicMinor: true }), skills: ["Am 2-Octave", "Harmonic Minor", "G# Stretch"] },
      { title: "Hanon Pattern No. 6 (Pinky Pivot)", sub: "Strengthening 5th-finger extension and release", key: "C Major", bpm: 94, gen: (t) => composeHanonPattern({ title: t, keySignature: "C Major", bpm: 94, variant: 3 }), skills: ["Hanon #6", "5th Finger", "Control"] },
    ],
  },
  {
    code: "4D", levelNumber: 4, sectionLetter: "D",
    bookTitle: "Technique 4D — Chromatic Scales & Extended Cadences",
    description: "Master half-step chromatic fingering (1-3-1-3-1-2-3) and rich secondary cadences.",
    drills: [
      { title: "Chromatic Scale (1 Octave RH)", sub: "Smooth half-step chromatic ascent & descent", key: "C Major", bpm: 92, gen: (t) => buildScoreXml({
        title: t, composer: "Keynata Technique", keySignature: "C Major", timeSignature: "4/4", bpm: 92,
        measures: [
          { rh: ["C4","C#4","D4","D#4","E4","F4","F#4","G4"].map((n) => evNote(n, 2)), lh: [] },
          { rh: ["G#4","A4","A#4","B4","C5","B4","Bb4","A4"].map((n) => evNote(n, 2)), lh: [] },
          { rh: ["Ab4","G4","Gb4","F4","E4","Eb4","D4","Db4"].map((n) => evNote(n, 2)), lh: [] },
          { rh: [evNote("C4", 8), evNote(["C4","E4","G4"], 8)], lh: [evNote("C3", 16)] },
          { rh: ["C4","C#4","D4","D#4","E4","F4","F#4","G4"].map((n) => evNote(n, 2)), lh: [] },
          { rh: [evNote(["C4","E4","G4"], 16)], lh: [evNote("C3", 16)] },
        ],
      }), skills: ["Chromatic Scale", "1-3 Fingering", "Half Steps"] },
      { title: "Chromatic Scale (1 Octave LH)", sub: "Left hand chromatic fluidity on C3–C4", key: "C Major", bpm: 92, gen: (t) => buildScoreXml({
        title: t, composer: "Keynata Technique", keySignature: "C Major", timeSignature: "4/4", bpm: 92,
        measures: [
          { rh: [], lh: ["C3","C#3","D3","D#3","E3","F3","F#3","G3"].map((n) => evNote(n, 2)) },
          { rh: [], lh: ["G#3","A3","A#3","B3","C4","B3","Bb3","A3"].map((n) => evNote(n, 2)) },
          { rh: [], lh: ["Ab3","G3","Gb3","F3","E3","Eb3","D3","Db3"].map((n) => evNote(n, 2)) },
          { rh: [evNote(["C4","E4","G4"], 16)], lh: [evNote("C3", 16)] },
        ],
      }), skills: ["LH Chromatic", "Thumb-3 Pivot", "Half Steps"] },
      { title: "Chromatic Contrary Motion", sub: "Mirror-image chromatic motion outward from D", key: "C Major", bpm: 88, gen: (t) => buildScoreXml({
        title: t, composer: "Keynata Technique", keySignature: "C Major", timeSignature: "4/4", bpm: 88,
        measures: [
          { rh: ["D4","D#4","E4","F4","F#4","G4","G#4","A4"].map((n) => evNote(n, 2)), lh: ["D4","C#4","C4","B3","Bb3","A3","Ab3","G3"].map((n) => evNote(n, 2)) },
          { rh: ["A4","Ab4","G4","Gb4","F4","E4","Eb4","D4"].map((n) => evNote(n, 2)), lh: ["G3","G#3","A3","Bb3","B3","C4","C#4","D4"].map((n) => evNote(n, 2)) },
          { rh: ["D4","D#4","E4","F4","F#4","G4","G#4","A4"].map((n) => evNote(n, 2)), lh: ["D4","C#4","C4","B3","Bb3","A3","Ab3","G3"].map((n) => evNote(n, 2)) },
          { rh: [evNote(["D4","F#4","A4"], 16)], lh: [evNote("D3", 16)] },
        ],
      }), skills: ["Contrary Chromatic", "Symmetric Fingers", "Focus"] },
      { title: "Extended Jazz Cadence ii7–V7–I", sub: "Rich 7th-chord voice leading in C Major", key: "C Major", bpm: 92, gen: (t) => composeCadence({ title: t, keySignature: "C Major", bpm: 92, extended: true }), skills: ["ii7-V7-I", "7th Chords", "Voice Leading"] },
      { title: "Bb Major 2-Octave Scale", sub: "Two-octave flat-key scale fluency", key: "Bb Major", bpm: 92, gen: (t) => composeScale({ title: t, keySignature: "Bb Major", bpm: 92, octaves: 2, handMode: "both" }), skills: ["Bb 2-Octave", "Thumb Pivot", "Legato"] },
      { title: "E Minor 2-Octave Harmonic Scale", sub: "Two-octave minor mastery with F# and D#", key: "E Minor", bpm: 92, gen: (t) => composeScale({ title: t, keySignature: "E Minor", bpm: 92, octaves: 2, handMode: "both", harmonicMinor: true }), skills: ["Em 2-Octave", "D# Stretch", "HT"] },
    ],
  },
  {
    code: "4E", levelNumber: 4, sectionLetter: "E",
    bookTitle: "Technique 4E — Scale Ninja Intermediate & Level 4 Finale",
    description: "Push two-octave scale speed and broken-chord agility to Level 4 graduation tempo.",
    drills: [
      { title: "Eb Major 2-Octave Scale", sub: "Navigating three flats across two octaves", key: "Eb Major", bpm: 94, gen: (t) => composeScale({ title: t, keySignature: "Eb Major", bpm: 94, octaves: 2, handMode: "both" }), skills: ["Eb 2-Octave", "3 Flats", "Smooth Shift"] },
      { title: "A Major 2-Octave Scale", sub: "Two-octave speed in three sharps", key: "A Major", bpm: 96, gen: (t) => composeScale({ title: t, keySignature: "A Major", bpm: 96, octaves: 2, handMode: "both" }), skills: ["A Major 2-Oct", "3 Sharps", "Agility"] },
      { title: "Scale Ninja: C Major 2-Oct Sprint", sub: "High-speed 2-octave C Major ninja test", key: "C Major", bpm: 120, gen: (t) => composeScale({ title: t, keySignature: "C Major", bpm: 120, octaves: 2, handMode: "both", fast: true }), skills: ["Scale Ninja", "120 BPM", "2-Octave"] },
      { title: "Scale Ninja: G Major 2-Oct Sprint", sub: "High-speed 2-octave G Major ninja test", key: "G Major", bpm: 118, gen: (t) => composeScale({ title: t, keySignature: "G Major", bpm: 118, octaves: 2, handMode: "both", fast: true }), skills: ["Scale Ninja", "G Major", "Speed"] },
      { title: "D Minor 2-Octave Harmonic Scale", sub: "Two-octave D minor precision", key: "D Minor", bpm: 96, gen: (t) => composeScale({ title: t, keySignature: "D Minor", bpm: 96, octaves: 2, handMode: "both", harmonicMinor: true }), skills: ["Dm 2-Octave", "C# Stretch", "Tone"] },
      { title: "Hanon Pattern No. 5 (Level 4 Finale)", sub: "Full-hand independence velocity drill", key: "C Major", bpm: 100, gen: (t) => composeHanonPattern({ title: t, keySignature: "C Major", bpm: 100, variant: 1 }), skills: ["Hanon", "Level 4 Finale", "Velocity"] },
    ],
  },

  // LEVEL 5
  {
    code: "5A", levelNumber: 5, sectionLetter: "A",
    bookTitle: "Technique 5A — Dominant 7th & Diminished Arpeggios",
    description: "Span four-note Dominant 7th and Diminished 7th chords smoothly across two octaves.",
    drills: [
      { title: "G7 Dominant Arpeggio (2 Octaves)", sub: "G-B-D-F four-note chord sweep", key: "C Major", bpm: 92, gen: (t) => composeArpeggio({ title: t, keySignature: "G Major", bpm: 92, octaves: 2, kind: "dom7" }), skills: ["Dominant 7th", "1-2-3-4-1", "G7 Sweep"] },
      { title: "C7 Dominant Arpeggio (2 Octaves)", sub: "C-E-G-Bb four-note sweep across black key Bb", key: "F Major", bpm: 92, gen: (t) => composeArpeggio({ title: t, keySignature: "C Major", bpm: 92, octaves: 2, kind: "dom7" }), skills: ["C7 Arpeggio", "Bb Pivot", "2-Octave"] },
      { title: "D7 Dominant Arpeggio (2 Octaves)", sub: "D-F#-A-C cleanly crossing thumb onto D", key: "G Major", bpm: 92, gen: (t) => composeArpeggio({ title: t, keySignature: "D Major", bpm: 92, octaves: 2, kind: "dom7" }), skills: ["D7 Arpeggio", "F# Reach", "Smooth Wrist"] },
      { title: "B Diminished 7th Arpeggio", sub: "Symmetric minor-3rd B-D-F-Ab sweep", key: "C Minor", bpm: 90, gen: (t) => composeArpeggio({ title: t, keySignature: "B Minor", bpm: 90, octaves: 2, kind: "dim7" }), skills: ["Diminished 7th", "Minor 3rds", "Span"] },
      { title: "F# Diminished 7th Arpeggio", sub: "Symmetric F#-A-C-Eb diminished chord agility", key: "G Minor", bpm: 90, gen: (t) => composeArpeggio({ title: t, keySignature: "G Minor", bpm: 90, octaves: 2, kind: "dim7" }), skills: ["Dim7 Sweep", "Thumb Crossing", "Symmetry"] },
      { title: "Extended 7th Cadence Cycle", sub: "Connecting V7 and vii°7 resolutions smoothly", key: "G Major", bpm: 96, gen: (t) => composeCadence({ title: t, keySignature: "G Major", bpm: 96, extended: true }), skills: ["7th Resolution", "Voice Leading", "G Major"] },
      { title: "A7 Dominant Arpeggio (2 Octaves)", sub: "A-C#-E-G four-note sweep across two octaves", key: "D Major", bpm: 92, gen: (t) => composeArpeggio({ title: t, keySignature: "A Major", bpm: 92, octaves: 2, kind: "dom7" }), skills: ["A7 Arpeggio", "C# Center", "2-Octave"] },
    ],
  },
  {
    code: "5B", levelNumber: 5, sectionLetter: "B",
    bookTitle: "Technique 5B — Czerny Velocity Studies",
    description: "Build crisp 16th-note fluency in both right and left hands using Czerny-style patterns.",
    drills: [
      { title: "Czerny 16th-Note Right Hand Runs", sub: "Brisk scalar and broken-chord 16ths in RH", key: "C Major", bpm: 104, gen: (t) => composeProgressedPiece({ title: t, keySignature: "C Major", bpm: 104, progression: [0,3,4,0,5,1,4,0], rhStyle: "sixteenth_run", lhStyle: "blocked_chords" }), skills: ["RH Velocity", "Czerny Style", "16th Clarity"] },
      { title: "Czerny Left-Hand Velocity Study", sub: "Propulsive 16th-note Alberti & scale motion in LH", key: "C Major", bpm: 100, gen: (t) => composeHanonPattern({ title: t, keySignature: "C Major", bpm: 100, variant: 2 }), skills: ["LH Speed", "Bass Agility", "Finger 4-5"] },
      { title: "Alternating Finger Rapid Fire", sub: "3-2-1 repeated note articulation", key: "G Major", bpm: 104, gen: (t) => composeProgressedPiece({ title: t, keySignature: "G Major", bpm: 104, progression: [0,4,0,4,3,0,4,0], rhStyle: "sixteenth_run", lhStyle: "stride" }), skills: ["Finger Change", "3-2-1", "Crispness"] },
      { title: "E Major 2-Octave Scale Sprint", sub: "Smooth four-sharp scale velocity", key: "E Major", bpm: 104, gen: (t) => composeScale({ title: t, keySignature: "E Major", bpm: 104, octaves: 2, handMode: "both" }), skills: ["E Major 2-Oct", "4 Sharps", "Velocity"] },
      { title: "Ab Major 2-Octave Scale", sub: "Mastering 4-flat thumb pivots on C and F", key: "Ab Major", bpm: 96, gen: (t) => composeScale({ title: t, keySignature: "Ab Major", bpm: 96, octaves: 2, handMode: "both" }), skills: ["Ab Major (4b)", "3-4-1 Pivot", "2-Octave"] },
      { title: "B Minor 2-Octave Harmonic Scale", sub: "Two-octave minor fluency with A# leading tone", key: "B Minor", bpm: 96, gen: (t) => composeScale({ title: t, keySignature: "B Minor", bpm: 96, octaves: 2, handMode: "both", harmonicMinor: true }), skills: ["Bm 2-Octave", "A# Control", "Legato"] },
    ],
  },
  {
    code: "5C", levelNumber: 5, sectionLetter: "C",
    bookTitle: "Technique 5C — Trills, Mordents & Baroque Ornaments",
    description: "Develop balanced trill oscillation and crisp upper/lower mordent ornaments.",
    drills: [
      { title: "2-3 Finger Trill Prep", sub: "Even 16th-note trills between index and middle fingers", key: "C Major", bpm: 92, gen: (t) => composeHanonPattern({ title: t, keySignature: "C Major", bpm: 92, variant: 4 }), skills: ["2-3 Trill", "Even Oscillation", "Relaxed Wrist"] },
      { title: "3-4 Ring Finger Trill", sub: "Building ring-finger agility without tension", key: "G Major", bpm: 88, gen: (t) => composeHanonPattern({ title: t, keySignature: "G Major", bpm: 88, variant: 2 }), skills: ["3-4 Trill", "Ring Finger", "Independence"] },
      { title: "Upper & Lower Mordent Study", sub: "Snappy three-note Baroque ornament gestures", key: "D Minor", bpm: 96, gen: (t) => composeProgressedPiece({ title: t, keySignature: "D Minor", bpm: 96, progression: [0,3,4,0,0,3,4,0], rhStyle: "sixteenth_run", lhStyle: "counterpoint" }), skills: ["Mordents", "Baroque Touch", "D Minor"] },
      { title: "Classical Turn (Gruppetto)", sub: "Graceful four-note turn resolving into cantabile notes", key: "F Major", bpm: 92, gen: (t) => composeProgressedPiece({ title: t, keySignature: "F Major", bpm: 92, progression: [0,5,3,4,0,1,4,0], rhStyle: "sixteenth_run", lhStyle: "alberti" }), skills: ["Classical Turn", "F Major", "Phrasing"] },
      { title: "C# Minor 2-Octave Harmonic Scale", sub: "Four-sharp minor scale with raised B# leading tone", key: "C# Minor", bpm: 92, gen: (t) => composeScale({ title: t, keySignature: "C# Minor", bpm: 92, octaves: 2, handMode: "both", harmonicMinor: true }), skills: ["C# Minor 2-Oct", "4 Sharps", "Black Keys"] },
      { title: "G Minor 2-Octave Harmonic Scale", sub: "Two-flat minor scale velocity", key: "G Minor", bpm: 96, gen: (t) => composeScale({ title: t, keySignature: "G Minor", bpm: 96, octaves: 2, handMode: "both", harmonicMinor: true }), skills: ["Gm 2-Octave", "F# Leading Tone", "HT"] },
      { title: "Mordent & Trill Resolution in Am", sub: "Rapid ornament release into singing tone", key: "A Minor", bpm: 94, gen: (t) => composeProgressedPiece({ title: t, keySignature: "A Minor", bpm: 94, progression: [0,3,4,0,5,1,4,0], rhStyle: "sixteenth_run", lhStyle: "counterpoint" }), skills: ["Trill Resolution", "A Minor", "Clarity"] },
    ],
  },
  {
    code: "5D", levelNumber: 5, sectionLetter: "D",
    bookTitle: "Technique 5D — 3-Against-2 Polyrhythm & Syncopation",
    description: "Split your rhythmic focus effortlessly between duple and triple subdivisions.",
    drills: [
      { title: "3-Against-2 Polyrhythm Prep", sub: "Three quarters in RH over two dotted quarters in LH (6/8)", key: "C Major", bpm: 84, gen: (t) => composeRhythmOrEarDrill({ title: t, keySignature: "C Major", bpm: 84, kind: "polyrhythm_3_2" }), skills: ["3 vs 2 Polyrhythm", "Hand Independence", "6/8"] },
      { title: "3-Against-2 in G Major", sub: "Cross-rhythm fluency in G Major", key: "G Major", bpm: 88, gen: (t) => composeRhythmOrEarDrill({ title: t, keySignature: "G Major", bpm: 88, kind: "polyrhythm_3_2" }), skills: ["Cross-Rhythm", "G Major", "Steady Beat"] },
      { title: "3-Against-2 in A Minor", sub: "Expressive Romantic cross-rhythm phrasing", key: "A Minor", bpm: 86, gen: (t) => composeRhythmOrEarDrill({ title: t, keySignature: "A Minor", bpm: 86, kind: "polyrhythm_3_2" }), skills: ["Romantic Cross-Rhythm", "A Minor", "Balance"] },
      { title: "Syncopated Cross-Accent Drill", sub: "Shifting accents off the downbeat cleanly", key: "C Major", bpm: 100, gen: (t) => composeProgressedPiece({ title: t, keySignature: "C Major", bpm: 100, progression: [0,5,1,4,0,3,4,0], rhStyle: "syncopated_rag", lhStyle: "quarter_walk" }), skills: ["Syncopation", "Off-Beat Accent", "Groove"] },
      { title: "C Minor 2-Octave Harmonic Scale", sub: "Two-octave three-flat minor precision", key: "C Minor", bpm: 96, gen: (t) => composeScale({ title: t, keySignature: "C Minor", bpm: 96, octaves: 2, handMode: "both", harmonicMinor: true }), skills: ["Cm 2-Octave", "3 Flats", "Clarity"] },
      { title: "Eb Major 2-Octave Arpeggio", sub: "Sweeping three-flat arpeggio fluency", key: "Eb Major", bpm: 94, gen: (t) => composeArpeggio({ title: t, keySignature: "Eb Major", bpm: 94, octaves: 2, kind: "major" }), skills: ["Eb Arpeggio", "Black-Key Thumb", "2-Octave"] },
    ],
  },
  {
    code: "5E", levelNumber: 5, sectionLetter: "E",
    bookTitle: "Technique 5E — Level 5 Speed & Control Certification",
    description: "Prove mastery across 2-octave scales, 7th arpeggios, and Hanon velocity sprints.",
    drills: [
      { title: "Scale Ninja: D Major 2-Oct Sprint", sub: "120 BPM two-octave D Major scale challenge", key: "D Major", bpm: 120, gen: (t) => composeScale({ title: t, keySignature: "D Major", bpm: 120, octaves: 2, handMode: "both", fast: true }), skills: ["Scale Ninja", "D Major", "120 BPM"] },
      { title: "Scale Ninja: Bb Major 2-Oct Sprint", sub: "116 BPM two-octave Bb Major ninja challenge", key: "Bb Major", bpm: 116, gen: (t) => composeScale({ title: t, keySignature: "Bb Major", bpm: 116, octaves: 2, handMode: "both", fast: true }), skills: ["Scale Ninja", "Bb Major", "Speed"] },
      { title: "Scale Ninja: E Minor 2-Oct Sprint", sub: "116 BPM two-octave harmonic minor sprint", key: "E Minor", bpm: 116, gen: (t) => composeScale({ title: t, keySignature: "E Minor", bpm: 116, octaves: 2, handMode: "both", harmonicMinor: true, fast: true }), skills: ["Scale Ninja", "E Harmonic Minor", "Velocity"] },
      { title: "Hanon Velocity Certification", sub: "Continuous 16th-note evenness across C Major", key: "C Major", bpm: 112, gen: (t) => composeHanonPattern({ title: t, keySignature: "C Major", bpm: 112, variant: 1 }), skills: ["Hanon 112 BPM", "Endurance", "Clarity"] },
      { title: "Ab Major 2-Octave Arpeggio", sub: "Four-flat sweeping arpeggio control", key: "Ab Major", bpm: 94, gen: (t) => composeArpeggio({ title: t, keySignature: "Ab Major", bpm: 94, octaves: 2, kind: "major" }), skills: ["Ab Arpeggio", "4 Flats", "Flow"] },
      { title: "Level 5 Technique Finale", sub: "Extended modulatory cadence & velocity test", key: "E Major", bpm: 112, gen: (t) => composeCadence({ title: t, keySignature: "E Major", bpm: 112, extended: true }), skills: ["Level 5 Capstone", "E Major", "Mastery"] },
    ],
  },

  // LEVEL 6
  {
    code: "6A", levelNumber: 6, sectionLetter: "A",
    bookTitle: "Technique 6A — Contrary-Motion 2-Octave Scales",
    description: "Command symmetric contrary-motion scales across two octaves in sharp and flat keys.",
    drills: [
      { title: "C Major Contrary Motion (2 Oct)", sub: "Mirrored thumb crossings across two full octaves", key: "C Major", bpm: 104, gen: (t) => composeScale({ title: t, keySignature: "C Major", bpm: 104, octaves: 2, contrary: true }), skills: ["Contrary 2-Oct", "Symmetric Thumbs", "C Major"] },
      { title: "G Major Contrary Motion (2 Oct)", sub: "Contrary F# alignment across two octaves", key: "G Major", bpm: 102, gen: (t) => composeScale({ title: t, keySignature: "G Major", bpm: 102, octaves: 2, contrary: true }), skills: ["G Contrary", "F# Sync", "2-Octave"] },
      { title: "D Major Contrary Motion (2 Oct)", sub: "Mirrored D Major scale brilliance", key: "D Major", bpm: 102, gen: (t) => composeScale({ title: t, keySignature: "D Major", bpm: 102, octaves: 2, contrary: true }), skills: ["D Contrary", "F# & C#", "Symmetry"] },
      { title: "A Major Contrary Motion (2 Oct)", sub: "Three-sharp contrary scale coordination", key: "A Major", bpm: 100, gen: (t) => composeScale({ title: t, keySignature: "A Major", bpm: 100, octaves: 2, contrary: true }), skills: ["A Contrary", "3 Sharps", "Balance"] },
      { title: "E Major Contrary Motion (2 Oct)", sub: "Four-sharp mirror scale mastery", key: "E Major", bpm: 100, gen: (t) => composeScale({ title: t, keySignature: "E Major", bpm: 100, octaves: 2, contrary: true }), skills: ["E Contrary", "4 Sharps", "Hand Arch"] },
      { title: "A Harmonic Minor Contrary (2 Oct)", sub: "Expressive contrary minor scale with G#", key: "A Minor", bpm: 98, gen: (t) => composeScale({ title: t, keySignature: "A Minor", bpm: 98, octaves: 2, contrary: true, harmonicMinor: true }), skills: ["Am Contrary", "Harmonic Minor", "Coordination"] },
      { title: "F Major Contrary Motion (2 Oct)", sub: "Mirrored Bb thumb pivots across two octaves", key: "F Major", bpm: 100, gen: (t) => composeScale({ title: t, keySignature: "F Major", bpm: 100, octaves: 2, contrary: true }), skills: ["F Contrary", "Bb Sync", "Symmetry"] },
    ],
  },
  {
    code: "6B", levelNumber: 6, sectionLetter: "B",
    bookTitle: "Technique 6B — Parallel 3rds & 6ths Double-Note Studies",
    description: "Achieve smooth legato finger substitution on double 3rds and flowing parallel 6ths.",
    drills: [
      { title: "Double 3rds Legato (C Major)", sub: "Connecting consecutive harmonic 3rds smoothly", key: "C Major", bpm: 92, gen: (t) => composeProgressedPiece({ title: t, keySignature: "C Major", bpm: 92, progression: [0,1,3,4,0,3,4,0], rhStyle: "two_voice_chords", lhStyle: "counterpoint" }), skills: ["Double 3rds", "Finger Substitution", "Legato"] },
      { title: "Parallel 6ths Wrist Flow", sub: "Gliding consecutive 6ths across treble and bass", key: "G Major", bpm: 94, gen: (t) => composeProgressedPiece({ title: t, keySignature: "G Major", bpm: 94, progression: [0,3,4,0,5,1,4,0], rhStyle: "two_voice_chords", lhStyle: "broken_chord" }), skills: ["Parallel 6ths", "1-5 / 2-5 Glide", "G Major"] },
      { title: "Double-Note Triad Etude", sub: "Chopin-style harmonic 3rds & 6ths voicing", key: "F Major", bpm: 90, gen: (t) => composeProgressedPiece({ title: t, keySignature: "F Major", bpm: 90, progression: [0,5,3,4,0,1,4,0], rhStyle: "two_voice_chords", lhStyle: "arpeggio_sweep" }), skills: ["Top-Line Voicing", "Double Notes", "F Major"] },
      { title: "Double 3rds in D Minor", sub: "Minor double-3rd phrasing and finger crossing", key: "D Minor", bpm: 90, gen: (t) => composeProgressedPiece({ title: t, keySignature: "D Minor", bpm: 90, progression: [0,3,4,0,5,3,4,0], rhStyle: "two_voice_chords", lhStyle: "waltz", timeSignature: "3/4" }), skills: ["Minor 3rds", "D Minor", "3/4 Control"] },
      { title: "Chromatic Double 3rds Prep", sub: "Half-step shifting across black & white 3rds", key: "C Major", bpm: 84, gen: (t) => composeProgressedPiece({ title: t, keySignature: "C Major", bpm: 84, progression: [0,1,4,0,5,1,4,0], rhStyle: "two_voice_chords", lhStyle: "quarter_walk" }), skills: ["Chromatic 3rds", "Thumb Slide", "Precision"] },
      { title: "Double-Note Cadence Study", sub: "Rich four-part choral balance", key: "Eb Major", bpm: 92, gen: (t) => composeCadence({ title: t, keySignature: "Eb Major", bpm: 92, extended: true }), skills: ["4-Voice Chords", "Eb Major", "Voicing"] },
    ],
  },
  {
    code: "6C", levelNumber: 6, sectionLetter: "C",
    bookTitle: "Technique 6C — Octave Staccato & Span Studies",
    description: "Build fast, tension-free wrist octaves, repeated octaves, and broken octave spans.",
    drills: [
      { title: "Repeated Octave Wrist Bounce", sub: "Relaxed forearm release on repeated octave pulses", key: "C Major", bpm: 100, gen: (t) => composeProgressedPiece({ title: t, keySignature: "C Major", bpm: 100, progression: [0,3,4,0,0,3,4,0], rhStyle: "octave_melody", lhStyle: "octave_drive" }), skills: ["Octave Bounce", "Relaxed Thumb", "Wrist Spring"] },
      { title: "Octave Scale Sprint (G Major)", sub: "Stepping octave scales cleanly in both hands", key: "G Major", bpm: 104, gen: (t) => composeProgressedPiece({ title: t, keySignature: "G Major", bpm: 104, progression: [0,1,3,4,0,3,4,0], rhStyle: "octave_melody", lhStyle: "octave_drive" }), skills: ["Octave Scales", "1-4 Black Keys", "G Major"] },
      { title: "Broken Octave Span", sub: "Rapid Liszt-style alternating thumb/pinky octaves", key: "A Minor", bpm: 108, gen: (t) => composeProgressedPiece({ title: t, keySignature: "A Minor", bpm: 108, progression: [0,3,4,0,5,1,4,0], rhStyle: "octave_melody", lhStyle: "arpeggio_sweep" }), skills: ["Broken Octaves", "Forearm Rotation", "A Minor"] },
      { title: "Staccato Octave Fanfare", sub: "Dramatic crisp octaves in D Minor", key: "D Minor", bpm: 108, gen: (t) => composeProgressedPiece({ title: t, keySignature: "D Minor", bpm: 108, progression: [0,3,4,0,5,3,4,0], rhStyle: "octave_melody", lhStyle: "octave_drive" }), skills: ["Octave Power", "D Minor", "Precision"] },
      { title: "Octave Arpeggio Drive", sub: "Chord-tone octaves sweeping across C Minor", key: "C Minor", bpm: 104, gen: (t) => composeProgressedPiece({ title: t, keySignature: "C Minor", bpm: 104, progression: [0,3,4,0,5,3,4,0], rhStyle: "octave_melody", lhStyle: "octave_drive" }), skills: ["Octave Arpeggios", "C Minor", "3 Flats"] },
      { title: "Virtuoso Octave Etude", sub: "Concert endurance across 12 measures of octaves", key: "E Minor", bpm: 112, gen: (t) => composeProgressedPiece({ title: t, keySignature: "E Minor", bpm: 112, measureCount: 12, progression: [0,3,4,0,5,1,4,0,0,3,4,0], rhStyle: "octave_melody", lhStyle: "octave_drive" }), skills: ["Octave Endurance", "E Minor", "6C Capstone"] },
    ],
  },
  {
    code: "6D", levelNumber: 6, sectionLetter: "D",
    bookTitle: "Technique 6D — Advanced Sight-Reading & Modulating Cadences",
    description: "Sharpen Sight-Reading Samurai reflexes across dense textures and rapid key shifts.",
    drills: [
      { title: "Sight-Reading Samurai: Baroque 16ths", sub: "Two-part contrapuntal sight-reading at sight", key: "D Minor", bpm: 100, gen: (t) => composeProgressedPiece({ title: t, keySignature: "D Minor", bpm: 100, progression: [0,3,4,0,5,1,4,0], rhStyle: "sixteenth_run", lhStyle: "counterpoint" }), skills: ["Sight-Reading", "Baroque", "D Minor"] },
      { title: "Sight-Reading Samurai: Classical Alberti", sub: "Fast classical score reading in D Major", key: "D Major", bpm: 112, gen: (t) => composeProgressedPiece({ title: t, keySignature: "D Major", bpm: 112, progression: [0,4,0,4,5,1,4,0], rhStyle: "sixteenth_run", lhStyle: "alberti" }), skills: ["Sight-Reading", "D Major", "Alberti"] },
      { title: "Sight-Reading Samurai: Jazz Syncopation", sub: "Complex off-beat chords and walking bass", key: "Bb Major", bpm: 104, gen: (t) => composeProgressedPiece({ title: t, keySignature: "Bb Major", bpm: 104, progression: [0,5,1,4,2,5,1,0], rhStyle: "syncopated_rag", lhStyle: "quarter_walk" }), skills: ["Sight-Reading", "Bb Major", "Syncopation"] },
      { title: "Extended Cadence in E Major", sub: "Four-sharp ii7–V7–I–vi–IV–V7–I fluency", key: "E Major", bpm: 96, gen: (t) => composeCadence({ title: t, keySignature: "E Major", bpm: 96, extended: true }), skills: ["E Major Cadence", "4 Sharps", "Harmony"] },
      { title: "Extended Cadence in Ab Major", sub: "Four-flat lush harmonic cadence mastery", key: "Ab Major", bpm: 92, gen: (t) => composeCadence({ title: t, keySignature: "Ab Major", bpm: 92, extended: true }), skills: ["Ab Major Cadence", "4 Flats", "Voicing"] },
      { title: "Modulating Chord Progression", sub: "Smooth chromatic bass connections", key: "C Minor", bpm: 96, gen: (t) => composeCadence({ title: t, keySignature: "C Minor", bpm: 96, extended: true }), skills: ["Modulation", "C Minor", "Ear & Eye"] },
      { title: "Sight-Reading Samurai: Impressionist Wash", sub: "Reading extended 4-sharp harmonies at sight", key: "E Major", bpm: 88, gen: (t) => composeProgressedPiece({ title: t, keySignature: "E Major", bpm: 88, progression: [0,5,3,4,0,1,4,0], rhStyle: "two_voice_chords", lhStyle: "arpeggio_sweep" }), skills: ["Sight-Reading", "E Major", "Pedal Texture"] },
    ],
  },
  {
    code: "6E", levelNumber: 6, sectionLetter: "E",
    bookTitle: "Technique 6E — Grand Virtuoso Certification",
    description: "Complete your Keynata Technique journey with Scale Ninja & Hanon Master tests.",
    drills: [
      { title: "Scale Ninja Master: E Major 2-Oct", sub: "126 BPM concert-speed four-sharp scale", key: "E Major", bpm: 126, gen: (t) => composeScale({ title: t, keySignature: "E Major", bpm: 126, octaves: 2, handMode: "both", fast: true }), skills: ["Scale Ninja Master", "E Major", "126 BPM"] },
      { title: "Scale Ninja Master: Ab Major 2-Oct", sub: "120 BPM four-flat scale agility", key: "Ab Major", bpm: 120, gen: (t) => composeScale({ title: t, keySignature: "Ab Major", bpm: 120, octaves: 2, handMode: "both", fast: true }), skills: ["Scale Ninja Master", "Ab Major", "Speed"] },
      { title: "Scale Ninja Master: C# Minor 2-Oct", sub: "120 BPM harmonic minor precision", key: "C# Minor", bpm: 120, gen: (t) => composeScale({ title: t, keySignature: "C# Minor", bpm: 120, octaves: 2, handMode: "both", harmonicMinor: true, fast: true }), skills: ["Scale Ninja Master", "C# Minor", "Clarity"] },
      { title: "Master Arpeggio: E Major 2-Oct", sub: "Effortless four-sharp 2-octave sweep", key: "E Major", bpm: 112, gen: (t) => composeArpeggio({ title: t, keySignature: "E Major", bpm: 112, octaves: 2, kind: "major" }), skills: ["E Major Arpeggio", "2-Octave", "Fluency"] },
      { title: "Hanon Grand Virtuoso Sprint", sub: "120 BPM 16th-note finger independence exam", key: "C Major", bpm: 120, gen: (t) => composeHanonPattern({ title: t, keySignature: "C Major", bpm: 120, variant: 1, measuresCount: 10 }), skills: ["Hanon Master", "120 BPM", "Endurance"] },
      { title: "Keynata Technique Capstone Study", sub: "12-measure synthesis of scales, octaves & arpeggios", key: "C Major", bpm: 120, gen: (t) => composeProgressedPiece({ title: t, keySignature: "C Major", bpm: 120, measureCount: 12, progression: [0,3,4,0,5,1,4,0,2,5,4,0], rhStyle: "sixteenth_run", lhStyle: "arpeggio_sweep" }), skills: ["Technique Graduation", "Level 6 Mastery", "Gold Standard"] },
    ],
  },
];

function buildTechniqueCatalog() {
  const units = [];
  TECHNIQUE_UNIT_SPECS.forEach((spec, idx) => {
    const fkid = String(idx + 1);
    const levelName = difficultyLabel(spec.levelNumber);
    const cover = COVERS[idx % COVERS.length];

    const unitLessons = spec.drills.map((d, dIdx) => {
      const lessonId = String(dIdx + 1);
      const slug = slugify(d.title);
      const relFile = `/musicxml/technique/${spec.code}/${slug}.musicxml`;
      const xml = d.gen(d.title);
      writeFileEnsuringDir(path.join(PUBLIC_DIR, relFile), xml);

      const measureCount = (xml.match(/<measure\s+number=/g) || []).length;
      const tsMatch = /<beats>(\d+)<\/beats>\s*<beat-type>(\d+)<\/beat-type>/.exec(xml);
      const timeSignature = tsMatch ? `${tsMatch[1]}/${tsMatch[2]}` : "4/4";
      const durSec = Math.round((measureCount * 4 * 60) / d.bpm) + 35;

      return {
        id: lessonId,
        fkid,
        unitCode: spec.code,
        lessontitle: d.title,
        subtitle: d.sub,
        link: "/lessons",
        file: relFile,
        source: `Technique-${spec.code}`,
        category: "technique_lesson",
        level: levelName,
        difficultyRank: spec.levelNumber,
        bpm: d.bpm,
        timeSignature,
        keySignature: d.key,
        measures: measureCount,
        focusSkills: d.skills,
        backingStyle: d.skills.some((s) => /Rhythm|Metronome|Polyrhythm/i.test(s)) ? "metronome_only" : "classical",
        videoDurationSec: durSec,
        videoChapters: makeChapters(d.skills, d.key, d.bpm, durSec),
        instructorNotes: `${d.sub}. Practice slowly in Wait Mode first, keeping wrists loose and fingers curved before speeding up to ${d.bpm} BPM.`,
        completed: false,
      };
    });

    units.push({
      id: fkid,
      fkid,
      code: spec.code,
      levelNumber: spec.levelNumber,
      sectionLetter: spec.sectionLetter,
      title: spec.code,
      bookTitle: spec.bookTitle,
      description: spec.description,
      category: "technique_lesson",
      imageUrl: cover,
      unlocked: idx === 0,
      completed: false,
      lessonCount: unitLessons.length,
      unitlessons: unitLessons,
    });
  });

  return units;
}

// ---------------------------------------------------------------------------
// 7. Public Domain Music Library Catalog (8 Collections + 43 Pieces)
// ---------------------------------------------------------------------------

function uuidFor(prefix, n) {
  return `${prefix}-0000-4000-8000-${String(n).padStart(12, "0")}`;
}

function buildLibraryCollections() {
  return [
    {
      id: uuidFor("11111111", 1),
      slug: "classical-masters",
      title: "Classical Masters",
      subtitle: "Iconic sonatas, minuets, preludes, and symphonic piano reductions",
      description: "Master timeless public-domain masterworks by Bach, Mozart, Beethoven, Pachelbel, and Clementi.",
      category: "classical",
      access_tier: "free",
      level_min: 3,
      level_max: 18,
      cover_image: "/songs/s1.jpg",
      is_featured: true,
      sort_order: 1,
    },
    {
      id: uuidFor("11111111", 2),
      slug: "beginner-essentials",
      title: "Beginner Essentials",
      subtitle: "Accessible classics & beloved folk melodies for Levels 1–5",
      description: "Play recognizable masterpieces from your very first weeks—Ode to Joy, Twinkle Variations, Brahms' Lullaby, and Easy Canon in D.",
      category: "classical",
      access_tier: "free",
      level_min: 1,
      level_max: 6,
      cover_image: "/songs/s2.jpg",
      is_featured: true,
      sort_order: 2,
    },
    {
      id: uuidFor("11111111", 3),
      slug: "scale-ninja",
      title: "Scale Ninja",
      subtitle: "High-speed scalar velocity & arpeggio challenges",
      description: "Channel your inner Scale Ninja with timed scale sprints, rapid Mozart/Clementi passages, and Baroque sequences.",
      category: "technique_ninja",
      access_tier: "free",
      level_min: 3,
      level_max: 15,
      cover_image: "/songs/s3.jpg",
      is_featured: true,
      sort_order: 3,
    },
    {
      id: uuidFor("11111111", 4),
      slug: "sight-reading-samurai",
      title: "Sight-Reading Samurai",
      subtitle: "Progressive sight-reading etudes graded by Piano Marvel level",
      description: "Build instant staff reflexes with freshly composed Sight-Reading Samurai drills from Level 1 to advanced counterpoint.",
      category: "sight_reading",
      access_tier: "paid",
      level_min: 1,
      level_max: 16,
      cover_image: "/songs/s4.jpg",
      is_featured: true,
      sort_order: 4,
    },
    {
      id: uuidFor("11111111", 5),
      slug: "czerny-hanon-etudes",
      title: "Czerny & Hanon Etudes",
      subtitle: "Classic conservatory velocity, agility & finger-strength studies",
      description: "Essential daily technique repertoire by Czerny, Hanon, and Burgmüller to unlock crisp 16th-note control.",
      category: "challenge",
      access_tier: "paid",
      level_min: 4,
      level_max: 16,
      cover_image: "/songs/s5.jpg",
      is_featured: false,
      sort_order: 5,
    },
    {
      id: uuidFor("11111111", 6),
      slug: "romantic-nocturnes",
      title: "Romantic Nocturnes & Preludes",
      subtitle: "Expressive Chopin, Schubert, Debussy & Satie repertoire",
      description: "Explore lush cantabile melodies, Impressionist colors, and sweeping Romantic harmonies.",
      category: "classical",
      access_tier: "paid",
      level_min: 6,
      level_max: 18,
      cover_image: "/songs/s1.jpg",
      is_featured: true,
      sort_order: 6,
    },
    {
      id: uuidFor("11111111", 7),
      slug: "ragtime-jazz-roots",
      title: "Ragtime & Jazz Roots",
      subtitle: "Scott Joplin stride classics & syncopated piano roots",
      description: "Master syncopated right-hand melodies and buoyant left-hand stride leaps with The Entertainer and Maple Leaf Rag.",
      category: "jazz",
      access_tier: "free",
      level_min: 6,
      level_max: 15,
      cover_image: "/songs/s2.jpg",
      is_featured: false,
      sort_order: 7,
    },
    {
      id: uuidFor("11111111", 8),
      slug: "seasonal-folk-challenge",
      title: "Seasonal & Folk Challenge",
      subtitle: "Holiday favorites, world folk tunes & Monthly Challenge picks",
      description: "Play Carol of the Bells, Silent Night, Jingle Bells, Greensleeves, Amazing Grace, and Bella Ciao to earn Monthly Challenge tickets!",
      category: "seasonal",
      access_tier: "free",
      level_min: 1,
      level_max: 11,
      cover_image: "/songs/s3.jpg",
      is_featured: true,
      sort_order: 8,
    },
  ];
}

// Hand-crafted authentic MusicXML generators for the 28 new Public Domain pieces
function buildPublicDomainScores() {
  const specs = [
    // 1. Ode to Joy
    {
      slug: "ode-to-joy-beethoven",
      title: "Ode to Joy (Symphony No. 9 Theme)",
      subtitle: "Choral Finale Theme arranged for Solo Piano",
      composer: "Ludwig van Beethoven",
      arranger: "Keynata Conservatory",
      genre: "classical",
      difficulty_level: 2,
      difficulty_tier: "beginner",
      access_tier: "free",
      public_domain_source: "Public Domain — Ludwig van Beethoven, Op. 125 (1824)",
      tempo_bpm: 108,
      time_signature: "4/4",
      key_signature: "C Major",
      backing_style: "classical",
      cover_image: "/songs/s1.jpg",
      collection_slugs: ["classical-masters", "beginner-essentials"],
      tags: ["beethoven", "beginner", "c-major", "symphony"],
      rating: 4.9,
      is_new: false,
      is_featured: true,
      buildXml: () => buildScoreXml({
        title: "Ode to Joy (Symphony No. 9 Theme)",
        composer: "Ludwig van Beethoven",
        keySignature: "C Major",
        timeSignature: "4/4",
        bpm: 108,
        measures: [
          { rh: [evNote("E4",4), evNote("E4",4), evNote("F4",4), evNote("G4",4)], lh: [evNote(["C3","G3"], 16)] },
          { rh: [evNote("G4",4), evNote("F4",4), evNote("E4",4), evNote("D4",4)], lh: [evNote(["G2","G3"], 16)] },
          { rh: [evNote("C4",4), evNote("C4",4), evNote("D4",4), evNote("E4",4)], lh: [evNote(["C3","G3"], 16)] },
          { rh: [evNote("E4",6), evNote("D4",2), evNote("D4",8)], lh: [evNote(["G2","B3"], 8), evNote(["G2","G3"], 8)] },
          { rh: [evNote("E4",4), evNote("E4",4), evNote("F4",4), evNote("G4",4)], lh: [evNote(["C3","G3"], 16)] },
          { rh: [evNote("G4",4), evNote("F4",4), evNote("E4",4), evNote("D4",4)], lh: [evNote(["G2","B3"], 16)] },
          { rh: [evNote("C4",4), evNote("C4",4), evNote("D4",4), evNote("E4",4)], lh: [evNote(["C3","G3"], 8), evNote(["F3","A3"], 8)] },
          { rh: [evNote("D4",6), evNote("C4",2), evNote("C4",8)], lh: [evNote(["G2","G3"], 8), evNote(["C3","E3"], 8)] },
          { rh: [evNote("D4",4), evNote("D4",4), evNote("E4",4), evNote("C4",4)], lh: [evNote(["G2","B3"], 8), evNote(["C3","G3"], 8)] },
          { rh: [evNote("D4",4), evNote("E4",2), evNote("F4",2), evNote("E4",4), evNote("C4",4)], lh: [evNote(["G2","B3"], 8), evNote(["C3","G3"], 8)] },
          { rh: [evNote("D4",4), evNote("E4",2), evNote("F4",2), evNote("E4",4), evNote("D4",4)], lh: [evNote(["G2","B3"], 8), evNote(["F3","A3"], 8)] },
          { rh: [evNote("C4",4), evNote("D4",4), evNote("G3",8)], lh: [evNote(["C3","G3"], 8), evNote(["G2","D3"], 8)] },
          { rh: [evNote("E4",4), evNote("E4",4), evNote("F4",4), evNote("G4",4)], lh: [evNote(["C3","G3"], 16)] },
          { rh: [evNote("G4",4), evNote("F4",4), evNote("E4",4), evNote("D4",4)], lh: [evNote(["G2","B3"], 16)] },
          { rh: [evNote("C4",4), evNote("C4",4), evNote("D4",4), evNote("E4",4)], lh: [evNote(["C3","E3","G3"], 8), evNote(["F3","A3"], 8)] },
          { rh: [evNote("D4",6), evNote("C4",2), evNote("C4",8)], lh: [evNote(["G2","G3"], 8), evNote(["C3","E3","G3"], 8)] },
        ],
      }),
    },

    // 2. Für Elise
    {
      slug: "fur-elise-beethoven",
      title: "Für Elise, WoO 59 (Main Theme)",
      subtitle: "Bagatelle No. 25 in A Minor",
      composer: "Ludwig van Beethoven",
      arranger: "Urtext Edition",
      genre: "classical",
      difficulty_level: 7,
      difficulty_tier: "intermediate",
      access_tier: "free",
      public_domain_source: "Public Domain — Ludwig van Beethoven, WoO 59 (1810)",
      tempo_bpm: 72,
      time_signature: "3/8",
      key_signature: "A Minor",
      backing_style: "classical",
      cover_image: "/songs/s2.jpg",
      collection_slugs: ["classical-masters", "romantic-nocturnes"],
      tags: ["beethoven", "fur-elise", "a-minor", "bagatelle"],
      rating: 4.9,
      is_new: false,
      is_featured: true,
      buildXml: () => buildScoreXml({
        title: "Für Elise, WoO 59 (Main Theme)",
        composer: "Ludwig van Beethoven",
        keySignature: "A Minor",
        timeSignature: "3/8",
        bpm: 72,
        measures: [
          { rh: [evRest(4), evNote("E5",1), evNote("D#5",1)], lh: [] },
          { rh: [evNote("E5",1), evNote("D#5",1), evNote("E5",1), evNote("B4",1), evNote("D5",1), evNote("C5",1)], lh: [] },
          { rh: [evNote("A4",2), evRest(1), evNote("C4",1), evNote("E4",1), evNote("A4",1)], lh: [evNote("A2",1), evNote("E3",1), evNote("A3",1), evRest(3)] },
          { rh: [evNote("B4",2), evRest(1), evNote("E4",1), evNote("G#4",1), evNote("B4",1)], lh: [evNote("E2",1), evNote("E3",1), evNote("G#3",1), evRest(3)] },
          { rh: [evNote("C5",2), evRest(1), evNote("E4",1), evNote("E5",1), evNote("D#5",1)], lh: [evNote("A2",1), evNote("E3",1), evNote("A3",1), evRest(3)] },
          { rh: [evNote("E5",1), evNote("D#5",1), evNote("E5",1), evNote("B4",1), evNote("D5",1), evNote("C5",1)], lh: [] },
          { rh: [evNote("A4",2), evRest(1), evNote("C4",1), evNote("E4",1), evNote("A4",1)], lh: [evNote("A2",1), evNote("E3",1), evNote("A3",1), evRest(3)] },
          { rh: [evNote("B4",2), evRest(1), evNote("E4",1), evNote("C5",1), evNote("B4",1)], lh: [evNote("E2",1), evNote("E3",1), evNote("G#3",1), evRest(3)] },
          { rh: [evNote("A4",2), evRest(1), evNote("B4",1), evNote("C5",1), evNote("D5",1)], lh: [evNote("A2",1), evNote("E3",1), evNote("A3",1), evRest(3)] },
          { rh: [evNote("E5",3), evNote("G4",1), evNote("F5",1), evNote("E5",1)], lh: [evNote("C3",1), evNote("G3",1), evNote("C4",1), evRest(3)] },
          { rh: [evNote("D5",3), evNote("F4",1), evNote("E5",1), evNote("D5",1)], lh: [evNote("G2",1), evNote("G3",1), evNote("B3",1), evRest(3)] },
          { rh: [evNote("C5",3), evNote("E4",1), evNote("D5",1), evNote("C5",1)], lh: [evNote("A2",1), evNote("E3",1), evNote("A3",1), evRest(3)] },
          { rh: [evNote("B4",2), evRest(1), evNote("E4",1), evNote("E5",1), evNote("D#5",1)], lh: [evNote("E2",1), evNote("E3",1), evNote("E4",1), evRest(3)] },
          { rh: [evNote("E5",1), evNote("D#5",1), evNote("E5",1), evNote("B4",1), evNote("D5",1), evNote("C5",1)], lh: [] },
          { rh: [evNote("A4",2), evRest(1), evNote("C4",1), evNote("E4",1), evNote("A4",1)], lh: [evNote("A2",1), evNote("E3",1), evNote("A3",1), evRest(3)] },
          { rh: [evNote("B4",2), evRest(1), evNote("E4",1), evNote("C5",1), evNote("B4",1)], lh: [evNote("E2",1), evNote("E3",1), evNote("G#3",1), evRest(3)] },
          { rh: [evNote("A4",4), evRest(2)], lh: [evNote(["A2","E3","A3"], 4), evRest(2)] },
        ],
      }),
    },

    // 3. Moonlight Sonata Op. 27 No. 2 Mvt 1
    {
      slug: "moonlight-sonata-mvt1-beethoven",
      title: "Moonlight Sonata, Op. 27 No. 2 (Adagio Sostenuto)",
      subtitle: "Piano Sonata No. 14 in C-Sharp Minor, Mvt. 1",
      composer: "Ludwig van Beethoven",
      arranger: "Urtext Edition",
      genre: "classical",
      difficulty_level: 10,
      difficulty_tier: "intermediate",
      access_tier: "paid",
      public_domain_source: "Public Domain — Ludwig van Beethoven, Op. 27 No. 2 (1801)",
      tempo_bpm: 84,
      time_signature: "12/8",
      key_signature: "C# Minor",
      backing_style: "warm_pad",
      cover_image: "/songs/s3.jpg",
      collection_slugs: ["classical-masters", "romantic-nocturnes"],
      tags: ["beethoven", "moonlight", "adagio", "c-sharp-minor"],
      rating: 4.9,
      is_new: true,
      is_featured: true,
      buildXml: () => {
        const arp = (a, b, c) => [a,b,c,a,b,c,a,b,c,a,b,c].map((n) => evNote(n, 2));
        return buildScoreXml({
          title: "Moonlight Sonata, Op. 27 No. 2 (Adagio Sostenuto)",
          composer: "Ludwig van Beethoven",
          keySignature: "C# Minor",
          timeSignature: "12/8",
          bpm: 84,
          measures: [
            { rh: arp("G#3","C#4","E4"), lh: [evNote(["C#2","C#3"], 12, { tie: "start" }), evNote(["C#2","C#3"], 12, { tie: "stop" })] },
            { rh: arp("G#3","C#4","E4"), lh: [evNote(["B1","B2"], 12, { tie: "start" }), evNote(["B1","B2"], 12, { tie: "stop" })] },
            { rh: arp("A3","C#4","E4"), lh: [evNote(["A1","A2"], 12), evNote(["F#1","F#2"], 12)] },
            { rh: [...arp("G#3","C4","F#4").slice(0,6), ...arp("G#3","C#4","E4").slice(0,6)], lh: [evNote(["G#1","G#2"], 12), evNote(["G#1","G#2"], 12)] },
            { rh: [evNote("G#3",2), evNote("C#4",2), evNote("E4",2), evNote("G#3",2), evNote("C#4",2), evNote("E4",2), evNote("G#3",2), evNote("C#4",2), evNote("E4",2), evNote(["G#3","G#4"], 4), evNote(["C#4","G#4"], 2)], lh: [evNote(["C#2","C#3"], 12, { tie: "start" }), evNote(["C#2","C#3"], 12, { tie: "stop" })] },
            { rh: [evNote(["G#3","G#4"], 12), evNote(["G#3","G#4"], 6), evNote(["G#3","G#4"], 4), evNote(["A3","A4"], 2)], lh: [evNote(["C2","C3"], 12, { tie: "start" }), evNote(["C2","C3"], 12, { tie: "stop" })] },
            { rh: [evNote(["A3","A4"], 12), evNote(["G#3","G#4"], 6), evNote(["F#3","F#4"], 6)], lh: [evNote(["A1","A2"], 12), evNote(["B1","B2"], 12)] },
            { rh: arp("G#3","B3","E4"), lh: [evNote(["E2","E3"], 12, { tie: "start" }), evNote(["E2","E3"], 12, { tie: "stop" })] },
          ],
        });
      },
    },

    // 4. Bach Prelude in C Major BWV 846
    {
      slug: "prelude-in-c-bwv846-bach",
      title: "Prelude No. 1 in C Major, BWV 846",
      subtitle: "From The Well-Tempered Clavier, Book I",
      composer: "Johann Sebastian Bach",
      arranger: "Urtext Edition",
      genre: "baroque",
      difficulty_level: 8,
      difficulty_tier: "intermediate",
      access_tier: "free",
      public_domain_source: "Public Domain — J.S. Bach, BWV 846 (1722)",
      tempo_bpm: 80,
      time_signature: "4/4",
      key_signature: "C Major",
      backing_style: "classical",
      cover_image: "/songs/s4.jpg",
      collection_slugs: ["classical-masters"],
      tags: ["bach", "prelude", "wtc", "arpeggio"],
      rating: 4.9,
      is_new: false,
      is_featured: true,
      buildXml: () => {
        const bar = (b1, b2, r1, r2, r3) => ({
          rh: [evRest(2), evNote(r1,1), evNote(r2,1), evNote(r3,1), evNote(r1,1), evNote(r2,1), evNote(r3,1), evRest(2), evNote(r1,1), evNote(r2,1), evNote(r3,1), evNote(r1,1), evNote(r2,1), evNote(r3,1)],
          lh: [evNote(b1, 8), evNote(b2, 8)],
        });
        // Wait: 16 divs: 2+1+1+1+1+1+1 = 8! Yes! Let's fix rh pattern: rest(2)+1+1+1 + rest? Wait: Bach BWV 846 is C4 (16th) E4 (16th) G4 C5 E5 G4 C5 E5! Let's encode the exact 16-sixteenth note bar with LH holding C4-E4 and RH G4-C5-E5!
        const bachBar = (b1, b2, r1, r2, r3) => ({
          rh: [
            evRest(2), evNote(r1, 1), evNote(r2, 1), evNote(r3, 1), evNote(r1, 1), evNote(r2, 1), evNote(r3, 1),
            evRest(2), evNote(r1, 1), evNote(r2, 1), evNote(r3, 1), evNote(r1, 1), evNote(r2, 1), evNote(r3, 1),
          ],
          lh: [
            evNote(b1, 2), evNote(b2, 6),
            evNote(b1, 2), evNote(b2, 6),
          ],
        });
        return buildScoreXml({
          title: "Prelude No. 1 in C Major, BWV 846",
          composer: "Johann Sebastian Bach",
          keySignature: "C Major",
          timeSignature: "4/4",
          bpm: 80,
          measures: [
            bachBar("C4", "E4", "G4", "C5", "E5"),
            bachBar("C4", "D4", "A4", "D5", "F5"),
            bachBar("B3", "D4", "G4", "D5", "F5"),
            bachBar("C4", "E4", "G4", "C5", "E5"),
            bachBar("C4", "E4", "A4", "E5", "A5"),
            bachBar("C4", "D4", "F#4", "A4", "D5"),
            bachBar("B3", "D4", "G4", "D5", "G5"),
            bachBar("B3", "C4", "E4", "G4", "C5"),
            bachBar("A3", "C4", "E4", "G4", "C5"),
            bachBar("D3", "A3", "D4", "F#4", "C5"),
            bachBar("G3", "B3", "D4", "G4", "B4"),
            { rh: [evNote(["E4","G4","C5","E5"], 16)], lh: [evNote(["C3","G3","C4"], 16)] },
          ],
        });
      },
    },

    // 5. Bach Invention No. 1 in C Major BWV 772
    {
      slug: "invention-no-1-bwv772-bach",
      title: "Invention No. 1 in C Major, BWV 772",
      subtitle: "Two-Part Contrapuntal Exposition",
      composer: "Johann Sebastian Bach",
      arranger: "Urtext Edition",
      genre: "baroque",
      difficulty_level: 11,
      difficulty_tier: "advanced",
      access_tier: "paid",
      public_domain_source: "Public Domain — J.S. Bach, BWV 772 (1723)",
      tempo_bpm: 92,
      time_signature: "4/4",
      key_signature: "C Major",
      backing_style: "classical",
      cover_image: "/songs/s5.jpg",
      collection_slugs: ["classical-masters"],
      tags: ["bach", "invention", "counterpoint", "baroque"],
      rating: 4.8,
      is_new: false,
      is_featured: false,
      buildXml: () => buildScoreXml({
        title: "Invention No. 1 in C Major, BWV 772",
        composer: "Johann Sebastian Bach",
        keySignature: "C Major",
        timeSignature: "4/4",
        bpm: 92,
        measures: [
          {
            rh: [evRest(1), evNote("C4",1), evNote("D4",1), evNote("E4",1), evNote("F4",1), evNote("D4",1), evNote("E4",1), evNote("C4",1), evNote("G4",2), evNote("C5",2), evNote("B4",2), evNote("C5",2)],
            lh: [evRest(8), evRest(1), evNote("C3",1), evNote("D3",1), evNote("E3",1), evNote("F3",1), evNote("D3",1), evNote("E3",1), evNote("C3",1)],
          },
          {
            rh: [evNote("D5",2), evNote("G4",1), evNote("A4",1), evNote("B4",1), evNote("C5",1), evNote("A4",1), evNote("B4",1), evNote("G4",1), evNote("D5",2), evNote("C5",1), evNote("B4",2), evNote("A4",2)],
            lh: [evNote("G3",2), evNote("G2",2), evNote("G3",2), evNote("F3",2), evNote("E3",2), evNote("G3",2), evNote("D3",2), evNote("F#3",2)],
          },
          {
            rh: [evNote("G4",1), evNote("A4",1), evNote("B4",1), evNote("C5",1), evNote("D5",2), evNote("B4",2), evNote("C5",2), evNote("A4",2), evNote("B4",2), evNote("G4",2)],
            lh: [evNote("G3",2), evNote("B2",2), evNote("D3",2), evNote("G3",2), evNote("E3",2), evNote("F#3",2), evNote("G3",2), evNote("B2",2)],
          },
          {
            rh: [evNote("A4",2), evNote("D5",2), evNote("C5",2), evNote("B4",2), evNote("A4",2), evNote("G4",2), evNote("F#4",2), evNote("A4",2)],
            lh: [evNote("C3",2), evNote("B2",2), evNote("A2",2), evNote("G2",2), evNote("D3",2), evNote("D2",2), evNote("D3",4)],
          },
          {
            rh: [evNote("G4",4), evNote("B4",2), evNote("G4",2), evNote("E4",4), evNote("G4",2), evNote("E4",2)],
            lh: [evNote("G2",2), evNote("B2",2), evNote("D3",2), evNote("G3",2), evNote("C3",2), evNote("E3",2), evNote("G3",2), evNote("C4",2)],
          },
          {
            rh: [evNote("F4",2), evNote("D4",2), evNote("B4",2), evNote("G4",2), evNote("C5",8)],
            lh: [evNote("D3",4), evNote("G2",4), evNote(["C3","E3","G3"], 8)],
          },
        ],
      }),
    },

    // 6. Mozart Sonata in C K. 545
    {
      slug: "sonata-in-c-k545-mozart",
      title: "Piano Sonata No. 16 in C Major, K. 545 (Allegro)",
      subtitle: "Sonata Facile — First Movement Exposition",
      composer: "Wolfgang Amadeus Mozart",
      arranger: "Urtext Edition",
      genre: "classical",
      difficulty_level: 10,
      difficulty_tier: "intermediate",
      access_tier: "free",
      public_domain_source: "Public Domain — W.A. Mozart, K. 545 (1788)",
      tempo_bpm: 124,
      time_signature: "4/4",
      key_signature: "C Major",
      backing_style: "classical",
      cover_image: "/songs/s1.jpg",
      collection_slugs: ["classical-masters", "scale-ninja"],
      tags: ["mozart", "sonata", "alberti-bass", "k545"],
      rating: 4.9,
      is_new: false,
      is_featured: true,
      buildXml: () => {
        const alb = (a, b, c) => [a,b,c,b,a,b,c,b].map((n) => evNote(n, 2));
        return buildScoreXml({
          title: "Piano Sonata No. 16 in C Major, K. 545 (Allegro)",
          composer: "Wolfgang Amadeus Mozart",
          keySignature: "C Major",
          timeSignature: "4/4",
          bpm: 124,
          measures: [
            { rh: [evNote("C5",8), evNote("E5",4), evNote("G5",4)], lh: alb("C4","G4","E4") },
            { rh: [evNote("B4",6), evNote("C5",1), evNote("D5",1), evNote("C5",4), evRest(4)], lh: alb("D4","G4","F4") },
            { rh: [evNote("A5",8), evNote("G5",4), evNote("C6",4)], lh: alb("C4","A4","E4") },
            { rh: [evNote("G5",4), evNote("F5",1), evNote("G5",1), evNote("E5",2), evNote("F5",4), evRest(4)], lh: alb("B3","G4","D4") },
            { rh: [evNote("A4",4), evNote("B4",1), evNote("C5",1), evNote("D5",1), evNote("E5",1), evNote("F5",1), evNote("G5",1), evNote("A5",1), evNote("G5",1), evNote("F5",1), evNote("E5",1), evNote("D5",1), evNote("C5",1)], lh: [evNote(["C4","E4"], 8), evRest(8)] },
            { rh: [evNote("G4",4), evNote("A4",1), evNote("B4",1), evNote("C5",1), evNote("D5",1), evNote("E5",1), evNote("F5",1), evNote("G5",1), evNote("F5",1), evNote("E5",1), evNote("D5",1), evNote("C5",1), evNote("B4",1)], lh: [evNote(["B3","D4"], 8), evRest(8)] },
            { rh: [evNote("D5",4), evNote("G5",4), evNote("E5",4), evNote("C5",4)], lh: alb("B3","G4","D4") },
            { rh: [evNote("D5",4), evNote("G4",4), evNote("C5",8)], lh: [evNote(["G3","B3","F4"], 8), evNote(["C4","E4"], 8)] },
          ],
        });
      },
    },

    // 7. Mozart Rondo Alla Turca
    {
      slug: "rondo-alla-turca-mozart",
      title: "Rondo Alla Turca (Turkish March), K. 331",
      subtitle: "Piano Sonata No. 11 in A Major — Mvt. 3",
      composer: "Wolfgang Amadeus Mozart",
      arranger: "Urtext Edition",
      genre: "classical",
      difficulty_level: 11,
      difficulty_tier: "advanced",
      access_tier: "paid",
      public_domain_source: "Public Domain — W.A. Mozart, K. 331 (1783)",
      tempo_bpm: 126,
      time_signature: "2/4",
      key_signature: "A Minor",
      backing_style: "classical",
      cover_image: "/songs/s2.jpg",
      collection_slugs: ["classical-masters", "scale-ninja"],
      tags: ["mozart", "turkish-march", "a-minor", "rondo"],
      rating: 4.9,
      is_new: true,
      is_featured: true,
      buildXml: () => buildScoreXml({
        title: "Rondo Alla Turca (Turkish March), K. 331",
        composer: "Wolfgang Amadeus Mozart",
        keySignature: "A Minor",
        timeSignature: "2/4",
        bpm: 126,
        measures: [
          { rh: [evRest(4), evNote("B4",1), evNote("A4",1), evNote("G#4",1), evNote("A4",1)], lh: [] },
          { rh: [evNote("C5",2, { staccato: true }), evRest(2), evNote("D5",1), evNote("C5",1), evNote("B4",1), evNote("C5",1)], lh: [evNote("A2",2), evNote(["A3","C4","E4"], 2), evNote(["A3","C4","E4"], 2), evRest(2)] },
          { rh: [evNote("E5",2, { staccato: true }), evRest(2), evNote("F5",1), evNote("E5",1), evNote("D#5",1), evNote("E5",1)], lh: [evNote("A2",2), evNote(["A3","C4","E4"], 2), evNote(["A3","C4","E4"], 2), evRest(2)] },
          { rh: [evNote("B5",1), evNote("A5",1), evNote("G#5",1), evNote("A5",1), evNote("B5",1), evNote("A5",1), evNote("G#5",1), evNote("A5",1)], lh: [evNote("A2",2), evNote(["A3","C4","E4"], 2), evNote(["A3","C4","E4"], 2), evRest(2)] },
          { rh: [evNote("C6",4), evNote("A5",2), evNote("C6",2)], lh: [evNote("A2",2), evNote(["A3","C4","E4"], 2), evNote(["A3","C4","E4"], 2), evNote(["A3","C4","E4"], 2)] },
          { rh: [evNote(["G5","B5"], 2), evNote(["F#5","A5"], 2), evNote(["E5","G5"], 2), evNote(["F#5","A5"], 2)], lh: [evNote("E3",2), evNote(["B3","E4"], 2), evNote("B2",2), evNote(["B3","E4"], 2)] },
          { rh: [evNote(["G5","B5"], 2), evNote(["F#5","A5"], 2), evNote(["E5","G5"], 2), evNote(["F#5","A5"], 2)], lh: [evNote("E3",2), evNote(["B3","E4"], 2), evNote("B2",2), evNote(["B3","E4"], 2)] },
          { rh: [evNote("E5",4), evNote("A4",4)], lh: [evNote(["E3","G#3","B3"], 4), evNote(["A2","E3","A3"], 4)] },
        ],
      }),
    },

    // 8. Mozart Twinkle Variations
    {
      slug: "twinkle-variations-k265-mozart",
      title: "Twelve Variations on 'Ah! vous dirai-je, Maman', K. 265",
      subtitle: "Theme and Variation I",
      composer: "Wolfgang Amadeus Mozart",
      arranger: "Urtext Edition",
      genre: "classical",
      difficulty_level: 3,
      difficulty_tier: "beginner",
      access_tier: "free",
      public_domain_source: "Public Domain — W.A. Mozart, K. 265 (1781)",
      tempo_bpm: 104,
      time_signature: "2/4",
      key_signature: "C Major",
      backing_style: "classical",
      cover_image: "/songs/s3.jpg",
      collection_slugs: ["classical-masters", "beginner-essentials"],
      tags: ["mozart", "twinkle", "variations", "beginner"],
      rating: 4.8,
      is_new: false,
      is_featured: false,
      buildXml: () => buildScoreXml({
        title: "Twelve Variations on 'Ah! vous dirai-je, Maman', K. 265",
        composer: "Wolfgang Amadeus Mozart",
        keySignature: "C Major",
        timeSignature: "2/4",
        bpm: 104,
        measures: [
          { rh: [evNote("C4",2), evNote("C4",2), evNote("G4",2), evNote("G4",2)], lh: [evNote("C3",2), evNote("C4",2), evNote("E3",2), evNote("C4",2)] },
          { rh: [evNote("A4",2), evNote("A4",2), evNote("G4",4)], lh: [evNote("F3",2), evNote("C4",2), evNote("E3",2), evNote("C4",2)] },
          { rh: [evNote("F4",2), evNote("F4",2), evNote("E4",2), evNote("E4",2)], lh: [evNote("D3",2), evNote("B3",2), evNote("C3",2), evNote("G3",2)] },
          { rh: [evNote("D4",2), evNote("D4",2), evNote("C4",4)], lh: [evNote("F3",2), evNote("G3",2), evNote("C3",4)] },
          { rh: [evNote("G4",2), evNote("G4",2), evNote("F4",2), evNote("F4",2)], lh: [evNote("E3",2), evNote("C4",2), evNote("D3",2), evNote("B3",2)] },
          { rh: [evNote("E4",2), evNote("E4",2), evNote("D4",4)], lh: [evNote("C3",2), evNote("G3",2), evNote("G2",2), evNote("G3",2)] },
          { rh: [evNote("G4",2), evNote("G4",2), evNote("F4",2), evNote("F4",2)], lh: [evNote("E3",2), evNote("C4",2), evNote("D3",2), evNote("B3",2)] },
          { rh: [evNote("E4",2), evNote("E4",2), evNote("D4",4)], lh: [evNote("C3",2), evNote("G3",2), evNote("G2",4)] },
          { rh: [evNote("C4",2), evNote("C4",2), evNote("G4",2), evNote("G4",2)], lh: [evNote("C3",2), evNote("C4",2), evNote("E3",2), evNote("C4",2)] },
          { rh: [evNote("A4",2), evNote("A4",2), evNote("G4",4)], lh: [evNote("F3",2), evNote("C4",2), evNote("E3",2), evNote("C4",2)] },
          { rh: [evNote("F4",2), evNote("F4",2), evNote("E4",2), evNote("E4",2)], lh: [evNote("D3",2), evNote("B3",2), evNote("C3",2), evNote("G3",2)] },
          { rh: [evNote("D4",2), evNote("D4",2), evNote("C4",4)], lh: [evNote("F3",2), evNote("G3",2), evNote(["C3","C4"], 4)] },
        ],
      }),
    },

    // 9. Chopin Prelude in E Minor Op. 28 No. 4
    {
      slug: "prelude-in-e-minor-op28-no4-chopin",
      title: "Prelude in E Minor, Op. 28 No. 4",
      subtitle: "Largo — Expressive Chromatic Harmony",
      composer: "Frédéric Chopin",
      arranger: "Urtext Edition",
      genre: "romantic",
      difficulty_level: 9,
      difficulty_tier: "intermediate",
      access_tier: "paid",
      public_domain_source: "Public Domain — Frédéric Chopin, Op. 28 No. 4 (1839)",
      tempo_bpm: 62,
      time_signature: "4/4",
      key_signature: "E Minor",
      backing_style: "warm_pad",
      cover_image: "/songs/s4.jpg",
      collection_slugs: ["romantic-nocturnes", "classical-masters"],
      tags: ["chopin", "prelude", "e-minor", "romantic"],
      rating: 4.9,
      is_new: false,
      is_featured: true,
      buildXml: () => {
        const pulse = (chord, count = 8) => Array.from({ length: count }, () => evNote(chord, 2));
        return buildScoreXml({
          title: "Prelude in E Minor, Op. 28 No. 4",
          composer: "Frédéric Chopin",
          keySignature: "E Minor",
          timeSignature: "4/4",
          bpm: 62,
          measures: [
            { rh: [evRest(12), evNote("B4", 4)], lh: [evRest(16)] },
            { rh: [evNote("B4", 12), evNote("C5", 4)], lh: pulse(["G3","B3","E4"], 8) },
            { rh: [evNote("B4", 12), evNote("C5", 4)], lh: [...pulse(["F#3","A3","E4"], 4), ...pulse(["F#3","A3","D#4"], 4)] },
            { rh: [evNote("B4", 12), evNote("C5", 4)], lh: pulse(["F3","A3","D4"], 8) },
            { rh: [evNote("B4", 12), evNote("Bb4", 4)], lh: [...pulse(["E3","G#3","D4"], 4), ...pulse(["E3","G3","D4"], 4)] },
            { rh: [evNote("A4", 12), evNote("B4", 4)], lh: pulse(["E3","G3","C4"], 8) },
            { rh: [evNote("A4", 12), evNote("B4", 4)], lh: pulse(["D#3","F#3","C4"], 8) },
            { rh: [evNote("A4", 8), evNote("G4", 8)], lh: [...pulse(["D3","F#3","B3"], 4), ...pulse(["C3","E3","B3"], 4)] },
            { rh: [evNote("F#4", 16)], lh: [evNote(["B2","F#3","A3","D#4"], 16)] },
            { rh: [evNote(["G4","B4","E5"], 16)], lh: [evNote(["E2","B2","E3"], 16)] },
          ],
        });
      },
    },

    // 10. Chopin Waltz in A Minor B.150
    {
      slug: "waltz-in-a-minor-b150-chopin",
      title: "Waltz in A Minor, Op. Posth. (B. 150)",
      subtitle: "Allegretto — Poetic Salon Waltz",
      composer: "Frédéric Chopin",
      arranger: "Urtext Edition",
      genre: "romantic",
      difficulty_level: 8,
      difficulty_tier: "intermediate",
      access_tier: "paid",
      public_domain_source: "Public Domain — Frédéric Chopin, B. 150 (1847)",
      tempo_bpm: 120,
      time_signature: "3/4",
      key_signature: "A Minor",
      backing_style: "warm_pad",
      cover_image: "/songs/s5.jpg",
      collection_slugs: ["romantic-nocturnes", "classical-masters"],
      tags: ["chopin", "waltz", "a-minor", "romantic"],
      rating: 4.9,
      is_new: true,
      is_featured: true,
      buildXml: () => buildScoreXml({
        title: "Waltz in A Minor, Op. Posth. (B. 150)",
        composer: "Frédéric Chopin",
        keySignature: "A Minor",
        timeSignature: "3/4",
        bpm: 120,
        measures: [
          { rh: [evRest(8), evNote("E4", 4)], lh: [] },
          { rh: [evNote("A4",4), evNote("B4",4), evNote("C5",4)], lh: [evNote("A2",4), evNote(["A3","C4","E4"],4), evNote(["A3","C4","E4"],4)] },
          { rh: [evNote("C5",6), evNote("D5",2), evNote("E5",4)], lh: [evNote("A2",4), evNote(["A3","C4","E4"],4), evNote(["A3","C4","E4"],4)] },
          { rh: [evNote("F5",6), evNote("E5",2), evNote("D5",4)], lh: [evNote("D3",4), evNote(["A3","D4","F4"],4), evNote(["A3","D4","F4"],4)] },
          { rh: [evNote("B4",8), evNote("G4",4)], lh: [evNote("G2",4), evNote(["G3","B3","F4"],4), evNote(["G3","B3","F4"],4)] },
          { rh: [evNote("C5",4), evNote("D5",4), evNote("E5",4)], lh: [evNote("C3",4), evNote(["G3","C4","E4"],4), evNote(["G3","C4","E4"],4)] },
          { rh: [evNote("E5",6), evNote("F5",2), evNote("E5",4)], lh: [evNote("F2",4), evNote(["A3","C4","E4"],4), evNote(["A3","C4","E4"],4)] },
          { rh: [evNote("D#5",4), evNote("E5",4), evNote("B4",4)], lh: [evNote("B2",4), evNote(["A3","B3","F#4"],4), evNote(["E3","G#3","B3"],4)] },
          { rh: [evNote("A4",12)], lh: [evNote(["A2","E3","A3"], 12)] },
        ],
      }),
    },

    // 11. Erik Satie Gymnopédie No. 1
    {
      slug: "gymnopedie-no-1-satie",
      title: "Gymnopédie No. 1",
      subtitle: "Lent et douloureux — Three-Four Atmospheric Classic",
      composer: "Erik Satie",
      arranger: "Original Piano Score",
      genre: "romantic",
      difficulty_level: 6,
      difficulty_tier: "intermediate",
      access_tier: "free",
      public_domain_source: "Public Domain — Erik Satie (1888)",
      tempo_bpm: 72,
      time_signature: "3/4",
      key_signature: "D Major",
      backing_style: "warm_pad",
      cover_image: "/songs/s1.jpg",
      collection_slugs: ["romantic-nocturnes", "classical-masters"],
      tags: ["satie", "gymnopedie", "3-4", "ambient"],
      rating: 4.9,
      is_new: false,
      is_featured: true,
      buildXml: () => buildScoreXml({
        title: "Gymnopédie No. 1",
        composer: "Erik Satie",
        keySignature: "D Major",
        timeSignature: "3/4",
        bpm: 72,
        measures: [
          { rh: [], lh: [evNote("G2",4), evNote(["B3","D4","F#4"], 8)] },
          { rh: [], lh: [evNote("D2",4), evNote(["A3","C#4","F#4"], 8)] },
          { rh: [], lh: [evNote("G2",4), evNote(["B3","D4","F#4"], 8)] },
          { rh: [], lh: [evNote("D2",4), evNote(["A3","C#4","F#4"], 8)] },
          { rh: [evRest(4), evNote("F#5",4), evNote("A5",4)], lh: [evNote("G2",4), evNote(["B3","D4","F#4"], 8)] },
          { rh: [evNote("G5",4), evNote("F#5",4), evNote("C#5",4)], lh: [evNote("D2",4), evNote(["A3","C#4","F#4"], 8)] },
          { rh: [evNote("B4",4), evNote("C#5",4), evNote("D5",4)], lh: [evNote("G2",4), evNote(["B3","D4","F#4"], 8)] },
          { rh: [evNote("A4",12)], lh: [evNote("D2",4), evNote(["A3","C#4","F#4"], 8)] },
          { rh: [evNote("F#4",12)], lh: [evNote("D2",4), evNote(["A3","D4","F#4"], 8)] },
        ],
      }),
    },

    // 12. Scott Joplin The Entertainer
    {
      slug: "the-entertainer-joplin",
      title: "The Entertainer (Ragtime Two-Step)",
      subtitle: "Classic St. Louis Ragtime Masterpiece",
      composer: "Scott Joplin",
      arranger: "Original Ragtime Theme",
      genre: "ragtime_jazz",
      difficulty_level: 9,
      difficulty_tier: "intermediate",
      access_tier: "free",
      public_domain_source: "Public Domain — Scott Joplin (1902)",
      tempo_bpm: 88,
      time_signature: "2/4",
      key_signature: "C Major",
      backing_style: "jazz_soft",
      cover_image: "/songs/s2.jpg",
      collection_slugs: ["ragtime-jazz-roots"],
      tags: ["joplin", "ragtime", "the-entertainer", "syncopation"],
      rating: 4.9,
      is_new: false,
      is_featured: true,
      buildXml: () => buildScoreXml({
        title: "The Entertainer (Ragtime Two-Step)",
        composer: "Scott Joplin",
        keySignature: "C Major",
        timeSignature: "2/4",
        bpm: 88,
        measures: [
          { rh: [evNote("D6",1), evNote("E6",1), evNote("C6",1), evNote("A5",2), evNote("B5",1), evNote("G5",2)], lh: [evNote("D4",1), evNote("E4",1), evNote("C4",1), evNote("A3",2), evNote("B3",1), evNote("G3",2)] },
          { rh: [evNote("D5",1), evNote("E5",1), evNote("C5",1), evNote("A4",2), evNote("B4",1), evNote("G4",2)], lh: [evNote("D3",1), evNote("E3",1), evNote("C3",1), evNote("A2",2), evNote("B2",1), evNote("G2",2)] },
          { rh: [evNote("D4",4), evNote("D4",1), evNote("D#4",1), evNote("E4",1), evNote("C5",1)], lh: [evNote("G2",4), evRest(4)] },
          { rh: [evNote("E4",2), evNote("C5",2), evNote("E4",2), evNote("C5",2)], lh: [evNote("C3",2), evNote(["E3","G3","C4"],2), evNote("G2",2), evNote(["E3","G3","C4"],2)] },
          { rh: [evNote("C5",4), evNote("C5",1), evNote("D5",1), evNote("D#5",1), evNote("E5",1)], lh: [evNote("C3",2), evNote(["E3","G3","C4"],2), evNote("C3",2), evNote(["E3","G3","Bb3"],2)] },
          { rh: [evNote("C5",1), evNote("D5",1), evNote("E5",2), evNote("B4",1), evNote("D5",2), evNote("C5",1)], lh: [evNote("F2",2), evNote(["F3","A3","C4"],2), evNote("G2",2), evNote(["F3","G3","B3"],2)] },
          { rh: [evNote("C5",4), evNote("D4",1), evNote("D#4",1), evNote("E4",1), evNote("C5",1)], lh: [evNote("C3",2), evNote(["E3","G3","C4"],2), evNote("G2",2), evNote(["E3","G3","C4"],2)] },
          { rh: [evNote("E4",2), evNote("C5",2), evNote("E4",2), evNote("C5",2)], lh: [evNote("C3",2), evNote(["E3","G3","C4"],2), evNote("G2",2), evNote(["E3","G3","C4"],2)] },
          { rh: [evNote("C5",4), evNote("A4",1), evNote("G4",1), evNote("F#4",1), evNote("A4",1)], lh: [evNote("C3",2), evNote(["E3","G3","C4"],2), evNote("D3",2), evNote(["F#3","A3","C4"],2)] },
          { rh: [evNote("C5",2), evNote("E5",2), evNote("D5",2), evNote("C5",2)], lh: [evNote("G2",2), evNote(["G3","B3","D4"],2), evNote("D3",2), evNote(["F#3","A3","C4"],2)] },
          { rh: [evNote("D5",6), evNote("D4",2)], lh: [evNote("G2",4), evNote(["G3","B3","D4"],4)] },
          { rh: [evNote(["E4","G4","C5"], 8)], lh: [evNote(["C3","G3","C4"], 8)] },
        ],
      }),
    },

    // 13. Scott Joplin Maple Leaf Rag
    {
      slug: "maple-leaf-rag-joplin",
      title: "Maple Leaf Rag (Main Strain)",
      subtitle: "Signature Syncopated Stride Classic in Ab Major",
      composer: "Scott Joplin",
      arranger: "Original Ragtime Theme",
      genre: "ragtime_jazz",
      difficulty_level: 13,
      difficulty_tier: "advanced",
      access_tier: "paid",
      public_domain_source: "Public Domain — Scott Joplin (1899)",
      tempo_bpm: 96,
      time_signature: "2/4",
      key_signature: "Ab Major",
      backing_style: "jazz_soft",
      cover_image: "/songs/s3.jpg",
      collection_slugs: ["ragtime-jazz-roots"],
      tags: ["joplin", "maple-leaf-rag", "stride", "ab-major"],
      rating: 4.8,
      is_new: true,
      is_featured: false,
      buildXml: () => buildScoreXml({
        title: "Maple Leaf Rag (Main Strain)",
        composer: "Scott Joplin",
        keySignature: "Ab Major",
        timeSignature: "2/4",
        bpm: 96,
        measures: [
          { rh: [evRest(1), evNote("G4",1), evNote("Eb5",1), evNote("Ab4",1), evNote("C5",1), evNote("G4",1), evNote("Eb5",1), evNote("Ab4",1)], lh: [evNote("Ab2",2), evNote(["Ab3","C4","Eb4"],2), evNote("Eb2",2), evNote(["Ab3","C4","Eb4"],2)] },
          { rh: [evNote("C5",2), evNote("G4",1), evNote("Eb5",1), evNote("Ab4",1), evNote("C5",1), evNote("Eb4",2)], lh: [evNote("Ab2",2), evNote(["Ab3","C4","Eb4"],2), evNote("Eb2",2), evNote(["Eb3","G3","Db4"],2)] },
          { rh: [evRest(1), evNote("Ab4",1), evNote("Fb5",1), evNote("Ab4",1), evNote("Db5",1), evNote("Ab4",1), evNote("Fb5",1), evNote("Ab4",1)], lh: [evNote("Db2",2), evNote(["Ab3","Db4","Fb4"],2), evNote("Ab2",2), evNote(["Ab3","Db4","Fb4"],2)] },
          { rh: [evNote("Db5",2), evNote("Ab4",1), evNote("Fb5",1), evNote("Ab4",1), evNote("Db5",1), evNote("Ab4",2)], lh: [evNote("Db2",2), evNote(["Ab3","Db4","Fb4"],2), evNote("Ab2",2), evNote(["Ab3","Db4","Fb4"],2)] },
          { rh: [evNote(["Ab4","Ab5"], 1), evNote(["C5","C6"], 1), evNote(["Eb5","Eb6"], 1), evNote(["Ab5","Ab6"], 1), evNote(["G5","G6"], 2), evNote(["Eb5","Eb6"], 2)], lh: [evNote("Ab2",2), evNote(["Ab3","C4","Eb4"],2), evNote("Eb2",2), evNote(["G3","Bb3","Eb4"],2)] },
          { rh: [evNote(["F5","F6"], 2), evNote(["Db5","Db6"], 2), evNote(["Eb5","Eb6"], 2), evNote(["C5","C6"], 2)], lh: [evNote("Db3",2), evNote(["F3","Ab3","Db4"],2), evNote("Eb3",2), evNote(["Ab3","C4","Eb4"],2)] },
          { rh: [evNote(["Db5","Db6"], 2), evNote(["Bb4","Bb5"], 2), evNote(["C5","C6"], 2), evNote(["G4","G5"], 2)], lh: [evNote("Bb2",2), evNote(["F3","Bb3","Db4"],2), evNote("Eb2",2), evNote(["G3","Bb3","Eb4"],2)] },
          { rh: [evNote(["Ab4","C5","Eb5","Ab5"], 8)], lh: [evNote(["Ab2","Eb3","Ab3"], 8)] },
        ],
      }),
    },

    // 14. Burgmüller Arabesque Op. 100 No. 2
    {
      slug: "arabesque-op100-no2-burgmuller",
      title: "Arabesque, Op. 100 No. 2",
      subtitle: "25 Easy and Progressive Studies",
      composer: "Johann Friedrich Burgmüller",
      arranger: "Urtext Edition",
      genre: "etude_technique",
      difficulty_level: 6,
      difficulty_tier: "intermediate",
      access_tier: "free",
      public_domain_source: "Public Domain — J.F. Burgmüller, Op. 100 (1851)",
      tempo_bpm: 128,
      time_signature: "2/4",
      key_signature: "A Minor",
      backing_style: "classical",
      cover_image: "/songs/s4.jpg",
      collection_slugs: ["czerny-hanon-etudes", "classical-masters"],
      tags: ["burgmuller", "arabesque", "etude", "a-minor"],
      rating: 4.9,
      is_new: false,
      is_featured: true,
      buildXml: () => buildScoreXml({
        title: "Arabesque, Op. 100 No. 2",
        composer: "Johann Friedrich Burgmüller",
        keySignature: "A Minor",
        timeSignature: "2/4",
        bpm: 128,
        measures: [
          { rh: [evRest(8)], lh: [evNote(["A3","C4","E4"], 2, { staccato: true }), evRest(2), evNote(["A3","C4","E4"], 2, { staccato: true }), evRest(2)] },
          { rh: [evRest(8)], lh: [evNote(["A3","C4","E4"], 2, { staccato: true }), evRest(2), evNote(["A3","C4","E4"], 2, { staccato: true }), evRest(2)] },
          { rh: [evNote("A4",1), evNote("B4",1), evNote("C5",1), evNote("D5",1), evNote("E5",2, { staccato: true }), evNote("E5",2, { staccato: true })], lh: [evNote(["A3","C4","E4"], 2, { staccato: true }), evRest(2), evNote(["A3","C4","E4"], 2, { staccato: true }), evRest(2)] },
          { rh: [evNote("E5",2, { staccato: true }), evRest(2), evNote("A4",1), evNote("B4",1), evNote("C5",1), evNote("D5",1)], lh: [evNote(["A3","C4","E4"], 2, { staccato: true }), evRest(2), evNote(["A3","C4","E4"], 2, { staccato: true }), evRest(2)] },
          { rh: [evNote("E5",1), evNote("D5",1), evNote("C5",1), evNote("B4",1), evNote("A4",2, { staccato: true }), evNote("B4",2, { staccato: true })], lh: [evNote(["F3","A3","D4"], 2, { staccato: true }), evRest(2), evNote(["E3","G#3","B3"], 2, { staccato: true }), evRest(2)] },
          { rh: [evNote("C5",2, { staccato: true }), evRest(2), evNote("A4",1), evNote("B4",1), evNote("C5",1), evNote("D5",1)], lh: [evNote(["A3","C4","E4"], 2, { staccato: true }), evRest(2), evNote(["A3","C4","E4"], 2, { staccato: true }), evRest(2)] },
          { rh: [evNote("E5",1), evNote("D5",1), evNote("C5",1), evNote("B4",1), evNote("A4",2), evNote("G#4",2)], lh: [evNote(["D3","F3","B3"], 4), evNote(["E3","G#3","B3"], 4)] },
          { rh: [evNote("A4",4), evRest(4)], lh: [evNote(["A2","E3","A3"], 4), evRest(4)] },
        ],
      }),
    },

    // 15. Burgmüller La Candeur Op. 100 No. 1
    {
      slug: "la-candeur-op100-no1-burgmuller",
      title: "La Candeur (Sincerity), Op. 100 No. 1",
      subtitle: "Allegro moderato — Gentle Alberti & Expressive Scales",
      composer: "Johann Friedrich Burgmüller",
      arranger: "Urtext Edition",
      genre: "etude_technique",
      difficulty_level: 4,
      difficulty_tier: "beginner",
      access_tier: "free",
      public_domain_source: "Public Domain — J.F. Burgmüller, Op. 100 No. 1 (1851)",
      tempo_bpm: 112,
      time_signature: "4/4",
      key_signature: "C Major",
      backing_style: "classical",
      cover_image: "/songs/s5.jpg",
      collection_slugs: ["czerny-hanon-etudes", "beginner-essentials"],
      tags: ["burgmuller", "la-candeur", "beginner-etude", "c-major"],
      rating: 4.8,
      is_new: false,
      is_featured: false,
      buildXml: () => buildScoreXml({
        title: "La Candeur (Sincerity), Op. 100 No. 1",
        composer: "Johann Friedrich Burgmüller",
        keySignature: "C Major",
        timeSignature: "4/4",
        bpm: 112,
        measures: [
          { rh: [evNote("C5",4), evNote("D5",2), evNote("E5",2), evNote("F5",2), evNote("E5",2), evNote("D5",2), evNote("C5",2)], lh: [evNote(["C4","E4"],4), evNote("G3",4), evNote(["C4","E4"],4), evNote("G3",4)] },
          { rh: [evNote("B4",4), evNote("C5",2), evNote("D5",2), evNote("E5",4), evNote("C5",4)], lh: [evNote(["G3","D4","F4"],4), evNote("G3",4), evNote(["C4","E4"],4), evNote("G3",4)] },
          { rh: [evNote("C5",4), evNote("D5",2), evNote("E5",2), evNote("F5",2), evNote("G5",2), evNote("A5",2), evNote("F5",2)], lh: [evNote(["C4","E4"],4), evNote("G3",4), evNote(["F3","A3","C4"],8)] },
          { rh: [evNote("E5",4), evNote("D5",4), evNote("C5",8)], lh: [evNote(["G3","C4","E4"],4), evNote(["G3","B3","F4"],4), evNote(["C4","E4"],8)] },
          { rh: [evNote("G5",4), evNote("E5",4), evNote("D5",4), evNote("G5",4)], lh: [evNote(["C4","E4"],8), evNote(["B3","D4","F4"],8)] },
          { rh: [evNote("E5",4), evNote("C5",4), evNote("D5",8)], lh: [evNote(["C4","E4"],8), evNote(["G3","B3","D4"],8)] },
          { rh: [evNote("C5",4), evNote("D5",2), evNote("E5",2), evNote("F5",4), evNote("D5",4)], lh: [evNote(["C4","E4"],8), evNote(["F3","A3"],4), evNote(["G3","B3"],4)] },
          { rh: [evNote("C5",16)], lh: [evNote(["C3","G3","C4"], 16)] },
        ],
      }),
    },

    // 16. Clementi Sonatina Op. 36 No. 1
    {
      slug: "sonatina-op36-no1-clementi",
      title: "Sonatina in C Major, Op. 36 No. 1 (Spiritoso)",
      subtitle: "Six Progressive Sonatinas — Movement I",
      composer: "Muzio Clementi",
      arranger: "Urtext Edition",
      genre: "classical",
      difficulty_level: 5,
      difficulty_tier: "beginner",
      access_tier: "free",
      public_domain_source: "Public Domain — Muzio Clementi, Op. 36 No. 1 (1797)",
      tempo_bpm: 120,
      time_signature: "4/4",
      key_signature: "C Major",
      backing_style: "classical",
      cover_image: "/songs/s1.jpg",
      collection_slugs: ["classical-masters", "beginner-essentials"],
      tags: ["clementi", "sonatina", "c-major", "classical"],
      rating: 4.9,
      is_new: false,
      is_featured: true,
      buildXml: () => buildScoreXml({
        title: "Sonatina in C Major, Op. 36 No. 1 (Spiritoso)",
        composer: "Muzio Clementi",
        keySignature: "C Major",
        timeSignature: "4/4",
        bpm: 120,
        measures: [
          { rh: [evNote("C5",4), evNote("G4",4), evNote("C5",4), evNote("E5",4)], lh: [evNote(["C3","E3"],16)] },
          { rh: [evNote("G4",4), evNote("C5",4), evNote("D5",8)], lh: [evNote(["B2","D3"],8), evNote(["G2","B2"],8)] },
          { rh: [evNote("E5",2), evNote("D5",2), evNote("C5",2), evNote("B4",2), evNote("A4",2), evNote("G4",2), evNote("F4",2), evNote("E4",2)], lh: [evNote("C3",4), evNote("E3",4), evNote("F3",4), evNote("C3",4)] },
          { rh: [evNote("D4",2), evNote("E4",2), evNote("F4",2), evNote("D4",2), evNote("G4",8)], lh: [evNote("F3",4), evNote("D3",4), evNote(["G2","G3"],8)] },
          { rh: [evNote("G5",4), evNote("E5",4), evNote("C5",4), evNote("G5",4)], lh: [evNote("C3",2), evNote("G3",2), evNote("E3",2), evNote("G3",2), evNote("C3",2), evNote("G3",2), evNote("E3",2), evNote("G3",2)] },
          { rh: [evNote("F5",2), evNote("E5",2), evNote("D5",2), evNote("C5",2), evNote("B4",4), evNote("G4",4)], lh: [evNote("D3",4), evNote("F3",4), evNote(["G2","G3"],8)] },
          { rh: [evNote("E5",4), evNote("C5",4), evNote("D5",4), evNote("B4",4)], lh: [evNote("C3",4), evNote("E3",4), evNote("G2",4), evNote("G3",4)] },
          { rh: [evNote("C5",8), evRest(8)], lh: [evNote(["C3","E3","G3"],8), evRest(8)] },
        ],
      }),
    },

    // 17. Schumann Melody Op. 68 No. 1
    {
      slug: "melody-op68-no1-schumann",
      title: "Melodie (Album for the Young, Op. 68 No. 1)",
      subtitle: "Singing Right-Hand Line Over Flowing Eighth-Note Bass",
      composer: "Robert Schumann",
      arranger: "Urtext Edition",
      genre: "romantic",
      difficulty_level: 3,
      difficulty_tier: "beginner",
      access_tier: "free",
      public_domain_source: "Public Domain — Robert Schumann, Op. 68 No. 1 (1848)",
      tempo_bpm: 96,
      time_signature: "4/4",
      key_signature: "C Major",
      backing_style: "classical",
      cover_image: "/songs/s2.jpg",
      collection_slugs: ["beginner-essentials", "romantic-nocturnes"],
      tags: ["schumann", "melodie", "c-major", "beginner"],
      rating: 4.8,
      is_new: false,
      is_featured: false,
      buildXml: () => buildScoreXml({
        title: "Melodie (Album for the Young, Op. 68 No. 1)",
        composer: "Robert Schumann",
        keySignature: "C Major",
        timeSignature: "4/4",
        bpm: 96,
        measures: [
          { rh: [evNote("E5",4), evNote("D5",4), evNote("C5",4), evNote("B4",4)], lh: [evNote("C3",2), evNote("G3",2), evNote("E3",2), evNote("G3",2), evNote("C3",2), evNote("G3",2), evNote("D3",2), evNote("G3",2)] },
          { rh: [evNote("A4",4), evNote("G4",4), evNote("A4",4), evNote("B4",4)], lh: [evNote("C3",2), evNote("F3",2), evNote("C3",2), evNote("E3",2), evNote("C3",2), evNote("F3",2), evNote("D3",2), evNote("G3",2)] },
          { rh: [evNote("C5",4), evNote("D5",4), evNote("E5",4), evNote("C5",4)], lh: [evNote("C3",2), evNote("G3",2), evNote("B2",2), evNote("G3",2), evNote("C3",2), evNote("G3",2), evNote("E3",2), evNote("G3",2)] },
          { rh: [evNote("D5",8), evNote("G4",8)], lh: [evNote("F#3",2), evNote("A3",2), evNote("D3",2), evNote("A3",2), evNote("G3",2), evNote("B3",2), evNote("G3",4)] },
          { rh: [evNote("E5",4), evNote("D5",4), evNote("C5",4), evNote("B4",4)], lh: [evNote("C3",2), evNote("G3",2), evNote("E3",2), evNote("G3",2), evNote("C3",2), evNote("G3",2), evNote("D3",2), evNote("G3",2)] },
          { rh: [evNote("A4",4), evNote("G4",4), evNote("F4",4), evNote("E4",4)], lh: [evNote("C3",2), evNote("F3",2), evNote("B2",2), evNote("E3",2), evNote("A2",2), evNote("D3",2), evNote("C3",2), evNote("G3",2)] },
          { rh: [evNote("D4",4), evNote("G4",4), evNote("F4",4), evNote("D4",4)], lh: [evNote("F3",4), evNote("E3",4), evNote("D3",4), evNote("G2",4)] },
          { rh: [evNote("C4",16)], lh: [evNote(["C3","G3"], 16)] },
        ],
      }),
    },

    // 18. Czerny Op. 599 No. 19
    {
      slug: "czerny-op599-no19",
      title: "Practical Method for Beginners, Op. 599 No. 19",
      subtitle: "Crisp Scalar Etude for Finger Independence",
      composer: "Carl Czerny",
      arranger: "Urtext Edition",
      genre: "etude_technique",
      difficulty_level: 5,
      difficulty_tier: "beginner",
      access_tier: "free",
      public_domain_source: "Public Domain — Carl Czerny, Op. 599 (1840)",
      tempo_bpm: 108,
      time_signature: "4/4",
      key_signature: "C Major",
      backing_style: "classical",
      cover_image: "/songs/s3.jpg",
      collection_slugs: ["czerny-hanon-etudes", "scale-ninja"],
      tags: ["czerny", "op599", "etude", "finger-independence"],
      rating: 4.7,
      is_new: false,
      is_featured: false,
      buildXml: () => buildScoreXml({
        title: "Practical Method for Beginners, Op. 599 No. 19",
        composer: "Carl Czerny",
        keySignature: "C Major",
        timeSignature: "4/4",
        bpm: 108,
        measures: [
          { rh: ["C4","D4","E4","F4","G4","A4","B4","C5"].map((n) => evNote(n,2)), lh: [evNote(["C3","E3","G3"],8), evNote(["C3","E3","G3"],8)] },
          { rh: ["C5","B4","A4","G4","F4","E4","D4","C4"].map((n) => evNote(n,2)), lh: [evNote(["G2","D3","F3"],8), evNote(["C3","E3","G3"],8)] },
          { rh: ["D4","E4","F4","G4","A4","B4","C5","D5"].map((n) => evNote(n,2)), lh: [evNote(["D3","F3","A3"],8), evNote(["G2","B2","F3"],8)] },
          { rh: [evNote("C5",4), evNote("G4",4), evNote("E4",4), evNote("C4",4)], lh: [evNote(["C3","E3","G3"],16)] },
          { rh: ["G4","E4","F4","D4","E4","C4","D4","B3"].map((n) => evNote(n,2)), lh: [evNote("C3",4), evNote("G2",4), evNote("C3",4), evNote("G2",4)] },
          { rh: ["C4","E4","G4","C5","B4","G4","E4","C4"].map((n) => evNote(n,2)), lh: [evNote(["C3","E3","G3"],8), evNote(["G2","D3","F3"],8)] },
          { rh: ["D4","F4","A4","G4","F4","E4","D4","B3"].map((n) => evNote(n,2)), lh: [evNote("F3",8), evNote(["G2","G3"],8)] },
          { rh: [evNote(["C4","E4","G4","C5"], 16)], lh: [evNote(["C3","G3"], 16)] },
        ],
      }),
    },

    // 19. Brahms Lullaby
    {
      slug: "lullaby-brahms",
      title: "Wiegenlied (Brahms' Lullaby), Op. 49 No. 4",
      subtitle: "Gentle Three-Four Cradle Song in F Major",
      composer: "Johannes Brahms",
      arranger: "Keynata Solo Piano",
      genre: "romantic",
      difficulty_level: 3,
      difficulty_tier: "beginner",
      access_tier: "free",
      public_domain_source: "Public Domain — Johannes Brahms, Op. 49 No. 4 (1868)",
      tempo_bpm: 78,
      time_signature: "3/4",
      key_signature: "F Major",
      backing_style: "warm_pad",
      cover_image: "/songs/s4.jpg",
      collection_slugs: ["beginner-essentials", "romantic-nocturnes"],
      tags: ["brahms", "lullaby", "f-major", "waltz"],
      rating: 4.9,
      is_new: false,
      is_featured: false,
      buildXml: () => buildScoreXml({
        title: "Wiegenlied (Brahms' Lullaby), Op. 49 No. 4",
        composer: "Johannes Brahms",
        keySignature: "F Major",
        timeSignature: "3/4",
        bpm: 78,
        measures: [
          { rh: [evRest(8), evNote("A4",2), evNote("A4",2)], lh: [] },
          { rh: [evNote("C5",8), evNote("A4",2), evNote("A4",2)], lh: [evNote("F3",4), evNote(["A3","C4"],4), evNote(["A3","C4"],4)] },
          { rh: [evNote("C5",8), evNote("A4",2), evNote("C5",2)], lh: [evNote("F3",4), evNote(["A3","C4"],4), evNote(["A3","C4"],4)] },
          { rh: [evNote("F5",4), evNote("E5",6), evNote("D5",2)], lh: [evNote("F3",4), evNote(["Bb3","D4"],4), evNote(["Bb3","D4"],4)] },
          { rh: [evNote("D5",4), evNote("C5",4), evNote("G4",2), evNote("A4",2)], lh: [evNote("C3",4), evNote(["G3","Bb3"],4), evNote(["G3","Bb3"],4)] },
          { rh: [evNote("Bb4",4), evNote("G4",4), evNote("G4",2), evNote("A4",2)], lh: [evNote("C3",4), evNote(["G3","Bb3"],4), evNote(["G3","Bb3"],4)] },
          { rh: [evNote("Bb4",8), evNote("G4",2), evNote("Bb4",2)], lh: [evNote("C3",4), evNote(["G3","Bb3"],4), evNote(["G3","Bb3"],4)] },
          { rh: [evNote("E5",2), evNote("D5",2), evNote("C5",4), evNote("E5",4)], lh: [evNote("C3",4), evNote(["G3","C4"],4), evNote(["G3","Bb3"],4)] },
          { rh: [evNote("F5",12)], lh: [evNote(["F3","A3","C4"], 12)] },
        ],
      }),
    },

    // 20. Greensleeves
    {
      slug: "greensleeves-traditional",
      title: "Greensleeves (What Child Is This)",
      subtitle: "Traditional Renaissance English Ballad",
      composer: "Traditional English",
      arranger: "Keynata Solo Piano",
      genre: "folk_traditional",
      difficulty_level: 5,
      difficulty_tier: "beginner",
      access_tier: "free",
      public_domain_source: "Public Domain — Traditional English (c. 1580)",
      tempo_bpm: 96,
      time_signature: "3/4",
      key_signature: "A Minor",
      backing_style: "warm_pad",
      cover_image: "/songs/s5.jpg",
      collection_slugs: ["seasonal-folk-challenge", "beginner-essentials"],
      tags: ["greensleeves", "folk", "a-minor", "renaissance"],
      rating: 4.9,
      is_new: false,
      is_featured: true,
      buildXml: () => buildScoreXml({
        title: "Greensleeves (What Child Is This)",
        composer: "Traditional English",
        keySignature: "A Minor",
        timeSignature: "3/4",
        bpm: 96,
        measures: [
          { rh: [evRest(8), evNote("A4",4)], lh: [] },
          { rh: [evNote("C5",8), evNote("D5",4)], lh: [evNote("A2",4), evNote(["E3","A3"],8)] },
          { rh: [evNote("E5",6), evNote("F5",2), evNote("E5",4)], lh: [evNote("C3",4), evNote(["G3","C4"],8)] },
          { rh: [evNote("D5",8), evNote("B4",4)], lh: [evNote("G2",4), evNote(["D3","G3"],8)] },
          { rh: [evNote("G4",6), evNote("A4",2), evNote("B4",4)], lh: [evNote("G2",4), evNote(["D3","G3"],8)] },
          { rh: [evNote("C5",8), evNote("A4",4)], lh: [evNote("A2",4), evNote(["E3","A3"],8)] },
          { rh: [evNote("A4",6), evNote("G#4",2), evNote("A4",4)], lh: [evNote("F2",4), evNote(["E3","G#3"],8)] },
          { rh: [evNote("B4",8), evNote("G#4",4)], lh: [evNote("E2",4), evNote(["E3","G#3","B3"],8)] },
          { rh: [evNote("E4",8), evNote("A4",4)], lh: [evNote("A2",4), evNote(["E3","A3"],8)] },
          { rh: [evNote("G5",8), evNote("G5",4)], lh: [evNote("C3",4), evNote(["G3","C4"],8)] },
          { rh: [evNote("F#5",6), evNote("E5",2), evNote("D5",4)], lh: [evNote("G2",4), evNote(["D3","G3"],8)] },
          { rh: [evNote("B4",8), evNote("G4",4)], lh: [evNote("G2",4), evNote(["D3","G3"],8)] },
          { rh: [evNote("C5",6), evNote("B4",2), evNote("A4",4)], lh: [evNote("A2",4), evNote(["E3","A3"],8)] },
          { rh: [evNote("G#4",6), evNote("F#4",2), evNote("G#4",4)], lh: [evNote("E2",4), evNote(["E3","G#3","B3"],8)] },
          { rh: [evNote("A4",12)], lh: [evNote(["A2","E3","A3"], 12)] },
        ],
      }),
    },

    // 21. Amazing Grace
    {
      slug: "amazing-grace-traditional",
      title: "Amazing Grace",
      subtitle: "Expressive Gospel Hymn in G Major",
      composer: "Traditional / John Newton",
      arranger: "Keynata Solo Piano",
      genre: "folk_traditional",
      difficulty_level: 3,
      difficulty_tier: "beginner",
      access_tier: "free",
      public_domain_source: "Public Domain — New Britain Hymn (1835)",
      tempo_bpm: 84,
      time_signature: "3/4",
      key_signature: "G Major",
      backing_style: "warm_pad",
      cover_image: "/songs/s1.jpg",
      collection_slugs: ["seasonal-folk-challenge", "beginner-essentials"],
      tags: ["amazing-grace", "hymn", "g-major", "beginner"],
      rating: 4.8,
      is_new: false,
      is_featured: false,
      buildXml: () => buildScoreXml({
        title: "Amazing Grace",
        composer: "Traditional / John Newton",
        keySignature: "G Major",
        timeSignature: "3/4",
        bpm: 84,
        measures: [
          { rh: [evRest(8), evNote("D4",4)], lh: [] },
          { rh: [evNote("G4",8), evNote("B4",2), evNote("G4",2)], lh: [evNote("G3",4), evNote(["B3","D4"],8)] },
          { rh: [evNote("B4",8), evNote("A4",4)], lh: [evNote("G3",4), evNote(["B3","D4"],8)] },
          { rh: [evNote("G4",8), evNote("E4",4)], lh: [evNote("C3",4), evNote(["G3","C4"],8)] },
          { rh: [evNote("D4",8), evNote("D4",4)], lh: [evNote("G3",4), evNote(["B3","D4"],8)] },
          { rh: [evNote("G4",8), evNote("B4",2), evNote("G4",2)], lh: [evNote("G3",4), evNote(["B3","D4"],8)] },
          { rh: [evNote("B4",8), evNote("A4",4)], lh: [evNote("E3",4), evNote(["G3","B3"],8)] },
          { rh: [evNote("D5",12)], lh: [evNote(["D3","F#3","A3"], 12)] },
          { rh: [evRest(8), evNote("B4",4)], lh: [evNote("D3",4), evNote(["A3","C4"],8)] },
          { rh: [evNote("D5",8), evNote("B4",2), evNote("G4",2)], lh: [evNote("G3",4), evNote(["B3","D4"],8)] },
          { rh: [evNote("B4",8), evNote("A4",4)], lh: [evNote("D3",4), evNote(["F#3","A3"],8)] },
          { rh: [evNote("G4",8), evNote("E4",4)], lh: [evNote("C3",4), evNote(["G3","C4"],8)] },
          { rh: [evNote("D4",8), evNote("D4",4)], lh: [evNote("G3",4), evNote(["B3","D4"],8)] },
          { rh: [evNote("G4",8), evNote("B4",2), evNote("G4",2)], lh: [evNote("G3",4), evNote(["B3","D4"],8)] },
          { rh: [evNote("B4",8), evNote("A4",4)], lh: [evNote("D3",4), evNote(["F#3","C4"],8)] },
          { rh: [evNote("G4",12)], lh: [evNote(["G2","D3","G3"], 12)] },
        ],
      }),
    },

    // 22. Silent Night
    {
      slug: "silent-night-gruber",
      title: "Silent Night (Stille Nacht)",
      subtitle: "Peaceful 6/8 Holiday Arrangement",
      composer: "Franz Xaver Gruber",
      arranger: "Keynata Solo Piano",
      genre: "seasonal",
      difficulty_level: 2,
      difficulty_tier: "beginner",
      access_tier: "free",
      public_domain_source: "Public Domain — Franz Xaver Gruber (1818)",
      tempo_bpm: 66,
      time_signature: "6/8",
      key_signature: "C Major",
      backing_style: "warm_pad",
      cover_image: "/songs/s2.jpg",
      collection_slugs: ["seasonal-folk-challenge", "beginner-essentials"],
      tags: ["silent-night", "holiday", "6-8", "beginner"],
      rating: 4.9,
      is_new: false,
      is_featured: false,
      buildXml: () => buildScoreXml({
        title: "Silent Night (Stille Nacht)",
        composer: "Franz Xaver Gruber",
        keySignature: "C Major",
        timeSignature: "6/8",
        bpm: 66,
        measures: [
          { rh: [evNote("G4",3), evNote("A4",1), evNote("G4",2), evNote("E4",6)], lh: [evNote(["C3","G3","C4"], 12)] },
          { rh: [evNote("G4",3), evNote("A4",1), evNote("G4",2), evNote("E4",6)], lh: [evNote(["C3","G3","C4"], 12)] },
          { rh: [evNote("D5",4), evNote("D5",2), evNote("B4",6)], lh: [evNote(["G2","G3","B3"], 12)] },
          { rh: [evNote("C5",4), evNote("C5",2), evNote("G4",6)], lh: [evNote(["C3","G3","C4"], 12)] },
          { rh: [evNote("A4",4), evNote("A4",2), evNote("C5",3), evNote("B4",1), evNote("A4",2)], lh: [evNote(["F2","F3","A3"], 12)] },
          { rh: [evNote("G4",3), evNote("A4",1), evNote("G4",2), evNote("E4",6)], lh: [evNote(["C3","G3","C4"], 12)] },
          { rh: [evNote("D5",4), evNote("D5",2), evNote("F5",3), evNote("D5",1), evNote("B4",2)], lh: [evNote(["G2","F3","B3"], 12)] },
          { rh: [evNote("C5",6), evNote("E5",6)], lh: [evNote(["C3","G3","C4"], 12)] },
          { rh: [evNote("C5",3), evNote("G4",1), evNote("E4",2), evNote("G4",3), evNote("F4",1), evNote("D4",2)], lh: [evNote(["C3","G3"], 6), evNote(["G2","G3"], 6)] },
          { rh: [evNote("C4",12)], lh: [evNote(["C3","E3","G3"], 12)] },
        ],
      }),
    },

    // 23. Jingle Bells
    {
      slug: "jingle-bells-pierpont",
      title: "Jingle Bells",
      subtitle: "Joyful One-Horse Open Sleigh Chorus",
      composer: "James Lord Pierpont",
      arranger: "Keynata Solo Piano",
      genre: "seasonal",
      difficulty_level: 2,
      difficulty_tier: "beginner",
      access_tier: "free",
      public_domain_source: "Public Domain — James Lord Pierpont (1857)",
      tempo_bpm: 120,
      time_signature: "4/4",
      key_signature: "C Major",
      backing_style: "classical",
      cover_image: "/songs/s3.jpg",
      collection_slugs: ["seasonal-folk-challenge", "beginner-essentials"],
      tags: ["jingle-bells", "holiday", "c-major", "beginner"],
      rating: 4.8,
      is_new: false,
      is_featured: false,
      buildXml: () => buildScoreXml({
        title: "Jingle Bells",
        composer: "James Lord Pierpont",
        keySignature: "C Major",
        timeSignature: "4/4",
        bpm: 120,
        measures: [
          { rh: [evNote("E4",4), evNote("E4",4), evNote("E4",8)], lh: [evNote(["C3","G3"],16)] },
          { rh: [evNote("E4",4), evNote("E4",4), evNote("E4",8)], lh: [evNote(["C3","G3"],16)] },
          { rh: [evNote("E4",4), evNote("G4",4), evNote("C4",6), evNote("D4",2)], lh: [evNote(["C3","G3"],16)] },
          { rh: [evNote("E4",16)], lh: [evNote(["C3","E3","G3"],16)] },
          { rh: [evNote("F4",4), evNote("F4",4), evNote("F4",6), evNote("F4",2)], lh: [evNote(["F3","A3"],16)] },
          { rh: [evNote("F4",4), evNote("E4",4), evNote("E4",4), evNote("E4",2), evNote("E4",2)], lh: [evNote(["C3","G3"],16)] },
          { rh: [evNote("E4",4), evNote("D4",4), evNote("D4",4), evNote("E4",4)], lh: [evNote(["D3","F#3","A3"],16)] },
          { rh: [evNote("D4",8), evNote("G4",8)], lh: [evNote(["G2","B2","D3"],16)] },
          { rh: [evNote("E4",4), evNote("E4",4), evNote("E4",8)], lh: [evNote(["C3","G3"],16)] },
          { rh: [evNote("E4",4), evNote("E4",4), evNote("E4",8)], lh: [evNote(["C3","G3"],16)] },
          { rh: [evNote("E4",4), evNote("G4",4), evNote("C4",6), evNote("D4",2)], lh: [evNote(["C3","G3"],16)] },
          { rh: [evNote("E4",16)], lh: [evNote(["C3","G3"],16)] },
          { rh: [evNote("F4",4), evNote("F4",4), evNote("F4",6), evNote("F4",2)], lh: [evNote(["F3","A3"],16)] },
          { rh: [evNote("F4",4), evNote("E4",4), evNote("E4",4), evNote("E4",2), evNote("E4",2)], lh: [evNote(["C3","G3"],16)] },
          { rh: [evNote("G4",4), evNote("G4",4), evNote("F4",4), evNote("D4",4)], lh: [evNote(["G2","B2","F3"],16)] },
          { rh: [evNote("C4",16)], lh: [evNote(["C3","E3","G3"],16)] },
        ],
      }),
    },

    // 24. Hanon Study No. 1
    {
      slug: "hanon-virtuoso-study-no-1",
      title: "The Virtuoso Pianist — Study No. 1",
      subtitle: "Independence & Strength of Fingers 4 and 5",
      composer: "Charles-Louis Hanon",
      arranger: "Original Study",
      genre: "etude_technique",
      difficulty_level: 7,
      difficulty_tier: "intermediate",
      access_tier: "paid",
      public_domain_source: "Public Domain — C.L. Hanon, Le Pianiste Virtuose (1873)",
      tempo_bpm: 100,
      time_signature: "2/4",
      key_signature: "C Major",
      backing_style: "metronome_only",
      cover_image: "/songs/s4.jpg",
      collection_slugs: ["czerny-hanon-etudes", "scale-ninja"],
      tags: ["hanon", "etude", "finger-strength", "16th-notes"],
      rating: 4.8,
      is_new: false,
      is_featured: false,
      buildXml: () => buildScoreXml({
        title: "The Virtuoso Pianist — Study No. 1",
        composer: "Charles-Louis Hanon",
        keySignature: "C Major",
        timeSignature: "2/4",
        bpm: 100,
        measures: [
          { rh: ["C4","E4","F4","G4","A4","G4","F4","E4"].map((n) => evNote(n,1)), lh: ["C3","E3","F3","G3","A3","G3","F3","E3"].map((n) => evNote(n,1)) },
          { rh: ["D4","F4","G4","A4","B4","A4","G4","F4"].map((n) => evNote(n,1)), lh: ["D3","F3","G3","A3","B3","A3","G3","F3"].map((n) => evNote(n,1)) },
          { rh: ["E4","G4","A4","B4","C5","B4","A4","G4"].map((n) => evNote(n,1)), lh: ["E3","G3","A3","B3","C4","B3","A3","G3"].map((n) => evNote(n,1)) },
          { rh: ["F4","A4","B4","C5","D5","C5","B4","A4"].map((n) => evNote(n,1)), lh: ["F3","A3","B3","C4","D4","C4","B3","A3"].map((n) => evNote(n,1)) },
          { rh: ["G4","B4","C5","D5","E5","D5","C5","B4"].map((n) => evNote(n,1)), lh: ["G3","B3","C4","D4","E4","D4","C4","B3"].map((n) => evNote(n,1)) },
          { rh: ["G5","E5","D5","C5","B4","C5","D5","E5"].map((n) => evNote(n,1)), lh: ["G4","E4","D4","C4","B3","C4","D4","E4"].map((n) => evNote(n,1)) },
          { rh: ["F5","D5","C5","B4","A4","B4","C5","D5"].map((n) => evNote(n,1)), lh: ["F4","D4","C4","B3","A3","B3","C4","D4"].map((n) => evNote(n,1)) },
          { rh: ["E5","C5","B4","A4","G4","A4","B4","C5"].map((n) => evNote(n,1)), lh: ["E4","C4","B3","A3","G3","A3","B3","C4"].map((n) => evNote(n,1)) },
          { rh: ["D5","B4","A4","G4","F4","G4","A4","B4"].map((n) => evNote(n,1)), lh: ["D4","B3","A3","G3","F3","G3","A3","B3"].map((n) => evNote(n,1)) },
          { rh: [evNote(["C4","E4","G4","C5"], 8)], lh: [evNote(["C3","G3","C4"], 8)] },
        ],
      }),
    },

    // 25. Scale Ninja: C-G-D Sprint
    {
      slug: "scale-ninja-c-g-d-sprint",
      title: "Scale Ninja: C–G–D Major Sprint",
      subtitle: "Modulating Speed & Accuracy Challenge",
      composer: "Keynata Conservatory",
      arranger: "Keynata Scale Ninja Series",
      genre: "etude_technique",
      difficulty_level: 6,
      difficulty_tier: "intermediate",
      access_tier: "free",
      public_domain_source: "Public Domain — Keynata Original Pedagogy",
      tempo_bpm: 120,
      time_signature: "4/4",
      key_signature: "C Major",
      backing_style: "classical",
      cover_image: "/songs/s5.jpg",
      collection_slugs: ["scale-ninja", "czerny-hanon-etudes"],
      tags: ["scale-ninja", "scales", "arpeggios", "sprint"],
      rating: 4.8,
      is_new: true,
      is_featured: true,
      buildXml: () => buildScoreXml({
        title: "Scale Ninja: C–G–D Major Sprint",
        composer: "Keynata Conservatory",
        keySignature: "C Major",
        timeSignature: "4/4",
        bpm: 120,
        measures: [
          { rh: ["C4","D4","E4","F4","G4","A4","B4","C5"].map((n) => evNote(n,2)), lh: ["C3","D3","E3","F3","G3","A3","B3","C4"].map((n) => evNote(n,2)) },
          { rh: ["C5","B4","A4","G4","F4","E4","D4","C4"].map((n) => evNote(n,2)), lh: ["C4","B3","A3","G3","F3","E3","D3","C3"].map((n) => evNote(n,2)) },
          { rh: ["G4","A4","B4","C5","D5","E5","F#5","G5"].map((n) => evNote(n,2)), lh: ["G3","A3","B3","C4","D4","E4","F#4","G4"].map((n) => evNote(n,2)) },
          { rh: ["G5","F#5","E5","D5","C5","B4","A4","G4"].map((n) => evNote(n,2)), lh: ["G4","F#4","E4","D4","C4","B3","A3","G3"].map((n) => evNote(n,2)) },
          { rh: ["D4","E4","F#4","G4","A4","B4","C#5","D5"].map((n) => evNote(n,2)), lh: ["D3","E3","F#3","G3","A3","B3","C#4","D4"].map((n) => evNote(n,2)) },
          { rh: ["D5","C#5","B4","A4","G4","F#4","E4","D4"].map((n) => evNote(n,2)), lh: ["D4","C#4","B3","A3","G3","F#3","E3","D3"].map((n) => evNote(n,2)) },
          { rh: [evNote(["C4","E4","G4"],4), evNote(["G4","B4","D5"],4), evNote(["D4","F#4","A4"],4), evNote(["G4","B4","D5"],4)], lh: [evNote("C3",4), evNote("G3",4), evNote("D3",4), evNote("G2",4)] },
          { rh: [evNote(["C4","E4","G4","C5"], 16)], lh: [evNote(["C3","G3","C4"], 16)] },
        ],
      }),
    },

    // 26. Sight-Reading Samurai Level 1
    {
      slug: "sight-reading-samurai-level-1",
      title: "Sight-Reading Samurai: Level 1 Etude",
      subtitle: "Stepwise & Skip Reflex Drill in C Major",
      composer: "Keynata Conservatory",
      arranger: "Sight-Reading Samurai Series",
      genre: "sight_reading",
      difficulty_level: 2,
      difficulty_tier: "beginner",
      access_tier: "free",
      public_domain_source: "Public Domain — Keynata Original Pedagogy",
      tempo_bpm: 84,
      time_signature: "4/4",
      key_signature: "C Major",
      backing_style: "metronome_only",
      cover_image: "/songs/s1.jpg",
      collection_slugs: ["sight-reading-samurai", "beginner-essentials"],
      tags: ["sight-reading", "sasr", "samurai", "beginner"],
      rating: 4.8,
      is_new: true,
      is_featured: false,
      buildXml: () => buildScoreXml({
        title: "Sight-Reading Samurai: Level 1 Etude",
        composer: "Keynata Conservatory",
        keySignature: "C Major",
        timeSignature: "4/4",
        bpm: 84,
        measures: [
          { rh: [evNote("C4",4), evNote("E4",4), evNote("G4",4), evNote("E4",4)], lh: [evNote("C3",8), evNote("G3",8)] },
          { rh: [evNote("F4",4), evNote("D4",4), evNote("E4",8)], lh: [evNote("F3",8), evNote("C3",8)] },
          { rh: [evNote("G4",4), evNote("F4",4), evNote("E4",4), evNote("D4",4)], lh: [evNote("G3",8), evNote("G2",8)] },
          { rh: [evNote("C4",8), evRest(8)], lh: [evNote("C3",4), evNote("E3",4), evNote("G3",8)] },
          { rh: [evRest(8), evNote("E4",4), evNote("G4",4)], lh: [evNote("C3",4), evNote("D3",4), evNote("E3",8)] },
          { rh: [evNote("F4",4), evNote("E4",4), evNote("D4",4), evNote("F4",4)], lh: [evNote("D3",8), evNote("G3",8)] },
          { rh: [evNote("E4",4), evNote("C4",4), evNote("D4",4), evNote("D4",4)], lh: [evNote("C3",8), evNote("G2",8)] },
          { rh: [evNote("C4",16)], lh: [evNote(["C3","G3"], 16)] },
        ],
      }),
    },

    // 27. Sight-Reading Samurai Level 2
    {
      slug: "sight-reading-samurai-level-2",
      title: "Sight-Reading Samurai: Level 2 Etude",
      subtitle: "G Major Waltz & Dotted Rhythms at Sight",
      composer: "Keynata Conservatory",
      arranger: "Sight-Reading Samurai Series",
      genre: "sight_reading",
      difficulty_level: 5,
      difficulty_tier: "beginner",
      access_tier: "paid",
      public_domain_source: "Public Domain — Keynata Original Pedagogy",
      tempo_bpm: 92,
      time_signature: "3/4",
      key_signature: "G Major",
      backing_style: "metronome_only",
      cover_image: "/songs/s2.jpg",
      collection_slugs: ["sight-reading-samurai"],
      tags: ["sight-reading", "sasr", "g-major", "waltz"],
      rating: 4.8,
      is_new: true,
      is_featured: false,
      buildXml: () => composeProgressedPiece({
        title: "Sight-Reading Samurai: Level 2 Etude",
        composer: "Keynata Conservatory",
        keySignature: "G Major",
        timeSignature: "3/4",
        bpm: 92,
        measureCount: 10,
        progression: [0,3,4,0,5,1,4,0,3,0],
        rhStyle: "dotted_lyrical",
        lhStyle: "waltz",
      }),
    },

    // 28. Sight-Reading Samurai Level 3
    {
      slug: "sight-reading-samurai-level-3",
      title: "Sight-Reading Samurai: Level 3 Etude",
      subtitle: "D Minor Counterpoint & Broken Harmony Challenge",
      composer: "Keynata Conservatory",
      arranger: "Sight-Reading Samurai Series",
      genre: "sight_reading",
      difficulty_level: 9,
      difficulty_tier: "intermediate",
      access_tier: "paid",
      public_domain_source: "Public Domain — Keynata Original Pedagogy",
      tempo_bpm: 100,
      time_signature: "4/4",
      key_signature: "D Minor",
      backing_style: "metronome_only",
      cover_image: "/songs/s3.jpg",
      collection_slugs: ["sight-reading-samurai"],
      tags: ["sight-reading", "sasr", "d-minor", "intermediate"],
      rating: 4.9,
      is_new: true,
      is_featured: false,
      buildXml: () => composeProgressedPiece({
        title: "Sight-Reading Samurai: Level 3 Etude",
        composer: "Keynata Conservatory",
        keySignature: "D Minor",
        timeSignature: "4/4",
        bpm: 100,
        measureCount: 10,
        progression: [0,3,4,0,5,1,4,0,4,0],
        rhStyle: "eighth_flow",
        lhStyle: "alberti",
      }),
    },
  ];

  // Generate all 28 .musicxml files cleanly on disk
  const generatedSongs = specs.map((s, idx) => {
    const xml = s.buildXml();
    const relUrl = `/musicxml/library/${s.slug}.musicxml`;
    writeFileEnsuringDir(path.join(PUBLIC_DIR, relUrl), xml);
    const measuresCount = (xml.match(/<measure\s+number=/g) || []).length;
    const durationSec = Math.max(25, Math.round((measuresCount * 4 * 60) / s.tempo_bpm));

    return {
      id: uuidFor("22222222", 100 + idx + 1),
      slug: s.slug,
      title: s.title,
      subtitle: s.subtitle,
      composer: s.composer,
      arranger: s.arranger,
      genre: s.genre,
      difficulty_level: s.difficulty_level,
      difficulty_tier: s.difficulty_tier,
      access_tier: s.access_tier,
      license_type: "public_domain",
      public_domain_source: s.public_domain_source,
      musicxml_url: relUrl,
      musicxml_content: null,
      tempo_bpm: s.tempo_bpm,
      time_signature: s.time_signature,
      key_signature: s.key_signature,
      measures_count: measuresCount,
      duration_sec: durationSec,
      video_url: null,
      backing_style: s.backing_style,
      cover_image: s.cover_image,
      collection_slugs: s.collection_slugs,
      tags: s.tags,
      external_source_id: null,
      rating: s.rating,
      is_new: s.is_new,
      is_featured: s.is_featured,
      published: true,
    };
  });

  // 15 existing verified .mxl files in public/library/ with 100% accurate metadata
  const existingMxlSongs = [
    {
      id: uuidFor("22222222", 1),
      slug: "arabesque-no-1-in-e-major-debussy",
      title: "Arabesque No. 1 in E Major, L. 66",
      subtitle: "Deux Arabesques — Andantino con moto",
      composer: "Claude Debussy",
      arranger: "Original Piano Score",
      genre: "romantic",
      difficulty_level: 13,
      difficulty_tier: "advanced",
      access_tier: "paid",
      license_type: "public_domain",
      public_domain_source: "Public Domain — Claude Debussy, L. 66 (1888)",
      musicxml_url: "/library/Arabesque_L._66_No._1_in_E_Major.mxl",
      musicxml_content: null,
      tempo_bpm: 120,
      time_signature: "4/4",
      key_signature: "E Major",
      measures_count: 107,
      duration_sec: 214,
      video_url: null,
      backing_style: "warm_pad",
      cover_image: "/songs/s1.jpg",
      collection_slugs: ["romantic-nocturnes", "classical-masters"],
      tags: ["debussy", "arabesque", "e-major", "impressionist"],
      external_source_id: null,
      rating: 4.9,
      is_new: false,
      is_featured: true,
      published: true,
    },
    {
      id: uuidFor("22222222", 2),
      slug: "ave-maria-d839-schubert",
      title: "Ave Maria, D. 839 (Ellens Gesang III)",
      subtitle: "Solo Piano Transcription",
      composer: "Franz Schubert",
      arranger: "Solo Piano Arrangement",
      genre: "romantic",
      difficulty_level: 9,
      difficulty_tier: "intermediate",
      access_tier: "paid",
      license_type: "public_domain",
      public_domain_source: "Public Domain — Franz Schubert, Op. 52 No. 6 (1825)",
      musicxml_url: "/library/Ave_Maria_D839_-_Schubert_-_Solo_Piano_Arrg..mxl",
      musicxml_content: null,
      tempo_bpm: 40,
      time_signature: "4/4",
      key_signature: "Bb Major",
      measures_count: 17,
      duration_sec: 102,
      video_url: null,
      backing_style: "warm_pad",
      cover_image: "/songs/s2.jpg",
      collection_slugs: ["romantic-nocturnes", "classical-masters"],
      tags: ["schubert", "ave-maria", "bb-major", "lyrical"],
      external_source_id: null,
      rating: 4.8,
      is_new: false,
      is_featured: true,
      published: true,
    },
    {
      id: uuidFor("22222222", 3),
      slug: "minuet-in-g-major-bwv-anh-114-bach",
      title: "Minuet in G Major, BWV Anh. 114",
      subtitle: "Notebook for Anna Magdalena Bach",
      composer: "Christian Petzold / J.S. Bach",
      arranger: "Urtext Edition",
      genre: "baroque",
      difficulty_level: 6,
      difficulty_tier: "intermediate",
      access_tier: "free",
      license_type: "public_domain",
      public_domain_source: "Public Domain — Notebook for Anna Magdalena Bach (1725)",
      musicxml_url: "/library/Bach_Minuet_in_G_Major_BWV_Anh._114.mxl",
      musicxml_content: null,
      tempo_bpm: 126,
      time_signature: "3/4",
      key_signature: "G Major",
      measures_count: 32,
      duration_sec: 46,
      video_url: null,
      backing_style: "classical",
      cover_image: "/songs/s3.jpg",
      collection_slugs: ["classical-masters", "beginner-essentials"],
      tags: ["bach", "petzold", "minuet-in-g", "baroque"],
      external_source_id: null,
      rating: 4.9,
      is_new: false,
      is_featured: true,
      published: true,
    },
    {
      id: uuidFor("22222222", 4),
      slug: "toccata-and-fugue-in-d-minor-bwv-565-bach",
      title: "Toccata and Fugue in D Minor, BWV 565",
      subtitle: "Solo Piano Transcription",
      composer: "Johann Sebastian Bach",
      arranger: "Solo Piano Arrangement",
      genre: "baroque",
      difficulty_level: 15,
      difficulty_tier: "advanced",
      access_tier: "paid",
      license_type: "public_domain",
      public_domain_source: "Public Domain — J.S. Bach, BWV 565 (c. 1704)",
      musicxml_url: "/library/Bach_Toccata_and_Fugue_in_D_Minor_Piano_solo.mxl",
      musicxml_content: null,
      tempo_bpm: 60,
      time_signature: "4/4",
      key_signature: "D Minor",
      measures_count: 143,
      duration_sec: 572,
      video_url: null,
      backing_style: "classical",
      cover_image: "/songs/s4.jpg",
      collection_slugs: ["classical-masters"],
      tags: ["bach", "toccata", "d-minor", "virtuoso"],
      external_source_id: null,
      rating: 4.9,
      is_new: false,
      is_featured: true,
      published: true,
    },
    {
      id: uuidFor("22222222", 5),
      slug: "symphony-no-5-1st-movement-beethoven",
      title: "Symphony No. 5 in C Minor, Op. 67 (1st Movement)",
      subtitle: "Allegro con brio — Solo Piano Transcription",
      composer: "Ludwig van Beethoven",
      arranger: "Solo Piano Transcription",
      genre: "classical",
      difficulty_level: 14,
      difficulty_tier: "advanced",
      access_tier: "paid",
      license_type: "public_domain",
      public_domain_source: "Public Domain — Ludwig van Beethoven, Op. 67 (1808)",
      musicxml_url: "/library/Beethoven_Symphony_No._5_1st_movement_Piano_solo.mxl",
      musicxml_content: null,
      tempo_bpm: 164,
      time_signature: "2/4",
      key_signature: "C Minor",
      measures_count: 505,
      duration_sec: 370,
      video_url: null,
      backing_style: "classical",
      cover_image: "/songs/s5.jpg",
      collection_slugs: ["classical-masters"],
      tags: ["beethoven", "symphony-5", "c-minor", "orchestral-piano"],
      external_source_id: null,
      rating: 4.8,
      is_new: false,
      is_featured: false,
      published: true,
    },
    {
      id: uuidFor("22222222", 6),
      slug: "symphony-no-9-op-125-beethoven",
      title: "Symphony No. 9 in D Minor, Op. 125 (Full Score)",
      subtitle: "Choral Symphony Complete Score",
      composer: "Ludwig van Beethoven",
      arranger: "Full Edition",
      genre: "classical",
      difficulty_level: 16,
      difficulty_tier: "professional",
      access_tier: "paid",
      license_type: "public_domain",
      public_domain_source: "Public Domain — Ludwig van Beethoven, Op. 125 (1824)",
      musicxml_url: "/library/beethoven-symphony-no-9-op-125.mxl",
      musicxml_content: null,
      tempo_bpm: 88,
      time_signature: "2/4",
      key_signature: "D Minor",
      measures_count: 2617,
      duration_sec: 3568,
      video_url: null,
      backing_style: "classical",
      cover_image: "/songs/s1.jpg",
      collection_slugs: ["classical-masters"],
      tags: ["beethoven", "symphony-9", "full-score", "d-minor"],
      external_source_id: null,
      rating: 4.7,
      is_new: false,
      is_featured: false,
      published: true,
    },
    {
      id: uuidFor("22222222", 7),
      slug: "bella-ciao-traditional-piano",
      title: "Bella Ciao (Traditional Piano)",
      subtitle: "Italian Traditional Folk Melody",
      composer: "Traditional Italian Folk",
      arranger: "Easy Solo Piano",
      genre: "folk_traditional",
      difficulty_level: 5,
      difficulty_tier: "beginner",
      access_tier: "free",
      license_type: "public_domain",
      public_domain_source: "Public Domain — Traditional Italian Folk Song",
      musicxml_url: "/library/Bella_Ciao.mxl",
      musicxml_content: null,
      tempo_bpm: 120,
      time_signature: "4/4",
      key_signature: "E Minor",
      measures_count: 38,
      duration_sec: 76,
      video_url: null,
      backing_style: "classical",
      cover_image: "/songs/s2.jpg",
      collection_slugs: ["seasonal-folk-challenge", "beginner-essentials"],
      tags: ["bella-ciao", "italian-folk", "e-minor"],
      external_source_id: null,
      rating: 4.8,
      is_new: false,
      is_featured: false,
      published: true,
    },
    {
      id: uuidFor("22222222", 8),
      slug: "bella-ciao-concert-arrangement",
      title: "Bella Ciao (Concert Arrangement)",
      subtitle: "Driving Solo Piano Version",
      composer: "Traditional Italian Folk",
      arranger: "Intermediate Solo Piano",
      genre: "folk_traditional",
      difficulty_level: 8,
      difficulty_tier: "intermediate",
      access_tier: "free",
      license_type: "public_domain",
      public_domain_source: "Public Domain — Traditional Italian Folk Song",
      musicxml_url: "/library/Bella_Ciao_-_La_Casa_de_Papel.mxl",
      musicxml_content: null,
      tempo_bpm: 136,
      time_signature: "4/4",
      key_signature: "A Minor",
      measures_count: 74,
      duration_sec: 131,
      video_url: null,
      backing_style: "classical",
      cover_image: "/songs/s3.jpg",
      collection_slugs: ["seasonal-folk-challenge"],
      tags: ["bella-ciao", "a-minor", "arrangement"],
      external_source_id: null,
      rating: 4.9,
      is_new: true,
      is_featured: true,
      published: true,
    },
    {
      id: uuidFor("22222222", 9),
      slug: "canon-in-d-major-pachelbel",
      title: "Canon in D Major, P. 37",
      subtitle: "Complete Piano Solo Concert Arrangement",
      composer: "Johann Pachelbel",
      arranger: "Solo Piano Transcription",
      genre: "baroque",
      difficulty_level: 10,
      difficulty_tier: "intermediate",
      access_tier: "paid",
      license_type: "public_domain",
      public_domain_source: "Public Domain — Johann Pachelbel, P. 37 (c. 1680)",
      musicxml_url: "/library/Canon_in_D.mxl",
      musicxml_content: null,
      tempo_bpm: 100,
      time_signature: "4/4",
      key_signature: "D Major",
      measures_count: 102,
      duration_sec: 245,
      video_url: null,
      backing_style: "classical",
      cover_image: "/songs/s4.jpg",
      collection_slugs: ["classical-masters"],
      tags: ["pachelbel", "canon-in-d", "d-major", "baroque"],
      external_source_id: null,
      rating: 4.9,
      is_new: false,
      is_featured: true,
      published: true,
    },
    {
      id: uuidFor("22222222", 10),
      slug: "canon-in-d-lyrical-piano",
      title: "Canon in D Major (Lyrical Solo Piano)",
      subtitle: "Flowing Intermediate Edition",
      composer: "Johann Pachelbel",
      arranger: "Solo Piano Arrangement",
      genre: "baroque",
      difficulty_level: 8,
      difficulty_tier: "intermediate",
      access_tier: "free",
      license_type: "public_domain",
      public_domain_source: "Public Domain — Johann Pachelbel, P. 37 (c. 1680)",
      musicxml_url: "/library/Canon_in_D_3.mxl",
      musicxml_content: null,
      tempo_bpm: 70,
      time_signature: "4/4",
      key_signature: "D Major",
      measures_count: 53,
      duration_sec: 182,
      video_url: null,
      backing_style: "warm_pad",
      cover_image: "/songs/s5.jpg",
      collection_slugs: ["classical-masters"],
      tags: ["pachelbel", "canon-in-d", "intermediate"],
      external_source_id: null,
      rating: 4.8,
      is_new: false,
      is_featured: false,
      published: true,
    },
    {
      id: uuidFor("22222222", 11),
      slug: "canon-in-d-easy-piano",
      title: "Canon in D Major (Easy Piano)",
      subtitle: "Accessible Beginner/Early-Intermediate Arrangement",
      composer: "Johann Pachelbel",
      arranger: "Easy Piano",
      genre: "baroque",
      difficulty_level: 4,
      difficulty_tier: "beginner",
      access_tier: "free",
      license_type: "public_domain",
      public_domain_source: "Public Domain — Johann Pachelbel, P. 37 (c. 1680)",
      musicxml_url: "/library/Canon_in_D_easy.mxl",
      musicxml_content: null,
      tempo_bpm: 100,
      time_signature: "4/4",
      key_signature: "D Major",
      measures_count: 49,
      duration_sec: 118,
      video_url: null,
      backing_style: "classical",
      cover_image: "/songs/s1.jpg",
      collection_slugs: ["beginner-essentials", "classical-masters"],
      tags: ["pachelbel", "canon-in-d", "easy-piano"],
      external_source_id: null,
      rating: 4.9,
      is_new: false,
      is_featured: true,
      published: true,
    },
    {
      id: uuidFor("22222222", 12),
      slug: "carol-of-the-bells-concert",
      title: "Carol of the Bells (Shchedryk)",
      subtitle: "Brisk 3/4 Ostinato Concert Arrangement",
      composer: "Mykola Leontovych",
      arranger: "Will Ross Piano Solo",
      genre: "seasonal",
      difficulty_level: 10,
      difficulty_tier: "intermediate",
      access_tier: "free",
      license_type: "public_domain",
      public_domain_source: "Public Domain — Mykola Leontovych, Shchedryk (1916)",
      musicxml_url: "/library/Carol_of_the_Bells.mxl",
      musicxml_content: null,
      tempo_bpm: 180,
      time_signature: "3/4",
      key_signature: "D Minor",
      measures_count: 65,
      duration_sec: 65,
      video_url: null,
      backing_style: "classical",
      cover_image: "/songs/s2.jpg",
      collection_slugs: ["seasonal-folk-challenge"],
      tags: ["carol-of-the-bells", "shchedryk", "holiday", "3-4"],
      external_source_id: null,
      rating: 4.9,
      is_new: true,
      is_featured: true,
      published: true,
    },
    {
      id: uuidFor("22222222", 13),
      slug: "carol-of-the-bells-easy-piano",
      title: "Carol of the Bells (Easy Piano)",
      subtitle: "Beginner-Friendly A Minor Arrangement",
      composer: "Mykola Leontovych",
      arranger: "Easy Piano",
      genre: "seasonal",
      difficulty_level: 4,
      difficulty_tier: "beginner",
      access_tier: "free",
      license_type: "public_domain",
      public_domain_source: "Public Domain — Mykola Leontovych, Shchedryk (1916)",
      musicxml_url: "/library/Carol_of_the_Bells_easy_piano.mxl",
      musicxml_content: null,
      tempo_bpm: 132,
      time_signature: "3/4",
      key_signature: "A Minor",
      measures_count: 40,
      duration_sec: 55,
      video_url: null,
      backing_style: "classical",
      cover_image: "/songs/s3.jpg",
      collection_slugs: ["seasonal-folk-challenge", "beginner-essentials"],
      tags: ["carol-of-the-bells", "easy-piano", "holiday"],
      external_source_id: null,
      rating: 4.8,
      is_new: false,
      is_featured: false,
      published: true,
    },
    {
      id: uuidFor("22222222", 14),
      slug: "ballade-no-1-in-g-minor-op-23-chopin",
      title: "Ballade No. 1 in G Minor, Op. 23",
      subtitle: "Concert Virtuoso Masterpiece",
      composer: "Frédéric Chopin",
      arranger: "Original Piano Score",
      genre: "romantic",
      difficulty_level: 18,
      difficulty_tier: "professional",
      access_tier: "paid",
      license_type: "public_domain",
      public_domain_source: "Public Domain — Frédéric Chopin, Op. 23 (1836)",
      musicxml_url: "/library/Chopin_-_Ballade_no._1_in_G_minor_Op._23.mxl",
      musicxml_content: null,
      tempo_bpm: 68,
      time_signature: "4/4",
      key_signature: "G Minor",
      measures_count: 262,
      duration_sec: 540,
      video_url: null,
      backing_style: "warm_pad",
      cover_image: "/songs/s4.jpg",
      collection_slugs: ["romantic-nocturnes", "classical-masters"],
      tags: ["chopin", "ballade", "g-minor", "virtuoso"],
      external_source_id: null,
      rating: 5.0,
      is_new: false,
      is_featured: true,
      published: true,
    },
    {
      id: uuidFor("22222222", 15),
      slug: "nocturne-op-9-no-1-chopin",
      title: "Nocturne in B-Flat Minor, Op. 9 No. 1",
      subtitle: "Larghetto — Three Nocturnes",
      composer: "Frédéric Chopin",
      arranger: "Original Piano Score",
      genre: "romantic",
      difficulty_level: 16,
      difficulty_tier: "professional",
      access_tier: "paid",
      license_type: "public_domain",
      public_domain_source: "Public Domain — Frédéric Chopin, Op. 9 No. 1 (1832)",
      musicxml_url: "/library/Chopin_-_Nocturne_Op._9_No._1.mxl",
      musicxml_content: null,
      tempo_bpm: 116,
      time_signature: "6/4",
      key_signature: "Bb Minor",
      measures_count: 86,
      duration_sec: 266,
      video_url: null,
      backing_style: "warm_pad",
      cover_image: "/songs/s5.jpg",
      collection_slugs: ["romantic-nocturnes", "classical-masters"],
      tags: ["chopin", "nocturne", "bb-minor", "romantic"],
      external_source_id: null,
      rating: 4.9,
      is_new: false,
      is_featured: true,
      published: true,
    },
  ];

  const allSongs = [...generatedSongs, ...existingMxlSongs];
  const collections = buildLibraryCollections().map((col) => ({
    ...col,
    song_count: allSongs.filter((s) => s.collection_slugs.includes(col.slug)).length,
  }));

  return { collections, songs: allSongs };
}

// ---------------------------------------------------------------------------
// 8. File Utilities & Verification Runner
// ---------------------------------------------------------------------------

function writeFileEnsuringDir(filePath, contents) {
  fs.mkdirSync(path.dirname(filePath), { recursive: true });
  fs.writeFileSync(filePath, contents, "utf8");
}

function verifyAllReferencedAssets({ methodUnits, techniqueUnits, librarySongs }) {
  const checkedPaths = new Set();
  const errors = [];
  let musicxmlChecked = 0;
  let mxlChecked = 0;

  const verifyAsset = (relUrl, label) => {
    const clean = relUrl.startsWith("/") ? relUrl.slice(1) : relUrl;
    const abs = path.join(PUBLIC_DIR, clean);
    if (!fs.existsSync(abs)) {
      errors.push(`Missing file on disk: ${relUrl} (referenced by ${label})`);
      return;
    }
    if (checkedPaths.has(abs)) return;
    checkedPaths.add(abs);

    if (abs.endsWith(".musicxml") || abs.endsWith(".xml")) {
      const content = fs.readFileSync(abs, "utf8");
      if (!content.includes("<score-partwise")) {
        errors.push(`Missing <score-partwise> in ${relUrl}`);
      }
      const measures = content.match(/<measure\b[\s\S]*?<\/measure>/g) || [];
      if (measures.length === 0) {
        errors.push(`Zero measures in ${relUrl}`);
      }
      if (!/<pitch>/.test(content)) {
        errors.push(`Zero pitched notes in ${relUrl}`);
      }
      musicxmlChecked++;
    } else if (abs.endsWith(".mxl")) {
      const size = fs.statSync(abs).size;
      if (size < 100) errors.push(`Suspiciously small .mxl (${size}B): ${relUrl}`);
      mxlChecked++;
    }
  };

  for (const u of methodUnits) {
    for (const l of u.unitlessons) verifyAsset(l.file, `Method ${u.code}#${l.id}`);
  }
  for (const u of techniqueUnits) {
    for (const l of u.unitlessons) verifyAsset(l.file, `Technique ${u.code}#${l.id}`);
  }
  for (const s of librarySongs) {
    verifyAsset(s.musicxml_url, `Library ${s.slug}`);
  }

  if (errors.length > 0) {
    throw new Error(`Verification failed with ${errors.length} error(s):\n${errors.join("\n")}`);
  }

  return { musicxmlChecked, mxlChecked };
}

function main() {
  console.log("🎹 Generating Keynata MusicXML 3.1 Catalog & Curriculum...");

  const { units: methodUnits, topLessons } = buildMethodCatalog();
  const techniqueUnits = buildTechniqueCatalog();
  const librarySeed = buildPublicDomainScores();

  writeFileEnsuringDir(
    path.join(PUBLIC_DIR, "unitLessonsData2.json"),
    JSON.stringify({ Lessons: methodUnits }, null, 2) + "\n"
  );
  writeFileEnsuringDir(
    path.join(PUBLIC_DIR, "topLessons.json"),
    JSON.stringify({ topLessons }, null, 2) + "\n"
  );
  writeFileEnsuringDir(
    path.join(PUBLIC_DIR, "techniques.json"),
    JSON.stringify({ Techniques: techniqueUnits }, null, 2) + "\n"
  );
  writeFileEnsuringDir(
    path.join(PUBLIC_DIR, "library-seed.json"),
    JSON.stringify(librarySeed, null, 2) + "\n"
  );

  const stats = verifyAllReferencedAssets({
    methodUnits,
    techniqueUnits,
    librarySongs: librarySeed.songs,
  });

  const methodTotal = methodUnits.reduce((a, u) => a + u.unitlessons.length, 0);
  const techTotal = techniqueUnits.reduce((a, u) => a + u.unitlessons.length, 0);
  const freeCount = librarySeed.songs.filter((s) => s.access_tier === "free").length;
  const paidCount = librarySeed.songs.filter((s) => s.access_tier === "paid").length;

  console.log(`✅ Method: ${methodUnits.length} units, ${methodTotal} lessons`);
  console.log(`✅ Technique: ${techniqueUnits.length} units, ${techTotal} exercises`);
  console.log(`✅ Library: ${librarySeed.collections.length} collections, ${librarySeed.songs.length} pieces (${freeCount} free / ${paidCount} paid)`);
  console.log(`✅ Verified ${stats.musicxmlChecked} .musicxml files and ${stats.mxlChecked} .mxl files on disk (0 errors).`);
}

main();
