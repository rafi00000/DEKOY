"use client";

import Link from "next/link";
import { usePathname, useRouter } from "next/navigation";
import { useEffect, useState, type ReactNode } from "react";
import {
  ArrowUpRight,
  BarChart3,
  Boxes,
  ChevronDown,
  ChevronRight,
  FolderTree,
  Globe,
  LayoutDashboard,
  LogOut,
  Menu,
  Package,
  PanelLeftClose,
  PanelLeftOpen,
  ReceiptText,
  RotateCcw,
  Search,
  Settings,
  ShieldCheck,
  ShoppingBag,
  Tag,
  TrendingDown,
  TrendingUp,
  Users,
  Wallet,
} from "lucide-react";
import { Logo } from "@/components/layout/Logo";
import { Button } from "@/components/ui/button";
import { Dialog, DialogContent, DialogTitle } from "@/components/ui/dialog";
import { Input } from "@/components/ui/input";
import {
  Sheet,
  SheetContent,
  SheetDescription,
  SheetHeader,
  SheetTitle,
  SheetTrigger,
} from "@/components/ui/sheet";
import { cn } from "@/lib/utils";

type NavItem = {
  href: string;
  label: string;
  icon: typeof LayoutDashboard;
  exact?: boolean;
  matchPrefixes?: string[];
};

const PRIMARY_ITEMS: NavItem[] = [
  { href: "/admin", label: "Overview", icon: LayoutDashboard, exact: true },
  { href: "/admin/products", label: "Products", icon: Package },
  { href: "/admin/collections", label: "Categories & Collections", icon: FolderTree },
  { href: "/admin/orders", label: "Orders", icon: ShoppingBag },
  { href: "/admin/returns", label: "Returns", icon: RotateCcw },
  { href: "/admin/customers", label: "Customers", icon: Users },
  { href: "/admin/inventory", label: "Inventory", icon: Boxes },
];

const FINANCE_CHILDREN: NavItem[] = [
  { href: "/admin/finance/income", label: "Income", icon: TrendingUp },
  { href: "/admin/finance/expenses", label: "Expenses", icon: TrendingDown },
  { href: "/admin/finance/shareholders", label: "Shareholders", icon: Users },
  { href: "/admin/finance/pnl", label: "Profit & Loss", icon: ReceiptText },
];

const GROWTH_AND_SYSTEM_ITEMS: NavItem[] = [
  { href: "/admin/analytics", label: "Analytics", icon: BarChart3 },
  { href: "/admin/coupons", label: "Discounts & Coupons", icon: Tag },
  {
    href: "/admin/cms",
    label: "Website CMS",
    icon: Globe,
    matchPrefixes: ["/admin/cms", "/admin/hero"],
  },
  { href: "/admin/settings", label: "Store Settings", icon: Settings },
  { href: "/admin/admin-settings", label: "Admin Settings", icon: ShieldCheck },
];

const ALL_COMMAND_ITEMS: NavItem[] = [
  ...PRIMARY_ITEMS,
  ...FINANCE_CHILDREN,
  ...GROWTH_AND_SYSTEM_ITEMS,
  { href: "/admin/hero", label: "Hero Slides (Website CMS)", icon: Globe },
];

function getBreadcrumbs(pathname: string | null): string[] {
  if (!pathname || pathname === "/admin") return ["Overview"];
  if (pathname.startsWith("/admin/finance/income")) return ["Finance", "Income"];
  if (pathname.startsWith("/admin/finance/expenses")) return ["Finance", "Expenses"];
  if (pathname.startsWith("/admin/finance/shareholders")) return ["Finance", "Shareholders"];
  if (pathname.startsWith("/admin/finance/pnl")) return ["Finance", "Profit & Loss"];
  if (pathname.startsWith("/admin/hero")) return ["Website CMS", "Hero Slides"];
  const all = [...PRIMARY_ITEMS, ...GROWTH_AND_SYSTEM_ITEMS];
  const hit = all.find(
    (item) =>
      (!item.exact && pathname.startsWith(item.href)) ||
      item.matchPrefixes?.some((p) => pathname.startsWith(p))
  );
  return hit ? [hit.label] : ["Overview"];
}

function isItemActive(item: NavItem, pathname: string | null): boolean {
  if (!pathname) return false;
  if (item.exact) return pathname === item.href;
  if (item.matchPrefixes) {
    return item.matchPrefixes.some((p) => pathname.startsWith(p));
  }
  return pathname.startsWith(item.href);
}

