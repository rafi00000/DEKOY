import type { CheckoutApiPayload } from "@/validations/checkout";

export interface OrderItemReceipt {
  productId: string;
  productSlug: string;
  productName: string;
  sku: string;
  size: string;
  color: string;
  image?: string;
  unitPriceMinor: number;
  quantity: number;
  lineTotalMinor: number;
}

export interface OrderReceiptDTO {
  orderNumber: string;
  isMockOrder: boolean;
  status: string;
  paymentMethod: string;
  paymentStatus: string;
  currency: string;
  customer: {
    fullName: string;
    phone: string;
    addressLine1: string;
    city: string;
    deliveryNote?: string;
  };
  items: OrderItemReceipt[];
  subtotalMinor: number;
  discountMinor: number;
  shippingMinor: number;
  totalMinor: number;
  createdAt: string;
}

export interface CommerceAdapter {
  createOrder(payload: CheckoutApiPayload): Promise<OrderReceiptDTO>;
  getOrder(orderNumber: string): Promise<OrderReceiptDTO | null>;
}
