const express = require("express");
const { FinancialEntry, Order, Product, ReturnRequest } = require("./models");
const { computeFinancialSummary, resolveDateRange, toDhakaDateKey } = require("./financeEngine");

const router = express.Router();
const route = (fn) => (req, res, next) => Promise.resolve(fn(req, res, next)).catch(next);

function csvCell(val) {
  const s = String(val ?? "");
  if (s.includes(",") || s.includes('"') || s.includes("\n")) {
    return `"${s.replace(/"/g, '""')}"`;
  }
  return s;
}

function toCsv(headers, rows) {
  return [headers.map(csvCell).join(","), ...rows.map((r) => r.map(csvCell).join(","))].join("\n");
}

router.get(
  "/analytics",
  route(async (req, res) => {
    const { preset = "30d", from, to } = req.query;
    const range = resolveDateRange({
      preset: String(preset),
      from: from ? String(from) : undefined,
      to: to ? String(to) : undefined,
    });

    // Server-side MongoDB Aggregations
    const [statusAgg, expenseAgg, returnReasonAgg, ordersInRange, entriesInRange] =
      await Promise.all([
        Order.aggregate([
          { $match: { createdAt: { $gte: range.startUtc, $lte: range.endUtc } } },
          { $group: { _id: "$status", count: { $sum: 1 } } },
        ]),
        FinancialEntry.aggregate([
          {
            $match: {
              isDeleted: { $ne: true },
              entryType: "operating_expense",
              transactionDate: { $gte: range.startUtc, $lte: range.endUtc },
            },
          },
          { $group: { _id: "$category", amountMinor: { $sum: "$amountMinor" } } },
          { $sort: { amountMinor: -1 } },
        ]),
        ReturnRequest.aggregate([
          { $match: { createdAt: { $gte: range.startUtc, $lte: range.endUtc } } },
          { $group: { _id: "$reason", count: { $sum: 1 } } },
          { $sort: { count: -1 } },
          { $limit: 8 },
        ]),
        Order.find({ createdAt: { $gte: range.startUtc, $lte: range.endUtc } }).lean(),
        FinancialEntry.find({
          isDeleted: { $ne: true },
          transactionDate: { $gte: range.startUtc, $lte: range.endUtc },
        }).lean(),
      ]);

    const lifecycleSummary = computeFinancialSummary(ordersInRange, entriesInRange);

    const dayMap = new Map();
    const ensure = (dk) => {
      if (!dayMap.has(dk)) {
        dayMap.set(dk, {
          date: dk,
          revenueMinor: 0,
          cogsMinor: 0,
          incomeMinor: 0,
          expensesMinor: 0,
          orders: 0,
          delivered: 0,
          returned: 0,
        });
      }
      return dayMap.get(dk);
    };

    const prodMap = new Map();
    const catMap = new Map();

    for (const o of ordersInRange) {
      const dk = toDhakaDateKey(new Date(o.createdAt));
      const d = ensure(dk);
      d.orders += 1;
      if (o.status === "delivered") d.delivered += 1;
      if (o.status === "returned" || o.status === "partially_returned") d.returned += 1;
      if (
        o.status === "delivered" ||
        o.status === "returned" ||
        o.status === "partially_returned"
      ) {
        const netRev = (o.subtotalMinor || 0) - (o.discountMinor || 0) - (o.refundMinor || 0) + (o.shippingMinor || 0);
        d.revenueMinor += netRev;
        d.incomeMinor += netRev;

        for (const item of o.items || []) {
          const qty = Math.max(0, (item.quantity || 0) - (item.returnedQty || 0));
          const costedQty = Math.max(0, (item.quantity || 0) - (item.restockedQty || 0));
          const lineRev = Math.max(0, (item.lineTotalMinor || 0) - (item.allocatedDiscountMinor || 0));
          const lineCogs = (item.unitCostMinor || 0) * costedQty;
          d.cogsMinor += lineCogs;

          const pKey = item.productSlug || item.productName;
          const pRow = prodMap.get(pKey) || { name: item.productName, units: 0, revenueMinor: 0, profitMinor: 0 };
          pRow.units += qty;
          pRow.revenueMinor += lineRev;
          pRow.profitMinor += lineRev - lineCogs;
          prodMap.set(pKey, pRow);

          const cKey = item.categorySlug || "uncategorized";
          const cRow = catMap.get(cKey) || { category: cKey, units: 0, revenueMinor: 0, profitMinor: 0 };
          cRow.units += qty;
          cRow.revenueMinor += lineRev;
          cRow.profitMinor += lineRev - lineCogs;
          catMap.set(cKey, cRow);
        }
      }
    }

    for (const e of entriesInRange) {
      const dk = toDhakaDateKey(new Date(e.transactionDate));
      const d = ensure(dk);
      if (e.entryType === "other_income") {
        d.incomeMinor += e.amountMinor || 0;
        d.revenueMinor += e.amountMinor || 0;
      } else if (e.entryType === "operating_expense") {
        d.expensesMinor += e.amountMinor || 0;
      }
    }

    const dailySeries = Array.from(dayMap.values())
      .sort((a, b) => a.date.localeCompare(b.date))
      .map((d) => ({
        date: d.date,
        revenue: Math.round(d.revenueMinor / 100),
        netProfit: Math.round((d.revenueMinor - d.cogsMinor - d.expensesMinor) / 100),
        income: Math.round(d.incomeMinor / 100),
        expenses: Math.round(d.expensesMinor / 100),
        orders: d.orders,
        delivered: d.delivered,
        returned: d.returned,
      }));

    const productList = Array.from(prodMap.values());

    res.setHeader("Cache-Control", "no-store");
    res.json({
      range: { preset: range.preset, from: range.fromKey, to: range.toKey },
      lifecycleSummary,
      dailySeries,
      returnReasons: returnReasonAgg.map((r) => ({ reason: r._id || "Other", count: r.count })),
      expenseBreakdown: expenseAgg.map((r) => ({
        category: r._id,
        amount: Math.round(r.amountMinor / 100),
        amountMinor: r.amountMinor,
      })),
      orderStatusDistribution: statusAgg.map((r) => ({
        status: r._id,
        count: r.count,
      })),
      bestSellingProducts: [...productList]
        .sort((a, b) => b.units - a.units)
        .slice(0, 8),
      mostProfitableProducts: [...productList]
        .sort((a, b) => b.profitMinor - a.profitMinor)
        .slice(0, 8),
      categoryPerformance: Array.from(catMap.values())
        .map((c) => ({
          category: c.category,
          units: c.units,
          revenue: Math.round(c.revenueMinor / 100),
          profit: Math.round(c.profitMinor / 100),
        }))
        .sort((a, b) => b.revenue - a.revenue),
    });
  })
);

