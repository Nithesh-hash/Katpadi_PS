import React, { useEffect, useState } from "react";
import { apiFetch } from "../lib/api";
import { AlertBanner, Badge, Card, Spinner } from "../components/ui";

export default function VerificationsPage() {
  const [requests, setRequests] = useState<any[]>([]);
  const [events, setEvents] = useState<any[]>([]);
  const [alerts, setAlerts] = useState<any[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    Promise.all([
      apiFetch<{ verification_requests: any[] }>("/api/verification-requests"),
      apiFetch<{ visitor_events: any[] }>("/api/visitor/events"),
      apiFetch<{ alerts: any[] }>("/api/alerts"),
    ])
      .then(([vr, ev, al]) => {
        setRequests(vr.verification_requests);
        setEvents(ev.visitor_events);
        setAlerts(al.alerts);
      })
      .catch((err) => setError(err.message))
      .finally(() => setLoading(false));
  }, []);

  if (loading) return <Spinner />;

  return (
    <div className="space-y-6">
      <div>
        <h1 className="text-2xl font-bold text-slate-900">
          Visitor Verifications &amp; Alerts
        </h1>
        <p className="text-sm text-slate-500">
          Central oversight of manual identity verifications, authorized documentation captures, and station alerts.
        </p>
      </div>

      {error && <AlertBanner type="error" message={error} />}

      <div className="grid grid-cols-1 gap-6 lg:grid-cols-2">
        <Card className="p-5">
          <h2 className="mb-3 text-base font-bold text-slate-900">
            Verification Requests ({requests.length})
          </h2>
          {requests.length === 0 ? (
            <p className="text-sm text-slate-500">No verification requests yet.</p>
          ) : (
            <div className="space-y-3">
              {requests.map((r) => (
                <div key={r.id} className="rounded-lg border border-slate-200 p-3 text-sm">
                  <div className="flex items-center justify-between">
                    <span className="font-mono font-bold text-navy-800">{r.request_code}</span>
                    <Badge tone={r.verification_status === "Pending" ? "warn" : "success"}>
                      {r.verification_status}
                    </Badge>
                  </div>
                  <div className="mt-1 font-medium">
                    {r.person_records?.full_name} ({r.person_records?.person_code})
                  </div>
                  <div className="text-xs text-slate-500">
                    {r.police_stations?.station_name} • Notes: {r.officer_notes || "None"}
                  </div>
                </div>
              ))}
            </div>
          )}
        </Card>

        <Card className="p-5">
          <h2 className="mb-3 text-base font-bold text-slate-900">
            Station Alerts ({alerts.length})
          </h2>
          <div className="space-y-3">
            {alerts.map((a) => (
              <div key={a.id} className="rounded-lg border border-slate-200 p-3 text-sm">
                <div className="flex items-center justify-between">
                  <span className="font-mono font-bold text-navy-800">{a.alert_code}</span>
                  <Badge tone={a.status === "New" ? "warn" : "info"}>{a.status}</Badge>
                </div>
                <div className="mt-1 font-semibold">{a.title}</div>
                <p className="mt-1 text-xs text-slate-600">{a.message}</p>
              </div>
            ))}
          </div>
        </Card>
      </div>

      <Card className="p-5">
        <h2 className="mb-3 text-base font-bold text-slate-900">
          Authorized Visitor Documentation Events ({events.length})
        </h2>
        {events.length === 0 ? (
          <p className="text-sm text-slate-500">No visitor documentation captures recorded yet.</p>
        ) : (
          <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 lg:grid-cols-3">
            {events.map((ev) => (
              <div key={ev.id} className="rounded-xl border border-slate-200 p-3 text-xs space-y-2">
                {ev.photo_signed_url && (
                  <img
                    src={ev.photo_signed_url}
                    alt="Authorized Visitor Documentation"
                    className="h-36 w-full rounded-lg object-cover"
                  />
                )}
                <div className="font-mono font-bold text-navy-800">{ev.visitor_event_code}</div>
                <div>{ev.police_stations?.station_name}</div>
                <div className="text-slate-500">Purpose: {ev.visit_purpose}</div>
              </div>
            ))}
          </div>
        )}
      </Card>
    </div>
  );
}
