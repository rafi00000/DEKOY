# DEKOY — Full-Stack Integration, Dynamic CMS, Business Logic & Production Audit

**Date:** 2027-01-01  
**Workspace:** `D:\Dekoy_web`  
**Stack:** Next.js 16.5.3 App Router (TypeScript, pnpm) · Express.js 5 (JavaScript, pnpm) · MongoDB Atlas (Mongoose) · Cloudinary · Auth.js  
**Production Backend:** `https://dekoy-beryl.vercel.app`

---

## 1. Integration Matrix

| Feature | Previous Data Source | Current Data Source | Admin Control | API Endpoint | DB Persistence | Storefront Sync | Status |
|---|---|---|---|---|---|---|---|
| Products, Variants, Pricing & Inventory | MongoDB + legacy `fallbackCatalog.ts` | MongoDB (`Product`, atomic reservations) | `/admin/products`, `/admin/inventory` | `/admin/products`, `/products` | Yes | Instant (`revalidateTag("catalog")`) | **Fixed and verified** |
| Categories & Collections | MongoDB + legacy fallback | MongoDB (`Category`, `Collection`) | `/admin/collections` | `/admin/categories`, `/admin/collections`, `/categories`, `/collections` | Yes | Instant (`revalidateTag("catalog")`) | **Verified working** |
| Dynamic Hero & Settings | MongoDB + hardcoded fallback copy | MongoDB (`HeroSlide`, `HeroSettings`) | `/admin/hero` | `/admin/hero/slides`, `/admin/hero/settings`, `/hero` | Yes | Instant (`revalidateTag("hero")`) | **Fixed and verified** |
| Website Identity, SEO, Shop Header & Brand Story | Mixed `SITE_CONFIG` + static `/images/editorial-brand-story.webp` | MongoDB (`SiteSettings.storefrontContent`) + Cloudinary | `/admin/cms` | `PATCH /admin/settings`, `GET /settings` | Yes | Instant (`revalidateTag("catalog")`) | **Fixed and verified** |
| Main Navigation & Footer Brand Links | Hardcoded arrays + duplicate `Shop` | MongoDB (`SiteSettings.storefrontContent.navigation/footerLinks`, empty `[]` vs default `null`) | `/admin/cms` (CRUD + Up/Down reorder) | `PATCH /admin/settings`, `GET /settings` | Yes | Instant (`revalidateTag("catalog")`) | **Fixed and verified** |
| Managed Pages (About, Contact, FAQ, Privacy, Terms, Shipping) | Static paragraphs + hardcoded phone/email | MongoDB (`SiteSettings.storefrontContent.pages`) + live settings fallback for Contact/Shipping | `/admin/cms` | `PATCH /admin/settings`, `GET /settings` | Yes | Instant (`revalidateTag("catalog")`) | **Fixed and verified** |
| Announcement Bar | MongoDB (`SiteSettings`) | MongoDB (`SiteSettings`) | `/admin/cms` | `PATCH /admin/settings`, `GET /settings` | Yes | Instant (`revalidateTag("catalog")`) | **Verified working** |
| Homepage Section Visibility, Labels & Ordering | MongoDB (Category heading hardcoded) | MongoDB (`SiteSettings.homepageSections`, editable labels) | `/admin/cms` | `PATCH /admin/settings`, `GET /settings` | Yes | Instant (`revalidateTag("catalog")`) | **Fixed and verified** |
| New Arrivals | Manual `isNewArrival` flag only | Published `isNewArrival` OR last 30 days (`catalogSelections.ts`), shared by Home & `/collections/new-arrivals` | `/admin/products` | `GET /products` | Yes | 60s revalidate / instant on edit | **Fixed and verified** |
| Best Sellers | Manual `isBestSeller` flag (fake when 0 sales) | Aggregated qualifying delivered sales (`delivered` + `partially_returned` minus `returnedQty`); hides section when 0 sales | Driven by `/admin/orders` | `GET /products` (`qualifyingUnitsSold`) | Yes | 30s backend cache + 60s frontend cache | **Fixed and verified** |
| Seasonal Archive | Unsorted markdown filter | Valid active discounts (`compareAtPriceMinor > priceMinor > 0`) sorted by discount % (`catalogSelections.ts`) | `/admin/products` | `GET /products` | Yes | Instant on product edit | **Fixed and verified** |
| Delivery Zones, Charges & Free Threshold | MongoDB + hardcoded fallback zones | MongoDB (`SiteSettings.deliveryZones`, server-calculated at checkout) | `/admin/settings` | `PATCH /admin/settings`, `GET /settings`, `POST /checkout` | Yes | Instant (`revalidateTag("catalog")`) | **Verified working** |
| Payment Methods (COD) | Hardcoded description + `isMock: true` | MongoDB (`SiteSettings.paymentMethods`, server-enforced at checkout) | `/admin/settings` (label, description, active toggle) | `PATCH /admin/settings`, `POST /checkout` | Yes | Instant (`revalidateTag("catalog")`) | **Fixed and verified** |
| Product Size Guides | Hardcoded `SIZE_GUIDE_CHARTS` (`tops` only) | MongoDB (`SiteSettings.sizeGuides`) with in-use delete protection | `/admin/settings` + `/admin/products` | `PATCH /admin/settings`, `GET /settings` | Yes | Instant (`revalidateTag("catalog")`) | **Fixed and verified** |
| Invoices & Store Policies | Hardcoded footer & phone fallback | MongoDB (`SiteSettings.invoiceConfig`, `returnPolicy`, `cancellationPolicy`) | `/admin/settings` | `PATCH /admin/settings`, `GET /settings` | Yes | Instant | **Fixed and verified** |
| Order Tracking & Support Links | Hardcoded `SITE_CONFIG.phone/facebookUrl` | MongoDB (`SiteSettings` passed from server page) | `/admin/settings`, `/admin/cms` | `GET /settings`, `GET /track` | Yes | Instant | **Fixed and verified** |
| Customer Auth, Cart, Checkout, Orders, Returns & Reviews | MongoDB (offline mock checkout existed in test) | MongoDB (`Customer`, `Order`, `ReturnRequest`, `Review`; offline mock blocked) | `/admin/orders`, `/admin/returns`, `/admin/customers`, `/admin/cms` (Review Queue) | `/customer/*`, `/checkout`, `/reviews/*` | Yes | Real-time (`no-store`) | **Fixed and verified** |
| Coupons & Discounts | MongoDB (`Coupon`) | MongoDB (`Coupon`, server-validated at checkout) | `/admin/coupons` | `/admin/coupons`, `/coupons/validate` | Yes | Real-time | **Verified working** |
| Finance, Shareholders (4 × 25%) & Overview/Analytics | MongoDB (`FinancialEntry`, `Shareholder`, `Order`) | MongoDB (`financeEngine.js`, minor units BDT, Asia/Dhaka) | `/admin`, `/admin/finance/*`, `/admin/analytics` | `/admin/overview`, `/admin/finance/*`, `/admin/analytics` | Yes | Real-time (`no-store`) | **Verified working** |
| Admin Password Change & Audit History | No session revocation, no rate limit, unpaginated logs | Rate-limited (5/15m), increments `sessionVersion` (revokes all prior JWTs), paginated Asia/Dhaka logs | `/admin/admin-settings` | `POST /admin/change-password`, `GET /admin/audit-logs` | Yes | Immediate token revocation | **Fixed and verified** |
| Danger Zone / Database Reset | Allowed production override & unallowlisted `"test"` DB | Permanently disabled in production; dev requires `ALLOW_DEV_DB_RESET=true` + explicit `RESET_ALLOWED_DB_NAMES` allowlist + verified backup + password | `/admin/settings` (locked/hidden unless allowlisted) | `/admin/system/database/*` | Yes (non-destructive tests) | N/A | **Fixed and verified** |
| Adaptive Storefront Layout (0–4+ Products) | Fixed horizontal rail + disabled `< >` arrows + wide empty space | Compact bounded grids for 1–4 items; carousel arrows shown ONLY when overflow exists; empty optional sections hidden | Automatic | N/A | N/A | Immediate | **Fixed and verified** |
| Health & Readiness Probes | Only `/health` on backend | `/health`, `/api/health`, `/ready`, `/api/ready` on backend + `/api/health`, `/api/ready` on frontend | Monitoring | `/api/health`, `/api/ready` | DB ping verified | `no-store` | **Fixed and verified** |

