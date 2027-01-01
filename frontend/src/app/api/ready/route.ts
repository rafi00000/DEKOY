import { NextResponse } from "next/server";
import { getBackendApiUrl, isBackendApiConfigured } from "@/lib/backendApi";

export const runtime = "nodejs";

export async function GET() {
  if (!isBackendApiConfigured()) {
    return NextResponse.json(
      { status: "not_ready", backend: "not_configured" },
      { status: 503, headers: { "Cache-Control": "no-store" } }
    );
  }

  const started = Date.now();
  try {
    const res = await fetch(`${getBackendApiUrl()}/api/ready`, {
      cache: "no-store",
      signal: AbortSignal.timeout(8000),
    });
    const data = await res.json().catch(() => ({}));
    if (!res.ok) {
      return NextResponse.json(
        { status: "not_ready", backend: "unavailable", detail: data },
        { status: 503, headers: { "Cache-Control": "no-store" } }
      );
    }
    return NextResponse.json(
      {
        status: "ready",
        backend: "connected",
        db: data.db || "connected",
        latencyMs: Date.now() - started,
      },
      { headers: { "Cache-Control": "no-store" } }
    );
  } catch {
    return NextResponse.json(
      { status: "not_ready", backend: "unreachable" },
      { status: 503, headers: { "Cache-Control": "no-store" } }
    );
  }
}
