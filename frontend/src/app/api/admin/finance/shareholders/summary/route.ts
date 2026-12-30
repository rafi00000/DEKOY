import { proxyAdminRequest } from "@/lib/adminProxy";

export const runtime = "nodejs";

export async function GET(request: Request) {
  const { searchParams } = new URL(request.url);
  const qs = searchParams.toString();
  return proxyAdminRequest(
    qs
      ? `/admin/finance/shareholders/summary?${qs}`
      : "/admin/finance/shareholders/summary"
  );
}
