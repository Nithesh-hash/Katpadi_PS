import uuid
from datetime import datetime, timezone
from typing import Any, Dict, List, Optional, Set
from fastapi import APIRouter, Depends, File, Form, HTTPException, Query, UploadFile, status
from app.audit import write_audit_log
from app.config import get_settings
from app.schemas import (
    CaseCreate,
    CaseUpdate,
    CSRCreate,
    CSRUpdate,
    FIRCreate,
    FIRUpdate,
    PersonRecordCreate,
    PersonRecordUpdate,
)
from app.security import (
    ALLOWED_DOC_MIME,
    ALLOWED_IMAGE_MIME,
    AuthContext,
    get_person_accessible_station_ids,
    require_authorized_official,
    require_super_admin,
    sanitize_filename,
    validate_upload,
    verify_person_access,
    verify_station_access,
)
from app.supabase_client import get_supabase_admin

router = APIRouter(prefix="/api", tags=["Records, CSR, FIR & Cases"])

MANDATORY_VERIFICATION_NOTICE = (
    "VERIFICATION REQUIRED: The officer must independently verify that the retrieved record "
    "belongs to the person concerned before taking any action. A CSR entry, allegation, FIR, "
    "or pending investigation does not constitute a criminal conviction."
)


def _build_enriched_person(
    db,
    person: Dict[str, Any],
    stations_map: Dict[str, Dict[str, Any]],
    csrs: List[Dict[str, Any]],
    firs: List[Dict[str, Any]],
    cases: List[Dict[str, Any]],
) -> Dict[str, Any]:
    station_ids: Set[str] = set()
    if person.get("original_station_id"):
        station_ids.add(person["original_station_id"])
    for row in csrs + firs + cases:
        if row.get("station_id"):
            station_ids.add(row["station_id"])

    associated_stations = [
        {
            "id": sid,
            "station_code": stations_map[sid]["station_code"],
            "station_name": stations_map[sid]["station_name"],
            "district": stations_map[sid].get("district"),
        }
        for sid in sorted(station_ids)
        if sid in stations_map
    ]

    photo_signed_url = None
    if person.get("photo_storage_path") and person.get("photo_lawfully_collected"):
        try:
            settings = get_settings()
            signed = db.storage.from_("person-photos").create_signed_url(
                person["photo_storage_path"], settings.signed_url_expiry_seconds
            )
            photo_signed_url = signed.get("signedURL") or signed.get("signedUrl")
        except Exception:
            photo_signed_url = None

    return {
        **person,
        "photo_signed_url": photo_signed_url,
        "associated_stations": associated_stations,
        "csr_references": csrs,
        "fir_references": firs,
        "case_count": len(cases),
        "case_statuses": sorted({c["case_status"] for c in cases if c.get("case_status")}),
    }


def _enrich_person_summary(db, person: Dict[str, Any], stations_map: Dict[str, Dict[str, Any]]) -> Dict[str, Any]:
    pid = person["id"]
    csrs = (
        db.table("csr_records")
        .select("id, csr_number, station_id, status, registration_date")
        .eq("person_id", pid)
        .execute()
    ).data or []
    firs = (
        db.table("fir_records")
        .select("id, fir_number, station_id, status, registration_date")
        .eq("person_id", pid)
        .execute()
    ).data or []
    cases = (
        db.table("case_records")
        .select("id, case_number, station_id, case_status, court_reference, final_disposition")
        .eq("person_id", pid)
        .execute()
    ).data or []
    return _build_enriched_person(db, person, stations_map, csrs, firs, cases)


