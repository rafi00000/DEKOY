import { cn } from "@/lib/utils";

export function Skeleton({ className }: { className?: string }) {
  return (
    <div
      aria-hidden="true"
      className={cn("dekoy-skeleton rounded-[10px]", className)}
    />
  );
}

export function ProductImageSkeleton({ className }: { className?: string }) {
  return (
    <Skeleton
      className={cn("aspect-[3/4] w-full rounded-[12px]", className)}
    />
  );
}

export function ProductCardSkeleton({ className }: { className?: string }) {
  return (
    <div className={cn("flex flex-col", className)} aria-hidden="true">
      <ProductImageSkeleton />
      <div className="mt-3 flex flex-col gap-1.5 px-0.5">
        <Skeleton className="h-4 w-4/5 rounded-md" />
        <Skeleton className="h-3.5 w-3/5 rounded-md" />
        <div className="mt-0.5 flex items-center justify-between gap-2">
          <Skeleton className="h-3 w-1/3 rounded-md" />
          <div className="flex items-center gap-1">
            <Skeleton className="size-2.5 rounded-full" />
            <Skeleton className="size-2.5 rounded-full" />
            <Skeleton className="size-2.5 rounded-full" />
          </div>
        </div>
        <Skeleton className="mt-1.5 h-4 w-24 rounded-md" />
      </div>
    </div>
  );
}

export function CategoryCardSkeleton({ className }: { className?: string }) {
  return (
    <div
      aria-hidden="true"
      className={cn(
        "relative aspect-[3/4] w-full overflow-hidden rounded-[16px] bg-subtle",
        className
      )}
    >
      <Skeleton className="h-full w-full rounded-[16px]" />
      <div className="absolute inset-x-0 bottom-0 space-y-2 p-4 sm:p-5">
        <Skeleton className="h-6 w-2/3 rounded-md bg-ivory/40" />
        <Skeleton className="h-9 w-24 rounded-full bg-ivory/50" />
      </div>
    </div>
  );
}

export function ProductGridSkeleton({
  count = 8,
  showHeader = true,
  className,
}: {
  count?: number;
  showHeader?: boolean;
  className?: string;
}) {
  return (
    <div
      role="status"
      aria-label="Loading products"
      aria-busy="true"
      className={cn("page-container py-8 md:py-12", className)}
    >
      {showHeader && (
        <div className="mb-8 flex flex-col gap-3 sm:flex-row sm:items-end sm:justify-between">
          <div className="space-y-2">
            <Skeleton className="h-3 w-24 rounded-md" />
            <Skeleton className="h-9 w-56 rounded-lg" />
          </div>
          <div className="flex gap-2">
            <Skeleton className="h-10 w-24 rounded-full" />
            <Skeleton className="h-10 w-28 rounded-full" />
          </div>
        </div>
      )}
      <div className="grid grid-cols-2 gap-3.5 sm:grid-cols-3 sm:gap-5 lg:grid-cols-4 lg:gap-6">
        {Array.from({ length: count }).map((_, i) => (
          <ProductCardSkeleton key={i} />
        ))}
      </div>
      <span className="sr-only">Loading products...</span>
    </div>
  );
}

export function ProductRailSkeleton({ count = 4 }: { count?: number }) {
  return (
    <section
      aria-hidden="true"
      className="section-y page-container"
    >
      <div className="mb-6 flex items-end justify-between gap-4">
        <div className="space-y-2">
          <Skeleton className="h-3 w-24 rounded-md" />
          <Skeleton className="h-8 w-48 rounded-lg" />
        </div>
        <Skeleton className="h-9 w-24 rounded-full" />
      </div>
      <div className="grid grid-cols-2 gap-3.5 sm:grid-cols-3 lg:grid-cols-4 lg:gap-6">
        {Array.from({ length: count }).map((_, i) => (
          <ProductCardSkeleton key={i} />
        ))}
      </div>
    </section>
  );
}

