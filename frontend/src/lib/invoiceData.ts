import { SITE_CONFIG } from "@/config/site";
import { formatMoney } from "@/lib/money";
import type { AdminOrder } from "@/components/admin/AdminOrdersManager";
import type { SiteSettingsDTO } from "@/types/storefront";

export interface CustomerInvoiceLineItem {
  key: string;
  productName: string;
  variantSummary: string;
  quantity: number;
  unitPriceMinor: number;
  lineTotalMinor: number;
}

export interface InvoiceSummaryRow {
  label: string;
  valueText: string;
  tone?: "default" | "discount" | "muted" | "refund";
}

export interface CustomerInvoiceData {
  businessName: string;
  websiteDisplay: string;
  contactPhone: string;
  invoiceTitle: string;
  orderNumber: string;
  invoiceDateFormatted: string;
  customerName: string;
  customerPhone: string;
  deliveryAddress: string;
  paymentMethodLabel: string;
  paymentStatusLabel: string;
  paymentStatusKey: "unpaid" | "partially_paid" | "paid" | "partially_refunded" | "refunded";
  items: CustomerInvoiceLineItem[];
  subtotalMinor: number;
  discountMinor: number;
  shippingMinor: number;
  shippingDisplay: string;
  totalMinor: number;
  amountPaidMinor: number;
  refundedMinor: number;
  outstandingMinor: number;
  netPaidMinor: number;
  summaryRows: InvoiceSummaryRow[];
  finalRowLabel: string;
  finalRowAmountText: string;
  footerMessage: string;
}

