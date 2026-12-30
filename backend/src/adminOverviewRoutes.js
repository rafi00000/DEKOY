const express = require("express");
const {
  FinancialEntry,
  HeroSlide,
  Order,
  Product,
  SiteSettings,
} = require("./models");
const {
  computeFinancialSummary,
  resolveDateRange,
  toDhakaDateKey,
} = require("./financeEngine");

const router = express.Router();
const route = (fn) => (req, res, next) => Promise.resolve(fn(req, res, next)).catch(next);

router.get(
  "/overview",
  route(async (req, res) => {
    const { preset = "30d", from, to } = req.query;
    const range = resolveDateRange({
      preset: String(preset),
      from: from ? String(from) : undefined,
      to: to ? String(to) : undefined,
    });

    const [orders, financialEntries, products, publishedSlides, siteSettings] =
      await Promise.all([
        Order.find({
          createdAt: { $gte: range.startUtc, $lte: range.endUtc },
        })
          .sort({ createdAt: -1 })
          .lean(),
        FinancialEntry.find({
          isDeleted: { $ne: true },
          transactionDate: { $gte: range.startUtc, $lte: range.endUtc },
        }).lean(),
        Product.find({ deletedAt: null }).lean(),
        HeroSlide.countDocuments({ isActive: true, publicationStatus: "published" }),
        SiteSettings.findOne({ key: "default" }).lean(),
      ]);

    const summary = computeFinancialSummary(orders, financialEntries);
    const defaultThreshold = siteSettings?.lowStockThreshold ?? 5;

    // Low stock products & variants
    const lowStockProducts = [];
    for (const p of products) {
      if (p.status === "archived") continue;
      const threshold = p.lowStockThreshold ?? defaultThreshold;
      const lowVariants = (p.variants || []).filter((v) => (v.stock || 0) <= threshold);
      if (lowVariants.length > 0) {
        lowStockProducts.push({
          id: p._id.toString(),
          name: p.name,
          slug: p.slug,
          categoryName: p.categoryName,
          totalStock: (p.variants || []).reduce((s, v) => s + (v.stock || 0), 0),
          lowVariantCount: lowVariants.length,
          lowestStock: Math.min(...lowVariants.map((v) => v.stock || 0)),
        });
      }
    }
    lowStockProducts.sort((a, b) => a.lowestStock - b.lowestStock);

    // Best-selling products within date range (from delivered orders)
    const productSalesMap = new Map();
    for (const o of orders) {
      if (o.status !== "delivered") continue;
      for (const item of o.items || []) {
        const key = item.productSlug || item.productName;
        const curr = productSalesMap.get(key) || {
          productName: item.productName,
          productSlug: item.productSlug,
          unitsSold: 0,
          revenueMinor: 0,
          profitMinor: 0,
        };
        const netQty = Math.max(0, (item.quantity || 0) - (item.returnedQty || 0));
        const rev = (item.lineTotalMinor || 0) - (item.allocatedDiscountMinor || 0);
        const cost = (item.unitCostMinor || 0) * Math.max(0, (item.quantity || 0) - (item.restockedQty || 0));
        curr.unitsSold += netQty;
        curr.revenueMinor += rev;
        curr.profitMinor += rev - cost;
        productSalesMap.set(key, curr);
      }
    }
    const bestSellingProducts = Array.from(productSalesMap.values())
      .sort((a, b) => b.unitsSold - a.unitsSold || b.revenueMinor - a.revenueMinor)
      .slice(0, 6);

    // Daily trend series (Revenue vs Net Profit, Expenses) in Asia/Dhaka
    const dayMap = new Map();
    const ensureDay = (dateKey) => {
      if (!dayMap.has(dateKey)) {
        dayMap.set(dateKey, {
          date: dateKey,
          revenueMinor: 0,
          cogsMinor: 0,
          expensesMinor: 0,
          otherIncomeMinor: 0,
          orders: 0,
        });
      }
      return dayMap.get(dateKey);
    };

    for (const o of orders) {
      const dk = toDhakaDateKey(new Date(o.createdAt));
      const row = ensureDay(dk);
      row.orders += 1;
      if (o.status === "delivered" || o.status === "returned") {
        row.revenueMinor +=
          (o.subtotalMinor || 0) - (o.discountMinor || 0) - (o.refundMinor || 0) + (o.shippingMinor || 0);
        for (const item of o.items || []) {
          const netQty = Math.max(0, (item.quantity || 0) - (item.restockedQty || 0));
          row.cogsMinor += (item.unitCostMinor || 0) * netQty;
        }
      }
    }
    for (const e of financialEntries) {
      const dk = toDhakaDateKey(new Date(e.transactionDate));
      const row = ensureDay(dk);
      if (e.entryType === "operating_expense") row.expensesMinor += e.amountMinor || 0;
      if (e.entryType === "other_income") row.otherIncomeMinor += e.amountMinor || 0;
    }

    const dailyTrend = Array.from(dayMap.values())
      .sort((a, b) => a.date.localeCompare(b.date))
      .map((d) => ({
        date: d.date,
        revenue: Math.round((d.revenueMinor + d.otherIncomeMinor) / 100),
        netProfit: Math.round(
          (d.revenueMinor + d.otherIncomeMinor - d.cogsMinor - d.expensesMinor) / 100
        ),
        expenses: Math.round(d.expensesMinor / 100),
        orders: d.orders,
      }));

    res.setHeader("Cache-Control", "no-store");
    res.json({
      range: {
        preset: range.preset,
        from: range.fromKey,
        to: range.toKey,
        timezone: siteSettings?.timezone || "Asia/Dhaka",
      },
      summary,
      counts: {
        activeProducts: products.filter((p) => p.status === "active").length,
        publishedSlides,
        lowStockCount: lowStockProducts.length,
      },
      lowStockProducts: lowStockProducts.slice(0, 8),
      bestSellingProducts,
      recentOrders: orders.slice(0, 6).map((o) => ({
        id: o._id.toString(),
        orderNumber: o.orderNumber,
        status: o.status,
        paymentStatus: o.paymentStatus,
        customerName: o.customer?.fullName || "Guest",
        city: o.customer?.city || "",
        totalMinor: o.totalMinor || 0,
        createdAt: o.createdAt,
      })),
      dailyTrend,
    });
  })
);

module.exports = router;
