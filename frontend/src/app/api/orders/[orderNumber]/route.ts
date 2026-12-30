import { NextResponse } from "next/server";
import { MockCommerceAdapter } from "@/services/commerce/mockAdapter";

export const runtime = "nodejs";

export async function GET(
  _request: Request,
  context: { params: Promise<{ orderNumber: string }> }
) {
  const { orderNumber } = await context.params;
  const order = await MockCommerceAdapter.getOrder(orderNumber);
  if (!order) {
    return NextResponse.json({ message: "Order not found" }, { status: 404 });
  }
  return NextResponse.json(order);
}
