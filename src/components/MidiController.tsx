"use client";

import React, { useEffect, useRef, useState } from "react";

export interface MidiControllerProps {
  onNotesChange?: (pressed: Set<string>) => void;
  onNoteOn?: (midi: number, velocity: number) => void;
  onNoteOff?: (midi: number) => void;
}

const NOTE_NAMES = [
  "C",
  "C#",
  "D",
  "D#",
  "E",
  "F",
  "F#",
  "G",
  "G#",
  "A",
  "A#",
  "B",
];

function midiToName(midi: number): string {
  const octave = Math.floor(midi / 12) - 1;
  return `${NOTE_NAMES[((midi % 12) + 12) % 12]}${octave}`;
}

export default function MidiController({
  onNotesChange,
  onNoteOn,
  onNoteOff,
}: MidiControllerProps) {
  const [status, setStatus] = useState<
    "checking" | "connected" | "disconnected" | "unsupported" | "denied"
  >("checking");
  const [deviceNames, setDeviceNames] = useState<string[]>([]);
  const pressedRef = useRef<Set<string>>(new Set());

  const callbacksRef = useRef({ onNotesChange, onNoteOn, onNoteOff });
  useEffect(() => {
    callbacksRef.current = { onNotesChange, onNoteOn, onNoteOff };
  }, [onNotesChange, onNoteOn, onNoteOff]);

  useEffect(() => {
    if (
      typeof navigator === "undefined" ||
      !("requestMIDIAccess" in navigator)
    ) {
      setStatus("unsupported");
      return;
    }

    let active = true;
    let midiAccess: MIDIAccess | null = null;
    const pressed = pressedRef.current;

    const handleMidiMessage = (event: MIDIMessageEvent) => {
      const data = event.data;
      if (!data || data.length < 2) return;
      const [rawStatus, note, velocity = 0] = data;
      const cmd = rawStatus & 0xf0;
      const noteName = midiToName(note);

      if (cmd === 0x90 && velocity > 0) {
        pressed.add(noteName);
        callbacksRef.current.onNoteOn?.(note, velocity);
        callbacksRef.current.onNotesChange?.(new Set(pressed));
      } else if (cmd === 0x80 || (cmd === 0x90 && velocity === 0)) {
        pressed.delete(noteName);
        callbacksRef.current.onNoteOff?.(note);
        callbacksRef.current.onNotesChange?.(new Set(pressed));
      }
    };

    const syncInputs = (access: MIDIAccess) => {
      const names: string[] = [];
      for (const input of access.inputs.values()) {
        if (input.state === "connected") {
          names.push(input.name || "MIDI Keyboard");
          input.onmidimessage = handleMidiMessage;
        } else {
          try {
            input.onmidimessage = null;
          } catch {
            /* ignore */
          }
        }
      }
      if (!active) return;
      setDeviceNames(names);
      setStatus(names.length > 0 ? "connected" : "disconnected");
    };

    navigator
      .requestMIDIAccess({ sysex: false })
      .then((access) => {
        if (!active) return;
        midiAccess = access;
        syncInputs(access);
        access.onstatechange = () => {
          if (active) syncInputs(access);
        };
      })
      .catch(() => {
        if (active) setStatus("denied");
      });

    return () => {
      active = false;
      pressed.clear();
      if (midiAccess) {
        for (const input of midiAccess.inputs.values()) {
          try {
            input.onmidimessage = null;
          } catch {
            /* ignore */
          }
        }
        midiAccess.onstatechange = null;
      }
    };
  }, []);

  return (
    <div className="inline-flex items-center gap-2 rounded-lg border border-gray-200 bg-white px-3 py-1.5 text-sm text-gray-700">
      <span
        className={`h-2 w-2 rounded-full ${
          status === "connected" ? "bg-green-500" : "bg-gray-400"
        }`}
      />
      {status === "connected" && (
        <span>MIDI Connected: {deviceNames.join(", ")}</span>
      )}
      {status === "disconnected" && <span>No MIDI device connected</span>}
      {status === "checking" && <span>Checking MIDI devices…</span>}
      {status === "unsupported" && <span>WebMIDI not supported</span>}
      {status === "denied" && <span>MIDI permission denied</span>}
    </div>
  );
}
