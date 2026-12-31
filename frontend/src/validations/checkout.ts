import { z } from "zod";

export const checkoutLineSchema = z.object({
  productId: z.string().min(1),
  sku: z.string().min(1),
  quantity: z.number().int().min(1).max(20),
});

export const guestCheckoutFormSchema = z.object({
  fullName: z.string().trim().min(2, "Full name is required").max(100),
  phone: z
    .string()
    .trim()
    .regex(
      /^(?:\+?88)?01[3-9]\d{8}$|^[+\d][\d\s-]{7,18}$/,
      "Enter a valid mobile number (e.g. 01799-093453)"
    ),
  altPhone: z.string().trim().max(24).optional(),
  district: z.string().trim().min(2, "District is required").max(80),
  area: z.string().trim().min(2, "Area / Thana is required").max(100),
  addressLine1: z.string().trim().min(5, "Complete delivery address is required").max(240),
  city: z.string().trim().min(2, "City is required").max(80),
  deliveryZoneName: z.string().trim().max(80).optional(),
  deliveryNote: z.string().trim().max(240).optional(),
  paymentMethod: z.enum(["cod"]),
});

export const checkoutApiPayloadSchema = guestCheckoutFormSchema.extend({
  idempotencyKey: z.string().min(8).max(128),
  discountCode: z.string().trim().max(40).optional(),
  deliveryMethod: z.string().trim().max(40).optional(),
  saveAddress: z.boolean().optional(),
  addressLabel: z.string().trim().max(40).optional(),
  items: z.array(checkoutLineSchema).min(1, "Your shopping bag is empty"),
});

export type GuestCheckoutFormValues = z.infer<typeof guestCheckoutFormSchema>;
export type CheckoutApiPayload = z.infer<typeof checkoutApiPayloadSchema>;
