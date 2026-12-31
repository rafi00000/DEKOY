import { Database } from "lucide-react";
import { requireAdmin } from "@/lib/auth";
import { getBackendApiUrl, isBackendApiConfigured } from "@/lib/backendApi";
import { AdminCustomersManager } from "@/components/admin/AdminCustomersManager";
import { EmptyState } from "@/components/ui/EmptyState";
import type { AdminCustomerRowDTO } from "@/types/customer";

export const dynamic = "force-dynamic";

export default async function AdminCustomersPage() {
  const admin = await requireAdmin();
  if (!isBackendApiConfigured() || !admin?.backendToken) {
    return (
      <EmptyState
        icon={<Database className="size-6" />}
        title="Backend API not connected"
        description="Start your DEKOY backend server and sign in to manage customer accounts."
      />
    );
  }

  let customers: AdminCustomerRowDTO[] = [];
  let total = 0;
  let failed = false;

  try {
    const res = await fetch(`${getBackendApiUrl()}/admin/customers?page=1&limit=20`, {
      headers: { Authorization: `Bearer ${admin.backendToken}` },
      cache: "no-store",
    });
    if (!res.ok) failed = true;
    else {
      const data = await res.json();
      customers = data.customers || [];
      total = data.total || 0;
    }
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

  return <AdminCustomersManager initialCustomers={customers} initialTotal={total} />;
}
