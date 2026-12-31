/**
 * DEKOY Centralized Order Lifecycle State Machine & Recommendation Engine
 * Pure, server-side, deterministic functions (100% unit-testable).
 */

const FULFILLMENT_TRANSITIONS = {
  pending: ["pending", "confirmed", "cancelled"],
  confirmed: ["confirmed", "packed", "processing", "shipped", "cancelled"],
  packed: ["packed", "shipped", "cancelled"],
  processing: ["processing", "packed", "shipped", "cancelled"],
  shipped: [
    "shipped",
    "out_for_delivery",
    "delivered",
    "delivery_failed",
    "returning_to_origin",
    "returned_to_origin",
    "returned",
  ],
  out_for_delivery: [
    "out_for_delivery",
    "delivered",
    "delivery_failed",
    "returning_to_origin",
    "returned_to_origin",
    "returned",
  ],
  delivery_failed: [
    "delivery_failed",
    "out_for_delivery",
    "delivered",
    "returning_to_origin",
    "returned_to_origin",
    "returned",
  ],
  returning_to_origin: ["returning_to_origin", "returned_to_origin", "returned"],
  returned_to_origin: ["returned_to_origin"],
  delivered: ["delivered", "partially_returned", "returned"],
  partially_returned: ["partially_returned", "returned"],
  returned: ["returned"],
  cancelled: ["cancelled"],
};

const RETURN_TRANSITIONS = {
  requested: ["requested", "approved", "rejected"],
  approved: ["approved", "in_transit", "received", "rejected"],
  in_transit: ["in_transit", "received"],
  received: ["received", "under_inspection", "completed"],
  under_inspection: ["under_inspection", "completed"],
  completed: ["completed"],
  rejected: ["rejected"],
};

const PRE_SHIPMENT_STATUSES = new Set(["pending", "confirmed", "packed", "processing"]);
const POST_SHIPMENT_STATUSES = new Set([
  "shipped",
  "out_for_delivery",
  "delivery_failed",
  "returning_to_origin",
  "returned_to_origin",
  "delivered",
  "partially_returned",
  "returned",
]);

function validateFulfillmentTransition(currentStatus, nextStatus) {
  const curr = currentStatus || "pending";
  const allowed = FULFILLMENT_TRANSITIONS[curr];
  if (!allowed) {
    return { valid: false, message: `Unknown current fulfillment status "${curr}".` };
  }
  if (!allowed.includes(nextStatus)) {
    return {
      valid: false,
      message: `Invalid fulfillment transition from "${curr}" to "${nextStatus}".`,
      allowed,
    };
  }
  return { valid: true, allowed };
}

function validateReturnTransition(currentStatus, nextStatus) {
  const curr = currentStatus || "requested";
  const allowed = RETURN_TRANSITIONS[curr];
  if (!allowed || !allowed.includes(nextStatus)) {
    return {
      valid: false,
      message: `Invalid return status transition from "${curr}" to "${nextStatus}".`,
      allowed: allowed || [],
    };
  }
  return { valid: true, allowed };
}

function computePaymentStatus(totalMinor, collectedMinor, refundedMinor) {
  const total = Math.max(0, Number(totalMinor) || 0);
  const collected = Math.max(0, Number(collectedMinor) || 0);
  const refunded = Math.max(0, Number(refundedMinor) || 0);

  if (collected > 0 && refunded >= collected) return "refunded";
  if (refunded > 0 && refunded < collected) return "partially_refunded";
  if (collected >= total && total > 0) return "paid";
  if (collected > 0 && collected < total) return "partially_paid";
  return "unpaid";
}

function computeSettlementStatus(order) {
  const status = order.status;
  const collected = Math.max(0, Number(order.paymentCollectedMinor) || 0);
  const settled = Math.max(0, Number(order.settledMinor) || 0);
  const deductions = Math.max(0, Number(order.courierDeductionsMinor) || 0);

  if (
    status === "cancelled" ||
    status === "delivery_failed" ||
    status === "returning_to_origin" ||
    status === "returned_to_origin"
  ) {
    return settled > 0 ? "settled" : "not_applicable";
  }

  const collectibleBase = collected > 0 ? collected : status === "delivered" ? Number(order.totalMinor) || 0 : 0;
  if (collectibleBase <= 0) return "not_applicable";

  const accounted = settled + deductions;
  if (accounted >= collectibleBase) return "settled";
  if (accounted > 0) return "partially_settled";
  return "pending";
}

