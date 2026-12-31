import crypto from "node:crypto";
import { COMMERCE_CONFIG } from "@/config/site";
import { FALLBACK_PRODUCTS } from "@/data/fallbackCatalog";
import { getBackendApiUrl, isBackendApiConfigured } from "@/lib/backendApi";
import { connectToDatabase, isDatabaseConfigured } from "@/lib/mongodb";
import { OrderModel } from "@/models/Order";
import { ProductModel } from "@/models/Product";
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

declare global {
  var __dekoyMemoryOrders: Map<string, OrderReceiptDTO> | undefined;
}
const memoryOrders =
  globalThis.__dekoyMemoryOrders ?? new Map<string, OrderReceiptDTO>();
globalThis.__dekoyMemoryOrders = memoryOrders;

function generateOrderNumber(): string {
  const datePart = new Date().toISOString().slice(0, 10).replace(/-/g, "");
  const rand = crypto.randomInt(1000, 9999);
  return `DKY-${datePart}-${rand}`;
}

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

    if (!isDatabaseConfigured()) {
      const items: OrderItemReceipt[] = [];
      let subtotalMinor = 0;

      for (const line of payload.items) {
        const product = FALLBACK_PRODUCTS.find((p) => p.id === line.productId);
        if (!product) {
          throw new CommerceValidationError("One or more products were not found.");
        }
        const variant = product.variants.find((v) => v.sku === line.sku);
        if (!variant || variant.stock < line.quantity) {
          throw new CommerceConflictError(
            `${product.name} (${variant?.size ?? line.sku}) does not have enough stock.`
          );
        }
        const unitPriceMinor = variant.priceOverrideMinor ?? product.priceMinor;
        const lineTotalMinor = unitPriceMinor * line.quantity;
        subtotalMinor += lineTotalMinor;
        items.push({
          productId: product.id,
          productSlug: product.slug,
          productName: product.name,
          sku: variant.sku,
          size: variant.size,
          color: variant.color,
          image: variant.image || product.images[0]?.publicId,
          unitPriceMinor,
          quantity: line.quantity,
          lineTotalMinor,
        });
      }

      const receipt: OrderReceiptDTO = {
        orderNumber: generateOrderNumber(),
        isMockOrder: true,
        status: "pending",
        paymentMethod: payload.paymentMethod,
        paymentStatus: "mock_pending",
        currency: COMMERCE_CONFIG.currencyCode,
        customer: {
          fullName: payload.fullName,
          phone: payload.phone,
          addressLine1: payload.addressLine1,
          city: payload.city,
          deliveryNote: payload.deliveryNote,
        },
        items,
        subtotalMinor,
        discountMinor: 0,
        shippingMinor: COMMERCE_CONFIG.defaultShippingMinor,
        totalMinor: subtotalMinor + COMMERCE_CONFIG.defaultShippingMinor,
        createdAt: new Date().toISOString(),
      };
      memoryOrders.set(receipt.orderNumber, receipt);
      return receipt;
    }

    await connectToDatabase();
    const existing = await OrderModel.findOne({
      idempotencyKey: payload.idempotencyKey,
    }).lean();
    if (existing) {
      return {
        orderNumber: existing.orderNumber,
        isMockOrder: Boolean(existing.isMockOrder),
        status: existing.status,
        paymentMethod: existing.paymentMethod,
        paymentStatus: existing.paymentStatus,
        currency: existing.currency,
        customer: existing.customer,
        items: existing.items.map((i: OrderItemReceipt) => ({
          ...i,
          productId: String(i.productId),
        })),
        subtotalMinor: existing.subtotalMinor,
        discountMinor: existing.discountMinor,
        shippingMinor: existing.shippingMinor,
        totalMinor: existing.totalMinor,
        createdAt: new Date(existing.createdAt).toISOString(),
      };
    }

    const decremented: Array<{ productId: string; sku: string; quantity: number }> = [];
    const snapshots: OrderItemReceipt[] = [];
    let subtotalMinor = 0;

    try {
      for (const line of payload.items) {
        const product = await ProductModel.findOne({
          _id: line.productId,
          status: "active",
        });
        if (!product) throw new CommerceValidationError("Product is unavailable.");
        const variant = product.variants.find((v: { sku: string }) => v.sku === line.sku);
        if (!variant) throw new CommerceValidationError(`Variant ${line.sku} not found.`);

        const updated = await ProductModel.updateOne(
          {
            _id: product._id,
            variants: { $elemMatch: { sku: line.sku, stock: { $gte: line.quantity } } },
          },
          { $inc: { "variants.$.stock": -line.quantity } }
        );
        if (updated.modifiedCount !== 1) {
          throw new CommerceConflictError(
            `${product.name} (${variant.color} · ${variant.size}) is out of stock.`
          );
        }

        decremented.push({ productId: product._id.toString(), sku: line.sku, quantity: line.quantity });
        const unitPriceMinor = variant.priceOverrideMinor ?? product.priceMinor;
        const lineTotalMinor = unitPriceMinor * line.quantity;
        subtotalMinor += lineTotalMinor;
        snapshots.push({
          productId: product._id.toString(),
          productSlug: product.slug,
          productName: product.name,
          sku: variant.sku,
          size: variant.size,
          color: variant.color,
          image: variant.image || product.images?.[0]?.publicId || "",
          unitPriceMinor,
          quantity: line.quantity,
          lineTotalMinor,
        });
      }

      const shippingMinor = COMMERCE_CONFIG.defaultShippingMinor;
      const totalMinor = subtotalMinor + shippingMinor;
      const created = await OrderModel.create({
        orderNumber: generateOrderNumber(),
        idempotencyKey: payload.idempotencyKey,
        isMockOrder: true,
        status: "pending",
        paymentMethod: payload.paymentMethod,
        paymentStatus: "mock_pending",
        currency: COMMERCE_CONFIG.currencyCode,
        customer: {
          fullName: payload.fullName,
          phone: payload.phone,
          addressLine1: payload.addressLine1,
          city: payload.city,
          deliveryNote: payload.deliveryNote,
        },
        deliveryMethod: {
          code: "standard",
          label: "Cash on Delivery (Bangladesh)",
          feeMinor: shippingMinor,
        },
        items: snapshots,
        subtotalMinor,
        discountMinor: 0,
        shippingMinor,
        taxMinor: 0,
        totalMinor,
      });

      return {
        orderNumber: created.orderNumber,
        isMockOrder: true,
        status: created.status,
        paymentMethod: created.paymentMethod,
        paymentStatus: created.paymentStatus,
        currency: created.currency,
        customer: created.customer,
        items: snapshots,
        subtotalMinor: created.subtotalMinor,
        discountMinor: created.discountMinor,
        shippingMinor: created.shippingMinor,
        totalMinor: created.totalMinor,
        createdAt: created.createdAt.toISOString(),
      };
    } catch (err) {
      for (const item of decremented) {
        await ProductModel.updateOne(
          { _id: item.productId, "variants.sku": item.sku },
          { $inc: { "variants.$.stock": item.quantity } }
        ).catch(() => {});
      }
      throw err;
    }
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
      return memoryOrders.get(orderNumber) ?? null;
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
