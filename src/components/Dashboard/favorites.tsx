/* eslint-disable @typescript-eslint/no-explicit-any */
"use client";

import { useEffect, useMemo, useState } from "react";
import Image from "next/image";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { Heart, Star } from "lucide-react";
import GetPopupContainer from "@/components/favouritepopup/favouritepopup";
import { getSupabaseBrowserClient } from "@/lib/supabase/browserclient";
import type { AuthChangeEvent } from "@supabase/supabase-js";

const GUEST_FAVS_KEY = "keynata_favorites_guest_v1";

function isPlainObject(v: unknown): v is Record<string, unknown> {
  return typeof v === "object" && v !== null && !Array.isArray(v);
}

type SongInformation = {
  id: string;
  slug: string;
  title: string;
  subtitle: string;
  variant: string;
  file: string;
  imageUrl: string;
  isPremium?: boolean;
  rating?: number;
  artist: { id: string; name: string; slug: string };
  categories: {
    genres: { id: string; name: string; slug: string }[];
    difficulty: { id: string; level: string; rank: number };
  };
  status: { id: string; published: boolean; featured: boolean; new: boolean };
  [key: string]: any;
};

function normalizeSong(raw: any): SongInformation {
  if (raw?.artist && raw?.categories && raw?.status) {
    return {
      ...raw,
      imageUrl: raw.imageUrl || raw.cover_image || "/songs/s1.jpg",
      isPremium: Boolean(raw.isPremium || raw.access_tier === "paid"),
      rating: Number(raw.rating ?? 4.5),
    };
  }
  const tier = raw.difficulty_tier ?? "beginner";
  const genre = raw.genre ?? "classical";
  return {
    ...raw,
    id: String(raw.id),
    slug: raw.slug ?? String(raw.id),
    title: raw.title ?? "Untitled",
    subtitle: raw.subtitle ?? "",
    variant: tier,
    file: raw.musicxml_url ?? raw.file ?? "",
    imageUrl: raw.cover_image ?? raw.imageUrl ?? "/songs/s1.jpg",
    isPremium: raw.access_tier === "paid" || Boolean(raw.isPremium),
    rating: Number(raw.rating ?? 4.5),
    artist: {
      id: raw.composer ?? "composer",
      name: raw.composer ?? "Traditional",
      slug: (raw.composer ?? "traditional").toLowerCase().replace(/\s+/g, "-"),
    },
    categories: {
      genres: [{ id: genre, name: genre, slug: genre }],
      difficulty: {
        id: tier,
        level: tier,
        rank: Number(raw.difficulty_level ?? 1),
      },
    },
    status: {
      id: "published",
      published: raw.published !== false,
      featured: Boolean(raw.is_featured),
      new: Boolean(raw.is_new),
    },
  };
}

function readGuestLikedMap(): Record<string, boolean> {
  if (typeof window === "undefined") return {};
  try {
    const raw = localStorage.getItem(GUEST_FAVS_KEY);
    if (!raw) return {};
    const parsed: unknown = JSON.parse(raw);
    if (!isPlainObject(parsed)) return {};
    const out: Record<string, boolean> = {};
    for (const [id, val] of Object.entries(parsed)) {
      if (val === true) out[id] = true;
    }
    return out;
  } catch {
    return {};
  }
}

function writeGuestLikedMap(nextLiked: Record<string, boolean>): void {
  if (typeof window === "undefined") return;
  try {
    const compact: Record<string, boolean> = {};
    for (const [id, val] of Object.entries(nextLiked)) {
      if (val) compact[id] = true;
    }
    localStorage.setItem(GUEST_FAVS_KEY, JSON.stringify(compact));
  } catch {
    // ignore storage quota errors
  }
}

async function fetchAllLibrarySongs(): Promise<SongInformation[]> {
  try {
    const apiRes = await fetch("/api/library-catalog");
    if (apiRes.ok) {
      const apiData = await apiRes.json();
      if (Array.isArray(apiData?.songs) && apiData.songs.length > 0) {
        return apiData.songs.map(normalizeSong);
      }
    }
  } catch {
    // fallback below
  }

  try {
    const seedRes = await fetch("/library-seed.json");
    if (seedRes.ok) {
      const seedData = await seedRes.json();
      const list = Array.isArray(seedData) ? seedData : seedData?.songs ?? [];
      if (list.length > 0) return list.map(normalizeSong);
    }
  } catch {
    // fallback below
  }

  try {
    const legacyRes = await fetch("/library.json");
    if (legacyRes.ok) {
      const data = await legacyRes.json();
      return (Array.isArray(data) ? data : []).map(normalizeSong);
    }
  } catch {
    // ignore
  }
  return [];
}

