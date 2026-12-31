import { proxyCustomerRequest } from "@/lib/customerAuth";

export const runtime = "nodejs";

export async function GET() {
  return proxyCustomerRequest("/customer/returns");
}

export async function POST(request: Request) {
  const body = await request.json().catch(() => ({}));
  return proxyCustomerRequest("/customer/returns", { method: "POST", body });
}
