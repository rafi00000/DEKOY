import { proxyCustomerRequest } from "@/lib/customerAuth";

export async function POST(request: Request) {
  const body = await request.json().catch(() => null);
  return proxyCustomerRequest("/customer/reviews", { method:"POST", body });
}