export default function Favorite() {
  const router = useRouter();
  const supabase = useMemo(() => getSupabaseBrowserClient(), []);

  const [liked, setLiked] = useState<Record<string, boolean>>({});
  const [openDialogue, setOpenDialogue] = useState(false);
  const [songs, setSongs] = useState<SongInformation[]>([]);
  const [dialogueSong, setDialogueSong] = useState<SongInformation | null>(null);
  const [userId, setUserId] = useState<string | null>(null);

  useEffect(() => {
    let active = true;

    const fetchData = async () => {
      const [normalizedSongs, sessionResult] = await Promise.all([
        fetchAllLibrarySongs(),
        supabase.auth.getSession().catch(() => ({ data: { session: null } })),
      ]);

      if (!active) return;

      const user = sessionResult?.data?.session?.user ?? null;
      setSongs(normalizedSongs);
      setUserId(user?.id ?? null);

      if (user?.id) {
        const { data: favData, error } = await supabase
          .from("favorites")
          .select("song_id")
          .eq("user_id", user.id);

        if (!active) return;

        if (!error && favData) {
          const likedMap: Record<string, boolean> = {};
          favData.forEach(({ song_id }: { song_id: string }) => {
            if (song_id) likedMap[song_id] = true;
          });
          setLiked(likedMap);
        } else {
          setLiked({});
        }
        return;
      }

      setLiked(readGuestLikedMap());
    };

    void fetchData();

    const {
      data: { subscription },
    } = supabase.auth.onAuthStateChange((event: AuthChangeEvent) => {
      if (!active) return;
      if (event === "SIGNED_IN" || event === "SIGNED_OUT" || event === "USER_UPDATED") {
        void fetchData();
      }
    });

    return () => {
      active = false;
      subscription.unsubscribe();
    };
  }, [supabase]);

  const handleClick = async (songId: string) => {
    const isCurrentlyLiked = !!liked[songId];
    const nextLiked = { ...liked };
    if (isCurrentlyLiked) {
      delete nextLiked[songId];
    } else {
      nextLiked[songId] = true;
    }
    setLiked(nextLiked);

    if (!userId) {
      writeGuestLikedMap(nextLiked);
      return;
    }

    try {
      if (isCurrentlyLiked) {
        const { error } = await supabase
          .from("favorites")
          .delete()
          .eq("user_id", userId)
          .eq("song_id", songId);
        if (error) throw error;
      } else {
        const { error } = await supabase
          .from("favorites")
          .insert({ user_id: userId, song_id: songId });
        if (error) throw error;
      }
    } catch {
      setLiked((prev) => {
        const reverted = { ...prev };
        if (isCurrentlyLiked) reverted[songId] = true;
        else delete reverted[songId];
        return reverted;
      });
    }
  };

  const favoriteSongs = songs.filter((song) => liked[song.id]);

  if (!favoriteSongs.length) {
    return (
      <section aria-label="Favorites" className="w-full">
        <div className="flex items-center justify-between gap-4 mb-4">
          <h2 className="text-2xl font-bold text-[#151517] tracking-tight">
            Favorites
          </h2>
          <Link
            href="/library"
            className="text-sm font-medium text-[#8E6F18] hover:text-[#6E540E] no-underline"
          >
            See all ›
          </Link>
        </div>

        <div className="w-full rounded-2xl border-2 border-dashed border-[#D6CFC0] bg-[#FEFEFE]/70 px-6 py-8 sm:px-10">
          <div className="flex flex-col sm:flex-row items-center justify-center gap-6">
            <div className="shrink-0 opacity-85 w-[110px] sm:w-[150px]">
              <Image
                src="/assets/favoritevinyl.png"
                alt="Favorite vinyl illustration"
                width={300}
                height={300}
                className="w-full h-auto"
              />
            </div>

            <div className="flex flex-col items-center sm:items-start text-center sm:text-left gap-2">
              <h3 className="text-[#151517] text-lg font-bold leading-snug">
                No favorite pieces yet
              </h3>
              <p className="text-[#6E6E73] text-sm leading-relaxed max-w-sm">
                Tap the heart on any piece in the Music Library to keep your favorites right here.
              </p>
              <button
                type="button"
                onClick={() => router.push("/library")}
                className="mt-1 inline-flex items-center gap-2 rounded-full bg-[#D4AF37]! hover:bg-[#e3c252]! transition-colors text-[#151517] text-sm font-semibold px-5 py-2 shadow-sm"
              >
                Explore Library
                <span aria-hidden="true">›</span>
              </button>
            </div>
          </div>
        </div>
      </section>
    );
  }

  return (
    <section aria-label="Favorites" className="w-full">
      <div className="flex items-center justify-between gap-4 mb-4">
        <h2 className="text-2xl font-bold text-[#151517] tracking-tight">
          Favorites
        </h2>
        <Link
          href="/library?tab=favorites"
          className="text-sm font-medium text-[#8E6F18] hover:text-[#6E540E] no-underline"
        >
          See all ›
        </Link>
      </div>

      <div className="grid grid-cols-1 sm:grid-cols-2 md:grid-cols-3 lg:grid-cols-5 gap-5">
        {favoriteSongs.slice(0, 10).map((song) => {
          const isPremium = Boolean(song.isPremium || song.access_tier === "paid");
          const starRating = Math.min(
            5,
            Math.max(1, Math.round(Number(song.rating ?? 4)))
          );
          const isLocalImage = song.imageUrl.startsWith("/");

          return (
            <div
              key={song.id}
              role="button"
              tabIndex={0}
              onClick={() => {
                setDialogueSong(song);
                setOpenDialogue(true);
              }}
              onKeyDown={(e) => {
                if (e.key === "Enter" || e.key === " ") {
                  e.preventDefault();
                  setDialogueSong(song);
                  setOpenDialogue(true);
                }
              }}
              className="group cursor-pointer rounded-2xl bg-white border border-[#EAE6DD] overflow-hidden shadow-sm hover:shadow-md transition-all flex flex-col focus:outline-none focus-visible:ring-2 focus-visible:ring-[#D4AF37]"
            >
              {/* Cover Image */}
              <div className="relative aspect-[4/3] w-full overflow-hidden bg-[#151517]">
                <Image
                  src={song.imageUrl}
                  alt={song.title}
                  fill
                  unoptimized={!isLocalImage}
                  sizes="(max-width: 640px) 100vw, (max-width: 1024px) 33vw, 260px"
                  className="object-cover transition-transform duration-300 group-hover:scale-105"
                />
                <div className="absolute inset-0 bg-gradient-to-t from-black/60 via-transparent to-transparent" />

                {/* Diagonal Gold Premium Ribbon */}
                {isPremium && (
                  <div className="pointer-events-none absolute -left-8 top-3.5 z-10 w-28 -rotate-45 bg-[#D4AF37] py-0.5 text-center text-[10px] font-bold tracking-wide text-[#151517] shadow-sm">
                    Premium
                  </div>
                )}

                {/* Top-right Circular White Heart Toggle */}
                <button
                  type="button"
                  aria-label={liked[song.id] ? "Remove from favorites" : "Add to favorites"}
                  onClick={(e) => {
                    e.stopPropagation();
                    void handleClick(song.id);
                  }}
                  className="absolute top-2.5 right-2.5 z-10 flex h-8 w-8 items-center justify-center rounded-full bg-white/95! shadow-sm hover:scale-105 transition-transform"
                >
                  <Heart
                    className={`w-4 h-4 ${
                      liked[song.id]
                        ? "fill-[#E53935] text-[#E53935]"
                        : "text-[#151517]"
                    }`}
                  />
                </button>

                {/* Bottom-of-image 5-star row */}
                <div className="absolute inset-x-0 bottom-2.5 z-10 flex items-center justify-center gap-1">
                  {Array.from({ length: 5 }).map((_, i) => (
                    <Star
                      key={i}
                      className={`w-4 h-4 ${
                        i < starRating
                          ? "fill-[#D4AF37] text-[#D4AF37]"
                          : "fill-white/35 text-white/60"
                      }`}
                    />
                  ))}
                </div>
              </div>

              {/* Clean White Footer */}
              <div className="p-3.5 bg-white text-[#151517]">
                <h3 className="text-sm font-semibold line-clamp-1">
                  {song.title}
                </h3>
                <p className="text-xs text-[#6E6E73] mt-0.5 line-clamp-1">
                  {song.artist.name}
                </p>
              </div>
            </div>
          );
        })}
      </div>

      {openDialogue && dialogueSong && (
        <GetPopupContainer
          dialogueSong={dialogueSong}
          openDialogue={openDialogue}
          setOpenDialogue={setOpenDialogue}
          liked={liked}
          onToggleLike={handleClick}
        />
      )}
    </section>
  );
}
