"use client";

import { useEffect } from "react";
import { useRouter } from "next/navigation";
import { LogOut, ShieldCheck, CheckCircle2 } from "lucide-react";
import { useAuth } from "@/src/components/AuthProvider";
import { LoadingScreen } from "@/components/LoadingScreen";

export default function DashboardPage() {
  const router = useRouter();
  const { user, loading, emailVerified, signOutUser } = useAuth();

  useEffect(() => {
    if (loading) return;
    if (!user) {
      router.replace("/login");
    } else if (!emailVerified) {
      router.replace("/verify-email");
    }
  }, [loading, user, emailVerified, router]);

  if (loading || !user || !emailVerified) {
    return <LoadingScreen />;
  }

  return (
    <main className="min-h-[100dvh] w-full bg-[#F8FAFC] flex items-center justify-center p-6">
      <div className="w-full max-w-md rounded-2xl border border-[#E2E8F0] bg-[#FFFFFF] p-7 shadow-sm">
        <div className="flex items-center gap-3">
          <div className="flex h-10 w-10 items-center justify-center rounded-xl bg-[#0F172A] text-white">
            <ShieldCheck className="h-5 w-5" strokeWidth={2.2} />
          </div>
          <h1 className="text-lg font-semibold tracking-tight text-[#0F172A]">
            ConsentVault
          </h1>
        </div>

        <div className="mt-6 rounded-xl border border-[#E2E8F0] bg-[#F8FAFC] p-4 space-y-2">
          <p className="text-sm font-semibold text-[#0F172A]">
            {user.displayName || "Vault User"}
          </p>
          <p className="text-xs text-[#475569]">{user.email}</p>
          <div className="pt-1">
            <span className="inline-flex items-center gap-1.5 rounded-full bg-[#F0FDFA] px-2.5 py-1 text-xs font-medium text-[#0F766E] border border-[#0F766E]/20">
              <CheckCircle2 className="h-3.5 w-3.5" />
              Email Verified
            </span>
          </div>
        </div>

        <button
          type="button"
          onClick={async () => {
            await signOutUser();
            router.replace("/login");
          }}
          className="mt-6 flex min-h-[44px] w-full items-center justify-center gap-2 rounded-xl border border-[#E2E8F0] bg-[#FFFFFF] text-sm font-medium text-[#0F172A] transition hover:bg-[#F8FAFC]"
        >
          <LogOut className="h-4 w-4" />
          Sign Out
        </button>
      </div>
    </main>
  );
}
