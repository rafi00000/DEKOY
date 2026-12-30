"use client";

import Link from "next/link";
import Image from "next/image";
import { useEffect, useState } from "react";
import { useRouter } from "next/navigation";
import { ArrowRight, Search, X } from "lucide-react";
import { Dialog, DialogContent, DialogTitle } from "@/components/ui/dialog";
import { Input } from "@/components/ui/input";
import { formatMoney } from "@/lib/money";
import type { ProductDTO } from "@/types/storefront";

const QUICK_CATEGORIES = [
  { label: "Hoodies", href: "/collections/hoodies" },
  { label: "Shirts", href: "/collections/shirts" },
  { label: "Polos", href: "/collections/polos" },
  { label: "Womenswear", href: "/collections/womenswear" },
  { label: "New Arrivals", href: "/collections/new-arrivals" },
];

export function SearchModal({
  open,
  onClose,
}: {
  open: boolean;
  onClose: () => void;
}) {
  const router = useRouter();
  const [query, setQuery] = useState("");
  const [results, setResults] = useState<ProductDTO[]>([]);
  const [loading, setLoading] = useState(false);

  useEffect(() => {
    const trimmed = query.trim();
    if (!trimmed) return;
    const controller = new AbortController();
    const timer = setTimeout(async () => {
      setLoading(true);
      try {
        const res = await fetch(
          `/api/products?q=${encodeURIComponent(trimmed)}&limit=6`,
          { signal: controller.signal }
        );
        if (res.ok) {
          const data = (await res.json()) as { products: ProductDTO[] };
          setResults(data.products ?? []);
        }
      } catch {
        // ignore abort or network error
      } finally {
        setLoading(false);
      }
    }, 180);

    return () => {
      clearTimeout(timer);
      controller.abort();
    };
  }, [query]);

  const handleSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    const trimmed = query.trim();
    if (!trimmed) return;
    onClose();
    router.push(`/search?q=${encodeURIComponent(trimmed)}`);
  };

  return (
    <Dialog open={open} onOpenChange={(next) => !next && onClose()}>
      <DialogContent
        showCloseButton={false}
        className="top-[12%] max-w-2xl translate-y-0 rounded-2xl border-line bg-surface p-0 overflow-hidden"
      >
        <DialogTitle className="sr-only">Search DEKOY catalog</DialogTitle>
        <form
          onSubmit={handleSubmit}
          className="flex items-center gap-3 border-b border-line px-4 py-3 sm:px-5"
        >
          <Search className="size-4.5 shrink-0 text-ink-muted" />
          <Input
            autoFocus
            value={query}
            onChange={(e) => setQuery(e.target.value)}
            placeholder="Search hoodies, shirts, polos..."
            className="h-10 border-0 bg-transparent px-0 text-base shadow-none focus-visible:ring-0"
          />
          {query && (
            <button
              type="button"
              aria-label="Clear search"
              onClick={() => setQuery("")}
              className="rounded-full p-1.5 text-ink-muted hover:bg-subtle hover:text-charcoal"
            >
              <X className="size-4" />
            </button>
          )}
          <button
            type="button"
            aria-label="Close search"
            onClick={onClose}
            className="flex size-9 shrink-0 items-center justify-center rounded-full bg-subtle text-charcoal hover:bg-sage/60"
          >
            <X className="size-4" />
          </button>
        </form>

        <div className="max-h-[60svh] overflow-y-auto p-5">
          {!query.trim() ? (
            <div>
              <p className="mb-3 text-sm text-ink-muted">
                Start typing to search the range.
              </p>
              <p className="eyebrow mb-2.5">Browse</p>
              <div className="flex flex-wrap gap-2">
                {QUICK_CATEGORIES.map((item) => (
                  <Link
                    key={item.href}
                    href={item.href}
                    onClick={onClose}
                    className="inline-flex h-9 items-center rounded-full border border-line-strong bg-ivory px-4 text-xs font-semibold text-charcoal transition-colors hover:border-bottle hover:bg-sage/50"
                  >
                    {item.label}
                  </Link>
                ))}
              </div>
            </div>
          ) : loading ? (
            <p className="py-6 text-center text-sm text-ink-muted">
              Searching DEKOY...
            </p>
          ) : results.length === 0 ? (
            <p className="py-6 text-center text-sm text-ink-muted">
              No pieces matched &ldquo;{query.trim()}&rdquo;.
            </p>
          ) : (
            <div className="space-y-3">
              <ul className="divide-y divide-line">
                {results.map((product) => (
                  <li key={product.id}>
                    <Link
                      href={`/products/${product.slug}`}
                      onClick={onClose}
                      className="flex items-center gap-3.5 py-2.5 transition-colors hover:bg-ivory/60 rounded-xl px-2"
                    >
                      <div className="relative h-16 w-12 shrink-0 overflow-hidden rounded-lg bg-subtle">
                        {product.images[0] && (
                          <Image
                            src={product.images[0].publicId}
                            alt={product.name}
                            fill
                            sizes="64px"
                            className="object-cover"
                          />
                        )}
                      </div>
                      <div className="min-w-0 flex-1">
                        <p className="truncate text-sm font-semibold text-charcoal">
                          {product.name}
                        </p>
                        <p className="text-xs text-ink-muted">
                          {product.categoryName}
                        </p>
                      </div>
                      <p className="text-sm font-semibold text-bottle">
                        {formatMoney(product.priceMinor)}
                      </p>
                    </Link>
                  </li>
                ))}
              </ul>
              <Link
                href={`/search?q=${encodeURIComponent(query.trim())}`}
                onClick={onClose}
                className="inline-flex items-center gap-1.5 text-sm font-semibold text-bottle hover:underline"
              >
                View all results
                <ArrowRight className="size-4" />
              </Link>
            </div>
          )}
        </div>
      </DialogContent>
    </Dialog>
  );
}
