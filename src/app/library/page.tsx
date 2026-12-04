"use client";

import React, { Suspense, useCallback, useEffect, useMemo, useState } from "react";
import Image from "next/image";
import Link from "next/link";
import { useSearchParams } from "next/navigation";
import {
  BookOpen,
  Compass,
  Crown,
  FileMusic,
  Heart,
  Library as LibraryIcon,
  Play,
  RefreshCw,
  ShieldCheck,
  Sparkles,
  Ticket,
  Trophy,
  Upload,
} from "lucide-react";
import type { LibraryCollection, LibrarySong } from "@/types/keynata";
import SearchSongs, {
  DEFAULT_SONG_FILTERS,
  type SongFilters,
} from "@/components/library/searchSongs";
import SongRow from "./songrow";
import GetPopupContainer from "@/components/favouritepopup/favouritepopup";
import { getSupabaseBrowserClient } from "@/lib/supabase/browserclient";
import { useSubscription } from "@/hooks/subscribed/issubscribed";
import UploadSheetButton from "@/features/components/uploadmusicsheet";
import Footer from "@/features/home/footer";

type LibraryTab = "explore" | "collections" | "favorites" | "uploads";

interface UserUploadedSheet {
  id: string;
  title: string;
  composer: string | null;
  file_name: string;
  measures: number | null;
  time_signature: string | null;
  tempo_bpm: number | null;
  created_at?: string;
}

const LOCAL_FAV_STORAGE_KEY = "keynata_library_favorites";

