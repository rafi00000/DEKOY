import { describe, expect, it } from "vitest";
import { buildCustomerInvoiceData } from "@/lib/invoiceData";
import type { AdminOrder } from "@/components/admin/AdminOrdersManager";
import type { SiteSettingsDTO } from "@/types/storefront";

const BASE_SETTINGS: SiteSettingsDTO = {
  storeName: "DEKOY",
  currencyCode: "BDT",
  currencySymbol: "৳",
  timezone: "Asia/Dhaka",
  announcementEnabled: false,
  announcementText: "",
  announcementUrl: "",
  supportPhone: "01799-093453",
  supportEmail: "dekoybd@gmail.com",
  facebookUrl: "https://www.facebook.com/DekoyBD",
  instagramUrl: "",
  supportEnabled: true,
  paymentMethods: [
    {
      code: "cod",
      label: "Cash on Delivery",
      description: "Pay when you receive your order.",
      isActive: true,
    },
  ],
  invoiceConfig: {
    businessName: "DEKOY",
    address: "Dhaka, Bangladesh",
    footerNote: "Thank you for shopping with DEKOY.",
  },
};

function makeOrder(overrides: Partial<AdminOrder> = {}): AdminOrder {
  return {
    id: "67a1b2c3d4e5f67890123456",
    orderNumber: "DK-10042",
    status: "confirmed",
    paymentMethod: "cod",
    paymentStatus: "unpaid",
    settlementStatus: "pending",
    returnStatus: "none",
    subtotalMinor: 245000,
    discountMinor: 0,
    shippingMinor: 8000,
    totalMinor: 253000,
    paymentCollectedMinor: 0,
    settledMinor: 230000,
    courierDeductionsMinor: 23000,
    refundMinor: 0,
    notes: "INTERNAL ADMIN NOTE: VIP customer, verify phone",
    currency: "BDT",
    createdAt: "2026-12-30T10:15:00.000Z",
    customer: {
      fullName: "Rafiqul Islam",
      phone: "01711-223344",
      addressLine1: "House 14, Road 7, Block C",
      area: "Banani",
      district: "Dhaka",
      city: "Dhaka",
    },
    items: [
      {
        productId: "prod_001",
        productName: "Heavyweight Botanical Fleece Hoodie",
        sku: "INTERNAL-SKU-991",
        size: "L",
        color: "Bottle Green",
        quantity: 1,
        unitPriceMinor: 245000,
        unitCostMinor: 92000,
        lineTotalMinor: 245000,
      },
    ],
    settlements: [
      {
        batchReference: "PATHAO-BATCH-99",
        amountReceivedMinor: 230000,
      },
    ],
    ...overrides,
  };
}

