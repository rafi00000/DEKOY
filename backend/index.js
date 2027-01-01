require("dotenv").config();
const crypto = require("crypto");
const express = require("express");
const cors = require("cors");
const multer = require("multer");
const jwt = require("jsonwebtoken");
const bcrypt = require("bcryptjs");
const mongoose = require("mongoose");
const cloudinary = require("cloudinary").v2;
const { z } = require("zod");
const { readStoreSettings, activeDeliveryZones, activePaymentMethods } = require("./src/storeSettings");
const { connectToDb, isDbConfigured } = require("./src/db");
const adminStoreRoutes = require("./src/adminStoreRoutes");
const adminOverviewRoutes = require("./src/adminOverviewRoutes");
const { router: adminOrderInventoryRoutes } = require("./src/adminOrderInventoryRoutes");
const adminFinanceRoutes = require("./src/adminFinanceRoutes");
const adminAnalyticsRoutes = require("./src/adminAnalyticsRoutes");
const {
  router: adminGrowthSettingsRoutes,
  evaluateCouponRule,
} = require("./src/adminGrowthSettingsRoutes");
const adminCustomerRoutes = require("./src/adminCustomerRoutes");
const adminMediaRoutes = require("./src/adminMediaRoutes");
const { customerRouter, resolveOptionalCustomer } = require("./src/customerRoutes");
const {
  normalizeBangladeshPhone,
  reconcileDefaultAddress,
} = require("./src/customerAuthEngine");
const {
  Admin,
  AuditLog,
  Category,
  Collection,
  Counter,
  Coupon,
  HeroSettings,
  HeroSlide,
  InventoryMovement,
  Media,
  Order,
  Product,
  SiteSettings,
  Review,
} = require("./src/models");
const {
  phoneMatchesOrder,
  rankRecommendations,
  sanitizeOrderForCustomer,
  validateFulfillmentTransition,
} = require("./src/orderLifecycleEngine");
const { isMaintenanceModeActive } = require("./src/databaseResetService");

const port = process.env.PORT || 5050;
const app = express();
app.set("trust proxy", 1);
app.use(express.json({ limit: "1mb" }));

// Block concurrent store writes/checkouts while a database reset maintenance window is active
app.use((req, res, next) => {
  if (
    isMaintenanceModeActive() &&
    req.method !== "GET" &&
    req.method !== "HEAD" &&
    req.method !== "OPTIONS" &&
    !req.path.startsWith("/admin/system/database/")
  ) {
    return res.status(503).json({
      message: "Store maintenance is currently in progress. Please try again in a few seconds.",
    });
  }
  next();
});

// ---------- CORS ----------
const allowedOrigins = (process.env.ALLOWED_ORIGINS || "")
  .split(",")
  .map((s) => s.trim().replace(/\/$/, ""))
  .filter(Boolean);

const isDev = process.env.NODE_ENV !== "production";
const localOriginRe = /^https?:\/\/(localhost|127\.0\.0\.1|\[::1\])(?::\d+)?$/i;

if (!isDev && allowedOrigins.length === 0) {
  console.warn("[DEKOY] ALLOWED_ORIGINS is not set in production; browser cross-origin requests will be rejected.");
}

app.use(
  cors({
    origin(origin, cb) {
      if (!origin) return cb(null, true);
      const clean = origin.replace(/\/$/, "");
      if (isDev && (allowedOrigins.length === 0 || localOriginRe.test(clean))) {
        return cb(null, true);
      }
      if (allowedOrigins.includes(clean)) return cb(null, true);
      cb(new Error("Not allowed by CORS"));
    },
    credentials: true,
  })
);

// ---------- Cloudinary ----------
const cloudinaryReady = Boolean(
  process.env.CLOUDINARY_CLOUD_NAME &&
    process.env.CLOUDINARY_API_KEY &&
    process.env.CLOUDINARY_API_SECRET
);
if (cloudinaryReady) {
  cloudinary.config({
    cloud_name: process.env.CLOUDINARY_CLOUD_NAME,
    api_key: process.env.CLOUDINARY_API_KEY,
    api_secret: process.env.CLOUDINARY_API_SECRET,
    secure: true,
  });
}

// ---------- Helpers ----------
const route = (fn) => (req, res, next) => Promise.resolve(fn(req, res, next)).catch(next);

const rateMap = new Map();
function rateLimit(key, max, windowMs) {
  const now = Date.now();
  const entry = rateMap.get(key);
  if (!entry || now > entry.resetAt) {
    rateMap.set(key, { count: 1, resetAt: now + windowMs });
    return true;
  }
  if (entry.count >= max) return false;
  entry.count += 1;
  return true;
}

function getSecret() {
  return process.env.ACCESS_TOKEN_SECRET || "";
}

async function verifyAdmin(req, res, next) {
  const secret = getSecret();
  if (!secret) return res.status(503).json({ message: "ACCESS_TOKEN_SECRET not configured" });
  const authHeader = req.headers.authorization || "";
  const token = authHeader.startsWith("Bearer ") ? authHeader.slice(7) : "";
  if (!token) return res.status(401).json({ message: "Unauthorized" });
  let payload;
  try {
    payload = jwt.verify(token, secret);
  } catch {
    return res.status(401).json({ message: "Invalid or expired token" });
  }
  if (payload.role !== "admin") return res.status(403).json({ message: "Forbidden" });
  if (!mongoose.Types.ObjectId.isValid(payload.sub)) {
    return res.status(401).json({ message: "Invalid or expired token" });
  }
  try {
    await connectToDb();
    const admin = await Admin.findById(payload.sub).select("isActive sessionVersion").lean();
    if (!admin?.isActive || (payload.sessionVersion ?? 0) !== (admin.sessionVersion ?? 0)) {
      return res.status(401).json({ message: "Invalid or expired token" });
    }
    req.admin = payload;
    next();
  } catch (error) {
    return next(error);
  }
}

