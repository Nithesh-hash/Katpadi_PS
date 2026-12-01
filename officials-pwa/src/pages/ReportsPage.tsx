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
      .then((res) => setReports(res.reports))
      .catch((err) => setError(err.message))
      .finally(() => setLoading(false));
  }, []);

  async function downloadReport(reportId: string) {
    setError(null);
    try {
      const res = await apiFetch(`/api/reports/${reportId}/download`);
      window.open(res.download_url, "_blank", "noopener,noreferrer");
    } catch (err: any) {
      setError(err.message);
    }
  }

  return (
    <div className="space-y-4">
      <div>
        <h1 className="text-xl font-bold text-slate-900">Permitted PDF Reports</h1>
        <p className="text-xs text-slate-500">
          Expiring signed download links from private Supabase Storage. All downloads are audited.
        </p>
      </div>

      {error && <AlertBanner type="error" message={error} />}

      {loading ? (
        <Spinner />
      ) : reports.length === 0 ? (
        <Card className="p-8 text-center text-sm text-slate-500">
          No reports generated for your station yet.
        </Card>
      ) : (
        <div className="space-y-3">
          {reports.map((r) => (
            <Card key={r.id} className="p-4 flex items-center justify-between gap-3">
              <div className="flex items-start gap-3 min-w-0">
                <FileText className="h-5 w-5 text-navy-800 shrink-0 mt-0.5" />
                <div className="min-w-0">
                  <div className="font-mono text-xs font-bold text-slate-900 truncate">
                    {r.report_reference_id}
                  </div>
                  <div className="text-xs text-slate-600 truncate">
                    {r.person_records?.full_name} ({r.person_records?.person_code})
                  </div>
                  <Badge tone="info">{r.report_type}</Badge>
                </div>
              </div>
              <Button size="sm" variant="outline" onClick={() => downloadReport(r.id)}>
                <Download className="h-4 w-4" />
                PDF
              </Button>
            </Card>
          ))}
        </div>
      )}
    </div>
  );
}
