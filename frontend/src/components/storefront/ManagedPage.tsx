import type { StorefrontPageContent } from "@/types/storefront";

export function ManagedPage({ content }: { content: StorefrontPageContent }) {
  return <article className="page-container py-12 md:py-16">
    <div className="mx-auto max-w-3xl space-y-5">
      <h1 className="section-heading text-4xl sm:text-5xl">{content.title}</h1>
      <div className="whitespace-pre-line break-words text-base leading-relaxed text-ink-muted">{content.body}</div>
    </div>
  </article>;
}
