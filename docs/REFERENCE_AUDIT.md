# DEKOY — Reference Audit (`rafi00000/ecommerce` & `cobasports.com`)

**Audit Date:** 2026-12-29  
**Reference Repository:** `https://github.com/rafi00000/ecommerce` (cloned & inspected locally in scratch workspace)  
**Live Reference Storefront:** `https://cobasports.com/` (inspected live at `1440×900` desktop and `390×844` mobile)  
**Target Workspace:** `d:\Dekoy_web` (verified empty prior to Phase 0 docs)

---

## 1. Executive Summary

Both the reference repository and the live production site (`https://cobasports.com/`) were directly accessible and audited in full. The reference storefront is a well-crafted, fast, mobile-conscious e-commerce storefront built around a clean light editorial canvas, pill-shaped CTAs, `4:5` cards, horizontal scroll-snap rails, a full-bleed cross-fading hero, and a slide-over cart drawer.

However, the reference architecture is split into two separately deployed Vercel apps (`frontend/` Next.js + `backend/` Express 5 with raw `mongodb` driver), includes customer accounts, email marketing/Resend, Arabic i18n, and jersey personalization that are **explicitly out of scope for DEKOY**, and implements hero management only as an embedded array inside a single `settings` document lacking drafts, scheduling, focal points, overlay controls, and previews.

DEKOY will retain and refine Coba Sports' proven storefront layout grammar while rebuilding on an independent, modular **Next.js App Router + TypeScript + MongoDB/Mongoose + Auth.js + Cloudinary** full-stack monolith tailored to DEKOY's soothing **Bottle Green** fashion identity.

---

## 2. Verified Reference Stack vs. Preferred DEKOY Stack

