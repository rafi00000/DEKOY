const express = require("express");
const mongoose = require("mongoose");
const { z } = require("zod");
const {
  AuditLog,
  Counter,
  FinancialEntry,
  InventoryMovement,
  Order,
  Product,
  ReturnRequest,
  SiteSettings,
} = require("./models");
const { ORDER_STATUS_GROUPS, outstandingCodFilter, PENDING_RETURN_STATUSES, resolveDateRange } = require("./financeEngine");
const {
  PRE_SHIPMENT_STATUSES,
  computePaymentStatus,
  computeSettlementStatus,
  validateFulfillmentTransition,
  validateRefundRequest,
  validateReturnTransition,
  validateSettlementAllocation,
} = require("./orderLifecycleEngine");

const router = express.Router();
const route = (fn) => (req, res, next) => Promise.resolve(fn(req, res, next)).catch(next);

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

async function nextReturnNumber() {
  const existing = await Counter.findOneAndUpdate(
    { key: "return_seq" },
    { $inc: { seq: 1 } },
    { new: true }
  );
  if (existing) return `RET-${existing.seq}`;
  try {
    const created = await Counter.create({ key: "return_seq", seq: 1001 });
    return `RET-${created.seq}`;
  } catch {
    const retry = await Counter.findOneAndUpdate(
      { key: "return_seq" },
      { $inc: { seq: 1 } },
      { new: true }
    );
    return `RET-${retry.seq}`;
  }
}

/**
 * Helper: Auto-logs business-funded courier / return operating expense without duplicates
 * and WITHOUT attributing to any shareholder as a personal contribution.
 */
async function upsertBusinessCourierExpense({
  referenceNumber,
  title,
  category = "Courier & Delivery",
  amountMinor,
  description,
  actorEmail,
}) {
  if (!amountMinor || amountMinor <= 0) return;
  const existing = await FinancialEntry.findOne({
    referenceNumber,
    category,
    isDeleted: { $ne: true },
  });
  if (existing) {
    if (existing.amountMinor !== amountMinor || existing.description !== description) {
      existing.amountMinor = amountMinor;
      existing.description = description || existing.description;
      existing.auditHistory = existing.auditHistory || [];
      existing.auditHistory.push({
        action: "update",
        actorEmail: actorEmail || "system",
        note: `Updated auto-logged expense to ${amountMinor} minor`,
      });
      await existing.save().catch(() => {});
    }
    return;
  }
  await FinancialEntry.create({
    entryType: "operating_expense",
    title,
    category,
    amountMinor,
    transactionDate: new Date(),
    paymentMethod: "cash",
    paidByShareholderId: null,
    paidByShareholderName: "",
    fundingSource: "business_fund",
    referenceNumber,
    description,
    createdBy: actorEmail || "system",
    auditHistory: [
      {
        action: "create",
        actorEmail: actorEmail || "system",
        note: "Auto-logged business courier expense",
      },
    ],
  }).catch(() => {});
}

// ---------- Orders List (Search, Multi-Filter, Date Range & Pagination) ----------
router.get(
  "/orders",
  route(async (req, res) => {
    const {
      q = "",
      status = "",
      group = "",
      outstandingCod = "",
      paymentStatus = "",
      settlementStatus = "",
      returnStatus = "",
      courier = "",
      preset = "all",
      from,
      to,
      page = "1",
      limit = "50",
    } = req.query;

    const filter = {};
    if (preset && preset !== "all") {
      const range = resolveDateRange({
        preset: String(preset),
        from: from ? String(from) : undefined,
        to: to ? String(to) : undefined,
      });
      if (!range.isAllTime) {
        filter.createdAt = { $gte: range.startUtc, $lte: range.endUtc };
      }
    }
    if (Object.hasOwn(ORDER_STATUS_GROUPS, group)) filter.status = { $in: ORDER_STATUS_GROUPS[group] };
    else if (status) filter.status = String(status);
    if (outstandingCod === "1") Object.assign(filter, outstandingCodFilter());
    if (paymentStatus) filter.paymentStatus = String(paymentStatus);
    if (settlementStatus) filter.settlementStatus = String(settlementStatus);
    if (returnStatus) filter.returnStatus = String(returnStatus);
    if (courier) {
      filter["courier.provider"] = new RegExp(
        String(courier).trim().replace(/[.*+?^${}()|[\]\\]/g, "\\$&"),
        "i"
      );
    }
    if (String(q).trim()) {
      const rx = new RegExp(String(q).trim().replace(/[.*+?^${}()|[\]\\]/g, "\\$&"), "i");
      filter.$or = [
        { orderNumber: rx },
        { "customer.fullName": rx },
        { "customer.phone": rx },
        { "customer.altPhone": rx },
        { "customer.city": rx },
        { "customer.district": rx },
        { "courier.consignmentId": rx },
        { "courier.trackingNumber": rx },
      ];
    }

    const safeLimit = Math.min(200, Math.max(1, Number(limit) || 50));
    const safePage = Math.max(1, Number(page) || 1);

    const wantsTotal = req.query.paginated === "1";
    const [total, list] = await Promise.all([
      wantsTotal ? Order.countDocuments(filter) : 0,
      Order.find(filter)
        .sort({ createdAt: -1 })
        .skip((safePage - 1) * safeLimit)
        .limit(safeLimit)
        .lean(),
    ]);

    const items = list.map((o) => ({ ...o, id: o._id.toString() }));
    res.setHeader("Cache-Control", "no-store");
    // Support both paginated callers (?paginated=1) and legacy array callers cleanly
    if (wantsTotal) {
      return res.json({
        items,
        total,
        page: safePage,
        limit: safeLimit,
        totalPages: Math.max(1, Math.ceil(total / safeLimit)),
      });
    }
    res.json(items);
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
    const returns = await ReturnRequest.find({ orderId: order._id })
      .sort({ createdAt: -1 })
      .lean();
    res.setHeader("Cache-Control", "no-store");
    res.json({
      ...order,
      id: order._id.toString(),
      returnRequests: returns.map((r) => ({ ...r, id: r._id.toString() })),
    });
  })
);

// ---------- Order Fulfillment, Courier, Cancellation, Failed Delivery & Pre-Ship Corrections ----------
const orderUpdateSchema = z.object({
  status: z
    .enum([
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
    ])
    .optional(),
  paymentStatus: z
    .enum(["unpaid", "partially_paid", "paid", "partially_refunded", "refunded", "mock_pending"])
    .optional(),
  notes: z.string().trim().max(1000).optional(),
  shippingMinor: z.number().int().min(0).optional(),
  refundMinor: z.number().int().min(0).optional(),
  restockOnReturn: z.boolean().optional(),
  statusNote: z.string().trim().max(300).optional(),
  customerNote: z.string().trim().max(300).optional(),
  cancellationReason: z.string().trim().max(300).optional(),
  cancellationExpenseMinor: z.number().int().min(0).optional(),
  failedDeliveryReason: z.string().trim().max(300).optional(),
  courier: z
    .object({
      provider: z.string().trim().max(80).optional(),
      consignmentId: z.string().trim().max(120).optional(),
      trackingNumber: z.string().trim().max(120).optional(),
      trackingUrl: z.string().trim().max(400).optional(),
      expectedDeliveryDate: z.string().nullable().optional(),
      forwardChargeMinor: z.number().int().min(0).optional(),
      returnChargeMinor: z.number().int().min(0).optional(),
    })
    .optional(),
  // Pre-shipment controlled customer address correction
  customerCorrection: z
    .object({
      fullName: z.string().trim().min(2).max(100).optional(),
      phone: z.string().trim().min(7).max(24).optional(),
      altPhone: z.string().trim().max(24).optional(),
      district: z.string().trim().max(80).optional(),
      area: z.string().trim().max(100).optional(),
      addressLine1: z.string().trim().min(5).max(240).optional(),
      city: z.string().trim().min(2).max(80).optional(),
    })
    .optional(),
});

