"use client";

import { useEffect, useRef, useState } from "react";
import {
  AlertCircle,
  ImagePlus,
  RefreshCw,
  Trash2,
  UploadCloud,
} from "lucide-react";
import { toast } from "sonner";
import { buildImageUrl } from "@/lib/imageLoader";
import {
  formatBytes,
  type ImageOptimizationPresetKey,
} from "@/lib/imageOptimizationConfig";
import {
  optimizeImageInBrowser,
  uploadOptimizedImageToCloudinary,
  type OptimizedImageResult,
  type UploadProcessingStage,
} from "@/lib/clientImageOptimizer";
import { Button } from "@/components/ui/button";
import { Label } from "@/components/ui/label";
import { cn } from "@/lib/utils";

const CONCISE_POLICY =
  "Product-only photography. No people, body parts, or mannequins.";

const STAGE_TEXT: Record<UploadProcessingStage, string> = {
  validating: "Checking image...",
  optimizing: "Resizing & optimizing...",
  converting: "Converting to WebP...",
  uploading: "Uploading...",
  completed: "Ready",
  failed: "Upload failed",
};

/**
 * Streamlined, non-technical cover image uploader for Categories & Collections.
 * Reuses the centralized WebP optimization + signed Cloudinary upload pipeline
 * while hiding Cloudinary Public IDs, raw paths, and technical metadata.
 */
