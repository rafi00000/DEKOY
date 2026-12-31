export interface CustomerAddressDTO {
  id: string;
  label: string;
  recipientName: string;
  phone: string;
  altPhone?: string;
  district: string;
  area: string;
  house?: string;
  road?: string;
  addressLine1: string;
  postalCode?: string;
  deliveryNote?: string;
  isDefault: boolean;
}

export interface CustomerProfileDTO {
  id: string;
  customerCode: string;
  fullName: string;
  initials: string;
  email: string;
  phone: string;
  emailVerified: boolean;
  emailVerifiedAt?: string | null;
  phoneVerified: boolean;
  status: "active" | "suspended" | "deleted";
  defaultAddressId?: string | null;
  addresses: CustomerAddressDTO[];
  wishlistProductIds: string[];
  termsAcceptedAt?: string | null;
  lastLoginAt?: string | null;
  createdAt?: string | null;
}

export interface CustomerOrderItemDTO {
  productId?: string;
  productSlug?: string;
  productName: string;
  sku: string;
  size: string;
  color: string;
  image?: string;
  quantity: number;
  unitPriceMinor: number;
  lineTotalMinor: number;
}

export interface CustomerOrderDTO {
  id: string;
  orderNumber: string;
  trackingToken?: string;
  status: string;
  paymentMethod: string;
  paymentStatus: string;
  returnStatus?: string;
  currency: string;
  customer: {
    fullName: string;
    phone: string;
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
  items: CustomerOrderItemDTO[];
  subtotalMinor: number;
  discountCode?: string | null;
  discountMinor: number;
  shippingMinor: number;
  totalMinor: number;
  paymentCollectedMinor?: number;
  refundMinor?: number;
  courier?: {
    provider?: string;
    trackingNumber?: string;
    trackingUrl?: string;
    shippedAt?: string | null;
    expectedDeliveryDate?: string | null;
  };
  statusHistory?: Array<{
    previousStatus?: string;
    status: string;
    note?: string;
    changedAt?: string;
  }>;
  returnRequests?: Array<{
    id: string;
    returnNumber: string;
    type: "return" | "exchange";
    status: string;
    reason: string;
    items: Array<{
      productName: string;
      size: string;
      color: string;
      quantity: number;
    }>;
    refundAmountMinor: number;
    createdAt: string;
  }>;
  canRequestCancel?: boolean;
  canRequestReturn?: boolean;
  createdAt: string;
  deliveredAt?: string | null;
}

export interface CustomerOverviewDTO {
  totalOrders: number;
  activeOrders: number;
  deliveredOrders: number;
  wishlistCount: number;
  returnsCount: number;
  recentOrders: CustomerOrderDTO[];
}

export interface CustomerSessionMeResponse {
  authenticated: boolean;
  customer: CustomerProfileDTO | null;
  emailProviderConfigured?: boolean;
  overview?: CustomerOverviewDTO;
}

export interface CustomerReturnDTO {
  id: string;
  returnNumber: string;
  orderNumber: string;
  type: "return" | "exchange";
  status: string;
  reason: string;
  customerNote?: string;
  requestedReplacementVariant?: string;
  items: Array<{
    productName: string;
    size: string;
    color: string;
    quantity: number;
    unitPriceMinor: number;
  }>;
  refundAmountMinor: number;
  createdAt: string;
  updatedAt?: string;
}

export interface AdminCustomerRowDTO extends CustomerProfileDTO {
  suspendedAt?: string | null;
  suspensionReason?: string;
  orderCount: number;
  deliveredCount: number;
  completedValueMinor: number;
  returnCount: number;
  lastOrderAt?: string | null;
}
