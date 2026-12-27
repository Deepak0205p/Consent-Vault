"use client";

import { useState } from "react";
import Link from "next/link";
import { sendPasswordResetEmail } from "firebase/auth";
import { ArrowLeft, MailCheck } from "lucide-react";
import { DesktopBrandPanel } from "@/components/desktop/DesktopBrandPanel";
import { auth } from "@/src/lib/firebase";

export function DesktopForgotPassword() {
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
    <div className="grid grid-cols-2 min-h-screen w-full bg-[#F8FAFC]">
      <DesktopBrandPanel headline="Recover access safely." />

      <main className="flex items-center justify-center p-12">
        <div className="w-full max-w-[420px] rounded-2xl border border-[#E2E8F0] bg-[#FFFFFF] p-9 shadow-sm cv-enter">
          {!submitted ? (
            <>
              <h2 className="text-2xl font-semibold tracking-[-0.02em] text-[#0F172A]">
                Reset password
              </h2>

              <form onSubmit={handleSubmit} className="cv-enter mt-6 space-y-5" noValidate>
                <div>
                  <label
                    htmlFor="desktop-forgot-email"
                    className="block text-sm font-medium text-[#0F172A] mb-1.5"
                  >
                    Email address
                  </label>
                  <input
                    id="desktop-forgot-email"
                    type="email"
                    autoComplete="email"
                    value={email}
                    onChange={(e) => setEmail(e.target.value)}
                    placeholder="deepak.demo@consentvault.in"
                    className="h-11 w-full rounded-lg border border-[#E2E8F0] bg-[#FFFFFF] px-3.5 text-sm text-[#0F172A] placeholder:text-slate-400 outline-none transition focus:border-[#2563EB] focus:ring-2 focus:ring-[#2563EB]/15"
                  />
                </div>

                {error && (
                  <p
                    role="alert"
                    className="rounded-lg border border-[#E2E8F0] bg-[#F8FAFC] px-3.5 py-2.5 text-xs font-medium text-[#0F172A]"
                  >
                    {error}
                  </p>
                )}

                <button
                  type="submit"
                  disabled={submitting}
                  className="flex h-11 w-full items-center justify-center rounded-lg bg-[#2563EB] text-sm font-medium text-white transition hover:bg-[#1D4ED8] disabled:opacity-60 disabled:cursor-not-allowed focus:outline-none focus:ring-2 focus:ring-[#2563EB]/30 cv-press"
                >
                  {submitting ? "Sending..." : "Send Reset Link"}
                </button>
              </form>

              <Link
                href="/login"
                className="mt-6 flex items-center justify-center gap-1.5 text-sm font-medium text-[#475569] hover:text-[#0F172A] transition"
              >
                <ArrowLeft className="h-4 w-4" />
                Back to login
              </Link>
            </>
          ) : (
            <div className="text-center py-2">
              <div className="mx-auto flex h-12 w-12 items-center justify-center rounded-xl bg-[#F0FDFA] text-[#0F766E] border border-[#0F766E]/20">
                <MailCheck className="h-6 w-6" />
              </div>

              <h2 className="mt-5 text-2xl font-semibold tracking-tight text-[#0F172A]">
                Check your email
              </h2>
              <p className="mt-2 text-sm leading-relaxed text-[#475569]">
                If an account exists for this email, a reset link has been sent.
              </p>

              <Link
                href="/login"
                className="mt-7 flex h-11 w-full items-center justify-center gap-2 rounded-lg bg-[#2563EB] text-sm font-medium text-white transition hover:bg-[#1D4ED8] cv-press"
              >
                <ArrowLeft className="h-4 w-4" />
                Back to login
              </Link>
            </div>
          )}
        </div>
      </main>
    </div>
  );
}
