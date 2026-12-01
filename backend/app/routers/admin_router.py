from collections import Counter
from typing import Optional
from fastapi import APIRouter, Depends, HTTPException, Query, status
from app.audit import write_audit_log
from app.config import get_settings
from app.schemas import (
    OfficialCreate,
    OfficialUpdate,
    StationAssignmentUpsert,
    StationCreate,
    StationUpdate,
)
from app.security import AuthContext, require_super_admin
from app.supabase_client import get_supabase_admin

router = APIRouter(prefix="/api/admin", tags=["Super Admin"])


@router.get("/dashboard")
def get_admin_dashboard(
    start_date: Optional[str] = Query(default=None),
    end_date: Optional[str] = Query(default=None),
    user: AuthContext = Depends(require_super_admin),
):
    db = get_supabase_admin()
    settings = get_settings()

    def _apply_date(q, col="created_at"):
        if start_date:
            q = q.gte(col, f"{start_date}T00:00:00Z")
        if end_date:
            q = q.lte(col, f"{end_date}T23:59:59Z")
        return q

    stations = (db.table("police_stations").select("*").order("station_code").execute()).data or []
    persons = (_apply_date(db.table("person_records").select("*")).order("updated_at", desc=True).execute()).data or []
    csrs = (_apply_date(db.table("csr_records").select("*")).order("created_at", desc=True).execute()).data or []
    firs = (_apply_date(db.table("fir_records").select("*")).order("created_at", desc=True).execute()).data or []
    cases = (_apply_date(db.table("case_records").select("*")).order("updated_at", desc=True).execute()).data or []
    officials = (
        db.table("profiles")
        .select("*")
        .in_("role", ["station_commander", "officer"])
        .execute()
    ).data or []
    pending_verifications = (
        _apply_date(
            db.table("verification_requests")
            .select("*, person_records(person_code, full_name, record_category), police_stations(station_code, station_name)")
            .eq("verification_status", "Pending")
        )
        .order("created_at", desc=True)
        .execute()
    ).data or []
    alerts = (_apply_date(db.table("alerts").select("*")).order("created_at", desc=True).execute()).data or []
    recent_reports = (
        _apply_date(
            db.table("generated_reports")
            .select("*, person_records(person_code, full_name), police_stations(station_code, station_name)")
        )
        .order("generated_at", desc=True)
        .limit(8)
        .execute()
    ).data or []
    recent_activity = (
        _apply_date(db.table("audit_logs").select("*"))
        .order("created_at", desc=True)
        .limit(12)
        .execute()
    ).data or []

    stations_map = {s["id"]: s for s in stations}

    # Station-wise distribution
    station_person_counts = Counter(p.get("original_station_id") for p in persons)
    station_csr_counts = Counter(c.get("station_id") for c in csrs)
    station_fir_counts = Counter(f.get("station_id") for f in firs)
    station_case_counts = Counter(c.get("station_id") for c in cases)

    station_distribution = [
        {
            "station_id": s["id"],
            "station_code": s["station_code"],
            "station_name": s["station_name"],
            "persons": station_person_counts.get(s["id"], 0),
            "csrs": station_csr_counts.get(s["id"], 0),
            "firs": station_fir_counts.get(s["id"], 0),
            "cases": station_case_counts.get(s["id"], 0),
        }
        for s in stations
    ]

    category_counts = Counter(p.get("record_category", "Other") for p in persons)
    category_distribution = [
        {"category": k, "count": v} for k, v in category_counts.items()
    ]

    case_status_counts = Counter(c.get("case_status", "Unknown") for c in cases)
    case_status_distribution = [
        {"status": k, "count": v} for k, v in case_status_counts.items()
    ]

    recently_updated_count = len(
        [p for p in persons if p.get("updated_at") != p.get("created_at")]
    )

    return {
        "statistics": {
            "total_police_stations": len(stations),
            "total_person_records": len(persons),
            "total_csr_records": len(csrs),
            "total_fir_records": len(firs),
            "total_case_records": len(cases),
            "total_officials": len(officials),
            "total_pending_verifications": len(pending_verifications),
            "total_notifications": len(alerts),
            "recently_updated_records": recently_updated_count,
        },
        "charts": {
            "station_distribution": station_distribution,
            "category_distribution": category_distribution,
            "case_status_distribution": case_status_distribution,
        },
        "recently_registered_records": [
            {
                **p,
                "station_name": stations_map.get(p.get("original_station_id"), {}).get(
                    "station_name", "Unknown"
                ),
            }
            for p in sorted(persons, key=lambda x: x.get("created_at", ""), reverse=True)[:6]
        ],
        "recently_updated_cases": [
            {
                **c,
                "station_name": stations_map.get(c.get("station_id"), {}).get(
                    "station_name", "Unknown"
                ),
            }
            for c in cases[:6]
        ],
        "recent_official_activity": recent_activity,
        "pending_verification_requests": pending_verifications[:8],
        "recent_pdf_reports": recent_reports,
        "system_status": {
            "backend_status": "Healthy",
            "database_status": "Connected (Supabase PostgreSQL)",
            "storage_status": "Private Buckets Active",
            "notification_mode": (
                "Localhost Simulation Enabled"
                if settings.localhost_notification_simulation
                else "Web Push Active"
            ),
            "rls_enforced": True,
        },
    }


