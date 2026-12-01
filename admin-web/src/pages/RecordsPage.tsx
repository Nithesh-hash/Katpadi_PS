import React, { useEffect, useState } from "react";
import { Link } from "react-router-dom";
import { Plus, Search } from "lucide-react";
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
  categoryTone,
} from "../components/ui";

const CATEGORIES = ["Convicted", "Accused", "Suspect", "Complainant", "Witness", "Other"];

export default function RecordsPage() {
  const [records, setRecords] = useState<any[]>([]);
  const [stations, setStations] = useState<any[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

  const [q, setQ] = useState("");
  const [searchType, setSearchType] = useState("auto");
  const [categoryFilter, setCategoryFilter] = useState("");
  const [stationFilter, setStationFilter] = useState("");

  const [modalOpen, setModalOpen] = useState(false);
  const [saving, setSaving] = useState(false);
  const [form, setForm] = useState({
    full_name: "",
    person_code: "",
    date_of_birth: "",
    gender: "Not Disclosed",
    address: "",
    identifier_type: "DEMO_GOV_ID",
    identifier_value: "",
    contact_phone: "",
    record_category: "Suspect",
    source_of_information: "",
    legal_basis: "",
    original_station_id: "",
    reviewing_officer_name: "",
    authorized_remarks: "",
  });

  async function searchRecords() {
    setLoading(true);
    setError(null);
    try {
      const params = new URLSearchParams();
      if (q.trim()) params.set("q", q.trim());
      params.set("search_type", searchType);
      if (categoryFilter) params.set("category", categoryFilter);
      if (stationFilter) params.set("station_id", stationFilter);
      const res = await apiFetch<{ results: any[] }>(
        `/api/records/search?${params.toString()}`
      );
      setRecords(res.results);
    } catch (err: any) {
      setError(err.message);
    } finally {
      setLoading(false);
    }
  }

  useEffect(() => {
    apiFetch<{ stations: any[] }>("/api/admin/stations")
      .then((r) => {
        setStations(r.stations);
        if (r.stations[0]) {
          setForm((prev) => ({ ...prev, original_station_id: r.stations[0].id }));
        }
      })
      .catch(() => {});
    searchRecords();
  }, []);

  async function handleCreate(e: React.FormEvent) {
    e.preventDefault();
    setSaving(true);
    setError(null);
    try {
      const known_identifiers = form.identifier_value.trim()
        ? [{ type: form.identifier_type, value: form.identifier_value.trim() }]
        : [];
      await apiFetch("/api/records", {
        method: "POST",
        body: JSON.stringify({
          person_code: form.person_code.trim() || null,
          full_name: form.full_name.trim(),
          date_of_birth: form.date_of_birth || null,
          gender: form.gender,
          address: form.address || null,
          known_identifiers,
          contact_phone: form.contact_phone || null,
          record_category: form.record_category,
          source_of_information: form.source_of_information,
          legal_basis: form.legal_basis,
          original_station_id: form.original_station_id,
          reviewing_officer_name: form.reviewing_officer_name || null,
          authorized_remarks: form.authorized_remarks || null,
        }),
      });
      setModalOpen(false);
      await searchRecords();
    } catch (err: any) {
      setError(err.message);
    } finally {
      setSaving(false);
    }
  }

  return (
    <div className="space-y-6">
      <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
        <div>
          <h1 className="text-2xl font-bold text-slate-900">
            Authorized Person Records
          </h1>
          <p className="text-sm text-slate-500">
            Centralized person registry distinguishing Convicted, Accused, Suspect, Complainant, Witness, and Other categories.
          </p>
        </div>
        <Button onClick={() => setModalOpen(true)}>
          <Plus className="h-4 w-4" />
          Register Person Record
        </Button>
      </div>

      <AlertBanner
        type="warn"
        message="Legal Safeguard: Never classify all registered individuals as criminals. CSR entries, FIRs, and allegations do not equate to convictions."
      />

      <Card className="p-4">
        <form
          onSubmit={(e) => {
            e.preventDefault();
            searchRecords();
          }}
          className="grid grid-cols-1 gap-3 md:grid-cols-5 items-end"
        >
          <div className="md:col-span-2">
            <Input
              label="Search Query"
              placeholder="Name, Person ID, CSR ID, FIR, or Identifier..."
              value={q}
              onChange={(e) => setQ(e.target.value)}
            />
          </div>
          <Select
            label="Search By"
            value={searchType}
            onChange={(e) => setSearchType(e.target.value)}
          >
            <option value="auto">Auto Detect</option>
            <option value="name">Full Name</option>
            <option value="person_id">Person ID</option>
            <option value="identifier">Authorized Identifier</option>
            <option value="csr_id">CSR ID</option>
            <option value="fir_number">FIR Number</option>
          </Select>
          <Select
            label="Category"
            value={categoryFilter}
            onChange={(e) => setCategoryFilter(e.target.value)}
          >
            <option value="">All Categories</option>
            {CATEGORIES.map((c) => (
              <option key={c} value={c}>{c}</option>
            ))}
          </Select>
          <div className="flex gap-2">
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
            <Button type="submit" className="self-end">
              <Search className="h-4 w-4" />
            </Button>
          </div>
        </form>
      </Card>

      {error && <AlertBanner type="error" message={error} />}

      {loading ? (
        <Spinner />
      ) : records.length === 0 ? (
        <Card className="p-10 text-center text-sm text-slate-500">
          No matching person records found for your search criteria.
        </Card>
      ) : (
        <Card className="overflow-x-auto">
          <table className="w-full text-left text-sm">
            <thead className="border-b border-slate-200 bg-slate-50 text-xs uppercase text-slate-600">
              <tr>
                <th className="px-4 py-3">Person ID</th>
                <th className="px-4 py-3">Full Name</th>
                <th className="px-4 py-3">Category</th>
                <th className="px-4 py-3">Stations</th>
                <th className="px-4 py-3">CSRs / FIRs / Cases</th>
                <th className="px-4 py-3">Status</th>
                <th className="px-4 py-3 text-right">Action</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100">
              {records.map((r) => (
                <tr key={r.id} className="hover:bg-slate-50">
                  <td className="px-4 py-3 font-mono text-xs font-semibold text-navy-800">
                    {r.person_code}
                  </td>
                  <td className="px-4 py-3 font-medium text-slate-900">{r.full_name}</td>
                  <td className="px-4 py-3">
                    <Badge tone={categoryTone(r.record_category)}>{r.record_category}</Badge>
                  </td>
                  <td className="px-4 py-3 text-xs text-slate-600">
                    {(r.associated_stations || []).map((s: any) => s.station_code).join(", ")}
                  </td>
                  <td className="px-4 py-3 text-xs text-slate-600">
                    CSR: {r.csr_references?.length || 0} • FIR: {r.fir_references?.length || 0} • Cases: {r.case_count || 0}
                  </td>
                  <td className="px-4 py-3">
                    <Badge tone={r.current_status === "Archived" ? "neutral" : "info"}>
                      {r.current_status}
                    </Badge>
                  </td>
                  <td className="px-4 py-3 text-right">
                    <Link
                      to={`/records/${r.id}`}
                      className="rounded-lg bg-navy-800 px-3 py-1.5 text-xs font-medium text-white hover:bg-navy-700"
                    >
                      Open Record
                    </Link>
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </Card>
      )}

      <Modal open={modalOpen} onClose={() => setModalOpen(false)} title="Register Authorized Person Record">
        <form onSubmit={handleCreate} className="space-y-4">
          <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
            <Input
              label="Full Name *"
              required
              value={form.full_name}
              onChange={(e) => setForm({ ...form, full_name: e.target.value })}
            />
            <Input
              label="Custom Person ID (optional)"
              placeholder="Auto-generated if blank"
              value={form.person_code}
              onChange={(e) => setForm({ ...form, person_code: e.target.value })}
            />
            <Select
              label="Record Category *"
              value={form.record_category}
              onChange={(e) => setForm({ ...form, record_category: e.target.value })}
            >
              {CATEGORIES.map((c) => (
                <option key={c} value={c}>{c}</option>
              ))}
            </Select>
            <Select
              label="Original Police Station *"
              required
              value={form.original_station_id}
              onChange={(e) => setForm({ ...form, original_station_id: e.target.value })}
            >
              {stations.map((s) => (
                <option key={s.id} value={s.id}>
                  {s.station_code} - {s.station_name}
                </option>
              ))}
            </Select>
            <Input
              label="Date of Birth"
              type="date"
              value={form.date_of_birth}
              onChange={(e) => setForm({ ...form, date_of_birth: e.target.value })}
            />
            <Select
              label="Gender"
              value={form.gender}
              onChange={(e) => setForm({ ...form, gender: e.target.value })}
            >
              <option value="Not Disclosed">Not Disclosed</option>
              <option value="Male">Male</option>
              <option value="Female">Female</option>
              <option value="Other">Other</option>
            </Select>
            <Input
              label="Identifier Type"
              value={form.identifier_type}
              onChange={(e) => setForm({ ...form, identifier_type: e.target.value })}
            />
            <Input
              label="Identifier Value"
              placeholder="e.g., ID-DEMO-9001"
              value={form.identifier_value}
              onChange={(e) => setForm({ ...form, identifier_value: e.target.value })}
            />
          </div>
          <Input
            label="Address (if legally appropriate)"
            value={form.address}
            onChange={(e) => setForm({ ...form, address: e.target.value })}
          />
          <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
            <Input
              label="Source of Information *"
              required
              value={form.source_of_information}
              onChange={(e) => setForm({ ...form, source_of_information: e.target.value })}
            />
            <Input
              label="Legal Basis for Inclusion *"
              required
              value={form.legal_basis}
              onChange={(e) => setForm({ ...form, legal_basis: e.target.value })}
            />
          </div>
          <Textarea
            label="Authorized Remarks"
            rows={2}
            value={form.authorized_remarks}
            onChange={(e) => setForm({ ...form, authorized_remarks: e.target.value })}
          />
          <div className="flex justify-end gap-2">
            <Button type="button" variant="outline" onClick={() => setModalOpen(false)}>
              Cancel
            </Button>
            <Button type="submit" loading={saving}>
              Save Person Record
            </Button>
          </div>
        </form>
      </Modal>
    </div>
  );
}
