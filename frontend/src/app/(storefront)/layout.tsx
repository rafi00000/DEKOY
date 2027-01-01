import type { Metadata } from "next";
import type { ReactNode } from "react";
import { StorefrontShell } from "@/components/layout/StorefrontShell";
import { getCategories, getSiteSettings } from "@/services/catalogService";

export const dynamic = "force-dynamic";

export async function generateMetadata(): Promise<Metadata> {
  const settings = await getSiteSettings();
  const title = settings.storefrontContent?.siteTitle?.trim();
  const description = settings.storefrontContent?.siteDescription?.trim();
  if (!title && !description) return {};
  return {
    ...(title ? { title: { default: title, template: `%s — ${settings.storeName || "DEKOY"}` } } : {}),
    ...(description ? { description } : {}),
    openGraph: {
      type: "website", siteName: settings.storeName || "DEKOY",
      ...(title ? { title } : {}), ...(description ? { description } : {}),
    },
  };
}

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
