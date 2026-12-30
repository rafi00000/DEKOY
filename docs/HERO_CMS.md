# DEKOY — Dynamic Hero & Secure CMS Architecture

## 1. Overview

The homepage hero is 100% data-driven from MongoDB — **zero campaign banners are hardcoded in JSX**. The lightweight admin CMS at `/admin/hero` enables authorized DEKOY administrators to create, upload, preview, schedule, reorder, draft, publish, and toggle hero slides with instant storefront updates and zero redeployment.

---

## 2. Functional Capabilities

### Storefront Hero Behavior
- **Single or Multi-Slide Support:** Gracefully renders 1 static editorial hero (no unnecessary pagination chrome) or 2+ slides as an accessible crossfading carousel.
- **Art-Directed Responsive Media:** Separate `desktopImage` (landscape 16:9 / wide) and optional `mobileImage` (portrait 4:5 / 3:4) delivered via `<picture>` + `<source media="(max-width: 767px)">` and Cloudinary custom loader so phones never download desktop banners.
- **Responsive Focal Points:** Per-slide `desktopFocalPoint` (`x%`, `y%`) and `mobileFocalPoint` (`x%`, `y%`) mapped to CSS `object-position` so faces/garments never clip awkwardly across `320px–1440px`.
- **Configurable Visual Styling:** Heading, subtitle, optional eyebrow, primary CTA (label + URL), optional secondary CTA (label + URL), `textAlignment` (`left` | `center` | `right`), `textColor` (curated accessible presets or validated hex), `overlayColor` + `overlayOpacity` (`0–85%`), and meaningful `imageAlt` text.
- **Global Hero Settings (`heroSettings`):**
  - `isEnabled` (global on/off switch — when off or no active slides exist, renders a clean, brand-aligned Bottle Green/Warm Ivory typographic fallback hero so the homepage never breaks or shifts layout).
  - `autoplayEnabled` (`boolean`) and `autoplayIntervalMs` (clamped `4000–12000ms`, default `6500ms`).
- **Accessibility & Performance:**
  - Reserves explicit hero container dimensions (`aspect-[4/5] max-h-[70svh] min-h-[26rem]` mobile; `md:h-[calc(100svh-4.5rem)] min-h-[34rem] max-h-[58rem]` desktop) to guarantee `CLS <= 0.1`.
  - First slide image gets `priority` (`fetchPriority="high"`); subsequent slides load lazily/after mount without competing for LCP bandwidth.
  - Accessible prev/next buttons, slide indicator dots (`aria-current`), keyboard `ArrowLeft`/`ArrowRight`, swipe support, `aria-live="polite"` announcement, pause on hover/focus/tab-hidden, and automatic autoplay pause when `prefers-reduced-motion: reduce`.

### Admin Hero CMS (`/admin/hero`)
- **Secure Admin-Only Access:** Protected via Auth.js server session (`requireAdmin()`). Unauthenticated users redirect to `/admin/login`.
- **Slide Management:**
  - List all slides with thumbnail, `internalName`, status pill (`Draft`, `Published`, `Scheduled`, `Expired`, `Inactive`), schedule window, and quick active toggle.
  - Create and edit slides in a structured split editor (Form + Live Preview).
  - Delete slide with explicit confirmation dialog (and optional Cloudinary asset cleanup if unused elsewhere).
- **Independent Persistence:** Each slide is its own document in `heroSlides`; creating, editing, toggling, publishing, or deleting one slide persists independently without rewriting unrelated slides or site settings.
- **Dual Reordering (DnD + Accessible Fallback):**
  - Drag-and-drop reordering (`@dnd-kit` or pointer-accessible reorder) **plus** explicit keyboard-accessible Move Up / Move Down buttons with live status announcements, persisted atomically via `PATCH /api/admin/hero/slides/reorder`.
- **Live Mobile / Desktop Preview:**
  - Toggle between Desktop (`16:9` / `1440px` proportion) and Mobile (`390px` `4:5` frame) inside the CMS editor, rendering the exact storefront `HeroSlideView` component with real focal point, overlay opacity, alignment, text color, and CTA pills (plus a contrast warning hint if text vs. overlay risks low legibility).
