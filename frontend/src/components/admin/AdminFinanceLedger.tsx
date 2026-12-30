"use client";

import { useCallback, useEffect, useState } from "react";
import {
  Archive,
  ChevronLeft,
  ChevronRight,
  Edit3,
  ExternalLink,
  Plus,
  RefreshCw,
  Search,
  ShieldCheck,
  X,
} from "lucide-react";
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

interface FinanceEntry {
  id: string;
  entryType: "sales_income" | "other_income" | "operating_expense" | "inventory_purchase";
  title?: string;
  category: string;
  amountMinor: number;
  transactionDate: string;
  paymentMethod: string;
  paidByShareholderId?: string | null;
  paidByShareholderName?: string;
  fundingSource?: "business_fund" | "personal_fund";
  description?: string;
  attachmentUrl?: string;
  referenceNumber?: string;
  sourceOrderId?: string | null;
  createdBy?: string;
}

interface ShareholderOption {
  id: string;
  name: string;
  ownershipPercent: number;
  status: "active" | "inactive";
}

const DEFAULT_EXPENSE_CATEGORIES = [
  "Marketing & Advertising",
  "Packaging",
  "Courier & Delivery",
  "Payment Processing Fees",
  "Salaries",
  "Rent",
  "Utilities",
  "Website & Software",
  "Photography & Content Creation",
  "Other Operating Expenses",
];

const INCOME_CATEGORIES = [
  "Wholesale / B2B Sales",
  "Pop-up / Offline Event",
  "Courier Claim Reimbursement",
  "Other Business Income",
];

const PAGE_LIMIT = 20;

