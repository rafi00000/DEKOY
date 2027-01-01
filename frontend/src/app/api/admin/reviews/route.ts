import { proxyAdminRequest } from "@/lib/adminProxy";

export async function GET(request: Request) {
  return proxyAdminRequest(`/admin/reviews?${new URL(request.url).searchParams}`);
}
