"use client";

import { useState } from "react";
import { toast } from "sonner";
import { formatMoney } from "@/lib/money";
import { Button } from "@/components/ui/button";
import { Dialog, DialogContent, DialogDescription, DialogTitle } from "@/components/ui/dialog";
import {
  FinanceDateFilter, FinanceHeader, FinancePeriod, FinanceStatus, FinanceSummary,
  financeDate, financeDialog, financeField, financePanel, financeQuery,
  initialFinanceRange, useFinanceData,
} from "./FinanceUi";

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
  historyTotal: number;
  historyPageSize: number;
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
  const [range, setRange] = useState(initialFinanceRange);
  const [selectedHistoryShareholder, setSelectedHistoryShareholder] = useState("all");
  const [historyPage, setHistoryPage] = useState(1);
  const [reloadTick, setReloadTick] = useState(0);
  const query = financeQuery(range);
  if (selectedHistoryShareholder !== "all") query.set("shareholderId", selectedHistoryShareholder);
  query.set("page", String(historyPage));
  const rosterResult = useFinanceData<{ shareholders: ShareholderRecord[] }>("/api/admin/finance/shareholders", reloadTick);
  const summaryResult = useFinanceData<SummaryPayload>(`/api/admin/finance/shareholders/summary?${query}`, reloadTick);
  const roster = rosterResult.data?.shareholders ?? [];
  const summaryData = summaryResult.data;
  const loading = rosterResult.loading || summaryResult.loading;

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

  const refresh = () => setReloadTick(tick=>tick+1);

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
    setRemoveRebalance(sh.status === "active" ? distributeEqually(remainingActive.map((r) => r.id)) : {});
  };

  const editorActiveTotal = (() => {
    const selfVal = shStatus === "active" ? Number(shPct) || 0 : 0;
    const othersVal = Object.values(rebalanceMap).reduce((s, v) => s + (Number(v) || 0), 0);
    return Number((selfVal + othersVal).toFixed(2));
  })();

  const handleSaveShareholder = async (e: React.FormEvent) => {
    e.preventDefault();
    if (editorActiveTotal !== 100) {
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
    } catch {
      toast.error("Could not save the shareholder change. Try again.");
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
    if (splitTotal !== 100) {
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
    } catch {
      toast.error("Could not save the shareholder change. Try again.");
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
    if (removeTarget.status === "active" && removeRebalanceTotal !== 100) {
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
      if (selectedHistoryShareholder === removeTarget.id && !json.archived) setSelectedHistoryShareholder("all");
      setHistoryPage(1);
      refresh();
    } catch {
      toast.error("Could not save the shareholder change. Try again.");
    } finally {
      setSaving(false);
    }
  };

  const summary = summaryData?.summary;
  const contributing = summary?.shareholders.filter(person=>person.status === "active" || person.personalFundedMinor > 0) ?? [];
  const highest = Math.max(1,...contributing.map(person=>person.personalFundedMinor));
  const pages = Math.max(1,Math.ceil((summaryData?.historyTotal ?? 0)/(summaryData?.historyPageSize ?? 25)));
  const showHistory = (id: string) => { setSelectedHistoryShareholder(id);setHistoryPage(1); };
  const ownership = activeRoster.reduce((sum,person)=>sum+person.ownershipPercent,0);

  return <div className="space-y-4 sm:space-y-5">
    <FinanceHeader title="Shareholders" description="Track personal spending and manage ownership.">
      <FinanceDateFilter value={range} onChange={value=>{setRange(value);setHistoryPage(1);}} />
      <Button type="button" variant="outline" className="min-h-11" disabled={!activeRoster.length} onClick={openSplitModal}>Adjust ownership</Button>
      <Button type="button" variant="brand" className="min-h-11" disabled={!rosterResult.data} onClick={openCreate}>Add shareholder</Button>
    </FinanceHeader>
    <FinancePeriod range={summaryData?.range} />
    <FinanceSummary cards={[
      {label:"Total Personal Contributions",amount:summary?.personalFundedMinor},
      {label:"Equal Share per Person",amount:summary?.activeShareholderCount ? summary.equalPersonalBenchmarkMinor : undefined,
        note:summary?.activeShareholderCount ? `Informational comparison across ${summary.activeShareholderCount} active shareholders` : "Informational comparison"},
    ]} />
    <FinanceStatus loading={loading} error={rosterResult.error || summaryResult.error} onRetry={refresh} />
    <section aria-labelledby="shareholder-roster">
      <div className="mb-2 flex flex-wrap items-center justify-between gap-2">
        <h2 id="shareholder-roster" className="text-lg font-semibold">Shareholder Roster</h2>
        {!!activeRoster.length && <p className={`text-sm ${Math.round(ownership*100) === 10000 ? "text-ink-muted" : "text-destructive"}`}>{Number(ownership.toFixed(2))}% active ownership</p>}
      </div>
      {rosterResult.data && !roster.length && <p className={financePanel}>No shareholders have been added.</p>}
      <div className="grid gap-3 sm:grid-cols-2 xl:grid-cols-4">
        {roster.map(person=>{
          const stats = summary?.shareholders.find(row=>row.shareholderId === person.id);
          const diff = stats?.differenceFromEqualMinor;
          const progress = !stats ? 0 : stats.equalBenchmarkMinor > 0 ? Math.round(stats.personalFundedMinor/stats.equalBenchmarkMinor*100) : 0;
          const active = person.status === "active";
          return <article key={person.id} className={`${financePanel} flex flex-col justify-between`}>
            <button className="min-h-11 w-full text-left hover:text-bottle" type="button" aria-pressed={selectedHistoryShareholder === person.id} onClick={()=>{
              showHistory(person.id);
              document.getElementById("shareholder-history")?.focus();
            }}>
              <span className="flex min-w-0 items-center gap-2.5">
                <span aria-hidden="true" className="grid size-10 shrink-0 place-items-center rounded-full bg-sage text-sm font-bold text-forest">{person.name.trim().split(/\s+/).slice(0,2).map(part=>part[0]).join("").toUpperCase()}</span>
                <span className="min-w-0 [overflow-wrap:anywhere]"><span className="block font-semibold">{person.name}</span><span className="block text-sm text-ink-muted">{active ? `${person.ownershipPercent}% ownership` : "Archived"}</span></span>
              </span>
              <span className="mt-3 block text-xl font-bold tabular-nums [overflow-wrap:anywhere]">{stats ? formatMoney(stats.personalFundedMinor) : "—"}</span>
              <span className="block text-sm text-ink-muted">Personally contributed</span>
              {active && !!stats?.equalBenchmarkMinor && <>
                <progress aria-label={`${progress}% of equal share`} value={Math.min(progress,100)} max={100} className="mt-2 block h-2 w-full accent-bottle" />
                <span className="mt-1 block text-sm text-ink-muted">{progress}% of equal share</span>
              </>}
              <span className="mt-1 block text-sm text-ink-muted">{active && diff !== undefined ? diff === 0 ? "At equal share" : `${formatMoney(Math.abs(diff))} ${diff < 0 ? "below" : "above"} equal share` : "View expense history"}</span>
            </button>
            <div className="mt-2 flex flex-wrap gap-1 border-t border-line pt-1">
              <Button type="button" variant="ghost" size="sm" className="min-h-11" onClick={()=>openEdit(person)}>Edit</Button>
              {(active || person.expenseCount === 0) && <Button type="button" variant="ghost" size="sm" className="min-h-11 text-destructive" onClick={()=>openRemoveModal(person)}>{person.expenseCount ? "Archive" : "Remove"}</Button>}
            </div>
          </article>;
        })}
      </div>
    </section>
    {!!contributing.length && <section className={financePanel}>
      <h2 className="text-lg font-semibold">Personal Contributions by Shareholder</h2>
      <ul className="mt-3 grid gap-3">
        {contributing.map(person=><li key={person.shareholderId} className="min-w-0">
          <div className="flex flex-wrap justify-between gap-x-3 text-sm"><span>{person.name}</span><span className="font-semibold tabular-nums">{formatMoney(person.personalFundedMinor)}</span></div>
          <div aria-hidden="true" className="mt-1 h-2 rounded-full bg-ivory"><div className="h-full rounded-full bg-bottle" style={{width:`${person.personalFundedMinor/highest*100}%`}} /></div>
        </li>)}
      </ul>
    </section>}
    <section className={financePanel}>
      <div className="mb-3 flex flex-wrap items-center justify-between gap-2">
        <h2 id="shareholder-history" tabIndex={-1} className="text-lg font-semibold">Expense History</h2>
        <select className={`${financeField} w-auto max-w-full`} aria-label="Expense history shareholder" value={selectedHistoryShareholder} onChange={event=>showHistory(event.target.value)}>
          <option value="all">All shareholders</option>{roster.map(person=><option key={person.id} value={person.id}>{person.name}</option>)}
        </select>
      </div>
      {summaryData && !summaryData.history.length && <p className="text-sm text-ink-muted">No shareholder expenses for this selection.</p>}
      <ul className="divide-y divide-line">
        {summaryData?.history.map(row=><li key={row.id} className="grid grid-cols-[minmax(0,1fr)_auto] gap-x-3 gap-y-1 py-3 text-sm sm:grid-cols-[8rem_minmax(0,1fr)_minmax(0,1fr)_auto]">
          <time className="order-3 text-ink-muted sm:order-none" dateTime={row.transactionDate}>{financeDate(row.transactionDate)}</time>
          <div className="order-1 min-w-0 [overflow-wrap:anywhere] sm:order-none"><p className="font-semibold">{row.title}</p><p className="text-ink-muted">{row.category}</p></div>
          <div className="order-4 text-ink-muted sm:order-none">{row.paidByShareholderName}<p>{row.fundingSource === "personal_fund" ? "Personal funds" : "Business funds"}</p></div>
          <span className="order-2 text-right font-semibold tabular-nums sm:order-none">{formatMoney(row.amountMinor)}</span>
          {(row.description || row.referenceNumber || row.attachmentUrl) && <details className="order-5 col-span-full text-ink-muted">
            <summary className="flex min-h-11 cursor-pointer items-center text-bottle">Expense details</summary>
            {row.description && <p className="[overflow-wrap:anywhere]">{row.description}</p>}
            {row.referenceNumber && <p className="[overflow-wrap:anywhere]">Reference · {row.referenceNumber}</p>}
            {row.attachmentUrl.startsWith("https://") && <a className="text-bottle underline" href={row.attachmentUrl} target="_blank" rel="noreferrer">View attachment</a>}
          </details>}
        </li>)}
      </ul>
      {pages>1 && <nav aria-label="Expense history pages" className="mt-3 flex flex-wrap items-center justify-between gap-2 text-sm">
        <span>Page {historyPage} of {pages}</span><div className="flex gap-2"><Button variant="outline" disabled={historyPage<=1} onClick={()=>setHistoryPage(historyPage-1)}>Previous</Button><Button variant="outline" disabled={historyPage>=pages} onClick={()=>setHistoryPage(historyPage+1)}>Next</Button></div>
      </nav>}
    </section>
    <Dialog open={!!editorMode} onOpenChange={open=>{if(!open && !saving)setEditorMode(null);}}>
      {editorMode && <DialogContent className={financeDialog}>
        <DialogTitle>{editorMode === "create" ? "Add Shareholder" : "Edit Shareholder"}</DialogTitle>
        <DialogDescription>Active ownership must add up to 100%.</DialogDescription>
        <form className="mt-4 grid gap-3" onSubmit={handleSaveShareholder}>
          <label className="grid gap-1 text-sm">Name<input className={financeField} required maxLength={120} value={shName} onChange={event=>setShName(event.target.value)} /></label>
          <label className="grid gap-1 text-sm">Status<select className={financeField} value={shStatus} onChange={event=>setShStatus(event.target.value as "active" | "inactive")}><option value="active">Active</option><option value="inactive">Archived</option></select></label>
          {shStatus === "active" && <OwnershipField name={shName || "New shareholder"} value={shPct} onChange={setShPct} />}
          <OwnershipFields values={rebalanceMap} people={roster} onChange={setRebalanceMap} />
          <p className="text-sm font-semibold">Active ownership · {editorActiveTotal}%</p>
          <label className="grid gap-1 text-sm">Note (optional)<textarea className={`${financeField} py-2`} maxLength={500} value={shNotes} onChange={event=>setShNotes(event.target.value)} /></label>
          <SaveActions saving={saving} disabled={editorActiveTotal !== 100} cancel={()=>setEditorMode(null)} />
        </form>
      </DialogContent>}
    </Dialog>
    <Dialog open={splitOpen} onOpenChange={open=>{if(!saving)setSplitOpen(open);}}>
      {splitOpen && <DialogContent className={financeDialog}>
        <DialogTitle>Adjust Ownership</DialogTitle>
        <DialogDescription>Active ownership must add up to 100%.</DialogDescription>
        <form className="mt-4 grid gap-3" onSubmit={handleSaveSplit}>
          <OwnershipFields values={splitAlloc} people={roster} onChange={setSplitAlloc} />
          <p className="text-sm font-semibold">Active ownership · {splitTotal}%</p>
          <SaveActions saving={saving} disabled={splitTotal !== 100} cancel={()=>setSplitOpen(false)} />
        </form>
      </DialogContent>}
    </Dialog>
    <Dialog open={!!removeTarget} onOpenChange={open=>{if(!open && !saving)setRemoveTarget(null);}}>
      {removeTarget && <DialogContent className={financeDialog}>
        <DialogTitle>{removeTarget.expenseCount ? "Archive" : "Remove"} Shareholder</DialogTitle>
        <DialogDescription>{removeTarget.expenseCount ? `${removeTarget.name} will be archived and their expense history will be kept.` : `${removeTarget.name} will be removed from the roster.`}</DialogDescription>
        <div className="mt-4 grid gap-3">
          {removeTarget.status === "active" && <>
            <OwnershipFields values={removeRebalance} people={roster} onChange={setRemoveRebalance} />
            <p className="text-sm font-semibold">{Object.keys(removeRebalance).length ? `Remaining ownership · ${removeRebalanceTotal}%` : "Add another active shareholder before removing the last one."}</p>
          </>}
          <div className="flex flex-wrap justify-end gap-2">
            <Button type="button" variant="ghost" disabled={saving} onClick={()=>setRemoveTarget(null)}>Cancel</Button>
            <Button type="button" variant="destructive" className="min-h-11" disabled={saving || (removeTarget.status === "active" && removeRebalanceTotal !== 100)} onClick={handleConfirmRemove}>
              {saving ? "Saving…" : removeTarget.expenseCount ? "Archive" : "Remove"}
            </Button>
          </div>
        </div>
      </DialogContent>}
    </Dialog>
  </div>;
}

function OwnershipField({name,value,onChange}: {name:string;value:string;onChange:(value:string)=>void}) {
  return <label className="grid grid-cols-[minmax(0,1fr)_6rem] items-center gap-2 text-sm">
    <span className="[overflow-wrap:anywhere]">{name} (%)</span><input type="number" min={0} max={100} step=".01" required className={financeField} value={value} onChange={event=>onChange(event.target.value)} />
  </label>;
}

function OwnershipFields({values,people,onChange}: {values:Record<string,string>;people:ShareholderRecord[];onChange:(values:Record<string,string>)=>void}) {
  if (!Object.keys(values).length) return null;
  return <div className="grid gap-2">
    {Object.entries(values).map(([id,value])=><OwnershipField key={id} name={people.find(person=>person.id===id)?.name || "Shareholder"} value={value} onChange={next=>onChange({...values,[id]:next})} />)}
  </div>;
}

function SaveActions({saving,disabled,cancel}: {saving:boolean;disabled:boolean;cancel:()=>void}) {
  return <div className="flex justify-end gap-2"><Button type="button" variant="ghost" disabled={saving} onClick={cancel}>Cancel</Button><Button type="submit" variant="brand" className="min-h-11" disabled={saving || disabled}>{saving ? "Saving…" : "Save"}</Button></div>;
}
