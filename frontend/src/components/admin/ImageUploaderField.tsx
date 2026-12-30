"use client";

import { useRef, useState } from "react";
import { ImagePlus, Loader2, Trash2 } from "lucide-react";
import { toast } from "sonner";
import { buildImageUrl } from "@/lib/imageLoader";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { cn } from "@/lib/utils";

export function ImageUploaderField({
  label,
  hint,
  value,
  onChange,
  aspect = "landscape",
}: {
  label: string;
  hint?: string;
  value: string;
  onChange: (next: string) => void;
  aspect?: "landscape" | "portrait";
}) {
  const inputRef = useRef<HTMLInputElement>(null);
  const [uploading, setUploading] = useState(false);

  const handleFile = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    if (!["image/jpeg", "image/png", "image/webp", "image/avif"].includes(file.type)) {
      toast.error("Only JPEG, PNG, WebP, or AVIF images are supported.");
      return;
    }
    if (file.size > 5 * 1024 * 1024) {
      toast.error("File must be under 5 MB.");
      return;
    }

    setUploading(true);
    try {
      const formData = new FormData();
      formData.append("file", file);
      const res = await fetch("/api/admin/media/upload", {
        method: "POST",
        body: formData,
      });
      const data = await res.json();
      if (!res.ok) {
        toast.error(data.message || "Upload failed");
        return;
      }
      onChange(data.publicId || data.secureUrl);
      toast.success("Image uploaded to Cloudinary");
    } catch {
      toast.error("Upload failed. Check Cloudinary configuration.");
    } finally {
      setUploading(false);
      if (inputRef.current) inputRef.current.value = "";
    }
  };

  return (
    <div className="space-y-2">
      <div className="flex items-center justify-between gap-2">
        <Label>{label}</Label>
        {value && (
          <button
            type="button"
            onClick={() => onChange("")}
            className="inline-flex items-center gap-1 text-2xs font-medium text-destructive hover:underline"
          >
            <Trash2 className="size-3" />
            Clear
          </button>
        )}
      </div>

      <div
        className={cn(
          "relative overflow-hidden rounded-xl border border-dashed border-line-strong bg-ivory",
          aspect === "landscape" ? "aspect-[16/9]" : "aspect-[3/4] max-w-[180px]"
        )}
      >
        {value ? (
          /* eslint-disable-next-line @next/next/no-img-element */
          <img
            src={buildImageUrl(value, 800)}
            alt={label}
            className="h-full w-full object-cover"
          />
        ) : (
          <button
            type="button"
            onClick={() => inputRef.current?.click()}
            className="flex h-full w-full flex-col items-center justify-center gap-2 p-4 text-center text-xs text-ink-muted hover:bg-sage/30"
          >
            {uploading ? (
              <Loader2 className="size-5 animate-spin text-bottle" />
            ) : (
              <ImagePlus className="size-5 text-bottle" />
            )}
            <span>{uploading ? "Uploading..." : "Click to upload"}</span>
          </button>
        )}
      </div>

      <div className="flex items-center gap-2">
        <Input
          value={value}
          onChange={(e) => onChange(e.target.value)}
          placeholder="Cloudinary public_id or https:// URL"
          className="h-9 text-xs"
        />
        <button
          type="button"
          disabled={uploading}
          onClick={() => inputRef.current?.click()}
          className="inline-flex h-9 shrink-0 items-center rounded-[12px] border border-line-strong bg-surface px-3 text-xs font-semibold text-charcoal hover:bg-sage/40 disabled:opacity-50"
        >
          {uploading ? "..." : "Upload"}
        </button>
      </div>
      {hint && <p className="text-2xs text-ink-muted">{hint}</p>}
      <input
        ref={inputRef}
        type="file"
        accept="image/jpeg,image/png,image/webp,image/avif"
        className="hidden"
        onChange={handleFile}
      />
    </div>
  );
}
