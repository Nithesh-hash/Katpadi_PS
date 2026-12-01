import re
import time
from collections import defaultdict, deque
from dataclasses import dataclass
from typing import Deque, Dict, List, Optional, Set
import jwt
from fastapi import Depends, HTTPException, Request, UploadFile, status
from fastapi.security import HTTPAuthorizationCredentials, HTTPBearer
from supabase import Client
from app.config import get_settings
from app.supabase_client import get_supabase_admin

bearer_scheme = HTTPBearer(auto_error=False)

ALLOWED_IMAGE_MIME = {"image/jpeg", "image/png", "image/webp"}
ALLOWED_DOC_MIME = {"application/pdf", "image/jpeg", "image/png", "image/webp"}


@dataclass
class AuthContext:
    user_id: str
    email: str
    full_name: str
    role: str  # 'super_admin' | 'station_commander' | 'officer'
    badge_number: Optional[str]
    rank: Optional[str]
    is_active: bool
    assignments: List[Dict]
    station_ids: Set[str]
    ip_address: Optional[str] = None

    @property
    def is_super_admin(self) -> bool:
        return self.role == "super_admin" and self.is_active

    def has_station(self, station_id: str) -> bool:
        return self.is_super_admin or (station_id in self.station_ids)

    def can_generate_reports(self, station_id: Optional[str] = None) -> bool:
        if self.is_super_admin:
            return True
        for a in self.assignments:
            if a.get("is_active") and a.get("can_generate_reports"):
                if station_id is None or a.get("station_id") == station_id:
                    return True
        return False

    def can_acknowledge_alerts(self, station_id: str) -> bool:
        if self.is_super_admin:
            return True
        return any(
            a.get("is_active")
            and a.get("station_id") == station_id
            and a.get("can_acknowledge_alerts")
            for a in self.assignments
        )

    def can_submit_verifications(self, station_id: str) -> bool:
        if self.is_super_admin:
            return True
        return any(
            a.get("is_active")
            and a.get("station_id") == station_id
            and a.get("can_submit_verifications")
            for a in self.assignments
        )


# Simple sliding-window rate limiter per IP + path prefix
_rate_buckets: Dict[str, Deque[float]] = defaultdict(deque)


def check_rate_limit(request: Request) -> None:
    settings = get_settings()
    limit = settings.rate_limit_per_minute
    client_ip = request.client.host if request.client else "unknown"
    now = time.time()
    window_start = now - 60.0
    bucket = _rate_buckets[client_ip]
    while bucket and bucket[0] < window_start:
        bucket.popleft()
    if len(bucket) >= limit:
        raise HTTPException(
            status_code=status.HTTP_429_TOO_MANY_REQUESTS,
            detail="Rate limit exceeded. Please retry shortly.",
        )
    bucket.append(now)


def _decode_supabase_jwt(token: str, db: Client) -> Dict:
    settings = get_settings()
    # Try fast HS256 verification when JWT secret is provided
    if settings.supabase_jwt_secret:
        try:
            payload = jwt.decode(
                token,
                settings.supabase_jwt_secret,
                algorithms=["HS256"],
                audience="authenticated",
            )
            if payload.get("sub"):
                return {"id": payload["sub"], "email": payload.get("email", "")}
        except jwt.ExpiredSignatureError as exc:
            raise HTTPException(
                status_code=status.HTTP_401_UNAUTHORIZED,
                detail="Session expired. Please sign in again.",
            ) from exc
        except jwt.InvalidTokenError:
            # Fall back to Supabase Auth server verification (supports ES256 / rotated keys)
            pass

    try:
        user_resp = db.auth.get_user(token)
        if not user_resp or not user_resp.user:
            raise HTTPException(
                status_code=status.HTTP_401_UNAUTHORIZED,
                detail="Invalid or expired authentication session.",
            )
        return {"id": user_resp.user.id, "email": user_resp.user.email or ""}
    except HTTPException:
        raise
    except Exception as exc:
        raise HTTPException(
            status_code=status.HTTP_401_UNAUTHORIZED,
            detail="Unable to verify authentication session. Please sign in again.",
        ) from exc


