"use client";

import { useState } from "react";
import { Monitor, Smartphone, Save, Send } from "lucide-react";
import { toast } from "sonner";
import { HeroCarousel } from "@/components/hero/HeroCarousel";
import { ImageUploaderField } from "@/components/admin/ImageUploaderField";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Switch } from "@/components/ui/switch";
import { Textarea } from "@/components/ui/textarea";
import type { HeroSettingsDTO, HeroSlideDTO } from "@/types/storefront";

function toDatetimeLocal(iso?: string | null): string {
  if (!iso) return "";
  const d = new Date(iso);
  if (Number.isNaN(d.getTime())) return "";
  const pad = (n: number) => String(n).padStart(2, "0");
  return `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}T${pad(d.getHours())}:${pad(d.getMinutes())}`;
}

export function HeroSlideEditor({
  slide,
  settings,
  onSaved,
  onCancel,
}: {
  slide: HeroSlideDTO | null;
  settings: HeroSettingsDTO;
  onSaved: () => void;
  onCancel: () => void;
}) {
  const isNew = !slide?.id;
  const [previewMode, setPreviewMode] = useState<"desktop" | "mobile">("desktop");
  const [saving, setSaving] = useState(false);
  const [desktopUploading, setDesktopUploading] = useState(false);
  const [mobileUploading, setMobileUploading] = useState(false);
  const mediaBusy = desktopUploading || mobileUploading;

  const [form, setForm] = useState<Omit<HeroSlideDTO, "id" | "sortOrder">>({
    internalName: slide?.internalName ?? "",
    desktopImage: slide?.desktopImage ?? "",
    mobileImage: slide?.mobileImage ?? "",
    imageAlt: slide?.imageAlt ?? "",
    eyebrow: slide?.eyebrow ?? "DEKOY",
    heading: slide?.heading ?? "Tailored for\nQuiet Presence.",
    subtitle: slide?.subtitle ?? "",
    primaryCtaLabel: slide?.primaryCtaLabel ?? "Shop Now",
    primaryCtaUrl: slide?.primaryCtaUrl ?? "/shop",
    secondaryCtaLabel: slide?.secondaryCtaLabel ?? "",
    secondaryCtaUrl: slide?.secondaryCtaUrl ?? "",
    textAlignment: slide?.textAlignment ?? "left",
    textColor: slide?.textColor ?? "#F8F7F2",
    overlayColor: slide?.overlayColor ?? "#003D2E",
    overlayOpacity: slide?.overlayOpacity ?? 45,
    desktopFocalPoint: slide?.desktopFocalPoint ?? { x: 50, y: 50 },
    mobileFocalPoint: slide?.mobileFocalPoint ?? { x: 50, y: 35 },
    isActive: slide?.isActive ?? true,
    publicationStatus: slide?.publicationStatus ?? "draft",
    startsAt: toDatetimeLocal(slide?.startsAt),
    endsAt: toDatetimeLocal(slide?.endsAt),
  });

  const submitSlide = async (targetStatus: "draft" | "published") => {
    setSaving(true);
    try {
      const payload = {
        ...form,
        mobileImage: form.mobileImage?.trim() ? form.mobileImage.trim() : null,
        publicationStatus: targetStatus,
        startsAt: form.startsAt ? new Date(form.startsAt).toISOString() : null,
        endsAt: form.endsAt ? new Date(form.endsAt).toISOString() : null,
      };

      const url = isNew
        ? "/api/admin/hero/slides"
        : `/api/admin/hero/slides/${slide!.id}`;
      const method = isNew ? "POST" : "PATCH";

      const res = await fetch(url, {
        method,
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(payload),
      });
      const data = await res.json();
      if (!res.ok) {
        const firstErr = data.errors
          ? Object.values(data.errors).flat()[0]
          : data.message;
        toast.error(String(firstErr || "Failed to save slide"));
        return;
      }

      toast.success(
        targetStatus === "published"
          ? "Slide published to storefront"
          : "Slide saved as draft"
      );
      onSaved();
    } catch {
      toast.error("Network error while saving slide");
    } finally {
      setSaving(false);
    }
  };

  const previewSlide: HeroSlideDTO = {
    id: slide?.id || "preview",
    sortOrder: 0,
    ...form,
    desktopImage: form.desktopImage || "/brand/dekoy-mark.png",
  };

  return (
    <div className="grid gap-8 lg:grid-cols-12">
      {/* Left: Structured CMS Form */}
      <div className="space-y-6 rounded-2xl border border-line bg-surface p-5 sm:p-6 lg:col-span-6">
        <div className="flex items-center justify-between border-b border-line pb-4">
          <h2 className="section-heading text-xl">
            {isNew ? "New Hero Slide" : `Edit: ${slide?.internalName}`}
          </h2>
          <Button type="button" variant="ghost" size="pill-sm" onClick={onCancel}>
            Back to list
          </Button>
        </div>

        <div className="grid gap-4 sm:grid-cols-2">
          <div className="space-y-1.5">
            <Label htmlFor="internalName">Internal Name *</Label>
            <Input
              id="internalName"
              value={form.internalName}
              onChange={(e) => setForm({ ...form, internalName: e.target.value })}
              placeholder="e.g. Menswear Core Launch"
            />
          </div>
          <div className="flex items-center justify-between rounded-xl border border-line bg-ivory px-4 py-2.5">
            <div>
              <p className="text-xs font-semibold text-charcoal">Slide Active</p>
              <p className="text-2xs text-ink-muted">Allow display when published</p>
            </div>
            <Switch
              checked={form.isActive}
              onCheckedChange={(checked) => setForm({ ...form, isActive: checked })}
            />
          </div>
        </div>

        <div className="grid gap-4 sm:grid-cols-2">
          <ImageUploaderField
            label="Desktop Image *"
            hint="Auto-optimized to WebP (max 1920×1080px)"
            value={form.desktopImage}
            onChange={(desktopImage) => setForm({ ...form, desktopImage })}
            onBusyChange={setDesktopUploading}
            preset="hero_desktop"
            aspect="landscape"
          />
          <ImageUploaderField
            label="Mobile Image (Optional)"
            hint="Auto-optimized to WebP (max 1080×1440px)"
            value={form.mobileImage ?? ""}
            onChange={(mobileImage) => setForm({ ...form, mobileImage })}
            onBusyChange={setMobileUploading}
            preset="hero_mobile"
            aspect="portrait"
          />
        </div>

        <div className="grid gap-4 sm:grid-cols-2">
          <div className="space-y-1.5">
            <Label>Desktop Focal Point ({form.desktopFocalPoint.x}%, {form.desktopFocalPoint.y}%)</Label>
            <div className="flex gap-2">
              <Input
                type="range"
                min={0}
                max={100}
                value={form.desktopFocalPoint.x}
                onChange={(e) =>
                  setForm({
                    ...form,
                    desktopFocalPoint: { ...form.desktopFocalPoint, x: Number(e.target.value) },
                  })
                }
              />
              <Input
                type="range"
                min={0}
                max={100}
                value={form.desktopFocalPoint.y}
                onChange={(e) =>
                  setForm({
                    ...form,
                    desktopFocalPoint: { ...form.desktopFocalPoint, y: Number(e.target.value) },
                  })
                }
              />
            </div>
          </div>
          <div className="space-y-1.5">
            <Label>Mobile Focal Point ({form.mobileFocalPoint.x}%, {form.mobileFocalPoint.y}%)</Label>
            <div className="flex gap-2">
              <Input
                type="range"
                min={0}
                max={100}
                value={form.mobileFocalPoint.x}
                onChange={(e) =>
                  setForm({
                    ...form,
                    mobileFocalPoint: { ...form.mobileFocalPoint, x: Number(e.target.value) },
                  })
                }
              />
              <Input
                type="range"
                min={0}
                max={100}
                value={form.mobileFocalPoint.y}
                onChange={(e) =>
                  setForm({
                    ...form,
                    mobileFocalPoint: { ...form.mobileFocalPoint, y: Number(e.target.value) },
                  })
                }
              />
            </div>
          </div>
        </div>

        <div className="space-y-1.5">
          <Label htmlFor="imageAlt">Image Alt Text *</Label>
          <Input
            id="imageAlt"
            value={form.imageAlt}
            onChange={(e) => setForm({ ...form, imageAlt: e.target.value })}
            placeholder="Describe the campaign photograph for screen readers"
          />
        </div>

        <div className="grid gap-4 sm:grid-cols-2">
          <div className="space-y-1.5">
            <Label htmlFor="eyebrow">Eyebrow</Label>
            <Input
              id="eyebrow"
              value={form.eyebrow ?? ""}
              onChange={(e) => setForm({ ...form, eyebrow: e.target.value })}
              placeholder="DEKOY MENSWEAR"
            />
          </div>
          <div className="space-y-1.5">
            <Label htmlFor="textAlignment">Text Alignment</Label>
            <select
              id="textAlignment"
              value={form.textAlignment}
              onChange={(e) =>
                setForm({
                  ...form,
                  textAlignment: e.target.value as "left" | "center" | "right",
                })
              }
              className="flex h-11 w-full rounded-[12px] border border-line-strong bg-surface px-3 text-sm"
            >
              <option value="left">Left</option>
              <option value="center">Center</option>
              <option value="right">Right</option>
            </select>
          </div>
        </div>

        <div className="space-y-1.5">
          <Label htmlFor="heading">Heading * (line breaks preserved)</Label>
          <Textarea
            id="heading"
            rows={2}
            value={form.heading}
            onChange={(e) => setForm({ ...form, heading: e.target.value })}
          />
        </div>

        <div className="space-y-1.5">
          <Label htmlFor="subtitle">Subtitle</Label>
          <Textarea
            id="subtitle"
            rows={2}
            value={form.subtitle ?? ""}
            onChange={(e) => setForm({ ...form, subtitle: e.target.value })}
          />
        </div>

        <div className="grid gap-4 sm:grid-cols-2">
          <div className="space-y-1.5">
            <Label htmlFor="primaryCtaLabel">Primary CTA Label *</Label>
            <Input
              id="primaryCtaLabel"
              value={form.primaryCtaLabel}
              onChange={(e) => setForm({ ...form, primaryCtaLabel: e.target.value })}
            />
          </div>
          <div className="space-y-1.5">
            <Label htmlFor="primaryCtaUrl">Primary CTA URL *</Label>
            <Input
              id="primaryCtaUrl"
              value={form.primaryCtaUrl}
              onChange={(e) => setForm({ ...form, primaryCtaUrl: e.target.value })}
              placeholder="/shop or https://..."
            />
          </div>
          <div className="space-y-1.5">
            <Label htmlFor="secondaryCtaLabel">Secondary CTA Label</Label>
            <Input
              id="secondaryCtaLabel"
              value={form.secondaryCtaLabel ?? ""}
              onChange={(e) => setForm({ ...form, secondaryCtaLabel: e.target.value })}
            />
          </div>
          <div className="space-y-1.5">
            <Label htmlFor="secondaryCtaUrl">Secondary CTA URL</Label>
            <Input
              id="secondaryCtaUrl"
              value={form.secondaryCtaUrl ?? ""}
              onChange={(e) => setForm({ ...form, secondaryCtaUrl: e.target.value })}
              placeholder="/collections"
            />
          </div>
        </div>

        <div className="grid gap-4 sm:grid-cols-3">
          <div className="space-y-1.5">
            <Label htmlFor="textColor">Text Color</Label>
            <Input
              id="textColor"
              value={form.textColor}
              onChange={(e) => setForm({ ...form, textColor: e.target.value })}
            />
          </div>
          <div className="space-y-1.5">
            <Label htmlFor="overlayColor">Overlay Color</Label>
            <Input
              id="overlayColor"
              value={form.overlayColor}
              onChange={(e) => setForm({ ...form, overlayColor: e.target.value })}
            />
          </div>
          <div className="space-y-1.5">
            <Label htmlFor="overlayOpacity">Overlay ({form.overlayOpacity}%)</Label>
            <Input
              id="overlayOpacity"
              type="range"
              min={0}
              max={85}
              value={form.overlayOpacity}
              onChange={(e) => setForm({ ...form, overlayOpacity: Number(e.target.value) })}
            />
          </div>
        </div>

        <div className="grid gap-4 sm:grid-cols-2">
          <div className="space-y-1.5">
            <Label htmlFor="startsAt">Schedule Start (Optional)</Label>
            <Input
              id="startsAt"
              type="datetime-local"
              value={form.startsAt ?? ""}
              onChange={(e) => setForm({ ...form, startsAt: e.target.value })}
            />
          </div>
          <div className="space-y-1.5">
            <Label htmlFor="endsAt">Schedule End (Optional)</Label>
            <Input
              id="endsAt"
              type="datetime-local"
              value={form.endsAt ?? ""}
              onChange={(e) => setForm({ ...form, endsAt: e.target.value })}
            />
          </div>
        </div>

        <div className="flex flex-wrap items-center gap-3 border-t border-line pt-4">
          <Button
            type="button"
            disabled={saving}
            variant="brand-outline"
            size="pill"
            onClick={() => submitSlide("draft")}
          >
            <Save className="size-4" />
            Save Draft
          </Button>
          <Button
            type="button"
            disabled={saving || mediaBusy}
            variant="brand"
            size="pill"
            onClick={() => submitSlide("published")}
          >
            <Send className="size-4" />
            {mediaBusy ? "Uploading Media..." : "Publish Slide"}
          </Button>
        </div>
      </div>

      {/* Right: Live Mobile & Desktop Preview */}
      <div className="space-y-4 lg:col-span-6">
        <div className="flex items-center justify-between rounded-2xl border border-line bg-surface px-4 py-3">
          <span className="text-xs font-semibold text-charcoal">Live Preview</span>
          <div className="flex items-center gap-1 rounded-full bg-subtle p-1">
            <button
              type="button"
              onClick={() => setPreviewMode("desktop")}
              className={`inline-flex items-center gap-1.5 rounded-full px-3 py-1 text-xs font-semibold transition-colors ${
                previewMode === "desktop"
                  ? "bg-bottle text-white"
                  : "text-ink-muted hover:text-charcoal"
              }`}
            >
              <Monitor className="size-3.5" />
              Desktop
            </button>
            <button
              type="button"
              onClick={() => setPreviewMode("mobile")}
              className={`inline-flex items-center gap-1.5 rounded-full px-3 py-1 text-xs font-semibold transition-colors ${
                previewMode === "mobile"
                  ? "bg-bottle text-white"
                  : "text-ink-muted hover:text-charcoal"
              }`}
            >
              <Smartphone className="size-3.5" />
              Mobile
            </button>
          </div>
        </div>

        <div
          className={`mx-auto overflow-hidden rounded-2xl border border-line shadow-[var(--shadow-elevated)] ${
            previewMode === "mobile" ? "max-w-[390px]" : "w-full"
          }`}
        >
          <HeroCarousel
            slides={[previewSlide]}
            settings={{ ...settings, isEnabled: true, autoplayEnabled: false }}
            previewViewport={previewMode}
          />
        </div>
      </div>
    </div>
  );
}
