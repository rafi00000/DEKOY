"use client";

import Link from "next/link";
import { usePathname, useRouter } from "next/navigation";
import { useEffect, type ReactNode } from "react";
import {
  Heart,
  LayoutGrid,
  LogOut,
  MapPin,
  Package,
  RotateCcw,
  ShieldCheck,
  User,
} from "lucide-react";
import { toast } from "sonner";
import { useCustomerStore } from "@/stores/useCustomerStore";
import { cn } from "@/lib/utils";
import type { CustomerProfileDTO } from "@/types/customer";

const ACCOUNT_NAV = [
  { href: "/account", label: "Overview", icon: LayoutGrid, exact: true },
  { href: "/account/orders", label: "My Orders", icon: Package },
  { href: "/account/profile", label: "My Profile", icon: User },
  { href: "/account/addresses", label: "Saved Addresses", icon: MapPin },
  { href: "/account/wishlist", label: "Wishlist", icon: Heart },
  { href: "/account/returns", label: "Returns & Exchanges", icon: RotateCcw },
  { href: "/account/security", label: "Account Security", icon: ShieldCheck },
];

export function AccountShell({
  initialCustomer,
  children,
}: {
  initialCustomer: CustomerProfileDTO;
  children: ReactNode;
}) {
  const pathname = usePathname();
  const router = useRouter();
  const customer = useCustomerStore((s) => s.customer) ?? initialCustomer;
  const setCustomer = useCustomerStore((s) => s.setCustomer);
  const clearCustomer = useCustomerStore((s) => s.clear);

  useEffect(() => {
    setCustomer(initialCustomer);
  }, [initialCustomer, setCustomer]);

  const handleSignOut = async () => {
    await fetch("/api/customer/auth/logout", { method: "POST" }).catch(() => {});
    clearCustomer();
    toast.success("You have been signed out.");
    router.push("/");
    router.refresh();
  };

  return (
    <div className="page-container py-8 md:py-12">
      {/* Mobile Compact Horizontal Navigation */}
      <div className="mb-6 lg:hidden">
        <div className="mb-4 flex items-center justify-between gap-3 rounded-2xl border border-line bg-surface px-4 py-3.5">
          <div className="flex min-w-0 items-center gap-3">
            <span className="flex size-10 shrink-0 items-center justify-center rounded-full bg-bottle text-sm font-bold text-white">
              {customer.initials}
            </span>
            <div className="min-w-0">
              <p className="truncate text-sm font-bold text-charcoal">{customer.fullName}</p>
              <p className="truncate text-xs text-ink-muted">{customer.email}</p>
            </div>
          </div>
          <button
            type="button"
            onClick={handleSignOut}
            className="inline-flex h-9 shrink-0 items-center gap-1.5 rounded-full border border-line-strong px-3 text-xs font-semibold text-charcoal hover:border-destructive hover:text-destructive"
          >
            <LogOut className="size-3.5" />
            Sign Out
          </button>
        </div>

        <nav aria-label="Account navigation" className="rail-hidden flex gap-2 overflow-x-auto pb-1">
          {ACCOUNT_NAV.map((item) => {
            const active = item.exact
              ? pathname === item.href
              : pathname?.startsWith(item.href);
            const Icon = item.icon;
            return (
              <Link
                key={item.href}
                href={item.href}
                className={cn(
                  "inline-flex h-10 shrink-0 items-center gap-1.5 rounded-full border px-4 text-xs font-semibold transition-colors",
                  active
                    ? "border-bottle bg-bottle text-white"
                    : "border-line-strong bg-surface text-charcoal hover:border-bottle"
                )}
              >
                <Icon className="size-3.5" />
                {item.label}
              </Link>
            );
          })}
        </nav>
      </div>

      {/* Desktop Two-Column Storefront Account Layout */}
      <div className="grid gap-8 lg:grid-cols-12">
        <aside className="hidden lg:col-span-3 lg:block">
          <div className="sticky top-24 space-y-5 rounded-2xl border border-line bg-surface p-5">
            <div className="flex items-center gap-3 border-b border-line pb-4">
              <span className="flex size-12 shrink-0 items-center justify-center rounded-full bg-bottle text-base font-bold text-white">
                {customer.initials}
              </span>
              <div className="min-w-0">
                <p className="truncate text-sm font-bold text-charcoal">{customer.fullName}</p>
                <p className="truncate text-xs text-ink-muted">{customer.email}</p>
                <p className="mt-0.5 text-[11px] font-medium text-bottle">
                  {customer.customerCode}
                </p>
              </div>
            </div>

            <nav aria-label="Account sections" className="space-y-1">
              {ACCOUNT_NAV.map((item) => {
                const active = item.exact
                  ? pathname === item.href
                  : pathname?.startsWith(item.href);
                const Icon = item.icon;
                return (
                  <Link
                    key={item.href}
                    href={item.href}
                    className={cn(
                      "flex items-center gap-2.5 rounded-xl px-3.5 py-2.5 text-sm font-medium transition-colors",
                      active
                        ? "bg-sage/60 font-semibold text-forest"
                        : "text-charcoal hover:bg-ivory"
                    )}
                  >
                    <Icon
                      className={cn("size-4", active ? "text-bottle" : "text-ink-muted")}
                      strokeWidth={1.85}
                    />
                    {item.label}
                  </Link>
                );
              })}
            </nav>

            <div className="border-t border-line pt-3">
              <button
                type="button"
                onClick={handleSignOut}
                className="flex w-full items-center gap-2.5 rounded-xl px-3.5 py-2.5 text-sm font-medium text-ink-muted transition-colors hover:bg-destructive/5 hover:text-destructive"
              >
                <LogOut className="size-4" />
                Sign Out
              </button>
            </div>
          </div>
        </aside>

        <section className="min-w-0 lg:col-span-9">{children}</section>
      </div>
    </div>
  );
}
