const mongoose = require("mongoose");
const { Schema } = mongoose;

const SeoSchema = new Schema(
  {
    title: { type: String, default: "", trim: true, maxlength: 160 },
    description: { type: String, default: "", trim: true, maxlength: 320 },
  },
  { _id: false }
);

const FocalPointSchema = new Schema(
  {
    x: { type: Number, min: 0, max: 100, default: 50 },
    y: { type: Number, min: 0, max: 100, default: 50 },
  },
  { _id: false }
);

const HeroSlideSchema = new Schema(
  {
    internalName: { type: String, required: true, trim: true, maxlength: 120 },
    desktopImage: { type: String, required: true, trim: true },
    mobileImage: { type: String, default: null, trim: true },
    imageAlt: { type: String, required: true, trim: true, maxlength: 240 },
    eyebrow: { type: String, default: "", trim: true, maxlength: 80 },
    heading: { type: String, required: true, trim: true, maxlength: 180 },
    subtitle: { type: String, default: "", trim: true, maxlength: 360 },
    primaryCtaLabel: { type: String, required: true, trim: true, maxlength: 60 },
    primaryCtaUrl: { type: String, required: true, trim: true, maxlength: 300 },
    secondaryCtaLabel: { type: String, default: "", trim: true, maxlength: 60 },
    secondaryCtaUrl: { type: String, default: "", trim: true, maxlength: 300 },
    textAlignment: { type: String, enum: ["left", "center", "right"], default: "left" },
    textColor: { type: String, default: "#F8F7F2", trim: true },
    overlayColor: { type: String, default: "#003D2E", trim: true },
    overlayOpacity: { type: Number, min: 0, max: 85, default: 45 },
    desktopFocalPoint: { type: FocalPointSchema, default: () => ({ x: 50, y: 50 }) },
    mobileFocalPoint: { type: FocalPointSchema, default: () => ({ x: 50, y: 35 }) },
    sortOrder: { type: Number, required: true, default: 0, min: 0 },
    isActive: { type: Boolean, default: true },
    publicationStatus: { type: String, enum: ["draft", "published"], default: "draft" },
    startsAt: { type: Date, default: null },
    endsAt: { type: Date, default: null },
    createdBy: { type: Schema.Types.ObjectId, ref: "Admin", default: null },
    updatedBy: { type: Schema.Types.ObjectId, ref: "Admin", default: null },
  },
  { timestamps: true }
);
HeroSlideSchema.index({ publicationStatus: 1, isActive: 1, sortOrder: 1 });
HeroSlideSchema.index({ startsAt: 1, endsAt: 1 });

const HeroSettingsSchema = new Schema(
  {
    key: { type: String, required: true, unique: true, default: "default" },
    isEnabled: { type: Boolean, default: true },
    autoplayEnabled: { type: Boolean, default: true },
    autoplayIntervalMs: { type: Number, min: 4000, max: 12000, default: 6500 },
    fallbackHeading: { type: String, default: "Tailored for\nQuiet Presence." },
    fallbackSubtitle: {
      type: String,
      default:
        "Contemporary hoodies, shirts, and polos crafted in breathable fabrics for everyday ease.",
    },
    fallbackCtaLabel: { type: String, default: "Shop Collection" },
    fallbackCtaUrl: { type: String, default: "/shop" },
    updatedBy: { type: Schema.Types.ObjectId, ref: "Admin", default: null },
  },
  { timestamps: true }
);

