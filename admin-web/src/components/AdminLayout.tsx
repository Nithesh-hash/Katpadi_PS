import React from "react";
import { NavLink, Outlet } from "react-router-dom";
import {
  Building2,
  Camera,
  ClipboardCheck,
  FileText,
  FolderKanban,
  LayoutDashboard,
  LogOut,
  ScrollText,
  Shield,
  ShieldAlert,
  UserCheck,
  Users,
} from "lucide-react";
import { useAuth } from "../context/AuthContext";
import { cn } from "./ui";

const navItems = [
  { to: "/", label: "Dashboard", icon: LayoutDashboard, end: true },
  { to: "/live-scanner", label: "Live Camera Desk", icon: Camera },
  { to: "/stations", label: "Police Stations", icon: Building2 },
  { to: "/records", label: "Person Records", icon: Users },
  { to: "/csr", label: "CSR Management", icon: ClipboardCheck },
  { to: "/cases", label: "FIR & Case History", icon: FolderKanban },
  { to: "/officials", label: "Police Officials", icon: UserCheck },
  { to: "/verifications", label: "Verifications & Alerts", icon: ShieldAlert },
  { to: "/reports", label: "PDF Reports", icon: FileText },
  { to: "/audit-logs", label: "Audit Logs", icon: ScrollText },
];

export default function AdminLayout() {
  const { user, signOut } = useAuth();

  return (
    <div className="flex min-h-screen bg-slate-50">
      <aside className="hidden w-64 shrink-0 flex-col bg-navy-900 text-slate-100 lg:flex">
        <div className="flex items-center gap-3 border-b border-white/10 px-5 py-5">
          <div className="flex h-10 w-10 items-center justify-center rounded-xl bg-amber-500/20 text-amber-400">
            <Shield className="h-6 w-6" />
          </div>
          <div>
            <div className="text-sm font-bold tracking-tight">Central Admin</div>
            <div className="text-[11px] text-slate-400">
              Police Record System
            </div>
          </div>
        </div>

        <nav className="flex-1 space-y-1 px-3 py-4">
          {navItems.map((item) => (
            <NavLink
              key={item.to}
              to={item.to}
              end={item.end}
              className={({ isActive }) =>
                cn(
                  "flex items-center gap-3 rounded-lg px-3 py-2.5 text-sm font-medium transition-colors",
                  isActive
                    ? "bg-white/15 text-white"
                    : "text-slate-300 hover:bg-white/10 hover:text-white"
                )
              }
            >
              <item.icon className="h-4 w-4" />
              {item.label}
            </NavLink>
          ))}
        </nav>

        <div className="border-t border-white/10 p-4">
          <div className="mb-3 rounded-lg bg-white/5 p-3 text-xs">
            <div className="font-semibold text-white">{user?.full_name}</div>
            <div className="text-slate-400">{user?.email}</div>
            <div className="mt-1 inline-block rounded bg-amber-500/20 px-2 py-0.5 text-[10px] font-bold uppercase text-amber-300">
              Super Administrator
            </div>
          </div>
          <button
            onClick={signOut}
            className="flex w-full items-center justify-center gap-2 rounded-lg border border-white/15 px-3 py-2 text-xs font-medium text-slate-200 hover:bg-white/10"
          >
            <LogOut className="h-4 w-4" />
            Sign Out
          </button>
        </div>
      </aside>

      <div className="flex flex-1 flex-col min-w-0">
        <header className="sticky top-0 z-20 flex items-center justify-between border-b border-slate-200 bg-white px-4 py-3 lg:px-8">
          <div className="flex items-center gap-3">
            <Shield className="h-5 w-5 text-navy-800 lg:hidden" />
            <span className="text-sm font-semibold text-slate-800">
              Centralized Police Record Management &amp; Visitor Verification
            </span>
          </div>
          <div className="flex items-center gap-3">
            <span className="hidden rounded-full bg-amber-50 px-3 py-1 text-xs font-medium text-amber-800 border border-amber-200 sm:inline-block">
              Authorized Access Only • All Actions Audited
            </span>
            <button
              onClick={signOut}
              className="rounded-lg border border-slate-200 px-3 py-1.5 text-xs font-medium text-slate-700 hover:bg-slate-100 lg:hidden"
            >
              Sign Out
            </button>
          </div>
        </header>

        {/* Mobile navigation strip */}
        <div className="flex gap-1 overflow-x-auto border-b border-slate-200 bg-white px-3 py-2 lg:hidden">
          {navItems.map((item) => (
            <NavLink
              key={item.to}
              to={item.to}
              end={item.end}
              className={({ isActive }) =>
                cn(
                  "whitespace-nowrap rounded-lg px-3 py-1.5 text-xs font-medium",
                  isActive
                    ? "bg-navy-800 text-white"
                    : "bg-slate-100 text-slate-700"
                )
              }
            >
              {item.label}
            </NavLink>
          ))}
        </div>

        <main className="flex-1 p-4 lg:p-8">
          <Outlet />
        </main>
      </div>
    </div>
  );
}
