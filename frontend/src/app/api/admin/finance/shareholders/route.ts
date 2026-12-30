import { proxyAdminRequest } from "@/lib/adminProxy";

export const runtime = "nodejs";

export async function GET() {
  return proxyAdminRequest("/admin/finance/shareholders");
}

export async function POST(request: Request) {
  const body = await request.json().catch(() => null);
  return proxyAdminRequest("/admin/finance/shareholders", {
    method: "POST",
    body,
  });
}
