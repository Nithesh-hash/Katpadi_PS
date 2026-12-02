import uuid
from datetime import datetime, timezone
from typing import Optional
from fastapi import APIRouter, Depends, File, Form, HTTPException, Query, UploadFile, status
from app.audit import write_audit_log
from app.config import get_settings
from app.schemas import (
    AlertAcknowledgePayload,
    PushSubscriptionPayload,
    SimulationAlertPayload,
    VerificationDecisionUpdate,
    VerificationRequestCreate,
)
from app.security import (
    ALLOWED_IMAGE_MIME,
    AuthContext,
    require_authorized_official,
    sanitize_filename,
    validate_upload,
    verify_person_access,
    verify_station_access,
)
from app.supabase_client import get_supabase_admin

router = APIRouter(prefix="/api", tags=["Visitor Verification, Alerts & Notifications"])


def _create_station_alert(
    db,
    *,
    station_id: str,
    person_id: Optional[str],
    csr_id: Optional[str],
    fir_id: Optional[str],
    visitor_event_id: Optional[str],
    verification_request_id: Optional[str],
    reference_label: str,
    associated_case_count: int,
    created_by: AuthContext,
    is_simulation: bool = False,
):
    settings = get_settings()
    st_res = db.table("police_stations").select("station_name, station_code").eq("id", station_id).limit(1).execute()
    station_name = st_res.data[0]["station_name"] if st_res.data else "Assigned Police Station"

    alert_code = f"ALT-{datetime.now(timezone.utc).strftime('%Y%m%d')}-{uuid.uuid4().hex[:5].upper()}"
    title = "Existing Police Record – Verification Required"
    if is_simulation:
        title = "[LOCALHOST SIMULATION] Existing Police Record – Verification Required"

    # Privacy-safe lock-screen compatible message (no sensitive photos or detailed case narratives)
    message = (
        f"An authorized record search at {station_name} returned an existing record requiring verification. "
        f"Reference: {reference_label}. Associated Cases: {associated_case_count}. "
        "Open the secure Police Officials PWA."
    )

    alert_row = (
        db.table("alerts")
        .insert(
            {
                "alert_code": alert_code,
                "title": title,
                "message": message,
                "alert_category": "VERIFICATION_REQUIRED",
                "station_id": station_id,
                "person_id": person_id,
                "csr_id": csr_id,
                "fir_id": fir_id,
                "visitor_event_id": visitor_event_id,
                "verification_request_id": verification_request_id,
                "reference_label": reference_label,
                "associated_case_count": associated_case_count,
                "status": "New",
                "priority": "High" if associated_case_count > 0 else "Normal",
                "created_by": created_by.user_id,
            }
        )
        .execute()
    ).data[0]

    # Identify permitted officials assigned to this station
    assigns = (
        db.table("station_user_assignments")
        .select("user_id, profiles(is_active, role)")
        .eq("station_id", station_id)
        .eq("is_active", True)
        .execute()
    ).data or []

    delivery_channel = (
        "LOCALHOST_SIMULATION" if settings.localhost_notification_simulation else "WEB_PUSH"
    )
    delivery_status = "SIMULATED" if settings.localhost_notification_simulation else "DELIVERED"

    recipient_rows = []
    for a in assigns:
        prof = a.get("profiles") or {}
        if prof.get("is_active", True):
            recipient_rows.append(
                {
                    "alert_id": alert_row["id"],
                    "user_id": a["user_id"],
                    "station_id": station_id,
                    "is_read": False,
                    "delivery_channel": delivery_channel,
                    "delivery_status": delivery_status,
                }
            )
    if recipient_rows:
        db.table("alert_recipients").insert(recipient_rows).execute()

    write_audit_log(
        db,
        user_id=created_by.user_id,
        user_email=created_by.email,
        user_role=created_by.role,
        action="ALERT_CREATED",
        entity_type="alerts",
        record_id=alert_row["id"],
        station_id=station_id,
        reason=f"Alert {alert_code} dispatched to {len(recipient_rows)} station official(s)",
        metadata={"delivery_channel": delivery_channel, "reference": reference_label},
        ip_address=created_by.ip_address,
    )
    return alert_row, len(recipient_rows), delivery_channel


