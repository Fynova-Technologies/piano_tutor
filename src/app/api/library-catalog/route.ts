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
    let includeUnpublished = false;

    if (requestedUnpublished) {
      const auth = await verifyLibraryAdminRequest(req);
      includeUnpublished = auth.authorized;
    }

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
      listLibrarySyncSources(),
    ]);

    return NextResponse.json(
      {
        songs: songsRes.songs,
        collections: collectionsRes.collections,
        syncSources,
        dbMode: getLibraryDbMode(),
        source: songsRes.source,
        total: songsRes.songs.length,
        allSongsCount: songsRes.allSongsCount,
        counts: songsRes.counts,
      },
      { headers: CORS_HEADERS },
    );
  } catch (error) {
    console.error("[GET /api/library-catalog]", error);
    return NextResponse.json(
      {
        error: error instanceof Error ? error.message : "Failed to load music library catalog",
      },
      { status: 500 }
    );
  }
}

export async function POST(req: NextRequest) {
  try {
    const auth = await verifyLibraryAdminRequest(req);
    if (!auth.authorized) {
      return NextResponse.json(
        { error: auth.reason || "Unauthorized" },
        { status: 401 }
      );
    }

    const body = (await req.json()) as Partial<UpsertLibrarySongInput>;
    if (!body?.title || typeof body.title !== "string" || !body.title.trim()) {
      return NextResponse.json(
        { error: "Song title is required." },
        { status: 400 }
      );
    }

    if (!body.musicxml_url && !body.musicxml_content) {
      return NextResponse.json(
        { error: "Provide either musicxml_url or musicxml_content." },
        { status: 400 }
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
      { status: 201, headers: CORS_HEADERS },
    );
  } catch (error) {
    console.error("[POST /api/library-catalog]", error);
    return NextResponse.json(
      {
        error: error instanceof Error ? error.message : "Failed to create or update song",
      },
      { status: 500 }
    );
  }
}
