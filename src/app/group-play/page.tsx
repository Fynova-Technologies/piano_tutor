/* eslint-disable @typescript-eslint/no-explicit-any */
"use client";

import React, { Suspense, useEffect, useMemo, useRef, useState } from "react";
import Link from "next/link";
import { useRouter, useSearchParams } from "next/navigation";
import {
  Check,
  Copy,
  GraduationCap,
  Music2,
  Play,
  Plus,
  Radio,
  Users,
  Volume2,
  VolumeX,
} from "lucide-react";
import { getSupabaseBrowserClient } from "@/lib/supabase/browserclient";
import { useAuth } from "@/utils/Authsegment";
import Footer from "@/features/home/footer";

const ROOMS_STORAGE_KEY = "keynata_group_rooms_v1";

interface SharedPieceOption {
  id: string;
  title: string;
  subtitle: string;
  file: string;
  source: string;
  fkid: string;
  bpm: number;
  kind: "method" | "library";
}

interface GroupRoom {
  code: string;
  name: string;
  hostName: string;
  hostUserId?: string | null;
  classroomId?: string | null;
  piece: SharedPieceOption;
  bpm: number;
  members: { name: string; role: "Host" | "Pianist"; ready: boolean }[];
  createdAt: string;
}

const DEFAULT_DEMO_PIECES: SharedPieceOption[] = [
  {
    id: "1",
    title: "Whole Notes & Whole Rests",
    subtitle: "Method 1A · Warmup",
    file: "1A/Wholenotes.mxl",
    source: "Method-1A",
    fkid: "1",
    bpm: 80,
    kind: "method",
  },
  {
    id: "4",
    title: "C Song",
    subtitle: "Method 1A · Group Practice",
    file: "1A/CSong.mxl",
    source: "Method-1A",
    fkid: "1",
    bpm: 88,
    kind: "method",
  },
];

const BUILTIN_DEMO_ROOMS: Record<string, GroupRoom> = {
  KEY101: {
    code: "KEY101",
    name: "Daily Piano Warmup",
    hostName: "Piano Teacher",
    piece: DEFAULT_DEMO_PIECES[0],
    bpm: 80,
    members: [
      { name: "Piano Teacher", role: "Host", ready: true },
      { name: "Guest Pianist", role: "Pianist", ready: true },
    ],
    createdAt: new Date().toISOString(),
  },
};

function generateSixCharCode(): string {
  const chars = "ABCDEFGHJKLMNPQRSTUVWXYZ23456789";
  let out = "";
  for (let i = 0; i < 6; i++) {
    out += chars[Math.floor(Math.random() * chars.length)];
  }
  return out;
}

function cloneRoom(room: GroupRoom): GroupRoom {
  return {
    ...room,
    members: Array.isArray(room.members) ? room.members.map((m) => ({ ...m })) : [],
  };
}

function cloneRoomMap(rooms: Record<string, GroupRoom>): Record<string, GroupRoom> {
  const out: Record<string, GroupRoom> = {};
  for (const [k, room] of Object.entries(rooms)) {
    if (room && typeof room === "object") {
      out[k] = cloneRoom(room);
    }
  }
  return out;
}

function readLocalRooms(): Record<string, GroupRoom> {
  if (typeof window === "undefined") return cloneRoomMap(BUILTIN_DEMO_ROOMS);
  try {
    const raw = localStorage.getItem(ROOMS_STORAGE_KEY);
    const parsed = raw ? JSON.parse(raw) : {};
    const safeParsed =
      parsed && typeof parsed === "object" && !Array.isArray(parsed)
        ? (parsed as Record<string, GroupRoom>)
        : {};
    return cloneRoomMap({ ...BUILTIN_DEMO_ROOMS, ...safeParsed });
  } catch {
    return cloneRoomMap(BUILTIN_DEMO_ROOMS);
  }
}

function writeLocalRoom(room: GroupRoom) {
  if (typeof window === "undefined") return;
  try {
    const existing = readLocalRooms();
    existing[room.code] = cloneRoom(room);
    localStorage.setItem(ROOMS_STORAGE_KEY, JSON.stringify(existing));
  } catch {
    // ignore
  }
}

