import React, { useEffect, useState } from "react";
import { apiFetch } from "../lib/api";
import { AlertBanner, Badge, Button, Card, Input, Spinner } from "../components/ui";

export default function AuditLogsPage() {
  const [logs, setLogs] = useState<any[]>([]);
  const [actionFilter, setActionFilter] = useState("");
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

  async function loadLogs() {
    setLoading(true);
    try {
      const p = new URLSearchParams();
      if (actionFilter.trim()) p.set("action", actionFilter.trim());
      const res = await apiFetch<{ audit_logs: any[] }>(
        `/api/admin/audit-logs?${p.toString()}`
      );
      setLogs(res.audit_logs);
    } catch (err: any) {
      setError(err.message);
    } finally {
      setLoading(false);
    }
  }

  useEffect(() => {
    loadLogs();
  }, []);

  return (
    <div className="space-y-6">
      <div className="flex flex-col gap-3 sm:flex-row sm:items-end sm:justify-between">
        <div>
          <h1 className="text-2xl font-bold text-slate-900">Immutable Audit Logs</h1>
          <p className="text-sm text-slate-500">
            Protected system-wide activity trail. Updates and deletions are blocked at database level.
          </p>
        </div>
        <div className="flex gap-2 items-end">
          <Input
            label="Filter Action"
            placeholder="e.g. PDF_GENERATED"
            value={actionFilter}
            onChange={(e) => setActionFilter(e.target.value)}
          />
          <Button onClick={loadLogs}>Filter</Button>
        </div>
      </div>

      {error && <AlertBanner type="error" message={error} />}

      {loading ? (
        <Spinner />
      ) : (
        <Card className="overflow-x-auto">
          <table className="w-full text-left text-xs">
            <thead className="border-b border-slate-200 bg-slate-50 uppercase text-slate-600">
              <tr>
                <th className="px-4 py-3">Timestamp</th>
                <th className="px-4 py-3">Action</th>
                <th className="px-4 py-3">Actor</th>
                <th className="px-4 py-3">Entity / Record</th>
                <th className="px-4 py-3">Reason</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100">
              {logs.map((l) => (
                <tr key={l.id}>
                  <td className="px-4 py-2.5 whitespace-nowrap text-slate-500">
                    {new Date(l.created_at).toLocaleString()}
                  </td>
                  <td className="px-4 py-2.5">
                    <Badge tone="info">{l.action}</Badge>
                  </td>
                  <td className="px-4 py-2.5">
                    <div className="font-semibold text-slate-800">{l.user_email}</div>
                    <div className="text-slate-400">{l.user_role}</div>
                  </td>
                  <td className="px-4 py-2.5 font-mono text-slate-600">
                    {l.entity_type} {l.record_id ? `(${l.record_id.slice(0, 14)})` : ""}
                  </td>
                  <td className="px-4 py-2.5 text-slate-600">{l.reason || "-"}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </Card>
      )}
    </div>
  );
}
