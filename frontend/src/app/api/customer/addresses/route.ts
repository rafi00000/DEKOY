import { proxyCustomerRequest } from "@/lib/customerAuth";

export const runtime = "nodejs";

export async function GET() {
  return proxyCustomerRequest("/customer/addresses");
}

export async function POST(request: Request) {
  const body = await request.json().catch(() => ({}));
  return proxyCustomerRequest("/customer/addresses", { method: "POST", body });
}
