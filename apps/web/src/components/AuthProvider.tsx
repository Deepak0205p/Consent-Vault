"use client";

import {
  createContext,
  useContext,
  useEffect,
  useState,
  useCallback,
  type ReactNode,
} from "react";
import { onAuthStateChanged, signOut, type User } from "firebase/auth";
import { auth } from "@/src/lib/firebase";
import { LoadingScreen } from "@/components/LoadingScreen";

interface AuthContextValue {
  user: User | null;
  loading: boolean;
  emailVerified: boolean;
  refreshUser: () => Promise<boolean>;
  signOutUser: () => Promise<void>;
  logout: () => Promise<void>;
}

const AuthContext = createContext<AuthContextValue | undefined>(undefined);

export function AuthProvider({ children }: { children: ReactNode }) {
  const [user, setUser] = useState<User | null>(null);
  const [emailVerified, setEmailVerified] = useState(false);
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    const unsubscribe = onAuthStateChanged(auth, (firebaseUser) => {
      setUser(firebaseUser);
      setEmailVerified(Boolean(firebaseUser?.emailVerified));
      setLoading(false);
    });
    return () => unsubscribe();
  }, []);

  const refreshUser = useCallback(async (): Promise<boolean> => {
    if (!auth.currentUser) {
      setUser(null);
      setEmailVerified(false);
      return false;
    }
    await auth.currentUser.reload();
    const refreshed = auth.currentUser;
    const verified = Boolean(refreshed.emailVerified);
    setUser(refreshed);
    setEmailVerified(verified);
    return verified;
  }, []);

  const signOutUser = useCallback(async () => {
    await signOut(auth);
  }, []);

  if (loading) {
    return <LoadingScreen />;
  }

  return (
    <AuthContext.Provider
      value={{
        user,
        loading,
        emailVerified,
        refreshUser,
        signOutUser,
        logout: signOutUser,
      }}
    >
      {children}
    </AuthContext.Provider>
  );
}

export function useAuth(): AuthContextValue {
  const ctx = useContext(AuthContext);
  if (!ctx) {
    throw new Error("useAuth must be used inside AuthProvider");
  }
  return ctx;
}
