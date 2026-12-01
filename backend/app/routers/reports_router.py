import io
import uuid
from datetime import datetime, timedelta, timezone
from typing import Optional
from fastapi import APIRouter, Depends, HTTPException, Query, status
from fastapi.responses import StreamingResponse
from app.audit import write_audit_log
from app.config import get_settings
from app.pdf_generator import generate_csr_pdf, generate_person_case_history_pdf
from app.security import (
    AuthContext,
    require_authorized_official,
    verify_person_access,
    verify_station_access,
)
from app.supabase_client import get_supabase_admin

router = APIRouter(prefix="/api/reports", tags=["PDF Reports"])


@router.get("")
def list_generated_reports(
    person_id: Optional[str] = Query(default=None),
    user: AuthContext = Depends(require_authorized_official),
):
    db = get_supabase_admin()
    q = db.table("generated_reports").select(
        "*, person_records(person_code, full_name), police_stations(station_code, station_name), profiles(full_name, badge_number)"
    )
    if not user.is_super_admin:
        q = q.in_("station_id", list(user.station_ids))
    if person_id:
        verify_person_access(db, user, person_id)
        q = q.eq("person_id", person_id)
    rows = q.order("generated_at", desc=True).limit(100).execute().data or []
    return {"reports": rows}


@router.post("/person/{person_id}/pdf", status_code=status.HTTP_201_CREATED)
def generate_person_pdf_report(
    person_id: str,
    user: AuthContext = Depends(require_authorized_official),
):
    db = get_supabase_admin()
    settings = get_settings()

    accessible_stations = verify_person_access(db, user, person_id)
    p_res = db.table("person_records").select("*").eq("id", person_id).limit(1).execute()
    if not p_res.data:
        raise HTTPException(status_code=404, detail="Person record not found.")
    person = p_res.data[0]

    report_station_id = (
        person.get("original_station_id")
        if user.has_station(person.get("original_station_id", ""))
        else next(iter(user.station_ids & accessible_stations), None)
    )
    if not report_station_id:
        raise HTTPException(status_code=403, detail="No authorized station scope for report generation.")

    if not user.can_generate_reports(report_station_id):
        raise HTTPException(
            status_code=403,
            detail="You do not have permission to generate PDF case-history reports.",
        )

    all_stations = (db.table("police_stations").select("*").execute()).data or []
    stations_by_id = {s["id"]: s for s in all_stations}

    csrs_q = db.table("csr_records").select("*").eq("person_id", person_id)
    firs_q = db.table("fir_records").select("*").eq("person_id", person_id)
    cases_q = db.table("case_records").select("*").eq("person_id", person_id)
    docs_q = db.table("record_documents").select("*").eq("person_id", person_id).eq("is_archived", False)
    if not user.is_super_admin:
        csrs_q = csrs_q.in_("station_id", list(user.station_ids))
        firs_q = firs_q.in_("station_id", list(user.station_ids))
        cases_q = cases_q.in_("station_id", list(user.station_ids))
        docs_q = docs_q.in_("station_id", list(user.station_ids))

    csrs = csrs_q.order("registration_date", desc=True).execute().data or []
    firs = firs_q.order("registration_date", desc=True).execute().data or []
    cases = cases_q.order("registration_date", desc=True).execute().data or []
    documents = docs_q.order("created_at", desc=True).execute().data or []

    vr_rows = (
        db.table("verification_requests")
        .select("verification_status")
        .eq("person_id", person_id)
        .order("created_at", desc=True)
        .limit(1)
        .execute()
    ).data or []
    latest_verification = vr_rows[0]["verification_status"] if vr_rows else None

    assoc_ids = {person.get("original_station_id")}
    for r in csrs + firs + cases:
        if r.get("station_id"):
            assoc_ids.add(r["station_id"])
    associated_stations = [stations_by_id[sid] for sid in sorted(assoc_ids) if sid in stations_by_id]

    photo_bytes = None
    if person.get("photo_storage_path") and person.get("photo_lawfully_collected"):
        try:
            photo_bytes = db.storage.from_("person-photos").download(person["photo_storage_path"])
        except Exception:
            photo_bytes = None

    report_ref = f"RPT-{datetime.now(timezone.utc).strftime('%Y%m%d%H%M%S')}-{uuid.uuid4().hex[:5].upper()}"

    try:
        pdf_bytes, missing_fields = generate_person_case_history_pdf(
            report_reference_id=report_ref,
            person=person,
            original_station=stations_by_id.get(person.get("original_station_id", "")),
            associated_stations=associated_stations,
            csr_records=csrs,
            fir_records=firs,
            case_records=cases,
            documents=documents,
            stations_by_id=stations_by_id,
            verification_status=latest_verification,
            generated_by_name=f"{user.full_name} ({user.badge_number or user.role})",
            photo_bytes=photo_bytes,
        )
    except Exception as exc:
        raise HTTPException(
            status_code=500,
            detail=f"PDF report generation failed: {exc}",
        ) from exc

    storage_path = f"{person_id}/{report_ref}.pdf"
    try:
        db.storage.from_("generated-reports").upload(
            storage_path, pdf_bytes, {"content-type": "application/pdf"}
        )
    except Exception as exc:
        raise HTTPException(
            status_code=500,
            detail=f"Failed to store generated PDF in private bucket: {exc}",
        ) from exc

    now_dt = datetime.now(timezone.utc)
    expires_dt = now_dt + timedelta(seconds=settings.signed_url_expiry_seconds)
    report_row = (
        db.table("generated_reports")
        .insert(
            {
                "report_reference_id": report_ref,
                "report_type": "PERSON_CASE_HISTORY",
                "person_id": person_id,
                "station_id": report_station_id,
                "generated_by": user.user_id,
                "storage_bucket": "generated-reports",
                "storage_path": storage_path,
                "file_size_bytes": len(pdf_bytes),
                "missing_fields_noted": missing_fields,
                "is_demo": bool(person.get("is_demo", False)),
                "generated_at": now_dt.isoformat(),
                "expires_at": expires_dt.isoformat(),
            }
        )
        .execute()
    ).data[0]

    signed = db.storage.from_("generated-reports").create_signed_url(
        storage_path, settings.signed_url_expiry_seconds
    )
    download_url = signed.get("signedURL") or signed.get("signedUrl")

    write_audit_log(
        db,
        user_id=user.user_id,
        user_email=user.email,
        user_role=user.role,
        action="PDF_GENERATED",
        entity_type="generated_reports",
        record_id=report_row["id"],
        station_id=report_station_id,
        reason=f"Generated 5-page Case History PDF ({report_ref}) for {person['person_code']}",
        metadata={"missing_fields_noted": missing_fields},
        ip_address=user.ip_address,
    )

    return {
        "report": report_row,
        "report_id": report_row["id"],
        "report_reference_id": report_ref,
        "missing_fields_noted": missing_fields,
        "download_url": download_url,
        "expires_in_seconds": settings.signed_url_expiry_seconds,
    }