def _enrich_people_batch(
    db,
    raw_people: List[Dict[str, Any]],
    stations_map: Dict[str, Dict[str, Any]],
    user: AuthContext,
    station_filter: Optional[str],
) -> List[Dict[str, Any]]:
    if not raw_people:
        return []
    person_ids = [p["id"] for p in raw_people]
    all_csrs = (
        db.table("csr_records")
        .select("id, person_id, csr_number, station_id, status, registration_date")
        .in_("person_id", person_ids)
        .execute()
    ).data or []
    all_firs = (
        db.table("fir_records")
        .select("id, person_id, fir_number, station_id, status, registration_date")
        .in_("person_id", person_ids)
        .execute()
    ).data or []
    all_cases = (
        db.table("case_records")
        .select("id, person_id, case_number, station_id, case_status, court_reference, final_disposition")
        .in_("person_id", person_ids)
        .execute()
    ).data or []

    csrs_by_p: Dict[str, List[Dict[str, Any]]] = {}
    firs_by_p: Dict[str, List[Dict[str, Any]]] = {}
    cases_by_p: Dict[str, List[Dict[str, Any]]] = {}
    for c in all_csrs:
        csrs_by_p.setdefault(c["person_id"], []).append(c)
    for f in all_firs:
        firs_by_p.setdefault(f["person_id"], []).append(f)
    for k in all_cases:
        cases_by_p.setdefault(k["person_id"], []).append(k)

    results: List[Dict[str, Any]] = []
    for p in raw_people:
        pid = p["id"]
        csrs = csrs_by_p.get(pid, [])
        firs = firs_by_p.get(pid, [])
        cases = cases_by_p.get(pid, [])

        accessible_stations: Set[str] = set()
        if p.get("original_station_id"):
            accessible_stations.add(p["original_station_id"])
        for row in csrs + firs + cases:
            if row.get("station_id"):
                accessible_stations.add(row["station_id"])

        if station_filter and station_filter not in accessible_stations:
            continue
        if not user.is_super_admin and not (user.station_ids & accessible_stations):
            continue
        results.append(_build_enriched_person(db, p, stations_map, csrs, firs, cases))
    return results


@router.get("/stations")
def list_authorized_stations(user: AuthContext = Depends(require_authorized_official)):
    db = get_supabase_admin()
    q = db.table("police_stations").select("*").order("station_code")
    if not user.is_super_admin:
        if not user.station_ids:
            return {"stations": []}
        q = q.in_("id", list(user.station_ids))
    res = q.execute()
    return {"stations": res.data or []}


