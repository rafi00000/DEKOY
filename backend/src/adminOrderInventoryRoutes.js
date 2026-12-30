const express = require("express");
const mongoose = require("mongoose");
const { z } = require("zod");
const {
  AuditLog,
  FinancialEntry,
  InventoryMovement,
  Order,
  Product,
  SiteSettings,
} = require("./models");

const router = express.Router();
const route = (fn) => (req, res, next) => Promise.resolve(fn(req, res, next)).catch(next);

const VALID_TRANSITIONS = {
  pending: ["pending", "confirmed", "processing", "shipped", "delivered", "cancelled"],
  confirmed: ["confirmed", "processing", "shipped", "delivered", "cancelled"],
  processing: ["processing", "shipped", "delivered", "cancelled"],
  shipped: ["shipped", "delivered", "returned", "cancelled"],
  delivered: ["delivered", "returned"],
  cancelled: ["cancelled"],
  returned: ["returned"],
};

/**
 * Weighted Average Cost (WAC) helper:
 * When adding `addedQty` at `addedUnitCostMinor` to `existingQty` at `existingUnitCostMinor`,
 * returns integer minor-unit weighted average cost.
 */
function calculateWeightedAverageCost(
  existingQty,
  existingUnitCostMinor,
  addedQty,
  addedUnitCostMinor
) {
  const safeExistingQty = Math.max(0, existingQty || 0);
  const safeAddedQty = Math.max(0, addedQty || 0);
  const totalQty = safeExistingQty + safeAddedQty;
  if (totalQty <= 0) return Math.max(0, addedUnitCostMinor || existingUnitCostMinor || 0);
  const totalValue =
    safeExistingQty * Math.max(0, existingUnitCostMinor || 0) +
    safeAddedQty * Math.max(0, addedUnitCostMinor || 0);
  return Math.round(totalValue / totalQty);
}

// ---------- Orders Management ----------
router.get(
  "/orders",
  route(async (req, res) => {
    const { q = "", status = "", paymentStatus = "", limit = "100" } = req.query;
    const filter = {};
    if (status) filter.status = String(status);
    if (paymentStatus) filter.paymentStatus = String(paymentStatus);
    if (String(q).trim()) {
      const rx = new RegExp(String(q).trim().replace(/[.*+?^${}()|[\]\\]/g, "\\$&"), "i");
      filter.$or = [
        { orderNumber: rx },
        { "customer.fullName": rx },
        { "customer.phone": rx },
        { "customer.city": rx },
      ];
    }

    const cap = Math.min(200, Math.max(1, Number(limit) || 100));
    const list = await Order.find(filter).sort({ createdAt: -1 }).limit(cap).lean();
    res.setHeader("Cache-Control", "no-store");
    res.json(list.map((o) => ({ ...o, id: o._id.toString() })));
  })
);

router.get(
  "/orders/:id",
  route(async (req, res) => {
    if (!mongoose.Types.ObjectId.isValid(req.params.id)) {
      return res.status(400).json({ message: "Invalid order id" });
    }
    const order = await Order.findById(req.params.id).lean();
    if (!order) return res.status(404).json({ message: "Order not found" });
    res.setHeader("Cache-Control", "no-store");
    res.json({ ...order, id: order._id.toString() });
  })
);

const orderUpdateSchema = z.object({
  status: z
    .enum(["pending", "confirmed", "processing", "shipped", "delivered", "cancelled", "returned"])
    .optional(),
  paymentStatus: z
    .enum(["unpaid", "paid", "refunded", "partially_refunded", "mock_pending"])
    .optional(),
  notes: z.string().trim().max(1000).optional(),
  shippingMinor: z.number().int().min(0).optional(),
  refundMinor: z.number().int().min(0).optional(),
  restockOnReturn: z.boolean().optional(),
  statusNote: z.string().trim().max(300).optional(),
});

