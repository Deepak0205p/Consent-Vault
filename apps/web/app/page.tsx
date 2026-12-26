"use client";

import { useEffect } from "react";
import { useRouter } from "next/navigation";
import { useAuth } from "@/src/components/AuthProvider";
import { LoadingScreen } from "@/components/LoadingScreen";

export default function HomePage() {
  const router = useRouter();
  const { user, loading, emailVerified } = useAuth();

  useEffect(() => {
    if (loading) return;
    if (!user) {
      router.replace("/login");
    } else if (!emailVerified) {
      router.replace("/verify-email");
    } else {
      router.replace("/dashboard");
    }
  }, [loading, user, emailVerified, router]);

  return <LoadingScreen />;
}