# ----------------------------------------------------------------------------
# Police Stations CRUD
# ----------------------------------------------------------------------------
@router.get("/stations")
def list_all_stations(user: AuthContext = Depends(require_super_admin)):
    db = get_supabase_admin()
    res = db.table("police_stations").select("*").order("station_code").execute()
    return {"stations": res.data or []}


@router.post("/stations", status_code=status.HTTP_201_CREATED)
def create_station(
    payload: StationCreate,
    user: AuthContext = Depends(require_super_admin),
):
    db = get_supabase_admin()
    data = {**payload.model_dump(), "created_by": user.user_id}
    try:
        res = db.table("police_stations").insert(data).execute()
    except Exception as exc:
        raise HTTPException(
            status_code=status.HTTP_400_BAD_REQUEST,
            detail=f"Failed to create police station: {exc}",
        ) from exc

    station = res.data[0]
    write_audit_log(
        db,
        user_id=user.user_id,
        user_email=user.email,
        user_role=user.role,
        action="STATION_CREATED",
        entity_type="police_stations",
        record_id=station["id"],
        station_id=station["id"],
        reason=f"Created station {station['station_code']}",
        ip_address=user.ip_address,
    )
    return {"station": station}


@router.patch("/stations/{station_id}")
def update_station(
    station_id: str,
    payload: StationUpdate,
    user: AuthContext = Depends(require_super_admin),
):
    db = get_supabase_admin()
    updates = {k: v for k, v in payload.model_dump().items() if v is not None}
    if not updates:
        raise HTTPException(status_code=400, detail="No fields supplied for update.")
    res = db.table("police_stations").update(updates).eq("id", station_id).execute()
    if not res.data:
        raise HTTPException(status_code=404, detail="Police station not found.")
    write_audit_log(
        db,
        user_id=user.user_id,
        user_email=user.email,
        user_role=user.role,
        action="STATION_UPDATED",
        entity_type="police_stations",
        record_id=station_id,
        station_id=station_id,
        metadata=updates,
        ip_address=user.ip_address,
    )
    return {"station": res.data[0]}


# ----------------------------------------------------------------------------
# Police Officials Management (Admin-only provisioning, no public registration)
# ----------------------------------------------------------------------------
@router.get("/officials")
def list_officials(user: AuthContext = Depends(require_super_admin)):
    db = get_supabase_admin()
    profiles = (
        db.table("profiles")
        .select("*")
        .order("created_at", desc=True)
        .execute()
    ).data or []
    assignments = (
        db.table("station_user_assignments")
        .select("*, police_stations(id, station_code, station_name, district)")
        .execute()
    ).data or []

    assign_by_user = {}
    for a in assignments:
        assign_by_user.setdefault(a["user_id"], []).append(a)

    enriched = [
        {**p, "assignments": assign_by_user.get(p["id"], [])}
        for p in profiles
    ]
    return {"officials": enriched}


