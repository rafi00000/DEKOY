"use client";

import { useState } from "react";
import { CheckCircle2, Loader2, ShieldAlert } from "lucide-react";
import { toast } from "sonner";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { useCustomerStore } from "@/stores/useCustomerStore";

export default function AccountProfilePage() {
  const customer = useCustomerStore((s) => s.customer);
  const setCustomer = useCustomerStore((s) => s.setCustomer);

  const [fullName, setFullName] = useState(customer?.fullName ?? "");
  const [email, setEmail] = useState(customer?.email ?? "");
  const [phone, setPhone] = useState(customer?.phone ?? "");
  const [currentPassword, setCurrentPassword] = useState("");
  const [syncedId, setSyncedId] = useState(customer?.id ?? "");
  const [saving, setSaving] = useState(false);

  if (customer && customer.id !== syncedId) {
    setSyncedId(customer.id);
    setFullName(customer.fullName);
    setEmail(customer.email);
    setPhone(customer.phone);
  }

  const sensitiveChanged =
    Boolean(customer) &&
    (email.trim().toLowerCase() !== customer!.email.toLowerCase() ||
      phone.replace(/\D/g, "") !== customer!.phone.replace(/\D/g, ""));

  const handleSave = async (e: React.FormEvent) => {
    e.preventDefault();
    if (saving) return;
    if (sensitiveChanged && !currentPassword) {
      toast.error("Enter your current password to change email or mobile number.");
      return;
    }

    setSaving(true);
    try {
      const res = await fetch("/api/customer/profile", {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          fullName: fullName.trim(),
          email: email.trim(),
          phone: phone.trim(),
          currentPassword,
        }),
      });
      const data = await res.json();
      if (!res.ok) {
        toast.error(data.message || "Could not update profile.");
        return;
      }
      setCustomer(data.customer);
      setCurrentPassword("");
      toast.success(data.message || "Profile updated.");
    } catch {
      toast.error("Network error while saving profile.");
    } finally {
      setSaving(false);
    }
  };

  return (
    <div className="space-y-6">
      <div className="rounded-2xl border border-line bg-surface p-6">
        <div className="mb-6 flex items-center gap-4 border-b border-line pb-5">
          <span className="flex size-14 items-center justify-center rounded-full bg-bottle text-lg font-bold text-white">
            {customer?.initials || "DK"}
          </span>
          <div>
            <p className="eyebrow eyebrow-tick mb-1">My Profile</p>
            <h1 className="section-heading text-2xl">{customer?.fullName || "Account Profile"}</h1>
            <p className="text-xs text-ink-muted">
              Account ID: {customer?.customerCode} ·{" "}
              {customer?.emailVerified ? (
                <span className="inline-flex items-center gap-1 font-semibold text-bottle">
                  <CheckCircle2 className="size-3.5" /> Email Verified
                </span>
              ) : (
                <span className="inline-flex items-center gap-1 font-semibold text-amber-700">
                  <ShieldAlert className="size-3.5" /> Email Pending Verification
                </span>
              )}
            </p>
          </div>
        </div>

        <form onSubmit={handleSave} className="max-w-xl space-y-4">
          <div className="space-y-1.5">
            <Label htmlFor="prof-name">Full Name *</Label>
            <Input
              id="prof-name"
              required
              value={fullName}
              onChange={(e) => setFullName(e.target.value)}
            />
          </div>

          <div className="grid gap-4 sm:grid-cols-2">
            <div className="space-y-1.5">
              <Label htmlFor="prof-email">Email Address *</Label>
              <Input
                id="prof-email"
                type="email"
                required
                value={email}
                onChange={(e) => setEmail(e.target.value)}
              />
              <p className="text-[11px] text-ink-muted">
                Changing your email requires re-verification.
              </p>
            </div>

            <div className="space-y-1.5">
              <Label htmlFor="prof-phone">Mobile Number *</Label>
              <Input
                id="prof-phone"
                type="tel"
                required
                value={phone}
                onChange={(e) => setPhone(e.target.value)}
              />
              <p className="text-[11px] text-ink-muted">
                11-digit Bangladeshi mobile number.
              </p>
            </div>
          </div>

          {sensitiveChanged && (
            <div className="space-y-1.5 rounded-xl border border-bottle/25 bg-sage/25 p-4">
              <Label htmlFor="prof-pw">Current Password (Required for Email/Phone Change) *</Label>
              <Input
                id="prof-pw"
                type="password"
                required
                value={currentPassword}
                onChange={(e) => setCurrentPassword(e.target.value)}
                placeholder="Confirm your current password"
              />
            </div>
          )}

          <div className="pt-2">
            <Button type="submit" variant="brand" size="pill" disabled={saving}>
              {saving && <Loader2 className="size-4 animate-spin" />}
              {saving ? "Saving..." : "Save Profile Changes"}
            </Button>
          </div>
        </form>
      </div>
    </div>
  );
}
