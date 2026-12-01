import React, { useEffect, useState } from "react";
import { Plus, UserCheck } from "lucide-react";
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
} from "../components/ui";

export default function OfficialsPage() {
  const [officials, setOfficials] = useState<any[]>([]);
  const [stations, setStations] = useState<any[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [modalOpen, setModalOpen] = useState(false);
  const [saving, setSaving] = useState(false);

  const [form, setForm] = useState({
    email: "",
    password: "",
    full_name: "",
    role: "officer",
    badge_number: "",
    rank: "Sub-Inspector",
    phone: "",
    station_id: "",
    role_at_station: "Verification Officer",
    can_view_all_records: true,
    can_acknowledge_alerts: true,
    can_submit_verifications: true,
    can_generate_reports: true,
  });

  async function loadAll() {
    setLoading(true);
    try {
      const [oRes, sRes] = await Promise.all([
        apiFetch<{ officials: any[] }>("/api/admin/officials"),
        apiFetch<{ stations: any[] }>("/api/admin/stations"),
      ]);
      setOfficials(oRes.officials);
      setStations(sRes.stations);
      if (sRes.stations[0]) {
        setForm((p) => ({ ...p, station_id: p.station_id || sRes.stations[0].id }));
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

  async function handleCreate(e: React.FormEvent) {
    e.preventDefault();
    setSaving(true);
    setError(null);
    try {
      await apiFetch("/api/admin/officials", {
        method: "POST",
        body: JSON.stringify(form),
      });
      setModalOpen(false);
      await loadAll();
    } catch (err: any) {
      setError(err.message);
    } finally {
      setSaving(false);
    }
  }

  async function toggleOfficialActive(off: any) {
    try {
      await apiFetch(`/api/admin/officials/${off.id}`, {
        method: "PATCH",
        body: JSON.stringify({ is_active: !off.is_active }),
      });
      await loadAll();
    } catch (err: any) {
      setError(err.message);
    }
  }

  async function togglePermission(off: any, assign: any, key: string) {
    try {
      await apiFetch(`/api/admin/officials/${off.id}/assignments`, {
        method: "POST",
        body: JSON.stringify({
          station_id: assign.station_id,
          role_at_station: assign.role_at_station,
          can_view_all_records: assign.can_view_all_records,
          can_acknowledge_alerts: assign.can_acknowledge_alerts,
          can_submit_verifications: assign.can_submit_verifications,
          can_generate_reports: assign.can_generate_reports,
          is_primary: assign.is_primary,
          is_active: assign.is_active,
          [key]: !assign[key],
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
            Police Officials &amp; Station Permissions
          </h1>
          <p className="text-sm text-slate-500">
            Provision authorized Police Officials PWA accounts, assign stations, and control permissions.
          </p>
        </div>
        <Button onClick={() => setModalOpen(true)}>
          <Plus className="h-4 w-4" />
          Provision Official Account
        </Button>
      </div>

      {error && <AlertBanner type="error" message={error} />}

      {loading ? (
        <Spinner />
      ) : (
        <div className="space-y-4">
          {officials.map((o) => (
            <Card key={o.id} className="p-5">
              <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
                <div className="flex items-center gap-3">
                  <div className="rounded-xl bg-navy-800/10 p-2.5 text-navy-800">
                    <UserCheck className="h-5 w-5" />
                  </div>
                  <div>
                    <div className="flex items-center gap-2">
                      <span className="font-bold text-slate-900">{o.full_name}</span>
                      <Badge tone={o.role === "super_admin" ? "warn" : "info"}>
                        {o.role}
                      </Badge>
                      <Badge tone={o.is_active ? "success" : "danger"}>
                        {o.is_active ? "Active" : "Deactivated"}
                      </Badge>
                    </div>
                    <div className="text-xs text-slate-500">
                      {o.email} • Badge: {o.badge_number || "-"} • {o.rank || "-"}
                    </div>
                  </div>
                </div>
                {o.role !== "super_admin" && (
                  <Button
                    size="sm"
                    variant={o.is_active ? "danger" : "outline"}
                    onClick={() => toggleOfficialActive(o)}
                  >
                    {o.is_active ? "Deactivate User" : "Reactivate User"}
                  </Button>
                )}
              </div>

              {o.assignments?.length > 0 && (
                <div className="mt-4 space-y-2 border-t border-slate-100 pt-3">
                  {o.assignments.map((a: any) => (
                    <div
                      key={a.id}
                      className="flex flex-wrap items-center justify-between gap-2 rounded-lg bg-slate-50 px-3 py-2 text-xs"
                    >
                      <div>
                        <strong>{a.police_stations?.station_name}</strong> ({a.police_stations?.station_code}) — {a.role_at_station}
                      </div>
                      <div className="flex flex-wrap gap-2">
                        {[
                          ["can_acknowledge_alerts", "Ack Alerts"],
                          ["can_submit_verifications", "Submit Verifications"],
                          ["can_generate_reports", "Generate PDFs"],
                        ].map(([k, label]) => (
                          <button
                            key={k}
                            onClick={() => togglePermission(o, a, k)}
                            className={`rounded-full px-2.5 py-0.5 font-semibold border ${
                              a[k]
                                ? "bg-emerald-50 text-emerald-800 border-emerald-200"
                                : "bg-slate-100 text-slate-500 border-slate-200"
                            }`}
                          >
                            {label}: {a[k] ? "ON" : "OFF"}
                          </button>
                        ))}
                      </div>
                    </div>
                  ))}
                </div>
              )}
            </Card>
          ))}
        </div>
      )}

      <Modal open={modalOpen} onClose={() => setModalOpen(false)} title="Provision Police Official Account">
        <form onSubmit={handleCreate} className="space-y-4">
          <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
            <Input
              label="Full Name *"
              required
              value={form.full_name}
              onChange={(e) => setForm({ ...form, full_name: e.target.value })}
            />
            <Input
              label="Official Email *"
              type="email"
              required
              value={form.email}
              onChange={(e) => setForm({ ...form, email: e.target.value })}
            />
            <Input
              label="Temporary Password (min 8 chars) *"
              type="password"
              required
              minLength={8}
              value={form.password}
              onChange={(e) => setForm({ ...form, password: e.target.value })}
            />
            <Input
              label="Badge Number *"
              required
              value={form.badge_number}
              onChange={(e) => setForm({ ...form, badge_number: e.target.value })}
            />
            <Input
              label="Rank *"
              required
              value={form.rank}
              onChange={(e) => setForm({ ...form, rank: e.target.value })}
            />
            <Select
              label="System Role"
              value={form.role}
              onChange={(e) => setForm({ ...form, role: e.target.value })}
            >
              <option value="officer">Assigned Officer</option>
              <option value="station_commander">Station Commander</option>
            </Select>
            <Select
              label="Assigned Police Station *"
              value={form.station_id}
              onChange={(e) => setForm({ ...form, station_id: e.target.value })}
            >
              {stations.map((s) => (
                <option key={s.id} value={s.id}>{s.station_code} - {s.station_name}</option>
              ))}
            </Select>
            <Select
              label="Station Role"
              value={form.role_at_station}
              onChange={(e) => setForm({ ...form, role_at_station: e.target.value })}
            >
              <option value="Station Commander">Station Commander</option>
              <option value="Investigating Officer">Investigating Officer</option>
              <option value="Verification Officer">Verification Officer</option>
              <option value="Duty Officer">Duty Officer</option>
            </Select>
          </div>
          <div className="flex justify-end gap-2">
            <Button type="button" variant="outline" onClick={() => setModalOpen(false)}>Cancel</Button>
            <Button type="submit" loading={saving}>Create Official Account</Button>
          </div>
        </form>
      </Modal>
    </div>
  );
}
