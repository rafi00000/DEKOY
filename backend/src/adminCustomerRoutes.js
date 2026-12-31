/**
 * DEKOY Admin Customer Management Routes (/admin/customers)
 * Protected by requireAdminAuth in index.js.
 *
 * Security & Privacy:
 * - NEVER exposes customer passwordHash or session tokens.
 * - Suspension revokes active customer sessions WITHOUT cancelling orders or erasing historical data.
 * - Logs sensitive admin status changes in AuditLog.
 */

const express = require("express");
const mongoose = require("mongoose");
const { z } = require("zod");
const {
  AuditLog,
  Customer,
  CustomerSession,
  Order,
  ReturnRequest,
} = require("./models");
const { sanitizeCustomerProfile } = require("./customerAuthEngine");

const router = express.Router();
const route = (fn) => (req, res, next) => Promise.resolve(fn(req, res, next)).catch(next);

// GET /admin/customers — searchable, filterable customer list with real order & spend aggregates
router.get(
  "/",
  route(async (req, res) => {
    const q = String(req.query.q || "").trim();
    const status = String(req.query.status || "all").toLowerCase();
    const verified = String(req.query.verified || "all").toLowerCase();
    const page = Math.max(1, Number(req.query.page) || 1);
    const limit = Math.min(50, Math.max(10, Number(req.query.limit) || 20));

    const filter = {};
    if (status !== "all" && ["active", "suspended", "deleted"].includes(status)) {
      filter.status = status;
    }
    if (verified === "verified") filter.emailVerified = true;
    if (verified === "unverified") filter.emailVerified = false;
    if (q) {
      const rx = new RegExp(q.replace(/[.*+?^${}()|[\]\\]/g, "\\$&"), "i");
      filter.$or = [
        { fullName: rx },
        { email: rx },
        { phone: rx },
        { customerCode: rx },
      ];
    }

    const [customers, total] = await Promise.all([
      Customer.find(filter)
        .select("-passwordHash")
        .sort({ createdAt: -1 })
        .skip((page - 1) * limit)
        .limit(limit)
        .lean(),
      Customer.countDocuments(filter),
    ]);

    const customerIds = customers.map((c) => c._id);
    const [orderAgg, returnAgg] = customerIds.length
      ? await Promise.all([
          Order.aggregate([
            { $match: { customerId: { $in: customerIds } } },
            {
              $group: {
                _id: "$customerId",
                orderCount: { $sum: 1 },
                deliveredCount: {
                  $sum: { $cond: [{ $eq: ["$status", "delivered"] }, 1, 0] },
                },
                completedValueMinor: {
                  $sum: {
                    $cond: [
                      { $eq: ["$status", "delivered"] },
                      {
                        $max: [
                          0,
                          { $subtract: ["$totalMinor", { $ifNull: ["$refundMinor", 0] }] },
                        ],
                      },
                      0,
                    ],
                  },
                },
                lastOrderAt: { $max: "$createdAt" },
              },
            },
          ]),
          ReturnRequest.aggregate([
            { $match: { customerId: { $in: customerIds } } },
            { $group: { _id: "$customerId", returnCount: { $sum: 1 } } },
          ]),
        ])
      : [[], []];

    const orderStats = new Map(orderAgg.map((a) => [String(a._id), a]));
    const returnStats = new Map(returnAgg.map((a) => [String(a._id), a.returnCount]));

    const rows = customers.map((c) => {
      const id = c._id.toString();
      const st = orderStats.get(id);
      return {
        ...sanitizeCustomerProfile(c),
        suspendedAt: c.suspendedAt || null,
        suspensionReason: c.suspensionReason || "",
        orderCount: st?.orderCount || 0,
        deliveredCount: st?.deliveredCount || 0,
        completedValueMinor: st?.completedValueMinor || 0,
        returnCount: returnStats.get(id) || 0,
        lastOrderAt: st?.lastOrderAt || null,
      };
    });

    res.setHeader("Cache-Control", "no-store");
    res.json({
      customers: rows,
      total,
      page,
      totalPages: Math.max(1, Math.ceil(total / limit)),
    });
  })
);

