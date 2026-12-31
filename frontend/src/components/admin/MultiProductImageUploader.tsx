"use client";

import { useEffect, useRef, useState } from "react";
import {
  AlertCircle,
  ArrowLeft,
  ArrowRight,
  CheckCircle2,
  Loader2,
  RefreshCw,
  ShieldCheck,
  Star,
  Trash2,
  UploadCloud,
} from "lucide-react";
import { toast } from "sonner";
import { buildImageUrl } from "@/lib/imageLoader";
import {
  CLIENT_IMAGE_PRESETS,
  formatBytes,
  type ImageOptimizationPresetKey,
} from "@/lib/imageOptimizationConfig";
import {
  optimizeImageInBrowser,
  runWithConcurrency,
  uploadOptimizedImageToCloudinary,
  type OptimizedImageResult,
  type UploadProcessingStage,
} from "@/lib/clientImageOptimizer";
import { NO_HUMAN_MEDIA_GUIDELINE } from "@/components/admin/ImageUploaderField";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";

export interface ManagedGalleryImage {
  localId: string;
  publicId: string;
  secureUrl?: string;
  previewUrl?: string;
  width?: number;
  height?: number;
  format?: string;
  bytes?: number;
  originalBytes?: number;
  savingsPercent?: number;
  stage?: UploadProcessingStage;
  progress?: number;
  error?: string;
  rawFile?: File;
  optimizedResult?: OptimizedImageResult;
}

const STAGE_TEXT: Record<UploadProcessingStage, string> = {
  validating: "Validating",
  optimizing: "Optimizing",
  converting: "Converting to WebP",
  uploading: "Uploading",
  completed: "Completed",
  failed: "Failed",
};

