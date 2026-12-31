import { proxyCustomerRequest } from "@/lib/customerAuth";

export const runtime = "nodejs";

export async function PATCH(
  request: Request,
  context: { params: Promise<{ addressId: string }> }
) {
  const { addressId } = await context.params;
  const body = await request.json().catch(() => ({}));
  return proxyCustomerRequest(`/customer/addresses/${encodeURIComponent(addressId)}`, {
    method: "PATCH",
    body,
  });
}

export async function DELETE(
  _request: Request,
  context: { params: Promise<{ addressId: string }> }
) {
  const { addressId } = await context.params;
  return proxyCustomerRequest(`/customer/addresses/${encodeURIComponent(addressId)}`, {
    method: "DELETE",
  });
}
