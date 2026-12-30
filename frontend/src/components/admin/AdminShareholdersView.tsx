"use client";

import { useCallback, useEffect, useState } from "react";
import {
  Archive,
  CheckCircle2,
  Edit3,
  ExternalLink,
  Info,
  PieChart as PieIcon,
  Plus,
  RefreshCw,
  Scale,
  Trash2,
  Users,
  Wallet,
  X,
} from "lucide-react";
import {
  Bar,
  BarChart,
  CartesianGrid,
  Cell,
  Legend,
  Pie,
  PieChart,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from "recharts";
import { toast } from "sonner";
import { formatMoney } from "@/lib/money";
import {
  DateRangeFilter,
  type DateRangeValue,
} from "@/components/admin/DateRangeFilter";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Textarea } from "@/components/ui/textarea";

interface ShareholderRecord {
  id: string;
  name: string;
  ownershipPercent: number;
  notes: string;
  status: "active" | "inactive";
  expenseCount: number;
}

interface ShareholderStat {
  shareholderId: string;
  name: string;
  ownershipPercent: number;
  status: "active" | "inactive";
  notes: string;
  totalPaidMinor: number;
  personalFundedMinor: number;
  businessFundedMinor: number;
  operatingExpensesMinor: number;
  inventoryPurchasesMinor: number;
  expenseCount: number;
  personalSharePct: number;
  totalSharePct: number;
  equalBenchmarkMinor: number;
  differenceFromEqualMinor: number;
}

interface SummaryPayload {
  range: { preset: string; from: string; to: string };
  summary: {
    totalExpensesMinor: number;
    operatingExpensesMinor: number;
    inventoryPurchasesMinor: number;
    personalFundedMinor: number;
    businessFundedMinor: number;
    activeShareholderCount: number;
    equalPersonalBenchmarkMinor: number;
    equalTotalBenchmarkMinor: number;
    shareholders: ShareholderStat[];
    categoryBreakdown: Array<{
      category: string;
      amountMinor: number;
      personalMinor: number;
      businessMinor: number;
      count: number;
    }>;
  };
  history: Array<{
    id: string;
    title: string;
    entryType: string;
    category: string;
    amountMinor: number;
    transactionDate: string;
    paymentMethod: string;
    fundingSource: "personal_fund" | "business_fund";
    paidByShareholderId: string | null;
    paidByShareholderName: string;
    description: string;
    referenceNumber: string;
    attachmentUrl: string;
  }>;
}

const CHART_COLORS = [
  "#006A4E",
  "#003D2E",
  "#4C8B74",
  "#8BAE9C",
  "#C4A47C",
  "#6C7D74",
  "#2F5D50",
];

function distributeEqually(ids: string[]): Record<string, string> {
  if (ids.length === 0) return {};
  const base = Math.floor((10000 / ids.length)) / 100;
  const result: Record<string, string> = {};
  let running = 0;
  ids.forEach((id, idx) => {
    if (idx === ids.length - 1) {
      const rem = Number((100 - running).toFixed(2));
      result[id] = String(rem);
    } else {
      result[id] = String(base);
      running += base;
    }
  });
  return result;
}

