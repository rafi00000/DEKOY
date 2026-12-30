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
const {
  Admin,
  Category,
  Collection,
  Coupon,
  HeroSettings,
  HeroSlide,
  InventoryMovement,
  Media,
  Order,
  Product,
  SiteSettings,
} = require("./src/models");

const port = process.env.PORT || 5050;
const app = express();
app.set("trust proxy", 1);
app.use(express.json({ limit: "1mb" }));

// ---------- CORS ----------
const allowedOrigins = (process.env.ALLOWED_ORIGINS || "")
  .split(",")
  .map((s) => s.trim().replace(/\/$/, ""))
  .filter(Boolean);

const isDev = process.env.NODE_ENV !== "production";
const localOriginRe = /^https?:\/\/(localhost|127\.0\.0\.1|\[::1\])(?::\d+)?$/i;

app.use(
  cors({
    origin(origin, cb) {
      if (!origin || allowedOrigins.length === 0) return cb(null, true);
      const clean = origin.replace(/\/$/, "");
      if (isDev && localOriginRe.test(clean)) return cb(null, true);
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

function verifyAdmin(req, res, next) {
  const secret = getSecret();
  if (!secret) return res.status(503).json({ message: "ACCESS_TOKEN_SECRET not configured" });
  const authHeader = req.headers.authorization || "";
  const token = authHeader.startsWith("Bearer ") ? authHeader.slice(7) : "";
  if (!token) return res.status(401).json({ message: "Unauthorized" });
  try {
    const payload = jwt.verify(token, secret);
    if (payload.role !== "admin") return res.status(403).json({ message: "Forbidden" });
    req.admin = payload;
    next();
  } catch {
    return res.status(401).json({ message: "Invalid or expired token" });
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

// ---------- Health ----------
app.get(
  "/health",
  route(async (_req, res) => {
    if (!isDbConfigured()) {
      return res.json({ status: "ok", db: "not_configured" });
    }
    await connectToDb();
    res.json({ status: "ok", db: "connected" });
  })
);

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

    const settings = rawSettings || {
      isEnabled: true,
      autoplayEnabled: true,
      autoplayIntervalMs: 6500,
      fallbackHeading: "Tailored for\nQuiet Presence.",
      fallbackSubtitle:
        "Contemporary hoodies, shirts, and polos crafted in breathable fabrics for everyday ease.",
      fallbackCtaLabel: "Shop Collection",
      fallbackCtaUrl: "/shop",
    };

    res.setHeader("Cache-Control", "public, s-maxage=15, stale-while-revalidate=60");
    res.json({
      slides: settings.isEnabled ? rawSlides.map(toSlideDto) : [],
      settings,
    });
  })
);

// ---------- Public Catalog (Never expose cost prices) ----------
function toPublicProduct(p) {
  const { costPriceMinor: _ignoredCost, variants = [], ...rest } = p;
  void _ignoredCost;
  return {
    ...rest,
    id: p._id.toString(),
    variants: variants.map((v) => {
      const { costPriceMinor: _vCost, ...vRest } = v;
      void _vCost;
      return vRest;
    }),
  };
}

app.get(
  "/products",
  requireDb,
  route(async (_req, res) => {
    const list = await Product.find({ status: "active", deletedAt: null })
      .sort({ sortOrder: 1, createdAt: -1 })
      .lean();
    res.setHeader("Cache-Control", "public, s-maxage=30, stale-while-revalidate=120");
    res.json(list.map(toPublicProduct));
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
    const doc = await SiteSettings.findOne({ key: "default" }).lean();
    res.json(
      doc || {
        announcementEnabled: true,
        announcementText: "Cash on Delivery across Bangladesh — New Menswear Drop Live",
        announcementUrl: "/collections/new-arrivals",
        supportPhone: "01799-093453",
        supportEmail: "dekoybd@gmail.com",
        facebookUrl: "https://www.facebook.com/DekoyBD",
        supportEnabled: true,
      }
    );
  })
);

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

// ---------- Guest COD Checkout ----------
const checkoutSchema = z.object({
  fullName: z.string().trim().min(2).max(100),
  phone: z.string().trim().regex(/^[+\d][\d\s-]{7,18}$/),
  addressLine1: z.string().trim().min(5).max(240),
  city: z.string().trim().min(2).max(80),
  deliveryNote: z.string().trim().max(240).optional().default(""),
  discountCode: z.string().trim().max(40).optional().default(""),
  paymentMethod: z.enum(["cod"]).default("cod"),
  idempotencyKey: z.string().min(8).max(128),
  items: z.array(z.object({ productId: z.string().min(1), sku: z.string().min(1), quantity: z.number().int().min(1).max(20) })).min(1),
});

app.post(
  "/checkout",
  requireDb,
  route(async (req, res) => {
    if (!rateLimit(`checkout:${req.ip}`, 20, 10 * 60 * 1000)) {
      return res.status(429).json({ message: "Too many checkout requests" });
    }
    const parsed = checkoutSchema.safeParse(req.body);
    if (!parsed.success) {
      return res.status(400).json({ message: "Invalid checkout data", errors: parsed.error.flatten().fieldErrors });
    }
    const data = parsed.data;
    const existing = await Order.findOne({ idempotencyKey: data.idempotencyKey }).lean();
    if (existing) return res.status(201).json(existing);

    const decremented = [];
    const snapshots = [];
    let subtotalMinor = 0;

    try {
      for (const line of data.items) {
        const product = await Product.findOne({ _id: line.productId, status: "active" });
        if (!product) return res.status(400).json({ message: "Product unavailable" });
        const variant = product.variants.find((v) => v.sku === line.sku);
        if (!variant) return res.status(400).json({ message: `Variant ${line.sku} not found` });

        const upd = await Product.updateOne(
          { _id: product._id, variants: { $elemMatch: { sku: line.sku, stock: { $gte: line.quantity } } } },
          { $inc: { "variants.$.stock": -line.quantity } }
        );
        if (upd.modifiedCount !== 1) {
          throw Object.assign(new Error(`${product.name} (${variant.size}) is out of stock`), { status: 409 });
        }
        decremented.push({ productId: product._id.toString(), sku: line.sku, quantity: line.quantity });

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

      // Server-side coupon discount validation & pro-rata line allocation
      let appliedCode = null;
      let discountMinor = 0;
      if (data.discountCode) {
        const couponDoc = await Coupon.findOne({ code: data.discountCode.toUpperCase() });
        const evalRes = evaluateCouponRule(couponDoc, subtotalMinor, snapshots);
        if (evalRes.valid && evalRes.discountMinor > 0) {
          appliedCode = evalRes.code;
          discountMinor = evalRes.discountMinor;
          // Allocate pro-rata discount across snapshots for accurate product profitability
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

      const datePart = new Date().toISOString().slice(0, 10).replace(/-/g, "");
      const orderNumber = `DKY-${datePart}-${crypto.randomInt(1000, 9999)}`;
      const created = await Order.create({
        orderNumber,
        idempotencyKey: data.idempotencyKey,
        isMockOrder: true,
        status: "pending",
        paymentMethod: "cod",
        paymentStatus: "unpaid",
        currency: "BDT",
        customer: {
          fullName: data.fullName,
          phone: data.phone,
          addressLine1: data.addressLine1,
          city: data.city,
          deliveryNote: data.deliveryNote,
        },
        items: snapshots,
        subtotalMinor,
        discountCode: appliedCode,
        discountMinor,
        shippingMinor: 0,
        taxMinor: 0,
        refundMinor: 0,
        totalMinor: Math.max(0, subtotalMinor - discountMinor),
        statusHistory: [
          {
            status: "pending",
            paymentStatus: "unpaid",
            note: "Order placed via storefront guest checkout",
            actorEmail: "guest",
          },
        ],
      });

      // Record stock movements for audit trail
      await InventoryMovement.insertMany(
        snapshots.map((item) => ({
          productId: item.productId,
          productName: item.productName,
          sku: item.sku,
          size: item.size,
          color: item.color,
          type: "sale",
          quantityDelta: -item.quantity,
          unitCostMinor: item.unitCostMinor,
          previousStock: 0,
          newStock: 0,
          orderId: created._id,
          orderNumber: created.orderNumber,
          note: "Order checkout stock deduction",
          actorEmail: "guest",
        }))
      ).catch(() => {});

      res.status(201).json(created);
    } catch (err) {
      for (const item of decremented) {
        await Product.updateOne(
          { _id: item.productId, "variants.sku": item.sku },
          { $inc: { "variants.$.stock": item.quantity } }
        ).catch(() => {});
      }
      res.status(err.status || 500).json({ message: err.message || "Checkout failed" });
    }
  })
);

app.get(
  "/orders/:orderNumber",
  requireDb,
  route(async (req, res) => {
    const order = await Order.findOne({ orderNumber: req.params.orderNumber }).lean();
    if (!order) return res.status(404).json({ message: "Order not found" });
    res.json(order);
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
      { sub: admin._id.toString(), email: admin.email, name: admin.name, role: "admin" },
      secret,
      { expiresIn: "7d" }
    );
    res.json({ token, admin: { id: admin._id.toString(), email: admin.email, name: admin.name } });
  })
);

app.get("/admin/verify", verifyAdmin, (req, res) => {
  res.json({ ok: true, admin: req.admin });
});

app.use("/admin", verifyAdmin, requireDb, adminOverviewRoutes);
app.use("/admin", verifyAdmin, requireDb, adminStoreRoutes);
app.use("/admin", verifyAdmin, requireDb, adminOrderInventoryRoutes);
app.use("/admin", verifyAdmin, requireDb, adminFinanceRoutes);
app.use("/admin", verifyAdmin, requireDb, adminAnalyticsRoutes);
app.use("/admin", verifyAdmin, requireDb, adminGrowthSettingsRoutes);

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

// ---------- Admin Media Upload ----------
const upload = multer({ storage: multer.memoryStorage(), limits: { fileSize: 5 * 1024 * 1024 } });
app.post(
  "/admin/media/upload",
  verifyAdmin,
  requireDb,
  upload.single("file"),
  route(async (req, res) => {
    if (!cloudinaryReady) return res.status(503).json({ message: "Cloudinary not configured" });
    if (!req.file) return res.status(400).json({ message: "File is required" });
    const allowed = new Set(["image/jpeg", "image/png", "image/webp", "image/avif"]);
    if (!allowed.has(req.file.mimetype)) return res.status(400).json({ message: "Unsupported image format" });

    const folder = `${process.env.CLOUDINARY_FOLDER || "dekoy"}/hero`;
    const result = await new Promise((resolve, reject) => {
      const stream = cloudinary.uploader.upload_stream({ folder, resource_type: "image" }, (err, r) =>
        err || !r ? reject(err || new Error("Upload failed")) : resolve(r)
      );
      stream.end(req.file.buffer);
    });

    await Media.create({
      publicId: result.public_id,
      secureUrl: result.secure_url,
      folder,
      width: result.width,
      height: result.height,
      format: result.format,
      bytes: result.bytes,
      uploadedBy: req.admin.sub,
    });

    res.status(201).json({
      publicId: result.public_id,
      secureUrl: result.secure_url,
      width: result.width,
      height: result.height,
    });
  })
);

app.use((err, _req, res, _next) => {
  console.error(err);
  res.status(500).json({ message: err.message || "Internal server error" });
});

if (require.main === module) {
  app.listen(port, () => console.log(`DEKOY backend listening on http://localhost:${port}`));
}

module.exports = app;
