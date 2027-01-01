"use client";

import { useEffect, useState } from "react";
import { useRouter } from "next/navigation";
import {
  AlertTriangle,
  CheckCircle2,
  Database,
  Download,
  Lock,
  ShieldAlert,
  Trash2,
  X,
} from "lucide-react";
import { toast } from "sonner";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { useBuyNowStore } from "@/stores/useBuyNowStore";
import { useCartStore } from "@/stores/useCartStore";

interface CollectionCount {
  collectionName: string;
  label: string;
  count: number;
}

interface ResetLogRow {
  id: string;
  adminEmail: string;
  environment: string;
  databaseName: string;
  totalDeletedCount: number;
  backupRef: string;
  deleteUnusedMedia: boolean;
  mediaDeletedCount: number;
  mediaCleanupFailures: string[];
  outcome: "completed" | "failed" | "in_progress";
  errorMessage?: string;
  startedAt: string;
  completedAt?: string | null;
}

interface ResetOverviewPayload {
  environment: "development" | "staging" | "production";
  databaseName: string;
  productionResetEnabled: boolean;
  resetAllowedInEnvironment: boolean;
  disabledReason?: string;
  backupRequired: boolean;
  cloudinaryConfigured: boolean;
  resetInProgress: boolean;
  adminAccountCount: number;
  uploadedMediaCount: number;
  totalRecords: number;
  collections: CollectionCount[];
  protectedCollections: Array<{ key: string; label: string }>;
  recentResets: ResetLogRow[];
}

