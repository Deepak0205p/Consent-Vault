"use client";

import { useState } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import {
  browserLocalPersistence,
  browserSessionPersistence,
  setPersistence,
  signInWithEmailAndPassword,
} from "firebase/auth";
import { Eye, EyeOff, ArrowRight, UserCheck, ShieldCheck } from "lucide-react";
import { auth } from "@/src/lib/firebase";
import { mapFirebaseAuthError } from "@/src/lib/authErrors";

export function MobileLogin() {
  const router = useRouter();
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [showPassword, setShowPassword] = useState(false);
  const [remember, setRemember] = useState(true);
  const [submitting, setSubmitting] = useState(false);
  const [notice, setNotice] = useState<string | null>(null);

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (submitting) return;
    if (!email.trim() || !password) {
      setNotice("Please enter both email and password.");
      return;
    }
    setSubmitting(true);
    setNotice(null);
    try {
      await setPersistence(
        auth,
        remember ? browserLocalPersistence : browserSessionPersistence
      );
      await signInWithEmailAndPassword(auth, email.trim(), password);
      router.replace("/dashboard");
    } catch (err) {
      setNotice(mapFirebaseAuthError(err));
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <main className="min-h-[100dvh] w-full bg-[#F8FAFC] safe-area-mobile flex flex-col justify-between">
      <div className="mx-auto w-full max-w-[390px]">
        <header className="flex items-center gap-2.5 pb-6 pt-2">
          <div className="flex h-10 w-10 items-center justify-center rounded-xl bg-[#0F172A] text-white">
            <ShieldCheck className="h-5 w-5" strokeWidth={2.2} />
          </div>
          <div>
            <p className="text-base font-semibold tracking-tight text-[#0F172A] leading-none">
              ConsentVault
            </p>
            <p className="text-xs text-[#475569] mt-0.5">
              Purpose-limited proof vault
            </p>
          </div>
        </header>

        <section className="rounded-2xl border border-[#E2E8F0] bg-[#FFFFFF] p-5 shadow-sm">
          <h1 className="text-xl font-semibold tracking-tight text-[#0F172A]">
            Sign in to your vault
          </h1>
          <p className="mt-1 text-sm text-[#475569]">
            Access active proof links and revoke anytime.
          </p>

          <form onSubmit={handleSubmit} className="mt-5 space-y-4" noValidate>
            <div>
              <label
                htmlFor="mobile-login-email"
                className="block text-sm font-medium text-[#0F172A] mb-1.5"
              >
                Email address
              </label>
              <input
                id="mobile-login-email"
                type="email"
                autoComplete="email"
                value={email}
                onChange={(e) => setEmail(e.target.value)}
                placeholder="aarav.verma@rgpv-demo.in"
                className="min-h-[48px] w-full rounded-xl border border-[#E2E8F0] bg-[#FFFFFF] px-3.5 text-base text-[#0F172A] placeholder:text-slate-400 outline-none transition focus:border-[#2563EB] focus:ring-2 focus:ring-[#2563EB]/15"
              />
            </div>

            <div>
              <div className="flex items-center justify-between mb-1.5">
                <label
                  htmlFor="mobile-login-password"
                  className="block text-sm font-medium text-[#0F172A]"
                >
                  Password
                </label>
                <Link
                  href="/forgot-password"
                  className="min-h-[44px] inline-flex items-center text-xs font-medium text-[#2563EB]"
                >
                  Forgot password?
                </Link>
              </div>
              <div className="relative">
                <input
                  id="mobile-login-password"
                  type={showPassword ? "text" : "password"}
                  autoComplete="current-password"
                  value={password}
                  onChange={(e) => setPassword(e.target.value)}
                  placeholder="Enter your password"
                  className="min-h-[48px] w-full rounded-xl border border-[#E2E8F0] bg-[#FFFFFF] pl-3.5 pr-12 text-base text-[#0F172A] placeholder:text-slate-400 outline-none transition focus:border-[#2563EB] focus:ring-2 focus:ring-[#2563EB]/15"
                />
                <button
                  type="button"
                  onClick={() => setShowPassword((prev) => !prev)}
                  aria-label={showPassword ? "Hide password" : "Show password"}
                  className="absolute right-0 top-0 flex h-12 w-12 items-center justify-center text-[#475569]"
                >
                  {showPassword ? (
                    <EyeOff className="h-5 w-5" />
                  ) : (
                    <Eye className="h-5 w-5" />
                  )}
                </button>
              </div>
            </div>

            <label className="flex min-h-[44px] items-center gap-3 text-sm text-[#475569] select-none">
              <input
                type="checkbox"
                checked={remember}
                onChange={(e) => setRemember(e.target.checked)}
                className="h-5 w-5 rounded border-[#E2E8F0] text-[#2563EB] focus:ring-[#2563EB]"
              />
              Remember this device
            </label>

            {notice && (
              <p
                role="status"
                className="rounded-xl border border-[#E2E8F0] bg-[#F8FAFC] px-3.5 py-2.5 text-xs font-medium text-[#0F172A]"
              >
                {notice}
              </p>
            )}

            <button
              type="submit"
              disabled={submitting}
              className="flex min-h-[48px] w-full items-center justify-center gap-2 rounded-xl bg-[#2563EB] text-base font-medium text-white transition active:scale-[0.99] hover:bg-[#1D4ED8] disabled:opacity-60 disabled:cursor-not-allowed"
            >
              {submitting ? "Signing in..." : "Sign in to Vault"}
              <ArrowRight className="h-4 w-4" />
            </button>
          </form>

          <div className="my-5 flex items-center gap-3">
            <div className="h-px flex-1 bg-[#E2E8F0]" />
            <span className="text-xs font-medium uppercase tracking-wider text-[#475569]">
              or
            </span>
            <div className="h-px flex-1 bg-[#E2E8F0]" />
          </div>

          <button
            type="button"
            onClick={() =>
              setNotice(
                "Demo account selected: Aarav Verma (SOIT, RGPV Bhopal) — UI preview only."
              )
            }
            className="flex min-h-[48px] w-full items-center justify-center gap-2 rounded-xl border border-[#E2E8F0] bg-[#FFFFFF] px-3 text-sm font-medium text-[#0F172A] transition active:bg-[#F8FAFC]"
          >
            <UserCheck className="h-4 w-4 shrink-0 text-[#0F766E]" />
            <span>Continue with Demo Account (Aarav Verma)</span>
          </button>
        </section>

        <p className="mt-5 text-center text-sm text-[#475569]">
          New to ConsentVault?{" "}
          <Link
            href="/signup"
            className="inline-flex min-h-[44px] items-center font-medium text-[#2563EB]"
          >
            Create an account
          </Link>
        </p>
      </div>
    </main>
  );
}