const VariantSchema = new Schema(
  {
    sku: { type: String, required: true, trim: true },
    size: { type: String, required: true, trim: true },
    color: { type: String, required: true, trim: true },
    colorHex: { type: String, required: true, trim: true },
    stock: { type: Number, required: true, min: 0, default: 0 },
    reservedStock: { type: Number, min: 0, default: 0 },
    costPriceMinor: { type: Number, default: null, min: 0 },
    priceOverrideMinor: { type: Number, default: null, min: 0 },
    image: { type: String, default: null },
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
    costPriceMinor: { type: Number, default: 0, min: 0 },
    priceMinor: { type: Number, required: true, min: 0 },
    compareAtPriceMinor: { type: Number, default: null, min: 0 },
    status: { type: String, enum: ["draft", "active", "archived"], default: "active" },
    badge: { type: String, default: null },
    images: {
      type: [{ publicId: String, alt: String, color: String, sortOrder: Number }],
      default: [],
    },
    categorySlug: { type: String, required: true, lowercase: true, trim: true },
    categoryName: { type: String, required: true, trim: true },
    collectionSlugs: { type: [String], default: [] },
    variants: { type: [VariantSchema], default: [] },
    sizeGuideKey: { type: String, default: "tops" },
    lowStockThreshold: { type: Number, default: 5, min: 0 },
    seo: { type: SeoSchema, default: () => ({}) },
    isNewArrival: { type: Boolean, default: false },
    isBestSeller: { type: Boolean, default: false },
    isFeatured: { type: Boolean, default: false },
    sortOrder: { type: Number, default: 0 },
    deletedAt: { type: Date, default: null },
  },
  { timestamps: true }
);
ProductSchema.index({ "variants.sku": 1 }, { unique: true, sparse: true });
ProductSchema.index({ status: 1, deletedAt: 1, sortOrder: 1 });

const CategorySchema = new Schema(
  {
    name: { type: String, required: true, trim: true },
    slug: { type: String, required: true, unique: true, lowercase: true, trim: true },
    parentId: { type: Schema.Types.ObjectId, ref: "Category", default: null },
    description: { type: String, default: "" },
    image: { type: String, default: "" },
    imageAlt: { type: String, default: "" },
    seo: { type: SeoSchema, default: () => ({}) },
    sortOrder: { type: Number, default: 0 },
    isFeatured: { type: Boolean, default: false },
    isActive: { type: Boolean, default: true },
  },
  { timestamps: true }
);

const CollectionSchema = new Schema(
  {
    name: { type: String, required: true, trim: true },
    slug: { type: String, required: true, unique: true, lowercase: true, trim: true },
    eyebrow: { type: String, default: "" },
    subtitle: { type: String, default: "" },
    description: { type: String, default: "" },
    type: { type: String, enum: ["editorial", "seasonal", "curated", "sale"], default: "curated" },
    coverImage: { type: String, default: "" },
    desktopBannerImage: { type: String, default: "" },
    mobileBannerImage: { type: String, default: "" },
    seo: { type: SeoSchema, default: () => ({}) },
    sortOrder: { type: Number, default: 0 },
    isFeatured: { type: Boolean, default: false },
    isActive: { type: Boolean, default: true },
  },
  { timestamps: true }
);

const OrderItemSnapshotSchema = new Schema(
  {
    productId: { type: String, required: true },
    productSlug: { type: String, required: true },
    productName: { type: String, required: true },
    categorySlug: { type: String, default: "" },
    collectionSlugs: { type: [String], default: [] },
    sku: { type: String, required: true },
    size: { type: String, required: true },
    color: { type: String, required: true },
    image: { type: String, default: "" },
    unitCostMinor: { type: Number, default: 0, min: 0 },
    unitPriceMinor: { type: Number, required: true, min: 0 },
    allocatedDiscountMinor: { type: Number, default: 0, min: 0 },
    taxMinor: { type: Number, default: 0, min: 0 },
    quantity: { type: Number, required: true, min: 1 },
    returnedQty: { type: Number, default: 0, min: 0 },
    restockedQty: { type: Number, default: 0, min: 0 },
    lineTotalMinor: { type: Number, required: true, min: 0 },
  },
  { _id: false }
);

const OrderStatusHistorySchema = new Schema(
  {
    status: { type: String, required: true },
    paymentStatus: { type: String, default: "" },
    note: { type: String, default: "" },
    actorEmail: { type: String, default: "system" },
    changedAt: { type: Date, default: Date.now },
  },
  { _id: false }
);

