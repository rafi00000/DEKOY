import { Database } from "lucide-react";
import { requireAdmin } from "@/lib/auth";
import { isBackendApiConfigured } from "@/lib/backendApi";
import { isDatabaseConfigured } from "@/lib/mongodb";
import { getAdminHeroData } from "@/services/heroService";
import { AdminHeroManager } from "@/components/admin/AdminHeroManager";
import { EmptyState } from "@/components/ui/EmptyState";

export const dynamic = "force-dynamic";

export default async function AdminHeroPage() {
  const admin = await requireAdmin();
  const canConnect =
    (isBackendApiConfigured() && Boolean(admin?.backendToken)) ||
    isDatabaseConfigured();

  if (!canConnect) {
    return (
      <EmptyState
        icon={<Database className="size-6" />}
        title="Backend API or MongoDB not configured"
        description="Start your DEKOY backend server (NEXT_PUBLIC_API_URL=http://localhost:5050) and sign in to manage hero slides, drafts, and auto-slide settings."
      />
    );
  }

  let data: Awaited<ReturnType<typeof getAdminHeroData>> | null = null;
  try {
    data = await getAdminHeroData(admin?.backendToken);
  } catch {
    data = null;
  }

  if (!data) {
    return (
      <EmptyState
        icon={<Database className="size-6" />}
        title="Could not reach DEKOY backend"
        description="Make sure the backend server is running and connected to MongoDB."
      />
    );
  }

  return <AdminHeroManager initialSlides={data.slides} initialSettings={data.settings} />;
}
