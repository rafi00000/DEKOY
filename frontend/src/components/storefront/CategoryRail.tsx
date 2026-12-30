import Link from "next/link";
import Image from "next/image";
import { ArrowUpRight } from "lucide-react";
import { CATEGORY_RAIL_ITEM_CLASS, Rail } from "@/components/storefront/Rail";
import type { CategoryDTO } from "@/types/storefront";

export function CategoryRail({ categories }: { categories: CategoryDTO[] }) {
  if (categories.length === 0) return null;

  return (
    <Rail
      id="categories"
      eyebrow="The Range"
      title="Shop by Category"
      href="/collections"
      linkLabel="All collections"
      itemCount={categories.length}
    >
      {categories.map((cat) => (
        <li key={cat.id} className={CATEGORY_RAIL_ITEM_CLASS}>
          <Link
            href={`/collections/${cat.slug}`}
            className="group relative isolate block aspect-[3/4] overflow-hidden rounded-2xl bg-forest"
          >
            {cat.image && (
              <Image
                src={cat.image}
                alt={cat.imageAlt || cat.name}
                fill
                sizes="(min-width: 1024px) 33vw, (min-width: 640px) 31vw, 44vw"
                className="object-cover transition-transform duration-[450ms] ease-[cubic-bezier(0.22,1,0.36,1)] group-hover:scale-[1.04]"
              />
            )}
            <div
              aria-hidden="true"
              className="absolute inset-x-0 bottom-0 h-3/4 bg-gradient-to-t from-forest/85 via-forest/35 to-transparent"
            />
            {typeof cat.productCount === "number" && cat.productCount > 0 && (
              <span className="absolute top-3 left-3 z-10 rounded-full bg-ivory px-2.5 py-1 text-2xs font-semibold leading-none text-charcoal shadow-[var(--shadow-subtle)]">
                {cat.productCount} {cat.productCount === 1 ? "piece" : "pieces"}
              </span>
            )}
            <div className="absolute inset-x-0 bottom-0 z-10 flex flex-col items-start p-3.5 text-ivory sm:p-5">
              {cat.description && (
                <p className="line-clamp-1 text-xs text-ivory/80">
                  {cat.description}
                </p>
              )}
              <h3 className="section-heading mt-1 text-xl text-ivory sm:text-2xl lg:text-3xl">
                {cat.name}
              </h3>
              <span className="mt-3 inline-flex h-8 items-center gap-1 rounded-full bg-ivory px-3.5 text-xs font-semibold text-forest transition-transform duration-200 group-hover:-translate-y-0.5 sm:h-10 sm:px-4 sm:text-sm">
                Explore
                <ArrowUpRight className="size-3.5 sm:size-4" />
              </span>
            </div>
          </Link>
        </li>
      ))}
    </Rail>
  );
}
