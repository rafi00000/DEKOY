import type { ReactNode } from "react";
import { StorefrontShell } from "@/components/layout/StorefrontShell";
import { getCategories, getSiteSettings } from "@/services/catalogService";

export default async function StorefrontLayout({
  children,
}: {
  children: ReactNode;
}) {
  const [categories, settings] = await Promise.all([
    getCategories(),
    getSiteSettings(),
  ]);

  return (
    <StorefrontShell categories={categories} settings={settings}>
      {children}
    </StorefrontShell>
  );
}
