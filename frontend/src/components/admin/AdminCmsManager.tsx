"use client";

import { StorefrontContentFields } from "./StorefrontContentFields";
import { AdminReviewQueue } from "./AdminReviewQueue";
import { useState } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import {
  ArrowDown,
  ArrowUp,
  ArrowUpRight,
  Globe,
  Layers,
  Save,
} from "lucide-react";
import { toast } from "sonner";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Switch } from "@/components/ui/switch";
import type {
  CollectionDTO,
  HomepageSectionConfigDTO,
  SiteSettingsDTO,
} from "@/types/storefront";

const DEFAULT_SECTIONS: HomepageSectionConfigDTO[] = [
  { key: "hero", label: "Dynamic Hero Banner", visible: true, sortOrder: 0 },
  { key: "categories", label: "Shop by Category Rail", visible: true, sortOrder: 1 },
  { key: "new_arrivals", label: "New Arrivals Rail", visible: true, sortOrder: 2 },
  { key: "editorial", label: "Featured Editorial Banner", visible: true, sortOrder: 3 },
  { key: "best_sellers", label: "Best Sellers Rail", visible: true, sortOrder: 4 },
  { key: "seasonal_archive", label: "Seasonal Archive / Markdowns", visible: true, sortOrder: 5 },
  { key: "brand_story", label: "Brand Story & Craftsmanship", visible: true, sortOrder: 6 },
  { key: "trust_strip", label: "Trust & Delivery Highlights", visible: true, sortOrder: 7 },
];

