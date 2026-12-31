/**
 * DEKOY Business Finance & Date Range Engine
 * - Default timezone: Asia/Dhaka (UTC+06:00)
 * - Monetary values: integer minor units (paisa; 100 paisa = 1 BDT)
 * - Sales recognition basis: delivered orders (with refunds/returns applied cleanly);
 *   pending and cancelled orders are strictly excluded from recognized sales.
 */

const DHAKA_OFFSET_MS = 6 * 60 * 60 * 1000;

function toDhakaDateKey(date) {
  const shifted = new Date(date.getTime() + DHAKA_OFFSET_MS);
  return shifted.toISOString().slice(0, 10);
}

function dhakaStartOfDayUtc(dateKey) {
  const [y, m, d] = dateKey.split("-").map(Number);
  return new Date(Date.UTC(y, m - 1, d, 0, 0, 0, 0) - DHAKA_OFFSET_MS);
}

function dhakaEndOfDayUtc(dateKey) {
  const [y, m, d] = dateKey.split("-").map(Number);
  return new Date(Date.UTC(y, m - 1, d, 23, 59, 59, 999) - DHAKA_OFFSET_MS);
}

function addDaysToKey(dateKey, deltaDays) {
  const [y, m, d] = dateKey.split("-").map(Number);
  const dt = new Date(Date.UTC(y, m - 1, d + deltaDays));
  return dt.toISOString().slice(0, 10);
}

function resolveDateRange({ preset = "30d", from, to, now = new Date() } = {}) {
  const todayKey = toDhakaDateKey(now);
  let startKey = todayKey;
  let endKey = todayKey;

  if (preset === "all") {
    return {
      preset: "all",
      isAllTime: true,
      fromKey: "All Time",
      toKey: todayKey,
      startUtc: new Date(0),
      endUtc: dhakaEndOfDayUtc(todayKey),
    };
  }

  if (preset === "custom" && from && to && /^\d{4}-\d{2}-\d{2}$/.test(from) && /^\d{4}-\d{2}-\d{2}$/.test(to)) {
    startKey = from <= to ? from : to;
    endKey = from <= to ? to : from;
  } else if (preset === "today") {
    startKey = todayKey;
    endKey = todayKey;
  } else if (preset === "15d") {
    startKey = addDaysToKey(todayKey, -14);
  } else if (preset === "90d") {
    startKey = addDaysToKey(todayKey, -89);
  } else {
    // default 30d
    preset = "30d";
    startKey = addDaysToKey(todayKey, -29);
  }

  return {
    preset,
    isAllTime: false,
    fromKey: startKey,
    toKey: endKey,
    startUtc: dhakaStartOfDayUtc(startKey),
    endUtc: dhakaEndOfDayUtc(endKey),
  };
}

/**
 * Pure P&L computation adhering strictly to Section 11 formulas.
 */
