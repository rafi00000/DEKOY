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

  it("reconciles a fully refunded order including delivery without negative product sales", () => {
    const order = {
      status: "returned", subtotalMinor: 185000, shippingMinor: 8000,
      totalMinor: 193000, refundMinor: 193000, paymentStatus: "refunded",
      paymentCollectedMinor: 193000, settledMinor: 185000,
      items: [{ quantity: 1, returnedQty: 1, restockedQty: 1, unitCostMinor: 0, lineTotalMinor: 185000 }],
    };
    const summary = finance.computeFinancialSummary([order], [
      { entryType: "sales_income", amountMinor: 193000 },
      { entryType: "operating_expense", amountMinor: 232000, fundingSource: "personal_fund" },
      { entryType: "inventory_purchase", amountMinor: 100000, fundingSource: "business_fund" },
    ]);
    expect(summary).toMatchObject({
      netSalesRevenueMinor: 0, recognizedShippingMinor: 0, netProfitMinor: -232000,
      totalExpensesMinor: 232000, collectedCashMinor: 0, paymentDueMinor: 0, missingCostUnits: 0,
      productRefundsMinor: 185000, orderRefundsMinor: 193000,
    });
    expect(finance.measureProductSales(order)).toMatchObject([{ units: 0, revenueMinor: 0, cogsMinor: 0 }]);
  });

  it("allocates discounts and partial refunds once, keeps damaged product costs and excludes cancelled sales", () => {
    const partialReturn = {
      status: "partially_returned", subtotalMinor: 150001, discountMinor: 20000,
      shippingMinor: 8000, refundMinor: 33000, totalMinor: 138001,
      paymentStatus: "partially_refunded", paymentCollectedMinor: 100000,
      items: [
        { quantity: 2, returnedQty: 1, restockedQty: 0, lineTotalMinor: 90001, unitCostMinor: 17000 },
        { quantity: 1, lineTotalMinor: 60000, unitCostMinor: 0 },
      ],
    };
    const summary = finance.computeFinancialSummary([
      partialReturn,
      { status: "cancelled", subtotalMinor: 500000, shippingMinor: 8000, refundMinor: 508000, paymentCollectedMinor: 508000 },
    ], []);
    expect(summary).toMatchObject({
      orderSalesMinor: 105001, totalExpensesMinor: 34000, netProfitMinor: 71001,
      netSalesRevenueMinor: 97001, collectedCashMinor: 67000, paymentDueMinor: 38001, missingCostUnits: 1,
    });
    const [returned, retained] = finance.measureProductSales(partialReturn);
    expect(returned).toMatchObject({ units: 1, revenueMinor: 45001, cogsMinor: 34000 });
    expect(retained).toMatchObject({ units: 1, revenueMinor: 52000, missingCostUnits: 1 });
  });

  it("nets refunds once and does not add two overlapping COD receipt records", () => {
    expect(finance.measureOrderPayment({
      status: "delivered", totalMinor: 193000, paymentStatus: "paid", refundMinor: 30000,
    })).toEqual({ receivedMinor: 163000, dueMinor: 0 });
    expect(finance.measureOrderPayment({
      status: "delivered", totalMinor: 193000, paymentStatus: "unpaid",
      settledMinor: 185000, courierDeductionsMinor: 8000,
    })).toEqual({ receivedMinor: 185000, dueMinor: 0 });
    expect(finance.measureOrderPayment({
      status: "delivered", totalMinor: 193000, paymentStatus: "paid",
      paymentCollectedMinor: 193000, settledMinor: 185000, courierDeductionsMinor: 8000,
    })).toEqual({ receivedMinor: 193000, dueMinor: 0 });
    expect(finance.measureOrderPayment({
      status: "pending", totalMinor: 193000, paymentStatus: "unpaid",
    })).toEqual({ receivedMinor: 0, dueMinor: 0 });
  });

  it("reconciles the finance statement and separates shareholder funding from business outflows", () => {
    const order = {
      status: "delivered", totalMinor: 51000, subtotalMinor: 50000, shippingMinor: 1000,
      items: [{ quantity: 1, unitCostMinor: 10000 }],
    };
    const entries = [
      { entryType: "other_income", amountMinor: 2000 },
      { entryType: "operating_expense", amountMinor: 9000, fundingSource: "personal_fund" },
      { entryType: "operating_expense", amountMinor: 3000, fundingSource: "business_fund" },
      { entryType: "inventory_purchase", amountMinor: 12000, fundingSource: "personal_fund" },
      { entryType: "inventory_purchase", amountMinor: 15000, fundingSource: "business_fund" },
      { entryType: "sales_income", amountMinor: 51000 },
    ];
    const summary = finance.computeFinancialSummary([order], entries);
    expect(summary).toMatchObject({
      totalRecognizedRevenueMinor: 53000, totalExpensesMinor: 22000, netProfitMinor: 31000,
      personalOperatingExpensesMinor: 9000, businessOperatingExpensesMinor: 3000,
      personalInventoryPurchasesMinor: 12000, businessInventoryPurchasesMinor: 15000,
    });
    expect(Object.fromEntries(finance.profitStatementRows(summary))).toMatchObject({
      "Total income": 53000, "Total P&L costs": 22000, "Net profit": 31000,
    });
    expect(finance.dhakaStartOfDayUtc("2026-12-31").toISOString()).toBe("2026-12-30T18:00:00.000Z");
  });

  it("requires active ownership to total exactly 100% at two-decimal precision", () => {
    const check = (...values: number[]) => finance.validateActiveOwnershipTotal(
      values.map(ownershipPercent => ({status:"active", ownershipPercent}))
    );
    expect(check(33.33, 33.33, 33.34).valid).toBe(true);
    expect(check(33.33, 33.33, 33.33).valid).toBe(false);
    expect(check(50, 50.01).valid).toBe(false);
    expect(check(49.995, 50.005).valid).toBe(false);
  });

  it("uses Dhaka report buckets and reconciles exact minor units across all presets", () => {
    const now = new Date("2026-12-30T18:15:00.000Z"); // Dec 31 just after midnight in Dhaka
    const orders = [
      {
        createdAt: now, status: "partially_returned", subtotalMinor: 10010,
        discountMinor: 701, refundMinor: 1500, shippingMinor: 300, totalMinor: 9609,
        items: [{ quantity: 2, returnedQty: 1, restockedQty: 1, unitCostMinor: 1803 }],
      },
      { createdAt: new Date("2026-12-31T00:00:00.000Z"), status: "pending" },
    ];
    const entries = [
      { transactionDate: new Date("2026-12-31T02:00:00.000Z"), entryType: "other_income", amountMinor: 210 },
      { transactionDate: new Date("2026-12-31T03:00:00.000Z"), entryType: "operating_expense", amountMinor: 9930 },
    ];
    const summary = finance.computeFinancialSummary(orders, entries);
    for (const [preset, granularity, buckets] of [
      ["today", "hour", 24], ["15d", "day", 15], ["30d", "day", 30], ["90d", "week", 13], ["custom", "month", 15],
    ] as const) {
      const range = finance.resolveDateRange({ preset, now, from: "2025-10-04", to: "2026-12-31" });
      const trend = finance.buildFinancialTrend(orders, entries, range);
      expect(trend.granularity).toBe(granularity);
      expect(trend.points).toHaveLength(buckets);
      for (const [key, total] of [
        ["salesMinor", summary.orderSalesMinor], ["expensesMinor", summary.totalExpensesMinor],
        ["netProfitMinor", summary.netProfitMinor], ["revenueMinor", summary.totalRecognizedRevenueMinor],
      ] as const) {
        expect(trend.points.reduce((sum: number, point: Record<string, number>) => sum + point[key], 0)).toBe(total);
      }
      expect(trend.points.some((point: { hasActivity: boolean }) => !point.hasActivity)).toBe(true);
    }
    const today = finance.resolveDateRange({ preset: "today", now });
    expect(today.fromKey).toBe("2026-12-31");
    expect(finance.buildFinancialTrend(orders, entries, today).points[0].salesMinor).toBe(8109);
    expect(finance.validDateKey("2026-02-29")).toBe(false);
    expect(finance.validDateKey("2024-02-29")).toBe(true);
    expect(finance.buildFinancialTrend([], [], today).points.every((point: { hasActivity: boolean }) => !point.hasActivity)).toBe(true);
  });
});
