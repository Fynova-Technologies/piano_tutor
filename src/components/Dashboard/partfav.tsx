/* eslint-disable @typescript-eslint/no-explicit-any */
"use client";

import { useState, useEffect } from "react";
import Image from "next/image";
import HeartIcon from "../library/hearfilled";
import GetPopupContainer from "@/components/favouritepopup/favouritepopup";
import { getSupabaseBrowserClient } from "@/lib/supabase/browserclient";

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
  artist: {
    id: string;
    name: string;
    slug: string;
  };
  categories: {
    genres: {
      id: string;
      name: string;
      slug: string;
    }[];
    difficulty: {
      id: string;
      level: string;
      rank: number;
    };
  };
  status: {
    id: string;
    published: boolean;
    featured: boolean;
    new: boolean;
  };
};

function normalizeSong(raw: any): SongInformation {
  if (raw?.artist && raw?.categories && raw?.status) {
    return {
      ...raw,
      imageUrl: raw.imageUrl || "/songs/s1.jpg",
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

export default function PartFavorite() {
  const supabase = getSupabaseBrowserClient();
  const [liked, setLiked] = useState<Record<string, boolean>>({});
  const [openDialogue, setOpenDialogue] = useState(false);
  const [favorites, setFavorites] = useState<SongInformation[]>([]);
  const [dialogueSong, setDialogueSong] = useState<SongInformation | null>(null);
  const [userId, setUserId] = useState<string | null>(null);

  const handleClick = async (id: string) => {
    const isCurrentlyLiked = !!liked[id];
    const nextLiked = { ...liked };
    if (isCurrentlyLiked) {
      delete nextLiked[id];
    } else {
      nextLiked[id] = true;
    }
    setLiked(nextLiked);

    if (!userId) {
      try {
        localStorage.setItem(GUEST_FAVS_KEY, JSON.stringify(nextLiked));
      } catch {
        // ignore
      }
      return;
    }

    try {
      if (isCurrentlyLiked) {
        await supabase
          .from("favorites")
          .delete()
          .eq("user_id", userId)
          .eq("song_id", id);
      } else {
        await supabase
          .from("favorites")
          .insert({ user_id: userId, song_id: id });
      }
    } catch {
      // revert on network failure
      setLiked((prev) => ({ ...prev, [id]: isCurrentlyLiked }));
    }
  };

  useEffect(() => {
    const fetchFavorites = async () => {
      let allSongs: SongInformation[] = [];

      try {
        const apiRes = await fetch("/api/library-catalog");
        if (apiRes.ok) {
          const json = await apiRes.json();
          if (Array.isArray(json?.songs) && json.songs.length > 0) {
            allSongs = json.songs.map(normalizeSong);
          }
        }
      } catch {
        // fallback below
      }

      if (!allSongs.length) {
        try {
          const res = await fetch("/library.json");
          if (res.ok) {
            const data = await res.json();
            allSongs = (Array.isArray(data) ? data : []).map(normalizeSong);
          }
        } catch {
          // ignore
        }
      }

      const featuredSongs = allSongs
        .filter((song) => song.status.featured)
        .slice(0, 4);
      setFavorites(featuredSongs.length ? featuredSongs : allSongs.slice(0, 4));

      const {
        data: { session },
      } = await supabase.auth.getSession();
      const user = session?.user;
      setUserId(user?.id ?? null);

      if (user?.id) {
        const { data: favData } = await supabase
          .from("favorites")
          .select("song_id")
          .eq("user_id", user.id);

        if (favData) {
          const likedMap: Record<string, boolean> = {};
          favData.forEach(({ song_id }: { song_id: string }) => {
            likedMap[song_id] = true;
          });
          setLiked(likedMap);
        }
      } else if (typeof window !== "undefined") {
        try {
          const raw = localStorage.getItem(GUEST_FAVS_KEY);
          if (raw) {
            const parsed: unknown = JSON.parse(raw);
            if (isPlainObject(parsed)) {
              const sanitized: Record<string, boolean> = {};
              for (const [k, v] of Object.entries(parsed)) {
                if (v === true) sanitized[k] = true;
              }
              setLiked(sanitized);
            }
          }
        } catch {
          // ignore
        }
      }
    };

    void fetchFavorites();
  }, [supabase]);

  if (!favorites.length) {
    return (
      <div className="bg-[#F8F6F1] flex justify-center px-4 pb-8">
        <div className="max-w-[1200px] w-full text-sm text-[#6E6E73]">
          Loading featured repertoire…
        </div>
      </div>
    );
  }

  const visibleFavorites = favorites.slice(0, 4);

  return (
    <div className="bg-[#F8F6F1] flex justify-center px-4 pb-8">
      <div className="max-w-[1200px] w-full">
        <h1 className="text-2xl font-bold mb-6 text-[#151517]">Favorites</h1>

        <div className="grid grid-cols-2 md:grid-cols-4 gap-6">
          {visibleFavorites.map((song) => (
            <div key={song.id} className="w-full">
              <div className="shadow-lg rounded-2xl overflow-hidden bg-white">
                <div className="relative group aspect-square">
                  <Image
                    src={song.imageUrl}
                    alt={song.title}
                    fill
                    className="object-cover transition-transform duration-300 hover:scale-105 cursor-pointer"
                    onClick={() => {
                      setOpenDialogue(true);
                      setDialogueSong(song);
                    }}
                  />

                  <div className="absolute top-2 right-2 bg-white rounded-full p-2 shadow-md cursor-pointer">
                    <div onClick={() => void handleClick(song.id)}>
                      <HeartIcon isLiked={!!liked[song.id]} />
                    </div>
                  </div>

                  {song.status.new && (
                    <div className="absolute top-2 left-2 bg-black text-white text-xs px-2 py-1 rounded-full">
                      NEW
                    </div>
                  )}
                </div>

                <div className="p-4 text-[#151517]">
                  <h3 className="font-semibold line-clamp-1">{song.title}</h3>
                  <p className="text-sm text-gray-600 line-clamp-1">
                    {song.artist.name}
                  </p>
                  <p className="text-xs text-gray-500 mt-1 capitalize">
                    {song.categories.difficulty.level}
                  </p>
                </div>
              </div>
            </div>
          ))}
        </div>

        {openDialogue && dialogueSong && (
          <GetPopupContainer
            dialogueSong={dialogueSong}
            openDialogue={openDialogue}
            setOpenDialogue={setOpenDialogue}
            liked={liked}
            onToggleLike={(songId) => {
              void handleClick(songId);
            }}
          />
        )}
      </div>
    </div>
  );
}
