import React, { useEffect, useState } from "react";
import { Link } from "react-router-dom";
import {
  Bar,
  BarChart,
  CartesianGrid,
  Cell,
  Pie,
  PieChart,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from "recharts";
import {
  Activity,
  Bell,
  Building2,
  ClipboardList,
  FileCheck2,
  FileText,
  FolderKanban,
  RefreshCw,
  ShieldAlert,
  UserCheck,
  Users,
} from "lucide-react";
import { apiFetch } from "../lib/api";
import {
  AlertBanner,
  Badge,
  Button,
  Card,
  Input,
  Spinner,
  categoryTone,
} from "../components/ui";

const COLORS = ["#0F2744", "#2563EB", "#D97706", "#059669", "#7C3AED", "#DC2626"];

export default function DashboardPage() {
  const [data, setData] = useState<any>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [startDate, setStartDate] = useState("");
  const [endDate, setEndDate] = useState("");

  async function loadDashboard() {
    setLoading(true);
    setError(null);
    try {
      const params = new URLSearchParams();
      if (startDate) params.set("start_date", startDate);
      if (endDate) params.set("end_date", endDate);
      const q = params.toString() ? `?${params.toString()}` : "";
      const res = await apiFetch(`/api/admin/dashboard${q}`);
      setData(res);
    } catch (err: any) {
      setError(err.message || "Failed to load dashboard statistics.");
    } finally {
      setLoading(false);
    }
  }

  useEffect(() => {
    loadDashboard();
  }, []);

  if (loading) return <Spinner label="Loading central administration telemetry..." />;
  if (error) {
    return (
      <div className="space-y-4">
        <AlertBanner type="error" title="Dashboard Unavailable" message={error} />
        <Button onClick={loadDashboard}>Retry</Button>
      </div>
    );
  }

  const stats = data.statistics;
  const kpis = [
    { label: "Police Stations", value: stats.total_police_stations, icon: Building2 },
    { label: "Person Records", value: stats.total_person_records, icon: Users },
    { label: "CSR Records", value: stats.total_csr_records, icon: ClipboardList },
    { label: "FIR Records", value: stats.total_fir_records, icon: FileCheck2 },
    { label: "Associated Cases", value: stats.total_case_records, icon: FolderKanban },
    { label: "Registered Officials", value: stats.total_officials, icon: UserCheck },
    { label: "Pending Verifications", value: stats.total_pending_verifications, icon: ShieldAlert },
    { label: "Notifications / Alerts", value: stats.total_notifications, icon: Bell },
    { label: "Recently Updated Records", value: stats.recently_updated_records, icon: Activity },
  ];

  return (
    <div className="space-y-6">
      <div className="flex flex-col gap-4 sm:flex-row sm:items-end sm:justify-between">
        <div>
          <h1 className="text-2xl font-bold text-slate-900">
            Central Administration Dashboard
          </h1>
          <p className="text-sm text-slate-500">
            Live database-driven overview across all stations and centralized records.
          </p>
        </div>

        <div className="flex flex-wrap items-end gap-2">
          <Input
            label="From"
            type="date"
            value={startDate}
            onChange={(e) => setStartDate(e.target.value)}
          />
          <Input
            label="To"
            type="date"
            value={endDate}
            onChange={(e) => setEndDate(e.target.value)}
          />
          <Button onClick={loadDashboard}>
            <RefreshCw className="h-4 w-4" />
            Apply Filter
          </Button>
        </div>
      </div>

      {/* 9 KPI Cards */}
      <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 lg:grid-cols-3 xl:grid-cols-5">
        {kpis.map((k) => (
          <Card key={k.label} className="p-4">
            <div className="flex items-center justify-between">
              <span className="text-xs font-semibold uppercase tracking-wide text-slate-500">
                {k.label}
              </span>
              <k.icon className="h-4 w-4 text-navy-700" />
            </div>
            <div className="mt-2 text-2xl font-bold text-slate-900">{k.value}</div>
          </Card>
        ))}
      </div>

      {/* Charts */}
      <div className="grid grid-cols-1 gap-6 lg:grid-cols-3">
        <Card className="p-5 lg:col-span-2">
          <h2 className="mb-4 text-sm font-bold text-slate-800">
            Station-Wise Record Distribution
          </h2>
          <div className="h-72 w-full">
            <ResponsiveContainer width="100%" height="100%">
              <BarChart data={data.charts.station_distribution}>
                <CartesianGrid strokeDasharray="3 3" stroke="#E2E8F0" />
                <XAxis dataKey="station_code" tick={{ fontSize: 12 }} />
                <YAxis allowDecimals={false} tick={{ fontSize: 12 }} />
                <Tooltip />
                <Bar dataKey="persons" name="Persons" fill="#0F2744" radius={[4, 4, 0, 0]} />
                <Bar dataKey="csrs" name="CSRs" fill="#2563EB" radius={[4, 4, 0, 0]} />
                <Bar dataKey="firs" name="FIRs" fill="#D97706" radius={[4, 4, 0, 0]} />
                <Bar dataKey="cases" name="Cases" fill="#059669" radius={[4, 4, 0, 0]} />
              </BarChart>
            </ResponsiveContainer>
          </div>
        </Card>

        <Card className="p-5">
          <h2 className="mb-4 text-sm font-bold text-slate-800">
            Person Categories (Distinguished)
          </h2>
          <div className="h-72 w-full">
            <ResponsiveContainer width="100%" height="100%">
              <PieChart>
                <Pie
                  data={data.charts.category_distribution}
                  dataKey="count"
                  nameKey="category"
                  cx="50%"
                  cy="50%"
                  outerRadius={85}
                  label={({ category, count }) => `${category}: ${count}`}
                >
                  {data.charts.category_distribution.map((_: any, idx: number) => (
                    <Cell key={idx} fill={COLORS[idx % COLORS.length]} />
                  ))}
                </Pie>
                <Tooltip />
              </PieChart>
            </ResponsiveContainer>
          </div>
        </Card>
      </div>

      {/* System Status + Pending Verifications */}
      <div className="grid grid-cols-1 gap-6 lg:grid-cols-3">
        <Card className="p-5">
          <h2 className="mb-3 text-sm font-bold text-slate-800">System Status</h2>
          <div className="space-y-2.5 text-sm">
            {Object.entries(data.system_status).map(([k, v]) => (
              <div key={k} className="flex items-center justify-between border-b border-slate-100 pb-2 last:border-0">
                <span className="capitalize text-slate-600">{k.replace(/_/g, " ")}</span>
                <Badge tone="success">{String(v)}</Badge>
              </div>
            ))}
          </div>
        </Card>

        <Card className="p-5 lg:col-span-2">
          <div className="mb-3 flex items-center justify-between">
            <h2 className="text-sm font-bold text-slate-800">
              Pending Verification Requests
            </h2>
            <Link to="/verifications" className="text-xs font-semibold text-navy-700 hover:underline">
              View All
            </Link>
          </div>
          {data.pending_verification_requests.length === 0 ? (
            <p className="text-sm text-slate-500 py-4">No pending verification requests.</p>
          ) : (
            <div className="divide-y divide-slate-100">
              {data.pending_verification_requests.map((vr: any) => (
                <div key={vr.id} className="flex items-center justify-between py-2.5 text-sm">
                  <div>
                    <div className="font-semibold text-slate-900">
                      {vr.request_code} — {vr.person_records?.full_name || "Person"}
                    </div>
                    <div className="text-xs text-slate-500">
                      {vr.police_stations?.station_name} • {vr.person_records?.person_code}
                    </div>
                  </div>
                  <Badge tone="warn">{vr.verification_status}</Badge>
                </div>
              ))}
            </div>
          )}
        </Card>
      </div>

      {/* Recently Registered Records & Recently Updated Cases */}
      <div className="grid grid-cols-1 gap-6 lg:grid-cols-2">
        <Card className="p-5">
          <div className="mb-3 flex items-center justify-between">
            <h2 className="text-sm font-bold text-slate-800">Recently Registered Records</h2>
            <Link to="/records" className="text-xs font-semibold text-navy-700 hover:underline">
              Manage Records
            </Link>
          </div>
          <div className="divide-y divide-slate-100">
            {data.recently_registered_records.map((p: any) => (
              <Link
                key={p.id}
                to={`/records/${p.id}`}
                className="flex items-center justify-between py-2.5 text-sm hover:bg-slate-50 rounded px-1"
              >
                <div>
                  <div className="font-semibold text-slate-900">{p.full_name}</div>
                  <div className="text-xs text-slate-500">
                    {p.person_code} • {p.station_name}
                  </div>
                </div>
                <Badge tone={categoryTone(p.record_category)}>{p.record_category}</Badge>
              </Link>
            ))}
          </div>
        </Card>

        <Card className="p-5">
          <div className="mb-3 flex items-center justify-between">
            <h2 className="text-sm font-bold text-slate-800">Recently Updated Case Files</h2>
            <Link to="/cases" className="text-xs font-semibold text-navy-700 hover:underline">
              All Cases
            </Link>
          </div>
          <div className="divide-y divide-slate-100">
            {data.recently_updated_cases.map((c: any) => (
              <div key={c.id} className="flex items-center justify-between py-2.5 text-sm">
                <div>
                  <div className="font-semibold text-slate-900">{c.case_number}</div>
                  <div className="text-xs text-slate-500">
                    {c.legal_sections} • {c.station_name}
                  </div>
                </div>
                <Badge tone={c.case_status === "Disposed" || c.case_status === "Closed" ? "neutral" : "info"}>
                  {c.case_status}
                </Badge>
              </div>
            ))}
          </div>
        </Card>
      </div>

      {/* Recent Official Activity & Recent PDF Reports */}
      <div className="grid grid-cols-1 gap-6 lg:grid-cols-2">
        <Card className="p-5">
          <div className="mb-3 flex items-center justify-between">
            <h2 className="text-sm font-bold text-slate-800">Recent Official Activity</h2>
            <Link to="/audit-logs" className="text-xs font-semibold text-navy-700 hover:underline">
              Full Audit Trail
            </Link>
          </div>
          <div className="divide-y divide-slate-100 max-h-64 overflow-y-auto">
            {data.recent_official_activity.map((a: any) => (
              <div key={a.id} className="py-2 text-xs">
                <div className="flex justify-between font-semibold text-slate-800">
                  <span>{a.action}</span>
                  <span className="text-slate-400">
                    {new Date(a.created_at).toLocaleString()}
                  </span>
                </div>
                <div className="text-slate-500">
                  {a.user_email} • {a.reason || a.entity_type}
                </div>
              </div>
            ))}
          </div>
        </Card>

        <Card className="p-5">
          <div className="mb-3 flex items-center justify-between">
            <h2 className="text-sm font-bold text-slate-800">Recent PDF Reports</h2>
            <Link to="/reports" className="text-xs font-semibold text-navy-700 hover:underline">
              All Reports
            </Link>
          </div>
          {data.recent_pdf_reports.length === 0 ? (
            <p className="text-sm text-slate-500 py-4">No reports generated yet.</p>
          ) : (
            <div className="divide-y divide-slate-100">
              {data.recent_pdf_reports.map((r: any) => (
                <div key={r.id} className="flex items-center justify-between py-2.5 text-sm">
                  <div className="flex items-center gap-2">
                    <FileText className="h-4 w-4 text-navy-700" />
                    <div>
                      <div className="font-semibold text-slate-900">{r.report_reference_id}</div>
                      <div className="text-xs text-slate-500">
                        {r.person_records?.full_name || "Record"} • {r.police_stations?.station_code}
                      </div>
                    </div>
                  </div>
                  <Badge tone="info">{r.report_type}</Badge>
                </div>
              ))}
            </div>
          )}
        </Card>
      </div>
    </div>
  );
}
