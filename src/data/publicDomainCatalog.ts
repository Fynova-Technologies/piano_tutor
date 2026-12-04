import type { LibraryCollection, LibrarySong } from "@/types/keynata";
import librarySeedRaw from "../../public/library-seed.json";

interface LibrarySeedData {
  collections: LibraryCollection[];
  songs: LibrarySong[];
}

const seed = librarySeedRaw as LibrarySeedData;

export const PUBLIC_DOMAIN_COLLECTIONS: LibraryCollection[] = seed.collections;
export const PUBLIC_DOMAIN_SONGS: LibrarySong[] = seed.songs;

export function getCollectionBySlug(slug: string): LibraryCollection | undefined {
  return PUBLIC_DOMAIN_COLLECTIONS.find((c) => c.slug === slug);
}

export function getSongsByCollection(collectionSlug: string): LibrarySong[] {
  return PUBLIC_DOMAIN_SONGS.filter((s) =>
    s.collection_slugs.includes(collectionSlug)
  );
}

export function findLibrarySong(
  query: { id?: string | null; slug?: string | null; musicxmlUrl?: string | null }
): LibrarySong | undefined {
  if (query.id) {
    const byId = PUBLIC_DOMAIN_SONGS.find((s) => s.id === query.id);
    if (byId) return byId;
  }
  if (query.slug) {
    const bySlug = PUBLIC_DOMAIN_SONGS.find((s) => s.slug === query.slug);
    if (bySlug) return bySlug;
  }
  if (query.musicxmlUrl) {
    const norm = query.musicxmlUrl.trim().replace(/^\/+/, "").toLowerCase();
    return PUBLIC_DOMAIN_SONGS.find(
      (s) => s.musicxml_url.trim().replace(/^\/+/, "").toLowerCase() === norm
    );
  }
  return undefined;
}
