from functools import lru_cache
from fastapi import HTTPException, status
from supabase import Client, create_client
from app.config import get_settings


@lru_cache
def _create_admin_client(url: str, key: str) -> Client:
    return create_client(url, key)


def get_supabase_admin() -> Client:
    """Returns the Supabase service-role client for authorized backend operations."""
    settings = get_settings()
    if not settings.is_supabase_configured:
        raise HTTPException(
            status_code=status.HTTP_503_SERVICE_UNAVAILABLE,
            detail=(
                "Database is not configured or unavailable. Set SUPABASE_URL, "
                "SUPABASE_ANON_KEY, and SUPABASE_SERVICE_ROLE_KEY in backend/.env."
            ),
        )
    try:
        return _create_admin_client(
            settings.supabase_url, settings.supabase_service_role_key
        )
    except Exception as exc:
        raise HTTPException(
            status_code=status.HTTP_503_SERVICE_UNAVAILABLE,
            detail=f"Unable to connect to centralized database: {exc}",
        ) from exc
