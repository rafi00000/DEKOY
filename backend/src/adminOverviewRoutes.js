const express = require("express");
const { FinancialEntry, Order, Product, ReturnRequest, SiteSettings } = require("./models");
const {
  buildFinancialTrend,
  computeFinancialSummary,
  financialPeriodFilters,
  measureProductSales,
  ORDER_STATUS_GROUPS,
  outstandingCodFilter,
  PENDING_RETURN_STATUSES,
  resolveDateRange,
  validDateKey,
} = require("./financeEngine");

const router = express.Router();
const route = (fn) => (req, res, next) => Promise.resolve(fn(req, res, next)).catch(next);

router.get("/overview", route(async (req, res) => {
  res.setHeader("Cache-Control", "private, no-store");
  const { preset = "30d", from, to } = req.query;
  if (preset === "custom" && (!validDateKey(from) || !validDateKey(to) || from > to)) {
    return res.status(400).json({ message: "Choose a valid start and end date." });
  }
  const range = resolveDateRange({ preset, from, to });
  const filters = financialPeriodFilters(range);
  const [orders, entries, products, settings, activeOrders, outstandingCod, pendingReturns] = await Promise.all([
    Order.find(filters.orders)
      .select("orderNumber status paymentStatus paymentMethod customer.fullName subtotalMinor discountMinor shippingMinor totalMinor refundMinor paymentCollectedMinor settledMinor courierDeductionsMinor settlementStatus items createdAt")
      .sort({ createdAt: -1, _id: -1 }).lean(),
    FinancialEntry.find({ ...filters.entries, entryType: { $in: ["other_income", "operating_expense", "inventory_purchase"] } })
      .select("entryType category referenceNumber amountMinor transactionDate fundingSource").lean(),
    Product.find({ deletedAt: null, status: "active" })
      .select("costPriceMinor lowStockThreshold variants.stock variants.costPriceMinor").lean(),
    SiteSettings.findOne({ key: "default" }).select("lowStockThreshold").lean(),
    Order.aggregate([
      { $match: { status: { $in: [...ORDER_STATUS_GROUPS.pending, ...ORDER_STATUS_GROUPS.confirmed] } } },
      { $group: { _id: "$status", count: { $sum: 1 } } },
    ]),
    Order.countDocuments(outstandingCodFilter()),
    ReturnRequest.countDocuments({ status: { $in: PENDING_RETURN_STATUSES } }),
  ]);

  const defaultThreshold = settings?.lowStockThreshold ?? 5;
  const alerts = {
    pendingOrders: 0,
    awaitingShipment: 0,
    outstandingCod,
    pendingReturns,
    lowStock: 0,
    outOfStock: 0,
    missingProductCosts: 0,
  };
  for (const row of activeOrders) {
    if (ORDER_STATUS_GROUPS.pending.includes(row._id)) alerts.pendingOrders += row.count;
    else alerts.awaitingShipment += row.count;
  }
  for (const product of products) {
    const variants = product.variants || [];
    const threshold = product.lowStockThreshold ?? defaultThreshold;
    if (variants.some((variant) => (variant.stock || 0) === 0)) alerts.outOfStock += 1;
    if (variants.some((variant) => variant.stock > 0 && variant.stock <= threshold)) alerts.lowStock += 1;
    if (variants.some((variant) => !((variant.costPriceMinor ?? product.costPriceMinor) > 0))) {
      alerts.missingProductCosts += 1;
    }
  }

  const productSales = new Map();
  for (const order of orders) {
    for (const { item, units, revenueMinor } of measureProductSales(order)) {
      const key = item.productId || item.productSlug || item.productName;
      const row = productSales.get(key) || {
        id: key,
        productName: item.productName,
        image: item.image || "",
        unitsSold: 0,
        revenueMinor: 0,
      };
      if (!row.image && item.image) row.image = item.image;
      row.unitsSold += units;
      row.revenueMinor += revenueMinor;
      productSales.set(key, row);
    }
  }

  res.json({
    range: { preset: range.preset, from: range.fromKey, to: range.toKey, timezone: "Asia/Dhaka" },
    summary: computeFinancialSummary(orders, entries),
    trend: buildFinancialTrend(orders, entries, range),
    alerts,
    bestSellingProducts: [...productSales.values()]
      .filter((row) => row.unitsSold > 0)
      .sort((a, b) => b.unitsSold - a.unitsSold || b.revenueMinor - a.revenueMinor)
      .slice(0, 5),
    recentOrders: orders.slice(0, 5).map((order) => ({
      id: order._id.toString(),
      orderNumber: order.orderNumber,
      status: order.status,
      customerName: order.customer?.fullName || "Guest",
      totalMinor: order.totalMinor || 0,
      createdAt: order.createdAt,
    })),
  });
}));

module.exports = router;
