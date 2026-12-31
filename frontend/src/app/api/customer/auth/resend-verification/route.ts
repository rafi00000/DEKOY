import { proxyCustomerRequest } from "@/lib/customerAuth";

export const runtime = "nodejs";

export async function POST() {
  return proxyCustomerRequest("/customer/auth/resend-verification", {
    method: "POST",
    body: {},
  });
}
