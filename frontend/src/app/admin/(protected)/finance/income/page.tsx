import { AdminFinanceLedger } from "@/components/admin/AdminFinanceLedger";

export const dynamic = "force-dynamic";

export default function AdminFinanceIncomePage() {
  return <AdminFinanceLedger mode="income" />;
}
