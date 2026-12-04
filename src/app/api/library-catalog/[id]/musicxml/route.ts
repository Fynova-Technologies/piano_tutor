import { NextRequest, NextResponse } from "next/server";
import { resolveSongMusicXml } from "@/lib/libraryDb/catalogService";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

type RouteContext = { params: Promise<{ id: string }> };

export async function GET(_req: NextRequest, context: RouteContext) {
  try {
    const { id } = await context.params;
    const resolved = await resolveSongMusicXml(decodeURIComponent(id));

    if (!resolved) {
      return NextResponse.json(
        { error: "MusicXML score not found for this catalog entry." },
        { status: 404 }
      );
    }

    return new NextResponse(resolved.xml, {
      status: 200,
      headers: {
        "Content-Type": "application/xml; charset=utf-8",
        "X-Keynata-Song-Id": resolved.song.id,
        "X-Keynata-Song-Title": encodeURIComponent(resolved.song.title),
        "Cache-Control": "public, max-age=300",
      },
    });
  } catch (error) {
    console.error("[GET /api/library-catalog/[id]/musicxml]", error);
    return NextResponse.json(
      {
        error:
          error instanceof Error ? error.message : "Failed to extract MusicXML for song",
      },
      { status: 500 }
    );
  }
}