@router.post("/officials", status_code=status.HTTP_201_CREATED)
def create_official(
    payload: OfficialCreate,
    user: AuthContext = Depends(require_super_admin),
):
    db = get_supabase_admin()
    # Verify station exists
    st_res = db.table("police_stations").select("id").eq("id", payload.station_id).execute()
    if not st_res.data:
        raise HTTPException(status_code=404, detail="Assigned police station not found.")

    try:
        auth_res = db.auth.admin.create_user(
            {
                "email": payload.email,
                "password": payload.password,
                "email_confirm": True,
                "user_metadata": {
                    "full_name": payload.full_name,
                    "role": payload.role,
                    "badge_number": payload.badge_number,
                },
            }
        )
        new_user_id = auth_res.user.id
    except Exception as exc:
        raise HTTPException(
            status_code=status.HTTP_400_BAD_REQUEST,
            detail=f"Failed to provision Auth account: {exc}",
        ) from exc

    profile_data = {
        "id": new_user_id,
        "email": payload.email,
        "full_name": payload.full_name,
        "role": payload.role,
        "badge_number": payload.badge_number,
        "rank": payload.rank,
        "phone": payload.phone,
        "is_active": True,
        "is_demo": payload.is_demo,
    }
    try:
        p_res = db.table("profiles").insert(profile_data).execute()
        assign_res = db.table("station_user_assignments").insert(
            {
                "user_id": new_user_id,
                "station_id": payload.station_id,
                "role_at_station": payload.role_at_station,
                "can_view_all_records": payload.can_view_all_records,
                "can_acknowledge_alerts": payload.can_acknowledge_alerts,
                "can_submit_verifications": payload.can_submit_verifications,
                "can_generate_reports": payload.can_generate_reports,
                "is_primary": True,
                "is_active": True,
                "assigned_by": user.user_id,
            }
        ).execute()
    except Exception as exc:
        # Roll back auth user on profile failure
        try:
            db.auth.admin.delete_user(new_user_id)
        except Exception:
            pass
        raise HTTPException(
            status_code=status.HTTP_400_BAD_REQUEST,
            detail=f"Failed to create official profile or station assignment: {exc}",
        ) from exc

    write_audit_log(
        db,
        user_id=user.user_id,
        user_email=user.email,
        user_role=user.role,
        action="OFFICIAL_ACCOUNT_CREATED",
        entity_type="profiles",
        record_id=new_user_id,
        station_id=payload.station_id,
        reason=f"Provisioned {payload.role} account ({payload.badge_number})",
        ip_address=user.ip_address,
    )
    return {
        "official": {
            **p_res.data[0],
            "assignments": assign_res.data or [],
        }
    }


@router.patch("/officials/{target_user_id}")
def update_official(
    target_user_id: str,
    payload: OfficialUpdate,
    user: AuthContext = Depends(require_super_admin),
):
    db = get_supabase_admin()
    updates = {k: v for k, v in payload.model_dump().items() if v is not None}
    if not updates:
        raise HTTPException(status_code=400, detail="No updates provided.")
    res = db.table("profiles").update(updates).eq("id", target_user_id).execute()
    if not res.data:
        raise HTTPException(status_code=404, detail="Official profile not found.")

    action = (
        "OFFICIAL_DEACTIVATED"
        if updates.get("is_active") is False
        else "OFFICIAL_UPDATED"
    )
    write_audit_log(
        db,
        user_id=user.user_id,
        user_email=user.email,
        user_role=user.role,
        action=action,
        entity_type="profiles",
        record_id=target_user_id,
        metadata=updates,
        ip_address=user.ip_address,
    )
    return {"official": res.data[0]}


@router.post("/officials/{target_user_id}/assignments")
def upsert_station_assignment(
    target_user_id: str,
    payload: StationAssignmentUpsert,
    user: AuthContext = Depends(require_super_admin),
):
    db = get_supabase_admin()
    data = {
        "user_id": target_user_id,
        **payload.model_dump(),
        "assigned_by": user.user_id,
    }
    res = (
        db.table("station_user_assignments")
        .upsert(data, on_conflict="user_id,station_id")
        .execute()
    )
    write_audit_log(
        db,
        user_id=user.user_id,
        user_email=user.email,
        user_role=user.role,
        action="STATION_ASSIGNMENT_UPDATED",
        entity_type="station_user_assignments",
        record_id=target_user_id,
        station_id=payload.station_id,
        metadata=payload.model_dump(),
        ip_address=user.ip_address,
    )
    return {"assignment": res.data[0]}


# ----------------------------------------------------------------------------
# Audit Logs (Read-only for Super Admin)
# ----------------------------------------------------------------------------
@router.get("/audit-logs")
def get_audit_logs(
    action: Optional[str] = Query(default=None),
    station_id: Optional[str] = Query(default=None),
    limit: int = Query(default=100, ge=1, le=500),
    user: AuthContext = Depends(require_super_admin),
):
    db = get_supabase_admin()
    q = db.table("audit_logs").select("*, police_stations(station_code, station_name)")
    if action:
        q = q.eq("action", action)
    if station_id:
        q = q.eq("station_id", station_id)
    res = q.order("created_at", desc=True).limit(limit).execute()
    return {"audit_logs": res.data or []}
