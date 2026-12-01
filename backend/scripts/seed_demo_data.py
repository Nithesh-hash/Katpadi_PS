"""
Idempotent Demo Provisioning Script
Creates:
- 1 Fictional DEMO Super Administrator
- 5 Fictional DEMO Police Officials assigned across the 3 DEMO stations
- Alert recipient rows for existing DEMO alerts
- 1 Sample 5-page Case History PDF uploaded to private 'generated-reports' bucket

Run from backend/:
    .\venv\Scripts\Activate.ps1
    python scripts/seed_demo_data.py
"""

import os
import sys
from datetime import datetime, timezone
from pathlib import Path

sys.path.insert(0, str(Path(__file__).resolve().parents[1]))

from dotenv import load_dotenv
from supabase import create_client
from app.pdf_generator import generate_person_case_history_pdf

load_dotenv()

SUPABASE_URL = os.getenv("SUPABASE_URL", "")
SUPABASE_SERVICE_ROLE_KEY = os.getenv("SUPABASE_SERVICE_ROLE_KEY", "")

if not SUPABASE_URL or not SUPABASE_SERVICE_ROLE_KEY:
    print("ERROR: Set SUPABASE_URL and SUPABASE_SERVICE_ROLE_KEY in backend/.env first.")
    sys.exit(1)

db = create_client(SUPABASE_URL, SUPABASE_SERVICE_ROLE_KEY)

STATION_1 = "11111111-1111-4111-8111-111111111101"  # Katpadi Central DEMO
STATION_2 = "11111111-1111-4111-8111-111111111102"  # Vellore North DEMO
STATION_3 = "11111111-1111-4111-8111-111111111103"  # Gudiyatham West DEMO

DEMO_PASSWORD = os.getenv("DEMO_USER_PASSWORD", "DemoPolice#2026!")

DEMO_ACCOUNTS = [
    {
        "email": "admin.demo@police-demo.local",
        "full_name": "Super Administrator DEMO",
        "role": "super_admin",
        "badge_number": "ADM-DEMO-001",
        "rank": "Central Systems Administrator (DEMO)",
        "phone": "+91-90000-00001",
        "assignments": [],
    },
    {
        "email": "kavitha.katpadi@police-demo.local",
        "full_name": "Inspector Kavitha Rao DEMO",
        "role": "station_commander",
        "badge_number": "OFF-DEMO-101",
        "rank": "Inspector of Police (DEMO)",
        "phone": "+91-90000-00101",
        "assignments": [
            {
                "station_id": STATION_1,
                "role_at_station": "Station Commander",
                "is_primary": True,
                "can_view_all_records": True,
                "can_acknowledge_alerts": True,
                "can_submit_verifications": True,
                "can_generate_reports": True,
            }
        ],
    },
    {
        "email": "deepa.katpadi@police-demo.local",
        "full_name": "SI Deepa Sundar DEMO",
        "role": "officer",
        "badge_number": "OFF-DEMO-102",
        "rank": "Sub-Inspector (DEMO)",
        "phone": "+91-90000-00102",
        "assignments": [
            {
                "station_id": STATION_1,
                "role_at_station": "Verification Officer",
                "is_primary": True,
                "can_view_all_records": True,
                "can_acknowledge_alerts": True,
                "can_submit_verifications": True,
                "can_generate_reports": True,
            }
        ],
    },
    {
        "email": "manoj.vellore@police-demo.local",
        "full_name": "SI Manoj Kumar DEMO",
        "role": "station_commander",
        "badge_number": "OFF-DEMO-201",
        "rank": "Sub-Inspector (DEMO)",
        "phone": "+91-90000-00201",
        "assignments": [
            {
                "station_id": STATION_2,
                "role_at_station": "Station Commander",
                "is_primary": True,
                "can_view_all_records": True,
                "can_acknowledge_alerts": True,
                "can_submit_verifications": True,
                "can_generate_reports": True,
            }
        ],
    },
    {
        "email": "arun.gudiyatham@police-demo.local",
        "full_name": "Inspector Arunachalam DEMO",
        "role": "station_commander",
        "badge_number": "OFF-DEMO-301",
        "rank": "Inspector of Police (DEMO)",
        "phone": "+91-90000-00301",
        "assignments": [
            {
                "station_id": STATION_3,
                "role_at_station": "Station Commander",
                "is_primary": True,
                "can_view_all_records": True,
                "can_acknowledge_alerts": True,
                "can_submit_verifications": True,
                "can_generate_reports": True,
            }
        ],
    },
    {
        "email": "raghav.vellore@police-demo.local",
        "full_name": "HC Raghavendra Nair DEMO",
        "role": "officer",
        "badge_number": "OFF-DEMO-202",
        "rank": "Head Constable (DEMO)",
        "phone": "+91-90000-00202",
        "assignments": [
            {
                "station_id": STATION_2,
                "role_at_station": "Duty Officer",
                "is_primary": True,
                "can_view_all_records": True,
                "can_acknowledge_alerts": True,
                "can_submit_verifications": True,
                "can_generate_reports": False,
            }
        ],
    },
]


