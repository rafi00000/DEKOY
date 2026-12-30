import { NextResponse } from "next/server";
import { getBackendApiUrl, isBackendApiConfigured } from "@/lib/backendApi";

export const runtime = "nodejs";

export async function GET(request: Request) {
  if (!isBackendApiConfigured()) {
    return NextResponse.json(
      { message: "Order tracking is currently unavailable." },
      { status: 503 }
    );
  }
  const { searchParams } = new URL(request.url);
  const qs = searchParams.toString();
  const res = await fetch(`${getBackendApiUrl()}/track${qs ? `?${qs}` : ""}`, {
    cache: "no-store",
  });
  const data = await res.json().catch(() => ({ message: "Order not found" }));
  return NextResponse.json(data, { status: res.status });
}