export function AdminCmsManager({
  initialSettings,
  collections = [],
}: {
  initialSettings: SiteSettingsDTO;
  collections?: CollectionDTO[];
}) {
  const router = useRouter();
  const [announcementEnabled, setAnnouncementEnabled] = useState(
    Boolean(initialSettings.announcementEnabled)
  );
  const [announcementText, setAnnouncementText] = useState(
    initialSettings.announcementText ?? ""
  );
  const [announcementUrl, setAnnouncementUrl] = useState(
    initialSettings.announcementUrl ?? ""
  );
  const [facebookUrl, setFacebookUrl] = useState(initialSettings.facebookUrl ?? "");
  const [instagramUrl, setInstagramUrl] = useState(initialSettings.instagramUrl ?? "");
  const [supportPhone, setSupportPhone] = useState(initialSettings.supportPhone ?? "");
  const [supportEmail, setSupportEmail] = useState(initialSettings.supportEmail ?? "");
  const [sections, setSections] = useState<HomepageSectionConfigDTO[]>(() => {
    const incoming = initialSettings.homepageSections;
    if (incoming) {
      return [...incoming].sort((a, b) => a.sortOrder - b.sortOrder);
    }
    return DEFAULT_SECTIONS;
  });
  const [content, setContent] = useState(initialSettings.storefrontContent ?? {});
  const [imageBusy, setImageBusy] = useState(false);
  const [saving, setSaving] = useState(false);

  const moveSection = (idx: number, dir: -1 | 1) => {
    const target = idx + dir;
    if (target < 0 || target >= sections.length) return;
    const next = [...sections];
    const [item] = next.splice(idx, 1);
    next.splice(target, 0, item);
    setSections(next.map((s, i) => ({ ...s, sortOrder: i })));
  };

  const toggleSection = (idx: number, visible: boolean) => {
    setSections((prev) =>
      prev.map((s, i) => (i === idx ? { ...s, visible } : s))
    );
  };

  const renameSection = (idx: number, label: string) => {
    setSections((prev) =>
      prev.map((s, i) => (i === idx ? { ...s, label } : s))
    );
  };

  const handleSave = async (e: React.FormEvent) => {
    e.preventDefault();
    setSaving(true);
    try {
      const res = await fetch("/api/admin/settings", {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          storefrontContent: content,
          announcementEnabled,
          announcementText: announcementText.trim(),
          announcementUrl: announcementUrl.trim(),
          facebookUrl: facebookUrl.trim(),
          instagramUrl: instagramUrl.trim(),
          supportPhone: supportPhone.trim(),
          supportEmail: supportEmail.trim(),
          homepageSections: sections.map((s, i) => ({ ...s, sortOrder: i })),
        }),
      });
      if (!res.ok) {
        toast.error((await res.json().catch(() => null))?.message || "Failed to save CMS changes");
        return;
      }
      toast.success("Website CMS updated — storefront revalidated");
      router.refresh();
    } finally {
      setSaving(false);
    }
  };

  return (
    <div className="space-y-8">
      <div>
        <p className="eyebrow eyebrow-tick mb-1.5">Storefront Content</p>
        <h1 className="section-heading text-3xl">Website CMS</h1>
        <p className="mt-1 text-sm text-ink-muted">
          Control hero banners, announcements, homepage section layout, and social links without
          redeploying.
        </p>
      </div>

      {/* Quick CMS Shortcuts */}
      <div className="grid gap-4 sm:grid-cols-2">
        <Link
          href="/admin/hero"
          className="group flex items-start justify-between rounded-2xl border border-line bg-surface p-5 transition-colors hover:border-bottle"
        >
          <div className="space-y-1.5">
            <span className="inline-flex size-10 items-center justify-center rounded-xl bg-sage/60 text-forest">
              <Layers className="size-5" />
            </span>
            <h2 className="text-base font-semibold text-charcoal">Dynamic Hero Slides</h2>
            <p className="text-xs text-ink-muted">
              Desktop & mobile images, CTA copy, focal points, ordering, draft/publish & scheduling.
            </p>
          </div>
          <ArrowUpRight className="size-4 text-ink-muted group-hover:text-bottle" />
        </Link>

        <Link
          href="/admin/collections"
          className="group flex items-start justify-between rounded-2xl border border-line bg-surface p-5 transition-colors hover:border-bottle"
        >
          <div className="space-y-1.5">
            <span className="inline-flex size-10 items-center justify-center rounded-xl bg-sage/60 text-forest">
              <Globe className="size-5" />
            </span>
            <h2 className="text-base font-semibold text-charcoal">
              Featured Categories & Collections
            </h2>
            <p className="text-xs text-ink-muted">
              Configure featured homepage rails, collection banners, display order, and SEO tags.
            </p>
          </div>
          <ArrowUpRight className="size-4 text-ink-muted group-hover:text-bottle" />
        </Link>
      </div>

      <form onSubmit={handleSave} className="space-y-6">
        <StorefrontContentFields
          value={content}
          onChange={setContent}
          collections={collections}
          onImageBusyChange={setImageBusy}
        />
        {/* Announcement Bar */}
        <section className="space-y-4 rounded-2xl border border-line bg-surface p-6">
          <div className="flex items-center justify-between">
            <div>
              <h2 className="text-base font-semibold text-charcoal">Announcement Bar</h2>
              <p className="text-xs text-ink-muted">
                Top Deep Forest promotional banner displayed above the main header.
              </p>
            </div>
            <Switch
              checked={announcementEnabled}
              onCheckedChange={setAnnouncementEnabled}
            />
          </div>
          <div className="grid gap-4 sm:grid-cols-2">
            <div className="space-y-1.5">
              <Label htmlFor="cms-ann-text">Announcement Text</Label>
              <Input
                id="cms-ann-text"
                value={announcementText}
                onChange={(e) => setAnnouncementText(e.target.value)}
                placeholder="Nationwide Cash on Delivery · New Menswear Drop Live"
              />
            </div>
            <div className="space-y-1.5">
              <Label htmlFor="cms-ann-url">Target URL (Optional)</Label>
              <Input
                id="cms-ann-url"
                value={announcementUrl}
                onChange={(e) => setAnnouncementUrl(e.target.value)}
                placeholder="/collections/new-arrivals"
              />
            </div>
          </div>
        </section>

        {/* Homepage Section Visibility & Ordering */}
        <section className="space-y-4 rounded-2xl border border-line bg-surface p-6">
          <div>
            <h2 className="text-base font-semibold text-charcoal">
              Homepage Section Visibility & Ordering
            </h2>
            <p className="text-xs text-ink-muted">
              Toggle sections on/off or reorder how sections stack on the DEKOY homepage.
            </p>
          </div>

          <ul className="divide-y divide-line rounded-xl border border-line bg-ivory/60">
            {sections.map((sec, idx) => (
              <li
                key={sec.key}
                className="flex items-center justify-between gap-3 px-4 py-3 text-sm"
              >
                <div className="flex flex-1 items-center gap-3 min-w-0">
                  <span className="font-mono text-xs text-ink-muted">#{idx + 1}</span>
                  <Input
                    aria-label={`Section ${idx + 1} heading`}
                    maxLength={100}
                    value={sec.label}
                    onChange={(e) => renameSection(idx, e.target.value)}
                    className="h-9 max-w-xs bg-surface text-sm font-medium"
                  />
                </div>
                <div className="flex items-center gap-2">
                  <Switch
                    checked={sec.visible}
                    onCheckedChange={(v) => toggleSection(idx, v)}
                  />
                  <Button
                    type="button"
                    variant="ghost"
                    size="icon-sm"
                    disabled={idx === 0}
                    onClick={() => moveSection(idx, -1)}
                    aria-label={`Move ${sec.label} up`}
                  >
                    <ArrowUp className="size-3.5" />
                  </Button>
                  <Button
                    type="button"
                    variant="ghost"
                    size="icon-sm"
                    disabled={idx === sections.length - 1}
                    onClick={() => moveSection(idx, 1)}
                    aria-label={`Move ${sec.label} down`}
                  >
                    <ArrowDown className="size-3.5" />
                  </Button>
                </div>
              </li>
            ))}
          </ul>
        </section>

        {/* Contact & Social Links */}
        <section className="space-y-4 rounded-2xl border border-line bg-surface p-6">
          <h2 className="text-base font-semibold text-charcoal">Contact & Social Media</h2>
          <div className="grid gap-4 sm:grid-cols-2">
            <div className="space-y-1.5">
              <Label htmlFor="cms-fb">Facebook Page URL</Label>
              <Input
                id="cms-fb"
                type="url"
                value={facebookUrl}
                onChange={(e) => setFacebookUrl(e.target.value)}
              />
            </div>
            <div className="space-y-1.5">
              <Label htmlFor="cms-ig">Instagram URL (Optional)</Label>
              <Input
                id="cms-ig"
                value={instagramUrl}
                onChange={(e) => setInstagramUrl(e.target.value)}
                placeholder="https://instagram.com/dekoybd"
              />
            </div>
            <div className="space-y-1.5">
              <Label htmlFor="cms-phone">Customer Support Phone</Label>
              <Input
                id="cms-phone"
                value={supportPhone}
                onChange={(e) => setSupportPhone(e.target.value)}
              />
            </div>
            <div className="space-y-1.5">
              <Label htmlFor="cms-email">Customer Support Email</Label>
              <Input
                id="cms-email"
                type="email"
                value={supportEmail}
                onChange={(e) => setSupportEmail(e.target.value)}
              />
            </div>
          </div>
        </section>

        <Button type="submit" disabled={saving || imageBusy} variant="brand" size="pill">
          <Save className="size-4" />
          {saving ? "Publishing CMS..." : imageBusy ? "Uploading image..." : "Save & Publish CMS"}
        </Button>
      </form>
      <AdminReviewQueue />
    </div>
  );
}
