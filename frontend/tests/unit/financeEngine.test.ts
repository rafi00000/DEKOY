import { describe, expect, it } from "vitest";
// eslint-disable-next-line @typescript-eslint/no-require-imports
const finance = require("../../../backend/src/financeEngine.js");

describe("DEKOY Finance Engine (Asia/Dhaka & P&L Rules)", () => {
  it("resolves Asia/Dhaka date presets accurately", () => {
    const fixedNow = new Date("2026-12-30T03:00:00.000Z"); // 09:00 AM Dhaka on 2026-12-30
    const today = finance.resolveDateRange({ preset: "today", now: fixedNow });
    expect(today.fromKey).toBe("2026-12-30");
    expect(today.toKey).toBe("2026-12-30");

    const last15 = finance.resolveDateRange({ preset: "15d", now: fixedNow });
    expect(last15.fromKey).toBe("2026-12-16");
    expect(last15.toKey).toBe("2026-12-30");
  });

  it("calculates net sales, COGS, gross/net profit, margins, and excludes pending/cancelled", () => {
    const orders = [
      {
        status: "delivered",
        paymentStatus: "paid",
        subtotalMinor: 400000, // ৳4,000
        discountMinor: 50000,  // ৳500
        refundMinor: 0,
        shippingMinor: 8000,   // ৳80
        totalMinor: 358000,
        items: [{ quantity: 2, restockedQty: 0, unitCostMinor: 100000 }], // COGS ৳2,000
      },
      {
        status: "delivered",
        paymentStatus: "unpaid", // Unpaid COD receivable
        subtotalMinor: 200000,
        discountMinor: 0,
        refundMinor: 0,
        shippingMinor: 0,
        totalMinor: 200000,
        items: [{ quantity: 1, restockedQty: 0, unitCostMinor: 80000 }], // COGS ৳800
      },
      {
        status: "returned",
        paymentStatus: "refunded",
        subtotalMinor: 150000,
        discountMinor: 0,
        refundMinor: 150000,
        shippingMinor: 0,
        totalMinor: 150000,
        items: [{ quantity: 1, restockedQty: 1, unitCostMinor: 60000 }], // Restocked -> COGS 0
      },
      {
        status: "pending", // Must be excluded from sales
        paymentStatus: "unpaid",
        subtotalMinor: 500000,
        discountMinor: 0,
        refundMinor: 0,
        shippingMinor: 0,
        totalMinor: 500000,
        items: [{ quantity: 5, restockedQty: 0, unitCostMinor: 100000 }],
      },
      {
        status: "cancelled", // Must be excluded from sales
        paymentStatus: "unpaid",
        subtotalMinor: 300000,
        discountMinor: 0,
        refundMinor: 0,
        shippingMinor: 0,
        totalMinor: 300000,
        items: [{ quantity: 3, restockedQty: 0, unitCostMinor: 100000 }],
      },
    ];

    const entries = [
      { entryType: "other_income", amountMinor: 20000, isDeleted: false },       // +৳200
      { entryType: "operating_expense", amountMinor: 100000, isDeleted: false }, // -৳1,000
      { entryType: "inventory_purchase", amountMinor: 500000, isDeleted: false }, // Must NOT reduce Net Profit (prevents double counting COGS)
    ];

    const res = finance.computeFinancialSummary(orders, entries);

    expect(res.totalOrders).toBe(5);
    expect(res.completedOrders).toBe(2);
    expect(res.pendingOrders).toBe(1);
    expect(res.cancelledOrders).toBe(1);
    expect(res.returnedOrders).toBe(1);

    // Gross Sales = 4000 + 2000 + 1500 = 7500 (750000 minor)
    // Net Sales = 7500 - 500 discount - 1500 refund = 5500 (550000 minor)
    expect(res.netSalesRevenueMinor).toBe(550000);
    // COGS = 2000 + 800 + 0 (restocked) = 2800 (280000 minor)
    expect(res.cogsMinor).toBe(280000);
    // Gross Profit = 5500 - 2800 = 2700 (270000 minor)
    expect(res.grossProfitMinor).toBe(270000);
    // Net Profit = 2700 + 80 shipping + 200 other - 1000 opex = 1980 (198000 minor)
    expect(res.netProfitMinor).toBe(198000);
    // Cash vs COD Receivable
    expect(res.collectedCashMinor).toBe(358000);
    expect(res.unpaidCodReceivablesMinor).toBe(200000);
  });

  it("handles zero revenue safely without NaN or Infinity", () => {
    const res = finance.computeFinancialSummary([], []);
    expect(res.grossProfitMarginPct).toBe(0);
    expect(res.netProfitMarginPct).toBe(0);
    expect(res.averageOrderValueMinor).toBe(0);
  });
});
