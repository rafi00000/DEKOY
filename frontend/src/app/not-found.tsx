import { Button } from "@/components/ui/button";

export default function NotFound() {
  return (
    <main className="page-container flex flex-1 flex-col items-center justify-center py-24 text-center">
      <p className="eyebrow eyebrow-tick mb-3">404</p>
      <h1 className="section-heading text-4xl sm:text-5xl">Page not found</h1>
      <p className="mt-3 max-w-md text-sm text-ink-muted">
        The piece or page you are looking for may have moved or is no longer available.
      </p>
      <div className="mt-7 flex flex-wrap items-center justify-center gap-3">
        <Button href="/shop" variant="brand">
          Browse Shop
        </Button>
        <Button href="/" variant="brand-outline">
          Back Home
        </Button>
      </div>
    </main>
  );
}
