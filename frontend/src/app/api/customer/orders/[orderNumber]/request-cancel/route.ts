import { proxyCustomerRequest } from "@/lib/customerAuth";

export const runtime = "nodejs";

export async function POST(
  request: Request,
  context: { params: Promise<{ orderNumber: string }> }
) {
  const { orderNumber } = await context.params;
  const body = await request.json().catch(() => ({}));
  return proxyCustomerRequest(
    `/customer/orders/${encodeURIComponent(orderNumber)}/request-cancel`,
    { method: "POST", body }
  );
}
