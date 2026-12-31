import { proxyCustomerRequest } from "@/lib/customerAuth";

export const runtime = "nodejs";

export async function GET(request: Request) {
  const { searchParams } = new URL(request.url);
  const qs = searchParams.toString();
  return proxyCustomerRequest(`/customer/orders${qs ? `?${qs}` : ""}`);
}
