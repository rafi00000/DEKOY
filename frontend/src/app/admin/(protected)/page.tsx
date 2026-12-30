import { Database } from "lucide-react";
import { requireAdmin } from "@/lib/auth";
import { getBackendApiUrl, isBackendApiConfigured } from "@/lib/backendApi";
import {
  AdminOverviewClient,
  type OverviewPayload,
} from "@/components/admin/AdminOverviewClient";
import { EmptyState } from "@/components/ui/EmptyState";

export const dynamic = "force-dynamic";

export default async function AdminDashboardPage() {
  const admin = await requireAdmin();
  if (!isBackendApiConfigured() || !admin?.backendToken) {
    return (
      <EmptyState
        icon={<Database className="size-6" />}
        title="Backend API not connected"
        description="Make sure NEXT_PUBLIC_API_URL is set and the DEKOY backend is running."
      />
    );
  }

  let overview: OverviewPayload | null = null;
  try {
    const res = await fetch(`${getBackendApiUrl()}/admin/overview?preset=30d`, {
      headers: { Authorization: `Bearer ${admin.backendToken}` },
      cache: "no-store",
    });
    if (res.ok) overview = (await res.json()) as OverviewPayload;
  } catch {
    overview = null;
  }

  if (!overview) {
    return (
      <EmptyState
        icon={<Database className="size-6" />}
        title="Could not load business overview"
        description="Restart your backend server so the new /admin/overview endpoint is active."
      />
    );
  }

  return <AdminOverviewClient initialData={overview} />;
}
