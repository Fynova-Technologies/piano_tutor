"use client";

import React, { useCallback, useEffect, useMemo, useRef, useState } from "react";
import Link from "next/link";
import {
  ArrowLeft,
  CheckCircle2,
  Code2,
  Copy,
  Crown,
  Database,
  ExternalLink,
  Eye,
  EyeOff,
  FileUp,
  Globe,
  Headphones,
  KeyRound,
  Music,
  Pencil,
  Play,
  Plus,
  RefreshCw,
  Search,
  ShieldCheck,
  Sparkles,
  Trash2,
  Upload,
} from "lucide-react";
import type {
  AccessTier,
  BackingStyle,
  LibraryCollection,
  LibrarySong,
  LibrarySyncSource,
  LicenseType,
} from "@/types/keynata";
import type { LibraryDbMode } from "@/lib/libraryDb/client";
import { extractMusicXmlFromMxlBuffer } from "@/lib/musicxml/buildMxl";

const FIFTHS_TO_KEY: Record<number, string> = {
  [-7]: "Cb Major",
  [-6]: "Gb Major",
  [-5]: "Db Major",
  [-4]: "Ab Major",
  [-3]: "Eb Major",
  [-2]: "Bb Major",
  [-1]: "F Major",
  [0]: "C Major",
  [1]: "G Major",
  [2]: "D Major",
  [3]: "A Major",
  [4]: "E Major",
  [5]: "B Major",
  [6]: "F# Major",
  [7]: "C# Major",
};

const MAX_XML_BYTES = 5 * 1024 * 1024;
const MAX_SCORE_PARTS = 2;

function recomputeCounts(list: LibrarySong[]) {
  let free = 0;
  let paid = 0;
  let publicDomain = 0;
  let unpublished = 0;
  for (const s of list) {
    if (!s.published) unpublished++;
    if (s.access_tier === "free") free++;
    else paid++;
    if (s.license_type === "public_domain") publicDomain++;
  }
  return { free, paid, publicDomain, unpublished };
}

function parseMusicXmlMetadata(xml: string, fallbackTitle: string) {
  const xmlBytes = new TextEncoder().encode(xml).byteLength;
  if (xmlBytes > MAX_XML_BYTES) {
    const mb = (xmlBytes / (1024 * 1024)).toFixed(2);
    throw new Error(
      `Score XML is ${mb} MB uncompressed (max 5 MB). Please upload a solo piano arrangement rather than an orchestral full score.`
    );
  }

  const doc = new DOMParser().parseFromString(xml, "application/xml");
  if (doc.querySelector("parsererror")) {
    throw new Error("Invalid XML structure.");
  }
  const root = doc.documentElement.nodeName;
  if (root !== "score-partwise" && root !== "score-timewise") {
    throw new Error("File is not a MusicXML score-partwise/score-timewise document.");
  }

  const partListCount = doc.querySelectorAll("part-list > score-part").length;
  const partCount =
    root === "score-timewise"
      ? Math.max(
          partListCount,
          new Set(
            Array.from(doc.querySelectorAll("score-timewise > measure > part"))
              .map((el) => el.getAttribute("id"))
              .filter(Boolean)
          ).size
        )
      : Math.max(partListCount, doc.querySelectorAll("score-partwise > part").length);

  if (partCount > MAX_SCORE_PARTS) {
    throw new Error(
      `Score contains ${partCount} parts/instruments. Only solo piano scores (up to ${MAX_SCORE_PARTS} parts) are supported.`
    );
  }

  const title =
    doc.querySelector("work > work-title")?.textContent?.trim() ||
    doc.querySelector("movement-title")?.textContent?.trim() ||
    fallbackTitle;
  const composer =
    doc.querySelector('identification > creator[type="composer"]')?.textContent?.trim() ||
    "Traditional";
  const measures =
    root === "score-timewise"
      ? doc.querySelectorAll("score-timewise > measure").length || 16
      : doc.querySelector("part")?.querySelectorAll("measure").length || 16;
  const beats = doc.querySelector("time > beats")?.textContent?.trim();
  const beatType = doc.querySelector("time > beat-type")?.textContent?.trim();
  const timeSignature = beats && beatType ? `${beats}/${beatType}` : "4/4";
  const tempoAttr = doc.querySelector("sound[tempo]")?.getAttribute("tempo");
  const tempoBpm = tempoAttr ? Math.max(30, Math.min(240, Math.round(Number(tempoAttr)))) : 100;
  const fifthsRaw = doc.querySelector("key > fifths")?.textContent?.trim();
  const fifthsNum = fifthsRaw !== undefined ? Number(fifthsRaw) : 0;
  const keySignature = FIFTHS_TO_KEY[fifthsNum] || "C Major";

  return { title, composer, measures, timeSignature, tempoBpm, keySignature };
}