| Layer | Verified Reference (`rafi00000/ecommerce`) | Preferred DEKOY Stack | Migration / Adaptation Cost & Rationale |
| :--- | :--- | :--- | :--- |
| **Application Topology** | Split 2-project deployment (`frontend/` Next.js + `backend/` Express 5 `index.js` 3,237 LOC) | **Single modular Next.js App Router monolith** (storefront + admin + Route Handlers/Server Actions) | **Medium (High payoff):** Eliminates second Vercel project, CORS complexity, `axios` hop, and separate cold-start latency. |
| **Framework & React** | Next.js `16.2.10`, React `19.2.4`, TypeScript `5` (`strict: true`) | Next.js App Router (latest stable 15/16), React 19, TypeScript strict | **Low:** Same App Router model; lock stable mutually compatible versions with Auth.js + Mongoose. |
| **Package Manager** | `npm` (`package-lock.json` in root, frontend, backend) | `pnpm` | **Low:** Clean independent repo initialized with `pnpm`. |
| **Styling & UI** | Tailwind CSS v4 (`@tailwindcss/postcss`), `shadcn` v4 (`radix-nova`), `radix-ui` `1.6.7`, `tw-animate-css`, `lucide-react` `1.27.0`, `sonner` | Tailwind CSS v4, customized shadcn/ui + Radix UI, Lucide React | **Low:** Tokenized CSS architecture (`@theme inline`) adapts cleanly to DEKOY semantic Bottle Green palette and Manrope typography. |
| **Motion & Carousel** | `motion` `13.1.0` (dynamically imported in `HeroCopy`), CSS transitions/keyframes (`Reveal`, `hero-zoom`), `embla-carousel-react` `8.6.0` (installed; rails use native CSS scroll-snap) | Motion (Framer Motion) for meaningful complex transitions, CSS transforms/opacity by default, Embla Carousel for swipeable hero/galleries | **Low:** Reference already splits `motion` off critical LCP path; DEKOY removes intro preloader and softens easing/durations. |
| **State & Forms** | Custom `useSyncExternalStore` singletons (`productStore`, `collectionStore`, `settingsStore`, `sectionStore`) + React Context (`cart.tsx`) + manual `useState` forms + `zod` `4.4.3` | **Zustand** (cart & UI drawer state) + Server Components by default + **React Hook Form + Zod** | **Low–Medium:** Replaces boilerplate custom stores and manual form state with cleaner, typed, testable state and validation. |
| **Database & ODM** | MongoDB Atlas via raw `mongodb` `6.17.0` driver inside Express; database name hardcoded to `COBA` | **MongoDB Atlas + Mongoose** (Node.js runtime, cached serverless connection, model hot-reload guard, independent DEKOY DB) | **Medium:** Adds strict schema enforcement, unique indexes, validation, and atomic variant stock operations inside Next.js server layer. |
| **Authentication** | Custom JWT (`jsonwebtoken` + `bcryptjs`) stored in `sessionStorage` (`Bearer` header); also customer `/account` JWT in `localStorage` | **Auth.js (admin-only)** with encrypted HTTP-only cookies + server-side session checks on all admin routes/mutations; **zero customer auth** | **Medium (Critical security upgrade):** Eliminates XSS exposure of `sessionStorage` tokens and enforces server-side route/action protection. |
| **Media Storage & Delivery** | Cloudinary (`cloudinary` `2.10.1`), `public_id` stored in DB, client-side resize (`2400px` max), custom `next/image` loader (`imageLoader.ts`) | **Cloudinary** (independent DEKOY account/folder), custom Next image loader + `public_id` storage + server-side upload validation | **Low:** Reference Cloudinary pattern (`public_id` + custom loader + `<picture>` desktop/mobile art direction) is strong and directly adaptable. |
| **Hero Management** | Array `heroSlides[]` inside single `settings` doc (`_id: 'site'`); 8 basic fields; no drafts, scheduling, focal points, overlays, preview, or DnD reorder | Dedicated `heroSlides` + `heroSettings` MongoDB collections, full CMS (draft/publish/schedule, focal points, overlays, preview, DnD + accessible reorder, time-aware revalidation) | **High (Core requirement):** Must be built fresh to meet Section 08 specification. |
| **Commerce & Checkout** | Express `POST /orders`, `stockReservations`, Qatar `deliveryAreas`, Cash on Delivery + WhatsApp handoff, Resend emails, jersey print fees | Server-validated cart/checkout with configurable currency/regions/shipping/payment and a **clearly labeled mock commerce adapter** until live backend approval; no Resend/emails | **Medium:** Clean service abstraction (`CommerceAdapter`) decouples UI from future payment/fulfillment integration. |
| **Testing** | Manual `TESTING.md` checklist only (no Vitest/Playwright configured) | **Vitest** (unit/service/validation/API tests) + **Playwright** (responsive 320–1440px & E2E CMS/checkout tests) | **Medium:** Adds automated quality gates per Phase 6 requirements. |
| **Out-of-Scope Client Features** | Customer accounts (`/signin`, `/signup`, `/account/*`), Resend email & newsletter (`/subscribers`), Jersey customizer (`/customize`), Arabic RTL i18n, TikTok/Meta pixels, Restock requests | **Removed entirely** (never copied) | **Zero cost (simplification):** Significantly reduces surface area and maintenance overhead. |

---

## 3. Live Reference UX Audit (`https://cobasports.com/`)

### 3.1 Observed Homepage Section Sequence (Desktop `1440×900` & Mobile `390×844`)

1. **Announcement Bar:** Supported in code (`AnnouncementBar.tsx`, dismissible via `localStorage`), currently hidden on live site because `announcementText` is empty.
2. **Sticky Header (`72px` desktop / `64px` mobile):** Solid near-opaque white (`bg-ink/[0.97]`), hairline bottom divider, 3-column grid (`1fr auto 1fr`).
   - *Desktop:* Wordmark left; centered nav (`Shop`, `Collections ⌄` mega-menu, `New Arrivals`, `Best Sellers`); right actions (`Search` pill trigger, `EN | ع`, Account, Wishlist, Bag with maroon count badge).
   - *Mobile (`390px`):* Menu (`☰`) + Search (`🔍`) left; centered wordmark; Bag + count badge right. Slide-out drawer holds large display links, horizontal swipeable `Collections` visual cards, utility links, and language toggle.
