"use client";

import { useEffect } from "react";
import { useRouter } from "next/navigation";
import { useAuth } from "@/src/components/AuthProvider";
import { LoadingScreen } from "@/components/LoadingScreen";
import { VerifyEmailScreen } from "@/components/VerifyEmailScreen";

export default function VerifyEmailPage() {
  const router = useRouter();
  const { user, loading, emailVerified } = useAuth();

  useEffect(() => {
    if (loading) return;
    if (!user) {
      router.replace("/login");
    } else if (emailVerified) {
      router.replace("/dashboard");
    }
  }, [loading, user, emailVerified, router]);

  if (loading || !user || emailVerified) {
    return <LoadingScreen />;
  }

  return <VerifyEmailScreen />;
}
