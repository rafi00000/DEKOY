import { proxyCustomerRequest } from "@/lib/customerAuth";

export const runtime = "nodejs";

export async function GET(
  _request: Request,
  context: { params: Promise<{ orderNumber: string }> }
) {
  const { orderNumber } = await context.params;
  return proxyCustomerRequest(`/customer/orders/${encodeURIComponent(orderNumber)}/invoice`);
}
