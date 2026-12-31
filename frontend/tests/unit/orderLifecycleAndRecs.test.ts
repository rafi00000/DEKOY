import { describe, expect, it } from "vitest";
import { createRequire } from "node:module";
import path from "node:path";

const require = createRequire(import.meta.url);
const {
  computePaymentStatus,
  computeSettlementStatus,
  phoneMatchesOrder,
  rankRecommendations,
  sanitizeOrderForCustomer,
  validateFulfillmentTransition,
  validateRefundRequest,
  validateReturnTransition,
  validateSettlementAllocation,
} = require(path.resolve(__dirname, "../../../backend/src/orderLifecycleEngine.js"));
const { computeFinancialSummary } = require(
  path.resolve(__dirname, "../../../backend/src/financeEngine.js")
);

describe("DEKOY Order Lifecycle, Recommendations & Security Tests", () => {
  it("ranks You May Also Like by manual > collection > category > tags/price and excludes invalid products", () => {
    const current = {
      id: "p0",
      slug: "core-hoodie",
      status: "active",
      categorySlug: "hoodies",
      collectionSlugs: ["winter-drop"],
      tags: ["heavyweight", "fleece"],
      priceMinor: 250000,
      relatedProductIds: ["p_manual"],
      variants: [{ sku: "S0", stock: 5 }],
    };
    const pool = [
      current,
      // Out of stock (must be excluded)
      {
        id: "p_oos",
        slug: "oos-hoodie",
        status: "active",
        categorySlug: "hoodies",
        collectionSlugs: ["winter-drop"],
        priceMinor: 250000,
        variants: [{ sku: "OOS", stock: 0 }],
      },
      // Draft (must be excluded)
      {
        id: "p_draft",
        slug: "draft-hoodie",
        status: "draft",
        categorySlug: "hoodies",
        priceMinor: 250000,
        variants: [{ sku: "DR", stock: 10 }],
      },
      // Manual pick (different category, must still rank #1)
      {
        id: "p_manual",
        slug: "manual-polo",
        status: "active",
        categorySlug: "polos",
        collectionSlugs: [],
        tags: [],
        priceMinor: 120000,
        variants: [{ sku: "M1", stock: 3 }],
      },
      // Same collection (#2)
      {
        id: "p_col",
        slug: "winter-shirt",
        status: "active",
        categorySlug: "shirts",
        collectionSlugs: ["winter-drop"],
        tags: [],
        priceMinor: 180000,
        variants: [{ sku: "C1", stock: 6 }],
      },
      // Same category (#3)
      {
        id: "p_cat",
        slug: "light-hoodie",
        status: "active",
        categorySlug: "hoodies",
        collectionSlugs: [],
        tags: [],
        priceMinor: 240000,
        variants: [{ sku: "K1", stock: 4 }],
      },
      // Same tag & similar price (#4)
      {
        id: "p_tag",
        slug: "fleece-jacket",
        status: "active",
        categorySlug: "jackets",
        collectionSlugs: [],
        tags: ["fleece"],
        priceMinor: 260000,
        variants: [{ sku: "T1", stock: 2 }],
      },
    ];

    const ranked = rankRecommendations(current, pool, 6);
    expect(ranked.map((p: { id: string }) => p.id)).toEqual([
      "p_manual",
      "p_col",
      "p_cat",
      "p_tag",
    ]);
  });

  it("enforces valid fulfillment and return state machine transitions", () => {
    // Happy path
    expect(validateFulfillmentTransition("pending", "confirmed").valid).toBe(true);
    expect(validateFulfillmentTransition("confirmed", "processing").valid).toBe(true);
    expect(validateFulfillmentTransition("processing", "shipped").valid).toBe(true);
    expect(validateFulfillmentTransition("shipped", "out_for_delivery").valid).toBe(true);
    expect(validateFulfillmentTransition("out_for_delivery", "delivered").valid).toBe(true);

    // Invalid skips & post-ship cancellation blocked (must use delivery_failed / RTO)
    expect(validateFulfillmentTransition("pending", "delivered").valid).toBe(false);
    expect(validateFulfillmentTransition("shipped", "cancelled").valid).toBe(false);
    expect(validateFulfillmentTransition("delivered", "cancelled").valid).toBe(false);
    expect(validateFulfillmentTransition("cancelled", "confirmed").valid).toBe(false);

    // Failed delivery -> RTO path allowed
    expect(validateFulfillmentTransition("shipped", "delivery_failed").valid).toBe(true);
    expect(validateFulfillmentTransition("delivery_failed", "out_for_delivery").valid).toBe(true);
    expect(validateFulfillmentTransition("delivery_failed", "returning_to_origin").valid).toBe(true);
    expect(validateFulfillmentTransition("returning_to_origin", "returned_to_origin").valid).toBe(true);

    // Return transitions
    expect(validateReturnTransition("requested", "approved").valid).toBe(true);
    expect(validateReturnTransition("requested", "completed").valid).toBe(false);
    expect(validateReturnTransition("received", "under_inspection").valid).toBe(true);
    expect(validateReturnTransition("under_inspection", "completed").valid).toBe(true);
  });

  it("validates COD payment status, partial/full settlements & refund boundaries", () => {
    expect(computePaymentStatus(200000, 0, 0)).toBe("unpaid");
    expect(computePaymentStatus(200000, 100000, 0)).toBe("partially_paid");
    expect(computePaymentStatus(200000, 200000, 0)).toBe("paid");
    expect(computePaymentStatus(200000, 200000, 50000)).toBe("partially_refunded");
    expect(computePaymentStatus(200000, 200000, 200000)).toBe("refunded");

    // Partial & full courier settlement
    const partialCheck = validateSettlementAllocation({
      collectibleMinor: 200000,
      alreadySettledMinor: 0,
      alreadyDeductedMinor: 0,
      amountReceivedMinor: 100000,
      deductionsMinor: 10000,
    });
    expect(partialCheck.valid).toBe(true);
    expect(partialCheck.remainingAfterMinor).toBe(90000);

    // Over-settlement rejected without authorized adjustment
    const overCheck = validateSettlementAllocation({
      collectibleMinor: 200000,
      alreadySettledMinor: 150000,
      alreadyDeductedMinor: 10000,
      amountReceivedMinor: 50000,
      deductionsMinor: 0,
    });
    expect(overCheck.valid).toBe(false);

    expect(
      computeSettlementStatus({
        status: "delivered",
        totalMinor: 200000,
        paymentCollectedMinor: 200000,
        settledMinor: 190000,
        courierDeductionsMinor: 10000,
      })
    ).toBe("settled");

    // Unpaid COD order -> refund blocked
    expect(
      validateRefundRequest({
        paymentCollectedMinor: 0,
        alreadyRefundedMinor: 0,
        requestedRefundMinor: 50000,
      }).valid
    ).toBe(false);

    // Paid order -> refund capped at collected minus prior refunds
    expect(
      validateRefundRequest({
        paymentCollectedMinor: 200000,
        alreadyRefundedMinor: 50000,
        requestedRefundMinor: 150000,
      }).valid
    ).toBe(true);
    expect(
      validateRefundRequest({
        paymentCollectedMinor: 200000,
        alreadyRefundedMinor: 50000,
        requestedRefundMinor: 160000,
      }).valid
    ).toBe(false);
  });

  it("sanitizes customer order responses and verifies phone matching securely", () => {
    const rawOrder = {
      orderNumber: "DK-10001",
      trackingToken: "abcdef1234567890abcdef1234567890",
      status: "shipped",
      paymentStatus: "unpaid",
      notes: "SECRET ADMIN NOTE",
      settledMinor: 0,
      customer: { fullName: "Arafat", phone: "01799-093453", addressLine1: "House 12", city: "Dhaka" },
      items: [
        {
          productId: "p1",
          productSlug: "shirt",
          productName: "Relaxed Shirt",
          sku: "SH-M",
          size: "M",
          color: "Ivory",
          unitPriceMinor: 185000,
          unitCostMinor: 75000, // MUST NOT LEAK
          quantity: 1,
          lineTotalMinor: 185000,
        },
      ],
      subtotalMinor: 185000,
      totalMinor: 193000,
    };

    const safe = sanitizeOrderForCustomer(rawOrder);
    expect(safe.notes).toBeUndefined();
    expect(safe.settledMinor).toBeUndefined();
    expect(safe.items[0].unitCostMinor).toBeUndefined();
    expect(phoneMatchesOrder("+8801799093453", "01799-093453")).toBe(true);
    expect(phoneMatchesOrder("01811-111111", "01799-093453")).toBe(false);
  });

  it("excludes failed/RTO orders from sales revenue and computes lifecycle rates accurately", () => {
    const orders = [
      {
        status: "delivered",
        paymentStatus: "paid",
        settlementStatus: "pending",
        paymentCollectedMinor: 200000,
        settledMinor: 0,
        courierDeductionsMinor: 0,
        subtotalMinor: 200000,
        discountMinor: 0,
        refundMinor: 0,
        shippingMinor: 8000,
        totalMinor: 208000,
        items: [{ quantity: 1, unitCostMinor: 90000, restockedQty: 0 }],
      },
      {
        status: "returned_to_origin",
        paymentStatus: "unpaid",
        settlementStatus: "not_applicable",
        subtotalMinor: 180000,
        discountMinor: 0,
        refundMinor: 0,
        shippingMinor: 8000,
        totalMinor: 188000,
        items: [{ quantity: 1, unitCostMinor: 80000, restockedQty: 1 }],
      },
    ];
    const entries = [
      {
        entryType: "operating_expense",
        category: "Courier & Delivery",
        referenceNumber: "RTO-DK-10002",
        amountMinor: 15000,
        isDeleted: false,
      },
    ];

    const summary = computeFinancialSummary(orders, entries);
    expect(summary.netSalesRevenueMinor).toBe(200000); // RTO excluded from sales!
    expect(summary.deliverySuccessRatePct).toBe(50); // 1 delivered / (1 delivered + 1 RTO)
    expect(summary.pendingCourierSettlementsMinor).toBe(200000);
    expect(summary.returnRelatedExpensesMinor).toBe(15000);
  });

  it("supports simplified Pending -> Confirmed -> Packed -> Shipped -> Delivered workflow & keeps packed excluded from sales", () => {
    expect(validateFulfillmentTransition("pending", "confirmed").valid).toBe(true);
    expect(validateFulfillmentTransition("confirmed", "packed").valid).toBe(true);
    expect(validateFulfillmentTransition("packed", "shipped").valid).toBe(true);
    expect(validateFulfillmentTransition("shipped", "delivered").valid).toBe(true);
    expect(validateFulfillmentTransition("packed", "cancelled").valid).toBe(true);
    expect(validateFulfillmentTransition("packed", "delivered").valid).toBe(false);

    // Simplified return flow: Requested -> Approved -> Received -> Completed
    expect(validateReturnTransition("requested", "approved").valid).toBe(true);
    expect(validateReturnTransition("approved", "received").valid).toBe(true);
    expect(validateReturnTransition("received", "completed").valid).toBe(true);

    // Packed orders must NOT count as recognized sales revenue
    const summary = computeFinancialSummary(
      [
        {
          status: "packed",
          paymentStatus: "unpaid",
          subtotalMinor: 250000,
          discountMinor: 0,
          refundMinor: 0,
          shippingMinor: 8000,
          totalMinor: 258000,
          items: [{ quantity: 1, unitCostMinor: 100000, restockedQty: 0 }],
        },
      ],
      []
    );
    expect(summary.netSalesRevenueMinor).toBe(0);
    expect(summary.processingOrders).toBe(1);

    // Immutable deliveryEstimatedDays exposed to customer without leaking admin notes/costs
    const safe = sanitizeOrderForCustomer({
      orderNumber: "DK-10099",
      status: "packed",
      paymentStatus: "unpaid",
      deliveryZoneName: "Inside Dhaka",
      deliveryEstimatedDays: "1-2 days",
      notes: "INTERNAL",
      customer: { fullName: "Nadia", phone: "01711-000000", addressLine1: "Banani", city: "Dhaka" },
      items: [],
      subtotalMinor: 250000,
      shippingMinor: 8000,
      totalMinor: 258000,
    });
    expect(safe.deliveryZoneName).toBe("Inside Dhaka");
    expect(safe.deliveryEstimatedDays).toBe("1-2 days");
    expect(safe.notes).toBeUndefined();
  });
});