router.patch(
  "/orders/:id",
  route(async (req, res) => {
    if (!mongoose.Types.ObjectId.isValid(req.params.id)) {
      return res.status(400).json({ message: "Invalid order id" });
    }
    const parsed = orderUpdateSchema.safeParse(req.body);
    if (!parsed.success) {
      return res
        .status(400)
        .json({ message: "Invalid order update payload", errors: parsed.error.flatten().fieldErrors });
    }

    const order = await Order.findById(req.params.id);
    if (!order) return res.status(404).json({ message: "Order not found" });

    const prevStatus = order.status;
    const prevPaymentStatus = order.paymentStatus;
    const nextStatus = parsed.data.status ?? order.status;
    const actorEmail = req.admin?.email || "admin";

    const transition = validateFulfillmentTransition(prevStatus, nextStatus);
    if (!transition.valid) {
      return res.status(400).json({ message: transition.message, allowed: transition.allowed });
    }

    if (parsed.data.notes !== undefined) order.notes = parsed.data.notes;

    // Pre-shipment customer/shipping corrections only allowed before shipment
    if (parsed.data.customerCorrection) {
      if (!PRE_SHIPMENT_STATUSES.has(prevStatus)) {
        return res.status(400).json({
          message: "Customer delivery details cannot be edited after the order has shipped.",
        });
      }
      Object.assign(order.customer, parsed.data.customerCorrection);
    }

    if (parsed.data.shippingMinor !== undefined) {
      if (!PRE_SHIPMENT_STATUSES.has(prevStatus) && parsed.data.shippingMinor !== order.shippingMinor) {
        return res.status(400).json({
          message: "Delivery charge can only be adjusted before shipment.",
        });
      }
      order.shippingMinor = parsed.data.shippingMinor;
      order.totalMinor = Math.max(
        0,
        (order.subtotalMinor || 0) -
          (order.discountMinor || 0) +
          order.shippingMinor +
          (order.taxMinor || 0)
      );
    }

    // Courier assignment / update
    if (parsed.data.courier) {
      order.courier = order.courier || {};
      if (parsed.data.courier.provider !== undefined) order.courier.provider = parsed.data.courier.provider;
      if (parsed.data.courier.consignmentId !== undefined)
        order.courier.consignmentId = parsed.data.courier.consignmentId;
      if (parsed.data.courier.trackingNumber !== undefined)
        order.courier.trackingNumber = parsed.data.courier.trackingNumber;
      if (parsed.data.courier.trackingUrl !== undefined)
        order.courier.trackingUrl = parsed.data.courier.trackingUrl;
      if (parsed.data.courier.expectedDeliveryDate !== undefined) {
        order.courier.expectedDeliveryDate = parsed.data.courier.expectedDeliveryDate
          ? new Date(parsed.data.courier.expectedDeliveryDate)
          : null;
      }
      if (parsed.data.courier.forwardChargeMinor !== undefined) {
        order.courier.forwardChargeMinor = parsed.data.courier.forwardChargeMinor;
      }
      if (parsed.data.courier.returnChargeMinor !== undefined) {
        order.courier.returnChargeMinor = parsed.data.courier.returnChargeMinor;
      }
      order.courier.lastSyncSource = "manual";
    }

    // 1. Confirmed timestamp
    if (prevStatus !== "confirmed" && nextStatus === "confirmed") {
      order.confirmedAt = new Date();
      order.confirmedBy = actorEmail;
    }

    // 2. Shipped -> convert reservation into physical dispatch (NEVER deduct available stock again!)
    if (nextStatus === "shipped" && order.reservationState === "reserved") {
      for (const item of order.items || []) {
        const prod = await Product.findOneAndUpdate(
          { _id: item.productId, "variants.sku": item.sku },
          { $inc: { "variants.$.reservedStock": -item.quantity } },
          { new: true }
        );
        const variant = prod?.variants?.find((v) => v.sku === item.sku);
        if (variant && variant.reservedStock < 0) {
          variant.reservedStock = 0;
          await prod.save();
        }
        await InventoryMovement.create({
          productId: item.productId,
          productName: item.productName,
          sku: item.sku,
          size: item.size,
          color: item.color,
          type: "dispatch",
          quantityDelta: 0, // available stock was already reduced at reservation
          unitCostMinor: item.unitCostMinor || 0,
          previousStock: variant?.stock ?? 0,
          newStock: variant?.stock ?? 0,
          orderId: order._id,
          orderNumber: order.orderNumber,
          note: `Dispatched via ${order.courier?.provider || "courier"} (${order.courier?.consignmentId || "manual"})`,
          actorEmail,
        }).catch(() => {});
      }
      order.reservationState = "dispatched";
      order.courier = order.courier || {};
      if (!order.courier.shippedAt) order.courier.shippedAt = new Date();
    }

    // 3. Cancellation (only pre-shipment allowed by state machine; release reservation cleanly!)
    if (prevStatus !== "cancelled" && nextStatus === "cancelled") {
      if (order.reservationState === "reserved" && !order.stockRestored) {
        for (const item of order.items || []) {
          const prod = await Product.findOneAndUpdate(
            { _id: item.productId, "variants.sku": item.sku },
            {
              $inc: {
                "variants.$.stock": item.quantity,
                "variants.$.reservedStock": -item.quantity,
              },
            },
            { new: true }
          );
          const variant = prod?.variants?.find((v) => v.sku === item.sku);
          if (variant && variant.reservedStock < 0) {
            variant.reservedStock = 0;
            await prod.save();
          }
          const newStock = variant?.stock ?? item.quantity;
          await InventoryMovement.create({
            productId: item.productId,
            productName: item.productName,
            sku: item.sku,
            size: item.size,
            color: item.color,
            type: "release",
            quantityDelta: item.quantity,
            unitCostMinor: item.unitCostMinor || 0,
            previousStock: Math.max(0, newStock - item.quantity),
            newStock,
            orderId: order._id,
            orderNumber: order.orderNumber,
            note: `Released reservation on cancellation (${parsed.data.cancellationReason || "admin cancelled"})`,
            actorEmail,
          }).catch(() => {});
        }
        order.reservationState = "released";
        order.stockRestored = true;
      }

      order.cancellation = {
        reason: parsed.data.cancellationReason || parsed.data.statusNote || "Cancelled by admin",
        cancelledAt: new Date(),
        cancelledBy: actorEmail,
        stageAtCancellation: prevStatus,
        expenseMinor: parsed.data.cancellationExpenseMinor || 0,
      };
      order.settlementStatus = "not_applicable";

      if (parsed.data.cancellationExpenseMinor > 0) {
        await upsertBusinessCourierExpense({
          referenceNumber: `CAN-${order.orderNumber}`,
          title: `Cancellation Expense — ${order.orderNumber}`,
          category: "Packaging",
          amountMinor: parsed.data.cancellationExpenseMinor,
          description: `Incurred packaging/handling expense on cancelled order ${order.orderNumber}`,
          actorEmail,
        });
      }
    }

    // 4. Failed Delivery & Return-to-Origin (NEVER auto-restores stock before physical receipt & inspection!)
    if (nextStatus === "delivery_failed") {
      order.failedDelivery = order.failedDelivery || {};
      order.failedDelivery.reason =
        parsed.data.failedDeliveryReason || parsed.data.statusNote || "Delivery failed";
      order.failedDelivery.failedAt = new Date();
      order.failedDelivery.attempts = (order.failedDelivery.attempts || 0) + 1;
      order.failedDelivery.rtoStatus = "failed";
    }
    if (nextStatus === "returning_to_origin") {
      order.failedDelivery = order.failedDelivery || {};
      order.failedDelivery.rtoStatus = "in_transit";
    }
    if (nextStatus === "returned_to_origin") {
      order.failedDelivery = order.failedDelivery || {};
      order.failedDelivery.rtoStatus = "received";
      order.failedDelivery.receivedAt = new Date();
      order.settlementStatus = "not_applicable";
    }

    // 5. Delivered -> recognize sales revenue, set settlementStatus = pending (do NOT mark settled or paid automatically!)
    if (nextStatus === "delivered") {
      if (!order.deliveredAt) order.deliveredAt = new Date();
      if (order.settlementStatus === "not_applicable") {
        order.settlementStatus = "pending";
      }
      const netIncomeMinor = Math.max(
        0,
        (order.subtotalMinor || 0) -
          (order.discountMinor || 0) +
          (order.shippingMinor || 0) -
          (order.refundMinor || 0)
      );
      await FinancialEntry.findOneAndUpdate(
        { sourceOrderId: order._id },
        {
          $setOnInsert: {
            sourceOrderId: order._id,
            entryType: "sales_income",
            title: `Order ${order.orderNumber}`,
            category: "Order Sales",
            transactionDate: order.deliveredAt,
            paymentMethod: order.paymentMethod || "cod",
            referenceNumber: order.orderNumber,
            description: `Delivered order ${order.orderNumber} (${order.customer?.fullName || "Customer"})`,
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

    if (parsed.data.paymentStatus !== undefined) {
      order.paymentStatus = parsed.data.paymentStatus;
      if (parsed.data.paymentStatus === "paid" && (order.paymentCollectedMinor || 0) === 0) {
        order.paymentCollectedMinor = order.totalMinor;
        order.paymentCollectedAt = new Date();
      }
    }

    order.status = nextStatus;
    order.settlementStatus = computeSettlementStatus(order);

    const customerMessageMap = {
      confirmed: "Your order has been confirmed by DEKOY.",
      packed: "Your order has been packed and is ready for dispatch.",
      processing: "Your order has been packed and is ready for dispatch.",
      shipped: `Your order has been shipped${order.courier?.provider ? ` via ${order.courier.provider}` : ""}.`,
      out_for_delivery: "Your parcel is out for delivery today.",
      delivered: "Your order has been delivered. Thank you for shopping with DEKOY.",
      delivery_failed: "Delivery attempt was unsuccessful. Our team will follow up.",
      returning_to_origin: "Parcel is returning to our studio.",
      returned_to_origin: "Returned parcel received at DEKOY studio.",
      partially_returned: "Partial return recorded for your order.",
      returned: "Your order return has been completed.",
      cancelled: "Your order has been cancelled.",
    };

    if (
      prevStatus !== nextStatus ||
      prevPaymentStatus !== order.paymentStatus ||
      parsed.data.statusNote
    ) {
      order.statusHistory.push({
        previousStatus: prevStatus,
        status: order.status,
        paymentStatus: order.paymentStatus,
        settlementStatus: order.settlementStatus,
        returnStatus: order.returnStatus,
        note: parsed.data.statusNote || `Updated ${prevStatus} -> ${order.status}`,
        customerNote:
          parsed.data.customerNote ||
          customerMessageMap[order.status] ||
          `Order status updated to ${order.status.replace(/_/g, " ")}.`,
        reason: parsed.data.cancellationReason || parsed.data.failedDeliveryReason || "",
        source: "admin",
        actorEmail,
        changedAt: new Date(),
      });
    }

    await order.save();
    await AuditLog.create({
      entityType: "order",
      entityId: order._id.toString(),
      action: "update_lifecycle",
      actorId: req.admin?.sub || "",
      actorEmail,
      summary: `${order.orderNumber}: ${prevStatus} -> ${order.status} (pay: ${order.paymentStatus}, sett: ${order.settlementStatus})`,
      before: { status: prevStatus, paymentStatus: prevPaymentStatus },
      after: {
        status: order.status,
        paymentStatus: order.paymentStatus,
        settlementStatus: order.settlementStatus,
      },
    }).catch(() => {});

    res.json({ ...order.toObject(), id: order._id.toString() });
  })
);

// ---------- RTO Physical Inspection (Restore Sellable Stock ONLY After Receipt & Inspection) ----------
router.post(
  "/orders/:id/inspect-rto",
  route(async (req, res) => {
    if (!mongoose.Types.ObjectId.isValid(req.params.id)) {
      return res.status(400).json({ message: "Invalid order id" });
    }
    const parsed = z
      .object({
        items: z
          .array(
            z.object({
              sku: z.string().min(1),
              condition: z.enum(["sellable", "damaged", "non_sellable"]),
            })
          )
          .min(1),
        note: z.string().trim().max(300).optional().default(""),
      })
      .safeParse(req.body);
    if (!parsed.success) return res.status(400).json({ message: "Invalid inspection payload" });

    const order = await Order.findById(req.params.id);
    if (!order) return res.status(404).json({ message: "Order not found" });
    if (order.status !== "returned_to_origin") {
      return res.status(400).json({
        message: "RTO inspection requires the order to be physically received (returned_to_origin).",
      });
    }
    if (order.stockRestored) {
      return res.status(409).json({ message: "RTO inventory inspection has already been completed." });
    }

    const actorEmail = req.admin?.email || "admin";
    const condMap = new Map(parsed.data.items.map((i) => [i.sku, i.condition]));

    for (const item of order.items || []) {
      const cond = condMap.get(item.sku) || "sellable";
      if (cond === "sellable") {
        const prod = await Product.findOneAndUpdate(
          { _id: item.productId, "variants.sku": item.sku },
          { $inc: { "variants.$.stock": item.quantity } },
          { new: true }
        );
        const variant = prod?.variants?.find((v) => v.sku === item.sku);
        const newStock = variant?.stock ?? item.quantity;
        item.restockedQty = item.quantity;
        await InventoryMovement.create({
          productId: item.productId,
          productName: item.productName,
          sku: item.sku,
          size: item.size,
          color: item.color,
          type: "return_restock",
          quantityDelta: item.quantity,
          unitCostMinor: item.unitCostMinor || 0,
          previousStock: Math.max(0, newStock - item.quantity),
          newStock,
          orderId: order._id,
          orderNumber: order.orderNumber,
          note: `RTO inspected sellable and restocked${parsed.data.note ? `: ${parsed.data.note}` : ""}`,
          actorEmail,
        }).catch(() => {});
      } else {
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
          note: `RTO inspected ${cond} — written off (not restocked)`,
          actorEmail,
        }).catch(() => {});
      }
    }

    order.stockRestored = true;
    order.failedDelivery = order.failedDelivery || {};
    order.failedDelivery.rtoStatus = "inspected";
    order.failedDelivery.inspectedAt = new Date();
    order.statusHistory.push({
      previousStatus: order.status,
      status: order.status,
      paymentStatus: order.paymentStatus,
      settlementStatus: order.settlementStatus,
      returnStatus: order.returnStatus,
      note: `RTO physical inspection completed (${parsed.data.note || "verified"})`,
      source: "admin",
      actorEmail,
    });
    await order.save();

    res.json({ ...order.toObject(), id: order._id.toString() });
  })
);

// ---------- Simplified COD Mark as Paid (No Courier Settlement Required) ----------
router.post(
  "/orders/:id/collect-payment",
  route(async (req, res) => {
    if (!mongoose.Types.ObjectId.isValid(req.params.id)) {
      return res.status(400).json({ message: "Invalid order id" });
    }
    const parsed = z
      .object({
        amountMinor: z.number().int().min(1).optional(),
        method: z.string().trim().max(40).default("cod"),
        reference: z.string().trim().max(120).optional().default(""),
        note: z.string().trim().max(300).optional().default(""),
        paidAt: z.string().optional(),
        allowDiscrepancy: z.boolean().optional().default(false),
      })
      .safeParse(req.body || {});
    if (!parsed.success) return res.status(400).json({ message: "Invalid payment details" });

    const order = await Order.findById(req.params.id);
    if (!order) return res.status(404).json({ message: "Order not found" });
    if (order.status === "cancelled" || order.status === "returned_to_origin") {
      return res.status(400).json({ message: "Cannot mark payment received on a cancelled or returned order." });
    }
    if (order.paymentStatus === "paid") {
      return res.status(409).json({ message: "This order is already marked as Paid." });
    }

    const remainingPayable = Math.max(0, (order.totalMinor || 0) - (order.paymentCollectedMinor || 0));
    if (remainingPayable <= 0) {
      return res.status(409).json({ message: "No outstanding balance remains on this order." });
    }

    const amountToRecord = parsed.data.amountMinor ?? remainingPayable;
    if (amountToRecord > remainingPayable && !parsed.data.allowDiscrepancy) {
      return res.status(400).json({
        message: `Received amount (৳${Math.round(amountToRecord / 100)}) exceeds expected payable balance (৳${Math.round(remainingPayable / 100)}). Confirm discrepancy to record.`,
        expectedMinor: remainingPayable,
        discrepancy: true,
      });
    }

    const actorEmail = req.admin?.email || "admin";
    const confirmedDate =
      parsed.data.paidAt && !Number.isNaN(Date.parse(parsed.data.paidAt))
        ? new Date(parsed.data.paidAt)
        : new Date();

    const hasDiscrepancy = amountToRecord !== remainingPayable;

    order.paymentCollectedMinor = (order.paymentCollectedMinor || 0) + amountToRecord;
    order.paymentCollectedAt = confirmedDate;
    if (parsed.data.reference) order.paymentReference = parsed.data.reference;
    order.paymentHistory.push({
      amountMinor: amountToRecord,
      method: parsed.data.method,
      reference: parsed.data.reference,
      note: parsed.data.note,
      recordedBy: actorEmail,
      recordedAt: confirmedDate,
    });

    if (hasDiscrepancy) {
      order.paymentDiscrepancy = {
        expectedMinor: remainingPayable,
        receivedMinor: amountToRecord,
        note:
          parsed.data.note ||
          `Received ৳${Math.round(amountToRecord / 100)} vs expected ৳${Math.round(remainingPayable / 100)}`,
        flaggedAt: confirmedDate,
        flaggedBy: actorEmail,
      };
    }

    order.paymentStatus = computePaymentStatus(
      order.totalMinor,
      order.paymentCollectedMinor,
      order.refundMinor
    );
    order.settlementStatus = computeSettlementStatus(order);
    order.statusHistory.push({
      previousStatus: order.status,
      status: order.status,
      paymentStatus: order.paymentStatus,
      note: hasDiscrepancy
        ? `Payment received: ৳${Math.round(amountToRecord / 100)} (Expected ৳${Math.round(remainingPayable / 100)} — discrepancy flagged)`
        : `Payment received: ৳${Math.round(amountToRecord / 100)} (Marked as Paid)`,
      customerNote:
        order.paymentStatus === "paid"
          ? "Your payment has been received. Thank you!"
          : "",
      source: "admin",
      actorEmail,
      changedAt: confirmedDate,
    });

    await order.save();
    await AuditLog.create({
      entityType: "order",
      entityId: order._id.toString(),
      action: "collect_payment",
      actorEmail,
      summary: `${order.orderNumber}: payment received ${amountToRecord} minor (${order.paymentStatus})${hasDiscrepancy ? " [discrepancy flagged]" : ""}`,
    }).catch(() => {});

    res.json({ ...order.toObject(), id: order._id.toString() });
  })
);

// ---------- Courier Settlement (Single & Batch) ----------
const settlementSchema = z.object({
  batchReference: z.string().trim().min(2).max(120),
  amountReceivedMinor: z.number().int().min(0),
  courierChargeMinor: z.number().int().min(0).default(0),
  codServiceChargeMinor: z.number().int().min(0).default(0),
  otherDeductionMinor: z.number().int().min(0).default(0),
  note: z.string().trim().max(300).optional().default(""),
  allowAdjustment: z.boolean().optional().default(false),
});

router.post(
  "/orders/:id/settlements",
  route(async (req, res) => {
    if (!mongoose.Types.ObjectId.isValid(req.params.id)) {
      return res.status(400).json({ message: "Invalid order id" });
    }
    const parsed = settlementSchema.safeParse(req.body);
    if (!parsed.success) return res.status(400).json({ message: "Invalid settlement data" });

    const order = await Order.findById(req.params.id);
    if (!order) return res.status(404).json({ message: "Order not found" });

    // Prevent duplicate settlement with identical batchReference on same order
    if ((order.settlements || []).some((s) => s.batchReference === parsed.data.batchReference)) {
      return res.status(409).json({
        message: `Settlement reference "${parsed.data.batchReference}" was already recorded for this order.`,
      });
    }

    const deductions =
      parsed.data.courierChargeMinor +
      parsed.data.codServiceChargeMinor +
      parsed.data.otherDeductionMinor;
    const collectible =
      (order.paymentCollectedMinor || 0) > 0
        ? order.paymentCollectedMinor
        : order.status === "delivered"
          ? order.totalMinor
          : 0;

    const check = validateSettlementAllocation({
      collectibleMinor: collectible,
      alreadySettledMinor: order.settledMinor,
      alreadyDeductedMinor: order.courierDeductionsMinor,
      amountReceivedMinor: parsed.data.amountReceivedMinor,
      deductionsMinor: deductions,
      allowAdjustment: parsed.data.allowAdjustment,
    });
    if (!check.valid) return res.status(400).json({ message: check.message });

    const actorEmail = req.admin?.email || "admin";
    order.settlements.push({
      batchReference: parsed.data.batchReference,
      amountReceivedMinor: parsed.data.amountReceivedMinor,
      courierChargeMinor: parsed.data.courierChargeMinor,
      codServiceChargeMinor: parsed.data.codServiceChargeMinor,
      otherDeductionMinor: parsed.data.otherDeductionMinor,
      note: parsed.data.note,
      settledAt: new Date(),
      recordedBy: actorEmail,
    });
    order.settledMinor = (order.settledMinor || 0) + parsed.data.amountReceivedMinor;
    order.courierDeductionsMinor = (order.courierDeductionsMinor || 0) + deductions;
    order.settlementStatus = computeSettlementStatus(order);
    order.statusHistory.push({
      previousStatus: order.status,
      status: order.status,
      paymentStatus: order.paymentStatus,
      settlementStatus: order.settlementStatus,
      note: `Courier settlement (${parsed.data.batchReference}): received ৳${Math.round(parsed.data.amountReceivedMinor / 100)}, deductions ৳${Math.round(deductions / 100)}`,
      source: "admin",
      actorEmail,
    });
    await order.save();

    // Auto-log verified courier & COD charges as business-funded operating expenses (NEVER shareholder personal!)
    // Uses the canonical FWD-<orderNumber> reference so settled delivery deductions replace any earlier
    // estimated forward charge instead of double-counting the same courier delivery expense.
    if (parsed.data.courierChargeMinor > 0) {
      await upsertBusinessCourierExpense({
        referenceNumber: `FWD-${order.orderNumber}`,
        title: `Courier Delivery Charge — ${order.orderNumber}`,
        category: "Courier & Delivery",
        amountMinor: parsed.data.courierChargeMinor,
        description: `Verified delivery charge deducted in courier settlement ${parsed.data.batchReference}`,
        actorEmail,
      });
    }
    if (parsed.data.codServiceChargeMinor > 0) {
      await upsertBusinessCourierExpense({
        referenceNumber: `SETT-COD-${order.orderNumber}-${parsed.data.batchReference}`,
        title: `COD Service Charge — ${order.orderNumber}`,
        category: "Payment Processing Fees",
        amountMinor: parsed.data.codServiceChargeMinor,
        description: `COD fee deducted in settlement ${parsed.data.batchReference}`,
        actorEmail,
      });
    }

    await AuditLog.create({
      entityType: "order",
      entityId: order._id.toString(),
      action: "courier_settlement",
      actorEmail,
      summary: `${order.orderNumber}: settled ${parsed.data.amountReceivedMinor} minor (${order.settlementStatus})`,
    }).catch(() => {});

    res.json({ ...order.toObject(), id: order._id.toString() });
  })
);

// ---------- Customer Refunds (Only on Collected Payments!) ----------
router.post(
  "/orders/:id/refunds",
  route(async (req, res) => {
    if (!mongoose.Types.ObjectId.isValid(req.params.id)) {
      return res.status(400).json({ message: "Invalid order id" });
    }
    const parsed = z
      .object({
        amountMinor: z.number().int().min(1),
        method: z.enum(["cash", "bkash", "nagad", "bank", "other"]).default("bkash"),
        reference: z.string().trim().max(120).optional().default(""),
        reason: z.string().trim().max(300).optional().default("Customer refund"),
        refundDate: z.string().optional(),
      })
      .safeParse(req.body);
    if (!parsed.success) return res.status(400).json({ message: "Invalid refund details" });

    const order = await Order.findById(req.params.id);
    if (!order) return res.status(404).json({ message: "Order not found" });

    const collected =
      (order.paymentCollectedMinor || 0) > 0
        ? order.paymentCollectedMinor
        : order.paymentStatus === "paid"
          ? order.totalMinor
          : 0;

    const check = validateRefundRequest({
      paymentCollectedMinor: collected,
      alreadyRefundedMinor: order.refundMinor || 0,
      requestedRefundMinor: parsed.data.amountMinor,
    });
    if (!check.valid) return res.status(400).json({ message: check.message });

    const actorEmail = req.admin?.email || "admin";
    const refundAt =
      parsed.data.refundDate && !Number.isNaN(Date.parse(parsed.data.refundDate))
        ? new Date(parsed.data.refundDate)
        : new Date();

    order.refunds.push({
      amountMinor: parsed.data.amountMinor,
      method: parsed.data.method,
      reference: parsed.data.reference,
      reason: parsed.data.reason || "Customer refund",
      status: "completed",
      refundedAt: refundAt,
      recordedBy: actorEmail,
    });
    order.refundMinor = (order.refundMinor || 0) + parsed.data.amountMinor;
    order.paymentStatus = computePaymentStatus(order.totalMinor, collected, order.refundMinor);
    order.statusHistory.push({
      previousStatus: order.status,
      status: order.status,
      paymentStatus: order.paymentStatus,
      note: `Refund completed: ৳${Math.round(parsed.data.amountMinor / 100)} via ${parsed.data.method}${parsed.data.reason ? ` (${parsed.data.reason})` : ""}`,
      customerNote: `Refund of ৳${Math.round(parsed.data.amountMinor / 100)} processed via ${parsed.data.method}.`,
      source: "admin",
      actorEmail,
      changedAt: refundAt,
    });
    await order.save();

    // Update order-derived sales_income entry cleanly
    const netIncomeMinor = Math.max(
      0,
      (order.subtotalMinor || 0) -
        (order.discountMinor || 0) +
        (order.shippingMinor || 0) -
        (order.refundMinor || 0)
    );
    await FinancialEntry.updateOne(
      { sourceOrderId: order._id },
      { $set: { amountMinor: netIncomeMinor } }
    ).catch(() => {});

    await AuditLog.create({
      entityType: "order",
      entityId: order._id.toString(),
      action: "refund",
      actorEmail,
      summary: `${order.orderNumber}: refunded ${parsed.data.amountMinor} minor via ${parsed.data.method}`,
    }).catch(() => {});

    res.json({ ...order.toObject(), id: order._id.toString() });
  })
);

// ---------- Simplified Guided Cancel Order (Pre-Shipment Only) ----------
const quickCancelSchema = z.object({
  reason: z.string().trim().min(2, "Cancellation reason is required").max(300),
});

router.post(
  "/orders/:id/quick-cancel",
  route(async (req, res) => {
    if (!mongoose.Types.ObjectId.isValid(req.params.id)) {
      return res.status(400).json({ message: "Invalid order id" });
    }
    const parsed = quickCancelSchema.safeParse(req.body || {});
    if (!parsed.success) {
      return res.status(400).json({ message: "Please provide a cancellation reason." });
    }

    const order = await Order.findById(req.params.id);
    if (!order) return res.status(404).json({ message: "Order not found" });

    if (order.status === "cancelled") {
      return res.status(400).json({ message: "This order is already cancelled." });
    }
    if (!PRE_SHIPMENT_STATUSES.has(order.status)) {
      return res.status(400).json({
        message:
          "This order has already shipped. Use Mark as Returned after physical receipt instead of cancelling.",
      });
    }

    const prevStatus = order.status;
    const actorEmail = req.admin?.email || "admin";
    let restockedUnits = 0;

    // 1. Release reserved inventory exactly once
    if (order.reservationState === "reserved" && !order.stockRestored) {
      for (const item of order.items || []) {
        const prod = await Product.findOneAndUpdate(
          { _id: item.productId, "variants.sku": item.sku },
          {
            $inc: {
              "variants.$.stock": item.quantity,
              "variants.$.reservedStock": -item.quantity,
            },
          },
          { new: true }
        );
        const variant = prod?.variants?.find((v) => v.sku === item.sku);
        if (variant && variant.reservedStock < 0) {
          variant.reservedStock = 0;
          await prod.save();
        }
        const newStock = variant?.stock ?? item.quantity;
        restockedUnits += item.quantity;
        await InventoryMovement.create({
          productId: item.productId,
          productName: item.productName,
          sku: item.sku,
          size: item.size,
          color: item.color,
          type: "release",
          quantityDelta: item.quantity,
          unitCostMinor: item.unitCostMinor || 0,
          previousStock: Math.max(0, newStock - item.quantity),
          newStock,
          orderId: order._id,
          orderNumber: order.orderNumber,
          note: `Released reservation on order cancellation (${parsed.data.reason})`,
          actorEmail,
        }).catch(() => {});
      }
      order.reservationState = "released";
      order.stockRestored = true;
    }

    // 2. Preserve accurate payment status — NEVER mark an unpaid cancelled order as Refunded!
    order.paymentStatus = computePaymentStatus(
      order.totalMinor,
      order.paymentCollectedMinor,
      order.refundMinor
    );
    order.settlementStatus = "not_applicable";

    // 3. Finalize cancellation state & timeline
    order.status = "cancelled";
    order.returnStatus = "none";
    order.cancellation = {
      reason: parsed.data.reason,
      cancelledAt: new Date(),
      cancelledBy: actorEmail,
      stageAtCancellation: prevStatus,
      expenseMinor: 0,
    };
    order.statusHistory.push({
      previousStatus: prevStatus,
      status: "cancelled",
      paymentStatus: order.paymentStatus,
      note: `Order cancelled (${parsed.data.reason}). Released ${restockedUnits} reserved unit(s).`,
      customerNote: "Your order has been cancelled.",
      reason: parsed.data.reason,
      source: "admin",
      actorEmail,
      changedAt: new Date(),
    });
    await order.save();

    await AuditLog.create({
      entityType: "order",
      entityId: order._id.toString(),
      action: "quick_cancel",
      actorEmail,
      summary: `${order.orderNumber}: cancelled before shipment (released ${restockedUnits} units)`,
    }).catch(() => {});

    res.json({
      ...order.toObject(),
      id: order._id.toString(),
      summary: { restockedUnits },
    });
  })
);

// ---------- Simplified Return / RTO Processing (Physical Receipt + Per-Item Sellable/Damaged Inspection) ----------
const quickReturnSchema = z.object({
  reason: z.string().trim().min(2).max(300).default("Customer returned order"),
  physicallyReceived: z.boolean().default(true),
  condition: z.enum(["sellable", "damaged", "good"]).optional().default("sellable"),
  items: z
    .array(
      z.object({
        sku: z.string().min(1),
        quantity: z.number().int().min(1),
        condition: z.enum(["sellable", "damaged", "good"]),
      })
    )
    .optional(),
  note: z.string().trim().max(400).optional().default(""),
});

router.post(
  "/orders/:id/quick-return",
  route(async (req, res) => {
    if (!mongoose.Types.ObjectId.isValid(req.params.id)) {
      return res.status(400).json({ message: "Invalid order id" });
    }
    const parsed = quickReturnSchema.safeParse(req.body || {});
    if (!parsed.success) {
      return res.status(400).json({ message: "Invalid return details" });
    }
    if (!parsed.data.physicallyReceived) {
      return res.status(400).json({
        message: "Items cannot be restocked until physical receipt is confirmed.",
      });
    }

    const order = await Order.findById(req.params.id);
    if (!order) return res.status(404).json({ message: "Order not found" });

    if (order.status === "cancelled") {
      return res.status(400).json({ message: "Cancelled orders cannot be returned." });
    }
    if (order.status === "returned" || order.status === "returned_to_origin") {
      return res.status(400).json({ message: "Return is already completed for this order." });
    }
    if (PRE_SHIPMENT_STATUSES.has(order.status)) {
      return res.status(400).json({
        message: "This order has not shipped yet. Use Cancel Order instead.",
      });
    }

    const prevStatus = order.status;
    const actorEmail = req.admin?.email || "admin";
    const isPostDelivery = prevStatus === "delivered" || prevStatus === "partially_returned";

    // Resolve requested items (supports both partial per-item returns and full order returns)
    const requestedMap = new Map();
    if (Array.isArray(parsed.data.items) && parsed.data.items.length > 0) {
      for (const reqIt of parsed.data.items) {
        requestedMap.set(reqIt.sku, {
          quantity: reqIt.quantity,
          condition: reqIt.condition === "good" ? "sellable" : reqIt.condition,
        });
      }
    } else {
      const defaultCond = parsed.data.condition === "good" ? "sellable" : parsed.data.condition;
      for (const item of order.items || []) {
        const rem = Math.max(0, (item.quantity || 0) - (item.returnedQty || 0));
        if (rem > 0) requestedMap.set(item.sku, { quantity: rem, condition: defaultCond });
      }
    }

    let restockedUnits = 0;
    let damagedUnits = 0;
    const returnItems = [];

    for (const item of order.items || []) {
      const reqEntry = requestedMap.get(item.sku);
      if (!reqEntry) continue;

      const remainingQty = Math.max(0, (item.quantity || 0) - (item.returnedQty || 0));
      const qtyToReturn = Math.min(remainingQty, reqEntry.quantity);
      if (qtyToReturn <= 0) continue;

      const isSellable = reqEntry.condition === "sellable";
      returnItems.push({
        productId: item.productId,
        productName: item.productName,
        sku: item.sku,
        size: item.size,
        color: item.color,
        quantity: qtyToReturn,
        unitPriceMinor: item.unitPriceMinor,
        unitCostMinor: item.unitCostMinor || 0,
        condition: isSellable ? "sellable" : "damaged",
        restockedQty: isSellable ? qtyToReturn : 0,
        inspectedAt: new Date(),
        inspectedBy: actorEmail,
      });

      if (isSellable) {
        const incUpdate =
          order.reservationState === "reserved"
            ? { "variants.$.stock": qtyToReturn, "variants.$.reservedStock": -qtyToReturn }
            : { "variants.$.stock": qtyToReturn };
        const prod = await Product.findOneAndUpdate(
          { _id: item.productId, "variants.sku": item.sku },
          { $inc: incUpdate },
          { new: true }
        );
        const variant = prod?.variants?.find((v) => v.sku === item.sku);
        if (variant && variant.reservedStock < 0) {
          variant.reservedStock = 0;
          await prod.save();
        }
        const newStock = variant?.stock ?? qtyToReturn;
        restockedUnits += qtyToReturn;
        item.returnedQty = (item.returnedQty || 0) + qtyToReturn;
        item.restockedQty = (item.restockedQty || 0) + qtyToReturn;

        await InventoryMovement.create({
          productId: item.productId,
          productName: item.productName,
          sku: item.sku,
          size: item.size,
          color: item.color,
          type: "return_restock",
          quantityDelta: qtyToReturn,
          unitCostMinor: item.unitCostMinor || 0,
          previousStock: Math.max(0, newStock - qtyToReturn),
          newStock,
          orderId: order._id,
          orderNumber: order.orderNumber,
          note: `Physically received & inspected sellable — restocked (${parsed.data.reason})`,
          actorEmail,
        }).catch(() => {});
      } else {
        if (order.reservationState === "reserved") {
          const prod = await Product.findOneAndUpdate(
            { _id: item.productId, "variants.sku": item.sku },
            { $inc: { "variants.$.reservedStock": -qtyToReturn } },
            { new: true }
          );
          const variant = prod?.variants?.find((v) => v.sku === item.sku);
          if (variant && variant.reservedStock < 0) {
            variant.reservedStock = 0;
            await prod.save();
          }
        }
        damagedUnits += qtyToReturn;
        item.returnedQty = (item.returnedQty || 0) + qtyToReturn;
        // Damaged items are NEVER added back to available stock!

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
          note: `Physically received damaged — not restocked (${parsed.data.reason})`,
          actorEmail,
        }).catch(() => {});
      }
    }

    if (returnItems.length === 0) {
      return res.status(400).json({ message: "No eligible items remaining to return." });
    }

    const totalOrderedQty = (order.items || []).reduce((s, i) => s + (i.quantity || 0), 0);
    const totalReturnedQty = (order.items || []).reduce((s, i) => s + (i.returnedQty || 0), 0);
    const allItemsReturned = totalReturnedQty >= totalOrderedQty;

    const targetStatus = !isPostDelivery
      ? "returned_to_origin"
      : allItemsReturned
        ? "returned"
        : "partially_returned";

    if (allItemsReturned) {
      order.stockRestored = true;
      order.reservationState = "released";
    }

    // Do NOT auto-mark a return as refunded before the refund actually happens!
    order.paymentStatus = computePaymentStatus(
      order.totalMinor,
      order.paymentCollectedMinor,
      order.refundMinor
    );
    if (!isPostDelivery) {
      order.settlementStatus = "not_applicable";
      order.failedDelivery = order.failedDelivery || {};
      order.failedDelivery.rtoStatus = "inspected";
      order.failedDelivery.receivedAt = new Date();
      order.failedDelivery.inspectedAt = new Date();
    }

    const returnNumber = await nextReturnNumber();
    await ReturnRequest.create({
      returnNumber,
      orderId: order._id,
      orderNumber: order.orderNumber,
      type: "return",
      status: "completed",
      reason: parsed.data.reason,
      items: returnItems,
      internalNotes: parsed.data.note,
      receivedAt: new Date(),
      createdBy: actorEmail,
      statusHistory: [
        {
          previousStatus: "",
          status: "completed",
          note: `Return received & inspected (${restockedUnits} sellable restocked, ${damagedUnits} damaged).`,
          actorEmail,
        },
      ],
    }).catch(() => {});

    order.status = targetStatus;
    order.returnStatus = "completed";
    order.statusHistory.push({
      previousStatus: prevStatus,
      status: targetStatus,
      paymentStatus: order.paymentStatus,
      returnStatus: "completed",
      note: `Return ${returnNumber} received & inspected (${parsed.data.reason}). ${restockedUnits > 0 ? `Restocked ${restockedUnits} sellable unit(s). ` : ""}${damagedUnits > 0 ? `${damagedUnits} damaged unit(s) not restocked.` : ""}`.trim(),
      customerNote: allItemsReturned
        ? "Your returned order has been received and processed."
        : "Your partial return has been received and processed.",
      source: "admin",
      actorEmail,
      changedAt: new Date(),
    });
    await order.save();

    await AuditLog.create({
      entityType: "order",
      entityId: order._id.toString(),
      action: "quick_return",
      actorEmail,
      summary: `${order.orderNumber}: ${targetStatus} (${restockedUnits} restocked, ${damagedUnits} damaged)`,
    }).catch(() => {});

    res.json({
      ...order.toObject(),
      id: order._id.toString(),
      summary: {
        returnNumber,
        targetStatus,
        restockedUnits,
        damagedUnits,
      },
    });
  })
);

