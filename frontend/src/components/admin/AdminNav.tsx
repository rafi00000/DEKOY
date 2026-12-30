"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";
import { FolderTree, Layers, Package, Settings, ShoppingBag } from "lucide-react";
import { cn } from "@/lib/utils";

const ADMIN_LINKS = [
  { href: "/admin/hero", label: "Hero Slides", icon: Layers },
  { href: "/admin/products", label: "Products", icon: Package },
  { href: "/admin/collections", label: "Categories & Collections", icon: FolderTree },
  { href: "/admin/orders", label: "Orders", icon: ShoppingBag },
  { href: "/admin/settings", label: "Settings", icon: Settings },
];

export function AdminNav() {
  const pathname = usePathname();

  return (
    <nav
      aria-label="Admin sections"
      className="flex items-center gap-1.5 overflow-x-auto py-1"
    >
      {ADMIN_LINKS.map((item) => {
        const Icon = item.icon;
        const active = pathname?.startsWith(item.href);
        return (
          <Link
            key={item.href}
            href={item.href}
            className={cn(
              "inline-flex shrink-0 items-center gap-1.5 rounded-full px-3.5 py-1.5 text-xs font-semibold transition-colors",
              active
                ? "bg-bottle text-white"
                : "text-ink-muted hover:bg-sage/45 hover:text-charcoal"
            )}
          >
            <Icon className="size-3.5" />
            {item.label}
          </Link>
        );
      })}
    </nav>
  );
}
