"use client";

import { useEffect } from "react";
import { useRouter } from "next/navigation";
import { useAuth } from "@/src/components/AuthProvider";
import { LoadingScreen } from "@/components/LoadingScreen";
import { DashboardShell } from "@/components/DashboardShell";

export default function DashboardPage() {
  const router = useRouter();
  const { user, loading, emailVerified } = useAuth();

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

  return <DashboardShell />;
}
