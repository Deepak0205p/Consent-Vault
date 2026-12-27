"use client";

import { useEffect } from "react";
import { useRouter } from "next/navigation";
import { useAuth } from "@/src/components/AuthProvider";
import { LoginScreen } from "@/components/LoginScreen";
import { LoadingScreen } from "@/components/LoadingScreen";

export default function LoginPage() {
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

  return <LoginScreen />;
}
