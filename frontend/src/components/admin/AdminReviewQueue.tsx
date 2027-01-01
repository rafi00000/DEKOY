"use client";

import { useEffect, useState } from "react";
import { Button } from "@/components/ui/button";

type ReviewRow = {_id:string; productId?:{name:string}; rating:number; body:string; status:string};

export function AdminReviewQueue() {
  const [open,setOpen]=useState(false);
  const [status,setStatus]=useState("pending");
  const [page,setPage]=useState(1);
  const [revision,setRevision]=useState(0);
  const [result,setResult]=useState<{key:string;rows?:ReviewRow[];count?:number;failed?:boolean}>();
  const [saving,setSaving]=useState("");
  const [message,setMessage]=useState("");
  const key=`${status}:${page}:${revision}`;
  useEffect(()=>{
    if (!open) return;
    const controller=new AbortController();
    fetch(`/api/admin/reviews?status=${status}&page=${page}`,{signal:controller.signal})
      .then(async response=>{
        if (!response.ok) throw new Error("Reviews unavailable");
        const data=await response.json();
        if (!controller.signal.aborted) setResult({key,rows:data.reviews,count:data.count});
      })
      .catch(()=>{if (!controller.signal.aborted) setResult({key,failed:true});});
    return ()=>controller.abort();
  },[open,status,page,key]);
  const data=result?.key===key?result:undefined;

  async function moderate(id:string, next:"published"|"hidden") {
    setSaving(id);
    setMessage("");
    try {
      const response=await fetch(`/api/admin/reviews/${encodeURIComponent(id)}`,{
        method:"PATCH",headers:{"Content-Type":"application/json"},body:JSON.stringify({status:next}),
      });
      if (!response.ok) throw new Error("Moderation failed");
      if (page>1 && data?.rows?.length===1) setPage(page-1);
      setRevision(value=>value+1);
      setMessage(next==="published"?"Review published.":"Review hidden.");
    } catch { setMessage("Could not update the review."); } finally {setSaving("");}
  }

  return <section className="space-y-3 rounded-2xl border border-line bg-surface p-5">
    <h2 className="text-lg font-semibold">Product reviews</h2>
    <Button type="button" variant="outline" onClick={()=>setOpen(!open)} aria-expanded={open}>{open?"Close reviews":"Manage reviews"}</Button>
    {open && <>
      <label className="flex items-center gap-2 text-sm">Status
        <select className="min-h-11 rounded-lg border border-line px-2" value={status} onChange={e=>{setStatus(e.target.value);setPage(1);}}>
          <option value="pending">Pending</option><option value="published">Published</option><option value="hidden">Hidden</option>
        </select>
      </label>
      {!data && <p role="status" className="text-sm">Loading reviews…</p>}
      {data?.failed && <p role="alert" className="text-sm">Could not load reviews. <button type="button" className="underline" onClick={()=>setRevision(value=>value+1)}>Retry</button></p>}
      {data?.rows?.length===0 && <p className="text-sm text-ink-muted">No reviews in this queue.</p>}
      <ul className="divide-y divide-line">{data?.rows?.map(row=><li key={row._id} className="space-y-2 py-3">
        <p className="text-sm font-semibold">{row.productId?.name || "Unavailable product"} · {row.rating} / 5</p>
        <p className="whitespace-pre-line break-words text-sm">{row.body}</p>
        <div className="flex flex-wrap gap-2">
          {row.status!=="published" && <Button type="button" variant="brand" disabled={!!saving} onClick={()=>moderate(row._id,"published")}>Publish</Button>}
          {row.status!=="hidden" && <Button type="button" variant="outline" disabled={!!saving} onClick={()=>moderate(row._id,"hidden")}>Hide</Button>}
        </div>
      </li>)}</ul>
      {(data?.count??0)>25 && <div className="flex gap-2">
        <Button type="button" variant="outline" disabled={page<=1} onClick={()=>setPage(page-1)}>Previous</Button>
        <Button type="button" variant="outline" disabled={page*25>=(data?.count??0)} onClick={()=>setPage(page+1)}>Next</Button>
      </div>}
      {message && <p role="status" className="text-sm">{message}</p>}
    </>}
  </section>;
}