export function AdminFinanceLedger({ mode }: { mode: "income" | "expenses" }) {
  const [range, setRange] = useState<DateRangeValue>(() => {
    const today = new Date().toISOString().slice(0, 10);
    return { preset: "30d", from: today, to: today };
  });
  const [expenseTab, setExpenseTab] = useState<"operating_expense" | "inventory_purchase">(
    "operating_expense"
  );
  const [entries, setEntries] = useState<FinanceEntry[]>([]);
  const [shareholders, setShareholders] = useState<ShareholderOption[]>([]);
  const [categories, setCategories] = useState<string[]>(DEFAULT_EXPENSE_CATEGORIES);
  const [loading, setLoading] = useState(true);

  // Filters & Pagination
  const [searchQuery, setSearchQuery] = useState("");
  const [categoryFilter, setCategoryFilter] = useState("all");
  const [shareholderFilter, setShareholderFilter] = useState("all");
  const [fundingFilter, setFundingFilter] = useState("all");
  const [page, setPage] = useState(1);
  const [totalEntries, setTotalEntries] = useState(0);
  const [totalPages, setTotalPages] = useState(1);
  const [reloadTick, setReloadTick] = useState(0);

  // Editor state
  const [modalOpen, setModalOpen] = useState(false);
  const [editing, setEditing] = useState<FinanceEntry | null>(null);
  const [entryType, setEntryType] = useState<
    "other_income" | "operating_expense" | "inventory_purchase"
  >(mode === "income" ? "other_income" : "operating_expense");
  const [title, setTitle] = useState("");
  const [category, setCategory] = useState(
    mode === "income" ? INCOME_CATEGORIES[0] : DEFAULT_EXPENSE_CATEGORIES[0]
  );
  const [amountBdt, setAmountBdt] = useState("");
  const [txDate, setTxDate] = useState(() => new Date().toISOString().slice(0, 10));
  const [paymentMethod, setPaymentMethod] = useState("cash");
  const [paidByShareholderId, setPaidByShareholderId] = useState("");
  const [fundingSource, setFundingSource] = useState<"business_fund" | "personal_fund">(
    "business_fund"
  );
  const [referenceNumber, setReferenceNumber] = useState("");
  const [attachmentUrl, setAttachmentUrl] = useState("");
  const [description, setDescription] = useState("");
  const [saving, setSaving] = useState(false);
  const [archiveTarget, setArchiveTarget] = useState<FinanceEntry | null>(null);

  // Load shareholders once for expense attribution & filtering
  useEffect(() => {
    if (mode !== "expenses") return;
    let cancelled = false;
    fetch("/api/admin/finance/shareholders", { cache: "no-store" })
      .then((res) => (res.ok ? res.json() : null))
      .then((json) => {
        if (!cancelled && json?.shareholders) {
          setShareholders(json.shareholders);
        }
      })
      .catch(() => {});
    return () => {
      cancelled = true;
    };
  }, [mode, reloadTick]);

  // Load ledger entries
  useEffect(() => {
    let cancelled = false;
    const qs = new URLSearchParams();
    qs.set("preset", range.preset);
    if (range.preset === "custom") {
      qs.set("from", range.from);
      qs.set("to", range.to);
    }
    qs.set("entryType", mode === "income" ? "sales_income,other_income" : expenseTab);
    if (categoryFilter !== "all") qs.set("category", categoryFilter);
    if (mode === "expenses" && shareholderFilter !== "all") {
      qs.set("shareholderId", shareholderFilter);
    }
    if (mode === "expenses" && fundingFilter !== "all") {
      qs.set("fundingSource", fundingFilter);
    }
    if (searchQuery.trim()) qs.set("q", searchQuery.trim());
    qs.set("page", String(page));
    qs.set("limit", String(PAGE_LIMIT));

    fetch(`/api/admin/finance/entries?${qs.toString()}`, { cache: "no-store" })
      .then((res) => (res.ok ? res.json() : null))
      .then((json) => {
        if (!cancelled && json) {
          setEntries(json.entries ?? []);
          setTotalEntries(json.total ?? (json.entries ?? []).length);
          setTotalPages(json.totalPages ?? 1);
          if (Array.isArray(json.expenseCategories) && json.expenseCategories.length > 0) {
            setCategories(json.expenseCategories);
          }
        }
      })
      .finally(() => {
        if (!cancelled) setLoading(false);
      });
    return () => {
      cancelled = true;
    };
  }, [
    mode,
    expenseTab,
    range,
    categoryFilter,
    shareholderFilter,
    fundingFilter,
    searchQuery,
    page,
    reloadTick,
  ]);

  const loadEntries = useCallback(() => {
    setLoading(true);
    setReloadTick((t) => t + 1);
  }, []);

  const activeShareholders = shareholders.filter((s) => s.status === "active");

  const openCreate = () => {
    const defaultType = mode === "income" ? "other_income" : expenseTab;
    setEditing(null);
    setEntryType(defaultType);
    setTitle("");
    setCategory(
      defaultType === "other_income"
        ? INCOME_CATEGORIES[0]
        : defaultType === "inventory_purchase"
          ? "Inventory Restock"
          : categories[0] ?? DEFAULT_EXPENSE_CATEGORIES[0]
    );
    setAmountBdt("");
    setTxDate(new Date().toISOString().slice(0, 10));
    setPaymentMethod("cash");
    setPaidByShareholderId(
      mode === "expenses" && activeShareholders[0] ? activeShareholders[0].id : ""
    );
    setFundingSource("business_fund");
    setReferenceNumber("");
    setAttachmentUrl("");
    setDescription("");
    setModalOpen(true);
  };

  const openEdit = (entry: FinanceEntry) => {
    if (entry.sourceOrderId) return;
    setEditing(entry);
    setEntryType(entry.entryType === "sales_income" ? "other_income" : entry.entryType);
    setTitle(entry.title || entry.category);
    setCategory(entry.category);
    setAmountBdt(String(Math.round(entry.amountMinor / 100)));
    setTxDate(new Date(entry.transactionDate).toISOString().slice(0, 10));
    setPaymentMethod(entry.paymentMethod || "cash");
    setPaidByShareholderId(entry.paidByShareholderId ?? "");
    setFundingSource(entry.fundingSource ?? "business_fund");
    setReferenceNumber(entry.referenceNumber || "");
    setAttachmentUrl(entry.attachmentUrl || "");
    setDescription(entry.description || "");
    setModalOpen(true);
  };

  const handleSave = async (e: React.FormEvent) => {
    e.preventDefault();
    const amountMinor = Math.round((Number(amountBdt) || 0) * 100);
    if (amountMinor <= 0) {
      toast.error("Amount must be greater than 0");
      return;
    }

    setSaving(true);
    try {
      const payload = {
        entryType,
        title: title.trim() || category.trim(),
        category: category.trim(),
        amountMinor,
        transactionDate: txDate,
        paymentMethod,
        ...(mode === "expenses"
          ? {
              paidByShareholderId: paidByShareholderId || null,
              fundingSource,
            }
          : {}),
        referenceNumber: referenceNumber.trim(),
        attachmentUrl: attachmentUrl.trim(),
        description: description.trim(),
      };
      const url = editing
        ? `/api/admin/finance/entries/${editing.id}`
        : "/api/admin/finance/entries";
      const res = await fetch(url, {
        method: editing ? "PATCH" : "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(payload),
      });
      const json = await res.json();
      if (!res.ok) {
        toast.error(json.message || "Failed to save financial entry");
        return;
      }
      toast.success(editing ? "Financial entry updated" : "Financial entry recorded");
      setModalOpen(false);
      loadEntries();
    } finally {
      setSaving(false);
    }
  };

  const handleArchive = async () => {
    if (!archiveTarget) return;
    const res = await fetch(`/api/admin/finance/entries/${archiveTarget.id}`, {
      method: "DELETE",
    });
    const json = await res.json().catch(() => ({}));
    setArchiveTarget(null);
    if (!res.ok) {
      toast.error(json.message || "Failed to archive entry");
      return;
    }
    toast.success("Entry archived/reversed (audit history preserved)");
    loadEntries();
  };

  const totalMinor = entries.reduce((s, e) => s + (e.amountMinor || 0), 0);
  const orderDerivedTotal = entries
    .filter((e) => e.entryType === "sales_income")
    .reduce((s, e) => s + (e.amountMinor || 0), 0);
  const manualTotal = totalMinor - orderDerivedTotal;
  const personalPageTotal = entries
    .filter((e) => e.fundingSource === "personal_fund")
    .reduce((s, e) => s + (e.amountMinor || 0), 0);
  const businessPageTotal = entries
    .filter((e) => (e.fundingSource ?? "business_fund") === "business_fund")
    .reduce((s, e) => s + (e.amountMinor || 0), 0);

  return (
    <div className="space-y-6">
      <div className="flex flex-col gap-4 lg:flex-row lg:items-end lg:justify-between">
        <div>
          <p className="eyebrow eyebrow-tick mb-1.5">Finance Ledger</p>
          <h1 className="section-heading text-3xl">
            {mode === "income" ? "Income & Sales Ledger" : "Business Expenses"}
          </h1>
          <p className="mt-1 text-sm text-ink-muted">
            {mode === "income"
              ? "Delivered order income is automatically derived with duplicate protection; record non-sales income manually."
              : "Track expenses with shareholder attribution & funding source. Operating expenses integrate into P&L without double-counting inventory purchases."}
          </p>
        </div>
        <div className="flex flex-wrap items-center gap-2">
          <DateRangeFilter
            value={range}
            onChange={(next) => {
              setLoading(true);
              setPage(1);
              setRange(next);
            }}
            loading={loading}
            includeAllTime
          />
          <Button type="button" variant="brand" size="pill-sm" onClick={openCreate}>
            <Plus className="size-3.5" />
            {mode === "income"
              ? "Add Other Income"
              : expenseTab === "inventory_purchase"
                ? "Log Stock Purchase"
                : "Add Expense"}
          </Button>
        </div>
      </div>

      {/* Mode Switch for Expenses (Operating vs Inventory Purchases) */}
      {mode === "expenses" && (
        <div className="inline-flex rounded-full border border-line bg-surface p-1">
          <button
            type="button"
            onClick={() => {
              setLoading(true);
              setExpenseTab("operating_expense");
              setCategoryFilter("all");
              setPage(1);
            }}
            className={`rounded-full px-4 py-1.5 text-xs font-semibold transition-colors ${
              expenseTab === "operating_expense"
                ? "bg-bottle text-white"
                : "text-ink-muted hover:text-charcoal"
            }`}
          >
            Operating Expenses (P&L)
          </button>
          <button
            type="button"
            onClick={() => {
              setLoading(true);
              setExpenseTab("inventory_purchase");
              setCategoryFilter("all");
              setPage(1);
            }}
            className={`rounded-full px-4 py-1.5 text-xs font-semibold transition-colors ${
              expenseTab === "inventory_purchase"
                ? "bg-bottle text-white"
                : "text-ink-muted hover:text-charcoal"
            }`}
          >
            Inventory Purchases (Cash Flow Only)
          </button>
        </div>
      )}

      {/* Summary Strip */}
      <div className="grid gap-4 sm:grid-cols-3">
        <div className="rounded-2xl border border-line bg-surface p-4">
          <p className="text-xs text-ink-muted">
            {mode === "income"
              ? "Recognized Income (Page)"
              : expenseTab === "operating_expense"
                ? "Operating Expenses (Filtered)"
                : "Inventory Purchases (Filtered)"}
          </p>
          <p className="mt-1.5 text-2xl font-semibold text-forest">{formatMoney(totalMinor)}</p>
          <p className="text-[11px] text-ink-muted">{totalEntries} matching record(s)</p>
        </div>

        {mode === "income" ? (
          <>
            <div className="rounded-2xl border border-line bg-surface p-4">
              <p className="text-xs text-ink-muted">Auto-Derived Order Sales</p>
              <p className="mt-1.5 text-2xl font-semibold text-charcoal">
                {formatMoney(orderDerivedTotal)}
              </p>
              <p className="text-[11px] text-ink-muted">Synced from delivered orders</p>
            </div>
            <div className="rounded-2xl border border-line bg-surface p-4">
              <p className="text-xs text-ink-muted">Manual Non-Sales Income</p>
              <p className="mt-1.5 text-2xl font-semibold text-charcoal">
                {formatMoney(manualTotal)}
              </p>
              <p className="text-[11px] text-ink-muted">Offline, B2B, or other revenue</p>
            </div>
          </>
        ) : (
          <>
            <div className="rounded-2xl border border-line bg-surface p-4">
              <p className="text-xs text-ink-muted">Personally Funded (Shareholders)</p>
              <p className="mt-1.5 text-2xl font-semibold text-bottle">
                {formatMoney(personalPageTotal)}
              </p>
              <p className="text-[11px] text-ink-muted">Paid out-of-pocket (not sales revenue)</p>
            </div>
            <div className="rounded-2xl border border-line bg-surface p-4">
              <p className="text-xs text-ink-muted">Paid from Business Fund</p>
              <p className="mt-1.5 text-2xl font-semibold text-charcoal">
                {formatMoney(businessPageTotal)}
              </p>
              <p className="text-[11px] text-ink-muted flex items-center gap-1">
                <ShieldCheck className="size-3 text-bottle" /> Recorded once · no double-counting
              </p>
            </div>
          </>
        )}
      </div>

      {/* Search & Filters */}
      <div className="flex flex-wrap items-center justify-between gap-2.5">
        <div className="flex flex-wrap items-center gap-2">
          <div className="relative">
            <Search className="absolute top-1/2 left-3 size-3.5 -translate-y-1/2 text-ink-muted" />
            <Input
              value={searchQuery}
              onChange={(e) => {
                setLoading(true);
                setPage(1);
                setSearchQuery(e.target.value);
              }}
              placeholder="Search title, ref, partner..."
              className="h-9 w-56 ps-9 text-xs"
            />
          </div>

          <select
            aria-label="Filter by category"
            value={categoryFilter}
            onChange={(e) => {
              setLoading(true);
              setPage(1);
              setCategoryFilter(e.target.value);
            }}
            className="h-9 rounded-xl border border-line-strong bg-surface px-3 text-xs font-semibold"
          >
            <option value="all">All Categories</option>
            {(mode === "income" ? INCOME_CATEGORIES : categories).map((c) => (
              <option key={c} value={c}>
                {c}
              </option>
            ))}
          </select>

          {mode === "expenses" && (
            <>
              <select
                aria-label="Filter by shareholder"
                value={shareholderFilter}
                onChange={(e) => {
                  setLoading(true);
                  setPage(1);
                  setShareholderFilter(e.target.value);
                }}
                className="h-9 rounded-xl border border-line-strong bg-surface px-3 text-xs font-semibold"
              >
                <option value="all">All Paid By</option>
                {shareholders.map((s) => (
                  <option key={s.id} value={s.id}>
                    {s.name}
                    {s.status === "inactive" ? " (Archived)" : ""}
                  </option>
                ))}
              </select>

              <select
                aria-label="Filter by funding source"
                value={fundingFilter}
                onChange={(e) => {
                  setLoading(true);
                  setPage(1);
                  setFundingFilter(e.target.value);
                }}
                className="h-9 rounded-xl border border-line-strong bg-surface px-3 text-xs font-semibold"
              >
                <option value="all">All Funding Sources</option>
                <option value="personal_fund">Personal Fund</option>
                <option value="business_fund">Business Fund</option>
              </select>
            </>
          )}
        </div>

        <Button type="button" variant="ghost" size="pill-sm" onClick={loadEntries}>
          <RefreshCw className={`size-3.5 ${loading ? "animate-spin" : ""}`} />
          Refresh
        </Button>
      </div>

      {/* Entries Table */}
      <div className="overflow-x-auto rounded-2xl border border-line bg-surface">
        <table className="w-full text-left text-xs">
          <thead>
            <tr className="border-b border-line bg-ivory/70 text-ink-muted">
              <th className="px-4 py-3 font-semibold">Date</th>
              <th className="px-4 py-3 font-semibold">Title & Category</th>
              {mode === "expenses" && <th className="px-4 py-3 font-semibold">Paid By & Fund</th>}
              <th className="px-4 py-3 font-semibold">Notes & Ref</th>
              <th className="px-4 py-3 font-semibold">Method</th>
              <th className="px-4 py-3 text-right font-semibold">Amount</th>
              <th className="px-4 py-3 text-right font-semibold">Actions</th>
            </tr>
          </thead>
          <tbody className="divide-y divide-line">
            {entries.length === 0 ? (
              <tr>
                <td
                  colSpan={mode === "expenses" ? 7 : 6}
                  className="px-4 py-10 text-center text-ink-muted"
                >
                  {loading
                    ? "Loading ledger..."
                    : "No financial records found for these filters."}
                </td>
              </tr>
            ) : (
              entries.map((entry) => {
                const isOrderSynced = Boolean(entry.sourceOrderId);
                return (
                  <tr key={entry.id} className="hover:bg-ivory/40">
                    <td className="px-4 py-3 whitespace-nowrap text-ink-muted">
                      {new Date(entry.transactionDate).toLocaleDateString("en-GB")}
                    </td>
                    <td className="px-4 py-3">
                      <div className="flex flex-wrap items-center gap-1.5">
                        <span className="font-semibold text-charcoal">
                          {entry.title || entry.category}
                        </span>
                        {isOrderSynced && <Badge variant="sage">Order Sync</Badge>}
                      </div>
                      <p className="text-[11px] text-ink-muted">{entry.category}</p>
                    </td>
                    {mode === "expenses" && (
                      <td className="px-4 py-3">
                        <p className="font-medium text-charcoal">
                          {entry.paidByShareholderName || "Unassigned"}
                        </p>
                        <Badge
                          variant={entry.fundingSource === "personal_fund" ? "default" : "sand"}
                          className="mt-1"
                        >
                          {entry.fundingSource === "personal_fund"
                            ? "Personal Fund"
                            : "Business Fund"}
                        </Badge>
                      </td>
                    )}
                    <td className="px-4 py-3">
                      <p className="text-charcoal">{entry.description || "—"}</p>
                      <div className="flex flex-wrap items-center gap-2 text-[11px] text-ink-muted">
                        {entry.referenceNumber && <span>Ref: {entry.referenceNumber}</span>}
                        {entry.attachmentUrl && (
                          <a
                            href={entry.attachmentUrl}
                            target="_blank"
                            rel="noreferrer"
                            className="inline-flex items-center gap-0.5 text-bottle hover:underline"
                          >
                            Receipt <ExternalLink className="size-3" />
                          </a>
                        )}
                      </div>
                    </td>
                    <td className="px-4 py-3 uppercase text-[11px] font-semibold text-ink-muted">
                      {entry.paymentMethod}
                    </td>
                    <td className="px-4 py-3 text-right font-semibold text-charcoal">
                      {formatMoney(entry.amountMinor)}
                    </td>
                    <td className="px-4 py-3 text-right">
                      {isOrderSynced ? (
                        <span className="text-[11px] text-ink-muted">Managed via Orders</span>
                      ) : (
                        <div className="inline-flex items-center gap-1">
                          <Button
                            type="button"
                            variant="ghost"
                            size="icon-sm"
                            onClick={() => openEdit(entry)}
                          >
                            <Edit3 className="size-3.5" />
                          </Button>
                          <Button
                            type="button"
                            variant="ghost"
                            size="icon-sm"
                            onClick={() => setArchiveTarget(entry)}
                            className="text-destructive"
                            title="Archive / Reverse entry"
                          >
                            <Archive className="size-3.5" />
                          </Button>
                        </div>
                      )}
                    </td>
                  </tr>
                );
              })
            )}
          </tbody>
        </table>
      </div>

      {/* Pagination */}
      {totalPages > 1 && (
        <div className="flex items-center justify-between pt-1 text-xs text-ink-muted">
          <span>
            Page {page} of {totalPages} ({totalEntries} records)
          </span>
          <div className="flex items-center gap-2">
            <Button
              type="button"
              variant="brand-outline"
              size="pill-sm"
              disabled={page <= 1}
              onClick={() => {
                setLoading(true);
                setPage((p) => Math.max(1, p - 1));
              }}
            >
              <ChevronLeft className="size-3.5" />
              Prev
            </Button>
            <Button
              type="button"
              variant="brand-outline"
              size="pill-sm"
              disabled={page >= totalPages}
              onClick={() => {
                setLoading(true);
                setPage((p) => Math.min(totalPages, p + 1));
              }}
            >
              Next
              <ChevronRight className="size-3.5" />
            </Button>
          </div>
        </div>
      )}

      {/* Create / Edit Entry Modal */}
      {modalOpen && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-charcoal/50 p-4">
          <form
            onSubmit={handleSave}
            className="max-h-[90svh] w-full max-w-lg space-y-4 overflow-y-auto rounded-2xl border border-line bg-surface p-6 shadow-2xl"
          >
            <div className="flex items-center justify-between border-b border-line pb-3">
              <h2 className="text-lg font-semibold text-charcoal">
                {editing ? "Edit Financial Entry" : mode === "income" ? "New Income Entry" : "New Expense"}
              </h2>
              <Button
                type="button"
                variant="ghost"
                size="icon-sm"
                onClick={() => setModalOpen(false)}
              >
                <X className="size-4" />
              </Button>
            </div>

            <div className="space-y-1.5">
              <Label htmlFor="fin-title">
                {mode === "income" ? "Income Title *" : "Expense Title *"}
              </Label>
              <Input
                id="fin-title"
                required
                value={title}
                onChange={(e) => setTitle(e.target.value)}
                placeholder={
                  mode === "income"
                    ? "e.g. Dhaka Pop-up Weekend Sales"
                    : "e.g. Meta Ads Winter Campaign / Polybags"
                }
              />
            </div>

            <div className="grid gap-4 sm:grid-cols-2">
              <div className="space-y-1.5">
                <Label htmlFor="fin-cat">Category *</Label>
                {entryType === "operating_expense" ? (
                  <select
                    id="fin-cat"
                    value={category}
                    onChange={(e) => setCategory(e.target.value)}
                    className="flex h-11 w-full rounded-[12px] border border-line-strong bg-surface px-3 text-sm"
                  >
                    {categories.map((c) => (
                      <option key={c} value={c}>
                        {c}
                      </option>
                    ))}
                  </select>
                ) : entryType === "other_income" ? (
                  <select
                    id="fin-cat"
                    value={category}
                    onChange={(e) => setCategory(e.target.value)}
                    className="flex h-11 w-full rounded-[12px] border border-line-strong bg-surface px-3 text-sm"
                  >
                    {INCOME_CATEGORIES.map((c) => (
                      <option key={c} value={c}>
                        {c}
                      </option>
                    ))}
                  </select>
                ) : (
                  <Input
                    id="fin-cat"
                    required
                    value={category}
                    onChange={(e) => setCategory(e.target.value)}
                    placeholder="Inventory Restock"
                  />
                )}
              </div>

              <div className="space-y-1.5">
                <Label htmlFor="fin-amount">Amount (BDT ৳) *</Label>
                <Input
                  id="fin-amount"
                  type="number"
                  min={1}
                  required
                  value={amountBdt}
                  onChange={(e) => setAmountBdt(e.target.value)}
                />
              </div>

              {mode === "expenses" && (
                <>
                  <div className="space-y-1.5">
                    <Label htmlFor="fin-paidby">Paid By (Shareholder)</Label>
                    <select
                      id="fin-paidby"
                      value={paidByShareholderId}
                      onChange={(e) => setPaidByShareholderId(e.target.value)}
                      className="flex h-11 w-full rounded-[12px] border border-line-strong bg-surface px-3 text-sm"
                    >
                      <option value="">Unassigned / Store Cashbox</option>
                      {activeShareholders.map((s) => (
                        <option key={s.id} value={s.id}>
                          {s.name} ({s.ownershipPercent}%)
                        </option>
                      ))}
                      {editing?.paidByShareholderId &&
                        !activeShareholders.some((s) => s.id === editing.paidByShareholderId) && (
                          <option value={editing.paidByShareholderId}>
                            {editing.paidByShareholderName || "Archived Shareholder"} (Archived)
                          </option>
                        )}
                    </select>
                  </div>

                  <div className="space-y-1.5">
                    <Label htmlFor="fin-fund">Funding Source *</Label>
                    <select
                      id="fin-fund"
                      value={fundingSource}
                      onChange={(e) =>
                        setFundingSource(e.target.value as "business_fund" | "personal_fund")
                      }
                      className="flex h-11 w-full rounded-[12px] border border-line-strong bg-surface px-3 text-sm"
                    >
                      <option value="personal_fund">Personal Fund (Out of pocket)</option>
                      <option value="business_fund">Business Fund (DEKOY account)</option>
                    </select>
                  </div>
                </>
              )}

              <div className="space-y-1.5">
                <Label htmlFor="fin-date">Expense Date *</Label>
                <Input
                  id="fin-date"
                  type="date"
                  required
                  value={txDate}
                  onChange={(e) => setTxDate(e.target.value)}
                />
              </div>

              <div className="space-y-1.5">
                <Label htmlFor="fin-method">Payment Method</Label>
                <select
                  id="fin-method"
                  value={paymentMethod}
                  onChange={(e) => setPaymentMethod(e.target.value)}
                  className="flex h-11 w-full rounded-[12px] border border-line-strong bg-surface px-3 text-sm"
                >
                  <option value="cash">Cash</option>
                  <option value="bank">Bank Transfer</option>
                  <option value="bkash">bKash</option>
                  <option value="nagad">Nagad</option>
                  <option value="card">Card</option>
                </select>
              </div>

              <div className="space-y-1.5">
                <Label htmlFor="fin-ref">Reference Number</Label>
                <Input
                  id="fin-ref"
                  value={referenceNumber}
                  onChange={(e) => setReferenceNumber(e.target.value)}
                  placeholder="Invoice / Txn ID"
                />
              </div>

              <div className="space-y-1.5">
                <Label htmlFor="fin-att">Receipt / Invoice URL (Optional)</Label>
                <Input
                  id="fin-att"
                  value={attachmentUrl}
                  onChange={(e) => setAttachmentUrl(e.target.value)}
                  placeholder="https://..."
                />
              </div>
            </div>

            <div className="space-y-1.5">
              <Label htmlFor="fin-desc">Description (Optional)</Label>
              <Input
                id="fin-desc"
                value={description}
                onChange={(e) => setDescription(e.target.value)}
                placeholder="Additional details for audit history"
              />
            </div>

            <div className="flex justify-end gap-2 border-t border-line pt-4">
              <Button
                type="button"
                variant="brand-outline"
                size="pill-sm"
                onClick={() => setModalOpen(false)}
              >
                Cancel
              </Button>
              <Button type="submit" disabled={saving} variant="brand" size="pill-sm">
                {saving ? "Saving..." : "Save Entry"}
              </Button>
            </div>
          </form>
        </div>
      )}

      <AlertDialog
        open={Boolean(archiveTarget)}
        onOpenChange={(open) => !open && setArchiveTarget(null)}
      >
        <AlertDialogContent>
          <AlertDialogHeader>
            <AlertDialogTitle>Archive / reverse financial record?</AlertDialogTitle>
            <AlertDialogDescription>
              Historical financial records are soft-archived (never permanently destroyed) so P&L
              and shareholder audit trails stay intact.
            </AlertDialogDescription>
          </AlertDialogHeader>
          <AlertDialogFooter>
            <AlertDialogCancel>Cancel</AlertDialogCancel>
            <AlertDialogAction onClick={handleArchive}>Confirm Archive</AlertDialogAction>
          </AlertDialogFooter>
        </AlertDialogContent>
      </AlertDialog>
    </div>
  );
}