// GET /admin/customers/:id — detailed customer view with orders, returns & refund history
router.get(
  "/:id",
  route(async (req, res) => {
    if (!mongoose.Types.ObjectId.isValid(req.params.id)) {
      return res.status(400).json({ message: "Invalid customer id" });
    }
    const customer = await Customer.findById(req.params.id).select("-passwordHash").lean();
    if (!customer) return res.status(404).json({ message: "Customer not found" });

    const [orders, returns] = await Promise.all([
      Order.find({ customerId: customer._id }).sort({ createdAt: -1 }).lean(),
      ReturnRequest.find({ customerId: customer._id }).sort({ createdAt: -1 }).lean(),
    ]);

    const completedValueMinor = orders
      .filter((o) => o.status === "delivered")
      .reduce((sum, o) => sum + Math.max(0, (o.totalMinor || 0) - (o.refundMinor || 0)), 0);
    const totalRefundedMinor = orders.reduce((sum, o) => sum + (o.refundMinor || 0), 0);

    res.setHeader("Cache-Control", "no-store");
    res.json({
      customer: {
        ...sanitizeCustomerProfile(customer),
        suspendedAt: customer.suspendedAt || null,
        suspensionReason: customer.suspensionReason || "",
        anonymizedAt: customer.anonymizedAt || null,
      },
      metrics: {
        orderCount: orders.length,
        deliveredCount: orders.filter((o) => o.status === "delivered").length,
        completedValueMinor,
        returnCount: returns.length,
        totalRefundedMinor,
      },
      orders: orders.map((o) => ({
        id: o._id.toString(),
        orderNumber: o.orderNumber,
        status: o.status,
        paymentStatus: o.paymentStatus,
        returnStatus: o.returnStatus,
        totalMinor: o.totalMinor,
        refundMinor: o.refundMinor || 0,
        itemCount: (o.items || []).reduce((s, i) => s + (i.quantity || 0), 0),
        createdAt: o.createdAt,
      })),
      returns: returns.map((r) => ({
        id: r._id.toString(),
        returnNumber: r.returnNumber,
        orderNumber: r.orderNumber,
        type: r.type,
        status: r.status,
        reason: r.reason,
        refundAmountMinor: r.refundAmountMinor || 0,
        createdAt: r.createdAt,
      })),
    });
  })
);

// PATCH /admin/customers/:id/status — suspend or reactivate customer account
const statusSchema = z.object({
  status: z.enum(["active", "suspended"]),
  reason: z.string().trim().max(300).optional().default(""),
});

router.patch(
  "/:id/status",
  route(async (req, res) => {
    if (!mongoose.Types.ObjectId.isValid(req.params.id)) {
      return res.status(400).json({ message: "Invalid customer id" });
    }
    const parsed = statusSchema.safeParse(req.body);
    if (!parsed.success) return res.status(400).json({ message: "Invalid status update" });

    const customer = await Customer.findById(req.params.id);
    if (!customer) return res.status(404).json({ message: "Customer not found" });
    if (customer.status === "deleted") {
      return res.status(400).json({ message: "Deleted customer accounts cannot be modified." });
    }

    const prevStatus = customer.status;
    customer.status = parsed.data.status;
    if (parsed.data.status === "suspended") {
      customer.suspendedAt = new Date();
      customer.suspensionReason = parsed.data.reason || "Suspended by admin";
      customer.sessionVersion = (customer.sessionVersion || 1) + 1;
      await CustomerSession.updateMany(
        { customerId: customer._id, revokedAt: null },
        { $set: { revokedAt: new Date() } }
      );
    } else {
      customer.suspendedAt = null;
      customer.suspensionReason = "";
    }
    await customer.save();

    await AuditLog.create({
      entityType: "customer",
      entityId: customer._id.toString(),
      action: parsed.data.status === "suspended" ? "suspend_customer" : "activate_customer",
      actorId: String(req.admin?.sub || ""),
      actorEmail: req.admin?.email || "admin",
      summary: `Customer ${customer.customerCode} status changed from ${prevStatus} to ${parsed.data.status}${parsed.data.reason ? ` (${parsed.data.reason})` : ""}`,
    }).catch(() => {});

    res.json({
      ok: true,
      customer: {
        ...sanitizeCustomerProfile(customer),
        suspendedAt: customer.suspendedAt,
        suspensionReason: customer.suspensionReason,
      },
    });
  })
);

module.exports = router;
