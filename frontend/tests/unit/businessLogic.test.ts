import { describe, expect, it } from "vitest";
import { createRequire } from "node:module";
import path from "node:path";

const require = createRequire(import.meta.url);
const { computeFinancialSummary } = require(
  path.resolve(__dirname, "../../../backend/src/financeEngine.js")
);
const { calculateWeightedAverageCost } = require(
  path.resolve(__dirname, "../../../backend/src/adminOrderInventoryRoutes.js")
);
const { evaluateCouponRule } = require(
  path.resolve(__dirname, "../../../backend/src/adminGrowthSettingsRoutes.js")
);

describe("DEKOY Business Integrity & Accounting Tests", () => {
  it("preserves historical profit even when current product cost price changes", () => {
    const productCatalog = { id: "prod-1", currentCostMinor: 80000 }; // ৳800 originally

    // Order snapshot captured at sale time
    const historicalOrder = {
      status: "delivered",
      paymentStatus: "paid",
      subtotalMinor: 200000, // ৳2,000
      discountMinor: 0,
      refundMinor: 0,
      shippingMinor: 8000, // ৳80
      totalMinor: 208000,
      items: [
        {
          productId: productCatalog.id,
          quantity: 1,
          unitPriceMinor: 200000,
          unitCostMinor: productCatalog.currentCostMinor, // Snapshot ৳800
          restockedQty: 0,
        },
      ],
    };

    const beforeCostUpdate = computeFinancialSummary([historicalOrder], []);
    expect(beforeCostUpdate.grossProfitMinor).toBe(120000); // ৳1,200

    // Now product cost rises to ৳1,400 in catalog
    productCatalog.currentCostMinor = 140000;

    // Historical report must still read the immutable order snapshot (৳800)
    const afterCostUpdate = computeFinancialSummary([historicalOrder], []);
    expect(afterCostUpdate.grossProfitMinor).toBe(120000);
    expect(afterCostUpdate.cogsMinor).toBe(80000);
  });

  it("handles damaged returns vs restocked returns and never double-counts inventory purchases", () => {
    const orders = [
      // Delivered paid order: ৳2,000 - ৳200 discount = ৳1,800 net, COGS ৳900
      {
        status: "delivered",
        paymentStatus: "paid",
        subtotalMinor: 200000,
        discountMinor: 20000,
        refundMinor: 0,
        shippingMinor: 8000,
        totalMinor: 188000,
        items: [{ quantity: 1, unitCostMinor: 90000, restockedQty: 0 }],
      },
      // Returned & damaged (NOT restocked): ৳1,500 refunded, COGS ৳700 still borne!
      {
        status: "returned",
        paymentStatus: "refunded",
        subtotalMinor: 150000,
        discountMinor: 0,
        refundMinor: 150000,
        shippingMinor: 0,
        totalMinor: 150000,
        items: [{ quantity: 1, unitCostMinor: 70000, restockedQty: 0 }],
      },
      // Returned & restocked: ৳1,000 refunded, COGS restored to 0
      {
        status: "returned",
        paymentStatus: "refunded",
        subtotalMinor: 100000,
        discountMinor: 0,
        refundMinor: 100000,
        shippingMinor: 0,
        totalMinor: 100000,
        items: [{ quantity: 1, unitCostMinor: 50000, restockedQty: 1 }],
      },
      // Cancelled order -> excluded completely
      {
        status: "cancelled",
        paymentStatus: "unpaid",
        subtotalMinor: 500000,
        discountMinor: 0,
        refundMinor: 0,
        shippingMinor: 10000,
        totalMinor: 510000,
        items: [{ quantity: 2, unitCostMinor: 100000, restockedQty: 2 }],
      },
    ];

    const entries = [
      { entryType: "operating_expense", amountMinor: 30000, isDeleted: false }, // ৳300 ads
      { entryType: "inventory_purchase", amountMinor: 400000, isDeleted: false }, // ৳4,000 restock (NOT OpEx)
      { entryType: "operating_expense", amountMinor: 99999, isDeleted: true }, // soft-deleted ignored
    ];

    const pnl = computeFinancialSummary(orders, entries);
    // Gross sales = 2000 + 1500 + 1000 = 4500 BDT (450000)
    // Discounts = 200 BDT, Refunds = 2500 BDT -> Net Sales = 1800 BDT (180000)
    expect(pnl.netSalesRevenueMinor).toBe(180000);
    // COGS = 900 (delivered) + 700 (damaged return) + 0 (restocked return) = 1600 BDT
    expect(pnl.cogsMinor).toBe(160000);
    // Gross Profit = 1800 - 1600 = 200 BDT
    expect(pnl.grossProfitMinor).toBe(20000);
    // Operating Expenses = 300 BDT (inventory purchase of 4000 tracked separately!)
    expect(pnl.operatingExpensesMinor).toBe(30000);
    expect(pnl.inventoryPurchasesMinor).toBe(400000);
    // Net Profit = 200 + 80 (shipping) - 300 (OpEx) = -20 BDT (-2000)
    expect(pnl.netProfitMinor).toBe(-2000);
  });

  it("computes Weighted Average Cost accurately across replenishments", () => {
    // 10 units @ ৳800 + 10 units @ ৳1,000 => ৳900
    expect(calculateWeightedAverageCost(10, 80000, 10, 100000)).toBe(90000);
    // 0 existing units + 5 units @ ৳1,250 => ৳1,250
    expect(calculateWeightedAverageCost(0, 80000, 5, 125000)).toBe(125000);
    // 4 units @ ৳600 + 6 units @ ৳850 => (2400 + 5100)/10 = ৳750
    expect(calculateWeightedAverageCost(4, 60000, 6, 85000)).toBe(75000);
  });

  it("validates server-side coupon rules accurately", () => {
    const now = new Date("2026-12-30T10:00:00Z");

    // Percentage with max cap
    const pctCoupon = {
      code: "DEKOY20",
      type: "percent",
      value: 20,
      minOrderMinor: 100000,
      maxDiscountMinor: 30000,
      usageLimit: 50,
      usedCount: 5,
      isActive: true,
      startsAt: new Date("2026-12-01T00:00:00Z"),
      endsAt: new Date("2027-01-15T00:00:00Z"),
      applicableCategorySlugs: [],
      applicableProductIds: [],
    };
    const res1 = evaluateCouponRule(pctCoupon, 250000, [], now);
    expect(res1.valid).toBe(true);
    expect(res1.discountMinor).toBe(30000); // 20% of 2500 = 500, capped at 300

    // Minimum order check
    const resMin = evaluateCouponRule(pctCoupon, 80000, [], now);
    expect(resMin.valid).toBe(false);

    // Expired check
    const resExp = evaluateCouponRule(
      { ...pctCoupon, endsAt: new Date("2026-12-29T00:00:00Z") },
      200000,
      [],
      now
    );
    expect(resExp.valid).toBe(false);

    // Usage limit reached
    const resLim = evaluateCouponRule(
      { ...pctCoupon, usageLimit: 5, usedCount: 5 },
      200000,
      [],
      now
    );
    expect(resLim.valid).toBe(false);

    // Category restriction
    const catCoupon = {
      ...pctCoupon,
      type: "fixed",
      value: 25000,
      maxDiscountMinor: null,
      applicableCategorySlugs: ["hoodies"],
    };
    const resCat = evaluateCouponRule(
      catCoupon,
      300000,
      [
        { productId: "p1", categorySlug: "hoodies", lineTotalMinor: 150000 },
        { productId: "p2", categorySlug: "shirts", lineTotalMinor: 150000 },
      ],
      now
    );
    expect(resCat.valid).toBe(true);
    expect(resCat.discountMinor).toBe(25000);

    const resCatMiss = evaluateCouponRule(
      catCoupon,
      150000,
      [{ productId: "p2", categorySlug: "shirts", lineTotalMinor: 150000 }],
      now
    );
    expect(resCatMiss.valid).toBe(false);
  });
});
