# DEKOY — Reference Component Inventory & Reuse Classification

Audited from `https://github.com/rafi00000/ecommerce` (`frontend/src/components/**` and `frontend/src/lib/**`).  
**Authorization & Clean-Room Rule:** Only structural patterns and authorized generic UI logic are adapted; zero COBA branding, logos, client copy, pixels, credentials, or assets are copied.

---

## 1. Classification Legend

- **Reuse (Pattern/Primitive):** Proven structure/implementation pattern that maps cleanly into DEKOY with token updates.
- **Adapt:** Retain core layout/UX mechanics from Coba Sports, refactor to DEKOY tokens (`Bottle Green`, `Warm Ivory`, `Manrope`), Zustand/RHF/Zod, and improved mobile UX.
- **Rebuild:** Significant functional or architectural gap vs. DEKOY requirements — build fresh for DEKOY.
- **Remove:** Explicitly out of scope per Section 03 or violates Section 06/09 guidelines.

---

## 2. Storefront Layout & Navigation Components

| Reference File / Pattern | Classification | DEKOY Implementation Notes |
| :--- | :--- | :--- |
| `layout/AnnouncementBar.tsx` | **Adapt** | Keep dismissible `useSyncExternalStore` + `localStorage` pattern keyed by message text; restyle in Deep Forest `#003D2E` with Warm Ivory text; read from DEKOY `siteSettings`. |
| `layout/Navbar.tsx` | **Adapt** | Retain 3-col sticky grid (`64px` mobile / `72px` desktop), pill Search trigger, Radix `NavigationMenu` Collections mega-menu, Bag badge, and slide-out `MobileMenu` with horizontal visual collection strip. **Remove** Account icon, Wishlist (optional/evaluate), and LocaleToggle; restyle with DEKOY wordmark & Bottle Green badges. |
| `layout/Footer.tsx` | **Adapt** | Retain 4-column grid + inset support banner + large subtle brand watermark + legal bar; restyle to Deep Forest `#003D2E` + `#064C3A` inset card; remove LocaleToggle and COBA details. |
| `layout/Breadcrumbs.tsx` | **Reuse** | Server-rendered semantic `<nav aria-label="Breadcrumb">` with zero client JS. |
| `layout/PageHeader.tsx` & `PolicyPage.tsx` | **Adapt** | Clean editorial headers for About, Contact, FAQ, Shipping & Returns, Privacy, Terms using DEKOY ivory/sand surfaces. |
| `layout/CheckoutHeader.tsx` | **Adapt** | Focused distraction-free checkout header with DEKOY logo + "Back to Bag" link. |
| `layout/LocaleToggle.tsx` | **Remove** | Arabic/RTL toggle is COBA-specific and not in DEKOY scope. |
| `WhatsAppButton.tsx` & `WhatsAppGlyph.tsx` | **Adapt** | Replace overlapping fixed FAB with configurable support integration (footer help card + optional non-overlapping floating trigger with safe-area & footer clearance). |
| `brand/Logo.tsx` | **Rebuild** | Create clean DEKOY typographic/minimal SVG wordmark (swappable when final brand SVG is supplied). |

---

## 3. Homepage & Editorial Sections

| Reference File / Pattern | Classification | DEKOY Implementation Notes |
| :--- | :--- | :--- |
| `home/Hero.tsx`, `HeroCarousel.tsx`, `HeroCopy.tsx` | **Rebuild** | Preserve art-directed `<picture>` desktop/mobile pattern and `next/dynamic` Motion split for LCP; rebuild to support full DEKOY Hero CMS fields (focal points, configurable overlay color/opacity, text alignment/color, secondary CTA, accessible controls, pause-on-hover/focus, scheduling, graceful fallback). |
| `home/CategoryGrid.tsx` | **Adapt** | Retain 3-up desktop / 2.2-up mobile peeking rail with count pill and rounded `3:4` editorial cards; update to DEKOY Bottle Green/Ivory pills and consistent Title Case. |
| `home/HomeSections.tsx` | **Adapt** | Modular Server-Component-driven homepage sections (Categories, New Arrivals, Featured Editorial, Best Sellers, Seasonal Drop, Brand Story, Trust Strip). |
| `home/CustomizePromo.tsx` | **Remove → Replace** | Remove jersey name/number promo; replace with `storefront/FeaturedEditorial.tsx` fashion campaign spotlight. |
| `home/Newsletter.tsx` | **Remove → Replace** | Newsletter & email marketing are explicitly excluded; replace with `storefront/BrandStory.tsx` + `storefront/TrustStrip.tsx`. |

---

## 4. Product Discovery, Cards & PDP Components

