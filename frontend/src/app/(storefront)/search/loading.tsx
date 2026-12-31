import { ProductGridSkeleton } from "@/components/motion/Skeletons";

export default function SearchLoading() {
  return <ProductGridSkeleton count={6} showHeader />;
}
