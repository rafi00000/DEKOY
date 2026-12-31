"use client";

import Link from "next/link";
import { useEffect, useRef, useState, type FormEvent } from "react";
import { Button } from "@/components/ui/button";
import { Dialog, DialogContent, DialogDescription, DialogTitle } from "@/components/ui/dialog";
import { Sheet, SheetContent, SheetDescription, SheetHeader, SheetTitle, SheetTrigger } from "@/components/ui/sheet";
import { formatMoney } from "@/lib/money";
import {
  FinanceDateFilter, FinanceHeader, FinancePeriod, FinanceStatus, FinanceSummary,
  financeDate, financeDay, financeDialog, financeField, financePanel, financeQuery,
  initialFinanceRange, useFinanceData,
} from "./FinanceUi";

type ExpenseType = "operating_expense" | "inventory_purchase";
type Entry = {
  id: string;
  title?: string;
  category: string;
  amountMinor: number;
  transactionDate: string;
  entryType: "sales_income" | "other_income" | ExpenseType;
  fundingSource?: "business_fund" | "personal_fund";
  paidByShareholderId?: string;
  paidByShareholderName?: string;
  paymentMethod?: string;
  description?: string;
  referenceNumber?: string;
  attachmentUrl?: string;
  sourceOrderId?: string;
};

interface Ledger {
  range: { from: string; to: string };
  entries: Entry[];
  totalPages: number;
  expenseCategories: string[];
  categoryBreakdown: { category: string; amountMinor: number }[];
  totals: { incomeMinor: number; salesMinor: number; otherIncomeMinor: number; expensesMinor: number; personalMinor: number };
}
interface Shareholders {
  shareholders: { id: string; name: string; status: string }[];
}

const incomeCategories = ["Order Sales", "Offline Sales", "Wholesale", "Other Business Income"];
const methods = [["cash","Cash"],["bank","Bank transfer"],["bkash","bKash"],["nagad","Nagad"],["cod","Cash on delivery"],["other","Other"]];
const actionStyle = "inline-flex min-h-11 items-center rounded-lg px-2.5 text-sm font-semibold text-bottle hover:bg-sage/50";
const emptyFilters = { category:"", payer:"" };

