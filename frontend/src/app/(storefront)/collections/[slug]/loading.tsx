import { ProductGridSkeleton } from "@/components/motion/Skeletons";

export default function CollectionLoading() {
  return <ProductGridSkeleton count={8} showHeader />;
}
