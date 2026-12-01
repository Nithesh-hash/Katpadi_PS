import React, { useEffect, useState } from "react";
import { useParams } from "react-router-dom";
import {
  Archive,
  Download,
  Edit3,
  FileDown,
  FilePlus2,
  Upload,
} from "lucide-react";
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

export default function PersonDetailPage() {
  const { personId } = useParams<{ personId: string }>();
  const [record, setRecord] = useState<any>(null);
  const [csrs, setCsrs] = useState<any[]>([]);
  const [firs, setFirs] = useState<any[]>([]);
  const [cases, setCases] = useState<any[]>([]);
  const [documents, setDocuments] = useState<any[]>([]);
  const [stations, setStations] = useState<any[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [successMsg, setSuccessMsg] = useState<string | null>(null);

  const [generatingPdf, setGeneratingPdf] = useState(false);
  const [editOpen, setEditOpen] = useState(false);
  const [uploadOpen, setUploadOpen] = useState(false);
  const [saving, setSaving] = useState(false);

  const [editForm, setEditForm] = useState({
    full_name: "",
    record_category: "Suspect",
    current_status: "Active",
    address: "",
    contact_phone: "",
    authorized_remarks: "",
    correction_reason: "",
  });

  const [uploadForm, setUploadForm] = useState({
    document_type: "CASE_DOCUMENT",
    title: "",
    station_id: "",
  });
  const [selectedFile, setSelectedFile] = useState<File | null>(null);

  async function loadAll() {
    if (!personId) return;
    setLoading(true);
    setError(null);
    try {
      const [recRes, csrRes, firRes, caseRes, docRes, stRes] = await Promise.all([
        apiFetch(`/api/records/${personId}`),
        apiFetch(`/api/records/${personId}/csr`),
        apiFetch(`/api/records/${personId}/fir`),
        apiFetch(`/api/records/${personId}/cases`),
        apiFetch(`/api/records/${personId}/documents`),
        apiFetch(`/api/admin/stations`),
      ]);
      setRecord(recRes.record);
      setCsrs(csrRes.csrs);
      setFirs(firRes.firs);
      setCases(caseRes.cases);
      setDocuments(docRes.documents);
      setStations(stRes.stations);

      setEditForm({
        full_name: recRes.record.full_name || "",
        record_category: recRes.record.record_category || "Suspect",
        current_status: recRes.record.current_status || "Active",
        address: recRes.record.address || "",
        contact_phone: recRes.record.contact_phone || "",
        authorized_remarks: recRes.record.authorized_remarks || "",
        correction_reason: "",
      });
      setUploadForm((prev) => ({
        ...prev,
        station_id: recRes.record.original_station_id || stRes.stations[0]?.id || "",
      }));
    } catch (err: any) {
      setError(err.message);
    } finally {
      setLoading(false);
    }
  }

  useEffect(() => {
    loadAll();
  }, [personId]);

  async function handleGeneratePdf() {
    if (!personId) return;
    setGeneratingPdf(true);
    setError(null);
    setSuccessMsg(null);
    try {
      const res = await apiFetch(`/api/reports/person/${personId}/pdf`, {
        method: "POST",
      });
      setSuccessMsg(
        `5-Page Official PDF Generated (${res.report_reference_id}). Missing fields noted: ${
          res.missing_fields_noted?.length ? res.missing_fields_noted.join(", ") : "None"
        }`
      );
      if (res.download_url) {
        window.open(res.download_url, "_blank", "noopener,noreferrer");
      }
    } catch (err: any) {
      setError(err.message);
    } finally {
      setGeneratingPdf(false);
    }
  }

  async function handleEditSave(e: React.FormEvent) {
    e.preventDefault();
    if (!personId) return;
    setSaving(true);
    setError(null);
    try {
      await apiFetch(`/api/records/${personId}`, {
        method: "PATCH",
        body: JSON.stringify(editForm),
      });
      setEditOpen(false);
      setSuccessMsg("Record updated and correction logged in audit history.");
      await loadAll();
    } catch (err: any) {
      setError(err.message);
    } finally {
      setSaving(false);
    }
  }

  async function handleArchive() {
    if (!personId) return;
    const reason = window.prompt("Enter mandatory archival reason:");
    if (!reason || reason.trim().length < 5) return;
    try {
      await apiFetch(`/api/records/${personId}`, {
        method: "PATCH",
        body: JSON.stringify({
          current_status: record.current_status === "Archived" ? "Active" : "Archived",
          correction_reason: reason.trim(),
        }),
      });
      await loadAll();
    } catch (err: any) {
      setError(err.message);
    }
  }

  async function handleUpload(e: React.FormEvent) {
    e.preventDefault();
    if (!personId || !selectedFile) return;
    setSaving(true);
    setError(null);
    try {
      const fd = new FormData();
      fd.append("document_type", uploadForm.document_type);
      fd.append("title", uploadForm.title);
      fd.append("station_id", uploadForm.station_id);
      fd.append("file", selectedFile);
      await apiFetch(`/api/records/${personId}/documents`, {
        method: "POST",
        body: fd,
        isMultipart: true,
      });
      setUploadOpen(false);
      setSelectedFile(null);
      setSuccessMsg("Document securely uploaded to private Supabase Storage.");
      await loadAll();
    } catch (err: any) {
      setError(err.message);
    } finally {
      setSaving(false);
    }
  }

  async function downloadDocument(docId: string) {
    try {
      const res = await apiFetch(`/api/documents/${docId}/download`);
      window.open(res.download_url, "_blank", "noopener,noreferrer");
    } catch (err: any) {
      setError(err.message);
    }
  }

  if (loading) return <Spinner />;
  if (!record) return <AlertBanner type="error" message={error || "Record not found."} />;

  return (
    <div className="space-y-6">
      <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
        <div>
          <div className="flex items-center gap-2">
            <h1 className="text-2xl font-bold text-slate-900">{record.full_name}</h1>
            <Badge tone={categoryTone(record.record_category)}>{record.record_category}</Badge>
            <Badge tone={record.current_status === "Archived" ? "neutral" : "info"}>
              {record.current_status}
            </Badge>
          </div>
          <p className="text-sm font-mono text-slate-500">{record.person_code}</p>
        </div>

        <div className="flex flex-wrap gap-2">
          <Button onClick={handleGeneratePdf} loading={generatingPdf}>
            <FileDown className="h-4 w-4" />
            Generate Case History PDF
          </Button>
          <Button variant="outline" onClick={() => setUploadOpen(true)}>
            <Upload className="h-4 w-4" />
            Upload Photo / Doc
          </Button>
          <Button variant="outline" onClick={() => setEditOpen(true)}>
            <Edit3 className="h-4 w-4" />
            Correct Record
          </Button>
          <Button variant="outline" onClick={handleArchive}>
            <Archive className="h-4 w-4" />
            {record.current_status === "Archived" ? "Restore" : "Archive"}
          </Button>
        </div>
      </div>

      {error && <AlertBanner type="error" message={error} />}
      {successMsg && <AlertBanner type="success" message={successMsg} />}

      <AlertBanner
        type="warn"
        title="Mandatory Verification Notice"
        message="All retrieved records must be independently verified by an authorized officer. A CSR entry, FIR, or pending investigation does not equate to a conviction."
      />

      {/* Profile Summary */}
      <div className="grid grid-cols-1 gap-6 lg:grid-cols-3">
        <Card className="p-5 flex flex-col items-center text-center">
          {record.photo_signed_url ? (
            <img
              src={record.photo_signed_url}
              alt="Authorized Record"
              className="h-44 w-36 rounded-xl object-cover border border-slate-200"
            />
          ) : (
            <div className="flex h-44 w-36 items-center justify-center rounded-xl bg-slate-100 text-xs text-slate-500 border border-dashed border-slate-300 px-3">
              No Authorized Photo Stored
            </div>
          )}
          <div className="mt-3 text-xs text-slate-500">
            Last Updated: {new Date(record.updated_at).toLocaleString()}
          </div>
        </Card>

        <Card className="p-5 lg:col-span-2 grid grid-cols-1 gap-3 sm:grid-cols-2 text-sm">
          <div><span className="text-slate-500">Date of Birth:</span> <strong>{record.date_of_birth || "Not Available in Records"}</strong></div>
          <div><span className="text-slate-500">Gender:</span> <strong>{record.gender || "Not Disclosed"}</strong></div>
          <div><span className="text-slate-500">Address:</span> <strong>{record.address || "Not Available in Records"}</strong></div>
          <div><span className="text-slate-500">Contact:</span> <strong>{record.contact_phone || "Not Available in Records"}</strong></div>
          <div><span className="text-slate-500">Source:</span> <strong>{record.source_of_information}</strong></div>
          <div><span className="text-slate-500">Legal Basis:</span> <strong>{record.legal_basis}</strong></div>
          <div><span className="text-slate-500">Reviewing Officer:</span> <strong>{record.reviewing_officer_name || "Not Available in Records"}</strong></div>
          <div>
            <span className="text-slate-500">Associated Stations:</span>{" "}
            <strong>{(record.associated_stations || []).map((s: any) => s.station_code).join(", ")}</strong>
          </div>
          <div className="sm:col-span-2">
            <span className="text-slate-500">Known Identifiers:</span>{" "}
            <strong>
              {record.known_identifiers?.length
                ? record.known_identifiers.map((i: any) => `${i.type}: ${i.value}`).join(" | ")
                : "Not Available in Records"}
            </strong>
          </div>
          <div className="sm:col-span-2">
            <span className="text-slate-500">Authorized Remarks:</span>{" "}
            <span>{record.authorized_remarks || "Not Available in Records"}</span>
          </div>
        </Card>
      </div>

      {/* CSR History */}
      <Card className="p-5">
        <h2 className="mb-3 text-base font-bold text-slate-900">
          CSR History ({csrs.length})
        </h2>
        {csrs.length === 0 ? (
          <p className="text-sm text-slate-500">No CSR entries linked to this person.</p>
        ) : (
          <div className="space-y-3">
            {csrs.map((c) => (
              <div key={c.id} className="rounded-lg border border-slate-200 p-3 text-sm">
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <span className="font-mono font-bold text-navy-800">{c.csr_number}</span>
                  <div className="flex items-center gap-2">
                    <Badge tone="info">{c.status}</Badge>
                    <span className="text-xs text-slate-500">{c.registration_date}</span>
                  </div>
                </div>
                <p className="mt-1 text-slate-700">{c.description}</p>
                <div className="mt-1 text-xs text-slate-500">
                  Station: {c.police_stations?.station_name} • Officer: {c.assigned_officer_name || "Unassigned"}
                </div>
              </div>
            ))}
          </div>
        )}
      </Card>

      {/* FIR & Cases */}
      <Card className="p-5">
        <h2 className="mb-3 text-base font-bold text-slate-900">
          FIR &amp; Case History (FIRs: {firs.length}, Cases: {cases.length})
        </h2>
        {cases.length === 0 && firs.length === 0 ? (
          <p className="text-sm text-slate-500">No FIR or case records linked.</p>
        ) : (
          <div className="space-y-3">
            {cases.map((k) => (
              <div key={k.id} className="rounded-lg border border-slate-200 p-3 text-sm">
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <span className="font-mono font-bold text-navy-800">
                    {k.case_number} {k.fir_records?.fir_number ? `(FIR: ${k.fir_records.fir_number})` : ""}
                  </span>
                  <Badge tone={k.case_status === "Convicted" ? "danger" : "warn"}>
                    {k.case_status}
                  </Badge>
                </div>
                <div className="mt-1 text-xs font-semibold text-slate-600">
                  Sections: {k.legal_sections}
                </div>
                <p className="mt-1 text-slate-700">{k.case_description}</p>
                <div className="mt-1 text-xs text-slate-500">
                  Station: {k.police_stations?.station_name} • Court Ref: {k.court_reference || "Not Available in Records"} • Disposition: {k.final_disposition || "Not Available in Records"}
                </div>
              </div>
            ))}
          </div>
        )}
      </Card>

      {/* Documents */}
      <Card className="p-5">
        <h2 className="mb-3 text-base font-bold text-slate-900">
          Permitted Documents ({documents.length})
        </h2>
        {documents.length === 0 ? (
          <p className="text-sm text-slate-500">No documents uploaded yet.</p>
        ) : (
          <div className="divide-y divide-slate-100">
            {documents.map((d) => (
              <div key={d.id} className="flex items-center justify-between py-2.5 text-sm">
                <div>
                  <div className="font-semibold text-slate-900">{d.title}</div>
                  <div className="text-xs text-slate-500">
                    {d.document_type} • {d.file_name}
                  </div>
                </div>
                <Button size="sm" variant="outline" onClick={() => downloadDocument(d.id)}>
                  <Download className="h-3.5 w-3.5" />
                  Signed Download
                </Button>
              </div>
            ))}
          </div>
        )}
      </Card>

      {/* Edit / Correct Modal */}
      <Modal open={editOpen} onClose={() => setEditOpen(false)} title="Correct / Update Person Record">
        <form onSubmit={handleEditSave} className="space-y-4">
          <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
            <Input
              label="Full Name"
              required
              value={editForm.full_name}
              onChange={(e) => setEditForm({ ...editForm, full_name: e.target.value })}
            />
            <Select
              label="Record Category"
              value={editForm.record_category}
              onChange={(e) => setEditForm({ ...editForm, record_category: e.target.value })}
            >
              {["Convicted", "Accused", "Suspect", "Complainant", "Witness", "Other"].map((c) => (
                <option key={c} value={c}>{c}</option>
              ))}
            </Select>
            <Select
              label="Record Status"
              value={editForm.current_status}
              onChange={(e) => setEditForm({ ...editForm, current_status: e.target.value })}
            >
              {["Active", "Under Review", "Corrected", "Archived"].map((s) => (
                <option key={s} value={s}>{s}</option>
              ))}
            </Select>
            <Input
              label="Contact Phone"
              value={editForm.contact_phone}
              onChange={(e) => setEditForm({ ...editForm, contact_phone: e.target.value })}
            />
          </div>
          <Input
            label="Address"
            value={editForm.address}
            onChange={(e) => setEditForm({ ...editForm, address: e.target.value })}
          />
          <Textarea
            label="Authorized Remarks"
            rows={2}
            value={editForm.authorized_remarks}
            onChange={(e) => setEditForm({ ...editForm, authorized_remarks: e.target.value })}
          />
          <Input
            label="Mandatory Correction Reason (Audited) *"
            required
            placeholder="e.g., Administrative verification confirmed updated address"
            value={editForm.correction_reason}
            onChange={(e) => setEditForm({ ...editForm, correction_reason: e.target.value })}
          />
          <div className="flex justify-end gap-2">
            <Button type="button" variant="outline" onClick={() => setEditOpen(false)}>
              Cancel
            </Button>
            <Button type="submit" loading={saving}>
              Save Correction
            </Button>
          </div>
        </form>
      </Modal>

      {/* Upload Modal */}
      <Modal open={uploadOpen} onClose={() => setUploadOpen(false)} title="Upload Authorized Photo or Document">
        <form onSubmit={handleUpload} className="space-y-4">
          <Select
            label="Document Type"
            value={uploadForm.document_type}
            onChange={(e) => setUploadForm({ ...uploadForm, document_type: e.target.value })}
          >
            <option value="PERSON_PHOTO">Authorized Person Photograph (JPEG/PNG)</option>
            <option value="CASE_DOCUMENT">Case Supporting Document (PDF/Image)</option>
            <option value="CSR_DOCUMENT">CSR Supporting Document</option>
            <option value="FIR_DOCUMENT">FIR Supporting Document</option>
          </Select>
          <Input
            label="Document Title *"
            required
            placeholder="e.g., Court Order Copy / Lawful Identification Photo"
            value={uploadForm.title}
            onChange={(e) => setUploadForm({ ...uploadForm, title: e.target.value })}
          />
          <Select
            label="Station *"
            value={uploadForm.station_id}
            onChange={(e) => setUploadForm({ ...uploadForm, station_id: e.target.value })}
          >
            {stations.map((s) => (
              <option key={s.id} value={s.id}>
                {s.station_code} - {s.station_name}
              </option>
            ))}
          </Select>
          <div className="space-y-1">
            <label className="block text-xs font-semibold uppercase tracking-wide text-slate-600">
              Select File *
            </label>
            <input
              type="file"
              required
              accept=".pdf,.jpg,.jpeg,.png,.webp"
              onChange={(e) => setSelectedFile(e.target.files?.[0] || null)}
              className="w-full text-sm text-slate-700"
            />
          </div>
          <div className="flex justify-end gap-2">
            <Button type="button" variant="outline" onClick={() => setUploadOpen(false)}>
              Cancel
            </Button>
            <Button type="submit" loading={saving}>
              <FilePlus2 className="h-4 w-4" />
              Upload to Private Storage
            </Button>
          </div>
        </form>
      </Modal>
    </div>
  );
}
