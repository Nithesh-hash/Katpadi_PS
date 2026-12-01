import React, { createContext, useContext, useEffect, useState } from "react";
import { apiFetch } from "../lib/api";
import { isSupabaseConfigured, supabase } from "../lib/supabase";

export interface OfficialUser {
  user_id: string;
  email: string;
  full_name: string;
  role: string;
  badge_number?: string;
  rank?: string;
  assignments: any[];
  station_ids: string[];
}

interface AuthContextValue {
  user: OfficialUser | null;
  loading: boolean;
  error: string | null;
  signIn: (email: string, password: string) => Promise<void>;
  signOut: () => Promise<void>;
}

const AuthContext = createContext<AuthContextValue | null>(null);

export function AuthProvider({ children }: { children: React.ReactNode }) {
  const [user, setUser] = useState<OfficialUser | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

  async function verifySession() {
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
      const me = await apiFetch<OfficialUser>("/api/auth/me");
      if (me.role !== "super_admin" && (!me.station_ids || me.station_ids.length === 0)) {
        await supabase.auth.signOut();
        setUser(null);
        setError("No active station assignment found for your account. Contact Super Administrator.");
      } else {
        setUser(me);
        setError(null);
      }
    } catch (err: any) {
      setUser(null);
      setError(err.message || "Unable to verify session.");
    } finally {
      setLoading(false);
    }
  }

  useEffect(() => {
    verifySession();
    const { data: sub } = supabase.auth.onAuthStateChange((_event, session) => {
      if (!session) setUser(null);
    });
    return () => sub.subscription.unsubscribe();
  }, []);

  async function signIn(email: string, password: string) {
    setError(null);
    if (!isSupabaseConfigured) {
      throw new Error("Configure VITE_SUPABASE_URL and VITE_SUPABASE_ANON_KEY in officials-pwa/.env.");
    }
    const { error: signErr } = await supabase.auth.signInWithPassword({
      email,
      password,
    });
    if (signErr) throw new Error(signErr.message);

    const me = await apiFetch<OfficialUser>("/api/auth/me");
    if (me.role !== "super_admin" && (!me.station_ids || me.station_ids.length === 0)) {
      await supabase.auth.signOut();
      throw new Error("Your account is not assigned to an active police station.");
    }
    setUser(me);
    try {
      await apiFetch("/api/auth/audit-login", {
        method: "POST",
        body: JSON.stringify({ app_name: "officials-pwa", metadata: {} }),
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
