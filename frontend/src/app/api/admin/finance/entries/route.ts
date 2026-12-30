import { proxyAdminRequest } from "@/lib/adminProxy";

export const runtime = "nodejs";

export async function GET(request: Request) {
  const { searchParams } = new URL(request.url);
  const qs = searchParams.toString();
  return proxyAdminRequest(
    qs ? `/admin/finance/entries?${qs}` : "/admin/finance/entries"
  );
}

export async function POST(request: Request) {
  const body = await request.json().catch(() => null);
  return proxyAdminRequest("/admin/finance/entries", {
    method: "POST",
    body,
  });
}
