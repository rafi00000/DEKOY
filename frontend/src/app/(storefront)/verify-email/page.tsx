"use client";

import { useSearchParams } from "next/navigation";
import { Suspense, useEffect, useState } from "react";
import { CheckCircle2, Loader2, XCircle } from "lucide-react";
import { AuthShell } from "@/components/account/AuthShell";
import { Button } from "@/components/ui/button";

function VerifyEmailInner() {
  const searchParams = useSearchParams();
  const token = searchParams.get("token") || "";
  const [status, setStatus] = useState<"loading" | "success" | "error">(
    token ? "loading" : "error"
  );
  const [message, setMessage] = useState(
    token ? "Verifying your email address..." : "Missing verification token."
  );

  useEffect(() => {
    if (!token) return;
    let cancelled = false;
    fetch("/api/customer/auth/verify-email", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ token }),
    })
      .then(async (res) => {
        const data = await res.json().catch(() => ({}));
        if (cancelled) return;
        if (res.ok) {
          setStatus("success");
          setMessage(data.message || "Your email has been verified.");
        } else {
          setStatus("error");
          setMessage(data.message || "Verification link is invalid or expired.");
        }
      })
      .catch(() => {
        if (!cancelled) {
          setStatus("error");
          setMessage("Network error while verifying email.");
        }
      });
    return () => {
      cancelled = true;
    };
  }, [token]);

  return (
    <AuthShell
      eyebrow="Email Verification"
      title={
        status === "success"
          ? "Email Verified"
          : status === "loading"
            ? "Verifying Email..."
            : "Verification Failed"
      }
      subtitle="Single-use secure email verification for your DEKOY account."
    >
      <div className="space-y-6">
        <div className="flex items-start gap-3 rounded-xl border border-line bg-ivory p-4 text-sm">
          {status === "loading" && <Loader2 className="mt-0.5 size-5 animate-spin text-bottle" />}
          {status === "success" && <CheckCircle2 className="mt-0.5 size-5 text-bottle" />}
          {status === "error" && <XCircle className="mt-0.5 size-5 text-destructive" />}
          <p className="text-charcoal">{message}</p>
        </div>

        <div className="flex flex-wrap gap-3">
          <Button href="/account" variant="brand" size="pill">
            Go to My Account
          </Button>
          <Button href="/login" variant="brand-outline" size="pill">
            Sign In
          </Button>
        </div>
      </div>
    </AuthShell>
  );
}

export default function VerifyEmailPage() {
  return (
    <Suspense
      fallback={
        <div className="page-container py-16 text-center text-sm text-ink-muted">
          Verifying email...
        </div>
      }
    >
      <VerifyEmailInner />
    </Suspense>
  );
}
