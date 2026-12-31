"use client";

import { useEffect, useRef, useState } from "react";
import {
  AlertCircle,
  CheckCircle2,
  ImagePlus,
  Loader2,
  RefreshCw,
  ShieldCheck,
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
  uploadOptimizedImageToCloudinary,
  type OptimizedImageResult,
  type UploadProcessingStage,
  type UploadedImageMetadata,
} from "@/lib/clientImageOptimizer";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { cn } from "@/lib/utils";

export const NO_HUMAN_MEDIA_GUIDELINE =
  "Upload product-only images. Images containing people, faces, or human body parts are not permitted.";

const STAGE_LABEL: Record<UploadProcessingStage, string> = {
  validating: "Validating image...",
  optimizing: "Optimizing & resizing...",
  converting: "Converting to WebP...",
  uploading: "Uploading to Cloudinary...",
  completed: "Optimized & uploaded",
  failed: "Upload failed",
};

export function ImageUploaderField({
  label,
  hint,
  value,
  onChange,
  onMetadata,
  onBusyChange,
  preset = "product",
  aspect = "landscape",
  showPolicyNotice = true,
}: {
  label: string;
  hint?: string;
  value: string;
  onChange: (next: string) => void;
  onMetadata?: (meta: UploadedImageMetadata) => void;
  onBusyChange?: (busy: boolean) => void;
  preset?: ImageOptimizationPresetKey;
  aspect?: "landscape" | "portrait";
  showPolicyNotice?: boolean;
}) {
  const inputRef = useRef<HTMLInputElement>(null);
  const lastFileRef = useRef<File | null>(null);
  const lastOptimizedRef = useRef<OptimizedImageResult | null>(null);

  const [policyConfirmed, setPolicyConfirmed] = useState(Boolean(value) || !showPolicyNotice);
  const [pendingUrl, setPendingUrl] = useState(value);
  const [lastSyncedValue, setLastSyncedValue] = useState(value);
  const [isDragging, setIsDragging] = useState(false);

  const [stage, setStage] = useState<UploadProcessingStage | null>(null);
  const [progress, setProgress] = useState(0);
  const [errorMsg, setErrorMsg] = useState("");
  const [localPreview, setLocalPreview] = useState("");
  const [stats, setStats] = useState<{
    originalBytes: number;
    optimizedBytes: number;
    savingsPercent: number;
    width: number;
    height: number;
    format: string;
  } | null>(null);

  if (value !== lastSyncedValue) {
    setLastSyncedValue(value);
    setPendingUrl(value);
    if (value) setPolicyConfirmed(true);
  }

  const isBusy =
    stage === "validating" ||
    stage === "optimizing" ||
    stage === "converting" ||
    stage === "uploading";

  useEffect(() => {
    onBusyChange?.(isBusy);
  }, [isBusy, onBusyChange]);

  useEffect(() => {
    return () => {
      if (localPreview) URL.revokeObjectURL(localPreview);
    };
  }, [localPreview]);

  const presetSpec = CLIENT_IMAGE_PRESETS[preset];

  const processAndUploadFile = async (file: File) => {
    if (showPolicyNotice && !policyConfirmed) {
      toast.error(
        "Confirm the product-only, no-human imagery checkbox before uploading."
      );
      return;
    }

    lastFileRef.current = file;
    setErrorMsg("");
    setProgress(0);

    try {
      const optimized = await optimizeImageInBrowser(file, preset, (s) => setStage(s));
      lastOptimizedRef.current = optimized;

      setLocalPreview((prev) => {
        if (prev) URL.revokeObjectURL(prev);
        return optimized.previewUrl;
      });
      setStats({
        originalBytes: optimized.originalBytes,
        optimizedBytes: optimized.optimizedBytes,
        savingsPercent: optimized.savingsPercent,
        width: optimized.width,
        height: optimized.height,
        format: optimized.format.toUpperCase(),
      });

      setStage("uploading");
      const uploaded = await uploadOptimizedImageToCloudinary(optimized, preset, {
        alt: label,
        onProgress: (pct) => setProgress(pct),
      });

      const nextVal = uploaded.publicId || uploaded.secureUrl;
      setPendingUrl(nextVal);
      onChange(nextVal);
      onMetadata?.(uploaded);
      setStats({
        originalBytes: uploaded.originalBytes || optimized.originalBytes,
        optimizedBytes: uploaded.bytes || optimized.optimizedBytes,
        savingsPercent: uploaded.savingsPercent,
        width: uploaded.width || optimized.width,
        height: uploaded.height || optimized.height,
        format: String(uploaded.format || optimized.format).toUpperCase(),
      });
      setStage("completed");
      setProgress(100);
      toast.success(
        `Optimized (${formatBytes(uploaded.originalBytes || optimized.originalBytes)} → ${formatBytes(uploaded.bytes || optimized.optimizedBytes)}) & uploaded`
      );
    } catch (err) {
      const message = err instanceof Error ? err.message : "Image upload failed.";
      setStage("failed");
      setErrorMsg(message);
      toast.error(message);
    } finally {
      if (inputRef.current) inputRef.current.value = "";
    }
  };

  const handleRetry = async () => {
    if (lastOptimizedRef.current) {
      setErrorMsg("");
      setProgress(0);
      setStage("uploading");
      try {
        const opt = lastOptimizedRef.current;
        const uploaded = await uploadOptimizedImageToCloudinary(opt, preset, {
          alt: label,
          onProgress: (pct) => setProgress(pct),
        });
        const nextVal = uploaded.publicId || uploaded.secureUrl;
        setPendingUrl(nextVal);
        onChange(nextVal);
        onMetadata?.(uploaded);
        setStage("completed");
        setProgress(100);
        toast.success("Upload retry succeeded.");
        return;
      } catch (err) {
        const message = err instanceof Error ? err.message : "Retry failed.";
        setStage("failed");
        setErrorMsg(message);
        toast.error(message);
        return;
      }
    }
    if (lastFileRef.current) {
      await processAndUploadFile(lastFileRef.current);
    }
  };

  const handleFileChange = (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (file) void processAndUploadFile(file);
  };

  const handleDrop = (e: React.DragEvent<HTMLDivElement>) => {
    e.preventDefault();
    setIsDragging(false);
    const file = e.dataTransfer.files?.[0];
    if (file) void processAndUploadFile(file);
  };

  const handleUrlInputChange = (next: string) => {
    setPendingUrl(next);
    if (!next.trim()) {
      onChange("");
      setStats(null);
      setStage(null);
      return;
    }
    if (policyConfirmed) {
      onChange(next);
    }
  };

  const handleToggleConfirm = (checked: boolean) => {
    setPolicyConfirmed(checked);
    if (checked && pendingUrl.trim() && pendingUrl !== value) {
      onChange(pendingUrl.trim());
    }
  };

  const previewSrc = localPreview || (pendingUrl.trim() ? buildImageUrl(pendingUrl.trim(), 800) : "");

  return (
    <div className="space-y-2.5">
      <div className="flex items-center justify-between gap-2">
        <div>
          <Label>{label}</Label>
          <p className="text-[10px] text-ink-muted">
            Auto WebP · Max {presetSpec.maxWidth}×{presetSpec.maxHeight}px ·{" "}
            {presetSpec.isPrivate ? "Private delivery" : `Folder: dekoy/${presetSpec.folderSuffix}`}
          </p>
        </div>
        {(previewSrc || value) && (
          <button
            type="button"
            disabled={isBusy}
            onClick={() => {
              if (localPreview) URL.revokeObjectURL(localPreview);
              setLocalPreview("");
              setPendingUrl("");
              setStats(null);
              setStage(null);
              setErrorMsg("");
              onChange("");
            }}
            className="inline-flex items-center gap-1 text-2xs font-medium text-destructive hover:underline disabled:opacity-45"
          >
            <Trash2 className="size-3" />
            Clear
          </button>
        )}
      </div>

      {showPolicyNotice && (
        <div className="flex items-start gap-2 rounded-lg border border-bottle/25 bg-sage/30 px-2.5 py-2 text-[11px] leading-snug text-forest">
          <ShieldCheck className="mt-0.5 size-3.5 shrink-0 text-bottle" />
          <span>{NO_HUMAN_MEDIA_GUIDELINE}</span>
        </div>
      )}

      {/* Drag & Drop Preview Surface */}
      <div
        onDragOver={(e) => {
          e.preventDefault();
          setIsDragging(true);
        }}
        onDragLeave={() => setIsDragging(false)}
        onDrop={handleDrop}
        className={cn(
          "relative overflow-hidden rounded-xl border-2 border-dashed bg-ivory transition-colors",
          isDragging ? "border-bottle bg-sage/40" : "border-line-strong",
          aspect === "landscape" ? "aspect-[16/9]" : "aspect-[3/4] max-w-[200px]"
        )}
      >
        {previewSrc ? (
          /* eslint-disable-next-line @next/next/no-img-element */
          <img
            src={previewSrc}
            alt={label}
            className="h-full w-full object-cover"
          />
        ) : (
          <button
            type="button"
            disabled={isBusy}
            onClick={() => {
              if (showPolicyNotice && !policyConfirmed) {
                toast.error("Confirm the product-only imagery checkbox below first.");
                return;
              }
              inputRef.current?.click();
            }}
            className="flex h-full w-full flex-col items-center justify-center gap-2 p-4 text-center text-xs text-ink-muted hover:bg-sage/30"
          >
            {isBusy ? (
              <Loader2 className="size-5 animate-spin text-bottle" />
            ) : (
              <UploadCloud className="size-5 text-bottle" />
            )}
            <span className="font-medium text-charcoal">
              {isBusy && stage ? STAGE_LABEL[stage] : "Drop image or click to upload"}
            </span>
            <span className="text-[10px] text-ink-muted">JPG, PNG, WebP · Auto-compressed</span>
          </button>
        )}

        {/* Active Processing / Upload Progress Overlay */}
        {isBusy && stage && (
          <div className="absolute inset-0 flex flex-col items-center justify-center gap-2 bg-charcoal/65 p-4 text-center text-white backdrop-blur-[1px]">
            <Loader2 className="size-5 animate-spin" />
            <p className="text-xs font-semibold">{STAGE_LABEL[stage]}</p>
            {stage === "uploading" && (
              <div className="w-full max-w-[160px] overflow-hidden rounded-full bg-white/25">
                <div
                  className="h-1.5 bg-sage transition-all duration-150"
                  style={{ width: `${Math.max(8, progress)}%` }}
                />
              </div>
            )}
          </div>
        )}
      </div>

      {/* Real Verified Compression Stats */}
      {stats && (
        <div className="flex flex-wrap items-center gap-x-3 gap-y-1 rounded-lg border border-line bg-ivory px-2.5 py-1.5 text-[11px] text-charcoal">
          {stage === "completed" && <CheckCircle2 className="size-3.5 text-bottle" />}
          <span>
            {formatBytes(stats.originalBytes)} →{" "}
            <strong className="text-bottle">{formatBytes(stats.optimizedBytes)}</strong>
            {stats.savingsPercent > 0 && (
              <span className="ml-1 font-semibold text-bottle">(-{stats.savingsPercent}%)</span>
            )}
          </span>
          {stats.width > 0 && (
            <span className="text-ink-muted">
              {stats.width}×{stats.height}px
            </span>
          )}
          <span className="rounded bg-sage/60 px-1.5 py-0.5 text-[10px] font-bold text-forest">
            {stats.format}
          </span>
        </div>
      )}

      {/* Failure State + Retry */}
      {stage === "failed" && errorMsg && (
        <div className="flex items-center justify-between gap-2 rounded-lg border border-destructive/30 bg-destructive/5 px-2.5 py-2 text-[11px] text-destructive">
          <span className="flex items-center gap-1.5">
            <AlertCircle className="size-3.5 shrink-0" />
            {errorMsg}
          </span>
          <button
            type="button"
            onClick={() => void handleRetry()}
            className="inline-flex shrink-0 items-center gap-1 rounded-full bg-destructive px-2.5 py-1 text-[10px] font-semibold text-white hover:bg-destructive/90"
          >
            <RefreshCw className="size-3" />
            Retry
          </button>
        </div>
      )}

      {showPolicyNotice && (
        <label className="flex cursor-pointer items-start gap-2 text-[11px] font-medium text-charcoal">
          <input
            type="checkbox"
            checked={policyConfirmed}
            onChange={(e) => handleToggleConfirm(e.target.checked)}
            className="mt-0.5 size-3.5 accent-bottle"
          />
          <span>
            I confirm this image is product-only and contains no people, faces, hands, mannequins, or
            human body parts.
          </span>
        </label>
      )}

      <div className="flex items-center gap-2">
        <Input
          value={pendingUrl}
          onChange={(e) => handleUrlInputChange(e.target.value)}
          placeholder="/images/... or Cloudinary public_id or https:// URL"
          className="h-9 text-xs"
        />
        <button
          type="button"
          disabled={isBusy || (showPolicyNotice && !policyConfirmed)}
          title={
            !showPolicyNotice || policyConfirmed
              ? "Optimize & upload image"
              : "Confirm the No-Human Imagery Policy checkbox first"
          }
          onClick={() => inputRef.current?.click()}
          className="inline-flex h-9 shrink-0 items-center gap-1.5 rounded-[10px] border border-line-strong bg-surface px-3 text-xs font-semibold text-charcoal hover:bg-sage/40 disabled:cursor-not-allowed disabled:opacity-45"
        >
          <ImagePlus className="size-3.5 text-bottle" />
          {isBusy ? "..." : "Upload"}
        </button>
      </div>
      {showPolicyNotice && pendingUrl.trim() && !policyConfirmed && (
        <p className="text-[11px] font-medium text-destructive">
          Check the confirmation box above to apply this image.
        </p>
      )}
      {hint && <p className="text-2xs text-ink-muted">{hint}</p>}
      <input
        ref={inputRef}
        type="file"
        accept="image/jpeg,image/png,image/webp"
        className="hidden"
        onChange={handleFileChange}
      />
    </div>
  );
}
