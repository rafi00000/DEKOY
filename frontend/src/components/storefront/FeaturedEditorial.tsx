import Image from "next/image";
import { ArrowRight } from "lucide-react";
import { Button } from "@/components/ui/button";
import type { CollectionDTO, ProductDTO } from "@/types/storefront";

export function FeaturedEditorial({ collection, products }: { collection: CollectionDTO; products: ProductDTO[] }) {
  const images = products.filter(product => product.collectionSlugs.includes(collection.slug))
    .flatMap(product => product.images.slice(0, 1)).filter(image => image.publicId).slice(0, 2);
  if (collection.coverImage && images.every(image => image.publicId !== collection.coverImage)) {
    images.unshift({ publicId: collection.coverImage, alt: collection.name, sortOrder: 0 });
  }
  return <section className="section-y"><div className="page-container">
    <div className="on-forest grid items-center gap-8 overflow-hidden rounded-3xl p-6 sm:p-10 lg:grid-cols-12 lg:gap-12 lg:p-14">
      <div className={images.length ? "lg:col-span-6" : "lg:col-span-12"}>
        {collection.eyebrow && <p className="eyebrow mb-3 text-ivory/75">{collection.eyebrow}</p>}
        <h2 className="section-heading text-3xl text-ivory sm:text-4xl lg:text-5xl">{collection.name}</h2>
        {(collection.description || collection.subtitle) && <p className="mt-4 max-w-lg text-sm leading-relaxed text-ivory/80 sm:text-base">{collection.description || collection.subtitle}</p>}
        <div className="mt-7 flex flex-wrap items-center gap-3">
          <Button href={`/collections/${collection.slug}`} variant="hero-primary" size="pill" className="group">Explore collection <ArrowRight className="cta-arrow size-4" /></Button>
          <Button href="/shop" variant="hero-secondary" size="pill">Shop All</Button>
        </div>
      </div>
      {!!images.length && <div className="grid grid-cols-2 gap-3 sm:gap-4 lg:col-span-6">
        {images.slice(0,2).map((image,index)=> <div key={image.publicId} className={`relative aspect-[3/4] overflow-hidden rounded-2xl bg-forest-elevated ${index ? "mt-6" : ""}`}>
          <Image src={image.publicId} alt={image.alt || collection.name} fill sizes="(min-width: 1024px) 22vw, 45vw" className="object-cover" />
        </div>)}
      </div>}
    </div>
  </div></section>;
}
