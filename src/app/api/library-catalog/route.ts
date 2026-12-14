import { NextRequest, NextResponse } from "next/server";
import { getLibraryDbMode, verifyLibraryAdminRequest } from "@/lib/libraryDb/client";
import {
  listLibraryCollections,
  listLibrarySongs,
  listLibrarySyncSources,
  upsertLibrarySong,
  type CatalogSortOption,
  type UpsertLibrarySongInput,
} from "@/lib/libraryDb/catalogService";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

const CORS_HEADERS = {
  "Access-Control-Allow-Origin": "*",
  "Access-Control-Allow-Methods": "GET, POST, PATCH, DELETE, OPTIONS",
  "Access-Control-Allow-Headers": "Content-Type, x-library-admin-key, Authorization",
};

export async function OPTIONS() {
  return new NextResponse(null, { status: 204, headers: CORS_HEADERS });
}

export async function GET(req: NextRequest) {
  try {
    const sp = req.nextUrl.searchParams;
    const requestedUnpublished = sp.get("includeUnpublished") === "true";
    const auth = await verifyLibraryAdminRequest(req);
    const includeUnpublished = requestedUnpublished && auth.authorized;

    const levelMinRaw = sp.get("levelMin");
    const levelMaxRaw = sp.get("levelMax");

    const [songsRes, collectionsRes, syncSources] = await Promise.all([
      listLibrarySongs({
        q: sp.get("q") || undefined,
        genre: sp.get("genre") || undefined,
        access_tier: (sp.get("access_tier") as "free" | "paid" | "all" | null) || undefined,
        difficulty_tier: sp.get("difficulty_tier") || undefined,
        levelMin: levelMinRaw ? Number(levelMinRaw) : undefined,
        levelMax: levelMaxRaw ? Number(levelMaxRaw) : undefined,
        collection: sp.get("collection") || undefined,
        publicDomainOnly: sp.get("publicDomainOnly") === "true",
        includeUnpublished,
        sort: (sp.get("sort") as CatalogSortOption | null) || "featured",
      }),
      listLibraryCollections(),
      auth.authorized ? listLibrarySyncSources() : Promise.resolve([]),
    ]);

    const sanitizedSongs = auth.authorized
      ? songsRes.songs
      : songsRes.songs.map((song) => ({
          ...song,
          musicxml_content: null,
        }));

    return NextResponse.json(
      {
        songs: sanitizedSongs,
        collections: collectionsRes.collections,
        syncSources,
        dbMode: getLibraryDbMode(),
        source: songsRes.source,
        total: sanitizedSongs.length,
        allSongsCount: songsRes.allSongsCount,
        counts: songsRes.counts,
      },
      { headers: CORS_HEADERS }
    );
  } catch (error) {
    console.error("[GET /api/library-catalog]", error);
    return NextResponse.json(
      { error: "Failed to load music library catalog" },
      { status: 500, headers: CORS_HEADERS }
    );
  }
}

export async function POST(req: NextRequest) {
  try {
    const auth = await verifyLibraryAdminRequest(req);
    if (!auth.authorized) {
      return NextResponse.json(
        { error: auth.reason || "Unauthorized" },
        { status: 401, headers: CORS_HEADERS }
      );
    }

    let body: Partial<UpsertLibrarySongInput>;
    try {
      body = (await req.json()) as Partial<UpsertLibrarySongInput>;
    } catch {
      return NextResponse.json(
        { error: "Invalid JSON request body." },
        { status: 400, headers: CORS_HEADERS }
      );
    }

    if (!body?.title || typeof body.title !== "string" || !body.title.trim()) {
      return NextResponse.json(
        { error: "Song title is required." },
        { status: 400, headers: CORS_HEADERS }
      );
    }

    if (!body.musicxml_url && !body.musicxml_content) {
      return NextResponse.json(
        { error: "Provide either musicxml_url or musicxml_content." },
        { status: 400, headers: CORS_HEADERS }
      );
    }

    const song = await upsertLibrarySong(body as UpsertLibrarySongInput);

    return NextResponse.json(
      {
        ok: true,
        song,
        dbMode: getLibraryDbMode(),
        actor: auth.actor,
      },
      { status: 201, headers: CORS_HEADERS }
    );
  } catch (error) {
    console.error("[POST /api/library-catalog]", error);
    const msg = error instanceof Error ? error.message : "";
    if (msg.includes("disallowed") || msg.includes("Invalid")) {
      return NextResponse.json(
        { error: msg },
        { status: 400, headers: CORS_HEADERS }
      );
    }
    return NextResponse.json(
      { error: "Failed to create or update song" },
      { status: 500, headers: CORS_HEADERS }
    );
  }
}