function LibraryPageContent() {
  const searchParams = useSearchParams();
  const supabase = useMemo(() => getSupabaseBrowserClient(), []);
  const { isSubscribed } = useSubscription();

  const initialCollection = searchParams.get("collection");
  const initialTab = (searchParams.get("tab") as LibraryTab | null) || "explore";

  const [activeTab, setActiveTab] = useState<LibraryTab>(
    initialCollection ? "explore" : initialTab
  );
  const [songs, setSongs] = useState<LibrarySong[]>([]);
  const [collections, setCollections] = useState<LibraryCollection[]>([]);
  const [counts, setCounts] = useState({ free: 0, paid: 0, publicDomain: 0 });
  const [loading, setLoading] = useState(true);

  const [userId, setUserId] = useState<string | null>(null);
  const [liked, setLiked] = useState<Record<string, boolean>>({});
  const [challengeTickets, setChallengeTickets] = useState<number>(3);
  const [uploads, setUploads] = useState<UserUploadedSheet[]>([]);
  const [loadingUploads, setLoadingUploads] = useState(false);

  const [searchQuery, setSearchQuery] = useState("");
  const [filters, setFilters] = useState<SongFilters>({
    ...DEFAULT_SONG_FILTERS,
    collection: initialCollection,
  });

  const [selectedCollectionSlug, setSelectedCollectionSlug] = useState<string | null>(
    initialCollection
  );
  const [challengePopupSong, setChallengePopupSong] = useState<LibrarySong | null>(null);

  const loadCatalog = useCallback(async () => {
    setLoading(true);
    try {
      const res = await fetch("/api/library-catalog", { cache: "no-store" });
      if (!res.ok) throw new Error(`HTTP ${res.status}`);
      const json = await res.json();
      setSongs(Array.isArray(json.songs) ? json.songs : []);
      setCollections(Array.isArray(json.collections) ? json.collections : []);
      if (json.counts) {
        setCounts({
          free: Number(json.counts.free || 0),
          paid: Number(json.counts.paid || 0),
          publicDomain: Number(json.counts.publicDomain || 0),
        });
      }
    } catch (err) {
      console.warn("Failed to fetch /api/library-catalog:", err);
    } finally {
      setLoading(false);
    }
  }, []);

  const loadUserContext = useCallback(async () => {
    try {
      const localRaw = localStorage.getItem(LOCAL_FAV_STORAGE_KEY);
      if (localRaw) {
        const parsed = JSON.parse(localRaw) as Record<string, boolean>;
        setLiked(parsed);
      }
    } catch {
      // ignore localStorage errors
    }

    try {
      const localTickets = Number(localStorage.getItem("keynata_challenge_tickets"));
      if (!Number.isNaN(localTickets) && localTickets > 0) {
        setChallengeTickets(localTickets);
      }
    } catch {
      // ignore
    }

    try {
      const {
        data: { session },
      } = await supabase.auth.getSession();
      const user = session?.user;
      setUserId(user?.id ?? null);

      if (user?.id) {
        const [favRes, goalRes, sheetsRes] = await Promise.all([
          supabase.from("favorites").select("song_id").eq("user_id", user.id),
          supabase
            .from("daily_practice_goals")
            .select("challenge_tickets")
            .eq("user_id", user.id)
            .maybeSingle(),
          supabase
            .from("user_music_sheets")
            .select("id, title, composer, file_name, measures, time_signature, tempo_bpm, created_at")
            .eq("user_id", user.id)
            .order("created_at", { ascending: false }),
        ]);

        if (!favRes.error && Array.isArray(favRes.data)) {
          const map: Record<string, boolean> = {};
          favRes.data.forEach((row: { song_id: string }) => {
            if (row.song_id) map[row.song_id] = true;
          });
          setLiked((prev) => ({ ...prev, ...map }));
        }

        if (!goalRes.error && typeof goalRes.data?.challenge_tickets === "number") {
          setChallengeTickets(goalRes.data.challenge_tickets);
        }

        if (!sheetsRes.error && Array.isArray(sheetsRes.data)) {
          setUploads(sheetsRes.data as UserUploadedSheet[]);
        }
      }
    } catch (err) {
      console.warn("User context fetch warning:", err);
    }
  }, [supabase]);

  useEffect(() => {
    loadCatalog();
    loadUserContext();
  }, [loadCatalog, loadUserContext]);

  const refreshUploads = async () => {
    if (!userId) return;
    setLoadingUploads(true);
    try {
      const { data, error } = await supabase
        .from("user_music_sheets")
        .select("id, title, composer, file_name, measures, time_signature, tempo_bpm, created_at")
        .eq("user_id", userId)
        .order("created_at", { ascending: false });
      if (!error && Array.isArray(data)) {
        setUploads(data as UserUploadedSheet[]);
      }
    } finally {
      setLoadingUploads(false);
    }
  };

  const handleToggleLike = async (songId: string) => {
    const currentlyLiked = !!liked[songId];
    const nextLiked = { ...liked, [songId]: !currentlyLiked };
    setLiked(nextLiked);

    try {
      localStorage.setItem(LOCAL_FAV_STORAGE_KEY, JSON.stringify(nextLiked));
    } catch {
      // ignore
    }

    if (!userId) return;

    try {
      if (currentlyLiked) {
        await supabase
          .from("favorites")
          .delete()
          .eq("user_id", userId)
          .eq("song_id", songId);
      } else {
        await supabase.from("favorites").insert({ user_id: userId, song_id: songId });
      }
    } catch (err) {
      console.warn("Favorite sync warning:", err);
    }
  };

  const filteredSongs = useMemo(() => {
    const q = searchQuery.trim().toLowerCase();
    const list = songs.filter((s) => {
      if (q) {
        const hay = [
          s.title,
          s.subtitle,
          s.composer,
          s.genre,
          s.key_signature,
          ...(s.tags || []),
        ]
          .join(" ")
          .toLowerCase();
        if (!hay.includes(q)) return false;
      }

      if (filters.accessTier !== "all" && s.access_tier !== filters.accessTier) {
        return false;
      }

      if (filters.genre && s.genre.toLowerCase() !== filters.genre.toLowerCase()) {
        return false;
      }

      if (
        filters.difficulty &&
        s.difficulty_tier.toLowerCase() !== filters.difficulty.toLowerCase()
      ) {
        return false;
      }

      if (s.difficulty_level < filters.levelMin || s.difficulty_level > filters.levelMax) {
        return false;
      }

      if (
        filters.collection &&
        !s.collection_slugs.some(
          (c) => c.toLowerCase() === filters.collection?.toLowerCase()
        )
      ) {
        return false;
      }

      return true;
    });

    const sorted = [...list];
    sorted.sort((a, b) => {
      switch (filters.sort) {
        case "title_asc":
          return a.title.localeCompare(b.title);
        case "level_asc":
          return a.difficulty_level - b.difficulty_level || a.title.localeCompare(b.title);
        case "level_desc":
          return b.difficulty_level - a.difficulty_level || a.title.localeCompare(b.title);
        case "rating_desc":
          return b.rating - a.rating || a.title.localeCompare(b.title);
        case "newest":
          return Number(b.is_new) - Number(a.is_new) || a.title.localeCompare(b.title);
        case "featured":
        default:
          return (
            Number(b.is_featured) - Number(a.is_featured) ||
            a.difficulty_level - b.difficulty_level
          );
      }
    });

    return sorted;
  }, [songs, searchQuery, filters]);

  const isFiltering =
    searchQuery.trim() !== "" ||
    filters.genre !== null ||
    filters.difficulty !== null ||
    filters.accessTier !== "all" ||
    filters.levelMin > 1 ||
    filters.levelMax < 18 ||
    filters.collection !== null ||
    filters.sort !== "featured";

  const favoriteSongs = useMemo(() => songs.filter((s) => liked[s.id]), [songs, liked]);

  const challengePieces = useMemo(() => {
    const tagged = songs.filter((s) =>
      s.collection_slugs.includes("seasonal-folk-challenge")
    );
    return (tagged.length > 0 ? tagged : songs.filter((s) => s.access_tier === "free")).slice(
      0,
      3
    );
  }, [songs]);

  const freeFeaturedSongs = useMemo(
    () => songs.filter((s) => s.access_tier === "free").slice(0, 10),
    [songs]
  );

  const classicalSongs = useMemo(
    () =>
      songs.filter(
        (s) =>
          s.collection_slugs.includes("classical-masters") ||
          s.genre === "classical" ||
          s.genre === "baroque"
      ),
    [songs]
  );

  const techniqueAndReadingSongs = useMemo(
    () =>
      songs.filter(
        (s) =>
          s.collection_slugs.includes("scale-ninja") ||
          s.collection_slugs.includes("sight-reading-samurai") ||
          s.collection_slugs.includes("czerny-hanon-etudes") ||
          s.genre === "etude_technique" ||
          s.genre === "sight_reading"
      ),
    [songs]
  );

  const romanticAndJazzSongs = useMemo(
    () =>
      songs.filter(
        (s) =>
          s.collection_slugs.includes("romantic-nocturnes") ||
          s.collection_slugs.includes("ragtime-jazz-roots") ||
          s.genre === "romantic" ||
          s.genre === "ragtime_jazz"
      ),
    [songs]
  );

  const activeCollectionObj = useMemo(
    () => collections.find((c) => c.slug === selectedCollectionSlug) ?? collections[0] ?? null,
    [collections, selectedCollectionSlug]
  );

  const activeCollectionSongs = useMemo(() => {
    if (!activeCollectionObj) return [];
    return songs.filter((s) => s.collection_slugs.includes(activeCollectionObj.slug));
  }, [songs, activeCollectionObj]);

  if (loading) {
    return (
      <div className="min-h-screen bg-[#F8F6F1] flex flex-col items-center justify-center gap-3">
        <div className="w-11 h-11 rounded-full border-2 border-[#D4AF37] border-t-transparent animate-spin" />
        <p className="text-sm text-[#6E6E73] font-medium">
          Loading Keynata Music Library…
        </p>
      </div>
    );
  }

  return (
    <div className="min-h-screen bg-[#F8F6F1] flex flex-col">
      {/* Obsidian Luxury Hero & Search */}
      <header className="bg-[#0A0A0B] text-[#F8F6F1] border-b border-[#D4AF37]/20">
        <div className="max-w-[1280px] mx-auto px-4 sm:px-6 pt-8 pb-8 space-y-6">
          <div className="flex flex-col lg:flex-row lg:items-end justify-between gap-4">
            <div className="space-y-2">
              <div className="flex flex-wrap items-center gap-2">
                <span className="inline-flex items-center gap-1.5 rounded-full bg-[#D4AF37]/15 border border-[#D4AF37]/40 px-3 py-1 text-[11px] font-semibold uppercase tracking-[0.14em] text-[#D4AF37]">
                  <LibraryIcon className="w-3.5 h-3.5" />
                  Keynata Repertoire
                </span>
              </div>

              <h1 className="font-playfair text-3xl sm:text-4xl lg:text-5xl font-bold tracking-tight text-[#F8F6F1]">
                Music Library
              </h1>
              <p className="text-sm sm:text-base text-white/70 max-w-2xl">
                Play classical favorites, etudes, and practice pieces.
              </p>
            </div>

            <div className="flex flex-wrap items-center gap-2.5 shrink-0">
              {!isSubscribed && (
                <Link
                  href="/pricing"
                  className="inline-flex items-center gap-2 rounded-full bg-gradient-to-r from-[#D4AF37] to-[#F0CE68] px-4 py-2.5 text-xs sm:text-sm font-bold text-[#0A0A0B] no-underline hover:opacity-95 transition-opacity"
                >
                  <Crown className="w-4 h-4" />
                  Unlock Pro
                </Link>
              )}
            </div>
          </div>

          <SearchSongs
            filters={filters}
            onSearch={setSearchQuery}
            onFilterChange={setFilters}
            counts={counts}
          />

          {/* Navigation Tabs */}
          <div className="flex flex-wrap items-center gap-2 pt-1 border-t border-white/10">
            {[
              { id: "explore" as const, label: "Explore", icon: Compass },
              {
                id: "collections" as const,
                label: `Collections & Books (${collections.length})`,
                icon: BookOpen,
              },
              {
                id: "favorites" as const,
                label: `Favorites (${favoriteSongs.length})`,
                icon: Heart,
              },
              {
                id: "uploads" as const,
                label: `My Uploads (${uploads.length})`,
                icon: Upload,
              },
            ].map((tab) => {
              const Icon = tab.icon;
              const active = activeTab === tab.id;
              return (
                <button
                  key={tab.id}
                  type="button"
                  onClick={() => setActiveTab(tab.id)}
                  className={`inline-flex items-center gap-2 rounded-full px-4 py-2 text-xs sm:text-sm font-semibold transition-all ${
                    active
                      ? "bg-[#D4AF37] text-[#0A0A0B]"
                      : "bg-white/5 text-white/75 hover:bg-white/10 hover:text-white"
                  }`}
                >
                  <Icon className="w-4 h-4" />
                  {tab.label}
                </button>
              );
            })}
          </div>
        </div>
      </header>

      {/* Main Content */}
      <div className="flex-1 max-w-[1280px] w-full mx-auto px-4 sm:px-6 py-8 sm:py-10 space-y-10">
        {/* EXPLORE TAB */}
        {activeTab === "explore" && (
          <>
            {isFiltering ? (
              filteredSongs.length === 0 ? (
                <div className="rounded-3xl border border-dashed border-[#D4AF37]/40 bg-white p-10 text-center space-y-3">
                  <p className="font-playfair text-xl font-bold text-[#0A0A0B]">
                    No pieces match your current filters
                  </p>
                  <p className="text-sm text-[#6E6E73]">
                    Try widening your level range or resetting filters.
                  </p>
                  <button
                    type="button"
                    onClick={() => {
                      setSearchQuery("");
                      setFilters(DEFAULT_SONG_FILTERS);
                    }}
                    className="inline-flex items-center gap-2 rounded-full bg-[#0A0A0B] text-[#D4AF37] px-5 py-2.5 text-xs font-semibold"
                  >
                    Clear All Filters
                  </button>
                </div>
              ) : (
                <SongRow
                  title="Matching Songs"
                  subtitle={`${filteredSongs.length} pieces`}
                  songs={filteredSongs}
                  liked={liked}
                  onToggleLike={handleToggleLike}
                  isSubscribed={isSubscribed}
                />
              )
            ) : (
              <>
                {/* Monthly Challenge Banner */}
                <section className="relative overflow-hidden rounded-3xl bg-[#0A0A0B] text-[#F8F6F1] border border-[#D4AF37]/35 p-6 sm:p-8 shadow-xl">
                  <div
                    className="absolute inset-0 pointer-events-none opacity-40"
                    style={{
                      background:
                        "radial-gradient(circle at 85% 20%, rgba(212,175,55,0.28), transparent 55%)",
                    }}
                  />
                  <div className="relative z-10 grid grid-cols-1 lg:grid-cols-12 gap-6 items-center">
                    <div className="lg:col-span-7 space-y-3">
                      <div className="inline-flex items-center gap-2 rounded-full bg-[#D4AF37]/15 border border-[#D4AF37]/40 px-3 py-1 text-xs font-semibold text-[#D4AF37]">
                        <Trophy className="w-3.5 h-3.5" />
                        Monthly Classical &amp; Folk Challenge
                      </div>
                      <h2 className="font-playfair text-2xl sm:text-3xl font-bold leading-snug">
                        Score 80%+ on any featured challenge piece to earn Gold Tickets
                      </h2>
                      <p className="text-sm text-white/70 max-w-xl">
                        Play featured pieces to earn monthly trophies.
                      </p>

                      <div className="flex flex-wrap items-center gap-3 pt-1">
                        <div className="inline-flex items-center gap-2 rounded-2xl bg-white/10 border border-white/15 px-4 py-2">
                          <Ticket className="w-4 h-4 text-[#D4AF37]" />
                          <span className="text-xs text-white/75">Your Tickets:</span>
                          <span className="font-dm-mono text-base font-bold text-[#D4AF37]">
                            {challengeTickets}
                          </span>
                        </div>
                        <button
                          type="button"
                          onClick={() =>
                            setFilters({
                              ...DEFAULT_SONG_FILTERS,
                              collection: "seasonal-folk-challenge",
                            })
                          }
                          className="inline-flex items-center gap-2 rounded-full bg-[#D4AF37] text-[#0A0A0B] px-5 py-2.5 text-xs font-bold hover:opacity-95 transition-opacity"
                        >
                          View Challenge Pieces →
                        </button>
                      </div>
                    </div>

                    <div className="lg:col-span-5 grid grid-cols-1 gap-2.5">
                      {challengePieces.map((piece) => (
                        <button
                          key={piece.id}
                          type="button"
                          onClick={() => setChallengePopupSong(piece)}
                          className="flex items-center justify-between gap-3 rounded-2xl bg-[#151517]/90 border border-white/10 hover:border-[#D4AF37]/60 px-4 py-3 text-left transition-all"
                        >
                          <div className="min-w-0">
                            <p className="text-sm font-semibold text-[#F8F6F1] truncate">
                              {piece.title}
                            </p>
                            <p className="text-xs text-white/60 truncate">
                              {piece.composer} · Lvl {piece.difficulty_level}
                            </p>
                          </div>
                          <span className="inline-flex items-center gap-1 rounded-full bg-[#D4AF37]/20 border border-[#D4AF37]/40 px-3 py-1 text-[11px] font-semibold text-[#D4AF37] shrink-0">
                            <Play className="w-3 h-3 fill-[#D4AF37]" />
                            Quick Play
                          </span>
                        </button>
                      ))}
                    </div>
                  </div>
                </section>

                {/* Collections Shelves */}
                <section className="space-y-4">
                  <div className="flex items-end justify-between gap-4">
                    <div>
                      <h2 className="font-playfair text-xl sm:text-2xl font-bold text-[#0A0A0B]">
                        Curated Books &amp; Collections
                      </h2>
                      <p className="text-xs sm:text-sm text-[#6E6E73] mt-0.5">
                        Curated study bundles from beginner to advanced.
                      </p>
                    </div>
                    <button
                      type="button"
                      onClick={() => setActiveTab("collections")}
                      className="text-xs font-semibold text-[#9A7B1C] hover:underline shrink-0"
                    >
                      Browse all {collections.length} collections →
                    </button>
                  </div>

                  <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
                    {collections.map((col) => {
                      const count = songs.filter((s) =>
                        s.collection_slugs.includes(col.slug)
                      ).length;
                      return (
                        <button
                          key={col.id}
                          type="button"
                          onClick={() =>
                            setFilters({
                              ...DEFAULT_SONG_FILTERS,
                              collection: col.slug,
                            })
                          }
                          className="group text-left rounded-2xl overflow-hidden bg-[#151517] text-[#F8F6F1] border border-white/10 hover:border-[#D4AF37]/70 shadow-sm hover:shadow-xl transition-all"
                        >
                          <div className="relative h-28 w-full overflow-hidden">
                            <Image
                              src={col.cover_image || "/songs/s1.jpg"}
                              alt={col.title}
                              fill
                              unoptimized={Boolean(col.cover_image && !col.cover_image.startsWith("/"))}
                              sizes="(max-width: 768px) 100vw, 25vw"
                              className="object-cover opacity-75 group-hover:scale-105 transition-transform duration-500"
                            />
                            <div className="absolute inset-0 bg-gradient-to-t from-[#151517] via-[#151517]/50 to-transparent" />
                            <div className="absolute top-2.5 left-2.5 flex items-center gap-1.5">
                              {col.access_tier === "paid" ? (
                                <span className="rounded-full bg-[#0A0A0B]/85 border border-[#D4AF37]/50 px-2 py-0.5 text-[10px] font-bold text-[#D4AF37]">
                                  PRO
                                </span>
                              ) : (
                                <span className="rounded-full bg-emerald-500 px-2 py-0.5 text-[10px] font-bold text-[#0A0A0B]">
                                  FREE
                                </span>
                              )}
                              <span className="rounded-full bg-black/70 px-2 py-0.5 text-[10px] font-dm-mono text-white/80">
                                Lvl {col.level_min}–{col.level_max}
                              </span>
                            </div>
                          </div>
                          <div className="p-4">
                            <h3 className="font-playfair text-base font-bold text-[#F8F6F1] group-hover:text-[#D4AF37] transition-colors">
                              {col.title}
                            </h3>
                            <p className="text-xs text-white/65 line-clamp-2 mt-1">
                              {col.subtitle}
                            </p>
                            <p className="text-[11px] font-dm-mono text-[#D4AF37] mt-2.5">
                              {count} {count === 1 ? "piece" : "pieces"} →
                            </p>
                          </div>
                        </button>
                      );
                    })}
                  </div>
                </section>

                {/* Curated Song Shelves */}
                <SongRow
                  title="Free to Play"
                  subtitle="Jump straight in with Wait Mode & accompaniment"
                  songs={freeFeaturedSongs}
                  liked={liked}
                  onToggleLike={handleToggleLike}
                  isSubscribed={isSubscribed}
                  layout="shelf"
                />

                <SongRow
                  title="Classical Masters & Baroque"
                  subtitle="Bach, Beethoven, Mozart, Clementi & Pachelbel"
                  songs={classicalSongs}
                  liked={liked}
                  onToggleLike={handleToggleLike}
                  isSubscribed={isSubscribed}
                />

                <SongRow
                  title="Scale Ninja, Etudes & Sight-Reading Samurai"
                  subtitle="Targeted velocity, finger patterns, and graded reading challenges"
                  songs={techniqueAndReadingSongs}
                  liked={liked}
                  onToggleLike={handleToggleLike}
                  isSubscribed={isSubscribed}
                />

                <SongRow
                  title="Romantic Nocturnes & Ragtime"
                  subtitle="Chopin, Debussy, Schubert, Satie & Scott Joplin"
                  songs={romanticAndJazzSongs}
                  liked={liked}
                  onToggleLike={handleToggleLike}
                  isSubscribed={isSubscribed}
                />

                {/* All Songs grid */}
                <SongRow
                  title="All Songs"
                  songs={songs}
                  liked={liked}
                  onToggleLike={handleToggleLike}
                  isSubscribed={isSubscribed}
                />
              </>
            )}
          </>
        )}

        {/* COLLECTIONS & BOOKS TAB */}
        {activeTab === "collections" && (
          <div className="space-y-8">
            <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-4 gap-4">
              {collections.map((col) => {
                const selected = activeCollectionObj?.slug === col.slug;
                const count = songs.filter((s) =>
                  s.collection_slugs.includes(col.slug)
                ).length;
                return (
                  <button
                    key={col.id}
                    type="button"
                    onClick={() => setSelectedCollectionSlug(col.slug)}
                    className={`text-left rounded-2xl p-4 border transition-all ${
                      selected
                        ? "bg-[#0A0A0B] text-[#F8F6F1] border-[#D4AF37] shadow-lg"
                        : "bg-white text-[#0A0A0B] border-[#E6E0D4] hover:border-[#D4AF37]/60"
                    }`}
                  >
                    <div className="flex items-center justify-between gap-2 mb-2">
                      <span
                        className={`text-[10px] font-bold uppercase px-2 py-0.5 rounded-full ${
                          col.access_tier === "paid"
                            ? "bg-[#D4AF37]/20 text-[#D4AF37]"
                            : "bg-emerald-500/20 text-emerald-700"
                        }`}
                      >
                        {col.access_tier === "paid" ? "PRO" : "FREE"}
                      </span>
                      <span className="text-[11px] font-dm-mono opacity-70">
                        Lvl {col.level_min}–{col.level_max}
                      </span>
                    </div>
                    <h3 className="font-playfair text-lg font-bold">{col.title}</h3>
                    <p
                      className={`text-xs mt-1 line-clamp-2 ${
                        selected ? "text-white/70" : "text-[#6E6E73]"
                      }`}
                    >
                      {col.subtitle}
                    </p>
                    <p className="text-xs font-semibold text-[#D4AF37] mt-3">
                      {count} pieces
                    </p>
                  </button>
                );
              })}
            </div>

            {activeCollectionObj && (
              <div className="space-y-6">
                <div className="rounded-3xl bg-white border border-[#E6E0D4] p-6 flex flex-col sm:flex-row sm:items-center justify-between gap-4">
                  <div>
                    <p className="text-xs font-semibold uppercase tracking-[0.14em] text-[#9A7B1C]">
                      Selected Collection · Lvl {activeCollectionObj.level_min}–
                      {activeCollectionObj.level_max}
                    </p>
                    <h2 className="font-playfair text-2xl font-bold text-[#0A0A0B] mt-1">
                      {activeCollectionObj.title}
                    </h2>
                    <p className="text-sm text-[#6E6E73] mt-1">
                      {activeCollectionObj.description || activeCollectionObj.subtitle}
                    </p>
                  </div>
                  <span className="inline-flex items-center gap-1.5 rounded-full bg-[#0A0A0B] text-[#D4AF37] px-4 py-2 text-xs font-semibold shrink-0">
                    <ShieldCheck className="w-4 h-4" />
                    {activeCollectionSongs.length} Pieces Included
                  </span>
                </div>

                {activeCollectionSongs.length > 0 ? (
                  <SongRow
                    title=""
                    songs={activeCollectionSongs}
                    liked={liked}
                    onToggleLike={handleToggleLike}
                    isSubscribed={isSubscribed}
                  />
                ) : (
                  <p className="text-sm text-[#6E6E73] text-center py-10">
                    No pieces in this collection yet.
                  </p>
                )}
              </div>
            )}
          </div>
        )}

        {/* FAVORITES TAB */}
        {activeTab === "favorites" && (
          <div className="space-y-6">
            {favoriteSongs.length === 0 ? (
              <div className="border-2 border-dashed border-[#D6CFC0] bg-white rounded-3xl flex items-center justify-center px-6 sm:px-12 py-12">
                <div className="flex flex-col sm:flex-row items-center text-center sm:text-left gap-6 sm:gap-10">
                  <div className="relative w-28 h-28 sm:w-36 sm:h-36 shrink-0">
                    <Image
                      src="/assets/favoritevinyl.png"
                      alt="No favorites"
                      className="object-contain"
                      height={144}
                      width={144}
                    />
                  </div>
                  <div className="flex flex-col items-center sm:items-start gap-2">
                    <h2 className="font-playfair text-2xl font-bold text-[#0A0A0B]">
                      No favorite songs saved yet
                    </h2>
                    <p className="text-sm text-[#6E6E73] max-w-md">
                      Tap the heart icon on any piece in the library to bookmark it for instant daily warmups and performance prep.
                    </p>
                    <button
                      type="button"
                      onClick={() => setActiveTab("explore")}
                      className="mt-2 inline-flex items-center gap-2 rounded-full bg-[#D4AF37] text-[#0A0A0B] font-bold text-xs px-5 py-2.5"
                    >
                      Explore Music Library →
                    </button>
                  </div>
                </div>
              </div>
            ) : (
              <SongRow
                title="Your Saved Songs"
                songs={favoriteSongs}
                liked={liked}
                onToggleLike={handleToggleLike}
                isSubscribed={isSubscribed}
              />
            )}
          </div>
        )}

        {/* MY UPLOADS TAB */}
        {activeTab === "uploads" && (
          <div className="space-y-6">
            <div className="rounded-3xl bg-[#0A0A0B] text-[#F8F6F1] border border-[#D4AF37]/30 p-6 sm:p-8 flex flex-col md:flex-row md:items-center justify-between gap-6">
              <div className="space-y-2 max-w-xl">
                <span className="inline-flex items-center gap-1.5 text-xs font-semibold uppercase tracking-[0.14em] text-[#D4AF37]">
                  <Sparkles className="w-3.5 h-3.5" />
                  Personal Sheet Music
                </span>
                <h2 className="font-playfair text-2xl sm:text-3xl font-bold">
                  Upload Sheet Music
                </h2>
                <p className="text-sm text-white/70">
                  Add your own piano sheet music to practice with Wait Mode and live feedback.
                </p>
              </div>

              <div className="flex flex-col sm:flex-row items-start sm:items-center gap-3 shrink-0">
                {userId ? (
                  <>
                    <UploadSheetButton />
                    <button
                      type="button"
                      onClick={refreshUploads}
                      disabled={loadingUploads}
                      className="inline-flex items-center gap-2 rounded-xl bg-white/10 border border-white/15 px-4 py-3 text-xs font-semibold text-[#F8F6F1] hover:bg-white/15"
                    >
                      <RefreshCw
                        className={`w-4 h-4 ${loadingUploads ? "animate-spin" : ""}`}
                      />
                      Refresh
                    </button>
                  </>
                ) : (
                  <Link
                    href="/login"
                    className="inline-flex items-center gap-2 rounded-full bg-[#D4AF37] text-[#0A0A0B] px-6 py-3 text-sm font-bold no-underline"
                  >
                    Sign In to Upload Sheets
                  </Link>
                )}
              </div>
            </div>

            {uploads.length === 0 ? (
              <div className="rounded-3xl border border-dashed border-[#D6CFC0] bg-white p-10 text-center space-y-2">
                <FileMusic className="w-10 h-10 text-[#D4AF37] mx-auto" />
                <p className="font-playfair text-xl font-bold text-[#0A0A0B]">
                  No personal sheet uploads yet
                </p>
                <p className="text-sm text-[#6E6E73]">
                  Upload your own sheet music to practice it here.
                </p>
              </div>
            ) : (
              <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-4">
                {uploads.map((sheet) => (
                  <div
                    key={sheet.id}
                    className="rounded-2xl bg-white border border-[#E6E0D4] p-5 flex flex-col justify-between gap-4 shadow-sm hover:border-[#D4AF37]/60 transition-colors"
                  >
                    <div>
                      <div className="flex items-center justify-between gap-2 mb-2">
                        <span className="inline-flex items-center gap-1 rounded-full bg-[#D4AF37]/15 text-[#9A7B1C] px-2.5 py-0.5 text-[10px] font-bold uppercase">
                          Personal Score
                        </span>
                        <span className="text-xs font-dm-mono text-[#6E6E73]">
                          {sheet.time_signature || "4/4"} · {sheet.tempo_bpm || 100} BPM
                        </span>
                      </div>
                      <h3 className="font-playfair text-lg font-bold text-[#0A0A0B] line-clamp-1">
                        {sheet.title}
                      </h3>
                      <p className="text-xs text-[#6E6E73] mt-0.5">
                        {sheet.composer || sheet.file_name}
                        {sheet.measures ? ` · ${sheet.measures} bars` : ""}
                      </p>
                    </div>

                    <Link
                      href={`/my-sheet/${sheet.id}`}
                      className="inline-flex items-center justify-center gap-2 rounded-full bg-[#0A0A0B] text-[#D4AF37] px-4 py-2.5 text-xs font-bold no-underline hover:bg-[#1C1C1E] transition-colors"
                    >
                      <Play className="w-3.5 h-3.5 fill-[#D4AF37]" />
                      Practice in Studio
                    </Link>
                  </div>
                ))}
              </div>
            )}
          </div>
        )}
      </div>

      {challengePopupSong && (
        <GetPopupContainer
          dialogueSong={challengePopupSong}
          openDialogue={true}
          setOpenDialogue={(val) => {
            if (typeof val === "function") {
              setChallengePopupSong(val(true) ? challengePopupSong : null);
            } else if (!val) {
              setChallengePopupSong(null);
            }
          }}
          liked={liked}
          onToggleLike={handleToggleLike}
          isSubscribed={isSubscribed}
        />
      )}

      <Footer />
    </div>
  );
}

export default function LibraryPage() {
  return (
    <Suspense
      fallback={
        <div className="min-h-screen bg-[#F8F6F1] flex items-center justify-center">
          <p className="text-sm text-[#6E6E73]">Loading Keynata Music Library…</p>
        </div>
      }
    >
      <LibraryPageContent />
    </Suspense>
  );
}
