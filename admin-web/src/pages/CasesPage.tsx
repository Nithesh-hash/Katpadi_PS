import React, { useEffect, useState } from "react";
import { Plus } from "lucide-react";
import { apiFetch } from "../lib/api";
import {
  AlertBanner,
  Badge,
  Button,
  Card,
  Input,
  Modal,
  Select,
  Spinner,
  Textarea,
} from "../components/ui";

export default function CasesPage() {
  const [firs, setFirs] = useState<any[]>([]);
  const [cases, setCases] = useState<any[]>([]);
  const [persons, setPersons] = useState<any[]>([]);
  const [stations, setStations] = useState<any[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

  const [firModalOpen, setFirModalOpen] = useState(false);
  const [caseModalOpen, setCaseModalOpen] = useState(false);
  const [saving, setSaving] = useState(false);

  const [firForm, setFirForm] = useState({
    fir_number: "",
    person_id: "",
    station_id: "",
    registration_date: new Date().toISOString().slice(0, 10),
    legal_sections: "",
    description: "",
    investigating_officer_name: "",
    status: "Registered",
  });

  const [caseForm, setCaseForm] = useState({
    case_number: "",
    fir_id: "",
    person_id: "",
    station_id: "",
    registration_date: new Date().toISOString().slice(0, 10),
    legal_sections: "",
    case_description: "",
    investigating_officer_name: "",
    case_status: "Pending Investigation",
    court_reference: "",
    final_disposition: "",
  });

  async function loadAll() {
    setLoading(true);
    try {
      const [fRes, cRes, pRes, sRes] = await Promise.all([
        apiFetch<{ firs: any[] }>("/api/fir"),
        apiFetch<{ cases: any[] }>("/api/cases"),
        apiFetch<{ results: any[] }>("/api/records/search"),
        apiFetch<{ stations: any[] }>("/api/admin/stations"),
      ]);
      setFirs(fRes.firs);
      setCases(cRes.cases);
      setPersons(pRes.results);
      setStations(sRes.stations);
      if (pRes.results[0] && sRes.stations[0]) {
        setFirForm((p) => ({
          ...p,
          person_id: p.person_id || pRes.results[0].id,
          station_id: p.station_id || sRes.stations[0].id,
        }));
        setCaseForm((p) => ({
          ...p,
          person_id: p.person_id || pRes.results[0].id,
          station_id: p.station_id || sRes.stations[0].id,
        }));
      }
    } catch (err: any) {
      setError(err.message);
    } finally {
      setLoading(false);
    }
  }

  useEffect(() => {
    loadAll();
  }, []);

  async function handleCreateFir(e: React.FormEvent) {
    e.preventDefault();
    setSaving(true);
    setError(null);
    try {
      await apiFetch("/api/fir", {
        method: "POST",
        body: JSON.stringify(firForm),
      });
      setFirModalOpen(false);
      await loadAll();
    } catch (err: any) {
      setError(err.message);
    } finally {
      setSaving(false);
    }
  }

  async function handleCreateCase(e: React.FormEvent) {
    e.preventDefault();
    setSaving(true);
    setError(null);
    try {
      await apiFetch("/api/cases", {
        method: "POST",
        body: JSON.stringify({
          ...caseForm,
          fir_id: caseForm.fir_id || null,
          court_reference: caseForm.court_reference || null,
          final_disposition: caseForm.final_disposition || null,
        }),
      });
      setCaseModalOpen(false);
      await loadAll();
    } catch (err: any) {
      setError(err.message);
    } finally {
      setSaving(false);
    }
  }

  async function updateCaseStatus(caseId: string, case_status: string) {
    try {
      await apiFetch(`/api/cases/${caseId}`, {
        method: "PATCH",
        body: JSON.stringify({
          case_status,
          reason: `Case status updated to ${case_status}`,
        }),
      });
      await loadAll();
    } catch (err: any) {
      setError(err.message);
    }
  }

  return (
    <div className="space-y-6">
      <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
        <div>
          <h1 className="text-2xl font-bold text-slate-900">
            FIR &amp; Case History Management
          </h1>
          <p className="text-sm text-slate-500">
            Track FIRs, legal sections, investigating officers, court references, and dispositions.
          </p>
        </div>
        <div className="flex gap-2">
          <Button variant="outline" onClick={() => setFirModalOpen(true)}>
            <Plus className="h-4 w-4" />
            Register FIR
          </Button>
          <Button onClick={() => setCaseModalOpen(true)}>
            <Plus className="h-4 w-4" />
            Add Case Record
          </Button>
        </div>
      </div>

      <AlertBanner
        type="warn"
        message="Do not infer criminal conviction from an FIR or pending investigation. Always preserve exact legal status and court disposition."
      />

      {error && <AlertBanner type="error" message={error} />}

      {loading ? (
        <Spinner />
      ) : (
        <div className="grid grid-cols-1 gap-6 lg:grid-cols-2">
          <Card className="p-5">
            <h2 className="mb-4 text-base font-bold text-slate-900">
              FIR Registry ({firs.length})
            </h2>
            <div className="space-y-3">
              {firs.map((f) => (
                <div key={f.id} className="rounded-lg border border-slate-200 p-3 text-sm">
                  <div className="flex items-center justify-between">
                    <span className="font-mono font-bold text-navy-800">{f.fir_number}</span>
                    <Badge tone={f.status === "Convicted" ? "danger" : "warn"}>{f.status}</Badge>
                  </div>
                  <div className="mt-1 font-semibold text-slate-800">
                    {f.person_records?.full_name} • {f.legal_sections}
                  </div>
                  <p className="mt-1 text-slate-600">{f.description}</p>
                  <div className="mt-1 text-xs text-slate-500">
                    {f.police_stations?.station_name} • {f.registration_date}
                  </div>
                </div>
              ))}
            </div>
          </Card>

          <Card className="p-5">
            <h2 className="mb-4 text-base font-bold text-slate-900">
              Case Histories ({cases.length})
            </h2>
            <div className="space-y-3">
              {cases.map((c) => (
                <div key={c.id} className="rounded-lg border border-slate-200 p-3 text-sm">
                  <div className="flex items-center justify-between gap-2">
                    <span className="font-mono font-bold text-navy-800">{c.case_number}</span>
                    <select
                      value={c.case_status}
                      onChange={(e) => updateCaseStatus(c.id, e.target.value)}
                      className="rounded border border-slate-300 px-2 py-1 text-xs font-medium"
                    >
                      {[
                        "Pending Investigation",
                        "Chargesheet Filed",
                        "Trial Ongoing",
                        "Pending Judgment",
                        "Disposed",
                        "Closed",
                        "Acquitted",
                        "Convicted",
                      ].map((s) => (
                        <option key={s} value={s}>{s}</option>
                      ))}
                    </select>
                  </div>
                  <div className="mt-1 font-semibold text-slate-800">
                    {c.person_records?.full_name} • {c.legal_sections}
                  </div>
                  <p className="mt-1 text-slate-600">{c.case_description}</p>
                  <div className="mt-1 text-xs text-slate-500">
                    FIR: {c.fir_records?.fir_number || "None"} • Court: {c.court_reference || "Not Available in Records"}
                  </div>
                  {c.final_disposition && (
                    <div className="mt-1 text-xs font-semibold text-slate-700">
                      Disposition: {c.final_disposition}
                    </div>
                  )}
                </div>
              ))}
            </div>
          </Card>
        </div>
      )}

      {/* FIR Modal */}
      <Modal open={firModalOpen} onClose={() => setFirModalOpen(false)} title="Register FIR">
        <form onSubmit={handleCreateFir} className="space-y-4">
          <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
            <Input
              label="FIR Number *"
              required
              placeholder="FIR-2026-200"
              value={firForm.fir_number}
              onChange={(e) => setFirForm({ ...firForm, fir_number: e.target.value })}
            />
            <Input
              label="Registration Date *"
              type="date"
              required
              value={firForm.registration_date}
              onChange={(e) => setFirForm({ ...firForm, registration_date: e.target.value })}
            />
            <Select
              label="Person *"
              value={firForm.person_id}
              onChange={(e) => setFirForm({ ...firForm, person_id: e.target.value })}
            >
              {persons.map((p) => (
                <option key={p.id} value={p.id}>{p.person_code} - {p.full_name}</option>
              ))}
            </Select>
            <Select
              label="Station *"
              value={firForm.station_id}
              onChange={(e) => setFirForm({ ...firForm, station_id: e.target.value })}
            >
              {stations.map((s) => (
                <option key={s.id} value={s.id}>{s.station_code} - {s.station_name}</option>
              ))}
            </Select>
            <Input
              label="Applicable Legal Sections *"
              required
              value={firForm.legal_sections}
              onChange={(e) => setFirForm({ ...firForm, legal_sections: e.target.value })}
            />
            <Input
              label="Investigating Officer"
              value={firForm.investigating_officer_name}
              onChange={(e) => setFirForm({ ...firForm, investigating_officer_name: e.target.value })}
            />
          </div>
          <Textarea
            label="Description *"
            required
            rows={3}
            value={firForm.description}
            onChange={(e) => setFirForm({ ...firForm, description: e.target.value })}
          />
          <div className="flex justify-end gap-2">
            <Button type="button" variant="outline" onClick={() => setFirModalOpen(false)}>Cancel</Button>
            <Button type="submit" loading={saving}>Register FIR</Button>
          </div>
        </form>
      </Modal>

      {/* Case Modal */}
      <Modal open={caseModalOpen} onClose={() => setCaseModalOpen(false)} title="Create Case Record">
        <form onSubmit={handleCreateCase} className="space-y-4">
          <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
            <Input
              label="Case Number *"
              required
              placeholder="CASE-2026-200"
              value={caseForm.case_number}
              onChange={(e) => setCaseForm({ ...caseForm, case_number: e.target.value })}
            />
            <Select
              label="Linked FIR (optional)"
              value={caseForm.fir_id}
              onChange={(e) => setCaseForm({ ...caseForm, fir_id: e.target.value })}
            >
              <option value="">None</option>
              {firs.map((f) => (
                <option key={f.id} value={f.id}>{f.fir_number}</option>
              ))}
            </Select>
            <Select
              label="Person *"
              value={caseForm.person_id}
              onChange={(e) => setCaseForm({ ...caseForm, person_id: e.target.value })}
            >
              {persons.map((p) => (
                <option key={p.id} value={p.id}>{p.person_code} - {p.full_name}</option>
              ))}
            </Select>
            <Select
              label="Station *"
              value={caseForm.station_id}
              onChange={(e) => setCaseForm({ ...caseForm, station_id: e.target.value })}
            >
              {stations.map((s) => (
                <option key={s.id} value={s.id}>{s.station_code} - {s.station_name}</option>
              ))}
            </Select>
            <Input
              label="Legal Sections *"
              required
              value={caseForm.legal_sections}
              onChange={(e) => setCaseForm({ ...caseForm, legal_sections: e.target.value })}
            />
            <Input
              label="Court Reference (if available)"
              value={caseForm.court_reference}
              onChange={(e) => setCaseForm({ ...caseForm, court_reference: e.target.value })}
            />
          </div>
          <Textarea
            label="Case Description *"
            required
            rows={3}
            value={caseForm.case_description}
            onChange={(e) => setCaseForm({ ...caseForm, case_description: e.target.value })}
          />
          <div className="flex justify-end gap-2">
            <Button type="button" variant="outline" onClick={() => setCaseModalOpen(false)}>Cancel</Button>
            <Button type="submit" loading={saving}>Create Case</Button>
          </div>
        </form>
      </Modal>
    </div>
  );
}
