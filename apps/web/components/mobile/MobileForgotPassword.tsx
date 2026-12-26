"use client";

import { useState } from "react";
import Link from "next/link";
import { sendPasswordResetEmail } from "firebase/auth";
import { ArrowLeft, MailCheck, ShieldCheck } from "lucide-react";
import { auth } from "@/src/lib/firebase";

export function MobileForgotPassword() {
  const [email, setEmail] = useState("");
  const [submitting, setSubmitting] = useState(false);
  const [submitted, setSubmitted] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (submitting) return;
    if (!email.trim()) {
      setError("Please enter your email address.");
      return;
    }
    setSubmitting(true);
    setError(null);
    try {
      await sendPasswordResetEmail(auth, email.trim());
    } catch {
      // Anti-enumeration: always show the same neutral confirmation message
    } finally {
      setSubmitting(false);
      setSubmitted(true);
    }
  };

  return (
    <main className="min-h-[100dvh] w-full bg-[#F8FAFC] safe-area-mobile flex flex-col">
      <div className="mx-auto w-full max-w-[390px]">
        <header className="flex items-center gap-2.5 pb-6 pt-2">
          <div className="flex h-10 w-10 items-center justify-center rounded-xl bg-[#0F172A] text-white">
            <ShieldCheck className="h-5 w-5" strokeWidth={2.2} />
          </div>
          <div>
            <p className="text-base font-semibold tracking-tight text-[#0F172A] leading-none">
              ConsentVault
            </p>
            <p className="text-xs text-[#475569] mt-0.5">Account recovery</p>
          </div>
        </header>

        <section className="rounded-2xl border border-[#E2E8F0] bg-[#FFFFFF] p-5 shadow-sm">
          {!submitted ? (
            <>
              <h1 className="text-xl font-semibold tracking-tight text-[#0F172A]">
                Forgot your password?
              </h1>
              <p className="mt-1 text-sm text-[#475569]">
                Enter the email linked to your vault to preview the reset flow.
              </p>

              <form onSubmit={handleSubmit} className="mt-5 space-y-4" noValidate>
                <div>
                  <label
                    htmlFor="mobile-forgot-email"
                    className="block text-sm font-medium text-[#0F172A] mb-1.5"
                  >
                    Email address
                  </label>
                  <input
                    id="mobile-forgot-email"
                    type="email"
                    autoComplete="email"
                    value={email}
                    onChange={(e) => setEmail(e.target.value)}
                    placeholder="aarav.verma@rgpv-demo.in"
                    className="min-h-[48px] w-full rounded-xl border border-[#E2E8F0] bg-[#FFFFFF] px-3.5 text-base text-[#0F172A] placeholder:text-slate-400 outline-none transition focus:border-[#2563EB] focus:ring-2 focus:ring-[#2563EB]/15"
                  />
                </div>

                {error && (
                  <p
                    role="alert"
                    className="rounded-xl border border-[#E2E8F0] bg-[#F8FAFC] px-3.5 py-2.5 text-xs font-medium text-[#0F172A]"
                  >
                    {error}
                  </p>
                )}

                <button
                  type="submit"
                  disabled={submitting}
                  className="flex min-h-[48px] w-full items-center justify-center rounded-xl bg-[#2563EB] text-base font-medium text-white transition active:scale-[0.99] hover:bg-[#1D4ED8] disabled:opacity-60 disabled:cursor-not-allowed"
                >
                  {submitting ? "Sending..." : "Send Reset Link"}
                </button>
              </form>

              <Link
                href="/login"
                className="mt-4 flex min-h-[44px] items-center justify-center gap-1.5 text-sm font-medium text-[#475569]"
              >
                <ArrowLeft className="h-4 w-4" />
                Back to login
              </Link>
            </>
          ) : (
            <div className="py-2 text-center">
              <div className="mx-auto flex h-12 w-12 items-center justify-center rounded-xl bg-[#F0FDFA] text-[#0F766E] border border-[#0F766E]/20">
                <MailCheck className="h-6 w-6" />
              </div>

              <h1 className="mt-4 text-xl font-semibold tracking-tight text-[#0F172A]">
                Check your email
              </h1>
              <p className="mt-2 text-sm leading-relaxed text-[#475569]">
                If an account exists for this email, a reset link has been sent.
              </p>

              <Link
                href="/login"
                className="mt-6 flex min-h-[48px] w-full items-center justify-center gap-2 rounded-xl bg-[#2563EB] text-base font-medium text-white transition active:scale-[0.99]"
              >
                <ArrowLeft className="h-4 w-4" />
                Back to login
              </Link>
            </div>
          )}
        </section>
      </div>
    </main>
  );
}