export function HomePageSkeleton() {
  return (
    <div role="status" aria-label="Loading storefront" aria-busy="true">
      {/* Split Hero Skeleton */}
      <div className="border-b border-line bg-ivory">
        <div className="page-container grid items-center gap-8 py-8 lg:min-h-[600px] lg:grid-cols-12 lg:py-12">
          <div className="space-y-4 lg:col-span-5">
            <Skeleton className="h-3.5 w-28 rounded-md" />
            <Skeleton className="h-12 w-full rounded-lg sm:h-14" />
            <Skeleton className="h-12 w-4/5 rounded-lg sm:h-14" />
            <Skeleton className="h-4 w-5/6 rounded-md" />
            <div className="pt-2">
              <Skeleton className="h-12 w-44 rounded-full sm:h-[52px]" />
            </div>
          </div>
          <div className="lg:col-span-7">
            <Skeleton className="aspect-[4/3] w-full rounded-[16px] lg:aspect-[5/4]" />
          </div>
        </div>
      </div>

      {/* Category Rail Skeleton */}
      <div className="section-y page-container">
        <div className="mb-6 flex items-end justify-between">
          <div className="space-y-2">
            <Skeleton className="h-3 w-20 rounded-md" />
            <Skeleton className="h-8 w-52 rounded-lg" />
          </div>
          <Skeleton className="h-9 w-28 rounded-full" />
        </div>
        <div className="grid grid-cols-2 gap-3.5 sm:grid-cols-3 lg:grid-cols-4 lg:gap-5">
          {Array.from({ length: 4 }).map((_, i) => (
            <CategoryCardSkeleton key={i} />
          ))}
        </div>
      </div>

      {/* Featured Product Rail Skeleton */}
      <ProductRailSkeleton count={4} />
      <span className="sr-only">Loading DEKOY storefront...</span>
    </div>
  );
}

export function ProductDetailSkeleton() {
  return (
    <div
      role="status"
      aria-label="Loading product details"
      aria-busy="true"
      className="page-container pt-5 pb-16 md:pt-8"
    >
      {/* Breadcrumb */}
      <div className="mb-5 flex items-center gap-2">
        <Skeleton className="h-3.5 w-12 rounded-md" />
        <Skeleton className="h-3.5 w-16 rounded-md" />
        <Skeleton className="h-3.5 w-40 rounded-md" />
      </div>

      <div className="grid gap-8 lg:grid-cols-12 lg:gap-12">
        {/* Left: Gallery */}
        <div className="flex flex-col-reverse gap-3 sm:flex-row lg:col-span-7">
          <div className="flex gap-2.5 sm:w-20 sm:flex-col">
            {Array.from({ length: 3 }).map((_, i) => (
              <Skeleton
                key={i}
                className="aspect-[3/4] w-16 shrink-0 rounded-[10px] sm:w-full"
              />
            ))}
          </div>
          <ProductImageSkeleton className="max-h-[76svh] flex-1" />
        </div>

        {/* Right: Info & Actions */}
        <div className="space-y-5 lg:col-span-5">
          <div className="space-y-2.5">
            <Skeleton className="h-3.5 w-28 rounded-md" />
            <Skeleton className="h-9 w-4/5 rounded-lg" />
            <Skeleton className="h-7 w-32 rounded-md" />
            <Skeleton className="h-4 w-full rounded-md" />
            <Skeleton className="h-4 w-3/4 rounded-md" />
          </div>

          {/* Swatches */}
          <div className="space-y-2.5 pt-2">
            <Skeleton className="h-3.5 w-24 rounded-md" />
            <div className="flex gap-2">
              <Skeleton className="h-11 w-28 rounded-full" />
              <Skeleton className="h-11 w-24 rounded-full" />
            </div>
          </div>

          {/* Sizes */}
          <div className="space-y-2.5 pt-1">
            <div className="flex justify-between">
              <Skeleton className="h-3.5 w-16 rounded-md" />
              <Skeleton className="h-3.5 w-20 rounded-md" />
            </div>
            <div className="grid grid-cols-5 gap-2">
              {Array.from({ length: 5 }).map((_, i) => (
                <Skeleton key={i} className="h-11 rounded-[8px]" />
              ))}
            </div>
          </div>

          {/* Primary CTAs */}
          <div className="space-y-3 pt-2">
            <div className="flex gap-2.5">
              <Skeleton className="h-12 w-28 rounded-full sm:h-[52px]" />
              <Skeleton className="h-12 flex-1 rounded-full sm:h-[52px]" />
              <Skeleton className="size-12 rounded-full sm:size-[52px]" />
            </div>
            <Skeleton className="h-12 w-full rounded-full sm:h-[52px]" />
          </div>

          {/* Delivery summary */}
          <Skeleton className="h-28 w-full rounded-[12px]" />
        </div>
      </div>

      {/* Recommendations skeleton */}
      <ProductRailSkeleton count={4} />
      <span className="sr-only">Loading product details...</span>
    </div>
  );
}

