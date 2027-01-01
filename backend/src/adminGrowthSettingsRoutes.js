const express = require("express");
const { readStoreSettings } = require("./storeSettings");
const { settingsPatch } = require("./storeSettingsValidation");
const bcrypt = require("bcryptjs");
const mongoose = require("mongoose");
const cloudinary = require("cloudinary").v2;
const { z } = require("zod");
const { Admin, AuditLog, Coupon, Product, Review, SiteSettings } = require("./models");
const {
  createDatabaseBackup,
  executeDatabaseReset,
  getResetOverview,
  isProductionEnvironment,
} = require("./databaseResetService");

const resetRateMap = new Map();
function allowResetAttempt(key, max = 3, windowMs = 15 * 60 * 1000) {
  const now = Date.now();
  const entry = resetRateMap.get(key);
  if (!entry || now > entry.resetAt) {
    resetRateMap.set(key, { count: 1, resetAt: now + windowMs });
    return true;
  }
  if (entry.count >= max) return false;
  entry.count += 1;
  return true;
}

const router = express.Router();
const route = (fn) => (req, res, next) => Promise.resolve(fn(req, res, next)).catch(next);

/**
 * Pure server-side coupon evaluation helper (also unit-tested).
 */
function evaluateCouponRule(coupon, subtotalMinor, items = [], now = new Date()) {
  if (!coupon || !coupon.isActive) return { valid: false, message: "Coupon is inactive." };
  if (coupon.startsAt && new Date(coupon.startsAt).getTime() > now.getTime()) {
    return { valid: false, message: "Coupon is not active yet." };
  }
  if (coupon.endsAt && new Date(coupon.endsAt).getTime() <= now.getTime()) {
    return { valid: false, message: "Coupon has expired." };
  }
  if (coupon.usageLimit && (coupon.usedCount || 0) >= coupon.usageLimit) {
    return { valid: false, message: "Coupon usage limit has been reached." };
  }
  if (coupon.minOrderMinor && subtotalMinor < coupon.minOrderMinor) {
    return {
      valid: false,
      message: `Minimum order of ৳${Math.round(coupon.minOrderMinor / 100)} required.`,
    };
  }

  let eligibleSubtotalMinor = subtotalMinor;
  const hasProdRestrict = (coupon.applicableProductIds || []).length > 0;
  const hasCatRestrict = (coupon.applicableCategorySlugs || []).length > 0;

  if ((hasProdRestrict || hasCatRestrict) && items.length > 0) {
    eligibleSubtotalMinor = items
      .filter((item) => {
        const prodMatch =
          !hasProdRestrict || coupon.applicableProductIds.includes(String(item.productId));
        const catMatch =
          !hasCatRestrict || coupon.applicableCategorySlugs.includes(String(item.categorySlug));
        return prodMatch && catMatch;
      })
      .reduce((s, item) => s + (item.lineTotalMinor || 0), 0);

    if (eligibleSubtotalMinor <= 0) {
      return { valid: false, message: "Coupon does not apply to items in your bag." };
    }
  }

  let discountMinor =
    coupon.type === "percent"
      ? Math.round((eligibleSubtotalMinor * coupon.value) / 100)
      : coupon.value;

  if (coupon.maxDiscountMinor && discountMinor > coupon.maxDiscountMinor) {
    discountMinor = coupon.maxDiscountMinor;
  }
  discountMinor = Math.min(discountMinor, eligibleSubtotalMinor);

  return { valid: true, discountMinor, code: coupon.code };
}

// ---------- Coupons CRUD ----------
const couponSchema = z.object({
  code: z.string().trim().min(2).max(40).transform((s) => s.toUpperCase()),
  type: z.enum(["fixed", "percent"]),
  value: z.number().int().min(1),
  minOrderMinor: z.number().int().min(0).default(0),
  maxDiscountMinor: z.number().int().min(0).nullable().optional(),
  usageLimit: z.number().int().min(1).nullable().optional(),
  applicableProductIds: z.array(z.string()).default([]),
  applicableCategorySlugs: z.array(z.string()).default([]),
  startsAt: z.string().datetime().nullable().optional(),
  endsAt: z.string().datetime().nullable().optional(),
  isActive: z.boolean().default(true),
});

