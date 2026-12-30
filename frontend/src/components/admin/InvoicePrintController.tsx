"use client";

import { useEffect, useState } from "react";
import { Printer } from "lucide-react";
import { Button } from "@/components/ui/button";

async function waitForPrintAssetsReady(): Promise<void> {
  if (typeof document === "undefined") return;

  // 1. Wait for web fonts (Manrope + Noto Sans Bengali) to finish loading
  if (document.fonts && document.fonts.ready) {
    try {
      await document.fonts.ready;
    } catch {
      // Proceed even if a font fails
    }
  }

  // 2. Wait for all images (DEKOY brand logo) to decode cleanly
  const images = Array.from(document.querySelectorAll("img"));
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
          setTimeout(done, 2500);
        })
    )
  );

  // One animation frame so layout settles with final font metrics
  await new Promise<void>((resolve) => requestAnimationFrame(() => resolve()));
}

export function InvoicePrintController({
  orderNumber,
  embedded,
  autoPrint,
}: {
  orderNumber: string;
  embedded: boolean;
  autoPrint: boolean;
}) {
  const [printing, setPrinting] = useState(false);

  useEffect(() => {
    const cleanTitle = `DEKOY-Invoice-${orderNumber}`;
    document.title = cleanTitle;

    let cancelled = false;

    void waitForPrintAssetsReady().then(() => {
      if (cancelled) return;

      // Notify parent preview modal when loaded inside hidden print iframe
      if (embedded && window.parent && window.parent !== window) {
        window.parent.postMessage(
          { type: "DEKOY_INVOICE_READY", orderNumber },
          window.location.origin
        );
        return;
      }

      if (autoPrint) {
        window.print();
      }
    });

    return () => {
      cancelled = true;
    };
  }, [orderNumber, embedded, autoPrint]);

  if (embedded) {
    return null;
  }

  const handlePrint = async () => {
    setPrinting(true);
    try {
      await waitForPrintAssetsReady();
      window.print();
    } finally {
      setPrinting(false);
    }
  };

  return (
    <div className="dekoy-print-page-toolbar dekoy-no-print">
      <span className="text-sm font-semibold text-charcoal">
        Customer Invoice — {orderNumber}
      </span>
      <Button
        type="button"
        variant="brand"
        size="pill-sm"
        disabled={printing}
        onClick={handlePrint}
      >
        <Printer className="size-3.5" />
        {printing ? "Preparing..." : "Print / Save PDF"}
      </Button>
    </div>
  );
}