# ----------------------------------------------------------------------------
# Visitor Image Capture (Documentation ONLY — NO automated face recognition)
# ----------------------------------------------------------------------------
@router.post("/visitor/capture", status_code=status.HTTP_201_CREATED)
async def capture_visitor_event(
    station_id: str = Form(...),
    consent_confirmed: bool = Form(...),
    visit_purpose: str = Form(default="Authorized Visitor Documentation"),
    search_query_type: str = Form(default="none"),
    search_query_value: str = Form(default=""),
    notes: str = Form(default=""),
    image: Optional[UploadFile] = File(default=None),
    user: AuthContext = Depends(require_authorized_official),
):
    verify_station_access(user, station_id)
    if not consent_confirmed:
        raise HTTPException(
            status_code=400,
            detail="Explicit authorized capture confirmation is required before recording visitor documentation.",
        )

    db = get_supabase_admin()
    settings = get_settings()
    capture_path = None

    if image is not None:
        content = await validate_upload(
            image, allowed_mimes=ALLOWED_IMAGE_MIME, max_bytes=settings.max_image_upload_bytes
        )
        safe_name = sanitize_filename(image.filename or "visitor_capture.jpg")
        capture_path = f"{station_id}/{datetime.now(timezone.utc).strftime('%Y%m%d')}_{uuid.uuid4().hex[:8]}_{safe_name}"
        try:
            db.storage.from_("visitor-captures").upload(
                capture_path,
                content,
                {"content-type": image.content_type or "image/jpeg"},
            )
        except Exception as exc:
            raise HTTPException(status_code=500, detail=f"Failed to store visitor documentation image: {exc}") from exc

    event_code = f"VIS-{datetime.now(timezone.utc).strftime('%Y%m%d')}-{uuid.uuid4().hex[:5].upper()}"
    row = (
        db.table("visitor_events")
        .insert(
            {
                "visitor_event_code": event_code,
                "station_id": station_id,
                "captured_by": user.user_id,
                "capture_photo_path": capture_path,
                "capture_consent_confirmed": consent_confirmed,
                "search_query_type": search_query_type,
                "search_query_value": search_query_value,
                "visit_purpose": visit_purpose,
                "notes": notes,
            }
        )
        .execute()
    ).data[0]

    write_audit_log(
        db,
        user_id=user.user_id,
        user_email=user.email,
        user_role=user.role,
        action="VISITOR_EVENT_CREATED",
        entity_type="visitor_events",
        record_id=row["id"],
        station_id=station_id,
        reason="Authorized visitor documentation recorded (manual lookup only)",
        ip_address=user.ip_address,
    )
    return {
        "visitor_event": row,
        "notice": "Image stored strictly for authorized documentation. No automated facial recognition or criminal inference performed.",
    }


@router.get("/visitor/events")
def list_visitor_events(
    station_id: Optional[str] = Query(default=None),
    user: AuthContext = Depends(require_authorized_official),
):
    db = get_supabase_admin()
    settings = get_settings()
    if station_id:
        verify_station_access(user, station_id)
    q = db.table("visitor_events").select("*, police_stations(station_code, station_name)")
    if not user.is_super_admin:
        q = q.in_("station_id", list(user.station_ids))
    if station_id:
        q = q.eq("station_id", station_id)
    rows = q.order("created_at", desc=True).limit(60).execute().data or []
    for r in rows:
        if r.get("capture_photo_path"):
            try:
                signed = db.storage.from_("visitor-captures").create_signed_url(
                    r["capture_photo_path"], settings.signed_url_expiry_seconds
                )
                r["photo_signed_url"] = signed.get("signedURL") or signed.get("signedUrl")
            except Exception:
                r["photo_signed_url"] = None
    return {"visitor_events": rows}