export function CompactImageUploader({
  label = "Cover Image",
  value,
  onChange,
  onBusyChange,
  preset = "category",
}: {
  label?: string;
  value: string;
  onChange: (next: string) => void;
  onBusyChange?: (busy: boolean) => void;
  preset?: ImageOptimizationPresetKey;
}) {
  const inputRef = useRef<HTMLInputElement>(null);
  const lastOptimizedRef = useRef<OptimizedImageResult | null>(null);

  const [policyConfirmed, setPolicyConfirmed] = useState(false);
  const [pendingFile, setPendingFile] = useState<File | null>(null);
  const [isDragging, setIsDragging] = useState(false);
  const [stage, setStage] = useState<UploadProcessingStage | null>(null);
  const [progress, setProgress] = useState(0);
  const [errorMsg, setErrorMsg] = useState("");
  const [localPreview, setLocalPreview] = useState("");
  const [savingsNote, setSavingsNote] = useState("");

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

  const runUpload = async (file: File) => {
    setErrorMsg("");
    setProgress(0);
    setSavingsNote("");
    try {
      const optimized = await optimizeImageInBrowser(file, preset, (s) => setStage(s));
      lastOptimizedRef.current = optimized;
      setLocalPreview((prev) => {
        if (prev) URL.revokeObjectURL(prev);
        return optimized.previewUrl;
      });

      setStage("uploading");
      const uploaded = await uploadOptimizedImageToCloudinary(optimized, preset, {
        alt: label,
        onProgress: (pct) => setProgress(pct),
      });

      const nextVal = uploaded.publicId || uploaded.secureUrl;
      onChange(nextVal);
      setStage("completed");
      setProgress(100);
      setPendingFile(null);
      setSavingsNote(
        `${formatBytes(uploaded.bytes || optimized.optimizedBytes)} WebP`
      );
      toast.success("Cover image uploaded.");
    } catch (err) {
      const message = err instanceof Error ? err.message : "Could not upload image.";
      setStage("failed");
      setErrorMsg(message);
      toast.error(message);
    } finally {
      if (inputRef.current) inputRef.current.value = "";
    }
  };

  const handleSelectedFile = (file: File) => {
    // Always require fresh confirmation for newly selected images (never pre-confirmed)
    if (!policyConfirmed) {
      setPendingFile(file);
      setLocalPreview((prev) => {
        if (prev) URL.revokeObjectURL(prev);
        return URL.createObjectURL(file);
      });
      setErrorMsg("");
      return;
    }
    void runUpload(file);
  };

  const handlePolicyToggle = (checked: boolean) => {
    setPolicyConfirmed(checked);
    if (checked && pendingFile) {
      void runUpload(pendingFile);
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
        onChange(uploaded.publicId || uploaded.secureUrl);
        setStage("completed");
        setProgress(100);
        toast.success("Cover image uploaded.");
        return;
      } catch (err) {
        const message = err instanceof Error ? err.message : "Retry failed.";
        setStage("failed");
        setErrorMsg(message);
        toast.error(message);
        return;
      }
    }
    if (pendingFile) void runUpload(pendingFile);
  };

  const handleRemove = () => {
    onChange("");
    setPendingFile(null);
    setPolicyConfirmed(false);
    setStage(null);
    setProgress(0);
    setErrorMsg("");
    setSavingsNote("");
    setLocalPreview((prev) => {
      if (prev) URL.revokeObjectURL(prev);
      return "";
    });
  };

  const previewSrc = localPreview || (value ? buildImageUrl(value, 600) : "");

  return (
    <div className="space-y-2.5">
      <div className="flex items-center justify-between gap-2">
        <Label>{label}</Label>
        {savingsNote && (
          <span className="text-[11px] font-medium text-bottle">{savingsNote}</span>
        )}
      </div>

      <input
        ref={inputRef}
        type="file"
        accept="image/jpeg,image/png,image/webp"
        disabled={isBusy}
        onChange={(e) => {
          const f = e.target.files?.[0];
          if (f) handleSelectedFile(f);
        }}
        className="sr-only"
      />

      {previewSrc ? (
        <div className="flex items-center gap-3.5 rounded-xl border border-line bg-ivory/60 p-3">
          <div className="relative h-20 w-16 shrink-0 overflow-hidden rounded-lg border border-line bg-subtle">
            {/* eslint-disable-next-line @next/next/no-img-element */}
            <img
              src={previewSrc}
              alt={`${label} preview`}
              className="h-full w-full object-cover"
            />
          </div>

          <div className="min-w-0 flex-1 space-y-2">
            {isBusy ? (
              <div className="space-y-1.5">
                <p className="text-xs font-medium text-charcoal">
                  {stage ? STAGE_TEXT[stage] : "Processing..."}
                </p>
                <div className="h-1.5 w-full overflow-hidden rounded-full bg-subtle">
                  <div
                    className="h-full rounded-full bg-bottle transition-all duration-200"
                    style={{ width: `${Math.max(12, progress)}%` }}
                  />
                </div>
              </div>
            ) : pendingFile && !policyConfirmed ? (
              <p className="text-xs font-medium text-amber-800">
                Confirm the product-only guideline below to upload this image.
              </p>
            ) : (
              <p className="text-xs text-ink-muted">
                Optimized WebP image ready for storefront.
              </p>
            )}

            <div className="flex flex-wrap gap-2">
              <Button
                type="button"
                variant="admin-outline"
                size="sm"
                disabled={isBusy}
                onClick={() => {
                  setPolicyConfirmed(false);
                  inputRef.current?.click();
                }}
              >
                <ImagePlus className="size-3.5" />
                Replace
              </Button>
              <Button
                type="button"
                variant="ghost"
                size="sm"
                disabled={isBusy}
                onClick={handleRemove}
                className="text-destructive hover:bg-destructive/10 hover:text-destructive"
              >
                <Trash2 className="size-3.5" />
                Remove
              </Button>
            </div>
          </div>
        </div>
      ) : (
        <div
          role="button"
          tabIndex={0}
          onClick={() => !isBusy && inputRef.current?.click()}
          onKeyDown={(e) => {
            if ((e.key === "Enter" || e.key === " ") && !isBusy) {
              e.preventDefault();
              inputRef.current?.click();
            }
          }}
          onDragOver={(e) => {
            e.preventDefault();
            if (!isBusy) setIsDragging(true);
          }}
          onDragLeave={() => setIsDragging(false)}
          onDrop={(e) => {
            e.preventDefault();
            setIsDragging(false);
            const f = e.dataTransfer.files?.[0];
            if (f && !isBusy) handleSelectedFile(f);
          }}
          className={cn(
            "flex cursor-pointer flex-col items-center justify-center rounded-xl border border-dashed px-4 py-6 text-center transition-colors",
            isDragging
              ? "border-bottle bg-sage/35"
              : "border-line-strong bg-ivory/50 hover:border-bottle/60 hover:bg-ivory"
          )}
        >
          <UploadCloud className="size-6 text-bottle" />
          <p className="mt-2 text-xs font-semibold text-charcoal">
            Click or drag image to upload
          </p>
          <p className="mt-0.5 text-[11px] text-ink-muted">
            JPG, PNG, or WebP · Automatically compressed to WebP
          </p>
        </div>
      )}

      {errorMsg && (
        <div className="flex items-center justify-between gap-2 rounded-lg border border-destructive/30 bg-destructive/5 px-3 py-2 text-xs text-destructive">
          <span className="flex items-center gap-1.5">
            <AlertCircle className="size-3.5 shrink-0" />
            {errorMsg}
          </span>
          <button
            type="button"
            onClick={handleRetry}
            className="inline-flex shrink-0 items-center gap-1 font-semibold underline"
          >
            <RefreshCw className="size-3" />
            Retry
          </button>
        </div>
      )}

      {/* Concise No-Human Imagery Policy confirmation */}
      <label className="flex cursor-pointer items-start gap-2 rounded-lg border border-line bg-surface px-3 py-2 text-[11px] text-ink-muted">
        <input
          type="checkbox"
          checked={policyConfirmed}
          disabled={isBusy}
          onChange={(e) => handlePolicyToggle(e.target.checked)}
          className="mt-0.5 size-4 shrink-0 accent-bottle"
        />
        <span>{CONCISE_POLICY}</span>
      </label>
    </div>
  );
}
