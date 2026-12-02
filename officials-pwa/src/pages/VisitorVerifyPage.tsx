import React, { useEffect, useState } from "react";
import { Link } from "react-router-dom";
import { CheckCircle2, ShieldCheck } from "lucide-react";
import { apiFetch } from "../lib/api";
import { supabase } from "../lib/supabase";
import {
  AlertBanner,
  Badge,
  Button,
  Card,
  Select,
  Spinner,
  Textarea,
  categoryTone,
} from "../components/ui";

const DECISIONS = [
  "Pending",
  "Verified Match",
  "Mismatch",
  "Inconclusive",
  "Escalated",
];

export default function VisitorVerifyPage() {
  const [requests, setRequests] = useState<any[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [statusMsg, setStatusMsg] = useState<string | null>(null);
  const [busyId, setBusyId] = useState<string | null>(null);

  const [decisionById, setDecisionById] = useState<Record<string, string>>({});
  const [notesById, setNotesById] = useState<Record<string, string>>({});
  const [manualById, setManualById] = useState<Record<string, boolean>>({});

  async function loadRequests() {
    setLoading(true);
    setError(null);
    try {
      const res = await apiFetch<{ verification_requests: any[] }>(
        "/api/verification-requests"
      );
      setRequests(res.verification_requests);
    } catch (err: any) {
      setError(err.message);
    } finally {
      setLoading(false);
    }
  }

  useEffect(() => {
    loadRequests();

    const channel = supabase
      .channel("pwa-verification-requests")
      .on(
        "postgres_changes",
        { event: "*", schema: "public", table: "verification_requests" },
        () => {
          loadRequests();
        }
      )
      .subscribe();

    return () => {
      supabase.removeChannel(channel);
    };
  }, []);

  async function submitDecision(req: any) {
    setBusyId(req.id);
    setError(null);
    setStatusMsg(null);
    try {
      const verification_status = decisionById[req.id] || "Verified Match";
      const officer_notes =
        (notesById[req.id] || "").trim() ||
        "Higher authority manual identity review completed.";
      const identity_verified_manually =
        manualById[req.id] ?? verification_status === "Verified Match";

      await apiFetch(`/api/verification-requests/${req.id}`, {
        method: "PATCH",
        body: JSON.stringify({
          verification_status,
          identity_verified_manually,
          officer_notes,
        }),
      });
      setStatusMsg(
        `Verification decision saved (${req.request_code}: ${verification_status}).`
      );
      await loadRequests();
    } catch (err: any) {
      setError(err.message);
    } finally {
      setBusyId(null);
    }
  }

  return (
    <div className="space-y-4">
      <div>
        <h1 className="text-xl font-bold text-slate-900">
          Station Desk Verification Reviews
        </h1>
        <p className="text-xs text-slate-500">
          Review visitor documentation &amp; QR/ID-pass matches dispatched by the Station Live Camera Desk.
        </p>
      </div>

      <AlertBanner
        type="warn"
        title="Mandatory Manual Verification Policy"
        message="The station camera decodes authorized QR/ID passes only. The reviewing officer must independently verify that the retrieved record belongs to the visitor before taking any action."
      />

      {error && <AlertBanner type="error" message={error} />}
      {statusMsg && <AlertBanner type="success" message={statusMsg} />}

      {loading ? (
        <Spinner label="Loading station verification queue..." />
      ) : requests.length === 0 ? (
        <Card className="p-8 text-center text-sm text-slate-500">
          No verification requests dispatched from the Station Live Camera Desk yet.
        </Card>
      ) : (
        <div className="space-y-4">
          {requests.map((r) => (
            <Card key={r.id} className="p-4 space-y-3">
              <div className="flex items-start justify-between gap-2">
                <div>
                  <div className="font-mono text-xs font-bold text-navy-800">
                    {r.request_code}
                  </div>
                  <div className="text-sm font-bold text-slate-900">
                    {r.person_records?.full_name} ({r.person_records?.person_code})
                  </div>
                  <div className="text-xs text-slate-500">
                    {r.police_stations?.station_name} •{" "}
                    {new Date(r.created_at).toLocaleString()}
                  </div>
                </div>
                <div className="flex flex-col items-end gap-1">
                  <Badge
                    tone={
                      r.verification_status === "Pending"
                        ? "warn"
                        : r.verification_status === "Verified Match"
                        ? "success"
                        : "info"
                    }
                  >
                    {r.verification_status}
                  </Badge>
                  {r.person_records?.record_category && (
                    <Badge tone={categoryTone(r.person_records.record_category)}>
                      {r.person_records.record_category}
                    </Badge>
                  )}
                </div>
              </div>

              {r.visitor_photo_signed_url && (
                <div className="overflow-hidden rounded-xl border border-slate-200 bg-slate-950">
                  <img
                    src={r.visitor_photo_signed_url}
                    alt="Station Camera Documentation Frame"
                    className="h-48 w-full object-contain"
                  />
                  <div className="bg-slate-900 px-3 py-1.5 text-[11px] text-slate-300">
                    Captured at Station Desk ({r.visitor_events?.visitor_event_code}) •{" "}
                    {r.visitor_events?.visit_purpose}
                  </div>
                </div>
              )}

              {r.officer_notes && (
                <div className="rounded-xl bg-slate-50 p-2.5 text-xs text-slate-700">
                  <strong>Desk / Review Notes:</strong> {r.officer_notes}
                </div>
              )}

              <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
                <Select
                  label="Verification Decision"
                  value={decisionById[r.id] || (r.verification_status === "Pending" ? "Verified Match" : r.verification_status)}
                  onChange={(e) =>
                    setDecisionById({ ...decisionById, [r.id]: e.target.value })
                  }
                >
                  {DECISIONS.map((d) => (
                    <option key={d} value={d}>
                      {d}
                    </option>
                  ))}
                </Select>
                <label className="flex items-center gap-2 text-xs text-slate-700 pt-5">
                  <input
                    type="checkbox"
                    checked={manualById[r.id] ?? true}
                    onChange={(e) =>
                      setManualById({ ...manualById, [r.id]: e.target.checked })
                    }
                  />
                  <span>Identity manually verified</span>
                </label>
              </div>

              <Textarea
                label="Higher Authority Decision Notes"
                rows={2}
                placeholder="Enter verification outcome & instructions..."
                value={notesById[r.id] || ""}
                onChange={(e) =>
                  setNotesById({ ...notesById, [r.id]: e.target.value })
                }
              />

              <div className="flex flex-wrap gap-2">
                <Button
                  size="sm"
                  loading={busyId === r.id}
                  onClick={() => submitDecision(r)}
                >
                  <CheckCircle2 className="h-4 w-4" />
                  Submit Decision
                </Button>
                {r.person_id && (
                  <Link
                    to={`/records/${r.person_id}`}
                    className="inline-flex items-center gap-1.5 rounded-xl border border-navy-800 px-3 py-2 text-xs font-semibold text-navy-800"
                  >
                    <ShieldCheck className="h-3.5 w-3.5" />
                    Open Case History &amp; PDF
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