def get_current_user(
    request: Request,
    credentials: Optional[HTTPAuthorizationCredentials] = Depends(bearer_scheme),
) -> AuthContext:
    check_rate_limit(request)
    if not credentials or not credentials.credentials:
        raise HTTPException(
            status_code=status.HTTP_401_UNAUTHORIZED,
            detail="Authentication required. Provide a valid Bearer token.",
        )

    db = get_supabase_admin()
    user_info = _decode_supabase_jwt(credentials.credentials, db)
    user_id = user_info["id"]

    profile_res = (
        db.table("profiles")
        .select("*")
        .eq("id", user_id)
        .limit(1)
        .execute()
    )
    if not profile_res.data:
        raise HTTPException(
            status_code=status.HTTP_403_FORBIDDEN,
            detail="User profile not provisioned in centralized system. Contact Super Administrator.",
        )
    profile = profile_res.data[0]
    if not profile.get("is_active", False):
        raise HTTPException(
            status_code=status.HTTP_403_FORBIDDEN,
            detail="Your account has been deactivated. Contact Super Administrator.",
        )

    assign_res = (
        db.table("station_user_assignments")
        .select("*, police_stations(id, station_code, station_name, district, is_active)")
        .eq("user_id", user_id)
        .eq("is_active", True)
        .execute()
    )
    assignments = assign_res.data or []
    station_ids = {
        a["station_id"]
        for a in assignments
        if a.get("station_id") and (a.get("police_stations") or {}).get("is_active", True)
    }

    client_ip = request.client.host if request.client else None
    return AuthContext(
        user_id=user_id,
        email=profile.get("email") or user_info["email"],
        full_name=profile.get("full_name") or "Authorized User",
        role=profile["role"],
        badge_number=profile.get("badge_number"),
        rank=profile.get("rank"),
        is_active=True,
        assignments=assignments,
        station_ids=station_ids,
        ip_address=client_ip,
    )


def require_super_admin(user: AuthContext = Depends(get_current_user)) -> AuthContext:
    if not user.is_super_admin:
        raise HTTPException(
            status_code=status.HTTP_403_FORBIDDEN,
            detail="Super Administrator privileges required for this operation.",
        )
    return user


def require_authorized_official(
    user: AuthContext = Depends(get_current_user),
) -> AuthContext:
    if user.is_super_admin:
        return user
    if user.role not in ("station_commander", "officer") or not user.station_ids:
        raise HTTPException(
            status_code=status.HTTP_403_FORBIDDEN,
            detail="No active police station assignment found for your account.",
        )
    return user


def verify_station_access(user: AuthContext, station_id: str) -> None:
    if not user.has_station(station_id):
        raise HTTPException(
            status_code=status.HTTP_403_FORBIDDEN,
            detail="Cross-station access denied. You are not authorized for the requested police station.",
        )


def get_person_accessible_station_ids(db: Client, person_id: str) -> Set[str]:
    """Returns all station IDs associated with a person via original station, CSR, FIR, or Case."""
    stations: Set[str] = set()
    p_res = (
        db.table("person_records")
        .select("original_station_id")
        .eq("id", person_id)
        .limit(1)
        .execute()
    )
    if p_res.data and p_res.data[0].get("original_station_id"):
        stations.add(p_res.data[0]["original_station_id"])

    for table in ("csr_records", "fir_records", "case_records"):
        res = db.table(table).select("station_id").eq("person_id", person_id).execute()
        for row in res.data or []:
            if row.get("station_id"):
                stations.add(row["station_id"])
    return stations


def verify_person_access(db: Client, user: AuthContext, person_id: str) -> Set[str]:
    person_stations = get_person_accessible_station_ids(db, person_id)
    if not person_stations:
        raise HTTPException(
            status_code=status.HTTP_404_NOT_FOUND,
            detail="Person record not found.",
        )
    if user.is_super_admin:
        return person_stations
    if not (user.station_ids & person_stations):
        raise HTTPException(
            status_code=status.HTTP_403_FORBIDDEN,
            detail="Access denied: This person record belongs to an unauthorized police station.",
        )
    return person_stations


def sanitize_filename(name: str) -> str:
    cleaned = re.sub(r"[^a-zA-Z0-9._-]", "_", name or "upload.bin")
    return cleaned[:120]


async def validate_upload(
    file: UploadFile, *, allowed_mimes: Set[str], max_bytes: int
) -> bytes:
    if not file.content_type or file.content_type not in allowed_mimes:
        raise HTTPException(
            status_code=status.HTTP_400_BAD_REQUEST,
            detail=f"Unsupported file type '{file.content_type}'. Allowed: {', '.join(sorted(allowed_mimes))}.",
        )
    content = await file.read()
    if not content:
        raise HTTPException(
            status_code=status.HTTP_400_BAD_REQUEST,
            detail="Uploaded file is empty.",
        )
    if len(content) > max_bytes:
        raise HTTPException(
            status_code=status.HTTP_413_REQUEST_ENTITY_TOO_LARGE,
            detail=f"File exceeds maximum allowed size of {max_bytes // (1024 * 1024)} MB.",
        )
    return content
