"use client";

import React, { Suspense, useCallback, useEffect, useMemo, useRef, useState } from "react";
import Link from "next/link";
import { useSearchParams } from "next/navigation";
import {
  BookOpen,
  CheckCircle2,
  Compass,
  Eye,
  GraduationCap,
  Layers,
  Music,
  Pause,
  Play,
  Sliders,
  Usb,
  Video,
} from "lucide-react";
import Footer from "@/features/home/footer";

interface VideoChapter {
  timeSec: number;
  label: string;
  tip: string;
  notes: number[];
}

interface TutorialGuide {
  id: string;
  category: string;
  title: string;
  subtitle: string;
  durationLabel: string;
  durationSec: number;
  ctaLabel: string;
  ctaHref: string;
  takeaways: string[];
  chapters: VideoChapter[];
  icon: React.ReactNode;
}

const TOPIC_ALIASES: Record<string, string> = {
  "midi-setup": "keyboard-setup",
  "library-sync": "reading-sheet-music",
};

function resolveTopicId(raw: string | null): string {
  const mapped = (raw && TOPIC_ALIASES[raw]) || raw || "quick-tour";
  return TUTORIAL_GUIDES.some((g) => g.id === mapped) ? mapped : "quick-tour";
}

const TUTORIAL_GUIDES: TutorialGuide[] = [
  {
    id: "quick-tour",
    category: "Quick Tour",
    title: "Welcome to Keynata",
    subtitle:
      "See how your Dashboard, Method lessons, Technique drills, and Songs work together.",
    durationLabel: "2:15",
    durationSec: 135,
    ctaLabel: "Open Dashboard",
    ctaHref: "/dashboard",
    icon: <Compass className="w-4 h-4" />,
    takeaways: [
      "Set a daily practice goal (10–45 min) to build your streak.",
      "Earn Bronze (80%+), Silver (90%+), and Gold (96%+) trophies on every lesson.",
      "Pick up right where you left off in one click.",
    ],
    chapters: [
      {
        timeSec: 0,
        label: "0:00 · Your Dashboard",
        tip: "Check your daily practice ring, streak, and recent pieces.",
        notes: [60, 64, 67, 72],
      },
      {
        timeSec: 45,
        label: "0:45 · Method & Technique",
        tip: "Follow Levels 1A–6E in order or jump to any unit you need.",
        notes: [62, 65, 69, 74],
      },
      {
        timeSec: 90,
        label: "1:30 · Songs & Sight-Reading",
        tip: "Practice repertoire pieces and take short daily reading challenges.",
        notes: [60, 64, 67, 71, 72],
      },
    ],
  },
  {
    id: "keyboard-setup",
    category: "Keyboard Setup",
    title: "Connect Your Piano",
    subtitle:
      "Plug in any USB or Bluetooth keyboard, or practice right on screen.",
    durationLabel: "3:10",
    durationSec: 190,
    ctaLabel: "Try Lesson 1A",
    ctaHref: "/method",
    icon: <Usb className="w-4 h-4" />,
    takeaways: [
      "Connect your digital piano with a USB cable or Bluetooth before starting a lesson.",
      "No keyboard nearby? Use the on-screen piano or your computer keys.",
      "Open Sound Mixer inside any lesson to balance the guide piano and backing track.",
    ],
    chapters: [
      {
        timeSec: 0,
        label: "0:00 · USB & Bluetooth",
        tip: "Plug in your keyboard and allow connection access when asked.",
        notes: [48, 55, 60, 64, 67],
      },
      {
        timeSec: 65,
        label: "1:05 · Sound Balance",
        tip: "Lower your piano speakers or adjust Guide Piano in the Sound Mixer.",
        notes: [60, 62, 64, 65, 67],
      },
      {
        timeSec: 130,
        label: "2:10 · On-Screen Keys",
        tip: "Tap the on-screen keys or use keys A–K to play every note.",
        notes: [67, 65, 64, 62, 60],
      },
    ],
  },
  {
    id: "method-technique",
    category: "Method & Technique",
    title: "Mastering Levels 1A to 6E",
    subtitle:
      "Pair daily technique drills with guided pieces for confident two-hand playing.",
    durationLabel: "3:45",
    durationSec: 225,
    ctaLabel: "Explore Method",
    ctaHref: "/method",
    icon: <BookOpen className="w-4 h-4" />,
    takeaways: [
      "Warm up for 5 minutes with scales, chords, and rhythm drills.",
      "Aim for 96%+ accuracy for Gold trophies before moving ahead.",
      "Practice Right Hand and Left Hand separately before playing together.",
    ],
    chapters: [
      {
        timeSec: 0,
        label: "0:00 · Hand Position",
        tip: "Keep curved fingers and relaxed wrists in Middle C position.",
        notes: [60, 62, 64, 65, 67],
      },
      {
        timeSec: 75,
        label: "1:15 · Smooth Scales",
        tip: "Prepare your thumb early behind fingers 2 and 3 for even scales.",
        notes: [60, 62, 64, 65, 67, 69, 71, 72],
      },
      {
        timeSec: 150,
        label: "2:30 · Trophy Goals",
        tip: "Score 80%+ for Bronze, 90%+ for Silver, and 96%+ for Gold.",
        notes: [60, 64, 67, 72, 76],
      },
    ],
  },
  {
    id: "practice-modes",
    category: "Practice Modes",
    title: "Learn, Wait Mode & Sections",
    subtitle:
      "Slow down tough measures and let Wait Mode follow your pace.",
    durationLabel: "4:00",
    durationSec: 240,
    ctaLabel: "Try Technique Drills",
    ctaHref: "/techniques",
    icon: <Layers className="w-4 h-4" />,
    takeaways: [
      "Learn Mode plays at a comfortable tempo so you can hear the phrasing first.",
      "Practice (Wait Mode) pauses on every note until you play the right key.",
      "Switch to Sections or Short parts and loop hard bars until they feel easy.",
    ],
    chapters: [
      {
        timeSec: 0,
        label: "0:00 · Learn Mode",
        tip: "Listen and play along slowly with the guide piano.",
        notes: [64, 67, 72, 67],
      },
      {
        timeSec: 80,
        label: "1:20 · Practice (Wait Mode)",
        tip: "No timer pressure — the score waits until you hit the right note.",
        notes: [60, 64, 67, 71],
      },
      {
        timeSec: 160,
        label: "2:40 · Loop Sections",
        tip: "Repeat 2–4 measure sections slowly, then play the full piece.",
        notes: [65, 69, 72, 77],
      },
    ],
  },
  {
    id: "reading-sheet-music",
    category: "Reading Sheet Music",
    title: "Reading Sheet Music",
    subtitle:
      "Spot treble and bass landmarks, read intervals by shape, and count rhythms cleanly.",
    durationLabel: "3:00",
    durationSec: 180,
    ctaLabel: "Try Sight-Reading",
    ctaHref: "/sasr",
    icon: <Music className="w-4 h-4" />,
    takeaways: [
      "Anchor your eyes on Middle C, Treble G, and Bass F to locate notes fast.",
      "Read steps (line to space) and skips (line to line) instead of naming every note.",
      "Count beats steadily out loud so your hands stay even across barlines.",
    ],
    chapters: [
      {
        timeSec: 0,
        label: "0:00 · Staff Landmarks",
        tip: "Spot Middle C, Treble G, and Bass F quickly on the grand staff.",
        notes: [48, 53, 60, 67, 72],
      },
      {
        timeSec: 60,
        label: "1:00 · Steps & Intervals",
        tip: "Read 2nds, 3rds, and 5ths by spacing so your fingers move smoothly.",
        notes: [60, 62, 64, 67, 64, 60],
      },
      {
        timeSec: 120,
        label: "2:00 · Counting Rhythm",
        tip: "Feel whole, half, quarter, and eighth notes steadily in time.",
        notes: [60, 64, 67, 72],
      },
    ],
  },
  {
    id: "sasr-sight-reading",
    category: "Sight-Reading",
    title: "Sight-Reading Challenge",
    subtitle:
      "Build daily reading fluency with short timed pieces matched to your level.",
    durationLabel: "2:40",
    durationSec: 160,
    ctaLabel: "Start Sight-Reading",
    ctaHref: "/sasr",
    icon: <Eye className="w-4 h-4" />,
    takeaways: [
      "Check the key signature and starting hand position during the countdown.",
      "Keep going even after a missed note — steady rhythm raises your score.",
      "Review your sight-reading progress anytime in Reports.",
    ],
    chapters: [
      {
        timeSec: 0,
        label: "0:00 · Scan Key & Meter",
        tip: "Spot sharps, flats, and time signature before the first beat.",
        notes: [67, 71, 74, 79],
      },
      {
        timeSec: 80,
        label: "1:20 · Read Ahead",
        tip: "Look one measure ahead of your hands so you never lose the beat.",
        notes: [60, 64, 62, 65, 64, 67],
      },
    ],
  },
  {
    id: "for-teachers",
    category: "For Teachers",
    title: "Classrooms & Group Play",
    subtitle:
      "Share a 6-character class code so students can practice the same piece together.",
    durationLabel: "3:20",
    durationSec: 200,
    ctaLabel: "Open Teacher Studio",
    ctaHref: "/teacher",
    icon: <GraduationCap className="w-4 h-4" />,
    takeaways: [
      "Create a class and share your 6-character code with students.",
      "Pick a shared song or lesson in Group Play for class warmups.",
      "Review student scores and leave feedback in Teacher Studio.",
    ],
    chapters: [
      {
        timeSec: 0,
        label: "0:00 · Create a Class",
        tip: "Set up your classroom and copy the 6-character code for students.",
        notes: [48, 55, 64, 67, 72],
      },
      {
        timeSec: 100,
        label: "1:40 · Group Warmups",
        tip: "Start the same piece and metronome tempo together in Group Play.",
        notes: [60, 64, 67, 72, 76, 79],
      },
    ],
  },
];

