import { NextResponse } from "next/server";
import { getBackendApiUrl, isBackendApiConfigured } from "@/lib/backendApi";
import { attachCustomerSessionCookie } from "@/lib/customerAuth";

export const runtime = "nodejs";

export async function POST(request: Request) {
  if (!isBackendApiConfigured()) {
    return NextResponse.json({ message: "Backend unavailable." }, { status: 503 });
  }
  const body = await request.json().catch(() => null);
  try {
    const res = await fetch(`${getBackendApiUrl()}/customer/auth/register`, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify(body || {}),
      cache: "no-store",
    });
    const data = await res.json().catch(() => ({}));
    if (!res.ok) {
      return NextResponse.json(data, { status: res.status });
    }
    const { token, expiresAt, ...safePayload } = data as {
      token?: string;
      expiresAt?: string;
      [k: string]: unknown;
    };
    const response = NextResponse.json(safePayload, { status: 201 });
    if (token) {
      attachCustomerSessionCookie(response, token, expiresAt);
    }
    return response;
  } catch {
    return NextResponse.json({ message: "Could not complete registration." }, { status: 502 });
  }
}