export function MultiProductImageUploader({
  images,
  onChange,
  onBusyChange,
  preset = "product",
  maxImages = 10,
}: {
  images: string[];
  onChange: (nextUrls: string[]) => void;
  onBusyChange?: (busy: boolean) => void;
  preset?: ImageOptimizationPresetKey;
  maxImages?: number;
}) {
  const fileInputRef = useRef<HTMLInputElement>(null);
  const [policyConfirmed, setPolicyConfirmed] = useState(images.some(Boolean));
  const [manualUrl, setManualUrl] = useState("");
  const [isDragging, setIsDragging] = useState(false);

  const [items, setItems] = useState<ManagedGalleryImage[]>(() =>
    images
      .filter((u) => Boolean(u && u.trim()))
      .map((u, i) => ({
        localId: `init-${i}-${u.slice(-10)}`,
        publicId: u,
        stage: "completed",
      }))
  );

  // Sync completed publicIds up to parent whenever items settle
  const pushToParent = (nextItems: ManagedGalleryImage[]) => {
    const ready = nextItems.filter((it) => Boolean(it.publicId)).map((it) => it.publicId);
    onChange(ready);
  };

  const busy = items.some(
    (it) =>
      it.stage === "validating" ||
      it.stage === "optimizing" ||
      it.stage === "converting" ||
      it.stage === "uploading"
  );

  useEffect(() => {
    onBusyChange?.(busy);
  }, [busy, onBusyChange]);

  const presetSpec = CLIENT_IMAGE_PRESETS[preset];

  const updateItem = (localId: string, patch: Partial<ManagedGalleryImage>) => {
    setItems((prev) => {
      const next = prev.map((it) => (it.localId === localId ? { ...it, ...patch } : it));
      if (patch.publicId !== undefined) {
        pushToParent(next);
      }
      return next;
    });
  };

  const processSingle = async (entry: ManagedGalleryImage) => {
    if (!entry.rawFile) return;
    try {
      const opt = await optimizeImageInBrowser(entry.rawFile, preset, (st) =>
        updateItem(entry.localId, { stage: st, error: "" })
      );
      updateItem(entry.localId, {
        previewUrl: opt.previewUrl,
        originalBytes: opt.originalBytes,
        bytes: opt.optimizedBytes,
        savingsPercent: opt.savingsPercent,
        width: opt.width,
        height: opt.height,
        format: opt.format.toUpperCase(),
        optimizedResult: opt,
        stage: "uploading",
        progress: 5,
      });

      const uploaded = await uploadOptimizedImageToCloudinary(opt, preset, {
        onProgress: (pct) => updateItem(entry.localId, { progress: pct }),
      });

      updateItem(entry.localId, {
        publicId: uploaded.publicId || uploaded.secureUrl,
        secureUrl: uploaded.secureUrl,
        width: uploaded.width || opt.width,
        height: uploaded.height || opt.height,
        format: String(uploaded.format || opt.format).toUpperCase(),
        bytes: uploaded.bytes || opt.optimizedBytes,
        originalBytes: uploaded.originalBytes || opt.originalBytes,
        savingsPercent: uploaded.savingsPercent,
        stage: "completed",
        progress: 100,
        error: "",
      });
    } catch (err) {
      const message = err instanceof Error ? err.message : "Upload failed.";
      updateItem(entry.localId, { stage: "failed", error: message });
      toast.error(`${entry.rawFile.name}: ${message}`);
    }
  };

  const handleFiles = async (fileList: FileList | File[]) => {
    if (!policyConfirmed) {
      toast.error("Please confirm the product-only, no-human imagery checkbox first.");
      return;
    }
    const incoming = Array.from(fileList);
    if (incoming.length === 0) return;

    const remainingSlots = Math.max(0, maxImages - items.length);
    if (remainingSlots === 0) {
      toast.error(`Maximum ${maxImages} images per product.`);
      return;
    }
    const batch = incoming.slice(0, remainingSlots);
    const queued: ManagedGalleryImage[] = batch.map((file, i) => ({
      localId: `up-${Date.now()}-${i}`,
      publicId: "",
      stage: "validating",
      progress: 0,
      rawFile: file,
      originalBytes: file.size,
    }));

    setItems((prev) => [...prev, ...queued]);

    // Concurrency limit = 2 keeps browser memory smooth during multi-file WebP compression
    await runWithConcurrency(queued, 2, async (entry) => {
      await processSingle(entry);
    });
  };

  const handleRetryItem = async (entry: ManagedGalleryImage) => {
    if (entry.optimizedResult) {
      updateItem(entry.localId, { stage: "uploading", progress: 5, error: "" });
      try {
        const uploaded = await uploadOptimizedImageToCloudinary(entry.optimizedResult, preset, {
          onProgress: (pct) => updateItem(entry.localId, { progress: pct }),
        });
        updateItem(entry.localId, {
          publicId: uploaded.publicId || uploaded.secureUrl,
          secureUrl: uploaded.secureUrl,
          bytes: uploaded.bytes,
          savingsPercent: uploaded.savingsPercent,
          stage: "completed",
          progress: 100,
          error: "",
        });
        toast.success("Retry succeeded.");
        return;
      } catch (err) {
        updateItem(entry.localId, {
          stage: "failed",
          error: err instanceof Error ? err.message : "Retry failed.",
        });
        return;
      }
    }
    await processSingle(entry);
  };

  const handleRemove = (localId: string) => {
    setItems((prev) => {
      const target = prev.find((i) => i.localId === localId);
      if (target?.previewUrl) URL.revokeObjectURL(target.previewUrl);
      const next = prev.filter((i) => i.localId !== localId);
      pushToParent(next);
      return next;
    });
  };

  const handleMove = (index: number, delta: -1 | 1) => {
    setItems((prev) => {
      const target = index + delta;
      if (target < 0 || target >= prev.length) return prev;
      const next = [...prev];
      [next[index], next[target]] = [next[target], next[index]];
      pushToParent(next);
      return next;
    });
  };

  const handleSetPrimary = (index: number) => {
    if (index <= 0) return;
    setItems((prev) => {
      const next = [...prev];
      const [picked] = next.splice(index, 1);
      next.unshift(picked);
      pushToParent(next);
      return next;
    });
  };

  const handleAddManualUrl = () => {
    const clean = manualUrl.trim();
    if (!clean) return;
    if (!policyConfirmed) {
      toast.error("Confirm the product-only imagery checkbox first.");
      return;
    }
    const added: ManagedGalleryImage = {
      localId: `url-${Date.now()}`,
      publicId: clean,
      stage: "completed",
    };
    setItems((prev) => {
      const next = [...prev, added];
      pushToParent(next);
      return next;
    });
    setManualUrl("");
  };

  return (
    <div className="space-y-3 rounded-2xl border border-line bg-ivory p-4">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <div>
          <p className="text-sm font-semibold text-charcoal">
            Product Images ({items.filter((i) => i.publicId).length}/{maxImages})
          </p>
          <p className="text-[11px] text-ink-muted">
            Auto-resized to max {presetSpec.maxWidth}×{presetSpec.maxHeight}px &amp; converted to
            WebP before Cloudinary upload.
          </p>
        </div>
        {busy && (
          <span className="inline-flex items-center gap-1.5 rounded-full bg-bottle/10 px-3 py-1 text-xs font-semibold text-bottle">
            <Loader2 className="size-3.5 animate-spin" />
            Optimizing / Uploading...
          </span>
        )}
      </div>

      {/* Strict No-Human Imagery Policy */}
      <div className="space-y-2 rounded-xl border border-bottle/25 bg-sage/30 p-3 text-xs text-forest">
        <div className="flex items-start gap-2">
          <ShieldCheck className="mt-0.5 size-4 shrink-0 text-bottle" />
          <span>{NO_HUMAN_MEDIA_GUIDELINE}</span>
        </div>
        <label className="flex cursor-pointer items-center gap-2 text-[11px] font-semibold text-charcoal">
          <input
            type="checkbox"
            checked={policyConfirmed}
            onChange={(e) => setPolicyConfirmed(e.target.checked)}
            className="size-3.5 accent-bottle"
          />
          I confirm all uploaded product images contain product-only visuals with no people, faces,
          or body parts.
        </label>
      </div>

      {/* Drag & Drop Multi-Select Zone */}
      <div
        onDragOver={(e) => {
          e.preventDefault();
          setIsDragging(true);
        }}
        onDragLeave={() => setIsDragging(false)}
        onDrop={(e) => {
          e.preventDefault();
          setIsDragging(false);
          void handleFiles(e.dataTransfer.files);
        }}
        className={`flex flex-col items-center justify-center rounded-xl border-2 border-dashed p-5 text-center transition-colors ${
          isDragging
            ? "border-bottle bg-sage/40"
            : "border-line-strong bg-surface hover:border-bottle/60"
        }`}
      >
        <UploadCloud className="mb-1.5 size-6 text-bottle" />
        <p className="text-xs font-semibold text-charcoal">
          Drag &amp; drop multiple product photos here
        </p>
        <p className="mt-0.5 text-[11px] text-ink-muted">
          JPG, PNG, or WebP (up to 15 MB each) · Converted to WebP in browser before upload
        </p>
        <Button
          type="button"
          variant="brand-outline"
          size="pill-sm"
          disabled={!policyConfirmed}
          className="mt-3"
          onClick={() => fileInputRef.current?.click()}
        >
          Select Images
        </Button>
        <input
          ref={fileInputRef}
          type="file"
          multiple
          accept="image/jpeg,image/png,image/webp"
          className="hidden"
          onChange={(e) => {
            if (e.target.files) void handleFiles(e.target.files);
            e.target.value = "";
          }}
        />
      </div>

      {/* Optional Direct URL / Local Path Input */}
      <div className="flex gap-2">
        <Input
          value={manualUrl}
          onChange={(e) => setManualUrl(e.target.value)}
          placeholder="Or paste /images/... or Cloudinary public_id"
          className="h-9 bg-surface text-xs"
        />
        <Button
          type="button"
          variant="brand-outline"
          size="pill-sm"
          disabled={!manualUrl.trim() || !policyConfirmed}
          onClick={handleAddManualUrl}
        >
          Add URL
        </Button>
      </div>

      {/* Gallery Grid with Live Progress, Real Compression Metrics, Reorder & Primary */}
      {items.length > 0 && (
        <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-3">
          {items.map((item, idx) => {
            const src =
              item.previewUrl || (item.publicId ? buildImageUrl(item.publicId, 480) : "");
            const isItemBusy =
              item.stage === "validating" ||
              item.stage === "optimizing" ||
              item.stage === "converting" ||
              item.stage === "uploading";
            return (
              <div
                key={item.localId}
                className={`flex flex-col overflow-hidden rounded-xl border bg-surface ${
                  idx === 0 ? "border-bottle ring-1 ring-bottle/25" : "border-line"
                }`}
              >
                <div className="relative aspect-[3/4] bg-subtle">
                  {src && (
                    /* eslint-disable-next-line @next/next/no-img-element */
                    <img
                      src={src}
                      alt={`Product gallery image ${idx + 1}`}
                      className="h-full w-full object-cover"
                    />
                  )}
                  {idx === 0 && (
                    <span className="absolute top-2 left-2 rounded-full bg-bottle px-2.5 py-0.5 text-[10px] font-bold text-white">
                      Primary
                    </span>
                  )}
                  {isItemBusy && item.stage && (
                    <div className="absolute inset-0 flex flex-col items-center justify-center gap-1.5 bg-charcoal/65 p-3 text-center text-white">
                      <Loader2 className="size-5 animate-spin" />
                      <span className="text-[11px] font-semibold">
                        {STAGE_TEXT[item.stage]}
                        {item.stage === "uploading" ? ` (${item.progress || 0}%)` : ""}
                      </span>
                    </div>
                  )}
                </div>

                <div className="space-y-2 p-2.5 text-[11px]">
                  {item.bytes && item.originalBytes ? (
                    <div className="flex flex-wrap items-center justify-between gap-1 text-charcoal">
                      <span>
                        {formatBytes(item.originalBytes)} →{" "}
                        <strong className="text-bottle">{formatBytes(item.bytes)}</strong>
                      </span>
                      {item.savingsPercent ? (
                        <span className="font-bold text-bottle">-{item.savingsPercent}%</span>
                      ) : null}
                    </div>
                  ) : null}
                  {item.width ? (
                    <p className="text-[10px] text-ink-muted">
                      {item.width}×{item.height}px · {item.format || "WEBP"}
                    </p>
                  ) : null}

                  {item.stage === "completed" && item.publicId && (
                    <p className="flex items-center gap-1 text-[10px] font-semibold text-bottle">
                      <CheckCircle2 className="size-3" /> Ready
                    </p>
                  )}

                  {item.stage === "failed" && (
                    <div className="space-y-1 text-destructive">
                      <p className="flex items-center gap-1 text-[10px]">
                        <AlertCircle className="size-3 shrink-0" />
                        {item.error || "Upload failed"}
                      </p>
                      <button
                        type="button"
                        onClick={() => void handleRetryItem(item)}
                        className="inline-flex items-center gap-1 rounded-full bg-destructive px-2 py-0.5 text-[10px] font-semibold text-white"
                      >
                        <RefreshCw className="size-2.5" /> Retry
                      </button>
                    </div>
                  )}

                  {/* Reorder / Set Primary / Remove */}
                  <div className="flex items-center justify-between border-t border-line pt-2">
                    <div className="flex items-center gap-1">
                      <button
                        type="button"
                        disabled={idx === 0}
                        title="Move left"
                        onClick={() => handleMove(idx, -1)}
                        className="inline-flex size-6 items-center justify-center rounded border border-line text-charcoal hover:bg-ivory disabled:opacity-35"
                      >
                        <ArrowLeft className="size-3" />
                      </button>
                      <button
                        type="button"
                        disabled={idx === items.length - 1}
                        title="Move right"
                        onClick={() => handleMove(idx, 1)}
                        className="inline-flex size-6 items-center justify-center rounded border border-line text-charcoal hover:bg-ivory disabled:opacity-35"
                      >
                        <ArrowRight className="size-3" />
                      </button>
                      {idx > 0 && (
                        <button
                          type="button"
                          title="Set as primary image"
                          onClick={() => handleSetPrimary(idx)}
                          className="inline-flex h-6 items-center gap-0.5 rounded border border-line px-1.5 text-[10px] font-semibold text-bottle hover:bg-sage/40"
                        >
                          <Star className="size-2.5" /> Primary
                        </button>
                      )}
                    </div>
                    <button
                      type="button"
                      disabled={isItemBusy}
                      title="Remove image"
                      onClick={() => handleRemove(item.localId)}
                      className="inline-flex size-6 items-center justify-center rounded text-destructive hover:bg-destructive/10 disabled:opacity-35"
                    >
                      <Trash2 className="size-3.5" />
                    </button>
                  </div>
                </div>
              </div>
            );
          })}
        </div>
      )}
    </div>
  );
}
