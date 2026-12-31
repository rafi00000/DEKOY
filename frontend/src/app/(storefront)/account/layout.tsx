import type { Metadata } from "next";
import { redirect } from "next/navigation";
import { getCurrentCustomerServer } from "@/lib/customerAuth";
import { AccountShell } from "@/components/account/AccountShell";

export const dynamic = "force-dynamic";

export const metadata: Metadata = {
  title: "My Account",
  robots: { index: false, follow: false },
};

export default async function CustomerAccountLayout({
  children,
}: {
  children: React.ReactNode;
}) {
  const session = await getCurrentCustomerServer();
  if (!session) {
    redirect("/login?next=/account");
  }

  return (
    <AccountShell initialCustomer={session.customer}>{children}</AccountShell>
  );
}
