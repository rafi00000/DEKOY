/* eslint-disable @next/next/no-img-element */
import { formatMoney } from "@/lib/money";
import type { CustomerInvoiceData } from "@/lib/invoiceData";

/**
 * Print-ready, minimal DEKOY Customer Invoice document.
 *
 * Shared identically between:
 *  - Admin Orders "Customer Invoice" preview modal
 *  - Isolated A4 print route (/admin/print/invoice/[id])
 *
 * Design principles:
 *  - Pure white paper (#FFFFFF), zero rounded cards, shadows, capsules, or gradients.
 *  - Bottle Green (#006A4E) & Deep Forest (#003D2E) hairline accents & typography.
 *  - Readable in full color, grayscale/B&W, and with background graphics disabled.
 *  - Natural multi-page flow with repeating table headers and protected totals block.
 */
export function CustomerInvoiceDocument({
  invoice,
}: {
  invoice: CustomerInvoiceData;
}) {
  return (
    <article
      className="dekoy-invoice-doc"
      aria-label={`Customer invoice ${invoice.orderNumber}`}
    >
      {/* Top Bottle Green Hairline Accent */}
      <div className="dekoy-invoice-accent-bar" aria-hidden="true" />

      {/* Header */}
      <header className="dekoy-invoice-header">
        <div className="dekoy-invoice-brand">
          <img
            src="/brand/dekoy-wordmark-dark.png"
            alt={invoice.businessName}
            width={132}
            height={28}
            loading="eager"
            decoding="sync"
            className="dekoy-invoice-logo"
          />
          <div className="dekoy-invoice-brand-meta">
            <span>{invoice.websiteDisplay}</span>
            <span aria-hidden="true">·</span>
            <span>{invoice.contactPhone}</span>
          </div>
        </div>

        <div className="dekoy-invoice-meta">
          <h1 className="dekoy-invoice-title">{invoice.invoiceTitle}</h1>
          <dl className="dekoy-invoice-meta-grid">
            <div className="dekoy-invoice-meta-row">
              <dt>Order No.</dt>
              <dd className="dekoy-invoice-order-num">{invoice.orderNumber}</dd>
            </div>
            <div className="dekoy-invoice-meta-row">
              <dt>Invoice Date</dt>
              <dd>{invoice.invoiceDateFormatted}</dd>
            </div>
          </dl>
        </div>
      </header>

      <hr className="dekoy-invoice-divider" />

      {/* Customer & Payment Details (Clean 2-Column Editorial Layout) */}
      <section className="dekoy-invoice-info-grid">
        <div className="dekoy-invoice-info-col">
          <h2 className="dekoy-invoice-section-label">Billed &amp; Delivered To</h2>
          <p className="dekoy-invoice-customer-name">{invoice.customerName}</p>
          {invoice.customerPhone && (
            <p className="dekoy-invoice-body-line">{invoice.customerPhone}</p>
          )}
          {invoice.deliveryAddress && (
            <p className="dekoy-invoice-address">{invoice.deliveryAddress}</p>
          )}
        </div>

        <div className="dekoy-invoice-info-col dekoy-invoice-payment-col">
          <h2 className="dekoy-invoice-section-label">Payment Information</h2>
          <dl className="dekoy-invoice-payment-list">
            <div className="dekoy-invoice-payment-row">
              <dt>Method</dt>
              <dd>{invoice.paymentMethodLabel}</dd>
            </div>
            <div className="dekoy-invoice-payment-row">
              <dt>Status</dt>
              <dd
                className={
                  invoice.paymentStatusKey === "paid"
                    ? "dekoy-invoice-status-paid"
                    : invoice.paymentStatusKey === "refunded" ||
                        invoice.paymentStatusKey === "partially_refunded"
                      ? "dekoy-invoice-status-refund"
                      : "dekoy-invoice-status-due"
                }
              >
                {invoice.paymentStatusLabel}
              </dd>
            </div>
          </dl>
        </div>
      </section>

      {/* Product Table (Strictly 4 Columns: Description, Qty, Unit Price, Total) */}
      <section className="dekoy-invoice-table-wrap">
        <table className="dekoy-invoice-table">
          <thead>
            <tr>
              <th scope="col" className="dekoy-col-desc">
                Description
              </th>
              <th scope="col" className="dekoy-col-qty">
                Quantity
              </th>
              <th scope="col" className="dekoy-col-unit">
                Unit Price
              </th>
              <th scope="col" className="dekoy-col-total">
                Total
              </th>
            </tr>
          </thead>
          <tbody>
            {invoice.items.map((item) => (
              <tr key={item.key} className="dekoy-invoice-row">
                <td className="dekoy-col-desc">
                  <div className="dekoy-item-name">{item.productName}</div>
                  {item.variantSummary && (
                    <div className="dekoy-item-variant">{item.variantSummary}</div>
                  )}
                </td>
                <td className="dekoy-col-qty dekoy-tabular">{item.quantity}</td>
                <td className="dekoy-col-unit dekoy-tabular">
                  {formatMoney(item.unitPriceMinor)}
                </td>
                <td className="dekoy-col-total dekoy-tabular dekoy-item-total">
                  {formatMoney(item.lineTotalMinor)}
                </td>
              </tr>
            ))}
          </tbody>
        </table>
      </section>

      {/* Bill Summary (Kept together across page breaks) */}
      <section className="dekoy-invoice-summary-section">
        <div className="dekoy-invoice-summary-box">
          {invoice.summaryRows.map((row) => (
            <div key={row.label} className="dekoy-summary-row">
              <span className="dekoy-summary-label">{row.label}</span>
              <span
                className={
                  row.tone === "discount"
                    ? "dekoy-summary-value dekoy-tabular dekoy-tone-brand"
                    : row.tone === "refund"
                      ? "dekoy-summary-value dekoy-tabular dekoy-tone-refund"
                      : "dekoy-summary-value dekoy-tabular"
                }
              >
                {row.valueText}
              </span>
            </div>
          ))}

          <div className="dekoy-summary-final">
            <span className="dekoy-summary-final-label">{invoice.finalRowLabel}</span>
            <span className="dekoy-summary-final-amount dekoy-tabular">
              {invoice.finalRowAmountText}
            </span>
          </div>
        </div>
      </section>

      {/* Minimal Footer */}
      <footer className="dekoy-invoice-footer">
        <p>{invoice.footerMessage}</p>
      </footer>
    </article>
  );
}
