import { NextRequest, NextResponse } from "next/server";
import { getLibraryDbMode, verifyLibraryAdminRequest } from "@/lib/libraryDb/client";
import {
  deleteLibrarySong,
  getLibrarySongById,
  updateLibrarySong,
  type UpsertLibrarySongInput,
} from "@/lib/libraryDb/catalogService";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

const CORS_HEADERS = {
  "Access-Control-Allow-Origin": "*",
  "Access-Control-Allow-Methods": "GET, PATCH, DELETE, OPTIONS",
  "Access-Control-Allow-Headers": "Content-Type, x-library-admin-key, Authorization",
};

type RouteContext = { params: Promise<{ id: string }> };

export async function OPTIONS() {
  return new NextResponse(null, { status: 204, headers: CORS_HEADERS });
}

export async function GET(req: NextRequest, context: RouteContext) {
  try {
    const { id } = await context.params;
    const auth = await verifyLibraryAdminRequest(req);
    const song = await getLibrarySongById(decodeURIComponent(id), {
      includeUnpublished: auth.authorized,
    });
    if (!song) {
      return NextResponse.json(
        { error: "Song not found" },
        { status: 404, headers: CORS_HEADERS }
      );
    }

    const sanitizedSong = auth.authorized ? song : { ...song, musicxml_content: null };
    return NextResponse.json(
      { song: sanitizedSong, dbMode: getLibraryDbMode() },
      { headers: CORS_HEADERS }
    );
  } catch (error) {
    console.error("[GET /api/library-catalog/[id]]", error);
    return NextResponse.json(
      { error: "Failed to load song" },
      { status: 500, headers: CORS_HEADERS }
    );
  }
}

export async function PATCH(req: NextRequest, context: RouteContext) {
  try {
    const auth = await verifyLibraryAdminRequest(req);
    if (!auth.authorized) {
      return NextResponse.json(
        { error: auth.reason || "Unauthorized" },
        { status: 401, headers: CORS_HEADERS }
      );
    }

    const { id } = await context.params;
    let patch: Partial<UpsertLibrarySongInput>;
    try {
      patch = (await req.json()) as Partial<UpsertLibrarySongInput>;
    } catch {
      return NextResponse.json(
        { error: "Invalid JSON request body." },
        { status: 400, headers: CORS_HEADERS }
      );
    }

    const song = await updateLibrarySong(decodeURIComponent(id), patch);

    return NextResponse.json(
      {
        ok: true,
        song,
        dbMode: getLibraryDbMode(),
        actor: auth.actor,
      },
      { headers: CORS_HEADERS }
    );
  } catch (error) {
    console.error("[PATCH /api/library-catalog/[id]]", error);
    const msg = error instanceof Error ? error.message : "";
    if (msg.includes("not found")) {
      return NextResponse.json(
        { error: "Song not found" },
        { status: 404, headers: CORS_HEADERS }
      );
    }
    if (msg.includes("disallowed") || msg.includes("Invalid")) {
      return NextResponse.json(
        { error: msg },
        { status: 400, headers: CORS_HEADERS }
      );
    }
    return NextResponse.json(
      { error: "Failed to update song" },
      { status: 500, headers: CORS_HEADERS }
    );
  }
}

export async function DELETE(req: NextRequest, context: RouteContext) {
  try {
    const auth = await verifyLibraryAdminRequest(req);
    if (!auth.authorized) {
      return NextResponse.json(
        { error: auth.reason || "Unauthorized" },
        { status: 401, headers: CORS_HEADERS }
      );
    }

    const { id } = await context.params;
    const result = await deleteLibrarySong(decodeURIComponent(id));

    if (!result.deleted) {
      return NextResponse.json(
        { ok: false, ...result, error: "Song not found" },
        { status: 404, headers: CORS_HEADERS }
      );
    }

    return NextResponse.json(
      {
        ok: true,
        ...result,
        dbMode: getLibraryDbMode(),
      },
      { headers: CORS_HEADERS }
    );
  } catch (error) {
    console.error("[DELETE /api/library-catalog/[id]]", error);
    return NextResponse.json(
      { error: "Failed to delete song" },
      { status: 500, headers: CORS_HEADERS }
    );
  }
}
