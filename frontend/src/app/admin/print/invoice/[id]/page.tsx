import type { Metadata } from "next";
import { notFound, redirect } from "next/navigation";
import { requireAdmin } from "@/lib/auth";
import { getBackendApiUrl, isBackendApiConfigured } from "@/lib/backendApi";
import { getSiteSettings } from "@/services/catalogService";
import { buildCustomerInvoiceData } from "@/lib/invoiceData";
import { CustomerInvoiceDocument } from "@/components/admin/CustomerInvoiceDocument";
import { InvoicePrintController } from "@/components/admin/InvoicePrintController";
import type { AdminOrder } from "@/components/admin/AdminOrdersManager";

export const dynamic = "force-dynamic";

export const metadata: Metadata = {
  title: "DEKOY Invoice",
  robots: { index: false, follow: false },
};

export default async function IsolatedInvoicePrintPage({
  params,
  searchParams,
}: {
  params: Promise<{ id: string }>;
  searchParams: Promise<{ embed?: string; autoprint?: string }>;
}) {
  const admin = await requireAdmin();
  if (!admin) {
    redirect("/admin/login");
  }

  const { id } = await params;
  const query = await searchParams;
  const embedded = query.embed === "1";
  const autoPrint = query.autoprint === "1";

  if (!isBackendApiConfigured() || !admin.backendToken) {
    notFound();
  }

  const [orderRes, settings] = await Promise.all([
    fetch(`${getBackendApiUrl()}/admin/orders/${encodeURIComponent(id)}`, {
      headers: { Authorization: `Bearer ${admin.backendToken}` },
      cache: "no-store",
    }).catch(() => null),
    getSiteSettings().catch(() => null),
  ]);

  if (!orderRes || !orderRes.ok) {
    notFound();
  }

  const order = (await orderRes.json()) as AdminOrder;
  const invoice = buildCustomerInvoiceData(order, settings);

  return (
    <div className={embedded ? "bg-white p-0" : "dekoy-print-page-shell"}>
      <InvoicePrintController
        orderNumber={invoice.orderNumber}
        embedded={embedded}
        autoPrint={autoPrint}
      />
      <main className={embedded ? "bg-white p-0" : "dekoy-print-page-sheet"}>
        <CustomerInvoiceDocument invoice={invoice} />
      </main>
    </div>
  );
}
