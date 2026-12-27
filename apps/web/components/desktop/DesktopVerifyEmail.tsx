"use client";

import { useEffect, useState } from "react";
import { useRouter } from "next/navigation";
import { sendEmailVerification } from "firebase/auth";
import { doc, serverTimestamp, updateDoc } from "firebase/firestore";
import { MailCheck, RefreshCw, LogOut } from "lucide-react";
import { DesktopBrandPanel } from "@/components/desktop/DesktopBrandPanel";
import { useAuth } from "@/src/components/AuthProvider";
import { db } from "@/src/lib/firebase";
import { mapFirebaseAuthError } from "@/src/lib/authErrors";

export function DesktopVerifyEmail() {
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
    <div className="grid grid-cols-2 min-h-screen w-full bg-[#F8FAFC]">
      <DesktopBrandPanel headline="Verify your email." />

      <main className="flex items-center justify-center p-12">
        <div className="w-full max-w-[440px] rounded-2xl border border-[#E2E8F0] bg-[#FFFFFF] p-9 shadow-sm cv-enter">
          <div className="flex h-12 w-12 items-center justify-center rounded-xl bg-[#F0FDFA] text-[#0F766E] border border-[#0F766E]/20">
            <MailCheck className="h-6 w-6" />
          </div>

          <h2 className="mt-5 text-2xl font-semibold tracking-[-0.02em] text-[#0F172A]">
            Check your inbox
          </h2>
          <p className="mt-2 text-sm text-[#475569]">
            Verification link sent to{" "}
            <span className="font-medium text-[#0F172A]">
              {user?.email ?? "your email"}
            </span>
            .
          </p>

          {notice && (
            <p
              role="status"
              className="mt-5 rounded-lg border border-[#E2E8F0] bg-[#F8FAFC] px-3.5 py-2.5 text-xs font-medium text-[#0F172A]"
            >
              {notice}
            </p>
          )}

          <div className="mt-7 space-y-3">
            <button
              type="button"
              onClick={handleCheckVerified}
              disabled={checking}
              className="flex h-11 w-full items-center justify-center gap-2 rounded-lg bg-[#2563EB] text-sm font-medium text-white transition hover:bg-[#1D4ED8] disabled:opacity-60 disabled:cursor-not-allowed cv-press"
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
              className="flex h-11 w-full items-center justify-center rounded-lg border border-[#E2E8F0] bg-[#FFFFFF] text-sm font-medium text-[#0F172A] transition hover:bg-[#F8FAFC] disabled:opacity-60 disabled:cursor-not-allowed"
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
            className="mt-6 flex w-full items-center justify-center gap-1.5 text-sm font-medium text-[#475569] hover:text-[#0F172A] transition"
          >
            <LogOut className="h-4 w-4" />
            Sign out &amp; use another email
          </button>
        </div>
      </main>
    </div>
  );
}