function computeFinancialSummary(orders, financialEntries) {
  let totalOrders = orders.length;
  let completedOrders = 0;
  let pendingOrders = 0;
  let confirmedOrders = 0;
  let processingOrders = 0;
  let shippedOrders = 0;
  let failedDeliveryOrders = 0;
  let cancelledOrders = 0;
  let returnedOrders = 0;

  let grossProductSalesMinor = 0;
  let discountsMinor = 0;
  let productRefundsMinor = 0;
  let cogsMinor = 0;
  let recognizedShippingMinor = 0;
  let unpaidCodReceivablesMinor = 0;
  let pendingCourierSettlementsMinor = 0;
  let totalSettledMinor = 0;
  let courierDeductionsMinor = 0;
  let collectedCashMinor = 0;

  for (const order of orders) {
    const st = order.status;
    if (st === "delivered") completedOrders += 1;
    else if (st === "cancelled") cancelledOrders += 1;
    else if (st === "returned" || st === "partially_returned") returnedOrders += 1;
    else if (st === "delivery_failed" || st === "returning_to_origin" || st === "returned_to_origin") {
      failedDeliveryOrders += 1;
    } else if (st === "confirmed") {
      confirmedOrders += 1;
      pendingOrders += 1;
    } else if (st === "packed" || st === "processing") {
      processingOrders += 1;
      pendingOrders += 1;
    } else if (st === "shipped" || st === "out_for_delivery") {
      shippedOrders += 1;
      pendingOrders += 1;
    } else {
      pendingOrders += 1;
    }

    totalSettledMinor += order.settledMinor || 0;
    courierDeductionsMinor += order.courierDeductionsMinor || 0;

    // Recognize delivered, partially_returned, and returned (with refund/restock adjustments).
    // Strictly exclude pending, confirmed, processing, shipped, cancelled, delivery_failed, and RTO!
    const isRecognized =
      st === "delivered" || st === "partially_returned" || st === "returned";
    if (!isRecognized) continue;

    grossProductSalesMinor += order.subtotalMinor || 0;
    discountsMinor += order.discountMinor || 0;
    productRefundsMinor += order.refundMinor || 0;
    recognizedShippingMinor += order.shippingMinor || 0;

    for (const item of order.items || []) {
      const restocked = Math.min(item.quantity || 0, item.restockedQty || 0);
      const netCostedQty = Math.max(0, (item.quantity || 0) - restocked);
      cogsMinor += (item.unitCostMinor || 0) * netCostedQty;
    }

    const netOrderCash = Math.max(0, (order.totalMinor || 0) - (order.refundMinor || 0));
    const collected =
      order.paymentCollectedMinor > 0
        ? order.paymentCollectedMinor
        : order.paymentStatus === "paid"
          ? netOrderCash
          : 0;

    if (order.paymentStatus === "paid" || collected >= netOrderCash) {
      collectedCashMinor += Math.max(0, collected - (order.refundMinor || 0));
    } else if (st === "delivered" && order.paymentStatus !== "refunded") {
      const remainingCod = Math.max(0, netOrderCash - collected);
      unpaidCodReceivablesMinor += remainingCod;
      if (collected > 0) collectedCashMinor += collected;
    }

    // Pending courier settlement = collected/deliverable COD not yet settled or deducted by courier
    if (order.settlementStatus === "pending" || order.settlementStatus === "partially_settled") {
      const base = collected > 0 ? collected : netOrderCash;
      const pendingSett = Math.max(
        0,
        base - (order.settledMinor || 0) - (order.courierDeductionsMinor || 0)
      );
      pendingCourierSettlementsMinor += pendingSett;
    }
  }

  let otherIncomeMinor = 0;
  let operatingExpensesMinor = 0;
  let inventoryPurchasesMinor = 0;
  let returnRelatedExpensesMinor = 0;

  for (const entry of financialEntries) {
    if (entry.isDeleted) continue;
    if (entry.entryType === "other_income") {
      otherIncomeMinor += entry.amountMinor || 0;
    } else if (entry.entryType === "operating_expense") {
      operatingExpensesMinor += entry.amountMinor || 0;
      if (
        String(entry.category || "").toLowerCase().includes("return") ||
        String(entry.referenceNumber || "").startsWith("RET-") ||
        String(entry.referenceNumber || "").startsWith("RTO-")
      ) {
        returnRelatedExpensesMinor += entry.amountMinor || 0;
      }
    } else if (entry.entryType === "inventory_purchase") {
      // Tracked separately from operating expenses to prevent double-counting COGS
      inventoryPurchasesMinor += entry.amountMinor || 0;
    }
  }

  const netSalesRevenueMinor =
    grossProductSalesMinor - discountsMinor - productRefundsMinor;
  const grossProfitMinor = netSalesRevenueMinor - cogsMinor;
  const grossProfitMarginPct =
    netSalesRevenueMinor > 0
      ? Number(((grossProfitMinor / netSalesRevenueMinor) * 100).toFixed(2))
      : 0;

  const totalRecognizedRevenueMinor =
    netSalesRevenueMinor + recognizedShippingMinor + otherIncomeMinor;
  const netProfitMinor =
    grossProfitMinor +
    recognizedShippingMinor +
    otherIncomeMinor -
    operatingExpensesMinor;
  const netProfitMarginPct =
    totalRecognizedRevenueMinor > 0
      ? Number(((netProfitMinor / totalRecognizedRevenueMinor) * 100).toFixed(2))
      : 0;

  const recognizedOrderCount = completedOrders + returnedOrders;
  const averageOrderValueMinor =
    recognizedOrderCount > 0
      ? Math.round(netSalesRevenueMinor / recognizedOrderCount)
      : 0;

  // Documented denominators:
  // Delivery Success Rate = (Delivered + Partially/Fully Returned) / (Delivered Cohort + Failed/RTO)
  const deliveryAttemptCohort = recognizedOrderCount + failedDeliveryOrders;
  const deliverySuccessRatePct =
    deliveryAttemptCohort > 0
      ? Number(((recognizedOrderCount / deliveryAttemptCohort) * 100).toFixed(2))
      : 0;
  // Cancellation Rate = Cancelled / Total Orders
  const cancellationRatePct =
    totalOrders > 0 ? Number(((cancelledOrders / totalOrders) * 100).toFixed(2)) : 0;
  // Return Rate = (Returned + Partially Returned) / Delivered Cohort
  const returnRatePct =
    recognizedOrderCount > 0
      ? Number(((returnedOrders / recognizedOrderCount) * 100).toFixed(2))
      : 0;

  return {
    totalOrders,
    completedOrders,
    pendingOrders,
    confirmedOrders,
    processingOrders,
    shippedOrders,
    failedDeliveryOrders,
    cancelledOrders,
    returnedOrders,
    deliverySuccessRatePct,
    cancellationRatePct,
    returnRatePct,
    grossSalesMinor: grossProductSalesMinor,
    discountsMinor,
    productRefundsMinor,
    netSalesRevenueMinor,
    cogsMinor,
    grossProfitMinor,
    grossProfitMarginPct,
    recognizedShippingMinor,
    otherIncomeMinor,
    operatingExpensesMinor,
    returnRelatedExpensesMinor,
    inventoryPurchasesMinor,
    totalRecognizedRevenueMinor,
    netProfitMinor,
    netProfitMarginPct,
    averageOrderValueMinor,
    unpaidCodReceivablesMinor,
    pendingCourierSettlementsMinor,
    totalSettledMinor,
    courierDeductionsMinor,
    collectedCashMinor,
  };
}

