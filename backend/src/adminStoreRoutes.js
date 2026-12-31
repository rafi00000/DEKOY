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

function hasCircularParent(allCategories, categoryId, candidateParentId) {
  if (!candidateParentId) return false;
  const target = String(categoryId);
  const byId = new Map(allCategories.map((c) => [c._id.toString(), c]));
  let curr = String(candidateParentId);
  const visited = new Set();
  while (curr) {
    if (curr === target) return true;
    if (visited.has(curr)) return true;
    visited.add(curr);
    const node = byId.get(curr);
    curr = node?.parentId ? node.parentId.toString() : "";
  }
  return false;
}

function isAutomaticCollectionRecord(col) {
  const s = String(col.slug || "").toLowerCase();
  return col.type === "sale" || s === "new-arrivals" || s === "best-sellers" || s === "sale";
}

function countCollectionProducts(col, activeProducts) {
  const slug = String(col.slug || "").toLowerCase();
  if (slug === "new-arrivals") {
    return activeProducts.filter((p) => Boolean(p.isNewArrival)).length;
  }
  if (slug === "best-sellers") {
    return activeProducts.filter((p) => Boolean(p.isBestSeller)).length;
  }
  if (col.type === "sale" || slug === "sale") {
    return activeProducts.filter(
      (p) => p.compareAtPriceMinor && p.compareAtPriceMinor > p.priceMinor
    ).length;
  }
  return activeProducts.filter((p) => (p.collectionSlugs || []).includes(col.slug)).length;
}

router.get(
  "/categories",
  route(async (_req, res) => {
    const [list, products] = await Promise.all([
      Category.find({}).sort({ sortOrder: 1, name: 1 }).lean(),
      Product.find({ deletedAt: null }).select("categorySlug").lean(),
    ]);

    const productCountBySlug = new Map();
    for (const p of products) {
      if (p.categorySlug) {
        productCountBySlug.set(p.categorySlug, (productCountBySlug.get(p.categorySlug) || 0) + 1);
      }
    }

    const childCountByParent = new Map();
    for (const c of list) {
      if (c.parentId) {
        const pid = c.parentId.toString();
        childCountByParent.set(pid, (childCountByParent.get(pid) || 0) + 1);
      }
    }

    res.setHeader("Cache-Control", "no-store");
    res.json(
      list.map((c) => {
        const id = c._id.toString();
        return {
          ...c,
          id,
          parentId: c.parentId ? c.parentId.toString() : null,
          productCount: productCountBySlug.get(c.slug) || 0,
          subcategoryCount: childCountByParent.get(id) || 0,
        };
      })
    );
  })
);

router.patch(
  "/categories/reorder",
  route(async (req, res) => {
    const parsed = z
      .object({ orderedIds: z.array(z.string().min(1)).min(1) })
      .safeParse(req.body);
    if (!parsed.success) return res.status(400).json({ message: "Invalid reorder payload" });

    const ops = parsed.data.orderedIds
      .filter((id) => mongoose.Types.ObjectId.isValid(id))
      .map((id, idx) => ({
        updateOne: {
          filter: { _id: id },
          update: { $set: { sortOrder: idx } },
        },
      }));

    if (ops.length > 0) {
      await Category.bulkWrite(ops);
      await writeAudit(req, "category", "bulk", "reorder", `Reordered ${ops.length} categories`);
    }
    res.json({ ok: true, count: ops.length });
  })
);

router.post(
  "/categories",
  route(async (req, res) => {
    const parsed = categorySchema.safeParse(req.body);
    if (!parsed.success) {
      return res.status(400).json({
        message: "Please check the category name and slug.",
        errors: parsed.error.flatten().fieldErrors,
      });
    }

    const parentId =
      parsed.data.parentId && mongoose.Types.ObjectId.isValid(parsed.data.parentId)
        ? parsed.data.parentId
        : null;
    if (parentId) {
      const parentExists = await Category.exists({ _id: parentId });
      if (!parentExists) {
        return res.status(400).json({ message: "Selected parent category does not exist." });
      }
    }

    const seo = {
      title: parsed.data.seo?.title?.trim() || `${parsed.data.name} — DEKOY`,
      description:
        parsed.data.seo?.description?.trim() ||
        parsed.data.description?.trim() ||
        `Explore ${parsed.data.name} from DEKOY.`,
    };

    try {
      const created = await Category.create({
        ...parsed.data,
        parentId,
        seo,
      });
      await writeAudit(req, "category", created._id, "create", `Created category ${created.name}`);
      res.status(201).json({
        ...created.toObject(),
        id: created._id.toString(),
        parentId: created.parentId ? created.parentId.toString() : null,
        productCount: 0,
        subcategoryCount: 0,
      });
    } catch (err) {
      if (err.code === 11000) {
        return res.status(409).json({ message: "A category with this URL slug already exists." });
      }
      throw err;
    }
  })
);

