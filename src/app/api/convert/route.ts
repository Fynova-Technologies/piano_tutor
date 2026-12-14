// app/api/convert/route.ts
export const runtime = "nodejs";
export const dynamic = "force-dynamic";

import { NextRequest, NextResponse } from "next/server";
import { writeFile, readFile, mkdir, rm, readdir } from "fs/promises";
import { existsSync } from "fs";
import { execFile } from "child_process";
import { promisify } from "util";
import path from "path";
import { v4 as uuidv4 } from "uuid";
import AdmZip from "adm-zip";
import { createServerSupabase } from "@/lib/supabase/server";

const execFileAsync = promisify(execFile);

const MAX_FILE_SIZE_BYTES = 10 * 1024 * 1024;
const MIME_TO_EXT: Record<string, string> = {
  "image/png": ".png",
  "image/jpeg": ".jpg",
  "application/pdf": ".pdf",
};

function detectMagicMime(buffer: Buffer): "image/png" | "image/jpeg" | "application/pdf" | null {
  if (
    buffer.length >= 8 &&
    buffer[0] === 0x89 &&
    buffer[1] === 0x50 &&
    buffer[2] === 0x4e &&
    buffer[3] === 0x47 &&
    buffer[4] === 0x0d &&
    buffer[5] === 0x0a &&
    buffer[6] === 0x1a &&
    buffer[7] === 0x0a
  ) {
    return "image/png";
  }

  if (
    buffer.length >= 3 &&
    buffer[0] === 0xff &&
    buffer[1] === 0xd8 &&
    buffer[2] === 0xff
  ) {
    return "image/jpeg";
  }

  if (buffer.length >= 5 && buffer.subarray(0, 5).toString("ascii") === "%PDF-") {
    return "application/pdf";
  }

  return null;
}

async function ensureTempDirs() {
  const dirs = ["/tmp/omr-uploads", "/tmp/omr-output"];
  for (const dir of dirs) {
    if (!existsSync(dir)) {
      await mkdir(dir, { recursive: true });
    }
  }
}

export async function POST(request: NextRequest) {
  const startTime = Date.now();
  const sessionId = uuidv4();

  let uploadPath = "";
  let outputDir = "";

  try {
    const supabase = await createServerSupabase();
    const {
      data: { user },
      error: authError,
    } = await supabase.auth.getUser();

    if (authError || !user) {
      return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
    }

    await ensureTempDirs();

    const formData = await request.formData();
    const fileEntry = formData.get("file");

    if (!(fileEntry instanceof File)) {
      return NextResponse.json({ error: "No file uploaded" }, { status: 400 });
    }

    const normalizedMime =
      fileEntry.type === "image/jpg" ? "image/jpeg" : fileEntry.type;
    if (!MIME_TO_EXT[normalizedMime]) {
      return NextResponse.json(
        { error: "Invalid file type. Only PNG, JPG, and PDF are supported." },
        { status: 400 }
      );
    }

    if (fileEntry.size <= 0 || fileEntry.size > MAX_FILE_SIZE_BYTES) {
      return NextResponse.json(
        { error: "File size must be between 1 byte and 10MB" },
        { status: 400 }
      );
    }

    const bytes = await fileEntry.arrayBuffer();
    const buffer = Buffer.from(bytes);

    const detectedMime = detectMagicMime(buffer);
    if (!detectedMime || detectedMime !== normalizedMime) {
      return NextResponse.json(
        { error: "File contents do not match a valid PNG, JPEG, or PDF file." },
        { status: 400 }
      );
    }

    const fileExt = MIME_TO_EXT[detectedMime];
    uploadPath = `/tmp/omr-uploads/${sessionId}${fileExt}`;
    outputDir = `/tmp/omr-output/${sessionId}`;

    await writeFile(uploadPath, buffer);
    await mkdir(outputDir, { recursive: true });

    try {
      const { stdout, stderr } = await execFileAsync(
        "/opt/audiveris/bin/Audiveris",
        ["-batch", "-export", uploadPath, "-output", outputDir],
        { timeout: 120000 }
      );

      if (stdout) console.log("Audiveris stdout:", stdout);
      if (stderr) console.error("Audiveris stderr:", stderr);
    } catch (execError: unknown) {
      console.error("Audiveris execution error:", execError);
      const errMsg = execError instanceof Error ? execError.message : "";
      const errStderr =
        typeof (execError as { stderr?: unknown })?.stderr === "string"
          ? (execError as { stderr: string }).stderr
          : "";

      if (`${errMsg}\n${errStderr}`.toLowerCase().includes("interline")) {
        return NextResponse.json(
          {
            error:
              "Image resolution too low. Please upload an image with at least 300 DPI.",
          },
          { status: 422 }
        );
      }

      return NextResponse.json(
        {
          error:
            "Audiveris processing failed. Ensure the image contains valid sheet music.",
        },
        { status: 500 }
      );
    }

    const outputFiles = await readdir(outputDir, { recursive: true });
    const musicxmlFile = outputFiles.find(
      (f) => f.toString().endsWith(".mxl") || f.toString().endsWith(".xml")
    );

    if (!musicxmlFile) {
      return NextResponse.json(
        {
          error:
            "No MusicXML file generated. The image may not contain valid sheet music.",
        },
        { status: 422 }
      );
    }

    const resolvedOutputRoot = path.resolve(outputDir);
    const musicxmlPath = path.resolve(outputDir, musicxmlFile.toString());
    if (!musicxmlPath.startsWith(resolvedOutputRoot + path.sep)) {
      return NextResponse.json(
        { error: "Invalid MusicXML output path" },
        { status: 500 }
      );
    }

    let musicxmlContent: string;

    if (musicxmlFile.toString().endsWith(".mxl")) {
      const zip = new AdmZip(musicxmlPath);
      const zipEntries = zip.getEntries();

      const xmlEntry = zipEntries.find(
        (entry) =>
          entry.entryName.endsWith(".xml") && !entry.entryName.includes("META-INF")
      );

      if (!xmlEntry) {
        return NextResponse.json(
          { error: "Failed to extract MusicXML from .mxl file" },
          { status: 500 }
        );
      }

      musicxmlContent = zip.readAsText(xmlEntry);
    } else {
      musicxmlContent = await readFile(musicxmlPath, "utf-8");
    }

    const processingTime = ((Date.now() - startTime) / 1000).toFixed(2);

    return NextResponse.json({
      success: true,
      musicxml: musicxmlContent,
      filename: path.basename(musicxmlFile.toString()),
      processingTime,
      originalFile: fileEntry.name,
    });
  } catch (error) {
    console.error("Server error in /api/convert:", error);
    return NextResponse.json(
      { error: "Internal server error" },
      { status: 500 }
    );
  } finally {
    if (uploadPath) {
      await rm(uploadPath, { force: true }).catch(() => {});
    }
    if (outputDir) {
      await rm(outputDir, { recursive: true, force: true }).catch(() => {});
    }
  }
}
