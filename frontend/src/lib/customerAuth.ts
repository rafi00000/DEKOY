import { cookies } from "next/headers";
import { NextResponse } from "next/server";
import { getBackendApiUrl, isBackendApiConfigured } from "@/lib/backendApi";
import type {
  CustomerOverviewDTO,
  CustomerProfileDTO,
} from "@/types/customer";

export const CUSTOMER_COOKIE_NAME = "dekoy_customer_session";
const COOKIE_MAX_AGE_SEC = 14 * 24 * 60 * 60;

export async function getCustomerSessionToken(): Promise<string | null> {
  const store = await cookies();
  return store.get(CUSTOMER_COOKIE_NAME)?.value || null;
}

export function attachCustomerSessionCookie(
  response: NextResponse,
  token: string,
  expiresAtIso?: string
): NextResponse {
  const expires = expiresAtIso ? new Date(expiresAtIso) : undefined;
  response.cookies.set(CUSTOMER_COOKIE_NAME, token, {
    httpOnly: true,
    sameSite: "lax",
    secure: process.env.NODE_ENV === "production",
    path: "/",
    maxAge: COOKIE_MAX_AGE_SEC,
    ...(expires && !Number.isNaN(expires.getTime()) ? { expires } : {}),
  });
  return response;
}

export function clearCustomerSessionCookie(response: NextResponse): NextResponse {
  response.cookies.set(CUSTOMER_COOKIE_NAME, "", {
    httpOnly: true,
    sameSite: "lax",
    secure: process.env.NODE_ENV === "production",
    path: "/",
    maxAge: 0,
  });
  return response;
}

export async function getCurrentCustomerServer(): Promise<{
  customer: CustomerProfileDTO;
  overview: CustomerOverviewDTO;
  emailProviderConfigured: boolean;
} | null> {
  if (!isBackendApiConfigured()) return null;
  const token = await getCustomerSessionToken();
  if (!token) return null;

  try {
    const res = await fetch(`${getBackendApiUrl()}/customer/auth/me`, {
      headers: { Authorization: `Bearer ${token}` },
      cache: "no-store",
    });
    if (!res.ok) return null;
    const data = await res.json();
    if (!data?.customer) return null;
    return {
      customer: data.customer as CustomerProfileDTO,
      overview: data.overview as CustomerOverviewDTO,
      emailProviderConfigured: Boolean(data.emailProviderConfigured),
    };
  } catch {
    return null;
  }
}

export async function proxyCustomerRequest(
  backendPath: string,
  options: {
    method?: "GET" | "POST" | "PATCH" | "PUT" | "DELETE";
    body?: unknown;
    requireAuth?: boolean;
  } = {}
): Promise<NextResponse> {
  if (!isBackendApiConfigured()) {
    return NextResponse.json(
      { message: "DEKOY backend service is unavailable." },
      { status: 503 }
    );
  }

  const token = await getCustomerSessionToken();
  if (options.requireAuth !== false && !token) {
    return NextResponse.json(
      { message: "Please sign in to continue." },
      { status: 401 }
    );
  }

  const headers: Record<string, string> = {};
  if (token) headers.Authorization = `Bearer ${token}`;
  if (options.body !== undefined) headers["Content-Type"] = "application/json";

  try {
    const res = await fetch(`${getBackendApiUrl()}${backendPath}`, {
      method: options.method || "GET",
      headers,
      body: options.body !== undefined ? JSON.stringify(options.body) : undefined,
      cache: "no-store",
    });
    const data = await res.json().catch(() => ({}));
    const out = NextResponse.json(data, { status: res.status });
    out.headers.set("Cache-Control", "no-store");
    return out;
  } catch {
    return NextResponse.json(
      { message: "Could not reach DEKOY server." },
      { status: 502 }
    );
  }
}
