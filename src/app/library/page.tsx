"use client";

import React, { Suspense, useCallback, useEffect, useMemo, useRef, useState } from "react";
import Image from "next/image";
import Link from "next/link";
import { useSearchParams } from "next/navigation";
import { FileMusic, Heart, Play, RefreshCw, Trash2, Upload } from "lucide-react";
import type { LibrarySong } from "@/types/keynata";
import SearchSongs, {
  DEFAULT_SONG_FILTERS,
  type SongFilters,
} from "@/components/library/searchSongs";
import SongRow from "./songrow";
import { getSupabaseBrowserClient } from "@/lib/supabase/browserclient";
import { useSubscription } from "@/hooks/subscribed/issubscribed";
import UploadSheetButton from "@/features/components/uploadmusicsheet";
import Footer from "@/features/home/footer";

type LibraryTab = "explore" | "favorites" | "uploads";

interface UserUploadedSheet {
  id: string;
  title: string;
  composer: string | null;
  file_name: string;
  file_path?: string | null;
  measures: number | null;
  time_signature: string | null;
  tempo_bpm: number | null;
  created_at?: string;
}

const GUEST_FAV_STORAGE_KEY = "keynata_favorites_guest_v1";
const USER_SHEETS_BUCKET = "user-music-sheets";

function matchesGenreFilter(song: LibrarySong, filterSlug: string): boolean {
  const fg = filterSlug.toLowerCase();
  const sg = (song.genre || "").toLowerCase();
  const tags = (song.tags || []).map((t) => t.toLowerCase());

  switch (fg) {
    case "pop-modern":
      return (
        sg === "pop_modern" ||
        sg === "pop" ||
        sg === "modern" ||
        tags.includes("modern-pop") ||
        tags.includes("pop-ballad")
      );
    case "cinematic":
      return (
        sg === "cinematic" ||
        tags.includes("cinematic") ||
        tags.includes("film-score") ||
        tags.includes("soundtrack")
      );
    case "anime-game":
      return (
        sg === "anime_game" ||
        sg === "video-game" ||
        sg === "video_game" ||
        tags.includes("anime") ||
        tags.includes("video-game") ||
        tags.includes("game")
      );
    case "lofi-chill":
      return (
        sg === "lofi_chill" ||
        tags.includes("lofi") ||
        tags.includes("chill") ||
        tags.includes("study")
      );
    case "classical":
      return sg === "classical";
    case "baroque":
      return sg === "baroque";
    case "romantic":
      return sg === "romantic";
    case "folk":
      return sg === "folk_traditional" || sg === "folk";
    case "holiday":
      return sg === "seasonal" || sg === "holiday";
    case "methods":
      return sg === "etude_technique" || sg === "sight_reading" || sg === "methods";
    case "jazz-blues":
      return (
        sg === "ragtime_jazz" ||
        sg === "jazz" ||
        sg.includes("jazz") ||
        sg.includes("blues") ||
        sg.includes("ragtime")
      );
    default:
      return sg === fg || tags.includes(fg);
  }
}

function matchesVariantFilter(song: LibrarySong, variantSlug: string): boolean {
  const v = variantSlug.toLowerCase();
  if (v === "bootcamp") {
    return (
      song.genre === "etude_technique" ||
      song.genre === "sight_reading" ||
      song.collection_slugs.some((c) =>
        [
          "scale-ninja",
          "sight-reading-samurai",
          "czerny-hanon-etudes",
          "beginner-essentials",
        ].includes(c)
      )
    );
  }
  if (v === "solos") {
    return song.backing_style !== "piano_duet";
  }
  if (v === "duets") {
    return (
      song.backing_style === "piano_duet" ||
      song.backing_style === "warm_pad" ||
      song.backing_style === "jazz_soft"
    );
  }
  return true;
}

