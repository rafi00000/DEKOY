import { proxyAdminRequest } from "@/lib/adminProxy";

export const runtime = "nodejs";

export async function GET() {
  return proxyAdminRequest("/admin/collections");
}

export async function POST(request: Request) {
  const body = await request.json().catch(() => null);
  return proxyAdminRequest("/admin/collections", {
    method: "POST",
    body,
    revalidateCatalog: true,
  });
}