const OrderSchema = new Schema(
  {
    orderNumber: { type: String, required: true, unique: true },
    idempotencyKey: { type: String, required: true, unique: true },
    isMockOrder: { type: Boolean, default: true },
    status: {
      type: String,
      enum: ["pending", "confirmed", "processing", "shipped", "delivered", "cancelled", "returned"],
      default: "pending",
    },
    paymentMethod: { type: String, required: true, default: "cod" },
    paymentStatus: {
      type: String,
      enum: ["unpaid", "paid", "refunded", "partially_refunded", "mock_pending"],
      default: "unpaid",
    },
    currency: { type: String, required: true, default: "BDT" },
    customer: {
      fullName: { type: String, required: true, trim: true },
      phone: { type: String, required: true, trim: true },
      addressLine1: { type: String, required: true, trim: true },
      city: { type: String, required: true, trim: true },
      deliveryNote: { type: String, default: "", trim: true },
    },
    notes: { type: String, default: "", trim: true },
    items: { type: [OrderItemSnapshotSchema], required: true },
    subtotalMinor: { type: Number, required: true, min: 0 },
    discountCode: { type: String, default: null },
    discountMinor: { type: Number, default: 0, min: 0 },
    shippingMinor: { type: Number, default: 0, min: 0 },
    taxMinor: { type: Number, default: 0, min: 0 },
    refundMinor: { type: Number, default: 0, min: 0 },
    totalMinor: { type: Number, required: true, min: 0 },
    stockRestored: { type: Boolean, default: false },
    deliveredAt: { type: Date, default: null },
    statusHistory: { type: [OrderStatusHistorySchema], default: [] },
  },
  { timestamps: true }
);
OrderSchema.index({ status: 1, createdAt: -1 });
OrderSchema.index({ paymentStatus: 1, status: 1 });
OrderSchema.index({ createdAt: -1 });

const InventoryMovementSchema = new Schema(
  {
    productId: { type: Schema.Types.ObjectId, ref: "Product", required: true },
    productName: { type: String, required: true },
    sku: { type: String, required: true, trim: true },
    size: { type: String, default: "" },
    color: { type: String, default: "" },
    type: {
      type: String,
      enum: ["addition", "adjustment", "sale", "cancel_restore", "return_restock", "damaged"],
      required: true,
    },
    quantityDelta: { type: Number, required: true },
    unitCostMinor: { type: Number, default: 0, min: 0 },
    previousStock: { type: Number, required: true, min: 0 },
    newStock: { type: Number, required: true, min: 0 },
    orderId: { type: Schema.Types.ObjectId, ref: "Order", default: null },
    orderNumber: { type: String, default: "" },
    note: { type: String, default: "", trim: true },
    actorEmail: { type: String, default: "system" },
  },
  { timestamps: true }
);
InventoryMovementSchema.index({ productId: 1, sku: 1, createdAt: -1 });
InventoryMovementSchema.index({ createdAt: -1 });

const ShareholderSchema = new Schema(
  {
    name: { type: String, required: true, trim: true, maxlength: 100 },
    ownershipPercent: { type: Number, required: true, min: 0, max: 100 },
    notes: { type: String, default: "", trim: true, maxlength: 500 },
    status: { type: String, enum: ["active", "inactive"], default: "active" },
    archivedAt: { type: Date, default: null },
  },
  { timestamps: true }
);
ShareholderSchema.index({ status: 1, createdAt: 1 });

