import type { ReactNode } from "react";
import { AnnouncementBar } from "@/components/layout/AnnouncementBar";
import { Header } from "@/components/layout/Header";
import { Footer } from "@/components/layout/Footer";
import { StoreEpochGuard } from "@/components/layout/StoreEpochGuard";
import { LazyCartDrawer } from "@/features/cart/LazyCartDrawer";
import type { CategoryDTO, SiteSettingsDTO } from "@/types/storefront";

export function StorefrontShell({
  categories,
  settings,
  children,
}: {
  categories: CategoryDTO[];
  settings: SiteSettingsDTO;
  children: ReactNode;
}) {
  return (
    <>
      <StoreEpochGuard storeEpoch={settings.storeEpoch ?? 1} />
      <AnnouncementBar
        enabled={settings.announcementEnabled}
        text={settings.announcementText}
        href={settings.announcementUrl}
      />
      <Header
        categories={categories}
        navigation={settings.storefrontContent?.navigation ?? undefined}
        facebookUrl={settings.supportEnabled ? settings.facebookUrl : ""}
        storeName={settings.storeName}
      />
      <main className="flex-1 bg-ivory">{children}</main>
      <Footer categories={categories} settings={settings} />
      <LazyCartDrawer />
    </>
  );
}