# ----------------------------------------------------------------------------
# Verification Requests & Automated Alert Trigger
# ----------------------------------------------------------------------------
@router.post("/verification-requests", status_code=status.HTTP_201_CREATED)
def create_verification_request(
    payload: VerificationRequestCreate,
    user: AuthContext = Depends(require_authorized_official),
):
    verify_station_access(user, payload.station_id)
    if not user.can_submit_verifications(payload.station_id):
        raise HTTPException(
            status_code=403,
            detail="You do not have permission to submit verification requests at this station.",
        )

    db = get_supabase_admin()
    verify_person_access(db, user, payload.person_id)

    person_res = db.table("person_records").select("*").eq("id", payload.person_id).limit(1).execute()
    person = person_res.data[0]
    cases = db.table("case_records").select("id").eq("person_id", payload.person_id).execute().data or []
    csrs = db.table("csr_records").select("id, csr_number").eq("person_id", payload.person_id).execute().data or []
    firs = db.table("fir_records").select("id, fir_number").eq("person_id", payload.person_id).execute().data or []

    ref_label = person["person_code"]
    csr_id = payload.csr_id or (csrs[0]["id"] if csrs else None)
    fir_id = payload.fir_id or (firs[0]["id"] if firs else None)
    if csrs:
        ref_label = csrs[0]["csr_number"]
    elif firs:
        ref_label = firs[0]["fir_number"]

    req_code = f"VER-{datetime.now(timezone.utc).strftime('%Y%m%d')}-{uuid.uuid4().hex[:5].upper()}"
    vr_data = {
        "request_code": req_code,
        "visitor_event_id": payload.visitor_event_id,
        "person_id": payload.person_id,
        "station_id": payload.station_id,
        "requested_by": user.user_id,
        "verification_status": payload.verification_status,
        "identity_verified_manually": payload.identity_verified_manually,
        "officer_notes": payload.officer_notes,
        "verified_at": (
            datetime.now(timezone.utc).isoformat()
            if payload.verification_status != "Pending"
            else None
        ),
    }
    vr = db.table("verification_requests").insert(vr_data).execute().data[0]

    alert_row, recipient_count, channel = _create_station_alert(
        db,
        station_id=payload.station_id,
        person_id=payload.person_id,
        csr_id=csr_id,
        fir_id=fir_id,
        visitor_event_id=payload.visitor_event_id,
        verification_request_id=vr["id"],
        reference_label=ref_label,
        associated_case_count=len(cases),
        created_by=user,
    )

    write_audit_log(
        db,
        user_id=user.user_id,
        user_email=user.email,
        user_role=user.role,
        action="VERIFICATION_REQUEST_CREATED",
        entity_type="verification_requests",
        record_id=vr["id"],
        station_id=payload.station_id,
        reason=payload.officer_notes or "Pending human verification requested",
        ip_address=user.ip_address,
    )
    return {
        "verification_request": vr,
        "alert": alert_row,
        "notified_officials_count": recipient_count,
        "delivery_channel": channel,
    }


def _attach_visitor_photo_url(db, rows: list, expiry_seconds: int) -> list:
    for row in rows:
        ve = row.get("visitor_events") or {}
        photo_path = ve.get("capture_photo_path")
        if photo_path:
            try:
                signed = db.storage.from_("visitor-captures").create_signed_url(
                    photo_path, expiry_seconds
                )
                row["visitor_photo_signed_url"] = signed.get("signedURL") or signed.get("signedUrl")
            except Exception:
                row["visitor_photo_signed_url"] = None
        else:
            row["visitor_photo_signed_url"] = None
    return rows


@router.get("/verification-requests")
def list_verification_requests(
    station_id: Optional[str] = Query(default=None),
    user: AuthContext = Depends(require_authorized_official),
):
    db = get_supabase_admin()
    settings = get_settings()
    if station_id:
        verify_station_access(user, station_id)
    q = db.table("verification_requests").select(
        "*, person_records(id, person_code, full_name, record_category), police_stations(station_code, station_name), visitor_events(id, visitor_event_code, capture_photo_path, visit_purpose, created_at)"
    )
    if not user.is_super_admin:
        q = q.in_("station_id", list(user.station_ids))
    if station_id:
        q = q.eq("station_id", station_id)
    rows = q.order("created_at", desc=True).limit(100).execute().data or []
    _attach_visitor_photo_url(db, rows, settings.signed_url_expiry_seconds)
    return {"verification_requests": rows}


