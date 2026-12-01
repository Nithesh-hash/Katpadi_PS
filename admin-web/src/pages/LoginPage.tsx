import React, { useState } from "react";
import { Navigate } from "react-router-dom";
import { Lock, Shield } from "lucide-react";
import { useAuth } from "../context/AuthContext";
import { isSupabaseConfigured } from "../lib/supabase";
import { AlertBanner, Button, Card, Input } from "../components/ui";

export default function LoginPage() {
  const { user, signIn, error: authError } = useAuth();
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [submitting, setSubmitting] = useState(false);
  const [error, setError] = useState<string | null>(null);

  if (user) {
    return <Navigate to="/" replace />;
  }

  async function handleSubmit(e: React.FormEvent) {
    e.preventDefault();
    setError(null);
    setSubmitting(true);
    try {
      await signIn(email.trim(), password);
    } catch (err: any) {
      setError(err.message || "Invalid login credentials.");
    } finally {
      setSubmitting(false);
    }
  }

  return (
    <div className="flex min-h-screen items-center justify-center bg-navy-900 p-4">
      <Card className="w-full max-w-md p-8">
        <div className="mb-6 flex flex-col items-center text-center">
          <div className="mb-3 flex h-14 w-14 items-center justify-center rounded-2xl bg-navy-800 text-amber-400">
            <Shield className="h-8 w-8" />
          </div>
          <h1 className="text-xl font-bold text-slate-900">
            Central Administration Portal
          </h1>
          <p className="mt-1 text-xs text-slate-500">
            Super Administrator Restricted Access • No Public Registration
          </p>
        </div>

        {!isSupabaseConfigured && (
          <div className="mb-4">
            <AlertBanner
              type="warn"
              title="Configuration Required"
              message="Set VITE_SUPABASE_URL and VITE_SUPABASE_ANON_KEY in admin-web/.env to connect to Supabase."
            />
          </div>
        )}

        {(error || authError) && (
          <div className="mb-4">
            <AlertBanner type="error" message={error || authError || ""} />
          </div>
        )}

        <form onSubmit={handleSubmit} className="space-y-4">
          <Input
            label="Administrator Email"
            type="email"
            required
            placeholder="admin.demo@police-demo.local"
            value={email}
            onChange={(e) => setEmail(e.target.value)}
          />
          <Input
            label="Password"
            type="password"
            required
            placeholder="••••••••••••"
            value={password}
            onChange={(e) => setPassword(e.target.value)}
          />
          <Button type="submit" loading={submitting} className="w-full">
            <Lock className="h-4 w-4" />
            Sign In to Central Admin
          </Button>
        </form>

        <div className="mt-6 rounded-xl bg-slate-50 border border-slate-200 p-3 text-xs text-slate-600">
          <div className="font-semibold text-slate-800 mb-1">
            Security &amp; Compliance Notice
          </div>
          This portal uses Supabase Auth with strict Super Administrator role
          verification. All logins and record actions are immutably audited.
        </div>
      </Card>
    </div>
  );
}