# ----------------------------------------------------------------------------
# Person Records Search & CRUD
# ----------------------------------------------------------------------------
@router.get("/records/search")
def search_person_records(
    q: str = Query(default="", max_length=160),
    search_type: str = Query(
        default="auto",
        pattern="^(auto|person_id|csr_id|fir_number|identifier|name)$",
    ),
    station_id: Optional[str] = Query(default=None),
    category: Optional[str] = Query(default=None),
    record_status: Optional[str] = Query(default=None),
    user: AuthContext = Depends(require_authorized_official),
):
    db = get_supabase_admin()
    if station_id:
        verify_station_access(user, station_id)

    term = q.strip()
    stations = (db.table("police_stations").select("*").execute()).data or []
    stations_map = {s["id"]: s for s in stations}

    matched_person_ids: Optional[Set[str]] = None

    if term:
        effective_type = search_type
        if effective_type == "auto":
            upper = term.upper()
            if upper.startswith("PRS-"):
                effective_type = "person_id"
            elif upper.startswith("CSR-"):
                effective_type = "csr_id"
            elif upper.startswith("FIR-"):
                effective_type = "fir_number"

        if effective_type == "csr_id":
            csr_q = db.table("csr_records").select("person_id, station_id").ilike("csr_number", f"%{term}%")
            if not user.is_super_admin:
                csr_q = csr_q.in_("station_id", list(user.station_ids))
            if station_id:
                csr_q = csr_q.eq("station_id", station_id)
            rows = csr_q.execute().data or []
            matched_person_ids = {r["person_id"] for r in rows if r.get("person_id")}
        elif effective_type == "fir_number":
            fir_q = db.table("fir_records").select("person_id, station_id").ilike("fir_number", f"%{term}%")
            if not user.is_super_admin:
                fir_q = fir_q.in_("station_id", list(user.station_ids))
            if station_id:
                fir_q = fir_q.eq("station_id", station_id)
            rows = fir_q.execute().data or []
            matched_person_ids = {r["person_id"] for r in rows if r.get("person_id")}
        elif effective_type == "person_id":
            p_rows = (
                db.table("person_records")
                .select("id")
                .ilike("person_code", f"%{term}%")
                .execute()
            ).data or []
            matched_person_ids = {r["id"] for r in p_rows}
        elif effective_type == "identifier":
            # Filter identifiers in-memory after broad fetch for JSONB matching reliability
            all_p = db.table("person_records").select("id, known_identifiers, person_code").execute().data or []
            t_low = term.lower()
            matched_person_ids = set()
            for row in all_p:
                if t_low in (row.get("person_code") or "").lower():
                    matched_person_ids.add(row["id"])
                    continue
                for ident in row.get("known_identifiers") or []:
                    if t_low in str(ident.get("value", "")).lower():
                        matched_person_ids.add(row["id"])
                        break
        elif effective_type == "name":
            p_rows = (
                db.table("person_records")
                .select("id")
                .ilike("full_name", f"%{term}%")
                .execute()
            ).data or []
            matched_person_ids = {r["id"] for r in p_rows}
        else:
            # 'auto' general search: match person_code, full_name, known_identifiers, csr_number, fir_number
            matched_person_ids = set()
            all_p = db.table("person_records").select("id, person_code, full_name, known_identifiers").execute().data or []
            t_low = term.lower()
            for row in all_p:
                if (
                    t_low in (row.get("person_code") or "").lower()
                    or t_low in (row.get("full_name") or "").lower()
                    or any(t_low in str(i.get("value", "")).lower() for i in (row.get("known_identifiers") or []))
                ):
                    matched_person_ids.add(row["id"])
            csr_hits = db.table("csr_records").select("person_id").ilike("csr_number", f"%{term}%").execute().data or []
            fir_hits = db.table("fir_records").select("person_id").ilike("fir_number", f"%{term}%").execute().data or []
            for h in csr_hits + fir_hits:
                if h.get("person_id"):
                    matched_person_ids.add(h["person_id"])

    if matched_person_ids is not None and len(matched_person_ids) == 0:
        results: List[Dict[str, Any]] = []
    else:
        pq = db.table("person_records").select("*")
        if matched_person_ids is not None:
            pq = pq.in_("id", list(matched_person_ids))
        if category:
            pq = pq.eq("record_category", category)
        if record_status:
            pq = pq.eq("current_status", record_status)
        raw_people = pq.order("updated_at", desc=True).limit(100).execute().data or []

        # Enforce station-based access control using fast batch queries
        results = _enrich_people_batch(db, raw_people, stations_map, user, station_id)

    if len(results) == 0:
        result_state = "no_results"
    elif len(results) == 1:
        result_state = "single_match"
    else:
        result_state = "multiple_matches"

    audit_station = station_id or next(iter(user.station_ids), None)
    write_audit_log(
        db,
        user_id=user.user_id,
        user_email=user.email,
        user_role=user.role,
        action="RECORD_SEARCH",
        entity_type="person_records",
        record_id=term or "*",
        station_id=audit_station,
        reason=f"Search ({search_type}): '{term}' -> {len(results)} result(s)",
        metadata={"search_type": search_type, "result_count": len(results)},
        ip_address=user.ip_address,
    )

    return {
        "results": results,
        "count": len(results),
        "result_state": result_state,
        "requires_disambiguation": len(results) > 1,
        "verification_notice": MANDATORY_VERIFICATION_NOTICE,
    }


@router.post("/records", status_code=status.HTTP_201_CREATED)
def create_person_record(
    payload: PersonRecordCreate,
    user: AuthContext = Depends(require_super_admin),
):
    db = get_supabase_admin()
    st = db.table("police_stations").select("id").eq("id", payload.original_station_id).execute()
    if not st.data:
        raise HTTPException(status_code=404, detail="Original police station not found.")

    person_code = payload.person_code or f"PRS-{datetime.now(timezone.utc).strftime('%Y%m%d')}-{uuid.uuid4().hex[:5].upper()}"
    data = {
        **payload.model_dump(mode="json"),
        "person_code": person_code,
        "created_by": user.user_id,
    }
    try:
        res = db.table("person_records").insert(data).execute()
    except Exception as exc:
        raise HTTPException(status_code=400, detail=f"Failed to create person record: {exc}") from exc

    person = res.data[0]
    write_audit_log(
        db,
        user_id=user.user_id,
        user_email=user.email,
        user_role=user.role,
        action="PERSON_RECORD_CREATED",
        entity_type="person_records",
        record_id=person["id"],
        station_id=person["original_station_id"],
        reason=f"Registered person {person['person_code']} ({person['record_category']})",
        ip_address=user.ip_address,
    )
    return {"record": person}


