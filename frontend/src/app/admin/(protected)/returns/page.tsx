import { AdminReturnsManager } from "@/components/admin/AdminReturnsManager";

export const dynamic = "force-dynamic";

export default async function AdminReturnsPage({ searchParams }: {
  searchParams: Promise<{ status?: string | string[] }>;
}) {
  const { status } = await searchParams;
  const initialStatus = status === "open" ? "open" : "";
  return <AdminReturnsManager key={initialStatus} initialStatus={initialStatus} />;
}
