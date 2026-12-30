# DEKOY — MongoDB Database Schema & Commerce Integrity

**Database Engine:** MongoDB Atlas (Required — no SQL/PostgreSQL/Prisma)  
**ODM:** Mongoose (Node.js runtime, strict schemas, cached serverless connection)  
**Database Name:** Independent DEKOY database (e.g., `dekoy_store`, configured via `MONGODB_URI`, never shared with COBA)

---

## 1. Core Integrity Principles

1. **Single Authoritative Inventory Source:** Stock lives **exclusively** inside `products.variants[].stock`. No separate duplicate stock table or cached product-level stock field that can drift out of sync.
2. **Consistent Integer Minor-Unit Money:** All monetary amounts (`priceMinor`, `compareAtPriceMinor`, `subtotalMinor`, `discountMinor`, `shippingMinor`, `taxMinor`, `totalMinor`) are stored as **integers in minor currency units** (e.g., `12500` = `$125.00` or `125.00 BDT/USD`), completely eliminating JavaScript IEEE-754 floating-point rounding bugs. Currency code/decimals are configured in `siteSettings` / `config/commerce.ts`.
3. **Strict Uniqueness & Indexes:** Unique slugs on `products`, `categories`, `collections`; globally unique `variants.sku` (validated both via MongoDB unique sparse index and Mongoose pre-save intra-document duplicate SKU check); unique `idempotencyKey` and `orderNumber` on `orders`; unique lowercased `email` on `admins`.
4. **Atomic Conditional Stock Updates & Historical Order Snapshots:** Order placement validates prices, variants, discounts, and totals on the server, decrements variant stock conditionally (`variants: { $elemMatch: { sku, stock: { $gte: qty } } }`), uses transactions when supported (Atlas replica set) or compensating rollback on failure, and persists immutable item snapshots on `orders`.

---

## 2. Collections Overview

| Collection | Purpose | Authoritative Key / Uniqueness |
| :--- | :--- | :--- |
| `heroSlides` | Dynamic homepage campaign slides | `_id`, indexed `{ publicationStatus, isActive, sortOrder }` |
| `heroSettings` | Singleton global hero controls (`key: 'default'`) | `key` (unique) |
| `products` | Fashion catalog with embedded SKU variants | `slug` (unique), `variants.sku` (unique) |
| `categories` | Hierarchical/flat product categories | `slug` (unique) |
| `collections` | Curated editorial/seasonal/sale collections | `slug` (unique) |
| `orders` | Guest orders with immutable line snapshots | `orderNumber` (unique), `idempotencyKey` (unique) |
| `siteSettings` | Singleton store config (`key: 'default'`) | `key` (unique) |
| `admins` | Admin-only CMS accounts (hashed passwords) | `email` (unique, lowercased) |
| `media` | Uploaded Cloudinary asset ledger | `publicId` (unique) |

---

## 3. Detailed Collection Schemas

### 3.1 `heroSlides`
Every field mandated by Section 08 & Section 10:

```ts
interface HeroSlideDoc {
  _id: ObjectId;
  internalName: string;              // Admin-only identifier, required (2–100 chars)
  desktopImage: string;              // Cloudinary publicId (or verified URL), required
  mobileImage?: string | null;       // Optional portrait Cloudinary publicId
  imageAlt: string;                  // Required meaningful alt text
  eyebrow?: string;                  // Optional small kicker above heading
  heading: string;                   // Required display headline (supports \n)
  subtitle?: string;                 // Optional supporting copy
  primaryCtaLabel: string;           // Required primary CTA text
  primaryCtaUrl: string;             // Validated relative or https:// URL
  secondaryCtaLabel?: string;        // Optional secondary CTA text
  secondaryCtaUrl?: string;          // Validated relative or https:// URL
  textAlignment: "left" | "center" | "right";
  textColor: string;                 // Hex string, default "#F8F7F2"
  overlayColor: string;              // Hex string, default "#003D2E"
  overlayOpacity: number;            // 0–85 integer percentage, default 45
  desktopFocalPoint: { x: number; y: number }; // 0–100 each, default { x: 50, y: 50 }
  mobileFocalPoint: { x: number; y: number };  // 0–100 each, default { x: 50, y: 35 }
  sortOrder: number;                 // Integer >= 0, unique ordering
  isActive: boolean;                 // Quick enable/disable toggle, default true
  publicationStatus: "draft" | "published";    // Default "draft"
  startsAt?: Date | null;            // Optional schedule start (UTC)
  endsAt?: Date | null;              // Optional schedule end (UTC; > startsAt)
  createdBy?: ObjectId;
  updatedBy?: ObjectId;
  createdAt: Date;
  updatedAt: Date;
}
```

