import mongoose, { Schema } from "mongoose";

const OrderItemSchema = new Schema(
  {
    productId: { type: Schema.Types.ObjectId, ref: "Product", required: true },
    productSlug: { type: String, required: true },
    productName: { type: String, required: true },
    sku: { type: String, required: true },
    size: { type: String, required: true },
    color: { type: String, required: true },
    image: { type: String, default: "" },
    unitPriceMinor: { type: Number, required: true, min: 0 },
    quantity: { type: Number, required: true, min: 1 },
    lineTotalMinor: { type: Number, required: true, min: 0 },
  },
  { _id: false }
);

const OrderSchema = new Schema(
  {
    orderNumber: { type: String, required: true, unique: true },
    idempotencyKey: { type: String, required: true, unique: true },
    isMockOrder: { type: Boolean, default: false },
    status: {
      type: String,
      enum: ["pending", "confirmed", "processing", "shipped", "delivered", "cancelled"],
      default: "pending",
    },
    paymentMethod: { type: String, required: true, default: "cod" },
    paymentStatus: {
      type: String,
      enum: ["unpaid", "partially_paid", "paid", "partially_refunded", "refunded", "failed", "mock_pending"],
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
    deliveryMethod: {
      code: { type: String, required: true, default: "standard" },
      label: { type: String, required: true, default: "Standard Delivery (BD)" },
      feeMinor: { type: Number, required: true, min: 0, default: 0 },
    },
    items: { type: [OrderItemSchema], required: true },
    subtotalMinor: { type: Number, required: true, min: 0 },
    discountMinor: { type: Number, required: true, min: 0, default: 0 },
    discountCode: { type: String, default: null },
    shippingMinor: { type: Number, required: true, min: 0, default: 0 },
    taxMinor: { type: Number, required: true, min: 0, default: 0 },
    totalMinor: { type: Number, required: true, min: 0 },
  },
  { timestamps: true }
);

OrderSchema.index({ status: 1, createdAt: -1 });

export const OrderModel =
  mongoose.models.Order || mongoose.model("Order", OrderSchema);
