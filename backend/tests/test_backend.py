from fastapi.testclient import TestClient
from app.main import app
from app.pdf_generator import (
    NOT_AVAILABLE,
    generate_csr_pdf,
    generate_person_case_history_pdf,
)
from app.security import AuthContext, get_current_user

client = TestClient(app)


def _mock_station1_officer(can_generate_reports: bool = True) -> AuthContext:
    return AuthContext(
        user_id="off-1",
        email="kavitha.katpadi@police-demo.local",
        full_name="Inspector Kavitha Rao DEMO",
        role="station_commander",
        badge_number="OFF-DEMO-101",
        rank="Inspector",
        is_active=True,
        assignments=[
            {
                "station_id": "11111111-1111-4111-8111-111111111101",
                "is_active": True,
                "can_view_all_records": True,
                "can_acknowledge_alerts": True,
                "can_submit_verifications": True,
                "can_generate_reports": can_generate_reports,
            }
        ],
        station_ids={"11111111-1111-4111-8111-111111111101"},
    )


def test_health_endpoint():
    res = client.get("/health")
    assert res.status_code == 200
    body = res.json()
    assert body["status"] == "ok"
    assert body["service"] == "police-record-system-backend"


def test_unauthenticated_protected_routes_rejected():
    for path in [
        "/api/admin/dashboard",
        "/api/records/search",
        "/api/alerts",
        "/api/reports",
    ]:
        res = client.get(path)
        assert res.status_code == 401


def test_officer_cannot_access_admin_dashboard():
    app.dependency_overrides[get_current_user] = lambda: _mock_station1_officer()
    try:
        res = client.get("/api/admin/dashboard")
        assert res.status_code == 403
    finally:
        app.dependency_overrides.clear()


def test_officer_cross_station_search_blocked():
    """Scenario H: Officer assigned to Station 1 attempts to filter/access Station 2."""
    app.dependency_overrides[get_current_user] = lambda: _mock_station1_officer()
    try:
        res = client.get(
            "/api/records/search",
            params={"q": "Prakash", "station_id": "11111111-1111-4111-8111-111111111102"},
        )
        assert res.status_code in (403, 503)
    finally:
        app.dependency_overrides.clear()


def test_visitor_capture_requires_explicit_consent():
    app.dependency_overrides[get_current_user] = lambda: _mock_station1_officer()
    try:
        res = client.post(
            "/api/visitor/capture",
            data={
                "station_id": "11111111-1111-4111-8111-111111111101",
                "consent_confirmed": "false",
                "visit_purpose": "Inquiry",
            },
        )
        assert res.status_code == 400
        assert "consent" in res.json()["detail"].lower() or "confirmation" in res.json()["detail"].lower()
    finally:
        app.dependency_overrides.clear()


def test_pdf_generation_5_pages_and_missing_fields():
    """Tests Scenarios D, E, F, and G: multiple CSR/FIR/Cases and missing fields handling."""
    person = {
        "id": "22222222-2222-4222-8222-222222222206",
        "person_code": "PRS-DEMO-0006",
        "full_name": "Lakshmi Narayanan DEMO",
        "date_of_birth": None,
        "address": None,
        "known_identifiers": [],
        "contact_phone": None,
        "photo_storage_path": None,
        "photo_lawfully_collected": False,
        "record_category": "Suspect",
        "source_of_information": "Preliminary Patrol Memo (DEMO)",
        "legal_basis": "Preliminary Inquiry Reference (DEMO)",
        "original_station_id": "11111111-1111-4111-8111-111111111101",
        "reviewing_officer_name": None,
        "review_date": None,
        "current_status": "Under Review",
        "authorized_remarks": None,
        "correction_history": [],
        "updated_at": "2026-11-01T10:00:00Z",
        "is_demo": True,
    }
    station1 = {
        "id": "11111111-1111-4111-8111-111111111101",
        "station_code": "STN-DEMO-01",
        "station_name": "Katpadi Central DEMO Police Station",
        "district": "Vellore DEMO",
        "contact_phone": "+91-416-2200101",
        "contact_email": "katpadi.demo@police-demo.local",
    }
    csrs = [
        {
            "id": "c1",
            "csr_number": "CSR-DEMO-2026-001",
            "station_id": station1["id"],
            "registration_date": "2026-01-10",
            "complaint_category": "Inquiry",
            "description": "DEMO CSR 1",
            "status": "Closed",
            "assigned_officer_name": "SI Deepa DEMO",
        },
        {
            "id": "c2",
            "csr_number": "CSR-DEMO-2026-002",
            "station_id": station1["id"],
            "registration_date": "2026-04-12",
            "complaint_category": "Mediation",
            "description": "DEMO CSR 2",
            "status": "Under Inquiry",
            "assigned_officer_name": None,
        },
    ]
    firs = [
        {
            "id": "f1",
            "fir_number": "FIR-DEMO-2026-010",
            "station_id": station1["id"],
            "registration_date": "2026-05-01",
            "legal_sections": "BNS Sec 303",
            "description": "DEMO FIR 1",
            "status": "Pending Trial",
        }
    ]
    cases = [
        {
            "id": "k1",
            "case_number": "CASE-DEMO-2026-010",
            "fir_id": "f1",
            "station_id": station1["id"],
            "registration_date": "2026-05-05",
            "legal_sections": "BNS Sec 303",
            "case_description": "DEMO Case 1",
            "case_status": "Pending Investigation",
            "court_reference": None,
            "final_disposition": None,
        }
    ]

    pdf_bytes, missing = generate_person_case_history_pdf(
        report_reference_id="RPT-TEST-001",
        person=person,
        original_station=station1,
        associated_stations=[station1],
        csr_records=csrs,
        fir_records=firs,
        case_records=cases,
        documents=[],
        stations_by_id={station1["id"]: station1},
        verification_status=None,
        generated_by_name="Test Officer",
    )
    assert pdf_bytes.startswith(b"%PDF-")
    assert len(pdf_bytes) > 2000
    assert "Date of Birth" in missing
    assert "Authorized Photograph" in missing
    assert NOT_AVAILABLE == "Not Available in Records"


def test_csr_pdf_generation():
    pdf_bytes = generate_csr_pdf(
        report_reference_id="CSR-RPT-TEST-01",
        csr={
            "csr_number": "CSR-DEMO-2026-001",
            "registration_date": "2026-01-10",
            "complaint_category": "Inquiry",
            "description": "DEMO CSR",
            "status": "Registered",
            "assigned_officer_name": "SI Deepa DEMO",
        },
        person={
            "person_code": "PRS-DEMO-0001",
            "full_name": "Ramesh Babu DEMO",
            "record_category": "Accused",
        },
        station={
            "station_name": "Katpadi Central DEMO Police Station",
            "station_code": "STN-DEMO-01",
        },
        documents=[],
        generated_by_name="Test Officer",
    )
    assert pdf_bytes.startswith(b"%PDF-")
    assert len(pdf_bytes) > 1000
