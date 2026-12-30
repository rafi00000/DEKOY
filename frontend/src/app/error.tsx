"use client";

import { useEffect } from "react";
import { Button } from "@/components/ui/button";

export default function GlobalError({
  error,
  reset,
}: {
  error: Error & { digest?: string };
  reset: () => void;
}) {
  useEffect(() => {
    console.error(error);
  }, [error]);

  return (
    <main className="page-container flex flex-1 flex-col items-center justify-center py-24 text-center">
      <p className="eyebrow eyebrow-tick mb-3">Something went wrong</p>
      <h1 className="section-heading text-3xl sm:text-4xl">
        We couldn&apos;t load this page
      </h1>
      <p className="mt-3 max-w-md text-sm text-ink-muted">
        Please try refreshing, or return to the storefront while we sort this out.
      </p>
      <div className="mt-7 flex flex-wrap items-center justify-center gap-3">
        <Button onClick={reset} variant="brand">
          Try Again
        </Button>
        <Button href="/" variant="brand-outline">
          Back Home
        </Button>
      </div>
    </main>
  );
}