function GroupPlayInner() {
  const router = useRouter();
  const searchParams = useSearchParams();
  const supabase = getSupabaseBrowserClient();
  const { user, loading: authLoading } = useAuth() as unknown as {
    user: { id: string; email?: string; user_metadata?: any } | null;
    loading: boolean;
  };
  const [userRole, setUserRole] = useState<string | null>(null);

  const displayName =
    user?.user_metadata?.full_name ||
    user?.user_metadata?.name ||
    user?.email?.split("@")[0] ||
    "Guest Pianist";

  const [pieceOptions, setPieceOptions] = useState<SharedPieceOption[]>(DEFAULT_DEMO_PIECES);
  const [joinCode, setJoinCode] = useState(
    (searchParams.get("code") || "").toUpperCase().slice(0, 6)
  );
  const [joining, setJoining] = useState(false);
  const [joinError, setJoinError] = useState<string | null>(null);

  const [roomName, setRoomName] = useState("Evening Piano Practice");
  const [selectedPieceKey, setSelectedPieceKey] = useState("method:1:1");
  const [creating, setCreating] = useState(false);

  const [activeRoom, setActiveRoom] = useState<GroupRoom | null>(null);
  const [copiedCode, setCopiedCode] = useState(false);
  const [metronomeOn, setMetronomeOn] = useState(false);
  const metroRef = useRef<number | null>(null);
  const audioCtxRef = useRef<AudioContext | null>(null);

  // Load Method & Library pieces dynamically for shared piece picker
  useEffect(() => {
    let active = true;

    async function loadPieces() {
      const collected: SharedPieceOption[] = [];

      try {
        const mRes = await fetch("/unitLessonsData2.json");
        if (mRes.ok) {
          const mJson = await mRes.json();
          for (const unit of (mJson.Lessons ?? []).slice(0, 6)) {
            for (const lesson of (unit.unitlessons ?? []).slice(0, 3)) {
              if (!lesson.file) continue;
              collected.push({
                id: String(lesson.id),
                title: lesson.lessontitle,
                subtitle: `Method ${unit.code ?? unit.fkid}`,
                file: lesson.file,
                source: lesson.source ?? `Method-${unit.fkid}`,
                fkid: String(unit.fkid),
                bpm: Number(lesson.bpm ?? 84),
                kind: "method",
              });
            }
          }
        }
      } catch {
        // ignore
      }

      try {
        const lRes = await fetch("/api/library-catalog");
        if (lRes.ok) {
          const lJson = await lRes.json();
          for (const song of (lJson.songs ?? []).slice(0, 12)) {
            const file = song.musicxml_url ?? song.file;
            if (!file) continue;
            collected.push({
              id: String(song.id),
              title: song.title,
              subtitle: song.composer ?? "Library Repertoire",
              file,
              source: "library",
              fkid: String(song.id),
              bpm: Number(song.tempo_bpm ?? 92),
              kind: "library",
            });
          }
        }
      } catch {
        // fallback to /library.json
        try {
          const legRes = await fetch("/library.json");
          if (legRes.ok) {
            const list = await legRes.json();
            for (const song of (Array.isArray(list) ? list : []).slice(0, 8)) {
              if (!song.file) continue;
              collected.push({
                id: String(song.id),
                title: song.title,
                subtitle: song.artist?.name ?? "Library",
                file: song.file,
                source: "library",
                fkid: String(song.id),
                bpm: 92,
                kind: "library",
              });
            }
          }
        } catch {
          // ignore
        }
      }

      if (active && collected.length > 0) {
        setPieceOptions(collected);
        setSelectedPieceKey(`${collected[0].kind}:${collected[0].fkid}:${collected[0].id}`);
      }
    }

    void loadPieces();
    return () => {
      active = false;
    };
  }, []);

  const autoJoinedCodeRef = useRef<string | null>(null);

  useEffect(() => {
    let active = true;
    if (!user?.id) {
      setUserRole(null);
      return;
    }
    supabase
      .from("profiles")
      .select("role")
      .eq("id", user.id)
      .maybeSingle()
      .then(({ data }: { data: { role?: string } | null }) => {
        if (active) setUserRole(data?.role ?? null);
      })
      .catch(() => {
        if (active) setUserRole(null);
      });
    return () => {
      active = false;
    };
  }, [supabase, user?.id]);

  // Auto-join if ?code= is provided (wait for auth state first)
  useEffect(() => {
    if (authLoading) return;
    const paramCode = searchParams.get("code")?.trim().toUpperCase();
    if (
      paramCode &&
      paramCode.length >= 4 &&
      !activeRoom &&
      autoJoinedCodeRef.current !== paramCode
    ) {
      autoJoinedCodeRef.current = paramCode;
      void handleJoinByCode(paramCode);
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [authLoading, searchParams]);

  // Cleanup metronome on unmount or tab hide
  useEffect(() => {
    const stopMetro = () => {
      if (metroRef.current !== null) {
        window.clearInterval(metroRef.current);
        metroRef.current = null;
      }
      setMetronomeOn(false);
    };
    const onHidden = () => {
      if (document.visibilityState === "hidden") stopMetro();
    };
    document.addEventListener("visibilitychange", onHidden);
    window.addEventListener("keynata:visibility-pause", stopMetro);
    return () => {
      document.removeEventListener("visibilitychange", onHidden);
      window.removeEventListener("keynata:visibility-pause", stopMetro);
      if (metroRef.current !== null) window.clearInterval(metroRef.current);
      if (audioCtxRef.current) {
        try {
          void audioCtxRef.current.close();
        } catch {
          // ignore
        }
      }
    };
  }, []);

  const playMetronomeClick = (accent: boolean) => {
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
      osc.type = "sine";
      osc.frequency.setValueAtTime(accent ? 1100 : 780, ctx.currentTime);
      gain.gain.setValueAtTime(0.16, ctx.currentTime);
      gain.gain.exponentialRampToValueAtTime(0.001, ctx.currentTime + 0.06);
      osc.connect(gain);
      gain.connect(ctx.destination);
      osc.start();
      osc.stop(ctx.currentTime + 0.07);
    } catch {
      // ignore
    }
  };

  const startGroupMetronome = (bpm: number) => {
    if (metroRef.current !== null) {
      window.clearInterval(metroRef.current);
      metroRef.current = null;
    }
    let beat = 0;
    playMetronomeClick(true);
    setMetronomeOn(true);
    const intervalMs = Math.round((60 / Math.max(40, bpm)) * 1000);
    metroRef.current = window.setInterval(() => {
      beat = (beat + 1) % 4;
      playMetronomeClick(beat === 0);
    }, intervalMs);
  };

  const toggleGroupMetronome = (bpm: number) => {
    if (metronomeOn) {
      if (metroRef.current !== null) window.clearInterval(metroRef.current);
      metroRef.current = null;
      setMetronomeOn(false);
      return;
    }
    startGroupMetronome(bpm);
  };

  const handleJoinByCode = async (overrideCode?: string) => {
    const clean = (overrideCode ?? joinCode).trim().toUpperCase();
    if (!clean) {
      setJoinError("Enter a 6-character class code to join.");
      return;
    }

    setJoining(true);
    setJoinError(null);

    try {
      if (BUILTIN_DEMO_ROOMS[clean]) {
        const localRooms = readLocalRooms();
        const base = cloneRoom(localRooms[clean] ?? BUILTIN_DEMO_ROOMS[clean]);
        const members = base.members.some((m) => m.name === displayName)
          ? base.members
          : [...base.members, { name: displayName, role: "Pianist" as const, ready: true }];
        const updated: GroupRoom = { ...base, members };
        writeLocalRoom(updated);
        setActiveRoom(updated);
        return;
      }

      if (user?.id) {
        const { data, error: rpcError } = await supabase
          .rpc("join_classroom_by_code", { p_class_code: clean })
          .single();

        if (rpcError || !data) {
          setJoinError(
            rpcError?.message ||
              "Invalid class code. Please verify the 6-character code with your teacher."
          );
          return;
        }

        const result = data as { result_classroom_id?: string };
        const localRooms = readLocalRooms();
        const matchedLocal = localRooms[clean];
        const baseRoom: GroupRoom = matchedLocal
          ? {
              ...cloneRoom(matchedLocal),
              classroomId: result.result_classroom_id ?? matchedLocal.classroomId ?? null,
            }
          : {
              code: clean,
              name: `Class ${clean}`,
              hostName: "Teacher",
              classroomId: result.result_classroom_id ?? null,
              piece: pieceOptions[0] ?? DEFAULT_DEMO_PIECES[0],
              bpm: (pieceOptions[0] ?? DEFAULT_DEMO_PIECES[0]).bpm,
              members: [
                { name: "Teacher", role: "Host", ready: true },
                { name: displayName, role: "Pianist", ready: true },
              ],
              createdAt: new Date().toISOString(),
            };
        const members = baseRoom.members.some((m) => m.name === displayName)
          ? baseRoom.members
          : [...baseRoom.members, { name: displayName, role: "Pianist" as const, ready: true }];
        const room: GroupRoom = { ...baseRoom, members };
        writeLocalRoom(room);
        setActiveRoom(room);
        return;
      }

      const rooms = readLocalRooms();
      if (rooms[clean]) {
        const existing = cloneRoom(rooms[clean]);
        const alreadyIn = existing.members.some((m) => m.name === displayName);
        const updated: GroupRoom = {
          ...existing,
          members: alreadyIn
            ? existing.members
            : [...existing.members, { name: displayName, role: "Pianist" as const, ready: true }],
        };
        writeLocalRoom(updated);
        setActiveRoom(updated);
        return;
      }

      if (clean.length === 6) {
        const adHoc: GroupRoom = {
          code: clean,
          name: `Practice Room ${clean}`,
          hostName: "Room Host",
          piece: pieceOptions[0] ?? DEFAULT_DEMO_PIECES[0],
          bpm: (pieceOptions[0] ?? DEFAULT_DEMO_PIECES[0]).bpm,
          members: [
            { name: "Room Host", role: "Host", ready: true },
            { name: displayName, role: "Pianist", ready: true },
          ],
          createdAt: new Date().toISOString(),
        };
        writeLocalRoom(adHoc);
        setActiveRoom(adHoc);
      } else {
        setJoinError("Please enter a valid 6-character class code.");
      }
    } catch (err) {
      setJoinError(
        err instanceof Error ? err.message : "Could not join that room."
      );
    } finally {
      setJoining(false);
    }
  };

  const selectedPiece = useMemo(() => {
    return (
      pieceOptions.find(
        (p) => `${p.kind}:${p.fkid}:${p.id}` === selectedPieceKey
      ) ??
      pieceOptions[0] ??
      DEFAULT_DEMO_PIECES[0]
    );
  }, [pieceOptions, selectedPieceKey]);

  const handleCreateSession = async (e: React.FormEvent) => {
    e.preventDefault();
    setCreating(true);
    setJoinError(null);

    let generatedCode = generateSixCharCode();
    let classroomId: string | null = null;

    if (user?.id) {
      try {
        const { data, error } = await supabase
          .from("classrooms")
          .insert({
            teacher_id: user.id,
            name: roomName.trim() || "Keynata Group Play",
          })
          .select("id, class_code")
          .single();

        if (!error && data) {
          classroomId = data.id;
          if (data.class_code) {
            generatedCode = String(data.class_code).toUpperCase();
          }
        }
      } catch {
        // Fallback to local shareable Group Play room
      }
    }

    const newRoom: GroupRoom = {
      code: generatedCode,
      name: roomName.trim() || "Keynata Group Play",
      hostName: displayName,
      hostUserId: user?.id ?? null,
      classroomId,
      piece: selectedPiece,
      bpm: selectedPiece.bpm,
      members: [{ name: displayName, role: "Host", ready: true }],
      createdAt: new Date().toISOString(),
    };
    writeLocalRoom(newRoom);
    setActiveRoom(newRoom);
    setCreating(false);
  };

  const handleCopyCode = async () => {
    if (!activeRoom) return;
    try {
      await navigator.clipboard.writeText(activeRoom.code);
      setCopiedCode(true);
      setTimeout(() => setCopiedCode(false), 1800);
    } catch {
      // ignore
    }
  };

  const handleChangeRoomPiece = (key: string) => {
    if (!activeRoom) return;
    const found = pieceOptions.find((p) => `${p.kind}:${p.fkid}:${p.id}` === key);
    if (!found) return;
    const updated: GroupRoom = { ...activeRoom, piece: found, bpm: found.bpm };
    writeLocalRoom(updated);
    setActiveRoom(updated);
    if (metronomeOn) {
      startGroupMetronome(found.bpm);
    }
  };

  const handleLaunchSyncPractice = () => {
    if (!activeRoom) return;
    const p = activeRoom.piece;
    if (p.kind === "library") {
      const params = new URLSearchParams({
        songId: p.id,
        file: p.file,
        title: p.title,
        source: "library",
        lessonid: p.id,
        cursor: "whole",
        mode: "play",
        groupRoom: activeRoom.code,
      });
      router.push(`/librarysongs?${params.toString()}`);
      return;
    }

    const params = new URLSearchParams({
      id: p.fkid,
      fkid: p.fkid,
      lessonid: p.id,
      title: p.title,
      file: p.file,
      source: p.source,
      category: "method_lesson",
      groupRoom: activeRoom.code,
    });
    router.push(`/lessons?${params.toString()}`);
  };

  return (
    <>
      <div className="min-h-screen bg-[#F8F6F1] py-10 px-4 sm:px-8 lg:px-14">
        <div className="max-w-7xl mx-auto space-y-8">
          {/* Top Hero Header */}
          <section className="rounded-3xl bg-[#0A0A0B] text-white p-6 sm:p-8 lg:p-10 border border-[#D4AF37]/25 shadow-xl">
            <div className="flex flex-col lg:flex-row lg:items-center justify-between gap-6">
              <div className="space-y-3 max-w-2xl">
                <div className="inline-flex items-center gap-2 rounded-full bg-[#D4AF37]/15 border border-[#D4AF37]/35 px-3.5 py-1 text-[11px] font-semibold uppercase tracking-[0.2em] text-[#D4AF37]">
                  <Users className="w-3.5 h-3.5" />
                  Class & Friends
                </div>
                <h1 className="font-playfair text-3xl sm:text-4xl lg:text-5xl font-bold">
                  Group <span className="italic text-[#D4AF37]">Play</span>
                </h1>
                <p className="text-sm text-white/70 leading-relaxed">
                  Practice the same piece together with your class or friends.
                </p>
              </div>

              <div className="flex flex-wrap gap-2.5 shrink-0">
                <Link
                  href="/teacher"
                  className="inline-flex items-center gap-2 rounded-full bg-[#D4AF37]! px-5 py-2.5 text-xs font-bold uppercase tracking-wider text-[#0A0A0B] no-underline hover:bg-[#e3c252]!"
                >
                  <GraduationCap className="w-4 h-4" />
                  Teacher Studio
                </Link>
                <Link
                  href="/student-classes"
                  className="inline-flex items-center gap-2 rounded-full border! border-white/25! bg-white/5! px-5 py-2.5 text-xs font-semibold text-white no-underline hover:border-[#D4AF37]!"
                >
                  Student Classes →
                </Link>
              </div>
            </div>
          </section>

          {/* Active Room Panel */}
          {activeRoom && (
            <section className="rounded-3xl bg-[#FEFEFE] border-2 border-[#D4AF37] p-6 sm:p-8 shadow-lg space-y-6">
              <div className="flex flex-col md:flex-row md:items-center justify-between gap-4 border-b border-[#EEE9DE] pb-5">
                <div>
                  <div className="inline-flex items-center gap-2 text-xs font-bold uppercase tracking-wider text-emerald-700 mb-1">
                    <Radio className="w-4 h-4 animate-pulse" />
                    Room Connected
                  </div>
                  <h2 className="font-playfair text-2xl sm:text-3xl font-bold text-[#0A0A0B]">
                    {activeRoom.name}
                  </h2>
                  <p className="text-xs text-[#6E6E73] mt-1">
                    Hosted by {activeRoom.hostName} · {activeRoom.members.length}{" "}
                    {activeRoom.members.length === 1 ? "player" : "players"}
                  </p>
                </div>

                <div className="flex flex-wrap items-center gap-3">
                  <div className="flex items-center gap-2.5 rounded-2xl bg-[#0A0A0B] px-4 py-2.5 text-[#D4AF37]">
                    <span className="text-[10px] uppercase tracking-wider text-white/60">
                      Room Code
                    </span>
                    <span className="font-mono text-lg font-bold tracking-widest">
                      {activeRoom.code}
                    </span>
                    <button
                      type="button"
                      onClick={() => void handleCopyCode()}
                      className="ml-1 inline-flex items-center gap-1.5 rounded-lg bg-white/10! px-2.5 py-1.5 text-[11px] font-semibold text-white hover:text-[#D4AF37]"
                      title="Copy Code"
                    >
                      {copiedCode ? (
                        <>
                          <Check className="w-3.5 h-3.5 text-emerald-400" />
                          Copied
                        </>
                      ) : (
                        <>
                          <Copy className="w-3.5 h-3.5" />
                          Copy Code
                        </>
                      )}
                    </button>
                  </div>

                  {activeRoom.classroomId && (
                    <Link
                      href={
                        userRole === "teacher" ||
                        (activeRoom.hostUserId != null &&
                          activeRoom.hostUserId === user?.id) ||
                        activeRoom.members.some(
                          (m) => m.role === "Host" && m.name === displayName
                        )
                          ? `/teacher/classrooms/${activeRoom.classroomId}`
                          : `/student-classes/classrooms/${activeRoom.classroomId}`
                      }
                      className="rounded-full border! border-[#E6E0D4]! bg-[#FAF8F4]! px-4 py-2 text-xs font-semibold text-[#0A0A0B] no-underline hover:border-[#D4AF37]!"
                    >
                      Classroom Page →
                    </Link>
                  )}
                </div>
              </div>

              <div className="grid grid-cols-1 lg:grid-cols-12 gap-6 items-start">
                {/* Shared Piece & Launch */}
                <div className="lg:col-span-7 rounded-2xl bg-[#FAF8F4] border border-[#E6E0D4] p-5 space-y-4">
                  <div className="flex items-center justify-between gap-2">
                    <div className="flex items-center gap-2 text-xs font-bold uppercase tracking-wider text-[#8E6F18]">
                      <Music2 className="w-4 h-4 text-[#D4AF37]" />
                      Selected Piece
                    </div>
                    <span className="text-xs font-semibold text-[#6E6E73]">
                      {activeRoom.bpm} BPM
                    </span>
                  </div>

                  <div>
                    <h3 className="font-playfair text-xl font-bold text-[#0A0A0B]">
                      {activeRoom.piece.title}
                    </h3>
                    <p className="text-xs text-[#6E6E73] mt-0.5">
                      {activeRoom.piece.subtitle}
                    </p>
                  </div>

                  <div>
                    <label className="block text-[11px] font-semibold uppercase tracking-wider text-[#6E6E73] mb-1.5">
                      Choose Piece
                    </label>
                    <select
                      value={`${activeRoom.piece.kind}:${activeRoom.piece.fkid}:${activeRoom.piece.id}`}
                      onChange={(e) => handleChangeRoomPiece(e.target.value)}
                      className="w-full rounded-xl border border-[#D8D2C6] bg-white px-3.5 py-2.5 text-sm text-[#0A0A0B]"
                    >
                      {pieceOptions.map((opt) => (
                        <option
                          key={`${opt.kind}:${opt.fkid}:${opt.id}`}
                          value={`${opt.kind}:${opt.fkid}:${opt.id}`}
                        >
                          {opt.title} — {opt.subtitle} ({opt.bpm} BPM)
                        </option>
                      ))}
                    </select>
                  </div>

                  <div className="flex flex-wrap items-center gap-3 pt-2">
                    <button
                      type="button"
                      onClick={handleLaunchSyncPractice}
                      className="inline-flex items-center gap-2 rounded-full bg-[#D4AF37]! px-6 py-3 text-xs font-bold uppercase tracking-wider text-[#0A0A0B] hover:bg-[#e3c252]!"
                    >
                      <Play className="w-4 h-4 fill-current" />
                      Start Practice
                    </button>

                    <button
                      type="button"
                      onClick={() => toggleGroupMetronome(activeRoom.bpm)}
                      className={`inline-flex items-center gap-2 rounded-full px-5 py-3 text-xs font-semibold border! ${
                        metronomeOn
                          ? "bg-[#0A0A0B]! text-[#D4AF37] border-[#0A0A0B]!"
                          : "bg-white! text-[#0A0A0B] border-[#D8D2C6]!"
                      }`}
                    >
                      {metronomeOn ? (
                        <>
                          <VolumeX className="w-4 h-4" />
                          Stop Metronome
                        </>
                      ) : (
                        <>
                          <Volume2 className="w-4 h-4" />
                          Metronome ({activeRoom.bpm} BPM)
                        </>
                      )}
                    </button>
                  </div>
                </div>

                {/* Members */}
                <div className="lg:col-span-5 rounded-2xl bg-[#FAF8F4] border border-[#E6E0D4] p-5 space-y-3">
                  <h4 className="text-xs font-bold uppercase tracking-wider text-[#6E6E73]">
                    Players ({activeRoom.members.length})
                  </h4>
                  <ul className="space-y-2 list-none p-0 m-0">
                    {activeRoom.members.map((m, idx) => (
                      <li
                        key={`${m.name}-${idx}`}
                        className="flex items-center justify-between rounded-xl bg-white border border-[#ECE7DC] px-3.5 py-2.5"
                      >
                        <div>
                          <p className="text-sm font-semibold text-[#0A0A0B]">
                            {m.name}
                          </p>
                          <p className="text-[11px] text-[#6E6E73]">{m.role}</p>
                        </div>
                        <span className="rounded-full bg-emerald-100 px-2.5 py-0.5 text-[11px] font-semibold text-emerald-800">
                          {m.ready ? "Ready" : "Joining"}
                        </span>
                      </li>
                    ))}
                  </ul>
                </div>
              </div>
            </section>
          )}

          {/* Join & Create Split Grid */}
          <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
            {/* Join Session by 6-Character Code */}
            <section className="rounded-3xl bg-[#FEFEFE] border border-[#E6E0D4] p-6 sm:p-8 shadow-sm flex flex-col justify-between gap-6">
              <div className="space-y-2">
                <span className="text-[11px] font-bold uppercase tracking-[0.2em] text-[#8E6F18]">
                  Join a Room
                </span>
                <h2 className="font-playfair text-2xl sm:text-3xl font-bold text-[#0A0A0B]">
                  Enter Class Code
                </h2>
                <p className="text-sm text-[#6E6E73]">
                  Enter a 6-character class code to join.
                </p>
              </div>

              <div className="space-y-3">
                <input
                  type="text"
                  maxLength={6}
                  value={joinCode}
                  onChange={(e) => setJoinCode(e.target.value.toUpperCase())}
                  placeholder="e.g. ABC123"
                  onKeyDown={(e) => {
                    if (e.key === "Enter") void handleJoinByCode();
                  }}
                  className="w-full rounded-2xl border border-[#D8D2C6] bg-[#FAF8F4] px-5 py-4 text-center text-2xl font-mono font-bold tracking-[0.35em] text-[#0A0A0B] placeholder:text-[#AEAEB2] focus:border-[#D4AF37] focus:outline-none"
                />
                {joinError && (
                  <p className="text-xs font-medium text-red-600">{joinError}</p>
                )}
                <div className="flex flex-col sm:flex-row gap-2.5">
                  <button
                    type="button"
                    disabled={joining}
                    onClick={() => void handleJoinByCode()}
                    className="flex-1 rounded-full bg-[#0A0A0B]! px-6 py-3.5 text-xs font-bold uppercase tracking-wider text-[#D4AF37] hover:bg-[#1C1C1F]! disabled:opacity-60"
                  >
                    {joining ? "Joining…" : "Join Room"}
                  </button>
                  <button
                    type="button"
                    onClick={() => {
                      setJoinCode("KEY101");
                      void handleJoinByCode("KEY101");
                    }}
                    className="rounded-full border! border-[#D8D2C6]! bg-[#FAF8F4]! px-5 py-3.5 text-xs font-semibold text-[#151517] hover:border-[#D4AF37]!"
                  >
                    Try Sample Room
                  </button>
                </div>
              </div>
            </section>

            {/* Create New Group Play Session */}
            <section className="rounded-3xl bg-[#FEFEFE] border border-[#E6E0D4] p-6 sm:p-8 shadow-sm">
              <form onSubmit={handleCreateSession} className="space-y-5">
                <div className="space-y-2">
                  <span className="text-[11px] font-bold uppercase tracking-[0.2em] text-[#8E6F18]">
                    Host a Room
                  </span>
                  <h2 className="font-playfair text-2xl sm:text-3xl font-bold text-[#0A0A0B]">
                    Create a Practice Room
                  </h2>
                  <p className="text-sm text-[#6E6E73]">
                    Share a 6-character code and pick a piece for everyone to play.
                  </p>
                </div>

                <div className="space-y-3">
                  <div>
                    <label className="block text-xs font-semibold text-[#151517] mb-1">
                      Room Name
                    </label>
                    <input
                      type="text"
                      value={roomName}
                      onChange={(e) => setRoomName(e.target.value)}
                      placeholder="Saturday Beginners Class"
                      className="w-full rounded-xl border border-[#D8D2C6] bg-[#FAF8F4] px-4 py-2.5 text-sm text-[#0A0A0B] focus:border-[#D4AF37] focus:outline-none"
                    />
                  </div>

                  <div>
                    <label className="block text-xs font-semibold text-[#151517] mb-1">
                      Choose a Piece
                    </label>
                    <select
                      value={selectedPieceKey}
                      onChange={(e) => setSelectedPieceKey(e.target.value)}
                      className="w-full rounded-xl border border-[#D8D2C6] bg-[#FAF8F4] px-4 py-2.5 text-sm text-[#0A0A0B] focus:border-[#D4AF37] focus:outline-none"
                    >
                      {pieceOptions.map((opt) => (
                        <option
                          key={`${opt.kind}:${opt.fkid}:${opt.id}`}
                          value={`${opt.kind}:${opt.fkid}:${opt.id}`}
                        >
                          {opt.title} — {opt.subtitle} ({opt.bpm} BPM)
                        </option>
                      ))}
                    </select>
                  </div>
                </div>

                <button
                  type="submit"
                  disabled={creating}
                  className="w-full inline-flex items-center justify-center gap-2 rounded-full bg-[#D4AF37]! px-6 py-3.5 text-xs font-bold uppercase tracking-wider text-[#0A0A0B] hover:bg-[#e3c252]! disabled:opacity-60"
                >
                  <Plus className="w-4 h-4" />
                  {creating ? "Creating Room…" : "Create Room"}
                </button>
              </form>
            </section>
          </div>
        </div>
      </div>
      <Footer />
    </>
  );
}

export default function GroupPlayPage() {
  return (
    <Suspense
      fallback={
        <div className="min-h-screen bg-[#F8F6F1] flex items-center justify-center text-[#6E6E73]">
          Loading Group Play…
        </div>
      }
    >
      <GroupPlayInner />
    </Suspense>
  );
}
