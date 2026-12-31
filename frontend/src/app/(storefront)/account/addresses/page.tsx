"use client";

import { useState } from "react";
import { Check, Edit2, Loader2, MapPin, Plus, Star, Trash2, X } from "lucide-react";
import { toast } from "sonner";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Textarea } from "@/components/ui/textarea";
import { useCustomerStore } from "@/stores/useCustomerStore";
import type { CustomerAddressDTO } from "@/types/customer";

const EMPTY_ADDR = {
  label: "Home",
  recipientName: "",
  phone: "",
  altPhone: "",
  district: "Dhaka",
  area: "",
  house: "",
  road: "",
  addressLine1: "",
  postalCode: "",
  deliveryNote: "",
  isDefault: false,
};

export default function AccountAddressesPage() {
  const customer = useCustomerStore((s) => s.customer);
  const setCustomer = useCustomerStore((s) => s.setCustomer);
  const addresses = customer?.addresses ?? [];

  const [editingId, setEditingId] = useState<string | "new" | null>(null);
  const [form, setForm] = useState(EMPTY_ADDR);
  const [saving, setSaving] = useState(false);

  const openNew = () => {
    setForm({
      ...EMPTY_ADDR,
      recipientName: customer?.fullName ?? "",
      phone: customer?.phone ?? "",
      isDefault: addresses.length === 0,
    });
    setEditingId("new");
  };

  const openEdit = (addr: CustomerAddressDTO) => {
    setForm({
      label: addr.label,
      recipientName: addr.recipientName,
      phone: addr.phone,
      altPhone: addr.altPhone ?? "",
      district: addr.district,
      area: addr.area,
      house: addr.house ?? "",
      road: addr.road ?? "",
      addressLine1: addr.addressLine1,
      postalCode: addr.postalCode ?? "",
      deliveryNote: addr.deliveryNote ?? "",
      isDefault: addr.isDefault,
    });
    setEditingId(addr.id);
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (saving || !editingId) return;
    setSaving(true);
    try {
      const isNew = editingId === "new";
      const url = isNew
        ? "/api/customer/addresses"
        : `/api/customer/addresses/${encodeURIComponent(editingId)}`;
      const res = await fetch(url, {
        method: isNew ? "POST" : "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(form),
      });
      const data = await res.json();
      if (!res.ok) {
        toast.error(data.message || "Could not save address.");
        return;
      }
      setCustomer(data.customer);
      setEditingId(null);
      toast.success(isNew ? "Delivery address saved." : "Delivery address updated.");
    } catch {
      toast.error("Network error while saving address.");
    } finally {
      setSaving(false);
    }
  };

  const handleSetDefault = async (id: string) => {
    try {
      const res = await fetch(
        `/api/customer/addresses/${encodeURIComponent(id)}/default`,
        { method: "POST" }
      );
      const data = await res.json();
      if (!res.ok) {
        toast.error(data.message || "Could not update default address.");
        return;
      }
      setCustomer(data.customer);
      toast.success("Default delivery address updated.");
    } catch {
      toast.error("Network error.");
    }
  };

  const handleDelete = async (id: string) => {
    if (!window.confirm("Remove this saved delivery address?")) return;
    try {
      const res = await fetch(`/api/customer/addresses/${encodeURIComponent(id)}`, {
        method: "DELETE",
      });
      const data = await res.json();
      if (!res.ok) {
        toast.error(data.message || "Could not remove address.");
        return;
      }
      setCustomer(data.customer);
      toast.success("Saved address removed.");
    } catch {
      toast.error("Network error.");
    }
  };

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-center justify-between gap-3 rounded-2xl border border-line bg-surface p-6">
        <div>
          <p className="eyebrow eyebrow-tick mb-1">Delivery</p>
          <h1 className="section-heading text-2xl">Saved Addresses ({addresses.length})</h1>
          <p className="mt-1 text-xs text-ink-muted">
            Select a saved address during checkout. Updating saved addresses never alters past orders.
          </p>
        </div>
        <Button type="button" variant="brand" size="pill-sm" onClick={openNew}>
          <Plus className="size-4" />
          Add Address
        </Button>
      </div>

      {editingId && (
        <form
          onSubmit={handleSubmit}
          className="space-y-4 rounded-2xl border border-bottle/30 bg-surface p-6"
        >
          <div className="flex items-center justify-between border-b border-line pb-3">
            <h2 className="text-base font-bold text-charcoal">
              {editingId === "new" ? "Add Delivery Address" : "Edit Delivery Address"}
            </h2>
            <Button
              type="button"
              variant="ghost"
              size="icon-sm"
              onClick={() => setEditingId(null)}
            >
              <X className="size-4" />
            </Button>
          </div>

          <div className="grid gap-4 sm:grid-cols-3">
            <div className="space-y-1.5">
              <Label htmlFor="addr-label">Address Label *</Label>
              <Input
                id="addr-label"
                required
                value={form.label}
                onChange={(e) => setForm({ ...form, label: e.target.value })}
                placeholder="Home, Office, etc."
              />
            </div>
            <div className="space-y-1.5">
              <Label htmlFor="addr-rec">Recipient Full Name *</Label>
              <Input
                id="addr-rec"
                required
                value={form.recipientName}
                onChange={(e) => setForm({ ...form, recipientName: e.target.value })}
              />
            </div>
            <div className="space-y-1.5">
              <Label htmlFor="addr-phone">Recipient Mobile *</Label>
              <Input
                id="addr-phone"
                required
                value={form.phone}
                onChange={(e) => setForm({ ...form, phone: e.target.value })}
                placeholder="017XX-XXXXXX"
              />
            </div>
          </div>

          <div className="grid gap-4 sm:grid-cols-3">
            <div className="space-y-1.5">
              <Label htmlFor="addr-alt">Alternative Mobile (Optional)</Label>
              <Input
                id="addr-alt"
                value={form.altPhone}
                onChange={(e) => setForm({ ...form, altPhone: e.target.value })}
              />
            </div>
            <div className="space-y-1.5">
              <Label htmlFor="addr-dist">District *</Label>
              <Input
                id="addr-dist"
                required
                value={form.district}
                onChange={(e) => setForm({ ...form, district: e.target.value })}
                placeholder="Dhaka, Chattogram, Sylhet..."
              />
            </div>
            <div className="space-y-1.5">
              <Label htmlFor="addr-area">Area / Thana *</Label>
              <Input
                id="addr-area"
                required
                value={form.area}
                onChange={(e) => setForm({ ...form, area: e.target.value })}
                placeholder="Dhanmondi, Banani, Uttara..."
              />
            </div>
          </div>

          <div className="grid gap-4 sm:grid-cols-3">
            <div className="space-y-1.5">
              <Label htmlFor="addr-house">House / Building (Optional)</Label>
              <Input
                id="addr-house"
                value={form.house}
                onChange={(e) => setForm({ ...form, house: e.target.value })}
              />
            </div>
            <div className="space-y-1.5">
              <Label htmlFor="addr-road">Road / Street (Optional)</Label>
              <Input
                id="addr-road"
                value={form.road}
                onChange={(e) => setForm({ ...form, road: e.target.value })}
              />
            </div>
            <div className="space-y-1.5">
              <Label htmlFor="addr-post">Postal Code (Optional)</Label>
              <Input
                id="addr-post"
                value={form.postalCode}
                onChange={(e) => setForm({ ...form, postalCode: e.target.value })}
              />
            </div>
          </div>

          <div className="space-y-1.5">
            <Label htmlFor="addr-line">Complete Delivery Address *</Label>
            <Input
              id="addr-line"
              required
              value={form.addressLine1}
              onChange={(e) => setForm({ ...form, addressLine1: e.target.value })}
              placeholder="House, Road, Block, Apartment / Floor"
            />
          </div>

          <div className="space-y-1.5">
            <Label htmlFor="addr-note">Delivery Instructions (Optional)</Label>
            <Textarea
              id="addr-note"
              rows={2}
              value={form.deliveryNote}
              onChange={(e) => setForm({ ...form, deliveryNote: e.target.value })}
              placeholder="Landmark or preferred delivery time"
            />
          </div>

          <label className="flex cursor-pointer items-center gap-2 text-xs font-semibold text-charcoal">
            <input
              type="checkbox"
              checked={form.isDefault}
              onChange={(e) => setForm({ ...form, isDefault: e.target.checked })}
              className="size-4 accent-bottle"
            />
            Set as default delivery address
          </label>

          <div className="flex justify-end gap-2 border-t border-line pt-4">
            <Button
              type="button"
              variant="ghost"
              size="pill-sm"
              onClick={() => setEditingId(null)}
            >
              Cancel
            </Button>
            <Button type="submit" variant="brand" size="pill-sm" disabled={saving}>
              {saving && <Loader2 className="size-3.5 animate-spin" />}
              <Check className="size-3.5" />
              Save Address
            </Button>
          </div>
        </form>
      )}

      {addresses.length === 0 && !editingId ? (
        <div className="rounded-2xl border border-dashed border-line-strong bg-surface p-10 text-center">
          <MapPin className="mx-auto size-7 text-bottle" />
          <p className="mt-3 text-sm font-semibold text-charcoal">No saved addresses yet</p>
          <p className="mt-1 text-xs text-ink-muted">
            Save your Home or Office address for effortless one-click checkout.
          </p>
          <Button type="button" variant="brand" size="pill-sm" className="mt-4" onClick={openNew}>
            Add Your First Address
          </Button>
        </div>
      ) : (
        <div className="grid gap-4 sm:grid-cols-2">
          {addresses.map((addr) => (
            <div
              key={addr.id}
              className={`flex flex-col justify-between rounded-2xl border bg-surface p-5 ${
                addr.isDefault ? "border-bottle ring-1 ring-bottle/20" : "border-line"
              }`}
            >
              <div className="space-y-1.5 text-xs">
                <div className="flex items-center justify-between gap-2">
                  <span className="text-sm font-bold text-charcoal">{addr.label}</span>
                  {addr.isDefault && <Badge variant="default">Default</Badge>}
                </div>
                <p className="font-semibold text-charcoal">{addr.recipientName}</p>
                <p className="text-ink-muted">
                  {addr.phone}
                  {addr.altPhone ? ` · ${addr.altPhone}` : ""}
                </p>
                <p className="leading-relaxed text-ink-muted">
                  {addr.addressLine1}
                  {addr.area ? `, ${addr.area}` : ""}
                  {addr.district ? `, ${addr.district}` : ""}
                  {addr.postalCode ? ` ${addr.postalCode}` : ""}
                </p>
                {addr.deliveryNote && (
                  <p className="italic text-ink-muted">Note: {addr.deliveryNote}</p>
                )}
              </div>

              <div className="mt-4 flex flex-wrap items-center gap-2 border-t border-line pt-3">
                {!addr.isDefault && (
                  <Button
                    type="button"
                    variant="brand-outline"
                    size="pill-sm"
                    onClick={() => handleSetDefault(addr.id)}
                  >
                    <Star className="size-3.5" />
                    Set Default
                  </Button>
                )}
                <Button
                  type="button"
                  variant="ghost"
                  size="pill-sm"
                  onClick={() => openEdit(addr)}
                >
                  <Edit2 className="size-3.5" />
                  Edit
                </Button>
                <Button
                  type="button"
                  variant="ghost"
                  size="pill-sm"
                  className="text-destructive hover:text-destructive"
                  onClick={() => handleDelete(addr.id)}
                >
                  <Trash2 className="size-3.5" />
                  Delete
                </Button>
              </div>
            </div>
          ))}
        </div>
      )}
    </div>
  );
}
