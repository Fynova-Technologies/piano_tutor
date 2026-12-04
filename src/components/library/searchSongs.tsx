"use client";

import React, { useState } from "react";
import {
  ArrowUpDown,
  Crown,
  Search,
  SlidersHorizontal,
  Sparkles,
  X,
} from "lucide-react";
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

const GENRES = [
  { slug: "classical", label: "Classical" },
  { slug: "baroque", label: "Baroque" },
  { slug: "romantic", label: "Romantic" },
  { slug: "ragtime_jazz", label: "Ragtime & Jazz" },
  { slug: "folk_traditional", label: "Folk & Traditional" },
  { slug: "seasonal", label: "Seasonal" },
  { slug: "etude_technique", label: "Etudes & Technique" },
  { slug: "sight_reading", label: "Sight-Reading" },
];

const DIFFICULTIES = [
  { slug: "beginner", label: "Beginner (Lvl 1–4)", min: 1, max: 4 },
  { slug: "intermediate", label: "Intermediate (Lvl 5–9)", min: 5, max: 9 },
  { slug: "advanced", label: "Advanced (Lvl 10–14)", min: 10, max: 14 },
  { slug: "professional", label: "Professional (Lvl 15–18)", min: 15, max: 18 },
];

const SORT_OPTIONS: { value: CatalogSortOption; label: string }[] = [
  { value: "featured", label: "Featured & Recommended" },
  { value: "level_asc", label: "Level: Easiest First (1 → 18)" },
  { value: "level_desc", label: "Level: Hardest First (18 → 1)" },
  { value: "rating_desc", label: "Highest Rated" },
  { value: "title_asc", label: "Title: A → Z" },
  { value: "newest", label: "Newest Additions" },
];

