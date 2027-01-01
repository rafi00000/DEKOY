"use client";

import { useState } from "react";
import { useRouter } from "next/navigation";
import {
  DndContext,
  PointerSensor,
  KeyboardSensor,
  closestCenter,
  useSensor,
  useSensors,
  type DragEndEvent,
} from "@dnd-kit/core";
import {
  SortableContext,
  arrayMove,
  sortableKeyboardCoordinates,
  useSortable,
  verticalListSortingStrategy,
} from "@dnd-kit/sortable";
import { CSS } from "@dnd-kit/utilities";
import {
  ArrowDown,
  ArrowUp,
  Edit3,
  GripVertical,
  Plus,
  Trash2,
} from "lucide-react";
import { toast } from "sonner";
import { buildImageUrl } from "@/lib/imageLoader";
import { HeroSlideEditor } from "@/components/admin/HeroSlideEditor";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Switch } from "@/components/ui/switch";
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
import type { HeroSettingsDTO, HeroSlideDTO } from "@/types/storefront";

function getSlideStatusBadge(slide: HeroSlideDTO) {
  if (!slide.isActive) return { label: "Inactive", variant: "outline" as const };
  if (slide.publicationStatus === "draft")
    return { label: "Draft", variant: "sand" as const };

  const now = Date.now();
  if (slide.startsAt && new Date(slide.startsAt).getTime() > now) {
    return { label: "Scheduled", variant: "sage" as const };
  }
  if (slide.endsAt && new Date(slide.endsAt).getTime() <= now) {
    return { label: "Expired", variant: "outline" as const };
  }
  return { label: "Published", variant: "default" as const };
}

function SortableSlideRow({
  slide,
  index,
  total,
  onMove,
  onEdit,
  onToggleActive,
  onRequestDelete,
}: {
  slide: HeroSlideDTO;
  index: number;
  total: number;
  onMove: (index: number, dir: -1 | 1) => void;
  onEdit: (slide: HeroSlideDTO) => void;
  onToggleActive: (slide: HeroSlideDTO) => void;
  onRequestDelete: (slide: HeroSlideDTO) => void;
}) {
  const { attributes, listeners, setNodeRef, transform, transition } = useSortable({
    id: slide.id,
  });
  const style = {
    transform: CSS.Transform.toString(transform),
    transition,
  };
  const status = getSlideStatusBadge(slide);

  return (
    <div
      ref={setNodeRef}
      style={style}
      className="flex flex-col gap-4 rounded-2xl border border-line bg-surface p-4 sm:flex-row sm:items-center sm:justify-between"
    >
      <div className="flex items-center gap-3.5 min-w-0">
        <button
          type="button"
          aria-label={`Drag to reorder ${slide.internalName}`}
          {...attributes}
          {...listeners}
          className="cursor-grab rounded-lg p-1.5 text-ink-muted hover:bg-subtle active:cursor-grabbing"
        >
          <GripVertical className="size-4" />
        </button>

        <div className="relative h-14 w-24 shrink-0 overflow-hidden rounded-lg bg-subtle">
          {/* eslint-disable-next-line @next/next/no-img-element */}
          <img
            src={buildImageUrl(slide.desktopImage, 320)}
            alt={slide.imageAlt}
            className="h-full w-full object-cover"
          />
        </div>

        <div className="min-w-0">
          <div className="flex flex-wrap items-center gap-2">
            <p className="truncate text-sm font-semibold text-charcoal">
              {slide.internalName}
            </p>
            <Badge variant={status.variant}>{status.label}</Badge>
          </div>
          <p className="mt-0.5 truncate text-xs text-ink-muted">
            {slide.heading.replace(/\n/g, " ")}
          </p>
        </div>
      </div>

      <div className="flex flex-wrap items-center gap-2 self-end sm:self-auto">
        <Switch
          aria-label={`Toggle ${slide.internalName} active`}
          checked={slide.isActive}
          onCheckedChange={() => onToggleActive(slide)}
        />
        <Button
          type="button"
          variant="outline"
          size="icon-sm"
          disabled={index === 0}
          aria-label={`Move ${slide.internalName} up`}
          onClick={() => onMove(index, -1)}
        >
          <ArrowUp className="size-3.5" />
        </Button>
        <Button
          type="button"
          variant="outline"
          size="icon-sm"
          disabled={index === total - 1}
          aria-label={`Move ${slide.internalName} down`}
          onClick={() => onMove(index, 1)}
        >
          <ArrowDown className="size-3.5" />
        </Button>
        <Button
          type="button"
          variant="brand-outline"
          size="pill-sm"
          onClick={() => onEdit(slide)}
        >
          <Edit3 className="size-3.5" />
          Edit
        </Button>
        <Button
          type="button"
          variant="ghost"
          size="icon-sm"
          aria-label={`Delete ${slide.internalName}`}
          onClick={() => onRequestDelete(slide)}
          className="text-destructive hover:bg-destructive/10"
        >
          <Trash2 className="size-4" />
        </Button>
      </div>
    </div>
  );
}