router.patch(
  "/categories/:id",
  route(async (req, res) => {
    if (!mongoose.Types.ObjectId.isValid(req.params.id)) {
      return res.status(400).json({ message: "Invalid category id" });
    }
    const parsed = categorySchema.partial().safeParse(req.body);
    if (!parsed.success) {
      return res.status(400).json({
        message: "Invalid category data",
        errors: parsed.error.flatten().fieldErrors,
      });
    }

    const existing = await Category.findById(req.params.id).lean();
    if (!existing) return res.status(404).json({ message: "Category not found" });

    const update = { ...parsed.data };
    if (update.parentId !== undefined) {
      if (!update.parentId) {
        update.parentId = null;
      } else if (
        update.parentId === req.params.id ||
        !mongoose.Types.ObjectId.isValid(update.parentId)
      ) {
        return res.status(400).json({ message: "A category cannot be its own parent." });
      } else {
        const allCats = await Category.find({}).select("_id parentId").lean();
        if (hasCircularParent(allCats, req.params.id, update.parentId)) {
          return res.status(400).json({
            message: "Circular category hierarchy is not allowed. Choose a different parent.",
          });
        }
      }
    }

    try {
      const updated = await Category.findByIdAndUpdate(
        req.params.id,
        { $set: update },
        { new: true, runValidators: true }
      ).lean();

      // Safely sync assigned products if category slug or name changed intentionally
      if (
        (update.slug && update.slug !== existing.slug) ||
        (update.name && update.name !== existing.name)
      ) {
        await Product.updateMany(
          { categorySlug: existing.slug },
          {
            $set: {
              categorySlug: updated.slug,
              categoryName: updated.name,
            },
          }
        ).catch(() => {});
      }

      await writeAudit(req, "category", updated._id, "update", `Updated category ${updated.name}`);
      res.json({
        ...updated,
        id: updated._id.toString(),
        parentId: updated.parentId ? updated.parentId.toString() : null,
      });
    } catch (err) {
      if (err.code === 11000) {
        return res.status(409).json({ message: "Another category already uses this URL slug." });
      }
      throw err;
    }
  })
);

router.delete(
  "/categories/:id",
  route(async (req, res) => {
    if (!mongoose.Types.ObjectId.isValid(req.params.id)) {
      return res.status(400).json({ message: "Invalid category id" });
    }
    const category = await Category.findById(req.params.id).lean();
    if (!category) return res.status(404).json({ message: "Category not found" });

    const [productCount, subcategoryCount] = await Promise.all([
      Product.countDocuments({ categorySlug: category.slug, deletedAt: null }),
      Category.countDocuments({ parentId: category._id }),
    ]);

    const reassignToId = String(
      req.body?.reassignToCategoryId || req.query.reassignToCategoryId || ""
    ).trim();

    if (productCount > 0) {
      if (!reassignToId || !mongoose.Types.ObjectId.isValid(reassignToId)) {
        return res.status(409).json({
          message: `This category has ${productCount} assigned product(s). Reassign them to another category or hide this category instead.`,
          requiresReassignment: true,
          productCount,
          subcategoryCount,
        });
      }
      if (reassignToId === req.params.id) {
        return res.status(400).json({ message: "Cannot reassign products to the category being deleted." });
      }
      const target = await Category.findById(reassignToId).lean();
      if (!target) {
        return res.status(400).json({ message: "Reassignment target category not found." });
      }
      await Product.updateMany(
        { categorySlug: category.slug },
        { $set: { categorySlug: target.slug, categoryName: target.name } }
      );
    }

    // Re-parent any subcategories cleanly to the deleted category's parent (or top-level) — never leave orphans
    if (subcategoryCount > 0) {
      await Category.updateMany(
        { parentId: category._id },
        { $set: { parentId: category.parentId || null } }
      );
    }

    await Category.findByIdAndDelete(req.params.id);
    await writeAudit(
      req,
      "category",
      req.params.id,
      "delete",
      `Deleted category ${category.name} (reassigned ${productCount} products, re-parented ${subcategoryCount} subcategories)`
    );
    res.json({ ok: true, reassignedProducts: productCount, reparentedSubcategories: subcategoryCount });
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
    const [list, products] = await Promise.all([
      Collection.find({}).sort({ sortOrder: 1, name: 1 }).lean(),
      Product.find({ deletedAt: null })
        .select("collectionSlugs isNewArrival isBestSeller priceMinor compareAtPriceMinor")
        .lean(),
    ]);
    res.setHeader("Cache-Control", "no-store");
    res.json(
      list.map((c) => ({
        ...c,
        id: c._id.toString(),
        productCount: countCollectionProducts(c, products),
        isAutomatic: isAutomaticCollectionRecord(c),
      }))
    );
  })
);