export function AdminShareholdersView() {
  const [range, setRange] = useState<DateRangeValue>(() => {
    const today = new Date().toISOString().slice(0, 10);
    return { preset: "30d", from: today, to: today };
  });
  const [roster, setRoster] = useState<ShareholderRecord[]>([]);
  const [summaryData, setSummaryData] = useState<SummaryPayload | null>(null);
  const [selectedHistoryShareholder, setSelectedHistoryShareholder] = useState("all");
  const [loading, setLoading] = useState(true);
  const [reloadTick, setReloadTick] = useState(0);

  // Add/Edit Shareholder modal
  const [editorMode, setEditorMode] = useState<"create" | "edit" | null>(null);
  const [editTarget, setEditTarget] = useState<ShareholderRecord | null>(null);
  const [shName, setShName] = useState("");
  const [shPct, setShPct] = useState("20");
  const [shNotes, setShNotes] = useState("");
  const [shStatus, setShStatus] = useState<"active" | "inactive">("active");
  const [rebalanceMap, setRebalanceMap] = useState<Record<string, string>>({});
  const [saving, setSaving] = useState(false);

  // Ownership Split modal
  const [splitOpen, setSplitOpen] = useState(false);
  const [splitAlloc, setSplitAlloc] = useState<Record<string, string>>({});

  // Remove/Archive modal
  const [removeTarget, setRemoveTarget] = useState<ShareholderRecord | null>(null);
  const [removeRebalance, setRemoveRebalance] = useState<Record<string, string>>({});

  useEffect(() => {
    let cancelled = false;
    const qs = new URLSearchParams({ preset: range.preset });
    if (range.preset === "custom") {
      qs.set("from", range.from);
      qs.set("to", range.to);
    }
    if (selectedHistoryShareholder !== "all") {
      qs.set("shareholderId", selectedHistoryShareholder);
    }

    Promise.all([
      fetch("/api/admin/finance/shareholders", { cache: "no-store" }),
      fetch(`/api/admin/finance/shareholders/summary?${qs.toString()}`, {
        cache: "no-store",
      }),
    ])
      .then(async ([rRes, sRes]) => {
        const rJson = rRes.ok ? await rRes.json() : null;
        const sJson = sRes.ok ? await sRes.json() : null;
        if (!cancelled) {
          if (rJson?.shareholders) setRoster(rJson.shareholders);
          if (sJson) setSummaryData(sJson);
        }
      })
      .finally(() => {
        if (!cancelled) setLoading(false);
      });

    return () => {
      cancelled = true;
    };
  }, [range, selectedHistoryShareholder, reloadTick]);

  const refresh = useCallback(() => {
    setLoading(true);
    setReloadTick((t) => t + 1);
  }, []);

  const activeRoster = roster.filter((r) => r.status === "active");

  // Open Create modal with auto-equal split suggestion
  const openCreate = () => {
    setEditorMode("create");
    setEditTarget(null);
    setShName("");
    setShNotes("");
    setShStatus("active");
    const ids = [...activeRoster.map((r) => r.id), "__new__"];
    const equal = distributeEqually(ids);
    setShPct(equal.__new__ ?? "20");
    delete equal.__new__;
    setRebalanceMap(equal);
  };

  // Open Edit modal
  const openEdit = (sh: ShareholderRecord) => {
    setEditorMode("edit");
    setEditTarget(sh);
    setShName(sh.name);
    setShPct(String(sh.ownershipPercent));
    setShNotes(sh.notes || "");
    setShStatus(sh.status);
    const others: Record<string, string> = {};
    activeRoster
      .filter((r) => r.id !== sh.id)
      .forEach((r) => {
        others[r.id] = String(r.ownershipPercent);
      });
    setRebalanceMap(others);
  };

  // Open Ownership Rebalance modal
  const openSplitModal = () => {
    const map: Record<string, string> = {};
    activeRoster.forEach((r) => {
      map[r.id] = String(r.ownershipPercent);
    });
    setSplitAlloc(map);
    setSplitOpen(true);
  };

  // Open Remove/Archive modal with equal redistribution prefill
  const openRemoveModal = (sh: ShareholderRecord) => {
    setRemoveTarget(sh);
    const remainingActive = activeRoster.filter((r) => r.id !== sh.id);
    setRemoveRebalance(distributeEqually(remainingActive.map((r) => r.id)));
  };

  const editorActiveTotal = (() => {
    const selfVal = shStatus === "active" ? Number(shPct) || 0 : 0;
    const othersVal = Object.values(rebalanceMap).reduce((s, v) => s + (Number(v) || 0), 0);
    return Number((selfVal + othersVal).toFixed(2));
  })();

  const handleSaveShareholder = async (e: React.FormEvent) => {
    e.preventDefault();
    if (Math.abs(editorActiveTotal - 100) > 0.01) {
      toast.error(`Active ownership must total 100% (currently ${editorActiveTotal}%).`);
      return;
    }

    const ownershipRebalance = Object.entries(rebalanceMap).map(([id, val]) => ({
      id,
      ownershipPercent: Number(val) || 0,
    }));

    setSaving(true);
    try {
      const payload = {
        name: shName.trim(),
        ownershipPercent: shStatus === "active" ? Number(shPct) || 0 : 0,
        notes: shNotes.trim(),
        status: shStatus,
        ownershipRebalance,
      };
      const url =
        editorMode === "edit" && editTarget
          ? `/api/admin/finance/shareholders/${editTarget.id}`
          : "/api/admin/finance/shareholders";
      const res = await fetch(url, {
        method: editorMode === "edit" ? "PATCH" : "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(payload),
      });
      const json = await res.json();
      if (!res.ok) {
        toast.error(json.message || "Failed to save shareholder");
        return;
      }
      toast.success(editorMode === "edit" ? "Shareholder updated" : "Shareholder added");
      setEditorMode(null);
      refresh();
    } finally {
      setSaving(false);
    }
  };

  const splitTotal = Number(
    Object.values(splitAlloc)
      .reduce((s, v) => s + (Number(v) || 0), 0)
      .toFixed(2)
  );

  const handleSaveSplit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (Math.abs(splitTotal - 100) > 0.01) {
      toast.error(`Total active ownership must equal 100% (currently ${splitTotal}%).`);
      return;
    }
    setSaving(true);
    try {
      const allocations = Object.entries(splitAlloc).map(([id, val]) => ({
        id,
        ownershipPercent: Number(val) || 0,
      }));
      const res = await fetch("/api/admin/finance/shareholders/ownership", {
        method: "PUT",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ allocations }),
      });
      const json = await res.json();
      if (!res.ok) {
        toast.error(json.message || "Failed to update ownership split");
        return;
      }
      toast.success("Ownership split updated to 100%");
      setSplitOpen(false);
      refresh();
    } finally {
      setSaving(false);
    }
  };

  const removeRebalanceTotal = Number(
    Object.values(removeRebalance)
      .reduce((s, v) => s + (Number(v) || 0), 0)
      .toFixed(2)
  );

  const handleConfirmRemove = async () => {
    if (!removeTarget) return;
    if (removeTarget.status === "active" && Math.abs(removeRebalanceTotal - 100) > 0.01) {
      toast.error(`Remaining active ownership must equal 100% (currently ${removeRebalanceTotal}%).`);
      return;
    }
    setSaving(true);
    try {
      const res = await fetch(`/api/admin/finance/shareholders/${removeTarget.id}`, {
        method: "DELETE",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          ownershipRebalance: Object.entries(removeRebalance).map(([id, val]) => ({
            id,
            ownershipPercent: Number(val) || 0,
          })),
        }),
      });
      const json = await res.json();
      if (!res.ok) {
        toast.error(json.message || "Failed to remove shareholder");
        return;
      }
      toast.success(
        json.archived
          ? `${removeTarget.name} archived (historical expenses preserved)`
          : `${removeTarget.name} removed`
      );
      setRemoveTarget(null);
      refresh();
    } finally {
      setSaving(false);
    }
  };

  const s = summaryData?.summary;
  const barChartData = (s?.shareholders ?? []).map((sh) => ({
    name: sh.name,
    personal: Math.round(sh.personalFundedMinor / 100),
    business: Math.round(sh.businessFundedMinor / 100),
  }));
  const pieData = (s?.categoryBreakdown ?? []).map((c) => ({
    category: c.category,
    amount: Math.round(c.amountMinor / 100),
  }));

  return (
    <div className="space-y-6">
      {/* Header */}
      <div className="flex flex-col gap-4 lg:flex-row lg:items-end lg:justify-between">
        <div>
          <p className="eyebrow eyebrow-tick mb-1.5">Finance · Ownership & Spending</p>
          <h1 className="section-heading text-3xl">Shareholders & Expense Tracking</h1>
          <p className="mt-1 text-sm text-ink-muted">
            Manage DEKOY ownership percentages (always totaling 100%) and track partner-funded vs.
            business-funded expenses in BDT (Asia/Dhaka).
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <DateRangeFilter
            value={range}
            onChange={(next) => {
              setLoading(true);
              setRange(next);
            }}
            loading={loading}
            includeAllTime
          />
          <Button type="button" variant="brand-outline" size="pill-sm" onClick={openSplitModal}>
            <Scale className="size-3.5" />
            Adjust Split (100%)
          </Button>
          <Button type="button" variant="brand" size="pill-sm" onClick={openCreate}>
            <Plus className="size-3.5" />
            Add Shareholder
          </Button>
        </div>
      </div>

      {/* KPI Summary Strip */}
      <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
        <div className="rounded-2xl border border-line bg-surface p-5">
          <div className="flex items-center justify-between text-xs text-ink-muted">
            <span>Total Tracked Expenses</span>
            <Wallet className="size-4 text-bottle" />
          </div>
          <p className="mt-2 text-2xl font-semibold text-charcoal">
            {formatMoney(s?.totalExpensesMinor ?? 0)}
          </p>
          <p className="text-[11px] text-ink-muted">
            OpEx {formatMoney(s?.operatingExpensesMinor ?? 0)} · Stock{" "}
            {formatMoney(s?.inventoryPurchasesMinor ?? 0)}
          </p>
        </div>

        <div className="rounded-2xl border border-bottle/30 bg-forest p-5 text-ivory">
          <div className="flex items-center justify-between text-xs text-sage">
            <span>Personally Funded Expenses</span>
            <Users className="size-4 text-sage" />
          </div>
          <p className="mt-2 text-2xl font-semibold text-white">
            {formatMoney(s?.personalFundedMinor ?? 0)}
          </p>
          <p className="text-[11px] text-sage">Out-of-pocket by shareholders (not revenue)</p>
        </div>

        <div className="rounded-2xl border border-line bg-surface p-5">
          <div className="flex items-center justify-between text-xs text-ink-muted">
            <span>Paid from Business Fund</span>
            <CheckCircle2 className="size-4 text-bottle" />
          </div>
          <p className="mt-2 text-2xl font-semibold text-charcoal">
            {formatMoney(s?.businessFundedMinor ?? 0)}
          </p>
          <p className="text-[11px] text-ink-muted">Spent from DEKOY business funds</p>
        </div>

        <div className="rounded-2xl border border-line bg-surface p-5">
          <div className="flex items-center justify-between text-xs text-ink-muted">
            <span>Equal Contribution Benchmark</span>
            <Scale className="size-4 text-bottle" />
          </div>
          <p className="mt-2 text-2xl font-semibold text-forest">
            {formatMoney(s?.equalPersonalBenchmarkMinor ?? 0)}
          </p>
          <p className="text-[11px] text-ink-muted">
            Per active shareholder ({s?.activeShareholderCount ?? activeRoster.length} active)
          </p>
        </div>
      </div>

      {/* Informational Notice */}
      <div className="flex items-start gap-3 rounded-2xl border border-bottle/20 bg-sage/30 px-4 py-3 text-xs text-forest">
        <Info className="mt-0.5 size-4 shrink-0 text-bottle" />
        <p>
          <strong>Ownership & Contribution Separation:</strong> Expense contributions never
          automatically modify ownership percentages, are never counted as sales revenue, and
          contribution differences against the equal benchmark are strictly informational (they do
          not create automatic debts or liabilities).
        </p>
      </div>

      {/* Shareholders Table & Contribution Breakdown */}
      <section className="rounded-2xl border border-line bg-surface p-5 space-y-4">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <div>
            <h2 className="text-base font-semibold text-charcoal">
              Shareholders & Contribution Summary ({roster.length})
            </h2>
            <p className="text-xs text-ink-muted">
              Click any shareholder row to filter their individual expense history below.
            </p>
          </div>
          <Button type="button" variant="ghost" size="pill-sm" onClick={refresh}>
            <RefreshCw className={`size-3.5 ${loading ? "animate-spin" : ""}`} />
            Refresh
          </Button>
        </div>

        <div className="overflow-x-auto">
          <table className="w-full text-left text-xs">
            <thead>
              <tr className="border-b border-line bg-ivory/70 text-ink-muted">
                <th className="px-3 py-2.5 font-semibold">Shareholder</th>
                <th className="px-3 py-2.5 text-right font-semibold">Ownership</th>
                <th className="px-3 py-2.5 text-right font-semibold">Personal Fund</th>
                <th className="px-3 py-2.5 text-right font-semibold">Business Fund</th>
                <th className="px-3 py-2.5 text-right font-semibold">Total Paid</th>
                <th className="px-3 py-2.5 text-right font-semibold">Share of Personal</th>
                <th className="px-3 py-2.5 text-right font-semibold">vs. Equal Benchmark</th>
                <th className="px-3 py-2.5 text-right font-semibold">Actions</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-line">
              {roster.map((sh) => {
                const stat = s?.shareholders.find((x) => x.shareholderId === sh.id);
                const diff = stat?.differenceFromEqualMinor ?? 0;
                const isSelected = selectedHistoryShareholder === sh.id;
                return (
                  <tr
                    key={sh.id}
                    onClick={() =>
                      setSelectedHistoryShareholder((prev) => (prev === sh.id ? "all" : sh.id))
                    }
                    className={`cursor-pointer transition-colors hover:bg-ivory/60 ${
                      isSelected ? "bg-sage/25" : ""
                    }`}
                  >
                    <td className="px-3 py-3">
                      <div className="flex flex-wrap items-center gap-1.5">
                        <span className="font-semibold text-charcoal">{sh.name}</span>
                        <Badge variant={sh.status === "active" ? "sage" : "sand"}>
                          {sh.status}
                        </Badge>
                      </div>
                      {sh.notes && <p className="mt-0.5 text-[11px] text-ink-muted">{sh.notes}</p>}
                    </td>
                    <td className="px-3 py-3 text-right font-semibold text-forest">
                      {sh.ownershipPercent}%
                    </td>
                    <td className="px-3 py-3 text-right font-semibold text-bottle">
                      {formatMoney(stat?.personalFundedMinor ?? 0)}
                    </td>
                    <td className="px-3 py-3 text-right text-ink-muted">
                      {formatMoney(stat?.businessFundedMinor ?? 0)}
                    </td>
                    <td className="px-3 py-3 text-right font-semibold text-charcoal">
                      {formatMoney(stat?.totalPaidMinor ?? 0)}
                      <span className="block text-[10px] font-normal text-ink-muted">
                        {stat?.expenseCount ?? 0} txn
                      </span>
                    </td>
                    <td className="px-3 py-3 text-right font-semibold text-charcoal">
                      {stat?.personalSharePct ?? 0}%
                    </td>
                    <td className="px-3 py-3 text-right font-semibold">
                      {sh.status !== "active" ? (
                        <span className="text-ink-muted">—</span>
                      ) : diff === 0 ? (
                        <span className="text-ink-muted">Even (৳0)</span>
                      ) : diff > 0 ? (
                        <span className="text-bottle">+{formatMoney(diff)}</span>
                      ) : (
                        <span className="text-amber-800">-{formatMoney(Math.abs(diff))}</span>
                      )}
                    </td>
                    <td
                      className="px-3 py-3 text-right"
                      onClick={(e) => e.stopPropagation()}
                    >
                      <div className="inline-flex items-center gap-1">
                        <Button
                          type="button"
                          variant="ghost"
                          size="icon-sm"
                          title={`Edit ${sh.name}`}
                          onClick={() => openEdit(sh)}
                        >
                          <Edit3 className="size-3.5" />
                        </Button>
                        <Button
                          type="button"
                          variant="ghost"
                          size="icon-sm"
                          title={sh.expenseCount > 0 ? `Archive ${sh.name}` : `Remove ${sh.name}`}
                          onClick={() => openRemoveModal(sh)}
                          className="text-destructive"
                        >
                          {sh.expenseCount > 0 ? (
                            <Archive className="size-3.5" />
                          ) : (
                            <Trash2 className="size-3.5" />
                          )}
                        </Button>
                      </div>
                    </td>
                  </tr>
                );
              })}
            </tbody>
          </table>
        </div>
      </section>

      {/* Charts Row: Shareholder Comparison + Category Breakdown */}
      <div className="grid gap-6 lg:grid-cols-2">
        <section className="rounded-2xl border border-line bg-surface p-5 space-y-3">
          <div>
            <h2 className="text-sm font-semibold text-charcoal">
              Shareholder-Wise Expense Comparison (৳)
            </h2>
            <p className="text-xs text-ink-muted">
              Personal out-of-pocket funding vs. business fund spending per shareholder
            </p>
          </div>
          {barChartData.every((d) => d.personal === 0 && d.business === 0) ? (
            <div className="flex h-60 items-center justify-center text-xs text-ink-muted">
              No shareholder-attributed expenses recorded in this period.
            </div>
          ) : (
            <div className="h-60 w-full">
              <ResponsiveContainer width="100%" height="100%">
                <BarChart data={barChartData}>
                  <CartesianGrid strokeDasharray="3 3" stroke="#E4E7E2" />
                  <XAxis dataKey="name" tick={{ fontSize: 11 }} />
                  <YAxis tick={{ fontSize: 11 }} />
                  <Tooltip />
                  <Legend wrapperStyle={{ fontSize: 12 }} />
                  <Bar
                    dataKey="personal"
                    name="Personal Fund (৳)"
                    fill="#006A4E"
                    radius={[4, 4, 0, 0]}
                  />
                  <Bar
                    dataKey="business"
                    name="Business Fund (৳)"
                    fill="#8BAE9C"
                    radius={[4, 4, 0, 0]}
                  />
                </BarChart>
              </ResponsiveContainer>
            </div>
          )}
        </section>

        <section className="rounded-2xl border border-line bg-surface p-5 space-y-3">
          <div className="flex items-center justify-between">
            <div>
              <h2 className="text-sm font-semibold text-charcoal flex items-center gap-1.5">
                <PieIcon className="size-4 text-bottle" />
                Expense Category Breakdown (৳)
              </h2>
              <p className="text-xs text-ink-muted">Spending distribution for selected range</p>
            </div>
          </div>
          {pieData.length === 0 ? (
            <div className="flex h-60 items-center justify-center text-xs text-ink-muted">
              No expenses recorded in this date range.
            </div>
          ) : (
            <div className="h-60 w-full">
              <ResponsiveContainer width="100%" height="100%">
                <PieChart>
                  <Pie
                    data={pieData}
                    dataKey="amount"
                    nameKey="category"
                    innerRadius={45}
                    outerRadius={80}
                    paddingAngle={2}
                  >
                    {pieData.map((_, idx) => (
                      <Cell key={idx} fill={CHART_COLORS[idx % CHART_COLORS.length]} />
                    ))}
                  </Pie>
                  <Tooltip />
                  <Legend wrapperStyle={{ fontSize: 11 }} />
                </PieChart>
              </ResponsiveContainer>
            </div>
          )}
        </section>
      </div>

      {/* Individual Expense History */}
      <section className="rounded-2xl border border-line bg-surface p-5 space-y-4">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div>
            <h2 className="text-base font-semibold text-charcoal">
              Shareholder Expense History ({summaryData?.history.length ?? 0})
            </h2>
            <p className="text-xs text-ink-muted">
              Preserves historical partner attribution even after renames or archiving.
            </p>
          </div>
          <select
            aria-label="Filter history by shareholder"
            value={selectedHistoryShareholder}
            onChange={(e) => {
              setLoading(true);
              setSelectedHistoryShareholder(e.target.value);
            }}
            className="h-9 rounded-xl border border-line-strong bg-ivory px-3 text-xs font-semibold"
          >
            <option value="all">All Shareholders</option>
            {roster.map((sh) => (
              <option key={sh.id} value={sh.id}>
                {sh.name} ({sh.status})
              </option>
            ))}
          </select>
        </div>

        <div className="overflow-x-auto">
          <table className="w-full text-left text-xs">
            <thead>
              <tr className="border-b border-line bg-ivory/70 text-ink-muted">
                <th className="px-3 py-2.5 font-semibold">Date</th>
                <th className="px-3 py-2.5 font-semibold">Expense</th>
                <th className="px-3 py-2.5 font-semibold">Paid By</th>
                <th className="px-3 py-2.5 font-semibold">Funding Source</th>
                <th className="px-3 py-2.5 font-semibold">Method</th>
                <th className="px-3 py-2.5 text-right font-semibold">Amount</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-line">
              {(summaryData?.history ?? []).length === 0 ? (
                <tr>
                  <td colSpan={6} className="py-8 text-center text-ink-muted">
                    No expense history matches this filter and date range.
                  </td>
                </tr>
              ) : (
                summaryData?.history.map((h) => (
                  <tr key={h.id}>
                    <td className="px-3 py-2.5 whitespace-nowrap text-ink-muted">
                      {new Date(h.transactionDate).toLocaleDateString("en-GB")}
                    </td>
                    <td className="px-3 py-2.5">
                      <p className="font-semibold text-charcoal">{h.title}</p>
                      <p className="text-[11px] text-ink-muted">
                        {h.category}
                        {h.entryType === "inventory_purchase" ? " · Stock Purchase" : ""}
                        {h.referenceNumber ? ` · Ref: ${h.referenceNumber}` : ""}
                        {h.attachmentUrl && (
                          <>
                            {" · "}
                            <a
                              href={h.attachmentUrl}
                              target="_blank"
                              rel="noreferrer"
                              className="inline-flex items-center gap-0.5 text-bottle hover:underline"
                            >
                              Receipt <ExternalLink className="size-3" />
                            </a>
                          </>
                        )}
                      </p>
                    </td>
                    <td className="px-3 py-2.5 font-medium text-charcoal">
                      {h.paidByShareholderName}
                    </td>
                    <td className="px-3 py-2.5">
                      <Badge variant={h.fundingSource === "personal_fund" ? "default" : "sand"}>
                        {h.fundingSource === "personal_fund" ? "Personal Fund" : "Business Fund"}
                      </Badge>
                    </td>
                    <td className="px-3 py-2.5 uppercase text-[11px] text-ink-muted">
                      {h.paymentMethod}
                    </td>
                    <td className="px-3 py-2.5 text-right font-semibold text-charcoal">
                      {formatMoney(h.amountMinor)}
                    </td>
                  </tr>
                ))
              )}
            </tbody>
          </table>
        </div>
      </section>

      {/* Add / Edit Shareholder Modal */}
      {editorMode && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-charcoal/50 p-4">
          <form
            onSubmit={handleSaveShareholder}
            className="max-h-[90svh] w-full max-w-lg space-y-4 overflow-y-auto rounded-2xl border border-line bg-surface p-6 shadow-2xl"
          >
            <div className="flex items-center justify-between border-b border-line pb-3">
              <h2 className="text-lg font-semibold text-charcoal">
                {editorMode === "create" ? "Add Shareholder" : `Edit: ${editTarget?.name}`}
              </h2>
              <Button
                type="button"
                variant="ghost"
                size="icon-sm"
                onClick={() => setEditorMode(null)}
              >
                <X className="size-4" />
              </Button>
            </div>

            <div className="grid gap-4 sm:grid-cols-2">
              <div className="space-y-1.5">
                <Label htmlFor="sh-name">Shareholder Name *</Label>
                <Input
                  id="sh-name"
                  required
                  value={shName}
                  onChange={(e) => setShName(e.target.value)}
                  placeholder="Full name"
                />
              </div>
              <div className="space-y-1.5">
                <Label htmlFor="sh-status">Status</Label>
                <select
                  id="sh-status"
                  value={shStatus}
                  onChange={(e) => {
                    const next = e.target.value as "active" | "inactive";
                    setShStatus(next);
                    if (next === "inactive") setShPct("0");
                  }}
                  className="flex h-11 w-full rounded-[12px] border border-line-strong bg-surface px-3 text-sm"
                >
                  <option value="active">Active</option>
                  <option value="inactive">Inactive / Archived</option>
                </select>
              </div>
            </div>

            <div className="space-y-1.5">
              <Label htmlFor="sh-pct">Ownership Percentage (%)</Label>
              <Input
                id="sh-pct"
                type="number"
                step="0.01"
                min={0}
                max={100}
                disabled={shStatus === "inactive"}
                value={shPct}
                onChange={(e) => setShPct(e.target.value)}
              />
            </div>

            <div className="space-y-1.5">
              <Label htmlFor="sh-notes">Notes (Optional)</Label>
              <Textarea
                id="sh-notes"
                rows={2}
                value={shNotes}
                onChange={(e) => setShNotes(e.target.value)}
                placeholder="Role, partnership notes..."
              />
            </div>

            {/* Rebalance Active Shareholders to 100% */}
            {Object.keys(rebalanceMap).length > 0 && (
              <div className="space-y-2.5 rounded-xl border border-line bg-ivory p-4">
                <div className="flex items-center justify-between">
                  <p className="text-xs font-semibold text-charcoal">
                    Active Ownership Split (Must Total 100%)
                  </p>
                  <button
                    type="button"
                    onClick={() => {
                      const activeIds = Object.keys(rebalanceMap);
                      const allIds = shStatus === "active" ? [...activeIds, "__self__"] : activeIds;
                      const eq = distributeEqually(allIds);
                      if (shStatus === "active") {
                        setShPct(eq.__self__ ?? "0");
                        delete eq.__self__;
                      }
                      setRebalanceMap(eq);
                    }}
                    className="text-[11px] font-semibold text-bottle hover:underline"
                  >
                    Split equally
                  </button>
                </div>

                <div className="space-y-2">
                  {Object.entries(rebalanceMap).map(([id, val]) => {
                    const person = roster.find((r) => r.id === id);
                    return (
                      <div key={id} className="flex items-center justify-between gap-3 text-xs">
                        <span className="truncate font-medium text-charcoal">
                          {person?.name ?? id}
                        </span>
                        <div className="flex items-center gap-1.5">
                          <Input
                            type="number"
                            step="0.01"
                            min={0}
                            max={100}
                            value={val}
                            onChange={(e) =>
                              setRebalanceMap((prev) => ({ ...prev, [id]: e.target.value }))
                            }
                            className="h-8 w-24 text-right text-xs"
                          />
                          <span className="text-ink-muted">%</span>
                        </div>
                      </div>
                    );
                  })}
                </div>

                <div className="flex items-center justify-between border-t border-line pt-2 text-xs font-semibold">
                  <span>Total Active Ownership</span>
                  <span
                    className={
                      Math.abs(editorActiveTotal - 100) <= 0.01
                        ? "text-bottle"
                        : "text-destructive"
                    }
                  >
                    {editorActiveTotal}% / 100%
                  </span>
                </div>
              </div>
            )}

            <div className="flex justify-end gap-2 border-t border-line pt-4">
              <Button
                type="button"
                variant="brand-outline"
                size="pill-sm"
                onClick={() => setEditorMode(null)}
              >
                Cancel
              </Button>
              <Button
                type="submit"
                disabled={saving || Math.abs(editorActiveTotal - 100) > 0.01}
                variant="brand"
                size="pill-sm"
              >
                {saving ? "Saving..." : "Save Shareholder"}
              </Button>
            </div>
          </form>
        </div>
      )}

      {/* Adjust Ownership Split Modal */}
      {splitOpen && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-charcoal/50 p-4">
          <form
            onSubmit={handleSaveSplit}
            className="w-full max-w-md space-y-4 rounded-2xl border border-line bg-surface p-6 shadow-2xl"
          >
            <div className="flex items-center justify-between border-b border-line pb-3">
              <h2 className="text-lg font-semibold text-charcoal">Adjust Ownership Split</h2>
              <Button
                type="button"
                variant="ghost"
                size="icon-sm"
                onClick={() => setSplitOpen(false)}
              >
                <X className="size-4" />
              </Button>
            </div>

            <div className="flex items-center justify-between text-xs">
              <span className="text-ink-muted">Active shareholders must sum to exactly 100%.</span>
              <button
                type="button"
                onClick={() => setSplitAlloc(distributeEqually(activeRoster.map((r) => r.id)))}
                className="font-semibold text-bottle hover:underline"
              >
                Split equally
              </button>
            </div>

            <div className="space-y-2.5">
              {activeRoster.map((sh) => (
                <div key={sh.id} className="flex items-center justify-between gap-3">
                  <span className="text-sm font-medium text-charcoal">{sh.name}</span>
                  <div className="flex items-center gap-1.5">
                    <Input
                      type="number"
                      step="0.01"
                      min={0}
                      max={100}
                      value={splitAlloc[sh.id] ?? "0"}
                      onChange={(e) =>
                        setSplitAlloc((prev) => ({ ...prev, [sh.id]: e.target.value }))
                      }
                      className="h-9 w-24 text-right text-sm"
                    />
                    <span className="text-xs text-ink-muted">%</span>
                  </div>
                </div>
              ))}
            </div>

            <div className="flex items-center justify-between rounded-xl bg-ivory px-4 py-2.5 text-sm font-semibold">
              <span>Total Ownership</span>
              <span className={Math.abs(splitTotal - 100) <= 0.01 ? "text-bottle" : "text-destructive"}>
                {splitTotal}% / 100%
              </span>
            </div>

            <div className="flex justify-end gap-2 border-t border-line pt-4">
              <Button
                type="button"
                variant="brand-outline"
                size="pill-sm"
                onClick={() => setSplitOpen(false)}
              >
                Cancel
              </Button>
              <Button
                type="submit"
                disabled={saving || Math.abs(splitTotal - 100) > 0.01}
                variant="brand"
                size="pill-sm"
              >
                {saving ? "Saving..." : "Save Ownership Split"}
              </Button>
            </div>
          </form>
        </div>
      )}

      {/* Remove / Archive Shareholder Modal */}
      {removeTarget && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-charcoal/50 p-4">
          <div className="w-full max-w-md space-y-4 rounded-2xl border border-line bg-surface p-6 shadow-2xl">
            <div className="flex items-center justify-between border-b border-line pb-3">
              <h2 className="text-lg font-semibold text-charcoal">
                {removeTarget.expenseCount > 0 ? "Archive Shareholder" : "Remove Shareholder"}
              </h2>
              <Button
                type="button"
                variant="ghost"
                size="icon-sm"
                onClick={() => setRemoveTarget(null)}
              >
                <X className="size-4" />
              </Button>
            </div>

            <p className="text-xs leading-relaxed text-ink-muted">
              {removeTarget.expenseCount > 0 ? (
                <>
                  <strong>{removeTarget.name}</strong> has{" "}
                  <strong>{removeTarget.expenseCount}</strong> historical expense record(s). They
                  will be <strong>archived (marked inactive)</strong> rather than deleted so all
                  financial history stays preserved.
                </>
              ) : (
                <>
                  <strong>{removeTarget.name}</strong> has no expense history and will be removed
                  from the shareholder roster.
                </>
              )}
            </p>

            {removeTarget.status === "active" && Object.keys(removeRebalance).length > 0 && (
              <div className="space-y-2.5 rounded-xl border border-line bg-ivory p-4">
                <div className="flex items-center justify-between text-xs">
                  <span className="font-semibold text-charcoal">Rebalance Remaining Active (%)</span>
                  <button
                    type="button"
                    onClick={() =>
                      setRemoveRebalance(distributeEqually(Object.keys(removeRebalance)))
                    }
                    className="font-semibold text-bottle hover:underline"
                  >
                    Split equally
                  </button>
                </div>
                {Object.entries(removeRebalance).map(([id, val]) => {
                  const person = roster.find((r) => r.id === id);
                  return (
                    <div key={id} className="flex items-center justify-between gap-2 text-xs">
                      <span className="font-medium text-charcoal">{person?.name ?? id}</span>
                      <div className="flex items-center gap-1">
                        <Input
                          type="number"
                          step="0.01"
                          min={0}
                          max={100}
                          value={val}
                          onChange={(e) =>
                            setRemoveRebalance((prev) => ({ ...prev, [id]: e.target.value }))
                          }
                          className="h-8 w-24 text-right text-xs"
                        />
                        <span>%</span>
                      </div>
                    </div>
                  );
                })}
                <div className="flex justify-between border-t border-line pt-2 text-xs font-semibold">
                  <span>Remaining Total</span>
                  <span
                    className={
                      Math.abs(removeRebalanceTotal - 100) <= 0.01
                        ? "text-bottle"
                        : "text-destructive"
                    }
                  >
                    {removeRebalanceTotal}% / 100%
                  </span>
                </div>
              </div>
            )}

            <div className="flex justify-end gap-2 border-t border-line pt-4">
              <Button
                type="button"
                variant="brand-outline"
                size="pill-sm"
                onClick={() => setRemoveTarget(null)}
              >
                Cancel
              </Button>
              <Button
                type="button"
                disabled={
                  saving ||
                  (removeTarget.status === "active" && Math.abs(removeRebalanceTotal - 100) > 0.01)
                }
                variant="brand"
                size="pill-sm"
                onClick={handleConfirmRemove}
              >
                {saving
                  ? "Processing..."
                  : removeTarget.expenseCount > 0
                    ? "Archive Shareholder"
                    : "Confirm Remove"}
              </Button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
