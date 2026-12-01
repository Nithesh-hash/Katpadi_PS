import React, { useEffect, useState } from "react";
import { Download, FileText } from "lucide-react";
import { apiFetch } from "../lib/api";
import { AlertBanner, Badge, Button, Card, Spinner } from "../components/ui";

export default function ReportsPage() {
  const [reports, setReports] = useState<any[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    apiFetch<{ reports: any[] }>("/api/reports")
      .then((r) => setReports(r.reports))
      .catch((err) => setError(err.message))
      .finally(() => setLoading(false));
  }, []);

  async function handleDownload(reportId: string) {
    try {
      const res = await apiFetch(`/api/reports/${reportId}/download`);
      window.open(res.download_url, "_blank", "noopener,noreferrer");
    } catch (err: any) {
      setError(err.message);
    }
  }

  if (loading) return <Spinner />;

  return (
    <div className="space-y-6">
      <div>
        <h1 className="text-2xl font-bold text-slate-900">Generated PDF Reports</h1>
        <p className="text-sm text-slate-500">
          Private Supabase Storage repository with expiring signed download links and full audit logging.
        </p>
      </div>

      {error && <AlertBanner type="error" message={error} />}

      {reports.length === 0 ? (
        <Card className="p-8 text-center text-sm text-slate-500">
          No PDF reports generated yet. Open any Person Record to generate a 5-page Case History PDF.
        </Card>
      ) : (
        <Card className="divide-y divide-slate-100">
          {reports.map((r) => (
            <div key={r.id} className="flex flex-col gap-3 p-4 sm:flex-row sm:items-center sm:justify-between">
              <div className="flex items-start gap-3">
                <FileText className="h-5 w-5 text-navy-800 mt-0.5" />
                <div>
                  <div className="flex items-center gap-2">
                    <span className="font-mono font-bold text-slate-900">{r.report_reference_id}</span>
                    <Badge tone="info">{r.report_type}</Badge>
                  </div>
                  <div className="text-xs text-slate-600 mt-0.5">
                    Person: {r.person_records?.full_name} ({r.person_records?.person_code}) • Station: {r.police_stations?.station_code}
                  </div>
                  <div className="text-xs text-slate-400">
                    Generated: {new Date(r.generated_at).toLocaleString()}
                  </div>
                </div>
              </div>
              <Button size="sm" variant="outline" onClick={() => handleDownload(r.id)}>
                <Download className="h-4 w-4" />
                Expiring Download Link
              </Button>
            </div>
          ))}
        </Card>
      )}
    </div>
  );
}
