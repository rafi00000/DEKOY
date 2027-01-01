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
    layout: { type: String, enum: ["split", "full"], default: "split" },
    isEnabled: { type: Boolean, default: true },
    autoplayEnabled: { type: Boolean, default: true },
    autoplayIntervalMs: { type: Number, min: 4000, max: 12000, default: 8000 },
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
      type: [
        {
          publicId: String,
          secureUrl: { type: String, default: "" },
          alt: String,
          color: String,
          width: { type: Number, default: 0 },
          height: { type: Number, default: 0 },
          format: { type: String, default: "" },
          bytes: { type: Number, default: 0 },
          originalBytes: { type: Number, default: 0 },
          isPrimary: { type: Boolean, default: false },
          sortOrder: Number,
          uploadedAt: { type: Date, default: null },
        },
      ],
      default: [],
    },
    categorySlug: { type: String, required: true, lowercase: true, trim: true },
    categoryName: { type: String, required: true, trim: true },
    collectionSlugs: { type: [String], default: [] },
    tags: { type: [String], default: [] },
    relatedProductIds: { type: [String], default: [] },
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

const CounterSchema = new Schema({
  key: { type: String, required: true, unique: true },
  seq: { type: Number, required: true, default: 10000 },
});

const OrderStatusHistorySchema = new Schema(
  {
    previousStatus: { type: String, default: "" },
    status: { type: String, required: true },
    paymentStatus: { type: String, default: "" },
    settlementStatus: { type: String, default: "" },
    returnStatus: { type: String, default: "" },
    note: { type: String, default: "" },
    customerNote: { type: String, default: "" },
    reason: { type: String, default: "" },
    source: { type: String, enum: ["customer", "admin", "courier", "system"], default: "admin" },
    actorEmail: { type: String, default: "system" },
    changedAt: { type: Date, default: Date.now },
  },
  { _id: false }
);

