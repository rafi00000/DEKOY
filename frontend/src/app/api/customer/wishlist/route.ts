import { proxyCustomerRequest } from "@/lib/customerAuth";

export const runtime = "nodejs";

export async function GET() {
  return proxyCustomerRequest("/customer/wishlist");
}
