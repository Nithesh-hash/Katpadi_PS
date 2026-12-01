import React, { useState } from "react";
import { Link } from "react-router-dom";
import { Search } from "lucide-react";
import { apiFetch } from "../lib/api";
import {
  AlertBanner,
  Badge,
  Button,
  Card,
  Input,
  Select,
  Spinner,
  categoryTone,
} from "../components/ui";

export default function SearchPage() {
  const [q, setQ] = useState("");
  const [searchType, setSearchType] = useState("auto");
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [data, setData] = useState<any>(null);

  async function handleSearch(e: React.FormEvent) {
    e.preventDefault();
    setLoading(true);
    setError(null);
    try {
      const p = new URLSearchParams({
        q: q.trim(),
        search_type: searchType,
      });
      const res = await apiFetch(`/api/records/search?${p.toString()}`);
      setData(res);
    } catch (err: any) {
      setError(err.message);
    } finally {
      setLoading(false);
    }
  }

  return (
    <div className="space-y-4">
      <div>
        <h1 className="text-xl font-bold text-slate-900">Authorized Record Search</h1>
        <p className="text-xs text-slate-500">
          Manual identifier &amp; name lookup within your authorized police station scope.
        </p>
      </div>

      <AlertBanner
        type="warn"
        title="Mandatory Verification Notice"
        message="The officer must verify that any retrieved record belongs to the person concerned before taking action. A CSR entry, FIR, or allegation does not equate to a conviction."
      />

      <Card className="p-4">
        <form onSubmit={handleSearch} className="space-y-3">
          <Input
            label="Search Identifier / Name"
            placeholder="e.g., PRS-DEMO-0001, CSR-DEMO-2025-101, FIR-DEMO-2025-401, Karthik"
            value={q}
            onChange={(e) => setQ(e.target.value)}
          />
          <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
            <Select
              label="Identifier Type"
              value={searchType}
              onChange={(e) => setSearchType(e.target.value)}
            >
              <option value="auto">Auto Detect</option>
              <option value="csr_id">CSR ID</option>
              <option value="fir_number">FIR Number</option>
              <option value="person_id">Authorized Person ID</option>
              <option value="identifier">Approved Identifier</option>
              <option value="name">Full Name</option>
            </Select>
            <Button type="submit" loading={loading} className="self-end w-full">
              <Search className="h-4 w-4" />
              Search Centralized Records
            </Button>
          </div>
        </form>
      </Card>

      {error && <AlertBanner type="error" message={error} />}
      {loading && <Spinner label="Searching authorized station scope..." />}

      {data && !loading && (
        <div className="space-y-3">
          {data.result_state === "no_results" && (
            <AlertBanner
              type="info"
              title="No Existing Record Found"
              message="No authorized record matched your query within your station scope."
            />
          )}

          {data.requires_disambiguation && (
            <AlertBanner
              type="warn"
              title={`Multiple Possible Records Returned (${data.count})`}
              message="Disambiguation required: verify secondary identifiers (DOB, address, station reference) before selecting a record."
            />
          )}

          {data.results.map((r: any) => (
            <Card key={r.id} className="p-4 space-y-2">
              <div className="flex items-start justify-between gap-2">
                <div>
                  <div className="font-bold text-slate-900">{r.full_name}</div>
                  <div className="font-mono text-xs text-navy-800">{r.person_code}</div>
                </div>
                <Badge tone={categoryTone(r.record_category)}>{r.record_category}</Badge>
              </div>
              <div className="text-xs text-slate-600 space-y-1">
                <div>
                  <strong>Stations:</strong>{" "}
                  {(r.associated_stations || []).map((s: any) => s.station_code).join(", ")}
                </div>
                <div>
                  <strong>CSR References:</strong>{" "}
                  {r.csr_references?.length
                    ? r.csr_references.map((c: any) => c.csr_number).join(", ")
                    : "None"}
                </div>
                <div>
                  <strong>FIR References:</strong>{" "}
                  {r.fir_references?.length
                    ? r.fir_references.map((f: any) => f.fir_number).join(", ")
                    : "None"}
                </div>
                <div>
                  <strong>Cases:</strong> {r.case_count} (
                  {r.case_statuses?.length ? r.case_statuses.join(", ") : "No cases"})
                </div>
                <div>
                  <strong>Last Updated:</strong> {new Date(r.updated_at).toLocaleDateString()}
                </div>
              </div>
              <div className="pt-2">
                <Link
                  to={`/records/${r.id}`}
                  className="inline-flex w-full items-center justify-center rounded-xl bg-navy-800 px-4 py-2.5 text-xs font-semibold text-white"
                >
                  Open Full Case History &amp; Generate PDF
                </Link>
              </div>
            </Card>
          ))}
        </div>
      )}
    </div>
  );
}