export function SearchResultSkeleton({ count = 4 }: { count?: number }) {
  return (
    <div role="status" aria-label="Searching catalog" aria-busy="true" className="space-y-3">
      {Array.from({ length: count }).map((_, i) => (
        <div key={i} className="flex items-center gap-3.5 rounded-xl p-2">
          <Skeleton className="h-16 w-12 shrink-0 rounded-[8px]" />
          <div className="flex-1 space-y-2">
            <Skeleton className="h-4 w-3/5 rounded-md" />
            <Skeleton className="h-3 w-1/3 rounded-md" />
          </div>
          <Skeleton className="h-4 w-16 rounded-md" />
        </div>
      ))}
      <span className="sr-only">Searching products...</span>
    </div>
  );
}

export function CustomerDashboardSkeleton() {
  return (
    <div
      role="status"
      aria-label="Loading account overview"
      aria-busy="true"
      className="space-y-6"
    >
      <div className="rounded-2xl border border-line bg-surface p-6 space-y-3">
        <Skeleton className="h-3.5 w-24 rounded-md" />
        <Skeleton className="h-8 w-64 rounded-lg" />
        <Skeleton className="h-4 w-80 max-w-full rounded-md" />
      </div>

      <div className="grid grid-cols-2 gap-3.5 sm:grid-cols-4">
        {Array.from({ length: 4 }).map((_, i) => (
          <div key={i} className="rounded-2xl border border-line bg-surface p-4 space-y-3">
            <Skeleton className="h-3.5 w-20 rounded-md" />
            <Skeleton className="h-8 w-12 rounded-md" />
          </div>
        ))}
      </div>

      <div className="grid gap-6 lg:grid-cols-12">
        <div className="rounded-2xl border border-line bg-surface p-6 space-y-4 lg:col-span-7">
          <div className="flex justify-between">
            <Skeleton className="h-5 w-32 rounded-md" />
            <Skeleton className="h-4 w-24 rounded-md" />
          </div>
          {Array.from({ length: 3 }).map((_, i) => (
            <div key={i} className="flex items-center justify-between py-2">
              <div className="space-y-1.5">
                <Skeleton className="h-4 w-28 rounded-md" />
                <Skeleton className="h-3 w-36 rounded-md" />
              </div>
              <div className="flex items-center gap-3">
                <Skeleton className="h-6 w-20 rounded-full" />
                <Skeleton className="h-4 w-16 rounded-md" />
              </div>
            </div>
          ))}
        </div>

        <div className="space-y-5 lg:col-span-5">
          <Skeleton className="h-36 w-full rounded-2xl" />
          <Skeleton className="h-32 w-full rounded-2xl" />
        </div>
      </div>
      <span className="sr-only">Loading account dashboard...</span>
    </div>
  );
}

export function CustomerOrdersSkeleton({ count = 4 }: { count?: number }) {
  return (
    <div
      role="status"
      aria-label="Loading orders"
      aria-busy="true"
      className="space-y-4"
    >
      <div className="space-y-2">
        <Skeleton className="h-3.5 w-24 rounded-md" />
        <Skeleton className="h-8 w-44 rounded-lg" />
      </div>
      <div className="space-y-3">
        {Array.from({ length: count }).map((_, i) => (
          <div
            key={i}
            className="flex flex-wrap items-center justify-between gap-4 rounded-2xl border border-line bg-surface p-5"
          >
            <div className="space-y-2">
              <Skeleton className="h-4 w-32 rounded-md" />
              <Skeleton className="h-3.5 w-48 rounded-md" />
            </div>
            <div className="flex items-center gap-3">
              <Skeleton className="h-6 w-24 rounded-full" />
              <Skeleton className="h-5 w-20 rounded-md" />
              <Skeleton className="h-9 w-24 rounded-full" />
            </div>
          </div>
        ))}
      </div>
      <span className="sr-only">Loading order history...</span>
    </div>
  );
}

