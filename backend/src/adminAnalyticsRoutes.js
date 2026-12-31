const express = require("express");
const { FinancialEntry, Order, Product, ReturnRequest } = require("./models");
const {
  buildFinancialTrend, computeFinancialSummary, financialPeriodFilters, measureOrderSale, profitStatementRows,
  measureProductSales, RECOGNIZED_STATUSES, resolveDateRange, toDhakaDateKey,
} = require("./financeEngine");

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

    const filters = financialPeriodFilters(range);
    const [statusAgg, expenseAgg, returnReasonAgg, ordersInRange, entriesInRange] =
      await Promise.all([
        Order.aggregate([
          { $match: filters.orders },
          { $group: { _id: "$status", count: { $sum: 1 } } },
        ]),
        FinancialEntry.aggregate([
          {
            $match: {
              ...filters.entries,
              entryType: "operating_expense",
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
        Order.find(filters.orders).lean(),
        FinancialEntry.find(filters.entries).lean(),
      ]);

    const lifecycleSummary = computeFinancialSummary(ordersInRange, entriesInRange);

    const prodMap = new Map();
    const catMap = new Map();
    const accumulate = (map, key, label, line) => {
      const row = map.get(key) || { ...label, units: 0, revenueMinor: 0, profitMinor: 0, missingCostUnits: 0 };
      row.units += line.units;
      row.revenueMinor += line.revenueMinor;
      row.profitMinor += line.revenueMinor - line.cogsMinor;
      row.missingCostUnits += line.missingCostUnits;
      map.set(key, row);
    };

    for (const order of ordersInRange) {
      for (const line of measureProductSales(order)) {
        const { item } = line;
        const category = item.categorySlug || "uncategorized";
        accumulate(prodMap, item.productId || item.productSlug || item.productName, { name: item.productName }, line);
        accumulate(catMap, category, { category }, line);
      }
    }

    const dailySeries = buildFinancialTrend(ordersInRange, entriesInRange, range, { daily: true })
      .points.map((day) => ({
        date: day.date,
        revenue: day.revenueMinor / 100,
        netProfit: day.missingCostUnits ? null : day.netProfitMinor / 100,
        income: day.revenueMinor / 100,
        expenses: day.operatingExpensesMinor / 100,
        orders: day.orders,
        delivered: day.delivered,
        returned: day.returned,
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
        amount: r.amountMinor / 100,
        amountMinor: r.amountMinor,
      })),
      orderStatusDistribution: statusAgg.map((r) => ({
        status: r._id,
        count: r.count,
      })),
      bestSellingProducts: [...productList]
        .filter((row) => row.units > 0)
        .sort((a, b) => b.units - a.units || b.revenueMinor - a.revenueMinor)
        .slice(0, 8),
      mostProfitableProducts: [...productList]
        .filter((row) => !row.missingCostUnits)
        .sort((a, b) => b.profitMinor - a.profitMinor)
        .slice(0, 8),
      categoryPerformance: Array.from(catMap.values())
        .map((c) => ({
          category: c.category,
          units: c.units,
          revenue: c.revenueMinor / 100,
          profit: c.missingCostUnits ? null : c.profitMinor / 100,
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

    if (report === "pnl") {
      const filters = financialPeriodFilters(range);
      const [orders, entries] = await Promise.all([
        Order.find(filters.orders).lean(),
        FinancialEntry.find(filters.entries).lean(),
      ]);
      const summary = computeFinancialSummary(orders, entries);
      const rows = profitStatementRows(summary).map(([label, amount]) => [
        label, (amount / 100).toFixed(2),
        summary.missingCostUnits && /product cost|gross profit|P&L costs|net profit|net loss/i.test(label) ? "Known product costs only" : "",
      ]);
      const margin = summary.totalRecognizedRevenueMinor > 0 && !summary.missingCostUnits
        ? `${summary.netProfitMarginPct}%` : "N/A";
      csv = toCsv(["Line item", "Amount (BDT)", "Notes"], [
        ...rows,
        ["Profit margin", "", margin],
        ["Missing product costs", "", `${summary.missingCostUnits} units`],
      ]);
    } else if (report === "orders" || report === "sales" || report === "profit") {
      const filter = {
        createdAt: { $gte: range.startUtc, $lte: range.endUtc },
        ...(report !== "orders" ? { status: { $in: RECOGNIZED_STATUSES } } : {}),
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
          const sale = measureOrderSale(o);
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
            sale && !sale.missingCostUnits ? (sale.cogsMinor / 100).toFixed(2) : "",
            sale && !sale.missingCostUnits ? ((sale.netSalesRevenueMinor - sale.cogsMinor) / 100).toFixed(2) : "",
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
