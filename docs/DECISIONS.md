# DEKOY — Architectural Decisions, Assumptions & Open Questions

---

## 1. Recorded Architectural Decisions (ADR Log)

| ID | Decision | Rationale | Alternatives Considered |
| :--- | :--- | :--- | :--- |
| **ADR-01** | **Modular Single Next.js App Router Monolith** (replacing reference Express + Next.js split) | Eliminates second Vercel project, CORS friction, `axios` hop, and separate cold starts while keeping UI, services, validations, and Mongoose models cleanly separated. | Keeping Express backend (rejected per Section 09: "Avoid Express... Prefer a modular full-stack monolith"). |
| **ADR-02** | **MongoDB Atlas + Mongoose (Node.js runtime)** | Project owner is comfortable with MongoDB; Mongoose adds strict schema validation, indexes, hooks, and serverless connection caching. | Raw `mongodb` driver (lacks declarative schema/validation); SQL/Prisma (explicitly prohibited without approval). |
| **ADR-03** | **Auth.js Admin-Only Sessions (HTTP-only signed cookies)** | Eliminates XSS token theft risk of Coba's `sessionStorage` Bearer JWT and enforces server-side protection across admin layouts, Server Actions, and Route Handlers. | Custom JWT in `sessionStorage` (rejected on security grounds). |
| **ADR-04** | **Dedicated `heroSlides` + `heroSettings` Collections + Time-Aware Caching** | Independent slide persistence, draft/publish/schedule isolation, atomic reordering, and automatic scheduled start/end transitions without manual republishing or redeploy. | Embedding slides in `siteSettings` like Coba (rejected: lacks independent persistence, drafts, scheduling, and preview). |
| **ADR-05** | **Embedded Authoritative `variants[]` with Integer Minor-Unit Money** | Guarantees one source of truth for SKU stock (size + color) with atomic conditional `$inc` updates and eliminates IEEE-754 floating-point currency rounding bugs. | Separate `inventory` collection (higher drift/join complexity for current catalog scale); float prices (rejected). |
| **ADR-06** | **Manrope Typography & Bottle Green + Warm Ivory Semantic Tokens** | Transitions Coba's loud matchday layout grammar into a calm, organic, soothing contemporary fashion identity while passing WCAG 2.2 AA across all surfaces. | Keeping `Archivo` condensed uppercase (too sporty/aggressive); Inter (slightly more SaaS/utilitarian than Manrope). |
| **ADR-07** | **Consistent `3:4` Full-Bleed Fashion Cards** | Eliminates Coba's `mix-blend-multiply` packshot grey-box artifacts and better showcases full-length fashion silhouettes on mobile `390px` 2-column grids. | Coba's `4:5` white-cutout cards (suited to flat jersey packshots, less ideal for editorial fashion). |
| **ADR-08** | **Labeled `MockCommerceAdapter` Until Live Integration Approval** | Satisfies full server-validated guest checkout + idempotent order snapshots without fabricating real payment gateways or fake live charges. | Unvalidated fake client-only checkout (rejected: fails commerce integrity); hardcoded Stripe keys (prohibited). |

---

## 2. Confirmed Decisions (Phase 0 Approved — 2026-12-29)

1. **Brand Assets & Identity:** Official DEKOY icon, lockup, and wordmark provided and saved under `public/brand/`. Palette confirmed: Bottle Green (`#006A4E`), Deep Forest (`#003D2E`), Warm Ivory (`#F8F7F2`), Soft Sage (`#DCE7DD`), Muted Sand (`#E8DFD0`), Charcoal (`#202823`), White (`#FFFFFF`) with refined **Manrope** typography.
2. **Audience & Categories:** Multi-gender brand ("for everyone", **strictly no innerwear**). Launching with Menswear core (**Hoodies, Shirts, Polos**) alongside extensible support for Womenswear and Others (e.g., Trousers/Outerwear/Accessories).
3. **Currency, Shipping, Support & Payment:** **BDT (`৳`) only**; no complex regional shipping configuration needed for launch; **Cash on Delivery (COD)** via clearly labeled `MockCommerceAdapter`. Official support details: Dhaka, Bangladesh · `https://www.facebook.com/DekoyBD` · `01799-093453` · `dekoybd@gmail.com` · `dekoybd.com`.
4. **Admin CMS Scope:** Admin-only login + **Dynamic Hero CMS** only for Phases 1–6 (catalog seeded via MongoDB scripts).
5. **Stack & Local Persistence:** Approved single modular Next.js App Router monolith + MongoDB/Mongoose + Auth.js + Cloudinary + Zustand + React Hook Form/Zod + `pnpm` + Vitest/Playwright. Retain `localStorage` persistence for Cart and Saved Items (Wishlist).

---

## 3. Unresolved Dependencies & Essential Approval Questions

Please confirm the following before Phase 1 implementation begins:

1. **Brand Assets & Identity:**
   - Do you have an existing **DEKOY logo/wordmark** (SVG/PNG), brand photography, or product photos ready to integrate, or should we start with a refined typographic DEKOY wordmark and curated placeholder fashion photography?
   - Confirm the proposed **Bottle Green (`#006A4E`) + Deep Forest (`#003D2E`) + Warm Ivory (`#F8F7F2`) + Soft Sage (`#DCE7DD`) + Muted Sand (`#E8DFD0`)** palette and **Manrope** font pairing.
2. **Product Categories & Collections:**
   - What initial **fashion categories** and **collections** should DEKOY launch with (e.g., *Tops & Shirts, Knitwear, Outerwear, Trousers & Bottoms, Dresses/Co-ords, Accessories* — and collections like *New Arrivals, Best Sellers, The Organic Edit, Seasonal Drop, Sale*)?
   - Is DEKOY **unisex, menswear, womenswear, or multi-gender**? (This shapes navigation hierarchy and Size Guide tables.)
3. **Currency, Shipping Regions & Payment Workflow:**
   - What **primary currency** (e.g., `BDT ৳`, `USD $`, `GBP £`, `EUR €`, `QAR`) and **delivery regions/charges** should be configured as defaults?
   - Which **payment methods** will DEKOY eventually support (e.g., Cash on Delivery, SSLCommerz, Stripe, bKash/Nagad)? Confirm that starting with the clearly labeled **`MockCommerceAdapter`** (server-validated, idempotent, no real payment processing yet) is approved for Phases 1–6.
   - What **support channel** should power the configurable Help/Support CTA (WhatsApp number, phone, contact page, or email link)?
4. **Admin CMS Scope Decision:**
   - Should Phases 1–6 include **only the Admin Login + Dynamic Hero CMS** (with catalog seeded via MongoDB scripts), OR do you want to expand scope to include **Full Store Admin CMS** (Products, Variants/Inventory, Collections, Orders, Site Settings) right away?
5. **Stack & Next.js Version Lock:**
   - Confirm approval of the proposed **single modular Next.js App Router monolith + MongoDB/Mongoose + Auth.js + Cloudinary + Zustand + RHF/Zod + pnpm + Vitest/Playwright** stack (migrating away from Coba's split Express backend and `sessionStorage` JWT).
   - Should we keep or omit the optional **Wishlist (localStorage-only Saved Items)** feature from Coba Sports?
