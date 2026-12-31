import { AdminInventoryManager } from "@/components/admin/AdminInventoryManager";

export const dynamic = "force-dynamic";

export default async function AdminInventoryPage({ searchParams }: {
  searchParams: Promise<{ health?: string | string[] }>;
}) {
  const { health } = await searchParams;
  const initialHealth = health === "low" || health === "out" || health === "missing-cost" ? health : "all";
  return <AdminInventoryManager key={initialHealth} initialHealth={initialHealth} />;
}