export function AdminDangerZone() {
  const router = useRouter();
  const clearCart = useCartStore((s) => s.clearCart);
  const clearBuyNow = useBuyNowStore((s) => s.clear);

  const [info, setInfo] = useState<ResetOverviewPayload | null>(null);
  const [loadingInfo, setLoadingInfo] = useState(true);
  const [modalOpen, setModalOpen] = useState(false);

  // Confirmation modal state
  const [confirmationPhrase, setConfirmationPhrase] = useState("");
  const [password, setPassword] = useState("");
  const [acknowledged, setAcknowledged] = useState(false);
  const [deleteUnusedMedia, setDeleteUnusedMedia] = useState(false);
  const [backupId, setBackupId] = useState("");
  const [backupChecksum, setBackupChecksum] = useState("");
  const [backingUp, setBackingUp] = useState(false);
  const [resetting, setResetting] = useState(false);
  const [idempotencyKey, setIdempotencyKey] = useState("");
  const [reloadTick, setReloadTick] = useState(0);

  useEffect(() => {
    let cancelled = false;
    fetch("/api/admin/system/database/reset-info", { cache: "no-store" })
      .then((res) => (res.ok ? res.json() : null))
      .then((json) => {
        if (!cancelled && json) setInfo(json);
      })
      .finally(() => {
        if (!cancelled) setLoadingInfo(false);
      });
    return () => {
      cancelled = true;
    };
  }, [reloadTick]);

  const openModal = () => {
    setConfirmationPhrase("");
    setPassword("");
    setAcknowledged(false);
    setDeleteUnusedMedia(false);
    setBackupId("");
    setBackupChecksum("");
    setIdempotencyKey(`reset-${crypto.randomUUID()}`);
    setReloadTick((t) => t + 1);
    setModalOpen(true);
  };

  const handleCreateBackup = async () => {
    setBackingUp(true);
    try {
      const res = await fetch("/api/admin/system/database/backup", {
        method: "POST",
      });
      const data = await res.json();
      if (!res.ok) {
        toast.error(data.message || "Could not generate backup");
        return;
      }

      setBackupId(data.backupId);
      setBackupChecksum(data.checksum);

      // Trigger downloadable JSON backup file for local safekeeping
      const blob = new Blob([JSON.stringify(data, null, 2)], {
        type: "application/json",
      });
      const url = URL.createObjectURL(blob);
      const a = document.createElement("a");
      a.href = url;
      a.download = `dekoy-backup-${data.backupId}.json`;
      document.body.appendChild(a);
      a.click();
      a.remove();
      URL.revokeObjectURL(url);

      toast.success(`Verified backup ${data.backupId} downloaded`);
    } catch {
      toast.error("Failed to download backup");
    } finally {
      setBackingUp(false);
    }
  };

  const phraseValid = confirmationPhrase === "RESET DATABASE";
  const backupSatisfied = !info?.backupRequired || Boolean(backupId);
  const envAllowed = info?.resetAllowedInEnvironment !== false;
  const canConfirmReset =
    envAllowed &&
    backupSatisfied &&
    phraseValid &&
    password.length >= 6 &&
    acknowledged &&
    !resetting;

  const handleExecuteReset = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!canConfirmReset) return;

    setResetting(true);
    try {
      const res = await fetch("/api/admin/system/database/reset", {
        method: "POST",
        headers: {
          "Content-Type": "application/json",
          "X-Requested-With": "DEKOY-Admin",
        },
        body: JSON.stringify({
          confirmationPhrase,
          password,
          acknowledged,
          deleteUnusedMedia,
          backupId,
          idempotencyKey,
        }),
      });
      const data = await res.json();
      if (!res.ok) {
        toast.error(data.message || "Database reset failed");
        return;
      }

      // Clear local storefront caches & obsolete client state
      clearCart();
      clearBuyNow();
      try {
        localStorage.removeItem("dekoy:recently-viewed");
        sessionStorage.removeItem("dekoy:last-order");
        if (data.storeEpoch) {
          localStorage.setItem("dekoy:store-epoch", String(data.storeEpoch));
        }
      } catch {
        // ignore storage errors
      }

      setPassword("");
      setModalOpen(false);
      toast.success("Database reset successfully. Your store is ready for a fresh start.");
      router.push("/admin");
      router.refresh();
    } catch {
      toast.error("Network error during database reset. Verify status before retrying.");
    } finally {
      setResetting(false);
    }
  };

  return (
    <div className="max-w-4xl space-y-6 pt-4">
      {/* Danger Zone Card */}
      <section className="rounded-2xl border-2 border-destructive/30 bg-surface p-6 space-y-4">
        <div className="flex items-start justify-between gap-4">
          <div className="space-y-1">
            <div className="flex items-center gap-2">
              <ShieldAlert className="size-5 text-destructive" />
              <h2 className="text-base font-bold text-destructive">Danger Zone</h2>
              {info && (
                <Badge
                  variant={info.environment === "production" ? "destructive" : "sand"}
                  className="uppercase"
                >
                  {info.environment}
                </Badge>
              )}
            </div>
            <p className="text-xs text-ink-muted">
              Irreversible administrative operations. Protected by password verification and audit
              logging.
            </p>
          </div>
        </div>

        <div className="flex flex-col gap-4 rounded-xl border border-destructive/25 bg-red-50/40 p-4 sm:flex-row sm:items-center sm:justify-between">
          <div className="space-y-1">
            <h3 className="text-sm font-semibold text-charcoal">Reset Database</h3>
            <p className="text-xs leading-relaxed text-ink-muted">
              Permanently delete all store data and start fresh. This action cannot be undone. Your
              admin account will be preserved.
            </p>
            {info && (
              <p className="text-[11px] text-ink-muted">
                Target DB: <strong className="font-mono text-charcoal">{info.databaseName}</strong>{" "}
                · {info.totalRecords.toLocaleString()} business record(s) across{" "}
                {info.collections.length} collections
              </p>
            )}
            {info && !info.resetAllowedInEnvironment && (
              <p className="pt-1 text-xs font-medium text-destructive">
                {info.disabledReason || "Database reset is disabled in this environment."}
              </p>
            )}
          </div>

          {info?.resetAllowedInEnvironment ? (
            <button
              type="button"
              disabled={loadingInfo}
              onClick={openModal}
              className="inline-flex h-11 shrink-0 items-center justify-center gap-2 rounded-full border-2 border-destructive bg-surface px-5 text-xs font-semibold text-destructive transition-colors duration-[180ms] hover:bg-destructive hover:text-white disabled:opacity-50"
            >
              <Trash2 className="size-3.5" />
              Reset Database
            </button>
          ) : (
            <span className="inline-flex h-10 shrink-0 items-center gap-1.5 rounded-full border border-line bg-surface px-4 text-xs font-semibold text-ink-muted">
              <Lock className="size-3.5" />
              Disabled
            </span>
          )}
        </div>
      </section>

      {/* Protected Reset Audit History */}
      {info && info.recentResets.length > 0 && (
        <section className="rounded-2xl border border-line bg-surface p-6 space-y-3">
          <div className="flex items-center gap-2">
            <Database className="size-4 text-bottle" />
            <h2 className="text-sm font-semibold text-charcoal">
              Database Reset Audit History (Protected)
            </h2>
          </div>
          <div className="overflow-x-auto">
            <table className="w-full text-left text-xs">
              <thead>
                <tr className="border-b border-line text-ink-muted">
                  <th className="py-2 pr-3">Date</th>
                  <th className="py-2 pr-3">Admin</th>
                  <th className="py-2 pr-3">Environment / DB</th>
                  <th className="py-2 pr-3 text-right">Deleted</th>
                  <th className="py-2 pr-3">Backup Ref</th>
                  <th className="py-2">Outcome</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-line">
                {info.recentResets.map((r) => (
                  <tr key={r.id}>
                    <td className="py-2 pr-3 whitespace-nowrap text-ink-muted">
                      {new Date(r.startedAt).toLocaleString("en-GB")}
                    </td>
                    <td className="py-2 pr-3 font-medium text-charcoal">{r.adminEmail}</td>
                    <td className="py-2 pr-3 font-mono text-[11px]">
                      {r.environment} / {r.databaseName}
                    </td>
                    <td className="py-2 pr-3 text-right font-semibold">
                      {r.totalDeletedCount.toLocaleString()}
                    </td>
                    <td className="py-2 pr-3 font-mono text-[11px] text-ink-muted">
                      {r.backupRef || "—"}
                    </td>
                    <td className="py-2">
                      <Badge variant={r.outcome === "completed" ? "sage" : "destructive"}>
                        {r.outcome}
                      </Badge>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </section>
      )}

      {/* Secure Reset Confirmation Modal */}
      {modalOpen && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-charcoal/60 p-4 backdrop-blur-[2px]">
          <form
            onSubmit={handleExecuteReset}
            className="max-h-[92svh] w-full max-w-2xl space-y-5 overflow-y-auto rounded-[20px] border border-destructive/30 bg-surface p-6 shadow-2xl"
          >
            {/* Header */}
            <div className="flex items-start justify-between gap-3 border-b border-line pb-4">
              <div className="flex items-start gap-3">
                <span className="flex size-10 shrink-0 items-center justify-center rounded-full bg-red-100 text-destructive">
                  <AlertTriangle className="size-5" />
                </span>
                <div>
                  <h2 className="text-lg font-bold text-destructive">
                    Permanently Reset Database
                  </h2>
                  <p className="text-xs text-ink-muted">
                    This will permanently erase all business records listed below. This cannot be
                    undone.
                  </p>
                </div>
              </div>
              <Button
                type="button"
                variant="ghost"
                size="icon-sm"
                onClick={() => setModalOpen(false)}
              >
                <X className="size-4" />
              </Button>
            </div>

            {/* Target Environment & DB Identifier (No Credentials) */}
            {info && (
              <div className="flex flex-wrap items-center justify-between gap-2 rounded-xl border border-line bg-ivory px-4 py-3 text-xs">
                <div>
                  <span className="text-ink-muted">Target Environment: </span>
                  <strong className="uppercase text-charcoal">{info.environment}</strong>
                </div>
                <div>
                  <span className="text-ink-muted">Database Identifier: </span>
                  <strong className="font-mono text-forest">{info.databaseName}</strong>
                </div>
              </div>
            )}

            {!envAllowed && (
              <div className="rounded-xl border border-destructive/40 bg-red-50 p-3.5 text-xs text-red-900">
                <strong>Production Reset Disabled:</strong> Server environment variable{" "}
                <code className="font-mono">ALLOW_PRODUCTION_DB_RESET=true</code> is required to
                enable database resets in production.
              </div>
            )}

            {/* Affected Collections & Actual Live Record Counts */}
            {info && (
              <div className="space-y-2">
                <div className="flex items-center justify-between text-xs">
                  <span className="font-semibold text-charcoal">
                    Records to be Permanently Deleted ({info.totalRecords.toLocaleString()} total)
                  </span>
                  <span className="text-[11px] text-bottle font-semibold">
                    Preserved: {info.adminAccountCount} Admin Account(s), Indexes &amp; Audit Logs
                  </span>
                </div>
                <div className="grid max-h-44 grid-cols-2 gap-1.5 overflow-y-auto rounded-xl border border-line bg-ivory p-3 text-xs">
                  {info.collections.map((c) => (
                    <div
                      key={c.collectionName}
                      className="flex items-center justify-between rounded-lg bg-surface px-2.5 py-1.5"
                    >
                      <span className="truncate pr-2 text-charcoal">{c.label}</span>
                      <span className="font-mono font-bold text-destructive">{c.count}</span>
                    </div>
                  ))}
                </div>
              </div>
            )}

            {/* Backup Before Reset */}
            <div className="rounded-xl border border-bottle/25 bg-sage/25 p-4 space-y-2.5">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <div>
                  <p className="text-xs font-semibold text-forest">
                    Pre-Reset Backup{" "}
                    {info?.backupRequired ? "(Required for Production)" : "(Recommended)"}
                  </p>
                  <p className="text-[11px] text-ink-muted">
                    Download a verifiable JSON snapshot with SHA-256 checksum before erasing data.
                  </p>
                </div>
                <Button
                  type="button"
                  variant="brand-outline"
                  size="pill-sm"
                  loading={backingUp}
                  onClick={handleCreateBackup}
                >
                  <Download className="size-3.5" />
                  Create &amp; Download Backup
                </Button>
              </div>
              {backupId && (
                <p className="flex items-center gap-1.5 text-xs font-semibold text-bottle">
                  <CheckCircle2 className="size-3.5" />
                  Verified Backup: <span className="font-mono">{backupId}</span> (SHA-256:{" "}
                  {backupChecksum.slice(0, 12)}…)
                </p>
              )}
            </div>

            {/* Optional Cloudinary Unused Media Cleanup (Unchecked by Default) */}
            <label className="flex items-start gap-2.5 rounded-xl border border-line bg-ivory p-3.5 text-xs text-charcoal">
              <input
                type="checkbox"
                checked={deleteUnusedMedia}
                onChange={(e) => setDeleteUnusedMedia(e.target.checked)}
                className="mt-0.5 accent-destructive"
              />
              <span>
                <strong>Also delete unused uploaded media files.</strong>
                <span className="block text-[11px] text-ink-muted">
                  Only removes verified DEKOY uploaded assets ({info?.uploadedMediaCount ?? 0}{" "}
                  tracked). Brand logos, system assets, and other folders are strictly preserved.
                </span>
              </span>
            </label>

            {/* Confirmation Phrase + Admin Password */}
            <div className="grid gap-4 sm:grid-cols-2">
              <div className="space-y-1.5">
                <Label htmlFor="reset-phrase">
                  Type <code className="font-mono font-bold text-destructive">RESET DATABASE</code>{" "}
                  to confirm *
                </Label>
                <Input
                  id="reset-phrase"
                  autoComplete="off"
                  value={confirmationPhrase}
                  onChange={(e) => setConfirmationPhrase(e.target.value)}
                  placeholder="RESET DATABASE"
                />
              </div>

              <div className="space-y-1.5">
                <Label htmlFor="reset-password" className="flex items-center gap-1">
                  <Lock className="size-3.5 text-ink-muted" />
                  Current Admin Password *
                </Label>
                <Input
                  id="reset-password"
                  type="password"
                  autoComplete="current-password"
                  required
                  value={password}
                  onChange={(e) => setPassword(e.target.value)}
                  placeholder="Enter your admin password"
                />
              </div>
            </div>

            {/* Mandatory Acknowledgement */}
            <label className="flex items-start gap-2.5 text-xs text-charcoal">
              <input
                type="checkbox"
                checked={acknowledged}
                onChange={(e) => setAcknowledged(e.target.checked)}
                className="mt-0.5 accent-destructive"
              />
              <span>
                I acknowledge that all store products, orders, inventory, financial records,
                shareholders, coupons, and hero slides in{" "}
                <strong className="font-mono">{info?.databaseName ?? "this database"}</strong> will
                be permanently deleted and cannot be undone.
              </span>
            </label>

            {/* Actions */}
            <div className="flex flex-wrap justify-end gap-3 border-t border-line pt-4">
              <Button
                type="button"
                variant="brand-outline"
                size="pill"
                disabled={resetting}
                onClick={() => setModalOpen(false)}
              >
                Cancel
              </Button>
              <Button
                type="submit"
                variant="destructive"
                size="pill"
                disabled={!canConfirmReset}
                loading={resetting}
              >
                <Trash2 className="size-4" />
                Permanently Reset Database
              </Button>
            </div>
          </form>
        </div>
      )}
    </div>
  );
}