router.patch(
  "/orders/:id",
  route(async (req, res) => {
    if (!mongoose.Types.ObjectId.isValid(req.params.id)) {
      return res.status(400).json({ message: "Invalid order id" });
    }
    const parsed = orderUpdateSchema.safeParse(req.body);
    if (!parsed.success) {
      return res.status(400).json({ message: "Invalid order update payload" });
    }

    const order = await Order.findById(req.params.id);
    if (!order) return res.status(404).json({ message: "Order not found" });

    const prevStatus = order.status;
    const prevPaymentStatus = order.paymentStatus;
    const nextStatus = parsed.data.status ?? order.status;
    const actorEmail = req.admin?.email || "admin";

    const allowedNext = VALID_TRANSITIONS[prevStatus] || [prevStatus];
    if (!allowedNext.includes(nextStatus)) {
      return res.status(400).json({
        message: `Invalid status transition from "${prevStatus}" to "${nextStatus}".`,
      });
    }

    if (parsed.data.notes !== undefined) order.notes = parsed.data.notes;
    if (parsed.data.shippingMinor !== undefined) {
      order.shippingMinor = parsed.data.shippingMinor;
      order.totalMinor = Math.max(
        0,
        (order.subtotalMinor || 0) - (order.discountMinor || 0) + order.shippingMinor + (order.taxMinor || 0)
      );
    }
    if (parsed.data.refundMinor !== undefined) {
      order.refundMinor = Math.min(order.totalMinor, parsed.data.refundMinor);
    }
    if (parsed.data.paymentStatus !== undefined) {
      order.paymentStatus = parsed.data.paymentStatus;
    }

    // Stock restoration on cancellation (idempotent via stockRestored flag)
    if (prevStatus !== "cancelled" && nextStatus === "cancelled" && !order.stockRestored) {
      for (const item of order.items || []) {
        const prod = await Product.findOneAndUpdate(
          { _id: item.productId, "variants.sku": item.sku },
          { $inc: { "variants.$.stock": item.quantity } },
          { new: true }
        );
        const variant = prod?.variants?.find((v) => v.sku === item.sku);
        const newStock = variant?.stock ?? item.quantity;
        await InventoryMovement.create({
          productId: item.productId,
          productName: item.productName,
          sku: item.sku,
          size: item.size,
          color: item.color,
          type: "cancel_restore",
          quantityDelta: item.quantity,
          unitCostMinor: item.unitCostMinor || 0,
          previousStock: Math.max(0, newStock - item.quantity),
          newStock,
          orderId: order._id,
          orderNumber: order.orderNumber,
          note: "Restored on order cancellation",
          actorEmail,
        }).catch(() => {});
      }
      order.stockRestored = true;
    }

    // Return workflow (restock only if requested & not already restocked)
    if (prevStatus !== "returned" && nextStatus === "returned") {
      const shouldRestock = parsed.data.restockOnReturn !== false;
      for (const item of order.items || []) {
        const remainingToReturn = Math.max(0, item.quantity - (item.returnedQty || 0));
        if (remainingToReturn <= 0) continue;
        item.returnedQty = item.quantity;

        if (shouldRestock && (item.restockedQty || 0) < item.quantity) {
          const toRestock = item.quantity - (item.restockedQty || 0);
          item.restockedQty = item.quantity;
          const prod = await Product.findOneAndUpdate(
            { _id: item.productId, "variants.sku": item.sku },
            { $inc: { "variants.$.stock": toRestock } },
            { new: true }
          );
          const variant = prod?.variants?.find((v) => v.sku === item.sku);
          const newStock = variant?.stock ?? toRestock;
          await InventoryMovement.create({
            productId: item.productId,
            productName: item.productName,
            sku: item.sku,
            size: item.size,
            color: item.color,
            type: "return_restock",
            quantityDelta: toRestock,
            unitCostMinor: item.unitCostMinor || 0,
            previousStock: Math.max(0, newStock - toRestock),
            newStock,
            orderId: order._id,
            orderNumber: order.orderNumber,
            note: "Restocked from customer return",
            actorEmail,
          }).catch(() => {});
        } else if (!shouldRestock) {
          await InventoryMovement.create({
            productId: item.productId,
            productName: item.productName,
            sku: item.sku,
            size: item.size,
            color: item.color,
            type: "damaged",
            quantityDelta: 0,
            unitCostMinor: item.unitCostMinor || 0,
            previousStock: 0,
            newStock: 0,
            orderId: order._id,
            orderNumber: order.orderNumber,
            note: "Returned damaged (not restocked)",
            actorEmail,
          }).catch(() => {});
        }
      }
      if (parsed.data.refundMinor === undefined && order.refundMinor === 0) {
        order.refundMinor = order.subtotalMinor - (order.discountMinor || 0);
      }
    }

    // Delivered -> record deliveredAt + idempotent sales_income FinancialEntry
    if (nextStatus === "delivered") {
      if (!order.deliveredAt) order.deliveredAt = new Date();
      const netIncomeMinor = Math.max(
        0,
        (order.subtotalMinor || 0) - (order.discountMinor || 0) + (order.shippingMinor || 0) - (order.refundMinor || 0)
      );
      await FinancialEntry.findOneAndUpdate(
        { sourceOrderId: order._id },
        {
          $setOnInsert: {
            sourceOrderId: order._id,
            entryType: "sales_income",
            category: "Order Sales",
            transactionDate: order.deliveredAt,
            paymentMethod: order.paymentMethod || "cod",
            referenceNumber: order.orderNumber,
            description: `Delivered order ${order.orderNumber} (${order.customer?.fullName || "Guest"})`,
            createdBy: actorEmail,
          },
          $set: {
            amountMinor: netIncomeMinor,
            isDeleted: false,
          },
        },
        { upsert: true }
      ).catch(() => {});
    }

    // If order is returned or cancelled, sync existing sales_income entry
    if (nextStatus === "returned" || nextStatus === "cancelled") {
      const remaining =
        nextStatus === "cancelled"
          ? 0
          : Math.max(0, (order.totalMinor || 0) - (order.refundMinor || 0));
      await FinancialEntry.updateOne(
        { sourceOrderId: order._id },
        {
          $set: {
            amountMinor: remaining,
            isDeleted: nextStatus === "cancelled",
          },
        }
      ).catch(() => {});
    }

    order.status = nextStatus;
    if (prevStatus !== nextStatus || prevPaymentStatus !== order.paymentStatus || parsed.data.statusNote) {
      order.statusHistory.push({
        status: order.status,
        paymentStatus: order.paymentStatus,
        note: parsed.data.statusNote || `Updated to ${order.status} (${order.paymentStatus})`,
        actorEmail,
        changedAt: new Date(),
      });
    }

    await order.save();
    await AuditLog.create({
      entityType: "order",
      entityId: order._id.toString(),
      action: "update_status",
      actorId: req.admin?.sub || "",
      actorEmail,
      summary: `Order ${order.orderNumber}: ${prevStatus} -> ${order.status} (payment: ${order.paymentStatus})`,
      before: { status: prevStatus, paymentStatus: prevPaymentStatus },
      after: { status: order.status, paymentStatus: order.paymentStatus, refundMinor: order.refundMinor },
    }).catch(() => {});

    res.json({ ...order.toObject(), id: order._id.toString() });
  })
);

