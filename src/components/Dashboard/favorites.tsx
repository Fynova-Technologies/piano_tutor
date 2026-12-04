/* eslint-disable @typescript-eslint/no-explicit-any */
"use client";
import { useState, useEffect } from "react";
import Image from "next/image";
import HeartIcon from "../library/hearfilled";
import GetPopupContainer from "@/components/favouritepopup/favouritepopup";
import { getSupabaseBrowserClient } from "@/lib/supabase/browserclient";
import { useRouter } from "next/navigation";

const GUEST_FAVS_KEY = "keynata_favorites_guest_v1";

type SongInformation = {
  id: string;
  slug: string;
  title: string;
  subtitle: string;
  variant: string;
  file: string;
  imageUrl: string;
  artist: { id: string; name: string; slug: string };
  categories: {
    genres: { id: string; name: string; slug: string }[];
    difficulty: { id: string; level: string; rank: number };
  };
  status: { id: string; published: boolean; featured: boolean; new: boolean };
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
  const supabase = getSupabaseBrowserClient();

  const [liked, setLiked] = useState<Record<string, boolean>>({});
  const [openDialogue, setOpenDialogue] = useState(false);
  const [songs, setSongs] = useState<SongInformation[]>([]);
  const [dialogueSong, setDialogueSong] = useState<SongInformation | null>(null);
  const [userId, setUserId] = useState<string | null>(null);

  useEffect(() => {
    const fetchData = async () => {
      const [normalizedSongs, { data: { session } }] = await Promise.all([
        fetchAllLibrarySongs(),
        supabase.auth.getSession(),
      ]);
      const user = session?.user;

      setSongs(normalizedSongs);
      setUserId(user?.id ?? null);

      if (user?.id) {
        const { data: favData, error } = await supabase
          .from("favorites")
          .select("song_id")
          .eq("user_id", user.id);

        if (!error && favData) {
          const likedMap: Record<string, boolean> = {};
          favData.forEach(({ song_id }: { song_id: string }) => {
            likedMap[song_id] = true;
          });
          setLiked(likedMap);
        }
      } else if (typeof window !== "undefined") {
        try {
          const raw = localStorage.getItem(GUEST_FAVS_KEY);
          if (raw) setLiked(JSON.parse(raw));
        } catch {
          // ignore
        }
      }
    };

    void fetchData();
  }, [supabase]);

  const handleClick = async (songId: string) => {
    const isCurrentlyLiked = !!liked[songId];
    const nextLiked = { ...liked, [songId]: !isCurrentlyLiked };
    setLiked(nextLiked);

    if (!userId) {
      try {
        localStorage.setItem(GUEST_FAVS_KEY, JSON.stringify(nextLiked));
      } catch {
        // ignore
      }
      return;
    }

    if (isCurrentlyLiked) {
      await supabase
        .from("favorites")
        .delete()
        .eq("user_id", userId)
        .eq("song_id", songId);
    } else {
      await supabase
        .from("favorites")
        .insert({ user_id: userId, song_id: songId });
    }
  };

  const favoriteSongs = songs.filter((song) => liked[song.id]);

  if (!favoriteSongs.length) {
    return (
      <div className="flex justify-center bg-[#F8F6F1] px-1 pb-8">
        <div className="max-w-[90%] w-full">
          <h1 className="text-black text-2xl font-bold mb-3">Favorites</h1>

          <div
            className="w-full rounded-2xl border-2 border-dashed flex items-center justify-center border-[#D6CFC0]"
            style={{ minHeight: "160px" }}
          >
            <div className="flex flex-col sm:flex-row items-center justify-start gap-4 sm:gap-6 px-6 py-6 sm:px-10 sm:py-8">
              <div className="flex-shrink-0 opacity-80 w-[90px] sm:w-[40%]">
                <Image
                  src="/assets/favoritevinyl.png"
                  alt="Favorite Vinyl Illustration"
                  width={410}
                  height={410}
                  className="w-full h-auto"
                />
              </div>

              <div className="flex flex-col items-center sm:items-start text-center sm:text-left gap-2">
                <h2 className="text-[#1A1A1A] text-base sm:text-lg font-bold leading-snug">
                  No Favorite songs yet
                </h2>
                <p className="text-[#6B6B6B] text-[16px] leading-relaxed max-w-[260px] sm:max-w-xs">
                  Save songs and exercises you love for quick access later.
                </p>
                <button
                  type="button"
                  onClick={() => router.push("/library")}
                  className="mt-2 flex items-center gap-2 bg-[#D4AF37]! hover:bg-[#e3c252]! transition-colors duration-200 text-[#151517] text-sm font-semibold px-4 py-2 rounded-2xl shadow-sm"
                >
                  Explore Music
                  <span className="text-base leading-none">›</span>
                </button>
              </div>
            </div>
          </div>
        </div>
      </div>
    );
  }

  return (
    <div className="bg-[#F8F6F1] flex justify-center px-4 pb-8">
      <div className="max-w-[90%] w-full">
        <h1 className="text-2xl font-bold mb-6 text-[#151517]">Favorites</h1>
        <div className="flex flex-wrap gap-6 sm:gap-11">
          {favoriteSongs.map((song) => (
            <div key={song.id} className="w-[calc(50%-0.75rem)] sm:w-[200px]">
              <div className="overflow-hidden rounded-2xl bg-white shadow-lg">
                <div className="relative group aspect-square">
                  <Image
                    src={song.imageUrl}
                    alt={song.title}
                    fill
                    sizes="(max-width: 640px) 50vw, 200px"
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
            onToggleLike={handleClick}
          />
        )}
      </div>
    </div>
  );
}