function requireDb(req, res, next) {
  if (!isDbConfigured()) {
    return res.status(503).json({ message: "MONGODB_URI is not configured" });
  }
  connectToDb().then(() => next()).catch(next);
}

function toSlideDto(doc) {
  return {
    id: doc._id.toString(),
    internalName: doc.internalName,
    desktopImage: doc.desktopImage,
    mobileImage: doc.mobileImage ?? null,
    imageAlt: doc.imageAlt,
    eyebrow: doc.eyebrow ?? "",
    heading: doc.heading,
    subtitle: doc.subtitle ?? "",
    primaryCtaLabel: doc.primaryCtaLabel,
    primaryCtaUrl: doc.primaryCtaUrl,
    secondaryCtaLabel: doc.secondaryCtaLabel ?? "",
    secondaryCtaUrl: doc.secondaryCtaUrl ?? "",
    textAlignment: doc.textAlignment ?? "left",
    textColor: doc.textColor ?? "#F8F7F2",
    overlayColor: doc.overlayColor ?? "#003D2E",
    overlayOpacity: doc.overlayOpacity ?? 45,
    desktopFocalPoint: doc.desktopFocalPoint ?? { x: 50, y: 50 },
    mobileFocalPoint: doc.mobileFocalPoint ?? { x: 50, y: 35 },
    sortOrder: doc.sortOrder ?? 0,
    isActive: doc.isActive ?? true,
    publicationStatus: doc.publicationStatus ?? "draft",
    startsAt: doc.startsAt ? new Date(doc.startsAt).toISOString() : null,
    endsAt: doc.endsAt ? new Date(doc.endsAt).toISOString() : null,
  };
}

function isSafeCtaUrl(value) {
  const trimmed = String(value || "").trim();
  if (!trimmed) return false;
  if (trimmed.startsWith("/") && !trimmed.startsWith("//")) return true;
  try {
    return new URL(trimmed).protocol === "https:";
  } catch {
    return false;
  }
}