describe("DEKOY Customer Invoice Data Builder", () => {
  it("formats an unpaid COD order with Payment Due, Total Payable, and hides internal fields", () => {
    const order = makeOrder();
    const invoice = buildCustomerInvoiceData(order, BASE_SETTINGS);

    expect(invoice.businessName).toBe("DEKOY");
    expect(invoice.contactPhone).toBe("01799-093453");
    expect(invoice.orderNumber).toBe("DK-10042");
    expect(invoice.paymentMethodLabel).toBe("Cash on Delivery");
    expect(invoice.paymentStatusLabel).toBe("Payment Due");
    expect(invoice.finalRowLabel).toBe("Total Payable");
    expect(invoice.finalRowAmountText).toBe("৳2,530");
    expect(invoice.summaryRows.map((r) => r.label)).toEqual(["Subtotal", "Delivery"]);
    expect(invoice.footerMessage).toBe("Thank you for shopping with DEKOY.");

    // Strict data isolation: no SKU, unitCostMinor, internal notes, courier settlement, or DB ID
    const serialized = JSON.stringify(invoice);
    expect(serialized).not.toContain("INTERNAL-SKU-991");
    expect(serialized).not.toContain("92000");
    expect(serialized).not.toContain("INTERNAL ADMIN NOTE");
    expect(serialized).not.toContain("PATHAO-BATCH-99");
    expect(serialized).not.toContain("67a1b2c3d4e5f67890123456");
  });

  it("never marks an order as Paid based solely on delivered fulfillment status", () => {
    const deliveredUnpaid = makeOrder({
      status: "delivered",
      paymentStatus: "unpaid",
      paymentCollectedMinor: 0,
    });
    const invoice = buildCustomerInvoiceData(deliveredUnpaid, BASE_SETTINGS);
    expect(invoice.paymentStatusLabel).toBe("Payment Due");
    expect(invoice.finalRowLabel).toBe("Total Payable");
    expect(invoice.finalRowAmountText).toBe("৳2,530");
  });

  it("shows Free delivery when shipping is 0 and includes Discount only when applicable", () => {
    const discountedFreeShip = makeOrder({
      subtotalMinor: 400000,
      discountCode: "DEKOY10",
      discountMinor: 40000,
      shippingMinor: 0,
      totalMinor: 360000,
      paymentStatus: "paid",
      paymentCollectedMinor: 360000,
    });
    const invoice = buildCustomerInvoiceData(discountedFreeShip, BASE_SETTINGS);

    expect(invoice.shippingDisplay).toBe("Free");
    expect(invoice.paymentStatusLabel).toBe("Paid");
    expect(invoice.finalRowLabel).toBe("Total Paid");
    expect(invoice.finalRowAmountText).toBe("৳3,600");
    expect(invoice.summaryRows).toEqual([
      { label: "Subtotal", valueText: "৳4,000", tone: "default" },
      { label: "Discount (DEKOY10)", valueText: "-৳400", tone: "discount" },
      { label: "Delivery", valueText: "Free", tone: "discount" },
    ]);
  });

  it("handles partially paid orders with Amount Paid and Outstanding Balance", () => {
    const partial = makeOrder({
      totalMinor: 253000,
      paymentStatus: "partially_paid",
      paymentCollectedMinor: 100000,
    });
    const invoice = buildCustomerInvoiceData(partial, BASE_SETTINGS);

    expect(invoice.paymentStatusLabel).toBe("Partially Paid");
    expect(invoice.outstandingMinor).toBe(153000);
    expect(invoice.finalRowLabel).toBe("Outstanding Balance");
    expect(invoice.finalRowAmountText).toBe("৳1,530");
    expect(invoice.summaryRows.some((r) => r.label === "Amount Paid" && r.valueText === "-৳1,000")).toBe(true);
  });

  it("handles partially refunded and fully refunded orders accurately", () => {
    const partiallyRefunded = makeOrder({
      totalMinor: 253000,
      paymentStatus: "partially_refunded",
      paymentCollectedMinor: 253000,
      refundMinor: 100000,
    });
    const invPartial = buildCustomerInvoiceData(partiallyRefunded, BASE_SETTINGS);
    expect(invPartial.paymentStatusLabel).toBe("Partially Refunded");
    expect(invPartial.finalRowLabel).toBe("Net Paid");
    expect(invPartial.finalRowAmountText).toBe("৳1,530");
    expect(invPartial.summaryRows.some((r) => r.label === "Refunded" && r.valueText === "-৳1,000")).toBe(true);

    const fullyRefunded = makeOrder({
      totalMinor: 253000,
      paymentStatus: "refunded",
      paymentCollectedMinor: 253000,
      refundMinor: 253000,
    });
    const invFull = buildCustomerInvoiceData(fullyRefunded, BASE_SETTINGS);
    expect(invFull.paymentStatusLabel).toBe("Refunded");
    expect(invFull.finalRowLabel).toBe("Net Paid");
    expect(invFull.finalRowAmountText).toBe("৳0");
  });

  it("preserves Bengali customer names, long addresses, custom Store Settings phone, and multi-page item lists", () => {
    const manyItems = Array.from({ length: 24 }, (_, i) => ({
      productName: `DEKOY Tailored Relaxed Cotton Oxford Shirt Edition ${i + 1} — Limited Studio Collection`,
      sku: `SKU-${i + 1}`,
      size: i % 2 === 0 ? "L" : "XL",
      color: "Warm Ivory",
      quantity: 1,
      unitPriceMinor: 185000,
      lineTotalMinor: 185000,
    }));

    const bengaliOrder = makeOrder({
      customer: {
        fullName: "তানভীর আহমেদ চৌধুরী",
        phone: "০১৭১১-৯৯৮৮৭৭",
        addressLine1: "বাড়ি নং ৪২, রোড নং ১১/এ, ফ্ল্যাট ৫বি, উত্তরা সেক্টর ৭",
        area: "উত্তরা",
        district: "ঢাকা",
        city: "ঢাকা",
      },
      items: manyItems,
      subtotalMinor: 24 * 185000,
      shippingMinor: 0,
      totalMinor: 24 * 185000,
    });

    const customSettings: SiteSettingsDTO = {
      ...BASE_SETTINGS,
      supportPhone: "+880 1799-093453",
    };

    const invoice = buildCustomerInvoiceData(bengaliOrder, customSettings);
    expect(invoice.customerName).toBe("তানভীর আহমেদ চৌধুরী");
    expect(invoice.deliveryAddress).toContain("উত্তরা সেক্টর ৭");
    expect(invoice.contactPhone).toBe("+880 1799-093453");
    expect(invoice.items).toHaveLength(24);
    expect(invoice.items[0].variantSummary).toBe("Warm Ivory · Size L");
  });
});
