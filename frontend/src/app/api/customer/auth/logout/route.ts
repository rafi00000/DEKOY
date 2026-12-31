import { NextResponse } from "next/server";
import { getBackendApiUrl, isBackendApiConfigured } from "@/lib/backendApi";
import {
  clearCustomerSessionCookie,
  getCustomerSessionToken,
} from "@/lib/customerAuth";

export const runtime = "nodejs";

export async function POST() {
  const token = await getCustomerSessionToken();
  if (token && isBackendApiConfigured()) {
    await fetch(`${getBackendApiUrl()}/customer/auth/logout`, {
      method: "POST",
      headers: { Authorization: `Bearer ${token}` },
      cache: "no-store",
    }).catch(() => {});
  }
  const response = NextResponse.json({ ok: true });
  return clearCustomerSessionCookie(response);
}
