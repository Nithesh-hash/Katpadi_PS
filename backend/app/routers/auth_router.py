from datetime import datetime, timezone
from fastapi import APIRouter, Depends
from app.audit import write_audit_log
from app.schemas import AuditLoginPayload
from app.security import AuthContext, get_current_user
from app.supabase_client import get_supabase_admin

router = APIRouter(prefix="/api/auth", tags=["Authentication"])


@router.get("/me")
def get_me(user: AuthContext = Depends(get_current_user)):
    return {
        "user_id": user.user_id,
        "email": user.email,
        "full_name": user.full_name,
        "role": user.role,
        "badge_number": user.badge_number,
        "rank": user.rank,
        "is_active": user.is_active,
        "assignments": user.assignments,
        "station_ids": sorted(user.station_ids),
    }


@router.post("/audit-login")
def audit_login(
    payload: AuditLoginPayload,
    user: AuthContext = Depends(get_current_user),
):
    db = get_supabase_admin()
    db.table("profiles").update(
        {"last_login_at": datetime.now(timezone.utc).isoformat()}
    ).eq("id", user.user_id).execute()

    action = "ADMIN_LOGIN" if user.is_super_admin else "OFFICER_LOGIN"
    primary_station = next(
        (a["station_id"] for a in user.assignments if a.get("is_primary")),
        next(iter(user.station_ids), None),
    )
    write_audit_log(
        db,
        user_id=user.user_id,
        user_email=user.email,
        user_role=user.role,
        action=action,
        entity_type="auth_session",
        record_id=user.user_id,
        station_id=primary_station,
        reason=f"Authenticated via {payload.app_name}",
        metadata={"app": payload.app_name, **payload.metadata},
        ip_address=user.ip_address,
    )
    return {"status": "logged", "action": action}