// ---------- Dedicated Returns & Exchanges Management ----------
router.get(
  "/returns",
  route(async (req, res) => {
    const { status = "", q = "" } = req.query;
    const filter = {};
    if (status === "open") filter.status = { $in: PENDING_RETURN_STATUSES };
    else if (status) filter.status = String(status);
    if (String(q).trim()) {
      const rx = new RegExp(String(q).trim().replace(/[.*+?^${}()|[\]\\]/g, "\\$&"), "i");
      filter.$or = [{ returnNumber: rx }, { orderNumber: rx }, { reason: rx }];
    }
    const list = await ReturnRequest.find(filter).sort({ createdAt: -1 }).limit(150).lean();
    res.setHeader("Cache-Control", "no-store");
    res.json(list.map((r) => ({ ...r, id: r._id.toString() })));
  })
);

router.post(
  "/returns",
  route(async (req, res) => {
    const parsed = z
      .object({
        orderId: z.string().min(1),
        type: z.enum(["return", "exchange"]).default("return"),
        reason: z.string().trim().min(2).max(300),
        images: z.array(z.string().trim()).optional().default([]),
        internalNotes: z.string().trim().max(500).optional().default(""),
        returnCourier: z.string().trim().max(80).optional().default(""),
        returnTrackingNumber: z.string().trim().max(120).optional().default(""),
        returnCourierChargeMinor: z.number().int().min(0).optional().default(0),
        items: z
          .array(
            z.object({
              sku: z.string().min(1),
              quantity: z.number().int().min(1),
              replacementSku: z.string().trim().optional().default(""),
            })
          )
          .min(1),
      })
      .safeParse(req.body);
    if (!parsed.success) {
      return res.status(400).json({ message: "Invalid return request payload" });
    }
    if (!mongoose.Types.ObjectId.isValid(parsed.data.orderId)) {
      return res.status(400).json({ message: "Invalid orderId" });
    }

    const order = await Order.findById(parsed.data.orderId);
    if (!order) return res.status(404).json({ message: "Order not found" });
    if (order.status !== "delivered" && order.status !== "partially_returned") {
      return res.status(400).json({
        message: "Returns can only be created for delivered orders.",
      });
    }

    // Validate return quantities do not exceed originally purchased minus already returned/open requests
    const openReturns = await ReturnRequest.find({
      orderId: order._id,
      status: { $nin: ["rejected"] },
    }).lean();
    const alreadyClaimedBySku = new Map();
    for (const r of openReturns) {
      for (const it of r.items || []) {
        alreadyClaimedBySku.set(it.sku, (alreadyClaimedBySku.get(it.sku) || 0) + it.quantity);
      }
    }

    const returnItems = [];
    for (const reqItem of parsed.data.items) {
      const orig = (order.items || []).find((i) => i.sku === reqItem.sku);
      if (!orig) {
        return res.status(400).json({ message: `SKU ${reqItem.sku} is not part of this order.` });
      }
      const remainingQty = orig.quantity - (alreadyClaimedBySku.get(reqItem.sku) || 0);
      if (reqItem.quantity > remainingQty) {
        return res.status(400).json({
          message: `Cannot return ${reqItem.quantity} × ${orig.productName} (${reqItem.sku}); only ${remainingQty} eligible.`,
        });
      }

      let priceDiffMinor = 0;
      if (parsed.data.type === "exchange" && reqItem.replacementSku) {
        const prod = await Product.findById(orig.productId).lean();
        const repVar = prod?.variants?.find((v) => v.sku === reqItem.replacementSku);
        if (!repVar || repVar.stock < reqItem.quantity) {
          return res.status(409).json({
            message: `Replacement variant ${reqItem.replacementSku} does not have enough stock.`,
          });
        }
        const repPrice = repVar.priceOverrideMinor ?? prod.priceMinor;
        priceDiffMinor = (repPrice - orig.unitPriceMinor) * reqItem.quantity;
      }

      returnItems.push({
        productId: orig.productId,
        productName: orig.productName,
        sku: orig.sku,
        size: orig.size,
        color: orig.color,
        quantity: reqItem.quantity,
        unitPriceMinor: orig.unitPriceMinor,
        unitCostMinor: orig.unitCostMinor || 0,
        condition: "pending",
        restockedQty: 0,
        replacementSku: reqItem.replacementSku || "",
        priceDiffMinor,
      });
    }

    const actorEmail = req.admin?.email || "admin";
    const returnNumber = await nextReturnNumber();
    const created = await ReturnRequest.create({
      returnNumber,
      orderId: order._id,
      orderNumber: order.orderNumber,
      type: parsed.data.type,
      status: "requested",
      reason: parsed.data.reason,
      images: parsed.data.images,
      items: returnItems,
      returnCourier: parsed.data.returnCourier,
      returnTrackingNumber: parsed.data.returnTrackingNumber,
      returnCourierChargeMinor: parsed.data.returnCourierChargeMinor,
      internalNotes: parsed.data.internalNotes,
      createdBy: actorEmail,
      statusHistory: [
        {
          previousStatus: "",
          status: "requested",
          note: `${parsed.data.type} requested (${parsed.data.reason})`,
          actorEmail,
        },
      ],
    });

    // Update order returnStatus ONLY — NEVER restore stock when merely requested!
    order.returnStatus = "requested";
    order.statusHistory.push({
      previousStatus: order.status,
      status: order.status,
      returnStatus: "requested",
      note: `${returnNumber} created (${parsed.data.type})`,
      customerNote: "Your return/exchange request has been logged.",
      source: "admin",
      actorEmail,
    });
    await order.save();

    res.status(201).json({ ...created.toObject(), id: created._id.toString() });
  })
);