@router.post("/csr/{csr_id}/pdf", status_code=status.HTTP_201_CREATED)
def generate_csr_pdf_report(
    csr_id: str,
    user: AuthContext = Depends(require_authorized_official),
):
    db = get_supabase_admin()
    settings = get_settings()

    csr_res = db.table("csr_records").select("*").eq("id", csr_id).limit(1).execute()
    if not csr_res.data:
        raise HTTPException(status_code=404, detail="CSR record not found.")
    csr = csr_res.data[0]
    verify_station_access(user, csr["station_id"])
    if not user.can_generate_reports(csr["station_id"]):
        raise HTTPException(status_code=403, detail="Not permitted to generate CSR PDF reports.")

    person = (
        db.table("person_records").select("*").eq("id", csr["person_id"]).limit(1).execute()
    ).data[0]
    station_rows = (
        db.table("police_stations").select("*").eq("id", csr["station_id"]).limit(1).execute()
    ).data or []
    docs = (
        db.table("record_documents").select("*").eq("csr_id", csr_id).eq("is_archived", False).execute()
    ).data or []

    report_ref = f"CSR-RPT-{datetime.now(timezone.utc).strftime('%Y%m%d%H%M%S')}-{uuid.uuid4().hex[:4].upper()}"
    pdf_bytes = generate_csr_pdf(
        report_reference_id=report_ref,
        csr=csr,
        person=person,
        station=station_rows[0] if station_rows else None,
        documents=docs,
        generated_by_name=f"{user.full_name} ({user.badge_number or user.role})",
    )

    storage_path = f"csr/{csr_id}/{report_ref}.pdf"
    db.storage.from_("generated-reports").upload(
        storage_path, pdf_bytes, {"content-type": "application/pdf"}
    )

    report_row = (
        db.table("generated_reports")
        .insert(
            {
                "report_reference_id": report_ref,
                "report_type": "CSR_REPORT",
                "person_id": csr["person_id"],
                "csr_id": csr_id,
                "station_id": csr["station_id"],
                "generated_by": user.user_id,
                "storage_bucket": "generated-reports",
                "storage_path": storage_path,
                "file_size_bytes": len(pdf_bytes),
                "is_demo": bool(csr.get("is_demo", False)),
            }
        )
        .execute()
    ).data[0]

    signed = db.storage.from_("generated-reports").create_signed_url(
        storage_path, settings.signed_url_expiry_seconds
    )
    download_url = signed.get("signedURL") or signed.get("signedUrl")

    write_audit_log(
        db,
        user_id=user.user_id,
        user_email=user.email,
        user_role=user.role,
        action="PDF_GENERATED",
        entity_type="generated_reports",
        record_id=report_row["id"],
        station_id=csr["station_id"],
        reason=f"Generated CSR PDF ({report_ref})",
        ip_address=user.ip_address,
    )
    return {
        "report": report_row,
        "report_id": report_row["id"],
        "report_reference_id": report_ref,
        "download_url": download_url,
        "expires_in_seconds": settings.signed_url_expiry_seconds,
    }


