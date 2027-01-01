import { getBackendApiUrl, isBackendApiConfigured } from "@/lib/backendApi";
import { connectToDatabase, isDatabaseConfigured } from "@/lib/mongodb";
import { OrderModel } from "@/models/Order";
import type {
  CommerceAdapter,
  OrderItemReceipt,
  OrderReceiptDTO,
} from "@/services/commerce/types";
import type { CheckoutApiPayload } from "@/validations/checkout";

export class CommerceConflictError extends Error {
  status = 409;
}

export class CommerceValidationError extends Error {
  status = 400;
}

export class CommerceUnavailableError extends Error {}

export const MockCommerceAdapter: CommerceAdapter = {
  async createOrder(
    payload: CheckoutApiPayload,
    customerToken?: string | null
  ): Promise<OrderReceiptDTO> {
    if (isBackendApiConfigured()) {
      const headers: Record<string, string> = { "Content-Type": "application/json" };
      if (customerToken) {
        headers["X-Customer-Auth"] = `Bearer ${customerToken}`;
      }
      const res = await fetch(`${getBackendApiUrl()}/checkout`, {
        method: "POST",
        headers,
        body: JSON.stringify(payload),
        cache: "no-store",
      });
      const data = await res.json();
      if (!res.ok) {
        if (res.status === 409) throw new CommerceConflictError(data.message);
        throw new CommerceValidationError(data.message || "Checkout failed");
      }
      return data as OrderReceiptDTO;
    }

    throw new CommerceUnavailableError("Checkout is temporarily unavailable.");
  },

  async getOrder(orderNumber: string): Promise<OrderReceiptDTO | null> {
    if (isBackendApiConfigured()) {
      try {
        const res = await fetch(
          `${getBackendApiUrl()}/orders/${encodeURIComponent(orderNumber)}`,
          { cache: "no-store" }
        );
        if (!res.ok) return null;
        return (await res.json()) as OrderReceiptDTO;
      } catch {
        return null;
      }
    }

    if (!isDatabaseConfigured()) {
      return null;
    }
    await connectToDatabase();
    const doc = await OrderModel.findOne({ orderNumber }).lean();
    if (!doc) return null;
    return {
      orderNumber: doc.orderNumber,
      isMockOrder: Boolean(doc.isMockOrder),
      status: doc.status,
      paymentMethod: doc.paymentMethod,
      paymentStatus: doc.paymentStatus,
      currency: doc.currency,
      customer: doc.customer,
      items: doc.items.map((i: OrderItemReceipt) => ({
        ...i,
        productId: String(i.productId),
      })),
      subtotalMinor: doc.subtotalMinor,
      discountMinor: doc.discountMinor,
      shippingMinor: doc.shippingMinor,
      totalMinor: doc.totalMinor,
      createdAt: new Date(doc.createdAt).toISOString(),
    };
  },
};
