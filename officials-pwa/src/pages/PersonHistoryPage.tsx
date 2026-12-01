import React, { useEffect, useState } from "react";
import { useParams } from "react-router-dom";
import { FileDown } from "lucide-react";
import { apiFetch } from "../lib/api";
import { AlertBanner, Badge, Button, Card, Spinner, categoryTone } from "../components/ui";

export default function PersonHistoryPage() {
  const { personId } = useParams<{ personId: string }>();
  const [record, setRecord] = useState<any>(null);
  const [csrs, setCsrs] = useState<any[]>([]);
  const [cases, setCases] = useState<any[]>([]);
  const [loading, setLoading] = useState(true);
  const [generating, setGenerating] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [pdfNotice, setPdfNotice] = useState<string | null>(null);

  useEffect(() => {
    if (!personId) return;
    setLoading(true);
    Promise.all([
      apiFetch(`/api/records/${personId}`),
      apiFetch(`/api/records/${personId}/csr`),
      apiFetch(`/api/records/${personId}/cases`),
    ])
      .then(([r, c, k]) => {
        setRecord(r.record);
        setCsrs(c.csrs);
        setCases(k.cases);
      })
      .catch((err) => setError(err.message))
      .finally(() => setLoading(false));
  }, [personId]);

  async function generatePdf() {
    if (!personId) return;
    setGenerating(true);
    setError(null);
    setPdfNotice(null);
    try {
      const res = await apiFetch(`/api/reports/person/${personId}/pdf`, {
        method: "POST",
      });
      setPdfNotice(`Generated Official PDF: ${res.report_reference_id}`);
      if (res.download_url) {
        window.open(res.download_url, "_blank", "noopener,noreferrer");
      }
    } catch (err: any) {
      setError(err.message);
    } finally {
      setGenerating(false);
    }
  }

  if (loading) return <Spinner />;
  if (!record) return <AlertBanner type="error" message={error || "Record inaccessible."} />;

  return (
    <div className="space-y-4">
      <Card className="p-4 space-y-2">
        <div className="flex items-start justify-between gap-2">
          <div>
            <h1 className="text-lg font-bold text-slate-900">{record.full_name}</h1>
            <div className="font-mono text-xs text-navy-800">{record.person_code}</div>
          </div>
          <Badge tone={categoryTone(record.record_category)}>{record.record_category}</Badge>
        </div>

        <div className="text-xs text-slate-600 space-y-1">
          <div><strong>DOB:</strong> {record.date_of_birth || "Not Available in Records"}</div>
          <div><strong>Address:</strong> {record.address || "Not Available in Records"}</div>
          <div><strong>Source:</strong> {record.source_of_information}</div>
          <div><strong>Legal Basis:</strong> {record.legal_basis}</div>
        </div>

        <Button onClick={generatePdf} loading={generating} className="w-full mt-2">
          <FileDown className="h-4 w-4" />
          Generate Case History PDF (5-Page Report)
        </Button>
      </Card>

      {error && <AlertBanner type="error" message={error} />}
      {pdfNotice && <AlertBanner type="success" message={pdfNotice} />}

      <AlertBanner
        type="warn"
        message="Verify identity independently before taking action. CSR/FIR entries do not independently establish guilt or conviction."
      />

      <Card className="p-4 space-y-2">
        <h2 className="text-sm font-bold text-slate-900">CSR History ({csrs.length})</h2>
        {csrs.length === 0 ? (
          <p className="text-xs text-slate-500">No CSR entries.</p>
        ) : (
          csrs.map((c) => (
            <div key={c.id} className="rounded-xl border border-slate-200 p-3 text-xs space-y-1">
              <div className="flex justify-between font-bold">
                <span>{c.csr_number}</span>
                <Badge tone="info">{c.status}</Badge>
              </div>
              <p className="text-slate-700">{c.description}</p>
            </div>
          ))
        )}
      </Card>

      <Card className="p-4 space-y-2">
        <h2 className="text-sm font-bold text-slate-900">FIR &amp; Case History ({cases.length})</h2>
        {cases.length === 0 ? (
          <p className="text-xs text-slate-500">No case entries.</p>
        ) : (
          cases.map((k) => (
            <div key={k.id} className="rounded-xl border border-slate-200 p-3 text-xs space-y-1">
              <div className="flex justify-between font-bold">
                <span>{k.case_number}</span>
                <Badge tone={k.case_status === "Convicted" ? "danger" : "warn"}>
                  {k.case_status}
                </Badge>
              </div>
              <div className="font-semibold text-slate-600">{k.legal_sections}</div>
              <p className="text-slate-700">{k.case_description}</p>
              <div className="text-slate-500">
                Court: {k.court_reference || "Not Available in Records"} • Disposition: {k.final_disposition || "Not Available in Records"}
              </div>
            </div>
          ))
        )}
      </Card>
    </div>
  );
}
