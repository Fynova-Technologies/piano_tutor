import { NextRequest, NextResponse } from "next/server";
import { getLibraryDbMode, verifyLibraryAdminRequest } from "@/lib/libraryDb/client";
import {
  listLibrarySyncSources,
  syncExternalFeedUrlToDb,
  syncPublicDomainSeedToDb,
} from "@/lib/libraryDb/catalogService";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

export async function GET() {
  try {
    const syncSources = await listLibrarySyncSources();
    return NextResponse.json({
      syncSources,
      dbMode: getLibraryDbMode(),
    });
  } catch (error) {
    return NextResponse.json(
      { error: error instanceof Error ? error.message : "Failed to load sync sources" },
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

    const body = (await req.json()) as {
      mode?: "builtin_seed" | "external_feed";
      feedUrl?: string;
      name?: string;
    };

    if (body.mode === "external_feed") {
      if (!body.feedUrl || typeof body.feedUrl !== "string") {
        return NextResponse.json(
          { error: "feedUrl is required when mode is 'external_feed'." },
          { status: 400 }
        );
      }
      const result = await syncExternalFeedUrlToDb(
        body.feedUrl.trim(),
        body.name?.trim() || "External Public Domain Feed"
      );
      return NextResponse.json({
        ...result,
        dbMode: getLibraryDbMode(),
      });
    }

    const result = await syncPublicDomainSeedToDb();
    return NextResponse.json(result);
  } catch (error) {
    console.error("[POST /api/library-catalog/sync]", error);
    return NextResponse.json(
      {
        error: error instanceof Error ? error.message : "Sync failed",
      },
      { status: 500 }
    );
  }
}
