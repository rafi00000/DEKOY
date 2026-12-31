"use client";

import { useRouter } from "next/navigation";
import { useState } from "react";
import {
  CheckCircle2,
  KeyRound,
  Loader2,
  LogOut,
  MailCheck,
  ShieldAlert,
  Trash2,
} from "lucide-react";
import { toast } from "sonner";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { useCustomerStore } from "@/stores/useCustomerStore";

export default function AccountSecurityPage() {
  const router = useRouter();
  const customer = useCustomerStore((s) => s.customer);
  const clearCustomer = useCustomerStore((s) => s.clear);

  const [currentPassword, setCurrentPassword] = useState("");
  const [newPassword, setNewPassword] = useState("");
  const [confirmPassword, setConfirmPassword] = useState("");
  const [pwSaving, setPwSaving] = useState(false);

  const [resending, setResending] = useState(false);
  const [signingOutAll, setSigningOutAll] = useState(false);

  const [deleteOpen, setDeleteOpen] = useState(false);
  const [deletePassword, setDeletePassword] = useState("");
  const [deletePhrase, setDeletePhrase] = useState("");
  const [deleting, setDeleting] = useState(false);

  const handleChangePassword = async (e: React.FormEvent) => {
    e.preventDefault();
    if (pwSaving) return;
    if (newPassword !== confirmPassword) {
      toast.error("New passwords do not match.");
      return;
    }
    setPwSaving(true);
    try {
      const res = await fetch("/api/customer/security/change-password", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ currentPassword, newPassword }),
      });
      const data = await res.json();
      if (!res.ok) {
        toast.error(data.message || "Could not change password.");
        return;
      }
      setCurrentPassword("");
      setNewPassword("");
      setConfirmPassword("");
      toast.success(data.message || "Password updated.");
    } catch {
      toast.error("Network error.");
    } finally {
      setPwSaving(false);
    }
  };

  const handleResendVerification = async () => {
    setResending(true);
    try {
      const res = await fetch("/api/customer/auth/resend-verification", {
        method: "POST",
      });
      const data = await res.json();
      if (!res.ok) {
        toast.error(data.message || "Could not send verification email.");
        return;
      }
      toast.success(data.message || "Verification email sent.");
    } catch {
      toast.error("Network error.");
    } finally {
      setResending(false);
    }
  };

  const handleSignOutOthers = async () => {
    setSigningOutAll(true);
    try {
      const res = await fetch("/api/customer/auth/logout-all", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ keepCurrent: true }),
      });
      if (!res.ok) {
        toast.error("Could not revoke other sessions.");
        return;
      }
      toast.success("Signed out of all other devices.");
    } catch {
      toast.error("Network error.");
    } finally {
      setSigningOutAll(false);
    }
  };

  const handleDeleteAccount = async (e: React.FormEvent) => {
    e.preventDefault();
    if (deleting) return;
    setDeleting(true);
    try {
      const res = await fetch("/api/customer/security/delete-account", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          currentPassword: deletePassword,
          confirmation: deletePhrase.trim(),
        }),
      });
      const data = await res.json();
      if (!res.ok) {
        toast.error(data.message || "Could not delete account.");
        return;
      }
      clearCustomer();
      toast.success("Account deleted and personal details anonymized.");
      router.push("/");
      router.refresh();
    } catch {
      toast.error("Network error.");
    } finally {
      setDeleting(false);
    }
  };

  return (
    <div className="space-y-6">
      {/* Email Verification */}
      <section className="rounded-2xl border border-line bg-surface p-6">
        <div className="flex flex-wrap items-center justify-between gap-4">
          <div className="flex items-start gap-3">
            <MailCheck className="mt-0.5 size-5 text-bottle" />
            <div>
              <h2 className="text-base font-bold text-charcoal">Email Verification</h2>
              <p className="mt-0.5 text-xs text-ink-muted">
                {customer?.emailVerified ? (
                  <span className="inline-flex items-center gap-1 font-semibold text-bottle">
                    <CheckCircle2 className="size-3.5" />
                    {customer.email} is verified.
                  </span>
                ) : (
                  <span>{customer?.email} has not been verified yet.</span>
                )}
              </p>
            </div>
          </div>
          {!customer?.emailVerified && (
            <Button
              type="button"
              variant="brand-outline"
              size="pill-sm"
              disabled={resending}
              onClick={handleResendVerification}
            >
              {resending ? "Sending..." : "Resend Verification Email"}
            </Button>
          )}
        </div>
      </section>

      {/* Change Password */}
      <section className="rounded-2xl border border-line bg-surface p-6">
        <div className="mb-4 flex items-center gap-2">
          <KeyRound className="size-5 text-bottle" />
          <h2 className="text-base font-bold text-charcoal">Change Password</h2>
        </div>
        <form onSubmit={handleChangePassword} className="max-w-md space-y-4">
          <div className="space-y-1.5">
            <Label htmlFor="sec-cur">Current Password *</Label>
            <Input
              id="sec-cur"
              type="password"
              required
              value={currentPassword}
              onChange={(e) => setCurrentPassword(e.target.value)}
            />
          </div>
          <div className="space-y-1.5">
            <Label htmlFor="sec-new">New Password *</Label>
            <Input
              id="sec-new"
              type="password"
              required
              value={newPassword}
              onChange={(e) => setNewPassword(e.target.value)}
              placeholder="Min 8 chars with uppercase, lowercase, and number"
            />
          </div>
          <div className="space-y-1.5">
            <Label htmlFor="sec-conf">Confirm New Password *</Label>
            <Input
              id="sec-conf"
              type="password"
              required
              value={confirmPassword}
              onChange={(e) => setConfirmPassword(e.target.value)}
            />
          </div>
          <Button type="submit" variant="brand" size="pill-sm" disabled={pwSaving}>
            {pwSaving && <Loader2 className="size-3.5 animate-spin" />}
            Update Password
          </Button>
        </form>
      </section>

      {/* Sessions */}
      <section className="rounded-2xl border border-line bg-surface p-6">
        <div className="flex flex-wrap items-center justify-between gap-4">
          <div>
            <h2 className="text-base font-bold text-charcoal">Active Sessions</h2>
            <p className="mt-0.5 text-xs text-ink-muted">
              Sign out of all other browsers and devices while keeping this session active.
            </p>
          </div>
          <Button
            type="button"
            variant="brand-outline"
            size="pill-sm"
            disabled={signingOutAll}
            onClick={handleSignOutOthers}
          >
            <LogOut className="size-3.5" />
            {signingOutAll ? "Signing Out..." : "Sign Out Other Devices"}
          </Button>
        </div>
      </section>

      {/* Delete Account */}
      <section className="rounded-2xl border border-destructive/30 bg-surface p-6 space-y-4">
        <div className="flex flex-wrap items-start justify-between gap-4">
          <div className="space-y-1">
            <h2 className="flex items-center gap-2 text-base font-bold text-destructive">
              <ShieldAlert className="size-5" />
              Delete Account
            </h2>
            <p className="max-w-xl text-xs leading-relaxed text-ink-muted">
              Permanently close your DEKOY account and anonymize your personal profile, saved
              addresses, and wishlist. Historical orders and invoices are retained as required for
              accounting records.
            </p>
          </div>
          {!deleteOpen && (
            <Button
              type="button"
              variant="ghost"
              size="pill-sm"
              onClick={() => setDeleteOpen(true)}
              className="border border-destructive/40 text-destructive hover:bg-destructive/10 hover:text-destructive"
            >
              <Trash2 className="size-3.5" />
              Request Account Deletion
            </Button>
          )}
        </div>

        {deleteOpen && (
          <form
            onSubmit={handleDeleteAccount}
            className="max-w-md space-y-3 rounded-xl border border-destructive/25 bg-destructive/[0.03] p-4"
          >
            <div className="space-y-1">
              <Label htmlFor="del-pw">Current Password *</Label>
              <Input
                id="del-pw"
                type="password"
                required
                value={deletePassword}
                onChange={(e) => setDeletePassword(e.target.value)}
              />
            </div>
            <div className="space-y-1">
              <Label htmlFor="del-phrase">Type &ldquo;DELETE ACCOUNT&rdquo; to confirm *</Label>
              <Input
                id="del-phrase"
                required
                value={deletePhrase}
                onChange={(e) => setDeletePhrase(e.target.value)}
                placeholder="DELETE ACCOUNT"
              />
            </div>
            <div className="flex gap-2 pt-1">
              <Button
                type="button"
                variant="ghost"
                size="pill-sm"
                onClick={() => setDeleteOpen(false)}
              >
                Cancel
              </Button>
              <Button
                type="submit"
                size="pill-sm"
                disabled={deleting || deletePhrase.trim() !== "DELETE ACCOUNT" || !deletePassword}
                className="bg-destructive text-white hover:bg-destructive/90"
              >
                {deleting ? "Deleting..." : "Permanently Delete Account"}
              </Button>
            </div>
          </form>
        )}
      </section>
    </div>
  );
}
