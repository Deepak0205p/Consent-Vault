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
import { DesktopBrandPanel } from "@/components/desktop/DesktopBrandPanel";
import { auth } from "@/src/lib/firebase";
import { mapFirebaseAuthError } from "@/src/lib/authErrors";

export function DesktopLogin() {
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
    <div className="grid grid-cols-2 min-h-screen w-full bg-[#F8FAFC]">
      <DesktopBrandPanel
        headline="Share proof, not permanent PDFs."
        subcopy="Manage purpose-limited, watermarked, and instantly revocable verification sessions without exposing raw documents."
      />

      <main className="flex items-center justify-center p-12">
        <div className="w-full max-w-[440px] rounded-2xl border border-[#E2E8F0] bg-[#FFFFFF] p-9 shadow-sm">
          <div className="flex items-center justify-between">
            <span className="inline-flex items-center gap-1.5 rounded-full bg-[#F0FDFA] px-2.5 py-1 text-xs font-medium text-[#0F766E] border border-[#0F766E]/20">
              <ShieldCheck className="h-3.5 w-3.5" />
              Vault Access
            </span>
          </div>

          <h2 className="mt-4 text-2xl font-semibold tracking-tight text-[#0F172A]">
            Sign in to your vault
          </h2>
          <p className="mt-1.5 text-sm text-[#475569]">
            Review active proof sessions and live verification alerts.
          </p>

          <form onSubmit={handleSubmit} className="mt-7 space-y-5" noValidate>
            <div>
              <label
                htmlFor="desktop-login-email"
                className="block text-sm font-medium text-[#0F172A] mb-1.5"
              >
                Email address
              </label>
              <input
                id="desktop-login-email"
                type="email"
                autoComplete="email"
                value={email}
                onChange={(e) => setEmail(e.target.value)}
                placeholder="aarav.verma@rgpv-demo.in"
                className="h-11 w-full rounded-lg border border-[#E2E8F0] bg-[#FFFFFF] px-3.5 text-sm text-[#0F172A] placeholder:text-slate-400 outline-none transition focus:border-[#2563EB] focus:ring-2 focus:ring-[#2563EB]/15"
              />
            </div>

            <div>
              <div className="flex items-center justify-between mb-1.5">
                <label
                  htmlFor="desktop-login-password"
                  className="block text-sm font-medium text-[#0F172A]"
                >
                  Password
                </label>
                <Link
                  href="/forgot-password"
                  className="text-xs font-medium text-[#2563EB] hover:text-[#1D4ED8] transition"
                >
                  Forgot password?
                </Link>
              </div>
              <div className="relative">
                <input
                  id="desktop-login-password"
                  type={showPassword ? "text" : "password"}
                  autoComplete="current-password"
                  value={password}
                  onChange={(e) => setPassword(e.target.value)}
                  placeholder="Enter your password"
                  className="h-11 w-full rounded-lg border border-[#E2E8F0] bg-[#FFFFFF] pl-3.5 pr-11 text-sm text-[#0F172A] placeholder:text-slate-400 outline-none transition focus:border-[#2563EB] focus:ring-2 focus:ring-[#2563EB]/15"
                />
                <button
                  type="button"
                  onClick={() => setShowPassword((prev) => !prev)}
                  aria-label={showPassword ? "Hide password" : "Show password"}
                  className="absolute right-0 top-0 flex h-11 w-11 items-center justify-center text-[#475569] hover:text-[#0F172A] transition"
                >
                  {showPassword ? (
                    <EyeOff className="h-4 w-4" />
                  ) : (
                    <Eye className="h-4 w-4" />
                  )}
                </button>
              </div>
            </div>

            <label className="flex items-center gap-2.5 text-sm text-[#475569] cursor-pointer select-none">
              <input
                type="checkbox"
                checked={remember}
                onChange={(e) => setRemember(e.target.checked)}
                className="h-4 w-4 rounded border-[#E2E8F0] text-[#2563EB] focus:ring-[#2563EB]"
              />
              Remember this device
            </label>

            {notice && (
              <p
                role="status"
                className="rounded-lg border border-[#E2E8F0] bg-[#F8FAFC] px-3.5 py-2.5 text-xs font-medium text-[#0F172A]"
              >
                {notice}
              </p>
            )}

            <button
              type="submit"
              disabled={submitting}
              className="flex h-11 w-full items-center justify-center gap-2 rounded-lg bg-[#2563EB] text-sm font-medium text-white transition hover:bg-[#1D4ED8] disabled:opacity-60 disabled:cursor-not-allowed focus:outline-none focus:ring-2 focus:ring-[#2563EB]/30"
            >
              {submitting ? "Signing in..." : "Sign in to Vault"}
              <ArrowRight className="h-4 w-4" />
            </button>
          </form>

          <div className="my-6 flex items-center gap-3">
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
            className="flex h-11 w-full items-center justify-center gap-2 rounded-lg border border-[#E2E8F0] bg-[#FFFFFF] text-sm font-medium text-[#0F172A] transition hover:bg-[#F8FAFC] focus:outline-none focus:ring-2 focus:ring-[#2563EB]/20"
          >
            <UserCheck className="h-4 w-4 text-[#0F766E]" />
            Continue with Demo Account (Aarav Verma)
          </button>

          <p className="mt-6 text-center text-sm text-[#475569]">
            New to ConsentVault?{" "}
            <Link
              href="/signup"
              className="font-medium text-[#2563EB] hover:text-[#1D4ED8] transition"
            >
              Create an account
            </Link>
          </p>
        </div>
      </main>
    </div>
  );
}
