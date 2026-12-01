import React, { useEffect, useState } from "react";
import { Link } from "react-router-dom";
import { CheckCheck } from "lucide-react";
import { apiFetch } from "../lib/api";
import { AlertBanner, Badge, Button, Card, Input, Spinner } from "../components/ui";

const ALERT_STATUSES = ["New", "Acknowledged", "Under Review", "Verified", "Rejected", "Closed"];

export default function AlertsPage() {
  const [alerts, setAlerts] = useState<any[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [notesById, setNotesById] = useState<Record<string, string>>({});
  const [busyId, setBusyId] = useState<string | null>(null);

  async function loadAlerts() {
    setLoading(true);
    try {
      const res = await apiFetch<{ alerts: any[] }>("/api/alerts");
      setAlerts(res.alerts);
    } catch (err: any) {
      setError(err.message);
    } finally {
      setLoading(false);
    }
  }

  useEffect(() => {
    loadAlerts();
  }, []);

  async function handleAcknowledge(alertId: string, status = "Acknowledged") {
    setBusyId(alertId);
    setError(null);
    try {
      await apiFetch(`/api/alerts/${alertId}/acknowledge`, {
        method: "POST",
        body: JSON.stringify({
          status,
          note: notesById[alertId] || `Updated to ${status}`,
        }),
      });
      await loadAlerts();
    } catch (err: any) {
      setError(err.message);
    } finally {
      setBusyId(null);
    }
  }

  return (
    <div className="space-y-4">
      <div>
        <h1 className="text-xl font-bold text-slate-900">Station Alerts &amp; Reviews</h1>
        <p className="text-xs text-slate-500">
          Verification alerts assigned to your police station. All acknowledgements are audited.
        </p>
      </div>

      {error && <AlertBanner type="error" message={error} />}

      {loading ? (
        <Spinner />
      ) : alerts.length === 0 ? (
        <Card className="p-8 text-center text-sm text-slate-500">No alerts found for your station.</Card>
      ) : (
        <div className="space-y-3">
          {alerts.map((a) => (
            <Card key={a.id} className="p-4 space-y-3">
              <div className="flex items-start justify-between gap-2">
                <div>
                  <div className="font-mono text-xs font-bold text-navy-800">{a.alert_code}</div>
                  <div className="text-sm font-bold text-slate-900">{a.title}</div>
                </div>
                <Badge tone={a.status === "New" ? "warn" : "success"}>{a.status}</Badge>
              </div>

              <p className="text-xs text-slate-700">{a.message}</p>

              <div className="text-xs text-slate-500">
                Reference: <strong>{a.reference_label || "-"}</strong> • Associated Cases: <strong>{a.associated_case_count}</strong>
              </div>

              <Input
                placeholder="Add acknowledgement / review note..."
                value={notesById[a.id] || ""}
                onChange={(e) => setNotesById({ ...notesById, [a.id]: e.target.value })}
              />

              <div className="flex flex-wrap items-center gap-2">
                <Button
                  size="sm"
                  loading={busyId === a.id}
                  onClick={() => handleAcknowledge(a.id, "Acknowledged")}
                >
                  <CheckCheck className="h-3.5 w-3.5" />
                  Acknowledge
                </Button>
                <select
                  value={a.status}
                  onChange={(e) => handleAcknowledge(a.id, e.target.value)}
                  className="rounded-xl border border-slate-300 px-2.5 py-2 text-xs font-medium"
                >
                  {ALERT_STATUSES.map((st) => (
                    <option key={st} value={st}>{st}</option>
                  ))}
                </select>
                {a.person_id && (
                  <Link
                    to={`/records/${a.person_id}`}
                    className="ml-auto rounded-xl border border-navy-800 px-3 py-2 text-xs font-semibold text-navy-800"
                  >
                    Open Record
                  </Link>
                )}
              </div>
            </Card>
          ))}
        </div>
      )}
    </div>
  );
}