// ---------- Inventory Management ----------
router.get(
  "/inventory",
  route(async (_req, res) => {
    const [products, settings] = await Promise.all([
      Product.find({ deletedAt: null, status: { $ne: "archived" } }).sort({ name: 1 }).lean(),
      SiteSettings.findOne({ key: "default" }).lean(),
    ]);
    const globalLowThreshold = settings?.lowStockThreshold ?? 5;

    const rows = [];
    let totalUnits = 0;
    let totalValuationMinor = 0;
    let lowStockCount = 0;
    let outOfStockCount = 0;

    for (const p of products) {
      const threshold = p.lowStockThreshold ?? globalLowThreshold;
      for (const v of p.variants || []) {
        const unitCostMinor = v.costPriceMinor ?? p.costPriceMinor ?? 0;
        const stock = v.stock || 0;
        const valuationMinor = stock * unitCostMinor;
        totalUnits += stock;
        totalValuationMinor += valuationMinor;

        const health = stock === 0 ? "out" : stock <= threshold ? "low" : "ok";
        if (health === "out") outOfStockCount += 1;
        else if (health === "low") lowStockCount += 1;

        rows.push({
          productId: p._id.toString(),
          productName: p.name,
          productSlug: p.slug,
          categoryName: p.categoryName,
          sku: v.sku,
          size: v.size,
          color: v.color,
          colorHex: v.colorHex,
          stock,
          reservedStock: v.reservedStock || 0,
          unitCostMinor,
          sellingPriceMinor: v.priceOverrideMinor ?? p.priceMinor,
          valuationMinor,
          threshold,
          health,
        });
      }
    }

    res.setHeader("Cache-Control", "no-store");
    res.json({
      costingMethod: "Weighted Average Cost (WAC)",
      summary: {
        totalSkus: rows.length,
        totalUnits,
        totalValuationMinor,
        lowStockCount,
        outOfStockCount,
      },
      items: rows,
    });
  })
);

