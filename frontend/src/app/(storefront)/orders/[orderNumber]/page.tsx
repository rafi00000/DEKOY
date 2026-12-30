import type { Metadata } from "next";
import { OrderConfirmationView } from "@/components/checkout/OrderConfirmationView";
import { MockCommerceAdapter } from "@/services/commerce/mockAdapter";

export const metadata: Metadata = {
  title: "Order Confirmation",
  robots: { index: false, follow: false },
};

export default async function OrderConfirmationPage({
  params,
}: {
  params: Promise<{ orderNumber: string }>;
}) {
  const { orderNumber } = await params;
  const decoded = decodeURIComponent(orderNumber);
  const order = await MockCommerceAdapter.getOrder(decoded);

  return <OrderConfirmationView initialOrder={order} orderNumber={decoded} />;
}
