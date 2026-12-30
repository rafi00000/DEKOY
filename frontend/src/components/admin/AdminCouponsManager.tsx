"use client";

import { useCallback, useEffect, useState } from "react";
import { Edit3, Plus, Tag, Trash2, X } from "lucide-react";
import { toast } from "sonner";
import { formatMoney } from "@/lib/money";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import {
  AlertDialog,
  AlertDialogAction,
  AlertDialogCancel,
  AlertDialogContent,
  AlertDialogDescription,
  AlertDialogFooter,
  AlertDialogHeader,
  AlertDialogTitle,
} from "@/components/ui/alert-dialog";

interface CouponRow {
  id: string;
  code: string;
  type: "fixed" | "percent";
  value: number;
  minOrderMinor: number;
  maxDiscountMinor?: number | null;
  usageLimit?: number | null;
  usedCount: number;
  applicableCategorySlugs: string[];
  startsAt?: string | null;
  endsAt?: string | null;
  isActive: boolean;
}

export function AdminCouponsManager() {
  const [coupons, setCoupons] = useState<CouponRow[]>([]);
  const [loading, setLoading] = useState(true);
  const [modalOpen, setModalOpen] = useState(false);
  const [editing, setEditing] = useState<CouponRow | null>(null);
  const [deleteTarget, setDeleteTarget] = useState<CouponRow | null>(null);
  const [saving, setSaving] = useState(false);

  // Form state
  const [code, setCode] = useState("");
  const [type, setType] = useState<"fixed" | "percent">("percent");
  const [valueInput, setValueInput] = useState("10");
  const [minOrderBdt, setMinOrderBdt] = useState("0");
  const [maxDiscountBdt, setMaxDiscountBdt] = useState("");
  const [usageLimit, setUsageLimit] = useState("");
  const [categorySlugs, setCategorySlugs] = useState("");
  const [startsAt, setStartsAt] = useState("");
  const [endsAt, setEndsAt] = useState("");
  const [isActive, setIsActive] = useState(true);

  const [reloadTick, setReloadTick] = useState(0);

  useEffect(() => {
    let cancelled = false;
    fetch("/api/admin/coupons", { cache: "no-store" })
      .then((res) => (res.ok ? res.json() : null))
      .then((json) => {
        if (!cancelled && json) setCoupons(json);
      })
      .finally(() => {
        if (!cancelled) setLoading(false);
      });
    return () => {
      cancelled = true;
    };
  }, [reloadTick]);

  const loadCoupons = useCallback(async () => {
    setLoading(true);
    setReloadTick((t) => t + 1);
  }, []);

  const openCreate = () => {
    setEditing(null);
    setCode("");
    setType("percent");
    setValueInput("10");
    setMinOrderBdt("0");
    setMaxDiscountBdt("");
    setUsageLimit("");
    setCategorySlugs("");
    setStartsAt("");
    setEndsAt("");
    setIsActive(true);
    setModalOpen(true);
  };

  const openEdit = (c: CouponRow) => {
    setEditing(c);
    setCode(c.code);
    setType(c.type);
    setValueInput(
      c.type === "fixed" ? String(Math.round(c.value / 100)) : String(c.value)
    );
    setMinOrderBdt(String(Math.round((c.minOrderMinor || 0) / 100)));
    setMaxDiscountBdt(
      c.maxDiscountMinor ? String(Math.round(c.maxDiscountMinor / 100)) : ""
    );
    setUsageLimit(c.usageLimit ? String(c.usageLimit) : "");
    setCategorySlugs((c.applicableCategorySlugs || []).join(", "));
    setStartsAt(c.startsAt ? new Date(c.startsAt).toISOString().slice(0, 16) : "");
    setEndsAt(c.endsAt ? new Date(c.endsAt).toISOString().slice(0, 16) : "");
    setIsActive(c.isActive);
    setModalOpen(true);
  };

  const handleSave = async (e: React.FormEvent) => {
    e.preventDefault();
    const numericVal = Math.max(1, Math.round(Number(valueInput) || 0));
    const value = type === "fixed" ? numericVal * 100 : numericVal;

    const payload = {
      code: code.trim().toUpperCase(),
      type,
      value,
      minOrderMinor: Math.max(0, Math.round((Number(minOrderBdt) || 0) * 100)),
      maxDiscountMinor: maxDiscountBdt.trim()
        ? Math.max(0, Math.round(Number(maxDiscountBdt) * 100))
        : null,
      usageLimit: usageLimit.trim()
        ? Math.max(1, Math.floor(Number(usageLimit)))
        : null,
      applicableCategorySlugs: categorySlugs
        .split(",")
        .map((s) => s.trim().toLowerCase())
        .filter(Boolean),
      startsAt: startsAt ? new Date(startsAt).toISOString() : null,
      endsAt: endsAt ? new Date(endsAt).toISOString() : null,
      isActive,
    };

    setSaving(true);
    try {
      const url = editing
        ? `/api/admin/coupons/${editing.id}`
        : "/api/admin/coupons";
      const res = await fetch(url, {
        method: editing ? "PATCH" : "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(payload),
      });
      const json = await res.json();
      if (!res.ok) {
        toast.error(json.message || "Failed to save coupon");
        return;
      }
      toast.success(editing ? "Coupon updated" : "Coupon created");
      setModalOpen(false);
      await loadCoupons();
    } finally {
      setSaving(false);
    }
  };

  const toggleActive = async (c: CouponRow) => {
    const res = await fetch(`/api/admin/coupons/${c.id}`, {
      method: "PATCH",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ isActive: !c.isActive }),
    });
    if (!res.ok) {
      toast.error("Failed to update status");
      return;
    }
    toast.success(`Coupon ${c.code} ${!c.isActive ? "activated" : "paused"}`);
    await loadCoupons();
  };

  const handleDelete = async () => {
    if (!deleteTarget) return;
    const res = await fetch(`/api/admin/coupons/${deleteTarget.id}`, {
      method: "DELETE",
    });
    setDeleteTarget(null);
    if (!res.ok) {
      toast.error("Failed to delete coupon");
      return;
    }
    toast.success("Coupon deleted");
    await loadCoupons();
  };

  return (
    <div className="space-y-6">
      <div className="flex flex-col gap-3 sm:flex-row sm:items-end sm:justify-between">
        <div>
          <p className="eyebrow eyebrow-tick mb-1.5">Promotions</p>
          <h1 className="section-heading text-3xl">Discounts & Coupons ({coupons.length})</h1>
          <p className="mt-1 text-sm text-ink-muted">
            Server-validated promotional codes applied cleanly to checkout and P&L discount deductions.
          </p>
        </div>
        <Button type="button" variant="brand" size="pill" onClick={openCreate}>
          <Plus className="size-4" />
          New Coupon
        </Button>
      </div>

      {coupons.length === 0 ? (
        <div className="rounded-2xl border border-dashed border-line-strong bg-surface p-10 text-center text-sm text-ink-muted">
          {loading ? "Loading coupons..." : "No coupons created yet. Add your first promotion above."}
        </div>
      ) : (
        <div className="grid gap-4 md:grid-cols-2">
          {coupons.map((c) => (
            <div
              key={c.id}
              className="flex flex-col justify-between rounded-2xl border border-line bg-surface p-5 space-y-3"
            >
              <div className="flex items-start justify-between gap-3">
                <div>
                  <div className="flex flex-wrap items-center gap-2">
                    <span className="inline-flex items-center gap-1.5 font-mono text-base font-bold text-forest">
                      <Tag className="size-4 text-bottle" />
                      {c.code}
                    </span>
                    <Badge variant={c.isActive ? "default" : "sand"}>
                      {c.isActive ? "Active" : "Inactive"}
                    </Badge>
                  </div>
                  <p className="mt-1 text-sm font-semibold text-charcoal">
                    {c.type === "percent"
                      ? `${c.value}% Off`
                      : `${formatMoney(c.value)} Flat Off`}
                    {c.maxDiscountMinor ? ` (Up to ${formatMoney(c.maxDiscountMinor)})` : ""}
                  </p>
                </div>

                <div className="flex items-center gap-1">
                  <Button
                    type="button"
                    variant="ghost"
                    size="icon-sm"
                    onClick={() => openEdit(c)}
                  >
                    <Edit3 className="size-4" />
                  </Button>
                  <Button
                    type="button"
                    variant="ghost"
                    size="icon-sm"
                    onClick={() => setDeleteTarget(c)}
                    className="text-destructive"
                  >
                    <Trash2 className="size-4" />
                  </Button>
                </div>
              </div>

              <div className="grid grid-cols-2 gap-2 rounded-xl bg-ivory p-3 text-xs">
                <div>
                  <span className="text-ink-muted">Min Order:</span>{" "}
                  <strong>{c.minOrderMinor ? formatMoney(c.minOrderMinor) : "None"}</strong>
                </div>
                <div>
                  <span className="text-ink-muted">Usage:</span>{" "}
                  <strong>
                    {c.usedCount}
                    {c.usageLimit ? ` / ${c.usageLimit}` : " / ∞"}
                  </strong>
                </div>
                {c.applicableCategorySlugs.length > 0 && (
                  <div className="col-span-2">
                    <span className="text-ink-muted">Categories:</span>{" "}
                    <strong>{c.applicableCategorySlugs.join(", ")}</strong>
                  </div>
                )}
                {(c.startsAt || c.endsAt) && (
                  <div className="col-span-2 text-[11px] text-ink-muted">
                    Window: {c.startsAt ? new Date(c.startsAt).toLocaleDateString("en-GB") : "Now"}{" "}
                    → {c.endsAt ? new Date(c.endsAt).toLocaleDateString("en-GB") : "No expiry"}
                  </div>
                )}
              </div>

              <div className="flex justify-end">
                <Button
                  type="button"
                  variant="brand-outline"
                  size="pill-sm"
                  onClick={() => toggleActive(c)}
                >
                  {c.isActive ? "Pause Coupon" : "Activate Coupon"}
                </Button>
              </div>
            </div>
          ))}
        </div>
      )}

      {/* Modal */}
      {modalOpen && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-charcoal/50 p-4">
          <form
            onSubmit={handleSave}
            className="w-full max-w-lg space-y-4 rounded-2xl border border-line bg-surface p-6 shadow-2xl"
          >
            <div className="flex items-center justify-between border-b border-line pb-3">
              <h2 className="text-lg font-semibold text-charcoal">
                {editing ? `Edit Coupon: ${editing.code}` : "Create Coupon"}
              </h2>
              <Button
                type="button"
                variant="ghost"
                size="icon-sm"
                onClick={() => setModalOpen(false)}
              >
                <X className="size-4" />
              </Button>
            </div>

            <div className="grid gap-4 sm:grid-cols-2">
              <div className="space-y-1.5">
                <Label htmlFor="cp-code">Coupon Code *</Label>
                <Input
                  id="cp-code"
                  required
                  value={code}
                  onChange={(e) => setCode(e.target.value.toUpperCase())}
                  placeholder="DEKOY10"
                />
              </div>
              <div className="space-y-1.5">
                <Label htmlFor="cp-type">Discount Type *</Label>
                <select
                  id="cp-type"
                  value={type}
                  onChange={(e) => setType(e.target.value as "fixed" | "percent")}
                  className="flex h-11 w-full rounded-[12px] border border-line-strong bg-surface px-3 text-sm"
                >
                  <option value="percent">Percentage (%)</option>
                  <option value="fixed">Fixed Amount (BDT ৳)</option>
                </select>
              </div>
              <div className="space-y-1.5">
                <Label htmlFor="cp-val">
                  {type === "percent" ? "Percentage (1–100) *" : "Amount (BDT ৳) *"}
                </Label>
                <Input
                  id="cp-val"
                  type="number"
                  min={1}
                  max={type === "percent" ? 100 : undefined}
                  required
                  value={valueInput}
                  onChange={(e) => setValueInput(e.target.value)}
                />
              </div>
              <div className="space-y-1.5">
                <Label htmlFor="cp-min">Minimum Order (BDT ৳)</Label>
                <Input
                  id="cp-min"
                  type="number"
                  min={0}
                  value={minOrderBdt}
                  onChange={(e) => setMinOrderBdt(e.target.value)}
                />
              </div>
              <div className="space-y-1.5">
                <Label htmlFor="cp-max">Max Discount Cap (BDT ৳)</Label>
                <Input
                  id="cp-max"
                  type="number"
                  min={0}
                  value={maxDiscountBdt}
                  onChange={(e) => setMaxDiscountBdt(e.target.value)}
                  placeholder="Optional"
                />
              </div>
              <div className="space-y-1.5">
                <Label htmlFor="cp-limit">Usage Limit</Label>
                <Input
                  id="cp-limit"
                  type="number"
                  min={1}
                  value={usageLimit}
                  onChange={(e) => setUsageLimit(e.target.value)}
                  placeholder="Unlimited"
                />
              </div>
              <div className="space-y-1.5">
                <Label htmlFor="cp-start">Starts At (Optional)</Label>
                <Input
                  id="cp-start"
                  type="datetime-local"
                  value={startsAt}
                  onChange={(e) => setStartsAt(e.target.value)}
                />
              </div>
              <div className="space-y-1.5">
                <Label htmlFor="cp-end">Ends At (Optional)</Label>
                <Input
                  id="cp-end"
                  type="datetime-local"
                  value={endsAt}
                  onChange={(e) => setEndsAt(e.target.value)}
                />
              </div>
            </div>

            <div className="space-y-1.5">
              <Label htmlFor="cp-cats">Category Restrictions (comma-separated slugs, optional)</Label>
              <Input
                id="cp-cats"
                value={categorySlugs}
                onChange={(e) => setCategorySlugs(e.target.value)}
                placeholder="e.g. hoodies, shirts"
              />
            </div>

            <label className="flex items-center gap-2 text-xs font-semibold text-charcoal">
              <input
                type="checkbox"
                checked={isActive}
                onChange={(e) => setIsActive(e.target.checked)}
              />
              Active immediately
            </label>

            <div className="flex justify-end gap-2 border-t border-line pt-4">
              <Button
                type="button"
                variant="brand-outline"
                size="pill-sm"
                onClick={() => setModalOpen(false)}
              >
                Cancel
              </Button>
              <Button type="submit" disabled={saving} variant="brand" size="pill-sm">
                {saving ? "Saving..." : "Save Coupon"}
              </Button>
            </div>
          </form>
        </div>
      )}

      <AlertDialog
        open={Boolean(deleteTarget)}
        onOpenChange={(open) => !open && setDeleteTarget(null)}
      >
        <AlertDialogContent>
          <AlertDialogHeader>
            <AlertDialogTitle>Delete coupon {deleteTarget?.code}?</AlertDialogTitle>
            <AlertDialogDescription>
              Historical orders that already used this code retain their discount snapshot.
            </AlertDialogDescription>
          </AlertDialogHeader>
          <AlertDialogFooter>
            <AlertDialogCancel>Cancel</AlertDialogCancel>
            <AlertDialogAction onClick={handleDelete}>Delete</AlertDialogAction>
          </AlertDialogFooter>
        </AlertDialogContent>
      </AlertDialog>
    </div>
  );
}