router.get(
  "/exports/csv",
  route(async (req, res) => {
    const { report = "orders", preset = "30d", from, to } = req.query;
    const range = resolveDateRange({
      preset: String(preset),
      from: from ? String(from) : undefined,
      to: to ? String(to) : undefined,
    });

    let csv = "";
    let filename = `dekoy-${report}-${range.fromKey}-to-${range.toKey}.csv`;

    if (report === "orders" || report === "sales" || report === "profit") {
      const filter = {
        createdAt: { $gte: range.startUtc, $lte: range.endUtc },
        ...(report !== "orders" ? { status: { $in: ["delivered", "returned"] } } : {}),
      };
      const orders = await Order.find(filter).sort({ createdAt: -1 }).lean();
      csv = toCsv(
        [
          "Order Number",
          "Date",
          "Customer",
          "Phone",
          "City",
          "Status",
          "Payment Status",
          "Subtotal (BDT)",
          "Discount (BDT)",
          "Refund (BDT)",
          "Shipping (BDT)",
          "COGS (BDT)",
          "Gross Profit (BDT)",
          "Total (BDT)",
        ],
        orders.map((o) => {
          const cogs = (o.items || []).reduce(
            (s, i) => s + (i.unitCostMinor || 0) * Math.max(0, (i.quantity || 0) - (i.restockedQty || 0)),
            0
          );
          const netSales = (o.subtotalMinor || 0) - (o.discountMinor || 0) - (o.refundMinor || 0);
          return [
            o.orderNumber,
            toDhakaDateKey(new Date(o.createdAt)),
            o.customer?.fullName || "",
            o.customer?.phone || "",
            o.customer?.city || "",
            o.status,
            o.paymentStatus,
            ((o.subtotalMinor || 0) / 100).toFixed(2),
            ((o.discountMinor || 0) / 100).toFixed(2),
            ((o.refundMinor || 0) / 100).toFixed(2),
            ((o.shippingMinor || 0) / 100).toFixed(2),
            (cogs / 100).toFixed(2),
            ((netSales - cogs) / 100).toFixed(2),
            ((o.totalMinor || 0) / 100).toFixed(2),
          ];
        })
      );
    } else if (report === "expenses") {
      const entries = await FinancialEntry.find({
        isDeleted: { $ne: true },
        entryType: "operating_expense",
        transactionDate: { $gte: range.startUtc, $lte: range.endUtc },
      })
        .sort({ transactionDate: -1 })
        .lean();
      csv = toCsv(
        ["Date", "Category", "Amount (BDT)", "Payment Method", "Reference", "Description", "Created By"],
        entries.map((e) => [
          toDhakaDateKey(new Date(e.transactionDate)),
          e.category,
          ((e.amountMinor || 0) / 100).toFixed(2),
          e.paymentMethod,
          e.referenceNumber || "",
          e.description || "",
          e.createdBy || "",
        ])
      );
    } else if (report === "inventory") {
      const products = await Product.find({ deletedAt: null }).lean();
      const rows = [];
      for (const p of products) {
        for (const v of p.variants || []) {
          const cost = v.costPriceMinor ?? p.costPriceMinor ?? 0;
          rows.push([
            p.name,
            p.categoryName,
            v.sku,
            v.color,
            v.size,
            v.stock,
            (cost / 100).toFixed(2),
            ((v.priceOverrideMinor ?? p.priceMinor) / 100).toFixed(2),
            (((v.stock || 0) * cost) / 100).toFixed(2),
          ]);
        }
      }
      csv = toCsv(
        ["Product", "Category", "SKU", "Color", "Size", "Stock", "Unit Cost (BDT)", "Selling Price (BDT)", "Valuation (BDT)"],
        rows
      );
    } else {
      return res.status(400).json({ message: "Unsupported report type" });
    }

    res.setHeader("Content-Type", "text/csv; charset=utf-8");
    res.setHeader("Content-Disposition", `attachment; filename="${filename}"`);
    res.send(csv);
  })
);

module.exports = router;
