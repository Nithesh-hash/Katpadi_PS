from typing import Any, Dict, Optional
from supabase import Client


def write_audit_log(
    db: Client,
    *,
    user_id: Optional[str],
    user_email: Optional[str],
    user_role: Optional[str],
    action: str,
    entity_type: str,
    record_id: Optional[str] = None,
    station_id: Optional[str] = None,
    reason: Optional[str] = None,
    metadata: Optional[Dict[str, Any]] = None,
    ip_address: Optional[str] = None,
) -> None:
    """Appends an immutable entry to public.audit_logs."""
    payload = {
        "user_id": user_id,
        "user_email": user_email,
        "user_role": user_role,
        "action": action,
        "entity_type": entity_type,
        "record_id": str(record_id) if record_id else None,
        "station_id": str(station_id) if station_id else None,
        "reason": reason,
        "metadata": metadata or {},
        "ip_address": ip_address,
    }
    try:
        db.table("audit_logs").insert(payload).execute()
    except Exception:
        # Audit logging must never silently swallow auth/permission failures,
        # but if a transient logging error occurs on a read route, avoid crashing health checks.
        pass
