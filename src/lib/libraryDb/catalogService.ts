import { promises as fs } from "fs";
import dns from "dns/promises";
import net from "net";
import path from "path";
import AdmZip from "adm-zip";
import type {
  AccessTier,
  BackingStyle,
  DifficultyTier,
  LibraryCollection,
  LibrarySong,
  LibrarySyncSource,
  LicenseType,
} from "@/types/keynata";
import { extractMusicXmlFromMxlBuffer } from "@/lib/musicxml/buildMxl";
import {
  getLibraryAdminClient,
  getLibraryDbMode,
  getLibraryReadClient,
  type LibraryDbMode,
} from "./client";

export type CatalogSortOption =
  | "featured"
  | "title_asc"
  | "level_asc"
  | "level_desc"
  | "rating_desc"
  | "newest";

export interface LibrarySongFilters {
  q?: string;
  genre?: string;
  access_tier?: AccessTier | "all" | "";
  difficulty_tier?: DifficultyTier | string;
  levelMin?: number;
  levelMax?: number;
  collection?: string;
  publicDomainOnly?: boolean;
  includeUnpublished?: boolean;
  sort?: CatalogSortOption;
}

export interface CatalogCounts {
  free: number;
  paid: number;
  publicDomain: number;
  unpublished: number;
}

export interface UpsertLibrarySongInput {
  id?: string;
  slug?: string;
  title: string;
  subtitle?: string;
  composer?: string;
  arranger?: string;
  genre?: string;
  difficulty_level?: number;
  difficulty_tier?: DifficultyTier | string;
  access_tier?: AccessTier | string;
  license_type?: LicenseType | string;
  public_domain_source?: string;
  musicxml_url?: string;
  musicxml_content?: string | null;
  tempo_bpm?: number;
  time_signature?: string;
  key_signature?: string;
  measures_count?: number;
  duration_sec?: number;
  video_url?: string | null;
  audio_url?: string | null;
  backing_style?: BackingStyle | string;
  cover_image?: string;
  collection_slugs?: string[];
  tags?: string[];
  external_source_id?: string | null;
  rating?: number;
  is_new?: boolean;
  is_featured?: boolean;
  published?: boolean;
}

export interface UpsertLibraryCollectionInput {
  id?: string;
  slug?: string;
  title: string;
  subtitle?: string;
  description?: string;
  category?: string;
  access_tier?: AccessTier | string;
  level_min?: number;
  level_max?: number;
  cover_image?: string;
  is_featured?: boolean;
  sort_order?: number;
}

const COVER_IMAGES = [
  "/songs/s1.jpg",
  "/songs/s2.jpg",
  "/songs/s3.jpg",
  "/songs/s4.jpg",
  "/songs/s5.jpg",
];

const DEFAULT_COLLECTIONS: LibraryCollection[] = [
  {
    id: "col-classical-masters",
    slug: "classical-masters",
    title: "Classical Masters",
    subtitle: "Essential repertoire from Bach, Mozart, and Beethoven",
    description: "Timeless public domain masterworks curated for progressive study.",
    category: "classical",
    access_tier: "free",
    level_min: 1,
    level_max: 16,
    cover_image: "/songs/s1.jpg",
    is_featured: true,
    sort_order: 1,
  },
  {
    id: "col-beginner-essentials",
    slug: "beginner-essentials",
    title: "Beginner Essentials",
    subtitle: "First songs for confident two-hand playing",
    description: "Accessible arrangements and folk melodies for levels 1–4.",
    category: "classical",
    access_tier: "free",
    level_min: 1,
    level_max: 4,
    cover_image: "/songs/s2.jpg",
    is_featured: true,
    sort_order: 2,
  },
  {
    id: "col-scale-ninja",
    slug: "scale-ninja",
    title: "Scale Ninja",
    subtitle: "High-speed scale sprints & finger agility drills",
    description: "Build effortless velocity across major, minor, and chromatic keys.",
    category: "technique_ninja",
    access_tier: "free",
    level_min: 2,
    level_max: 14,
    cover_image: "/songs/s3.jpg",
    is_featured: true,
    sort_order: 3,
  },
  {
    id: "col-sight-reading-samurai",
    slug: "sight-reading-samurai",
    title: "Sight-Reading Samurai",
    subtitle: "Graded sight-reading studies for instant fluency",
    description: "Progressive reading etudes modeled after Piano Marvel SASR prep.",
    category: "sight_reading",
    access_tier: "free",
    level_min: 1,
    level_max: 15,
    cover_image: "/songs/s4.jpg",
    is_featured: true,
    sort_order: 4,
  },
  {
    id: "col-czerny-hanon-etudes",
    slug: "czerny-hanon-etudes",
    title: "Czerny & Hanon Etudes",
    subtitle: "Conservatory technical studies & finger independence",
    description: "Targeted studies from Czerny, Hanon, and Burgmüller.",
    category: "technique_ninja",
    access_tier: "paid",
    level_min: 4,
    level_max: 16,
    cover_image: "/songs/s5.jpg",
    is_featured: true,
    sort_order: 5,
  },
  {
    id: "col-romantic-nocturnes",
    slug: "romantic-nocturnes",
    title: "Romantic Nocturnes",
    subtitle: "Expressive lyricism from Chopin, Schubert, and Debussy",
    description: "Rich pedaling, rubato phrasing, and cantabile melody studies.",
    category: "classical",
    access_tier: "paid",
    level_min: 6,
    level_max: 18,
    cover_image: "/songs/s1.jpg",
    is_featured: true,
    sort_order: 6,
  },
  {
    id: "col-ragtime-jazz-roots",
    slug: "ragtime-jazz-roots",
    title: "Ragtime & Jazz",
    subtitle: "Syncopated grooves from Joplin & early piano jazz",
    description: "Stride left-hand patterns, syncopation, and swing phrasing.",
    category: "jazz",
    access_tier: "paid",
    level_min: 5,
    level_max: 14,
    cover_image: "/songs/s2.jpg",
    is_featured: false,
    sort_order: 7,
  },
  {
    id: "col-seasonal-folk-challenge",
    slug: "seasonal-folk-challenge",
    title: "Seasonal & Folk",
    subtitle: "Monthly Classical Challenge & timeless holiday favorites",
    description: "Complete challenge pieces to earn monthly Gold & Platinum tickets.",
    category: "challenge",
    access_tier: "free",
    level_min: 1,
    level_max: 12,
    cover_image: "/songs/s3.jpg",
    is_featured: true,
    sort_order: 8,
  },
  {
    id: "col-modern-pop-piano",
    slug: "modern-pop-piano",
    title: "Modern Pop Piano",
    subtitle: "Copyright-safe contemporary ballads, anthems & grooves",
    description: "Original modern pop arrangements built on iconic chord progressions across all levels.",
    category: "modern",
    access_tier: "free",
    level_min: 2,
    level_max: 13,
    cover_image: "/songs/s4.jpg",
    is_featured: true,
    sort_order: 9,
  },
  {
    id: "col-cinematic-film-scores",
    slug: "cinematic-film-scores",
    title: "Cinematic & Film Scores",
    subtitle: "Original orchestral & neo-classical movie themes",
    description: "Atmospheric minimalism, sweeping arpeggios, and suspenseful soundtracks.",
    category: "cinematic",
    access_tier: "free",
    level_min: 4,
    level_max: 15,
    cover_image: "/songs/s5.jpg",
    is_featured: true,
    sort_order: 10,
  },
  {
    id: "col-lofi-chill-piano",
    slug: "lofi-chill-piano",
    title: "Lo-Fi & Chill Piano",
    subtitle: "Warm major-7th & minor-9th late-night study beats",
    description: "Relaxed modern jazz-hop grooves crafted for expressive touch and chord voicings.",
    category: "lofi",
    access_tier: "free",
    level_min: 4,
    level_max: 11,
    cover_image: "/songs/s1.jpg",
    is_featured: true,
    sort_order: 11,
  },
  {
    id: "col-anime-game-piano",
    slug: "anime-game-piano",
    title: "Anime & Video Game",
    subtitle: "Original adventure overtures, fantasy themes & cozy town melodies",
    description: "Expressive melodies inspired by RPG soundtracks and modern Japanese animation.",
    category: "anime_game",
    access_tier: "free",
    level_min: 3,
    level_max: 14,
    cover_image: "/songs/s2.jpg",
    is_featured: true,
    sort_order: 12,
  },
];

