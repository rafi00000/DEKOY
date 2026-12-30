const express = require("express");
const mongoose = require("mongoose");
const { z } = require("zod");
const {
  AuditLog,
  Category,
  Collection,
  Order,
  Product,
} = require("./models");

const router = express.Router();
const route = (fn) => (req, res, next) => Promise.resolve(fn(req, res, next)).catch(next);

async function writeAudit(req, entityType, entityId, action, summary, before = null, after = null) {
  await AuditLog.create({
    entityType,
    entityId: String(entityId),
    action,
    actorId: req.admin?.sub || "",
    actorEmail: req.admin?.email || "admin",
    summary,
    before,
    after,
  }).catch(() => {});
}

// ---------- Products Admin (Phase 2) ----------
const variantSchema = z.object({
  sku: z.string().trim().min(2).max(60),
  size: z.string().trim().min(1).max(20),
  color: z.string().trim().min(1).max(40),
  colorHex: z.string().trim().regex(/^#[0-9A-Fa-f]{6}$/),
  stock: z.number().int().min(0),
  reservedStock: z.number().int().min(0).optional().default(0),
  costPriceMinor: z.number().int().min(0).nullable().optional(),
  priceOverrideMinor: z.number().int().min(0).nullable().optional(),
  image: z.string().trim().nullable().optional(),
});

const productSchema = z.object({
  name: z.string().trim().min(2).max(160),
  slug: z.string().trim().min(2).max(160).regex(/^[a-z0-9-]+$/, "Slug must be lowercase kebab-case"),
  shortDescription: z.string().trim().max(300).optional().default(""),
  description: z.string().trim().min(2).max(4000),
  fabricAndCare: z
    .object({
      composition: z.string().trim().max(240).optional(),
      fit: z.string().trim().max(240).optional(),
      care: z.array(z.string().trim()).optional(),
      modelInfo: z.string().trim().max(240).optional(),
    })
    .optional(),
  costPriceMinor: z.number().int().min(0).default(0),
  priceMinor: z.number().int().min(0),
  compareAtPriceMinor: z.number().int().min(0).nullable().optional(),
  status: z.enum(["draft", "active", "archived"]).default("active"),
  badge: z.string().trim().max(40).nullable().optional(),
  images: z
    .array(
      z.object({
        publicId: z.string().trim().min(1),
        alt: z.string().trim().default(""),
        color: z.string().trim().optional(),
        sortOrder: z.number().int().default(0),
      })
    )
    .default([]),
  categorySlug: z.string().trim().min(1),
  categoryName: z.string().trim().min(1),
  collectionSlugs: z.array(z.string().trim()).default([]),
  tags: z.array(z.string().trim()).default([]),
  relatedProductIds: z.array(z.string().trim()).default([]),
  variants: z.array(variantSchema).min(1, "At least one variant is required"),
  sizeGuideKey: z.string().trim().default("tops"),
  lowStockThreshold: z.number().int().min(0).default(5),
  seo: z
    .object({
      title: z.string().trim().max(160).optional().default(""),
      description: z.string().trim().max(320).optional().default(""),
    })
    .optional()
    .default({ title: "", description: "" }),
  isNewArrival: z.boolean().default(false),
  isBestSeller: z.boolean().default(false),
  isFeatured: z.boolean().default(false),
});

router.get(
  "/products",
  route(async (req, res) => {
    const includeDeleted = req.query.includeDeleted === "1";
    const filter = includeDeleted ? {} : { deletedAt: null };
    const list = await Product.find(filter).sort({ sortOrder: 1, createdAt: -1 }).lean();
    res.setHeader("Cache-Control", "no-store");
    res.json(list.map((p) => ({ ...p, id: p._id.toString() })));
  })
);

router.post(
  "/products",
  route(async (req, res) => {
    const parsed = productSchema.safeParse(req.body);
    if (!parsed.success) {
      return res.status(400).json({ message: "Validation failed", errors: parsed.error.flatten().fieldErrors });
    }
    try {
      const created = await Product.create(parsed.data);
      await writeAudit(req, "product", created._id, "create", `Created product ${created.name}`);
      res.status(201).json({ ...created.toObject(), id: created._id.toString() });
    } catch (err) {
      if (err.code === 11000) {
        return res.status(409).json({ message: "Duplicate product slug or SKU" });
      }
      throw err;
    }
  })
);

router.patch(
  "/products/bulk-status",
  route(async (req, res) => {
    const parsed = z
      .object({
        ids: z.array(z.string().min(1)).min(1),
        status: z.enum(["draft", "active", "archived"]),
      })
      .safeParse(req.body);
    if (!parsed.success) return res.status(400).json({ message: "Invalid bulk status request" });

    const validIds = parsed.data.ids.filter((id) => mongoose.Types.ObjectId.isValid(id));
    await Product.updateMany(
      { _id: { $in: validIds } },
      { $set: { status: parsed.data.status } }
    );
    await writeAudit(
      req,
      "product",
      "bulk",
      "bulk_status",
      `Set ${validIds.length} product(s) to ${parsed.data.status}`
    );
    res.json({ ok: true, count: validIds.length });
  })
);

router.post(
  "/products/:id/duplicate",
  route(async (req, res) => {
    if (!mongoose.Types.ObjectId.isValid(req.params.id)) {
      return res.status(400).json({ message: "Invalid product id" });
    }
    const orig = await Product.findById(req.params.id).lean();
    if (!orig) return res.status(404).json({ message: "Product not found" });

    const suffix = Date.now().toString().slice(-4);
    const { _id, createdAt, updatedAt, ...rest } = orig;
    void _id;
    void createdAt;
    void updatedAt;

    const cloned = await Product.create({
      ...rest,
      name: `${orig.name} (Copy)`,
      slug: `${orig.slug}-copy-${suffix}`,
      status: "draft",
      deletedAt: null,
      variants: (orig.variants || []).map((v) => ({
        ...v,
        sku: `${v.sku}-C${suffix}`,
      })),
    });

    await writeAudit(req, "product", cloned._id, "duplicate", `Duplicated ${orig.name}`);
    res.status(201).json({ ...cloned.toObject(), id: cloned._id.toString() });
  })
);

router.patch(
  "/products/:id",
  route(async (req, res) => {
    if (!mongoose.Types.ObjectId.isValid(req.params.id)) {
      return res.status(400).json({ message: "Invalid product id" });
    }
    const parsed = productSchema.partial().safeParse(req.body);
    if (!parsed.success) {
      return res.status(400).json({ message: "Validation failed", errors: parsed.error.flatten().fieldErrors });
    }
    try {
      const before = await Product.findById(req.params.id).lean();
      if (!before) return res.status(404).json({ message: "Product not found" });

      const updated = await Product.findByIdAndUpdate(
        req.params.id,
        { $set: parsed.data },
        { new: true, runValidators: true }
      ).lean();

      await writeAudit(
        req,
        "product",
        updated._id,
        "update",
        `Updated product ${updated.name}`,
        { priceMinor: before.priceMinor, costPriceMinor: before.costPriceMinor, status: before.status },
        { priceMinor: updated.priceMinor, costPriceMinor: updated.costPriceMinor, status: updated.status }
      );
      res.json({ ...updated, id: updated._id.toString() });
    } catch (err) {
      if (err.code === 11000) {
        return res.status(409).json({ message: "Duplicate product slug or SKU" });
      }
      throw err;
    }
  })
);

router.delete(
  "/products/:id",
  route(async (req, res) => {
    if (!mongoose.Types.ObjectId.isValid(req.params.id)) {
      return res.status(400).json({ message: "Invalid product id" });
    }
    const prod = await Product.findById(req.params.id);
    if (!prod) return res.status(404).json({ message: "Product not found" });

    // Soft-delete/archive if referenced by any historical order
    const referencedOrder = await Order.exists({ "items.productId": prod._id.toString() });
    if (referencedOrder) {
      prod.status = "archived";
      prod.deletedAt = new Date();
      await prod.save();
      await writeAudit(req, "product", prod._id, "soft_delete", `Archived/soft-deleted ordered product ${prod.name}`);
      return res.json({ ok: true, softDeleted: true });
    }

    await Product.findByIdAndDelete(req.params.id);
    await writeAudit(req, "product", prod._id, "delete", `Deleted product ${prod.name}`);
    res.json({ ok: true, softDeleted: false });
  })
);

// ---------- Categories & Subcategories Admin ----------
const categorySchema = z.object({
  name: z.string().trim().min(2).max(80),
  slug: z.string().trim().min(2).max(80).regex(/^[a-z0-9-]+$/),
  parentId: z.string().trim().nullable().optional(),
  description: z.string().trim().max(300).optional().default(""),
  image: z.string().trim().optional().default(""),
  imageAlt: z.string().trim().optional().default(""),
  seo: z
    .object({
      title: z.string().trim().max(160).optional().default(""),
      description: z.string().trim().max(320).optional().default(""),
    })
    .optional(),
  sortOrder: z.number().int().min(0).default(0),
  isFeatured: z.boolean().default(false),
  isActive: z.boolean().default(true),
});

router.get(
  "/categories",
  route(async (_req, res) => {
    const list = await Category.find({}).sort({ sortOrder: 1, name: 1 }).lean();
    res.setHeader("Cache-Control", "no-store");
    res.json(
      list.map((c) => ({
        ...c,
        id: c._id.toString(),
        parentId: c.parentId ? c.parentId.toString() : null,
      }))
    );
  })
);

router.post(
  "/categories",
  route(async (req, res) => {
    const parsed = categorySchema.safeParse(req.body);
    if (!parsed.success) return res.status(400).json({ message: "Invalid category data" });
    const data = {
      ...parsed.data,
      parentId:
        parsed.data.parentId && mongoose.Types.ObjectId.isValid(parsed.data.parentId)
          ? parsed.data.parentId
          : null,
    };
    const created = await Category.create(data);
    await writeAudit(req, "category", created._id, "create", `Created category ${created.name}`);
    res.status(201).json({
      ...created.toObject(),
      id: created._id.toString(),
      parentId: created.parentId ? created.parentId.toString() : null,
    });
  })
);

router.patch(
  "/categories/:id",
  route(async (req, res) => {
    if (!mongoose.Types.ObjectId.isValid(req.params.id)) return res.status(400).json({ message: "Invalid id" });
    const parsed = categorySchema.partial().safeParse(req.body);
    if (!parsed.success) return res.status(400).json({ message: "Invalid category data" });
    const update = { ...parsed.data };
    if (update.parentId !== undefined) {
      update.parentId =
        update.parentId &&
        update.parentId !== req.params.id &&
        mongoose.Types.ObjectId.isValid(update.parentId)
          ? update.parentId
          : null;
    }
    const updated = await Category.findByIdAndUpdate(req.params.id, { $set: update }, { new: true }).lean();
    if (!updated) return res.status(404).json({ message: "Category not found" });
    await writeAudit(req, "category", updated._id, "update", `Updated category ${updated.name}`);
    res.json({
      ...updated,
      id: updated._id.toString(),
      parentId: updated.parentId ? updated.parentId.toString() : null,
    });
  })
);

router.delete(
  "/categories/:id",
  route(async (req, res) => {
    if (!mongoose.Types.ObjectId.isValid(req.params.id)) return res.status(400).json({ message: "Invalid id" });
    await Category.updateMany({ parentId: req.params.id }, { $set: { parentId: null } });
    await Category.findByIdAndDelete(req.params.id);
    await writeAudit(req, "category", req.params.id, "delete", "Deleted category");
    res.json({ ok: true });
  })
);

// ---------- Collections Admin ----------
const collectionSchema = z.object({
  name: z.string().trim().min(2).max(100),
  slug: z.string().trim().min(2).max(100).regex(/^[a-z0-9-]+$/),
  eyebrow: z.string().trim().max(80).optional().default(""),
  subtitle: z.string().trim().max(200).optional().default(""),
  description: z.string().trim().max(500).optional().default(""),
  type: z.enum(["editorial", "seasonal", "curated", "sale"]).default("curated"),
  coverImage: z.string().trim().optional().default(""),
  desktopBannerImage: z.string().trim().optional().default(""),
  mobileBannerImage: z.string().trim().optional().default(""),
  seo: z
    .object({
      title: z.string().trim().max(160).optional().default(""),
      description: z.string().trim().max(320).optional().default(""),
    })
    .optional(),
  sortOrder: z.number().int().min(0).default(0),
  isFeatured: z.boolean().default(false),
  isActive: z.boolean().default(true),
});

router.get(
  "/collections",
  route(async (_req, res) => {
    const list = await Collection.find({}).sort({ sortOrder: 1, name: 1 }).lean();
    res.setHeader("Cache-Control", "no-store");
    res.json(list.map((c) => ({ ...c, id: c._id.toString() })));
  })
);

router.post(
  "/collections",
  route(async (req, res) => {
    const parsed = collectionSchema.safeParse(req.body);
    if (!parsed.success) return res.status(400).json({ message: "Invalid collection data" });
    const created = await Collection.create(parsed.data);
    await writeAudit(req, "collection", created._id, "create", `Created collection ${created.name}`);
    res.status(201).json({ ...created.toObject(), id: created._id.toString() });
  })
);

router.patch(
  "/collections/:id",
  route(async (req, res) => {
    if (!mongoose.Types.ObjectId.isValid(req.params.id)) return res.status(400).json({ message: "Invalid id" });
    const parsed = collectionSchema.partial().safeParse(req.body);
    if (!parsed.success) return res.status(400).json({ message: "Invalid collection data" });
    const updated = await Collection.findByIdAndUpdate(req.params.id, { $set: parsed.data }, { new: true }).lean();
    if (!updated) return res.status(404).json({ message: "Collection not found" });
    await writeAudit(req, "collection", updated._id, "update", `Updated collection ${updated.name}`);
    res.json({ ...updated, id: updated._id.toString() });
  })
);

router.delete(
  "/collections/:id",
  route(async (req, res) => {
    if (!mongoose.Types.ObjectId.isValid(req.params.id)) return res.status(400).json({ message: "Invalid id" });
    await Collection.findByIdAndDelete(req.params.id);
    await writeAudit(req, "collection", req.params.id, "delete", "Deleted collection");
    res.json({ ok: true });
  })
);

module.exports = router;