router.patch(
  "/collections/reorder",
  route(async (req, res) => {
    const parsed = z
      .object({ orderedIds: z.array(z.string().min(1)).min(1) })
      .safeParse(req.body);
    if (!parsed.success) return res.status(400).json({ message: "Invalid reorder payload" });

    const ops = parsed.data.orderedIds
      .filter((id) => mongoose.Types.ObjectId.isValid(id))
      .map((id, idx) => ({
        updateOne: {
          filter: { _id: id },
          update: { $set: { sortOrder: idx } },
        },
      }));

    if (ops.length > 0) {
      await Collection.bulkWrite(ops);
      await writeAudit(req, "collection", "bulk", "reorder", `Reordered ${ops.length} collections`);
    }
    res.json({ ok: true, count: ops.length });
  })
);

router.post(
  "/collections",
  route(async (req, res) => {
    const parsed = collectionSchema.safeParse(req.body);
    if (!parsed.success) {
      return res.status(400).json({
        message: "Please check the collection name and slug.",
        errors: parsed.error.flatten().fieldErrors,
      });
    }
    const seo = {
      title: parsed.data.seo?.title?.trim() || `${parsed.data.name} — DEKOY`,
      description:
        parsed.data.seo?.description?.trim() ||
        parsed.data.description?.trim() ||
        `Discover the ${parsed.data.name} collection from DEKOY.`,
    };
    try {
      const created = await Collection.create({ ...parsed.data, seo });
      await writeAudit(req, "collection", created._id, "create", `Created collection ${created.name}`);
      res.status(201).json({
        ...created.toObject(),
        id: created._id.toString(),
        productCount: 0,
        isAutomatic: isAutomaticCollectionRecord(created),
      });
    } catch (err) {
      if (err.code === 11000) {
        return res.status(409).json({ message: "A collection with this URL slug already exists." });
      }
      throw err;
    }
  })
);

router.patch(
  "/collections/:id",
  route(async (req, res) => {
    if (!mongoose.Types.ObjectId.isValid(req.params.id)) {
      return res.status(400).json({ message: "Invalid collection id" });
    }
    const parsed = collectionSchema.partial().safeParse(req.body);
    if (!parsed.success) {
      return res.status(400).json({
        message: "Invalid collection data",
        errors: parsed.error.flatten().fieldErrors,
      });
    }
    const existing = await Collection.findById(req.params.id).lean();
    if (!existing) return res.status(404).json({ message: "Collection not found" });

    try {
      const updated = await Collection.findByIdAndUpdate(
        req.params.id,
        { $set: parsed.data },
        { new: true, runValidators: true }
      ).lean();

      // Sync product collectionSlugs safely if collection slug changed intentionally
      if (parsed.data.slug && parsed.data.slug !== existing.slug) {
        await Product.updateMany(
          { collectionSlugs: existing.slug },
          { $addToSet: { collectionSlugs: updated.slug } }
        ).catch(() => {});
        await Product.updateMany(
          { collectionSlugs: existing.slug },
          { $pull: { collectionSlugs: existing.slug } }
        ).catch(() => {});
      }

      await writeAudit(req, "collection", updated._id, "update", `Updated collection ${updated.name}`);
      res.json({
        ...updated,
        id: updated._id.toString(),
        isAutomatic: isAutomaticCollectionRecord(updated),
      });
    } catch (err) {
      if (err.code === 11000) {
        return res.status(409).json({ message: "Another collection already uses this URL slug." });
      }
      throw err;
    }
  })
);

