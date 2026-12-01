import React, { useEffect, useState } from "react";
import { FileDown, Plus, Search } from "lucide-react";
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

export default function CSRPage() {
  const [csrs, setCsrs] = useState<any[]>([]);
  const [persons, setPersons] = useState<any[]>([]);
  const [stations, setStations] = useState<any[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [msg, setMsg] = useState<string | null>(null);

  const [csrQuery, setCsrQuery] = useState("");
  const [stationFilter, setStationFilter] = useState("");
  const [startDate, setStartDate] = useState("");
  const [endDate, setEndDate] = useState("");

  const [modalOpen, setModalOpen] = useState(false);
  const [saving, setSaving] = useState(false);
  const [form, setForm] = useState({
    csr_number: "",
    person_id: "",
    station_id: "",
    registration_date: new Date().toISOString().slice(0, 10),
    complaint_category: "Civic Mediation",
    description: "",
    assigned_officer_name: "",
    status: "Registered",
  });

  async function loadCSRs() {
    setLoading(true);
    setError(null);
    try {
      const p = new URLSearchParams();
      if (csrQuery.trim()) p.set("csr_number", csrQuery.trim());
      if (stationFilter) p.set("station_id", stationFilter);
      if (startDate) p.set("start_date", startDate);
      if (endDate) p.set("end_date", endDate);
      const res = await apiFetch<{ csrs: any[] }>(`/api/csr?${p.toString()}`);
      setCsrs(res.csrs);
    } catch (err: any) {
      setError(err.message);
    } finally {
      setLoading(false);
    }
  }

  useEffect(() => {
    Promise.all([
      apiFetch<{ results: any[] }>("/api/records/search"),
      apiFetch<{ stations: any[] }>("/api/admin/stations"),
    ])
      .then(([pRes, sRes]) => {
        setPersons(pRes.results);
        setStations(sRes.stations);
        setForm((prev) => ({
          ...prev,
          person_id: pRes.results[0]?.id || "",
          station_id: sRes.stations[0]?.id || "",
        }));
      })
      .catch(() => {});
    loadCSRs();
  }, []);

  async function handleCreate(e: React.FormEvent) {
    e.preventDefault();
    setSaving(true);
    setError(null);
    try {
      await apiFetch("/api/csr", {
        method: "POST",
        body: JSON.stringify(form),
      });
      setModalOpen(false);
      setMsg(`CSR ${form.csr_number} registered.`);
      await loadCSRs();
    } catch (err: any) {
      setError(err.message);
    } finally {
      setSaving(false);
    }
  }

  async function handleStatusChange(csrId: string, status: string) {
    try {
      await apiFetch(`/api/csr/${csrId}`, {
        method: "PATCH",
        body: JSON.stringify({ status, reason: `Admin status update to ${status}` }),
      });
      await loadCSRs();
    } catch (err: any) {
      setError(err.message);
    }
  }

  async function generateCsrPdf(csrId: string) {
    setError(null);
    try {
      const res = await apiFetch(`/api/reports/csr/${csrId}/pdf`, { method: "POST" });
      setMsg(`Generated CSR PDF (${res.report_reference_id})`);
      if (res.download_url) window.open(res.download_url, "_blank", "noopener,noreferrer");
    } catch (err: any) {
      setError(err.message);
    }
  }

  return (
    <div className="space-y-6">
      <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
        <div>
          <h1 className="text-2xl font-bold text-slate-900">CSR Management</h1>
          <p className="text-sm text-slate-500">
            Community Service Register entries linked to centralized person records.
          </p>
        </div>
        <Button onClick={() => setModalOpen(true)}>
          <Plus className="h-4 w-4" />
          Register CSR
        </Button>
      </div>

      <AlertBanner
        type="info"
        message="CSR entries represent administrative complaint/inquiry records and do NOT constitute proof of criminal conviction."
      />

      <Card className="p-4">
        <form
          onSubmit={(e) => {
            e.preventDefault();
            loadCSRs();
          }}
          className="grid grid-cols-1 gap-3 md:grid-cols-5 items-end"
        >
          <Input
            label="CSR ID"
            placeholder="CSR-DEMO-..."
            value={csrQuery}
            onChange={(e) => setCsrQuery(e.target.value)}
          />
          <Select
            label="Station"
            value={stationFilter}
            onChange={(e) => setStationFilter(e.target.value)}
          >
            <option value="">All Stations</option>
            {stations.map((s) => (
              <option key={s.id} value={s.id}>{s.station_code}</option>
            ))}
          </Select>
          <Input label="From Date" type="date" value={startDate} onChange={(e) => setStartDate(e.target.value)} />
          <Input label="To Date" type="date" value={endDate} onChange={(e) => setEndDate(e.target.value)} />
          <Button type="submit">
            <Search className="h-4 w-4" />
            Search CSRs
          </Button>
        </form>
      </Card>

      {error && <AlertBanner type="error" message={error} />}
      {msg && <AlertBanner type="success" message={msg} />}

      {loading ? (
        <Spinner />
      ) : csrs.length === 0 ? (
        <Card className="p-8 text-center text-sm text-slate-500">No CSR records found.</Card>
      ) : (
        <div className="space-y-3">
          {csrs.map((c) => (
            <Card key={c.id} className="p-4">
              <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
                <div>
                  <div className="flex items-center gap-2">
                    <span className="font-mono font-bold text-navy-800">{c.csr_number}</span>
                    <Badge tone="info">{c.status}</Badge>
                    <span className="text-xs text-slate-500">{c.registration_date}</span>
                  </div>
                  <div className="mt-1 text-sm font-semibold text-slate-800">
                    {c.person_records?.full_name} ({c.person_records?.person_code}) • {c.complaint_category}
                  </div>
                  <p className="mt-1 text-sm text-slate-600">{c.description}</p>
                  <div className="mt-1 text-xs text-slate-500">
                    Station: {c.police_stations?.station_name} • Officer: {c.assigned_officer_name || "Unassigned"}
                  </div>
                </div>
                <div className="flex items-center gap-2 shrink-0">
                  <select
                    value={c.status}
                    onChange={(e) => handleStatusChange(c.id, e.target.value)}
                    className="rounded-lg border border-slate-300 px-2 py-1.5 text-xs"
                  >
                    {["Registered", "Under Inquiry", "Converted to FIR", "Closed", "Archived"].map((st) => (
                      <option key={st} value={st}>{st}</option>
                    ))}
                  </select>
                  <Button size="sm" variant="outline" onClick={() => generateCsrPdf(c.id)}>
                    <FileDown className="h-3.5 w-3.5" />
                    CSR PDF
                  </Button>
                </div>
              </div>
            </Card>
          ))}
        </div>
      )}

      <Modal open={modalOpen} onClose={() => setModalOpen(false)} title="Register New CSR">
        <form onSubmit={handleCreate} className="space-y-4">
          <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
            <Input
              label="CSR Number *"
              required
              placeholder="CSR-2026-101"
              value={form.csr_number}
              onChange={(e) => setForm({ ...form, csr_number: e.target.value })}
            />
            <Input
              label="Registration Date *"
              type="date"
              required
              value={form.registration_date}
              onChange={(e) => setForm({ ...form, registration_date: e.target.value })}
            />
            <Select
              label="Linked Person Record *"
              required
              value={form.person_id}
              onChange={(e) => setForm({ ...form, person_id: e.target.value })}
            >
              {persons.map((p) => (
                <option key={p.id} value={p.id}>
                  {p.person_code} - {p.full_name}
                </option>
              ))}
            </Select>
            <Select
              label="Police Station *"
              required
              value={form.station_id}
              onChange={(e) => setForm({ ...form, station_id: e.target.value })}
            >
              {stations.map((s) => (
                <option key={s.id} value={s.id}>
                  {s.station_code} - {s.station_name}
                </option>
              ))}
            </Select>
            <Input
              label="Complaint Category *"
              required
              value={form.complaint_category}
              onChange={(e) => setForm({ ...form, complaint_category: e.target.value })}
            />
            <Input
              label="Assigned Officer Name"
              value={form.assigned_officer_name}
              onChange={(e) => setForm({ ...form, assigned_officer_name: e.target.value })}
            />
          </div>
          <Textarea
            label="CSR Description *"
            required
            rows={3}
            value={form.description}
            onChange={(e) => setForm({ ...form, description: e.target.value })}
          />
          <div className="flex justify-end gap-2">
            <Button type="button" variant="outline" onClick={() => setModalOpen(false)}>
              Cancel
            </Button>
            <Button type="submit" loading={saving}>
              Register CSR
            </Button>
          </div>
        </form>
      </Modal>
    </div>
  );
}
