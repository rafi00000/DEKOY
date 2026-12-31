import { proxyCustomerRequest } from "@/lib/customerAuth";

export const runtime = "nodejs";

export async function POST(
  _request: Request,
  context: { params: Promise<{ addressId: string }> }
) {
  const { addressId } = await context.params;
  return proxyCustomerRequest(`/customer/addresses/${encodeURIComponent(addressId)}/default`, {
    method: "POST",
    body: {},
  });
}