**Indexes:**
- `{ publicationStatus: 1, isActive: 1, sortOrder: 1 }` (storefront query path)
- `{ startsAt: 1, endsAt: 1 }` (scheduled window queries)
- `{ sortOrder: 1, updatedAt: -1 }` (admin listing)

---

### 3.2 `heroSettings`
Global hero configuration stored separately from individual slides (`key: 'default'`):

```ts
interface HeroSettingsDoc {
  _id: ObjectId;
  key: "default";                    // Unique singleton key
  isEnabled: boolean;                // Global hero on/off switch (default true)
  autoplayEnabled: boolean;          // Default true
  autoplayIntervalMs: number;        // Clamped 4000–12000, default 6500
  fallbackHeading: string;           // Brand fallback if no active slides
  fallbackSubtitle: string;
  fallbackCtaLabel: string;
  fallbackCtaUrl: string;
  updatedBy?: ObjectId;
  createdAt: Date;
  updatedAt: Date;
}
```

---

### 3.3 `products`
Authoritative fashion product model with embedded SKU variants:

```ts
interface ProductVariant {
  sku: string;                       // Globally unique & unique within product
  size: string;                      // e.g., "XS" | "S" | "M" | "L" | "XL" | "XXL" | "One Size"
  color: string;                     // Human label, e.g., "Bottle Green", "Warm Ivory"
  colorHex: string;                  // Swatch hex, e.g., "#006A4E"
  stock: number;                     // Integer >= 0 (authoritative stock count)
  priceOverrideMinor?: number | null;// Optional variant-specific price in minor units
  image?: string | null;             // Optional Cloudinary publicId for color-specific photo
}

interface ProductDoc {
  _id: ObjectId;
  name: string;
  slug: string;                      // Unique lowercase kebab-case
  shortDescription?: string;
  description: string;               // Rich plain/markdown-safe copy
  fabricAndCare?: {
    composition?: string;            // e.g., "100% Organic Linen"
    fit?: string;                    // e.g., "Relaxed tailored fit"
    care?: string[];                 // Bullet list of care instructions
    modelInfo?: string;              // e.g., "Model is 176cm wearing size M"
  };
  priceMinor: number;                // Active base price in minor units (>= 0)
  compareAtPriceMinor?: number | null; // Original price if genuinely discounted (> priceMinor)
  status: "draft" | "active" | "archived";
  badge?: string | null;             // Optional: "New" | "Best Seller" | "Limited" | null
  images: Array<{
    publicId: string;
    alt: string;
    color?: string;                  // Optional color association
    sortOrder: number;
  }>;
  categoryId: ObjectId;              // Ref -> categories._id
  collectionIds: ObjectId[];         // Ref -> collections._id[]
  variants: ProductVariant[];        // At least 1 variant for active products
  sizeGuideKey?: string;             // References structured measurement chart
  isNewArrival: boolean;
  isBestSeller: boolean;
  isFeatured: boolean;
  sortOrder: number;
  createdAt: Date;
  updatedAt: Date;
}
```

**Indexes & Validation:**
- `{ slug: 1 }` (`unique: true`)
- `{ "variants.sku": 1 }` (`unique: true`, `sparse: true`)
- Pre-validate hook rejects duplicate SKUs or duplicate `(size, color)` pairs **within the same product**.
- `{ status: 1, categoryId: 1, sortOrder: 1 }`
- `{ status: 1, collectionIds: 1, sortOrder: 1 }`
- `{ status: 1, isBestSeller: 1, isNewArrival: 1, isFeatured: 1 }`
- `{ status: 1, priceMinor: 1 }`
- Text index on `{ name: "text", description: "text", "variants.color": "text" }` for search.

---

### 3.4 `categories` & `collections`

```ts
interface CategoryDoc {
  _id: ObjectId;
  name: string;
  slug: string;                      // Unique
  description?: string;
  image?: string;                    // Cloudinary publicId (3:4 cover)
  imageAlt?: string;
  sortOrder: number;
  isActive: boolean;
  createdAt: Date;
  updatedAt: Date;
}

interface CollectionDoc {
  _id: ObjectId;
  name: string;
  slug: string;                      // Unique (e.g., "new-arrivals", "best-sellers", "autumn-edit", "sale")
  eyebrow?: string;
  subtitle?: string;
  description?: string;
  type: "editorial" | "seasonal" | "curated" | "sale";
  coverImage?: string;               // 3:4 card cover
  desktopBannerImage?: string;       // Wide collection header banner
  mobileBannerImage?: string;        // Portrait collection header banner
  sortOrder: number;
  isFeatured: boolean;
  isActive: boolean;
  createdAt: Date;
  updatedAt: Date;
}
```