export default function SearchSongs({
  onSearch,
  onFilterChange,
  filters: externalFilters,
  counts,
}: {
  onSearch: (q: string) => void;
  onFilterChange: (f: SongFilters) => void;
  filters?: SongFilters;
  counts?: { free: number; paid: number; publicDomain?: number };
}) {
  const [query, setQuery] = useState("");
  const [openDrawer, setOpenDrawer] = useState(false);
  const [internalFilters, setInternalFilters] = useState<SongFilters>(DEFAULT_SONG_FILTERS);

  const filters = externalFilters ?? internalFilters;

  const commitFilters = (next: SongFilters) => {
    setInternalFilters(next);
    onFilterChange(next);
  };

  const toggleGenre = (slug: string) => {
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

  const resetAll = () => {
    setQuery("");
    onSearch("");
    commitFilters(DEFAULT_SONG_FILTERS);
  };

  const hasActiveFilters =
    query.trim().length > 0 ||
    filters.genre !== null ||
    filters.difficulty !== null ||
    filters.accessTier !== "all" ||
    filters.levelMin > 1 ||
    filters.levelMax < 18 ||
    filters.collection !== null;

  return (
    <div className="w-full space-y-3.5">
      {/* Main Search & Drawer Trigger */}
      <div className="flex flex-col md:flex-row gap-3 items-stretch md:items-center">
        <div className="relative flex-1 flex items-center rounded-2xl bg-[#151517] border border-white/15 focus-within:border-[#D4AF37]/70 transition-colors px-4 h-13">
          <Search className="w-4 h-4 text-[#D4AF37] shrink-0 mr-3" />
          <input
            type="text"
            value={query}
            onChange={(e) => {
              setQuery(e.target.value);
              onSearch(e.target.value);
            }}
            placeholder="Search pieces, composers, or keys..."
            className="w-full bg-transparent text-sm sm:text-base text-[#F8F6F1] placeholder-white/40 focus:outline-none"
          />
          {query && (
            <button
              type="button"
              onClick={() => {
                setQuery("");
                onSearch("");
              }}
              aria-label="Clear search"
              className="text-white/50 hover:text-white ml-2"
            >
              <X className="w-4 h-4" />
            </button>
          )}
        </div>

        <div className="flex items-center gap-2.5">
          {/* Sort dropdown */}
          <div className="flex items-center gap-2 rounded-2xl bg-[#151517] border border-white/15 px-3.5 h-13 text-xs sm:text-sm text-[#F8F6F1]">
            <ArrowUpDown className="w-4 h-4 text-[#D4AF37] shrink-0" />
            <select
              aria-label="Sort songs"
              value={filters.sort}
              onChange={(e) =>
                commitFilters({
                  ...filters,
                  sort: e.target.value as CatalogSortOption,
                })
              }
              className="bg-transparent text-[#F8F6F1] focus:outline-none cursor-pointer pr-1"
            >
              {SORT_OPTIONS.map((opt) => (
                <option key={opt.value} value={opt.value} className="bg-[#151517] text-[#F8F6F1]">
                  {opt.label}
                </option>
              ))}
            </select>
          </div>

          <button
            type="button"
            onClick={() => setOpenDrawer((prev) => !prev)}
            className={`inline-flex items-center gap-2 rounded-2xl px-4 h-13 text-xs sm:text-sm font-semibold border transition-all shrink-0 ${
              openDrawer
                ? "bg-[#D4AF37] text-[#0A0A0B] border-[#D4AF37]"
                : "bg-[#151517] text-[#F8F6F1] border-[#D4AF37]/40 hover:border-[#D4AF37]"
            }`}
          >
            <SlidersHorizontal className="w-4 h-4" />
            <span>Filters</span>
          </button>
        </div>
      </div>

      {/* Quick Filter Pills Row */}
      <div className="flex flex-wrap items-center gap-2">
        {/* All / Free / Paid */}
        <div className="inline-flex items-center rounded-full bg-[#151517] border border-white/10 p-1">
          <button
            type="button"
            onClick={() => commitFilters({ ...filters, accessTier: "all" })}
            className={`px-3.5 py-1.5 rounded-full text-xs font-semibold transition-all ${
              filters.accessTier === "all"
                ? "bg-[#F8F6F1] text-[#0A0A0B]"
                : "text-white/70 hover:text-white"
            }`}
          >
            All{counts ? ` (${counts.free + counts.paid})` : ""}
          </button>
          <button
            type="button"
            onClick={() => commitFilters({ ...filters, accessTier: "free" })}
            className={`inline-flex items-center gap-1.5 px-3.5 py-1.5 rounded-full text-xs font-semibold transition-all ${
              filters.accessTier === "free"
                ? "bg-emerald-500 text-[#0A0A0B]"
                : "text-emerald-300/90 hover:text-emerald-200"
            }`}
          >
            <Sparkles className="w-3 h-3" />
            Free{counts ? ` (${counts.free})` : ""}
          </button>
          <button
            type="button"
            onClick={() => commitFilters({ ...filters, accessTier: "paid" })}
            className={`inline-flex items-center gap-1.5 px-3.5 py-1.5 rounded-full text-xs font-semibold transition-all ${
              filters.accessTier === "paid"
                ? "bg-[#D4AF37] text-[#0A0A0B]"
                : "text-[#D4AF37]/90 hover:text-[#D4AF37]"
            }`}
          >
            <Crown className="w-3 h-3" />
            Pro{counts ? ` (${counts.paid})` : ""}
          </button>
        </div>

        {/* Quick Genre Select */}
        <select
          aria-label="Filter by genre"
          value={filters.genre || ""}
          onChange={(e) =>
            commitFilters({ ...filters, genre: e.target.value || null })
          }
          className="rounded-full bg-[#151517] border border-white/15 px-3.5 py-2 text-xs font-medium text-[#F8F6F1] focus:outline-none focus:border-[#D4AF37]"
        >
          <option value="" className="bg-[#151517]">
            All Genres
          </option>
          {GENRES.map((g) => (
            <option key={g.slug} value={g.slug} className="bg-[#151517]">
              {g.label}
            </option>
          ))}
        </select>

        {/* Quick Difficulty Select */}
        <select
          aria-label="Filter by difficulty tier"
          value={filters.difficulty || ""}
          onChange={(e) => {
            const val = e.target.value || null;
            const match = DIFFICULTIES.find((d) => d.slug === val);
            commitFilters({
              ...filters,
              difficulty: val,
              levelMin: match ? match.min : 1,
              levelMax: match ? match.max : 18,
            });
          }}
          className="rounded-full bg-[#151517] border border-white/15 px-3.5 py-2 text-xs font-medium text-[#F8F6F1] focus:outline-none focus:border-[#D4AF37]"
        >
          <option value="" className="bg-[#151517]">
            All Levels (1–18)
          </option>
          {DIFFICULTIES.map((d) => (
            <option key={d.slug} value={d.slug} className="bg-[#151517]">
              {d.label}
            </option>
          ))}
        </select>

        {filters.collection && (
          <span className="inline-flex items-center gap-1.5 rounded-full bg-[#D4AF37] text-[#0A0A0B] px-3 py-1.5 text-xs font-bold">
            Collection: {filters.collection}
            <button
              type="button"
              onClick={() => commitFilters({ ...filters, collection: null })}
              aria-label="Clear collection filter"
            >
              <X className="w-3.5 h-3.5" />
            </button>
          </span>
        )}

        {hasActiveFilters && (
          <button
            type="button"
            onClick={resetAll}
            className="text-xs text-[#D4AF37] hover:underline font-medium px-2 py-1"
          >
            Reset all
          </button>
        )}
      </div>

      {/* Expanded Advanced Filter Drawer */}
      {openDrawer && (
        <div className="rounded-3xl bg-[#151517] border border-[#D4AF37]/30 p-5 sm:p-6 shadow-2xl grid grid-cols-1 md:grid-cols-3 gap-6">
          {/* Genre grid */}
          <div>
            <h3 className="text-xs font-semibold uppercase tracking-[0.14em] text-[#D4AF37] mb-3">
              Genre & Style
            </h3>
            <div className="flex flex-wrap gap-2">
              {GENRES.map((g) => {
                const active = filters.genre === g.slug;
                return (
                  <button
                    key={g.slug}
                    type="button"
                    onClick={() => toggleGenre(g.slug)}
                    className={`px-3 py-1.5 rounded-full text-xs font-medium border transition-all ${
                      active
                        ? "bg-[#D4AF37] text-[#0A0A0B] border-[#D4AF37] font-semibold"
                        : "bg-white/5 text-white/80 border-white/10 hover:border-white/30"
                    }`}
                  >
                    {g.label}
                  </button>
                );
              })}
            </div>
          </div>

          {/* Difficulty tiers */}
          <div>
            <h3 className="text-xs font-semibold uppercase tracking-[0.14em] text-[#D4AF37] mb-3">
              Difficulty Tier
            </h3>
            <div className="flex flex-col gap-2">
              {DIFFICULTIES.map((d) => {
                const active = filters.difficulty === d.slug;
                return (
                  <button
                    key={d.slug}
                    type="button"
                    onClick={() => toggleDifficulty(d)}
                    className={`text-left px-3.5 py-2 rounded-xl text-xs font-medium border transition-all ${
                      active
                        ? "bg-[#D4AF37]/20 text-[#D4AF37] border-[#D4AF37]"
                        : "bg-white/5 text-white/80 border-white/10 hover:border-white/30"
                    }`}
                  >
                    {d.label}
                  </button>
                );
              })}
            </div>
          </div>

          {/* Exact Level 1-18 Range */}
          <div>
            <h3 className="text-xs font-semibold uppercase tracking-[0.14em] text-[#D4AF37] mb-3">
              Exact Level Range ({filters.levelMin} – {filters.levelMax})
            </h3>
            <div className="space-y-4 bg-black/30 rounded-2xl p-4 border border-white/10">
              <div>
                <div className="flex justify-between text-xs text-white/70 mb-1">
                  <span>Minimum Level</span>
                  <span className="font-dm-mono text-[#D4AF37]">Lvl {filters.levelMin}</span>
                </div>
                <input
                  type="range"
                  min={1}
                  max={18}
                  value={filters.levelMin}
                  onChange={(e) => {
                    const nextMin = Math.min(Number(e.target.value), filters.levelMax);
                    commitFilters({ ...filters, difficulty: null, levelMin: nextMin });
                  }}
                  className="w-full accent-[#D4AF37]"
                />
              </div>
              <div>
                <div className="flex justify-between text-xs text-white/70 mb-1">
                  <span>Maximum Level</span>
                  <span className="font-dm-mono text-[#D4AF37]">Lvl {filters.levelMax}</span>
                </div>
                <input
                  type="range"
                  min={1}
                  max={18}
                  value={filters.levelMax}
                  onChange={(e) => {
                    const nextMax = Math.max(Number(e.target.value), filters.levelMin);
                    commitFilters({ ...filters, difficulty: null, levelMax: nextMax });
                  }}
                  className="w-full accent-[#D4AF37]"
                />
              </div>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
