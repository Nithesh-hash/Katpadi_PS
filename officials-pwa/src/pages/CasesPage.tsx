import React, { useEffect, useState } from "react";
import { Link } from "react-router-dom";
import { apiFetch } from "../lib/api";
import { AlertBanner, Badge, Card, Spinner } from "../components/ui";

export default function CasesPage() {
  const [cases, setCases] = useState<any[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    apiFetch<{ cases: any[] }>("/api/cases")
      .then((res) => setCases(res.cases))
      .catch((err) => setError(err.message))
      .finally(() => setLoading(false));
  }, []);

  return (
    <div className="space-y-4">
      <div>
        <h1 className="text-xl font-bold text-slate-900">Authorized Case Histories</h1>
        <p className="text-xs text-slate-500">
          Cases within your assigned station(s). Tap any case to view full person history &amp; generate PDF.
        </p>
      </div>

      <AlertBanner
        type="warn"
        message="An FIR or pending investigation is not a conviction. Always check Final Disposition and Court Reference."
      />

      {error && <AlertBanner type="error" message={error} />}

      {loading ? (
        <Spinner />
      ) : cases.length === 0 ? (
        <Card className="p-8 text-center text-sm text-slate-500">No case histories available in your station scope.</Card>
      ) : (
        <div className="space-y-3">
          {cases.map((c) => (
            <Card key={c.id} className="p-4 space-y-2">
              <div className="flex items-center justify-between gap-2">
                <span className="font-mono text-xs font-bold text-navy-800">{c.case_number}</span>
                <Badge tone={c.case_status === "Convicted" ? "danger" : "info"}>
                  {c.case_status}
                </Badge>
              </div>
              <div className="text-sm font-bold text-slate-900">
                {c.person_records?.full_name} ({c.person_records?.person_code})
              </div>
              <div className="text-xs text-slate-600">{c.case_description}</div>
              <div className="text-xs text-slate-500">
                Sections: {c.legal_sections} • FIR: {c.fir_records?.fir_number || "None"}
              </div>
              {c.person_id && (
                <Link
                  to={`/records/${c.person_id}`}
                  className="inline-flex w-full items-center justify-center rounded-xl bg-navy-800 px-3 py-2 text-xs font-semibold text-white"
                >
                  View Complete Case History &amp; PDF
                </Link>
              )}
            </Card>
          ))}
        </div>
      )}
    </div>
  );
}
