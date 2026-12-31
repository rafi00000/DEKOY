import { NextResponse } from "next/server";
import {
  getCurrentCustomerServer,
  clearCustomerSessionCookie,
  getCustomerSessionToken,
} from "@/lib/customerAuth";

export const runtime = "nodejs";

export async function GET() {
  const hadToken = Boolean(await getCustomerSessionToken());
  const session = await getCurrentCustomerServer();
  if (!session) {
    const res = NextResponse.json({ authenticated: false, customer: null });
    res.headers.set("Cache-Control", "no-store");
    if (hadToken) clearCustomerSessionCookie(res);
    return res;
  }
  const res = NextResponse.json({
    authenticated: true,
    customer: session.customer,
    overview: session.overview,
    emailProviderConfigured: session.emailProviderConfigured,
  });
  res.headers.set("Cache-Control", "no-store");
  return res;
}
