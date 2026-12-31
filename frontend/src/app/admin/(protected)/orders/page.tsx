import { Database } from "lucide-react";
import { requireAdmin } from "@/lib/auth";
import { getBackendApiUrl, isBackendApiConfigured } from "@/lib/backendApi";
import { getSiteSettings } from "@/services/catalogService";
import { AdminOrdersManager, type AdminOrder } from "@/components/admin/AdminOrdersManager";
import { EmptyState } from "@/components/ui/EmptyState";
import type { SiteSettingsDTO } from "@/types/storefront";

export const dynamic = "force-dynamic";

const groupLabels = new Map([
  ["pending", "Pending"], ["confirmed", "Confirmed and awaiting shipment"],
  ["shipped", "Shipped"], ["delivered", "Delivered"], ["cancelled", "Cancelled"], ["returned", "Returned"],
]);

export default async function AdminOrdersPage({ searchParams }: {
  searchParams: Promise<Record<string, string | string[] | undefined>>;
}) {
  const admin = await requireAdmin();
  const query = await searchParams;
  if (!isBackendApiConfigured() || !admin?.backendToken) {
    return (
      <EmptyState
        icon={<Database className="size-6" />}
        title="Backend API not connected"
        description="Start your DEKOY backend server and sign in to view and manage COD orders."
      />
    );
  }

  let orders: AdminOrder[] = [];
  let selectedOrder: AdminOrder | null = null;
  let scope: { label: string; page: number; total: number; totalPages: number; query: string } | undefined;
  let siteSettings: SiteSettingsDTO | null = null;
  let failed = false;
  const group = typeof query.group === "string" ? query.group : "";
  const label = query.outstandingCod === "1" ? "Outstanding COD payments" : groupLabels.get(group);
  const selectedId = typeof query.order === "string" && /^[a-f0-9]{24}$/i.test(query.order) ? query.order : "";
  const params = new URLSearchParams();
  if (label) {
    if (query.outstandingCod === "1") params.set("outstandingCod", "1");
    else params.set("group", group);
    if (query.preset === "custom" && typeof query.from === "string" && typeof query.to === "string") {
      params.set("preset", "custom");
      params.set("from", query.from);
      params.set("to", query.to);
    }
  }
  const requestParams = new URLSearchParams(params);
  if (label) {
    requestParams.set("paginated", "1");
    requestParams.set("limit", "20");
    requestParams.set("page", typeof query.page === "string" ? query.page : "1");
  }
  const backend = getBackendApiUrl();
  const auth = { headers: { Authorization: `Bearer ${admin.backendToken}` }, cache: "no-store" as const };

  try {
    const [res, settings, detail] = await Promise.all([
      fetch(`${backend}/admin/orders?${requestParams}`, auth),
      getSiteSettings().catch(() => null),
      selectedId ? fetch(`${backend}/admin/orders/${selectedId}`, auth).catch(() => null) : null,
    ]);
    siteSettings = settings;
    if (!res.ok) failed = true;
    else if (label) {
      const result = await res.json();
      orders = result.items;
      const dates = params.has("from") ? ` · ${params.get("from")} to ${params.get("to")}` : "";
      scope = { label: label + dates, page: result.page, total: result.total, totalPages: result.totalPages, query: params.toString() };
    } else {
      orders = await res.json();
    }
    if (detail?.ok) selectedOrder = await detail.json();
  } catch {
    failed = true;
  }

  if (failed) {
    return (
      <EmptyState
        icon={<Database className="size-6" />}
        title="Could not reach DEKOY backend"
        description="Verify the backend server is running and connected to MongoDB."
      />
    );
  }

  return <AdminOrdersManager key={`${requestParams}:${selectedId}`} initialOrders={orders}
    siteSettings={siteSettings} initialSelected={selectedOrder} scope={scope} />;
}