def ensure_user(acc):
    existing_users = db.auth.admin.list_users()
    found = next((u for u in existing_users if u.email == acc["email"]), None)
    if found:
        uid = found.id
    else:
        created = db.auth.admin.create_user(
            {
                "email": acc["email"],
                "password": DEMO_PASSWORD,
                "email_confirm": True,
                "user_metadata": {
                    "full_name": acc["full_name"],
                    "role": acc["role"],
                },
            }
        )
        uid = created.user.id

    db.table("profiles").upsert(
        {
            "id": uid,
            "email": acc["email"],
            "full_name": acc["full_name"],
            "role": acc["role"],
            "badge_number": acc["badge_number"],
            "rank": acc["rank"],
            "phone": acc["phone"],
            "is_active": True,
            "is_demo": True,
        }
    ).execute()

    for assign in acc["assignments"]:
        db.table("station_user_assignments").upsert(
            {
                "user_id": uid,
                **assign,
                "is_active": True,
            },
            on_conflict="user_id,station_id",
        ).execute()
    return uid


def main():
    print("Provisioning DEMO Auth users & profiles...")
    user_ids = {}
    for acc in DEMO_ACCOUNTS:
        uid = ensure_user(acc)
        user_ids[acc["email"]] = uid
        print(f"  [OK] {acc['role']:18s} | {acc['email']} | password: {DEMO_PASSWORD}")

    # Link DEMO alerts to station officials in alert_recipients
    alerts = db.table("alerts").select("*").eq("is_demo", True).execute().data or []
    for alert in alerts:
        assigns = (
            db.table("station_user_assignments")
            .select("user_id")
            .eq("station_id", alert["station_id"])
            .eq("is_active", True)
            .execute()
        ).data or []
        for a in assigns:
            db.table("alert_recipients").upsert(
                {
                    "alert_id": alert["id"],
                    "user_id": a["user_id"],
                    "station_id": alert["station_id"],
                    "is_read": False,
                    "delivery_channel": "LOCALHOST_SIMULATION",
                    "delivery_status": "SIMULATED",
                },
                on_conflict="alert_id,user_id",
            ).execute()

    # Generate 1 sample 5-page PDF for PRS-DEMO-0001
    person_id = "22222222-2222-4222-8222-222222222201"
    p_res = db.table("person_records").select("*").eq("id", person_id).limit(1).execute()
    if p_res.data:
        person = p_res.data[0]
        stations = db.table("police_stations").select("*").execute().data or []
        stations_by_id = {s["id"]: s for s in stations}
        csrs = db.table("csr_records").select("*").eq("person_id", person_id).execute().data or []
        firs = db.table("fir_records").select("*").eq("person_id", person_id).execute().data or []
        cases = db.table("case_records").select("*").eq("person_id", person_id).execute().data or []
        report_ref = "RPT-DEMO-SAMPLE-0001"
        pdf_bytes, missing = generate_person_case_history_pdf(
            report_reference_id=report_ref,
            person=person,
            original_station=stations_by_id.get(person["original_station_id"]),
            associated_stations=[stations_by_id[s] for s in stations_by_id if s in {STATION_1, STATION_2}],
            csr_records=csrs,
            fir_records=firs,
            case_records=cases,
            documents=[],
            stations_by_id=stations_by_id,
            verification_status="Pending",
            generated_by_name="Super Administrator DEMO (ADM-DEMO-001)",
        )
        storage_path = f"{person_id}/{report_ref}.pdf"
        try:
            db.storage.from_("generated-reports").upload(
                storage_path,
                pdf_bytes,
                {"content-type": "application/pdf", "upsert": "true"},
            )
        except Exception:
            pass
        admin_id = user_ids["admin.demo@police-demo.local"]
        db.table("generated_reports").upsert(
            {
                "report_reference_id": report_ref,
                "report_type": "PERSON_CASE_HISTORY",
                "person_id": person_id,
                "station_id": STATION_1,
                "generated_by": admin_id,
                "storage_bucket": "generated-reports",
                "storage_path": storage_path,
                "file_size_bytes": len(pdf_bytes),
                "missing_fields_noted": missing,
                "is_demo": True,
                "generated_at": datetime.now(timezone.utc).isoformat(),
            },
            on_conflict="report_reference_id",
        ).execute()
        print(f"  [OK] Sample 5-page PDF uploaded: {report_ref}")

    print("\nDEMO setup complete.")


if __name__ == "__main__":
    main()
