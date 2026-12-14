"use client";

import { useCallback, useEffect, useRef, useState } from "react";
import { motion, AnimatePresence } from "motion/react";
import { X, Timer, CheckCircle2 } from "lucide-react";

type LatencyCalibrationDialogProps = {
  open: boolean;
  onClose: () => void;
  currentOffsetMs: number;
  onSave: (offsetMs: number) => void;
};

type Step = "intro" | "listening" | "result";

const BEAT_INTERVAL_MS = 600; // 100 BPM quarter-note pulse
const TARGET_TAPS = 4;

export function LatencyCalibrationDialog({
  open,
  onClose,
  currentOffsetMs,
  onSave,
}: LatencyCalibrationDialogProps) {
  const [step, setStep] = useState<Step>("intro");
  const [measuredMs, setMeasuredMs] = useState(0);
  const [tapOffsets, setTapOffsets] = useState<number[]>([]);
  const [beatPulse, setBeatPulse] = useState(false);

  const beatStartRef = useRef<number | null>(null);
  const beatIntervalRef = useRef<number | null>(null);
  const pulseTimeoutRef = useRef<number | null>(null);
  const autoFinishTimeoutRef = useRef<number | null>(null);
  const audioCtxRef = useRef<AudioContext | null>(null);
  const midiAccessRef = useRef<{
    inputs: {
      forEach: (
        cb: (input: {
          onmidimessage: ((msg: { data?: Uint8Array | null }) => void) | null;
        }) => void
      ) => void;
    };
  } | null>(null);

  const stopCalibrationResources = useCallback(() => {
    if (beatIntervalRef.current !== null) {
      window.clearInterval(beatIntervalRef.current);
      beatIntervalRef.current = null;
    }
    if (pulseTimeoutRef.current !== null) {
      window.clearTimeout(pulseTimeoutRef.current);
      pulseTimeoutRef.current = null;
    }
    if (autoFinishTimeoutRef.current !== null) {
      window.clearTimeout(autoFinishTimeoutRef.current);
      autoFinishTimeoutRef.current = null;
    }
    if (midiAccessRef.current) {
      midiAccessRef.current.inputs.forEach((input) => {
        input.onmidimessage = null;
      });
      midiAccessRef.current = null;
    }
    if (audioCtxRef.current) {
      const ctx = audioCtxRef.current;
      audioCtxRef.current = null;
      if (ctx.state !== "closed") {
        void ctx.close().catch(() => {});
      }
    }
    beatStartRef.current = null;
    setBeatPulse(false);
  }, []);

  const playClick = useCallback(() => {
    setBeatPulse(true);
    if (pulseTimeoutRef.current !== null) {
      window.clearTimeout(pulseTimeoutRef.current);
    }
    pulseTimeoutRef.current = window.setTimeout(() => {
      setBeatPulse(false);
    }, 120);

    try {
      const ctx = audioCtxRef.current;
      if (!ctx || ctx.state === "closed") return;
      if (ctx.state === "suspended") {
        void ctx.resume().catch(() => {});
      }
      const now = ctx.currentTime;
      const osc = ctx.createOscillator();
      const gain = ctx.createGain();
      osc.type = "triangle";
      osc.frequency.setValueAtTime(880, now);
      gain.gain.setValueAtTime(0.18, now);
      gain.gain.exponentialRampToValueAtTime(0.001, now + 0.045);
      osc.connect(gain);
      gain.connect(ctx.destination);
      osc.start(now);
      osc.stop(now + 0.05);
    } catch {
      /* ignore WebAudio errors if blocked */
    }
  }, []);

  const finishWithOffsets = useCallback(
    (offsets: number[]) => {
      stopCalibrationResources();
      if (offsets.length === 0) {
        setMeasuredMs(0);
      } else {
        const sum = offsets.reduce((a, b) => a + b, 0);
        setMeasuredMs(Math.round((sum / offsets.length) * 10) / 10);
      }
      setStep("result");
    },
    [stopCalibrationResources]
  );

  const recordTap = useCallback(() => {
    if (beatStartRef.current === null) return;
    const now = performance.now();
    const elapsed = now - beatStartRef.current;
    const nearestBeat = Math.round(elapsed / BEAT_INTERVAL_MS) * BEAT_INTERVAL_MS;
    const delta = Math.max(-250, Math.min(250, elapsed - nearestBeat));

    setTapOffsets((prev) => {
      const next = [...prev, delta];
      if (next.length >= TARGET_TAPS) {
        // Defer finishing out of state updater
        window.setTimeout(() => finishWithOffsets(next), 0);
      }
      return next;
    });
  }, [finishWithOffsets]);

  useEffect(() => {
    if (!open) {
      stopCalibrationResources();
      setStep("intro");
      setMeasuredMs(0);
      setTapOffsets([]);
    }
    return () => {
      stopCalibrationResources();
    };
  }, [open, stopCalibrationResources]);

  const startCalibration = useCallback(() => {
    stopCalibrationResources();
    setTapOffsets([]);
    setMeasuredMs(0);
    setStep("listening");

    if (typeof window !== "undefined" && typeof AudioContext !== "undefined") {
      try {
        audioCtxRef.current = new AudioContext();
      } catch {
        audioCtxRef.current = null;
      }
    }

    beatStartRef.current = performance.now();
    playClick();

    beatIntervalRef.current = window.setInterval(() => {
      playClick();
    }, BEAT_INTERVAL_MS);

    if (typeof navigator !== "undefined" && typeof navigator.requestMIDIAccess === "function") {
      navigator
        .requestMIDIAccess()
        .then((access) => {
          if (beatStartRef.current === null) return;
          const typedAccess = access as unknown as NonNullable<typeof midiAccessRef.current>;
          midiAccessRef.current = typedAccess;
          typedAccess.inputs.forEach((input) => {
            input.onmidimessage = (msg) => {
              const data = msg.data;
              if (!data || data.length < 3) return;
              const cmd = data[0] & 0xf0;
              const vel = data[2];
              if (cmd === 0x90 && vel > 0) {
                recordTap();
              }
            };
          });
        })
        .catch(() => {
          /* MIDI permission denied or unavailable; keyboard/button tap still works */
        });
    }
  }, [playClick, recordTap, stopCalibrationResources]);

  const applyOffset = useCallback(() => {
    const next = Math.round(currentOffsetMs + measuredMs);
    onSave(next);
    onClose();
  }, [currentOffsetMs, measuredMs, onSave, onClose]);

  useEffect(() => {
    if (!open) return;
    const onKey = (e: KeyboardEvent) => {
      if (e.key === "Escape") {
        onClose();
        return;
      }
      if (step === "listening" && (e.code === "Space" || e.key === "Enter")) {
        e.preventDefault();
        recordTap();
      }
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [open, onClose, step, recordTap]);

  return (
    <AnimatePresence>
      {open && (
        <motion.div
          className="fixed inset-0 z-50 flex items-center justify-center p-4"
          initial={{ opacity: 0 }}
          animate={{ opacity: 1 }}
          exit={{ opacity: 0 }}
          role="dialog"
          aria-modal="true"
          aria-labelledby="latency-cal-title"
        >
          <motion.button
            type="button"
            className="absolute inset-0 bg-black/40 backdrop-blur-sm"
            onClick={onClose}
            aria-label="Close calibration"
            initial={{ opacity: 0 }}
            animate={{ opacity: 1 }}
            exit={{ opacity: 0 }}
          />
          <motion.div
            className="relative w-full max-w-md rounded-2xl border border-[#ECECEC] bg-[#FEFEFE] p-6 shadow-xl"
            initial={{ opacity: 0, scale: 0.96, y: 12 }}
            animate={{ opacity: 1, scale: 1, y: 0 }}
            exit={{ opacity: 0, scale: 0.96, y: 12 }}
            transition={{ type: "spring", stiffness: 380, damping: 28 }}
          >
            <button
              type="button"
              onClick={onClose}
              className="absolute right-4 top-4 rounded-lg p-1 text-[#6E6E73] hover:bg-[#F2F2F7]"
              aria-label="Close"
            >
              <X className="h-5 w-5" />
            </button>

            <div className="flex items-center gap-3 mb-4">
              <motion.div className="flex h-10 w-10 items-center justify-center rounded-xl bg-[#581845]/10">
                <Timer className="h-5 w-5 text-[#581845]" />
              </motion.div>
              <div>
                <h2 id="latency-cal-title" className="text-lg font-medium text-[#0A0A0B]">
                  Latency calibration
                </h2>
                <p className="text-[13px] text-[#6E6E73]">
                  Align MIDI & key input with lesson playback
                </p>
              </div>
            </div>

            {step === "intro" && (
              <motion.div className="space-y-4">
                <p className="text-[14px] text-[#1C1C1E] leading-relaxed">
                  Listen to the steady beat click and tap along {TARGET_TAPS} times using your
                  MIDI keyboard, the Spacebar, or the tap button to measure real audio-input
                  latency.
                </p>
                <button
                  type="button"
                  onClick={startCalibration}
                  className="w-full rounded-xl bg-[#581845] py-3 text-[15px] font-medium text-white hover:bg-[#4F163E] transition-colors"
                >
                  Start calibration
                </button>
              </motion.div>
            )}

            {step === "listening" && (
              <motion.div className="py-4 text-center space-y-4">
                <div
                  className={`mx-auto h-16 w-16 rounded-full border-4 flex items-center justify-center transition-transform duration-100 ${
                    beatPulse
                      ? "scale-110 border-[#D4AF37] bg-[#FDF8EC]"
                      : "scale-100 border-[#581845]/25 bg-white"
                  }`}
                >
                  <span className="text-sm font-semibold text-[#581845] tabular-nums">
                    {tapOffsets.length}/{TARGET_TAPS}
                  </span>
                </div>
                <div>
                  <p className="text-[15px] font-medium text-[#1C1C1E]">
                    Tap on each beat ({tapOffsets.length} of {TARGET_TAPS})
                  </p>
                  <p className="text-[13px] text-[#6E6E73] mt-1">
                    Press Spacebar, tap below, or strike any MIDI key
                  </p>
                </div>

                {tapOffsets.length > 0 && (
                  <p className="text-xs font-medium text-[#581845] tabular-nums">
                    Last tap: {tapOffsets[tapOffsets.length - 1] >= 0 ? "+" : ""}
                    {Math.round(tapOffsets[tapOffsets.length - 1])} ms
                  </p>
                )}

                <div className="flex gap-2 pt-1">
                  <button
                    type="button"
                    onClick={recordTap}
                    className="flex-1 rounded-xl bg-[#581845] py-3 text-[15px] font-medium text-white hover:bg-[#4F163E] active:scale-[0.98] transition"
                  >
                    Tap Beat
                  </button>
                  {tapOffsets.length >= 2 && (
                    <button
                      type="button"
                      onClick={() => finishWithOffsets(tapOffsets)}
                      className="rounded-xl border border-[#ECECEC] px-4 py-3 text-[14px] font-medium text-[#1C1C1E] hover:bg-[#FAFAFA]"
                    >
                      Finish
                    </button>
                  )}
                </div>
              </motion.div>
            )}

            {step === "result" && (
              <motion.div className="space-y-4">
                <div className="flex items-center gap-2 rounded-xl bg-[#2E7D32]/10 px-4 py-3 text-[#2E7D32]">
                  <CheckCircle2 className="h-5 w-5 shrink-0" />
                  <p className="text-[14px] font-medium">Calibration complete</p>
                </div>
                <p className="text-[14px] text-[#1C1C1E]">
                  Measured offset:{" "}
                  <span className="font-semibold text-[#581845] tabular-nums">
                    {measuredMs >= 0 ? "+" : ""}
                    {measuredMs} ms
                  </span>
                </p>
                <p className="text-[13px] text-[#6E6E73]">
                  Current offset: {currentOffsetMs} ms → after apply:{" "}
                  {Math.round(currentOffsetMs + measuredMs)} ms
                </p>
                <div className="flex gap-2">
                  <button
                    type="button"
                    onClick={startCalibration}
                    className="rounded-xl border border-[#ECECEC] px-4 py-2.5 text-[14px] font-medium text-[#1C1C1E] hover:bg-[#FAFAFA]"
                  >
                    Retry
                  </button>
                  <button
                    type="button"
                    onClick={onClose}
                    className="flex-1 rounded-xl border border-[#ECECEC] py-2.5 text-[14px] font-medium text-[#1C1C1E] hover:bg-[#FAFAFA]"
                  >
                    Cancel
                  </button>
                  <button
                    type="button"
                    onClick={applyOffset}
                    className="flex-1 rounded-xl bg-[#581845] py-2.5 text-[14px] font-medium text-white hover:bg-[#4F163E]"
                  >
                    Apply offset
                  </button>
                </div>
              </motion.div>
            )}
          </motion.div>
        </motion.div>
      )}
    </AnimatePresence>
  );
}