---

### 3.5 `orders` (Guest Checkout & Immutable Snapshots)

```ts
interface OrderItemSnapshot {
  productId: ObjectId;
  productSlug: string;
  productName: string;
  sku: string;
  size: string;
  color: string;
  image?: string;
  unitPriceMinor: number;            // Verified server price at time of order
  quantity: number;                  // Integer >= 1
  lineTotalMinor: number;            // unitPriceMinor * quantity
}

interface OrderDoc {
  _id: ObjectId;
  orderNumber: string;               // Unique human-readable code, e.g., "DKY-20261229-4821"
  idempotencyKey: string;            // Unique client/request token preventing duplicate submissions
  isMockOrder: boolean;              // Explicitly marks MockCommerceAdapter orders
  status: "pending" | "confirmed" | "processing" | "shipped" | "delivered" | "cancelled";
  paymentMethod: string;             // Configurable code, e.g., "cod" | "mock_card"
  paymentStatus: "mock_pending" | "unpaid" | "paid" | "failed" | "refunded";
  currency: string;                  // ISO 4217, e.g., "USD" or "BDT" (configured)
  customer: {
    fullName: string;
    phone: string;
    addressLine1: string;
    addressLine2?: string;
    city: string;
    region: string;
    postalCode?: string;
    deliveryNote?: string;
  };
  deliveryMethod: {
    code: string;
    label: string;
    feeMinor: number;
  };
  items: OrderItemSnapshot[];
  subtotalMinor: number;
  discountMinor: number;
  discountCode?: string | null;
  shippingMinor: number;
  taxMinor: number;
  totalMinor: number;
  createdAt: Date;
  updatedAt: Date;
}
```

**Indexes:**
- `{ orderNumber: 1 }` (`unique: true`)
- `{ idempotencyKey: 1 }` (`unique: true`)
- `{ status: 1, createdAt: -1 }`

---

### 3.6 `siteSettings`, `admins`, and `media`

- **`siteSettings` (`key: 'default'` unique):**
  - `announcementEnabled`, `announcementText`, `announcementUrl`
  - `currencyCode`, `currencySymbol`, `currencyMinorUnitFactor` (e.g. `100`)
  - `freeShippingThresholdMinor`
  - `supportPhone`, `supportWhatsApp`, `supportEmail`, `instagramUrl`, `supportEnabled`
  - `shippingRegions`: array of `{ code, name, feeMinor, estimatedDays, isActive }`
  - `paymentMethods`: array of `{ code, label, description, isMock, isActive }`
- **`admins`:**
  - `email` (unique, lowercased, trimmed)
  - `name`
  - `passwordHash` (bcrypt, cost >= 12)
  - `role`: `'admin'`
  - `isActive`: `boolean`
  - `lastLoginAt`: `Date`
- **`media`:**
  - `publicId` (unique Cloudinary public ID)
  - `secureUrl`, `folder`, `width`, `height`, `format`, `bytes`, `alt`
  - `uploadedBy` (`ObjectId` ref `admins`)
  - `createdAt`

---

## 4. Order Integrity Flow (Server-Side)

1. Client sends `POST /api/checkout` with cart items (`productId`, `sku`, `quantity`), customer delivery details, `deliveryMethodCode`, `paymentMethodCode`, optional `discountCode`, and a UUID `idempotencyKey`.
2. **Idempotency check:** If `orders` already contains `idempotencyKey`, return the existing order immediately without re-decrementing stock.
3. **Server-side validation:** Zod validates payload; server queries `products` and `siteSettings` directly (ignoring client prices/totals). Verifies each product is `active`, SKU exists, and `stock >= quantity`.
4. **Atomic stock deduction:** Inside a MongoDB session/transaction (with safe compensating rollback fallback if standalone dev instance lacks replica sets), run conditional `updateOne({ _id: productId, variants: { $elemMatch: { sku, stock: { $gte: qty } } } }, { $inc: { 'variants.$.stock': -qty } })`. If `modifiedCount !== 1`, abort and return `409 Conflict` naming the out-of-stock item.
5. **Totals in minor units:** Compute `subtotalMinor`, `discountMinor`, `shippingMinor` (applying free-shipping threshold after discount), `taxMinor`, and `totalMinor` strictly using integer arithmetic.
6. **Insert immutable snapshot:** Save `Order` document with `isMockOrder: true` (under `MockCommerceAdapter`) and return `orderNumber` + safe summary for `/orders/[orderNumber]`.