@router.patch("/verification-requests/{req_id}")
def submit_verification_decision(
    req_id: str,
    payload: VerificationDecisionUpdate,
    user: AuthContext = Depends(require_authorized_official),
):
    db = get_supabase_admin()
    existing_res = db.table("verification_requests").select("*").eq("id", req_id).limit(1).execute()
    if not existing_res.data:
        raise HTTPException(status_code=404, detail="Verification request not found.")
    vr = existing_res.data[0]
    verify_station_access(user, vr["station_id"])
    if not user.can_submit_verifications(vr["station_id"]):
        raise HTTPException(status_code=403, detail="Not permitted to submit verification decisions.")

    updated = (
        db.table("verification_requests")
        .update(
            {
                "verification_status": payload.verification_status,
                "identity_verified_manually": payload.identity_verified_manually,
                "officer_notes": payload.officer_notes,
                "assigned_officer_id": user.user_id,
                "verified_at": datetime.now(timezone.utc).isoformat(),
            }
        )
        .eq("id", req_id)
        .execute()
    ).data[0]

    # Sync linked alert status
    alert_status = "Verified" if payload.verification_status == "Verified Match" else (
        "Rejected" if payload.verification_status == "Mismatch" else "Under Review"
    )
    db.table("alerts").update({"status": alert_status}).eq("verification_request_id", req_id).execute()

    write_audit_log(
        db,
        user_id=user.user_id,
        user_email=user.email,
        user_role=user.role,
        action="VERIFICATION_DECISION",
        entity_type="verification_requests",
        record_id=req_id,
        station_id=vr["station_id"],
        reason=f"{payload.verification_status}: {payload.officer_notes}",
        ip_address=user.ip_address,
    )
    return {"verification_request": updated}


# ----------------------------------------------------------------------------
# Alerts & Acknowledgement
# ----------------------------------------------------------------------------
@router.get("/alerts")
def list_alerts(
    status_filter: Optional[str] = Query(default=None, alias="status"),
    station_id: Optional[str] = Query(default=None),
    user: AuthContext = Depends(require_authorized_official),
):
    db = get_supabase_admin()
    settings = get_settings()
    if station_id:
        verify_station_access(user, station_id)

    q = db.table("alerts").select(
        "*, police_stations(station_code, station_name), person_records(id, person_code, full_name, record_category), csr_records(csr_number), fir_records(fir_number), visitor_events(id, visitor_event_code, capture_photo_path, visit_purpose, created_at)"
    )
    if not user.is_super_admin:
        q = q.in_("station_id", list(user.station_ids))
    if station_id:
        q = q.eq("station_id", station_id)
    if status_filter:
        q = q.eq("status", status_filter)
    alerts = q.order("created_at", desc=True).limit(100).execute().data or []
    _attach_visitor_photo_url(db, alerts, settings.signed_url_expiry_seconds)

    # Attach current user's recipient read/ack state
    recips = (
        db.table("alert_recipients")
        .select("*")
        .eq("user_id", user.user_id)
        .execute()
    ).data or []
    recips_by_alert = {r["alert_id"]: r for r in recips}

    enriched = [
        {**a, "recipient_state": recips_by_alert.get(a["id"])}
        for a in alerts
    ]
    return {"alerts": enriched}


