import { NextRequest, NextResponse } from "next/server";
import { getLibraryDbMode, verifyLibraryAdminRequest } from "@/lib/libraryDb/client";
import {
  createLibraryCollection,
  listLibraryCollections,
  type UpsertLibraryCollectionInput,
} from "@/lib/libraryDb/catalogService";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

export async function GET() {
  try {
    const res = await listLibraryCollections();
    return NextResponse.json({
      collections: res.collections,
      source: res.source,
      dbMode: getLibraryDbMode(),
    });
  } catch (error) {
    console.error("[GET /api/library-catalog/collections]", error);
    return NextResponse.json(
      { error: error instanceof Error ? error.message : "Failed to load collections" },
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

    const body = (await req.json()) as Partial<UpsertLibraryCollectionInput>;
    if (!body?.title || typeof body.title !== "string" || !body.title.trim()) {
      return NextResponse.json(
        { error: "Collection title is required." },
        { status: 400 }
      );
    }

    const collection = await createLibraryCollection(body as UpsertLibraryCollectionInput);

    return NextResponse.json(
      {
        ok: true,
        collection,
        dbMode: getLibraryDbMode(),
      },
      { status: 201 }
    );
  } catch (error) {
    console.error("[POST /api/library-catalog/collections]", error);
    return NextResponse.json(
      { error: error instanceof Error ? error.message : "Failed to create collection" },
      { status: 500 }
    );
  }
}
