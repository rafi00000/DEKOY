"use client";

import Link from "next/link";
import Image from "next/image";
import dynamic from "next/dynamic";
import { usePathname, useRouter } from "next/navigation";
import { useEffect, useRef, useState } from "react";
import { NavigationMenu } from "radix-ui";
import {
  ArrowUpRight,
  ChevronDown,
  ChevronRight,
  Heart,
  HelpCircle,
  LogOut,
  Menu,
  MessageCircle,
  Package,
  Search,
  ShoppingBag,
  User,
} from "lucide-react";
import { toast } from "sonner";
import {
  Sheet,
  SheetContent,
  SheetDescription,
  SheetHeader,
  SheetTitle,
  SheetTrigger,
} from "@/components/ui/sheet";
import { Logo } from "@/components/layout/Logo";
import { selectCartCount, useCartStore } from "@/stores/useCartStore";
import { useCustomerStore } from "@/stores/useCustomerStore";
import { useWishlistStore } from "@/stores/useWishlistStore";
import { useUiStore } from "@/stores/useUiStore";
import { cn } from "@/lib/utils";
import type { CategoryDTO, StorefrontLink } from "@/types/storefront";

const SearchModal = dynamic(
  () => import("@/components/storefront/SearchModal").then((m) => m.SearchModal),
  { ssr: false }
);

const NAV_LINKS = [
  { label: "Shop", href: "/shop" },
  { label: "New Arrivals", href: "/collections/new-arrivals" },
  { label: "Best Sellers", href: "/collections/best-sellers" },
  { label: "Track Order", href: "/track" },
];

const iconBtn =
  "relative inline-flex size-11 items-center justify-center rounded-full text-charcoal transition-colors duration-[180ms] hover:bg-sage/50 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-bottle";

const badgeCls =
  "absolute top-0.5 right-0.5 flex h-[1.125rem] min-w-[1.125rem] items-center justify-center rounded-full bg-bottle px-1 text-[0.6875rem] leading-none font-bold text-white ring-2 ring-surface";

const navLinkCls =
  "inline-flex h-10 items-center gap-1 rounded-full px-4 text-sm font-semibold text-charcoal transition-colors duration-[180ms] hover:bg-sage/50 data-[state=open]:bg-sage/50 data-[active]:bg-sage/60";