---

## 2. Prioritized Issues Resolved

### Critical
1. **Database Reset Production Exposure & Unsafe `"test"` DB:** Removed `ALLOW_PRODUCTION_DB_RESET` bypass; permanently blocked reset & backup reset endpoints in production (`APP_ENV`/`NODE_ENV`/`VERCEL_ENV === "production"`). In development, reset now requires both `ALLOW_DEV_DB_RESET=true` and an explicit `RESET_ALLOWED_DB_NAMES` match (never assuming `"test"` is safe), password check before backup check, and verified backup.
2. **Admin Password Change Did Not Revoke Sessions:** `POST /admin/change-password` now increments `admin.sessionVersion`, enforces rate limiting (5 attempts/15 min) and 8–72 byte password validation, and signs the admin out to re-authenticate.
3. **Stale/Revoked Backend JWT Showed Misleading "Could Not Reach Backend":** `ProtectedAdminLayout` now verifies `/admin/verify` and redirects `401`/`403` to `/admin/login?reason=session-expired`.
4. **Duplicate Mongoose Indexes on `Customer`:** Removed redundant `sparse: true` field flags on `CustomerSchema.email` and `CustomerSchema.phone` (preserving the explicit unique sparse indexes).
5. **Production CORS Default-Open:** Tightened `cors()` in `backend/index.js` so production rejects unknown browser origins when `ALLOWED_ORIGINS` is unset instead of allowing `*` with credentials.