const UUID_REGEX =
  /^[0-9a-f]{8}-[0-9a-f]{4}-[1-5][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i;

const UNSAFE_XML_PATTERN =
  /<script[\s>]|<\/script>|http:\/\/www\.w3\.org\/1999\/xhtml|http:\/\/www\.w3\.org\/2000\/svg|<!ENTITY\b|javascript:|\bon(?:load|error|click|mouseover|focus|blur|animationstart)\s*=/i;

export function hasUnsafeXmlContent(xml: string): boolean {
  return UNSAFE_XML_PATTERN.test(xml);
}

export function extractPreviewMeasuresXml(xml: string, maxMeasures = 4): string | null {
  if (!xml) return null;
  if (xml.includes("<score-partwise")) {
    const partRegex = /(<part\b[^>]*>)([\s\S]*?)(<\/part>)/gi;
    let foundPart = false;
    const replaced = xml.replace(
      partRegex,
      (_full, openTag: string, inner: string, closeTag: string) => {
        foundPart = true;
        const measureMatches = inner.match(/<measure\b[\s\S]*?<\/measure>/gi);
        if (!measureMatches || measureMatches.length === 0) {
          return `${openTag}${inner}${closeTag}`;
        }
        const firstMeasureIdx = inner.search(/<measure\b/i);
        const prefix = firstMeasureIdx > 0 ? inner.slice(0, firstMeasureIdx) : "";
        return `${openTag}${prefix}${measureMatches.slice(0, maxMeasures).join("\n")}${closeTag}`;
      }
    );
    return foundPart ? replaced : null;
  }

  if (xml.includes("<score-timewise")) {
    const firstMeasureIdx = xml.search(/<measure\b/i);
    const measureMatches = xml.match(/<measure\b[\s\S]*?<\/measure>/gi);
    if (firstMeasureIdx === -1 || !measureMatches || measureMatches.length === 0) {
      return null;
    }
    return `${xml.slice(0, firstMeasureIdx)}${measureMatches.slice(0, maxMeasures).join("\n")}</score-timewise>`;
  }

  return null;
}

function isBlockedIpv4(ip: string): boolean {
  const parts = ip.split(".").map((p) => Number(p));
  if (parts.length !== 4 || parts.some((n) => !Number.isInteger(n) || n < 0 || n > 255)) {
    return true;
  }
  const [a, b] = parts;
  if (a === 0) return true; // 0.0.0.0/8
  if (a === 10) return true; // 10.0.0.0/8
  if (a === 100 && b >= 64 && b <= 127) return true; // 100.64.0.0/10 (CGNAT)
  if (a === 127) return true; // 127.0.0.0/8 loopback
  if (a === 169 && b === 254) return true; // 169.254.0.0/16 link-local / metadata
  if (a === 172 && b >= 16 && b <= 31) return true; // 172.16.0.0/12
  if (a === 192 && b === 168) return true; // 192.168.0.0/16
  if (a === 192 && b === 0 && parts[2] === 0) return true; // 192.0.0.0/24
  if (a === 192 && b === 0 && parts[2] === 2) return true; // TEST-NET-1
  if (a === 198 && (b === 18 || b === 19)) return true; // benchmarking
  if (a >= 224) return true; // multicast & reserved
  return false;
}

function isBlockedIp(rawIp: string): boolean {
  const ip = rawIp.trim().toLowerCase();
  const zoneIdx = ip.indexOf("%");
  const cleanIp = zoneIdx !== -1 ? ip.slice(0, zoneIdx) : ip;

  const ipVersion = net.isIP(cleanIp);
  if (ipVersion === 4) {
    return isBlockedIpv4(cleanIp);
  }
  if (ipVersion !== 6) {
    return true;
  }

  if (cleanIp === "::" || cleanIp === "::1") return true;

  // IPv4-mapped IPv6 dotted form: ::ffff:127.0.0.1
  if (cleanIp.startsWith("::ffff:")) {
    const rest = cleanIp.slice("::ffff:".length);
    if (net.isIP(rest) === 4) {
      return isBlockedIpv4(rest);
    }
    const hexParts = rest.split(":");
    if (hexParts.length === 2) {
      const hi = Number.parseInt(hexParts[0], 16);
      const lo = Number.parseInt(hexParts[1], 16);
      if (Number.isFinite(hi) && Number.isFinite(lo)) {
        const ipv4 = `${(hi >> 8) & 0xff}.${hi & 0xff}.${(lo >> 8) & 0xff}.${lo & 0xff}`;
        return isBlockedIpv4(ipv4);
      }
    }
    return true;
  }

  // Unique local fc00::/7 (fc.. or fd..)
  if (cleanIp.startsWith("fc") || cleanIp.startsWith("fd")) return true;
  // Link-local fe80::/10 (fe80..febf)
  if (/^fe[89ab][0-9a-f]:/i.test(cleanIp) || cleanIp.startsWith("fe80")) return true;
  // Multicast ff00::/8
  if (cleanIp.startsWith("ff")) return true;

  return false;
}

export async function assertSafeExternalUrl(rawUrl: string): Promise<URL> {
  let parsed: URL;
  try {
    parsed = new URL(rawUrl);
  } catch {
    throw new Error("Invalid external URL.");
  }

  if (parsed.protocol !== "http:" && parsed.protocol !== "https:") {
    throw new Error("Only http:// and https:// URLs are allowed.");
  }

  if (parsed.username || parsed.password) {
    throw new Error("URLs with embedded credentials are not allowed.");
  }

  const host = parsed.hostname.replace(/^\[|\]$/g, "").toLowerCase();
  if (
    !host ||
    host === "localhost" ||
    host.endsWith(".localhost") ||
    host.endsWith(".local") ||
    host.endsWith(".internal") ||
    host === "metadata.google.internal"
  ) {
    throw new Error("Private or internal hostnames are not allowed.");
  }

  if (net.isIP(host)) {
    if (isBlockedIp(host)) {
      throw new Error("Target IP address is in a blocked private/internal range.");
    }
    return parsed;
  }

  let resolved: { address: string; family: number }[];
  try {
    resolved = await dns.lookup(host, { all: true });
  } catch {
    throw new Error("Unable to resolve external hostname.");
  }

  if (!Array.isArray(resolved) || resolved.length === 0) {
    throw new Error("External hostname did not resolve to any IP address.");
  }

  for (const entry of resolved) {
    if (isBlockedIp(entry.address)) {
      throw new Error("Resolved IP address is in a blocked private/internal range.");
    }
  }

  return parsed;
}

export function slugifyText(value: string): string {
  return value
    .toLowerCase()
    .normalize("NFKD")
    .replace(/[\u0300-\u036f]/g, "")
    .replace(/[^a-z0-9]+/g, "-")
    .replace(/^-+|-+$/g, "")
    .slice(0, 80) || "untitled-piece";
}

export function difficultyTierFromLevel(level: number): DifficultyTier {
  if (level <= 4) return "beginner";
  if (level <= 9) return "intermediate";
  if (level <= 14) return "advanced";
  return "professional";
}

export function defaultLevelFromTier(tier: string): number {
  switch (tier.toLowerCase()) {
    case "beginner":
      return 2;
    case "intermediate":
      return 6;
    case "advanced":
      return 11;
    case "professional":
      return 16;
    default:
      return 3;
  }
}

function deterministicCover(seed: string): string {
  let sum = 0;
  for (let i = 0; i < seed.length; i++) sum += seed.charCodeAt(i);
  return COVER_IMAGES[sum % COVER_IMAGES.length] ?? "/songs/s1.jpg";
}

function normalizeDifficultyTier(raw: unknown, level: number): DifficultyTier {
  const s = String(raw || "").toLowerCase().trim();
  if (s === "beginner" || s === "intermediate" || s === "advanced" || s === "professional") {
    return s;
  }
  return difficultyTierFromLevel(level);
}

function normalizeAccessTier(raw: unknown, isPremium?: boolean): AccessTier {
  const s = String(raw || "").toLowerCase().trim();
  if (s === "paid" || s === "pro" || s === "premium") return "paid";
  if (s === "free") return "free";
  return isPremium ? "paid" : "free";
}

function normalizeLicenseType(raw: unknown): LicenseType {
  const s = String(raw || "").toLowerCase().trim();
  if (s === "public_domain" || s === "original" || s === "licensed") return s;
  return "public_domain";
}

function normalizeBackingStyle(raw: unknown, genre: string): BackingStyle {
  const s = String(raw || "").toLowerCase().trim();
  if (
    s === "full_band" ||
    s === "acoustic_band" ||
    s === "classical" ||
    s === "warm_pad" ||
    s === "jazz_soft" ||
    s === "metronome_only" ||
    s === "piano_duet"
  ) {
    return s;
  }
  if (genre.includes("jazz") || genre.includes("ragtime") || genre.includes("lofi")) return "jazz_soft";
  if (genre.includes("pop") || genre.includes("cinematic") || genre.includes("anime")) return "warm_pad";
  if (genre.includes("etude") || genre.includes("sight")) return "metronome_only";
  return "classical";
}

function normalizeStringArray(val: unknown): string[] {
  if (Array.isArray(val)) {
    return val.map((item) => String(item).trim()).filter(Boolean);
  }
  if (typeof val === "string") {
    return val
      .split(",")
      .map((s) => s.trim())
      .filter(Boolean);
  }
  return [];
}

export function normalizeSongRecord(raw: Record<string, unknown>, index = 0): LibrarySong {
  const title = String(raw.title || raw.name || `Piano Piece ${index + 1}`).trim();
  const slug = String(raw.slug || slugifyText(title));
  const rawTierStr = String(raw.difficulty_tier || raw.difficulty || "");
  const parsedLevel = Number(raw.difficulty_level ?? raw.level);
  const difficulty_level =
    Number.isFinite(parsedLevel) && parsedLevel >= 1 && parsedLevel <= 18
      ? Math.round(parsedLevel)
      : defaultLevelFromTier(rawTierStr);
  const difficulty_tier = normalizeDifficultyTier(raw.difficulty_tier || raw.difficulty, difficulty_level);
  const genre = String(raw.genre || "classical").toLowerCase().trim();
  const access_tier = normalizeAccessTier(raw.access_tier, Boolean(raw.isPremium));
  const license_type = normalizeLicenseType(raw.license_type);
  const composer = String(raw.composer || "Traditional").trim();

  const rawTags = normalizeStringArray(raw.tags);
  const audioTag = rawTags.find((t) => t.startsWith("audio_url:"));
  const resolvedAudioUrl =
    (typeof raw.audio_url === "string" && raw.audio_url.trim()) ||
    (audioTag ? audioTag.slice("audio_url:".length).trim() : null) ||
    null;
  const cleanTags = rawTags.filter((t) => !t.startsWith("audio_url:"));

  return {
    id: String(raw.id || slug),
    slug,
    title,
    subtitle: String(raw.subtitle || `${composer} — Solo Piano`).trim(),
    composer,
    arranger: raw.arranger ? String(raw.arranger) : undefined,
    genre,
    difficulty_level,
    difficulty_tier,
    access_tier,
    license_type,
    public_domain_source: String(
      raw.public_domain_source ||
        (license_type === "public_domain" ? `Public Domain — ${composer}` : "Keynata Catalog")
    ),
    musicxml_url: String(raw.musicxml_url || raw.file || raw.xml_url || ""),
    musicxml_content: typeof raw.musicxml_content === "string" ? raw.musicxml_content : null,
    tempo_bpm: Math.max(30, Math.min(240, Number(raw.tempo_bpm || raw.bpm || 100) || 100)),
    time_signature: String(raw.time_signature || "4/4"),
    key_signature: String(raw.key_signature || "C Major"),
    measures_count: Math.max(1, Number(raw.measures_count || raw.measures || 16) || 16),
    duration_sec: Math.max(15, Number(raw.duration_sec || 75) || 75),
    video_url: typeof raw.video_url === "string" ? raw.video_url : null,
    audio_url: resolvedAudioUrl,
    backing_style: normalizeBackingStyle(raw.backing_style, genre),
    cover_image: String(raw.cover_image || raw.imageUrl || deterministicCover(slug)),
    collection_slugs: normalizeStringArray(raw.collection_slugs),
    tags: cleanTags,
    external_source_id:
      typeof raw.external_source_id === "string" ? raw.external_source_id : null,
    rating: Math.max(1, Math.min(5, Number(raw.rating ?? 4.7) || 4.7)),
    is_new: Boolean(raw.is_new),
    is_featured: Boolean(raw.is_featured),
    published: raw.published === undefined ? true : Boolean(raw.published),
    created_at: typeof raw.created_at === "string" ? raw.created_at : undefined,
    updated_at: typeof raw.updated_at === "string" ? raw.updated_at : undefined,
  };
}

export function normalizeCollectionRecord(
  raw: Record<string, unknown>,
  index = 0
): LibraryCollection {
  const title = String(raw.title || `Collection ${index + 1}`).trim();
  const slug = String(raw.slug || slugifyText(title));
  return {
    id: String(raw.id || `col-${slug}`),
    slug,
    title,
    subtitle: String(raw.subtitle || ""),
    description: typeof raw.description === "string" ? raw.description : undefined,
    category: String(raw.category || "classical"),
    access_tier: normalizeAccessTier(raw.access_tier),
    level_min: Math.max(1, Number(raw.level_min ?? 1) || 1),
    level_max: Math.min(18, Number(raw.level_max ?? 18) || 18),
    cover_image: String(raw.cover_image || deterministicCover(slug)),
    is_featured: Boolean(raw.is_featured),
    sort_order: Number(raw.sort_order ?? index + 1) || index + 1,
    song_count: typeof raw.song_count === "number" ? raw.song_count : undefined,
  };
}

interface LegacySongShape {
  id: string;
  slug: string;
  title: string;
  subtitle: string;
  variant: string;
  file: string;
  imageUrl: string;
  isPremium?: boolean;
  artist?: { name?: string };
  categories?: {
    genres?: { slug?: string; name?: string }[];
    difficulty?: { level?: string; rank?: number };
  };
  status?: { published?: boolean; featured?: boolean; new?: boolean };
}

function normalizeLegacyLibraryEntry(entry: LegacySongShape, index: number): LibrarySong {
  const fileLower = (entry.file || "").toLowerCase();
  let title = entry.title;
  let composer = entry.artist?.name || "Traditional";
  let subtitle = entry.subtitle || "";
  let genre = entry.categories?.genres?.[0]?.slug || "classical";
  let difficultyLevel = (entry.categories?.difficulty?.rank || 1) * 4;
  let collectionSlugs = ["classical-masters"];

  if (fileLower.includes("arabesque")) {
    title = "Arabesque No. 1 in E Major";
    composer = "Claude Debussy";
    subtitle = "Deux Arabesques, L. 66 No. 1";
    genre = "romantic";
    difficultyLevel = 12;
    collectionSlugs = ["romantic-nocturnes", "classical-masters"];
  } else if (fileLower.includes("ave_maria")) {
    title = "Ave Maria (Solo Piano)";
    composer = "Franz Schubert";
    subtitle = "Ellens dritter Gesang, D. 839";
    genre = "romantic";
    difficultyLevel = 8;
    collectionSlugs = ["romantic-nocturnes", "classical-masters"];
  } else if (fileLower.includes("bach_minuet")) {
    title = "Minuet in G Major";
    composer = "J.S. Bach / Christian Petzold";
    subtitle = "Notebook for Anna Magdalena Bach, BWV Anh. 114";
    genre = "baroque";
    difficultyLevel = 4;
    collectionSlugs = ["beginner-essentials", "classical-masters"];
  } else if (fileLower.includes("toccata")) {
    title = "Toccata and Fugue in D Minor";
    composer = "J.S. Bach";
    subtitle = "BWV 565 — Solo Piano Transcription";
    genre = "baroque";
    difficultyLevel = 15;
    collectionSlugs = ["classical-masters"];
  } else if (fileLower.includes("symphony_no._5")) {
    title = "Symphony No. 5 (1st Movement)";
    composer = "Ludwig van Beethoven";
    subtitle = "Op. 67 — Solo Piano Transcription";
    genre = "classical";
    difficultyLevel = 11;
    collectionSlugs = ["classical-masters"];
  } else if (fileLower.includes("symphony-no-9")) {
    title = "Symphony No. 9 'Ode to Joy'";
    composer = "Ludwig van Beethoven";
    subtitle = "Op. 125 — Complete Piano Arrangement";
    genre = "classical";
    difficultyLevel = 13;
    collectionSlugs = ["classical-masters"];
  } else if (fileLower.includes("bella_ciao")) {
    title = entry.title || "Bella Ciao";
    composer = "Italian Folk Traditional";
    subtitle = entry.subtitle || "Traditional Folk Anthem";
    genre = "folk_traditional";
    difficultyLevel = fileLower.includes("casa") ? 7 : 5;
    collectionSlugs = ["seasonal-folk-challenge", "beginner-essentials"];
  } else if (fileLower.includes("canon_in_d_easy")) {
    title = "Canon in D (Easy Piano)";
    composer = "Johann Pachelbel";
    subtitle = "Accessible Beginner Arrangement";
    genre = "baroque";
    difficultyLevel = 3;
    collectionSlugs = ["beginner-essentials", "classical-masters"];
  } else if (fileLower.includes("canon_in_d")) {
    title = entry.title || "Canon in D Major";
    composer = "Johann Pachelbel";
    subtitle = "Solo Piano Arrangement";
    genre = "baroque";
    difficultyLevel = 9;
    collectionSlugs = ["classical-masters"];
  }

  const tier = difficultyTierFromLevel(difficultyLevel);

  return {
    id: entry.id || `legacy-${index + 1}`,
    slug: entry.slug || slugifyText(title),
    title,
    subtitle,
    composer,
    genre,
    difficulty_level: difficultyLevel,
    difficulty_tier: tier,
    access_tier: entry.isPremium ? "paid" : "free",
    license_type: "public_domain",
    public_domain_source: `Public Domain — ${composer}`,
    musicxml_url: entry.file,
    musicxml_content: null,
    tempo_bpm: difficultyLevel <= 4 ? 88 : 108,
    time_signature: fileLower.includes("minuet") ? "3/4" : "4/4",
    key_signature: fileLower.includes("canon") ? "D Major" : "C Major",
    measures_count: 32,
    duration_sec: 90,
    video_url: null,
    backing_style: "classical",
    cover_image: entry.imageUrl || deterministicCover(entry.slug || title),
    collection_slugs: collectionSlugs,
    tags: [genre, tier, "public-domain"],
    external_source_id: null,
    rating: 4.8,
    is_new: Boolean(entry.status?.new),
    is_featured: Boolean(entry.status?.featured),
    published: entry.status?.published ?? true,
  };
}

async function readJsonFileIfExists(filePath: string): Promise<unknown | null> {
  try {
    const raw = await fs.readFile(filePath, "utf8");
    return JSON.parse(raw);
  } catch {
    return null;
  }
}

export async function loadSeedCatalogFromDisk(): Promise<{
  collections: LibraryCollection[];
  songs: LibrarySong[];
  seedFile: "library-seed.json" | "library.json";
}> {
  const seedPath = path.join(process.cwd(), "public", "library-seed.json");
  const seedParsed = await readJsonFileIfExists(seedPath);

  if (seedParsed) {
    let rawSongs: Record<string, unknown>[] = [];
    let rawCollections: Record<string, unknown>[] = [];

    if (Array.isArray(seedParsed)) {
      rawSongs = seedParsed as Record<string, unknown>[];
    } else if (typeof seedParsed === "object" && seedParsed !== null) {
      const obj = seedParsed as Record<string, unknown>;
      if (Array.isArray(obj.songs)) rawSongs = obj.songs as Record<string, unknown>[];
      else if (Array.isArray(obj.items)) rawSongs = obj.items as Record<string, unknown>[];

      if (Array.isArray(obj.collections)) {
        rawCollections = obj.collections as Record<string, unknown>[];
      }
    }

    const songs = rawSongs.map((s, idx) => normalizeSongRecord(s, idx));
    const collections =
      rawCollections.length > 0
        ? rawCollections.map((c, idx) => normalizeCollectionRecord(c, idx))
        : DEFAULT_COLLECTIONS;

    return { collections, songs, seedFile: "library-seed.json" };
  }

  const legacyPath = path.join(process.cwd(), "public", "library.json");
  const legacyParsed = await readJsonFileIfExists(legacyPath);
  const legacyList = Array.isArray(legacyParsed) ? (legacyParsed as LegacySongShape[]) : [];
  const songs = legacyList.map((entry, idx) => normalizeLegacyLibraryEntry(entry, idx));

  return {
    collections: DEFAULT_COLLECTIONS,
    songs,
    seedFile: "library.json",
  };
}

function applySongFilters(
  songs: LibrarySong[],
  filters: LibrarySongFilters = {}
): LibrarySong[] {
  const q = (filters.q || "").trim().toLowerCase();
  const genre = (filters.genre || "").trim().toLowerCase();
  const accessTier = (filters.access_tier || "").trim().toLowerCase();
  const diffTier = (filters.difficulty_tier || "").trim().toLowerCase();
  const collection = (filters.collection || "").trim().toLowerCase();

  const filtered = songs.filter((song) => {
    if (!filters.includeUnpublished && !song.published) return false;

    if (q) {
      const haystack = [
        song.title,
        song.subtitle,
        song.composer,
        song.genre,
        song.key_signature,
        ...(song.tags || []),
      ]
        .join(" ")
        .toLowerCase();
      if (!haystack.includes(q)) return false;
    }

    if (genre && genre !== "all") {
      if (song.genre.toLowerCase() !== genre && !song.tags.some((t) => t.toLowerCase() === genre)) {
        return false;
      }
    }

    if (accessTier === "free" || accessTier === "paid") {
      if (song.access_tier !== accessTier) return false;
    }

    if (diffTier && diffTier !== "all") {
      if (song.difficulty_tier.toLowerCase() !== diffTier) return false;
    }

    if (typeof filters.levelMin === "number" && !Number.isNaN(filters.levelMin)) {
      if (song.difficulty_level < filters.levelMin) return false;
    }

    if (typeof filters.levelMax === "number" && !Number.isNaN(filters.levelMax)) {
      if (song.difficulty_level > filters.levelMax) return false;
    }

    if (collection && collection !== "all") {
      if (!song.collection_slugs.some((c) => c.toLowerCase() === collection)) {
        return false;
      }
    }

    if (filters.publicDomainOnly && song.license_type !== "public_domain") {
      return false;
    }

    return true;
  });

  const sort = filters.sort || "featured";
  filtered.sort((a, b) => {
    switch (sort) {
      case "title_asc":
        return a.title.localeCompare(b.title);
      case "level_asc":
        return a.difficulty_level - b.difficulty_level || a.title.localeCompare(b.title);
      case "level_desc":
        return b.difficulty_level - a.difficulty_level || a.title.localeCompare(b.title);
      case "rating_desc":
        return b.rating - a.rating || a.title.localeCompare(b.title);
      case "newest":
        return (
          Number(b.is_new) - Number(a.is_new) ||
          (b.created_at || "").localeCompare(a.created_at || "") ||
          a.title.localeCompare(b.title)
        );
      case "featured":
      default:
        return (
          Number(b.is_featured) - Number(a.is_featured) ||
          a.difficulty_level - b.difficulty_level ||
          a.title.localeCompare(b.title)
        );
    }
  });

  return filtered;
}

export function computeCatalogCounts(songs: LibrarySong[]): CatalogCounts {
  let free = 0;
  let paid = 0;
  let publicDomain = 0;
  let unpublished = 0;
  for (const s of songs) {
    if (!s.published) unpublished++;
    if (s.access_tier === "free") free++;
    else paid++;
    if (s.license_type === "public_domain") publicDomain++;
  }
  return { free, paid, publicDomain, unpublished };
}

export async function listLibrarySongs(filters: LibrarySongFilters = {}): Promise<{
  songs: LibrarySong[];
  allSongsCount: number;
  counts: CatalogCounts;
  source: "database" | "seed_fallback";
}> {
  const seed = await loadSeedCatalogFromDisk();
  const client = filters.includeUnpublished
    ? getLibraryAdminClient() || getLibraryReadClient()
    : getLibraryReadClient();

  if (client) {
    try {
      const { data, error } = await client
        .from("library_songs")
        .select("*")
        .order("difficulty_level", { ascending: true });

      if (!error && Array.isArray(data) && data.length > 0) {
        const allDbSongs = data.map((row, idx) =>
          normalizeSongRecord(row as Record<string, unknown>, idx)
        );
        const merged = [...seed.songs];
        for (const dbSong of allDbSongs) {
          const existingIdx = merged.findIndex(
            (s) => s.id === dbSong.id || s.slug === dbSong.slug
          );
          if (existingIdx !== -1) {
            merged[existingIdx] = dbSong;
          } else {
            merged.push(dbSong);
          }
        }
        const visibleForCounts = filters.includeUnpublished
          ? merged
          : merged.filter((s) => s.published);
        return {
          songs: applySongFilters(merged, filters),
          allSongsCount: visibleForCounts.length,
          counts: computeCatalogCounts(visibleForCounts),
          source: "database",
        };
      }
    } catch {
      // Fall back cleanly to seed JSON below
    }
  }

  const visibleForCounts = filters.includeUnpublished
    ? seed.songs
    : seed.songs.filter((s) => s.published);
  return {
    songs: applySongFilters(seed.songs, filters),
    allSongsCount: visibleForCounts.length,
    counts: computeCatalogCounts(visibleForCounts),
    source: "seed_fallback",
  };
}

export async function listLibraryCollections(): Promise<{
  collections: LibraryCollection[];
  source: "database" | "seed_fallback";
}> {
  const seed = await loadSeedCatalogFromDisk();
  const client = getLibraryReadClient();

  if (client) {
    try {
      const { data, error } = await client
        .from("library_collections")
        .select("*")
        .order("sort_order", { ascending: true });

      if (!error && Array.isArray(data) && data.length > 0) {
        const dbCollections = data.map((row, idx) =>
          normalizeCollectionRecord(row as Record<string, unknown>, idx)
        );
        const merged = [...seed.collections];
        for (const dbCol of dbCollections) {
          const existingIdx = merged.findIndex(
            (c) => c.id === dbCol.id || c.slug === dbCol.slug
          );
          if (existingIdx !== -1) {
            merged[existingIdx] = dbCol;
          } else {
            merged.push(dbCol);
          }
        }
        merged.sort((a, b) => a.sort_order - b.sort_order);
        return {
          collections: merged,
          source: "database",
        };
      }
    } catch {
      // Fall back cleanly to seed collections
    }
  }

  return { collections: seed.collections, source: "seed_fallback" };
}

export async function listLibrarySyncSources(): Promise<LibrarySyncSource[]> {
  const client = getLibraryAdminClient() || getLibraryReadClient();
  if (!client) return [];
  try {
    const { data, error } = await client
      .from("library_sync_sources")
      .select("*")
      .order("last_synced_at", { ascending: false, nullsFirst: false })
      .limit(20);
    if (error || !Array.isArray(data)) return [];
    return data as LibrarySyncSource[];
  } catch {
    return [];
  }
}

export async function getLibrarySongById(
  idOrSlug: string,
  options: { includeUnpublished?: boolean } = {}
): Promise<LibrarySong | null> {
  const target = idOrSlug.trim();
  if (!target) return null;

  const includeUnpublished = Boolean(options.includeUnpublished);
  const client = includeUnpublished
    ? getLibraryAdminClient() || getLibraryReadClient()
    : getLibraryReadClient();

  if (client) {
    try {
      const column = UUID_REGEX.test(target) ? "id" : "slug";
      const { data, error } = await client
        .from("library_songs")
        .select("*")
        .eq(column, target)
        .maybeSingle();

      if (!error && data) {
        const song = normalizeSongRecord(data as Record<string, unknown>);
        if (!includeUnpublished && song.published === false) {
          return null;
        }
        return song;
      }
    } catch {
      // Fall through to seed fallback
    }
  }

  const seed = await loadSeedCatalogFromDisk();
  const found =
    seed.songs.find((s) => s.id === target || s.slug === target) ?? null;
  if (found && !includeUnpublished && found.published === false) {
    return null;
  }
  return found;
}

async function uploadMusicXmlToStorage(
  slug: string,
  xmlContent: string
): Promise<string | null> {
  const admin = getLibraryAdminClient();
  if (!admin) return null;

  const bucket = "music-library-xml";
  const storagePath = `songs/${slug}.musicxml`;
  const payload = Buffer.from(xmlContent, "utf8");

  try {
    let { error } = await admin.storage.from(bucket).upload(storagePath, payload, {
      contentType: "application/xml",
      upsert: true,
    });

    if (error && /bucket.*not found|does not exist/i.test(error.message || "")) {
      await admin.storage.createBucket(bucket, { public: true }).catch(() => null);
      const retry = await admin.storage.from(bucket).upload(storagePath, payload, {
        contentType: "application/xml",
        upsert: true,
      });
      error = retry.error;
    }

    if (error) {
      console.warn("[libraryDb] Storage upload warning:", error.message);
      return null;
    }

    const { data } = admin.storage.from(bucket).getPublicUrl(storagePath);
    return data?.publicUrl || null;
  } catch (err) {
    console.warn("[libraryDb] Storage upload exception:", err);
    return null;
  }
}

export async function uploadAudioToStorage(
  slug: string,
  buffer: Buffer,
  ext: string,
  contentType: string,
): Promise<string | null> {
  const admin = getLibraryAdminClient();
  if (!admin) return null;

  const bucket = process.env.LIBRARY_AUDIO_BUCKET?.trim() || "library-audio";
  const safeSlug = slugifyText(slug || "track");
  const safeExt = ext.replace(/[^a-z0-9]/gi, "").toLowerCase() || "mp3";
  const storagePath = `backing/${safeSlug}-${Date.now()}.${safeExt}`;

  try {
    // Ensure public bucket exists (idempotent)
    await admin.storage
      .createBucket(bucket, {
        public: true,
        fileSizeLimit: 20 * 1024 * 1024,
      })
      .catch(() => {});

    const { error } = await admin.storage.from(bucket).upload(storagePath, buffer, {
      contentType,
      upsert: true,
    });

    if (error) {
      console.warn("[libraryDb] Audio storage upload warning:", error.message);
      return null;
    }

    const { data } = admin.storage.from(bucket).getPublicUrl(storagePath);
    return data?.publicUrl || null;
  } catch (err) {
    console.warn("[libraryDb] Audio storage upload exception:", err);
    return null;
  }
}

function mergeAudioUrlIntoTags(tags: string[], audioUrl?: string | null): string[] {
  const cleaned = tags.filter((t) => !t.startsWith("audio_url:"));
  if (audioUrl && audioUrl.trim()) {
    cleaned.push(`audio_url:${audioUrl.trim()}`);
  }
  return cleaned;
}

function buildDbSongRow(input: UpsertLibrarySongInput, resolvedUrl: string) {
  const title = input.title.trim();
  const slug = input.slug?.trim() ? slugifyText(input.slug) : slugifyText(title);
  const rawLevel = Number(input.difficulty_level);
  const difficulty_level =
    Number.isFinite(rawLevel) && rawLevel >= 1 && rawLevel <= 18
      ? Math.round(rawLevel)
      : defaultLevelFromTier(String(input.difficulty_tier || "beginner"));
  const difficulty_tier = normalizeDifficultyTier(input.difficulty_tier, difficulty_level);
  const genre = (input.genre || "classical").toLowerCase().trim();
  const composer = (input.composer || "Traditional").trim();
  const access_tier = normalizeAccessTier(input.access_tier);
  const license_type = normalizeLicenseType(input.license_type);

  const row: Record<string, unknown> = {
    slug,
    title,
    subtitle: (input.subtitle ?? `${composer} — Solo Piano`).trim(),
    composer,
    arranger: input.arranger ?? "",
    genre,
    difficulty_level,
    difficulty_tier,
    access_tier,
    license_type,
    public_domain_source:
      input.public_domain_source?.trim() ||
      (license_type === "public_domain" ? `Public Domain — ${composer}` : "Keynata Catalog"),
    musicxml_url: resolvedUrl,
    musicxml_content: input.musicxml_content ?? null,
    tempo_bpm: Math.max(30, Math.min(240, Number(input.tempo_bpm || 100) || 100)),
    time_signature: input.time_signature || "4/4",
    key_signature: input.key_signature || "C Major",
    measures_count: Math.max(1, Number(input.measures_count || 16) || 16),
    duration_sec: Math.max(15, Number(input.duration_sec || 75) || 75),
    video_url: input.video_url ?? null,
    backing_style: normalizeBackingStyle(input.backing_style, genre),
    cover_image: input.cover_image || deterministicCover(slug),
    collection_slugs: normalizeStringArray(input.collection_slugs),
    tags: mergeAudioUrlIntoTags(normalizeStringArray(input.tags), input.audio_url),
    external_source_id: input.external_source_id ?? null,
    rating: Math.max(1, Math.min(5, Number(input.rating ?? 4.7) || 4.7)),
    is_new: input.is_new ?? true,
    is_featured: input.is_featured ?? false,
    published: input.published ?? true,
    updated_at: new Date().toISOString(),
  };

  if (input.id && UUID_REGEX.test(input.id)) {
    row.id = input.id;
  }

  return row;
}

export async function upsertLibrarySong(
  payload: UpsertLibrarySongInput
): Promise<LibrarySong> {
  const admin = getLibraryAdminClient();
  if (!admin) {
    throw new Error(
      "Library Database client is not configured. Check LIBRARY_SUPABASE_URL or NEXT_PUBLIC_SUPABASE_URL."
    );
  }

  if (payload.musicxml_content && hasUnsafeXmlContent(payload.musicxml_content)) {
    throw new Error("MusicXML contains disallowed or unsafe elements.");
  }

  const slug = payload.slug?.trim()
    ? slugifyText(payload.slug)
    : slugifyText(payload.title);

  let resolvedUrl = (payload.musicxml_url || "").trim();
  if (payload.musicxml_content && payload.musicxml_content.trim().length > 20) {
    const publicStorageUrl = await uploadMusicXmlToStorage(
      slug,
      payload.musicxml_content
    );
    if (publicStorageUrl) {
      resolvedUrl = publicStorageUrl;
    } else if (!resolvedUrl) {
      resolvedUrl = `/api/library-catalog/${slug}/musicxml`;
    }
  }

  const row = buildDbSongRow(payload, resolvedUrl);

  const { data, error } = await admin
    .from("library_songs")
    .upsert(row, { onConflict: "slug" })
    .select("*")
    .single();

  if (error || !data) {
    throw new Error(error?.message || "Failed to upsert song in library_songs");
  }

  return normalizeSongRecord(data as Record<string, unknown>);
}

export async function updateLibrarySong(
  idOrSlug: string,
  patch: Partial<UpsertLibrarySongInput>
): Promise<LibrarySong> {
  const admin = getLibraryAdminClient();
  if (!admin) {
    throw new Error("Library Database client is not configured.");
  }

  const column = UUID_REGEX.test(idOrSlug) ? "id" : "slug";
  const updateBody: Record<string, unknown> = {
    updated_at: new Date().toISOString(),
  };

  if (patch.title !== undefined) updateBody.title = patch.title.trim();
  if (patch.subtitle !== undefined) updateBody.subtitle = patch.subtitle;
  if (patch.composer !== undefined) updateBody.composer = patch.composer;
  if (patch.arranger !== undefined) updateBody.arranger = patch.arranger;
  const normalizedGenre =
    patch.genre !== undefined ? patch.genre.toLowerCase().trim() : undefined;
  if (normalizedGenre !== undefined) updateBody.genre = normalizedGenre;

  if (patch.difficulty_level !== undefined) {
    const parsedLvl = Number(patch.difficulty_level);
    if (Number.isFinite(parsedLvl)) {
      const lvl = Math.max(1, Math.min(18, Math.round(parsedLvl)));
      updateBody.difficulty_level = lvl;
      updateBody.difficulty_tier = difficultyTierFromLevel(lvl);
    }
  } else if (patch.difficulty_tier !== undefined) {
    const tier = normalizeDifficultyTier(patch.difficulty_tier, 3);
    updateBody.difficulty_tier = tier;
    const { data: existingLevelRow } = await admin
      .from("library_songs")
      .select("difficulty_level")
      .eq(column, idOrSlug)
      .maybeSingle();
    const existingLvl = Number(
      (existingLevelRow as { difficulty_level?: unknown } | null)?.difficulty_level
    );
    if (!Number.isFinite(existingLvl) || difficultyTierFromLevel(existingLvl) !== tier) {
      updateBody.difficulty_level = defaultLevelFromTier(tier);
    }
  }

  if (patch.access_tier !== undefined) {
    updateBody.access_tier = normalizeAccessTier(patch.access_tier);
  }
  if (patch.license_type !== undefined) {
    updateBody.license_type = normalizeLicenseType(patch.license_type);
  }
  if (patch.public_domain_source !== undefined) {
    updateBody.public_domain_source = patch.public_domain_source;
  }
  if (patch.tempo_bpm !== undefined) {
    const bpm = Number(patch.tempo_bpm);
    if (Number.isFinite(bpm)) {
      updateBody.tempo_bpm = Math.max(30, Math.min(240, Math.round(bpm)));
    }
  }
  if (patch.time_signature !== undefined) updateBody.time_signature = patch.time_signature;
  if (patch.key_signature !== undefined) updateBody.key_signature = patch.key_signature;
  if (patch.measures_count !== undefined) {
    const measures = Number(patch.measures_count);
    if (Number.isFinite(measures)) {
      updateBody.measures_count = Math.max(1, Math.min(5000, Math.round(measures)));
    }
  }
  if (patch.duration_sec !== undefined) {
    const duration = Number(patch.duration_sec);
    if (Number.isFinite(duration)) {
      updateBody.duration_sec = Math.max(15, Math.min(7200, Math.round(duration)));
    }
  }
  if (patch.video_url !== undefined) updateBody.video_url = patch.video_url;
  if (patch.backing_style !== undefined) {
    updateBody.backing_style = normalizeBackingStyle(
      patch.backing_style,
      normalizedGenre ?? "classical"
    );
  }
  if (patch.cover_image !== undefined) updateBody.cover_image = patch.cover_image;
  if (patch.collection_slugs !== undefined) {
    updateBody.collection_slugs = normalizeStringArray(patch.collection_slugs);
  }
  if (patch.tags !== undefined || patch.audio_url !== undefined) {
    let baseTags = patch.tags !== undefined ? normalizeStringArray(patch.tags) : [];
    if (patch.tags === undefined) {
      const { data: existing } = await admin
        .from("library_songs")
        .select("tags")
        .eq(column, idOrSlug)
        .maybeSingle();
      baseTags = normalizeStringArray((existing as { tags?: unknown } | null)?.tags);
    }
    updateBody.tags =
      patch.audio_url !== undefined
        ? mergeAudioUrlIntoTags(baseTags, patch.audio_url)
        : baseTags;
  }
  if (patch.rating !== undefined) {
    const rating = Number(patch.rating);
    if (Number.isFinite(rating)) {
      updateBody.rating = Math.max(1, Math.min(5, Math.round(rating * 10) / 10));
    }
  }
  if (patch.is_new !== undefined) updateBody.is_new = Boolean(patch.is_new);
  if (patch.is_featured !== undefined) updateBody.is_featured = Boolean(patch.is_featured);
  if (patch.published !== undefined) updateBody.published = Boolean(patch.published);
  if (patch.musicxml_url !== undefined) updateBody.musicxml_url = patch.musicxml_url;

  if (patch.musicxml_content !== undefined) {
    if (patch.musicxml_content && hasUnsafeXmlContent(patch.musicxml_content)) {
      throw new Error("MusicXML contains disallowed or unsafe elements.");
    }
    updateBody.musicxml_content = patch.musicxml_content;
    if (patch.musicxml_content) {
      const slugForStorage = slugifyText(patch.slug || patch.title || idOrSlug);
      const url = await uploadMusicXmlToStorage(slugForStorage, patch.musicxml_content);
      if (url && patch.musicxml_url === undefined) {
        updateBody.musicxml_url = url;
      }
    }
  }

  const { data, error } = await admin
    .from("library_songs")
    .update(updateBody)
    .eq(column, idOrSlug)
    .select("*")
    .maybeSingle();

  if (error || !data) {
    throw new Error(error?.message || `Song "${idOrSlug}" not found or update failed`);
  }

  return normalizeSongRecord(data as Record<string, unknown>);
}

export async function deleteLibrarySong(
  idOrSlug: string
): Promise<{ deleted: boolean; id: string }> {
  const admin = getLibraryAdminClient();
  if (!admin) {
    throw new Error("Library Database client is not configured.");
  }

  const column = UUID_REGEX.test(idOrSlug) ? "id" : "slug";
  const { data, error } = await admin
    .from("library_songs")
    .delete()
    .eq(column, idOrSlug)
    .select("id");

  if (error) {
    throw new Error(error.message);
  }

  return {
    deleted: Array.isArray(data) && data.length > 0,
    id: idOrSlug,
  };
}

export async function createLibraryCollection(
  input: UpsertLibraryCollectionInput
): Promise<LibraryCollection> {
  const admin = getLibraryAdminClient();
  if (!admin) {
    throw new Error("Library Database client is not configured.");
  }

  const title = input.title.trim();
  const slug = input.slug?.trim() ? slugifyText(input.slug) : slugifyText(title);
  const row: Record<string, unknown> = {
    slug,
    title,
    subtitle: input.subtitle ?? "",
    description: input.description ?? "",
    category: input.category || "classical",
    access_tier: normalizeAccessTier(input.access_tier),
    level_min: Math.max(1, Number(input.level_min ?? 1) || 1),
    level_max: Math.min(18, Number(input.level_max ?? 18) || 18),
    cover_image: input.cover_image || deterministicCover(slug),
    is_featured: input.is_featured ?? false,
    sort_order: Number(input.sort_order ?? 10) || 10,
    updated_at: new Date().toISOString(),
  };

  if (input.id && UUID_REGEX.test(input.id)) {
    row.id = input.id;
  }

  const { data, error } = await admin
    .from("library_collections")
    .upsert(row, { onConflict: "slug" })
    .select("*")
    .single();

  if (error || !data) {
    throw new Error(error?.message || "Failed to save collection");
  }

  return normalizeCollectionRecord(data as Record<string, unknown>);
}

async function logSyncSource(entry: {
  name: string;
  source_type: LibrarySyncSource["source_type"];
  feed_url: string;
  songs_synced: number;
}) {
  const admin = getLibraryAdminClient();
  if (!admin) return;
  try {
    const { data: existing } = await admin
      .from("library_sync_sources")
      .select("id")
      .eq("feed_url", entry.feed_url)
      .maybeSingle();

    if (existing?.id) {
      await admin
        .from("library_sync_sources")
        .update({
          name: entry.name,
          source_type: entry.source_type,
          last_synced_at: new Date().toISOString(),
          songs_synced: entry.songs_synced,
          is_active: true,
        })
        .eq("id", existing.id);
    } else {
      await admin.from("library_sync_sources").insert({
        name: entry.name,
        source_type: entry.source_type,
        feed_url: entry.feed_url,
        is_active: true,
        last_synced_at: new Date().toISOString(),
        songs_synced: entry.songs_synced,
      });
    }
  } catch (err) {
    console.warn("[libraryDb] Unable to log sync source:", err);
  }
}

export async function syncPublicDomainSeedToDb(): Promise<{
  ok: boolean;
  collectionsSynced: number;
  songsSynced: number;
  dbMode: LibraryDbMode;
  seedFile: string;
}> {
  const admin = getLibraryAdminClient();
  if (!admin) {
    throw new Error("Library Database client is not configured.");
  }

  const seed = await loadSeedCatalogFromDisk();
  const collectionRows = seed.collections.map((c, idx) => ({
    slug: c.slug,
    title: c.title,
    subtitle: c.subtitle || "",
    description: c.description || "",
    category: c.category || "classical",
    access_tier: normalizeAccessTier(c.access_tier),
    level_min: c.level_min || 1,
    level_max: c.level_max || 18,
    cover_image: c.cover_image || deterministicCover(c.slug),
    is_featured: Boolean(c.is_featured),
    sort_order: c.sort_order ?? idx + 1,
    updated_at: new Date().toISOString(),
  }));

  if (collectionRows.length > 0) {
    const { error: colErr } = await admin
      .from("library_collections")
      .upsert(collectionRows, { onConflict: "slug" });
    if (colErr) throw new Error(`Collections sync failed: ${colErr.message}`);
  }

  const songRows = seed.songs.map((s) =>
    buildDbSongRow(
      {
        slug: s.slug,
        title: s.title,
        subtitle: s.subtitle,
        composer: s.composer,
        arranger: s.arranger,
        genre: s.genre,
        difficulty_level: s.difficulty_level,
        difficulty_tier: s.difficulty_tier,
        access_tier: s.access_tier,
        license_type: s.license_type,
        public_domain_source: s.public_domain_source,
        musicxml_url: s.musicxml_url,
        musicxml_content: s.musicxml_content ?? null,
        tempo_bpm: s.tempo_bpm,
        time_signature: s.time_signature,
        key_signature: s.key_signature,
        measures_count: s.measures_count,
        duration_sec: s.duration_sec,
        video_url: s.video_url,
        backing_style: s.backing_style,
        cover_image: s.cover_image,
        collection_slugs: s.collection_slugs,
        tags: s.tags,
        external_source_id: s.external_source_id,
        rating: s.rating,
        is_new: s.is_new,
        is_featured: s.is_featured,
        published: s.published,
      },
      s.musicxml_url
    )
  );

  // Batch upsert in chunks of 50
  for (let i = 0; i < songRows.length; i += 50) {
    const chunk = songRows.slice(i, i + 50);
    const { error: songErr } = await admin
      .from("library_songs")
      .upsert(chunk, { onConflict: "slug" });
    if (songErr) throw new Error(`Songs sync failed: ${songErr.message}`);
  }

  await logSyncSource({
    name: `Keynata Built-in Seed (${seed.seedFile})`,
    source_type: "builtin_seed",
    feed_url: `/${seed.seedFile}`,
    songs_synced: songRows.length,
  });

  return {
    ok: true,
    collectionsSynced: collectionRows.length,
    songsSynced: songRows.length,
    dbMode: getLibraryDbMode(),
    seedFile: seed.seedFile,
  };
}

export async function syncExternalFeedUrlToDb(
  feedUrl: string,
  sourceName = "External Public Domain Feed"
): Promise<{
  ok: boolean;
  sourceName: string;
  feedUrl: string;
  songsSynced: number;
  collectionsSynced: number;
  errors: string[];
}> {
  const admin = getLibraryAdminClient();
  if (!admin) {
    throw new Error("Library Database client is not configured.");
  }

  const parsedUrl = await assertSafeExternalUrl(feedUrl);

  const controller = new AbortController();
  const timeout = setTimeout(() => controller.abort(), 15000);
  let json: unknown;
  try {
    const res = await fetch(parsedUrl.toString(), {
      signal: controller.signal,
      redirect: "error",
      headers: { Accept: "application/json" },
    });
    if (!res.ok) {
      throw new Error(`Feed responded with HTTP ${res.status}`);
    }
    json = await res.json();
  } finally {
    clearTimeout(timeout);
  }

  let rawSongs: Record<string, unknown>[] = [];
  let rawCollections: Record<string, unknown>[] = [];

  if (Array.isArray(json)) {
    rawSongs = json as Record<string, unknown>[];
  } else if (typeof json === "object" && json !== null) {
    const obj = json as Record<string, unknown>;
    if (Array.isArray(obj.songs)) rawSongs = obj.songs as Record<string, unknown>[];
    else if (Array.isArray(obj.items)) rawSongs = obj.items as Record<string, unknown>[];
    else if (Array.isArray(obj.data)) rawSongs = obj.data as Record<string, unknown>[];

    if (Array.isArray(obj.collections)) {
      rawCollections = obj.collections as Record<string, unknown>[];
    }
  }

  const errors: string[] = [];
  let collectionsSynced = 0;

  if (rawCollections.length > 0) {
    const colRows = rawCollections.map((c, idx) => {
      const norm = normalizeCollectionRecord(c, idx);
      return {
        slug: norm.slug,
        title: norm.title,
        subtitle: norm.subtitle,
        description: norm.description || "",
        category: norm.category,
        access_tier: norm.access_tier,
        level_min: norm.level_min,
        level_max: norm.level_max,
        cover_image: norm.cover_image,
        is_featured: norm.is_featured,
        sort_order: norm.sort_order,
        updated_at: new Date().toISOString(),
      };
    });
    const { error } = await admin
      .from("library_collections")
      .upsert(colRows, { onConflict: "slug" });
    if (error) errors.push(`Collections: ${error.message}`);
    else collectionsSynced = colRows.length;
  }

  const songRows: Record<string, unknown>[] = [];
  for (let i = 0; i < rawSongs.length; i++) {
    try {
      const raw = rawSongs[i];
      if (!raw || typeof raw !== "object") continue;
      const norm = normalizeSongRecord(raw, i);
      songRows.push(
        buildDbSongRow(
          {
            ...norm,
            external_source_id:
              norm.external_source_id || String(raw.id || `${sourceName}:${norm.slug}`),
          },
          norm.musicxml_url
        )
      );
    } catch (e) {
      errors.push(`Row ${i}: ${e instanceof Error ? e.message : "invalid entry"}`);
    }
  }

  let songsSynced = 0;
  for (let i = 0; i < songRows.length; i += 50) {
    const chunk = songRows.slice(i, i + 50);
    const { error } = await admin
      .from("library_songs")
      .upsert(chunk, { onConflict: "slug" });
    if (error) {
      errors.push(`Songs batch ${i}: ${error.message}`);
    } else {
      songsSynced += chunk.length;
    }
  }

  await logSyncSource({
    name: sourceName,
    source_type: "public_domain_feed",
    feed_url: parsedUrl.toString(),
    songs_synced: songsSynced,
  });

  return {
    ok: errors.length === 0,
    sourceName,
    feedUrl: parsedUrl.toString(),
    songsSynced,
    collectionsSynced,
    errors,
  };
}

function isZipBuffer(buf: Buffer): boolean {
  return buf.length >= 4 && buf[0] === 0x50 && buf[1] === 0x4b;
}

async function extractXmlFromBuffer(buf: Buffer, hintPath = ""): Promise<string> {
  if (isZipBuffer(buf) || hintPath.toLowerCase().endsWith(".mxl")) {
    try {
      const zip = new AdmZip(buf);
      const entries = zip.getEntries();

      const containerEntry = entries.find(
        (e) => e.entryName.toLowerCase() === "meta-inf/container.xml"
      );
      if (containerEntry) {
        const containerXml = zip.readAsText(containerEntry);
        const match = containerXml.match(/full-path="([^"]+)"/i);
        if (match?.[1]) {
          const target = entries.find((e) => e.entryName === match[1]);
          if (target) {
            const text = zip.readAsText(target);
            if (text.includes("score-partwise") || text.includes("score-timewise")) {
              return text;
            }
          }
        }
      }

      for (const entry of entries) {
        const lower = entry.entryName.toLowerCase();
        if (
          lower.startsWith("meta-inf/") ||
          lower.startsWith("__macosx/") ||
          entry.isDirectory
        ) {
          continue;
        }
        if (lower.endsWith(".musicxml") || lower.endsWith(".xml")) {
          const text = zip.readAsText(entry);
          if (text.includes("score-partwise") || text.includes("score-timewise")) {
            return text;
          }
        }
      }
    } catch {
      // Fallback to JSZip extractor
    }

    const arrayBuf = buf.buffer.slice(
      buf.byteOffset,
      buf.byteOffset + buf.byteLength
    ) as ArrayBuffer;
    return extractMusicXmlFromMxlBuffer(arrayBuf);
  }

  return buf.toString("utf8");
}

