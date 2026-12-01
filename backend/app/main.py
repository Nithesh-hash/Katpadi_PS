from datetime import datetime, timezone
from fastapi import FastAPI, Request
from fastapi.middleware.cors import CORSMiddleware
from app.config import get_settings
from app.routers import (
    admin_router,
    auth_router,
    records_router,
    reports_router,
    verification_alerts_router,
)
from app.supabase_client import get_supabase_admin

settings = get_settings()

app = FastAPI(
    title="Centralized Police Record Management & Visitor Verification API",
    version="1.0.0",
    description=(
        "Secure multi-station backend for Central Admin Website and Police Officials PWA. "
        "Authorized manual lookup only; no automated facial recognition."
    ),
)

app.add_middleware(
    CORSMiddleware,
    allow_origins=settings.cors_origin_list,
    allow_credentials=True,
    allow_methods=["*"],
    allow_headers=["*"],
)


@app.middleware("http")
async def add_private_network_access_header(request: Request, call_next):
    response = await call_next(request)
    if request.headers.get("access-control-request-private-network") == "true":
        response.headers["Access-Control-Allow-Private-Network"] = "true"
    return response

app.include_router(auth_router.router)
app.include_router(admin_router.router)
app.include_router(records_router.router)
app.include_router(verification_alerts_router.router)
app.include_router(reports_router.router)


@app.get("/health", tags=["System"])
def health_check():
    db_connected = False
    db_detail = "Not configured"
    if settings.is_supabase_configured:
        try:
            db = get_supabase_admin()
            db.table("police_stations").select("id").limit(1).execute()
            db_connected = True
            db_detail = "Connected"
        except Exception as exc:
            db_detail = f"Unavailable: {exc}"

    return {
        "status": "ok",
        "service": "police-record-system-backend",
        "environment": settings.environment,
        "supabase_configured": settings.is_supabase_configured,
        "database_connected": db_connected,
        "database_detail": db_detail,
        "localhost_notification_simulation": settings.localhost_notification_simulation,
        "timestamp": datetime.now(timezone.utc).isoformat(),
    }