export function Header({
  categories,
  navigation,
  facebookUrl,
  storeName = "DEKOY",
}: {
  categories: CategoryDTO[];
  navigation?: StorefrontLink[];
  facebookUrl?: string;
  storeName?: string;
}) {
  const hasCustomNavigation = Array.isArray(navigation) && navigation.length > 0;
  const navLinks = hasCustomNavigation ? navigation : NAV_LINKS;
  const pathname = usePathname();
  const router = useRouter();
  const [scrolled, setScrolled] = useState(false);
  const [menuValue, setMenuValue] = useState("");
  const [searchMounted, setSearchMounted] = useState(false);
  const [accountOpen, setAccountOpen] = useState(false);
  const accountMenuRef = useRef<HTMLDivElement>(null);

  const items = useCartStore((s) => s.items);
  const cartCount = selectCartCount(items);
  const savedCount = useWishlistStore((s) => s.productIds.length);
  const customer = useCustomerStore((s) => s.customer);
  const customerLoaded = useCustomerStore((s) => s.loaded);
  const refreshCustomer = useCustomerStore((s) => s.refresh);
  const clearCustomer = useCustomerStore((s) => s.clear);
  const {
    openCart,
    isSearchOpen,
    openSearch,
    closeSearch,
    isMobileMenuOpen,
    setMobileMenuOpen,
  } = useUiStore();

  useEffect(() => {
    const onScroll = () => setScrolled(window.scrollY > 4);
    onScroll();
    window.addEventListener("scroll", onScroll, { passive: true });
    return () => window.removeEventListener("scroll", onScroll);
  }, []);

  useEffect(() => {
    if (!customerLoaded) {
      void refreshCustomer();
    }
  }, [customerLoaded, refreshCustomer]);

  useEffect(() => {
    if (!accountOpen) return;
    const onClickOutside = (e: MouseEvent) => {
      if (accountMenuRef.current && !accountMenuRef.current.contains(e.target as Node)) {
        setAccountOpen(false);
      }
    };
    const onKey = (e: KeyboardEvent) => {
      if (e.key === "Escape") setAccountOpen(false);
    };
    document.addEventListener("mousedown", onClickOutside);
    window.addEventListener("keydown", onKey);
    return () => {
      document.removeEventListener("mousedown", onClickOutside);
      window.removeEventListener("keydown", onKey);
    };
  }, [accountOpen]);

  const handleSignOut = async () => {
    setAccountOpen(false);
    setMobileMenuOpen(false);
    await fetch("/api/customer/auth/logout", { method: "POST" }).catch(() => {});
    clearCustomer();
    toast.success("You have been signed out.");
    router.push("/");
    router.refresh();
  };

  const handleOpenSearch = () => {
    setSearchMounted(true);
    openSearch();
  };

  const featuredCats = categories.filter((c) => Boolean(c.image)).slice(0, 3);

  return (
    <header
      className={cn(
        "sticky top-0 z-40 bg-surface/[0.97] transition-shadow duration-300",
        scrolled
          ? "shadow-[0_1px_0_var(--border-subtle),0_10px_28px_-18px_rgba(0,61,46,0.18)]"
          : "shadow-[0_1px_0_var(--border-subtle)]"
      )}
    >
      <nav
        aria-label="Primary"
        className="page-container grid h-16 grid-cols-[1fr_auto_1fr] items-center gap-3 md:h-[4.5rem]"
      >
        {/* Left: Mobile Menu + Mobile Search | Desktop Wordmark */}
        <div className="flex items-center gap-1">
          <Sheet open={isMobileMenuOpen} onOpenChange={setMobileMenuOpen}>
            <SheetTrigger asChild>
              <button
                type="button"
                aria-label="Open navigation menu"
                className={cn(iconBtn, "-ms-2 lg:hidden")}
              >
                <Menu className="size-5" strokeWidth={1.75} />
              </button>
            </SheetTrigger>
            <SheetContent side="left" className="w-full max-w-md bg-ivory p-0">
              <SheetHeader className="flex h-16 flex-row items-center border-b border-line px-5 py-0">
                <SheetTitle asChild>
                  <Link
                    href="/"
                    onClick={() => setMobileMenuOpen(false)}
                    aria-label="DEKOY Home"
                  >
                    <Logo className="h-4" />
                  </Link>
                </SheetTitle>
                <SheetDescription className="sr-only">
                  Site navigation
                </SheetDescription>
              </SheetHeader>

              <div className="flex-1 overflow-y-auto pb-8">
                <ul className="px-5 pt-3">
                  {navLinks.map((link) => (
                    <li key={link.href}>
                      <Link
                        href={link.href}
                        onClick={() => setMobileMenuOpen(false)}
                        className="group flex items-center justify-between border-b border-line py-4"
                      >
                        <span className="section-heading text-2xl">
                          {link.label}
                        </span>
                        <ChevronRight className="size-5 text-ink-muted transition-transform group-active:translate-x-1" />
                      </Link>
                    </li>
                  ))}
                </ul>

                {categories.length > 0 && (
                  <div className="pt-7">
                    <p className="eyebrow px-5">Categories</p>
                    <ul className="rail-hidden mt-3.5 flex snap-x snap-mandatory gap-3 overflow-x-auto scroll-px-5 px-5 pb-1">
                      {categories.map((cat) => (
                        <li key={cat.id} className="w-[42%] shrink-0 snap-start">
                          <Link
                            href={`/collections/${cat.slug}`}
                            onClick={() => setMobileMenuOpen(false)}
                            className="block"
                          >
                            <div className="relative aspect-[3/4] overflow-hidden rounded-[14px] bg-subtle">
                              {cat.image && (
                                <Image
                                  src={cat.image}
                                  alt={cat.imageAlt || cat.name}
                                  fill
                                  sizes="42vw"
                                  className="object-cover"
                                />
                              )}
                            </div>
                            <p className="mt-2 truncate text-sm font-semibold text-charcoal">
                              {cat.name}
                            </p>
                          </Link>
                        </li>
                      ))}
                    </ul>
                  </div>
                )}

                <ul className="mt-7 space-y-1 px-3">
                  {customer ? (
                    <>
                      <li>
                        <Link
                          href="/account"
                          onClick={() => setMobileMenuOpen(false)}
                          className="flex items-center gap-3.5 rounded-xl px-2 py-3 text-sm font-semibold text-forest hover:bg-sage/40"
                        >
                          <span className="flex size-6 items-center justify-center rounded-full bg-bottle text-[11px] font-bold text-white">
                            {customer.initials}
                          </span>
                          My Account ({customer.fullName.split(" ")[0]})
                        </Link>
                      </li>
                      <li>
                        <Link
                          href="/account/orders"
                          onClick={() => setMobileMenuOpen(false)}
                          className="flex items-center gap-3.5 rounded-xl px-2 py-3 text-sm font-medium text-charcoal hover:bg-sage/40"
                        >
                          <Package className="size-4.5" strokeWidth={1.75} />
                          My Orders
                        </Link>
                      </li>
                      <li>
                        <Link
                          href="/account/wishlist"
                          onClick={() => setMobileMenuOpen(false)}
                          className="flex items-center gap-3.5 rounded-xl px-2 py-3 text-sm font-medium text-charcoal hover:bg-sage/40"
                        >
                          <Heart className="size-4.5" strokeWidth={1.75} />
                          Wishlist ({savedCount})
                        </Link>
                      </li>
                      <li>
                        <button
                          type="button"
                          onClick={handleSignOut}
                          className="flex w-full items-center gap-3.5 rounded-xl px-2 py-3 text-left text-sm font-medium text-destructive hover:bg-destructive/5"
                        >
                          <LogOut className="size-4.5" strokeWidth={1.75} />
                          Sign Out
                        </button>
                      </li>
                    </>
                  ) : (
                    <>
                      <li>
                        <Link
                          href="/login"
                          onClick={() => setMobileMenuOpen(false)}
                          className="flex items-center gap-3.5 rounded-xl px-2 py-3 text-sm font-semibold text-forest hover:bg-sage/40"
                        >
                          <User className="size-4.5 text-bottle" strokeWidth={1.75} />
                          Sign In
                        </Link>
                      </li>
                      <li>
                        <Link
                          href="/register"
                          onClick={() => setMobileMenuOpen(false)}
                          className="flex items-center gap-3.5 rounded-xl px-2 py-3 text-sm font-medium text-charcoal hover:bg-sage/40"
                        >
                          <ArrowUpRight className="size-4.5" strokeWidth={1.75} />
                          Create Account
                        </Link>
                      </li>
                    </>
                  )}
                  <li>
                    <Link
                      href="/faq"
                      onClick={() => setMobileMenuOpen(false)}
                      className="flex items-center gap-3.5 rounded-xl px-2 py-3 text-sm font-medium text-charcoal hover:bg-sage/40"
                    >
                      <HelpCircle className="size-4.5" strokeWidth={1.75} />
                      Help & FAQ
                    </Link>
                  </li>
                  {facebookUrl && (
                    <li>
                      <a
                        href={facebookUrl}
                        target="_blank"
                        rel="noopener noreferrer"
                        className="flex items-center gap-3.5 rounded-xl px-2 py-3 text-sm font-medium text-charcoal hover:bg-sage/40"
                      >
                        <MessageCircle className="size-4.5" strokeWidth={1.75} />
                        Message us on Facebook
                      </a>
                    </li>
                  )}
                </ul>
              </div>
            </SheetContent>
          </Sheet>

          <button
            type="button"
            aria-label="Search catalog"
            onClick={handleOpenSearch}
            className={cn(iconBtn, "lg:hidden")}
          >
            <Search className="size-[19px]" strokeWidth={1.75} />
          </button>

          <Link
            href="/"
            aria-label="DEKOY Home"
            className="hidden shrink-0 items-center lg:flex"
          >
            <Logo className="h-[1.15rem]" />
          </Link>
        </div>

        {/* Center: Mobile Wordmark | Desktop Navigation */}
        <Link
          href="/"
          aria-label="DEKOY Home"
          className="flex items-center lg:hidden"
        >
          <Logo className="h-4 md:h-[1.1rem]" />
        </Link>

        <NavigationMenu.Root
          value={menuValue}
          onValueChange={setMenuValue}
          delayDuration={80}
          className="static hidden lg:block"
        >
          <NavigationMenu.List className="flex items-center gap-0.5">
            {!hasCustomNavigation && (
              <NavigationMenu.Item>
                <NavigationMenu.Link asChild active={pathname === "/shop"}>
                  <Link href="/shop" className={navLinkCls}>
                    Shop
                  </Link>
                </NavigationMenu.Link>
              </NavigationMenu.Item>
            )}

            {categories.length > 0 && (
              <NavigationMenu.Item value="collections">
              <NavigationMenu.Trigger className={cn(navLinkCls, "group")}>
                Categories
                <ChevronDown
                  aria-hidden
                  className="size-3.5 transition-transform duration-200 group-data-[state=open]:rotate-180"
                />
              </NavigationMenu.Trigger>
              <NavigationMenu.Content className="data-[motion=from-end]:animate-in data-[motion=from-start]:animate-in data-[motion=from-end]:fade-in data-[motion=from-start]:fade-in">
                <div className="page-container grid grid-cols-12 gap-8 py-8">
                  <div className="col-span-3 flex flex-col">
                    <p className="eyebrow">Browse by Category</p>
                    <ul className="mt-4 -ms-3 flex flex-col">
                      {categories.map((cat) => (
                        <li key={cat.id}>
                          <NavigationMenu.Link asChild>
                            <Link
                              href={`/collections/${cat.slug}`}
                              onClick={() => setMenuValue("")}
                              className="group/item flex items-center justify-between gap-3 rounded-xl px-3 py-2.5 transition-colors hover:bg-sage/45"
                            >
                              <span className="text-base font-semibold text-charcoal">
                                {cat.name}
                              </span>
                              <ArrowUpRight className="size-4 text-ink-muted opacity-0 transition-opacity group-hover/item:opacity-100" />
                            </Link>
                          </NavigationMenu.Link>
                        </li>
                      ))}
                    </ul>
                    <NavigationMenu.Link asChild>
                      <Link
                        href="/collections"
                        onClick={() => setMenuValue("")}
                        className="mt-auto inline-flex items-center gap-1.5 pt-6 text-sm font-semibold text-bottle underline underline-offset-4"
                      >
                        View all collections
                        <ChevronRight className="size-4" />
                      </Link>
                    </NavigationMenu.Link>
                  </div>

                  <ul className="col-span-9 grid grid-cols-3 gap-4">
                    {featuredCats.map((cat) => (
                      <li key={cat.id}>
                        <NavigationMenu.Link asChild>
                          <Link
                            href={`/collections/${cat.slug}`}
                            onClick={() => setMenuValue("")}
                            className="group/card relative block aspect-[3/4] max-h-72 w-full overflow-hidden rounded-2xl bg-subtle"
                          >
                            {cat.image && (
                              <Image
                                src={cat.image}
                                alt={cat.imageAlt || cat.name}
                                fill
                                sizes="25vw"
                                className="object-cover transition-transform duration-500 ease-[cubic-bezier(0.22,1,0.36,1)] group-hover/card:scale-[1.04]"
                              />
                            )}
                            <div className="absolute inset-0 bg-gradient-to-t from-forest/80 via-forest/15 to-transparent" />
                            <div className="absolute inset-x-0 bottom-0 flex items-end justify-between p-4 text-ivory">
                              <div>
                                <p className="text-xs font-medium text-ivory/80">
                                  Collection
                                </p>
                                <p className="text-lg font-semibold">
                                  {cat.name}
                                </p>
                              </div>
                              <span className="flex size-8 items-center justify-center rounded-full bg-ivory text-forest">
                                <ArrowUpRight className="size-4" />
                              </span>
                            </div>
                          </Link>
                        </NavigationMenu.Link>
                      </li>
                    ))}
                  </ul>
                </div>
              </NavigationMenu.Content>
            </NavigationMenu.Item>
            )}

            {(hasCustomNavigation ? navLinks : navLinks.slice(1)).map((link) => (
              <NavigationMenu.Item key={link.href}>
                <NavigationMenu.Link
                  asChild
                  active={pathname === link.href || (link.href !== "/" && pathname?.startsWith(`${link.href}/`))}
                >
                  <Link href={link.href} className={navLinkCls}>
                    {link.label}
                  </Link>
                </NavigationMenu.Link>
              </NavigationMenu.Item>
            ))}
          </NavigationMenu.List>

          <div className="absolute inset-x-0 top-full">
            <NavigationMenu.Viewport className="relative h-[var(--radix-navigation-menu-viewport-height)] w-full origin-top overflow-hidden border-b border-line bg-surface shadow-[var(--shadow-elevated)] transition-[opacity,transform] duration-250 ease-out" />
          </div>
        </NavigationMenu.Root>

        {/* Right: Search Pill + Account + Bag */}
        <div className="flex items-center justify-end gap-1">
          <button
            type="button"
            aria-label={`Search ${storeName}`}
            onClick={handleOpenSearch}
            className="me-1 hidden h-10 items-center justify-center gap-2 rounded-full bg-subtle px-4 text-sm text-ink-muted transition-colors hover:bg-sage/60 hover:text-charcoal lg:flex xl:w-48 xl:justify-start"
          >
            <Search className="size-4 shrink-0" strokeWidth={1.75} />
            <span className="hidden truncate xl:inline">Search {storeName}</span>
          </button>

          {/* Account Menu */}
          <div className="relative" ref={accountMenuRef}>
            <button
              type="button"
              aria-label={customer ? `Account menu (${customer.fullName})` : "Account sign in"}
              aria-expanded={accountOpen}
              onClick={() => setAccountOpen((o) => !o)}
              className={iconBtn}
            >
              {customer ? (
                <span className="flex size-7 items-center justify-center rounded-full bg-bottle text-[11px] font-bold text-white">
                  {customer.initials}
                </span>
              ) : (
                <User className="size-5" strokeWidth={1.75} />
              )}
            </button>

            {accountOpen && (
              <div className="absolute right-0 mt-2 w-56 rounded-2xl border border-line bg-surface p-2 shadow-[var(--shadow-elevated)]">
                {customer ? (
                  <>
                    <div className="border-b border-line px-3 py-2.5">
                      <p className="truncate text-xs font-bold text-charcoal">
                        {customer.fullName}
                      </p>
                      <p className="truncate text-[11px] text-ink-muted">{customer.email}</p>
                    </div>
                    <div className="py-1 text-sm">
                      <Link
                        href="/account"
                        onClick={() => setAccountOpen(false)}
                        className="flex items-center gap-2.5 rounded-xl px-3 py-2 font-medium text-charcoal hover:bg-ivory"
                      >
                        <User className="size-4 text-bottle" />
                        My Account
                      </Link>
                      <Link
                        href="/account/orders"
                        onClick={() => setAccountOpen(false)}
                        className="flex items-center gap-2.5 rounded-xl px-3 py-2 font-medium text-charcoal hover:bg-ivory"
                      >
                        <Package className="size-4 text-bottle" />
                        My Orders
                      </Link>
                      <Link
                        href="/account/wishlist"
                        onClick={() => setAccountOpen(false)}
                        className="flex items-center justify-between rounded-xl px-3 py-2 font-medium text-charcoal hover:bg-ivory"
                      >
                        <span className="flex items-center gap-2.5">
                          <Heart className="size-4 text-bottle" />
                          Wishlist
                        </span>
                        {savedCount > 0 && (
                          <span className="text-xs font-semibold text-bottle">{savedCount}</span>
                        )}
                      </Link>
                    </div>
                    <div className="border-t border-line pt-1">
                      <button
                        type="button"
                        onClick={handleSignOut}
                        className="flex w-full items-center gap-2.5 rounded-xl px-3 py-2 text-left text-sm font-medium text-destructive hover:bg-destructive/5"
                      >
                        <LogOut className="size-4" />
                        Sign Out
                      </button>
                    </div>
                  </>
                ) : (
                  <div className="space-y-1 p-1">
                    <Link
                      href="/login"
                      onClick={() => setAccountOpen(false)}
                      className="flex w-full items-center justify-center rounded-full bg-bottle px-4 py-2 text-xs font-semibold text-white hover:bg-bottle-hover"
                    >
                      Sign In
                    </Link>
                    <Link
                      href="/register"
                      onClick={() => setAccountOpen(false)}
                      className="flex w-full items-center justify-center rounded-full border border-line-strong px-4 py-2 text-xs font-semibold text-charcoal hover:border-bottle hover:text-bottle"
                    >
                      Create Account
                    </Link>
                  </div>
                )}
              </div>
            )}
          </div>

          <button
            type="button"
            aria-label={`Shopping bag (${cartCount} items)`}
            onClick={openCart}
            className={cn(iconBtn, "-me-2 sm:me-0")}
          >
            <ShoppingBag className="size-5" strokeWidth={1.75} />
            {cartCount > 0 && <span className={badgeCls}>{cartCount}</span>}
          </button>
        </div>
      </nav>

      {/* Backdrop scrim for mega-menu */}
      <div
        aria-hidden
        onPointerEnter={() => setMenuValue("")}
        className={cn(
          "absolute inset-x-0 top-full -z-10 hidden h-svh bg-forest/20 transition-opacity duration-300 lg:block",
          menuValue ? "opacity-100" : "pointer-events-none opacity-0"
        )}
      />

      {searchMounted && (
        <SearchModal open={isSearchOpen} onClose={closeSearch} categories={categories} />
      )}
    </header>
  );
}
