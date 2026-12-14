"use client";

import React, { useEffect, useState } from "react";
import { Search, SlidersHorizontal, Target, X } from "lucide-react";
import type { CatalogSortOption } from "@/lib/libraryDb/catalogService";

export type SongFilters = {
  genre: string | null;
  difficulty: string | null;
  variant: string | null;
  accessTier: "all" | "free" | "paid";
  levelMin: number;
  levelMax: number;
  collection: string | null;
  sort: CatalogSortOption;
};

export const DEFAULT_SONG_FILTERS: SongFilters = {
  genre: null,
  difficulty: null,
  variant: null,
  accessTier: "all",
  levelMin: 1,
  levelMax: 18,
  collection: null,
  sort: "featured",
};

const GENRES: { slug: string | null; label: string }[] = [
  { slug: null, label: "All" },
  { slug: "pop-modern", label: "Pop & Modern" },
  { slug: "cinematic", label: "Cinematic & Film" },
  { slug: "anime-game", label: "Anime & Game" },
  { slug: "lofi-chill", label: "Lo-Fi & Chill" },
  { slug: "classical", label: "Classical" },
  { slug: "baroque", label: "Baroque" },
  { slug: "romantic", label: "Romantic" },
  { slug: "folk", label: "Folk & World" },
  { slug: "jazz-blues", label: "Jazz & Ragtime" },
  { slug: "holiday", label: "Holiday" },
  { slug: "methods", label: "Methods & Etudes" },
];

const DIFFICULTIES = [
  { slug: "beginner", label: "Beginner", min: 1, max: 4 },
  { slug: "intermediate", label: "Intermediate", min: 5, max: 9 },
  { slug: "advanced", label: "Advanced", min: 10, max: 14 },
  { slug: "professional", label: "Professional", min: 15, max: 18 },
] as const;

function GrandPianoIcon({ className }: { className?: string }) {
  return (
    <svg
      viewBox="0 0 48 34"
      fill="none"
      xmlns="http://www.w3.org/2000/svg"
      className={className}
      aria-hidden="true"
    >
      <path
        d="M5 17C5 9.2 11.4 4 20.5 4C27.2 4 30.8 7.6 34.4 10.6C37.5 13.1 43 13.5 43 19.5V22H5V17Z"
        fill="currentColor"
        opacity="0.9"
      />
      <rect x="4" y="21" width="40" height="8" rx="2" fill="currentColor" />
      <rect x="7" y="23" width="34" height="4" rx="1" fill="#1C1C1E" />
      <rect x="9" y="23" width="2" height="2.6" fill="currentColor" />
      <rect x="13" y="23" width="2" height="2.6" fill="currentColor" />
      <rect x="19" y="23" width="2" height="2.6" fill="currentColor" />
      <rect x="23" y="23" width="2" height="2.6" fill="currentColor" />
      <rect x="27" y="23" width="2" height="2.6" fill="currentColor" />
      <rect x="33" y="23" width="2" height="2.6" fill="currentColor" />
      <rect x="37" y="23" width="2" height="2.6" fill="currentColor" />
    </svg>
  );
}

function DuetsIcon({ className }: { className?: string }) {
  return (
    <svg
      viewBox="0 0 44 38"
      fill="none"
      xmlns="http://www.w3.org/2000/svg"
      className={className}
      aria-hidden="true"
    >
      <rect
        x="4"
        y="4"
        width="16"
        height="18"
        rx="2.5"
        fill="currentColor"
        opacity="0.95"
      />
      <rect x="15" y="7" width="4" height="2" rx="0.5" fill="#1C1C1E" />
      <rect x="15" y="11" width="4" height="2" rx="0.5" fill="#1C1C1E" />
      <rect x="15" y="15" width="4" height="2" rx="0.5" fill="#1C1C1E" />
      <rect
        x="24"
        y="16"
        width="16"
        height="18"
        rx="2.5"
        fill="currentColor"
        opacity="0.95"
      />
      <rect x="25" y="19" width="4" height="2" rx="0.5" fill="#1C1C1E" />
      <rect x="25" y="23" width="4" height="2" rx="0.5" fill="#1C1C1E" />
      <rect x="25" y="27" width="4" height="2" rx="0.5" fill="#1C1C1E" />
    </svg>
  );
}

