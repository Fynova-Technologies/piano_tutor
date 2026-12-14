import { NextRequest, NextResponse } from "next/server";
import { getLibraryDbMode, verifyLibraryAdminRequest } from "@/lib/libraryDb/client";
import {
  createLibraryCollection,
  listLibraryCollections,
  type UpsertLibraryCollectionInput,
} from "@/lib/libraryDb/catalogService";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

const CORS_HEADERS = {
  "Access-Control-Allow-Origin": "*",
  "Access-Control-Allow-Methods": "GET, POST, OPTIONS",
  "Access-Control-Allow-Headers": "Content-Type, x-library-admin-key, Authorization",
};

export async function OPTIONS() {
  return new NextResponse(null, { status: 204, headers: CORS_HEADERS });
}

export async function GET() {
  try {
    const res = await listLibraryCollections();
    return NextResponse.json(
      {
        collections: res.collections,
        source: res.source,
        dbMode: getLibraryDbMode(),
      },
      { headers: CORS_HEADERS }
    );
  } catch (error) {
    console.error("[GET /api/library-catalog/collections]", error);
    return NextResponse.json(
      { error: "Failed to load collections" },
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

    let body: Partial<UpsertLibraryCollectionInput>;
    try {
      body = (await req.json()) as Partial<UpsertLibraryCollectionInput>;
    } catch {
      return NextResponse.json(
        { error: "Invalid JSON request body." },
        { status: 400, headers: CORS_HEADERS }
      );
    }

    if (!body?.title || typeof body.title !== "string" || !body.title.trim()) {
      return NextResponse.json(
        { error: "Collection title is required." },
        { status: 400, headers: CORS_HEADERS }
      );
    }

    const collection = await createLibraryCollection(body as UpsertLibraryCollectionInput);

    return NextResponse.json(
      {
        ok: true,
        collection,
        dbMode: getLibraryDbMode(),
      },
      { status: 201, headers: CORS_HEADERS }
    );
  } catch (error) {
    console.error("[POST /api/library-catalog/collections]", error);
    return NextResponse.json(
      { error: "Failed to create collection" },
      { status: 500, headers: CORS_HEADERS }
    );
  }
}
