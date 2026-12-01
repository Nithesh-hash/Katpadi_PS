import React, { useEffect, useRef, useState } from "react";
import { Camera, RefreshCw, Search, ShieldCheck } from "lucide-react";
import { apiFetch } from "../lib/api";
import { useAuth } from "../context/AuthContext";
import {
  AlertBanner,
  Badge,
  Button,
  Card,
  Input,
  Select,
  Textarea,
  categoryTone,
} from "../components/ui";

export default function VisitorVerifyPage() {
  const { user } = useAuth();
  const videoRef = useRef<HTMLVideoElement | null>(null);
  const canvasRef = useRef<HTMLCanvasElement | null>(null);
  const streamRef = useRef<MediaStream | null>(null);

  const [cameraActive, setCameraActive] = useState(false);
  const [cameraError, setCameraError] = useState<string | null>(null);
  const [capturedBlob, setCapturedBlob] = useState<Blob | null>(null);
  const [capturedPreview, setCapturedPreview] = useState<string | null>(null);
  const [consentConfirmed, setConsentConfirmed] = useState(false);
  const [visitPurpose, setVisitPurpose] = useState("Authorized Visitor Verification");

  const [stationId, setStationId] = useState(user?.station_ids?.[0] || "");
  const [query, setQuery] = useState("");
  const [searchType, setSearchType] = useState("csr_id");
  const [searching, setSearching] = useState(false);
  const [searchResult, setSearchResult] = useState<any>(null);

  const [visitorEventId, setVisitorEventId] = useState<string | null>(null);
  const [savingCapture, setSavingCapture] = useState(false);
  const [submittingVerify, setSubmittingVerify] = useState(false);
  const [officerNotes, setOfficerNotes] = useState("");
  const [identityConfirmed, setIdentityConfirmed] = useState(false);
  const [statusMsg, setStatusMsg] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    if (!stationId && user?.station_ids?.[0]) {
      setStationId(user.station_ids[0]);
    }
    return () => {
      stopCamera();
    };
  }, [user]);

  useEffect(() => {
    if (cameraActive && !capturedPreview && videoRef.current && streamRef.current) {
      videoRef.current.srcObject = streamRef.current;
      videoRef.current.play().catch(() => {});
    }
  }, [cameraActive, capturedPreview]);

  async function startCamera() {
    setCameraError(null);
    if (!navigator.mediaDevices || !navigator.mediaDevices.getUserMedia) {
      setCameraError(
        "Browser camera API unavailable. Open over HTTPS or localhost and verify camera permissions."
      );
      return;
    }
    try {
      stopCamera();
      const stream = await navigator.mediaDevices.getUserMedia({
        video: { facingMode: "user" },
        audio: false,
      });
      streamRef.current = stream;
      if (videoRef.current) {
        videoRef.current.srcObject = stream;
        await videoRef.current.play().catch(() => {});
      }
      setCameraActive(true);
    } catch {
      setCameraError(
        "Webcam permission denied or camera is in use by another app. Close other camera apps/tabs and try again, or continue with manual identifier verification."
      );
    }
  }

  function stopCamera() {
    if (streamRef.current) {
      streamRef.current.getTracks().forEach((t) => t.stop());
      streamRef.current = null;
    }
    setCameraActive(false);
  }

  function capturePhoto() {
    if (!videoRef.current || !canvasRef.current) return;
    const video = videoRef.current;
    const canvas = canvasRef.current;
    canvas.width = video.videoWidth || 640;
    canvas.height = video.videoHeight || 480;
    const ctx = canvas.getContext("2d");
    if (!ctx) return;
    ctx.drawImage(video, 0, 0, canvas.width, canvas.height);
    canvas.toBlob(
      (blob) => {
        if (blob) {
          setCapturedBlob(blob);
          setCapturedPreview(URL.createObjectURL(blob));
          stopCamera();
        }
      },
      "image/jpeg",
      0.85
    );
  }

  function retakePhoto() {
    setCapturedBlob(null);
    setCapturedPreview(null);
    startCamera();
  }

  async function saveVisitorDocumentation() {
    if (!consentConfirmed) {
      setError("Please confirm explicit authorized capture consent first.");
      return;
    }
    setSavingCapture(true);
    setError(null);
    try {
      const fd = new FormData();
      fd.append("station_id", stationId);
      fd.append("consent_confirmed", "true");
      fd.append("visit_purpose", visitPurpose);
      fd.append("search_query_type", query ? searchType : "none");
      fd.append("search_query_value", query);
      if (capturedBlob) {
        fd.append("image", capturedBlob, "visitor_capture.jpg");
      }
      const res = await apiFetch("/api/visitor/capture", {
        method: "POST",
        body: fd,
        isMultipart: true,
      });
      setVisitorEventId(res.visitor_event.id);
      setStatusMsg(
        `Visitor documentation logged (${res.visitor_event.visitor_event_code}). ${res.notice}`
      );
    } catch (err: any) {
      setError(err.message);
    } finally {
      setSavingCapture(false);
    }
  }

  async function runManualLookup(e: React.FormEvent) {
    e.preventDefault();
    setSearching(true);
    setError(null);
    try {
      const p = new URLSearchParams({
        q: query.trim(),
        search_type: searchType,
      });
      if (stationId) p.set("station_id", stationId);
      const res = await apiFetch(`/api/records/search?${p.toString()}`);
      setSearchResult(res);
    } catch (err: any) {
      setError(err.message);
    } finally {
      setSearching(false);
    }
  }

  async function submitVerificationAndAlert(person: any) {
    setSubmittingVerify(true);
    setError(null);
    try {
      const res = await apiFetch("/api/verification-requests", {
        method: "POST",
        body: JSON.stringify({
          visitor_event_id: visitorEventId,
          person_id: person.id,
          station_id: stationId,
          identity_verified_manually: identityConfirmed,
          verification_status: identityConfirmed ? "Verified Match" : "Pending",
          officer_notes:
            officerNotes.trim() || "Manual identifier verification initiated at desk.",
        }),
      });
      setStatusMsg(
        `Verification Request (${res.verification_request.request_code}) created. Station Alert ${res.alert.alert_code} dispatched to ${res.notified_officials_count} official(s) via ${res.delivery_channel}.`
      );
    } catch (err: any) {
      setError(err.message);
    } finally {
      setSubmittingVerify(false);
    }
  }

  return (
    <div className="space-y-4">
      <div>
        <h1 className="text-xl font-bold text-slate-900">Visitor Verification</h1>
        <p className="text-xs text-slate-500">
          Authorized image documentation + manual identifier lookup. No facial recognition.
        </p>
      </div>

      <AlertBanner
        type="warn"
        title="Compliance & Safeguard Policy"
        message="Captured photographs are strictly for authorized visitor documentation and NEVER trigger automated facial identification or criminal-history inference."
      />

      {error && <AlertBanner type="error" message={error} />}
      {statusMsg && <AlertBanner type="success" message={statusMsg} />}

      {/* Step 1: Authorized Image Capture */}
      <Card className="p-4 space-y-3">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <div className="text-sm font-bold text-slate-900">
            1. Authorized Visitor Documentation (Optional Webcam Capture)
          </div>
          <div className="flex flex-wrap gap-2">
            {!cameraActive && !capturedPreview && (
              <Button type="button" size="sm" onClick={startCamera}>
                <Camera className="h-4 w-4" />
                Start Webcam Preview
              </Button>
            )}
            {cameraActive && (
              <>
                <Button type="button" size="sm" onClick={capturePhoto}>
                  <Camera className="h-4 w-4" />
                  Capture Photo
                </Button>
                <Button type="button" variant="outline" size="sm" onClick={stopCamera}>
                  Stop Camera
                </Button>
              </>
            )}
            {capturedPreview && (
              <Button type="button" variant="outline" size="sm" onClick={retakePhoto}>
                <RefreshCw className="h-4 w-4" />
                Retake Photo
              </Button>
            )}
          </div>
        </div>

        {cameraError && <AlertBanner type="warn" message={cameraError} />}

        <div className="relative overflow-hidden rounded-xl bg-slate-900 h-64 sm:h-72 flex items-center justify-center">
          <video
            ref={videoRef}
            autoPlay
            playsInline
            muted
            className={`h-full w-full object-contain ${cameraActive && !capturedPreview ? "opacity-100" : "opacity-0 pointer-events-none absolute inset-0"}`}
          />
          {capturedPreview && (
            <img src={capturedPreview} alt="Captured Visitor" className="h-full w-full object-contain" />
          )}
          {!cameraActive && !capturedPreview && (
            <div className="text-xs text-slate-300 px-4 text-center">
              Click <strong>Start Webcam Preview</strong> above after obtaining visitor authorization.
            </div>
          )}
        </div>
        <canvas ref={canvasRef} className="hidden" />

        <Input
          label="Visit Purpose"
          value={visitPurpose}
          onChange={(e) => setVisitPurpose(e.target.value)}
        />

        <label className="flex items-start gap-2 text-xs text-slate-700">
          <input
            type="checkbox"
            checked={consentConfirmed}
            onChange={(e) => setConsentConfirmed(e.target.checked)}
            className="mt-0.5 rounded border-slate-300"
          />
          <span>
            I confirm this documentation is explicitly authorized and will not be used for automated facial identification.
          </span>
        </label>

        <Button
          type="button"
          variant="secondary"
          size="sm"
          loading={savingCapture}
          onClick={saveVisitorDocumentation}
        >
          Save Visitor Documentation Event
        </Button>
      </Card>

      {/* Step 2: Manual Identifier Search */}
      <Card className="p-4 space-y-3">
        <div className="text-sm font-bold text-slate-900">
          2. Manual Identifier Record Lookup
        </div>

        <form onSubmit={runManualLookup} className="space-y-3">
          {user?.assignments?.length ? (
            <Select
              label="Verification Station"
              value={stationId}
              onChange={(e) => setStationId(e.target.value)}
            >
              {user.assignments.map((a: any) => (
                <option key={a.station_id} value={a.station_id}>
                  {a.police_stations?.station_code} - {a.police_stations?.station_name}
                </option>
              ))}
            </Select>
          ) : null}

          <Select
            label="Approved Search Identifier"
            value={searchType}
            onChange={(e) => setSearchType(e.target.value)}
          >
            <option value="csr_id">CSR ID</option>
            <option value="fir_number">FIR Number</option>
            <option value="person_id">Authorized Person ID</option>
            <option value="identifier">Institutionally Approved Identifier</option>
          </Select>

          <Input
            label="Identifier Value *"
            required
            placeholder="e.g., CSR-DEMO-2025-101 or PRS-DEMO-0001"
            value={query}
            onChange={(e) => setQuery(e.target.value)}
          />

          <Button type="submit" loading={searching} className="w-full">
            <Search className="h-4 w-4" />
            Lookup Authorized Record
          </Button>
        </form>
      </Card>

      {/* Step 3: Verification Result & Alert Trigger */}
      {searchResult && (
        <div className="space-y-3">
          <AlertBanner
            type="warn"
            title="PROMINENT VERIFICATION NOTICE"
            message={searchResult.verification_notice}
          />

          {searchResult.results.length === 0 ? (
            <AlertBanner
              type="info"
              title="No Existing Police Record Found"
              message="No record matched the provided identifier within your authorized station scope."
            />
          ) : (
            searchResult.results.map((r: any) => (
              <Card key={r.id} className="p-4 space-y-3 border-amber-300">
                <div className="flex items-start justify-between">
                  <div>
                    <div className="font-bold text-slate-900">{r.full_name}</div>
                    <div className="font-mono text-xs text-navy-800">{r.person_code}</div>
                  </div>
                  <Badge tone={categoryTone(r.record_category)}>{r.record_category}</Badge>
                </div>

                <div className="text-xs text-slate-700 space-y-1">
                  <div><strong>Stations:</strong> {(r.associated_stations || []).map((s: any) => s.station_name).join(", ")}</div>
                  <div><strong>CSR References:</strong> {r.csr_references?.map((c: any) => c.csr_number).join(", ") || "None"}</div>
                  <div><strong>FIR References:</strong> {r.fir_references?.map((f: any) => f.fir_number).join(", ") || "None"}</div>
                  <div><strong>Case Count &amp; Statuses:</strong> {r.case_count} ({r.case_statuses?.join(", ") || "None"})</div>
                  <div><strong>Last Updated:</strong> {new Date(r.updated_at).toLocaleDateString()}</div>
                </div>

                <Textarea
                  label="Officer Verification Notes"
                  rows={2}
                  placeholder="Record manual identity document checked and verification remarks..."
                  value={officerNotes}
                  onChange={(e) => setOfficerNotes(e.target.value)}
                />

                <label className="flex items-center gap-2 text-xs text-slate-700">
                  <input
                    type="checkbox"
                    checked={identityConfirmed}
                    onChange={(e) => setIdentityConfirmed(e.target.checked)}
                  />
                  <span>I have manually verified this record belongs to the visitor.</span>
                </label>

                <Button
                  type="button"
                  loading={submittingVerify}
                  onClick={() => submitVerificationAndAlert(r)}
                  className="w-full"
                >
                  <ShieldCheck className="h-4 w-4" />
                  Submit Verification &amp; Dispatch Station Alert
                </Button>
              </Card>
            ))
          )}
        </div>
      )}
    </div>
  );
}
