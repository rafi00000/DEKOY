import type { Metadata } from "next";
import { OrderConfirmationView } from "@/components/checkout/OrderConfirmationView";
import { getBackendApiUrl, isBackendApiConfigured } from "@/lib/backendApi";
import type { OrderReceiptDTO } from "@/services/commerce/types";

export const metadata: Metadata = {
  title: "Order Placed Successfully",
  robots: { index: false, follow: false },
};

export default async function OrderConfirmationPage({
  params,
  searchParams,
}: {
  params: Promise<{ orderNumber: string }>;
  searchParams: Promise<{ token?: string }>;
}) {
  const { orderNumber } = await params;
  const { token } = await searchParams;
  const decoded = decodeURIComponent(orderNumber);

  let order: OrderReceiptDTO | null = null;
  if (token && isBackendApiConfigured()) {
    try {
      const res = await fetch(
        `${getBackendApiUrl()}/orders/${encodeURIComponent(decoded)}?token=${encodeURIComponent(token)}`,
        { cache: "no-store" }
      );
      if (res.ok) order = (await res.json()) as OrderReceiptDTO;
    } catch {
      order = null;
    }
  }

  return <OrderConfirmationView initialOrder={order} orderNumber={decoded} />;
}
