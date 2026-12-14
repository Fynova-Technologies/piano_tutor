import React, { useCallback } from "react";

type NoteEvent = { note: number; time: number };

type ConnectMidiDeviceProps = {
  isPlaying: boolean;
  captureChordGroup: (chord: NoteEvent[]) => void;
};

/**
 * Real-time unquantized WebMIDI listener.
 * Emits EVERY Note-On immediately at its exact arrival timestamp without
 * buffering or merging fast arpeggios/16th/32nd/64th notes into chords.
 */
export default function ConnectMidiDevice({
  isPlaying,
  captureChordGroup,
}: ConnectMidiDeviceProps) {
  const activeNotes = React.useRef<Map<number, number>>(new Map());

  const getMIDIMessage = useCallback(
    (midiMessage: WebMidi.MIDIMessageEvent) => {
      const [status, note, velocity] = midiMessage.data;
      const statusType = status & 0xf0;

      if (statusType === 0x80 || (statusType === 0x90 && velocity === 0)) {
        activeNotes.current.delete(note);
        return;
      }

      if (statusType === 0x90 && velocity > 0 && isPlaying) {
        if (!activeNotes.current.has(note)) {
          const now = performance.now();
          activeNotes.current.set(note, now);
          captureChordGroup([{ note, time: now }]);
        }
      }
    },
    [captureChordGroup, isPlaying],
  );

  return { getMIDIMessage };
}