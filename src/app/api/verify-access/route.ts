import { NextRequest, NextResponse } from "next/server";

export async function POST(request: NextRequest) {
  let body: { deviceId?: unknown };
  try {
    body = await request.json();
  } catch {
    return NextResponse.json({ authorized: false }, { status: 400 });
  }

  const deviceId = typeof body?.deviceId === "string" ? body.deviceId.trim() : "";
  if (!deviceId) {
    return NextResponse.json({ authorized: false }, { status: 400 });
  }

  const ip =
    request.headers.get("x-forwarded-for")?.split(",")[0]?.trim() ??
    request.headers.get("x-real-ip")?.trim() ??
    "";

  const allowedIPs = (process.env.ALLOWED_IP_ADDRESSES || "")
    .split(",")
    .map((s) => s.trim())
    .filter(Boolean);
  const allowedDevices = (process.env.ALLOWED_DEVICES || "")
    .split(",")
    .map((s) => s.trim())
    .filter(Boolean);

  const authorized =
    Boolean(ip) &&
    allowedIPs.includes(ip) &&
    allowedDevices.includes(deviceId);

  return NextResponse.json({ authorized });
}