function LibraryPageContent() {
  const searchParams = useSearchParams();
  const supabase = useMemo(() => getSupabaseBrowserClient(), []);
  const { isSubscribed } = useSubscription();

  const initialCollection = searchParams.get("collection");
  const rawTab = searchParams.get("tab");
  const initialTab: LibraryTab =
    rawTab === "favorites" || rawTab === "uploads" ? rawTab : "explore";

  const [activeTab, setActiveTab] = useState<LibraryTab>(
    initialCollection ? "explore" : initialTab
  );
  const [songs, setSongs] = useState<LibrarySong[]>([]);
  const [counts, setCounts] = useState({ free: 0, paid: 0 });
  const [loading, setLoading] = useState(true);

  const [userId, setUserId] = useState<string | null>(null);
  const [liked, setLiked] = useState<Record<string, boolean>>({});
  const [uploads, setUploads] = useState<UserUploadedSheet[]>([]);
  const [loadingUploads, setLoadingUploads] = useState(false);
  const [deletingUploadId, setDeletingUploadId] = useState<string | null>(null);
  const [uploadError, setUploadError] = useState<string | null>(null);

  const [searchQuery, setSearchQuery] = useState("");
  const [filters, setFilters] = useState<SongFilters>({
    ...DEFAULT_SONG_FILTERS,
    collection: initialCollection,
  });

  const paramCollection = searchParams.get("collection");
  const paramTab = searchParams.get("tab");
  const prevParamCollectionRef = useRef<string | null>(initialCollection);

  useEffect(() => {
    if (paramCollection) {
      prevParamCollectionRef.current = paramCollection;
      setActiveTab("explore");
      setFilters((prev) =>
        prev.collection === paramCollection
          ? prev
          : { ...DEFAULT_SONG_FILTERS, collection: paramCollection }
      );
      return;
    }

    if (prevParamCollectionRef.current !== null) {
      prevParamCollectionRef.current = null;
      setFilters((prev) => (prev.collection ? { ...prev, collection: null } : prev));
    }

    if (paramTab === "favorites" || paramTab === "uploads" || paramTab === "explore") {
      setActiveTab(paramTab);
    }
  }, [paramCollection, paramTab]);

  const loadCatalog = useCallback(async () => {
    setLoading(true);
    try {
      let catalogSongs: LibrarySong[] = [];
      let freeCount = 0;
      let paidCount = 0;

      const res = await fetch("/api/library-catalog", { cache: "no-store" }).catch(
        () => null
      );
      if (res && res.ok) {
        const json = await res.json();
        if (Array.isArray(json.songs) && json.songs.length > 0) {
          catalogSongs = json.songs;
          freeCount = Number(json.counts?.free ?? 0);
          paidCount = Number(json.counts?.paid ?? 0);
        }
      }

      if (catalogSongs.length === 0) {
        const seedRes = await fetch("/library-seed.json", { cache: "no-store" }).catch(
          () => null
        );
        if (seedRes && seedRes.ok) {
          const seedJson = await seedRes.json();
          const list = Array.isArray(seedJson)
            ? seedJson
            : Array.isArray(seedJson?.songs)
              ? seedJson.songs
              : [];
          catalogSongs = list as LibrarySong[];
        }
      }

      if (freeCount === 0 && paidCount === 0 && catalogSongs.length > 0) {
        freeCount = catalogSongs.filter((s) => s.access_tier === "free").length;
        paidCount = catalogSongs.filter((s) => s.access_tier === "paid").length;
      }

      setSongs(catalogSongs);
      setCounts({ free: freeCount, paid: paidCount });
    } catch {
      // Fallback already attempted cleanly
    } finally {
      setLoading(false);
    }
  }, []);

  const readGuestFavorites = useCallback((): Record<string, boolean> => {
    try {
      const localRaw = localStorage.getItem(GUEST_FAV_STORAGE_KEY);
      if (!localRaw) return {};
      const parsed = JSON.parse(localRaw);
      if (!parsed || typeof parsed !== "object" || Array.isArray(parsed)) return {};
      const clean: Record<string, boolean> = {};
      for (const [id, val] of Object.entries(parsed)) {
        if (val) clean[id] = true;
      }
      return clean;
    } catch {
      return {};
    }
  }, []);

  const loadUserContext = useCallback(async () => {
    try {
      const {
        data: { session },
      } = await supabase.auth.getSession();
      const user = session?.user;
      setUserId(user?.id ?? null);

      if (user?.id) {
        const [favRes, sheetsRes] = await Promise.all([
          supabase.from("favorites").select("song_id").eq("user_id", user.id),
          supabase
            .from("user_music_sheets")
            .select(
              "id, title, composer, file_name, file_path, measures, time_signature, tempo_bpm, created_at"
            )
            .eq("user_id", user.id)
            .order("created_at", { ascending: false }),
        ]);

        if (!favRes.error && Array.isArray(favRes.data)) {
          const map: Record<string, boolean> = {};
          favRes.data.forEach((row: { song_id: string }) => {
            if (row.song_id) map[row.song_id] = true;
          });
          setLiked(map);
        } else {
          setLiked({});
        }

        if (!sheetsRes.error && Array.isArray(sheetsRes.data)) {
          setUploads(sheetsRes.data as UserUploadedSheet[]);
        } else {
          setUploads([]);
        }
      } else {
        setUploads([]);
        setLiked(readGuestFavorites());
      }
    } catch {
      setUploads([]);
      setLiked(readGuestFavorites());
    }
  }, [supabase, readGuestFavorites]);

  useEffect(() => {
    void loadCatalog();
    void loadUserContext();

    const {
      data: { subscription },
    } = supabase.auth.onAuthStateChange(() => {
      void loadUserContext();
    });

    return () => {
      subscription.unsubscribe();
    };
  }, [loadCatalog, loadUserContext, supabase]);

  const refreshUploads = useCallback(async () => {
    const uid = userId;
    if (!uid) return;
    setLoadingUploads(true);
    try {
      const { data, error } = await supabase
        .from("user_music_sheets")
        .select(
          "id, title, composer, file_name, file_path, measures, time_signature, tempo_bpm, created_at"
        )
        .eq("user_id", uid)
        .order("created_at", { ascending: false });
      if (!error && Array.isArray(data)) {
        setUploads(data as UserUploadedSheet[]);
      }
    } finally {
      setLoadingUploads(false);
    }
  }, [supabase, userId]);

  const handleDeleteUpload = async (sheet: UserUploadedSheet) => {
    if (!userId || deletingUploadId) return;
    if (!window.confirm(`Delete "${sheet.title}" from your uploaded sheets?`)) return;

    setDeletingUploadId(sheet.id);
    setUploadError(null);
    try {
      const { error: dbErr } = await supabase
        .from("user_music_sheets")
        .delete()
        .eq("id", sheet.id)
        .eq("user_id", userId);
      if (dbErr) throw dbErr;

      if (sheet.file_path) {
        await supabase.storage.from(USER_SHEETS_BUCKET).remove([sheet.file_path]);
      }

      setUploads((prev) => prev.filter((u) => u.id !== sheet.id));
    } catch (err) {
      setUploadError(
        err instanceof Error ? err.message : "Could not delete sheet upload."
      );
    } finally {
      setDeletingUploadId(null);
    }
  };

  const handleToggleLike = async (songId: string) => {
    const currentlyLiked = !!liked[songId];
    const nextLiked = { ...liked };
    if (currentlyLiked) {
      delete nextLiked[songId];
    } else {
      nextLiked[songId] = true;
    }
    setLiked(nextLiked);

    if (!userId) {
      try {
        localStorage.setItem(GUEST_FAV_STORAGE_KEY, JSON.stringify(nextLiked));
      } catch {
        // ignore
      }
      return;
    }

    const revert = () => {
      setLiked((curr) => {
        const rolledBack = { ...curr };
        if (currentlyLiked) {
          rolledBack[songId] = true;
        } else {
          delete rolledBack[songId];
        }
        return rolledBack;
      });
    };

    try {
      const { error } = currentlyLiked
        ? await supabase
            .from("favorites")
            .delete()
            .eq("user_id", userId)
            .eq("song_id", songId)
        : await supabase
            .from("favorites")
            .insert({ user_id: userId, song_id: songId });

      if (error) {
        revert();
      }
    } catch {
      revert();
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

      if (filters.genre && !matchesGenreFilter(s, filters.genre)) {
        return false;
      }

      if (
        filters.difficulty &&
        s.difficulty_tier.toLowerCase() !== filters.difficulty.toLowerCase()
      ) {
        return false;
      }

      if (filters.variant && !matchesVariantFilter(s, filters.variant)) {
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
    sorted.sort(
      (a, b) =>
        Number(b.is_featured) - Number(a.is_featured) ||
        a.difficulty_level - b.difficulty_level ||
        a.title.localeCompare(b.title)
    );
    return sorted;
  }, [songs, searchQuery, filters]);

  const isFiltering =
    searchQuery.trim() !== "" ||
    filters.genre !== null ||
    filters.difficulty !== null ||
    filters.variant !== null ||
    filters.accessTier !== "all" ||
    filters.levelMin > 1 ||
    filters.levelMax < 18 ||
    filters.collection !== null;

  const favoriteSongs = useMemo(() => songs.filter((s) => liked[s.id]), [songs, liked]);

  const recommendedSongs = useMemo(() => {
    const featured = songs.filter((s) => s.is_featured);
    const pool = featured.length > 0 ? featured : songs;
    // Curate an inviting mix of Modern Pop, Cinematic, Anime/Game, Lo-Fi, and iconic Classics
    const modernFeatured = pool.filter((s) =>
      ["pop_modern", "cinematic", "anime_game", "lofi_chill"].includes(
        (s.genre || "").toLowerCase()
      )
    );
    const classicFeatured = pool.filter(
      (s) =>
        !["pop_modern", "cinematic", "anime_game", "lofi_chill"].includes(
          (s.genre || "").toLowerCase()
        )
    );
    const mixed: LibrarySong[] = [];
    const maxLen = Math.max(modernFeatured.length, classicFeatured.length);
    for (let i = 0; i < maxLen && mixed.length < 18; i++) {
      if (classicFeatured[i]) mixed.push(classicFeatured[i]);
      if (modernFeatured[i] && mixed.length < 18) mixed.push(modernFeatured[i]);
    }
    return mixed;
  }, [songs]);

  const popAndModernSongs = useMemo(
    () =>
      songs.filter((s) => (s.genre || "").toLowerCase() === "pop_modern"),
    [songs]
  );

  const cinematicSongs = useMemo(
    () =>
      songs.filter((s) => (s.genre || "").toLowerCase() === "cinematic"),
    [songs]
  );

  const animeAndGameSongs = useMemo(
    () =>
      songs.filter((s) => (s.genre || "").toLowerCase() === "anime_game"),
    [songs]
  );

  const lofiAndChillSongs = useMemo(
    () =>
      songs.filter((s) => (s.genre || "").toLowerCase() === "lofi_chill"),
    [songs]
  );

  const classicalSongs = useMemo(
    () =>
      songs.filter((s) => (s.genre || "").toLowerCase() === "classical"),
    [songs]
  );

  const baroqueSongs = useMemo(
    () =>
      songs.filter((s) => (s.genre || "").toLowerCase() === "baroque"),
    [songs]
  );

  const romanticSongs = useMemo(
    () =>
      songs.filter((s) => (s.genre || "").toLowerCase() === "romantic"),
    [songs]
  );

  const folkAndWorldSongs = useMemo(
    () =>
      songs.filter((s) =>
        ["folk_traditional", "folk"].includes((s.genre || "").toLowerCase())
      ),
    [songs]
  );

  const jazzAndBluesSongs = useMemo(
    () =>
      songs.filter((s) =>
        ["ragtime_jazz", "jazz", "blues"].includes((s.genre || "").toLowerCase())
      ),
    [songs]
  );

  const holidaySongs = useMemo(
    () =>
      songs.filter((s) =>
        ["seasonal", "holiday"].includes((s.genre || "").toLowerCase())
      ),
    [songs]
  );

  const methodAndEtudesSongs = useMemo(
    () =>
      songs.filter((s) =>
        ["etude_technique", "sight_reading", "methods"].includes(
          (s.genre || "").toLowerCase()
        )
      ),
    [songs]
  );

  const openGenreGrid = (genreSlug: string) => {
    setActiveTab("explore");
    setFilters((prev) => ({ ...prev, genre: genreSlug }));
    window.scrollTo({ top: 0, behavior: "smooth" });
  };

  const clearAllFilters = () => {
    setSearchQuery("");
    setFilters(DEFAULT_SONG_FILTERS);
  };

  if (loading) {
    return (
      <div className="min-h-screen bg-[#F8F6F1] flex flex-col items-center justify-center gap-3">
        <div className="w-10 h-10 rounded-full border-2 border-[#D4AF37] border-t-transparent animate-spin" />
        <p className="text-sm text-[#6E6E73] font-medium">Loading Music Library…</p>
      </div>
    );
  }

  return (
    <div className="min-h-screen bg-[#F8F6F1] flex flex-col">
      <div className="flex-1 max-w-[1312px] w-full mx-auto px-4 sm:px-8 py-8 space-y-8">
        {/* Centered Figma Search Bar + Minimal Warm Pill Strip */}
        <div className="space-y-4">
          <SearchSongs
            query={searchQuery}
            filters={filters}
            onSearch={(q) => {
              setSearchQuery(q);
              if (activeTab !== "explore") setActiveTab("explore");
            }}
            onFilterChange={(next) => {
              setFilters(next);
              if (activeTab !== "explore") setActiveTab("explore");
            }}
            counts={counts}
          />

          <div className="max-w-[848px] mx-auto flex flex-wrap items-center justify-center gap-2">
            <button
              type="button"
              onClick={() => {
                setActiveTab("explore");
                clearAllFilters();
              }}
              className={`rounded-full px-4 py-1.5 text-xs font-medium border! transition-colors ${
                activeTab === "explore" && !isFiltering
                  ? "bg-[#1C1C1E]! text-[#F8F6F1] border-[#1C1C1E]!"
                  : "bg-white! text-[#151517] border-[#E8E8E9]! hover:border-[#D4AF37]!"
              }`}
            >
              All ({songs.length})
            </button>

            <button
              type="button"
              onClick={() => {
                setActiveTab("explore");
                setFilters((prev) => ({ ...prev, accessTier: "free" }));
              }}
              className={`rounded-full px-4 py-1.5 text-xs font-medium border! transition-colors ${
                activeTab === "explore" && filters.accessTier === "free"
                  ? "bg-[#1C1C1E]! text-[#F8F6F1] border-[#1C1C1E]!"
                  : "bg-white! text-[#151517] border-[#E8E8E9]! hover:border-[#D4AF37]!"
              }`}
            >
              Free ({counts.free})
            </button>

            <button
              type="button"
              onClick={() => {
                setActiveTab("explore");
                setFilters((prev) => ({ ...prev, accessTier: "paid" }));
              }}
              className={`rounded-full px-4 py-1.5 text-xs font-medium border! transition-colors ${
                activeTab === "explore" && filters.accessTier === "paid"
                  ? "bg-[#1C1C1E]! text-[#F8F6F1] border-[#1C1C1E]!"
                  : "bg-white! text-[#151517] border-[#E8E8E9]! hover:border-[#D4AF37]!"
              }`}
            >
              Pro ({counts.paid})
            </button>

            <button
              type="button"
              onClick={() => setActiveTab("favorites")}
              className={`inline-flex items-center gap-1.5 rounded-full px-4 py-1.5 text-xs font-medium border! transition-colors ${
                activeTab === "favorites"
                  ? "bg-[#1C1C1E]! text-[#F8F6F1] border-[#1C1C1E]!"
                  : "bg-white! text-[#151517] border-[#E8E8E9]! hover:border-[#D4AF37]!"
              }`}
            >
              <Heart
                className={`w-3.5 h-3.5 ${
                  activeTab === "favorites"
                    ? "fill-[#E53935] text-[#E53935]"
                    : "text-[#E53935]"
                }`}
              />
              Favorites ({favoriteSongs.length})
            </button>

            <button
              type="button"
              onClick={() => setActiveTab("uploads")}
              className={`inline-flex items-center gap-1.5 rounded-full px-4 py-1.5 text-xs font-medium border! transition-colors ${
                activeTab === "uploads"
                  ? "bg-[#1C1C1E]! text-[#F8F6F1] border-[#1C1C1E]!"
                  : "bg-white! text-[#151517] border-[#E8E8E9]! hover:border-[#D4AF37]!"
              }`}
            >
              <Upload className="w-3.5 h-3.5" />
              My Uploads ({uploads.length})
            </button>
          </div>
        </div>

        {/* EXPLORE / SHELVES OR FILTERED RESULTS */}
        {activeTab === "explore" && (
          <>
            {isFiltering ? (
              <div className="space-y-4">
                <div className="flex items-center justify-between gap-4">
                  <h2 className="text-[20px] sm:text-[22px] font-bold text-[#151517]">
                    {filters.accessTier === "free" &&
                    !searchQuery.trim() &&
                    !filters.genre &&
                    !filters.difficulty &&
                    !filters.variant &&
                    !filters.collection
                      ? `Free Pieces (${filteredSongs.length})`
                      : filters.accessTier === "paid" &&
                          !searchQuery.trim() &&
                          !filters.genre &&
                          !filters.difficulty &&
                          !filters.variant &&
                          !filters.collection
                        ? `Pro Pieces (${filteredSongs.length})`
                        : `Results (${filteredSongs.length})`}
                  </h2>

                  <button
                    type="button"
                    onClick={clearAllFilters}
                    className="rounded-full bg-white! border! border-[#E8E8E9]! px-3.5 py-1.5 text-xs font-medium text-[#151517] hover:border-[#D4AF37]! transition-colors"
                  >
                    Clear filters
                  </button>
                </div>

                {filteredSongs.length === 0 ? (
                  <div className="rounded-2xl bg-white border border-[#E8E8E9] p-10 text-center space-y-3">
                    <p className="text-lg font-semibold text-[#151517]">
                      No pieces match your current filters
                    </p>
                    <p className="text-sm text-[#6E6E73]">
                      Try clearing your filters or searching by title or composer.
                    </p>
                    <button
                      type="button"
                      onClick={clearAllFilters}
                      className="inline-flex items-center gap-2 rounded-full bg-[#D4AF37]! text-[#151517] px-5 py-2 text-xs font-semibold"
                    >
                      Reset Filters
                    </button>
                  </div>
                ) : (
                  <SongRow
                    title=""
                    songs={filteredSongs}
                    liked={liked}
                    onToggleLike={handleToggleLike}
                    isSubscribed={isSubscribed}
                    layout="grid"
                  />
                )}
              </div>
            ) : (
              <div className="space-y-8">
                <SongRow
                  title="Recommended for you"
                  subtitle="Curated mix of timeless masterpieces & modern contemporary arrangements"
                  songs={recommendedSongs}
                  liked={liked}
                  onToggleLike={handleToggleLike}
                  isSubscribed={isSubscribed}
                  layout="shelf"
                />

                <SongRow
                  title="Pop & Modern Piano"
                  subtitle="Original contemporary ballads, anthems & grooves across all skill levels"
                  songs={popAndModernSongs}
                  liked={liked}
                  onToggleLike={handleToggleLike}
                  isSubscribed={isSubscribed}
                  layout="shelf"
                  onSeeAll={() => openGenreGrid("pop-modern")}
                  totalCount={popAndModernSongs.length}
                />

                <SongRow
                  title="Cinematic & Film Scores"
                  subtitle="Epic orchestral minimalism, suspense themes & neo-classical soundtracks"
                  songs={cinematicSongs}
                  liked={liked}
                  onToggleLike={handleToggleLike}
                  isSubscribed={isSubscribed}
                  layout="shelf"
                  onSeeAll={() => openGenreGrid("cinematic")}
                  totalCount={cinematicSongs.length}
                />

                <SongRow
                  title="Anime & Video Game"
                  subtitle="Expressive fantasy overtures, hero themes & nostalgic town melodies"
                  songs={animeAndGameSongs}
                  liked={liked}
                  onToggleLike={handleToggleLike}
                  isSubscribed={isSubscribed}
                  layout="shelf"
                  onSeeAll={() => openGenreGrid("anime-game")}
                  totalCount={animeAndGameSongs.length}
                />

                <SongRow
                  title="Lo-Fi & Chill"
                  subtitle="Warm jazzy seventh chords & late-night ambient piano grooves"
                  songs={lofiAndChillSongs}
                  liked={liked}
                  onToggleLike={handleToggleLike}
                  isSubscribed={isSubscribed}
                  layout="shelf"
                  onSeeAll={() => openGenreGrid("lofi-chill")}
                  totalCount={lofiAndChillSongs.length}
                />

                <SongRow
                  title="Classical Masterpieces"
                  subtitle="Beethoven, Mozart, Haydn & Clementi — easy to concert editions"
                  songs={classicalSongs.slice(0, 18)}
                  liked={liked}
                  onToggleLike={handleToggleLike}
                  isSubscribed={isSubscribed}
                  layout="shelf"
                  onSeeAll={() => openGenreGrid("classical")}
                  totalCount={classicalSongs.length}
                />

                <SongRow
                  title="Baroque Essentials"
                  subtitle="J.S. Bach, Handel, Vivaldi, Pachelbel & Scarlatti"
                  songs={baroqueSongs.slice(0, 18)}
                  liked={liked}
                  onToggleLike={handleToggleLike}
                  isSubscribed={isSubscribed}
                  layout="shelf"
                  onSeeAll={() => openGenreGrid("baroque")}
                  totalCount={baroqueSongs.length}
                />

                <SongRow
                  title="Romantic Masterworks"
                  subtitle="Chopin, Debussy, Liszt, Satie, Schumann, Brahms, Tchaikovsky & Grieg"
                  songs={romanticSongs.slice(0, 18)}
                  liked={liked}
                  onToggleLike={handleToggleLike}
                  isSubscribed={isSubscribed}
                  layout="shelf"
                  onSeeAll={() => openGenreGrid("romantic")}
                  totalCount={romanticSongs.length}
                />

                <SongRow
                  title="Folk & World Classics"
                  subtitle="Beloved melodies from around the world — including Nepali, Celtic, Japanese & Korean classics"
                  songs={folkAndWorldSongs.slice(0, 18)}
                  liked={liked}
                  onToggleLike={handleToggleLike}
                  isSubscribed={isSubscribed}
                  layout="shelf"
                  onSeeAll={() => openGenreGrid("folk")}
                  totalCount={folkAndWorldSongs.length}
                />

                <SongRow
                  title="Jazz, Ragtime & Blues"
                  subtitle="Scott Joplin rags, 12-bar boogie-woogie & New Orleans standards"
                  songs={jazzAndBluesSongs}
                  liked={liked}
                  onToggleLike={handleToggleLike}
                  isSubscribed={isSubscribed}
                  layout="shelf"
                  onSeeAll={() => openGenreGrid("jazz-blues")}
                  totalCount={jazzAndBluesSongs.length}
                />

                <SongRow
                  title="Holiday & Seasonal"
                  subtitle="Festive winter carols, Nutcracker favorites & timeless celebrations"
                  songs={holidaySongs}
                  liked={liked}
                  onToggleLike={handleToggleLike}
                  isSubscribed={isSubscribed}
                  layout="shelf"
                  onSeeAll={() => openGenreGrid("holiday")}
                  totalCount={holidaySongs.length}
                />

                <SongRow
                  title="Methods, Etudes & Sight-Reading"
                  subtitle="Czerny, Hanon, Burgmüller & progressive fluency studies"
                  songs={methodAndEtudesSongs}
                  liked={liked}
                  onToggleLike={handleToggleLike}
                  isSubscribed={isSubscribed}
                  layout="shelf"
                  onSeeAll={() => openGenreGrid("methods")}
                  totalCount={methodAndEtudesSongs.length}
                />
              </div>
            )}
          </>
        )}

        {/* FAVORITES TAB */}
        {activeTab === "favorites" && (
          <div className="space-y-6">
            {favoriteSongs.length === 0 ? (
              <div className="border-2 border-dashed border-[#DFDCD4] bg-white rounded-3xl flex items-center justify-center px-6 sm:px-12 py-12">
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
                    <h2 className="text-xl font-bold text-[#151517]">
                      No favorite songs saved yet
                    </h2>
                    <p className="text-sm text-[#6E6E73] max-w-md">
                      Tap the heart icon on any piece in the library to bookmark it for quick access.
                    </p>
                    <button
                      type="button"
                      onClick={() => setActiveTab("explore")}
                      className="mt-2 inline-flex items-center gap-2 rounded-full bg-gradient-to-r! from-[#FFD700]! to-[#FFEC8B]! text-[#151517] font-semibold text-xs px-5 py-2.5 shadow-xs"
                    >
                      Explore Music Library ›
                    </button>
                  </div>
                </div>
              </div>
            ) : (
              <SongRow
                title="Favorites"
                songs={favoriteSongs}
                liked={liked}
                onToggleLike={handleToggleLike}
                isSubscribed={isSubscribed}
                layout="grid"
              />
            )}
          </div>
        )}

        {/* MY UPLOADS TAB */}
        {activeTab === "uploads" && (
          <div className="space-y-6">
            <div className="rounded-2xl bg-white border border-[#E8E8E9] p-6 shadow-xs flex flex-col md:flex-row md:items-center justify-between gap-4">
              <div className="space-y-1">
                <h2 className="text-xl font-bold text-[#151517]">
                  Upload Sheet Music
                </h2>
                <p className="text-sm text-[#6E6E73]">
                  Add your own sheet music files to practice with real-time note feedback.
                </p>
              </div>

              <div className="flex flex-wrap items-center gap-3 shrink-0">
                {userId ? (
                  <>
                    <UploadSheetButton onUploaded={refreshUploads} />
                    <button
                      type="button"
                      onClick={refreshUploads}
                      disabled={loadingUploads}
                      className="inline-flex items-center gap-2 rounded-xl bg-[#F4F4F6]! border! border-[#E8E8E9]! px-4 py-3 text-xs font-semibold text-[#151517] hover:bg-[#EAEAEE]! transition-colors"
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
                    className="inline-flex items-center gap-2 rounded-full bg-[#D4AF37]! text-[#151517] px-6 py-2.5 text-sm font-semibold no-underline shadow-xs"
                  >
                    Sign In to Upload Sheets
                  </Link>
                )}
              </div>
            </div>

            {uploadError && (
              <div className="rounded-xl bg-rose-50 border border-rose-200 px-4 py-2.5 text-xs font-medium text-rose-700">
                {uploadError}
              </div>
            )}

            {uploads.length === 0 ? (
              <div className="rounded-2xl border border-dashed border-[#DFDCD4] bg-white p-10 text-center space-y-2">
                <FileMusic className="w-10 h-10 text-[#D4AF37] mx-auto" />
                <p className="text-lg font-bold text-[#151517]">
                  No personal sheet uploads yet
                </p>
                <p className="text-sm text-[#6E6E73]">
                  Upload your own sheet music to practice it here.
                </p>
              </div>
            ) : (
              <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-4">
                {uploads.map((sheet) => {
                  const isDeleting = deletingUploadId === sheet.id;
                  return (
                    <div
                      key={sheet.id}
                      className="rounded-2xl bg-white border border-[#E8E8E9] p-5 flex flex-col justify-between gap-4 shadow-xs hover:border-[#D4AF37] transition-colors"
                    >
                      <div>
                        <div className="flex items-center justify-between gap-2 mb-2">
                          <span className="inline-flex items-center rounded-full bg-[#F8F6F1] border border-[#E8E8E9] text-[#151517] px-2.5 py-0.5 text-[10px] font-semibold uppercase">
                            Personal Score
                          </span>
                          <span className="text-xs font-dm-mono text-[#6E6E73]">
                            {sheet.time_signature || "4/4"} · {sheet.tempo_bpm || 100} BPM
                          </span>
                        </div>
                        <h3 className="text-base font-bold text-[#151517] line-clamp-1">
                          {sheet.title}
                        </h3>
                        <p className="text-xs text-[#6E6E73] mt-0.5">
                          {sheet.composer || sheet.file_name}
                          {sheet.measures ? ` · ${sheet.measures} bars` : ""}
                        </p>
                      </div>

                      <div className="flex items-center gap-2">
                        <Link
                          href={`/my-sheet/${sheet.id}`}
                          className="flex-1 inline-flex items-center justify-center gap-2 rounded-full bg-[#1C1C1E]! text-[#F8F6F1] px-4 py-2.5 text-xs font-semibold no-underline hover:bg-[#2C2C2E]! transition-colors"
                        >
                          <Play className="w-3.5 h-3.5 fill-[#D4AF37] text-[#D4AF37]" />
                          Practice in Studio
                        </Link>
                        <button
                          type="button"
                          disabled={isDeleting}
                          onClick={() => void handleDeleteUpload(sheet)}
                          title="Delete uploaded sheet"
                          aria-label={`Delete ${sheet.title}`}
                          className="inline-flex items-center justify-center rounded-full bg-rose-50! border! border-rose-200! p-2.5 text-rose-600 hover:bg-rose-100! disabled:opacity-50 transition-colors shrink-0"
                        >
                          <Trash2 className="w-3.5 h-3.5" />
                        </button>
                      </div>
                    </div>
                  );
                })}
              </div>
            )}
          </div>
        )}
      </div>

      <Footer />
    </div>
  );
}

export default function LibraryPage() {
  return (
    <Suspense
      fallback={
        <div className="min-h-screen bg-[#F8F6F1] flex items-center justify-center">
          <p className="text-sm text-[#6E6E73]">Loading Music Library…</p>
        </div>
      }
    >
      <LibraryPageContent />
    </Suspense>
  );
}
