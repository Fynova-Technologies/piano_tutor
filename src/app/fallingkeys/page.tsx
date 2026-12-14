"use client";

import { useCallback, useEffect, useRef, useState } from "react";
import * as Tone from "tone";
import { Midi } from "@tonejs/midi";

const PPS = 120; // pixels per second

export default function FallingKeysCanvas() {
  const canvasRef = useRef<HTMLCanvasElement>(null);
  const midiRef = useRef<Midi | null>(null);
  const activeNotes = useRef<Set<number>>(new Set());
  const samplerRef = useRef<Tone.PolySynth | null>(null);
  const scheduledRef = useRef(false);
  const [isPlaying, setIsPlaying] = useState(false);

  /* ---------- Load MIDI ---------- */
  useEffect(() => {
    let cancelled = false;
    async function loadMidi() {
      try {
        const res = await fetch(
          "/songs/mxl/Eagles (The) — Hotel California (Solo Original) [MIDIfind.com].mid",
        );
        if (!res.ok || cancelled) return;
        const buffer = await res.arrayBuffer();
        if (!cancelled) {
          midiRef.current = new Midi(buffer);
          scheduledRef.current = false;
        }
      } catch {
        /* ignore fetch failures */
      }
    }
    void loadMidi();
    return () => {
      cancelled = true;
    };
  }, []);

  /* ---------- MIDI Keyboard ---------- */
  useEffect(() => {
    if (typeof navigator === "undefined" || !("requestMIDIAccess" in navigator)) {
      return;
    }
    let active = true;
    let accessRef: WebMidi.MIDIAccess | null = null;
    navigator
      .requestMIDIAccess()
      .then((access) => {
        if (!active) return;
        accessRef = access;
        access.inputs.forEach((input) => {
          input.onmidimessage = (e) => {
            const data = e.data;
            if (!data) return;
            const [status, note, velocity] = data;
            const cmd = status & 0xf0;
            if (cmd === 0x90 && velocity > 0) {
              activeNotes.current.add(note);
            } else if (cmd === 0x80 || (cmd === 0x90 && velocity === 0)) {
              activeNotes.current.delete(note);
            }
          };
        });
      })
      .catch(() => {
        /* ignore unsupported/denied MIDI */
      });

    return () => {
      active = false;
      accessRef?.inputs.forEach((input) => {
        try {
          input.onmidimessage = null;
        } catch {
          /* ignore */
        }
      });
    };
  }, []);

  const pause = useCallback(() => {
    try {
      Tone.getTransport().pause();
      samplerRef.current?.releaseAll();
    } catch {
      /* ignore */
    }
    setIsPlaying(false);
  }, []);

  const stopAndClean = useCallback(() => {
    try {
      const transport = Tone.getTransport();
      transport.stop();
      transport.cancel();
      samplerRef.current?.releaseAll();
    } catch {
      /* ignore */
    }
    scheduledRef.current = false;
    setIsPlaying(false);
  }, []);

  const stopAndCleanRef = useRef(stopAndClean);
  useEffect(() => {
    stopAndCleanRef.current = stopAndClean;
  }, [stopAndClean]);

  /* ---------- Audio + Unmount / Tab-Hide Cleanup ---------- */
  useEffect(() => {
    samplerRef.current = new Tone.PolySynth(Tone.Synth).toDestination();

    const onVisibility = () => {
      if (document.visibilityState === "hidden") pause();
    };
    document.addEventListener("visibilitychange", onVisibility);
    window.addEventListener("keynata:visibility-pause", pause);

    return () => {
      document.removeEventListener("visibilitychange", onVisibility);
      window.removeEventListener("keynata:visibility-pause", pause);
      stopAndClean();
      try {
        samplerRef.current?.dispose();
        samplerRef.current = null;
      } catch {
        /* ignore */
      }
    };
  }, [pause, stopAndClean]);

  /* ---------- Falling Keys Render Loop ---------- */
  useEffect(() => {
    const canvas = canvasRef.current;
    if (!canvas) return;
    const ctx = canvas.getContext("2d");
    if (!ctx) return;

    canvas.width = canvas.offsetWidth;
    canvas.height = canvas.offsetHeight;

    let rafId = 0;
    let active = true;

    function draw() {
      if (!active || !canvas || !ctx) return;
      ctx.clearRect(0, 0, canvas.width, canvas.height);

      const time = Tone.getTransport().seconds;
      const midi = midiRef.current;
      if (midi) {
        if (Tone.getTransport().state === "started" && time >= midi.duration + 0.2) {
          stopAndCleanRef.current();
          return;
        }
        const HIT_LINE = canvas.height - 40;
        midi.tracks.forEach((track) => {
          track.notes.forEach((note) => {
            const h = note.duration * PPS;
            const y = HIT_LINE - (note.time - time) * PPS - h;

            if (y + h < 0 || y > canvas.height) return;

            const x = ((note.midi - 21) / (108 - 21)) * canvas.width;

            ctx.fillStyle = activeNotes.current.has(note.midi) ? "lime" : "cyan";
            ctx.fillRect(x, y, 12, h);
          });
        });
      }

      rafId = requestAnimationFrame(draw);
    }

    rafId = requestAnimationFrame(draw);
    return () => {
      active = false;
      cancelAnimationFrame(rafId);
    };
  }, []);

  /* ---------- Playback ---------- */
  async function togglePlayPause() {
    if (isPlaying) {
      pause();
      return;
    }

    await Tone.start();
    const transport = Tone.getTransport();
    if (!scheduledRef.current) {
      transport.stop();
      transport.cancel();
      midiRef.current?.tracks.forEach((track) => {
        track.notes.forEach((note) => {
          transport.schedule((time) => {
            samplerRef.current?.triggerAttackRelease(
              Tone.Frequency(note.midi, "midi").toNote(),
              note.duration,
              time,
              note.velocity,
            );
          }, note.time);
        });
      });
      scheduledRef.current = true;
    }

    transport.start();
    setIsPlaying(true);
  }

  return (
    <div className="space-y-2 p-4">
      <canvas ref={canvasRef} className="w-full h-64 bg-black rounded" />
      <div className="flex items-center gap-2">
        <button
          onClick={() => void togglePlayPause()}
          className="px-4 py-2 bg-blue-600 text-white rounded"
        >
          {isPlaying ? "Pause MIDI" : "Play MIDI"}
        </button>
        <button
          onClick={stopAndClean}
          className="px-4 py-2 bg-gray-700 text-white rounded"
        >
          Stop
        </button>
      </div>
    </div>
  );
}