@router.get("/records/{person_id}")
def get_person_record(
    person_id: str,
    user: AuthContext = Depends(require_authorized_official),
):
    db = get_supabase_admin()
    accessible = verify_person_access(db, user, person_id)
    p_res = db.table("person_records").select("*").eq("id", person_id).limit(1).execute()
    if not p_res.data:
        raise HTTPException(status_code=404, detail="Person record not found.")

    stations = (db.table("police_stations").select("*").execute()).data or []
    stations_map = {s["id"]: s for s in stations}
    enriched = _enrich_person_summary(db, p_res.data[0], stations_map)

    write_audit_log(
        db,
        user_id=user.user_id,
        user_email=user.email,
        user_role=user.role,
        action="CASE_HISTORY_ACCESSED",
        entity_type="person_records",
        record_id=person_id,
        station_id=p_res.data[0].get("original_station_id") or next(iter(accessible), None),
        reason="Opened centralized person record",
        ip_address=user.ip_address,
    )
    return {
        "record": enriched,
        "verification_notice": MANDATORY_VERIFICATION_NOTICE,
    }


@router.patch("/records/{person_id}")
def update_person_record(
    person_id: str,
    payload: PersonRecordUpdate,
    user: AuthContext = Depends(require_super_admin),
):
    db = get_supabase_admin()
    existing_res = db.table("person_records").select("*").eq("id", person_id).limit(1).execute()
    if not existing_res.data:
        raise HTTPException(status_code=404, detail="Person record not found.")
    existing = existing_res.data[0]

    reason = payload.correction_reason
    updates = {
        k: v
        for k, v in payload.model_dump(mode="json").items()
        if k != "correction_reason" and v is not None
    }
    if not updates:
        raise HTTPException(status_code=400, detail="No fields supplied to update.")

    history = list(existing.get("correction_history") or [])
    history.append(
        {
            "timestamp": datetime.now(timezone.utc).isoformat(),
            "officer": f"{user.full_name} ({user.email})",
            "reason": reason,
            "changed_fields": sorted(updates.keys()),
        }
    )
    updates["correction_history"] = history

    res = db.table("person_records").update(updates).eq("id", person_id).execute()
    action = "RECORD_ARCHIVED" if updates.get("current_status") == "Archived" else "PERSON_RECORD_MODIFIED"
    write_audit_log(
        db,
        user_id=user.user_id,
        user_email=user.email,
        user_role=user.role,
        action=action,
        entity_type="person_records",
        record_id=person_id,
        station_id=existing.get("original_station_id"),
        reason=reason,
        metadata={"changed_fields": sorted(updates.keys())},
        ip_address=user.ip_address,
    )
    return {"record": res.data[0]}


@router.get("/records/{person_id}/cases")
def get_person_cases(
    person_id: str,
    user: AuthContext = Depends(require_authorized_official),
):
    db = get_supabase_admin()
    verify_person_access(db, user, person_id)
    q = (
        db.table("case_records")
        .select("*, police_stations(station_code, station_name, district), fir_records(fir_number, registration_date, status)")
        .eq("person_id", person_id)
    )
    if not user.is_super_admin:
        q = q.in_("station_id", list(user.station_ids))
    rows = q.order("registration_date", desc=True).execute().data or []

    write_audit_log(
        db,
        user_id=user.user_id,
        user_email=user.email,
        user_role=user.role,
        action="CASE_HISTORY_ACCESSED",
        entity_type="case_records",
        record_id=person_id,
        station_id=next(iter(user.station_ids), None),
        ip_address=user.ip_address,
    )
    return {"cases": rows, "verification_notice": MANDATORY_VERIFICATION_NOTICE}


@router.get("/records/{person_id}/csr")
def get_person_csrs(
    person_id: str,
    user: AuthContext = Depends(require_authorized_official),
):
    db = get_supabase_admin()
    verify_person_access(db, user, person_id)
    q = (
        db.table("csr_records")
        .select("*, police_stations(station_code, station_name, district)")
        .eq("person_id", person_id)
    )
    if not user.is_super_admin:
        q = q.in_("station_id", list(user.station_ids))
    rows = q.order("registration_date", desc=True).execute().data or []

    write_audit_log(
        db,
        user_id=user.user_id,
        user_email=user.email,
        user_role=user.role,
        action="CSR_ACCESSED",
        entity_type="csr_records",
        record_id=person_id,
        station_id=next(iter(user.station_ids), None),
        ip_address=user.ip_address,
    )
    return {"csrs": rows, "verification_notice": MANDATORY_VERIFICATION_NOTICE}