function SidebarContent({
  pathname,
  email,
  collapsed,
  onToggleCollapse,
  onNavigate,
  onOpenSearch,
  signOutAction,
}: {
  pathname: string | null;
  email: string;
  collapsed: boolean;
  onToggleCollapse?: () => void;
  onNavigate?: () => void;
  onOpenSearch: () => void;
  signOutAction: () => Promise<void>;
}) {
  const isFinanceRoute = Boolean(pathname?.startsWith("/admin/finance"));
  const [financeOpen, setFinanceOpen] = useState<boolean>(true);

  return (
    <div className="on-forest flex h-full flex-col bg-forest text-ivory">
      {/* Brand header */}
      <div
        className={cn(
          "flex h-16 items-center border-b border-ivory/10 px-4",
          collapsed ? "justify-center" : "justify-between"
        )}
      >
        <Link
          href="/admin"
          onClick={onNavigate}
          className="flex items-center gap-2.5 overflow-hidden"
        >
          {collapsed ? (
            <Logo variant="mark" className="size-8 rounded-lg" />
          ) : (
            <>
              <Logo tone="light" variant="lockup" className="h-7 w-auto" />
              <span className="rounded-full bg-white/12 px-2 py-0.5 text-[10px] font-semibold tracking-wide text-ivory/90">
                Admin
              </span>
            </>
          )}
        </Link>
        {onToggleCollapse && !collapsed && (
          <button
            type="button"
            aria-label="Collapse sidebar"
            onClick={onToggleCollapse}
            className="hidden size-8 items-center justify-center rounded-lg text-ivory/70 transition-colors hover:bg-forest-elevated hover:text-ivory lg:inline-flex"
          >
            <PanelLeftClose className="size-4" />
          </button>
        )}
      </div>

      {/* Quick Search trigger */}
      <div className={cn("px-3 pt-3 pb-2", collapsed && "px-2")}>
        <button
          type="button"
          title="Quick jump (Ctrl+K)"
          onClick={() => {
            onNavigate?.();
            onOpenSearch();
          }}
          className={cn(
            "flex h-9 w-full items-center rounded-xl border border-ivory/15 bg-forest-elevated text-xs text-ivory/75 transition-colors hover:border-ivory/30 hover:text-ivory",
            collapsed ? "justify-center px-0" : "justify-between px-3"
          )}
        >
          <span className="flex items-center gap-2">
            <Search className="size-3.5 shrink-0" />
            {!collapsed && <span>Search</span>}
          </span>
          {!collapsed && (
            <kbd className="rounded bg-white/10 px-1.5 py-0.5 text-[10px] font-semibold text-ivory/70">
              ⌘K
            </kbd>
          )}
        </button>
      </div>

      {/* Navigation */}
      <nav aria-label="Admin sidebar" className="flex-1 space-y-1 overflow-y-auto px-2.5 py-2">
        {PRIMARY_ITEMS.map((item) => {
          const Icon = item.icon;
          const active = isItemActive(item, pathname);
          return (
            <Link
              key={item.href}
              href={item.href}
              title={collapsed ? item.label : undefined}
              onClick={onNavigate}
              className={cn(
                "flex items-center rounded-xl py-2.5 text-sm font-medium transition-colors",
                collapsed ? "justify-center px-2" : "gap-3 px-3",
                active
                  ? "bg-ivory text-forest font-semibold shadow-sm"
                  : "text-ivory/80 hover:bg-forest-elevated hover:text-ivory"
              )}
            >
              <Icon className="size-4 shrink-0" strokeWidth={1.75} />
              {!collapsed && <span className="truncate">{item.label}</span>}
            </Link>
          );
        })}

        {/* Finance Group */}
        <div className="pt-1">
          {collapsed ? (
            <Link
              href="/admin/finance/pnl"
              title="Finance (Income, Expenses, P&L)"
              onClick={onNavigate}
              className={cn(
                "flex items-center justify-center rounded-xl px-2 py-2.5 text-sm font-medium transition-colors",
                isFinanceRoute
                  ? "bg-ivory text-forest font-semibold shadow-sm"
                  : "text-ivory/80 hover:bg-forest-elevated hover:text-ivory"
              )}
            >
              <Wallet className="size-4 shrink-0" strokeWidth={1.75} />
            </Link>
          ) : (
            <>
              <button
                type="button"
                onClick={() => setFinanceOpen((o) => !o)}
                className={cn(
                  "flex w-full items-center justify-between rounded-xl px-3 py-2.5 text-sm font-medium transition-colors",
                  isFinanceRoute
                    ? "bg-forest-elevated text-ivory font-semibold"
                    : "text-ivory/80 hover:bg-forest-elevated hover:text-ivory"
                )}
              >
                <span className="flex items-center gap-3">
                  <Wallet className="size-4 shrink-0" strokeWidth={1.75} />
                  <span>Finance</span>
                </span>
                <ChevronDown
                  className={cn(
                    "size-3.5 transition-transform duration-200",
                    financeOpen && "rotate-180"
                  )}
                />
              </button>

              {financeOpen && (
                <ul className="mt-1 space-y-0.5 ps-5">
                  {FINANCE_CHILDREN.map((sub) => {
                    const SubIcon = sub.icon;
                    const subActive = isItemActive(sub, pathname);
                    return (
                      <li key={sub.href}>
                        <Link
                          href={sub.href}
                          onClick={onNavigate}
                          className={cn(
                            "flex items-center gap-2.5 rounded-xl px-3 py-2 text-xs font-medium transition-colors",
                            subActive
                              ? "bg-ivory text-forest font-semibold shadow-sm"
                              : "text-ivory/75 hover:bg-forest-elevated hover:text-ivory"
                          )}
                        >
                          <SubIcon className="size-3.5 shrink-0" />
                          <span>{sub.label}</span>
                        </Link>
                      </li>
                    );
                  })}
                </ul>
              )}
            </>
          )}
        </div>

        <div className="my-2 border-t border-ivory/10" />

        {GROWTH_AND_SYSTEM_ITEMS.map((item) => {
          const Icon = item.icon;
          const active = isItemActive(item, pathname);
          return (
            <Link
              key={item.href}
              href={item.href}
              title={collapsed ? item.label : undefined}
              onClick={onNavigate}
              className={cn(
                "flex items-center rounded-xl py-2.5 text-sm font-medium transition-colors",
                collapsed ? "justify-center px-2" : "gap-3 px-3",
                active
                  ? "bg-ivory text-forest font-semibold shadow-sm"
                  : "text-ivory/80 hover:bg-forest-elevated hover:text-ivory"
              )}
            >
              <Icon className="size-4 shrink-0" strokeWidth={1.75} />
              {!collapsed && <span className="truncate">{item.label}</span>}
            </Link>
          );
        })}
      </nav>

      {/* Footer / Collapse expand + Sign Out */}
      <div className="border-t border-ivory/15 p-3 space-y-2">
        {onToggleCollapse && collapsed && (
          <button
            type="button"
            aria-label="Expand sidebar"
            onClick={onToggleCollapse}
            className="flex h-9 w-full items-center justify-center rounded-xl text-ivory/75 hover:bg-forest-elevated hover:text-ivory"
          >
            <PanelLeftOpen className="size-4" />
          </button>
        )}
        {!collapsed && (
          <p className="truncate px-2 text-xs text-ivory/65">{email}</p>
        )}
        <form action={signOutAction}>
          <button
            type="submit"
            title={collapsed ? "Sign Out" : undefined}
            className={cn(
              "flex h-9 w-full items-center rounded-xl text-xs font-semibold text-ivory/80 transition-colors hover:bg-forest-elevated hover:text-ivory",
              collapsed ? "justify-center px-0" : "gap-2.5 px-2.5"
            )}
          >
            <LogOut className="size-3.5 shrink-0" />
            {!collapsed && <span>Sign Out</span>}
          </button>
        </form>
      </div>
    </div>
  );
}