### High
6. **Fake Best Sellers Without Sales:** Replaced manual `isBestSeller` filter with real server-side MongoDB aggregation (`qualifyingUnitsSold`) over `delivered` and `partially_returned` orders (`max(0, quantity - returnedQty)`). Homepage Best Sellers hides automatically when 0 qualifying sales exist.
7. **Adaptive Storefront Layout & Whitespace:** `ProductRail` and `CategoryRail` now switch to bounded grids for `1–4` products / `1–3` categories, and `Rail` hides `<` `>` carousel buttons unless horizontal overflow actually exists.
8. **Hardcoded Size Guides & Missing Delete Protection:** Moved size guides to MongoDB `SiteSettings.sizeGuides`, wired Admin Settings CRUD + Product Editor selector + PDP `SizeGuideDialog`, and blocked deleting a size guide key still referenced by active products.
9. **Dead Mock/Fallback Data Removed:** Deleted `frontend/src/data/fallbackCatalog.ts` and `frontend/src/services/storefrontReader.ts`; removed hardcoded phone/email/URLs from storefront pages, header, footer, tracking, and invoices.
10. **Navigation/Footer Link Reordering & Empty vs. Default State:** Added Up/Down reorder buttons and explicit empty (`[]`) vs. default (`null`) toggle in `/admin/cms`.

### Medium
11. **Missing `/api/health` & DB-Aware `/api/ready`:** Added liveness and DB-ping readiness endpoints to both backend and frontend.
12. **Unbounded Fetch Calls:** Added `AbortSignal.timeout` (10s reads, 15s admin proxy) and single safe retry on transient 5xx/network read failures (`fetchBackendRead`).
13. **Hero Autoplay Interval & Disabled Copy Mismatch:** Aligned hero interval validation (`4000–12000ms`), hid hero when disabled, and updated admin label copy.
14. **Audit History Pagination & Timezone:** Added paginated `GET /admin/audit-logs` (`page`, `limit`, `entityType`) and formatted timestamps in `Asia/Dhaka`.
15. **Primary Product Image Ordering Consistency:** Sorted `product.images` by `sortOrder` in `toPublicProduct()` so Homepage, Shop, Collections, and PDP always use the same primary image.