@router.get("/records/{person_id}/fir")
def get_person_firs(
    person_id: str,
    user: AuthContext = Depends(require_authorized_official),
):
    db = get_supabase_admin()
    verify_person_access(db, user, person_id)
    q = (
        db.table("fir_records")
        .select("*, police_stations(station_code, station_name, district), csr_records(csr_number)")
        .eq("person_id", person_id)
    )
    if not user.is_super_admin:
        q = q.in_("station_id", list(user.station_ids))
    rows = q.order("registration_date", desc=True).execute().data or []
    return {"firs": rows, "verification_notice": MANDATORY_VERIFICATION_NOTICE}


# ----------------------------------------------------------------------------
# Documents Upload & Signed URL Download (Private Storage)
# ----------------------------------------------------------------------------
@router.get("/records/{person_id}/documents")
def list_person_documents(
    person_id: str,
    user: AuthContext = Depends(require_authorized_official),
):
    db = get_supabase_admin()
    verify_person_access(db, user, person_id)
    q = db.table("record_documents").select("*").eq("person_id", person_id).eq("is_archived", False)
    if not user.is_super_admin:
        q = q.in_("station_id", list(user.station_ids))
    rows = q.order("created_at", desc=True).execute().data or []
    return {"documents": rows}


@router.post("/records/{person_id}/documents", status_code=status.HTTP_201_CREATED)
async def upload_person_document(
    person_id: str,
    document_type: str = Form(...),
    title: str = Form(...),
    station_id: str = Form(...),
    csr_id: Optional[str] = Form(default=None),
    fir_id: Optional[str] = Form(default=None),
    case_id: Optional[str] = Form(default=None),
    file: UploadFile = File(...),
    user: AuthContext = Depends(require_super_admin),
):
    db = get_supabase_admin()
    settings = get_settings()

    p_res = db.table("person_records").select("id").eq("id", person_id).limit(1).execute()
    if not p_res.data:
        raise HTTPException(status_code=404, detail="Person record not found.")

    is_photo = document_type == "PERSON_PHOTO"
    allowed_mimes = ALLOWED_IMAGE_MIME if is_photo else ALLOWED_DOC_MIME
    max_bytes = settings.max_image_upload_bytes if is_photo else settings.max_doc_upload_bytes
    content = await validate_upload(file, allowed_mimes=allowed_mimes, max_bytes=max_bytes)

    bucket = "person-photos" if is_photo else "case-documents"
    safe_name = sanitize_filename(file.filename or "document")
    storage_path = f"{person_id}/{uuid.uuid4().hex[:8]}_{safe_name}"

    try:
        db.storage.from_(bucket).upload(
            storage_path,
            content,
            {"content-type": file.content_type or "application/octet-stream"},
        )
    except Exception as exc:
        raise HTTPException(status_code=500, detail=f"Storage upload failed: {exc}") from exc

    doc_row = (
        db.table("record_documents")
        .insert(
            {
                "person_id": person_id,
                "csr_id": csr_id or None,
                "fir_id": fir_id or None,
                "case_id": case_id or None,
                "station_id": station_id,
                "document_type": document_type,
                "title": title,
                "file_name": safe_name,
                "mime_type": file.content_type or "application/octet-stream",
                "file_size_bytes": len(content),
                "storage_bucket": bucket,
                "storage_path": storage_path,
                "uploaded_by": user.user_id,
            }
        )
        .execute()
    ).data[0]

    if is_photo:
        db.table("person_records").update(
            {"photo_storage_path": storage_path, "photo_lawfully_collected": True}
        ).eq("id", person_id).execute()

    write_audit_log(
        db,
        user_id=user.user_id,
        user_email=user.email,
        user_role=user.role,
        action="DOCUMENT_UPLOADED",
        entity_type="record_documents",
        record_id=doc_row["id"],
        station_id=station_id,
        reason=f"Uploaded {document_type}: {title}",
        ip_address=user.ip_address,
    )
    return {"document": doc_row}


