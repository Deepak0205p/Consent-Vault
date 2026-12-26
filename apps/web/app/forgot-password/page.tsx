"use client";

import { useEffect } from "react";
import { useRouter } from "next/navigation";
import { useAuth } from "@/src/components/AuthProvider";
import { ForgotPasswordScreen } from "@/components/ForgotPasswordScreen";
import { LoadingScreen } from "@/components/LoadingScreen";

export default function ForgotPasswordPage() {
  const router = useRouter();
  const { user, loading } = useAuth();

  useEffect(() => {
    if (!loading && user) {
      router.replace("/dashboard");
    }
  }, [loading, user, router]);

  if (loading || user) {
    return <LoadingScreen />;
  }

  return <ForgotPasswordScreen />;
}