router.get(
  "/coupons",
  route(async (_req, res) => {
    const list = await Coupon.find({}).sort({ createdAt: -1 }).lean();
    res.setHeader("Cache-Control", "no-store");
    res.json(list.map((c) => ({ ...c, id: c._id.toString() })));
  })
);

router.post(
  "/coupons",
  route(async (req, res) => {
    const parsed = couponSchema.safeParse(req.body);
    if (!parsed.success) return res.status(400).json({ message: "Invalid coupon data" });
    if (parsed.data.type === "percent" && parsed.data.value > 100) {
      return res.status(400).json({ message: "Percentage cannot exceed 100%" });
    }
    try {
      const created = await Coupon.create({
        ...parsed.data,
        startsAt: parsed.data.startsAt ? new Date(parsed.data.startsAt) : null,
        endsAt: parsed.data.endsAt ? new Date(parsed.data.endsAt) : null,
      });
      await AuditLog.create({
        entityType: "coupon",
        entityId: created._id.toString(),
        action: "create",
        actorEmail: req.admin?.email || "admin",
        summary: `Created coupon ${created.code}`,
      }).catch(() => {});
      res.status(201).json({ ...created.toObject(), id: created._id.toString() });
    } catch (err) {
      if (err.code === 11000) return res.status(409).json({ message: "Coupon code already exists" });
      throw err;
    }
  })
);

router.patch(
  "/coupons/:id",
  route(async (req, res) => {
    if (!mongoose.Types.ObjectId.isValid(req.params.id)) return res.status(400).json({ message: "Invalid id" });
    const parsed = couponSchema.partial().safeParse(req.body);
    if (!parsed.success) return res.status(400).json({ message: "Invalid coupon update" });
    const update = { ...parsed.data };
    if (parsed.data.startsAt !== undefined) update.startsAt = parsed.data.startsAt ? new Date(parsed.data.startsAt) : null;
    if (parsed.data.endsAt !== undefined) update.endsAt = parsed.data.endsAt ? new Date(parsed.data.endsAt) : null;

    const updated = await Coupon.findByIdAndUpdate(req.params.id, { $set: update }, { new: true }).lean();
    if (!updated) return res.status(404).json({ message: "Coupon not found" });
    res.json({ ...updated, id: updated._id.toString() });
  })
);

router.delete(
  "/coupons/:id",
  route(async (req, res) => {
    if (!mongoose.Types.ObjectId.isValid(req.params.id)) return res.status(400).json({ message: "Invalid id" });
    await Coupon.findByIdAndDelete(req.params.id);
    res.json({ ok: true });
  })
);

// ---------- Expanded Store Settings & CMS Config ----------
router.get(
  "/settings",
  route(async (_req, res) => {
    res.setHeader("Cache-Control", "no-store");
    res.json(await readStoreSettings());
  })
);

