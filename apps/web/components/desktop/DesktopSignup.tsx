"use client";

import { useState } from "react";
import Link from "next/link";
import {
  createUserWithEmailAndPassword,
  sendEmailVerification,
  updateProfile,
} from "firebase/auth";
import { doc, serverTimestamp, setDoc } from "firebase/firestore";
import { Eye, EyeOff, ArrowRight, ShieldCheck, MailCheck } from "lucide-react";
import { DesktopBrandPanel } from "@/components/desktop/DesktopBrandPanel";
import { auth, db } from "@/src/lib/firebase";
import { mapFirebaseAuthError } from "@/src/lib/authErrors";

function getPasswordStrength(value: string): {
  score: number;
  label: string;
  color: string;
} {
  if (!value) return { score: 0, label: "", color: "bg-[#E2E8F0]" };
  let score = 0;
  if (value.length >= 8) score += 1;
  if (/[A-Z]/.test(value) && /[a-z]/.test(value)) score += 1;
  if (/\d/.test(value)) score += 1;
  if (/[^A-Za-z0-9]/.test(value)) score += 1;
  if (score <= 1) return { score: 1, label: "Weak", color: "bg-[#475569]" };
  if (score === 2) return { score: 2, label: "Fair", color: "bg-[#2563EB]" };
  if (score === 3) return { score: 3, label: "Good", color: "bg-[#0F766E]" };
  return { score: 4, label: "Strong", color: "bg-[#0F766E]" };
}

