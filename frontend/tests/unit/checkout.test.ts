import { describe, expect, it } from "vitest";
import { MockCommerceAdapter } from "@/services/commerce/mockAdapter";
import { guestCheckoutFormSchema } from "@/validations/checkout";

describe("Guest COD Checkout & MockCommerceAdapter", () => {
  it("validates Bangladeshi phone and delivery fields", () => {
    const ok = guestCheckoutFormSchema.safeParse({
      fullName: "Rafi Ahmed",
      phone: "01799-093453",
      district: "Dhaka",
      area: "Dhanmondi",
      addressLine1: "House 14, Road 6, Dhanmondi",
      city: "Dhaka",
      paymentMethod: "cod",
    });
    expect(ok.success).toBe(true);

    const bad = guestCheckoutFormSchema.safeParse({
      fullName: "A",
      phone: "abc",
      district: "",
      area: "",
      addressLine1: "123",
      city: "",
    });
    expect(bad.success).toBe(false);
  });

  it("computes server totals in minor units and rejects out-of-stock SKUs", async () => {
    const receipt = await MockCommerceAdapter.createOrder({
      fullName: "Rafi Ahmed",
      phone: "01799-093453",
      district: "Dhaka",
      area: "Dhanmondi",
      addressLine1: "Dhanmondi, Dhaka",
      city: "Dhaka",
      deliveryNote: "",
      paymentMethod: "cod",
      idempotencyKey: "test-idem-key-12345",
      items: [{ productId: "prod-1", sku: "DKY-HD-01-BG-M", quantity: 2 }],
    });

    expect(receipt.isMockOrder).toBe(true);
    expect(receipt.currency).toBe("BDT");
    expect(receipt.totalMinor).toBe(245000 * 2);

    await expect(
      MockCommerceAdapter.createOrder({
        fullName: "Rafi Ahmed",
        phone: "01799-093453",
        district: "Dhaka",
        area: "Dhanmondi",
        addressLine1: "Dhanmondi, Dhaka",
        city: "Dhaka",
        deliveryNote: "",
        paymentMethod: "cod",
        idempotencyKey: "test-idem-key-soldout",
        items: [{ productId: "prod-1", sku: "DKY-HD-01-CH-L", quantity: 1 }],
      })
    ).rejects.toThrow();
  });
});
