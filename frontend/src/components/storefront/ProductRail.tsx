import { ProductCard } from "@/components/product/ProductCard";
import { RAIL_ITEM_CLASS, Rail } from "@/components/storefront/Rail";
import type { ProductDTO } from "@/types/storefront";

export function ProductRail({
  id,
  eyebrow,
  title,
  subtitle,
  href,
  products,
}: {
  id?: string;
  eyebrow?: string;
  title: string;
  subtitle?: string;
  href?: string;
  products: ProductDTO[];
}) {
  if (products.length === 0) return null;

  const useCarousel = products.length > 4;

  return (
    <Rail
      id={id}
      eyebrow={eyebrow}
      title={title}
      subtitle={subtitle}
      href={href}
      itemCount={products.length}
      layout={useCarousel ? "carousel" : "grid"}
    >
      {products.map((product) => (
        <li key={product.id} className={useCarousel ? RAIL_ITEM_CLASS : undefined}>
          <ProductCard product={product} />
        </li>
      ))}
    </Rail>
  );
}