router.get(
  "/collections/:id/products",
  route(async (req, res) => {
    if (!mongoose.Types.ObjectId.isValid(req.params.id)) {
      return res.status(400).json({ message: "Invalid collection id" });
    }
    const col = await Collection.findById(req.params.id).lean();
    if (!col) return res.status(404).json({ message: "Collection not found" });

    const products = await Product.find({ deletedAt: null })
      .sort({ sortOrder: 1, createdAt: -1 })
      .select("name slug categoryName priceMinor status images collectionSlugs isNewArrival isBestSeller compareAtPriceMinor")
      .lean();

    const isAutomatic = isAutomaticCollectionRecord(col);
    const assignedIds = products
      .filter((p) => {
        const s = String(col.slug || "").toLowerCase();
        if (s === "new-arrivals") return Boolean(p.isNewArrival);
        if (s === "best-sellers") return Boolean(p.isBestSeller);
        if (col.type === "sale" || s === "sale") {
          return Boolean(p.compareAtPriceMinor && p.compareAtPriceMinor > p.priceMinor);
        }
        return (p.collectionSlugs || []).includes(col.slug);
      })
      .map((p) => p._id.toString());

    res.setHeader("Cache-Control", "no-store");
    res.json({
      collectionId: col._id.toString(),
      collectionName: col.name,
      collectionSlug: col.slug,
      isAutomatic,
      assignedIds,
      products: products.map((p) => ({
        id: p._id.toString(),
        name: p.name,
        slug: p.slug,
        categoryName: p.categoryName,
        priceMinor: p.priceMinor,
        status: p.status,
        image: p.images?.[0]?.publicId || "",
      })),
    });
  })
);

router.put(
  "/collections/:id/products",
  route(async (req, res) => {
    if (!mongoose.Types.ObjectId.isValid(req.params.id)) {
      return res.status(400).json({ message: "Invalid collection id" });
    }
    const parsed = z
      .object({ productIds: z.array(z.string().min(1)).default([]) })
      .safeParse(req.body);
    if (!parsed.success) return res.status(400).json({ message: "Invalid product assignment list" });

    const col = await Collection.findById(req.params.id).lean();
    if (!col) return res.status(404).json({ message: "Collection not found" });

    if (isAutomaticCollectionRecord(col)) {
      return res.status(400).json({
        message: "This collection is managed automatically by product rules and cannot be manually overwritten.",
      });
    }

    const validIds = parsed.data.productIds.filter((id) => mongoose.Types.ObjectId.isValid(id));
    await Promise.all([
      Product.updateMany(
        { _id: { $in: validIds } },
        { $addToSet: { collectionSlugs: col.slug } }
      ),
      Product.updateMany(
        { _id: { $nin: validIds }, collectionSlugs: col.slug },
        { $pull: { collectionSlugs: col.slug } }
      ),
    ]);

    await writeAudit(
      req,
      "collection",
      col._id,
      "assign_products",
      `Assigned ${validIds.length} product(s) to ${col.name}`
    );
    res.json({ ok: true, count: validIds.length });
  })
);

router.delete(
  "/collections/:id",
  route(async (req, res) => {
    if (!mongoose.Types.ObjectId.isValid(req.params.id)) {
      return res.status(400).json({ message: "Invalid collection id" });
    }
    const col = await Collection.findById(req.params.id).lean();
    if (!col) return res.status(404).json({ message: "Collection not found" });

    // Remove collection tag from products without ever deleting products
    await Product.updateMany(
      { collectionSlugs: col.slug },
      { $pull: { collectionSlugs: col.slug } }
    ).catch(() => {});

    await Collection.findByIdAndDelete(req.params.id);
    await writeAudit(req, "collection", req.params.id, "delete", `Deleted collection ${col.name}`);
    res.json({ ok: true });
  })
);

module.exports = router;
