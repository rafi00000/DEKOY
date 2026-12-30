# DEKOY — System & Software Architecture

## 1. Architectural Pattern: Modular Full-Stack Next.js Monolith

DEKOY consolidates the storefront, secure admin Hero CMS, business services, and MongoDB data access into **one modular Next.js App Router application** deployed to Vercel.

### Why Monolith Over Reference's Split Express + Next.js Setup
1. **Single deployment & origin:** Eliminates CORS allowlist juggling, separate cold starts, double Vercel project configuration, and the client `axios` network hop.
2. **Server Components by default:** Storefront pages read MongoDB directly in Server Components through cached service functions — zero client waterfall on first paint and minimal client JavaScript.
3. **Strict separation of concerns inside one repo:** UI (`components/`, `app/`), domain/business logic (`services/`, `features/`), validation (`validations/`), data access (`models/`, `lib/mongodb.ts`), and commerce integration (`services/commerce/`) remain cleanly decoupled so any future capability (e.g., live payment gateway or full catalog CMS) plugs in without rewriting UI.
4. **No unnecessary infrastructure:** No Express, no Redis, no Redux, no microservices, no SQL/Prisma.

---

## 2. Technology Stack (Target Lock for Phase 1)

- **Framework:** Next.js App Router (TypeScript `strict: true`, Node.js runtime for DB routes/actions)
- **Package Manager:** `pnpm`
- **UI & Styling:** Tailwind CSS v4, customized shadcn/ui + Radix UI primitives, Lucide React icons
- **Motion & Media UI:** Motion (`motion/react`), Embla Carousel (`embla-carousel-react`)
- **Client State & Forms:** Zustand (cart & drawer UI), React Hook Form + Zod
- **Database:** MongoDB Atlas via Mongoose (serverless-cached singleton connection)
- **Admin Auth:** Auth.js (admin-only Credentials + encrypted HTTP-only JWT cookie session; bcryptjs password hashing)
- **Media CDN:** Cloudinary (server-signed uploads, `public_id` storage, custom `next/image` loader)
- **Testing:** Vitest (unit/service/API tests) + Playwright (multi-viewport responsive & E2E tests)
- **Hosting:** Vercel + Git/GitHub (independent DEKOY repo, DB, Cloudinary account)

*(Compatibility gate at Phase 1 start: verify exact mutually compatible stable versions of Next.js, React, Auth.js, Zod, and Mongoose before locking `package.json`.)*

---

## 3. Directory & Module Structure