@router.post("/alerts/{alert_id}/acknowledge")
def acknowledge_alert(
    alert_id: str,
    payload: AlertAcknowledgePayload,
    user: AuthContext = Depends(require_authorized_official),
):
    db = get_supabase_admin()
    res = db.table("alerts").select("*").eq("id", alert_id).limit(1).execute()
    if not res.data:
        raise HTTPException(status_code=404, detail="Alert not found.")
    alert = res.data[0]
    verify_station_access(user, alert["station_id"])
    if not user.can_acknowledge_alerts(alert["station_id"]):
        raise HTTPException(status_code=403, detail="Not permitted to acknowledge alerts at this station.")

    now_iso = datetime.now(timezone.utc).isoformat()
    updated_alert = (
        db.table("alerts").update({"status": payload.status}).eq("id", alert_id).execute()
    ).data[0]

    db.table("alert_recipients").upsert(
        {
            "alert_id": alert_id,
            "user_id": user.user_id,
            "station_id": alert["station_id"],
            "is_read": True,
            "read_at": now_iso,
            "acknowledged_at": now_iso,
            "acknowledgement_note": payload.note,
        },
        on_conflict="alert_id,user_id",
    ).execute()

    write_audit_log(
        db,
        user_id=user.user_id,
        user_email=user.email,
        user_role=user.role,
        action="ALERT_ACKNOWLEDGED",
        entity_type="alerts",
        record_id=alert_id,
        station_id=alert["station_id"],
        reason=payload.note or f"Status updated to {payload.status}",
        metadata={"new_status": payload.status},
        ip_address=user.ip_address,
    )
    return {"alert": updated_alert}


# ----------------------------------------------------------------------------
# Web Push Subscriptions & Localhost Simulation
# ----------------------------------------------------------------------------
@router.post("/notifications/subscribe", status_code=status.HTTP_201_CREATED)
def subscribe_push_notifications(
    payload: PushSubscriptionPayload,
    user: AuthContext = Depends(require_authorized_official),
):
    db = get_supabase_admin()
    station_id = payload.station_id or next(iter(user.station_ids), None)
    if station_id and not user.is_super_admin:
        verify_station_access(user, station_id)

    row = (
        db.table("notification_subscriptions")
        .upsert(
            {
                "user_id": user.user_id,
                "station_id": station_id,
                "endpoint": payload.endpoint,
                "p256dh_key": payload.p256dh_key,
                "auth_key": payload.auth_key,
                "device_label": payload.device_label,
                "user_agent": payload.user_agent,
                "is_simulation": payload.is_simulation,
                "is_active": True,
            },
            on_conflict="user_id,endpoint",
        )
        .execute()
    ).data[0]

    return {"subscription": row}


@router.get("/notifications/subscriptions")
def list_my_subscriptions(user: AuthContext = Depends(require_authorized_official)):
    db = get_supabase_admin()
    rows = (
        db.table("notification_subscriptions")
        .select("*")
        .eq("user_id", user.user_id)
        .eq("is_active", True)
        .execute()
    ).data or []
    return {"subscriptions": rows}


@router.delete("/notifications/subscriptions/{sub_id}")
def unsubscribe_push(
    sub_id: str,
    user: AuthContext = Depends(require_authorized_official),
):
    db = get_supabase_admin()
    db.table("notification_subscriptions").update({"is_active": False}).eq("id", sub_id).eq("user_id", user.user_id).execute()
    return {"status": "unsubscribed"}


@router.post("/notifications/simulate")
def simulate_localhost_notification(
    payload: SimulationAlertPayload,
    user: AuthContext = Depends(require_authorized_official),
):
    """Clearly labelled localhost simulation for testing PWA alert workflow during dev."""
    verify_station_access(user, payload.station_id)
    db = get_supabase_admin()
    alert_row, recipient_count, channel = _create_station_alert(
        db,
        station_id=payload.station_id,
        person_id=payload.person_id,
        csr_id=None,
        fir_id=None,
        visitor_event_id=None,
        verification_request_id=None,
        reference_label=payload.reference_label,
        associated_case_count=payload.associated_case_count,
        created_by=user,
        is_simulation=True,
    )
    return {
        "simulation": True,
        "label": "LOCALHOST NOTIFICATION SIMULATION",
        "alert": alert_row,
        "notified_officials_count": recipient_count,
        "delivery_channel": channel,
    }