const slideSchema = z
  .object({
    internalName: z.string().trim().min(2).max(120),
    desktopImage: z.string().trim().min(1),
    mobileImage: z.string().trim().nullable().optional(),
    imageAlt: z.string().trim().min(2).max(240),
    eyebrow: z.string().trim().max(80).optional().default(""),
    heading: z.string().trim().min(2).max(180),
    subtitle: z.string().trim().max(360).optional().default(""),
    primaryCtaLabel: z.string().trim().min(1).max(60),
    primaryCtaUrl: z.string().trim().max(300).refine(isSafeCtaUrl, "Invalid URL"),
    secondaryCtaLabel: z.string().trim().max(60).optional().default(""),
    secondaryCtaUrl: z
      .string()
      .trim()
      .max(300)
      .refine((v) => v === "" || isSafeCtaUrl(v), "Invalid URL")
      .optional()
      .default(""),
    textAlignment: z.enum(["left", "center", "right"]).default("left"),
    textColor: z.string().regex(/^#[0-9A-Fa-f]{6}$/).default("#F8F7F2"),
    overlayColor: z.string().regex(/^#[0-9A-Fa-f]{6}$/).default("#003D2E"),
    overlayOpacity: z.number().int().min(0).max(85).default(45),
    desktopFocalPoint: z.object({ x: z.number().min(0).max(100), y: z.number().min(0).max(100) }).default({ x: 50, y: 50 }),
    mobileFocalPoint: z.object({ x: z.number().min(0).max(100), y: z.number().min(0).max(100) }).default({ x: 50, y: 35 }),
    isActive: z.boolean().default(true),
    publicationStatus: z.enum(["draft", "published"]).default("draft"),
    startsAt: z.string().datetime().nullable().optional(),
    endsAt: z.string().datetime().nullable().optional(),
  })
  .refine(
    (d) => !d.startsAt || !d.endsAt || new Date(d.endsAt) > new Date(d.startsAt),
    { message: "End date must be after start date", path: ["endsAt"] }
  );

// ---------- Health & Readiness ----------
const handleHealth = route(async (_req, res) => {
  res.setHeader("Cache-Control", "no-store");
  if (!isDbConfigured()) {
    return res.json({ status: "ok", db: "not_configured" });
  }
  await connectToDb();
  res.json({ status: "ok", db: "connected" });
});

const handleReady = route(async (_req, res) => {
  res.setHeader("Cache-Control", "no-store");
  if (!isDbConfigured()) {
    return res.status(503).json({ status: "not_ready", db: "not_configured" });
  }
  const started = Date.now();
  try {
    await connectToDb();
    await mongoose.connection.db.admin().ping();
    res.json({ status: "ready", db: "connected", latencyMs: Date.now() - started });
  } catch {
    res.status(503).json({ status: "not_ready", db: "unavailable" });
  }
});

app.get("/health", handleHealth);
app.get("/api/health", handleHealth);
app.get("/ready", handleReady);
app.get("/api/ready", handleReady);

// ---------- Public Hero ----------
app.get(
  "/hero",
  requireDb,
  route(async (_req, res) => {
    const now = new Date();
    const [rawSlides, rawSettings] = await Promise.all([
      HeroSlide.find({
        isActive: true,
        publicationStatus: "published",
        $and: [
          { $or: [{ startsAt: null }, { startsAt: { $lte: now } }] },
          { $or: [{ endsAt: null }, { endsAt: { $gt: now } }] },
        ],
      })
        .sort({ sortOrder: 1, updatedAt: -1 })
        .lean(),
      HeroSettings.findOne({ key: "default" }).lean(),
    ]);

    const defaults = new HeroSettings().toObject();
    const settings = rawSettings ? { ...defaults, ...rawSettings } : defaults;

    res.setHeader("Cache-Control", "public, s-maxage=15, stale-while-revalidate=60");
    res.json({
      slides: settings.isEnabled ? rawSlides.map(toSlideDto) : [],
      settings: { layout: settings.layout || "split", ...settings },
    });
  })
);

// ---------- Public Catalog (Never expose cost prices or internal warehouse thresholds) ----------
function toPublicProduct(p, qualifyingUnitsSold = 0) {
  const {
    costPriceMinor: _ignoredCost,
    lowStockThreshold: _ignoredThreshold,
    variants = [],
    images = [],
    ...rest
  } = p;
  void _ignoredCost;
  void _ignoredThreshold;
  const sortedImages = [...images].sort(
    (a, b) => (a.sortOrder ?? 0) - (b.sortOrder ?? 0)
  );
  return {
    ...rest,
    id: p._id.toString(),
    qualifyingUnitsSold: Math.max(0, Number(qualifyingUnitsSold) || 0),
    images: sortedImages,
    variants: variants.map((v) => {
      const {
        costPriceMinor: _vCost,
        reservedStock: _vReserved,
        ...vRest
      } = v;
      void _vCost;
      void _vReserved;
      return vRest;
    }),
  };
}

/**
 * Aggregates actual qualifying delivered sales quantities per productId.
 * Strictly excludes cancelled, returned, pending, failed-delivery, and RTO orders.
 */
async function getQualifyingSalesByProduct() {
  const rows = await Order.aggregate([
    { $match: { status: { $in: ["delivered", "partially_returned"] } } },
    { $unwind: "$items" },
    {
      $project: {
        productId: "$items.productId",
        netQty: {
          $max: [
            0,
            {
              $subtract: [
                { $ifNull: ["$items.quantity", 0] },
                { $ifNull: ["$items.returnedQty", 0] },
              ],
            },
          ],
        },
      },
    },
    { $match: { netQty: { $gt: 0 } } },
    { $group: { _id: "$productId", unitsSold: { $sum: "$netQty" } } },
  ]);
  const map = new Map();
  for (const r of rows) {
    if (r._id) map.set(String(r._id), r.unitsSold || 0);
  }
  return map;
}

app.get(
  "/products",
  requireDb,
  route(async (_req, res) => {
    const [list, salesMap] = await Promise.all([
      Product.find({ status: "active", deletedAt: null })
        .sort({ sortOrder: 1, createdAt: -1 })
        .lean(),
      getQualifyingSalesByProduct(),
    ]);
    res.setHeader("Cache-Control", "public, s-maxage=30, stale-while-revalidate=120");
    res.json(list.map((p) => toPublicProduct(p, salesMap.get(p._id.toString()) || 0)));
  })
);

app.get(
  "/products/:slug/recommendations",
  requireDb,
  route(async (req, res) => {
    const current = await Product.findOne({
      slug: req.params.slug,
      status: "active",
      deletedAt: null,
    }).lean();
    if (!current) return res.json([]);
    const candidates = await Product.find({
      status: "active",
      deletedAt: null,
      _id: { $ne: current._id },
    }).lean();
    const limit = Math.min(8, Math.max(4, Number(req.query.limit) || 8));
    const ranked = rankRecommendations(current, candidates, limit);
    res.setHeader("Cache-Control", "public, s-maxage=30, stale-while-revalidate=120");
    res.json(ranked.map(toPublicProduct));
  })
);

app.get(
  "/products/:slug",
  requireDb,
  route(async (req, res) => {
    const doc = await Product.findOne({
      slug: req.params.slug,
      status: "active",
      deletedAt: null,
    }).lean();
    if (!doc) return res.status(404).json({ message: "Product not found" });
    res.json(toPublicProduct(doc));
  })
);

app.get(
  "/categories",
  requireDb,
  route(async (_req, res) => {
    const list = await Category.find({ isActive: true }).sort({ sortOrder: 1 }).lean();
    res.setHeader("Cache-Control", "public, s-maxage=30, stale-while-revalidate=120");
    res.json(list.map((c) => ({ ...c, id: c._id.toString() })));
  })
);

app.get(
  "/collections",
  requireDb,
  route(async (_req, res) => {
    const list = await Collection.find({ isActive: true }).sort({ sortOrder: 1 }).lean();
    res.setHeader("Cache-Control", "public, s-maxage=30, stale-while-revalidate=120");
    res.json(list.map((c) => ({ ...c, id: c._id.toString() })));
  })
);

app.get(
  "/settings",
  requireDb,
  route(async (_req, res) => {
    const settings = await readStoreSettings();
    res.json({
      ...settings,
      deliveryZones: activeDeliveryZones(settings),
      paymentMethods: activePaymentMethods(settings),
    });
  })
);

app.get("/products/:id/reviews", requireDb, route(async (req, res) => {
  if (!mongoose.Types.ObjectId.isValid(req.params.id)) return res.status(400).json({ message: "Invalid product." });
  const product = await Product.exists({ _id: req.params.id, status: "active", deletedAt: null });
  if (!product) return res.status(404).json({ message: "Product not found." });
  const reviews = await Review.find({ productId: product._id, status: "published" })
    .select("rating body createdAt -_id").sort({ createdAt: -1, _id: -1 }).limit(25).lean();
  res.json({ reviews });
}));

// ---------- Public Coupon Validation ----------
app.post(
  "/coupons/validate",
  requireDb,
  route(async (req, res) => {
    const { code = "", subtotalMinor = 0, items = [] } = req.body || {};
    const cleanCode = String(code).trim().toUpperCase();
    if (!cleanCode) return res.status(400).json({ message: "Coupon code required" });
    const coupon = await Coupon.findOne({ code: cleanCode }).lean();
    const result = evaluateCouponRule(coupon, Number(subtotalMinor) || 0, items);
    if (!result.valid) return res.status(400).json({ message: result.message });
    res.json(result);
  })
);

// ---------- Checkout (Server-Validated COD & Atomic Stock Reservation) ----------
const checkoutSchema = z.object({
  fullName: z.string().trim().min(2).max(100),
  phone: z.string().trim().regex(/^(?:\+?88)?01[3-9]\d{8}$|^[+\d][\d\s-]{7,18}$/),
  altPhone: z.string().trim().max(24).optional().default(""),
  district: z.string().trim().max(80).optional().default(""),
  area: z.string().trim().max(100).optional().default(""),
  addressLine1: z.string().trim().min(5).max(240),
  city: z.string().trim().min(2).max(80),
  deliveryZoneName: z.string().trim().max(80).optional().default(""),
  deliveryMethod: z.string().trim().max(40).optional().default("standard_cod"),
  deliveryNote: z.string().trim().max(240).optional().default(""),
  discountCode: z.string().trim().max(40).optional().default(""),
  paymentMethod: z.enum(["cod"]).default("cod"),
  saveAddress: z.boolean().optional().default(false),
  addressLabel: z.string().trim().max(40).optional().default("Home"),
  idempotencyKey: z.string().min(8).max(128),
  items: z
    .array(
      z.object({
        productId: z.string().min(1),
        sku: z.string().min(1),
        quantity: z.number().int().min(1).max(20),
      })
    )
    .min(1),
});

async function nextSequence(key, startAt = 10001) {
  const existing = await Counter.findOneAndUpdate(
    { key },
    { $inc: { seq: 1 } },
    { new: true }
  );
  if (existing) return existing.seq;
  try {
    const created = await Counter.create({ key, seq: startAt });
    return created.seq;
  } catch {
    const retry = await Counter.findOneAndUpdate(
      { key },
      { $inc: { seq: 1 } },
      { new: true }
    );
    return retry.seq;
  }
}

app.post(
  "/checkout",
  requireDb,
  route(async (req, res) => {
    if (!rateLimit(`checkout:${req.ip}`, 20, 10 * 60 * 1000)) {
      return res.status(429).json({ message: "Too many checkout requests" });
    }
    const parsed = checkoutSchema.safeParse(req.body);
    if (!parsed.success) {
      return res
        .status(400)
        .json({ message: "Please check your contact and delivery details.", errors: parsed.error.flatten().fieldErrors });
    }
    const data = parsed.data;
    const existing = await Order.findOne({ idempotencyKey: data.idempotencyKey }).lean();
    if (existing) return res.status(201).json(sanitizeOrderForCustomer(existing));

    const siteSettings = await readStoreSettings();
    const zones = activeDeliveryZones(siteSettings);
    if (!zones.length || !activePaymentMethods(siteSettings).some(method => method.code === data.paymentMethod)) {
      return res.status(503).json({ message: "Checkout is currently unavailable." });
    }
    const requestedZone = data.deliveryZoneName?.trim().toLowerCase();
    const district = (data.district || data.city).trim().toLowerCase();
    const isDhaka = district === "dhaka" || district === "ঢাকা";
    const matchedZone = requestedZone
      ? zones.find(zone => zone.name.toLowerCase() === requestedZone)
      : zones.find(zone => zone.name.toLowerCase() === (isDhaka ? "inside dhaka" : "outside dhaka"))
        ?? (zones.length === 1 ? zones[0] : undefined);
    if (!matchedZone) return res.status(400).json({ message: "Choose an available delivery zone." });
    if ((matchedZone.name.toLowerCase() === "inside dhaka" && !isDhaka) ||
        (matchedZone.name.toLowerCase() === "outside dhaka" && isDhaka)) {
      return res.status(400).json({ message: "Choose the delivery zone that matches your district." });
    }

    const reserved = [];
    const snapshots = [];
    let subtotalMinor = 0;

    try {
      for (const line of data.items) {
        const product = await Product.findOne({
          _id: line.productId,
          status: "active",
          deletedAt: null,
        });
        if (!product) {
          throw Object.assign(new Error("One or more products are no longer available."), { status: 400 });
        }
        const variant = product.variants.find((v) => v.sku === line.sku);
        if (!variant) {
          throw Object.assign(new Error(`Selected option (${line.sku}) is unavailable.`), { status: 400 });
        }

        const prevStock = variant.stock || 0;
        // Atomic stock reservation: deduct from available stock, add to reservedStock
        const upd = await Product.updateOne(
          {
            _id: product._id,
            variants: { $elemMatch: { sku: line.sku, stock: { $gte: line.quantity } } },
          },
          {
            $inc: {
              "variants.$.stock": -line.quantity,
              "variants.$.reservedStock": line.quantity,
            },
          }
        );
        if (upd.modifiedCount !== 1) {
          throw Object.assign(
            new Error(`${product.name} (${variant.color} · ${variant.size}) does not have enough stock.`),
            { status: 409 }
          );
        }
        reserved.push({
          productId: product._id.toString(),
          sku: line.sku,
          quantity: line.quantity,
          prevStock,
          newStock: Math.max(0, prevStock - line.quantity),
        });

        const unitCostMinor = variant.costPriceMinor ?? product.costPriceMinor ?? 0;
        const unitPriceMinor = variant.priceOverrideMinor ?? product.priceMinor;
        const lineTotalMinor = unitPriceMinor * line.quantity;
        subtotalMinor += lineTotalMinor;
        snapshots.push({
          productId: product._id.toString(),
          productSlug: product.slug,
          productName: product.name,
          categorySlug: product.categorySlug || "",
          collectionSlugs: product.collectionSlugs || [],
          sku: variant.sku,
          size: variant.size,
          color: variant.color,
          image: variant.image || product.images?.[0]?.publicId || "",
          unitCostMinor,
          unitPriceMinor,
          allocatedDiscountMinor: 0,
          taxMinor: 0,
          quantity: line.quantity,
          returnedQty: 0,
          restockedQty: 0,
          lineTotalMinor,
        });
      }

      // Server-side coupon validation & pro-rata line allocation
      let appliedCode = null;
      let discountMinor = 0;
      if (data.discountCode) {
        const couponDoc = await Coupon.findOne({ code: data.discountCode.toUpperCase() });
        const evalRes = evaluateCouponRule(couponDoc, subtotalMinor, snapshots);
        if (evalRes.valid && evalRes.discountMinor > 0) {
          appliedCode = evalRes.code;
          discountMinor = evalRes.discountMinor;
          let remaining = discountMinor;
          snapshots.forEach((snap, idx) => {
            const share =
              idx === snapshots.length - 1
                ? remaining
                : Math.round((snap.lineTotalMinor / Math.max(1, subtotalMinor)) * discountMinor);
            snap.allocatedDiscountMinor = Math.min(remaining, share);
            remaining -= snap.allocatedDiscountMinor;
          });
          await Coupon.updateOne({ _id: couponDoc._id }, { $inc: { usedCount: 1 } }).catch(() => {});
        }
      }

      const freeThreshold = Number(siteSettings?.freeDeliveryThresholdMinor || 0);
      const netMerchandise = Math.max(0, subtotalMinor - discountMinor);
      let shippingMinor = matchedZone.feeMinor;
      if (freeThreshold > 0 && netMerchandise >= freeThreshold) {
        shippingMinor = 0;
      }

      const seq = await nextSequence("order_seq", 10001);
      const orderNumber = `DK-${seq}`;
      const trackingToken = crypto.randomBytes(16).toString("hex");
      const totalMinor = Math.max(0, netMerchandise + shippingMinor);

      // Server-side customer association ONLY — never trust client-submitted customerId
      const authenticatedCustomerCtx = await resolveOptionalCustomer(req);
      const authenticatedCustomer = authenticatedCustomerCtx?.customer || null;

      const created = await Order.create({
        orderNumber,
        trackingToken,
        idempotencyKey: data.idempotencyKey,
        isMockOrder: false,
        status: "pending",
        paymentMethod: "cod",
        paymentStatus: "unpaid",
        settlementStatus: "not_applicable",
        returnStatus: "none",
        reservationState: "reserved",
        currency: siteSettings?.currencyCode || "BDT",
        customerId: authenticatedCustomer ? authenticatedCustomer._id : null,
        customer: {
          fullName: data.fullName,
          phone: data.phone,
          altPhone: data.altPhone || "",
          email: authenticatedCustomer?.email || "",
          district: data.district || data.city,
          area: data.area || "",
          addressLine1: data.addressLine1,
          city: data.city,
          deliveryNote: data.deliveryNote,
        },
        deliveryZoneName: matchedZone?.name || data.deliveryZoneName || "",
        deliveryEstimatedDays: matchedZone?.estimatedDays || "",
        deliveryMethod: data.deliveryMethod || "standard_cod",
        items: snapshots,
        subtotalMinor,
        discountCode: appliedCode,
        discountMinor,
        shippingMinor,
        taxMinor: 0,
        refundMinor: 0,
        totalMinor,
        statusHistory: [
          {
            previousStatus: "",
            status: "pending",
            paymentStatus: "unpaid",
            settlementStatus: "not_applicable",
            returnStatus: "none",
            note: authenticatedCustomer
              ? `Order placed by registered customer (${authenticatedCustomer.customerCode})`
              : "Order placed via checkout",
            customerNote: "Your order has been received and is awaiting confirmation.",
            source: "customer",
            actorEmail: authenticatedCustomer?.email || "customer",
          },
        ],
      });

      // Optionally save new delivery address for authenticated customer
      if (authenticatedCustomer && data.saveAddress && (authenticatedCustomer.addresses || []).length < 10) {
        const normPhone = normalizeBangladeshPhone(data.phone) || data.phone;
        authenticatedCustomer.addresses.push({
          label: data.addressLabel || "Home",
          recipientName: data.fullName,
          phone: normPhone,
          altPhone: data.altPhone || "",
          district: data.district || data.city,
          area: data.area || data.city,
          addressLine1: data.addressLine1,
          deliveryNote: data.deliveryNote || "",
          isDefault: authenticatedCustomer.addresses.length === 0,
        });
        const reconciled = reconcileDefaultAddress(
          authenticatedCustomer.addresses.map((a) => a.toObject()),
          authenticatedCustomer.defaultAddressId
        );
        authenticatedCustomer.addresses.forEach((a) => {
          a.isDefault = a._id.toString() === reconciled.defaultAddressId;
        });
        authenticatedCustomer.defaultAddressId = reconciled.defaultAddressId;
        await authenticatedCustomer.save().catch(() => {});
      }

      // Record stock reservation movements with real previous/new available stock
      await InventoryMovement.insertMany(
        snapshots.map((item, idx) => ({
          productId: item.productId,
          productName: item.productName,
          sku: item.sku,
          size: item.size,
          color: item.color,
          type: "reserve",
          quantityDelta: -item.quantity,
          unitCostMinor: item.unitCostMinor,
          previousStock: reserved[idx]?.prevStock ?? 0,
          newStock: reserved[idx]?.newStock ?? 0,
          orderId: created._id,
          orderNumber: created.orderNumber,
          note: "Reserved on order placement",
          actorEmail: "customer",
        }))
      ).catch(() => {});

      res.status(201).json(sanitizeOrderForCustomer(created.toObject()));
    } catch (err) {
      for (const item of reserved) {
        await Product.updateOne(
          { _id: item.productId, "variants.sku": item.sku },
          {
            $inc: {
              "variants.$.stock": item.quantity,
              "variants.$.reservedStock": -item.quantity,
            },
          }
        ).catch(() => {});
      }
      res.status(err.status || 500).json({ message: err.message || "Could not place order" });
    }
  })
);

// ---------- Secure Public Order Tracking & Lookup ----------
app.get(
  "/track",
  requireDb,
  route(async (req, res) => {
    if (!rateLimit(`track:${req.ip}`, 30, 10 * 60 * 1000)) {
      return res.status(429).json({ message: "Too many tracking requests. Please wait a moment." });
    }
    const token = String(req.query.token || "").trim();
    const orderNumber = String(req.query.orderNumber || "").trim().toUpperCase();
    const phone = String(req.query.phone || "").trim();

    let order = null;
    if (token && /^[a-f0-9]{24,64}$/i.test(token)) {
      order = await Order.findOne({ trackingToken: token }).lean();
      if (!order) return res.status(404).json({ message: "Order not found for this tracking link." });
      res.setHeader("Cache-Control", "no-store");
      return res.json(sanitizeOrderForCustomer(order));
    }

    if (!orderNumber || !phone) {
      return res.status(400).json({
        message: "Provide a valid tracking link, or both Order ID and Mobile Number.",
      });
    }

    order = await Order.findOne({ orderNumber }).lean();
    if (!order) {
      return res.status(404).json({ message: "No matching order found. Please check your Order ID and mobile number." });
    }

    const verified =
      phoneMatchesOrder(phone, order.customer?.phone) ||
      phoneMatchesOrder(phone, order.customer?.altPhone);
    if (!verified) {
      return res.status(403).json({
        message: "No matching order found. Please check your Order ID and mobile number.",
      });
    }

    res.setHeader("Cache-Control", "no-store");
    res.json(sanitizeOrderForCustomer(order));
  })
);

app.get(
  "/orders/:orderNumber",
  requireDb,
  route(async (req, res) => {
    if (!rateLimit(`order-lookup:${req.ip}`, 30, 10 * 60 * 1000)) {
      return res.status(429).json({ message: "Too many requests" });
    }
    const token = String(req.query.token || "").trim();
    const phone = String(req.query.phone || "").trim();
    const order = await Order.findOne({
      orderNumber: String(req.params.orderNumber || "").trim(),
    }).lean();
    if (!order) return res.status(404).json({ message: "Order not found" });

    // Require cryptographic token or matching phone so predictable order IDs never expose PII
    const tokenOk = Boolean(token && order.trackingToken && token === order.trackingToken);
    const phoneOk = Boolean(
      phone &&
        (phoneMatchesOrder(phone, order.customer?.phone) ||
          phoneMatchesOrder(phone, order.customer?.altPhone))
    );
    if (!tokenOk && !phoneOk) {
      return res.status(403).json({
        message: "Verification required. Use your tracking link or verify with your mobile number.",
      });
    }
    res.setHeader("Cache-Control", "no-store");
    res.json(sanitizeOrderForCustomer(order));
  })
);

// ---------- Provider-Independent Courier Webhook (Pathao / Steadfast / RedX) ----------
app.post(
  "/webhooks/courier/:provider",
  requireDb,
  route(async (req, res) => {
    const provider = String(req.params.provider || "").toLowerCase();
    const allowedProviders = new Set(["pathao", "steadfast", "redx"]);
    if (!allowedProviders.has(provider)) {
      return res.status(400).json({ message: "Unsupported courier provider" });
    }

    const webhookSecret = process.env.COURIER_WEBHOOK_SECRET || "";
    if (!webhookSecret) {
      return res.status(503).json({
        message: "Courier webhook integration is not configured (COURIER_WEBHOOK_SECRET missing).",
      });
    }

    const providedSig = String(
      req.headers["x-courier-signature"] || req.headers["x-webhook-secret"] || ""
    );
    const expectedHmac = crypto
      .createHmac("sha256", webhookSecret)
      .update(JSON.stringify(req.body || {}))
      .digest("hex");
    if (providedSig !== webhookSecret && providedSig !== expectedHmac) {
      return res.status(401).json({ message: "Invalid webhook signature" });
    }

    const { eventId, consignmentId, orderNumber, status: incomingStatus, note = "" } =
      req.body || {};
    if (!eventId || (!consignmentId && !orderNumber) || !incomingStatus) {
      return res.status(400).json({ message: "Missing required webhook fields" });
    }

    const query = consignmentId
      ? { "courier.consignmentId": String(consignmentId) }
      : { orderNumber: String(orderNumber) };
    const order = await Order.findOne(query);
    if (!order) return res.status(404).json({ message: "Order not found" });

    // Idempotent duplicate webhook guard
    if ((order.courier?.webhookEventIds || []).includes(String(eventId))) {
      return res.json({ ok: true, duplicate: true });
    }

    const statusMap = {
      picked_up: "shipped",
      in_transit: "shipped",
      out_for_delivery: "out_for_delivery",
      delivered: "delivered",
      delivery_failed: "delivery_failed",
      return_in_transit: "returning_to_origin",
      returned_to_merchant: "returned_to_origin",
    };
    const mappedStatus = statusMap[String(incomingStatus).toLowerCase()];
    if (!mappedStatus) {
      return res.status(400).json({ message: `Unrecognized courier status "${incomingStatus}"` });
    }

    const check = validateFulfillmentTransition(order.status, mappedStatus);
    if (!check.valid) {
      return res.status(409).json({
        message: `Out-of-order courier event ignored: ${check.message}`,
        ignored: true,
      });
    }

    const prevStatus = order.status;
    order.status = mappedStatus;
    order.courier.lastSyncSource = `webhook:${provider}`;
    order.courier.webhookEventIds.push(String(eventId));
    if (mappedStatus === "delivered") {
      if (!order.deliveredAt) order.deliveredAt = new Date();
      if (order.settlementStatus === "not_applicable") order.settlementStatus = "pending";
    }
    order.statusHistory.push({
      previousStatus: prevStatus,
      status: mappedStatus,
      paymentStatus: order.paymentStatus,
      settlementStatus: order.settlementStatus,
      returnStatus: order.returnStatus,
      note: note || `Courier webhook (${provider}): ${incomingStatus}`,
      customerNote: `Shipment update from ${provider.toUpperCase()}`,
      source: "courier",
      actorEmail: `webhook:${provider}`,
    });
    await order.save();

    await AuditLog.create({
      entityType: "order",
      entityId: order._id.toString(),
      action: "courier_webhook",
      actorEmail: `webhook:${provider}`,
      summary: `${order.orderNumber}: ${prevStatus} -> ${mappedStatus} via ${provider} (${eventId})`,
    }).catch(() => {});

    res.json({ ok: true, orderNumber: order.orderNumber, status: order.status });
  })
);

// ---------- Admin Auth ----------
app.post(
  "/admin/login",
  requireDb,
  route(async (req, res) => {
    if (!rateLimit(`login:${req.ip}`, 10, 15 * 60 * 1000)) {
      return res.status(429).json({ message: "Too many login attempts. Try again later." });
    }
    const { email, password } = req.body || {};
    if (!email || !password) return res.status(400).json({ message: "Email and password required" });

    const admin = await Admin.findOne({ email: String(email).toLowerCase().trim(), isActive: true });
    if (!admin) return res.status(401).json({ message: "Invalid credentials" });

    const valid = await bcrypt.compare(String(password), admin.passwordHash);
    if (!valid) return res.status(401).json({ message: "Invalid credentials" });

    await Admin.updateOne({ _id: admin._id }, { $set: { lastLoginAt: new Date() } });
    const secret = getSecret();
    if (!secret) return res.status(503).json({ message: "ACCESS_TOKEN_SECRET missing" });

    const token = jwt.sign(
      { sub: admin._id.toString(), email: admin.email, name: admin.name, role: "admin", sessionVersion: admin.sessionVersion ?? 0 },
      secret,
      { expiresIn: "7d" }
    );
    res.json({ token, admin: { id: admin._id.toString(), email: admin.email, name: admin.name } });
  })
);

app.get("/admin/verify", verifyAdmin, (req, res) => {
  res.json({ ok: true, admin: req.admin });
});

// ---------- Customer Accounts, Auth, Addresses, Orders, Wishlist & Returns ----------
app.use("/customer", requireDb, customerRouter);

app.use("/admin", verifyAdmin, requireDb, adminOverviewRoutes);
app.use("/admin", verifyAdmin, requireDb, adminStoreRoutes);
app.use("/admin", verifyAdmin, requireDb, adminOrderInventoryRoutes);
app.use("/admin", verifyAdmin, requireDb, adminFinanceRoutes);
app.use("/admin", verifyAdmin, requireDb, adminAnalyticsRoutes);
app.use("/admin", verifyAdmin, requireDb, adminGrowthSettingsRoutes);
app.use("/admin/customers", verifyAdmin, requireDb, adminCustomerRoutes);
app.use("/admin/media", verifyAdmin, requireDb, adminMediaRoutes);

// ---------- Admin Hero CMS ----------
app.get(
  "/admin/hero/slides",
  verifyAdmin,
  requireDb,
  route(async (_req, res) => {
    const [rawSlides, rawSettings] = await Promise.all([
      HeroSlide.find({}).sort({ sortOrder: 1, updatedAt: -1 }).lean(),
      HeroSettings.findOne({ key: "default" }).lean(),
    ]);
    res.setHeader("Cache-Control", "no-store");
    res.json({
      slides: rawSlides.map(toSlideDto),
      settings: rawSettings || {
        isEnabled: true,
        autoplayEnabled: true,
        autoplayIntervalMs: 6500,
        fallbackHeading: "Tailored for\nQuiet Presence.",
        fallbackSubtitle:
          "Contemporary hoodies, shirts, and polos crafted in breathable fabrics for everyday ease.",
        fallbackCtaLabel: "Shop Collection",
        fallbackCtaUrl: "/shop",
      },
    });
  })
);

app.post(
  "/admin/hero/slides",
  verifyAdmin,
  requireDb,
  route(async (req, res) => {
    const parsed = slideSchema.safeParse(req.body);
    if (!parsed.success) {
      return res.status(400).json({ message: "Validation failed", errors: parsed.error.flatten().fieldErrors });
    }
    const last = await HeroSlide.findOne({}).sort({ sortOrder: -1 }).select({ sortOrder: 1 }).lean();
    const created = await HeroSlide.create({
      ...parsed.data,
      startsAt: parsed.data.startsAt ? new Date(parsed.data.startsAt) : null,
      endsAt: parsed.data.endsAt ? new Date(parsed.data.endsAt) : null,
      sortOrder: (last?.sortOrder ?? -1) + 1,
      createdBy: req.admin.sub,
      updatedBy: req.admin.sub,
    });
    res.status(201).json({ id: created._id.toString() });
  })
);

app.patch(
  "/admin/hero/slides/reorder",
  verifyAdmin,
  requireDb,
  route(async (req, res) => {
    const { orderedIds } = req.body || {};
    if (!Array.isArray(orderedIds) || orderedIds.some((id) => !mongoose.Types.ObjectId.isValid(id))) {
      return res.status(400).json({ message: "Invalid orderedIds" });
    }
    await HeroSlide.bulkWrite(
      orderedIds.map((id, idx) => ({
        updateOne: {
          filter: { _id: new mongoose.Types.ObjectId(id) },
          update: { $set: { sortOrder: idx, updatedBy: req.admin.sub } },
        },
      }))
    );
    res.json({ ok: true });
  })
);

app.patch(
  "/admin/hero/slides/:id",
  verifyAdmin,
  requireDb,
  route(async (req, res) => {
    if (!mongoose.Types.ObjectId.isValid(req.params.id)) {
      return res.status(400).json({ message: "Invalid slide id" });
    }
    const parsed = slideSchema.partial().safeParse(req.body);
    if (!parsed.success) {
      return res.status(400).json({ message: "Validation failed", errors: parsed.error.flatten().fieldErrors });
    }
    const update = { ...parsed.data, updatedBy: req.admin.sub };
    if (parsed.data.startsAt !== undefined) {
      update.startsAt = parsed.data.startsAt ? new Date(parsed.data.startsAt) : null;
    }
    if (parsed.data.endsAt !== undefined) {
      update.endsAt = parsed.data.endsAt ? new Date(parsed.data.endsAt) : null;
    }
    const updated = await HeroSlide.findByIdAndUpdate(req.params.id, { $set: update }, { new: true });
    if (!updated) return res.status(404).json({ message: "Slide not found" });
    res.json({ ok: true, id: updated._id.toString() });
  })
);

app.delete(
  "/admin/hero/slides/:id",
  verifyAdmin,
  requireDb,
  route(async (req, res) => {
    if (!mongoose.Types.ObjectId.isValid(req.params.id)) {
      return res.status(400).json({ message: "Invalid slide id" });
    }
    const deleted = await HeroSlide.findByIdAndDelete(req.params.id);
    if (!deleted) return res.status(404).json({ message: "Slide not found" });
    res.json({ ok: true });
  })
);

app.patch(
  "/admin/hero/settings",
  verifyAdmin,
  requireDb,
  route(async (req, res) => {
    const schema = z.object({
      layout: z.enum(["split", "full"]).optional().default("split"),
      isEnabled: z.boolean(),
      autoplayEnabled: z.boolean(),
      autoplayIntervalMs: z.number().int().min(4000).max(12000),
      fallbackHeading: z.string().trim().min(2).max(180),
      fallbackSubtitle: z.string().trim().max(360).default(""),
      fallbackCtaLabel: z.string().trim().min(1).max(60),
      fallbackCtaUrl: z.string().trim().max(300).refine(isSafeCtaUrl, "Invalid URL"),
    });
    const parsed = schema.safeParse(req.body);
    if (!parsed.success) return res.status(400).json({ message: "Invalid settings" });

    await HeroSettings.findOneAndUpdate(
      { key: "default" },
      { $set: { ...parsed.data, key: "default", updatedBy: req.admin.sub } },
      { upsert: true, new: true }
    );
    res.json({ ok: true });
  })
);

// ---------- Admin Media routes mounted via ./src/adminMediaRoutes ----------

app.use((err, _req, res, _next) => {
  console.error(err);
  res.status(500).json({ message: err.message || "Internal server error" });
});

if (require.main === module) {
  app.listen(port, () => console.log(`DEKOY backend listening on http://localhost:${port}`));
}

module.exports = app;
