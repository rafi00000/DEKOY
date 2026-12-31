import type { Metadata } from "next";
import { notFound, redirect } from "next/navigation";
import { getBackendApiUrl, isBackendApiConfigured } from "@/lib/backendApi";
import { getCustomerSessionToken } from "@/lib/customerAuth";
import { buildCustomerInvoiceData } from "@/lib/invoiceData";
import { CustomerInvoiceDocument } from "@/components/admin/CustomerInvoiceDocument";
import { InvoicePrintController } from "@/components/admin/InvoicePrintController";
import type { AdminOrder } from "@/components/admin/AdminOrdersManager";
import type { SiteSettingsDTO } from "@/types/storefront";

export const dynamic = "force-dynamic";

export const metadata: Metadata = {
  title: "DEKOY Customer Invoice",
  robots: { index: false, follow: false },
};

export default async function CustomerIsolatedInvoicePage({
  params,
}: {
  params: Promise<{ orderNumber: string }>;
}) {
  const token = await getCustomerSessionToken();
  const { orderNumber } = await params;
  const decoded = decodeURIComponent(orderNumber);

  if (!token) {
    redirect(`/login?next=${encodeURIComponent(`/account/orders/${decoded}`)}`);
  }
  if (!isBackendApiConfigured()) {
    notFound();
  }

  const res = await fetch(
    `${getBackendApiUrl()}/customer/orders/${encodeURIComponent(decoded)}/invoice`,
    {
      headers: { Authorization: `Bearer ${token}` },
      cache: "no-store",
    }
  ).catch(() => null);

  if (!res || !res.ok) {
    notFound();
  }

  const payload = (await res.json()) as {
    order: AdminOrder;
    settings?: SiteSettingsDTO | null;
  };
  const invoice = buildCustomerInvoiceData(payload.order, payload.settings);

  return (
    <div className="dekoy-print-page-shell">
      <InvoicePrintController
        orderNumber={invoice.orderNumber}
        embedded={false}
        autoPrint={false}
      />
      <main className="dekoy-print-page-sheet">
        <CustomerInvoiceDocument invoice={invoice} />
      </main>
    </div>
  );
}