3. **Full-Bleed Hero Carousel:**
   - Desktop height: `calc(100svh - 4.5rem)` (`828px` at `1440×900`), `min-h-[34rem]`, `max-h-[64rem]`.
   - Mobile height: `aspect-[4/5]`, `max-h-[70svh]`, `min-h-[26rem]` — intentionally leaves the `THE RANGE / COLLECTIONS` header peeking below the fold to encourage scroll!
   - 3 slides cross-fading (`1400ms`), slow Ken Burns zoom (`7.5s`), bottom gradient scrim, bottom-left copy stack (eyebrow with dash tick, uppercase display `<h1>`, 2 pill CTAs: solid white primary + translucent bordered secondary). No visible arrows/dots on live hero.
4. **Collections Carousel (`#collections`):** `THE RANGE` / `COLLECTIONS`, `All collections →` + circular `<` `>` arrows on desktop. 3-up desktop / 2.2-up mobile peek of tall `4:5` rounded-2xl (`16px`) editorial cards with top-left item-count pill, bottom scrim, subtitle, uppercase title, and white pill `Shop now ↗`.
5. **New Arrivals Rail:** `JUST LANDED` / `NEW ARRIVALS`, 4-up desktop / 2.1-up mobile peek of `4:5` product cards.
6. **Jersey Personalization Split Feature Block:** Dark `#0c0c0c` rounded-3xl promo card — **sports-specific; replaced in DEKOY with Featured Editorial Collection / Brand Campaign module.**
7. **Discount / Sale Rail (`29% DISCOUNT ON`):** 4-up product rail highlighting discounted items.
8. **Best Sellers Rail:** `MOST WANTED` / `BEST SELLERS`, 4-up product rail.
9. **Seasonal / Curated Drop Rail (`RETRO`):** 4-up product rail (demonstrates `Sold out` card overlay).
10. **Newsletter Capture Band:** Rounded `#f4f4f2` surface card — **excluded in DEKOY; replaced with Brand Story & Trust/Support modules.**
11. **Footer (`on-night` inverted `#0c0c0c` band):** Inset rounded support card (`NEED A HAND?` + pill WhatsApp CTA), 4-column link grid (Brand + socials, Shop, Company, Contact), oversized low-opacity watermark wordmark, bottom legal bar (`Privacy`, `Terms`, copyright).
12. **Floating Support Button:** Fixed bottom-right circular WhatsApp button across all pages.

### 3.2 Observed Styling & Design Tokens (Verified in `globals.css` & Live Styles)

- **Note on README Drift:** The reference `README.md` still describes an older dark `#08090b` / brass `#c8a46a` theme, while the actual live site and `globals.css` run the light "Matchday" theme (`#ffffff` ground, `#f4f4f2` card surface, `#0c0c0c` primary ink/night bands, `#5e5e5e` muted text, `#8a1538` Qatar maroon accent).
- **Typography:** `Archivo` condensed uppercase (`font-stretch: 72%`, `font-weight: 800`, `line-height: 0.92`) for headings; Helvetica system stack for body; fluid `clamp()` type scale from `375px` to `768px`.
- **Container & Spacing:** `max-width: 90rem` (`1440px`), responsive side gutters (`16px` → `24px` → `40px`), section vertical rhythm (`48px` mobile → `72px` desktop).
- **Buttons:** Pill-shaped (`rounded-full`) storefront CTAs (`48px` standard `pill`, `56px` `pill-lg`, `36px` `pill-sm`, `44px` mobile hero pills).

### 3.3 Observed UX Strengths to Preserve in DEKOY

- **Clean mobile top fold:** `4:5` hero capped at `70svh` shows the entire hero statement + primary CTAs AND previews the next section cleanly at `390×844`.
- **Zero horizontal overflow:** Uses `overflow-x: clip` (preserving `position: sticky`) and `16px` mobile input floor to stop iOS Safari auto-zoom.
- **Horizontal peeking rails:** `42%` / `46%` mobile card widths naturally reveal the edge of the third card, making scrollability obvious without heavy chrome.
- **URL-synchronized PLP filters:** Query parameters sync filter drawer state + quick size pills, and single-size filters pre-select that size on PDP navigation.
- **Art-directed `<picture>` + custom Cloudinary loader:** Prevents mobile devices from downloading desktop hero images and avoids double optimization through `/_next/image`.
- **Deferred heavy JS:** `SearchModal`, `QuickViewDialog`, `ImageLightbox`, and `HeroCopy` (`motion`) are dynamically imported so first-load JS remains lean.