export function DesktopSignup() {
  const [fullName, setFullName] = useState("");
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [confirmPassword, setConfirmPassword] = useState("");
  const [showPassword, setShowPassword] = useState(false);
  const [dpdpConsent, setDpdpConsent] = useState(false);
  const [submitting, setSubmitting] = useState(false);
  const [verificationSent, setVerificationSent] = useState(false);
  const [notice, setNotice] = useState<string | null>(null);

  const strength = getPasswordStrength(password);

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (submitting) return;
    if (!fullName.trim() || !email.trim() || !password) {
      setNotice("Please fill in all required fields.");
      return;
    }
    if (password.length < 8 || strength.score < 2) {
      setNotice("Use at least 8 characters with letters and numbers.");
      return;
    }
    if (password !== confirmPassword) {
      setNotice("Passwords do not match.");
      return;
    }
    if (!dpdpConsent) {
      setNotice("Please confirm the fictional demo data checkbox.");
      return;
    }

    setSubmitting(true);
    setNotice(null);
    try {
      const cred = await createUserWithEmailAndPassword(
        auth,
        email.trim(),
        password
      );
      await updateProfile(cred.user, { displayName: fullName.trim() });
      await sendEmailVerification(cred.user);
      await setDoc(doc(db, "consentvault_users", cred.user.uid), {
        uid: cred.user.uid,
        displayName: fullName.trim(),
        email: cred.user.email ?? email.trim(),
        demoConsentAccepted: true,
        createdAt: serverTimestamp(),
        updatedAt: serverTimestamp(),
      });
      setVerificationSent(true);
    } catch (err) {
      setNotice(mapFirebaseAuthError(err));
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <div className="grid grid-cols-2 min-h-screen w-full bg-[#F8FAFC]">
      <DesktopBrandPanel
        headline="Control every proof you share."
        subcopy="Create your demo vault to issue scoped, time-limited verification links with live access alerts and DPDP Rule 3-aligned receipts."
      />

      <main className="flex items-center justify-center p-12">
        <div className="w-full max-w-[460px] rounded-2xl border border-[#E2E8F0] bg-[#FFFFFF] p-9 shadow-sm">
          <span className="inline-flex items-center gap-1.5 rounded-full bg-[#F0FDFA] px-2.5 py-1 text-xs font-medium text-[#0F766E] border border-[#0F766E]/20">
            <ShieldCheck className="h-3.5 w-3.5" />
            Demo Onboarding
          </span>

          <h2 className="mt-4 text-2xl font-semibold tracking-tight text-[#0F172A]">
            Create your account
          </h2>
          <p className="mt-1.5 text-sm text-[#475569]">
            Use fictional demo details only during this hackathon.
          </p>

          <form onSubmit={handleSubmit} className="mt-6 space-y-4" noValidate>
            <div>
              <label
                htmlFor="desktop-signup-name"
                className="block text-sm font-medium text-[#0F172A] mb-1.5"
              >
                Full name
              </label>
              <input
                id="desktop-signup-name"
                type="text"
                autoComplete="name"
                value={fullName}
                onChange={(e) => setFullName(e.target.value)}
                placeholder="Aarav Verma"
                className="h-11 w-full rounded-lg border border-[#E2E8F0] bg-[#FFFFFF] px-3.5 text-sm text-[#0F172A] placeholder:text-slate-400 outline-none transition focus:border-[#2563EB] focus:ring-2 focus:ring-[#2563EB]/15"
              />
            </div>

            <div>
              <label
                htmlFor="desktop-signup-email"
                className="block text-sm font-medium text-[#0F172A] mb-1.5"
              >
                Email address
              </label>
              <input
                id="desktop-signup-email"
                type="email"
                autoComplete="email"
                value={email}
                onChange={(e) => setEmail(e.target.value)}
                placeholder="aarav.verma@rgpv-demo.in"
                className="h-11 w-full rounded-lg border border-[#E2E8F0] bg-[#FFFFFF] px-3.5 text-sm text-[#0F172A] placeholder:text-slate-400 outline-none transition focus:border-[#2563EB] focus:ring-2 focus:ring-[#2563EB]/15"
              />
            </div>

            <div>
              <label
                htmlFor="desktop-signup-password"
                className="block text-sm font-medium text-[#0F172A] mb-1.5"
              >
                Password
              </label>
              <div className="relative">
                <input
                  id="desktop-signup-password"
                  type={showPassword ? "text" : "password"}
                  autoComplete="new-password"
                  value={password}
                  onChange={(e) => setPassword(e.target.value)}
                  placeholder="Create a strong password"
                  className="h-11 w-full rounded-lg border border-[#E2E8F0] bg-[#FFFFFF] pl-3.5 pr-11 text-sm text-[#0F172A] placeholder:text-slate-400 outline-none transition focus:border-[#2563EB] focus:ring-2 focus:ring-[#2563EB]/15"
                />
                <button
                  type="button"
                  onClick={() => setShowPassword((prev) => !prev)}
                  aria-label={showPassword ? "Hide password" : "Show password"}
                  className="absolute right-0 top-0 flex h-11 w-11 items-center justify-center text-[#475569] hover:text-[#0F172A]"
                >
                  {showPassword ? (
                    <EyeOff className="h-4 w-4" />
                  ) : (
                    <Eye className="h-4 w-4" />
                  )}
                </button>
              </div>
              <div className="mt-2 flex items-center gap-2">
                <div className="grid flex-1 grid-cols-4 gap-1.5">
                  {[1, 2, 3, 4].map((step) => (
                    <div
                      key={step}
                      className={`h-1 rounded-full transition-colors ${
                        step <= strength.score ? strength.color : "bg-[#E2E8F0]"
                      }`}
                    />
                  ))}
                </div>
                {strength.label && (
                  <span className="text-xs font-medium text-[#475569]">
                    {strength.label}
                  </span>
                )}
              </div>
            </div>

            <div>
              <label
                htmlFor="desktop-signup-confirm"
                className="block text-sm font-medium text-[#0F172A] mb-1.5"
              >
                Confirm password
              </label>
              <input
                id="desktop-signup-confirm"
                type={showPassword ? "text" : "password"}
                autoComplete="new-password"
                value={confirmPassword}
                onChange={(e) => setConfirmPassword(e.target.value)}
                placeholder="Re-enter password"
                className="h-11 w-full rounded-lg border border-[#E2E8F0] bg-[#FFFFFF] px-3.5 text-sm text-[#0F172A] placeholder:text-slate-400 outline-none transition focus:border-[#2563EB] focus:ring-2 focus:ring-[#2563EB]/15"
              />
            </div>

            <label className="flex items-start gap-2.5 pt-1 text-xs leading-relaxed text-[#475569] cursor-pointer select-none">
              <input
                type="checkbox"
                checked={dpdpConsent}
                onChange={(e) => setDpdpConsent(e.target.checked)}
                className="mt-0.5 h-4 w-4 shrink-0 rounded border-[#E2E8F0] text-[#2563EB] focus:ring-[#2563EB]"
              />
              <span>
                I understand ConsentVault uses fictional demo data during this
                hackathon
              </span>
            </label>

            {notice && (
              <p
                role="status"
                className="rounded-lg border border-[#E2E8F0] bg-[#F8FAFC] px-3.5 py-2.5 text-xs font-medium text-[#0F172A]"
              >
                {notice}
              </p>
            )}

            {verificationSent && (
              <div
                role="status"
                className="flex items-start gap-2.5 rounded-lg border border-[#0F766E]/25 bg-[#F0FDFA] px-3.5 py-3 text-xs leading-relaxed text-[#0F172A]"
              >
                <MailCheck className="h-4 w-4 shrink-0 text-[#0F766E] mt-0.5" />
                <div>
                  <p className="font-semibold text-[#0F766E]">
                    Verification email sent
                  </p>
                  <p className="mt-0.5 text-[#475569]">
                    Please verify your inbox before continuing to the{" "}
                    <Link
                      href="/dashboard"
                      className="font-medium text-[#2563EB] hover:underline"
                    >
                      dashboard
                    </Link>
                    .
                  </p>
                </div>
              </div>
            )}

            <button
              type="submit"
              disabled={submitting || verificationSent}
              className="flex h-11 w-full items-center justify-center gap-2 rounded-lg bg-[#2563EB] text-sm font-medium text-white transition hover:bg-[#1D4ED8] disabled:opacity-60 disabled:cursor-not-allowed focus:outline-none focus:ring-2 focus:ring-[#2563EB]/30"
            >
              {submitting ? "Creating account..." : "Create Account"}
              <ArrowRight className="h-4 w-4" />
            </button>
          </form>

          <p className="mt-6 text-center text-sm text-[#475569]">
            Already have an account?{" "}
            <Link
              href="/login"
              className="font-medium text-[#2563EB] hover:text-[#1D4ED8] transition"
            >
              Sign in
            </Link>
          </p>
        </div>
      </main>
    </div>
  );
}