const FinancialEntrySchema = new Schema(
  {
    entryType: {
      type: String,
      enum: ["sales_income", "other_income", "operating_expense", "inventory_purchase"],
      required: true,
    },
    title: { type: String, default: "", trim: true, maxlength: 160 },
    category: { type: String, required: true, trim: true },
    amountMinor: { type: Number, required: true, min: 0 },
    transactionDate: { type: Date, required: true, default: Date.now },
    paymentMethod: { type: String, default: "cash", trim: true },
    paidByShareholderId: {
      type: Schema.Types.ObjectId,
      ref: "Shareholder",
      default: null,
    },
    paidByShareholderName: { type: String, default: "", trim: true },
    fundingSource: {
      type: String,
      enum: ["business_fund", "personal_fund"],
      default: "business_fund",
    },
    description: { type: String, default: "", trim: true, maxlength: 500 },
    attachmentUrl: { type: String, default: "", trim: true },
    referenceNumber: { type: String, default: "", trim: true },
    sourceOrderId: { type: Schema.Types.ObjectId, ref: "Order", default: undefined },
    createdBy: { type: String, default: "admin" },
    isDeleted: { type: Boolean, default: false },
    deletedAt: { type: Date, default: null },
    auditHistory: {
      type: [
        {
          action: String,
          actorEmail: String,
          note: String,
          at: { type: Date, default: Date.now },
        },
      ],
      default: [],
    },
  },
  { timestamps: true }
);
FinancialEntrySchema.index({ sourceOrderId: 1 }, { unique: true, sparse: true });
FinancialEntrySchema.index({ entryType: 1, isDeleted: 1, transactionDate: -1 });
FinancialEntrySchema.index({ paidByShareholderId: 1, isDeleted: 1, transactionDate: -1 });

const CouponSchema = new Schema(
  {
    code: { type: String, required: true, unique: true, uppercase: true, trim: true },
    type: { type: String, enum: ["fixed", "percent"], required: true },
    value: { type: Number, required: true, min: 1 },
    minOrderMinor: { type: Number, default: 0, min: 0 },
    maxDiscountMinor: { type: Number, default: null, min: 0 },
    usageLimit: { type: Number, default: null, min: 1 },
    usedCount: { type: Number, default: 0, min: 0 },
    applicableProductIds: { type: [String], default: [] },
    applicableCategorySlugs: { type: [String], default: [] },
    startsAt: { type: Date, default: null },
    endsAt: { type: Date, default: null },
    isActive: { type: Boolean, default: true },
  },
  { timestamps: true }
);

const SiteSettingsSchema = new Schema(
  {
    key: { type: String, required: true, unique: true, default: "default" },
    storeName: { type: String, default: "DEKOY" },
    currencyCode: { type: String, default: "BDT" },
    currencySymbol: { type: String, default: "৳" },
    timezone: { type: String, default: "Asia/Dhaka" },
    announcementEnabled: { type: Boolean, default: true },
    announcementText: { type: String, default: "" },
    announcementUrl: { type: String, default: "" },
    supportPhone: { type: String, default: "01799-093453" },
    supportEmail: { type: String, default: "dekoybd@gmail.com" },
    facebookUrl: { type: String, default: "https://www.facebook.com/DekoyBD" },
    instagramUrl: { type: String, default: "" },
    supportEnabled: { type: Boolean, default: true },
    lowStockThreshold: { type: Number, default: 5, min: 0 },
    freeDeliveryThresholdMinor: { type: Number, default: 0, min: 0 },
    deliveryZones: {
      type: [{ name: String, feeMinor: Number, estimatedDays: String, isActive: Boolean }],
      default: [
        { name: "Inside Dhaka", feeMinor: 8000, estimatedDays: "1-2 days", isActive: true },
        { name: "Outside Dhaka", feeMinor: 15000, estimatedDays: "3-5 days", isActive: true },
      ],
    },
    paymentMethods: {
      type: [{ code: String, label: String, description: String, isActive: Boolean }],
      default: [
        { code: "cod", label: "Cash on Delivery (COD)", description: "Pay upon delivery", isActive: true },
      ],
    },
    invoiceConfig: {
      businessName: { type: String, default: "DEKOY" },
      address: { type: String, default: "Dhaka, Bangladesh" },
      footerNote: { type: String, default: "Thank you for choosing DEKOY." },
    },
    returnPolicy: { type: String, default: "7-day easy size exchange on unworn items with original tags." },
    cancellationPolicy: { type: String, default: "Orders may be cancelled prior to dispatch." },
    homepageSections: {
      type: [{ key: String, label: String, visible: Boolean, sortOrder: Number }],
      default: [
        { key: "hero", label: "Dynamic Hero", visible: true, sortOrder: 0 },
        { key: "categories", label: "Shop by Category", visible: true, sortOrder: 1 },
        { key: "new_arrivals", label: "New Arrivals", visible: true, sortOrder: 2 },
        { key: "editorial", label: "Featured Editorial", visible: true, sortOrder: 3 },
        { key: "best_sellers", label: "Best Sellers", visible: true, sortOrder: 4 },
        { key: "seasonal_archive", label: "Seasonal Archive", visible: true, sortOrder: 5 },
        { key: "brand_story", label: "Brand Story", visible: true, sortOrder: 6 },
        { key: "trust_strip", label: "Trust & Commitments", visible: true, sortOrder: 7 },
      ],
    },
  },
  { timestamps: true }
);

