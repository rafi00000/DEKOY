import { NextResponse } from "next/server";
import { getBackendApiUrl, isBackendApiConfigured } from "@/lib/backendApi";
import {
  attachCustomerSessionCookie,
  clearCustomerSessionCookie,
  getCustomerSessionToken,
} from "@/lib/customerAuth";

export const runtime = "nodejs";

export async function POST(request: Request) {
  if (!isBackendApiConfigured()) {
    return NextResponse.json({ message: "Backend unavailable." }, { status: 503 });
  }
  const token = await getCustomerSessionToken();
  if (!token) return NextResponse.json({ message: "Unauthorized" }, { status: 401 });
  const body = await request.json().catch(() => ({}));

  const res = await fetch(`${getBackendApiUrl()}/customer/auth/logout-all`, {
    method: "POST",
    headers: {
      "Content-Type": "application/json",
      Authorization: `Bearer ${token}`,
    },
    body: JSON.stringify(body),
    cache: "no-store",
  });
  const data = await res.json().catch(() => ({}));
  if (!res.ok) return NextResponse.json(data, { status: res.status });

  const { token: freshToken, expiresAt, ...rest } = data as {
    token?: string;
    expiresAt?: string;
    [k: string]: unknown;
  };
  const response = NextResponse.json(rest);
  if (freshToken) {
    return attachCustomerSessionCookie(response, freshToken, expiresAt);
  }
  return clearCustomerSessionCookie(response);
}
