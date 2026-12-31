export default function AdminOverviewLoading() {
  return (
    <div role="status" aria-label="Loading business overview" className="space-y-4">
      <div className="h-9 w-52 rounded-xl bg-sage/70 motion-safe:animate-pulse" />
      <div className="grid grid-cols-2 gap-3 lg:grid-cols-4">
        {Array.from({ length: 4 }, (_, index) => (
          <div key={index} className="h-28 rounded-2xl border border-line bg-surface p-4">
            <div className="h-4 w-3/4 rounded bg-sage/70 motion-safe:animate-pulse" />
            <div className="mt-3 h-7 w-2/3 rounded bg-sage/70 motion-safe:animate-pulse" />
          </div>
        ))}
      </div>
      <div className="h-24 rounded-2xl border border-line bg-surface" />
      <div className="h-48 rounded-2xl border border-line bg-surface" />
    </div>
  );
}
