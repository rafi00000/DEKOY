import { AdminFinanceLedger } from "@/components/admin/AdminFinanceLedger";

export const dynamic = "force-dynamic";

export default function AdminFinanceExpensesPage() {
  return <AdminFinanceLedger mode="expenses" />;
}
