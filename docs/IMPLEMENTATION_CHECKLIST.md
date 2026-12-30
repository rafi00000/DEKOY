# DEKOY — Implementation & Quality Gate Checklist

*(Do not check off items until implemented AND objectively verified via lint, typecheck, build, automated tests, or live browser screenshot inspection.)*

---

## Phase 0 — Reference Audit & Architecture Approval
- [x] Clone & inspect `https://github.com/rafi00000/ecommerce` (framework, dependencies, routes, components, styling, state, DB, APIs, auth, hero management, deploy config)
- [x] Audit live `https://cobasports.com/` on Desktop (`1440×900`) & Mobile (`390×844`) with screenshots
- [x] Verify target workspace `d:\Dekoy_web` is clean and independent
- [x] Create all 11 Phase 0 planning documents in `docs/`
- [x] **GATE:** User reviews and approves plan, stack, design system, and open questions in `docs/DECISIONS.md`

---

## Phase 1 — Foundation: Scaffold, Design Tokens, Typography, Motion & Core UI
- [ ] Initialize independent Next.js App Router + TypeScript strict + `pnpm` project in `d:\Dekoy_web`
- [ ] Lock stable mutually compatible versions (Next.js, React, Tailwind v4, shadcn/ui, Radix, Motion, Embla, Lucide, Zustand, RHF, Zod, Mongoose, Auth.js, Cloudinary, Vitest, Playwright)
- [ ] Configure `next.config.ts` (security headers, Cloudinary custom image loader, `poweredByHeader: false`)
- [ ] Create `.env.example` documenting all required independent service variables (zero secrets committed)
- [ ] Implement `src/app/globals.css` with centralized DEKOY semantic tokens (Bottle Green `#006A4E`, Deep Forest `#003D2E`, Warm Ivory `#F8F7F2`, Soft Sage `#DCE7DD`, Muted Sand `#E8DFD0`, Charcoal `#202823`, White `#FFFFFF`)
- [ ] Configure `Manrope` typography + fluid scale + `4/8px` spacing + radii (`pill`, `12–16px` cards, `10–12px` inputs, `20–24px` bottom sheets)
- [ ] Configure calm motion tokens + `prefers-reduced-motion` + `<Reveal />` + `<Skeleton />` primitives
- [ ] Customize shadcn/ui primitives (Button pills with all 6 states, Sheet, Dialog, Accordion, Input, Select, Switch, Badge, AlertDialog, Sonner)
- [ ] **GATE:** `pnpm lint`, `pnpm typecheck`, `pnpm build` pass cleanly; WCAG AA contrast verified

---

## Phase 2 — Layout Shell, Navigation, Footer & Reference-Based Homepage
- [ ] Implement `AnnouncementBar` (dismissible, Deep Forest `#003D2E`, driven by `siteSettings`)
- [ ] Implement sticky `Header` (desktop mega-menu + search trigger + bag count badge; mobile `☰`, `🔍`, centered `DEKOY`, bag badge)
- [ ] Implement `MobileMenu` drawer (large links, swipeable visual categories, utility links, safe-area padding)
- [ ] Implement `Footer` (Deep Forest `#003D2E`, inset support banner, 4-col grid, DEKOY watermark, legal bar) & non-overlapping configurable support widget
- [ ] Build modular homepage sections: Dynamic Hero (with graceful fallback), Categories Rail, New Arrivals Rail, Featured Editorial Collection, Best Sellers Rail, Signature/Seasonal Drop, Brand Story, Trust/Support Strip
- [ ] Create idempotent seed script (`scripts/seed-catalog.ts`) with realistic placeholder fashion products (multi-size + multi-color variants, unique SKUs, genuine discounts)
- [ ] **GATE:** Browser screenshot comparison on `390px` & `1440px` vs Coba reference & DEKOY palette; zero horizontal overflow across `320–1440px`

---

## Phase 3 — Dynamic Hero CMS, Admin Auth, MongoDB, Cloudinary & Publishing
- [ ] Implement `src/lib/mongodb.ts` (Node.js runtime, serverless cached connection, hot-reload model guard)
- [ ] Implement Mongoose models (`HeroSlide`, `HeroSettings`, `Product`, `Category`, `Collection`, `Order`, `SiteSettings`, `Admin`, `Media`) with unique indexes & intra-product SKU validation
- [ ] Implement `scripts/seed-admin.ts` to create hashed admin credential in MongoDB `admins`
- [ ] Configure Auth.js admin-only authentication (`/admin/login`, HTTP-only signed session cookie, rate limiting, `requireAdmin()` server guard)
- [ ] Implement Cloudinary upload service (`POST /api/admin/media/upload`) with MIME/magic-byte/size validation & `media` ledger
- [ ] Build `/admin/hero` CMS UI:
  - [ ] Global Hero Settings (enable/disable, autoplay on/off, interval ms)
  - [ ] Slide list with status badges (`Draft`, `Published`, `Scheduled`, `Expired`, `Inactive`) & quick active toggle
  - [ ] Slide create/edit form (desktop/mobile images, focal points, alt, heading, subtitle, primary/secondary CTAs, alignment, text color, overlay color/opacity, draft/publish, start/end schedule)
  - [ ] Drag-and-drop reorder + keyboard-accessible Move Up / Move Down buttons
  - [ ] Live Mobile (`390px`) & Desktop (`1440px`) preview rendering actual hero component
  - [ ] Delete with confirmation dialog