export function AdminDashboardSkeleton() {
  return (
    <div
      role="status"
      aria-label="Loading business overview"
      aria-busy="true"
      className="space-y-6"
    >
      <div className="flex flex-wrap items-center justify-between gap-4">
        <div className="space-y-2">
          <Skeleton className="h-3.5 w-28 rounded-md" />
          <Skeleton className="h-8 w-52 rounded-lg" />
        </div>
        <div className="flex gap-2">
          <Skeleton className="h-10 w-36 rounded-[8px]" />
          <Skeleton className="h-10 w-28 rounded-[8px]" />
        </div>
      </div>

      {/* KPI Cards */}
      <div className="grid grid-cols-2 gap-4 lg:grid-cols-4">
        {Array.from({ length: 8 }).map((_, i) => (
          <div
            key={i}
            className="rounded-xl border border-line bg-surface p-4 space-y-3"
          >
            <div className="flex items-center justify-between">
              <Skeleton className="h-3.5 w-24 rounded-md" />
              <Skeleton className="size-8 rounded-lg" />
            </div>
            <Skeleton className="h-7 w-28 rounded-md" />
            <Skeleton className="h-3 w-20 rounded-md" />
          </div>
        ))}
      </div>

      {/* Chart + Operational Panels */}
      <div className="grid gap-5 lg:grid-cols-12">
        <div className="rounded-xl border border-line bg-surface p-5 space-y-4 lg:col-span-8">
          <div className="flex justify-between">
            <Skeleton className="h-5 w-44 rounded-md" />
            <Skeleton className="h-4 w-24 rounded-md" />
          </div>
          <Skeleton className="h-64 w-full rounded-lg" />
        </div>
        <div className="rounded-xl border border-line bg-surface p-5 space-y-3.5 lg:col-span-4">
          <Skeleton className="h-5 w-36 rounded-md" />
          {Array.from({ length: 5 }).map((_, i) => (
            <div key={i} className="flex items-center justify-between py-1">
              <Skeleton className="h-4 w-36 rounded-md" />
              <Skeleton className="h-5 w-14 rounded-full" />
            </div>
          ))}
        </div>
      </div>
      <span className="sr-only">Loading admin dashboard...</span>
    </div>
  );
}

export function AdminTableSkeleton({ rows = 6 }: { rows?: number }) {
  return (
    <div
      role="status"
      aria-label="Loading records"
      aria-busy="true"
      className="space-y-5"
    >
      <div className="flex flex-wrap items-center justify-between gap-4">
        <div className="space-y-2">
          <Skeleton className="h-3.5 w-24 rounded-md" />
          <Skeleton className="h-8 w-48 rounded-lg" />
        </div>
        <Skeleton className="h-10 w-36 rounded-[8px]" />
      </div>

      {/* Toolbar */}
      <div className="flex flex-wrap gap-3">
        <Skeleton className="h-10 flex-1 min-w-[220px] rounded-[8px]" />
        <Skeleton className="h-10 w-32 rounded-[8px]" />
        <Skeleton className="h-10 w-32 rounded-[8px]" />
      </div>

      {/* Table */}
      <div className="overflow-hidden rounded-xl border border-line bg-surface">
        <div className="grid grid-cols-5 gap-4 border-b border-line bg-ivory/70 px-4 py-3">
          {Array.from({ length: 5 }).map((_, i) => (
            <Skeleton key={i} className="h-3.5 w-20 rounded-md" />
          ))}
        </div>
        <div className="divide-y divide-line">
          {Array.from({ length: rows }).map((_, i) => (
            <div key={i} className="grid grid-cols-5 items-center gap-4 px-4 py-3.5">
              <div className="flex items-center gap-3">
                <Skeleton className="size-10 shrink-0 rounded-lg" />
                <div className="space-y-1.5 flex-1">
                  <Skeleton className="h-3.5 w-28 rounded-md" />
                  <Skeleton className="h-3 w-20 rounded-md" />
                </div>
              </div>
              <Skeleton className="h-4 w-24 rounded-md" />
              <Skeleton className="h-6 w-20 rounded-full" />
              <Skeleton className="h-4 w-16 rounded-md" />
              <div className="flex justify-end gap-2">
                <Skeleton className="h-8 w-16 rounded-[8px]" />
                <Skeleton className="h-8 w-8 rounded-[8px]" />
              </div>
            </div>
          ))}
        </div>
      </div>
      <span className="sr-only">Loading table data...</span>
    </div>
  );
}

export function PageSkeleton() {
  return (
    <div
      role="status"
      aria-label="Loading page"
      aria-busy="true"
      className="page-container py-10 space-y-6"
    >
      <div className="space-y-2.5">
        <Skeleton className="h-3.5 w-24 rounded-md" />
        <Skeleton className="h-10 w-64 rounded-lg" />
        <Skeleton className="h-4 w-96 max-w-full rounded-md" />
      </div>
      <Skeleton className="h-64 w-full rounded-2xl" />
      <div className="grid gap-4 sm:grid-cols-2">
        <Skeleton className="h-40 rounded-2xl" />
        <Skeleton className="h-40 rounded-2xl" />
      </div>
      <span className="sr-only">Loading page...</span>
    </div>
  );
}
