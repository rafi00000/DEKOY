"use client";

import { useState } from "react";
import { ArrowDown, ArrowUp } from "lucide-react";
import { CompactImageUploader } from "@/components/admin/CompactImageUploader";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Textarea } from "@/components/ui/textarea";
import type {
  CollectionDTO,
  StorefrontContent,
  StorefrontLink,
  StorefrontPageKey,
} from "@/types/storefront";

const pageLabels: Record<StorefrontPageKey, string> = {
  about: "About",
  contact: "Contact",
  faq: "FAQ",
  privacy: "Privacy Policy",
  terms: "Terms",
  shipping: "Shipping & Returns",
};

const seoFields = [
  ["siteTitle", "Site SEO title", 150],
  ["siteDescription", "Site SEO description", 300],
  ["tagline", "Footer tagline", 200],
  ["location", "Business location", 200],
] as const;

const shopHeaderFields = [
  ["shopEyebrow", "Shop page eyebrow", 80],
  ["shopTitle", "Shop page heading", 120],
  ["shopDescription", "Shop page intro", 400],
] as const;

const blankPage = { title: "", description: "", body: "" };

export function StorefrontContentFields({
  value,
  onChange,
  collections = [],
  onImageBusyChange,
}: {
  value: StorefrontContent;
  onChange: (value: StorefrontContent) => void;
  collections?: CollectionDTO[];
  onImageBusyChange?: (busy: boolean) => void;
}) {
  const [page, setPage] = useState<StorefrontPageKey>("about");
  const current = value.pages?.[page] ?? null;

  return (
    <section className="space-y-5 rounded-2xl border border-line bg-surface p-6">
      <div>
        <h2 className="text-base font-semibold text-charcoal">
          Website Identity, SEO &amp; Pages
        </h2>
        <p className="text-xs text-ink-muted">
          Manage storefront metadata, shop intro, homepage editorial spotlight, navigation, and legal/policy pages.
        </p>
      </div>

      <div className="grid gap-3 sm:grid-cols-2">
        {seoFields.map(([key, label, limit]) => (
          <label className="grid gap-1 text-sm" key={key}>
            <span className="text-xs font-semibold text-charcoal">{label}</span>
            <Input
              maxLength={limit}
              value={value[key] ?? ""}
              onChange={(event) => onChange({ ...value, [key]: event.target.value })}
            />
          </label>
        ))}

        <label className="grid gap-1 text-sm sm:col-span-2">
          <span className="text-xs font-semibold text-charcoal">
            Homepage Editorial Collection
          </span>
          {collections.length > 0 ? (
            <select
              className="min-h-11 rounded-xl border border-line-strong bg-surface px-3 text-sm"
              value={value.editorialCollectionSlug ?? ""}
              onChange={(event) =>
                onChange({ ...value, editorialCollectionSlug: event.target.value })
              }
            >
              <option value="">Automatic (first featured curated collection)</option>
              {collections.map((col) => (
                <option key={col.id} value={col.slug}>
                  {col.name} ({col.slug})
                </option>
              ))}
            </select>
          ) : (
            <Input
              maxLength={160}
              placeholder="collection-slug (optional)"
              value={value.editorialCollectionSlug ?? ""}
              onChange={(event) =>
                onChange({ ...value, editorialCollectionSlug: event.target.value })
              }
            />
          )}
        </label>
      </div>

      {/* Shop Page Header */}
      <div className="grid gap-3 border-t border-line pt-4 sm:grid-cols-2">
        <p className="text-xs font-semibold uppercase tracking-wide text-ink-muted sm:col-span-2">
          Shop Page Header
        </p>
        {shopHeaderFields.map(([key, label, limit]) => (
          <label
            className={`grid gap-1 text-sm ${key === "shopDescription" ? "sm:col-span-2" : ""}`}
            key={key}
          >
            <span className="text-xs font-semibold text-charcoal">{label}</span>
            <Input
              maxLength={limit}
              value={value[key] ?? ""}
              onChange={(event) => onChange({ ...value, [key]: event.target.value })}
            />
          </label>
        ))}
      </div>

      {/* Brand Story Image */}
      <div className="border-t border-line pt-4">
        <CompactImageUploader
          label="Homepage Brand Story Image (Optional)"
          value={value.brandStoryImage ?? ""}
          onChange={(brandStoryImage) => onChange({ ...value, brandStoryImage })}
          onBusyChange={onImageBusyChange}
          preset="banner"
        />
      </div>

      <LinkFields
        label="Main navigation links"
        links={value.navigation}
        change={(navigation) => onChange({ ...value, navigation })}
        limit={12}
      />
      <LinkFields
        label="Footer brand links"
        links={value.footerLinks}
        change={(footerLinks) => onChange({ ...value, footerLinks })}
        limit={20}
      />

      <div className="space-y-3 border-t border-line pt-4">
        <div className="flex flex-wrap items-end justify-between gap-3">
          <label className="grid max-w-xs flex-1 gap-1 text-sm">
            <span className="text-xs font-semibold text-charcoal">Managed Page</span>
            <select
              className="min-h-11 rounded-xl border border-line-strong bg-surface px-3 text-sm"
              value={page}
              onChange={(event) => setPage(event.target.value as StorefrontPageKey)}
            >
              {Object.entries(pageLabels).map(([key, label]) => (
                <option key={key} value={key}>
                  {label}
                  {value.pages?.[key as StorefrontPageKey] ? " (Published)" : ""}
                </option>
              ))}
            </select>
          </label>

          {current && (
            <Button
              type="button"
              variant="outline"
              size="sm"
              onClick={() =>
                onChange({
                  ...value,
                  pages: { ...value.pages, [page]: null },
                })
              }
            >
              Clear {pageLabels[page]} page
            </Button>
          )}
        </div>

        {current ? (
          <div className="space-y-3">
            <label className="grid gap-1 text-sm">
              <span className="text-xs font-semibold text-charcoal">Title</span>
              <Input
                maxLength={150}
                required
                value={current.title}
                onChange={(event) =>
                  onChange({
                    ...value,
                    pages: {
                      ...value.pages,
                      [page]: { ...current, title: event.target.value },
                    },
                  })
                }
              />
            </label>
            <label className="grid gap-1 text-sm">
              <span className="text-xs font-semibold text-charcoal">
                Search / Meta Description
              </span>
              <Input
                maxLength={300}
                value={current.description}
                onChange={(event) =>
                  onChange({
                    ...value,
                    pages: {
                      ...value.pages,
                      [page]: { ...current, description: event.target.value },
                    },
                  })
                }
              />
            </label>
            <label className="grid gap-1 text-sm">
              <span className="text-xs font-semibold text-charcoal">Page Content</span>
              <Textarea
                rows={9}
                maxLength={18000}
                required
                value={current.body}
                onChange={(event) =>
                  onChange({
                    ...value,
                    pages: {
                      ...value.pages,
                      [page]: { ...current, body: event.target.value },
                    },
                  })
                }
              />
            </label>
          </div>
        ) : (
          <Button
            type="button"
            variant="outline"
            onClick={() =>
              onChange({
                ...value,
                pages: {
                  ...value.pages,
                  [page]: { ...blankPage, title: pageLabels[page] },
                },
              })
            }
          >
            Write {pageLabels[page]} content
          </Button>
        )}
      </div>
    </section>
  );
}