export default function LibraryManagePage() {
  const [songs, setSongs] = useState<LibrarySong[]>([]);
  const [collections, setCollections] = useState<LibraryCollection[]>([]);
  const [syncSources, setSyncSources] = useState<LibrarySyncSource[]>([]);
  const [dbMode, setDbMode] = useState<LibraryDbMode>("dedicated_supabase_tables");
  const [catalogSource, setCatalogSource] = useState<"database" | "seed_fallback">("seed_fallback");
  const [counts, setCounts] = useState({ free: 0, paid: 0, publicDomain: 0, unpublished: 0 });
  const [loading, setLoading] = useState(true);

  const [adminKey, setAdminKey] = useState("");
  const adminKeyRef = useRef("");
  const [tableQuery, setTableQuery] = useState("");
  const [tableTierFilter, setTableTierFilter] = useState<"all" | "free" | "paid" | "draft">("all");
  const [busyId, setBusyId] = useState<string | null>(null);
  const [syncingSeed, setSyncingSeed] = useState(false);
  const [syncingFeed, setSyncingFeed] = useState(false);
  const [submittingSong, setSubmittingSong] = useState(false);
  const [copiedSnippet, setCopiedSnippet] = useState(false);
  const [statusBanner, setStatusBanner] = useState<{
    type: "success" | "error";
    message: string;
  } | null>(null);

  // External feed form
  const [feedUrl, setFeedUrl] = useState("");
  const [feedName, setFeedName] = useState("External Public Domain Feed");

  // Add / Edit Song & Backing Sound form
  const [editingSongId, setEditingSongId] = useState<string | null>(null);
  const [editingTags, setEditingTags] = useState<string[] | null>(null);
  const [title, setTitle] = useState("");
  const [subtitle, setSubtitle] = useState("");
  const [composer, setComposer] = useState("");
  const [genre, setGenre] = useState("classical");
  const [difficultyLevel, setDifficultyLevel] = useState(4);
  const [accessTier, setAccessTier] = useState<AccessTier>("free");
  const [licenseType, setLicenseType] = useState<LicenseType>("public_domain");
  const [publicDomainSource, setPublicDomainSource] = useState("Public Domain — IMSLP / MuseScore");
  const [tempoBpm, setTempoBpm] = useState(100);
  const [timeSignature, setTimeSignature] = useState("4/4");
  const [keySignature, setKeySignature] = useState("C Major");
  const [measuresCount, setMeasuresCount] = useState(16);
  const [musicxmlUrl, setMusicxmlUrl] = useState("");
  const [musicxmlContent, setMusicxmlContent] = useState("");
  const [uploadedFileName, setUploadedFileName] = useState("");
  const [audioUrl, setAudioUrl] = useState("");
  const [uploadingAudio, setUploadingAudio] = useState(false);
  const [backingStyle, setBackingStyle] = useState<BackingStyle>("classical");
  const [coverImage, setCoverImage] = useState("");
  const [videoUrl, setVideoUrl] = useState("");
  const [selectedCollections, setSelectedCollections] = useState<string[]>(["classical-masters"]);
  const [published, setPublished] = useState(true);
  const [siteOrigin, setSiteOrigin] = useState("https://keynata.vercel.app");

  const buildHeaders = useCallback((includeJson = true): Record<string, string> => {
    const headers: Record<string, string> = {};
    if (includeJson) headers["Content-Type"] = "application/json";
    const key = adminKeyRef.current.trim();
    if (key) headers["x-library-admin-key"] = key;
    return headers;
  }, []);

  const loadCatalog = useCallback(async () => {
    setLoading(true);
    try {
      const key = adminKeyRef.current.trim();
      const res = await fetch("/api/library-catalog?includeUnpublished=true", {
        cache: "no-store",
        headers: key ? { "x-library-admin-key": key } : undefined,
      });
      const data = await res.json();
      if (!res.ok) throw new Error(data.error || "Failed to fetch catalog");
      setSongs(Array.isArray(data.songs) ? data.songs : []);
      setCollections(Array.isArray(data.collections) ? data.collections : []);
      setSyncSources(Array.isArray(data.syncSources) ? data.syncSources : []);
      if (data.dbMode) setDbMode(data.dbMode);
      if (data.source) setCatalogSource(data.source);
      if (data.counts) {
        setCounts({
          free: Number(data.counts.free || 0),
          paid: Number(data.counts.paid || 0),
          publicDomain: Number(data.counts.publicDomain || 0),
          unpublished: Number(data.counts.unpublished || 0),
        });
      }
    } catch (err) {
      setStatusBanner({
        type: "error",
        message: err instanceof Error ? err.message : "Failed to load catalog",
      });
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    setSiteOrigin(window.location.origin);
    try {
      const saved = sessionStorage.getItem("keynata_library_admin_key") || "";
      if (saved) {
        adminKeyRef.current = saved;
        setAdminKey(saved);
      }
    } catch {
      // ignore
    }
    void loadCatalog();
  }, [loadCatalog]);

  const handleAdminKeyChange = (val: string) => {
    adminKeyRef.current = val;
    setAdminKey(val);
    try {
      sessionStorage.setItem("keynata_library_admin_key", val);
    } catch {
      // ignore
    }
  };

  const handleSyncBuiltinSeed = async () => {
    setSyncingSeed(true);
    setStatusBanner(null);
    try {
      const res = await fetch("/api/library-catalog/sync", {
        method: "POST",
        headers: buildHeaders(),
        body: JSON.stringify({ mode: "builtin_seed" }),
      });
      const data = await res.json();
      if (!res.ok) throw new Error(data.error || "Sync failed");
      setStatusBanner({
        type: "success",
        message: `Synced ${data.collectionsSynced} collections & ${data.songsSynced} songs from ${data.seedFile} into ${data.dbMode}.`,
      });
      await loadCatalog();
    } catch (err) {
      setStatusBanner({
        type: "error",
        message: err instanceof Error ? err.message : "Seed sync failed",
      });
    } finally {
      setSyncingSeed(false);
    }
  };

  const handleSyncExternalFeed = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!feedUrl.trim()) return;
    setSyncingFeed(true);
    setStatusBanner(null);
    try {
      const res = await fetch("/api/library-catalog/sync", {
        method: "POST",
        headers: buildHeaders(),
        body: JSON.stringify({
          mode: "external_feed",
          feedUrl: feedUrl.trim(),
          name: feedName.trim() || "External Public Domain Feed",
        }),
      });
      const data = await res.json();
      if (!res.ok) throw new Error(data.error || "External feed sync failed");
      setStatusBanner({
        type: "success",
        message: `Synced ${data.songsSynced} songs from "${data.sourceName}"${
          data.errors?.length ? ` (${data.errors.length} warnings)` : ""
        }.`,
      });
      setFeedUrl("");
      await loadCatalog();
    } catch (err) {
      setStatusBanner({
        type: "error",
        message: err instanceof Error ? err.message : "External feed sync failed",
      });
    } finally {
      setSyncingFeed(false);
    }
  };

  const handleScoreFileSelect = async (file: File) => {
    setStatusBanner(null);
    const ext = file.name.split(".").pop()?.toLowerCase() || "";
    if (!["mxl", "musicxml", "xml"].includes(ext)) {
      setStatusBanner({
        type: "error",
        message: "Please select a .musicxml, .xml, or .mxl file.",
      });
      return;
    }

    try {
      const buf = await file.arrayBuffer();
      const xml =
        ext === "mxl"
          ? await extractMusicXmlFromMxlBuffer(buf)
          : new TextDecoder().decode(buf);

      const meta = parseMusicXmlMetadata(xml, file.name.replace(/\.[^.]+$/, ""));
      setMusicxmlContent(xml);
      setMusicxmlUrl("");
      setUploadedFileName(file.name);
      if (!title.trim()) setTitle(meta.title);
      if (!composer.trim()) setComposer(meta.composer);
      setTempoBpm(meta.tempoBpm);
      setTimeSignature(meta.timeSignature);
      setKeySignature(meta.keySignature);
      setMeasuresCount(meta.measures);
      setStatusBanner({
        type: "success",
        message: `Parsed "${meta.title}" (${meta.measures} measures, ${meta.keySignature}, ${meta.timeSignature}, ${meta.tempoBpm} BPM).`,
      });
    } catch (err) {
      setStatusBanner({
        type: "error",
        message: err instanceof Error ? err.message : "Could not parse MusicXML file",
      });
    }
  };

  const resetSongForm = () => {
    setEditingSongId(null);
    setEditingTags(null);
    setTitle("");
    setSubtitle("");
    setComposer("");
    setGenre("classical");
    setDifficultyLevel(4);
    setAccessTier("free");
    setLicenseType("public_domain");
    setPublicDomainSource("Public Domain — IMSLP / MuseScore");
    setTempoBpm(100);
    setTimeSignature("4/4");
    setKeySignature("C Major");
    setMeasuresCount(16);
    setMusicxmlUrl("");
    setMusicxmlContent("");
    setUploadedFileName("");
    setAudioUrl("");
    setBackingStyle("classical");
    setCoverImage("");
    setVideoUrl("");
    setSelectedCollections(["classical-masters"]);
    setPublished(true);
  };

  const handleStartEditSong = (song: LibrarySong) => {
    setEditingSongId(song.id);
    setEditingTags(
      Array.isArray(song.tags)
        ? song.tags.filter((t) => !t.startsWith("audio_url:"))
        : []
    );
    setTitle(song.title);
    setSubtitle(song.subtitle || "");
    setComposer(song.composer || "Traditional");
    setGenre(song.genre || "classical");
    setDifficultyLevel(song.difficulty_level || 4);
    setAccessTier(song.access_tier);
    setLicenseType(song.license_type || "public_domain");
    setPublicDomainSource(song.public_domain_source || "");
    setTempoBpm(song.tempo_bpm || 100);
    setTimeSignature(song.time_signature || "4/4");
    setKeySignature(song.key_signature || "C Major");
    setMeasuresCount(song.measures_count || 16);
    setMusicxmlUrl(song.musicxml_url || "");
    setMusicxmlContent("");
    setUploadedFileName("");
    setAudioUrl(song.audio_url || "");
    setBackingStyle(song.backing_style || "classical");
    setCoverImage(song.cover_image || "");
    setVideoUrl(song.video_url || "");
    setSelectedCollections(song.collection_slugs?.length ? song.collection_slugs : ["classical-masters"]);
    setPublished(song.published);
    setStatusBanner({
      type: "success",
      message: `Editing "${song.title}" — update sheet music, backing sound, or tier and save below.`,
    });
    window.scrollTo({ top: 0, behavior: "smooth" });
  };

  const handleAudioFileSelect = async (file: File) => {
    setUploadingAudio(true);
    setStatusBanner(null);
    try {
      const fd = new FormData();
      fd.append("file", file);
      fd.append("slug", title.trim() || file.name.replace(/\.[^.]+$/, ""));
      const res = await fetch("/api/library-catalog/upload-audio", {
        method: "POST",
        headers: buildHeaders(false),
        body: fd,
      });
      const data = await res.json();
      if (!res.ok) throw new Error(data.error || "Audio upload failed");
      setAudioUrl(data.url);
      setStatusBanner({
        type: "success",
        message: `Uploaded backing sound "${file.name}" to Library Storage.`,
      });
    } catch (err) {
      setStatusBanner({
        type: "error",
        message: err instanceof Error ? err.message : "Could not upload audio file",
      });
    } finally {
      setUploadingAudio(false);
    }
  };

  const handleAddSong = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!title.trim()) {
      setStatusBanner({ type: "error", message: "Song title is required." });
      return;
    }
    if (!editingSongId && !musicxmlContent.trim() && !musicxmlUrl.trim()) {
      setStatusBanner({
        type: "error",
        message: "Upload a MusicXML/MXL file or provide a MusicXML URL.",
      });
      return;
    }

    setSubmittingSong(true);
    setStatusBanner(null);
    try {
      const endpoint = editingSongId
        ? `/api/library-catalog/${encodeURIComponent(editingSongId)}`
        : "/api/library-catalog";
      const method = editingSongId ? "PATCH" : "POST";
      const res = await fetch(endpoint, {
        method,
        headers: buildHeaders(),
        body: JSON.stringify({
          title: title.trim(),
          subtitle: editingSongId ? subtitle.trim() : subtitle.trim() || undefined,
          composer: composer.trim() || "Traditional",
          genre,
          difficulty_level: Number(difficultyLevel),
          access_tier: accessTier,
          license_type: licenseType,
          public_domain_source: publicDomainSource.trim(),
          ...(musicxmlContent.trim()
            ? { musicxml_content: musicxmlContent.trim() }
            : editingSongId
              ? { musicxml_url: musicxmlUrl.trim() }
              : musicxmlUrl.trim()
                ? { musicxml_url: musicxmlUrl.trim() }
                : {}),
          tempo_bpm: Number(tempoBpm),
          time_signature: timeSignature.trim(),
          key_signature: keySignature.trim(),
          measures_count: Number(measuresCount),
          audio_url: audioUrl.trim() || null,
          backing_style: backingStyle,
          cover_image: editingSongId ? coverImage.trim() : coverImage.trim() || undefined,
          video_url: videoUrl.trim() || null,
          collection_slugs: selectedCollections,
          tags: editingSongId ? (editingTags ?? []) : [genre, licenseType],
          published,
        }),
      });
      const data = await res.json();
      if (!res.ok) throw new Error(data.error || "Failed to save song");

      setStatusBanner({
        type: "success",
        message: `${editingSongId ? "Updated" : "Saved"} "${data.song.title}" (${data.song.access_tier.toUpperCase()}${
          data.song.audio_url ? " · Custom Backing Sound" : ""
        }) in Library DB.`,
      });

      resetSongForm();
      await loadCatalog();
    } catch (err) {
      setStatusBanner({
        type: "error",
        message: err instanceof Error ? err.message : "Failed to save song",
      });
    } finally {
      setSubmittingSong(false);
    }
  };

  const handleToggleAccessTier = async (song: LibrarySong) => {
    const nextTier: AccessTier = song.access_tier === "free" ? "paid" : "free";
    setBusyId(song.id);
    try {
      const res = await fetch(`/api/library-catalog/${encodeURIComponent(song.id)}`, {
        method: "PATCH",
        headers: buildHeaders(),
        body: JSON.stringify({ access_tier: nextTier }),
      });
      const data = await res.json();
      if (!res.ok) throw new Error(data.error || "Update failed");
      setSongs((prev) => {
        const next = prev.map((s) => (s.id === song.id ? data.song : s));
        setCounts(recomputeCounts(next));
        return next;
      });
      setStatusBanner({
        type: "success",
        message: `"${song.title}" switched to ${nextTier.toUpperCase()}.`,
      });
    } catch (err) {
      setStatusBanner({
        type: "error",
        message: err instanceof Error ? err.message : "Could not toggle Free/Paid tier",
      });
    } finally {
      setBusyId(null);
    }
  };

  const handleTogglePublished = async (song: LibrarySong) => {
    const nextPublished = !song.published;
    setBusyId(song.id);
    try {
      const res = await fetch(`/api/library-catalog/${encodeURIComponent(song.id)}`, {
        method: "PATCH",
        headers: buildHeaders(),
        body: JSON.stringify({ published: nextPublished }),
      });
      const data = await res.json();
      if (!res.ok) throw new Error(data.error || "Publish toggle failed");
      setSongs((prev) => {
        const next = prev.map((s) => (s.id === song.id ? data.song : s));
        setCounts(recomputeCounts(next));
        return next;
      });
      setStatusBanner({
        type: "success",
        message: `"${song.title}" is now ${nextPublished ? "Published" : "Draft"}.`,
      });
    } catch (err) {
      setStatusBanner({
        type: "error",
        message: err instanceof Error ? err.message : "Could not toggle published state",
      });
    } finally {
      setBusyId(null);
    }
  };

  const handleDeleteSong = async (song: LibrarySong) => {
    if (!window.confirm(`Delete "${song.title}" from the Music Library DB?`)) return;
    setBusyId(song.id);
    try {
      const res = await fetch(`/api/library-catalog/${encodeURIComponent(song.id)}`, {
        method: "DELETE",
        headers: buildHeaders(false),
      });
      const data = await res.json();
      if (!res.ok) throw new Error(data.error || "Delete failed");
      setSongs((prev) => {
        const next = prev.filter((s) => s.id !== song.id);
        setCounts(recomputeCounts(next));
        return next;
      });
      setStatusBanner({
        type: "success",
        message: `Deleted "${song.title}".`,
      });
    } catch (err) {
      setStatusBanner({
        type: "error",
        message: err instanceof Error ? err.message : "Delete failed",
      });
    } finally {
      setBusyId(null);
    }
  };

  const filteredTableSongs = useMemo(() => {
    const q = tableQuery.trim().toLowerCase();
    return songs.filter((s) => {
      if (tableTierFilter === "free" && s.access_tier !== "free") return false;
      if (tableTierFilter === "paid" && s.access_tier !== "paid") return false;
      if (tableTierFilter === "draft" && s.published) return false;
      if (q) {
        const hay = `${s.title} ${s.composer} ${s.genre} ${s.key_signature} ${s.slug}`.toLowerCase();
        if (!hay.includes(q)) return false;
      }
      return true;
    });
  }, [songs, tableQuery, tableTierFilter]);

  const apiSnippet = `curl -X POST "${siteOrigin}/api/library-catalog" \\
  -H "Content-Type: application/json" \\
  -H "x-library-admin-key: ${adminKey || "keynata-library-admin-dev"}" \\
  -d '{
    "title": "Prelude in C Major (BWV 846)",
    "composer": "J.S. Bach",
    "genre": "baroque",
    "difficulty_level": 6,
    "access_tier": "free",
    "license_type": "public_domain",
    "public_domain_source": "Public Domain — Well-Tempered Clavier Book I",
    "musicxml_url": "https://example.com/bwv846.musicxml",
    "audio_url": "https://example.com/bwv846-backing.mp3",
    "backing_style": "classical",
    "tempo_bpm": 76,
    "time_signature": "4/4",
    "key_signature": "C Major",
    "collection_slugs": ["classical-masters"],
    "published": true
  }'`;

  return (
    <div className="min-h-screen bg-[#0A0A0B] text-[#F8F6F1] pb-20">
      {/* Header */}
      <header className="border-b border-[#D4AF37]/20 bg-[#111113]">
        <div className="max-w-[1320px] mx-auto px-4 sm:px-6 py-6 sm:py-8 space-y-5">
          <div className="flex flex-col lg:flex-row lg:items-center justify-between gap-4">
            <div className="space-y-2">
              <div className="flex flex-wrap items-center gap-2.5">
                <Link
                  href="/library"
                  className="inline-flex items-center gap-1.5 text-xs font-medium text-[#D4AF37] hover:underline no-underline"
                >
                  <ArrowLeft className="w-3.5 h-3.5" />
                  Back to Music Library
                </Link>

                <span
                  className={`inline-flex items-center gap-1.5 rounded-full px-3 py-1 text-[11px] font-semibold border ${
                    dbMode === "external_library_db"
                      ? "bg-emerald-500/15 border-emerald-400/40 text-emerald-300"
                      : "bg-[#D4AF37]/15 border-[#D4AF37]/40 text-[#D4AF37]"
                  }`}
                >
                  <Database className="w-3.5 h-3.5" />
                  {dbMode === "external_library_db"
                    ? "External Library DB Connected"
                    : "Dedicated Supabase Catalog Tables"}
                </span>

                <span className="inline-flex items-center gap-1 rounded-full bg-white/5 border border-white/10 px-2.5 py-1 text-[11px] text-white/75">
                  Source:{" "}
                  <strong className="text-[#F8F6F1] ml-1">
                    {catalogSource === "database" ? "Live DB Rows" : "Seed JSON Fallback"}
                  </strong>
                </span>
              </div>

              <h1 className="font-playfair text-2xl sm:text-4xl font-bold text-[#F8F6F1]">
                Keynata Studio Admin — Library &amp; Sound Portal
              </h1>
              <p className="text-sm text-white/65 max-w-2xl">
                Standalone Music Library &amp; Audio management platform. Upload sheet music + custom backing sound tracks (.mp3/.wav), control Free vs Paid access, or push songs from any third-party CMS via REST API.
              </p>
            </div>

            {/* Optional x-library-admin-key input */}
            <div className="flex flex-col sm:flex-row items-stretch sm:items-center gap-2.5">
              <form
                onSubmit={(e) => {
                  e.preventDefault();
                  void loadCatalog();
                }}
                className="flex items-center gap-2 rounded-xl bg-[#0A0A0B] border border-white/15 px-3 py-1.5"
              >
                <KeyRound className="w-4 h-4 text-[#D4AF37] shrink-0" />
                <input
                  type="password"
                  value={adminKey}
                  onChange={(e) => handleAdminKeyChange(e.target.value)}
                  placeholder="Optional x-library-admin-key"
                  className="bg-transparent text-xs text-[#F8F6F1] placeholder-white/40 focus:outline-none w-44"
                />
                <button
                  type="submit"
                  className="rounded-lg bg-white/10 hover:bg-white/20 px-2.5 py-1 text-[11px] font-semibold text-[#D4AF37] transition-colors shrink-0"
                >
                  Apply
                </button>
              </form>
              <button
                type="button"
                onClick={handleSyncBuiltinSeed}
                disabled={syncingSeed}
                className="inline-flex items-center justify-center gap-2 rounded-xl bg-gradient-to-r from-[#D4AF37] to-[#F0CE68] text-[#0A0A0B] px-4 py-2.5 text-xs sm:text-sm font-bold hover:opacity-95 disabled:opacity-60 transition-opacity"
              >
                <RefreshCw className={`w-4 h-4 ${syncingSeed ? "animate-spin" : ""}`} />
                {syncingSeed ? "Syncing Seed…" : "Sync Public Domain Catalog to DB"}
              </button>
            </div>
          </div>

          {/* KPI Bar */}
          <div className="grid grid-cols-2 sm:grid-cols-5 gap-3">
            <StatCard label="Total Catalog Songs" value={songs.length} />
            <StatCard label="Free Access" value={counts.free} accent="emerald" />
            <StatCard label="Paid / Pro" value={counts.paid} accent="gold" />
            <StatCard label="Public Domain Verified" value={counts.publicDomain} />
            <StatCard label="Collections / Books" value={collections.length} />
          </div>
        </div>
      </header>

      <div className="max-w-[1320px] mx-auto px-4 sm:px-6 pt-8 space-y-8">
        {statusBanner && (
          <div
            className={`rounded-2xl border px-4 py-3 text-sm flex items-center justify-between gap-3 ${
              statusBanner.type === "success"
                ? "bg-emerald-500/10 border-emerald-400/35 text-emerald-200"
                : "bg-rose-500/10 border-rose-400/35 text-rose-200"
            }`}
          >
            <div className="flex items-center gap-2">
              <CheckCircle2 className="w-4 h-4 shrink-0" />
              <span>{statusBanner.message}</span>
            </div>
            <button
              type="button"
              onClick={() => setStatusBanner(null)}
              className="text-xs font-semibold underline opacity-90 hover:opacity-100 whitespace-nowrap shrink-0"
              style={{ backgroundColor: "transparent", border: "none", color: "inherit" }}
            >
              Dismiss
            </button>
          </div>
        )}

        {/* Top Grid: Add Song + External Feed Sync & API Docs */}
        <div className="grid grid-cols-1 lg:grid-cols-12 gap-6">
          {/* Add Public Domain MusicXML Song */}
          <section className="lg:col-span-7 rounded-3xl bg-[#151517] border border-white/10 p-6 space-y-5">
            <div className="flex items-center justify-between gap-3">
              <div>
                <h2 className="font-playfair text-xl font-bold text-[#F8F6F1]">
                  {editingSongId
                    ? `Edit Song & Backing Sound`
                    : "Add Song & Backing Sound to Library DB"}
                </h2>
                <p className="text-xs text-white/60 mt-0.5">
                  Upload sheet music (.musicxml / .mxl) and optional custom backing sound (.mp3 / .wav) to publish straight into Keynata.
                </p>
              </div>
              {editingSongId ? (
                <button
                  type="button"
                  onClick={() => {
                    resetSongForm();
                    setStatusBanner(null);
                  }}
                  className="rounded-full bg-white/10 border border-white/15 px-3.5 py-1.5 text-xs font-semibold text-white/90 hover:text-white whitespace-nowrap shrink-0"
                >
                  Cancel Edit
                </button>
              ) : (
                <Plus className="w-5 h-5 text-[#D4AF37]" />
              )}
            </div>

            {/* File Drop / Picker */}
            <label className="flex flex-col sm:flex-row items-center justify-between gap-3 rounded-2xl border border-dashed border-[#D4AF37]/45 bg-[#0A0A0B]/70 px-4 py-4 cursor-pointer hover:border-[#D4AF37] transition-colors">
              <div className="flex items-center gap-3">
                <div className="w-10 h-10 rounded-xl bg-[#D4AF37]/15 flex items-center justify-center text-[#D4AF37]">
                  <FileUp className="w-5 h-5" />
                </div>
                <div>
                  <p className="text-sm font-semibold text-[#F8F6F1]">
                    {uploadedFileName
                      ? `Loaded: ${uploadedFileName}`
                      : "Choose .musicxml, .xml, or .mxl score"}
                  </p>
                  <p className="text-xs text-white/55">
                    Auto-extracts Title, Composer, Key, Meter, BPM &amp; Measures client-side
                  </p>
                </div>
              </div>
              <span className="rounded-full bg-[#D4AF37] text-[#0A0A0B] px-3.5 py-1.5 text-xs font-bold shrink-0">
                Browse File
              </span>
              <input
                type="file"
                accept=".musicxml,.xml,.mxl"
                className="hidden"
                onChange={(e) => {
                  const file = e.target.files?.[0];
                  if (file) handleScoreFileSelect(file);
                }}
              />
            </label>

            <form onSubmit={handleAddSong} className="space-y-4">
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3.5">
                <Field label="Piece Title *">
                  <input
                    required
                    value={title}
                    onChange={(e) => setTitle(e.target.value)}
                    placeholder="e.g. Für Elise (WoO 59)"
                    className="w-full rounded-xl bg-[#0A0A0B] border border-white/15 px-3.5 py-2.5 text-sm text-[#F8F6F1] focus:outline-none focus:border-[#D4AF37]"
                  />
                </Field>
                <Field label="Composer">
                  <input
                    value={composer}
                    onChange={(e) => setComposer(e.target.value)}
                    placeholder="e.g. Ludwig van Beethoven"
                    className="w-full rounded-xl bg-[#0A0A0B] border border-white/15 px-3.5 py-2.5 text-sm text-[#F8F6F1] focus:outline-none focus:border-[#D4AF37]"
                  />
                </Field>
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-3 gap-3.5">
                <Field label="Access Tier">
                  <select
                    value={accessTier}
                    onChange={(e) => setAccessTier(e.target.value as AccessTier)}
                    className="w-full rounded-xl bg-[#0A0A0B] border border-white/15 px-3 py-2.5 text-sm text-[#F8F6F1] focus:outline-none focus:border-[#D4AF37]"
                  >
                    <option value="free">Free</option>
                    <option value="paid">Paid / Pro</option>
                  </select>
                </Field>
                <Field label="Genre">
                  <select
                    value={genre}
                    onChange={(e) => setGenre(e.target.value)}
                    className="w-full rounded-xl bg-[#0A0A0B] border border-white/15 px-3 py-2.5 text-sm text-[#F8F6F1] focus:outline-none focus:border-[#D4AF37]"
                  >
                    <option value="classical">Classical</option>
                    <option value="baroque">Baroque</option>
                    <option value="romantic">Romantic</option>
                    <option value="pop_modern">Pop &amp; Modern</option>
                    <option value="cinematic">Cinematic &amp; Film</option>
                    <option value="anime_game">Anime &amp; Game</option>
                    <option value="lofi_chill">Lo-Fi &amp; Chill</option>
                    <option value="ragtime_jazz">Ragtime &amp; Jazz</option>
                    <option value="folk_traditional">Folk &amp; World</option>
                    <option value="seasonal">Holiday &amp; Seasonal</option>
                    <option value="etude_technique">Etudes &amp; Technique</option>
                    <option value="sight_reading">Sight-Reading</option>
                  </select>
                </Field>
                <Field label={`Difficulty Level (${difficultyLevel} / 18)`}>
                  <input
                    type="number"
                    min={1}
                    max={18}
                    value={difficultyLevel}
                    onChange={(e) => setDifficultyLevel(Number(e.target.value))}
                    className="w-full rounded-xl bg-[#0A0A0B] border border-white/15 px-3.5 py-2.5 text-sm font-dm-mono text-[#F8F6F1] focus:outline-none focus:border-[#D4AF37]"
                  />
                </Field>
              </div>

              <div className="grid grid-cols-2 sm:grid-cols-4 gap-3.5">
                <Field label="Key Signature">
                  <input
                    value={keySignature}
                    onChange={(e) => setKeySignature(e.target.value)}
                    className="w-full rounded-xl bg-[#0A0A0B] border border-white/15 px-3 py-2 text-xs sm:text-sm text-[#F8F6F1]"
                  />
                </Field>
                <Field label="Time Sig">
                  <input
                    value={timeSignature}
                    onChange={(e) => setTimeSignature(e.target.value)}
                    className="w-full rounded-xl bg-[#0A0A0B] border border-white/15 px-3 py-2 text-xs sm:text-sm text-[#F8F6F1]"
                  />
                </Field>
                <Field label="Tempo BPM">
                  <input
                    type="number"
                    min={30}
                    max={240}
                    value={tempoBpm}
                    onChange={(e) => setTempoBpm(Number(e.target.value))}
                    className="w-full rounded-xl bg-[#0A0A0B] border border-white/15 px-3 py-2 text-xs sm:text-sm font-dm-mono text-[#F8F6F1]"
                  />
                </Field>
                <Field label="Measures">
                  <input
                    type="number"
                    min={1}
                    value={measuresCount}
                    onChange={(e) => setMeasuresCount(Number(e.target.value))}
                    className="w-full rounded-xl bg-[#0A0A0B] border border-white/15 px-3 py-2 text-xs sm:text-sm font-dm-mono text-[#F8F6F1]"
                  />
                </Field>
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3.5">
                <Field label="License Type">
                  <select
                    value={licenseType}
                    onChange={(e) => setLicenseType(e.target.value as LicenseType)}
                    className="w-full rounded-xl bg-[#0A0A0B] border border-white/15 px-3 py-2.5 text-sm text-[#F8F6F1]"
                  >
                    <option value="public_domain">Public Domain</option>
                    <option value="original">Keynata Original</option>
                    <option value="licensed">Licensed</option>
                  </select>
                </Field>
                <Field label="Public Domain / License Source">
                  <input
                    value={publicDomainSource}
                    onChange={(e) => setPublicDomainSource(e.target.value)}
                    placeholder="e.g. Public Domain — IMSLP (1810)"
                    className="w-full rounded-xl bg-[#0A0A0B] border border-white/15 px-3.5 py-2.5 text-sm text-[#F8F6F1]"
                  />
                </Field>
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3.5">
                <Field label="MusicXML URL (optional if file uploaded)">
                  <input
                    value={musicxmlUrl}
                    onChange={(e) => setMusicxmlUrl(e.target.value)}
                    placeholder="/musicxml/library/... or https://..."
                    className="w-full rounded-xl bg-[#0A0A0B] border border-white/15 px-3.5 py-2.5 text-sm text-[#F8F6F1]"
                  />
                </Field>
                <Field label="Teaching Video URL (optional)">
                  <input
                    value={videoUrl}
                    onChange={(e) => setVideoUrl(e.target.value)}
                    placeholder="https://youtube.com/... or .mp4"
                    className="w-full rounded-xl bg-[#0A0A0B] border border-white/15 px-3.5 py-2.5 text-sm text-[#F8F6F1]"
                  />
                </Field>
              </div>

              {/* Backing Sound / Audio Track Upload & Preview */}
              <div className="rounded-2xl bg-[#0A0A0B]/80 border border-[#D4AF37]/30 p-4 space-y-3">
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <div className="flex items-center gap-2">
                    <Headphones className="w-4 h-4 text-[#D4AF37]" />
                    <span className="text-xs font-bold uppercase tracking-wider text-[#D4AF37]">
                      Backing Sound / Audio Track
                    </span>
                  </div>
                  <label className="inline-flex items-center gap-1.5 rounded-full bg-[#D4AF37]/20 border border-[#D4AF37]/45 px-3 py-1 text-[11px] font-semibold text-[#F5D08A] cursor-pointer hover:bg-[#D4AF37]/30 transition-colors">
                    <Upload className="w-3 h-3" />
                    {uploadingAudio ? "Uploading Audio…" : "Upload .mp3 / .wav"}
                    <input
                      type="file"
                      accept=".mp3,.wav,.m4a,.ogg,audio/*"
                      className="hidden"
                      disabled={uploadingAudio}
                      onChange={(e) => {
                        const f = e.target.files?.[0];
                        if (f) void handleAudioFileSelect(f);
                      }}
                    />
                  </label>
                </div>

                <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
                  <div className="sm:col-span-2">
                    <Field label="Custom Audio / Sound URL (MP3, WAV, M4A)">
                      <input
                        value={audioUrl}
                        onChange={(e) => setAudioUrl(e.target.value)}
                        placeholder="https://... (auto-filled after uploading audio)"
                        className="w-full rounded-xl bg-[#151517] border border-white/15 px-3 py-2 text-xs sm:text-sm text-[#F8F6F1]"
                      />
                    </Field>
                  </div>
                  <Field label="Built-in Backing Style">
                    <select
                      value={backingStyle}
                      onChange={(e) => setBackingStyle(e.target.value as BackingStyle)}
                      className="w-full rounded-xl bg-[#151517] border border-white/15 px-3 py-2 text-xs sm:text-sm text-[#F8F6F1]"
                    >
                      <option value="classical">Classical Piano</option>
                      <option value="warm_pad">Warm Pad</option>
                      <option value="jazz_soft">Soft Jazz</option>
                      <option value="piano_duet">Piano Duet</option>
                      <option value="metronome_only">Metronome Only</option>
                    </select>
                  </Field>
                </div>

                {audioUrl && (
                  <div className="pt-1 flex items-center gap-3">
                    <audio
                      src={audioUrl}
                      controls
                      preload="metadata"
                      className="h-9 flex-1"
                    />
                    <button
                      type="button"
                      onClick={() => setAudioUrl("")}
                      className="text-xs text-rose-300 hover:underline shrink-0"
                    >
                      Remove
                    </button>
                  </div>
                )}

                <Field label="Cover Artwork URL (optional)">
                  <input
                    value={coverImage}
                    onChange={(e) => setCoverImage(e.target.value)}
                    placeholder="/songs/s1.jpg or https://..."
                    className="w-full rounded-xl bg-[#151517] border border-white/15 px-3 py-2 text-xs sm:text-sm text-[#F8F6F1]"
                  />
                </Field>
              </div>

              {/* Collections checkboxes */}
              <div>
                <p className="text-xs font-medium text-white/70 mb-2">Assign to Collections</p>
                <div className="flex flex-wrap gap-2">
                  {collections.map((col) => {
                    const checked = selectedCollections.includes(col.slug);
                    return (
                      <button
                        key={col.slug}
                        type="button"
                        onClick={() =>
                          setSelectedCollections((prev) =>
                            checked ? prev.filter((s) => s !== col.slug) : [...prev, col.slug]
                          )
                        }
                        className={`px-3 py-1 rounded-full text-xs font-medium border transition-colors ${
                          checked
                            ? "bg-[#D4AF37] text-[#0A0A0B] border-[#D4AF37] font-semibold"
                            : "bg-[#0A0A0B] text-white/70 border-white/15 hover:border-white/30"
                        }`}
                      >
                        {col.title}
                      </button>
                    );
                  })}
                </div>
              </div>

              <div className="flex flex-wrap items-center justify-between gap-3 pt-2">
                <label className="inline-flex items-center gap-2 text-xs text-white/80 cursor-pointer">
                  <input
                    type="checkbox"
                    checked={published}
                    onChange={(e) => setPublished(e.target.checked)}
                    className="accent-[#D4AF37]"
                  />
                  Publish immediately to public catalog
                </label>

                <button
                  type="submit"
                  disabled={submittingSong}
                  className="inline-flex items-center gap-2 rounded-full bg-gradient-to-r from-[#D4AF37] to-[#F0CE68] text-[#0A0A0B] px-6 py-2.5 text-sm font-bold hover:opacity-95 disabled:opacity-60"
                >
                  <Plus className="w-4 h-4" />
                  {submittingSong
                    ? "Saving to DB…"
                    : editingSongId
                      ? "Update Song & Sound"
                      : "Save Song to Library DB"}
                </button>
              </div>
            </form>
          </section>

          {/* Right Column: External Feed Sync + Third-Party API Docs */}
          <section className="lg:col-span-5 space-y-6">
            <div className="rounded-3xl bg-[#151517] border border-white/10 p-6 space-y-4">
              <div className="flex items-center justify-between">
                <div>
                  <h2 className="font-playfair text-xl font-bold text-[#F8F6F1]">
                    Sync External Third-Party Feed
                  </h2>
                  <p className="text-xs text-white/60 mt-0.5">
                    Import any JSON feed of Public Domain MusicXML entries into `library_songs`.
                  </p>
                </div>
                <Globe className="w-5 h-5 text-[#D4AF37]" />
              </div>

              <form onSubmit={handleSyncExternalFeed} className="space-y-3">
                <Field label="Source Name">
                  <input
                    value={feedName}
                    onChange={(e) => setFeedName(e.target.value)}
                    placeholder="OpenScore / Partner CMS"
                    className="w-full rounded-xl bg-[#0A0A0B] border border-white/15 px-3.5 py-2.5 text-sm text-[#F8F6F1]"
                  />
                </Field>
                <Field label="External JSON Feed URL">
                  <input
                    type="url"
                    required
                    value={feedUrl}
                    onChange={(e) => setFeedUrl(e.target.value)}
                    placeholder="https://cms.example.com/public-domain-piano.json"
                    className="w-full rounded-xl bg-[#0A0A0B] border border-white/15 px-3.5 py-2.5 text-sm text-[#F8F6F1]"
                  />
                </Field>
                <button
                  type="submit"
                  disabled={syncingFeed}
                  className="w-full inline-flex items-center justify-center gap-2 rounded-xl bg-white/10 border border-[#D4AF37]/40 px-4 py-2.5 text-xs sm:text-sm font-semibold text-[#D4AF37] hover:bg-[#D4AF37] hover:text-[#0A0A0B] transition-all disabled:opacity-60"
                >
                  <RefreshCw className={`w-4 h-4 ${syncingFeed ? "animate-spin" : ""}`} />
                  {syncingFeed ? "Syncing External Feed…" : "Fetch & Sync Feed to Library DB"}
                </button>
              </form>

              {syncSources.length > 0 && (
                <div className="pt-2 border-t border-white/10 space-y-2">
                  <p className="text-[11px] font-semibold uppercase tracking-wider text-white/50">
                    Recent Sync Log
                  </p>
                  <div className="space-y-1.5 max-h-36 overflow-y-auto">
                    {syncSources.map((src) => (
                      <div
                        key={src.id}
                        className="flex items-center justify-between text-xs rounded-xl bg-[#0A0A0B] border border-white/10 px-3 py-2"
                      >
                        <div className="min-w-0">
                          <p className="font-medium text-[#F8F6F1] truncate">{src.name}</p>
                          <p className="text-[11px] text-white/50 truncate">{src.feed_url}</p>
                        </div>
                        <span className="font-dm-mono text-[#D4AF37] shrink-0 ml-2">
                          {src.songs_synced} songs
                        </span>
                      </div>
                    ))}
                  </div>
                </div>
              )}
            </div>

            {/* Third-Party CMS API Integration Snippet */}
            <div className="rounded-3xl bg-[#151517] border border-[#D4AF37]/25 p-6 space-y-3">
              <div className="flex items-center justify-between gap-2">
                <div className="flex items-center gap-2">
                  <Code2 className="w-4 h-4 text-[#D4AF37]" />
                  <h3 className="text-sm font-bold text-[#F8F6F1]">
                    Third-Party CMS REST API
                  </h3>
                </div>
                <button
                  type="button"
                  onClick={() => {
                    navigator.clipboard?.writeText(apiSnippet);
                    setCopiedSnippet(true);
                    setTimeout(() => setCopiedSnippet(false), 1800);
                  }}
                  className="inline-flex items-center gap-1 rounded-full bg-white/10 px-3 py-1 text-[11px] font-medium text-[#D4AF37] hover:bg-white/15"
                >
                  <Copy className="w-3 h-3" />
                  {copiedSnippet ? "Copied" : "Copy cURL"}
                </button>
              </div>
              <p className="text-xs text-white/60">
                External tools can push MusicXML scores directly using <code className="text-[#D4AF37]">x-library-admin-key</code>.
              </p>
              <pre className="rounded-2xl bg-[#0A0A0B] border border-white/10 p-3.5 text-[11px] font-dm-mono text-white/80 overflow-x-auto leading-relaxed">
                {apiSnippet}
              </pre>
            </div>
          </section>
        </div>

        {/* Live Searchable Table */}
        <section className="rounded-3xl bg-[#151517] border border-white/10 p-6 space-y-4">
          <div className="flex flex-col md:flex-row md:items-center justify-between gap-4">
            <div>
              <h2 className="font-playfair text-xl sm:text-2xl font-bold text-[#F8F6F1]">
                Live Library Database Catalog
              </h2>
              <p className="text-xs text-white/60 mt-0.5">
                Instant Free ↔ Paid tier switching, Publish/Draft control, and direct studio launch.
              </p>
            </div>

            <div className="flex flex-wrap items-center gap-2.5">
              <div className="flex items-center gap-2 rounded-xl bg-[#0A0A0B] border border-white/15 px-3 py-2">
                <Search className="w-4 h-4 text-[#D4AF37]" />
                <input
                  value={tableQuery}
                  onChange={(e) => setTableQuery(e.target.value)}
                  placeholder="Filter catalog table..."
                  className="bg-transparent text-xs sm:text-sm text-[#F8F6F1] focus:outline-none w-48"
                />
              </div>

              {(["all", "free", "paid", "draft"] as const).map((f) => (
                <button
                  key={f}
                  type="button"
                  onClick={() => setTableTierFilter(f)}
                  className={`px-3 py-1.5 rounded-full text-xs font-semibold capitalize border ${
                    tableTierFilter === f
                      ? "bg-[#D4AF37] text-[#0A0A0B] border-[#D4AF37]"
                      : "bg-[#0A0A0B] text-white/70 border-white/15"
                  }`}
                >
                  {f}
                </button>
              ))}
            </div>
          </div>

          <div className="overflow-x-auto">
            <table className="w-full text-left border-collapse">
              <thead>
                <tr className="border-b border-white/10 text-[11px] uppercase tracking-wider text-white/50">
                  <th className="py-3 pr-4">Piece &amp; Composer</th>
                  <th className="py-3 px-3">Level / Specs</th>
                  <th className="py-3 px-3">License</th>
                  <th className="py-3 px-3">Access Tier</th>
                  <th className="py-3 px-3">Status</th>
                  <th className="py-3 pl-3 text-right">Actions</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-white/10 text-sm">
                {loading ? (
                  <tr>
                    <td colSpan={6} className="py-10 text-center text-white/60 text-xs">
                      Loading Library DB songs…
                    </td>
                  </tr>
                ) : filteredTableSongs.length === 0 ? (
                  <tr>
                    <td colSpan={6} className="py-10 text-center text-white/60 text-xs">
                      No matching songs found. Click &quot;Sync Public Domain Catalog to DB&quot; above to seed.
                    </td>
                  </tr>
                ) : (
                  filteredTableSongs.map((song) => {
                    const isBusy = busyId === song.id;
                    const playUrl = `/librarysongs?songId=${encodeURIComponent(
                      song.id
                    )}&file=${encodeURIComponent(
                      song.musicxml_url || `/api/library-catalog/${song.id}/musicxml`
                    )}&title=${encodeURIComponent(song.title)}&source=library&lessonid=${encodeURIComponent(
                      song.id
                    )}`;

                    return (
                      <tr key={song.id} className="hover:bg-white/[0.03] transition-colors">
                        <td className="py-3.5 pr-4">
                          <div className="flex items-center gap-2 flex-wrap">
                            <span className="font-semibold text-[#F8F6F1]">{song.title}</span>
                            {song.audio_url && (
                              <span className="inline-flex items-center gap-1 rounded-full bg-emerald-500/15 border border-emerald-400/35 px-2 py-0.5 text-[10px] font-semibold text-emerald-300">
                                <Music className="w-2.5 h-2.5" />
                                Custom Sound
                              </span>
                            )}
                          </div>
                          <div className="text-xs text-white/55">
                            {song.composer} · <span className="capitalize">{song.genre.replace(/_/g, " ")}</span>
                          </div>
                        </td>
                        <td className="py-3.5 px-3">
                          <div className="font-dm-mono text-xs text-[#D4AF37]">
                            Lvl {song.difficulty_level}/18
                          </div>
                          <div className="text-[11px] text-white/55">
                            {song.key_signature} · {song.time_signature} · {song.tempo_bpm} BPM
                          </div>
                        </td>
                        <td className="py-3.5 px-3">
                          {song.license_type === "public_domain" ? (
                            <span className="inline-flex items-center gap-1 rounded-full bg-white/10 px-2.5 py-0.5 text-[11px] text-[#F8F6F1]">
                              <ShieldCheck className="w-3 h-3 text-[#D4AF37]" />
                              Public Domain
                            </span>
                          ) : (
                            <span className="text-xs text-white/60 capitalize">
                              {song.license_type}
                            </span>
                          )}
                        </td>
                        <td className="py-3.5 px-3">
                          <button
                            type="button"
                            disabled={isBusy}
                            onClick={() => handleToggleAccessTier(song)}
                            title="Click to toggle Free ↔ Paid"
                            className={`inline-flex items-center gap-1.5 rounded-full px-3 py-1 text-xs font-bold border transition-all disabled:opacity-50 ${
                              song.access_tier === "free"
                                ? "bg-emerald-500/15 border-emerald-400/40 text-emerald-300 hover:bg-emerald-500/25"
                                : "bg-[#D4AF37]/15 border-[#D4AF37]/50 text-[#D4AF37] hover:bg-[#D4AF37]/25"
                            }`}
                          >
                            {song.access_tier === "free" ? (
                              <>
                                <Sparkles className="w-3 h-3" />
                                FREE
                              </>
                            ) : (
                              <>
                                <Crown className="w-3 h-3" />
                                PAID
                              </>
                            )}
                            <span className="text-[10px] opacity-70 ml-0.5">⇄</span>
                          </button>
                        </td>
                        <td className="py-3.5 px-3">
                          <button
                            type="button"
                            disabled={isBusy}
                            onClick={() => handleTogglePublished(song)}
                            className={`inline-flex items-center gap-1.5 rounded-full px-3 py-1 text-xs font-semibold border transition-all disabled:opacity-50 ${
                              song.published
                                ? "bg-white/10 border-white/20 text-[#F8F6F1]"
                                : "bg-amber-500/10 border-amber-400/30 text-amber-300"
                            }`}
                          >
                            {song.published ? (
                              <>
                                <Eye className="w-3 h-3 text-emerald-400" />
                                Published
                              </>
                            ) : (
                              <>
                                <EyeOff className="w-3 h-3" />
                                Draft
                              </>
                            )}
                          </button>
                        </td>
                        <td className="py-3.5 pl-3 text-right">
                          <div className="inline-flex items-center gap-2">
                            <button
                              type="button"
                              onClick={() => handleStartEditSong(song)}
                              title="Edit song & sound"
                              className="inline-flex items-center gap-1 rounded-lg bg-white/5 border border-white/10 px-2.5 py-1.5 text-xs text-white/80 hover:text-white hover:border-[#D4AF37]/50"
                            >
                              <Pencil className="w-3 h-3" />
                              Edit
                            </button>
                            <a
                              href={`/api/library-catalog/${encodeURIComponent(song.id)}/musicxml`}
                              target="_blank"
                              rel="noreferrer"
                              title="Inspect raw MusicXML"
                              className="inline-flex items-center gap-1 rounded-lg bg-white/5 border border-white/10 px-2.5 py-1.5 text-xs text-white/75 hover:text-white no-underline"
                            >
                              <ExternalLink className="w-3 h-3" />
                              XML
                            </a>
                            <Link
                              href={playUrl}
                              className="inline-flex items-center gap-1 rounded-lg bg-[#D4AF37]/20 border border-[#D4AF37]/40 px-2.5 py-1.5 text-xs font-semibold text-[#D4AF37] no-underline hover:bg-[#D4AF37] hover:text-[#0A0A0B] transition-colors"
                            >
                              <Play className="w-3 h-3 fill-current" />
                              Play in Keynata
                            </Link>
                            <button
                              type="button"
                              disabled={isBusy}
                              onClick={() => handleDeleteSong(song)}
                              title="Delete song"
                              className="inline-flex items-center justify-center rounded-lg bg-rose-500/10 border border-rose-400/25 p-1.5 text-rose-300 hover:bg-rose-500/25 disabled:opacity-50"
                            >
                              <Trash2 className="w-3.5 h-3.5" />
                            </button>
                          </div>
                        </td>
                      </tr>
                    );
                  })
                )}
              </tbody>
            </table>
          </div>
        </section>
      </div>
    </div>
  );
}

function StatCard({
  label,
  value,
  accent,
}: {
  label: string;
  value: number;
  accent?: "gold" | "emerald";
}) {
  const valueClass =
    accent === "gold"
      ? "text-[#D4AF37]"
      : accent === "emerald"
        ? "text-emerald-300"
        : "text-[#F8F6F1]";

  return (
    <div className="rounded-2xl bg-[#0A0A0B] border border-white/10 px-4 py-3">
      <p className="text-[11px] text-white/55 uppercase tracking-wider">{label}</p>
      <p className={`font-dm-mono text-2xl font-bold mt-1 ${valueClass}`}>{value}</p>
    </div>
  );
}

function Field({
  label,
  children,
}: {
  label: string;
  children: React.ReactNode;
}) {
  return (
    <label className="block space-y-1.5">
      <span className="block text-xs font-medium text-white/70">{label}</span>
      {children}
    </label>
  );
}