router.patch(
  "/returns/:id",
  route(async (req, res) => {
    if (!mongoose.Types.ObjectId.isValid(req.params.id)) {
      return res.status(400).json({ message: "Invalid return id" });
    }
    const parsed = z
      .object({
        status: z
          .enum(["requested", "approved", "rejected", "in_transit", "received", "under_inspection", "completed"])
          .optional(),
        returnCourier: z.string().trim().max(80).optional(),
        returnTrackingNumber: z.string().trim().max(120).optional(),
        returnCourierChargeMinor: z.number().int().min(0).optional(),
        internalNotes: z.string().trim().max(500).optional(),
        note: z.string().trim().max(300).optional(),
      })
      .safeParse(req.body);
    if (!parsed.success) return res.status(400).json({ message: "Invalid return update" });

    const ret = await ReturnRequest.findById(req.params.id);
    if (!ret) return res.status(404).json({ message: "Return request not found" });

    const prevStatus = ret.status;
    const nextStatus = parsed.data.status ?? ret.status;
    const check = validateReturnTransition(prevStatus, nextStatus);
    if (!check.valid) return res.status(400).json({ message: check.message });

    const actorEmail = req.admin?.email || "admin";
    if (parsed.data.returnCourier !== undefined) ret.returnCourier = parsed.data.returnCourier;
    if (parsed.data.returnTrackingNumber !== undefined)
      ret.returnTrackingNumber = parsed.data.returnTrackingNumber;
    if (parsed.data.returnCourierChargeMinor !== undefined)
      ret.returnCourierChargeMinor = parsed.data.returnCourierChargeMinor;
    if (parsed.data.internalNotes !== undefined) ret.internalNotes = parsed.data.internalNotes;

    if (nextStatus === "received" && !ret.receivedAt) {
      ret.receivedAt = new Date();
    }

    ret.status = nextStatus;
    if (prevStatus !== nextStatus || parsed.data.note) {
      ret.statusHistory.push({
        previousStatus: prevStatus,
        status: nextStatus,
        note: parsed.data.note || `Status changed to ${nextStatus}`,
        actorEmail,
      });
    }
    await ret.save();

    await Order.updateOne({ _id: ret.orderId }, { $set: { returnStatus: nextStatus } }).catch(() => {});

    res.json({ ...ret.toObject(), id: ret._id.toString() });
  })
);