function validateSettlementAllocation({
  collectibleMinor,
  alreadySettledMinor = 0,
  alreadyDeductedMinor = 0,
  amountReceivedMinor = 0,
  deductionsMinor = 0,
  allowAdjustment = false,
}) {
  const base = Math.max(0, Number(collectibleMinor) || 0);
  const prev = Math.max(0, Number(alreadySettledMinor) || 0) + Math.max(0, Number(alreadyDeductedMinor) || 0);
  const incoming = Math.max(0, Number(amountReceivedMinor) || 0) + Math.max(0, Number(deductionsMinor) || 0);

  if (incoming <= 0) {
    return { valid: false, message: "Settlement amount or deduction must be greater than zero." };
  }
  const remaining = Math.max(0, base - prev);
  if (!allowAdjustment && incoming > remaining) {
    return {
      valid: false,
      message: `Settlement (${Math.round(incoming / 100)} BDT) exceeds remaining collectible balance (${Math.round(remaining / 100)} BDT).`,
      remainingMinor: remaining,
    };
  }
  return { valid: true, remainingAfterMinor: Math.max(0, remaining - incoming) };
}

function validateRefundRequest({
  paymentCollectedMinor = 0,
  alreadyRefundedMinor = 0,
  requestedRefundMinor = 0,
}) {
  const collected = Math.max(0, Number(paymentCollectedMinor) || 0);
  const already = Math.max(0, Number(alreadyRefundedMinor) || 0);
  const req = Math.max(0, Number(requestedRefundMinor) || 0);

  if (collected <= 0) {
    return {
      valid: false,
      message: "No payment has been collected for this order; a customer refund is not applicable.",
    };
  }
  if (req <= 0) {
    return { valid: false, message: "Refund amount must be greater than zero." };
  }
  const maxRefundable = Math.max(0, collected - already);
  if (req > maxRefundable) {
    return {
      valid: false,
      message: `Refund exceeds maximum refundable collected balance (${Math.round(maxRefundable / 100)} BDT).`,
      maxRefundableMinor: maxRefundable,
    };
  }
  return { valid: true, maxRefundableMinor: maxRefundable };
}

/**
 * Dynamic "You May Also Like" recommendation ranker (no AI/external services).
 * Priority:
 *  1. Manually selected related products (preserving admin order)
 *  2. Same collection
 *  3. Same category
 *  4. Overlapping tags & similar price range (±25%)
 *  5. Other active in-stock products as fallback
 */
function rankRecommendations(currentProduct, allProducts, limit = 8) {
  if (!currentProduct || !Array.isArray(allProducts)) return [];
  const currentId = String(currentProduct.id || currentProduct._id || "");
  const currentSlug = currentProduct.slug;

  const isEligible = (p) => {
    const pid = String(p.id || p._id || "");
    if (!pid || pid === currentId || p.slug === currentSlug) return false;
    if (p.status !== "active" || p.deletedAt) return false;
    const totalStock = (p.variants || []).reduce((s, v) => s + Math.max(0, Number(v.stock) || 0), 0);
    return totalStock > 0;
  };

  const eligible = allProducts.filter(isEligible);
  const byId = new Map(eligible.map((p) => [String(p.id || p._id), p]));
  const picked = [];
  const seen = new Set();

  const pushUnique = (p) => {
    const pid = String(p.id || p._id);
    if (seen.has(pid) || picked.length >= limit) return;
    seen.add(pid);
    picked.push(p);
  };

  // Tier 1: Manual related products in exact admin order
  for (const rid of currentProduct.relatedProductIds || []) {
    const hit = byId.get(String(rid));
    if (hit) pushUnique(hit);
  }

  const currentCols = new Set(currentProduct.collectionSlugs || []);
  const currentTags = new Set((currentProduct.tags || []).map((t) => String(t).toLowerCase()));
  const basePrice = Number(currentProduct.priceMinor || 0);

  // Score remaining eligible products deterministically
  const scored = eligible
    .filter((p) => !seen.has(String(p.id || p._id)))
    .map((p) => {
      let score = 0;
      const pCols = p.collectionSlugs || [];
      const sharedCols = pCols.filter((c) => currentCols.has(c)).length;
      if (sharedCols > 0) score += 300 + sharedCols * 20;

      if (p.categorySlug && p.categorySlug === currentProduct.categorySlug) {
        score += 200;
      }

      const pTags = (p.tags || []).map((t) => String(t).toLowerCase());
      const sharedTags = pTags.filter((t) => currentTags.has(t)).length;
      if (sharedTags > 0) score += 100 + sharedTags * 15;

      if (basePrice > 0 && p.priceMinor > 0) {
        const ratioDiff = Math.abs(p.priceMinor - basePrice) / basePrice;
        if (ratioDiff <= 0.25) score += 60;
        else if (ratioDiff <= 0.45) score += 25;
      }

      if (p.isBestSeller) score += 10;
      if (p.isFeatured) score += 8;
      if (p.isNewArrival) score += 5;

      return { product: p, score };
    })
    .sort((a, b) => b.score - a.score);

  for (const entry of scored) {
    pushUnique(entry.product);
    if (picked.length >= limit) break;
  }

  return picked;
}

