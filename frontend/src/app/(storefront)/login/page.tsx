"use client";

import Link from "next/link";
import { useRouter, useSearchParams } from "next/navigation";
import { Suspense, useState } from "react";
import { ArrowRight, Eye, EyeOff } from "lucide-react";
import { toast } from "sonner";
import { AuthShell } from "@/components/account/AuthShell";
import { LoadingButton } from "@/components/motion/LoadingButton";
import { PageSkeleton } from "@/components/motion/Skeletons";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { useCustomerStore } from "@/stores/useCustomerStore";
import { useWishlistStore } from "@/stores/useWishlistStore";

function safeNextPath(raw: string | null): string {
  if (!raw || !raw.startsWith("/") || raw.startsWith("//") || raw.startsWith("/admin")) {
    return "/account";
  }
  return raw;
}

function LoginForm() {
  const router = useRouter();
  const searchParams = useSearchParams();
  const nextPath = safeNextPath(searchParams.get("next"));

  const setCustomer = useCustomerStore((s) => s.setCustomer);
  const guestWishlistIds = useWishlistStore((s) => s.productIds);

  const [identifier, setIdentifier] = useState("");
  const [password, setPassword] = useState("");
  const [showPassword, setShowPassword] = useState(false);
  const [error, setError] = useState("");
  const [submitting, setSubmitting] = useState(false);

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (submitting) return;
    setError("");

    if (!identifier.trim() || !password) {
      setError("Please enter your email or mobile number and password.");
      return;
    }

    setSubmitting(true);
    try {
      const res = await fetch("/api/customer/auth/login", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          identifier: identifier.trim(),
          password,
          guestWishlistIds,
        }),
      });
      const data = await res.json();
      if (!res.ok) {
        setError(data.message || "Invalid email/mobile or password.");
        return;
      }

      setCustomer(data.customer);
      toast.success(`Welcome back, ${data.customer.fullName.split(" ")[0]}`);
      router.push(nextPath);
      router.refresh();
    } catch {
      setError("Network error while signing in. Please try again.");
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <AuthShell
      eyebrow="Sign In"
      title="Welcome back to DEKOY"
      subtitle="Sign in with your email address or Bangladeshi mobile number."
    >
      <form onSubmit={handleSubmit} className="space-y-4">
        <div className="space-y-1.5">
          <Label htmlFor="login-identifier">Email Address or Mobile Number</Label>
          <Input
            id="login-identifier"
            autoComplete="username"
            required
            value={identifier}
            onChange={(e) => setIdentifier(e.target.value)}
            placeholder="you@example.com or 017XX-XXXXXX"
          />
        </div>

        <div className="space-y-1.5">
          <div className="flex items-center justify-between">
            <Label htmlFor="login-password">Password</Label>
            <Link
              href="/forgot-password"
              className="text-xs font-semibold text-bottle hover:underline"
            >
              Forgot Password?
            </Link>
          </div>
          <div className="relative">
            <Input
              id="login-password"
              type={showPassword ? "text" : "password"}
              autoComplete="current-password"
              required
              value={password}
              onChange={(e) => setPassword(e.target.value)}
              placeholder="Enter your password"
              className="pr-11"
            />
            <button
              type="button"
              aria-label={showPassword ? "Hide password" : "Show password"}
              onClick={() => setShowPassword((v) => !v)}
              className="absolute top-1/2 right-2.5 inline-flex size-8 -translate-y-1/2 items-center justify-center rounded-full text-ink-muted hover:text-charcoal"
            >
              {showPassword ? <EyeOff className="size-4" /> : <Eye className="size-4" />}
            </button>
          </div>
        </div>

        {error && (
          <div
            role="alert"
            className="rounded-[10px] border border-destructive/30 bg-destructive/5 px-3.5 py-2.5 text-xs font-medium text-destructive"
          >
            {error}
          </div>
        )}

        <LoadingButton
          type="submit"
          variant="brand"
          size="pill-lg"
          isLoading={submitting}
          loadingText="Signing In..."
          className="w-full"
        >
          Sign In
          <ArrowRight className="size-4" />
        </LoadingButton>

        <div className="flex flex-col gap-2 border-t border-line pt-5 text-center text-sm text-ink-muted sm:flex-row sm:items-center sm:justify-between sm:text-left">
          <span>
            New to DEKOY?{" "}
            <Link
              href={
                nextPath !== "/account"
                  ? `/register?next=${encodeURIComponent(nextPath)}`
                  : "/register"
              }
              className="font-semibold text-bottle hover:underline"
            >
              Create Account
            </Link>
          </span>
          <Link href="/shop" className="text-xs font-semibold text-charcoal hover:text-bottle">
            Continue Shopping →
          </Link>
        </div>
      </form>
    </AuthShell>
  );
}

export default function CustomerLoginPage() {
  return (
    <Suspense fallback={<PageSkeleton />}>
      <LoginForm />
    </Suspense>
  );
}
