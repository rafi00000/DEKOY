import { ProductGridSkeleton } from "@/components/motion/Skeletons";

export default function ShopLoading() {
  return <ProductGridSkeleton count={8} showHeader />;
}