### 3.4 Observed Reference Pain Points & Planned DEKOY Improvements

| # | Observed Issue on `cobasports.com` | DEKOY UX Improvement |
| :--- | :--- | :--- |
| 1 | **Badge vs. Wishlist Collision on Mobile Cards:** On `390px` 2-column PLP cards (`165px` wide), dual top-left pills (`Limited` + `−50%`) collide with the top-right heart button. | Stack badges vertically in top-left with strict max-width/count (max 2 compact badges) or move secondary action off the top-right corner; enforce safe gap at `320px`–`390px`. |
| 2 | **Floating WhatsApp FAB Overlaps UI:** Fixed bottom-right FAB covers footer controls (bottom-right language toggle), desktop PDP wishlist button, and mobile collection CTAs. | Replace intrusive overlapping FAB with contextual support placement (header/footer help card + configurable non-overlapping floating button with smart scroll/footer clearance and safe-area padding). |
| 3 | **No Sticky Mobile PDP Add-to-Bag Bar:** Scrolling past product details pushes `Add to cart` off-screen on mobile. | Add a clean sticky bottom Add-to-Bag bar on mobile PDP once the main CTA scrolls out of view (respecting `env(safe-area-inset-bottom)`). |
| 4 | **No Visible Hero Controls / Pause:** 3-slide hero auto-advances without visible pagination/pause controls for keyboard/mouse/touch accessibility. | Add subtle, high-contrast, accessible slide indicators, prev/next controls (on desktop hover/focus), pause-on-hover/focus, and reduced-motion pause per WCAG 2.2 AA & Section 08. |
| 5 | **No Color Variants or Structured Fashion Details on PDP:** Reference PDP only supports size selection + sports jersey printing, with minimal spec metadata. | Add full size + color variant selectors with swatches, variant-aware stock & imagery, and structured accordions for Description, Fabric & Composition, Fit & Sizing, Care, and Delivery & Returns. |
| 6 | **Intro Preloader Overlay (`Preloader.tsx`):** Blocks first second of first visit with a branded animation. | **Removed entirely** per Section 06 ("Avoid... intro loaders and animation that delays shopping"). |
| 7 | **Aggressive Sporty Typography & Inconsistent Casing:** Condensed all-caps `Archivo` + mixed casing (`season 26/27`, `country jersey`, `RETRO CLASSIC`). | Adopt **Manrope** with calm, refined editorial hierarchy, consistent title/sentence casing, and soothing Bottle Green + Warm Ivory surfaces. |
| 8 | **Inconsistent Card Aspect Ratio & Packshot Frames:** `4:5` cards with `mix-blend-multiply` show grey boxes on off-white studio shots. | Standardize on consistent `3:4` full-bleed fashion photography frames (`object-cover`) for editorial warmth and zero cutout artifacts. |

---

## 4. Reference Deviations Summary

All deviations from `cobasports.com` are intentional and traced directly to the DEKOY Master Project Prompt:
1. **Brand & Palette:** Bottle Green (`#006A4E`), Deep Forest (`#003D2E`), Warm Ivory (`#F8F7F2`), Soft Sage (`#DCE7DD`), Muted Sand (`#E8DFD0`), Charcoal (`#202823`), White (`#FFFFFF`) replacing COBA monochrome + maroon.
2. **Typography:** `Manrope` replacing `Archivo` condensed uppercase + Helvetica.
3. **Architecture:** Single Next.js App Router monolith with Mongoose + Auth.js replacing Express + raw MongoDB driver + `sessionStorage` JWT.
4. **Scope Exclusions:** No customer accounts, no newsletter/Resend emails, no jersey customization, no Arabic RTL switcher (unless requested later), no preloader, no COBA pixels/assets.
5. **Hero CMS:** Dedicated `heroSlides` + `heroSettings` collections with draft/publish/schedule/focal-point/overlay/preview/DnD replacing COBA's minimal `settings.heroSlides` array.
6. **Commerce Integrity:** Embedded SKU-level size+color variants, integer minor-unit pricing, atomic conditional stock updates, and labeled mock commerce adapter.