export async function resolveSongMusicXml(
  idOrSlug: string,
  options: { includeUnpublished?: boolean } = {}
): Promise<{ xml: string; song: LibrarySong } | null> {
  const song = await getLibrarySongById(idOrSlug, options);
  if (!song) return null;

  if (
    song.musicxml_content &&
    (song.musicxml_content.includes("<score-partwise") ||
      song.musicxml_content.includes("<score-timewise"))
  ) {
    const xml = song.musicxml_content.replace(/^\uFEFF/, "");
    if (hasUnsafeXmlContent(xml)) {
      throw new Error("MusicXML contains disallowed or unsafe elements.");
    }
    return { xml, song };
  }

  const url = (song.musicxml_url || "").trim();
  if (!url) return null;

  // Guard against recursive API URLs
  if (url.startsWith("/api/library-catalog/")) {
    return null;
  }

  if (url.startsWith("http://") || url.startsWith("https://")) {
    const safeUrl = await assertSafeExternalUrl(url);
    const controller = new AbortController();
    const timeout = setTimeout(() => controller.abort(), 15000);
    let arrBuf: ArrayBuffer;
    try {
      const res = await fetch(safeUrl.toString(), {
        signal: controller.signal,
        redirect: "error",
      });
      if (!res.ok) {
        throw new Error(`Remote MusicXML fetch failed (${res.status})`);
      }
      arrBuf = await res.arrayBuffer();
    } finally {
      clearTimeout(timeout);
    }
    const xml = (await extractXmlFromBuffer(Buffer.from(arrBuf), safeUrl.toString())).replace(/^\uFEFF/, "");
    if (
      (!xml.includes("<score-partwise") && !xml.includes("<score-timewise")) ||
      hasUnsafeXmlContent(xml)
    ) {
      throw new Error("Remote score is not a safe MusicXML document.");
    }
    return { xml, song };
  }

  const publicRoot = path.resolve(process.cwd(), "public");
  const normalizedRel = url.replace(/^\/+/, "");
  const resolvedPath = path.resolve(publicRoot, normalizedRel);

  if (!resolvedPath.startsWith(publicRoot + path.sep)) {
    throw new Error("Invalid local MusicXML path");
  }

  try {
    const fileBuf = await fs.readFile(resolvedPath);
    const xml = (await extractXmlFromBuffer(fileBuf, resolvedPath)).replace(/^\uFEFF/, "");
    if (hasUnsafeXmlContent(xml)) {
      throw new Error("MusicXML contains disallowed or unsafe elements.");
    }
    return { xml, song };
  } catch (diskErr) {
    const origin =
      process.env.NEXT_PUBLIC_BASE_URL ||
      (process.env.VERCEL_URL ? `https://${process.env.VERCEL_URL}` : "");
    if (!origin) throw diskErr;
    const safeOriginUrl = await assertSafeExternalUrl(
      `${origin.replace(/\/+$/, "")}/${normalizedRel}`
    );
    const remoteRes = await fetch(safeOriginUrl.toString(), { redirect: "error" });
    if (!remoteRes.ok) throw diskErr;
    const arrBuf = await remoteRes.arrayBuffer();
    const xml = (await extractXmlFromBuffer(Buffer.from(arrBuf), normalizedRel)).replace(/^\uFEFF/, "");
    if (hasUnsafeXmlContent(xml)) {
      throw new Error("MusicXML contains disallowed or unsafe elements.");
    }
    return { xml, song };
  }
}
