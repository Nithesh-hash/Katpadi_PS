import React, { useEffect, useRef, useState } from "react";
import jsQR from "jsqr";
import QRCode from "qrcode";
import {
  Camera,
  QrCode,
  ScanLine,
  StopCircle,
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
  scannedCode: string;
  status: "matched" | "no_match" | "error";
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
  const [cameraActive, setCameraActive] = useState(false);
  const [cameraError, setCameraError] = useState<string | null>(null);
  const [lastDetected, setLastDetected] = useState<string | null>(null);
  const [scanLogs, setScanLogs] = useState<ScanLogItem[]>([]);

  // QR Pass Generator state
  const [qrInput, setQrInput] = useState("PRS-DEMO-0001");
  const [qrDataUrl, setQrDataUrl] = useState<string>("");

  useEffect(() => {
    Promise.all([
      apiFetch<{ stations: any[] }>("/api/admin/stations"),
      apiFetch<{ results: any[] }>("/api/records/search"),
    ])
      .then(([sRes, pRes]) => {
        setStations(sRes.stations);
        setPersons(pRes.results);
        if (sRes.stations[0]) setStationId(sRes.stations[0].id);
      })
      .catch(() => {});

    return () => {
      stopCamera();
    };
  }, []);

  useEffect(() => {
    if (!qrInput.trim()) {
      setQrDataUrl("");
      return;
    }
    QRCode.toDataURL(qrInput.trim(), { width: 220, margin: 2 })
      .then(setQrDataUrl)
      .catch(() => setQrDataUrl(""));
  }, [qrInput]);

  useEffect(() => {
    if (!cameraActive || !videoRef.current || !streamRef.current) return;
    videoRef.current.srcObject = streamRef.current;
    videoRef.current.play().catch(() => {});
  }, [cameraActive]);

  // Continuous zero-click QR / Barcode scanner loop
  useEffect(() => {
    if (!cameraActive) return;

    const BarcodeDetectorCtor = (window as any).BarcodeDetector;
    const barcodeDetector = BarcodeDetectorCtor
      ? new BarcodeDetectorCtor({
          formats: ["qr_code", "code_128", "code_39", "ean_13"],
        })
      : null;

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

      let rawCode: string | null = null;
      const imageData = ctx.getImageData(0, 0, w, h);
      const qr = jsQR(imageData.data, w, h, { inversionAttempts: "dontInvert" });
      if (qr?.data) {
        rawCode = qr.data;
      } else if (barcodeDetector) {
        try {
          const detected = await barcodeDetector.detect(canvas);
          if (detected?.[0]?.rawValue) {
            rawCode = detected[0].rawValue;
          }
        } catch {
          // Ignore detector frame error
        }
      }

      if (!rawCode) return;
      const code = normalizeScannedPayload(rawCode);
      if (!code) return;

      const now = Date.now();
      const prev = cooldownRef.current[code] || 0;
      if (now - prev < 8000) return; // 8-second cooldown per code

      cooldownRef.current[code] = now;
      busyScanRef.current = true;
      setLastDetected(code);

      try {
        await processLiveDetection(code, canvas);
      } finally {
        busyScanRef.current = false;
      }
    }, 220);

    return () => window.clearInterval(timer);
  }, [cameraActive, stationId, consentConfirmed]);

  async function processLiveDetection(code: string, canvas: HTMLCanvasElement) {
    const blob: Blob | null = await new Promise((resolve) =>
      canvas.toBlob((b) => resolve(b), "image/jpeg", 0.85)
    );
    const framePreviewUrl = blob ? URL.createObjectURL(blob) : undefined;

    try {
      let visitorEventId: string | null = null;
      if (consentConfirmed && stationId) {
        const fd = new FormData();
        fd.append("station_id", stationId);
        fd.append("consent_confirmed", "true");
        fd.append("visit_purpose", "Station Live Video QR/ID Pass Scan");
        fd.append("search_query_type", "identifier");
        fd.append("search_query_value", code);
        fd.append("notes", `Zero-click live video QR/ID scan for ${code}`);
        if (blob) {
          fd.append("image", blob, `live_scan_${Date.now()}.jpg`);
        }
        const capRes = await apiFetch("/api/visitor/capture", {
          method: "POST",
          body: fd,
          isMultipart: true,
        });
        visitorEventId = capRes.visitor_event?.id || null;
      }

      const params = new URLSearchParams({ q: code, search_type: "auto" });
      const searchRes = await apiFetch(`/api/records/search?${params.toString()}`);

      if (searchRes.results?.length > 0) {
        const first = searchRes.results[0];
        const targetStation = stationId || first.original_station_id;
        const vrRes = await apiFetch("/api/verification-requests", {
          method: "POST",
          body: JSON.stringify({
            visitor_event_id: visitorEventId,
            person_id: first.id,
            station_id: targetStation,
            identity_verified_manually: false,
            verification_status: "Pending",
            officer_notes: `Zero-click live station camera QR/ID scan matched ${code}. Human verification required.`,
          }),
        });

        setScanLogs((prev) => [
          {
            id: `${Date.now()}-${code}`,
            timestamp: new Date().toLocaleTimeString(),
            scannedCode: code,
            status: "matched",
            summary: `Alert ${vrRes.alert.alert_code} sent to ${vrRes.notified_officials_count} official(s)`,
            alertCode: vrRes.alert.alert_code,
            personCode: first.person_code,
            personName: first.full_name,
            recordCategory: first.record_category,
            framePreviewUrl,
          },
          ...prev.slice(0, 14),
        ]);
      } else {
        setScanLogs((prev) => [
          {
            id: `${Date.now()}-${code}`,
            timestamp: new Date().toLocaleTimeString(),
            scannedCode: code,
            status: "no_match",
            summary: "No existing police record found for scanned QR/ID.",
            framePreviewUrl,
          },
          ...prev.slice(0, 14),
        ]);
      }
    } catch (err: any) {
      setScanLogs((prev) => [
        {
          id: `${Date.now()}-${code}`,
          timestamp: new Date().toLocaleTimeString(),
          scannedCode: code,
          status: "error",
          summary: err.message || "Scan processing failed.",
          framePreviewUrl,
        },
        ...prev.slice(0, 14),
      ]);
    }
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
        video: { facingMode: "environment" },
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
            Station Live Camera Desk (Zero-Click QR / ID-Pass Scanner)
          </h1>
          <p className="text-sm text-slate-500">
            Continuous station camera feed that reads visitor QR/ID passes in real time, captures an authorized documentation frame, queries Supabase, and notifies the Higher Authority PWA.
          </p>
        </div>
        <div className="flex gap-2">
          {!cameraActive ? (
            <Button onClick={startCamera}>
              <Camera className="h-4 w-4" />
              Start Live Camera Feed
            </Button>
          ) : (
            <Button variant="danger" onClick={stopCamera}>
              <StopCircle className="h-4 w-4" />
              Stop Live Camera
            </Button>
          )}
        </div>
      </div>

      <AlertBanner
        type="warn"
        title="Authorized Identifier Scanning Only (No Facial Recognition)"
        message="This live camera runs on the Station/Server side and decodes verified QR/ID passes only. It never identifies people from facial appearance and never equates CSR/FIR records with convictions."
      />

      {cameraError && <AlertBanner type="error" message={cameraError} />}

      <div className="grid grid-cols-1 gap-6 lg:grid-cols-3">
        {/* Live Video Stream */}
        <Card className="p-5 lg:col-span-2 space-y-4">
          <div className="flex flex-wrap items-center justify-between gap-3">
            <div className="flex items-center gap-2">
              <ScanLine className={`h-5 w-5 ${cameraActive ? "text-emerald-600 animate-pulse" : "text-slate-400"}`} />
              <span className="text-sm font-bold text-slate-900">
                {cameraActive ? "LIVE SCANNING ACTIVE (Zero-Click QR/Barcode)" : "Station Camera Standby"}
              </span>
            </div>
            {lastDetected && (
              <Badge tone="info">Last Scanned: {lastDetected}</Badge>
            )}
          </div>

          <div className="relative overflow-hidden rounded-xl bg-slate-950 h-80 flex items-center justify-center">
            <video
              ref={videoRef}
              autoPlay
              playsInline
              muted
              className={`h-full w-full object-contain ${cameraActive ? "opacity-100" : "opacity-0 pointer-events-none absolute inset-0"}`}
            />
            {cameraActive && (
              <div className="pointer-events-none absolute inset-0 flex items-center justify-center">
                <div className="h-44 w-44 rounded-2xl border-2 border-amber-400/80 shadow-[0_0_0_9999px_rgba(0,0,0,0.22)]" />
              </div>
            )}
            {!cameraActive && (
              <div className="text-xs text-slate-300 text-center px-6">
                Click <strong>Start Live Camera Feed</strong> above to begin continuous QR / ID-Pass scanning.
              </div>
            )}
          </div>
          <canvas ref={canvasRef} className="hidden" />

          <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
            <Select
              label="Station Location"
              value={stationId}
              onChange={(e) => setStationId(e.target.value)}
            >
              {stations.map((s) => (
                <option key={s.id} value={s.id}>
                  {s.station_code} - {s.station_name}
                </option>
              ))}
            </Select>
            <label className="flex items-center gap-2 text-xs text-slate-700 pt-5">
              <input
                type="checkbox"
                checked={consentConfirmed}
                onChange={(e) => setConsentConfirmed(e.target.checked)}
              />
              <span>Capture authorized documentation frame automatically on QR/ID scan</span>
            </label>
          </div>
        </Card>

        {/* Demo QR Pass Generator for Instant Live Testing */}
        <Card className="p-5 space-y-4">
          <div className="flex items-center gap-2 text-sm font-bold text-slate-900">
            <QrCode className="h-5 w-5 text-navy-800" />
            Test QR / ID-Pass Generator
          </div>
          <p className="text-xs text-slate-500">
            Display or print any Person ID, CSR ID, or FIR QR code below and hold it in front of the live camera to trigger a zero-click scan + Higher Authority alert.
          </p>

          <Select
            label="Quick Select Seeded Record"
            value={qrInput}
            onChange={(e) => setQrInput(e.target.value)}
          >
            {persons.map((p) => (
              <option key={p.id} value={p.person_code}>
                {p.person_code} — {p.full_name}
              </option>
            ))}
            <option value="CSR-DEMO-2025-101">CSR-DEMO-2025-101</option>
            <option value="FIR-DEMO-2025-401">FIR-DEMO-2025-401</option>
            <option value="NONEXISTENT-999">NONEXISTENT-999 (No Match Test)</option>
          </Select>

          <Input
            label="Or Custom QR Code Text"
            value={qrInput}
            onChange={(e) => setQrInput(e.target.value)}
          />

          {qrDataUrl && (
            <div className="flex flex-col items-center rounded-xl border border-slate-200 bg-slate-50 p-4">
              <img src={qrDataUrl} alt="Test QR Pass" className="h-44 w-44 rounded-lg bg-white p-2" />
              <div className="mt-2 font-mono text-xs font-bold text-navy-800">{qrInput}</div>
            </div>
          )}
        </Card>
      </div>

      {/* Live Scan & Alert Dispatch Log */}
      <Card className="p-5 space-y-3">
        <div className="flex items-center justify-between">
          <h2 className="text-base font-bold text-slate-900">
            Live Desk Scan &amp; Alert Dispatch Log ({scanLogs.length})
          </h2>
          {scanLogs.length > 0 && (
            <Button
              size="sm"
              variant="outline"
              onClick={() => {
                cooldownRef.current = {};
                setLastDetected(null);
              }}
            >
              Reset Scan Cooldown
            </Button>
          )}
        </div>

        {scanLogs.length === 0 ? (
          <p className="text-sm text-slate-500 py-4">
            No live scans detected yet. Hold a QR pass in front of the camera.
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
                      alt="Captured Frame"
                      className="h-16 w-20 rounded-lg object-cover border border-slate-200"
                    />
                  )}
                  <div>
                    <div className="flex items-center gap-2">
                      <span className="font-mono text-xs font-bold text-navy-800">
                        {log.scannedCode}
                      </span>
                      <Badge
                        tone={
                          log.status === "matched"
                            ? "warn"
                            : log.status === "no_match"
                            ? "success"
                            : "danger"
                        }
                      >
                        {log.status === "matched"
                          ? "Record Match -> Alert Sent"
                          : log.status === "no_match"
                          ? "No Match"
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
