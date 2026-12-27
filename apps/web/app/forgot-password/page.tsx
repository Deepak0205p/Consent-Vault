"use client";

import { useEffect } from "react";
import { useRouter } from "next/navigation";
import { useAuth } from "@/src/components/AuthProvider";
import { ForgotPasswordScreen } from "@/components/ForgotPasswordScreen";
import { LoadingScreen } from "@/components/LoadingScreen";

export default function ForgotPasswordPage() {
  const router = useRouter();
  const { user, loading, emailVerified } = useAuth();

  useEffect(() => {
    if (!loading && user) {
      router.replace(emailVerified ? "/dashboard" : "/verify-email");
    }
  }, [loading, user, emailVerified, router]);

  if (loading || user) {
    return <LoadingScreen />;
  }

  return <ForgotPasswordScreen />;
}
