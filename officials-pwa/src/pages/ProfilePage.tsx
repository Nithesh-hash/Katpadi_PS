import React, { useState } from "react";
import { BellRing, Download, LogOut } from "lucide-react";
import { apiFetch } from "../lib/api";
import { useAuth } from "../context/AuthContext";
import { usePwaInstall } from "../context/PwaInstallContext";
import { AlertBanner, Badge, Button, Card } from "../components/ui";

export default function ProfilePage() {
  const { user, signOut } = useAuth();
  const { isInstalled, triggerInstall } = usePwaInstall();
  const [notifPerm, setNotifPerm] = useState<string>(
    typeof Notification !== "undefined" ? Notification.permission : "unsupported"
  );
  const [statusMsg, setStatusMsg] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);

  async function enableNotifications() {
    setError(null);
    try {
      if (typeof Notification === "undefined") {
        throw new Error("Browser does not support Notifications API.");
      }
      const permission = await Notification.requestPermission();
      setNotifPerm(permission);
      if (permission !== "granted") {
        throw new Error(
          "Notification permission denied. In-app alert badges remain active."
        );
      }

      const endpoint = `localhost-sim://${user?.user_id}/${Date.now()}`;
      await apiFetch("/api/notifications/subscribe", {
        method: "POST",
        body: JSON.stringify({
          station_id: user?.station_ids?.[0] || null,
          endpoint,
          device_label: "Police Officials PWA Browser",
          user_agent: navigator.userAgent,
          is_simulation: import.meta.env.VITE_LOCALHOST_SIMULATION === "true",
        }),
      });
      setStatusMsg(
        "Device notification subscription registered (Localhost simulation / Web Push ready)."
      );
    } catch (err: any) {
      setError(err.message);
    }
  }

  return (
    <div className="space-y-4">
      <div>
        <h1 className="text-xl font-bold text-slate-900">Official Profile &amp; PWA Settings</h1>
      </div>

      {error && <AlertBanner type="error" message={error} />}
      {statusMsg && <AlertBanner type="success" message={statusMsg} />}

      <Card className="p-4 space-y-2">
        <div className="flex items-center gap-3">
          <img
            src="/icons/icon-192.png"
            alt="Police PWA"
            className="h-12 w-12 rounded-xl"
          />
          <div>
            <div className="font-bold text-slate-900">{user?.full_name}</div>
            <div className="text-xs text-slate-500">{user?.email}</div>
            <div className="mt-1 flex gap-2">
              <Badge tone="info">{user?.role}</Badge>
              <Badge tone="neutral">Badge: {user?.badge_number || "-"}</Badge>
            </div>
          </div>
        </div>
      </Card>

      <Card className="p-4 space-y-2">
        <div className="text-sm font-bold text-slate-900">Assigned Station Permissions</div>
        {user?.assignments?.map((a: any) => (
          <div key={a.id} className="rounded-xl bg-slate-50 p-3 text-xs space-y-1">
            <div className="font-bold text-slate-800">
              {a.police_stations?.station_name} ({a.police_stations?.station_code})
            </div>
            <div className="text-slate-600">Role: {a.role_at_station}</div>
            <div className="flex flex-wrap gap-1.5 pt-1">
              <Badge tone={a.can_acknowledge_alerts ? "success" : "neutral"}>
                Ack Alerts: {a.can_acknowledge_alerts ? "Yes" : "No"}
              </Badge>
              <Badge tone={a.can_submit_verifications ? "success" : "neutral"}>
                Verify: {a.can_submit_verifications ? "Yes" : "No"}
              </Badge>
              <Badge tone={a.can_generate_reports ? "success" : "neutral"}>
                PDF Reports: {a.can_generate_reports ? "Yes" : "No"}
              </Badge>
            </div>
          </div>
        ))}
      </Card>

      <Card className="p-4 space-y-3">
        <div className="text-sm font-bold text-slate-900">Web Push &amp; PWA Installation</div>
        <div className="text-xs text-slate-600">
          Browser Notification Permission: <strong>{notifPerm}</strong>
        </div>
        <div className="flex flex-wrap gap-2">
          <Button size="sm" onClick={enableNotifications}>
            <BellRing className="h-4 w-4" />
            Register Device Notifications
          </Button>
          {!isInstalled && (
            <Button size="sm" variant="outline" onClick={triggerInstall}>
              <Download className="h-4 w-4" />
              Download as PWA Webapp
            </Button>
          )}
        </div>
      </Card>

      <Button variant="danger" onClick={signOut} className="w-full">
        <LogOut className="h-4 w-4" />
        Sign Out
      </Button>
    </div>
  );
}
