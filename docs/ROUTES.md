# DEKOY — Storefront, Admin & API Route Map

## 1. Storefront Routes (`app/(storefront)/`)

All storefront routes render inside the shared Storefront Shell (`AnnouncementBar`, `Header`, `Footer`, `CartDrawer`, configurable `SupportTrigger`) except `/checkout`, which uses a focused distraction-free `CheckoutHeader`.

| Route | Render Strategy | Indexable (SEO) | Description & Key Features |
| :--- | :--- | :---: | :--- |
| `/` | Server Component (cached + time-aware hero) | Yes | Homepage: Dynamic Hero, Categories, New Arrivals, Featured Editorial, Best Sellers, Seasonal Drop, Brand Story, Trust Strip. |
| `/shop` | Server Component + URL-synced Client Filters | Yes | Complete product catalog with category, size, color, price, availability filters, sorting, active filter chips, and clear-all. |
| `/collections` | Server Component | Yes | Index of all active DEKOY collections & editorial edits. |
| `/collections/[slug]` | Server Component + Client Filters | Yes | Collection/category/drop listing (e.g., `/collections/new-arrivals`, `/collections/best-sellers`, `/collections/sale`, `/collections/linen-edit`, or category slugs). |
| `/products/[slug]` | Server Component + Client Interactive PDP | Yes | Product detail page: `3:4` gallery + lightbox, size/color variant selectors, size guide, stock status, quantity, Add to Bag + mobile sticky CTA, fabric/fit/care/delivery accordions, related products, JSON-LD `Product`. |
| `/search` | Server Component / Dynamic Query | No (`noindex` on query params) | Full-page search results with filters and empty-state suggestions (complements header quick SearchModal). |
| `/cart` | Client-hydrated Storefront Page | No (`noindex`) | Dedicated bag review page mirroring CartDrawer for shoppers who prefer full-page review before checkout. |
| `/checkout` | Focused Guest Checkout | No (`noindex`) | Guest-only checkout form (name, phone, address, configurable delivery region/method, payment method, order summary, validation, Mock Commerce notice). |
| `/orders/[orderNumber]` | Dynamic Server/Client Receipt | No (`noindex`) | Order confirmation receipt displaying immutable snapshot, order number, delivery summary, and support contact. |
| `/about` | Static / Cached Server Page | Yes | DEKOY brand story, craft philosophy, organic materials, and design ethos. |
| `/contact` | Server Page + Interactive Contact Info | Yes | Configurable support channels (phone, WhatsApp, email, hours, studio address). *(No email-sending service required unless later approved.)* |
| `/faq` | Static / Cached Server Page | Yes | Categorized accessible accordions (Sizing, Fabrics & Care, Shipping, Returns & Exchanges, Orders). |
| `/shipping-returns` | Static / Cached Server Page | Yes | Clear delivery timelines, configurable shipping rates, return/exchange policy. |
| `/privacy` | Static / Cached Server Page | Yes | Privacy policy (guest checkout data handling, cookies). |
| `/terms` | Static / Cached Server Page | Yes | Terms of service. |

### SEO & Utility Routes
- `/sitemap.xml` (`src/app/sitemap.ts`): Dynamically lists homepage, static pages, active collections/categories, and active products. Excludes `/admin`, `/cart`, `/checkout`, `/orders`, `/search`.
- `/robots.txt` (`src/app/robots.ts`): Allows public storefront; explicitly disallows `/admin`, `/api`, `/checkout`, `/cart`, `/orders`.
- `not-found.tsx` & `error.tsx`: Branded Warm Ivory / Bottle Green 404 and error recovery pages.

---

## 2. Admin Routes (`app/admin/`)

All `/admin/*` routes enforce `robots: { index: false, follow: false }` and `Cache-Control: no-store, must-revalidate`.

| Route | Auth Guard | Purpose |
| :--- | :--- | :--- |
| `/admin/login` | Public (redirects to `/admin/hero` if already authenticated) | Secure admin-only sign-in form (email + password via Auth.js). |
| `/admin` | Protected (`requireAdmin()`) | Redirects directly to `/admin/hero` (or compact Hero CMS dashboard overview). |
| `/admin/hero` | Protected (`requireAdmin()`) | Full Dynamic Hero CMS: global hero settings toggle/autoplay, slide list, drag-and-drop & up/down reorder, create/edit drawer or split workspace, Cloudinary desktop/mobile upload, focal point selector, live mobile/desktop preview, draft/publish/schedule controls, delete confirmation. |

