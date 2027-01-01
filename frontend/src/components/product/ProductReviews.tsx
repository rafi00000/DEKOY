"use client";

import Link from "next/link";
import { useEffect, useState } from "react";
import { Button } from "@/components/ui/button";
import { useCustomerStore } from "@/stores/useCustomerStore";

type Review = { rating: number; body: string; createdAt: string };

export function ProductReviews({ productId }: { productId: string }) {
  const customer = useCustomerStore(state => state.customer);
  const loaded = useCustomerStore(state => state.loaded);
  const [result, setResult] = useState<{productId:string; reviews?:Review[]; error?:boolean}>();
  const [revision, setRevision] = useState(0);
  const [submitting, setSubmitting] = useState(false);
  const [message, setMessage] = useState("");
  const [submitted, setSubmitted] = useState(false);

  useEffect(() => {
    const controller = new AbortController();
    fetch(`/api/reviews/${encodeURIComponent(productId)}`, { signal: controller.signal })
      .then(async response => {
        if (!response.ok) throw new Error("Reviews unavailable");
        const data = await response.json() as {reviews: Review[]};
        if (!controller.signal.aborted) setResult({productId,reviews:data.reviews});
      })
      .catch(() => { if (!controller.signal.aborted) setResult({productId,error:true}); });
    return () => controller.abort();
  }, [productId,revision]);

  const data = result?.productId === productId ? result : undefined;
  return <section aria-labelledby="product-reviews" className="page-container space-y-4 pb-14">
    <h2 id="product-reviews" className="section-heading text-2xl">Customer reviews</h2>
    {!data && <p role="status" className="text-sm text-ink-muted">Loading reviews…</p>}
    {data?.error && <p role="alert" className="text-sm">Could not load reviews. <button className="text-bottle underline" onClick={()=>{setResult(undefined);setRevision(value=>value+1);}}>Retry</button></p>}
    {data?.reviews?.length === 0 && <p className="text-sm text-ink-muted">No published reviews yet.</p>}
    {!!data?.reviews?.length && <ul className="grid gap-3 sm:grid-cols-2">
      {data.reviews.map((review,i)=><li key={`${review.createdAt}:${i}`} className="min-w-0 rounded-xl border border-line bg-surface p-4">
        <p className="text-sm font-semibold">{review.rating} / 5 <span className="ml-2 font-normal text-ink-muted">Verified purchase</span></p>
        <p className="mt-2 whitespace-pre-line break-words text-sm">{review.body}</p>
      </li>)}
    </ul>}
    {loaded && !customer && <Link href="/login" className="text-sm font-semibold text-bottle underline">Sign in to review a purchase</Link>}
    {customer && !submitted && <details className="max-w-xl">
      <summary className="min-h-11 cursor-pointer py-2 font-semibold text-bottle">Write a review</summary>
      <form className="grid gap-3" onSubmit={async event=>{
        event.preventDefault();
        if (submitting) return;
        const fields = new FormData(event.currentTarget);
        setSubmitting(true);
        setMessage("");
        try {
          const response = await fetch("/api/customer/reviews", {
            method:"POST", headers:{"Content-Type":"application/json"},
            body:JSON.stringify({productId,rating:Number(fields.get("rating")),body:fields.get("review")}),
          });
          const outcome = await response.json().catch(()=>null);
          if (!response.ok) throw new Error(outcome?.message || "Could not submit your review.");
          setSubmitted(true);
          setMessage("Review submitted for approval.");
        } catch(error) {
          setMessage(error instanceof Error ? error.message : "Could not submit your review.");
        } finally { setSubmitting(false); }
      }}>
        <label className="grid gap-1 text-sm">Rating<select name="rating" className="min-h-11 rounded-lg border border-line bg-surface px-3">
          {[5,4,3,2,1].map(rating=><option key={rating} value={rating}>{rating} / 5</option>)}
        </select></label>
        <label className="grid gap-1 text-sm">Review<textarea name="review" required minLength={5} maxLength={1000} className="rounded-lg border border-line bg-surface p-3" rows={4}/></label>
        <Button type="submit" variant="brand" disabled={submitting} className="min-h-11 justify-self-start">{submitting ? "Submitting…" : "Submit review"}</Button>
      </form>
    </details>}
    {message && <p role="status" className="text-sm">{message}</p>}
  </section>;
}
