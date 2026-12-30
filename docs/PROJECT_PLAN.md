# DEKOY — Master Project Plan & Roadmap

**Project:** DEKOY Premium Mobile-First Fashion Storefront & Dynamic Hero CMS  
**Database:** MongoDB (Atlas + Mongoose)  
**Architecture:** Modular Next.js App Router Full-Stack Monolith  
**Status:** Phase 0 — Planning & Approval Gate (No implementation started)

---

## 1. Objective & Success Criteria

Build **DEKOY**, an independent, fast, premium, soothing, mobile-first fashion e-commerce storefront with a Bottle Green brand identity, rounded pill buttons, calm motion, Coba-inspired conversion-focused layout patterns, MongoDB persistence, and a secure dashboard-controlled dynamic hero CMS.

### Quality Targets
- **Mobile-first fidelity:** Designed at `390px` first; verified across `320, 360, 375, 390, 430, 768, 1024, 1280, 1440px` with zero horizontal overflow.
- **Core Web Vitals targets (measured in Phase 6):** `LCP <= 2.5s`, `INP <= 200ms`, `CLS <= 0.1`.
- **Accessibility:** WCAG 2.2 AA compliance (contrast verified, 44px primary touch targets where practical, keyboard navigation, visible focus rings, `prefers-reduced-motion`).
- **Security:** Server-side Auth.js session enforcement on every `/admin` route, Server Action, and `/api/admin/*` handler; zero hardcoded credentials; drafts never exposed publicly.
- **Zero client contamination:** Independent repository, MongoDB database, Cloudinary cloud/folder, and Vercel deployment. Zero COBA assets, copy, credentials, or tracking pixels.

---

## 2. Scope Boundary

### Included in MVP (Phases 1–6)
- **Storefront Pages:** Homepage, Announcement bar, Responsive Header & Mega-menu, Mobile Navigation Drawer, Dynamic Campaign Hero, Categories, New Arrivals, Featured Editorial Collection, Best Sellers, Signature/Seasonal Drop, Sale Collection, Brand Story, Trust/Support section, Footer & Configurable Support.
- **Discovery & Merchandising:** Shop (`/shop`), Collection pages (`/collections`, `/collections/[slug]`), Search (`/search` + modal), Filters (category, size, color, price, availability), Sorting, Active Filter Chips, Clear All, URL synchronization.
- **Product Experience:** Product Detail Page (`/products/[slug]`) with gallery, swipe & zoom lightbox, size + color variant selection, size guide modal, stock status, quantity selector, Add to Bag, sticky mobile Add to Bag, structured tabs/accordions (Description, Fabric, Fit, Care, Delivery/Returns), and Related Products.
- **Cart & Guest Checkout:** Slide-over Cart Drawer + `/cart` page, Zustand persistence, quantity limits, promo/discount slot, Guest Checkout (`/checkout`) with configurable shipping/currency/payment options, Order Confirmation (`/orders/[orderNumber]`), backed by a clearly labeled **Mock Commerce Adapter** until live payment/order integration is approved.
- **Supporting Pages:** About (`/about`), Contact (`/contact`), FAQ (`/faq`), Shipping & Returns (`/shipping-returns`), Privacy Policy (`/privacy`), Terms (`/terms`).
- **Admin & Dynamic Hero CMS:** Secure admin-only login (`/admin/login`) via Auth.js, protected `/admin` shell, full Hero CMS (`/admin/hero`) supporting multi-slide CRUD, Cloudinary uploads (desktop + mobile), focal points, text/overlay/alignment settings, drag-and-drop + accessible button reorder, mobile/desktop live preview, draft/publish/schedule lifecycle, global hero settings (enable/disable, autoplay, duration), and immediate storefront cache revalidation + time-aware scheduling.

### Explicitly Excluded
- Customer login, registration, account dashboard, profile management, customer password reset.
- Email services (Resend/SMTP), newsletter signup forms, email marketing, subscriber management.
- Jersey/apparel name-and-number personalization.
- Unrelated COBA client modules (restock WhatsApp queues, TikTok/Meta pixels, Qatar-hardcoded areas).

### Pending Scope Decision (Confirm Before Production Launch)
- **Full Store Admin CMS** (admin CRUD for Products, Categories, Collections, Inventory, Orders, Delivery/Shipping Settings) vs. **Lightweight Hero CMS + Seeded MongoDB Catalog** for initial launch. See `docs/DECISIONS.md`.

