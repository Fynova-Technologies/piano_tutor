import { NextRequest, NextResponse } from "next/server";
import { MsEdgeTTS, OUTPUT_FORMAT } from "msedge-tts";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

const ALLOWED_VOICES = new Set([
  "en-US-AvaNeural",
  "en-US-AriaNeural",
  "en-US-JennyNeural",
  "en-US-EmmaNeural",
  "en-US-AndrewNeural",
]);

const DEFAULT_VOICE = "en-US-AvaNeural";
const MAX_CACHE_ENTRIES = 64;
const audioCache = new Map<string, Buffer>();

const RATE_LIMIT_WINDOW_MS = 60_000;
const RATE_LIMIT_MAX_REQUESTS = 30;
const rateBuckets = new Map<string, { count: number; resetAt: number }>();

function getClientIp(req: NextRequest): string {
  return (
    req.headers.get("x-forwarded-for")?.split(",")[0]?.trim() ||
    req.headers.get("x-real-ip")?.trim() ||
    "unknown"
  );
}

function isRateLimited(ip: string): boolean {
  const now = Date.now();
  if (rateBuckets.size > 1000) {
    for (const [k, v] of rateBuckets) {
      if (v.resetAt <= now) rateBuckets.delete(k);
    }
  }
  const existing = rateBuckets.get(ip);
  if (!existing || existing.resetAt <= now) {
    rateBuckets.set(ip, { count: 1, resetAt: now + RATE_LIMIT_WINDOW_MS });
    return false;
  }
  existing.count += 1;
  return existing.count > RATE_LIMIT_MAX_REQUESTS;
}

function escapeXmlForSsml(input: string): string {
  return input
    .replace(/&/g, "&amp;")
    .replace(/</g, "&lt;")
    .replace(/>/g, "&gt;")
    .replace(/"/g, "&quot;")
    .replace(/'/g, "&apos;");
}

function sanitizeRate(raw: unknown): string {
  if (typeof raw === "number" && Number.isFinite(raw)) {
    const pct = Math.max(-25, Math.min(25, Math.round((raw - 1) * 100)));
    return `${pct >= 0 ? "+" : ""}${pct}%`;
  }
  if (typeof raw === "string" && /^[+-]?\d{1,2}%$/.test(raw.trim())) {
    return raw.trim().startsWith("+") || raw.trim().startsWith("-")
      ? raw.trim()
      : `+${raw.trim()}`;
  }
  return "-4%";
}

async function synthesizeNeuralMp3(
  text: string,
  voice: string,
  rate: string
): Promise<Buffer> {
  const tts = new MsEdgeTTS();
  await tts.setMetadata(voice, OUTPUT_FORMAT.AUDIO_24KHZ_48KBITRATE_MONO_MP3);
  const safeSsmlText = escapeXmlForSsml(text);

  return await new Promise<Buffer>((resolve, reject) => {
    const timeout = setTimeout(() => {
      try {
        tts.close();
      } catch {
        /* ignore */
      }
      reject(new Error("Neural TTS synthesis timed out"));
    }, 7500);

    try {
      const { audioStream } = tts.toStream(safeSsmlText, { rate });
      const chunks: Buffer[] = [];
      audioStream.on("data", (chunk: Buffer) => {
        chunks.push(Buffer.isBuffer(chunk) ? chunk : Buffer.from(chunk));
      });
      audioStream.on("end", () => {
        clearTimeout(timeout);
        try {
          tts.close();
        } catch {
          /* ignore */
        }
        const combined = Buffer.concat(chunks);
        if (combined.length < 256) {
          reject(new Error("Empty audio returned from neural TTS"));
          return;
        }
        resolve(combined);
      });
      audioStream.on("error", (err: Error) => {
        clearTimeout(timeout);
        try {
          tts.close();
        } catch {
          /* ignore */
        }
        reject(err);
      });
    } catch (err) {
      clearTimeout(timeout);
      reject(err);
    }
  });
}

export async function POST(req: NextRequest) {
  try {
    if (isRateLimited(getClientIp(req))) {
      return NextResponse.json(
        { error: "Too many speech synthesis requests. Please try again shortly." },
        { status: 429 }
      );
    }

    let body: { text?: unknown; voice?: unknown; rate?: unknown };
    try {
      body = (await req.json()) as {
        text?: unknown;
        voice?: unknown;
        rate?: unknown;
      };
    } catch {
      return NextResponse.json(
        { error: "Invalid JSON request body." },
        { status: 400 }
      );
    }

    const rawText = typeof body?.text === "string" ? body.text : "";
    const text = rawText.replace(/\s+/g, " ").trim().slice(0, 1200);

    if (!text) {
      return NextResponse.json(
        { error: "Text is required for speech synthesis." },
        { status: 400 }
      );
    }

    const voice =
      typeof body?.voice === "string" && ALLOWED_VOICES.has(body.voice)
        ? body.voice
        : DEFAULT_VOICE;
    const rate = sanitizeRate(body?.rate);
    const cacheKey = `${voice}|${rate}|${text}`;

    let mp3Buffer = audioCache.get(cacheKey);
    if (!mp3Buffer) {
      mp3Buffer = await synthesizeNeuralMp3(text, voice, rate);
      if (audioCache.size >= MAX_CACHE_ENTRIES) {
        const oldestKey = audioCache.keys().next().value;
        if (oldestKey) audioCache.delete(oldestKey);
      }
      audioCache.set(cacheKey, mp3Buffer);
    }

    return new NextResponse(new Uint8Array(mp3Buffer), {
      status: 200,
      headers: {
        "Content-Type": "audio/mpeg",
        "Content-Length": String(mp3Buffer.byteLength),
        "Cache-Control": "public, max-age=86400, s-maxage=86400",
      },
    });
  } catch (err) {
    console.warn("[POST /api/teacher-tts] fallback triggered:", err);
    return NextResponse.json(
      { error: "Neural voice synthesis temporarily unavailable." },
      { status: 503 }
    );
  }
}
