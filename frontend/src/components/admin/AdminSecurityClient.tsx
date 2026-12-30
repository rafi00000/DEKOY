"use client";

import { useCallback, useEffect, useState } from "react";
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

export function AdminSecurityClient({ adminEmail }: { adminEmail: string }) {
  const [currentPassword, setCurrentPassword] = useState("");
  const [newPassword, setNewPassword] = useState("");
  const [confirmPassword, setConfirmPassword] = useState("");
  const [saving, setSaving] = useState(false);

  const [logs, setLogs] = useState<AuditLogRow[]>([]);
  const [loadingLogs, setLoadingLogs] = useState(true);

  const [reloadTick, setReloadTick] = useState(0);

  useEffect(() => {
    let cancelled = false;
    fetch("/api/admin/audit-logs", { cache: "no-store" })
      .then((res) => (res.ok ? res.json() : null))
      .then((json) => {
        if (!cancelled && json) setLogs(json);
      })
      .finally(() => {
        if (!cancelled) setLoadingLogs(false);
      });
    return () => {
      cancelled = true;
    };
  }, [reloadTick]);

  const loadLogs = useCallback(async () => {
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
      const json = await res.json();
      if (!res.ok) {
        toast.error(json.message || "Failed to update password");
        return;
      }
      toast.success("Admin password updated successfully");
      setCurrentPassword("");
      setNewPassword("");
      setConfirmPassword("");
      await loadLogs();
    } finally {
      setSaving(false);
    }
  };

  return (
    <div className="space-y-8">
      <div>
        <p className="eyebrow eyebrow-tick mb-1.5">Security & Governance</p>
        <h1 className="section-heading text-3xl">Admin Settings</h1>
        <p className="mt-1 text-sm text-ink-muted">
          Signed in as <strong className="text-charcoal">{adminEmail}</strong>. All administrative
          mutations are logged server-side.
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

        <div className="space-y-1.5">
          <Label htmlFor="cur-pw">Current Password *</Label>
          <Input
            id="cur-pw"
            type="password"
            required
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
      <section className="rounded-2xl border border-line bg-surface p-6 space-y-4">
        <div className="flex items-center justify-between">
          <div className="flex items-center gap-2">
            <ShieldCheck className="size-4 text-bottle" />
            <h2 className="text-base font-semibold text-charcoal">
              System Audit History ({logs.length})
            </h2>
          </div>
          <Button type="button" variant="ghost" size="pill-sm" onClick={() => loadLogs()}>
            <RefreshCw className={`size-3.5 ${loadingLogs ? "animate-spin" : ""}`} />
            Refresh
          </Button>
        </div>

        <div className="overflow-x-auto">
          <table className="w-full text-left text-xs">
            <thead>
              <tr className="border-b border-line text-ink-muted">
                <th className="py-2.5 pr-3">Timestamp</th>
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
                    <td className="py-2.5 pr-3 whitespace-nowrap text-ink-muted">
                      {new Date(log.createdAt).toLocaleString("en-GB")}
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
      </section>
    </div>
  );
}
