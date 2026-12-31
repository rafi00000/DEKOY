import { proxyCustomerRequest } from "@/lib/customerAuth";

export const runtime = "nodejs";

export async function POST(request: Request) {
  const body = await request.json().catch(() => ({}));
  return proxyCustomerRequest("/customer/wishlist/toggle", { method: "POST", body });
}