*(Future expansion slot, pending owner approval: `/admin/products`, `/admin/collections`, `/admin/orders`, `/admin/settings` can be added inside `app/admin/(protected)/` without restructuring.)*

---

## 3. API Route Handlers (`app/api/`)

All database-touching API routes run on Node.js runtime (`export const runtime = 'nodejs'`).

### Public Storefront APIs
| Method & Path | Auth | Validation / Behavior |
| :--- | :--- | :--- |
| `GET /api/hero` | Public | Returns only `heroSettings` (safe public fields) + currently active, published, in-schedule `heroSlides` sorted by `sortOrder`. Never returns drafts, inactive, future, or expired slides. |
| `GET /api/products` | Public | Filterable catalog endpoint (`q`, `category`, `collection`, `size`, `color`, `minPrice`, `maxPrice`, `inStock`, `sort`, `page`, `limit`). Returns only `status: 'active'` products. |
| `GET /api/products/[slug]` | Public | Returns active product detail by slug with authoritative variant stock. |
| `POST /api/checkout` | Public (Rate-limited) | Guest checkout order creation via `CommerceAdapter`. Validates Zod schema, enforces idempotency key, recomputes all minor-unit totals on server, performs atomic conditional variant stock decrement. |
| `GET /api/orders/[orderNumber]` | Public (Scoped receipt token or orderNumber) | Returns non-sensitive order confirmation summary for the confirmation screen. |

### Auth & Protected Admin APIs
*(Every `/api/admin/*` route enforces `await requireAdmin()` server-side and returns `401 Unauthorized` / `403 Forbidden` if unauthenticated.)*

| Method & Path | Auth | Validation & Side Effects |
| :--- | :--- | :--- |
| `GET/POST /api/auth/[...nextauth]` | Auth.js | Admin credential sign-in (rate-limited), session check, sign-out. |
| `GET /api/admin/hero/slides` | Admin Only | Lists **all** hero slides (drafts, published, scheduled, expired, inactive) ordered by `sortOrder`. `Cache-Control: no-store`. |
| `POST /api/admin/hero/slides` | Admin Only | Zod-validates fields, URLs, schedule dates; creates slide in `heroSlides`; triggers `revalidateTag('hero')` if published. |
| `PATCH /api/admin/hero/slides/[id]` | Admin Only | Updates slide independently (content, images, focal points, overlay, status, schedule, `isActive`); triggers `revalidateTag('hero')` & `revalidatePath('/')`. |
| `DELETE /api/admin/hero/slides/[id]` | Admin Only | Deletes slide by ID (and optionally cleans up unreferenced Cloudinary media); triggers `revalidateTag('hero')` & `revalidatePath('/')`. |
| `PATCH /api/admin/hero/slides/reorder` | Admin Only | Accepts ordered array of slide IDs; atomically updates `sortOrder` via `bulkWrite`; triggers `revalidateTag('hero')` & `revalidatePath('/')`. |
| `GET /api/admin/hero/settings` | Admin Only | Reads global hero settings (`isEnabled`, `autoplayEnabled`, `autoplayIntervalMs`, fallback copy). |
| `PATCH /api/admin/hero/settings` | Admin Only | Validates and updates global hero settings; triggers `revalidateTag('hero')` & `revalidatePath('/')`. |
| `POST /api/admin/media/upload` | Admin Only | Validates multipart image file (MIME, magic bytes, `<= 5MB`), uploads to Cloudinary (`dekoy/hero`), logs in `media` collection, returns `{ publicId, secureUrl, width, height }`. |

---

## 4. Explicitly Excluded Reference Routes

The following routes from `rafi00000/ecommerce` will **NOT** be created:
- `/signin`, `/signup`, `/account`, `/account/orders`, `/account/orders/[id]`, `/account/profile` (customer accounts excluded)
- `/customize` (jersey personalization excluded)
- `/admin/customers`, `/admin/subscribers`, `/admin/restock-requests` (excluded client modules)
- `/api/subscribers`, `/api/restock-requests`, `/api/account/*` (excluded)
