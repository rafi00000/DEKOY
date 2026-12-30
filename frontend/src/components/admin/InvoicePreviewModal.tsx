"use client";

import { useEffect, useMemo, useRef, useState } from "react";
import { createPortal } from "react-dom";
import { Loader2, Printer, X } from "lucide-react";
import { Button } from "@/components/ui/button";
import { buildCustomerInvoiceData } from "@/lib/invoiceData";
import { CustomerInvoiceDocument } from "@/components/admin/CustomerInvoiceDocument";
import type { AdminOrder } from "@/components/admin/AdminOrdersManager";
import type { SiteSettingsDTO } from "@/types/storefront";

async function waitForDocumentAssets(container: HTMLElement | null): Promise<void> {
  if (typeof document === "undefined") return;

  if (document.fonts?.ready) {
    try {
      await document.fonts.ready;
    } catch {
      // proceed if a font fails
    }
  }

  const root = container || document;
  const images = Array.from(root.querySelectorAll("img"));
  await Promise.all(
    images.map(
      (img) =>
        new Promise<void>((resolve) => {
          if (img.complete && img.naturalWidth > 0) {
            if (typeof img.decode === "function") {
              img.decode().then(() => resolve()).catch(() => resolve());
            } else {
              resolve();
            }
            return;
          }
          const done = () => resolve();
          img.addEventListener("load", done, { once: true });
          img.addEventListener("error", done, { once: true });
          window.setTimeout(done, 2000);
        })
    )
  );

  await new Promise<void>((resolve) => requestAnimationFrame(() => resolve()));
}

export function InvoicePreviewModal({
  order,
  siteSettings,
  onClose,
}: {
  order: AdminOrder;
  siteSettings?: SiteSettingsDTO | null;
  onClose: () => void;
}) {
  const [preparingPrint, setPreparingPrint] = useState(false);
  const portalRef = useRef<HTMLDivElement | null>(null);
  const invoice = useMemo(
    () => buildCustomerInvoiceData(order, siteSettings),
    [order, siteSettings]
  );

  // Activate direct-to-body print portal for both button click AND Ctrl+P
  useEffect(() => {
    document.body.classList.add("dekoy-printing-invoice");
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === "Escape") onClose();
    };
    window.addEventListener("keydown", onKeyDown);
    return () => {
      document.body.classList.remove("dekoy-printing-invoice");
      window.removeEventListener("keydown", onKeyDown);
    };
  }, [onClose]);

  const handlePrintInvoice = async () => {
    if (preparingPrint) return;
    setPreparingPrint(true);

    const originalTitle = document.title;
    const pdfTitle = `DEKOY-Invoice-${invoice.orderNumber}`;

    try {
      await waitForDocumentAssets(portalRef.current);
      document.title = pdfTitle;

      const restoreTitle = () => {
        document.title = originalTitle;
        setPreparingPrint(false);
      };

      window.addEventListener("afterprint", restoreTitle, { once: true });
      window.print();

      // Safety restore in case a browser doesn't fire afterprint
      window.setTimeout(() => {
        document.title = originalTitle;
        setPreparingPrint(false);
      }, 1000);
    } catch {
      document.title = originalTitle;
      setPreparingPrint(false);
    }
  };

  return (
    <>
      {/* Admin Preview Modal (Screen Only) */}
      <div
        className="dekoy-no-print fixed inset-0 z-50 flex items-center justify-center bg-charcoal/55 p-4 backdrop-blur-[1px]"
        role="dialog"
        aria-modal="true"
        aria-labelledby="customer-invoice-modal-title"
        onClick={(e) => {
          if (e.target === e.currentTarget) onClose();
        }}
      >
        <div className="flex max-h-[92vh] w-full max-w-[820px] flex-col overflow-hidden rounded-xl border border-line bg-ivory shadow-2xl">
          {/* Minimal Modal Header: Title, Print / Save PDF, Close ONLY */}
          <div className="flex items-center justify-between gap-3 border-b border-line bg-white px-5 py-3.5">
            <h2
              id="customer-invoice-modal-title"
              className="text-sm font-semibold text-charcoal"
            >
              Customer Invoice
            </h2>
            <div className="flex items-center gap-2">
              <Button
                type="button"
                variant="brand"
                size="pill-sm"
                disabled={preparingPrint}
                onClick={handlePrintInvoice}
              >
                {preparingPrint ? (
                  <Loader2 className="size-3.5 animate-spin" />
                ) : (
                  <Printer className="size-3.5" />
                )}
                {preparingPrint ? "Preparing..." : "Print / Save PDF"}
              </Button>
              <Button
                type="button"
                variant="ghost"
                size="icon-sm"
                aria-label="Close invoice preview"
                onClick={onClose}
              >
                <X className="size-4" />
              </Button>
            </div>
          </div>

          {/* Paper Sheet Preview (Identical Layout to Printed A4 Invoice) */}
          <div className="overflow-y-auto p-5 sm:p-7">
            <div className="mx-auto w-full max-w-[720px] border border-line/80 bg-white px-8 py-9 sm:px-11 sm:py-11">
              <CustomerInvoiceDocument invoice={invoice} />
            </div>
          </div>
        </div>
      </div>

      {/* Direct Child of document.body — Sole Visible Element During Print / Save PDF */}
      {typeof document !== "undefined" &&
        createPortal(
          <div id="dekoy-invoice-print-portal" ref={portalRef}>
            <CustomerInvoiceDocument invoice={invoice} />
          </div>,
          document.body
        )}
    </>
  );
}
