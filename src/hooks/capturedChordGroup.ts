import { useCallback } from "react";
type NoteEvent = { note: number; time: number };

type CaptureChordGroupProps = {
  sliderBeatRef: React.MutableRefObject<number>;
  getContinuousBeat?: () => number;
  getNoteY: (note: number, clef: "treble" | "middle" | "bass", systemIndex: number) => number;
  activeNotes: React.MutableRefObject<Map<number, number>>;
  setCapturedNotes: React.Dispatch<React.SetStateAction<
    {
      beat: number;
      notes: number[];
      x_position: number;
      y_position: number;
      systemIndex: 0 | 1;
    }[]
  >>;
  setKeysPositions: React.Dispatch<React.SetStateAction<{ [key: string]: [number, number, number][] }>>;
  getSliderXForBeat: (beat: number, timeSignature: { top: number }) => number;
  timeSignature: { top: number; bottom: number };
  getClefForNote: (note: number) => "treble" | "middle" | "bass";
};

export default function CaptureChordGroup({
  sliderBeatRef,
  getContinuousBeat,
  getNoteY,
  activeNotes,
  setCapturedNotes,
  setKeysPositions,
  getSliderXForBeat,
  timeSignature,
  getClefForNote,
}: CaptureChordGroupProps) {
    const captureChordGroup = useCallback((group: NoteEvent[]) => {
      if (group.length === 0) return;

      // Quantize to 16th-note grid (0.25 quarter) for quarter/whole-note 4/4 sheet drills
      const rawBeat = getContinuousBeat ? getContinuousBeat() : sliderBeatRef.current;
      const exactBeat = Math.round(Math.max(0, rawBeat) / 0.25) * 0.25;
      const x_absolute = getSliderXForBeat(exactBeat, timeSignature);
      const systemIndex: 0 | 1 = exactBeat < timeSignature.top * 4 ? 0 : 1;

      const newNotes = group.map((ev) => {
        const clef = getClefForNote(ev.note);
        const y = getNoteY(ev.note, clef, systemIndex);

        setKeysPositions((prevPos) => {
          const currentPositions = prevPos[ev.note] || [];
          const newPosition: [number, number, number] = [x_absolute, y, systemIndex];

          const alreadyExists = currentPositions.some(
            (pos) =>
              Math.abs(pos[0] - newPosition[0]) < 1.5 &&
              Math.abs(pos[1] - newPosition[1]) < 1.5 &&
              pos[2] === newPosition[2],
          );

          if (alreadyExists) return prevPos;

          return {
            ...prevPos,
            [ev.note]: [...currentPositions, newPosition],
          };
        });

        activeNotes.current.set(ev.note, exactBeat);
        return {
          beat: exactBeat,
          notes: [ev.note],
          x_position: x_absolute,
          y_position: y,
          systemIndex,
        };
      });

      setCapturedNotes((prev) => [...prev, ...newNotes]);
    }, [sliderBeatRef, getContinuousBeat, getSliderXForBeat, timeSignature, setCapturedNotes, getClefForNote, getNoteY, setKeysPositions, activeNotes]);
    
    return (captureChordGroup);
}