@router.get("/{report_id}/download")
def download_report(
    report_id: str,
    stream: bool = Query(default=False),
    user: AuthContext = Depends(require_authorized_official),
):
    db = get_supabase_admin()
    settings = get_settings()

    res = db.table("generated_reports").select("*").eq("id", report_id).limit(1).execute()
    if not res.data:
        raise HTTPException(status_code=404, detail="Generated report not found.")
    report = res.data[0]
    verify_station_access(user, report["station_id"])
    if not user.can_generate_reports(report["station_id"]):
        raise HTTPException(status_code=403, detail="Not permitted to download reports.")

    write_audit_log(
        db,
        user_id=user.user_id,
        user_email=user.email,
        user_role=user.role,
        action="PDF_DOWNLOADED",
        entity_type="generated_reports",
        record_id=report_id,
        station_id=report["station_id"],
        reason=f"Downloaded report {report['report_reference_id']}",
        ip_address=user.ip_address,
    )

    if stream:
        pdf_bytes = db.storage.from_(report["storage_bucket"]).download(report["storage_path"])
        return StreamingResponse(
            io.BytesIO(pdf_bytes),
            media_type="application/pdf",
            headers={
                "Content-Disposition": f'attachment; filename="{report["report_reference_id"]}.pdf"'
            },
        )

    signed = db.storage.from_(report["storage_bucket"]).create_signed_url(
        report["storage_path"], settings.signed_url_expiry_seconds
    )
    url = signed.get("signedURL") or signed.get("signedUrl")
    if not url:
        raise HTTPException(status_code=500, detail="Failed to create expiring signed URL.")

    return {
        "report_id": report_id,
        "report_reference_id": report["report_reference_id"],
        "download_url": url,
        "expires_in_seconds": settings.signed_url_expiry_seconds,
    }
