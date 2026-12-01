import React, { useEffect, useState } from "react";
import { Building2, Plus } from "lucide-react";
import { apiFetch } from "../lib/api";
import {
  AlertBanner,
  Badge,
  Button,
  Card,
  Input,
  Modal,
  Spinner,
} from "../components/ui";

export default function StationsPage() {
  const [stations, setStations] = useState<any[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [modalOpen, setModalOpen] = useState(false);
  const [saving, setSaving] = useState(false);

  const [form, setForm] = useState({
    station_code: "",
    station_name: "",
    district: "",
    state: "Tamil Nadu",
    address: "",
    contact_phone: "",
    contact_email: "",
  });

  async function load() {
    setLoading(true);
    try {
      const res = await apiFetch<{ stations: any[] }>("/api/admin/stations");
      setStations(res.stations);
    } catch (err: any) {
      setError(err.message);
    } finally {
      setLoading(false);
    }
  }

  useEffect(() => {
    load();
  }, []);

  async function handleCreate(e: React.FormEvent) {
    e.preventDefault();
    setSaving(true);
    setError(null);
    try {
      await apiFetch("/api/admin/stations", {
        method: "POST",
        body: JSON.stringify(form),
      });
      setModalOpen(false);
      setForm({
        station_code: "",
        station_name: "",
        district: "",
        state: "Tamil Nadu",
        address: "",
        contact_phone: "",
        contact_email: "",
      });
      await load();
    } catch (err: any) {
      setError(err.message);
    } finally {
      setSaving(false);
    }
  }

  async function toggleActive(station: any) {
    try {
      await apiFetch(`/api/admin/stations/${station.id}`, {
        method: "PATCH",
        body: JSON.stringify({ is_active: !station.is_active }),
      });
      await load();
    } catch (err: any) {
      setError(err.message);
    }
  }

  return (
    <div className="space-y-6">
      <div className="flex items-center justify-between">
        <div>
          <h1 className="text-2xl font-bold text-slate-900">Police Stations</h1>
          <p className="text-sm text-slate-500">
            Create and manage authorized police stations connected to the central database.
          </p>
        </div>
        <Button onClick={() => setModalOpen(true)}>
          <Plus className="h-4 w-4" />
          Add Police Station
        </Button>
      </div>

      {error && <AlertBanner type="error" message={error} />}

      {loading ? (
        <Spinner />
      ) : (
        <div className="grid grid-cols-1 gap-4 md:grid-cols-2 xl:grid-cols-3">
          {stations.map((s) => (
            <Card key={s.id} className="p-5 space-y-3">
              <div className="flex items-start justify-between">
                <div className="flex items-center gap-2.5">
                  <div className="rounded-lg bg-navy-800/10 p-2 text-navy-800">
                    <Building2 className="h-5 w-5" />
                  </div>
                  <div>
                    <div className="font-bold text-slate-900">{s.station_name}</div>
                    <div className="text-xs font-mono text-slate-500">{s.station_code}</div>
                  </div>
                </div>
                <Badge tone={s.is_active ? "success" : "neutral"}>
                  {s.is_active ? "Active" : "Inactive"}
                </Badge>
              </div>
              <div className="text-xs text-slate-600 space-y-1">
                <div><strong>District:</strong> {s.district}, {s.state}</div>
                <div><strong>Address:</strong> {s.address || "Not specified"}</div>
                <div><strong>Contact:</strong> {s.contact_phone || "-"} • {s.contact_email || "-"}</div>
              </div>
              <div className="pt-2 flex justify-end">
                <Button
                  size="sm"
                  variant="outline"
                  onClick={() => toggleActive(s)}
                >
                  {s.is_active ? "Deactivate" : "Reactivate"}
                </Button>
              </div>
            </Card>
          ))}
        </div>
      )}

      <Modal open={modalOpen} onClose={() => setModalOpen(false)} title="Create Police Station">
        <form onSubmit={handleCreate} className="space-y-4">
          <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
            <Input
              label="Station Code"
              required
              placeholder="STN-DEMO-04"
              value={form.station_code}
              onChange={(e) => setForm({ ...form, station_code: e.target.value })}
            />
            <Input
              label="District"
              required
              placeholder="Vellore"
              value={form.district}
              onChange={(e) => setForm({ ...form, district: e.target.value })}
            />
          </div>
          <Input
            label="Station Name"
            required
            placeholder="Katpadi East Police Station"
            value={form.station_name}
            onChange={(e) => setForm({ ...form, station_name: e.target.value })}
          />
          <Input
            label="Address"
            value={form.address}
            onChange={(e) => setForm({ ...form, address: e.target.value })}
          />
          <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
            <Input
              label="Contact Phone"
              value={form.contact_phone}
              onChange={(e) => setForm({ ...form, contact_phone: e.target.value })}
            />
            <Input
              label="Contact Email"
              type="email"
              value={form.contact_email}
              onChange={(e) => setForm({ ...form, contact_email: e.target.value })}
            />
          </div>
          <div className="flex justify-end gap-2 pt-2">
            <Button type="button" variant="outline" onClick={() => setModalOpen(false)}>
              Cancel
            </Button>
            <Button type="submit" loading={saving}>
              Create Station
            </Button>
          </div>
        </form>
      </Modal>
    </div>
  );
}