@router.get("/documents/{document_id}/download")
def get_document_signed_url(
    document_id: str,
    user: AuthContext = Depends(require_authorized_official),
):
    db = get_supabase_admin()
    settings = get_settings()
    res = db.table("record_documents").select("*").eq("id", document_id).limit(1).execute()
    if not res.data:
        raise HTTPException(status_code=404, detail="Document not found.")
    doc = res.data[0]
    verify_station_access(user, doc["station_id"])

    signed = db.storage.from_(doc["storage_bucket"]).create_signed_url(
        doc["storage_path"], settings.signed_url_expiry_seconds
    )
    url = signed.get("signedURL") or signed.get("signedUrl")
    if not url:
        raise HTTPException(status_code=500, detail="Unable to generate expiring download link.")

    write_audit_log(
        db,
        user_id=user.user_id,
        user_email=user.email,
        user_role=user.role,
        action="DOCUMENT_DOWNLOADED",
        entity_type="record_documents",
        record_id=document_id,
        station_id=doc["station_id"],
        ip_address=user.ip_address,
    )
    return {
        "download_url": url,
        "expires_in_seconds": settings.signed_url_expiry_seconds,
        "file_name": doc["file_name"],
    }


# ----------------------------------------------------------------------------
# CSR, FIR & Case Endpoints
# ----------------------------------------------------------------------------
@router.get("/csr")
def list_csrs(
    csr_number: Optional[str] = Query(default=None),
    station_id: Optional[str] = Query(default=None),
    start_date: Optional[str] = Query(default=None),
    end_date: Optional[str] = Query(default=None),
    user: AuthContext = Depends(require_authorized_official),
):
    db = get_supabase_admin()
    if station_id:
        verify_station_access(user, station_id)

    q = db.table("csr_records").select(
        "*, person_records(id, person_code, full_name, record_category), police_stations(station_code, station_name)"
    )
    if not user.is_super_admin:
        q = q.in_("station_id", list(user.station_ids))
    if station_id:
        q = q.eq("station_id", station_id)
    if csr_number:
        q = q.ilike("csr_number", f"%{csr_number}%")
    if start_date:
        q = q.gte("registration_date", start_date)
    if end_date:
        q = q.lte("registration_date", end_date)
    rows = q.order("registration_date", desc=True).limit(100).execute().data or []
    return {"csrs": rows}


@router.post("/csr", status_code=status.HTTP_201_CREATED)
def create_csr(
    payload: CSRCreate,
    user: AuthContext = Depends(require_super_admin),
):
    db = get_supabase_admin()
    data = {**payload.model_dump(mode="json"), "created_by": user.user_id}
    try:
        res = db.table("csr_records").insert(data).execute()
    except Exception as exc:
        raise HTTPException(status_code=400, detail=f"Failed to register CSR: {exc}") from exc
    csr = res.data[0]
    write_audit_log(
        db,
        user_id=user.user_id,
        user_email=user.email,
        user_role=user.role,
        action="CSR_CREATED",
        entity_type="csr_records",
        record_id=csr["id"],
        station_id=csr["station_id"],
        reason=f"Registered CSR {csr['csr_number']}",
        ip_address=user.ip_address,
    )
    return {"csr": csr}


@router.patch("/csr/{csr_id}")
def update_csr(
    csr_id: str,
    payload: CSRUpdate,
    user: AuthContext = Depends(require_super_admin),
):
    db = get_supabase_admin()
    updates = {
        k: v
        for k, v in payload.model_dump(mode="json").items()
        if k != "reason" and v is not None
    }
    res = db.table("csr_records").update(updates).eq("id", csr_id).execute()
    if not res.data:
        raise HTTPException(status_code=404, detail="CSR record not found.")
    csr = res.data[0]
    write_audit_log(
        db,
        user_id=user.user_id,
        user_email=user.email,
        user_role=user.role,
        action="CSR_UPDATED",
        entity_type="csr_records",
        record_id=csr_id,
        station_id=csr["station_id"],
        reason=payload.reason,
        metadata=updates,
        ip_address=user.ip_address,
    )
    return {"csr": csr}


@router.get("/fir")
def list_firs(
    fir_number: Optional[str] = Query(default=None),
    station_id: Optional[str] = Query(default=None),
    user: AuthContext = Depends(require_authorized_official),
):
    db = get_supabase_admin()
    if station_id:
        verify_station_access(user, station_id)
    q = db.table("fir_records").select(
        "*, person_records(id, person_code, full_name, record_category), police_stations(station_code, station_name), csr_records(csr_number)"
    )
    if not user.is_super_admin:
        q = q.in_("station_id", list(user.station_ids))
    if station_id:
        q = q.eq("station_id", station_id)
    if fir_number:
        q = q.ilike("fir_number", f"%{fir_number}%")
    rows = q.order("registration_date", desc=True).limit(100).execute().data or []
    return {"firs": rows}


