import mongoose, { Schema } from "mongoose";

const VariantSchema = new Schema(
  {
    sku: { type: String, required: true, trim: true },
    size: { type: String, required: true, trim: true },
    color: { type: String, required: true, trim: true },
    colorHex: { type: String, required: true, trim: true },
    stock: { type: Number, required: true, min: 0, default: 0 },
    priceOverrideMinor: { type: Number, default: null, min: 0 },
    image: { type: String, default: null },
  },
  { _id: false }
);

const ProductImageSchema = new Schema(
  {
    publicId: { type: String, required: true, trim: true },
    alt: { type: String, required: true, trim: true },
    color: { type: String, default: undefined },
    sortOrder: { type: Number, default: 0 },
  },
  { _id: false }
);

const ProductSchema = new Schema(
  {
    name: { type: String, required: true, trim: true },
    slug: { type: String, required: true, unique: true, lowercase: true, trim: true },
    shortDescription: { type: String, default: "" },
    description: { type: String, required: true },
    fabricAndCare: {
      composition: String,
      fit: String,
      care: [String],
      modelInfo: String,
    },
    priceMinor: { type: Number, required: true, min: 0 },
    compareAtPriceMinor: { type: Number, default: null, min: 0 },
    status: {
      type: String,
      enum: ["draft", "active", "archived"],
      default: "active",
    },
    badge: { type: String, default: null },
    images: { type: [ProductImageSchema], default: [] },
    categorySlug: { type: String, required: true, lowercase: true, trim: true },
    categoryName: { type: String, required: true, trim: true },
    collectionSlugs: { type: [String], default: [] },
    variants: { type: [VariantSchema], default: [] },
    sizeGuideKey: { type: String, default: "tops" },
    isNewArrival: { type: Boolean, default: false },
    isBestSeller: { type: Boolean, default: false },
    isFeatured: { type: Boolean, default: false },
    sortOrder: { type: Number, default: 0 },
  },
  { timestamps: true }
);

ProductSchema.index({ "variants.sku": 1 }, { unique: true, sparse: true });
ProductSchema.index({ status: 1, categorySlug: 1, sortOrder: 1 });
ProductSchema.index({ status: 1, collectionSlugs: 1, sortOrder: 1 });
ProductSchema.index({ status: 1, priceMinor: 1 });
ProductSchema.index({ name: "text", description: "text", "variants.color": "text" });

// Enforce intra-product unique SKUs and (size, color) pairs
ProductSchema.pre("validate", function () {
  const seenSkus = new Set<string>();
  const seenPairs = new Set<string>();
  for (const variant of this.variants ?? []) {
    const skuKey = variant.sku.trim().toUpperCase();
    if (seenSkus.has(skuKey)) {
      throw new Error(`Duplicate SKU "${variant.sku}" within product "${this.name}".`);
    }
    seenSkus.add(skuKey);

    const pairKey = `${variant.size.trim().toLowerCase()}::${variant.color.trim().toLowerCase()}`;
    if (seenPairs.has(pairKey)) {
      throw new Error(
        `Duplicate variant (${variant.size}, ${variant.color}) within product "${this.name}".`
      );
    }
    seenPairs.add(pairKey);
  }
});

export const ProductModel =
  mongoose.models.Product || mongoose.model("Product", ProductSchema);