router.patch(
  "/settings",
  route(async (req, res) => {
    const parsed = settingsPatch.safeParse(req.body);
    if (!parsed.success || !Object.keys(parsed.data).length) {
      return res.status(400).json({
        message: parsed.success ? "Provide at least one setting." : parsed.error.issues[0]?.message || "Invalid storefront settings.",
      });
    }
    const { storefrontContent, ...patch } = parsed.data;

    // Prevent deleting a size guide key still assigned to non-deleted products
    if (Array.isArray(patch.sizeGuides)) {
      const existingSettings = await readStoreSettings();
      const prevKeys = new Set((existingSettings.sizeGuides || []).map((g) => g.key));
      const nextKeys = new Set(patch.sizeGuides.map((g) => g.key));
      const removedKeys = [...prevKeys].filter((k) => !nextKeys.has(k));
      if (removedKeys.length > 0) {
        const inUse = await Product.findOne({
          deletedAt: null,
          sizeGuideKey: { $in: removedKeys },
        })
          .select("name sizeGuideKey")
          .lean();
        if (inUse) {
          return res.status(400).json({
            message: `Cannot remove size guide "${inUse.sizeGuideKey}" because "${inUse.name}" still references it. Reassign affected products first.`,
          });
        }
      }
    }
    const unsetFields = {};
    for (const [key, value] of Object.entries(storefrontContent ?? {})) {
      if (key === "pages") {
        for (const [page, fields] of Object.entries(value)) {
          if (fields === null) {
            unsetFields[`storefrontContent.pages.${page}`] = 1;
          } else {
            patch[`storefrontContent.pages.${page}`] = fields;
          }
        }
      } else if (value === null) {
        unsetFields[`storefrontContent.${key}`] = 1;
      } else {
        patch[`storefrontContent.${key}`] = value;
      }
    }
    const updateOp = { $set: { ...patch, key: "default" } };
    if (Object.keys(unsetFields).length > 0) {
      updateOp.$unset = unsetFields;
    }
    const doc = await SiteSettings.findOneAndUpdate(
      { key: "default" },
      updateOp,
      { upsert: true, new: true, runValidators: true }
    ).lean();

    await AuditLog.create({
      entityType: "settings",
      entityId: "default",
      action: "update",
      actorEmail: req.admin?.email || "admin",
      summary: `Updated store/CMS settings (${[...Object.keys(patch), ...Object.keys(unsetFields)].join(", ")})`,
    }).catch(() => {});

    res.json(doc);
  })
);

router.get("/reviews", route(async (req, res) => {
  const status = z.enum(["pending", "published", "hidden"]).safeParse(req.query.status ?? "pending");
  if (!status.success) return res.status(400).json({ message: "Invalid review status." });
  const page = Math.max(1, Math.min(10000, Math.floor(Number(req.query.page) || 1)));
  const filter = { status: status.data };
  const [reviews, count] = await Promise.all([
    Review.find(filter).select("rating body status productId createdAt")
      .populate({ path: "productId", select: "name slug" })
      .sort({ createdAt: -1, _id: -1 }).skip((page - 1) * 25).limit(25).lean(),
    Review.countDocuments(filter),
  ]);
  res.setHeader("Cache-Control", "no-store");
  res.json({ reviews, count });
}));

router.patch("/reviews/:id", route(async (req, res) => {
  const status = z.enum(["published", "hidden"]).safeParse(req.body?.status);
  if (!status.success || !/^[a-f\d]{24}:[a-f\d]{24}$/.test(req.params.id)) {
    return res.status(400).json({ message: "Invalid review or status." });
  }
  const result = await Review.updateOne({ _id: req.params.id }, { $set: { status: status.data } }, { runValidators: true });
  if (!result.matchedCount) return res.status(404).json({ message: "Review not found." });
  await AuditLog.create({
    entityType: "review", entityId: req.params.id, action: "update", actorEmail: req.admin.email,
    summary: `Review marked ${status.data}`,
  }).catch(() => {});
  res.json({ ok: true });
}));

// ---------- Audit Logs & Admin Password ----------
router.get(
  "/audit-logs",
  route(async (req, res) => {
    const page = Math.max(1, Math.min(500, Math.floor(Number(req.query.page) || 1)));
    const limit = Math.max(10, Math.min(100, Math.floor(Number(req.query.limit) || 50)));
    const entityType = String(req.query.entityType || "").trim();
    const filter = entityType && /^[a-z0-9_-]{1,40}$/i.test(entityType) ? { entityType } : {};

    const [list, total] = await Promise.all([
      AuditLog.find(filter)
        .sort({ createdAt: -1 })
        .skip((page - 1) * limit)
        .limit(limit)
        .lean(),
      AuditLog.countDocuments(filter),
    ]);
    res.setHeader("Cache-Control", "no-store");
    res.json({
      logs: list.map((l) => ({ ...l, id: l._id.toString() })),
      total,
      page,
      limit,
    });
  })
);