/**
 * Validates that total ownership percentage across active shareholders equals 100%.
 */
function validateActiveOwnershipTotal(shareholders) {
  const active = (shareholders || []).filter((s) => s.status === "active");
  if (active.length === 0) {
    return {
      valid: false,
      totalPercent: 0,
      message: "At least one active shareholder is required with 100% total ownership.",
    };
  }
  const totalPercent = Number(
    active.reduce((sum, s) => sum + Number(s.ownershipPercent || 0), 0).toFixed(2)
  );
  const valid = Math.abs(totalPercent - 100) <= 0.01;
  return {
    valid,
    totalPercent,
    message: valid
      ? "Valid"
      : `Total active shareholder ownership must equal 100% (currently ${totalPercent}%).`,
  };
}

/**
 * Computes shareholder expense attribution & funding summary from real records.
 * - Keeps operating_expense and inventory_purchase distinct (never double-counted in P&L).
 * - Never treats shareholder personal contributions as sales revenue.
 * - Contribution differences are strictly informational (do not create debts/liabilities).
 */
function computeShareholderExpenseSummary(shareholders, financialEntries) {
  const validExpenseEntries = (financialEntries || []).filter(
    (e) =>
      !e.isDeleted &&
      (e.entryType === "operating_expense" || e.entryType === "inventory_purchase")
  );

  let totalExpensesMinor = 0;
  let operatingExpensesMinor = 0;
  let inventoryPurchasesMinor = 0;
  let personalFundedMinor = 0;
  let businessFundedMinor = 0;

  const byShareholder = new Map();
  for (const sh of shareholders || []) {
    const id = String(sh.id || sh._id);
    byShareholder.set(id, {
      shareholderId: id,
      name: sh.name,
      ownershipPercent: Number(sh.ownershipPercent || 0),
      status: sh.status || "active",
      notes: sh.notes || "",
      totalPaidMinor: 0,
      personalFundedMinor: 0,
      businessFundedMinor: 0,
      operatingExpensesMinor: 0,
      inventoryPurchasesMinor: 0,
      expenseCount: 0,
    });
  }

  const categoryMap = new Map();

  for (const entry of validExpenseEntries) {
    const amt = Number(entry.amountMinor || 0);
    totalExpensesMinor += amt;
    if (entry.entryType === "operating_expense") operatingExpensesMinor += amt;
    else if (entry.entryType === "inventory_purchase") inventoryPurchasesMinor += amt;

    const isPersonal = entry.fundingSource === "personal_fund";
    if (isPersonal) personalFundedMinor += amt;
    else businessFundedMinor += amt;

    // Category breakdown
    const catKey = entry.category || "Uncategorized";
    const catRow = categoryMap.get(catKey) || {
      category: catKey,
      amountMinor: 0,
      personalMinor: 0,
      businessMinor: 0,
      count: 0,
    };
    catRow.amountMinor += amt;
    if (isPersonal) catRow.personalMinor += amt;
    else catRow.businessMinor += amt;
    catRow.count += 1;
    categoryMap.set(catKey, catRow);

    // Attribute to shareholder (preserving historical entries even if archived/unlisted)
    const shId = entry.paidByShareholderId ? String(entry.paidByShareholderId) : "";
    if (shId) {
      if (!byShareholder.has(shId)) {
        byShareholder.set(shId, {
          shareholderId: shId,
          name: entry.paidByShareholderName || "Archived Shareholder",
          ownershipPercent: 0,
          status: "inactive",
          notes: "",
          totalPaidMinor: 0,
          personalFundedMinor: 0,
          businessFundedMinor: 0,
          operatingExpensesMinor: 0,
          inventoryPurchasesMinor: 0,
          expenseCount: 0,
        });
      }
      const row = byShareholder.get(shId);
      row.totalPaidMinor += amt;
      if (isPersonal) row.personalFundedMinor += amt;
      else row.businessFundedMinor += amt;
      if (entry.entryType === "operating_expense") row.operatingExpensesMinor += amt;
      else row.inventoryPurchasesMinor += amt;
      row.expenseCount += 1;
    }
  }

  const activeShareholders = Array.from(byShareholder.values()).filter(
    (s) => s.status === "active"
  );
  const activeCount = activeShareholders.length;
  const equalPersonalBenchmarkMinor =
    activeCount > 0 ? Math.round(personalFundedMinor / activeCount) : 0;
  const equalTotalBenchmarkMinor =
    activeCount > 0 ? Math.round(totalExpensesMinor / activeCount) : 0;

  const shareholderStats = Array.from(byShareholder.values()).map((s) => {
    const personalSharePct =
      personalFundedMinor > 0
        ? Number(((s.personalFundedMinor / personalFundedMinor) * 100).toFixed(2))
        : 0;
    const totalSharePct =
      totalExpensesMinor > 0
        ? Number(((s.totalPaidMinor / totalExpensesMinor) * 100).toFixed(2))
        : 0;
    const differenceFromEqualMinor =
      s.status === "active" ? s.personalFundedMinor - equalPersonalBenchmarkMinor : 0;

    return {
      ...s,
      personalSharePct,
      totalSharePct,
      equalBenchmarkMinor: s.status === "active" ? equalPersonalBenchmarkMinor : 0,
      differenceFromEqualMinor,
    };
  });

  return {
    totalExpensesMinor,
    operatingExpensesMinor,
    inventoryPurchasesMinor,
    personalFundedMinor,
    businessFundedMinor,
    activeShareholderCount: activeCount,
    equalPersonalBenchmarkMinor,
    equalTotalBenchmarkMinor,
    shareholders: shareholderStats,
    categoryBreakdown: Array.from(categoryMap.values()).sort(
      (a, b) => b.amountMinor - a.amountMinor
    ),
  };
}

module.exports = {
  DHAKA_OFFSET_MS,
  toDhakaDateKey,
  resolveDateRange,
  computeFinancialSummary,
  validateActiveOwnershipTotal,
  computeShareholderExpenseSummary,
};
