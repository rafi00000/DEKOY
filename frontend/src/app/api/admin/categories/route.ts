import { proxyAdminRequest } from "@/lib/adminProxy";

export const runtime = "nodejs";

export async function GET() {
  return proxyAdminRequest("/admin/categories");
}

export async function POST(request: Request) {
  const body = await request.json().catch(() => null);
  return proxyAdminRequest("/admin/categories", {
    method: "POST",
    body,
    revalidateCatalog: true,
  });
}