function LinkFields({
  label,
  links,
  change,
  limit,
}: {
  label: string;
  links?: StorefrontLink[] | null;
  change: (value: StorefrontLink[] | null) => void;
  limit: number;
}) {
  const list = Array.isArray(links) ? links : null;

  const move = (idx: number, dir: -1 | 1) => {
    if (!list) return;
    const target = idx + dir;
    if (target < 0 || target >= list.length) return;
    const next = [...list];
    const [item] = next.splice(idx, 1);
    next.splice(target, 0, item);
    change(next);
  };

  return (
    <fieldset className="space-y-2 border-t border-line pt-3">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <legend className="text-sm font-semibold text-charcoal">{label}</legend>
        <div className="flex items-center gap-1.5">
          {list === null ? (
            <Button
              type="button"
              variant="ghost"
              size="sm"
              onClick={() => change([])}
              className="text-xs text-ink-muted"
            >
              Use empty list
            </Button>
          ) : (
            <Button
              type="button"
              variant="ghost"
              size="sm"
              onClick={() => change(null)}
              className="text-xs text-ink-muted"
            >
              Reset to defaults
            </Button>
          )}
        </div>
      </div>
      {list === null && (
        <p className="text-xs text-ink-muted">
          Default storefront links are active until you add custom links or set an empty list.
        </p>
      )}
      {list !== null && list.length === 0 && (
        <p className="text-xs text-ink-muted">
          Intentionally empty — no custom links will be rendered here.
        </p>
      )}
      {list?.map((link, index) => (
        <div className="grid gap-2 sm:grid-cols-[1fr_1fr_auto]" key={index}>
          <Input
            aria-label={`${label} ${index + 1} label`}
            placeholder="Label"
            required
            maxLength={60}
            value={link.label}
            onChange={(event) =>
              change(
                list.map((entry, i) =>
                  i === index ? { ...entry, label: event.target.value } : entry
                )
              )
            }
          />
          <Input
            aria-label={`${label} ${index + 1} URL`}
            placeholder="/shop or https://…"
            required
            maxLength={300}
            value={link.href}
            onChange={(event) =>
              change(
                list.map((entry, i) =>
                  i === index ? { ...entry, href: event.target.value } : entry
                )
              )
            }
          />
          <div className="flex items-center gap-1">
            <Button
              type="button"
              variant="outline"
              size="icon-sm"
              disabled={index === 0}
              aria-label={`Move ${link.label || `link ${index + 1}`} up`}
              onClick={() => move(index, -1)}
            >
              <ArrowUp className="size-3.5" />
            </Button>
            <Button
              type="button"
              variant="outline"
              size="icon-sm"
              disabled={index === list.length - 1}
              aria-label={`Move ${link.label || `link ${index + 1}`} down`}
              onClick={() => move(index, 1)}
            >
              <ArrowDown className="size-3.5" />
            </Button>
            <Button
              type="button"
              variant="outline"
              size="sm"
              onClick={() => change(list.filter((_, i) => i !== index))}
            >
              Remove
            </Button>
          </div>
        </div>
      ))}
      <Button
        type="button"
        variant="outline"
        size="sm"
        disabled={(list?.length ?? 0) >= limit}
        onClick={() => change([...(list ?? []), { label: "", href: "" }])}
      >
        Add link
      </Button>
    </fieldset>
  );
}