- **Draft, Publish & Schedule Workflow:**
  - `publicationStatus`: `'draft' | 'published'`
  - `isActive`: `boolean` (quick kill-switch independent of draft/published)
  - `startsAt`: optional ISO timestamp (publish starting at future date/time)
  - `endsAt`: optional ISO timestamp (automatically retire at end date/time)
  - Validation rule: if both `startsAt` and `endsAt` are set, `endsAt` must be strictly after `startsAt`.
  - **Public Isolation Rule:** Drafts (`publicationStatus !== 'published'`), inactive slides (`isActive !== true`), future slides (`startsAt > now`), and expired slides (`endsAt <= now`) are **never** returned by public APIs or storefront Server Components.

---

## 3. Publishing, Scheduling & Cache Invalidation Flow

```mermaid
flowchart LR
    Admin["Admin in /admin/hero"] -->|1. Save Draft / Publish / Schedule / Reorder| API["/api/admin/hero/* (requireAdmin + Zod)"]
    API -->|2. Write| DB[("MongoDB: heroSlides & heroSettings")]
    API -->|3. revalidateTag('hero') & revalidatePath('/')| Cache["Next.js Data & Route Cache"]
    Visitor["Storefront Visitor GET /"] --> RSC["Homepage Server Component"]
    RSC -->|4. Time-aware query (now between startsAt & endsAt)| Cache
    Cache -->|5. Compute min TTL to next startsAt/endsAt| DB
    RSC -->|6. Render only active published in-window slides| HTML["SSR HTML (Priority LCP first slide)"]
```

### Time-Aware Cache Revalidation Algorithm
When the storefront fetches hero data at timestamp `now`:
1. Query all `heroSlides` where `isActive: true` and `publicationStatus: 'published'`.
2. Filter in-memory (or via projection) to active window: `(startsAt == null || startsAt <= now) && (endsAt == null || endsAt > now)`.
3. Inspect all **future** boundary timestamps among active published slides (`startsAt > now` and `endsAt > now`).
4. Let `nextBoundarySec` = seconds until the nearest future timestamp (if any).
5. Set cache revalidate window to `Math.max(5, Math.min(300, nextBoundarySec ?? 300))`.
6. Also tag the cache entry with `'hero'` so any manual admin edit/publish triggers immediate invalidation via `revalidateTag('hero')`.

This guarantees both:
- **Zero-delay manual publishing** (instant purge on save/publish), AND
- **Zero-intervention scheduled publishing/expiry** (automatic flip within seconds of `startsAt` / `endsAt` without redeploying or clicking publish again).

---

## 4. Media Upload & Validation Pipeline

1. **Client Pre-Processing:** Admin selects image -> client validates extension/type (`JPEG`, `PNG`, `WebP`, `AVIF`), warns if dimensions are too small (e.g. desktop `< 1400px` wide or mobile `< 750px` wide), and optionally downscales oversized camera originals (`> 2400px`) before upload.
2. **Server Upload Handler (`POST /api/admin/media/upload`):**
   - Enforces `requireAdmin()`.
   - Validates MIME type + binary magic header + max file size (`5 MB`).
   - Uploads stream to Cloudinary under independent folder `dekoy/hero/` (via env `CLOUDINARY_FOLDER`).
   - Persists metadata record in `media` collection (`publicId`, `url`, `width`, `height`, `format`, `bytes`, `alt`, `uploadedBy`).
   - Returns `{ publicId, width, height, secureUrl }` to the editor.
3. **Delivery:** Storefront stores & passes Cloudinary `publicId` into `next/image` (with custom Cloudinary loader) for automatic `f_auto,q_auto,c_limit,w_{width}` edge optimization.

---

## 5. Graceful Fallback Behavior

If `heroSettings.isEnabled === false`, or MongoDB has zero currently active/published/in-window slides, or the database is temporarily unreachable during render:
- Render `<HeroFallback />`: a calm, editorial Deep Forest (`#003D2E`) / Bottle Green (`#006A4E`) surface reserving the exact hero container height (`CLS = 0`), displaying DEKOY's core brand statement and a clean pill CTA (`Explore the Collection → /shop`). Never render a broken image, blank white gap, or unhandled error boundary.
