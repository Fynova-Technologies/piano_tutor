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

type RouteContext = { params: Promise<{ id: string }> };

export async function GET(_req: NextRequest, context: RouteContext) {
  try {
    const { id } = await context.params;
    const song = await getLibrarySongById(decodeURIComponent(id));
    if (!song) {
      return NextResponse.json({ error: "Song not found" }, { status: 404 });
    }
    return NextResponse.json({ song, dbMode: getLibraryDbMode() });
  } catch (error) {
    console.error("[GET /api/library-catalog/[id]]", error);
    return NextResponse.json(
      { error: error instanceof Error ? error.message : "Failed to load song" },
      { status: 500 }
    );
  }
}

export async function PATCH(req: NextRequest, context: RouteContext) {
  try {
    const auth = await verifyLibraryAdminRequest(req);
    if (!auth.authorized) {
      return NextResponse.json(
        { error: auth.reason || "Unauthorized" },
        { status: 401 }
      );
    }

    const { id } = await context.params;
    const patch = (await req.json()) as Partial<UpsertLibrarySongInput>;
    const song = await updateLibrarySong(decodeURIComponent(id), patch);

    return NextResponse.json({
      ok: true,
      song,
      dbMode: getLibraryDbMode(),
      actor: auth.actor,
    });
  } catch (error) {
    console.error("[PATCH /api/library-catalog/[id]]", error);
    return NextResponse.json(
      { error: error instanceof Error ? error.message : "Failed to update song" },
      { status: 500 }
    );
  }
}

export async function DELETE(req: NextRequest, context: RouteContext) {
  try {
    const auth = await verifyLibraryAdminRequest(req);
    if (!auth.authorized) {
      return NextResponse.json(
        { error: auth.reason || "Unauthorized" },
        { status: 401 }
      );
    }

    const { id } = await context.params;
    const result = await deleteLibrarySong(decodeURIComponent(id));

    return NextResponse.json({
      ok: true,
      ...result,
      dbMode: getLibraryDbMode(),
    });
  } catch (error) {
    console.error("[DELETE /api/library-catalog/[id]]", error);
    return NextResponse.json(
      { error: error instanceof Error ? error.message : "Failed to delete song" },
      { status: 500 }
    );
  }
}
