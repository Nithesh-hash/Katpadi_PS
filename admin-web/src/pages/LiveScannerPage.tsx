import React, { useEffect, useRef, useState } from "react";
import jsQR from "jsqr";
import QRCode from "qrcode";
import {
  Camera,
  QrCode,
  Search,
  ShieldAlert,
  StopCircle,
  UserCheck,
} from "lucide-react";
import { apiFetch } from "../lib/api";
import {
  AlertBanner,
  Badge,
  Button,
  Card,
  Input,
  Select,
  categoryTone,
} from "../components/ui";

interface ScanLogItem {
  id: string;
  timestamp: string;
  queryValue: string;
  status: "matched" | "disambiguation" | "no_match" | "error";
  summary: string;
  alertCode?: string;
  personCode?: string;
  personName?: string;
  recordCategory?: string;
  framePreviewUrl?: string;
}

function normalizeScannedPayload(raw: string): string {
  const trimmed = raw.trim();
  if (trimmed.startsWith("{")) {
    try {
      const obj = JSON.parse(trimmed);
      return String(
        obj.person_code || obj.csr_number || obj.fir_number || obj.code || obj.id || trimmed
      ).trim();
    } catch {
      return trimmed;
    }
  }
  return trimmed;
}

export default function LiveScannerPage() {
  const videoRef = useRef<HTMLVideoElement | null>(null);
  const canvasRef = useRef<HTMLCanvasElement | null>(null);
  const streamRef = useRef<MediaStream | null>(null);
  const cooldownRef = useRef<Record<string, number>>({});
  const busyScanRef = useRef(false);

  const [stations, setStations] = useState<any[]>([]);
  const [persons, setPersons] = useState<any[]>([]);
  const [stationId, setStationId] = useState("");
  const [consentConfirmed, setConsentConfirmed] = useState(true);
  const [autoQrEnabled, setAutoQrEnabled] = useState(false);
  const [cameraActive, setCameraActive] = useState(false);
  const [cameraError, setCameraError] = useState<string | null>(null);

  // Manual Person / Identifier lookup state
  const [lookupQuery, setLookupQuery] = useState("");
  const [searchType, setSearchType] = useState("auto");
  const [visitPurpose, setVisitPurpose] = useState("Station Reception Check-In");
  const [submitting, setSubmitting] = useState(false);
  const [actionMsg, setActionMsg] = useState<string | null>(null);
  const [actionError, setActionError] = useState<string | null>(null);

  // Disambiguation state when > 1 person matches
  const [candidateMatches, setCandidateMatches] = useState<any[]>([]);
  const [pendingVisitorEventId, setPendingVisitorEventId] = useState<string | null>(null);
  const [pendingFrameUrl, setPendingFrameUrl] = useState<string | undefined>(undefined);

  const [scanLogs, setScanLogs] = useState<ScanLogItem[]>([]);

  // Optional QR Pass helper
  const [showQrHelper, setShowQrHelper] = useState(false);
  const [qrInput, setQrInput] = useState("PRS-DEMO-0001");
  const [qrDataUrl, setQrDataUrl] = useState<string>("");

  useEffect(() => {
    apiFetch<{ stations: any[] }>("/api/admin/stations")
      .then((sRes) => {
        setStations(sRes.stations);
        if (sRes.stations[0]) setStationId(sRes.stations[0].id);
      })
      .catch((err) => {
        setActionError(err.message || "Unable to load police stations.");
      });

    apiFetch<{ results: any[] }>("/api/records/search")
      .then((pRes) => {
        setPersons(pRes.results);
      })
      .catch(() => {});

    return () => {
      stopCamera();
    };
  }, []);

  useEffect(() => {
    if (!showQrHelper || !qrInput.trim()) {
      setQrDataUrl("");
      return;
    }
    QRCode.toDataURL(qrInput.trim(), { width: 180, margin: 2 })
      .then(setQrDataUrl)
      .catch(() => setQrDataUrl(""));
  }, [showQrHelper, qrInput]);

  useEffect(() => {
    if (!cameraActive || !videoRef.current || !streamRef.current) return;
    videoRef.current.srcObject = streamRef.current;
    videoRef.current.play().catch(() => {});
  }, [cameraActive]);

  // Optional background QR-pass detection when toggled on (no face recognition, no box over person)
  useEffect(() => {
    if (!cameraActive || !autoQrEnabled) return;

    const timer = window.setInterval(async () => {
      if (busyScanRef.current) return;
      const video = videoRef.current;
      const canvas = canvasRef.current;
      if (!video || !canvas || video.readyState < 2) return;

      const w = video.videoWidth || 640;
      const h = video.videoHeight || 480;
      canvas.width = w;
      canvas.height = h;
      const ctx = canvas.getContext("2d", { willReadFrequently: true });
      if (!ctx) return;

      ctx.drawImage(video, 0, 0, w, h);
      const imageData = ctx.getImageData(0, 0, w, h);
      const qr = jsQR(imageData.data, w, h, { inversionAttempts: "dontInvert" });
      if (!qr?.data) return;

      const code = normalizeScannedPayload(qr.data);
      if (!code) return;

      const now = Date.now();
      if (now - (cooldownRef.current[code] || 0) < 8000) return;

      cooldownRef.current[code] = now;
      busyScanRef.current = true;
      try {
        await captureSearchAndAlert(code, "auto", "Live QR/ID Pass Scan");
      } finally {
        busyScanRef.current = false;
      }
    }, 280);

    return () => window.clearInterval(timer);
  }, [cameraActive, autoQrEnabled, stationId, consentConfirmed]);

  async function grabLiveFrame(): Promise<{ blob: Blob | null; previewUrl?: string }> {
    const video = videoRef.current;
    const canvas = canvasRef.current;
    if (!cameraActive || !video || !canvas || video.readyState < 2) {
      return { blob: null, previewUrl: undefined };
    }
    const w = video.videoWidth || 640;
    const h = video.videoHeight || 480;
    canvas.width = w;
    canvas.height = h;
    const ctx = canvas.getContext("2d");
    if (!ctx) return { blob: null, previewUrl: undefined };
    ctx.drawImage(video, 0, 0, w, h);
    const blob: Blob | null = await new Promise((resolve) =>
      canvas.toBlob((b) => resolve(b), "image/jpeg", 0.85)
    );
    return {
      blob,
      previewUrl: blob ? URL.createObjectURL(blob) : undefined,
    };
  }

  async function dispatchAlertForPerson(
    person: any,
    visitorEventId: string | null,
    queryLabel: string,
    framePreviewUrl?: string
  ) {
    const targetStation = stationId || person.original_station_id;
    const vrRes = await apiFetch("/api/verification-requests", {
      method: "POST",
      body: JSON.stringify({
        visitor_event_id: visitorEventId,
        person_id: person.id,
        station_id: targetStation,
        identity_verified_manually: false,
        verification_status: "Pending",
        officer_notes: `Station Desk Live Person Camera check-in matched '${queryLabel}' (${person.person_code}). Manual verification required.`,
      }),
    });

    const msg = `Database match found for ${person.full_name} (${person.person_code}). Alert ${vrRes.alert.alert_code} sent to ${vrRes.notified_officials_count} Higher Authority official(s).`;
    setActionMsg(msg);
    setCandidateMatches([]);
    setPendingVisitorEventId(null);

    setScanLogs((prev) => [
      {
        id: `${Date.now()}-${person.id}`,
        timestamp: new Date().toLocaleTimeString(),
        queryValue: queryLabel,
        status: "matched",
        summary: `Alert ${vrRes.alert.alert_code} dispatched to ${vrRes.notified_officials_count} official(s)`,
        alertCode: vrRes.alert.alert_code,
        personCode: person.person_code,
        personName: person.full_name,
        recordCategory: person.record_category,
        framePreviewUrl,
      },
      ...prev.slice(0, 14),
    ]);
  }

  async function captureSearchAndAlert(
    queryVal: string,
    typeVal: string,
    purposeVal: string
  ) {
    setActionMsg(null);
    setActionError(null);
    setCandidateMatches([]);

    if (!queryVal.trim()) {
      setActionError("Enter a Person Name, Person ID, CSR ID, FIR Number, or Approved Identifier.");
      return;
    }
    if (!consentConfirmed) {
      setActionError("Confirm authorized visitor documentation policy before proceeding.");
      return;
    }

    setSubmitting(true);
    try {
      const { blob, previewUrl } = await grabLiveFrame();
      let visitorEventId: string | null = null;

      if (stationId) {
        const fd = new FormData();
        fd.append("station_id", stationId);
        fd.append("consent_confirmed", "true");
        fd.append("visit_purpose", purposeVal || "Station Reception Check-In");
        fd.append("search_query_type", typeVal === "auto" ? "identifier" : typeVal);
        fd.append("search_query_value", queryVal.trim());
        fd.append("notes", `Station desk live camera check-in for '${queryVal.trim()}'`);
        if (blob) {
          fd.append("image", blob, `person_desk_${Date.now()}.jpg`);
        }
        const capRes = await apiFetch("/api/visitor/capture", {
          method: "POST",
          body: fd,
          isMultipart: true,
        });
        visitorEventId = capRes.visitor_event?.id || null;
      }

      const params = new URLSearchParams({
        q: queryVal.trim(),
        search_type: typeVal,
      });
      const searchRes = await apiFetch(`/api/records/search?${params.toString()}`);

      if (!searchRes.results || searchRes.results.length === 0) {
        setActionMsg("No existing police record matched in database. Visitor documentation logged.");
        setScanLogs((prev) => [
          {
            id: `${Date.now()}-none`,
            timestamp: new Date().toLocaleTimeString(),
            queryValue: queryVal.trim(),
            status: "no_match",
            summary: "No existing police record found in database.",
            framePreviewUrl: previewUrl,
          },
          ...prev.slice(0, 14),
        ]);
        return;
      }

      if (searchRes.results.length === 1) {
        await dispatchAlertForPerson(
          searchRes.results[0],
          visitorEventId,
          queryVal.trim(),
          previewUrl
        );
      } else {
        // Multiple possible matches -> require disambiguation selection before alerting
        setCandidateMatches(searchRes.results);
        setPendingVisitorEventId(visitorEventId);
        setPendingFrameUrl(previewUrl);
        setActionMsg(
          `${searchRes.results.length} possible records matched '${queryVal.trim()}'. Select the verified person below to dispatch the Higher Authority alert.`
        );
        setScanLogs((prev) => [
          {
            id: `${Date.now()}-multi`,
            timestamp: new Date().toLocaleTimeString(),
            queryValue: queryVal.trim(),
            status: "disambiguation",
            summary: `${searchRes.results.length} candidate records returned; awaiting desk selection.`,
            framePreviewUrl: previewUrl,
          },
          ...prev.slice(0, 14),
        ]);
      }
    } catch (err: any) {
      setActionError(err.message || "Lookup & alert dispatch failed.");
    } finally {
      setSubmitting(false);
    }
  }

  async function handleManualLookupSubmit(e: React.FormEvent) {
    e.preventDefault();
    await captureSearchAndAlert(lookupQuery, searchType, visitPurpose);
  }

  async function startCamera() {
    setCameraError(null);
    if (!navigator.mediaDevices?.getUserMedia) {
      setCameraError("Browser camera API unavailable on this origin.");
      return;
    }
    try {
      stopCamera();
      const stream = await navigator.mediaDevices.getUserMedia({
        video: { facingMode: "user" },
        audio: false,
      });
      streamRef.current = stream;
      setCameraActive(true);
    } catch {
      setCameraError(
        "Camera permission denied or camera in use by another app. Close other camera apps/tabs and try again."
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

  return (
    <div className="space-y-6">
      <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
        <div>
          <h1 className="text-2xl font-bold text-slate-900">
            Station Live Person Camera &amp; Database Verification Desk
          </h1>
          <p className="text-sm text-slate-500">
            Live station person camera that documents the visitor, maps verified Name/ID/CSR/FIR against Supabase, and sends an instant alert to Higher Authority on match.
          </p>
        </div>
        <div className="flex gap-2">
          {!cameraActive ? (
            <Button onClick={startCamera}>
              <Camera className="h-4 w-4" />
              Start Live Person Camera
            </Button>
          ) : (
            <Button variant="danger" onClick={stopCamera}>
              <StopCircle className="h-4 w-4" />
              Stop Camera
            </Button>
          )}
        </div>
      </div>

      <AlertBanner
        type="warn"
        title="Safeguard Notice (Authorized Verification Only)"
        message="This desk camera captures authorized visitor documentation frames and maps records via verified Name/Person ID/CSR/FIR identifiers (never automated facial recognition). Returned records require manual officer verification and do not imply conviction."
      />

      {cameraError && <AlertBanner type="error" message={cameraError} />}
      {actionError && <AlertBanner type="error" message={actionError} />}
      {actionMsg && <AlertBanner type="success" message={actionMsg} />}

      <div className="grid grid-cols-1 gap-6 lg:grid-cols-3">
        {/* Clean Live Person Camera Feed */}
        <Card className="p-5 lg:col-span-2 space-y-4">
          <div className="flex items-center justify-between">
            <div className="flex items-center gap-2">
              <span
                className={`inline-block h-2.5 w-2.5 rounded-full ${
                  cameraActive ? "bg-red-600 animate-pulse" : "bg-slate-300"
                }`}
              />
              <span className="text-sm font-bold text-slate-900">
                {cameraActive ? "LIVE PERSON CAMERA ACTIVE" : "Station Person Camera Standby"}
              </span>
            </div>
            <label className="flex items-center gap-2 text-xs text-slate-600">
              <input
                type="checkbox"
                checked={autoQrEnabled}
                onChange={(e) => setAutoQrEnabled(e.target.checked)}
              />
              <span>Auto-detect QR passes in background</span>
            </label>
          </div>

          <div className="relative overflow-hidden rounded-xl bg-slate-950 h-80 flex items-center justify-center">
            <video
              ref={videoRef}
              autoPlay
              playsInline
              muted
              className={`h-full w-full object-contain ${
                cameraActive ? "opacity-100" : "opacity-0 pointer-events-none absolute inset-0"
              }`}
            />
            {cameraActive && (
              <div className="absolute left-3 top-3 rounded-full bg-red-600/90 px-2.5 py-0.5 text-[11px] font-bold text-white">
                LIVE
              </div>
            )}
            {!cameraActive && (
              <div className="text-xs text-slate-300 text-center px-6">
                Click <strong>Start Live Person Camera</strong> above to show the live visitor camera feed.
              </div>
            )}
          </div>
          <canvas ref={canvasRef} className="hidden" />

          <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
            <Select
              label="Police Station"
              value={stationId}
              onChange={(e) => setStationId(e.target.value)}
            >
              {stations.map((s) => (
                <option key={s.id} value={s.id}>
                  {s.station_code} - {s.station_name}
                </option>
              ))}
            </Select>
            <Input
              label="Visit Purpose"
              value={visitPurpose}
              onChange={(e) => setVisitPurpose(e.target.value)}
            />
          </div>

          <label className="flex items-center gap-2 text-xs text-slate-700">
            <input
              type="checkbox"
              checked={consentConfirmed}
              onChange={(e) => setConsentConfirmed(e.target.checked)}
            />
            <span>
              I confirm visitor documentation capture is authorized and manual verification will be performed.
            </span>
          </label>
        </Card>

        {/* Map Person with Database & Alert Trigger */}
        <Card className="p-5 space-y-4">
          <div className="flex items-center gap-2 text-sm font-bold text-slate-900">
            <UserCheck className="h-5 w-5 text-navy-800" />
            Map Person With Database
          </div>
          <p className="text-xs text-slate-500">
            While the person is on camera, enter their Name, Person ID, CSR ID, FIR Number, or Approved Identifier to capture their live frame, check the database, and send an alert if matched.
          </p>

          <form onSubmit={handleManualLookupSubmit} className="space-y-3">
            <Select
              label="Lookup By"
              value={searchType}
              onChange={(e) => setSearchType(e.target.value)}
            >
              <option value="auto">Auto Detect (Name / ID / CSR / FIR)</option>
              <option value="name">Full Name</option>
              <option value="person_id">Person ID (e.g. PRS-DEMO-0001)</option>
              <option value="csr_id">CSR ID (e.g. CSR-DEMO-2025-101)</option>
              <option value="fir_number">FIR Number (e.g. FIR-DEMO-2025-401)</option>
              <option value="identifier">Approved Identifier</option>
            </Select>

            <Input
              label="Visitor Name or Identifier *"
              required
              placeholder="e.g. Ramesh Babu, PRS-DEMO-0001, Karthik"
              value={lookupQuery}
              onChange={(e) => setLookupQuery(e.target.value)}
            />

            <Button type="submit" loading={submitting} className="w-full">
              <Search className="h-4 w-4" />
              Capture Frame, Map DB &amp; Alert on Match
            </Button>
          </form>

          <div className="border-t border-slate-200 pt-3">
            <button
              type="button"
              onClick={() => setShowQrHelper((v) => !v)}
              className="flex items-center gap-1.5 text-xs font-semibold text-navy-800 hover:underline"
            >
              <QrCode className="h-3.5 w-3.5" />
              {showQrHelper ? "Hide Optional QR Pass Helper" : "Optional: Generate QR Visitor Pass"}
            </button>
            {showQrHelper && (
              <div className="mt-3 space-y-2">
                <Select
                  label="Select Record"
                  value={qrInput}
                  onChange={(e) => setQrInput(e.target.value)}
                >
                  {persons.map((p) => (
                    <option key={p.id} value={p.person_code}>
                      {p.person_code} — {p.full_name}
                    </option>
                  ))}
                </Select>
                {qrDataUrl && (
                  <div className="flex flex-col items-center rounded-lg border bg-slate-50 p-3">
                    <img src={qrDataUrl} alt="QR Pass" className="h-32 w-32 bg-white p-1" />
                    <span className="mt-1 font-mono text-[11px] font-bold">{qrInput}</span>
                  </div>
                )}
              </div>
            )}
          </div>
        </Card>
      </div>

      {/* Disambiguation selector when multiple records match */}
      {candidateMatches.length > 1 && (
        <Card className="border-amber-300 bg-amber-50/50 p-5 space-y-3">
          <div className="flex items-center gap-2 text-sm font-bold text-amber-950">
            <ShieldAlert className="h-5 w-5 text-amber-700" />
            Multiple Records Matched ({candidateMatches.length}) — Select Verified Person to Dispatch Alert
          </div>
          <div className="grid grid-cols-1 gap-3 md:grid-cols-2">
            {candidateMatches.map((p) => (
              <div
                key={p.id}
                className="flex items-center justify-between gap-3 rounded-xl border border-amber-200 bg-white p-3 text-xs"
              >
                <div>
                  <div className="font-bold text-slate-900">{p.full_name}</div>
                  <div className="font-mono text-navy-800">{p.person_code}</div>
                  <div className="text-slate-500">
                    DOB: {p.date_of_birth || "Not Available"} • Cases: {p.case_count}
                  </div>
                </div>
                <div className="flex flex-col items-end gap-2">
                  <Badge tone={categoryTone(p.record_category)}>{p.record_category}</Badge>
                  <Button
                    size="sm"
                    onClick={() =>
                      dispatchAlertForPerson(
                        p,
                        pendingVisitorEventId,
                        lookupQuery.trim(),
                        pendingFrameUrl
                      )
                    }
                  >
                    Alert Higher Authority
                  </Button>
                </div>
              </div>
            ))}
          </div>
        </Card>
      )}

      {/* Live Desk Activity & Alert Dispatch Log */}
      <Card className="p-5 space-y-3">
        <h2 className="text-base font-bold text-slate-900">
          Station Desk Activity &amp; Alert Dispatch Log ({scanLogs.length})
        </h2>

        {scanLogs.length === 0 ? (
          <p className="text-sm text-slate-500 py-4">
            No visitor checks run yet. Enter a Name/ID on the right while the person camera is live.
          </p>
        ) : (
          <div className="space-y-3">
            {scanLogs.map((log) => (
              <div
                key={log.id}
                className="flex flex-col gap-3 rounded-xl border border-slate-200 p-3 sm:flex-row sm:items-center sm:justify-between"
              >
                <div className="flex items-center gap-3">
                  {log.framePreviewUrl && (
                    <img
                      src={log.framePreviewUrl}
                      alt="Captured Visitor Frame"
                      className="h-16 w-20 rounded-lg object-cover border border-slate-200"
                    />
                  )}
                  <div>
                    <div className="flex flex-wrap items-center gap-2">
                      <span className="font-mono text-xs font-bold text-navy-800">
                        {log.queryValue}
                      </span>
                      <Badge
                        tone={
                          log.status === "matched"
                            ? "warn"
                            : log.status === "disambiguation"
                            ? "info"
                            : log.status === "no_match"
                            ? "success"
                            : "danger"
                        }
                      >
                        {log.status === "matched"
                          ? "Matched -> Alert Sent"
                          : log.status === "disambiguation"
                          ? "Select Person"
                          : log.status === "no_match"
                          ? "No Record Match"
                          : "Error"}
                      </Badge>
                      {log.recordCategory && (
                        <Badge tone={categoryTone(log.recordCategory)}>
                          {log.recordCategory}
                        </Badge>
                      )}
                    </div>
                    <div className="mt-1 text-sm font-semibold text-slate-900">
                      {log.personName ? `${log.personName} (${log.personCode})` : log.summary}
                    </div>
                    <div className="text-xs text-slate-500">
                      {log.timestamp} • {log.summary}
                    </div>
                  </div>
                </div>
              </div>
            ))}
          </div>
        )}
      </Card>
    </div>
  );
}
