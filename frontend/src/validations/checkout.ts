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
    .regex(/^[+\d][\d\s-]{7,18}$/, "Enter a valid phone number (e.g. 01799-093453)"),
  addressLine1: z.string().trim().min(5, "Delivery address is required").max(240),
  city: z.string().trim().min(2, "City / District is required").max(80),
  deliveryNote: z.string().trim().max(240).optional(),
  paymentMethod: z.enum(["cod"]),
});

export const checkoutApiPayloadSchema = guestCheckoutFormSchema.extend({
  idempotencyKey: z.string().min(8).max(128),
  discountCode: z.string().trim().max(40).optional(),
  items: z.array(checkoutLineSchema).min(1, "Your bag is empty"),
});

export type GuestCheckoutFormValues = z.infer<typeof guestCheckoutFormSchema>;
export type CheckoutApiPayload = z.infer<typeof checkoutApiPayloadSchema>;
