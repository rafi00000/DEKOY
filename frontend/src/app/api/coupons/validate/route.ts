import { NextResponse } from "next/server";
import { getBackendApiUrl, isBackendApiConfigured } from "@/lib/backendApi";

export const runtime = "nodejs";

export async function POST(request: Request) {
  const body = await request.json().catch(() => null);
  if (!isBackendApiConfigured()) {
    return NextResponse.json(
      { valid: false, message: "Coupon validation requires the live backend." },
      { status: 503 }
    );
  }
  const res = await fetch(`${getBackendApiUrl()}/coupons/validate`, {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify(body ?? {}),
    cache: "no-store",
  });
  const data = await res.json().catch(() => ({ valid: false }));
  return NextResponse.json(data, { status: res.status });
}