@router.post("/fir", status_code=status.HTTP_201_CREATED)
def create_fir(
    payload: FIRCreate,
    user: AuthContext = Depends(require_super_admin),
):
    db = get_supabase_admin()
    data = {**payload.model_dump(mode="json"), "created_by": user.user_id}
    try:
        res = db.table("fir_records").insert(data).execute()
    except Exception as exc:
        raise HTTPException(status_code=400, detail=f"Failed to register FIR: {exc}") from exc
    fir = res.data[0]
    write_audit_log(
        db,
        user_id=user.user_id,
        user_email=user.email,
        user_role=user.role,
        action="FIR_CREATED",
        entity_type="fir_records",
        record_id=fir["id"],
        station_id=fir["station_id"],
        reason=f"Registered FIR {fir['fir_number']}",
        ip_address=user.ip_address,
    )
    return {"fir": fir}


@router.patch("/fir/{fir_id}")
def update_fir(
    fir_id: str,
    payload: FIRUpdate,
    user: AuthContext = Depends(require_super_admin),
):
    db = get_supabase_admin()
    updates = {
        k: v
        for k, v in payload.model_dump(mode="json").items()
        if k != "reason" and v is not None
    }
    res = db.table("fir_records").update(updates).eq("id", fir_id).execute()
    if not res.data:
        raise HTTPException(status_code=404, detail="FIR record not found.")
    fir = res.data[0]
    write_audit_log(
        db,
        user_id=user.user_id,
        user_email=user.email,
        user_role=user.role,
        action="FIR_UPDATED",
        entity_type="fir_records",
        record_id=fir_id,
        station_id=fir["station_id"],
        reason=payload.reason,
        metadata=updates,
        ip_address=user.ip_address,
    )
    return {"fir": fir}


@router.get("/cases")
def list_cases(
    station_id: Optional[str] = Query(default=None),
    case_status: Optional[str] = Query(default=None),
    user: AuthContext = Depends(require_authorized_official),
):
    db = get_supabase_admin()
    if station_id:
        verify_station_access(user, station_id)
    q = db.table("case_records").select(
        "*, person_records(id, person_code, full_name, record_category), police_stations(station_code, station_name), fir_records(fir_number), csr_records(csr_number)"
    )
    if not user.is_super_admin:
        q = q.in_("station_id", list(user.station_ids))
    if station_id:
        q = q.eq("station_id", station_id)
    if case_status:
        q = q.eq("case_status", case_status)
    rows = q.order("registration_date", desc=True).limit(100).execute().data or []
    return {"cases": rows}


@router.post("/cases", status_code=status.HTTP_201_CREATED)
def create_case(
    payload: CaseCreate,
    user: AuthContext = Depends(require_super_admin),
):
    db = get_supabase_admin()
    data = {**payload.model_dump(mode="json"), "created_by": user.user_id}
    try:
        res = db.table("case_records").insert(data).execute()
    except Exception as exc:
        raise HTTPException(status_code=400, detail=f"Failed to create case record: {exc}") from exc
    case = res.data[0]
    write_audit_log(
        db,
        user_id=user.user_id,
        user_email=user.email,
        user_role=user.role,
        action="CASE_CREATED",
        entity_type="case_records",
        record_id=case["id"],
        station_id=case["station_id"],
        reason=f"Created Case {case['case_number']}",
        ip_address=user.ip_address,
    )
    return {"case": case}


@router.patch("/cases/{case_id}")
def update_case(
    case_id: str,
    payload: CaseUpdate,
    user: AuthContext = Depends(require_super_admin),
):
    db = get_supabase_admin()
    updates = {
        k: v
        for k, v in payload.model_dump(mode="json").items()
        if k != "reason" and v is not None
    }
    res = db.table("case_records").update(updates).eq("id", case_id).execute()
    if not res.data:
        raise HTTPException(status_code=404, detail="Case record not found.")
    case = res.data[0]
    write_audit_log(
        db,
        user_id=user.user_id,
        user_email=user.email,
        user_role=user.role,
        action="CASE_UPDATED",
        entity_type="case_records",
        record_id=case_id,
        station_id=case["station_id"],
        reason=payload.reason,
        metadata=updates,
        ip_address=user.ip_address,
    )
    return {"case": case}