---

## 3. Phased Implementation Roadmap & Quality Gates

### Phase 0 — Reference Audit & Architecture Approval *(Current Phase)*
- **Deliverables:** All 11 planning documents in `docs/`, audited live desktop/mobile screenshots of `cobasports.com`, verified stack comparison, migration cost analysis, and approval questions.
- **Exit Gate:** Explicit user approval of stack, design system, data schema, Hero CMS design, and open product/scope questions.

### Phase 1 — Project Scaffold, Design Tokens, Typography, Motion & Core UI Primitives
- Initialize independent Next.js App Router + TypeScript strict + pnpm + Tailwind CSS v4 + customized shadcn/ui + Radix UI + Lucide + Motion + Embla + Zustand + React Hook Form + Zod + Vitest + Playwright.
- Implement centralized semantic CSS tokens (`globals.css`), Manrope font setup, Bottle Green + Warm Ivory palette, rounded pill buttons, card/input/sheet radii, calm motion primitives, skeletons, and empty/error states.
- **Gate:** `pnpm lint`, `pnpm typecheck`, `pnpm build`, component visual sanity check across `390px` and `1440px`.

### Phase 2 — Layout Shell, Navigation, Footer & Reference-Based Homepage
- Build Announcement Bar, Sticky Header (desktop mega-menu + search trigger + bag badge), Mobile Navigation Drawer (with visual category strip), Footer (Deep Forest `#003D2E`, support card, 4-column links, watermark, legal links), and configurable support entry point.
- Build modular homepage sections following the audited Coba rhythm adapted for DEKOY: Dynamic Hero (connected to service layer with graceful fallback), Categories Rail, New Arrivals Rail, Featured Editorial Collection, Best Sellers Rail, Signature/Seasonal Drop, Brand Story, Trust/Support strip.
- Seed realistic placeholder fashion products, categories, and collections into MongoDB (with safe idempotent seed script).
- **Gate:** Mobile (`390px`) & Desktop (`1440px`) browser screenshot comparison against Coba reference & DEKOY design system; zero horizontal overflow check at `320px–1440px`.

### Phase 3 — Dynamic Hero CMS, Admin Auth, MongoDB, Cloudinary & Publishing
- Configure MongoDB/Mongoose connection singleton (serverless-safe, Node.js runtime, model cache guard) and collections (`heroSlides`, `heroSettings`, `admins`, `media`, `siteSettings`, catalog collections).
- Implement Auth.js admin-only authentication (Credentials provider with bcrypt password hash in `admins` collection, HTTP-only signed session cookie, rate limiting, server-side guards on `/admin/*`, Server Actions, and `/api/admin/*`).
- Implement Cloudinary upload endpoint with file type/size validation, client-side resize, `public_id` storage, and custom Next.js image loader.
- Build `/admin/hero`: slide list, create/edit form (desktop/mobile images, focal points, alt, heading, subtitle, primary/secondary CTAs, alignment, text color, overlay color/opacity), drag-and-drop + up/down accessible reorder, mobile/desktop live preview, save draft, publish, start/end schedule, delete with confirmation, and global hero settings (enable/disable, autoplay, interval).
- Implement time-aware caching + instant on-demand revalidation (`revalidateTag`) so publishing updates storefront immediately and scheduled start/end times take effect automatically without redeployment.
- **Gate:** Full E2E test of login, unauthorized access rejection, image upload, draft non-visibility on public storefront, publish -> immediate storefront update, schedule window filtering, reorder persistence, and cache behavior.

### Phase 4 — Catalog Discovery, Collections, Search, Filters & Product Detail Pages
- Build `/shop`, `/collections`, `/collections/[slug]` (supporting new arrivals, best sellers, featured, sale, seasonal), and `/search` + quick Search Modal.
- Build URL-synced Filter Drawer (category, size, color, price range, in-stock toggle), Sort selector, Active Filter Chips, Clear All, Loading Skeletons, and Empty States.
- Build `/products/[slug]`: responsive `3:4` gallery with swipe & zoom lightbox, size + color variant selectors with real stock enforcement, Size Guide modal, quantity stepper, Add to Bag, mobile sticky Add to Bag bar, structured accordions (Description, Fabric, Fit, Care, Delivery & Returns), and Related Products rail.
- **Gate:** Browser verification of desktop/mobile PLP & PDP, filter URL sync, variant stock constraints (cannot add sold-out variant), size guide, and zero badge/button collisions at `320px–390px`.

