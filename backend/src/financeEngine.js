/**
 * DEKOY Business Finance & Date Range Engine
 * - Default timezone: Asia/Dhaka (UTC+06:00)
 * - Monetary values: integer minor units (paisa; 100 paisa = 1 BDT)
 * - Sales recognition basis: delivered orders (with refunds/returns applied cleanly);
 *   pending and cancelled orders are strictly excluded from recognized sales.
 */

const DHAKA_OFFSET_MS = 6 * 60 * 60 * 1000;
const HOUR_MS = 60 * 60 * 1000;
const DAY_MS = 24 * HOUR_MS;
const RECOGNIZED_STATUSES = ["delivered", "partially_returned", "returned"];
const ORDER_STATUS_GROUPS = {
  pending: ["pending"],
  confirmed: ["confirmed", "packed", "processing"],
  shipped: ["shipped", "out_for_delivery", "delivery_failed"],
  delivered: ["delivered"],
  cancelled: ["cancelled"],
  returned: ["returned", "partially_returned", "returning_to_origin", "returned_to_origin"],
};
const PENDING_RETURN_STATUSES = ["requested", "approved", "in_transit", "received", "under_inspection"];

function validDateKey(key) {
  if (typeof key !== "string" || !/^\d{4}-\d{2}-\d{2}$/.test(key)) return false;
  const date = new Date(key);
  return Number.isFinite(date.getTime()) && date.toISOString().slice(0, 10) === key && key >= "1900-01-01";
}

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

  if (preset === "custom" && validDateKey(from) && validDateKey(to)) {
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

function inRange(range) {
  return { $gte: range.startUtc, $lte: range.endUtc };
}

// Preserve the reporting cohort: order figures follow the order creation date;
// manual ledger activity follows its transaction date.
function financialPeriodFilters(range) {
  return {
    orders: { createdAt: inRange(range) },
    entries: { isDeleted: { $ne: true }, transactionDate: inRange(range) },
  };
}

function splitMinor(total, weights) {
  const weightTotal = weights.reduce((sum, weight) => sum + weight, 0);
  let runningWeight = 0;
  let allocated = 0;
  return weights.map((weight) => {
    runningWeight += weight;
    const cumulative = weightTotal ? Math.round(total * (runningWeight / weightTotal)) : 0;
    const share = cumulative - allocated;
    allocated = cumulative;
    return share;
  });
}

function measureOrderSale(order) {
  if (!RECOGNIZED_STATUSES.includes(order.status)) return null;
  const grossSalesMinor = order.subtotalMinor || 0;
  const discountsMinor = order.discountMinor || 0;
  const shippingMinor = order.shippingMinor || 0;
  const refundMinor = order.refundMinor || 0;
  const paidProductMinor = Math.max(0, grossSalesMinor - discountsMinor);
  // Existing refunds carry an amount only. Apply it first to products, then
  // delivery. Any excess (for example refunded tax) does not reduce sales.
  const productRefundsMinor = Math.min(refundMinor, paidProductMinor);
  const recognizedShippingMinor = shippingMinor - Math.min(shippingMinor, refundMinor - productRefundsMinor);
  const netSalesRevenueMinor = paidProductMinor - productRefundsMinor;
  let cogsMinor = 0;
  let missingCostUnits = 0;
  for (const item of order.items || []) {
    const costedQty = Math.max(0, (item.quantity || 0) - (item.restockedQty || 0));
    if (item.unitCostMinor > 0) cogsMinor += item.unitCostMinor * costedQty;
    else missingCostUnits += costedQty;
  }
  return {
    grossSalesMinor, discountsMinor, productRefundsMinor, recognizedShippingMinor,
    netSalesRevenueMinor, cogsMinor, missingCostUnits,
    orderSalesMinor: netSalesRevenueMinor + recognizedShippingMinor,
  };
}

function measureProductSales(order, sale = measureOrderSale(order)) {
  const items = order.items || [];
  if (!sale || !items.length) return [];
  const prices = items.map((item) => item.lineTotalMinor ?? (item.unitPriceMinor || 0) * item.quantity);
  const recordedDiscounts = items.map((item) => item.allocatedDiscountMinor || 0);
  const discounts = recordedDiscounts.reduce((sum, value) => sum + value, 0) === sale.discountsMinor
    ? recordedDiscounts
    : splitMinor(sale.discountsMinor, prices);
  const lineSales = prices.map((price, i) => Math.max(0, price - discounts[i]));
  const returnedUnits = (item) => Math.min(item.quantity, Math.max(item.returnedQty || 0, item.restockedQty || 0));
  const returnedValue = items.map((item, i) => item.quantity > 0
    ? Math.round(lineSales[i] * returnedUnits(item) / item.quantity)
    : 0);
  const returnedRefunds = splitMinor(Math.min(sale.productRefundsMinor, returnedValue.reduce((a, b) => a + b, 0)), returnedValue);
  const remainingValues = lineSales.map((amount, i) => amount - returnedRefunds[i]);
  const remainingRefund = sale.productRefundsMinor - returnedRefunds.reduce((a, b) => a + b, 0);
  const otherRefunds = splitMinor(remainingRefund, remainingValues);
  return items.map((item, i) => {
    const costedQty = Math.max(0, item.quantity - (item.restockedQty || 0));
    return {
      item,
      units: Math.max(0, item.quantity - returnedUnits(item)),
      revenueMinor: Math.max(0, remainingValues[i] - otherRefunds[i]),
      cogsMinor: (item.unitCostMinor || 0) * costedQty,
      missingCostUnits: item.unitCostMinor > 0 ? 0 : costedQty,
    };
  });
}

function measureOrderPayment(order) {
  const outstandingBalance = Math.max(0, (order.totalMinor || 0) - (order.refundMinor || 0));
  const recordedReceipt = order.paymentCollectedMinor || (order.paymentStatus === "paid" ? order.totalMinor || 0 : 0);
  const settlement = order.settledMinor || 0;
  const refund = order.refundMinor || 0;
  // "Record Payment Received" records business cash. Legacy settlements may
  // describe the same COD receipt, so use the larger record instead of adding.
  const receivedMinor = Math.max(0, Math.max(recordedReceipt, settlement) - refund);
  const settledBalance = Math.max(0, settlement + (order.courierDeductionsMinor || 0) - refund);
  const dueMinor = ["delivered", "partially_returned"].includes(order.status)
    ? Math.max(0, outstandingBalance - Math.max(receivedMinor, settledBalance))
    : 0;
  return { receivedMinor, dueMinor };
}

function outstandingCodFilter() {
  const refund = { $ifNull: ["$refundMinor", 0] };
  const recorded = { $cond: [
    { $gt: [{ $ifNull: ["$paymentCollectedMinor", 0] }, 0] },
    "$paymentCollectedMinor",
    { $cond: [{ $eq: ["$paymentStatus", "paid"] }, "$totalMinor", 0] },
  ] };
  return {
    status: { $in: ["delivered", "partially_returned"] },
    paymentMethod: { $in: ["cod", null] },
    $expr: { $gt: [
      "$totalMinor",
      { $max: [refund, recorded, { $add: [
        { $ifNull: ["$settledMinor", 0] }, { $ifNull: ["$courierDeductionsMinor", 0] },
      ] }] },
    ] },
  };
}

function buildFinancialTrend(orders, entries, range, { daily = false, financialStatement = false } = {}) {
  const days = Math.ceil((range.endUtc - range.startUtc + 1) / DAY_MS);
  const granularity = daily ? "day" : days === 1 ? "hour" : days <= 31 ? "day" : days <= (financialStatement ? 120 : 366) ? "week" : (financialStatement && range.isAllTime) || days <= 2192 ? "month" : "year";
  const step = { hour: HOUR_MS, day: DAY_MS, week: 7 * DAY_MS }[granularity];
  const start = range.startUtc.getTime();
  const groups = new Map();
  const getKey = (raw) => {
    const date = new Date(raw);
    if (granularity === "month") return toDhakaDateKey(date).slice(0, 7);
    if (granularity === "year") return toDhakaDateKey(date).slice(0, 4);
    const bucket = new Date(start + Math.floor((date.getTime() - start) / step) * step);
    const key = toDhakaDateKey(bucket);
    if (granularity !== "hour") return key;
    return `${key}T${new Date(bucket.getTime() + DHAKA_OFFSET_MS).toISOString().slice(11, 16)}`;
  };
  const group = (date) => {
    const key = getKey(date);
    if (!groups.has(key)) groups.set(key, { orders: [], entries: [] });
    return groups.get(key);
  };
  if (!daily && !range.isAllTime) {
    if (step) {
      for (let time = start; time <= range.endUtc.getTime(); time += step) group(time);
    } else if (granularity === "month") {
      let key = range.fromKey.slice(0, 7);
      while (key <= range.toKey.slice(0, 7)) {
        group(dhakaStartOfDayUtc(`${key}-01`));
        key = addDaysToKey(`${key}-01`, 32).slice(0, 7);
      }
    } else {
      for (let year = Number(range.fromKey.slice(0, 4)); year <= Number(range.toKey.slice(0, 4)); year += 1) {
        group(dhakaStartOfDayUtc(`${year}-01-01`));
      }
    }
  }
  for (const order of orders) group(order.createdAt).orders.push(order);
  for (const entry of entries) {
    if (["other_income", "operating_expense"].includes(entry.entryType)) group(entry.transactionDate).entries.push(entry);
  }
  return {
    granularity,
    points: [...groups.entries()].sort(([left], [right]) => left.localeCompare(right)).map(([date, bucket]) => {
      const summary = computeFinancialSummary(bucket.orders, bucket.entries);
      return {
        date,
        salesMinor: summary.orderSalesMinor,
        expensesMinor: summary.totalExpensesMinor,
        operatingExpensesMinor: summary.operatingExpensesMinor,
        revenueMinor: summary.totalRecognizedRevenueMinor,
        netProfitMinor: summary.netProfitMinor,
        missingCostUnits: summary.missingCostUnits,
        hasActivity: bucket.orders.some((order) => RECOGNIZED_STATUSES.includes(order.status)) || bucket.entries.length > 0,
        orders: summary.totalOrders,
        delivered: summary.completedOrders,
        returned: summary.returnedOrders,
      };
    }),
  };
}

/**
 * Pure P&L computation adhering strictly to Section 11 formulas.
 */
function computeFinancialSummary(orders, financialEntries) {
  const totalOrders = orders.length;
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
  let orderRefundsMinor = 0;
  let cogsMinor = 0;
  let recognizedShippingMinor = 0;
  let unpaidCodReceivablesMinor = 0;
  let pendingCourierSettlementsMinor = 0;
  let totalSettledMinor = 0;
  let courierDeductionsMinor = 0;
  let collectedCashMinor = 0;
  let paymentDueMinor = 0;
  let missingCostUnits = 0;
  const orderStatusCounts = Object.fromEntries(Object.keys(ORDER_STATUS_GROUPS).map((key) => [key, 0]));

  for (const order of orders) {
    const st = order.status;
    const group = Object.keys(ORDER_STATUS_GROUPS).find((key) => ORDER_STATUS_GROUPS[key].includes(st));
    if (group) orderStatusCounts[group] += 1;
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
    const sale = measureOrderSale(order);
    const payment = measureOrderPayment(order);
    collectedCashMinor += payment.receivedMinor;
    paymentDueMinor += payment.dueMinor;
    if (!order.paymentMethod || order.paymentMethod === "cod") unpaidCodReceivablesMinor += payment.dueMinor;
    if (!sale) continue;

    grossProductSalesMinor += sale.grossSalesMinor;
    discountsMinor += sale.discountsMinor;
    productRefundsMinor += sale.productRefundsMinor;
    orderRefundsMinor += order.refundMinor || 0;
    recognizedShippingMinor += sale.recognizedShippingMinor;
    cogsMinor += sale.cogsMinor;
    missingCostUnits += sale.missingCostUnits;

    // Pending courier settlement = collected/deliverable COD not yet settled or deducted by courier
    if (order.settlementStatus === "pending" || order.settlementStatus === "partially_settled") {
      const netOrderCash = Math.max(0, (order.totalMinor || 0) - (order.refundMinor || 0));
      const base = order.paymentCollectedMinor || netOrderCash;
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
  let personalOperatingExpensesMinor = 0;
  let personalInventoryPurchasesMinor = 0;
  let returnRelatedExpensesMinor = 0;

  for (const entry of financialEntries) {
    if (entry.isDeleted) continue;
    if (entry.entryType === "other_income") {
      otherIncomeMinor += entry.amountMinor || 0;
    } else if (entry.entryType === "operating_expense") {
      operatingExpensesMinor += entry.amountMinor || 0;
      if (entry.fundingSource === "personal_fund") personalOperatingExpensesMinor += entry.amountMinor || 0;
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
      if (entry.fundingSource === "personal_fund") personalInventoryPurchasesMinor += entry.amountMinor || 0;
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
    orderStatusCounts,
    deliverySuccessRatePct,
    cancellationRatePct,
    returnRatePct,
    grossSalesMinor: grossProductSalesMinor,
    discountsMinor,
    productRefundsMinor,
    orderRefundsMinor,
    netSalesRevenueMinor,
    cogsMinor,
    missingCostUnits,
    grossProfitMinor,
    grossProfitMarginPct,
    recognizedShippingMinor,
    orderSalesMinor: netSalesRevenueMinor + recognizedShippingMinor,
    otherIncomeMinor,
    operatingExpensesMinor,
    totalExpensesMinor: cogsMinor + operatingExpensesMinor,
    returnRelatedExpensesMinor,
    inventoryPurchasesMinor,
    personalOperatingExpensesMinor,
    personalInventoryPurchasesMinor,
    businessOperatingExpensesMinor: operatingExpensesMinor - personalOperatingExpensesMinor,
    businessInventoryPurchasesMinor: inventoryPurchasesMinor - personalInventoryPurchasesMinor,
    totalRecognizedRevenueMinor,
    netProfitMinor,
    netProfitMarginPct,
    averageOrderValueMinor,
    unpaidCodReceivablesMinor,
    pendingCourierSettlementsMinor,
    totalSettledMinor,
    courierDeductionsMinor,
    collectedCashMinor,
    paymentDueMinor,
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
  const values = active.map((shareholder) => Number(shareholder.ownershipPercent));
  const validPrecision = values.every((value) => Number.isFinite(value) && value >= 0 && value <= 100 && Math.abs(value * 100 - Math.round(value * 100)) < 1e-8);
  const totalPoints = values.reduce((sum, value) => sum + Math.round(value * 100), 0);
  const totalPercent = Number.isFinite(totalPoints) ? totalPoints / 100 : 0;
  const valid = validPrecision && totalPoints === 10000;
  return {
    valid,
    totalPercent,
    message: valid
      ? "Valid"
      : `Total active shareholder ownership must equal 100% (currently ${totalPercent}%).`,
  };
}

function profitStatementRows(summary) {
  return [
    ["Product sales", summary.grossSalesMinor],
    ["Discounts", -summary.discountsMinor],
    ["Product refunds and returns", -summary.productRefundsMinor],
    ["Net product sales", summary.netSalesRevenueMinor],
    ["Product cost (COGS)", -summary.cogsMinor],
    ["Gross profit", summary.grossProfitMinor],
    ["Delivery income after refunds", summary.recognizedShippingMinor],
    ["Other business income", summary.otherIncomeMinor],
    ["Operating expenses", -summary.operatingExpensesMinor],
    ["Total income", summary.totalRecognizedRevenueMinor],
    ["Total P&L costs", summary.totalExpensesMinor],
    [summary.netProfitMinor < 0 ? "Net loss" : "Net profit", summary.netProfitMinor],
  ];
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
  dhakaStartOfDayUtc,
  validDateKey,
  financialPeriodFilters,
  ORDER_STATUS_GROUPS,
  RECOGNIZED_STATUSES,
  PENDING_RETURN_STATUSES,
  outstandingCodFilter,
  measureOrderSale,
  measureOrderPayment,
  measureProductSales,
  buildFinancialTrend,
  profitStatementRows,
  computeFinancialSummary,
  validateActiveOwnershipTotal,
  computeShareholderExpenseSummary,
};