export default function SearchSongs({
  onSearch,
  onFilterChange,
  filters: externalFilters,
  query: externalQuery,
}: {
  onSearch: (q: string) => void;
  onFilterChange: (f: SongFilters) => void;
  filters?: SongFilters;
  query?: string;
  counts?: { free: number; paid: number; publicDomain?: number };
}) {
  const [internalQuery, setInternalQuery] = useState("");
  const [openModal, setOpenModal] = useState(false);
  const [internalFilters, setInternalFilters] = useState<SongFilters>(DEFAULT_SONG_FILTERS);

  const query = externalQuery !== undefined ? externalQuery : internalQuery;
  const filters = externalFilters ?? internalFilters;

  const updateQuery = (nextQuery: string) => {
    if (externalQuery === undefined) {
      setInternalQuery(nextQuery);
    }
    onSearch(nextQuery);
  };

  useEffect(() => {
    if (!openModal) return;
    const handleKey = (e: KeyboardEvent) => {
      if (e.key === "Escape") setOpenModal(false);
    };
    window.addEventListener("keydown", handleKey);
    return () => window.removeEventListener("keydown", handleKey);
  }, [openModal]);

  const commitFilters = (next: SongFilters) => {
    setInternalFilters(next);
    onFilterChange(next);
  };

  const selectGenre = (slug: string | null) => {
    if (slug === null) {
      commitFilters({ ...filters, genre: null });
      return;
    }
    commitFilters({
      ...filters,
      genre: filters.genre === slug ? null : slug,
    });
  };

  const toggleDifficulty = (d: (typeof DIFFICULTIES)[number]) => {
    const active = filters.difficulty === d.slug;
    commitFilters({
      ...filters,
      difficulty: active ? null : d.slug,
      levelMin: active ? 1 : d.min,
      levelMax: active ? 18 : d.max,
    });
  };

  const toggleVariant = (variantKey: string) => {
    commitFilters({
      ...filters,
      variant: filters.variant === variantKey ? null : variantKey,
    });
  };

  const resetAll = () => {
    updateQuery("");
    commitFilters(DEFAULT_SONG_FILTERS);
  };

  const activeGenreLabel = GENRES.find((g) => g.slug === filters.genre)?.label ?? filters.genre;
  const activeDifficultyLabel = DIFFICULTIES.find((d) => d.slug === filters.difficulty)?.label;
  const activeVariantLabel =
    filters.variant === "bootcamp"
      ? "Boot Camp"
      : filters.variant === "solos"
        ? "Solos"
        : filters.variant === "duets"
          ? "Duets"
          : null;

  const hasModalFilters = Boolean(
    filters.genre || filters.difficulty || filters.variant || filters.collection
  );

  return (
    <div className="w-full max-w-[848px] mx-auto">
      {/* Centered Figma Dark Search Bar + Gold Filter Button */}
      <div className="flex items-center h-[56px] w-full rounded-xl bg-[#151517] shadow-[0_6px_20px_rgba(0,0,0,0.08)] overflow-hidden">
        <div className="flex items-center flex-1 h-full pl-5 pr-3 bg-[#151517]">
          <Search className="w-5 h-5 text-[#E8E8E9]/85 shrink-0 mr-3.5" strokeWidth={2} />
          <input
            type="text"
            value={query}
            onChange={(e) => updateQuery(e.target.value)}
            placeholder="Search ..."
            aria-label="Search pieces, composers, or genres"
            style={{ border: "none", outline: "none", boxShadow: "none" }}
            className="w-full h-full bg-transparent border-0 text-[15px] sm:text-[16px] text-[#F8F6F1] placeholder-[#E8E8E9]/70 focus:outline-none focus:ring-0"
          />
          {query && (
            <button
              type="button"
              onClick={() => updateQuery("")}
              aria-label="Clear search"
              className="w-7 h-7 rounded-full flex items-center justify-center text-white/60 hover:text-white transition-colors shrink-0 ml-1"
            >
              <X className="w-4 h-4" />
            </button>
          )}
        </div>

        <button
          type="button"
          onClick={() => setOpenModal(true)}
          aria-label="Open filters"
          className="relative w-[56px] h-full bg-[#D4AF37]! hover:bg-[#e1be4c]! border-0! flex items-center justify-center shrink-0 transition-colors"
        >
          <SlidersHorizontal className="w-5 h-5 text-[#151517]" strokeWidth={2.2} />
          {hasModalFilters && (
            <span className="absolute top-2.5 right-2.5 w-2 h-2 rounded-full bg-[#151517]" />
          )}
        </button>
      </div>

      {/* Exact Figma Search-filter-popup Dark Modal */}
      {openModal && (
        <div
          className="fixed inset-0 z-50 flex items-center justify-center bg-black/55 backdrop-blur-xs p-4"
          onClick={() => setOpenModal(false)}
          role="dialog"
          aria-modal="true"
          aria-label="Song filters"
        >
          <div
            className="w-full max-w-[780px] bg-[#1C1C1E] rounded-2xl shadow-2xl border border-white/10 overflow-hidden"
            onClick={(e) => e.stopPropagation()}
          >
            {/* Top Bar */}
            <div className="px-6 py-4 flex flex-wrap items-center justify-between gap-3 border-b border-white/10">
              <div className="flex flex-wrap items-center gap-2">
                <span className="text-sm font-medium text-white">Filters :</span>

                {filters.genre && (
                  <span className="inline-flex items-center gap-1.5 rounded-full bg-[#D4AF37] text-[#151517] px-3 py-1 text-xs font-semibold">
                    {activeGenreLabel}
                    <button
                      type="button"
                      onClick={() => commitFilters({ ...filters, genre: null })}
                      aria-label="Remove genre filter"
                    >
                      <X className="w-3 h-3" />
                    </button>
                  </span>
                )}

                {activeDifficultyLabel && (
                  <span className="inline-flex items-center gap-1.5 rounded-full bg-[#D4AF37] text-[#151517] px-3 py-1 text-xs font-semibold">
                    {activeDifficultyLabel}
                    <button
                      type="button"
                      onClick={() =>
                        commitFilters({
                          ...filters,
                          difficulty: null,
                          levelMin: 1,
                          levelMax: 18,
                        })
                      }
                      aria-label="Remove difficulty filter"
                    >
                      <X className="w-3 h-3" />
                    </button>
                  </span>
                )}

                {activeVariantLabel && (
                  <span className="inline-flex items-center gap-1.5 rounded-full bg-[#D4AF37] text-[#151517] px-3 py-1 text-xs font-semibold">
                    {activeVariantLabel}
                    <button
                      type="button"
                      onClick={() => commitFilters({ ...filters, variant: null })}
                      aria-label="Remove format filter"
                    >
                      <X className="w-3 h-3" />
                    </button>
                  </span>
                )}

                {filters.collection && (
                  <span className="inline-flex items-center gap-1.5 rounded-full bg-[#D4AF37] text-[#151517] px-3 py-1 text-xs font-semibold">
                    {filters.collection}
                    <button
                      type="button"
                      onClick={() => commitFilters({ ...filters, collection: null })}
                      aria-label="Remove collection filter"
                    >
                      <X className="w-3 h-3" />
                    </button>
                  </span>
                )}
              </div>

              <div className="flex items-center gap-2 ml-auto">
                {hasModalFilters && (
                  <button
                    type="button"
                    onClick={resetAll}
                    className="text-xs font-medium text-[#D4AF37] hover:underline px-2 py-1"
                  >
                    Reset
                  </button>
                )}
                <button
                  type="button"
                  onClick={() => setOpenModal(false)}
                  aria-label="Close filters"
                  className="w-8 h-8 rounded-full bg-white/10! hover:bg-white/20! text-white flex items-center justify-center transition-colors"
                >
                  <X className="w-4 h-4" />
                </button>
              </div>
            </div>

            {/* Filter Panels Body */}
            <div className="grid grid-cols-1 md:grid-cols-12 gap-4 p-5 bg-[#202022]">
              {/* Left Panel: Genre */}
              <div className="md:col-span-5 bg-[#272728] rounded-xl p-5">
                <h3 className="text-lg font-bold text-white pb-2.5 mb-3 border-b border-white/20">
                  Genre
                </h3>
                <ul className="flex flex-col gap-2.5">
                  {GENRES.map((g) => {
                    const active = filters.genre === g.slug;
                    return (
                      <li key={g.label}>
                        <button
                          type="button"
                          onClick={() => selectGenre(g.slug)}
                          className={`text-sm text-left transition-colors ${
                            active
                              ? "text-[#D4AF37] font-semibold"
                              : "text-[#E8E8E9] hover:text-white"
                          }`}
                        >
                          {g.label}
                        </button>
                      </li>
                    );
                  })}
                </ul>
              </div>

              {/* Right Column: Difficulty + Format Tiles */}
              <div className="md:col-span-7 flex flex-col gap-4">
                {/* Right Top Panel: Difficulty */}
                <div className="bg-[#272728] rounded-xl p-5">
                  <h3 className="text-lg font-bold text-white pb-2.5 mb-4 border-b border-white/20">
                    Difficulty
                  </h3>
                  <div className="flex flex-wrap gap-2.5">
                    {DIFFICULTIES.map((d) => {
                      const active = filters.difficulty === d.slug;
                      return (
                        <button
                          key={d.slug}
                          type="button"
                          onClick={() => toggleDifficulty(d)}
                          className={`px-4 py-2 rounded-xl text-sm font-medium transition-colors ${
                            active
                              ? "bg-[#D4AF37]! text-[#151517] font-semibold"
                              : "bg-[#6E6E73]! text-white hover:bg-[#7D7D82]!"
                          }`}
                        >
                          {d.label}
                        </button>
                      );
                    })}
                  </div>
                </div>

                {/* Right Bottom Panel: 3 Icon Tiles */}
                <div className="bg-[#272728] rounded-xl p-5 flex-1 flex items-center justify-around gap-4">
                  <button
                    type="button"
                    onClick={() => toggleVariant("bootcamp")}
                    className={`flex flex-col items-center gap-2.5 px-3 py-2 rounded-xl transition-colors ${
                      filters.variant === "bootcamp"
                        ? "text-[#D4AF37]"
                        : "text-white hover:text-[#D4AF37]"
                    }`}
                  >
                    <Target className="w-10 h-10" strokeWidth={2.2} />
                    <span className="text-sm font-medium">Boot Camp</span>
                  </button>

                  <button
                    type="button"
                    onClick={() => toggleVariant("solos")}
                    className={`flex flex-col items-center gap-2.5 px-3 py-2 rounded-xl transition-colors ${
                      filters.variant === "solos"
                        ? "text-[#D4AF37]"
                        : "text-white hover:text-[#D4AF37]"
                    }`}
                  >
                    <GrandPianoIcon className="w-12 h-10" />
                    <span className="text-sm font-medium">Solos</span>
                  </button>

                  <button
                    type="button"
                    onClick={() => toggleVariant("duets")}
                    className={`flex flex-col items-center gap-2.5 px-3 py-2 rounded-xl transition-colors ${
                      filters.variant === "duets"
                        ? "text-[#D4AF37]"
                        : "text-white hover:text-[#D4AF37]"
                    }`}
                  >
                    <DuetsIcon className="w-10 h-10" />
                    <span className="text-sm font-medium">Duets</span>
                  </button>
                </div>
              </div>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
