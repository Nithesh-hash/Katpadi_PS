import React, { createContext, useContext, useEffect, useState } from "react";
import { apiFetch } from "../lib/api";
import { isSupabaseConfigured, supabase } from "../lib/supabase";

export interface AdminUser {
  user_id: string;
  email: string;
  full_name: string;
  role: string;
  badge_number?: string;
  rank?: string;
}

interface AuthContextValue {
  user: AdminUser | null;
  loading: boolean;
  error: string | null;
  signIn: (email: string, password: string) => Promise<void>;
  signOut: () => Promise<void>;
}

const AuthContext = createContext<AuthContextValue | null>(null);

export function AuthProvider({ children }: { children: React.ReactNode }) {
  const [user, setUser] = useState<AdminUser | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

  async function verifyAdminSession() {
    if (!isSupabaseConfigured) {
      setLoading(false);
      return;
    }
    const { data } = await supabase.auth.getSession();
    if (!data.session) {
      setUser(null);
      setLoading(false);
      return;
    }
    try {
      const me = await apiFetch<AdminUser>("/api/auth/me");
      if (me.role !== "super_admin") {
        await supabase.auth.signOut();
        setUser(null);
        setError(
          "Access Denied: Only the Super Administrator may access the Central Admin Website. Police Officials must use the Officials PWA."
        );
      } else {
        setUser(me);
        setError(null);
      }
    } catch (err: any) {
      setUser(null);
      setError(err.message || "Unable to verify administrator session.");
    } finally {
      setLoading(false);
    }
  }

  useEffect(() => {
    verifyAdminSession();
    const { data: sub } = supabase.auth.onAuthStateChange((_event, session) => {
      if (!session) {
        setUser(null);
      }
    });
    return () => sub.subscription.unsubscribe();
  }, []);

  async function signIn(email: string, password: string) {
    setError(null);
    if (!isSupabaseConfigured) {
      throw new Error(
        "Supabase environment variables are not configured in admin-web/.env."
      );
    }
    const { error: signErr } = await supabase.auth.signInWithPassword({
      email,
      password,
    });
    if (signErr) {
      throw new Error(signErr.message);
    }
    const me = await apiFetch<AdminUser>("/api/auth/me");
    if (me.role !== "super_admin") {
      await supabase.auth.signOut();
      throw new Error(
        "Access Denied: Super Administrator credentials required. Officials must use the Police Officials PWA."
      );
    }
    setUser(me);
    try {
      await apiFetch("/api/auth/audit-login", {
        method: "POST",
        body: JSON.stringify({ app_name: "admin-web", metadata: {} }),
      });
    } catch {
      // Non-fatal
    }
  }

  async function signOut() {
    await supabase.auth.signOut();
    setUser(null);
  }

  return (
    <AuthContext.Provider value={{ user, loading, error, signIn, signOut }}>
      {children}
    </AuthContext.Provider>
  );
}

export function useAuth() {
  const ctx = useContext(AuthContext);
  if (!ctx) throw new Error("useAuth must be used inside AuthProvider");
  return ctx;
}
