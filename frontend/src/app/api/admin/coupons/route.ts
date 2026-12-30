import { proxyAdminRequest } from "@/lib/adminProxy";

export const runtime = "nodejs";

export async function GET(request: Request) {
  const { searchParams } = new URL(request.url);
  const qs = searchParams.toString();
  return proxyAdminRequest(qs ? `/admin/coupons?${qs}` : "/admin/coupons");
}

export async function POST(request: Request) {
  const body = await request.json().catch(() => null);
  return proxyAdminRequest("/admin/coupons", {
    method: "POST",
    body,
  });
}
