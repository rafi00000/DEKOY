import type { Metadata } from "next";
import { redirect } from "next/navigation";
import { requireAdmin, signOut } from "@/lib/auth";
import { getBackendApiUrl, isBackendApiConfigured } from "@/lib/backendApi";
import { AdminShell } from "@/components/admin/AdminShell";

export const metadata: Metadata = {
  title: "Admin Studio",
  robots: { index: false, follow: false },
};

export default async function ProtectedAdminLayout({
  children,
}: {
  children: React.ReactNode;
}) {
  const admin = await requireAdmin();
  if (!admin) {
    redirect("/admin/login");
  }

  if (isBackendApiConfigured()) {
    if (!admin.backendToken) {
      redirect("/admin/login?reason=session-expired");
    }
    try {
      const verifyRes = await fetch(`${getBackendApiUrl()}/admin/verify`, {
        headers: { Authorization: `Bearer ${admin.backendToken}` },
        cache: "no-store",
      });
      if (verifyRes.status === 401 || verifyRes.status === 403) {
        redirect("/admin/login?reason=session-expired");
      }
    } catch {
      // Transient network error: let child page display connection state
    }
  }

  async function handleSignOut() {
    "use server";
    await signOut({ redirectTo: "/admin/login" });
  }

  return (
    <AdminShell email={admin.email} signOutAction={handleSignOut}>
      {children}
    </AdminShell>
  );
}