router.post(
  "/change-password",
  route(async (req, res) => {
    if (!allowResetAttempt(`pw-change:${req.admin?.sub || req.ip}`, 5, 15 * 60 * 1000)) {
      return res.status(429).json({
        message: "Too many password change attempts. Please wait 15 minutes.",
      });
    }
    const parsed = z
      .object({
        currentPassword: z.string().min(6).max(128),
        newPassword: z
          .string()
          .min(8, "New password must be at least 8 characters.")
          .refine((pw) => pw.trim().length >= 8, "Password cannot be whitespace.")
          .refine((pw) => Buffer.byteLength(pw, "utf8") <= 72, "Password must be at most 72 bytes."),
      })
      .safeParse(req.body);
    if (!parsed.success) {
      return res.status(400).json({
        message: parsed.error.issues[0]?.message || "New password must be at least 8 characters.",
      });
    }
    if (parsed.data.currentPassword === parsed.data.newPassword) {
      return res.status(400).json({ message: "New password must be different from current password." });
    }
    const admin = await Admin.findById(req.admin?.sub);
    if (!admin) return res.status(404).json({ message: "Admin not found" });
    const ok = await bcrypt.compare(parsed.data.currentPassword, admin.passwordHash);
    if (!ok) return res.status(401).json({ message: "Current password is incorrect." });

    admin.passwordHash = await bcrypt.hash(parsed.data.newPassword, 12);
    admin.sessionVersion = (admin.sessionVersion || 0) + 1;
    await admin.save();

    await AuditLog.create({
      entityType: "admin",
      entityId: admin._id.toString(),
      action: "change_password",
      actorEmail: admin.email,
      summary: "Admin changed password and revoked previous sessions",
    }).catch(() => {});

    res.setHeader("Cache-Control", "no-store");
    res.json({ ok: true, sessionRevoked: true });
  })
);

// ---------- Secure Database Reset, Backup & Audit History ----------
router.get(
  "/system/database/reset-info",
  route(async (_req, res) => {
    const info = await getResetOverview();
    res.setHeader("Cache-Control", "no-store");
    res.json(info);
  })
);

router.post(
  "/system/database/backup",
  route(async (req, res) => {
    if (isProductionEnvironment()) {
      return res.status(403).json({
        message: "Database reset backup endpoint is disabled in production. Use MongoDB Atlas snapshots.",
      });
    }
    const backup = await createDatabaseBackup({ admin: req.admin });
    res.setHeader("Cache-Control", "no-store");
    res.status(201).json(backup);
  })
);

router.post(
  "/system/database/reset",
  route(async (req, res) => {
    if (isProductionEnvironment()) {
      return res.status(403).json({
        message: "Database reset is permanently disabled in production environments.",
      });
    }
    // CSRF custom-header defense in addition to Bearer token + BFF session check
    if (String(req.headers["x-requested-with"] || "") !== "DEKOY-Admin") {
      return res.status(403).json({ message: "Missing required security confirmation header." });
    }
    if (!allowResetAttempt(`db-reset:${req.admin?.sub || req.ip}`, 5, 15 * 60 * 1000)) {
      return res.status(429).json({
        message: "Too many database reset attempts. Please wait 15 minutes before trying again.",
      });
    }

    const parsed = z
      .object({
        confirmationPhrase: z.string(),
        password: z.string().min(1),
        acknowledged: z.boolean(),
        deleteUnusedMedia: z.boolean().optional().default(false),
        backupId: z.string().trim().max(100).optional().default(""),
        idempotencyKey: z.string().trim().min(8).max(128).optional().default(""),
      })
      .safeParse(req.body);

    if (!parsed.success) {
      return res.status(400).json({ message: "All confirmation fields are required." });
    }

    try {
      const result = await executeDatabaseReset({
        admin: req.admin,
        confirmationPhrase: parsed.data.confirmationPhrase,
        password: parsed.data.password,
        acknowledged: parsed.data.acknowledged,
        deleteUnusedMedia: parsed.data.deleteUnusedMedia,
        backupId: parsed.data.backupId,
        idempotencyKey: parsed.data.idempotencyKey,
        cloudinaryClient: cloudinary,
      });
      res.setHeader("Cache-Control", "no-store");
      res.json(result);
    } catch (err) {
      res.status(err.status || 500).json({ message: err.message || "Database reset failed." });
    }
  })
);

module.exports = { router, evaluateCouponRule };