| Reference File / Pattern | Classification | DEKOY Implementation Notes |
| :--- | :--- | :--- |
| `ui/ProductCard.tsx` | **Adapt** | Retain clean card anatomy & secondary image hover swap (`HoverImage`); change to `3:4` `object-cover` frames, add color swatch dots, fix mobile badge/icon collision at `320–390px`, remove `mix-blend-multiply` packshot hack and pre-order jersey logic. |
| `ui/ProductCardSkeleton.tsx` | **Adapt** | Match exact `3:4` DEKOY card dimensions & typography lines to prevent CLS. |
| `shop/Rail.tsx` & `shop/ProductRail.tsx` | **Adapt** | Keep native scroll-snap peeking horizontal rail (`46%` mobile / 4-up desktop) + circular desktop prev/next arrows. |
| `shop/ProductCollection.tsx` | **Adapt** | Refactor into Server Component + Client Filter/Grid shell reading MongoDB catalog with URL-synchronized filters. |
| `shop/FilterSortBar.tsx`, `FilterDrawer.tsx`, `SortSelect.tsx` | **Adapt** | Add **Color** filter & **Category** filter alongside Size, Price range, and Availability; render as bottom sheet (`24px` top radius) on mobile and side drawer on desktop; show removable active filter chips + Clear All. |
| `search/SearchModal.tsx` | **Adapt** | Keep lazy-loaded search modal with instant product results + browse collection pills; back with `/api/products?q=...` and `/search` page. |
| `app/product/[id]/ProductDetailClient.tsx` | **Rebuild** | Upgrade to `/products/[slug]` with `3:4` swipeable gallery + lightbox, **Size + Color variant picker** tied to real SKU stock, Size Guide modal, **mobile sticky Add-to-Bag bar**, structured accordions (Description, Fabric, Fit, Care, Delivery/Returns), and Related Products. Remove jersey customization inputs & COBA pixels. |
| `ui/SizeGuideDialog.tsx` & `ui/ImageLightbox.tsx` | **Adapt** | Keep lazy-loaded pinch/zoom lightbox and clean fashion size chart modal (cm/inches toggle for apparel). |
| `shop/NotifyMeDialog.tsx` | **Remove** | Out of scope (WhatsApp restock request admin module excluded). |
| `ui/QuickViewDialog.tsx` | **Adapt (Optional)** | Keep lightweight quick-add/view on desktop if helpful; never rely on hover-only functionality for mobile shoppers. |

---

## 5. Cart, Checkout & Order Components

| Reference File / Pattern | Classification | DEKOY Implementation Notes |
| :--- | :--- | :--- |
| `cart/CartDrawer.tsx` & `lib/cart.tsx` | **Rebuild** | Migrate from React Context to **Zustand** (`useCartStore`) with `localStorage` persistence, SKU-level `(productId, sku, size, color)` lines, integer minor-unit pricing, free-shipping progress bar, promo slot, and link to `/cart` & `/checkout`. Remove jersey customization fees and TikTok/Meta tracking. |
| `app/checkout/CheckoutClient.tsx` | **Rebuild** | Rebuild with **React Hook Form + Zod**, guest-only flow (zero sign-in prompts), configurable delivery regions/methods & payment options, clear **Mock Commerce Mode** disclosure, idempotent submission to `POST /api/checkout`, and confirmation redirect to `/orders/[orderNumber]`. |
| `order/OrderPanels.tsx` | **Adapt** | Clean guest order confirmation summary with order number, itemized variant snapshot, delivery address, and clear demo-order indicator if `isMockOrder`. |

---

## 6. UI Primitives, Motion & Utilities

| Reference File / Pattern | Classification | DEKOY Implementation Notes |
| :--- | :--- | :--- |
| `ui/button.tsx`, `dialog.tsx`, `sheet.tsx`, `accordion.tsx`, `select.tsx`, `input.tsx`, `switch.tsx`, `badge.tsx`, `skeleton.tsx`, `sonner.tsx`, `alert-dialog.tsx` | **Reuse & Customize** | Standard shadcn/ui + Radix primitives customized with DEKOY pill buttons, `10–12px` inputs, `12–16px` cards, `20–24px` mobile bottom sheets, and Bottle Green focus rings. |
| `ui/Reveal.tsx` | **Adapt** | Preserve server-visible-by-default zero-rerender `IntersectionObserver` reveal; tune to `16px` offset, `520ms` `--ease-calm`. |
| `ui/Preloader.tsx` | **Remove** | Explicitly prohibited by Section 06 ("Avoid... intro loaders"). |
| `lib/imageLoader.ts`, `lib/imageUrl.ts`, `lib/resizeImage.ts` | **Adapt** | Strong Cloudinary `public_id` + custom Next loader + browser pre-resize pipeline; adapt to independent DEKOY Cloudinary env vars. |
| `lib/productStore.ts`, `collectionStore.ts`, `sectionStore.ts`, `settingsStore.ts`, `api.ts` | **Remove** | Replaced by Next.js Server Components + Mongoose `services/` + `unstable_cache`/tags + Zustand (cart/UI only). No `axios`. |
| `lib/metaPixel.ts`, `lib/tiktok.ts`, `lib/i18n/*`, `lib/account.ts`, `lib/subscribers.ts`, `lib/restock.ts` | **Remove** | Client-specific tracking pixels, Arabic i18n, customer accounts, newsletters, and restock modules are strictly excluded. |

---

## 7. Admin & CMS Components

| Reference File / Pattern | Classification | DEKOY Implementation Notes |
| :--- | :--- | :--- |
| `components/account/*` & `app/signin`, `app/signup`, `app/account/*` | **Remove** | Customer authentication & dashboards explicitly excluded. |
| `app/admin/(dashboard)/customers`, `subscribers`, `restock-requests`, `discounts`, `delivery-locations`, `products`, `collections`, `orders`, `charts/*` | **Remove (MVP) / Defer** | Unrelated client modules removed. Full Product/Order/Inventory CMS is deferred pending Phase 0 scope decision (see `DECISIONS.md`). |
| `admin/AdminLoginGate.tsx` & `lib/adminAuth.ts` | **Rebuild** | Replace `sessionStorage` JWT with **Auth.js** server-verified login (`/admin/login`) + protected `/admin/(protected)/layout.tsx`. |
| `admin/settings/page.tsx` (Homepage Slider section) & `admin/ImageUploader.tsx` & `admin/dragReorder.tsx` | **Rebuild** | Build dedicated `/admin/hero` CMS with independent `HeroSlide` CRUD, Cloudinary desktop/mobile uploads, focal point picker, overlay/color/alignment controls, drag-and-drop + accessible up/down reorder, live desktop/mobile preview, draft/publish/schedule workflow, and global hero settings panel. |
