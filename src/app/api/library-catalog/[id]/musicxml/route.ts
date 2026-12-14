import { NextRequest, NextResponse } from "next/server";
import { verifyLibraryAdminRequest } from "@/lib/libraryDb/client";
import {
  extractPreviewMeasuresXml,
  hasUnsafeXmlContent,
  resolveSongMusicXml,
} from "@/lib/libraryDb/catalogService";
import { getUserSubscription } from "@/lib/stripe/subscription";
import { createServerSupabase } from "@/lib/supabase/server";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

type RouteContext = { params: Promise<{ id: string }> };

async function checkActiveSubscriber(): Promise<boolean> {
  try {
    const supabase = await createServerSupabase();
    const {
      data: { user },
      error,
    } = await supabase.auth.getUser();
    if (error || !user) return false;

    const sub = await getUserSubscription(user.id);
    if (sub.isSubscribed) return true;

    const { data } = await supabase
      .from("user_usage")
      .select("is_subscribed")
      .eq("user_id", user.id)
      .maybeSingle();

    return data?.is_subscribed === true;
  } catch {
    return false;
  }
}

export async function GET(req: NextRequest, context: RouteContext) {
  try {
    const { id } = await context.params;
    const auth = await verifyLibraryAdminRequest(req);
    const resolved = await resolveSongMusicXml(decodeURIComponent(id), {
      includeUnpublished: auth.authorized,
    });

    if (!resolved) {
      return NextResponse.json(
        { error: "MusicXML score not found for this catalog entry." },
        { status: 404 }
      );
    }

    if (hasUnsafeXmlContent(resolved.xml)) {
      return NextResponse.json(
        { error: "MusicXML score failed security validation." },
        { status: 422 }
      );
    }

    const isPaid = resolved.song.access_tier === "paid";
    let xmlBody = resolved.xml;
    let isPreview = false;

    if (isPaid && !auth.authorized) {
      const subscribed = await checkActiveSubscriber();
      if (!subscribed) {
        const wantsPreview = req.nextUrl.searchParams.get("preview") === "1";
        if (!wantsPreview) {
          return NextResponse.json(
            { error: "Pro subscription required to access this score." },
            {
              status: 403,
              headers: { "Cache-Control": "private, no-store" },
            }
          );
        }
        const previewXml = extractPreviewMeasuresXml(resolved.xml, 4);
        if (!previewXml) {
          return NextResponse.json(
            { error: "Preview unavailable for this score." },
            {
              status: 403,
              headers: { "Cache-Control": "private, no-store" },
            }
          );
        }
        xmlBody = previewXml;
        isPreview = true;
      }
    }

    return new NextResponse(xmlBody, {
      status: 200,
      headers: {
        "Content-Type": "application/xml; charset=utf-8",
        "Content-Security-Policy": "default-src 'none'; sandbox",
        "X-Content-Type-Options": "nosniff",
        "X-Keynata-Song-Id": resolved.song.id,
        "X-Keynata-Song-Title": encodeURIComponent(resolved.song.title),
        ...(isPreview ? { "X-Keynata-Preview": "1" } : {}),
        "Cache-Control": isPaid ? "private, no-store" : "public, max-age=300",
      },
    });
  } catch (error) {
    console.error("[GET /api/library-catalog/[id]/musicxml]", error);
    return NextResponse.json(
      { error: "Failed to extract MusicXML for song" },
      { status: 500 }
    );
  }
}