/**
 * Strips all internal cost prices, profit margins, admin notes, shareholder info,
 * and settlement details before sending an order to public customer endpoints.
 */
function sanitizeOrderForCustomer(order) {
  if (!order) return null;
  const maskPhone = (p) => {
    const clean = String(p || "").trim();
    if (clean.length <= 4) return clean;
    return `${clean.slice(0, 3)}****${clean.slice(-4)}`;
  };

  return {
    orderNumber: order.orderNumber,
    trackingToken: order.trackingToken || undefined,
    status: order.status,
    paymentMethod: order.paymentMethod || "cod",
    paymentStatus: order.paymentStatus === "mock_pending" ? "unpaid" : order.paymentStatus || "unpaid",
    returnStatus: order.returnStatus || "none",
    currency: order.currency || "BDT",
    customer: {
      fullName: order.customer?.fullName || "",
      phoneMasked: maskPhone(order.customer?.phone),
      phone: order.customer?.phone || "",
      altPhone: order.customer?.altPhone || "",
      email: order.customer?.email || "",
      district: order.customer?.district || order.customer?.city || "",
      area: order.customer?.area || "",
      addressLine1: order.customer?.addressLine1 || "",
      city: order.customer?.city || "",
      deliveryNote: order.customer?.deliveryNote || "",
    },
    deliveryZoneName: order.deliveryZoneName || "",
    deliveryEstimatedDays: order.deliveryEstimatedDays || "",
    items: (order.items || []).map((i) => ({
      productId: i.productId,
      productSlug: i.productSlug,
      productName: i.productName,
      sku: i.sku,
      size: i.size,
      color: i.color,
      image: i.image || "",
      unitPriceMinor: i.unitPriceMinor,
      quantity: i.quantity,
      returnedQty: i.returnedQty || 0,
      lineTotalMinor: i.lineTotalMinor,
    })),
    subtotalMinor: order.subtotalMinor || 0,
    discountCode: order.discountCode || null,
    discountMinor: order.discountMinor || 0,
    shippingMinor: order.shippingMinor || 0,
    refundMinor: order.refundMinor || 0,
    totalMinor: order.totalMinor || 0,
    paymentCollectedMinor: order.paymentCollectedMinor || 0,
    courier: order.courier?.provider
      ? {
          provider: order.courier.provider,
          trackingNumber: order.courier.trackingNumber || "",
          trackingUrl: order.courier.trackingUrl || "",
          shippedAt: order.courier.shippedAt || null,
          expectedDeliveryDate: order.courier.expectedDeliveryDate || null,
        }
      : null,
    cancellation: order.cancellation?.cancelledAt
      ? {
          reason: order.cancellation.reason || "",
          cancelledAt: order.cancellation.cancelledAt,
        }
      : null,
    failedDelivery: order.failedDelivery?.failedAt
      ? {
          reason: order.failedDelivery.reason || "",
          failedAt: order.failedDelivery.failedAt,
          attempts: order.failedDelivery.attempts || 1,
        }
      : null,
    statusHistory: (order.statusHistory || []).map((h) => ({
      status: h.status,
      note: h.customerNote || "",
      changedAt: h.changedAt,
    })),
    createdAt: order.createdAt,
    deliveredAt: order.deliveredAt || null,
  };
}

function normalizePhoneDigits(phone) {
  return String(phone || "").replace(/\D/g, "");
}

function phoneMatchesOrder(inputPhone, orderPhone) {
  const a = normalizePhoneDigits(inputPhone);
  const b = normalizePhoneDigits(orderPhone);
  if (!a || !b || a.length < 8) return false;
  return a === b || a.slice(-10) === b.slice(-10);
}

module.exports = {
  FULFILLMENT_TRANSITIONS,
  RETURN_TRANSITIONS,
  PRE_SHIPMENT_STATUSES,
  POST_SHIPMENT_STATUSES,
  validateFulfillmentTransition,
  validateReturnTransition,
  computePaymentStatus,
  computeSettlementStatus,
  validateSettlementAllocation,
  validateRefundRequest,
  rankRecommendations,
  sanitizeOrderForCustomer,
  normalizePhoneDigits,
  phoneMatchesOrder,
};
