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

function RegisterForm() {
  const router = useRouter();
  const searchParams = useSearchParams();
  const nextPath = safeNextPath(searchParams.get("next"));

  const setCustomer = useCustomerStore((s) => s.setCustomer);
  const guestWishlistIds = useWishlistStore((s) => s.productIds);

  const [fullName, setFullName] = useState("");
  const [email, setEmail] = useState("");
  const [phone, setPhone] = useState("");
  const [password, setPassword] = useState("");
  const [confirmPassword, setConfirmPassword] = useState("");
  const [acceptTerms, setAcceptTerms] = useState(false);
  const [showPassword, setShowPassword] = useState(false);
  const [fieldErrors, setFieldErrors] = useState<Record<string, string>>({});
  const [serverError, setServerError] = useState("");
  const [submitting, setSubmitting] = useState(false);

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (submitting) return;

    const errs: Record<string, string> = {};
    if (fullName.trim().length < 2) errs.fullName = "Enter your full name.";
    if (!email.includes("@")) errs.email = "Enter a valid email address.";
    const cleanDigits = phone.replace(/\D/g, "");
    const validBd =
      (cleanDigits.length === 11 && /^01[3-9]\d{8}$/.test(cleanDigits)) ||
      (cleanDigits.length === 13 && /^8801[3-9]\d{8}$/.test(cleanDigits));
    if (!validBd) errs.phone = "Enter a valid 11-digit Bangladeshi mobile number.";
    if (password.length < 8 || !/[a-z]/.test(password) || !/[A-Z]/.test(password) || !/\d/.test(password)) {
      errs.password = "Use at least 8 characters with uppercase, lowercase, and a number.";
    }
    if (password !== confirmPassword) {
      errs.confirmPassword = "Passwords do not match.";
    }
    if (!acceptTerms) {
      errs.acceptTerms = "Please accept the Terms & Privacy Policy.";
    }

    setFieldErrors(errs);
    setServerError("");
    if (Object.keys(errs).length > 0) return;

    setSubmitting(true);
    try {
      const res = await fetch("/api/customer/auth/register", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          fullName: fullName.trim(),
          email: email.trim(),
          phone: phone.trim(),
          password,
          acceptTerms: true,
          guestWishlistIds,
        }),
      });
      const data = await res.json();
      if (!res.ok) {
        if (data.errors) {
          const mapped: Record<string, string> = {};
          for (const [k, v] of Object.entries(data.errors)) {
            mapped[k] = Array.isArray(v) ? String(v[0]) : String(v);
          }
          setFieldErrors(mapped);
        }
        setServerError(data.message || "Could not create your account.");
        return;
      }

      setCustomer(data.customer);
      toast.success(
        data.emailVerification?.sent
          ? "Account created! Check your email to verify your address."
          : "Welcome to DEKOY! Your account is ready."
      );
      router.push(nextPath);
      router.refresh();
    } catch {
      setServerError("Network error while creating your account. Please try again.");
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <AuthShell
      eyebrow="Create Account"
      title="Join DEKOY"
      subtitle="Save delivery addresses, track orders in real time, and access your invoices anytime."
    >
      <form onSubmit={handleSubmit} className="space-y-4">
        <div className="space-y-1.5">
          <Label htmlFor="reg-name">Full Name *</Label>
          <Input
            id="reg-name"
            autoComplete="name"
            required
            value={fullName}
            onChange={(e) => setFullName(e.target.value)}
            placeholder="Your full name"
          />
          {fieldErrors.fullName && (
            <p className="text-xs text-destructive">{fieldErrors.fullName}</p>
          )}
        </div>

        <div className="grid gap-4 sm:grid-cols-2">
          <div className="space-y-1.5">
            <Label htmlFor="reg-email">Email Address *</Label>
            <Input
              id="reg-email"
              type="email"
              autoComplete="email"
              required
              value={email}
              onChange={(e) => setEmail(e.target.value)}
              placeholder="you@example.com"
            />
            {fieldErrors.email && (
              <p className="text-xs text-destructive">{fieldErrors.email}</p>
            )}
          </div>

          <div className="space-y-1.5">
            <Label htmlFor="reg-phone">Mobile Number *</Label>
            <Input
              id="reg-phone"
              type="tel"
              autoComplete="tel"
              required
              value={phone}
              onChange={(e) => setPhone(e.target.value)}
              placeholder="017XX-XXXXXX"
            />
            {fieldErrors.phone && (
              <p className="text-xs text-destructive">{fieldErrors.phone}</p>
            )}
          </div>
        </div>

        <div className="grid gap-4 sm:grid-cols-2">
          <div className="space-y-1.5">
            <Label htmlFor="reg-pass">Password *</Label>
            <div className="relative">
              <Input
                id="reg-pass"
                type={showPassword ? "text" : "password"}
                autoComplete="new-password"
                required
                value={password}
                onChange={(e) => setPassword(e.target.value)}
                placeholder="Min 8 chars (A-z, 0-9)"
                className="pr-10"
              />
              <button
                type="button"
                aria-label={showPassword ? "Hide password" : "Show password"}
                onClick={() => setShowPassword((v) => !v)}
                className="absolute top-1/2 right-2 inline-flex size-8 -translate-y-1/2 items-center justify-center rounded-full text-ink-muted hover:text-charcoal"
              >
                {showPassword ? <EyeOff className="size-4" /> : <Eye className="size-4" />}
              </button>
            </div>
            {fieldErrors.password && (
              <p className="text-xs text-destructive">{fieldErrors.password}</p>
            )}
          </div>

          <div className="space-y-1.5">
            <Label htmlFor="reg-confirm">Confirm Password *</Label>
            <Input
              id="reg-confirm"
              type={showPassword ? "text" : "password"}
              autoComplete="new-password"
              required
              value={confirmPassword}
              onChange={(e) => setConfirmPassword(e.target.value)}
              placeholder="Re-enter password"
            />
            {fieldErrors.confirmPassword && (
              <p className="text-xs text-destructive">{fieldErrors.confirmPassword}</p>
            )}
          </div>
        </div>

        <div className="space-y-1">
          <label className="flex cursor-pointer items-start gap-2.5 text-xs text-charcoal">
            <input
              type="checkbox"
              checked={acceptTerms}
              onChange={(e) => setAcceptTerms(e.target.checked)}
              className="mt-0.5 size-4 accent-bottle"
            />
            <span className="leading-relaxed">
              I agree to DEKOY&apos;s{" "}
              <Link href="/terms" className="font-semibold text-bottle underline">
                Terms of Service
              </Link>{" "}
              and{" "}
              <Link href="/privacy" className="font-semibold text-bottle underline">
                Privacy Policy
              </Link>
              .
            </span>
          </label>
          {fieldErrors.acceptTerms && (
            <p className="text-xs text-destructive">{fieldErrors.acceptTerms}</p>
          )}
        </div>

        {serverError && (
          <div
            role="alert"
            className="rounded-[10px] border border-destructive/30 bg-destructive/5 px-3.5 py-2.5 text-xs font-medium text-destructive"
          >
            {serverError}
          </div>
        )}

        <LoadingButton
          type="submit"
          variant="brand"
          size="pill-lg"
          isLoading={submitting}
          loadingText="Creating Account..."
          className="w-full"
        >
          Create Account
          <ArrowRight className="size-4" />
        </LoadingButton>

        <div className="flex flex-col gap-2 border-t border-line pt-5 text-center text-sm text-ink-muted sm:flex-row sm:items-center sm:justify-between sm:text-left">
          <span>
            Already have an account?{" "}
            <Link
              href={
                nextPath !== "/account"
                  ? `/login?next=${encodeURIComponent(nextPath)}`
                  : "/login"
              }
              className="font-semibold text-bottle hover:underline"
            >
              Sign In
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

export default function CustomerRegisterPage() {
  return (
    <Suspense fallback={<PageSkeleton />}>
      <RegisterForm />
    </Suspense>
  );
}
