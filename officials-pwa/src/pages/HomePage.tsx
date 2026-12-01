import React, { useEffect, useState } from "react";
import { Link } from "react-router-dom";
import { Bell, CheckCircle2, Clock, Download, FileText, Search, ShieldCheck } from "lucide-react";
import { apiFetch } from "../lib/api";
import { useAuth } from "../context/AuthContext";
import { usePwaInstall } from "../context/PwaInstallContext";
import { AlertBanner, Badge, Button, Card, Spinner } from "../components/ui";

export default function HomePage() {
  const { user } = useAuth();
  const { isInstalled, triggerInstall } = usePwaInstall();
  const [alerts, setAlerts] = useState<any[]>([]);
  const [verifications, setVerifications] = useState<any[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [simStatus, setSimStatus] = useState<string | null>(null);

  async function loadHome() {
    setLoading(true);
    try {
      const [aRes, vRes] = await Promise.all([
        apiFetch<{ alerts: any[] }>("/api/alerts"),
        apiFetch<{ verification_requests: any[] }>("/api/verification-requests"),
      ]);
      setAlerts(aRes.alerts);
      setVerifications(vRes.verification_requests);
    } catch (err: any) {
      setError(err.message);
    } finally {
      setLoading(false);
    }
  }

  useEffect(() => {
    loadHome();
  }, []);

  async function triggerSimulation() {
    const stationId = user?.station_ids?.[0];
    if (!stationId) return;
    try {
      const res = await apiFetch("/api/notifications/simulate", {
        method: "POST",
        body: JSON.stringify({
          station_id: stationId,
          reference_label: "CSR-DEMO-2025-101",
          associated_case_count: 2,
        }),
      });
      setSimStatus(`${res.label}: Alert ${res.alert.alert_code} created (${res.delivery_channel}).`);
      await loadHome();
    } catch (err: any) {
      setError(err.message);
    }
  }

  const newAlerts = alerts.filter((a) => a.status === "New");
  const acknowledgedAlerts = alerts.filter((a) => a.status === "Acknowledged" || a.status === "Verified");
  const pendingReviews = verifications.filter((v) => v.verification_status === "Pending");
  const recentlyReviewed = verifications.filter((v) => v.verification_status !== "Pending").slice(0, 5);
  const primaryStation = user?.assignments?.[0]?.police_stations;

  return (
    <div className="space-y-4">
      {import.meta.env.VITE_LOCALHOST_SIMULATION === "true" && (
        <AlertBanner
          type="info"
          title="LOCALHOST NOTIFICATION SIMULATION ACTIVE"
          message="In-app alerts and simulated push notifications are active for localhost development."
        />
      )}

      {!isInstalled && (
        <Card className="flex items-center justify-between gap-3 border-amber-300 bg-amber-50/70 p-3.5">
          <div className="flex items-center gap-3 min-w-0">
            <img
              src="/icons/icon-192.png"
              alt="Police Officials PWA"
              className="h-10 w-10 rounded-xl shrink-0"
            />
            <div className="min-w-0">
              <div className="text-sm font-bold text-slate-900">
                Download as PWA Webapp
              </div>
              <div className="text-xs text-slate-600 truncate">
                Install on home screen / desktop for one-tap secure access
              </div>
            </div>
          </div>
          <Button size="sm" onClick={triggerInstall} className="shrink-0">
            <Download className="h-3.5 w-3.5" />
            Install
          </Button>
        </Card>
      )}

      {error && <AlertBanner type="error" message={error} />}
      {simStatus && <AlertBanner type="success" message={simStatus} />}

      {/* Assigned Station & Official Profile */}
      <Card className="p-4 bg-gradient-to-br from-navy-800 to-navy-900 text-white border-0">
        <div className="text-xs uppercase tracking-wider text-amber-300 font-bold">
          Assigned Police Station
        </div>
        <div className="mt-1 text-lg font-bold">
          {primaryStation?.station_name || "Central Oversight"}
        </div>
        <div className="text-xs text-slate-300">
          {primaryStation?.station_code} • {primaryStation?.district}
        </div>
        <div className="mt-3 flex flex-wrap gap-2 text-xs">
          <span className="rounded-full bg-white/15 px-3 py-1">
            {user?.full_name}
          </span>
          <span className="rounded-full bg-white/15 px-3 py-1">
            Badge: {user?.badge_number || "-"}
          </span>
        </div>
      </Card>

      {/* One-handed Quick Actions */}
      <div className="grid grid-cols-2 gap-3">
        <Link to="/verify">
          <Card className="p-4 flex items-center gap-3 hover:border-navy-700">
            <div className="rounded-xl bg-amber-100 p-2.5 text-amber-800">
              <ShieldCheck className="h-5 w-5" />
            </div>
            <div>
              <div className="text-sm font-bold text-slate-900">Visitor Verify</div>
              <div className="text-[11px] text-slate-500">Capture &amp; Manual ID</div>
            </div>
          </Card>
        </Link>
        <Link to="/search">
          <Card className="p-4 flex items-center gap-3 hover:border-navy-700">
            <div className="rounded-xl bg-blue-100 p-2.5 text-blue-800">
              <Search className="h-5 w-5" />
            </div>
            <div>
              <div className="text-sm font-bold text-slate-900">Search Records</div>
              <div className="text-[11px] text-slate-500">CSR / FIR / Person ID</div>
            </div>
          </Card>
        </Link>
      </div>

      {/* KPI Tiles */}
      <div className="grid grid-cols-3 gap-2.5">
        <Card className="p-3 text-center">
          <Bell className="mx-auto h-4 w-4 text-red-600" />
          <div className="mt-1 text-xl font-bold">{newAlerts.length}</div>
          <div className="text-[11px] text-slate-500">New Alerts</div>
        </Card>
        <Card className="p-3 text-center">
          <Clock className="mx-auto h-4 w-4 text-amber-600" />
          <div className="mt-1 text-xl font-bold">{pendingReviews.length}</div>
          <div className="text-[11px] text-slate-500">Pending Reviews</div>
        </Card>
        <Card className="p-3 text-center">
          <CheckCircle2 className="mx-auto h-4 w-4 text-emerald-600" />
          <div className="mt-1 text-xl font-bold">{acknowledgedAlerts.length}</div>
          <div className="text-[11px] text-slate-500">Acknowledged</div>
        </Card>
      </div>

      {loading ? (
        <Spinner />
      ) : (
        <>
          <Card className="p-4 space-y-3">
            <div className="flex items-center justify-between">
              <h2 className="text-sm font-bold text-slate-900">Recent Notifications</h2>
              <div className="flex gap-2">
                {user?.station_ids?.[0] && (
                  <Button size="sm" variant="outline" onClick={triggerSimulation}>
                    Simulate Alert
                  </Button>
                )}
                <Link to="/alerts" className="text-xs font-semibold text-navy-800 self-center">
                  View All
                </Link>
              </div>
            </div>
            {alerts.length === 0 ? (
              <p className="text-xs text-slate-500">No notifications for your station.</p>
            ) : (
              <div className="space-y-2">
                {alerts.slice(0, 4).map((a) => (
                  <Link
                    key={a.id}
                    to="/alerts"
                    className="block rounded-xl border border-slate-200 p-3 hover:bg-slate-50"
                  >
                    <div className="flex items-center justify-between gap-2">
                      <span className="text-xs font-bold text-slate-900">{a.title}</span>
                      <Badge tone={a.status === "New" ? "warn" : "info"}>{a.status}</Badge>
                    </div>
                    <p className="mt-1 text-xs text-slate-600 line-clamp-2">{a.message}</p>
                  </Link>
                ))}
              </div>
            )}
          </Card>

          <Card className="p-4 space-y-2">
            <div className="flex items-center justify-between">
              <h2 className="text-sm font-bold text-slate-900">Recently Reviewed Records</h2>
              <Link to="/reports" className="flex items-center gap-1 text-xs font-semibold text-navy-800">
                <FileText className="h-3.5 w-3.5" /> Reports
              </Link>
            </div>
            {recentlyReviewed.length === 0 ? (
              <p className="text-xs text-slate-500">No completed verification reviews yet.</p>
            ) : (
              recentlyReviewed.map((v) => (
                <div key={v.id} className="flex items-center justify-between text-xs border-b border-slate-100 py-2 last:border-0">
                  <div>
                    <div className="font-semibold text-slate-800">
                      {v.person_records?.full_name} ({v.person_records?.person_code})
                    </div>
                    <div className="text-slate-500">{v.officer_notes}</div>
                  </div>
                  <Badge tone="success">{v.verification_status}</Badge>
                </div>
              ))
            )}
          </Card>
        </>
      )}
    </div>
  );
}
