"use client";

import Link from "next/link";
import { useState } from "react";
import { ArrowRight, CheckCircle2, Loader2 } from "lucide-react";
import { AuthShell } from "@/components/account/AuthShell";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";

export default function ForgotPasswordPage() {
  const [email, setEmail] = useState("");
  const [submitting, setSubmitting] = useState(false);
  const [doneMessage, setDoneMessage] = useState("");
  const [error, setError] = useState("");

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (submitting) return;
    setError("");
    setDoneMessage("");
    setSubmitting(true);
    try {
      const res = await fetch("/api/customer/auth/forgot-password", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ email: email.trim() }),
      });
      const data = await res.json();
      if (!res.ok) {
        setError(data.message || "Could not process password reset right now.");
        return;
      }
      setDoneMessage(
        data.message ||
          "If an active account exists for that email, a password reset link has been sent."
      );
    } catch {
      setError("Network error. Please try again.");
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <AuthShell
      eyebrow="Account Recovery"
      title="Forgot your password?"
      subtitle="Enter your registered email address and we will send a single-use reset link."
    >
      {doneMessage ? (
        <div className="space-y-5">
          <div className="flex items-start gap-3 rounded-xl border border-bottle/25 bg-sage/30 p-4 text-sm text-forest">
            <CheckCircle2 className="mt-0.5 size-5 shrink-0 text-bottle" />
            <p>{doneMessage}</p>
          </div>
          <Button href="/login" variant="brand" size="pill">
            Return to Sign In
          </Button>
        </div>
      ) : (
        <form onSubmit={handleSubmit} className="space-y-4">
          <div className="space-y-1.5">
            <Label htmlFor="fp-email">Registered Email Address</Label>
            <Input
              id="fp-email"
              type="email"
              required
              autoComplete="email"
              value={email}
              onChange={(e) => setEmail(e.target.value)}
              placeholder="you@example.com"
            />
          </div>

          {error && (
            <div
              role="alert"
              className="rounded-[10px] border border-destructive/30 bg-destructive/5 px-3.5 py-2.5 text-xs font-medium text-destructive"
            >
              {error}
            </div>
          )}

          <Button
            type="submit"
            variant="brand"
            size="pill-lg"
            disabled={submitting}
            className="w-full"
          >
            {submitting ? (
              <>
                <Loader2 className="size-4 animate-spin" />
                Sending Link...
              </>
            ) : (
              <>
                Send Reset Link
                <ArrowRight className="size-4" />
              </>
            )}
          </Button>

          <p className="border-t border-line pt-4 text-center text-xs text-ink-muted">
            Remembered your password?{" "}
            <Link href="/login" className="font-semibold text-bottle hover:underline">
              Sign In
            </Link>
          </p>
        </form>
      )}
    </AuthShell>
  );
}