export function AdminFinanceLedger({ mode }: { mode: "income" | "expenses" }) {
  const income = mode === "income";
  const title = income ? "Income" : "Expenses";
  const singular = income ? "Income" : "Expense";
  const [range, setRange] = useState(initialFinanceRange);
  const [expenseType, setExpenseType] = useState<ExpenseType>("operating_expense");
  const [revision, setRevision] = useState(0);
  const [page, setPage] = useState(1);
  const [search, setSearch] = useState("");
  const [query, setQuery] = useState("");
  const [filters, setFilters] = useState(emptyFilters);
  const [draftFilters, setDraftFilters] = useState(emptyFilters);
  const [filterOpen, setFilterOpen] = useState(false);
  const [editor, setEditor] = useState<Entry | "new" | null>(null);
  const [archive, setArchive] = useState<Entry | null>(null);
  const [saving, setSaving] = useState(false);
  const [actionError, setActionError] = useState("");
  const requestId = useRef("");

  useEffect(() => {
    const timer = window.setTimeout(() => { setQuery(search.trim()); setPage(1); }, 250);
    return () => window.clearTimeout(timer);
  }, [search]);

  const params = financeQuery(range);
  params.set("entryType", income ? "sales_income,other_income" : expenseType);
  params.set("page", String(page));
  if (query) params.set("q", query);
  if (filters.category) params.set("category", filters.category);
  if (filters.payer === "business_fund") params.set("fundingSource", "business_fund");
  else if (filters.payer) {
    params.set("fundingSource", "personal_fund");
    params.set("shareholderId", filters.payer);
  }

  const {data, loading, error} = useFinanceData<Ledger>(`/api/admin/finance/entries?${params}`, revision);
  const roster = useFinanceData<Shareholders>(income ? null : "/api/admin/finance/shareholders");
  const shareholders = roster.data?.shareholders ?? [];
  const categories = income ? incomeCategories : expenseType === "inventory_purchase"
    ? ["Inventory Purchase", "Stock Purchase", ...(data?.categoryBreakdown.map(row=>row.category) ?? [])]
    : [...(data?.expenseCategories ?? ["Other Operating Expenses"]), ...(data?.categoryBreakdown.map(row=>row.category) ?? [])];
  const categoryChoices = [...new Set([...categories, filters.category].filter(Boolean))];
  const totals = data?.totals;
  const reload = () => setRevision(value=>value+1);
  const startEdit = (entry: Entry | "new") => {
    if (entry === "new") {
      requestId.current = [...crypto.getRandomValues(new Uint8Array(12))]
        .map(value=>value.toString(16).padStart(2,"0")).join("");
    }
    setActionError("");
    setEditor(entry);
  };

  async function saveEntry(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (saving || !editor) return;
    const fields = new FormData(event.currentTarget);
    const amount = String(fields.get("amount")).trim();
    const amountMinor = Math.round(Number(amount) * 100);
    const name = String(fields.get("title")).trim();
    if (!name || !/^\d+(\.\d{1,2})?$/.test(amount) || !Number.isSafeInteger(amountMinor) || amountMinor <= 0) {
      setActionError("Enter a name and a positive amount with up to two decimal places.");
      return;
    }
    const existing = editor === "new" ? null : editor;
    const payer = income ? "" : String(fields.get("payer") ?? "");
    const transactionDate = String(fields.get("date"));
    const payload = {
      ...(existing ? {} : { requestId: requestId.current }),
      entryType: income ? "other_income" : expenseType,
      title: name, amountMinor,
      category: String(fields.get("category")),
      ...(existing && financeDay(new Date(existing.transactionDate)) === transactionDate ? {} : { transactionDate }),
      paymentMethod: String(fields.get("method")),
      description: String(fields.get("note")).trim(),
      ...(income ? {} : {
        fundingSource: payer ? "personal_fund" : "business_fund",
        ...(payer || !existing || existing.fundingSource === "personal_fund" ? { paidByShareholderId: payer || null } : {}),
      }),
    };
    setActionError("");
    setSaving(true);
    try {
      const response = await fetch(`/api/admin/finance/entries${existing ? `/${existing.id}` : ""}`, {
        method: existing ? "PATCH" : "POST",
        headers: { "Content-Type":"application/json" }, body: JSON.stringify(payload),
      });
      if (!response.ok) throw new Error((await response.json().catch(()=>null))?.message || "Could not save the entry.");
      setEditor(null);
      setPage(1);
      reload();
    } catch (failure) {
      setActionError(failure instanceof Error ? failure.message : "Could not save the entry.");
    } finally { setSaving(false); }
  }

  async function archiveEntry() {
    if (!archive || saving) return;
    setSaving(true);
    setActionError("");
    try {
      const response = await fetch(`/api/admin/finance/entries/${archive.id}`, {method:"DELETE"});
      if (!response.ok) throw new Error((await response.json().catch(()=>null))?.message || "Could not archive the entry.");
      setArchive(null);
      if (data?.entries.length === 1) setPage(value=>Math.max(1,value-1));
      reload();
    } catch (failure) {
      setActionError(failure instanceof Error ? failure.message : "Could not archive the entry.");
    } finally { setSaving(false); }
  }

  const existing = editor === "new" ? null : editor;
  const formCategories = [...new Set([...categories.filter(value=>value !== "Order Sales"), ...(existing ? [existing.category] : [])])];
  const maxCategory = data?.categoryBreakdown[0]?.amountMinor || 1;

  return <div className="space-y-4 sm:space-y-5">
    <FinanceHeader title={title} description={income ? "Income from delivered orders and other sources." : "Track what the business and shareholders have paid."}>
      <FinanceDateFilter value={range} onChange={value=>{ setRange(value); setPage(1); }} />
      <Button type="button" variant="brand" onClick={()=>startEdit("new")} className="min-h-11">Add {singular}</Button>
    </FinanceHeader>
    <FinancePeriod range={data?.range} />
    <FinanceSummary cards={income ? [
      {label:"Total Income",amount:totals?.incomeMinor}, {label:"Order Income",amount:totals?.salesMinor}, {label:"Other Income",amount:totals?.otherIncomeMinor},
    ] : [
      {label:"Total Expenses",amount:totals?.expensesMinor,note:expenseType === "inventory_purchase" ? "Inventory purchases" : "Operating expenses"},
      {label:"Shareholders Paid",amount:totals?.personalMinor}, {label:"Business Paid",amount:totals && totals.expensesMinor - totals.personalMinor},
    ]} />
    <FinanceStatus loading={loading} error={error} onRetry={reload} />
    {!income && !!data?.categoryBreakdown.length && <section className={financePanel} aria-labelledby="expense-categories">
      <h2 id="expense-categories" className="text-lg font-semibold">Expenses by Category</h2>
      <ul className="mt-3 grid gap-3 sm:grid-cols-2 sm:gap-x-6">
        {data.categoryBreakdown.map(row=><li key={row.category} className="min-w-0">
          <div className="flex flex-wrap justify-between gap-x-2 text-sm"><span>{row.category}</span><span className="font-semibold tabular-nums">{formatMoney(row.amountMinor)}</span></div>
          <div aria-hidden="true" className="mt-1 h-2 rounded-full bg-ivory"><div className="h-full rounded-full bg-bottle" style={{width:`${row.amountMinor / maxCategory * 100}%`}} /></div>
        </li>)}
      </ul>
    </section>}
    <section className={financePanel} aria-labelledby="finance-transactions">
      <h2 id="finance-transactions" className="text-lg font-semibold">Transactions</h2>
      <div className="my-3 flex flex-wrap items-center gap-2">
        <input type="search" aria-label="Search transactions" placeholder="Search transactions" value={search} onChange={event=>setSearch(event.target.value)} className={`${financeField} sm:w-56`} />
        {!income && <select aria-label="Expense type" value={expenseType} onChange={event=>{
          setExpenseType(event.target.value as ExpenseType); setPage(1); setFilters(value=>({...value,category:""}));
        }} className={`${financeField} w-auto`}>
          <option value="operating_expense">Operating expenses</option><option value="inventory_purchase">Inventory purchases</option>
        </select>}
        <Sheet open={filterOpen} onOpenChange={open=>{ if(open) setDraftFilters(filters); setFilterOpen(open); }}>
          <SheetTrigger asChild><Button type="button" variant="outline" className="min-h-11">Filters{filters.category || filters.payer ? " · Applied" : ""}</Button></SheetTrigger>
          <SheetContent side="right" className="w-full max-w-sm overflow-y-auto p-5">
            <SheetHeader><SheetTitle>Transaction filters</SheetTitle><SheetDescription>Choose which transactions to show.</SheetDescription></SheetHeader>
            <label className="mt-5 grid gap-1 text-sm">Category<select className={financeField} value={draftFilters.category} onChange={e=>setDraftFilters({...draftFilters,category:e.target.value})}><option value="">All categories</option>{categoryChoices.map(value=><option key={value}>{value}</option>)}</select></label>
            {!income && <label className="mt-3 grid gap-1 text-sm">Paid by<select className={financeField} value={draftFilters.payer} onChange={e=>setDraftFilters({...draftFilters,payer:e.target.value})}><option value="">Everyone</option><option value="business_fund">Business Fund</option>{shareholders.map(person=><option key={person.id} value={person.id}>{person.name}</option>)}</select></label>}
            <div className="mt-4 flex gap-2"><Button variant="brand" type="button" className="min-h-11" onClick={()=>{setFilters(draftFilters);setPage(1);setFilterOpen(false);}}>Apply</Button>
            <Button variant="ghost" type="button" className="min-h-11" onClick={()=>{setDraftFilters(emptyFilters);setFilters(emptyFilters);setPage(1);setFilterOpen(false);}}>Clear</Button></div>
          </SheetContent>
        </Sheet>
      </div>
      {data && data.entries.length === 0 && <p className="py-4 text-sm text-ink-muted">No transactions match this period and filter.</p>}
      {!!data?.entries.length && <div className="grid gap-2">
        <div aria-hidden="true" className={`hidden gap-3 px-3 text-[13px] font-semibold text-ink-muted lg:grid ${income ? "lg:grid-cols-[7rem_minmax(0,2fr)_minmax(0,1fr)_minmax(5rem,auto)_9.5rem]" : "lg:grid-cols-[6rem_minmax(0,1.5fr)_minmax(0,1fr)_minmax(0,1fr)_minmax(5rem,auto)_9.5rem]"}`}>
          <span>Date</span><span>{income ? "Income source" : "Expense name"}</span><span>Category</span>{!income && <span>Paid by</span>}<span>Amount</span><span>Actions</span>
        </div>
        {data.entries.map(entry=><article key={entry.id} className="rounded-xl border border-line px-3 py-2">
          <div className={`grid min-w-0 grid-cols-[minmax(0,1fr)_auto] items-center gap-x-3 gap-y-1.5 text-sm [overflow-wrap:anywhere] ${income ? "lg:grid-cols-[7rem_minmax(0,2fr)_minmax(0,1fr)_minmax(5rem,auto)_9.5rem]" : "lg:grid-cols-[6rem_minmax(0,1.5fr)_minmax(0,1fr)_minmax(0,1fr)_minmax(5rem,auto)_9.5rem]"}`}>
            <time dateTime={entry.transactionDate} className="order-3 text-ink-muted lg:order-none">{financeDate(entry.transactionDate)}</time>
            <span className="order-1 font-semibold lg:order-none">{entry.title || entry.category}</span>
            <span className="order-4 text-ink-muted lg:order-none">{entry.category}</span>
            {!income && <span className="order-5 col-span-2 text-ink-muted lg:order-none lg:col-span-1">{entry.fundingSource === "personal_fund" ? entry.paidByShareholderName || "Shareholder" : "Business Fund"}</span>}
            <span className="order-2 text-right font-semibold tabular-nums lg:order-none">{formatMoney(entry.amountMinor)}</span>
            <div className="order-6 col-span-2 flex flex-wrap lg:order-none lg:col-span-1">
              {entry.sourceOrderId ? <Link className={actionStyle} href={`/admin/orders?order=${entry.sourceOrderId}`}>Open order</Link> : <>
                <button className={actionStyle} type="button" onClick={()=>startEdit(entry)}>Edit</button>
                <button className={`${actionStyle} text-destructive`} type="button" onClick={()=>{setActionError("");setArchive(entry);}}>Archive</button>
              </>}
            </div>
          </div>
          <details className="border-t border-line text-sm text-ink-muted">
            <summary className="flex min-h-11 cursor-pointer items-center font-semibold text-bottle">Transaction details</summary>
            <div className="grid gap-1 pb-2 [overflow-wrap:anywhere]">
              <p>Payment method · {methods.find(([key])=>key===entry.paymentMethod)?.[1] || entry.paymentMethod || "Unspecified"}</p>
              {entry.referenceNumber && <p>Reference · {entry.referenceNumber}</p>}
              {entry.description && <p>{entry.description}</p>}
              {entry.paidByShareholderName && entry.fundingSource !== "personal_fund" && <p>Attributed shareholder · {entry.paidByShareholderName}</p>}
              {entry.attachmentUrl?.startsWith("https://") && <a className="text-bottle underline" href={entry.attachmentUrl} target="_blank" rel="noreferrer">View attachment</a>}
            </div>
          </details>
        </article>)}
      </div>}
      {!!data && data.totalPages > 1 && <nav aria-label="Transaction pages" className="mt-3 flex flex-wrap items-center justify-between gap-2 text-sm">
        <span>Page {page} of {data.totalPages}</span><div className="flex gap-2">
          <Button variant="outline" disabled={page<=1} onClick={()=>setPage(page-1)}>Previous</Button><Button variant="outline" disabled={page>=data.totalPages} onClick={()=>setPage(page+1)}>Next</Button>
        </div>
      </nav>}
    </section>
    <Dialog open={!!editor} onOpenChange={open=>{if(!open && !saving) setEditor(null);}}>
      {editor && <DialogContent className={financeDialog}>
        <DialogTitle>{existing ? "Edit" : "Add"} {singular}</DialogTitle>
        <DialogDescription>{income ? "Record income from another source." : expenseType === "inventory_purchase" ? "Record an inventory purchase." : "Record a business expense."}</DialogDescription>
        <form key={existing?.id || "new"} className="mt-4 grid gap-3" onSubmit={saveEntry}>
          <label className="grid gap-1 text-sm">{income ? "Income title" : "Expense name"}<input name="title" className={financeField} required maxLength={160} defaultValue={existing?.title} /></label>
          <label className="grid gap-1 text-sm">Amount (BDT)<input name="amount" className={financeField} inputMode="decimal" required defaultValue={existing ? (existing.amountMinor/100).toFixed(2) : ""} /></label>
          <label className="grid gap-1 text-sm">Category<select name="category" className={financeField} defaultValue={existing?.category} required>{formCategories.map(value=><option key={value}>{value}</option>)}</select></label>
          <label className="grid gap-1 text-sm">Date<input name="date" className={financeField} type="date" required defaultValue={existing ? financeDay(new Date(existing.transactionDate)) : financeDay()} /></label>
          {!income && <label className="grid gap-1 text-sm">Paid by<select name="payer" className={financeField} defaultValue={existing?.fundingSource === "personal_fund" ? existing.paidByShareholderId : ""}>
            <option value="">Business Fund</option>{shareholders.filter(person=>person.status === "active" || person.id === existing?.paidByShareholderId).map(person=><option key={person.id} value={person.id}>{person.name}</option>)}
            {existing?.fundingSource === "personal_fund" && existing.paidByShareholderId && !shareholders.some(person=>person.id === existing.paidByShareholderId) && <option value={existing.paidByShareholderId}>{existing.paidByShareholderName || "Historical shareholder"}</option>}
          </select>{roster.error && <span className="text-destructive">{roster.error}</span>}</label>}
          <label className="grid gap-1 text-sm">Payment method<select name="method" className={financeField} defaultValue={existing?.paymentMethod || "cash"}>
            {methods.map(([key,label])=><option key={key} value={key}>{label}</option>)}
            {existing?.paymentMethod && !methods.some(([key])=>key === existing.paymentMethod) && <option>{existing.paymentMethod}</option>}
          </select></label>
          <label className="grid gap-1 text-sm">Note (optional)<textarea name="note" className={`${financeField} py-2`} maxLength={500} defaultValue={existing?.description} /></label>
          {actionError && <p role="alert" className="text-sm text-destructive">{actionError}</p>}
          <div className="flex justify-end gap-2"><Button type="button" variant="ghost" onClick={()=>setEditor(null)} disabled={saving}>Cancel</Button><Button type="submit" variant="brand" className="min-h-11" disabled={saving}>{saving ? "Saving…" : "Save entry"}</Button></div>
        </form>
      </DialogContent>}
    </Dialog>
    <Dialog open={!!archive} onOpenChange={open=>{if(!open && !saving) setArchive(null);}}>
      {archive && <DialogContent className={financeDialog}>
        <DialogTitle>Archive transaction</DialogTitle>
        <DialogDescription>{archive.title || archive.category} will be removed from reports and kept in the audit history.</DialogDescription>
        {actionError && <p role="alert" className="mt-3 text-sm text-destructive">{actionError}</p>}
        <div className="mt-4 flex justify-end gap-2"><Button type="button" variant="ghost" disabled={saving} onClick={()=>setArchive(null)}>Cancel</Button><Button type="button" variant="destructive" disabled={saving} onClick={archiveEntry}>Archive</Button></div>
      </DialogContent>}
    </Dialog>
  </div>;
}
