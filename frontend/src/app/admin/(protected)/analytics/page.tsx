import { AdminAnalyticsView } from "@/components/admin/AdminAnalyticsView";

export const dynamic = "force-dynamic";

export default async function AdminAnalyticsPage({ searchParams }: {
  searchParams: Promise<{ preset?: string | string[]; from?: string | string[]; to?: string | string[] }>;
}) {
  const { preset, from, to } = await searchParams;
  const initialRange = preset === "custom" && typeof from === "string" && typeof to === "string"
    ? { preset: "custom" as const, from, to }
    : undefined;
  return <AdminAnalyticsView key={initialRange ? `${from}:${to}` : "default"} initialRange={initialRange} />;
}
