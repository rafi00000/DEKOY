"use client";

import { useEffect, useState } from "react";
import {
  CheckCircle2,
  Eye,
  Loader2,
  Search,
  ShieldBan,
  ShieldCheck,
  UserCheck,
  Users,
  X,
} from "lucide-react";
import { toast } from "sonner";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { formatMoney } from "@/lib/money";
import type { AdminCustomerRowDTO } from "@/types/customer";

interface CustomerDetailPayload {
  customer: AdminCustomerRowDTO & { anonymizedAt?: string | null };
  metrics: {
    orderCount: number;
    deliveredCount: number;
    completedValueMinor: number;
    returnCount: number;
    totalRefundedMinor: number;
  };
  orders: Array<{
    id: string;
    orderNumber: string;
    status: string;
    paymentStatus: string;
    returnStatus: string;
    totalMinor: number;
    refundMinor: number;
    itemCount: number;
    createdAt: string;
  }>;
  returns: Array<{
    id: string;
    returnNumber: string;
    orderNumber: string;
    type: string;
    status: string;
    reason: string;
    refundAmountMinor: number;
    createdAt: string;
  }>;
}

export function AdminCustomersManager({
  initialCustomers,
  initialTotal,
}: {
  initialCustomers: AdminCustomerRowDTO[];
  initialTotal: number;
}) {
  const [customers, setCustomers] = useState<AdminCustomerRowDTO[]>(initialCustomers);
  const [total, setTotal] = useState(initialTotal);
  const [query, setQuery] = useState("");
  const [statusFilter, setStatusFilter] = useState("all");
  const [verifiedFilter, setVerifiedFilter] = useState("all");
  const [page, setPage] = useState(1);
  const [totalPages, setTotalPages] = useState(Math.max(1, Math.ceil(initialTotal / 20)));
  const [loading, setLoading] = useState(false);
  const [reloadTick, setReloadTick] = useState(0);

  const [detail, setDetail] = useState<CustomerDetailPayload | null>(null);
  const [detailLoading, setDetailLoading] = useState(false);
  const [updatingStatus, setUpdatingStatus] = useState(false);

  useEffect(() => {
    if (reloadTick === 0 && !query && statusFilter === "all" && verifiedFilter === "all" && page === 1) {
      return;
    }
    let cancelled = false;
    const params = new URLSearchParams({
      page: String(page),
      limit: "20",
      status: statusFilter,
      verified: verifiedFilter,
    });
    if (query.trim()) params.set("q", query.trim());

    fetch(`/api/admin/customers?${params.toString()}`, { cache: "no-store" })
      .then((res) => (res.ok ? res.json() : null))
      .then((data) => {
        if (cancelled || !data) return;
        setCustomers(data.customers || []);
        setTotal(data.total || 0);
        setTotalPages(data.totalPages || 1);
        setLoading(false);
      })
      .catch(() => {
        if (!cancelled) setLoading(false);
      });

    return () => {
      cancelled = true;
    };
  }, [query, statusFilter, verifiedFilter, page, reloadTick]);

  const openCustomerDetail = async (id: string) => {
    setDetailLoading(true);
    try {
      const res = await fetch(`/api/admin/customers/${encodeURIComponent(id)}`, {
        cache: "no-store",
      });
      if (!res.ok) {
        toast.error("Could not load customer details.");
        return;
      }
      const data = (await res.json()) as CustomerDetailPayload;
      setDetail(data);
    } catch {
      toast.error("Network error.");
    } finally {
      setDetailLoading(false);
    }
  };

  const handleToggleSuspend = async (cust: AdminCustomerRowDTO) => {
    const nextStatus = cust.status === "suspended" ? "active" : "suspended";
    const reason =
      nextStatus === "suspended"
        ? window.prompt(
            `Suspend ${cust.fullName}? Existing orders and history will be preserved, and active sessions will be revoked. Enter reason:`,
            "Policy violation / suspicious activity"
          )
        : "";
    if (nextStatus === "suspended" && reason === null) return;

    setUpdatingStatus(true);
    try {
      const res = await fetch(
        `/api/admin/customers/${encodeURIComponent(cust.id)}/status`,
        {
          method: "PATCH",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({ status: nextStatus, reason: reason || "" }),
        }
      );
      const data = await res.json();
      if (!res.ok) {
        toast.error(data.message || "Could not update customer status.");
        return;
      }
      toast.success(
        nextStatus === "suspended"
          ? `${cust.fullName} has been suspended.`
          : `${cust.fullName} has been reactivated.`
      );
      setLoading(true);
      setReloadTick((t) => t + 1);
      if (detail?.customer.id === cust.id) {
        void openCustomerDetail(cust.id);
      }
    } catch {
      toast.error("Network error.");
    } finally {
      setUpdatingStatus(false);
    }
  };

  return (
    <div className="space-y-6">
      <div>
        <p className="eyebrow eyebrow-tick mb-1.5">Customer Directory</p>
        <h1 className="section-heading text-3xl">Customers ({total})</h1>
        <p className="mt-1 text-sm text-ink-muted">
          Registered customer accounts, verification status, purchase history, and account controls.
        </p>
      </div>

      {/* Filters */}
      <div className="grid gap-3 sm:grid-cols-4">
        <div className="relative sm:col-span-2">
          <Search className="absolute top-1/2 left-3 size-3.5 -translate-y-1/2 text-ink-muted" />
          <Input
            value={query}
            onChange={(e) => {
              setQuery(e.target.value);
              setPage(1);
              setLoading(true);
            }}
            placeholder="Search by name, email, mobile, or customer ID..."
            className="pl-9"
          />
        </div>
        <select
          value={statusFilter}
          onChange={(e) => {
            setStatusFilter(e.target.value);
            setPage(1);
            setLoading(true);
          }}
          className="flex h-11 rounded-[10px] border border-line-strong bg-surface px-3 text-xs font-medium text-charcoal"
        >
          <option value="all">Status: All</option>
          <option value="active">Active</option>
          <option value="suspended">Suspended</option>
          <option value="deleted">Deleted</option>
        </select>
        <select
          value={verifiedFilter}
          onChange={(e) => {
            setVerifiedFilter(e.target.value);
            setPage(1);
            setLoading(true);
          }}
          className="flex h-11 rounded-[10px] border border-line-strong bg-surface px-3 text-xs font-medium text-charcoal"
        >
          <option value="all">Email: All</option>
          <option value="verified">Verified</option>
          <option value="unverified">Unverified</option>
        </select>
      </div>

      {/* Table */}
      <div className="overflow-x-auto rounded-2xl border border-line bg-surface">
        <table className="w-full text-left text-xs">
          <thead>
            <tr className="border-b border-line bg-ivory/70 text-[11px] font-semibold uppercase tracking-wider text-ink-muted">
              <th className="px-4 py-3">Customer</th>
              <th className="px-4 py-3">Contact</th>
              <th className="px-4 py-3">Verification</th>
              <th className="px-4 py-3">Status</th>
              <th className="px-4 py-3 text-right">Orders</th>
              <th className="px-4 py-3 text-right">Completed Spend</th>
              <th className="px-4 py-3">Registered</th>
              <th className="px-4 py-3 text-right">Action</th>
            </tr>
          </thead>
          <tbody className="divide-y divide-line">
            {loading ? (
              <tr>
                <td colSpan={8} className="px-4 py-12 text-center text-ink-muted">
                  <Loader2 className="mx-auto size-5 animate-spin text-bottle" />
                </td>
              </tr>
            ) : customers.length === 0 ? (
              <tr>
                <td colSpan={8} className="px-4 py-12 text-center text-ink-muted">
                  <Users className="mx-auto mb-2 size-6 text-line-strong" />
                  No registered customers found.
                </td>
              </tr>
            ) : (
              customers.map((c) => (
                <tr key={c.id} className="hover:bg-ivory/40">
                  <td className="px-4 py-3">
                    <div className="flex items-center gap-2.5">
                      <span className="flex size-8 shrink-0 items-center justify-center rounded-full bg-sage text-[11px] font-bold text-forest">
                        {c.initials}
                      </span>
                      <div>
                        <p className="font-semibold text-charcoal">{c.fullName}</p>
                        <p className="font-mono text-[11px] text-ink-muted">{c.customerCode}</p>
                      </div>
                    </div>
                  </td>
                  <td className="px-4 py-3">
                    <p className="text-charcoal">{c.email || "—"}</p>
                    <p className="text-ink-muted">{c.phone || "—"}</p>
                  </td>
                  <td className="px-4 py-3">
                    {c.emailVerified ? (
                      <Badge variant="default">Verified</Badge>
                    ) : (
                      <Badge variant="sand">Unverified</Badge>
                    )}
                  </td>
                  <td className="px-4 py-3">
                    <Badge
                      variant={
                        c.status === "active"
                          ? "sage"
                          : c.status === "suspended"
                            ? "destructive"
                            : "outline"
                      }
                      className="capitalize"
                    >
                      {c.status}
                    </Badge>
                  </td>
                  <td className="px-4 py-3 text-right font-semibold text-charcoal">
                    {c.orderCount}
                  </td>
                  <td className="px-4 py-3 text-right font-semibold text-bottle">
                    {formatMoney(c.completedValueMinor)}
                  </td>
                  <td className="px-4 py-3 text-ink-muted">
                    {c.createdAt
                      ? new Date(c.createdAt).toLocaleDateString("en-GB", {
                          day: "2-digit",
                          month: "short",
                          year: "numeric",
                          timeZone: "Asia/Dhaka",
                        })
                      : "—"}
                  </td>
                  <td className="px-4 py-3 text-right">
                    <Button
                      type="button"
                      variant="brand-outline"
                      size="pill-sm"
                      onClick={() => openCustomerDetail(c.id)}
                    >
                      <Eye className="size-3.5" />
                      View
                    </Button>
                  </td>
                </tr>
              ))
            )}
          </tbody>
        </table>
      </div>

      {totalPages > 1 && (
        <div className="flex items-center justify-between text-xs text-ink-muted">
          <span>
            Page {page} of {totalPages}
          </span>
          <div className="flex gap-2">
            <Button
              type="button"
              variant="brand-outline"
              size="pill-sm"
              disabled={page <= 1}
              onClick={() => {
                setPage((p) => p - 1);
                setLoading(true);
              }}
            >
              Prev
            </Button>
            <Button
              type="button"
              variant="brand-outline"
              size="pill-sm"
              disabled={page >= totalPages}
              onClick={() => {
                setPage((p) => p + 1);
                setLoading(true);
              }}
            >
              Next
            </Button>
          </div>
        </div>
      )}

      {/* Customer Detail Drawer */}
      {(detail || detailLoading) && (
        <div className="fixed inset-0 z-50 flex items-center justify-end bg-charcoal/45 backdrop-blur-[2px]">
          <div className="flex h-full w-full max-w-2xl flex-col bg-ivory shadow-2xl">
            <div className="flex items-center justify-between border-b border-line bg-surface px-6 py-4">
              <div className="flex items-center gap-3">
                <span className="flex size-10 items-center justify-center rounded-full bg-bottle text-sm font-bold text-white">
                  {detail?.customer.initials || "DK"}
                </span>
                <div>
                  <h2 className="text-base font-bold text-charcoal">
                    {detail?.customer.fullName || "Loading..."}
                  </h2>
                  <p className="text-xs text-ink-muted">
                    {detail?.customer.customerCode} · {detail?.customer.email || "Anonymized"}
                  </p>
                </div>
              </div>
              <Button
                type="button"
                variant="ghost"
                size="icon-sm"
                onClick={() => setDetail(null)}
              >
                <X className="size-4" />
              </Button>
            </div>

            {detailLoading || !detail ? (
              <div className="flex flex-1 items-center justify-center">
                <Loader2 className="size-5 animate-spin text-bottle" />
              </div>
            ) : (
              <div className="flex-1 space-y-5 overflow-y-auto p-6">
                {/* Summary Cards */}
                <div className="grid grid-cols-2 gap-3 sm:grid-cols-4">
                  <div className="rounded-xl border border-line bg-surface p-3.5">
                    <p className="text-[11px] text-ink-muted">Orders</p>
                    <p className="mt-1 text-lg font-bold text-charcoal">
                      {detail.metrics.orderCount}
                    </p>
                  </div>
                  <div className="rounded-xl border border-line bg-surface p-3.5">
                    <p className="text-[11px] text-ink-muted">Delivered</p>
                    <p className="mt-1 text-lg font-bold text-charcoal">
                      {detail.metrics.deliveredCount}
                    </p>
                  </div>
                  <div className="rounded-xl border border-line bg-surface p-3.5">
                    <p className="text-[11px] text-ink-muted">Completed Value</p>
                    <p className="mt-1 text-lg font-bold text-bottle">
                      {formatMoney(detail.metrics.completedValueMinor)}
                    </p>
                  </div>
                  <div className="rounded-xl border border-line bg-surface p-3.5">
                    <p className="text-[11px] text-ink-muted">Returns / Refunds</p>
                    <p className="mt-1 text-lg font-bold text-charcoal">
                      {detail.metrics.returnCount} ({formatMoney(detail.metrics.totalRefundedMinor)})
                    </p>
                  </div>
                </div>

                {/* Account Control */}
                <div className="flex flex-wrap items-center justify-between gap-3 rounded-xl border border-line bg-surface p-4 text-xs">
                  <div className="space-y-1">
                    <p className="font-semibold text-charcoal">
                      Status:{" "}
                      <span className="capitalize text-bottle">{detail.customer.status}</span> ·{" "}
                      {detail.customer.emailVerified ? (
                        <span className="inline-flex items-center gap-1 text-bottle">
                          <CheckCircle2 className="size-3" /> Email Verified
                        </span>
                      ) : (
                        <span className="text-amber-700">Email Unverified</span>
                      )}
                    </p>
                    <p className="text-ink-muted">
                      Phone: {detail.customer.phone || "—"}
                    </p>
                    {detail.customer.suspensionReason && (
                      <p className="text-destructive">
                        Suspension reason: {detail.customer.suspensionReason}
                      </p>
                    )}
                  </div>

                  {detail.customer.status !== "deleted" && (
                    <Button
                      type="button"
                      variant={detail.customer.status === "suspended" ? "brand" : "ghost"}
                      size="pill-sm"
                      disabled={updatingStatus}
                      onClick={() => handleToggleSuspend(detail.customer)}
                      className={
                        detail.customer.status === "suspended"
                          ? ""
                          : "border border-destructive/40 text-destructive hover:bg-destructive/10 hover:text-destructive"
                      }
                    >
                      {detail.customer.status === "suspended" ? (
                        <>
                          <UserCheck className="size-3.5" />
                          Reactivate Account
                        </>
                      ) : (
                        <>
                          <ShieldBan className="size-3.5" />
                          Suspend Account
                        </>
                      )}
                    </Button>
                  )}
                </div>

                {/* Saved Addresses */}
                {detail.customer.addresses.length > 0 && (
                  <div className="rounded-xl border border-line bg-surface p-4 space-y-2.5">
                    <h3 className="text-xs font-bold uppercase tracking-wider text-ink-muted">
                      Saved Addresses ({detail.customer.addresses.length})
                    </h3>
                    <div className="grid gap-2.5 sm:grid-cols-2">
                      {detail.customer.addresses.map((a) => (
                        <div key={a.id} className="rounded-lg border border-line bg-ivory p-3 text-xs">
                          <p className="font-semibold text-charcoal">
                            {a.label} {a.isDefault ? "(Default)" : ""}
                          </p>
                          <p className="text-ink-muted">
                            {a.recipientName} · {a.phone}
                          </p>
                          <p className="text-ink-muted">
                            {a.addressLine1}, {a.area}, {a.district}
                          </p>
                        </div>
                      ))}
                    </div>
                  </div>
                )}

                {/* Order History */}
                <div className="rounded-xl border border-line bg-surface p-4 space-y-2.5">
                  <h3 className="text-xs font-bold uppercase tracking-wider text-ink-muted">
                    Order History ({detail.orders.length})
                  </h3>
                  {detail.orders.length === 0 ? (
                    <p className="text-xs text-ink-muted">No orders linked to this customer.</p>
                  ) : (
                    <ul className="divide-y divide-line text-xs">
                      {detail.orders.map((o) => (
                        <li key={o.id} className="flex items-center justify-between py-2.5">
                          <div>
                            <span className="font-mono font-bold text-forest">{o.orderNumber}</span>
                            <span className="ml-2 text-ink-muted">
                              {new Date(o.createdAt).toLocaleDateString("en-GB", {
                                timeZone: "Asia/Dhaka",
                              })}{" "}
                              · {o.itemCount} item(s)
                            </span>
                          </div>
                          <div className="flex items-center gap-2">
                            <Badge variant="sage">{o.status.replace(/_/g, " ")}</Badge>
                            <span className="font-semibold text-charcoal">
                              {formatMoney(o.totalMinor)}
                            </span>
                          </div>
                        </li>
                      ))}
                    </ul>
                  )}
                </div>

                {/* Return History */}
                {detail.returns.length > 0 && (
                  <div className="rounded-xl border border-line bg-surface p-4 space-y-2.5">
                    <h3 className="text-xs font-bold uppercase tracking-wider text-ink-muted">
                      Returns &amp; Refunds ({detail.returns.length})
                    </h3>
                    <ul className="divide-y divide-line text-xs">
                      {detail.returns.map((r) => (
                        <li key={r.id} className="flex items-center justify-between py-2">
                          <div>
                            <span className="font-mono font-bold text-charcoal">
                              {r.returnNumber}
                            </span>
                            <span className="ml-2 text-ink-muted">
                              Order {r.orderNumber} · {r.reason}
                            </span>
                          </div>
                          <Badge variant="outline">{r.status.replace(/_/g, " ")}</Badge>
                        </li>
                      ))}
                    </ul>
                  </div>
                )}

                <p className="flex items-center gap-1.5 text-[11px] text-ink-muted">
                  <ShieldCheck className="size-3.5 text-bottle" />
                  Customer passwords and hashes are never visible to administrators.
                </p>
              </div>
            )}
          </div>
        </div>
      )}
    </div>
  );
}
