import { describe, expect, it } from "vitest";
import {
  CommerceUnavailableError,
  MockCommerceAdapter,
} from "@/services/commerce/mockAdapter";
import { guestCheckoutFormSchema } from "@/validations/checkout";

describe("COD Checkout Validation & Commerce Adapter", () => {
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

  it("refuses to create mock orders when backend API is not configured", async () => {
    const prev = process.env.NEXT_PUBLIC_API_URL;
    delete process.env.NEXT_PUBLIC_API_URL;
    try {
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
          idempotencyKey: "test-idem-key-12345",
          items: [{ productId: "prod-1", sku: "DKY-HD-01-BG-M", quantity: 2 }],
        })
      ).rejects.toBeInstanceOf(CommerceUnavailableError);
    } finally {
      if (prev !== undefined) process.env.NEXT_PUBLIC_API_URL = prev;
    }
  });
});
