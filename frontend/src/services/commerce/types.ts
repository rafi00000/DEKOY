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
  returnedQty?: number;
  lineTotalMinor: number;
}

export interface OrderReceiptDTO {
  orderNumber: string;
  trackingToken?: string;
  isMockOrder?: boolean;
  status: string;
  paymentMethod: string;
  paymentStatus: string;
  returnStatus?: string;
  currency: string;
  customer: {
    fullName: string;
    phone: string;
    phoneMasked?: string;
    altPhone?: string;
    email?: string;
    district?: string;
    area?: string;
    addressLine1: string;
    city: string;
    deliveryNote?: string;
  };
  deliveryZoneName?: string;
  deliveryEstimatedDays?: string;
  items: OrderItemReceipt[];
  subtotalMinor: number;
  discountCode?: string | null;
  discountMinor: number;
  shippingMinor: number;
  refundMinor?: number;
  totalMinor: number;
  paymentCollectedMinor?: number;
  courier?: {
    provider: string;
    trackingNumber?: string;
    trackingUrl?: string;
    shippedAt?: string | null;
    expectedDeliveryDate?: string | null;
  } | null;
  cancellation?: {
    reason?: string;
    cancelledAt?: string;
  } | null;
  failedDelivery?: {
    reason?: string;
    failedAt?: string;
    attempts?: number;
  } | null;
  statusHistory?: Array<{
    status: string;
    note?: string;
    changedAt?: string;
  }>;
  createdAt: string;
  deliveredAt?: string | null;
}

export interface CommerceAdapter {
  createOrder(
    payload: CheckoutApiPayload,
    customerToken?: string | null
  ): Promise<OrderReceiptDTO>;
  getOrder(orderNumber: string): Promise<OrderReceiptDTO | null>;
}