- [ ] Implement instant cache invalidation (`revalidateTag('hero')` + `revalidatePath('/')`) AND time-aware cache TTL for scheduled `startsAt`/`endsAt` transitions
- [ ] **GATE:** Automated & browser tests confirm: unauthenticated `/admin` & `/api/admin/*` blocked (`401`/redirect); drafts hidden publicly; upload works; publish updates homepage immediately without redeploy; scheduled windows work automatically; reorder persists

---

## Phase 4 — Catalog Listings, Collections, Search, Filters & Product Detail
- [ ] Build `/shop`, `/collections`, `/collections/[slug]` with URL-synced filter state
- [ ] Build `FilterDrawer` (mobile bottom sheet `24px` top radius; desktop side drawer) with Category, Size, Color, Price range, In-Stock filters + Sort dropdown + Active Filter Chips + Clear All
- [ ] Build `SearchModal` (lazy-loaded) + `/search` page
- [ ] Build `ProductCard` (`3:4` cover imagery, secondary hover image, genuine discount badge, color dots, sold-out state, zero mobile badge/icon collisions)
- [ ] Build `/products/[slug]` (PDP):
  - [ ] Swipeable `3:4` gallery + lazy-loaded zoom `ImageLightbox`
  - [ ] Size + Color variant selectors tied to real SKU stock (unavailable combinations clearly disabled)
  - [ ] `SizeGuideDialog` modal
  - [ ] Stock indicator, quantity stepper capped at variant stock, Add to Bag, mobile sticky Add-to-Bag bar
  - [ ] Structured accordions: Description, Fabric, Fit, Care, Delivery & Returns
  - [ ] Related Products rail
- [ ] **GATE:** Browser verification across `320–1440px`; filter URL sync tested; variant selection & sold-out blocking verified; zero card overlaps

---

## Phase 5 — Cart, Guest Checkout, Supporting Pages & Commerce Adapter
- [ ] Build Zustand `useCartStore` (persisted in `localStorage`, live price/stock sync, invalid quantity prevention, promo slot)
- [ ] Build `CartDrawer` & `/cart` page (add/remove, qty steppers, selected size+color, subtotal, shipping estimate, discounts, empty state)
- [ ] Implement `CommerceAdapter` + clearly labeled `MockCommerceAdapter` (server-side price/stock/total validation in minor units, atomic conditional stock decrement, idempotent order creation, historical item snapshots)
- [ ] Build `/checkout` guest-only flow (RHF + Zod: name, phone, address, configurable region/delivery method, configurable payment method, order summary, clear mock mode banner, error handling)
- [ ] Build `/orders/[orderNumber]` confirmation receipt page
- [ ] Build supporting pages: `/about`, `/contact`, `/faq`, `/shipping-returns`, `/privacy`, `/terms`
- [ ] **GATE:** Cart reload persistence verified; checkout validation & error states tested; idempotent order creation verified; mock checkout clearly labeled

---

## Phase 6 — Security, Accessibility, SEO, Performance, Testing & Deployment Readiness
- [ ] Verify security headers, `no-store` / `noindex` on `/admin` and drafts, URL sanitization, zero exposed secrets
- [ ] Accessibility audit (WCAG 2.2 AA): keyboard-only traversal, visible focus rings, ARIA labels/live regions, reduced motion, 44px touch targets
- [ ] SEO verification: per-page metadata, canonicals, Open Graph, `sitemap.ts`, `robots.ts`, `Product` & `Organization` JSON-LD
- [ ] Performance measurement: measure and record actual LCP, INP, CLS (targets: `<= 2.5s`, `<= 200ms`, `<= 0.1`)
- [ ] Run Vitest unit/service/API test suite (money, scheduling, validations, commerce integrity)
- [ ] Run Playwright responsive & E2E test suite across `320, 360, 375, 390, 430, 768, 1024, 1280, 1440px`
- [ ] Final `pnpm lint`, `pnpm typecheck`, `pnpm build` green with zero errors
- [ ] Verify deployment docs (`.env.example`, MongoDB Atlas setup, Cloudinary setup, Vercel deploy guide)
