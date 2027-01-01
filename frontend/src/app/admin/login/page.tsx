"use client";

import { useState, useSyncExternalStore } from "react";
import { signIn } from "next-auth/react";
import { useRouter } from "next/navigation";
import { Lock } from "lucide-react";
import { Logo } from "@/components/layout/Logo";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";

export default function AdminLoginPage() {
  const router = useRouter();
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [error, setError] = useState("");
  const [submitting, setSubmitting] = useState(false);
  const sessionExpired = useSyncExternalStore(
    () => () => {},
    () => new URLSearchParams(window.location.search).get("reason") === "session-expired",
    () => false
  );
  const notice = sessionExpired
    ? "Your admin session expired or was revoked. Please sign in again."
    : "";

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setError("");
    setSubmitting(true);
    try {
      const res = await signIn("credentials", {
        email: email.trim(),
        password,
        redirect: false,
      });
      if (!res || res.error) {
        setError("Invalid email or password.");
        setSubmitting(false);
        return;
      }
      router.push("/admin");
      router.refresh();
    } catch {
      setError("Sign in failed. Please try again.");
      setSubmitting(false);
    }
  };

  return (
    <main className="flex min-h-svh flex-col items-center justify-center bg-ivory px-4 py-12">
      <div className="w-full max-w-md rounded-3xl border border-line bg-surface p-7 shadow-[var(--shadow-elevated)] sm:p-9">
        <div className="mb-7 flex flex-col items-center text-center">
          <Logo className="h-5" />
          <div className="mt-5 flex size-11 items-center justify-center rounded-full bg-sage/70 text-forest">
            <Lock className="size-4.5" />
          </div>
          <h1 className="section-heading mt-3 text-2xl">Admin Studio</h1>
          <p className="mt-1 text-xs text-ink-muted">
            Authorized DEKOY administrators only.
          </p>
        </div>

        <form onSubmit={handleSubmit} className="space-y-4">
          {notice && (
            <p
              role="status"
              className="rounded-xl border border-amber-300 bg-amber-50 px-3.5 py-2.5 text-xs font-medium text-amber-900"
            >
              {notice}
            </p>
          )}
          <div className="space-y-1.5">
            <Label htmlFor="admin-email">Email</Label>
            <Input
              id="admin-email"
              type="email"
              required
              autoComplete="email"
              value={email}
              onChange={(e) => setEmail(e.target.value)}
              placeholder="admin@dekoybd.com"
            />
          </div>

          <div className="space-y-1.5">
            <Label htmlFor="admin-password">Password</Label>
            <Input
              id="admin-password"
              type="password"
              required
              autoComplete="current-password"
              value={password}
              onChange={(e) => setPassword(e.target.value)}
              placeholder="••••••••"
            />
          </div>

          {error && (
            <p role="alert" className="text-xs font-medium text-destructive">
              {error}
            </p>
          )}

          <Button
            type="submit"
            disabled={submitting}
            variant="brand"
            size="pill"
            className="mt-2 w-full"
          >
            {submitting ? "Signing in..." : "Sign In"}
          </Button>
        </form>
      </div>
    </main>
  );
}
