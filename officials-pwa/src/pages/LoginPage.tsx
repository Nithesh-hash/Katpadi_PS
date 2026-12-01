import React, { useState } from "react";
import { Navigate } from "react-router-dom";
import { Download, Lock } from "lucide-react";
import { useAuth } from "../context/AuthContext";
import { usePwaInstall } from "../context/PwaInstallContext";
import { isSupabaseConfigured } from "../lib/supabase";
import { AlertBanner, Button, Card, Input } from "../components/ui";

export default function LoginPage() {
  const { user, signIn, error: authError } = useAuth();
  const { isInstalled, triggerInstall } = usePwaInstall();
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [submitting, setSubmitting] = useState(false);
  const [error, setError] = useState<string | null>(null);

  if (user) return <Navigate to="/" replace />;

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
      <Card className="w-full max-w-md p-6 sm:p-8">
        <div className="mb-6 flex flex-col items-center text-center">
          <img
            src="/icons/icon-192.png"
            alt="Police Officials PWA"
            className="mb-3 h-14 w-14 rounded-2xl shadow-sm"
          />
          <h1 className="text-xl font-bold text-slate-900">
            Police Officials PWA
          </h1>
          <p className="mt-1 text-xs text-slate-500">
            Authorized Station Officers Only • Accounts Provisioned by Super Admin
          </p>
        </div>

        {!isSupabaseConfigured && (
          <div className="mb-4">
            <AlertBanner
              type="warn"
              title="Configuration Needed"
              message="Configure VITE_SUPABASE_URL and VITE_SUPABASE_ANON_KEY in officials-pwa/.env."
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
            label="Official Email"
            type="email"
            required
            placeholder="kavitha.katpadi@police-demo.local"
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
            Sign In Securely
          </Button>
        </form>

        {!isInstalled && (
          <button
            type="button"
            onClick={triggerInstall}
            className="mt-4 flex w-full items-center justify-center gap-2 rounded-xl border border-slate-200 bg-slate-50 px-4 py-2.5 text-xs font-semibold text-navy-800 hover:bg-slate-100"
          >
            <img
              src="/icons/icon-192.png"
              alt=""
              className="h-5 w-5 rounded"
            />
            <Download className="h-3.5 w-3.5" />
            Download as PWA Webapp
          </button>
        )}
      </Card>
    </div>
  );
}
