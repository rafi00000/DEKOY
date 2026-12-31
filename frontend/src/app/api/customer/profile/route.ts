import { proxyCustomerRequest } from "@/lib/customerAuth";

export const runtime = "nodejs";

export async function PATCH(request: Request) {
  const body = await request.json().catch(() => ({}));
  return proxyCustomerRequest("/customer/profile", { method: "PATCH", body });
}
