"use client";

import Link from "next/link";
import { Button } from "@/components/ui/button";

export default function StorefrontError({ reset }: { reset: () => void }) {
  return <main className="page-container flex flex-1 flex-col items-start justify-center gap-4 py-20">
    <h1 className="section-heading text-3xl">The store is temporarily unavailable</h1>
    <p className="text-sm text-ink-muted">We couldn’t load the latest store information.</p>
    <div className="flex items-center gap-4">
      <Button type="button" variant="brand" onClick={reset}>Try again</Button>
      <Link href="/" className="text-sm font-semibold text-bottle">Home</Link>
    </div>
  </main>;
}