const DEMO_KEYS = Array.from({ length: 79 - 48 + 1 }, (_, i) => 48 + i);

function midiToFreq(midi: number): number {
  return 440 * Math.pow(2, (midi - 69) / 12);
}

function VideosHubInner() {
  const searchParams = useSearchParams();
  const initialTopic = resolveTopicId(searchParams.get("topic"));

  const [selectedId, setSelectedId] = useState<string>(initialTopic);
  const [activeChapterIdx, setActiveChapterIdx] = useState(0);
  const [isPlayingDemo, setIsPlayingDemo] = useState(false);
  const [highlightedMidi, setHighlightedMidi] = useState<number | null>(null);
  const timerRef = useRef<number | null>(null);
  const audioCtxRef = useRef<AudioContext | null>(null);

  const stopDemo = useCallback(() => {
    if (timerRef.current !== null) {
      window.clearInterval(timerRef.current);
      timerRef.current = null;
    }
    setIsPlayingDemo(false);
    setHighlightedMidi(null);
  }, []);

  useEffect(() => {
    const raw = searchParams.get("topic");
    if (raw) {
      stopDemo();
      setSelectedId(resolveTopicId(raw));
      setActiveChapterIdx(0);
    }
  }, [searchParams, stopDemo]);

  const activeGuide = useMemo(
    () => TUTORIAL_GUIDES.find((g) => g.id === selectedId) ?? TUTORIAL_GUIDES[0],
    [selectedId]
  );

  const activeChapter =
    activeGuide.chapters[activeChapterIdx] ?? activeGuide.chapters[0];

  useEffect(() => {
    const onHidden = () => {
      if (document.visibilityState === "hidden") stopDemo();
    };
    document.addEventListener("visibilitychange", onHidden);
    window.addEventListener("keynata:visibility-pause", stopDemo);
    return () => {
      document.removeEventListener("visibilitychange", onHidden);
      window.removeEventListener("keynata:visibility-pause", stopDemo);
      if (timerRef.current !== null) window.clearInterval(timerRef.current);
      if (audioCtxRef.current) {
        try {
          void audioCtxRef.current.close();
        } catch {
          // ignore
        }
      }
    };
  }, [stopDemo]);

  const playNoteTone = (midi: number) => {
    try {
      const AudioCtx =
        window.AudioContext ||
        (window as unknown as { webkitAudioContext: typeof AudioContext })
          .webkitAudioContext;
      if (!AudioCtx) return;
      if (!audioCtxRef.current || audioCtxRef.current.state === "closed") {
        audioCtxRef.current = new AudioCtx();
      }
      const ctx = audioCtxRef.current;
      if (ctx.state === "suspended") void ctx.resume();

      const osc = ctx.createOscillator();
      const gain = ctx.createGain();
      osc.type = "triangle";
      osc.frequency.setValueAtTime(midiToFreq(midi), ctx.currentTime);
      gain.gain.setValueAtTime(0.001, ctx.currentTime);
      gain.gain.exponentialRampToValueAtTime(0.18, ctx.currentTime + 0.02);
      gain.gain.exponentialRampToValueAtTime(0.001, ctx.currentTime + 0.45);
      osc.connect(gain);
      gain.connect(ctx.destination);
      osc.start();
      osc.stop(ctx.currentTime + 0.48);
    } catch {
      // AudioContext unavailable
    }
  };

  const togglePlayDemo = () => {
    if (isPlayingDemo) {
      stopDemo();
      return;
    }

    setIsPlayingDemo(true);
    let step = 0;
    const notes = activeChapter.notes.length ? activeChapter.notes : [60, 64, 67, 72];

    const trigger = () => {
      const midi = notes[step % notes.length];
      setHighlightedMidi(midi);
      playNoteTone(midi);
      step += 1;
      if (step >= notes.length * 2) {
        stopDemo();
      }
    };

    trigger();
    timerRef.current = window.setInterval(trigger, 480);
  };

  const handleSelectGuide = (id: string) => {
    stopDemo();
    setSelectedId(id);
    setActiveChapterIdx(0);
  };

  const handleSelectChapter = (idx: number) => {
    stopDemo();
    setActiveChapterIdx(idx);
  };

  return (
    <>
      <div className="min-h-screen bg-[#F8F6F1] py-10 px-4 sm:px-8 lg:px-14">
        <div className="max-w-7xl mx-auto space-y-8">
          {/* Header */}
          <header className="flex flex-col md:flex-row md:items-end justify-between gap-4">
            <div>
              <div className="inline-flex items-center gap-2 rounded-full bg-[#0A0A0B] px-3.5 py-1 text-[11px] font-semibold uppercase tracking-[0.2em] text-[#D4AF37] mb-3">
                <Video className="w-3.5 h-3.5" />
                Video Lessons
              </div>
              <h1 className="font-playfair text-3xl sm:text-4xl lg:text-5xl font-bold text-[#0A0A0B]">
                Guided Walkthroughs &{" "}
                <span className="italic text-[#B58D1B]">Piano Guides</span>
              </h1>
              <p className="text-sm text-[#6E6E73] mt-2 max-w-2xl">
                Short lessons on keyboard setup, reading sheet music, practice modes, and daily habits.
              </p>
            </div>
            <Link
              href="/method"
              className="inline-flex items-center justify-center rounded-full bg-[#0A0A0B]! text-[#D4AF37] px-5 py-2.5 text-xs font-bold uppercase tracking-wider no-underline hover:bg-[#1C1C1F]! self-start md:self-auto"
            >
              Jump to Lessons →
            </Link>
          </header>

          {/* Category Quick Selector */}
          <div className="flex flex-wrap gap-2">
            {TUTORIAL_GUIDES.map((guide) => {
              const active = guide.id === activeGuide.id;
              return (
                <button
                  key={guide.id}
                  type="button"
                  onClick={() => handleSelectGuide(guide.id)}
                  className={`inline-flex items-center gap-2 rounded-full px-4 py-2 text-xs font-semibold border! transition-all ${
                    active
                      ? "bg-[#0A0A0B]! text-[#D4AF37] border-[#0A0A0B]! shadow-sm"
                      : "bg-[#FEFEFE]! text-[#151517] border-[#E6E0D4]! hover:border-[#D4AF37]!"
                  }`}
                >
                  {guide.icon}
                  {guide.category}
                </button>
              );
            })}
          </div>

          {/* Interactive Theater Player + Steps */}
          <section className="grid grid-cols-1 lg:grid-cols-12 gap-6 items-stretch">
            <div className="lg:col-span-8 rounded-3xl bg-[#0A0A0B] text-white border border-[#D4AF37]/30 p-6 sm:p-8 shadow-xl flex flex-col justify-between gap-6">
              <div className="space-y-2">
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <span className="text-[11px] font-semibold uppercase tracking-[0.2em] text-[#D4AF37]">
                    {activeGuide.category} · {activeGuide.durationLabel}
                  </span>
                  <span className="rounded-full bg-white/10 px-3 py-1 text-[11px] text-white/80">
                    Interactive Demo
                  </span>
                </div>
                <h2 className="font-playfair text-2xl sm:text-3xl font-bold text-white">
                  {activeGuide.title}
                </h2>
                <p className="text-sm text-white/70">{activeGuide.subtitle}</p>
              </div>

              {/* Simulated Studio Screen with Animated Piano Keys */}
              <div className="rounded-2xl bg-[#141418] border border-white/10 p-5 sm:p-6 space-y-5">
                <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
                  <div>
                    <p className="text-xs font-semibold text-[#D4AF37]">
                      {activeChapter.label}
                    </p>
                    <p className="text-sm text-white/90 mt-1">
                      {activeChapter.tip}
                    </p>
                  </div>
                  <button
                    type="button"
                    onClick={togglePlayDemo}
                    className="shrink-0 inline-flex items-center justify-center gap-2 rounded-full bg-[#D4AF37]! px-5 py-2.5 text-xs font-bold text-[#0A0A0B] hover:bg-[#e3c252]!"
                  >
                    {isPlayingDemo ? (
                      <>
                        <Pause className="w-4 h-4 fill-current" />
                        Pause Demo
                      </>
                    ) : (
                      <>
                        <Play className="w-4 h-4 fill-current" />
                        Play Demo
                      </>
                    )}
                  </button>
                </div>

                {/* Interactive Mini Piano Strip */}
                <div className="flex gap-1 overflow-x-auto pb-1">
                  {DEMO_KEYS.map((midi) => {
                    const isSharp = [1, 3, 6, 8, 10].includes(midi % 12);
                    const isTarget = activeChapter.notes.includes(midi);
                    const isActive = highlightedMidi === midi;
                    return (
                      <button
                        key={midi}
                        type="button"
                        onClick={() => {
                          setHighlightedMidi(midi);
                          playNoteTone(midi);
                        }}
                        className={`flex-1 min-w-[28px] rounded-b-lg border! transition-all flex items-end justify-center pb-2 text-[10px] font-bold ${
                          isSharp ? "h-20" : "h-28"
                        } ${
                          isActive
                            ? "bg-[#D4AF37]! text-[#0A0A0B] border-[#D4AF37]! scale-[0.98]"
                            : isTarget
                              ? isSharp
                                ? "bg-[#3A3016]! text-[#D4AF37] border-[#D4AF37]/60!"
                                : "bg-[#FDF6DC]! text-[#0A0A0B] border-[#D4AF37]!"
                              : isSharp
                                ? "bg-[#1C1C22]! text-white/40 border-white/10!"
                                : "bg-white! text-[#6E6E73] border-gray-300!"
                        }`}
                      >
                        {["C", "C#", "D", "D#", "E", "F", "F#", "G", "G#", "A", "A#", "B"][
                          midi % 12
                        ]}
                      </button>
                    );
                  })}
                </div>
              </div>

              {/* Steps */}
              <div className="space-y-2">
                <p className="text-xs font-semibold uppercase tracking-wider text-white/55">
                  Steps
                </p>
                <div className="grid grid-cols-1 sm:grid-cols-3 gap-2.5">
                  {activeGuide.chapters.map((ch, idx) => (
                    <button
                      key={ch.label}
                      type="button"
                      onClick={() => handleSelectChapter(idx)}
                      className={`rounded-xl p-3 text-left border! transition-all ${
                        idx === activeChapterIdx
                          ? "bg-[#D4AF37]/15! border-[#D4AF37]! text-white"
                          : "bg-white/5! border-white/10! text-white/75 hover:border-white/30!"
                      }`}
                    >
                      <p className="text-xs font-bold text-[#D4AF37]">{ch.label}</p>
                      <p className="text-[11px] text-white/70 mt-1 line-clamp-2">
                        {ch.tip}
                      </p>
                    </button>
                  ))}
                </div>
              </div>
            </div>

            {/* Right: Key Takeaways + Feature Deep Link */}
            <aside className="lg:col-span-4 rounded-3xl bg-[#FEFEFE] border border-[#E6E0D4] p-6 shadow-sm flex flex-col justify-between gap-6">
              <div className="space-y-4">
                <div className="flex items-center gap-2 text-xs font-bold uppercase tracking-wider text-[#8E6F18]">
                  <Sliders className="w-4 h-4 text-[#D4AF37]" />
                  Key Takeaways
                </div>
                <h3 className="font-playfair text-2xl font-bold text-[#0A0A0B]">
                  {activeGuide.category}
                </h3>
                <ul className="space-y-3 list-none p-0 m-0">
                  {activeGuide.takeaways.map((item) => (
                    <li
                      key={item}
                      className="flex items-start gap-2.5 text-sm text-[#3C3C43] leading-relaxed"
                    >
                      <CheckCircle2 className="w-4 h-4 text-emerald-600 shrink-0 mt-0.5" />
                      <span>{item}</span>
                    </li>
                  ))}
                </ul>
              </div>

              <div className="pt-4 border-t border-[#EEE9DE] space-y-3">
                <Link
                  href={activeGuide.ctaHref}
                  className="w-full inline-flex items-center justify-center rounded-full bg-[#D4AF37]! px-5 py-3 text-xs font-bold uppercase tracking-wider text-[#0A0A0B] no-underline hover:bg-[#e3c252]!"
                >
                  {activeGuide.ctaLabel} →
                </Link>
                <p className="text-[11px] text-center text-[#6E6E73]">
                  Video tips also open inside every Method and Technique lesson.
                </p>
              </div>
            </aside>
          </section>

          {/* All Video Modules Grid */}
          <section className="space-y-4">
            <h2 className="font-playfair text-2xl font-bold text-[#0A0A0B]">
              All Video Lessons ({TUTORIAL_GUIDES.length})
            </h2>
            <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-5">
              {TUTORIAL_GUIDES.map((guide) => {
                const isSelected = guide.id === activeGuide.id;
                return (
                  <div
                    key={guide.id}
                    onClick={() => handleSelectGuide(guide.id)}
                    className={`cursor-pointer rounded-2xl border p-5 transition-all flex flex-col justify-between gap-4 ${
                      isSelected
                        ? "bg-[#0A0A0B] text-white border-[#D4AF37] shadow-lg"
                        : "bg-[#FEFEFE] text-[#0A0A0B] border-[#E6E0D4] hover:border-[#D4AF37]"
                    }`}
                  >
                    <div className="space-y-2">
                      <div className="flex items-center justify-between">
                        <span
                          className={`inline-flex items-center gap-1.5 rounded-full px-2.5 py-0.5 text-[11px] font-semibold ${
                            isSelected
                              ? "bg-[#D4AF37]/20 text-[#D4AF37]"
                              : "bg-[#FAF8F4] text-[#8E6F18]"
                          }`}
                        >
                          {guide.icon}
                          {guide.category}
                        </span>
                        <span
                          className={`text-xs font-mono ${
                            isSelected ? "text-white/60" : "text-[#6E6E73]"
                          }`}
                        >
                          {guide.durationLabel}
                        </span>
                      </div>
                      <h3 className="font-playfair text-lg font-bold">
                        {guide.title}
                      </h3>
                      <p
                        className={`text-xs leading-relaxed ${
                          isSelected ? "text-white/70" : "text-[#6E6E73]"
                        }`}
                      >
                        {guide.subtitle}
                      </p>
                    </div>

                    <div className="flex items-center justify-between pt-2 border-t border-current/10">
                      <span className="text-xs font-semibold text-[#D4AF37]">
                        {isSelected ? "Currently Viewing" : "Watch Lesson ▶"}
                      </span>
                      <span className="text-[11px] opacity-70">
                        {guide.chapters.length} steps
                      </span>
                    </div>
                  </div>
                );
              })}
            </div>
          </section>
        </div>
      </div>
      <Footer />
    </>
  );
}

export default function VideosPage() {
  return (
    <Suspense
      fallback={
        <div className="min-h-screen bg-[#F8F6F1] flex items-center justify-center text-[#6E6E73]">
          Loading Video Academy…
        </div>
      }
    >
      <VideosHubInner />
    </Suspense>
  );
}