// ---------- Return Physical Inspection & Inventory Restocking / Write-off ----------
router.post(
  "/returns/:id/inspect",
  route(async (req, res) => {
    if (!mongoose.Types.ObjectId.isValid(req.params.id)) {
      return res.status(400).json({ message: "Invalid return id" });
    }
    const parsed = z
      .object({
        items: z
          .array(
            z.object({
              sku: z.string().min(1),
              condition: z.enum(["sellable", "damaged", "non_sellable", "requires_inspection"]),
            })
          )
          .min(1),
        completeReturn: z.boolean().optional().default(true),
        note: z.string().trim().max(300).optional().default(""),
      })
      .safeParse(req.body);
    if (!parsed.success) return res.status(400).json({ message: "Invalid inspection payload" });

    const ret = await ReturnRequest.findById(req.params.id);
    if (!ret) return res.status(404).json({ message: "Return request not found" });
    if (!["received", "under_inspection"].includes(ret.status)) {
      return res.status(400).json({
        message: "Returned items can only be inspected after physical receipt (status: received or under_inspection).",
      });
    }

    const order = await Order.findById(ret.orderId);
    if (!order) return res.status(404).json({ message: "Linked order not found" });

    const actorEmail = req.admin?.email || "admin";
    const condMap = new Map(parsed.data.items.map((i) => [i.sku, i.condition]));

    for (const rItem of ret.items) {
      const cond = condMap.get(rItem.sku) || rItem.condition;
      rItem.condition = cond;
      rItem.inspectedAt = new Date();
      rItem.inspectedBy = actorEmail;

      const origItem = (order.items || []).find((o) => o.sku === rItem.sku);

      // Idempotent restock: restore ONLY if sellable AND not already restocked
      if (cond === "sellable" && (rItem.restockedQty || 0) < rItem.quantity) {
        const toRestock = rItem.quantity - (rItem.restockedQty || 0);
        rItem.restockedQty = rItem.quantity;

        const prod = await Product.findOneAndUpdate(
          { _id: rItem.productId, "variants.sku": rItem.sku },
          { $inc: { "variants.$.stock": toRestock } },
          { new: true }
        );
        const variant = prod?.variants?.find((v) => v.sku === rItem.sku);
        const newStock = variant?.stock ?? toRestock;

        if (origItem) {
          origItem.returnedQty = Math.min(origItem.quantity, (origItem.returnedQty || 0) + toRestock);
          origItem.restockedQty = Math.min(origItem.quantity, (origItem.restockedQty || 0) + toRestock);
        }

        await InventoryMovement.create({
          productId: rItem.productId,
          productName: rItem.productName,
          sku: rItem.sku,
          size: rItem.size,
          color: rItem.color,
          type: "return_restock",
          quantityDelta: toRestock,
          unitCostMinor: rItem.unitCostMinor || 0,
          previousStock: Math.max(0, newStock - toRestock),
          newStock,
          orderId: order._id,
          orderNumber: `${order.orderNumber} / ${ret.returnNumber}`,
          note: `Inspected sellable and restocked`,
          actorEmail,
        }).catch(() => {});
      } else if (cond === "damaged" || cond === "non_sellable") {
        if (origItem) {
          origItem.returnedQty = Math.min(
            origItem.quantity,
            (origItem.returnedQty || 0) + rItem.quantity
          );
          // Do NOT increment restockedQty -> COGS stays accounted as inventory loss without double counting!
        }
        await InventoryMovement.create({
          productId: rItem.productId,
          productName: rItem.productName,
          sku: rItem.sku,
          size: rItem.size,
          color: rItem.color,
          type: "damaged",
          quantityDelta: 0,
          unitCostMinor: rItem.unitCostMinor || 0,
          previousStock: 0,
          newStock: 0,
          orderId: order._id,
          orderNumber: `${order.orderNumber} / ${ret.returnNumber}`,
          note: `Inspected ${cond} — separated from sellable stock`,
          actorEmail,
        }).catch(() => {});
      }
    }

    const allResolved = ret.items.every(
      (i) => i.condition === "sellable" || i.condition === "damaged" || i.condition === "non_sellable"
    );
    const prevRetStatus = ret.status;
    ret.inspectedAt = new Date();
    ret.status = parsed.data.completeReturn && allResolved ? "completed" : "under_inspection";
    ret.statusHistory.push({
      previousStatus: prevRetStatus,
      status: ret.status,
      note: `Inspection recorded (${parsed.data.note || ret.status})`,
      actorEmail,
    });
    await ret.save();

    // Update order fulfillment status (partially_returned vs returned)
    const totalPurchased = (order.items || []).reduce((s, i) => s + (i.quantity || 0), 0);
    const totalReturned = (order.items || []).reduce((s, i) => s + (i.returnedQty || 0), 0);
    if (totalReturned > 0) {
      order.status = totalReturned >= totalPurchased ? "returned" : "partially_returned";
    }
    order.returnStatus = ret.status;
    order.statusHistory.push({
      previousStatus: order.status,
      status: order.status,
      returnStatus: ret.status,
      note: `${ret.returnNumber} inspected (${ret.status})`,
      source: "admin",
      actorEmail,
    });
    await order.save();

    res.json({
      returnRequest: { ...ret.toObject(), id: ret._id.toString() },
      order: { ...order.toObject(), id: order._id.toString() },
    });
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
    let totalReservedUnits = 0;
    let totalValuationMinor = 0;
    let lowStockCount = 0;
    let outOfStockCount = 0;

    for (const p of products) {
      const threshold = p.lowStockThreshold ?? globalLowThreshold;
      for (const v of p.variants || []) {
        const unitCostMinor = v.costPriceMinor ?? p.costPriceMinor ?? 0;
        const stock = v.stock || 0;
        const reservedStock = v.reservedStock || 0;
        const physicalStock = stock + reservedStock;
        const valuationMinor = physicalStock * unitCostMinor;
        totalUnits += stock;
        totalReservedUnits += reservedStock;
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
          reservedStock,
          physicalStock,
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
        totalReservedUnits,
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
    const list = await InventoryMovement.find({}).sort({ createdAt: -1 }).limit(120).lean();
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
    const effectiveDelta = type === "damaged" ? -Math.abs(quantityDelta) : quantityDelta;
    const newStock = previousStock + effectiveDelta;
    if (newStock < 0) {
      return res.status(400).json({ message: "Adjustment would result in negative stock." });
    }

    const currentCost = variant.costPriceMinor ?? product.costPriceMinor ?? 0;
    let nextCost = currentCost;

    if (type === "addition" && effectiveDelta > 0 && unitCostMinor !== undefined) {
      nextCost = calculateWeightedAverageCost(
        previousStock + (variant.reservedStock || 0),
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

    if (type === "addition" && effectiveDelta > 0 && recordPurchaseExpense) {
      const purchaseAmount = effectiveDelta * (unitCostMinor ?? currentCost);
      if (purchaseAmount > 0) {
        await FinancialEntry.create({
          entryType: "inventory_purchase",
          title: `Stock Addition: ${product.name}`,
          category: "Inventory Restock",
          amountMinor: purchaseAmount,
          transactionDate: new Date(),
          paymentMethod: "cash",
          fundingSource: "business_fund",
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
