"use client";

import { useEffect, useState } from "react";
import { useRouter } from "next/navigation";
import { sendEmailVerification } from "firebase/auth";
import { doc, serverTimestamp, updateDoc } from "firebase/firestore";
import { MailCheck, RefreshCw, LogOut, ShieldCheck } from "lucide-react";
import { useAuth } from "@/src/components/AuthProvider";
import { db } from "@/src/lib/firebase";
import { mapFirebaseAuthError } from "@/src/lib/authErrors";

export function MobileVerifyEmail() {
  const router = useRouter();
  const { user, refreshUser, signOutUser } = useAuth();
  const [checking, setChecking] = useState(false);
  const [resending, setResending] = useState(false);
  const [cooldown, setCooldown] = useState(60);
  const [notice, setNotice] = useState<string | null>(null);

  useEffect(() => {
    if (cooldown <= 0) return;
    const timer = setInterval(() => {
      setCooldown((prev) => (prev > 0 ? prev - 1 : 0));
    }, 1000);
    return () => clearInterval(timer);
  }, [cooldown]);

  const handleCheckVerified = async () => {
    if (checking || !user) return;
    setChecking(true);
    setNotice(null);
    try {
      const verified = await refreshUser();
      if (verified) {
        await updateDoc(doc(db, "consentvault_users", user.uid), {
          emailVerified: true,
          updatedAt: serverTimestamp(),
        }).catch(() => {});
        router.replace("/dashboard");
      } else {
        setNotice(
          "Not verified yet — click the link in your inbox (check Spam too)."
        );
      }
    } catch (err) {
      setNotice(mapFirebaseAuthError(err));
    } finally {
      setChecking(false);
    }
  };

  const handleResend = async () => {
    if (resending || cooldown > 0 || !user) return;
    setResending(true);
    setNotice(null);
    try {
      await sendEmailVerification(user);
      setCooldown(60);
      setNotice("Verification email sent.");
    } catch (err) {
      setNotice(mapFirebaseAuthError(err));
    } finally {
      setResending(false);
    }
  };

  const handleSignOut = async () => {
    await signOutUser();
    router.replace("/login");
  };

  return (
    <main className="min-h-[100dvh] w-full bg-[#F8FAFC] safe-area-mobile flex flex-col">
      <div className="mx-auto w-full max-w-[390px]">
        <header className="flex items-center gap-2.5 pb-6 pt-2">
          <div className="flex h-10 w-10 items-center justify-center rounded-xl bg-[#0F172A] text-white">
            <ShieldCheck className="h-5 w-5" strokeWidth={2.2} />
          </div>
          <p className="text-base font-semibold tracking-tight text-[#0F172A]">
            ConsentVault
          </p>
        </header>

        <section className="rounded-2xl border border-[#E2E8F0] bg-[#FFFFFF] p-5 shadow-sm cv-enter">
          <div className="flex h-11 w-11 items-center justify-center rounded-xl bg-[#F0FDFA] text-[#0F766E] border border-[#0F766E]/20">
            <MailCheck className="h-5 w-5" />
          </div>

          <h1 className="mt-4 text-xl font-semibold tracking-[-0.02em] text-[#0F172A]">
            Check your inbox
          </h1>
          <p className="mt-1.5 text-sm text-[#475569] break-words">
            Verification link sent to{" "}
            <span className="font-medium text-[#0F172A]">
              {user?.email ?? "your email"}
            </span>
            .
          </p>

          {notice && (
            <p
              role="status"
              className="mt-4 rounded-xl border border-[#E2E8F0] bg-[#F8FAFC] px-3.5 py-2.5 text-xs font-medium text-[#0F172A]"
            >
              {notice}
            </p>
          )}

          <div className="mt-6 space-y-3">
            <button
              type="button"
              onClick={handleCheckVerified}
              disabled={checking}
              className="flex min-h-[48px] w-full items-center justify-center gap-2 rounded-xl bg-[#2563EB] text-base font-medium text-white transition active:scale-[0.99] disabled:opacity-60"
            >
              <RefreshCw
                className={`h-4 w-4 ${checking ? "animate-spin" : ""}`}
              />
              {checking ? "Checking..." : "I've verified my email"}
            </button>

            <button
              type="button"
              onClick={handleResend}
              disabled={resending || cooldown > 0}
              className="flex min-h-[48px] w-full items-center justify-center rounded-xl border border-[#E2E8F0] bg-[#FFFFFF] text-sm font-medium text-[#0F172A] transition active:bg-[#F8FAFC] disabled:opacity-60"
            >
              {cooldown > 0
                ? `Resend in ${cooldown}s`
                : resending
                  ? "Sending..."
                  : "Resend verification email"}
            </button>
          </div>

          <button
            type="button"
            onClick={handleSignOut}
            className="mt-4 flex min-h-[44px] w-full items-center justify-center gap-1.5 text-sm font-medium text-[#475569]"
          >
            <LogOut className="h-4 w-4" />
            Sign out &amp; use another email
          </button>
        </section>
      </div>
    </main>
  );
}
