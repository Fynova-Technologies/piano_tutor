import { NextRequest, NextResponse } from "next/server";
import { verifyLibraryAdminRequest } from "@/lib/libraryDb/client";
import { uploadAudioToStorage } from "@/lib/libraryDb/catalogService";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

const CORS_HEADERS = {
  "Access-Control-Allow-Origin": "*",
  "Access-Control-Allow-Methods": "POST, OPTIONS",
  "Access-Control-Allow-Headers": "Content-Type, x-library-admin-key, Authorization",
};

const ALLOWED_EXT_MIME: Record<string, string> = {
  mp3: "audio/mpeg",
  wav: "audio/wav",
  m4a: "audio/mp4",
  ogg: "audio/ogg",
  webm: "audio/webm",
};

export async function OPTIONS() {
  return new NextResponse(null, { status: 204, headers: CORS_HEADERS });
}

export async function POST(req: NextRequest) {
  try {
    const auth = await verifyLibraryAdminRequest(req);
    if (!auth.authorized) {
      return NextResponse.json(
        { error: auth.reason || "Unauthorized" },
        { status: 401, headers: CORS_HEADERS },
      );
    }

    const formData = await req.formData();
    const file = formData.get("file");
    const slugRaw = String(formData.get("slug") || "song-audio").trim();

    if (!(file instanceof File)) {
      return NextResponse.json(
        { error: "Please attach an audio file (.mp3, .wav, .m4a, .ogg)." },
        { status: 400, headers: CORS_HEADERS },
      );
    }

    const maxBytes = 15 * 1024 * 1024; // 15 MB
    if (file.size > maxBytes) {
      return NextResponse.json(
        { error: "Audio file must be 15 MB or smaller." },
        { status: 400, headers: CORS_HEADERS },
      );
    }

    const ext = (file.name.split(".").pop() || "").toLowerCase();
    const mime = ALLOWED_EXT_MIME[ext];
    if (!mime) {
      return NextResponse.json(
        { error: "Unsupported audio format. Use .mp3, .wav, .m4a, or .ogg." },
        { status: 400, headers: CORS_HEADERS },
      );
    }

    const arrayBuf = await file.arrayBuffer();
    const buffer = Buffer.from(arrayBuf);
    const url = await uploadAudioToStorage(slugRaw, buffer, ext, mime);

    if (!url) {
      return NextResponse.json(
        {
          error:
            "Could not upload to Supabase Storage. Ensure SUPABASE_SERVICE_ROLE_KEY is configured, or paste a hosted audio URL directly.",
        },
        { status: 500, headers: CORS_HEADERS },
      );
    }

    return NextResponse.json(
      { ok: true, url, fileName: file.name, size: file.size },
      { status: 201, headers: CORS_HEADERS },
    );
  } catch (error) {
    console.error("[POST /api/library-catalog/upload-audio]", error);
    return NextResponse.json(
      {
        error:
          error instanceof Error ? error.message : "Audio upload failed",
      },
      { status: 500, headers: CORS_HEADERS },
    );
  }
}
