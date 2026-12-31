import { CustomerOrdersSkeleton } from "@/components/motion/Skeletons";

export default function AccountOrdersLoading() {
  return <CustomerOrdersSkeleton count={4} />;
}
