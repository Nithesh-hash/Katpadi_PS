import React, { useEffect, useRef, useState } from "react";
import { Link, NavLink, Outlet } from "react-router-dom";
import {
  Bell,
  Download,
  FileText,
  FolderKanban,
  Home,
  Search,
  ShieldCheck,
  User,
  X,
} from "lucide-react";
import { apiFetch } from "../lib/api";
import { supabase } from "../lib/supabase";
import { useAuth } from "../context/AuthContext";
import { usePwaInstall } from "../context/PwaInstallContext";
import { cn } from "./ui";

const navItems = [
  { to: "/", label: "Home", icon: Home, end: true },
  { to: "/search", label: "Search", icon: Search },
  { to: "/verify", label: "Reviews", icon: ShieldCheck },
  { to: "/alerts", label: "Alerts", icon: Bell },
  { to: "/cases", label: "Cases", icon: FolderKanban },
  { to: "/reports", label: "Reports", icon: FileText },
  { to: "/profile", label: "Profile", icon: User },
];

export default function PwaLayout() {
  const { user } = useAuth();
  const { isInstalled, triggerInstall } = usePwaInstall();
  const [newAlertCount, setNewAlertCount] = useState(0);
  const [liveToast, setLiveToast] = useState<any>(null);
  const knownAlertIdsRef = useRef<Set<string>>(new Set());
  const initialLoadedRef = useRef(false);

  async function refreshAlerts() {
    try {
      const res = await apiFetch<{ alerts: any[] }>("/api/alerts");
      const newOnes = res.alerts.filter((a) => a.status === "New");
      setNewAlertCount(newOnes.length);

      if (initialLoadedRef.current) {
        const fresh = newOnes.find((a) => !knownAlertIdsRef.current.has(a.id));
        if (fresh) {
          setLiveToast(fresh);
          if (
            typeof Notification !== "undefined" &&
            Notification.permission === "granted"
          ) {
            new Notification(fresh.title, {
              body: fresh.message,
              icon: "/icons/icon-192.png",
              tag: fresh.id,
            });
          }
        }
      }
      knownAlertIdsRef.current = new Set(res.alerts.map((a) => a.id));
      initialLoadedRef.current = true;
    } catch {
      // Ignore transient network errors
    }
  }

  useEffect(() => {
    refreshAlerts();

    const channel = supabase
      .channel("pwa-layout-alerts")
      .on(
        "postgres_changes",
        { event: "*", schema: "public", table: "alerts" },
        () => {
          refreshAlerts();
        }
      )
      .subscribe();

    const poll = window.setInterval(refreshAlerts, 10000);
    return () => {
      supabase.removeChannel(channel);
      window.clearInterval(poll);
    };
  }, []);

  const primaryStation = user?.assignments?.[0]?.police_stations;

  return (
    <div className="min-h-screen bg-slate-50 md:flex">
      {/* Desktop/Tablet Sidebar */}
      <aside className="hidden md:flex md:w-60 md:flex-col md:bg-navy-900 md:text-white shrink-0">
        <div className="flex items-center gap-2.5 border-b border-white/10 px-4 py-4">
          <img
            src="/icons/icon-192.png"
            alt="Police PWA"
            className="h-8 w-8 rounded-lg"
          />
          <div>
            <div className="text-sm font-bold">Police Officials PWA</div>
            <div className="text-[11px] text-slate-400">
              {primaryStation?.station_code || "Authorized Scope"}
            </div>
          </div>
        </div>
        <nav className="flex-1 space-y-1 p-3">
          {navItems.map((item) => (
            <NavLink
              key={item.to}
              to={item.to}
              end={item.end}
              className={({ isActive }) =>
                cn(
                  "flex items-center justify-between rounded-xl px-3 py-2.5 text-sm font-medium",
                  isActive ? "bg-white/15 text-white" : "text-slate-300 hover:bg-white/10"
                )
              }
            >
              <span className="flex items-center gap-3">
                <item.icon className="h-4 w-4" />
                {item.label}
              </span>
              {item.to === "/alerts" && newAlertCount > 0 && (
                <span className="rounded-full bg-amber-500 px-2 py-0.5 text-[10px] font-bold text-navy-900">
                  {newAlertCount}
                </span>
              )}
            </NavLink>
          ))}
        </nav>
      </aside>

      <div className="flex-1 flex flex-col min-w-0">
        {/* Top Mobile/App Header */}
        <header className="sticky top-0 z-20 flex items-center justify-between bg-navy-800 px-4 py-3 text-white shadow-sm">
          <div className="flex items-center gap-2.5 min-w-0">
            <img
              src="/icons/icon-192.png"
              alt="Police PWA"
              className="h-7 w-7 rounded-lg shrink-0"
            />
            <div className="truncate">
              <div className="text-sm font-bold truncate">
                {primaryStation?.station_name || "Police Officials PWA"}
              </div>
              <div className="text-[11px] text-slate-300 truncate">
                {user?.full_name} • {user?.badge_number || user?.role}
              </div>
            </div>
          </div>
          <div className="flex items-center gap-2 shrink-0">
            {!isInstalled && (
              <button
                type="button"
                onClick={triggerInstall}
                className="inline-flex items-center gap-1.5 rounded-xl bg-amber-400 px-2.5 py-1.5 text-xs font-bold text-navy-900 hover:bg-amber-300"
              >
                <Download className="h-3.5 w-3.5" />
                <span className="hidden sm:inline">Install App</span>
              </button>
            )}
            <NavLink
              to="/alerts"
              className="relative rounded-xl bg-white/10 p-2 text-white hover:bg-white/20"
              aria-label="Alerts"
            >
              <Bell className="h-5 w-5" />
              {newAlertCount > 0 && (
                <span className="absolute -right-1 -top-1 flex h-5 min-w-[20px] items-center justify-center rounded-full bg-amber-400 px-1 text-[10px] font-bold text-navy-900">
                  {newAlertCount}
                </span>
              )}
            </NavLink>
          </div>
        </header>

        <main className="mx-auto w-full max-w-4xl flex-1 p-4 pb-24 md:p-6">
          {liveToast && (
            <div className="mb-4 flex items-start justify-between gap-3 rounded-2xl border border-amber-400 bg-amber-50 p-3.5 text-xs text-amber-950 shadow-sm">
              <div>
                <div className="font-bold text-amber-900">
                  LIVE ALERT: {liveToast.title}
                </div>
                <div className="mt-0.5">{liveToast.message}</div>
                <Link
                  to="/alerts"
                  onClick={() => setLiveToast(null)}
                  className="mt-2 inline-block rounded-lg bg-navy-800 px-3 py-1 font-semibold text-white"
                >
                  Open Alert &amp; Photo
                </Link>
              </div>
              <button
                onClick={() => setLiveToast(null)}
                className="rounded-lg p-1 text-amber-800 hover:bg-amber-100"
              >
                <X className="h-4 w-4" />
              </button>
            </div>
          )}
          <Outlet />
        </main>

        {/* One-handed Mobile Bottom Navigation */}
        <nav className="fixed bottom-0 left-0 right-0 z-30 grid grid-cols-7 border-t border-slate-200 bg-white/95 backdrop-blur md:hidden">
          {navItems.map((item) => (
            <NavLink
              key={item.to}
              to={item.to}
              end={item.end}
              className={({ isActive }) =>
                cn(
                  "relative flex flex-col items-center justify-center py-2 text-[10px] font-semibold",
                  isActive ? "text-navy-800" : "text-slate-500"
                )
              }
            >
              <item.icon className="h-5 w-5 mb-0.5" />
              <span className="truncate max-w-full px-0.5">{item.label}</span>
              {item.to === "/alerts" && newAlertCount > 0 && (
                <span className="absolute right-2 top-1 h-2 w-2 rounded-full bg-red-600" />
              )}
            </NavLink>
          ))}
        </nav>
      </div>
    </div>
  );
}