export function AdminShell({
  email,
  signOutAction,
  children,
}: {
  email: string;
  signOutAction: () => Promise<void>;
  children: ReactNode;
}) {
  const pathname = usePathname();
  const router = useRouter();
  const [collapsed, setCollapsed] = useState(false);
  const [mobileOpen, setMobileOpen] = useState(false);
  const [cmdOpen, setCmdOpen] = useState(false);
  const [cmdQuery, setCmdQuery] = useState("");

  useEffect(() => {
    const onKeyDown = (e: KeyboardEvent) => {
      if ((e.metaKey || e.ctrlKey) && e.key.toLowerCase() === "k") {
        e.preventDefault();
        setCmdOpen((v) => !v);
      }
    };
    window.addEventListener("keydown", onKeyDown);
    return () => window.removeEventListener("keydown", onKeyDown);
  }, []);

  const breadcrumbs = getBreadcrumbs(pathname);
  const filteredPages = ALL_COMMAND_ITEMS.filter((p) =>
    p.label.toLowerCase().includes(cmdQuery.trim().toLowerCase())
  );

  return (
    <div className="flex min-h-svh bg-ivory text-charcoal">
      {/* Desktop Collapsible Sidebar */}
      <aside
        className={cn(
          "hidden shrink-0 transition-[width] duration-200 ease-out motion-reduce:transition-none lg:block",
          collapsed ? "w-[72px]" : "w-64"
        )}
      >
        <div className="sticky top-0 h-svh">
          <SidebarContent
            pathname={pathname}
            email={email}
            collapsed={collapsed}
            onToggleCollapse={() => setCollapsed((c) => !c)}
            onOpenSearch={() => setCmdOpen(true)}
            signOutAction={signOutAction}
          />
        </div>
      </aside>

      {/* Main Column */}
      <div className="flex min-w-0 flex-1 flex-col">
        <header className="sticky top-0 z-30 flex h-16 items-center justify-between gap-4 border-b border-line bg-surface px-4 sm:px-8">
          <div className="flex items-center gap-3 min-w-0">
            <Sheet open={mobileOpen} onOpenChange={setMobileOpen}>
              <SheetTrigger asChild>
                <button
                  type="button"
                  aria-label="Open admin menu"
                  className="inline-flex size-11 shrink-0 items-center justify-center rounded-full text-charcoal hover:bg-subtle lg:hidden"
                >
                  <Menu className="size-5" />
                </button>
              </SheetTrigger>
              <SheetContent side="left" showCloseButton={false} className="w-72 border-0 p-0">
                <SheetHeader className="sr-only">
                  <SheetTitle>Admin Navigation</SheetTitle>
                  <SheetDescription>DEKOY Admin Sidebar</SheetDescription>
                </SheetHeader>
                <SidebarContent
                  pathname={pathname}
                  email={email}
                  collapsed={false}
                  onNavigate={() => setMobileOpen(false)}
                  onOpenSearch={() => setCmdOpen(true)}
                  signOutAction={signOutAction}
                />
              </SheetContent>
            </Sheet>

            <div className="flex items-center gap-1.5 text-xs sm:text-sm truncate">
              <Link href="/admin" className="font-medium text-ink-muted hover:text-charcoal">
                DEKOY
              </Link>
              {breadcrumbs.map((crumb, idx) => (
                <span key={crumb} className="flex items-center gap-1.5 truncate">
                  <ChevronRight className="size-3.5 shrink-0 text-ink-muted" />
                  <span
                    className={
                      idx === breadcrumbs.length - 1
                        ? "font-semibold text-charcoal truncate"
                        : "text-ink-muted truncate"
                    }
                  >
                    {crumb}
                  </span>
                </span>
              ))}
            </div>
          </div>

          <div className="flex items-center gap-2.5 shrink-0">
            <button
              type="button"
              onClick={() => setCmdOpen(true)}
              className="hidden h-9 items-center gap-2 rounded-full border border-line bg-ivory px-3.5 text-xs text-ink-muted transition-colors hover:border-bottle hover:text-charcoal sm:inline-flex"
            >
              <Search className="size-3.5" />
              <span>Quick jump...</span>
              <kbd className="rounded bg-subtle px-1.5 py-0.5 text-[10px] font-semibold">
                ⌘K
              </kbd>
            </button>

            <Button href="/" target="_blank" variant="brand" size="pill-sm">
              View store
              <ArrowUpRight className="size-3.5" />
            </Button>
          </div>
        </header>

        <main className={cn(
          "mx-auto w-full flex-1",
          pathname === "/admin" ? "max-w-[106rem] px-3 py-4 sm:px-6 sm:py-6 xl:px-8" : "max-w-7xl px-4 py-7 sm:px-8 sm:py-8"
        )}>
          {children}
        </main>
      </div>

      {/* Quick Jump Command Dialog */}
      <Dialog open={cmdOpen} onOpenChange={setCmdOpen}>
        <DialogContent className="max-w-md overflow-hidden p-0">
          <DialogTitle className="sr-only">Quick Jump</DialogTitle>
          <div className="flex items-center gap-2.5 border-b border-line px-4 py-3">
            <Search className="size-4 text-ink-muted" />
            <Input
              autoFocus
              value={cmdQuery}
              onChange={(e) => setCmdQuery(e.target.value)}
              placeholder="Jump to Overview, Orders, Finance, Inventory..."
              className="h-9 border-0 bg-transparent px-0 shadow-none focus-visible:ring-0"
            />
          </div>
          <ul className="max-h-72 overflow-y-auto p-2">
            {filteredPages.map((p) => {
              const Icon = p.icon;
              return (
                <li key={p.href}>
                  <button
                    type="button"
                    onClick={() => {
                      setCmdOpen(false);
                      setCmdQuery("");
                      router.push(p.href);
                    }}
                    className="flex w-full items-center gap-3 rounded-xl px-3 py-2.5 text-left text-sm font-medium text-charcoal hover:bg-sage/45"
                  >
                    <Icon className="size-4 text-bottle" />
                    {p.label}
                  </button>
                </li>
              );
            })}
          </ul>
        </DialogContent>
      </Dialog>
    </div>
  );
}