const OrderSchema = new Schema(
  {
    orderNumber: { type: String, required: true, unique: true },
    trackingToken: { type: String, default: undefined },
    idempotencyKey: { type: String, required: true, unique: true },
    isMockOrder: { type: Boolean, default: false },
    status: {
      type: String,
      enum: [
        "pending",
        "confirmed",
        "packed",
        "processing",
        "shipped",
        "out_for_delivery",
        "delivered",
        "delivery_failed",
        "returning_to_origin",
        "returned_to_origin",
        "cancelled",
        "partially_returned",
        "returned",
      ],
      default: "pending",
    },
    paymentMethod: { type: String, required: true, default: "cod" },
    paymentStatus: {
      type: String,
      enum: ["unpaid", "partially_paid", "paid", "partially_refunded", "refunded", "mock_pending"],
      default: "unpaid",
    },
    settlementStatus: {
      type: String,
      enum: ["not_applicable", "pending", "partially_settled", "settled"],
      default: "not_applicable",
    },
    returnStatus: {
      type: String,
      enum: [
        "none",
        "requested",
        "approved",
        "rejected",
        "in_transit",
        "received",
        "under_inspection",
        "completed",
      ],
      default: "none",
    },
    reservationState: {
      type: String,
      enum: ["reserved", "dispatched", "released"],
      default: "reserved",
    },
    currency: { type: String, required: true, default: "BDT" },
    customerId: { type: Schema.Types.ObjectId, ref: "Customer", default: null, index: true },
    claimedAt: { type: Date, default: null },
    claimedVia: { type: String, default: "" },
    customer: {
      fullName: { type: String, required: true, trim: true },
      phone: { type: String, required: true, trim: true },
      altPhone: { type: String, default: "", trim: true },
      email: { type: String, default: "", trim: true },
      district: { type: String, default: "", trim: true },
      area: { type: String, default: "", trim: true },
      addressLine1: { type: String, required: true, trim: true },
      city: { type: String, required: true, trim: true },
      deliveryNote: { type: String, default: "", trim: true },
    },
    deliveryZoneName: { type: String, default: "", trim: true },
    deliveryEstimatedDays: { type: String, default: "", trim: true },
    deliveryMethod: { type: String, default: "standard_cod", trim: true },
    paymentDiscrepancy: {
      expectedMinor: { type: Number, default: 0 },
      receivedMinor: { type: Number, default: 0 },
      note: { type: String, default: "" },
      flaggedAt: { type: Date, default: null },
      flaggedBy: { type: String, default: "" },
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
    confirmedAt: { type: Date, default: null },
    confirmedBy: { type: String, default: "" },
    deliveredAt: { type: Date, default: null },
    courier: {
      provider: { type: String, default: "", trim: true },
      consignmentId: { type: String, default: "", trim: true },
      trackingNumber: { type: String, default: "", trim: true },
      trackingUrl: { type: String, default: "", trim: true },
      shippedAt: { type: Date, default: null },
      expectedDeliveryDate: { type: Date, default: null },
      forwardChargeMinor: { type: Number, default: 0, min: 0 },
      returnChargeMinor: { type: Number, default: 0, min: 0 },
      lastSyncSource: { type: String, default: "manual" },
      webhookEventIds: { type: [String], default: [] },
    },
    paymentCollectedMinor: { type: Number, default: 0, min: 0 },
    paymentCollectedAt: { type: Date, default: null },
    paymentReference: { type: String, default: "", trim: true },
    paymentHistory: {
      type: [
        {
          amountMinor: Number,
          method: String,
          reference: String,
          note: String,
          recordedBy: String,
          recordedAt: { type: Date, default: Date.now },
        },
      ],
      default: [],
    },
    settledMinor: { type: Number, default: 0, min: 0 },
    courierDeductionsMinor: { type: Number, default: 0, min: 0 },
    settlements: {
      type: [
        {
          batchReference: String,
          amountReceivedMinor: Number,
          courierChargeMinor: Number,
          codServiceChargeMinor: Number,
          otherDeductionMinor: Number,
          note: String,
          settledAt: { type: Date, default: Date.now },
          recordedBy: String,
        },
      ],
      default: [],
    },
    cancellation: {
      reason: { type: String, default: "" },
      cancelledAt: { type: Date, default: null },
      cancelledBy: { type: String, default: "" },
      stageAtCancellation: { type: String, default: "" },
      expenseMinor: { type: Number, default: 0, min: 0 },
    },
    failedDelivery: {
      reason: { type: String, default: "" },
      failedAt: { type: Date, default: null },
      attempts: { type: Number, default: 0, min: 0 },
      rtoStatus: { type: String, default: "" },
      receivedAt: { type: Date, default: null },
      inspectedAt: { type: Date, default: null },
    },
    refunds: {
      type: [
        {
          amountMinor: Number,
          method: String,
          reference: String,
          reason: String,
          status: { type: String, default: "completed" },
          refundedAt: { type: Date, default: Date.now },
          recordedBy: String,
        },
      ],
      default: [],
    },
    statusHistory: { type: [OrderStatusHistorySchema], default: [] },
  },
  { timestamps: true }
);
OrderSchema.index({ trackingToken: 1 }, { unique: true, sparse: true });
OrderSchema.index({ status: 1, createdAt: -1 });
OrderSchema.index({ paymentStatus: 1, status: 1 });
OrderSchema.index({ settlementStatus: 1, createdAt: -1 });
OrderSchema.index({ returnStatus: 1, createdAt: -1 });
OrderSchema.index({ "courier.provider": 1, "courier.consignmentId": 1 });
OrderSchema.index({ createdAt: -1 });

const ReturnRequestSchema = new Schema(
  {
    returnNumber: { type: String, required: true, unique: true },
    orderId: { type: Schema.Types.ObjectId, ref: "Order", required: true },
    orderNumber: { type: String, required: true },
    customerId: { type: Schema.Types.ObjectId, ref: "Customer", default: null, index: true },
    customerName: { type: String, default: "", trim: true },
    customerPhone: { type: String, default: "", trim: true },
    customerNote: { type: String, default: "", trim: true, maxlength: 600 },
    requestedReplacementVariant: { type: String, default: "", trim: true, maxlength: 120 },
    type: { type: String, enum: ["return", "exchange"], default: "return" },
    status: {
      type: String,
      enum: [
        "requested",
        "approved",
        "rejected",
        "in_transit",
        "received",
        "under_inspection",
        "completed",
      ],
      default: "requested",
    },
    reason: { type: String, required: true, trim: true, maxlength: 300 },
    images: { type: [String], default: [] },
    items: {
      type: [
        {
          productId: { type: String, required: true },
          productName: { type: String, required: true },
          sku: { type: String, required: true },
          size: { type: String, default: "" },
          color: { type: String, default: "" },
          quantity: { type: Number, required: true, min: 1 },
          unitPriceMinor: { type: Number, required: true, min: 0 },
          unitCostMinor: { type: Number, default: 0, min: 0 },
          condition: {
            type: String,
            enum: ["pending", "sellable", "damaged", "non_sellable", "requires_inspection"],
            default: "pending",
          },
          restockedQty: { type: Number, default: 0, min: 0 },
          inspectedAt: { type: Date, default: null },
          inspectedBy: { type: String, default: "" },
          replacementSku: { type: String, default: "" },
          priceDiffMinor: { type: Number, default: 0 },
        },
      ],
      required: true,
    },
    returnCourier: { type: String, default: "", trim: true },
    returnTrackingNumber: { type: String, default: "", trim: true },
    returnCourierChargeMinor: { type: Number, default: 0, min: 0 },
    refundAmountMinor: { type: Number, default: 0, min: 0 },
    receivedAt: { type: Date, default: null },
    inspectedAt: { type: Date, default: null },
    internalNotes: { type: String, default: "", trim: true },
    createdBy: { type: String, default: "admin" },
    statusHistory: {
      type: [
        {
          previousStatus: String,
          status: String,
          note: String,
          actorEmail: String,
          changedAt: { type: Date, default: Date.now },
        },
      ],
      default: [],
    },
  },
  { timestamps: true }
);
ReturnRequestSchema.index({ orderId: 1, createdAt: -1 });
ReturnRequestSchema.index({ status: 1, createdAt: -1 });

const InventoryMovementSchema = new Schema(
  {
    productId: { type: Schema.Types.ObjectId, ref: "Product", required: true },
    productName: { type: String, required: true },
    sku: { type: String, required: true, trim: true },
    size: { type: String, default: "" },
    color: { type: String, default: "" },
    type: {
      type: String,
      enum: [
        "addition",
        "adjustment",
        "reserve",
        "release",
        "dispatch",
        "sale",
        "cancel_restore",
        "return_restock",
        "damaged",
      ],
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

const StorefrontLinkSchema = new Schema({ label: String, href: String }, { _id: false });
const StorefrontPageSchema = new Schema({ title: String, body: String, description: String }, { _id: false });
const SizeGuideSchema = new Schema(
  {
    key: { type: String, required: true, trim: true, lowercase: true },
    title: { type: String, required: true, trim: true },
    note: { type: String, default: "", trim: true },
    columns: { type: [String], default: [] },
    rows: { type: [[String]], default: [] },
  },
  { _id: false }
);
const StorefrontContentSchema = new Schema({
  siteTitle: String,
  siteDescription: String,
  tagline: String,
  location: String,
  editorialCollectionSlug: String,
  brandStoryImage: String,
  shopEyebrow: String,
  shopTitle: String,
  shopDescription: String,
  navigation: { type: [StorefrontLinkSchema], default: undefined },
  footerLinks: { type: [StorefrontLinkSchema], default: undefined },
  pages: {
    about: StorefrontPageSchema,
    contact: StorefrontPageSchema,
    faq: StorefrontPageSchema,
    privacy: StorefrontPageSchema,
    terms: StorefrontPageSchema,
    shipping: StorefrontPageSchema,
  },
}, { _id: false });

const SiteSettingsSchema = new Schema(
  {
    key: { type: String, required: true, unique: true, default: "default" },
    storeEpoch: { type: Number, default: 1, min: 1 },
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
    storefrontContent: { type: StorefrontContentSchema, default: undefined },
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
    sizeGuides: {
      type: [SizeGuideSchema],
      default: [
        {
          key: "tops",
          title: "Tops & Outerwear (Inches)",
          note: "Garment measurements in inches. If you are between sizes, we recommend sizing up for a relaxed drape.",
          columns: ["Size", "Chest", "Length", "Shoulder"],
          rows: [
            ["S", "38", "27", "17.5"],
            ["M", "40", "28", "18.5"],
            ["L", "42", "29", "19.5"],
            ["XL", "44", "30", "20.5"],
            ["XXL", "46", "31", "21.5"],
          ],
        },
      ],
    },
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
    sessionVersion: { type: Number, default: 0 },
  },
  { timestamps: true }
);

const MediaSchema = new Schema(
  {
    publicId: { type: String, required: true, unique: true, trim: true },
    secureUrl: { type: String, required: true, trim: true },
    folder: { type: String, default: "dekoy/products" },
    preset: {
      type: String,
      enum: [
        "product",
        "hero_desktop",
        "hero_mobile",
        "category",
        "collection",
        "banner",
        "return_evidence",
      ],
      default: "product",
    },
    accessMode: { type: String, enum: ["public", "authenticated"], default: "public" },
    width: { type: Number, default: 0 },
    height: { type: Number, default: 0 },
    format: { type: String, default: "" },
    bytes: { type: Number, default: 0 },
    originalBytes: { type: Number, default: 0 },
    savingsPercent: { type: Number, default: 0 },
    alt: { type: String, default: "", trim: true },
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

// Protected system state & reset audit history (survives all database resets)
const SystemStateSchema = new Schema(
  {
    key: { type: String, required: true, unique: true, default: "default" },
    maintenanceMode: { type: Boolean, default: false },
    resetInProgress: { type: Boolean, default: false },
    resetStartedAt: { type: Date, default: null },
    resetBy: { type: String, default: "" },
    storeEpoch: { type: Number, default: 1, min: 1 },
  },
  { timestamps: true }
);

const DatabaseResetLogSchema = new Schema(
  {
    idempotencyKey: { type: String, required: true, unique: true },
    adminId: { type: String, required: true },
    adminEmail: { type: String, required: true },
    environment: { type: String, required: true },
    databaseName: { type: String, required: true },
    affectedCollections: {
      type: [{ collectionName: String, label: String, deletedCount: Number }],
      default: [],
    },
    totalDeletedCount: { type: Number, default: 0 },
    backupRef: { type: String, default: "" },
    deleteUnusedMedia: { type: Boolean, default: false },
    mediaDeletedCount: { type: Number, default: 0 },
    mediaCleanupFailures: { type: [String], default: [] },
    outcome: { type: String, enum: ["in_progress", "completed", "failed"], default: "in_progress" },
    errorMessage: { type: String, default: "" },
    startedAt: { type: Date, default: Date.now },
    completedAt: { type: Date, default: null },
  },
  { timestamps: true }
);
DatabaseResetLogSchema.index({ createdAt: -1 });

// ---------- Customer Accounts, Saved Addresses, Sessions & Auth Tokens ----------
const CustomerAddressSchema = new Schema(
  {
    label: { type: String, required: true, trim: true, maxlength: 40, default: "Home" },
    recipientName: { type: String, required: true, trim: true, maxlength: 100 },
    phone: { type: String, required: true, trim: true, maxlength: 24 },
    altPhone: { type: String, default: "", trim: true, maxlength: 24 },
    district: { type: String, required: true, trim: true, maxlength: 80 },
    area: { type: String, required: true, trim: true, maxlength: 100 },
    house: { type: String, default: "", trim: true, maxlength: 120 },
    road: { type: String, default: "", trim: true, maxlength: 120 },
    addressLine1: { type: String, required: true, trim: true, maxlength: 240 },
    postalCode: { type: String, default: "", trim: true, maxlength: 20 },
    deliveryNote: { type: String, default: "", trim: true, maxlength: 240 },
    isDefault: { type: Boolean, default: false },
  },
  { timestamps: true }
);

const CustomerSchema = new Schema(
  {
    customerCode: { type: String, required: true, unique: true, trim: true },
    fullName: { type: String, required: true, trim: true, maxlength: 100 },
    email: { type: String, lowercase: true, trim: true, sparse: true },
    phone: { type: String, trim: true, sparse: true },
    passwordHash: { type: String, required: true },
    emailVerified: { type: Boolean, default: false },
    emailVerifiedAt: { type: Date, default: null },
    phoneVerified: { type: Boolean, default: false },
    status: {
      type: String,
      enum: ["active", "suspended", "deleted"],
      default: "active",
      index: true,
    },
    termsAcceptedAt: { type: Date, required: true, default: Date.now },
    defaultAddressId: { type: String, default: null },
    addresses: { type: [CustomerAddressSchema], default: [] },
    wishlistProductIds: { type: [String], default: [] },
    sessionVersion: { type: Number, default: 1, min: 1 },
    lastLoginAt: { type: Date, default: null },
    suspendedAt: { type: Date, default: null },
    suspensionReason: { type: String, default: "", trim: true },
    anonymizedAt: { type: Date, default: null },
  },
  { timestamps: true }
);
CustomerSchema.index({ email: 1 }, { unique: true, sparse: true });
CustomerSchema.index({ phone: 1 }, { unique: true, sparse: true });
CustomerSchema.index({ createdAt: -1 });

const CustomerSessionSchema = new Schema(
  {
    tokenHash: { type: String, required: true, unique: true },
    customerId: { type: Schema.Types.ObjectId, ref: "Customer", required: true, index: true },
    sessionVersion: { type: Number, required: true, default: 1 },
    userAgent: { type: String, default: "", maxlength: 300 },
    ip: { type: String, default: "", maxlength: 80 },
    expiresAt: { type: Date, required: true },
    revokedAt: { type: Date, default: null },
  },
  { timestamps: true }
);
CustomerSessionSchema.index({ expiresAt: 1 }, { expireAfterSeconds: 0 });

const CustomerAuthTokenSchema = new Schema(
  {
    tokenHash: { type: String, required: true, unique: true },
    customerId: { type: Schema.Types.ObjectId, ref: "Customer", required: true, index: true },
    type: {
      type: String,
      enum: ["email_verification", "password_reset"],
      required: true,
    },
    targetEmail: { type: String, default: "", lowercase: true, trim: true },
    expiresAt: { type: Date, required: true },
    usedAt: { type: Date, default: null },
  },
  { timestamps: true }
);
CustomerAuthTokenSchema.index({ expiresAt: 1 }, { expireAfterSeconds: 0 });

const ReviewSchema = new Schema({
  _id: { type: String, required: true },
  productId: { type: Schema.Types.ObjectId, required: true, ref: "Product" },
  customerId: { type: Schema.Types.ObjectId, required: true, ref: "Customer" },
  rating: { type: Number, min: 1, max: 5, required: true },
  body: { type: String, required: true, trim: true, maxlength: 1000 },
  status: { type: String, enum: ["pending", "published", "hidden"], default: "pending" },
}, { timestamps: true });
ReviewSchema.index({ productId: 1, status: 1, createdAt: -1 });
ReviewSchema.index({ status: 1, createdAt: -1 });

module.exports = {
  Review: mongoose.models.Review || mongoose.model("Review", ReviewSchema),
  HeroSlide: mongoose.models.HeroSlide || mongoose.model("HeroSlide", HeroSlideSchema),
  HeroSettings: mongoose.models.HeroSettings || mongoose.model("HeroSettings", HeroSettingsSchema),
  Product: mongoose.models.Product || mongoose.model("Product", ProductSchema),
  Category: mongoose.models.Category || mongoose.model("Category", CategorySchema),
  Collection: mongoose.models.Collection || mongoose.model("Collection", CollectionSchema),
  Order: mongoose.models.Order || mongoose.model("Order", OrderSchema),
  Counter: mongoose.models.Counter || mongoose.model("Counter", CounterSchema),
  ReturnRequest:
    mongoose.models.ReturnRequest || mongoose.model("ReturnRequest", ReturnRequestSchema),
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
  SystemState:
    mongoose.models.SystemState || mongoose.model("SystemState", SystemStateSchema),
  DatabaseResetLog:
    mongoose.models.DatabaseResetLog || mongoose.model("DatabaseResetLog", DatabaseResetLogSchema),
  Customer: mongoose.models.Customer || mongoose.model("Customer", CustomerSchema),
  CustomerSession:
    mongoose.models.CustomerSession || mongoose.model("CustomerSession", CustomerSessionSchema),
  CustomerAuthToken:
    mongoose.models.CustomerAuthToken || mongoose.model("CustomerAuthToken", CustomerAuthTokenSchema),
};
