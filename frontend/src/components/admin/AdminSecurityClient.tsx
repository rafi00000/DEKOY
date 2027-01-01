"use client";

import { useCallback, useEffect, useState } from "react";
import { signOut } from "next-auth/react";
import { KeyRound, RefreshCw, ShieldCheck } from "lucide-react";
import { toast } from "sonner";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";

interface AuditLogRow {
  id: string;
  entityType: string;
  entityId: string;
  action: string;
  actorEmail: string;
  summary: string;
  createdAt: string;
}

const PAGE_LIMIT = 25;

function formatDhakaTimestamp(iso: string): string {
  try {
    return new Intl.DateTimeFormat("en-GB", {
      day: "2-digit",
      month: "2-digit",
      year: "numeric",
      hour: "2-digit",
      minute: "2-digit",
      second: "2-digit",
      hour12: false,
      timeZone: "Asia/Dhaka",
    }).format(new Date(iso));
  } catch {
    return iso;
  }
}

export function AdminSecurityClient({ adminEmail }: { adminEmail: string }) {
  const [currentPassword, setCurrentPassword] = useState("");
  const [newPassword, setNewPassword] = useState("");
  const [confirmPassword, setConfirmPassword] = useState("");
  const [saving, setSaving] = useState(false);

  const [logs, setLogs] = useState<AuditLogRow[]>([]);
  const [total, setTotal] = useState(0);
  const [page, setPage] = useState(1);
  const [moduleFilter, setModuleFilter] = useState("");
  const [loadingLogs, setLoadingLogs] = useState(true);
  const [logError, setLogError] = useState("");
  const [reloadTick, setReloadTick] = useState(0);

  useEffect(() => {
    let cancelled = false;
    const params = new URLSearchParams({
      page: String(page),
      limit: String(PAGE_LIMIT),
    });
    if (moduleFilter) params.set("entityType", moduleFilter);

    fetch(`/api/admin/audit-logs?${params.toString()}`, { cache: "no-store" })
      .then(async (res) => {
        if (!res.ok) throw new Error(`HTTP ${res.status}`);
        return res.json();
      })
      .then((json) => {
        if (cancelled || !json) return;
        if (Array.isArray(json)) {
          setLogs(json);
          setTotal(json.length);
        } else {
          setLogs(Array.isArray(json.logs) ? json.logs : []);
          setTotal(typeof json.total === "number" ? json.total : 0);
        }
        setLogError("");
      })
      .catch(() => {
        if (!cancelled) setLogError("Could not load audit history.");
      })
      .finally(() => {
        if (!cancelled) setLoadingLogs(false);
      });
    return () => {
      cancelled = true;
    };
  }, [reloadTick, page, moduleFilter]);

  const loadLogs = useCallback(() => {
    setLoadingLogs(true);
    setReloadTick((t) => t + 1);
  }, []);

  const handlePasswordChange = async (e: React.FormEvent) => {
    e.preventDefault();
    if (newPassword.length < 8) {
      toast.error("New password must be at least 8 characters");
      return;
    }
    if (newPassword !== confirmPassword) {
      toast.error("Passwords do not match");
      return;
    }

    setSaving(true);
    try {
      const res = await fetch("/api/admin/change-password", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ currentPassword, newPassword }),
      });
      const json = await res.json().catch(() => ({}));
      if (!res.ok) {
        toast.error(json.message || "Failed to update password");
        return;
      }
      setCurrentPassword("");
      setNewPassword("");
      setConfirmPassword("");
      toast.success("Password updated. Previous sessions revoked — please sign in again.");
      await signOut({ callbackUrl: "/admin/login?reason=session-expired" });
    } finally {
      setSaving(false);
    }
  };

  const totalPages = Math.max(1, Math.ceil(total / PAGE_LIMIT));

  return (
    <div className="space-y-8">
      <div>
        <p className="eyebrow eyebrow-tick mb-1.5">Security &amp; Governance</p>
        <h1 className="section-heading text-3xl">Admin Settings</h1>
        <p className="mt-1 text-sm text-ink-muted">
          Signed in as <strong className="text-charcoal">{adminEmail}</strong>. All administrative
          mutations are logged server-side (Asia/Dhaka).
        </p>
      </div>

      {/* Password Update */}
      <form
        onSubmit={handlePasswordChange}
        className="max-w-xl space-y-4 rounded-2xl border border-line bg-surface p-6"
      >
        <div className="flex items-center gap-2 text-charcoal">
          <KeyRound className="size-4 text-bottle" />
          <h2 className="text-base font-semibold">Change Admin Password</h2>
        </div>
        <p className="text-xs text-ink-muted">
          Updating your password immediately revokes all existing admin sessions. You will be signed
          out to re-authenticate with the new password.
        </p>

        <div className="space-y-1.5">
          <Label htmlFor="cur-pw">Current Password *</Label>
          <Input
            id="cur-pw"
            type="password"
            required
            autoComplete="current-password"
            value={currentPassword}
            onChange={(e) => setCurrentPassword(e.target.value)}
          />
        </div>
        <div className="grid gap-4 sm:grid-cols-2">
          <div className="space-y-1.5">
            <Label htmlFor="new-pw">New Password (min 8 chars) *</Label>
            <Input
              id="new-pw"
              type="password"
              required
              minLength={8}
              maxLength={72}
              autoComplete="new-password"
              value={newPassword}
              onChange={(e) => setNewPassword(e.target.value)}
            />
          </div>
          <div className="space-y-1.5">
            <Label htmlFor="cnf-pw">Confirm New Password *</Label>
            <Input
              id="cnf-pw"
              type="password"
              required
              minLength={8}
              maxLength={72}
              autoComplete="new-password"
              value={confirmPassword}
              onChange={(e) => setConfirmPassword(e.target.value)}
            />
          </div>
        </div>
        <Button type="submit" disabled={saving} variant="brand" size="pill-sm">
          {saving ? "Updating..." : "Update Password"}
        </Button>
      </form>

      {/* Audit History */}
      <section className="space-y-4 rounded-2xl border border-line bg-surface p-6">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div className="flex items-center gap-2">
            <ShieldCheck className="size-4 text-bottle" />
            <h2 className="text-base font-semibold text-charcoal">
              System Audit History ({total.toLocaleString()})
            </h2>
          </div>
          <div className="flex items-center gap-2">
            <select
              aria-label="Filter by module"
              value={moduleFilter}
              onChange={(e) => {
                setModuleFilter(e.target.value);
                setPage(1);
                setLoadingLogs(true);
              }}
              className="h-9 rounded-full border border-line-strong bg-surface px-3 text-xs"
            >
              <option value="">All modules</option>
              <option value="product">Products</option>
              <option value="category">Categories</option>
              <option value="collection">Collections</option>
              <option value="order">Orders</option>
              <option value="finance">Finance</option>
              <option value="settings">Settings / CMS</option>
              <option value="hero">Hero</option>
              <option value="coupon">Coupons</option>
              <option value="admin">Admin</option>
              <option value="system">System</option>
            </select>
            <Button type="button" variant="ghost" size="pill-sm" onClick={loadLogs}>
              <RefreshCw className={`size-3.5 ${loadingLogs ? "animate-spin" : ""}`} />
              Refresh
            </Button>
          </div>
        </div>

        {logError && (
          <p role="alert" className="text-xs font-medium text-destructive">
            {logError}
          </p>
        )}

        <div className="overflow-x-auto">
          <table className="w-full text-left text-xs">
            <thead>
              <tr className="border-b border-line text-ink-muted">
                <th className="py-2.5 pr-3">Timestamp (BDT / Dhaka)</th>
                <th className="py-2.5 pr-3">Module</th>
                <th className="py-2.5 pr-3">Action</th>
                <th className="py-2.5 pr-3">Summary</th>
                <th className="py-2.5">Actor</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-line">
              {logs.length === 0 ? (
                <tr>
                  <td colSpan={5} className="py-8 text-center text-ink-muted">
                    {loadingLogs ? "Loading audit logs..." : "No audit entries recorded yet."}
                  </td>
                </tr>
              ) : (
                logs.map((log) => (
                  <tr key={log.id}>
                    <td className="whitespace-nowrap py-2.5 pr-3 font-mono text-[11px] text-ink-muted">
                      {formatDhakaTimestamp(log.createdAt)}
                    </td>
                    <td className="py-2.5 pr-3">
                      <Badge variant="sage">{log.entityType}</Badge>
                    </td>
                    <td className="py-2.5 pr-3 font-mono text-[11px]">{log.action}</td>
                    <td className="py-2.5 pr-3 text-charcoal">{log.summary}</td>
                    <td className="py-2.5 text-ink-muted">{log.actorEmail}</td>
                  </tr>
                ))
              )}
            </tbody>
          </table>
        </div>

        {totalPages > 1 && (
          <div className="flex items-center justify-between border-t border-line pt-3 text-xs text-ink-muted">
            <span>
              Page {page} of {totalPages}
            </span>
            <div className="flex items-center gap-2">
              <Button
                type="button"
                variant="outline"
                size="sm"
                disabled={page <= 1 || loadingLogs}
                onClick={() => {
                  setLoadingLogs(true);
                  setPage((p) => Math.max(1, p - 1));
                }}
              >
                Previous
              </Button>
              <Button
                type="button"
                variant="outline"
                size="sm"
                disabled={page >= totalPages || loadingLogs}
                onClick={() => {
                  setLoadingLogs(true);
                  setPage((p) => Math.min(totalPages, p + 1));
                }}
              >
                Next
              </Button>
            </div>
          </div>
        )}
      </section>
    </div>
  );
}