router.get(
  "/inventory/movements",
  route(async (_req, res) => {
    const list = await InventoryMovement.find({}).sort({ createdAt: -1 }).limit(100).lean();
    res.setHeader("Cache-Control", "no-store");
    res.json(list.map((m) => ({ ...m, id: m._id.toString() })));
  })
);

const adjustSchema = z.object({
  productId: z.string().min(1),
  sku: z.string().trim().min(1),
  type: z.enum(["addition", "adjustment", "damaged", "return_restock"]),
  quantityDelta: z.number().int().refine((n) => n !== 0, "Delta cannot be zero"),
  unitCostMinor: z.number().int().min(0).optional(),
  recordPurchaseExpense: z.boolean().optional().default(false),
  note: z.string().trim().max(300).optional().default(""),
});

router.post(
  "/inventory/adjust",
  route(async (req, res) => {
    const parsed = adjustSchema.safeParse(req.body);
    if (!parsed.success) {
      return res.status(400).json({ message: "Invalid inventory adjustment" });
    }
    const { productId, sku, type, quantityDelta, unitCostMinor, recordPurchaseExpense, note } =
      parsed.data;

    if (!mongoose.Types.ObjectId.isValid(productId)) {
      return res.status(400).json({ message: "Invalid productId" });
    }

    const product = await Product.findById(productId);
    if (!product) return res.status(404).json({ message: "Product not found" });

    const variant = product.variants.find((v) => v.sku === sku);
    if (!variant) return res.status(404).json({ message: "Variant SKU not found" });

    const previousStock = variant.stock || 0;
    const effectiveDelta =
      type === "damaged" ? -Math.abs(quantityDelta) : quantityDelta;
    const newStock = previousStock + effectiveDelta;
    if (newStock < 0) {
      return res.status(400).json({ message: "Adjustment would result in negative stock." });
    }

    const currentCost = variant.costPriceMinor ?? product.costPriceMinor ?? 0;
    let nextCost = currentCost;

    // Recalculate Weighted Average Cost on replenishment additions with cost supplied
    if (type === "addition" && effectiveDelta > 0 && unitCostMinor !== undefined) {
      nextCost = calculateWeightedAverageCost(
        previousStock,
        currentCost,
        effectiveDelta,
        unitCostMinor
      );
      variant.costPriceMinor = nextCost;
    }

    variant.stock = newStock;
    await product.save();

    const actorEmail = req.admin?.email || "admin";
    const movement = await InventoryMovement.create({
      productId: product._id,
      productName: product.name,
      sku: variant.sku,
      size: variant.size,
      color: variant.color,
      type,
      quantityDelta: effectiveDelta,
      unitCostMinor: unitCostMinor ?? currentCost,
      previousStock,
      newStock,
      note: note || `Manual ${type}`,
      actorEmail,
    });

    // Optional: log inventory purchase separately (NOT as operating_expense so COGS is never double-counted)
    if (type === "addition" && effectiveDelta > 0 && recordPurchaseExpense) {
      const purchaseAmount = effectiveDelta * (unitCostMinor ?? currentCost);
      if (purchaseAmount > 0) {
        await FinancialEntry.create({
          entryType: "inventory_purchase",
          category: "Inventory Restock",
          amountMinor: purchaseAmount,
          transactionDate: new Date(),
          paymentMethod: "cash",
          referenceNumber: variant.sku,
          description: `Stock addition: ${effectiveDelta} × ${product.name} (${variant.sku})`,
          createdBy: actorEmail,
          auditHistory: [{ action: "create", actorEmail, note: "Auto-logged from inventory addition" }],
        }).catch(() => {});
      }
    }

    await AuditLog.create({
      entityType: "inventory",
      entityId: `${product._id}:${variant.sku}`,
      action: type,
      actorId: req.admin?.sub || "",
      actorEmail,
      summary: `${product.name} (${variant.sku}) ${previousStock} -> ${newStock} (${type})`,
      before: { stock: previousStock, costPriceMinor: currentCost },
      after: { stock: newStock, costPriceMinor: nextCost },
    }).catch(() => {});

    res.status(201).json({
      ok: true,
      sku: variant.sku,
      previousStock,
      newStock,
      unitCostMinor: nextCost,
      movementId: movement._id.toString(),
    });
  })
);

module.exports = {
  router,
  calculateWeightedAverageCost,
};