```text
d:\Dekoy_web\
├── docs/                          # Phase 0 & living architecture docs (11 files)
├── public/                        # Static brand assets (favicon, placeholder SVGs)
├── scripts/
│   ├── seed-catalog.ts            # Idempotent fashion catalog & sample hero seed
│   └── seed-admin.ts              # CLI helper to create/rotate hashed admin record
├── src/
│   ├── app/
│   │   ├── (storefront)/          # Public storefront route group (shared Header/Footer)
│   │   │   ├── layout.tsx
│   │   │   ├── page.tsx           # Homepage (SSR + cached hero/catalog reads)
│   │   │   ├── shop/page.tsx      # Full catalog PLP
│   │   │   ├── collections/
│   │   │   │   ├── page.tsx       # All collections index
│   │   │   │   └── [slug]/page.tsx # Collection/Category/Sale/New/Best Sellers PLP
│   │   │   ├── products/[slug]/page.tsx # Product Detail Page (PDP)
│   │   │   ├── search/page.tsx
│   │   │   ├── cart/page.tsx
│   │   │   ├── checkout/page.tsx
│   │   │   ├── orders/[orderNumber]/page.tsx
│   │   │   ├── about/page.tsx
│   │   │   ├── contact/page.tsx
│   │   │   ├── faq/page.tsx
│   │   │   ├── shipping-returns/page.tsx
│   │   │   ├── privacy/page.tsx
│   │   │   └── terms/page.tsx
│   │   ├── admin/
│   │   │   ├── login/page.tsx     # Admin-only sign-in (noindex)
│   │   │   └── (protected)/
│   │   │       ├── layout.tsx     # Server-side Auth.js guard + Admin Shell
│   │   │       ├── page.tsx       # Redirects or overview -> Hero CMS
│   │   │       └── hero/page.tsx  # Dynamic Hero CMS Manager
│   │   ├── api/
│   │   │   ├── auth/[...nextauth]/route.ts
│   │   │   ├── hero/route.ts      # Public GET (published + active + in-schedule only)
│   │   │   ├── products/route.ts  # Public GET catalog/search/filter
│   │   │   ├── products/[slug]/route.ts
│   │   │   ├── checkout/route.ts  # Guest order creation (via CommerceAdapter)
│   │   │   ├── orders/[orderNumber]/route.ts
│   │   │   └── admin/
│   │   │       ├── hero/slides/route.ts          # GET all (incl. drafts), POST create
│   │   │       ├── hero/slides/[id]/route.ts     # PATCH update, DELETE remove
│   │   │       ├── hero/slides/reorder/route.ts  # PATCH atomic sortOrder update
│   │   │       ├── hero/settings/route.ts        # GET/PATCH global hero settings
│   │   │       └── media/upload/route.ts         # POST validated Cloudinary upload
│   │   ├── layout.tsx             # Root HTML, Manrope font, global metadata
│   │   ├── globals.css            # Centralized DEKOY semantic CSS tokens
│   │   ├── robots.ts
│   │   ├── sitemap.ts
│   │   ├── not-found.tsx
│   │   └── error.tsx
│   ├── components/
│   │   ├── ui/                    # Customized shadcn/ui primitives (Button, Sheet, Dialog, etc.)
│   │   ├── layout/                # AnnouncementBar, Header, MobileMenu, Footer, SupportWidget
│   │   ├── hero/                  # HeroCarousel, HeroSlidePicture, HeroCopy, HeroFallback
│   │   ├── product/               # ProductCard, ProductGrid, ProductRail, Gallery, VariantPicker, SizeGuide
│   │   ├── storefront/            # EditorialFeature, BrandStory, TrustStrip, FilterDrawer, SearchModal
│   │   └── admin/                 # AdminShell, HeroSlideList, HeroSlideEditor, HeroPreview, ImageUploader
│   ├── features/
│   │   ├── cart/                  # CartDrawer, CartLineItem, CartSummary
│   │   ├── checkout/              # CheckoutForm, CheckoutSummary, OrderConfirmation
│   │   └── hero/                  # Hero scheduling helpers, focal point math, overlay contrast helpers
│   ├── models/                    # Mongoose schemas & model exports (hot-reload safe)
│   ├── lib/
│   │   ├── mongodb.ts             # Cached Mongoose connection (Node.js runtime)
│   │   ├── auth.ts                # Auth.js v5 config + requireAdmin() helper
│   │   ├── cloudinary.ts          # Server Cloudinary SDK + upload/delete helpers
│   │   ├── imageLoader.ts         # Custom Next.js image loader for Cloudinary public_ids
│   │   ├── money.ts               # Integer minor-unit math & currency formatting
│   │   ├── cache.ts               # Time-aware cache tags & revalidation helpers
│   │   └── rateLimit.ts           # Lightweight in-memory/IP rate limiting for login & checkout
│   ├── services/
│   │   ├── heroService.ts         # Storefront read (scheduled filter) & admin CRUD
│   │   ├── catalogService.ts      # Product, Category, Collection queries
│   │   ├── mediaService.ts        # Upload validation, Cloudinary & Media collection sync
│   │   └── commerce/
│   │       ├── types.ts           # CommerceAdapter interface
│   │       └── mockAdapter.ts     # Labeled MockCommerceAdapter (server-validated, idempotent)
│   ├── validations/               # Shared Zod schemas (hero, media, checkout, catalog)
│   ├── stores/                    # Zustand stores (useCartStore, useUiStore)
│   ├── config/                    # Site, currency, shipping regions, payment options config
│   ├── hooks/                     # Custom React hooks (useReducedMotion, useMediaQuery, etc.)
│   └── types/                     # Shared DTO & domain TypeScript interfaces
├── tests/
│   ├── unit/                      # Vitest tests (money, scheduling, validations, commerce)
│   └── e2e/                       # Playwright responsive & CMS/checkout tests
└── .env.example
```

---

## 4. Database Connectivity & Runtime Rules