const AdminSchema = new Schema(
  {
    email: { type: String, required: true, unique: true, lowercase: true, trim: true },
    name: { type: String, required: true, trim: true },
    passwordHash: { type: String, required: true },
    role: { type: String, enum: ["admin"], default: "admin" },
    isActive: { type: Boolean, default: true },
    lastLoginAt: { type: Date, default: null },
  },
  { timestamps: true }
);

const MediaSchema = new Schema(
  {
    publicId: { type: String, required: true, unique: true, trim: true },
    secureUrl: { type: String, required: true, trim: true },
    folder: { type: String, default: "dekoy/hero" },
    width: { type: Number, default: 0 },
    height: { type: Number, default: 0 },
    format: { type: String, default: "" },
    bytes: { type: Number, default: 0 },
    uploadedBy: { type: Schema.Types.ObjectId, ref: "Admin", default: null },
  },
  { timestamps: true }
);

const AuditLogSchema = new Schema(
  {
    entityType: { type: String, required: true },
    entityId: { type: String, required: true },
    action: { type: String, required: true },
    actorId: { type: String, default: "" },
    actorEmail: { type: String, default: "system" },
    summary: { type: String, default: "" },
    before: { type: Schema.Types.Mixed, default: null },
    after: { type: Schema.Types.Mixed, default: null },
  },
  { timestamps: true }
);
AuditLogSchema.index({ entityType: 1, createdAt: -1 });

module.exports = {
  HeroSlide: mongoose.models.HeroSlide || mongoose.model("HeroSlide", HeroSlideSchema),
  HeroSettings: mongoose.models.HeroSettings || mongoose.model("HeroSettings", HeroSettingsSchema),
  Product: mongoose.models.Product || mongoose.model("Product", ProductSchema),
  Category: mongoose.models.Category || mongoose.model("Category", CategorySchema),
  Collection: mongoose.models.Collection || mongoose.model("Collection", CollectionSchema),
  Order: mongoose.models.Order || mongoose.model("Order", OrderSchema),
  InventoryMovement:
    mongoose.models.InventoryMovement || mongoose.model("InventoryMovement", InventoryMovementSchema),
  FinancialEntry:
    mongoose.models.FinancialEntry || mongoose.model("FinancialEntry", FinancialEntrySchema),
  Shareholder:
    mongoose.models.Shareholder || mongoose.model("Shareholder", ShareholderSchema),
  Coupon: mongoose.models.Coupon || mongoose.model("Coupon", CouponSchema),
  SiteSettings: mongoose.models.SiteSettings || mongoose.model("SiteSettings", SiteSettingsSchema),
  Admin: mongoose.models.Admin || mongoose.model("Admin", AdminSchema),
  Media: mongoose.models.Media || mongoose.model("Media", MediaSchema),
  AuditLog: mongoose.models.AuditLog || mongoose.model("AuditLog", AuditLogSchema),
};