---

## 3. Required Environment Variables (Placeholders Only)

### Backend (Vercel Project: `dekoy-beryl`)
```env
NODE_ENV=production
APP_ENV=production
MONGODB_URI=mongodb+srv://<user>:<password>@<cluster>.mongodb.net/<production_db_name>?retryWrites=true&w=majority
ACCESS_TOKEN_SECRET=<64-byte-hex-secret>
ALLOWED_ORIGINS=https://dekoy-frontend.vercel.app
CLOUDINARY_CLOUD_NAME=<cloud_name>
CLOUDINARY_API_KEY=<api_key>
CLOUDINARY_API_SECRET=<api_secret>
CLOUDINARY_FOLDER=dekoy
RESEND_API_KEY=<optional-resend-key>
EMAIL_FROM=DEKOY <no-reply@dekoybd.com>
# Local development ONLY (never set in production):
# ALLOW_DEV_DB_RESET=true
# RESET_ALLOWED_DB_NAMES=dekoy_dev_local
```

### Frontend (Vercel Project: `dekoy-frontend`)
```env
NEXT_PUBLIC_API_URL=https://dekoy-beryl.vercel.app
NEXT_PUBLIC_SITE_URL=https://dekoy-frontend.vercel.app
NEXT_PUBLIC_CLOUDINARY_CLOUD_NAME=<cloud_name>
AUTH_SECRET=<32-byte-base64-secret>
AUTH_TRUST_HOST=true
```

---

## 4. Manual Vercel, MongoDB & Cloudinary Checklist

1. **MongoDB Atlas:**
   - Ensure the production `MONGODB_URI` targets an explicit production database name (not default `test`) and keep local development pointed at a separate development database.
   - Enable automated MongoDB Atlas Cloud Backups / Point-in-Time Recovery (M10+ cluster recommended for production SLA; M0/M2 free/shared tiers lack continuous PITR).
2. **Vercel Projects:**
   - Set `ALLOWED_ORIGINS=https://dekoy-frontend.vercel.app` (plus any custom domain, comma-separated) in `dekoy-beryl` before deploying backend.
   - Set `NEXT_PUBLIC_API_URL=https://dekoy-beryl.vercel.app` and `AUTH_TRUST_HOST=true` in `dekoy-frontend`.
   - Note Vercel Hobby vs. Pro limits (function max duration, bandwidth, commercial usage requires Vercel Pro).
3. **External Uptime Monitoring:**
   - Point UptimeRobot / Better Stack at `https://dekoy-beryl.vercel.app/api/ready` and `https://dekoy-frontend.vercel.app/api/ready` (5-minute interval).
4. **Cloudinary:**
   - Confirm upload folder prefix matches `CLOUDINARY_FOLDER=dekoy` and signed uploads remain server-authorized via `/api/admin/media/sign`.
5. **Safe Deployment & Rollback:**
   - Deploy **backend first**, verify `GET /api/ready` returns `200 {"status":"ready","db":"connected"}`.
   - Deploy **frontend second**, verify `GET /api/ready` returns `200`, then sign in to `/admin` and smoke-test `/admin/cms`, `/admin/settings`, `/admin/products`, and storefront `/`.
   - **Rollback:** In Vercel Dashboard → Deployments → select the previous healthy deployment → **Promote to Production** (both projects are independently rollback-safe; no destructive DB migrations were executed).

---

## 5. Remaining Limitations
- Rate limiting in `backend/index.js` and `adminGrowthSettingsRoutes.js` uses in-memory maps (effective per serverless warm instance; add Upstash/Vercel Firewall rate limiting if high-volume DDoS protection is needed later).
- Live end-to-end mutation walkthrough against the deployed production database was intentionally **not** run so production data remains untouched; all automated unit and isolated integration tests ran against in-memory/local harnesses.