export function AdminHeroManager({
  initialSlides,
  initialSettings,
}: {
  initialSlides: HeroSlideDTO[];
  initialSettings: HeroSettingsDTO;
}) {
  const router = useRouter();
  const [slides, setSlides] = useState<HeroSlideDTO[]>(initialSlides);
  const [settings, setSettings] = useState<HeroSettingsDTO>(initialSettings);
  const [editing, setEditing] = useState<HeroSlideDTO | "new" | null>(null);
  const [deleteTarget, setDeleteTarget] = useState<HeroSlideDTO | null>(null);
  const [savingSettings, setSavingSettings] = useState(false);

  const sensors = useSensors(
    useSensor(PointerSensor),
    useSensor(KeyboardSensor, { coordinateGetter: sortableKeyboardCoordinates })
  );

  const refreshFromServer = async () => {
    const res = await fetch("/api/admin/hero/slides", { cache: "no-store" });
    if (res.ok) {
      const data = await res.json();
      setSlides(data.slides);
      setSettings(data.settings);
    }
    router.refresh();
  };

  const persistOrder = async (nextSlides: HeroSlideDTO[]) => {
    setSlides(nextSlides);
    const res = await fetch("/api/admin/hero/slides/reorder", {
      method: "PATCH",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ orderedIds: nextSlides.map((s) => s.id) }),
    });
    if (!res.ok) {
      toast.error("Failed to save slide order");
      await refreshFromServer();
      return;
    }
    toast.success("Slide order updated");
  };

  const handleDragEnd = (event: DragEndEvent) => {
    const { active, over } = event;
    if (!over || active.id === over.id) return;
    const oldIdx = slides.findIndex((s) => s.id === active.id);
    const newIdx = slides.findIndex((s) => s.id === over.id);
    if (oldIdx === -1 || newIdx === -1) return;
    persistOrder(arrayMove(slides, oldIdx, newIdx));
  };

  const handleMove = (index: number, dir: -1 | 1) => {
    const target = index + dir;
    if (target < 0 || target >= slides.length) return;
    persistOrder(arrayMove(slides, index, target));
  };

  const handleToggleActive = async (slide: HeroSlideDTO) => {
    const res = await fetch(`/api/admin/hero/slides/${slide.id}`, {
      method: "PATCH",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ isActive: !slide.isActive }),
    });
    if (!res.ok) {
      toast.error("Could not update slide");
      return;
    }
    toast.success(slide.isActive ? "Slide disabled" : "Slide enabled");
    await refreshFromServer();
  };

  const handleDelete = async () => {
    if (!deleteTarget) return;
    const res = await fetch(`/api/admin/hero/slides/${deleteTarget.id}`, {
      method: "DELETE",
    });
    setDeleteTarget(null);
    if (!res.ok) {
      toast.error("Failed to delete slide");
      return;
    }
    toast.success("Slide deleted");
    await refreshFromServer();
  };

  const saveGlobalSettings = async () => {
    const interval = Number(settings.autoplayIntervalMs);
    if (!Number.isFinite(interval) || interval < 4000 || interval > 12000) {
      toast.error("Autoplay interval must be between 4000 and 12000 ms.");
      return;
    }
    setSavingSettings(true);
    try {
      const res = await fetch("/api/admin/hero/settings", {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ ...settings, autoplayIntervalMs: Math.round(interval) }),
      });
      if (!res.ok) {
        const err = await res.json().catch(() => null);
        toast.error(err?.message || "Failed to save global hero settings");
        return;
      }
      toast.success("Hero settings updated");
      router.refresh();
    } finally {
      setSavingSettings(false);
    }
  };

  if (editing) {
    return (
      <HeroSlideEditor
        slide={editing === "new" ? null : editing}
        settings={settings}
        onSaved={async () => {
          setEditing(null);
          await refreshFromServer();
        }}
        onCancel={() => setEditing(null)}
      />
    );
  }

  return (
    <div className="space-y-8">
      <div className="flex flex-col gap-4 sm:flex-row sm:items-center sm:justify-between">
        <div>
          <p className="eyebrow eyebrow-tick mb-1.5">Storefront Campaign</p>
          <h1 className="section-heading text-3xl">Dynamic Hero Manager</h1>
        </div>
        <Button type="button" variant="brand" size="pill" onClick={() => setEditing("new")}>
          <Plus className="size-4" />
          New Slide
        </Button>
      </div>

      {/* Global Hero Settings */}
      <section className="rounded-2xl border border-line bg-surface p-5 sm:p-6">
        <div className="flex flex-col gap-5 lg:flex-row lg:items-end lg:justify-between">
          <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-4 flex-1">
            <div className="space-y-1.5">
              <Label htmlFor="heroLayout">Hero Layout</Label>
              <select
                id="heroLayout"
                value={settings.layout ?? "split"}
                onChange={(e) =>
                  setSettings({
                    ...settings,
                    layout: e.target.value as "split" | "full",
                  })
                }
                className="flex h-11 w-full rounded-[10px] border border-line-strong bg-surface px-3 text-sm"
              >
                <option value="split">Editorial Split (Default)</option>
                <option value="full">Full-Width Image</option>
              </select>
            </div>

            <div className="flex items-center justify-between gap-3 rounded-xl border border-line bg-ivory px-4 py-3">
              <div>
                <p className="text-xs font-semibold text-charcoal">Hero Enabled</p>
                <p className="text-2xs text-ink-muted">Off hides hero section</p>
              </div>
              <Switch
                checked={settings.isEnabled}
                onCheckedChange={(isEnabled) => setSettings({ ...settings, isEnabled })}
              />
            </div>

            <div className="flex items-center justify-between gap-3 rounded-xl border border-line bg-ivory px-4 py-3">
              <div>
                <p className="text-xs font-semibold text-charcoal">Desktop Autoplay</p>
                <p className="text-2xs text-ink-muted">Disabled on mobile</p>
              </div>
              <Switch
                checked={settings.autoplayEnabled}
                onCheckedChange={(autoplayEnabled) =>
                  setSettings({ ...settings, autoplayEnabled })
                }
              />
            </div>

            <div className="space-y-1.5">
              <Label htmlFor="autoplayInterval">Interval (ms, 4000–12000)</Label>
              <Input
                id="autoplayInterval"
                type="number"
                min={4000}
                max={12000}
                step={500}
                value={settings.autoplayIntervalMs}
                onChange={(e) =>
                  setSettings({
                    ...settings,
                    autoplayIntervalMs: Number(e.target.value),
                  })
                }
              />
            </div>
          </div>

          <Button
            type="button"
            disabled={savingSettings}
            variant="brand-outline"
            size="pill"
            onClick={saveGlobalSettings}
          >
            {savingSettings ? "Saving..." : "Save Settings"}
          </Button>
        </div>
      </section>

      {/* Slides List */}
      <section className="space-y-3">
        {slides.length === 0 ? (
          <div className="rounded-2xl border border-dashed border-line-strong bg-surface p-10 text-center">
            <p className="text-sm text-ink-muted">
              No hero slides yet. Create your first campaign slide.
            </p>
          </div>
        ) : (
          <DndContext
            sensors={sensors}
            collisionDetection={closestCenter}
            onDragEnd={handleDragEnd}
          >
            <SortableContext
              items={slides.map((s) => s.id)}
              strategy={verticalListSortingStrategy}
            >
              <div className="space-y-3">
                {slides.map((slide, index) => (
                  <SortableSlideRow
                    key={slide.id}
                    slide={slide}
                    index={index}
                    total={slides.length}
                    onMove={handleMove}
                    onEdit={(s) => setEditing(s)}
                    onToggleActive={handleToggleActive}
                    onRequestDelete={(s) => setDeleteTarget(s)}
                  />
                ))}
              </div>
            </SortableContext>
          </DndContext>
        )}
      </section>

      <AlertDialog
        open={Boolean(deleteTarget)}
        onOpenChange={(open) => !open && setDeleteTarget(null)}
      >
        <AlertDialogContent>
          <AlertDialogHeader>
            <AlertDialogTitle>Delete hero slide?</AlertDialogTitle>
            <AlertDialogDescription>
              This will permanently remove &ldquo;{deleteTarget?.internalName}&rdquo; from MongoDB and update the storefront immediately.
            </AlertDialogDescription>
          </AlertDialogHeader>
          <AlertDialogFooter>
            <AlertDialogCancel>Cancel</AlertDialogCancel>
            <AlertDialogAction onClick={handleDelete}>Delete Slide</AlertDialogAction>
          </AlertDialogFooter>
        </AlertDialogContent>
      </AlertDialog>
    </div>
  );
}