### Phase 5 — Cart, Guest Checkout, Supporting Pages & Commerce Adapter
- Build Zustand-backed Cart Store (persisted in `localStorage`, live catalog price/stock reconciliation, invalid quantity prevention, promo code slot) + Slide-over Cart Drawer + `/cart` page.
- Build Guest Checkout (`/checkout`) with React Hook Form + Zod (name, phone, delivery address, configurable region/delivery method, configurable payment method, order summary, server validation, error handling) and Order Confirmation (`/orders/[orderNumber]`).
- Implement `CommerceAdapter` with clearly labeled `MockCommerceAdapter` (validating prices, stock, totals in integer minor units server-side, creating idempotent order records with historical item snapshots, and clearly indicating mock/test checkout mode without fabricating real payment gateways).
- Build Supporting Pages: `/about`, `/contact`, `/faq`, `/shipping-returns`, `/privacy`, `/terms`.
- **Gate:** Cart persistence across reload, checkout validation & error handling, idempotent order creation test, responsive verification of checkout and all supporting pages.

### Phase 6 — Security, Accessibility, SEO, Performance, Testing & Deployment Readiness
- Security audit: headers (`X-Content-Type-Options`, `X-Frame-Options`, `Referrer-Policy`, `Permissions-Policy`, CSP review), `no-store` & `noindex` on `/admin` and drafts, input sanitization, rate limiting, secret hygiene.
- Accessibility audit: WCAG 2.2 AA contrast verification, keyboard traversal, focus traps in drawers/modals, ARIA roles/live regions, reduced motion.
- SEO: Per-route metadata, canonical URLs, `sitemap.ts`, `robots.ts` (disallowing `/admin`, `/checkout`, `/cart`, `/api`), Open Graph tags, JSON-LD `Product` & `Organization` structured data.
- Performance measurement: Run Lighthouse/Playwright metrics to verify LCP, INP, CLS against targets (report measured numbers; optimize any regressions).
- Automated verification: Vitest unit/service tests + Playwright E2E suite across `320, 360, 375, 390, 430, 768, 1024, 1280, 1440px`, plus `pnpm lint`, `pnpm typecheck`, `pnpm build`.
- Deployment readiness: `.env.example`, MongoDB Atlas index/seed instructions, Cloudinary setup, Vercel deployment checklist.

---

## 4. Risks & Mitigations

| Risk | Severity | Mitigation |
| :--- | :--- | :--- |
| **Scheduled Hero Slides Stale in Cache** | High | Compute next scheduled boundary (`min(future startsAt, future endsAt)`) and clamp Next.js cache `revalidate` TTL to `min(defaultTtl, secondsUntilNextTransition)` alongside on-demand `revalidateTag('hero')` on admin mutations. |
| **Auth.js + Next.js 15/16 Compatibility** | Medium | Audit and lock mutually compatible stable versions (e.g., Next.js 15 LTS + Auth.js v5 stable/beta or verified Next 16 compatible release) before scaffolding in Phase 1; document exact lock in `DECISIONS.md`. |
| **Serverless MongoDB Connection Exhaustion** | High | Cache Mongoose connection promise on `globalThis`, tune `maxPoolSize: 10`, enforce Node.js runtime (`export const runtime = 'nodejs'`), and prevent model recompilation via `mongoose.models.X \|\| mongoose.model(...)`. |
| **Concurrent Overselling / Price Tampering** | High | Never trust client prices/totals; compute in integer minor units on server from DB product records; use atomic conditional `$inc` (`'variants.stock': { $gte: qty }`) or MongoDB transactions on checkout. |
| **Placeholder Brand Assets** | Medium | Use cohesive, high-resolution, royalty-free editorial fashion imagery or clean placeholder photography with consistent `3:4` crops and clear asset-swap documentation until DEKOY brand photography & logo are supplied. |
| **Scope Creep into Full Store ERP** | Medium | Keep Phase 1–6 focused strictly on Storefront + Hero CMS + Seeded Catalog + Mock Commerce Adapter unless the user explicitly approves expanding admin scope in Phase 0. |
