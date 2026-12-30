import { NextResponse } from "next/server";
import { getBackendApiUrl, isBackendApiConfigured } from "@/lib/backendApi";
import { MockCommerceAdapter } from "@/services/commerce/mockAdapter";

export const runtime = "nodejs";

export async function GET(
  request: Request,
  context: { params: Promise<{ orderNumber: string }> }
) {
  const { orderNumber } = await context.params;
  const { searchParams } = new URL(request.url);
  const qs = searchParams.toString();

  if (isBackendApiConfigured()) {
    const res = await fetch(
      `${getBackendApiUrl()}/orders/${encodeURIComponent(orderNumber)}${qs ? `?${qs}` : ""}`,
      { cache: "no-store" }
    );
    const data = await res.json().catch(() => ({ message: "Order not found" }));
    return NextResponse.json(data, { status: res.status });
  }

  const order = await MockCommerceAdapter.getOrder(orderNumber);
  if (!order) {
    return NextResponse.json({ message: "Order not found" }, { status: 404 });
  }
  return NextResponse.json(order);
}