function cleanWebsiteHost(url: string): string {
  return url
    .replace(/^https?:\/\//i, "")
    .replace(/^www\./i, "")
    .replace(/\/.*$/, "")
    .trim() || "dekoybd.com";
}

export function formatInvoiceDate(
  isoDate?: string | null,
  timezone = "Asia/Dhaka"
): string {
  const date = isoDate ? new Date(isoDate) : new Date();
  const safeDate = Number.isNaN(date.getTime()) ? new Date() : date;
  try {
    return new Intl.DateTimeFormat("en-GB", {
      day: "2-digit",
      month: "short",
      year: "numeric",
      timeZone: timezone || "Asia/Dhaka",
    }).format(safeDate);
  } catch {
    return new Intl.DateTimeFormat("en-GB", {
      day: "2-digit",
      month: "short",
      year: "numeric",
      timeZone: "Asia/Dhaka",
    }).format(safeDate);
  }
}

function resolvePaymentMethodLabel(
  paymentMethod: string | undefined,
  settings?: SiteSettingsDTO | null
): string {
  const code = String(paymentMethod || "cod").toLowerCase();
  const configured = settings?.paymentMethods?.find(
    (m) => m.code.toLowerCase() === code
  );
  if (configured?.label) {
    return configured.label.replace(/\s*\(COD\)\s*/i, "").trim() || configured.label;
  }
  if (code === "cod") return "Cash on Delivery";
  return paymentMethod || "Cash on Delivery";
}

function normalizePaymentStatus(
  rawStatus: string | undefined,
  totalMinor: number,
  collectedMinor: number,
  refundedMinor: number
): CustomerInvoiceData["paymentStatusKey"] {
  const s = String(rawStatus || "").toLowerCase();
  if (
    s === "unpaid" ||
    s === "partially_paid" ||
    s === "paid" ||
    s === "partially_refunded" ||
    s === "refunded"
  ) {
    return s;
  }
  // Safe fallback based strictly on recorded payment amounts — NEVER delivery status
  if (refundedMinor > 0) {
    return refundedMinor >= collectedMinor && collectedMinor > 0
      ? "refunded"
      : "partially_refunded";
  }
  if (collectedMinor <= 0) return "unpaid";
  if (collectedMinor >= totalMinor) return "paid";
  return "partially_paid";
}

/**
 * Builds a strictly sanitized, historically accurate customer invoice model
 * from saved order snapshots and Store Settings.
 *
 * Guarantees:
 * - Uses only historical order item prices & totals (never recalculates from live catalog).
 * - Never exposes internal SKU, unit cost, profit margin, courier settlements, admin notes, or DB IDs.
 * - Never marks an invoice as Paid based on delivery status.
 */
export function buildCustomerInvoiceData(
  order: AdminOrder,
  settings?: SiteSettingsDTO | null
): CustomerInvoiceData {
  const timezone = settings?.timezone || "Asia/Dhaka";
  const businessName =
    settings?.invoiceConfig?.businessName?.trim() ||
    settings?.storeName?.trim() ||
    SITE_CONFIG.name;
  const websiteDisplay = cleanWebsiteHost(SITE_CONFIG.url);
  const contactPhone = settings?.supportPhone?.trim() || "";

  // Complete delivery address built cleanly without duplicate commas
  const addressParts = [
    order.customer?.addressLine1?.trim(),
    order.customer?.area?.trim(),
    order.customer?.district?.trim() || order.customer?.city?.trim(),
  ].filter(Boolean);
  const deliveryAddress = addressParts.join(", ");

  // Historical line items (no internal SKU or unitCostMinor exposed)
  const items: CustomerInvoiceLineItem[] = (order.items || []).map((item, idx) => {
    const variantParts = [
      item.color?.trim(),
      item.size?.trim() ? `Size ${item.size.trim()}` : "",
    ].filter(Boolean);
    return {
      key: `${idx}-${item.productName}-${item.color}-${item.size}`,
      productName: item.productName,
      variantSummary: variantParts.join(" · "),
      quantity: item.quantity,
      unitPriceMinor: item.unitPriceMinor,
      lineTotalMinor: item.lineTotalMinor,
    };
  });

  const subtotalMinor = Math.max(0, Math.round(order.subtotalMinor ?? 0));
  const discountMinor = Math.max(0, Math.round(order.discountMinor ?? 0));
  const shippingMinor = Math.max(0, Math.round(order.shippingMinor ?? 0));
  const totalMinor = Math.max(0, Math.round(order.totalMinor ?? 0));

  const recordedRefundsSum = (order.refunds || []).reduce(
    (sum, r) => sum + Math.max(0, Math.round(r.amountMinor ?? 0)),
    0
  );
  const refundedMinor = Math.max(
    Math.round(order.refundMinor ?? 0),
    recordedRefundsSum
  );

  // Payment collected comes strictly from actual payment records
  const rawCollected = Math.max(0, Math.round(order.paymentCollectedMinor ?? 0));
  const paymentStatusKey = normalizePaymentStatus(
    order.paymentStatus,
    totalMinor,
    rawCollected,
    refundedMinor
  );

  // If status was explicitly recorded as paid/refunded on a legacy order without paymentCollectedMinor
  const amountPaidMinor =
    rawCollected > 0
      ? rawCollected
      : paymentStatusKey === "paid" ||
          paymentStatusKey === "refunded" ||
          paymentStatusKey === "partially_refunded"
        ? totalMinor
        : 0;

  const outstandingMinor =
    paymentStatusKey === "refunded" || paymentStatusKey === "partially_refunded"
      ? 0
      : Math.max(0, totalMinor - amountPaidMinor);

  const netPaidMinor = Math.max(0, amountPaidMinor - refundedMinor);

  const shippingDisplay = shippingMinor === 0 ? "Free" : formatMoney(shippingMinor);

  const paymentMethodLabel = resolvePaymentMethodLabel(order.paymentMethod, settings);

  let paymentStatusLabel = "Payment Due";
  if (paymentStatusKey === "paid") paymentStatusLabel = "Paid";
  else if (paymentStatusKey === "partially_paid") paymentStatusLabel = "Partially Paid";
  else if (paymentStatusKey === "partially_refunded") paymentStatusLabel = "Partially Refunded";
  else if (paymentStatusKey === "refunded") paymentStatusLabel = "Refunded";

  // Build clean, unambiguous bill summary rows
  const summaryRows: InvoiceSummaryRow[] = [
    { label: "Subtotal", valueText: formatMoney(subtotalMinor), tone: "default" },
  ];

  if (discountMinor > 0) {
    summaryRows.push({
      label: order.discountCode ? `Discount (${order.discountCode})` : "Discount",
      valueText: `-${formatMoney(discountMinor)}`,
      tone: "discount",
    });
  }

  summaryRows.push({
    label: "Delivery",
    valueText: shippingDisplay,
    tone: shippingMinor === 0 ? "discount" : "default",
  });

  let finalRowLabel = "Total Payable";
  let finalRowAmountText = formatMoney(totalMinor);

  if (paymentStatusKey === "unpaid") {
    finalRowLabel = "Total Payable";
    finalRowAmountText = formatMoney(totalMinor);
  } else if (paymentStatusKey === "paid") {
    finalRowLabel = "Total Paid";
    finalRowAmountText = formatMoney(amountPaidMinor);
  } else if (paymentStatusKey === "partially_paid") {
    summaryRows.push({
      label: "Total Amount",
      valueText: formatMoney(totalMinor),
      tone: "default",
    });
    summaryRows.push({
      label: "Amount Paid",
      valueText: `-${formatMoney(amountPaidMinor)}`,
      tone: "muted",
    });
    finalRowLabel = "Outstanding Balance";
    finalRowAmountText = formatMoney(outstandingMinor);
  } else if (paymentStatusKey === "partially_refunded" || paymentStatusKey === "refunded") {
    summaryRows.push({
      label: "Total Amount",
      valueText: formatMoney(totalMinor),
      tone: "default",
    });
    summaryRows.push({
      label: "Amount Paid",
      valueText: formatMoney(amountPaidMinor),
      tone: "muted",
    });
    if (refundedMinor > 0) {
      summaryRows.push({
        label: "Refunded",
        valueText: `-${formatMoney(refundedMinor)}`,
        tone: "refund",
      });
    }
    finalRowLabel = "Net Paid";
    finalRowAmountText = formatMoney(netPaidMinor);
  }

  return {
    businessName,
    websiteDisplay,
    contactPhone,
    invoiceTitle: "INVOICE",
    orderNumber: order.orderNumber,
    invoiceDateFormatted: formatInvoiceDate(order.createdAt, timezone),
    customerName: order.customer?.fullName?.trim() || "Customer",
    customerPhone: order.customer?.phone?.trim() || "",
    deliveryAddress,
    paymentMethodLabel,
    paymentStatusLabel,
    paymentStatusKey,
    items,
    subtotalMinor,
    discountMinor,
    shippingMinor,
    shippingDisplay,
    totalMinor,
    amountPaidMinor,
    refundedMinor,
    outstandingMinor,
    netPaidMinor,
    summaryRows,
    finalRowLabel,
    finalRowAmountText,
    footerMessage:
      settings?.invoiceConfig?.footerNote?.trim() ||
      `Thank you for shopping with ${businessName}.`,
  };
}