- **Runtime:** Every Route Handler, Server Action, and Server Component touching Mongoose runs on the **Node.js runtime** (`export const runtime = 'nodejs'` where needed). Edge middleware does **not** import Mongoose; middleware only checks lightweight cookie presence while full cryptographic session/role verification executes in Node.js server layouts and handlers (`requireAdmin()`).
- **Serverless Connection Caching (`src/lib/mongodb.ts`):**
  - Stores `{ conn, promise }` on `globalThis.__mongooseCache` to reuse connections across warm serverless invocations and dev HMR reloads.
  - Configures `maxPoolSize: 10`, `minPoolSize: 0`, `serverSelectionTimeoutMS: 8000`, `bufferCommands: false`.
- **Model Recompilation Prevention:** Every model file exports `mongoose.models.HeroSlide || mongoose.model('HeroSlide', HeroSlideSchema)`.

---

## 5. Caching, Time-Aware Scheduling & Revalidation Strategy

1. **Storefront Hero Reads (`getPublishedHeroData`):**
   - Queries `heroSettings` and `heroSlides` (`isActive: true`, `publicationStatus: 'published'`, `startsAt <= now`, `endsAt > now`).
   - Wrapped with `unstable_cache` (or Next.js cache tags `['hero']`) using **dynamic time-aware TTL**: computes the earliest upcoming `startsAt` or `endsAt` across active published slides and sets `revalidate = Math.min(300, secondsUntilNextBoundary)` (minimum `5s`).
   - **Result:** Scheduled slides automatically appear/disappear on time **without manual republishing or redeployment**.
2. **Instant Admin Publishing:**
   - Every admin Hero CMS mutation (create, edit, publish, unpublish, reorder, delete, toggle global enabled/autoplay) invokes `revalidateTag('hero')` and `revalidatePath('/')`.
   - Storefront reflects published changes on the very next request without redeployment.
3. **Admin & Drafts Never Cached:**
   - `/admin/:path*` and `/api/admin/:path*` carry `Cache-Control: no-store, must-revalidate` and `X-Robots-Tag: noindex, nofollow`.

---

## 6. Security Architecture

- **Admin-Only Auth (Auth.js):**
  - Credentials validated against `admins` MongoDB collection (`email`, `passwordHash` via bcryptjs, `role: 'admin'`, `isActive: true`). Zero hardcoded credentials in source code.
  - Signed, encrypted, `HttpOnly`, `SameSite=Lax`, `Secure` (in production) session cookies.
  - Rate limiting on login attempts (e.g., 10 attempts per IP per 15 min) with generic error messages (never leaking whether an email exists).
- **Defense-in-Depth Authorization:**
  - Protected admin layout (`app/admin/(protected)/layout.tsx`) calls `await requireAdmin()` server-side and redirects unauthenticated requests to `/admin/login`.
  - **Every** `/api/admin/*` route handler and Server Action independently calls `await requireAdmin()` at the top of the handler before parsing mutations.
- **URL & File Upload Hardening:**
  - CTA URLs validated strictly to allow relative paths (`/shop`, `/collections/...`) or `https://` URLs; rejects `javascript:`, `data:`, and protocol-relative `//` URLs.
  - Image uploads validate MIME type (`image/jpeg`, `image/png`, `image/webp`, `image/avif`), magic bytes, and size cap (e.g. `5MB` raw upload after client resize).
- **Security Headers (`next.config.ts`):** `X-Content-Type-Options: nosniff`, `X-Frame-Options: DENY`, `Referrer-Policy: strict-origin-when-cross-origin`, `Permissions-Policy`, `poweredByHeader: false`.

---

## 7. Commerce Adapter Architecture (Mock-Ready, Production-Extensible)

To satisfy Section 11 without inventing payment credentials or simulating fake external payments:
- `CommerceAdapter` interface defines: `validateCart(lines)`, `calculateTotals(lines, shippingMethod, discountCode)`, `createOrder(payload, idempotencyKey)`, and `getOrder(orderNumber)`.
- **`MockCommerceAdapter`** (default until live integration approval):
  - Performs **real server-side validation** against MongoDB `products` (re-reads prices in minor units, verifies variant SKU existence & stock).
  - Performs **atomic conditional stock decrement** (`updateOne` matching `variants.sku` and `variants.stock >= qty`, with rollback on multi-line failure or MongoDB transaction when replica set supports it).
  - Stores an **idempotent** order document in `orders` with `isMockOrder: true`, `paymentStatus: 'mock_pending'`, and full historical item snapshots.
  - UI displays a clear, calm notice on checkout and order confirmation indicating that online payment processing is in **Demo / Mock Mode** pending live payment gateway configuration.
