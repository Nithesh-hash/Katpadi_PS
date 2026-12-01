from datetime import date, datetime
from typing import Any, Dict, List, Literal, Optional
from pydantic import BaseModel, EmailStr, Field, field_validator


RecordCategory = Literal[
    "Convicted", "Accused", "Suspect", "Complainant", "Witness", "Other"
]
RecordStatus = Literal["Active", "Under Review", "Corrected", "Archived"]
CSRStatus = Literal[
    "Registered", "Under Inquiry", "Converted to FIR", "Closed", "Archived"
]
FIRStatus = Literal[
    "Registered",
    "Under Investigation",
    "Chargesheet Filed",
    "Pending Trial",
    "Disposed",
    "Closed",
    "Acquitted",
    "Convicted",
]
CaseStatus = Literal[
    "Pending Investigation",
    "Chargesheet Filed",
    "Trial Ongoing",
    "Pending Judgment",
    "Disposed",
    "Closed",
    "Acquitted",
    "Convicted",
]
AlertStatus = Literal[
    "New", "Acknowledged", "Under Review", "Verified", "Rejected", "Closed"
]
VerificationStatus = Literal[
    "Pending", "Verified Match", "Mismatch", "Inconclusive", "Escalated"
]


class KnownIdentifier(BaseModel):
    type: str = Field(..., min_length=2, max_length=60)
    value: str = Field(..., min_length=2, max_length=120)


# ----------------------------------------------------------------------------
# Stations & Officials
# ----------------------------------------------------------------------------
class StationCreate(BaseModel):
    station_code: str = Field(..., min_length=3, max_length=40)
    station_name: str = Field(..., min_length=3, max_length=160)
    district: str = Field(..., min_length=2, max_length=100)
    state: str = Field(default="Tamil Nadu", min_length=2, max_length=100)
    address: Optional[str] = Field(default=None, max_length=300)
    contact_phone: Optional[str] = Field(default=None, max_length=40)
    contact_email: Optional[str] = Field(default=None, max_length=120)
    is_demo: bool = False


class StationUpdate(BaseModel):
    station_name: Optional[str] = Field(default=None, min_length=3, max_length=160)
    district: Optional[str] = Field(default=None, min_length=2, max_length=100)
    state: Optional[str] = Field(default=None, min_length=2, max_length=100)
    address: Optional[str] = Field(default=None, max_length=300)
    contact_phone: Optional[str] = Field(default=None, max_length=40)
    contact_email: Optional[str] = Field(default=None, max_length=120)
    is_active: Optional[bool] = None


class OfficialCreate(BaseModel):
    email: EmailStr
    password: str = Field(..., min_length=8, max_length=128)
    full_name: str = Field(..., min_length=2, max_length=150)
    role: Literal["station_commander", "officer"] = "officer"
    badge_number: str = Field(..., min_length=3, max_length=60)
    rank: str = Field(..., min_length=2, max_length=80)
    phone: Optional[str] = Field(default=None, max_length=40)
    station_id: str
    role_at_station: Literal[
        "Station Commander",
        "Investigating Officer",
        "Duty Officer",
        "Verification Officer",
        "Assigned Officer",
    ] = "Assigned Officer"
    can_view_all_records: bool = True
    can_acknowledge_alerts: bool = True
    can_submit_verifications: bool = True
    can_generate_reports: bool = True
    is_demo: bool = False


class OfficialUpdate(BaseModel):
    full_name: Optional[str] = Field(default=None, min_length=2, max_length=150)
    role: Optional[Literal["station_commander", "officer"]] = None
    rank: Optional[str] = Field(default=None, min_length=2, max_length=80)
    phone: Optional[str] = Field(default=None, max_length=40)
    is_active: Optional[bool] = None


class StationAssignmentUpsert(BaseModel):
    station_id: str
    role_at_station: Literal[
        "Station Commander",
        "Investigating Officer",
        "Duty Officer",
        "Verification Officer",
        "Assigned Officer",
    ] = "Assigned Officer"
    can_view_all_records: bool = True
    can_acknowledge_alerts: bool = True
    can_submit_verifications: bool = True
    can_generate_reports: bool = True
    is_primary: bool = False
    is_active: bool = True


# ----------------------------------------------------------------------------
# Person Records
# ----------------------------------------------------------------------------
class PersonRecordCreate(BaseModel):
    person_code: Optional[str] = Field(default=None, max_length=60)
    full_name: str = Field(..., min_length=2, max_length=180)
    date_of_birth: Optional[date] = None
    gender: Optional[Literal["Male", "Female", "Other", "Not Disclosed"]] = "Not Disclosed"
    address: Optional[str] = Field(default=None, max_length=400)
    known_identifiers: List[KnownIdentifier] = Field(default_factory=list)
    contact_phone: Optional[str] = Field(default=None, max_length=40)
    contact_email: Optional[str] = Field(default=None, max_length=120)
    photo_lawfully_collected: bool = False
    record_category: RecordCategory
    source_of_information: str = Field(..., min_length=2, max_length=250)
    legal_basis: str = Field(..., min_length=2, max_length=300)
    original_station_id: str
    reviewing_officer_name: Optional[str] = Field(default=None, max_length=150)
    review_date: Optional[date] = None
    current_status: RecordStatus = "Active"
    authorized_remarks: Optional[str] = Field(default=None, max_length=1000)
    is_demo: bool = False


class PersonRecordUpdate(BaseModel):
    full_name: Optional[str] = Field(default=None, min_length=2, max_length=180)
    date_of_birth: Optional[date] = None
    gender: Optional[Literal["Male", "Female", "Other", "Not Disclosed"]] = None
    address: Optional[str] = Field(default=None, max_length=400)
    known_identifiers: Optional[List[KnownIdentifier]] = None
    contact_phone: Optional[str] = Field(default=None, max_length=40)
    contact_email: Optional[str] = Field(default=None, max_length=120)
    photo_lawfully_collected: Optional[bool] = None
    record_category: Optional[RecordCategory] = None
    source_of_information: Optional[str] = Field(default=None, min_length=2, max_length=250)
    legal_basis: Optional[str] = Field(default=None, min_length=2, max_length=300)
    reviewing_officer_name: Optional[str] = Field(default=None, max_length=150)
    review_date: Optional[date] = None
    current_status: Optional[RecordStatus] = None
    authorized_remarks: Optional[str] = Field(default=None, max_length=1000)
    correction_reason: str = Field(..., min_length=5, max_length=400)


# ----------------------------------------------------------------------------
# CSR, FIR, and Case Records
# ----------------------------------------------------------------------------
class CSRCreate(BaseModel):
    csr_number: str = Field(..., min_length=3, max_length=80)
    person_id: str
    station_id: str
    registration_date: date
    description: str = Field(..., min_length=5, max_length=2000)
    complaint_category: str = Field(..., min_length=2, max_length=120)
    assigned_officer_id: Optional[str] = None
    assigned_officer_name: Optional[str] = Field(default=None, max_length=150)
    status: CSRStatus = "Registered"
    is_demo: bool = False


class CSRUpdate(BaseModel):
    description: Optional[str] = Field(default=None, min_length=5, max_length=2000)
    complaint_category: Optional[str] = Field(default=None, min_length=2, max_length=120)
    assigned_officer_id: Optional[str] = None
    assigned_officer_name: Optional[str] = Field(default=None, max_length=150)
    status: Optional[CSRStatus] = None
    reason: str = Field(..., min_length=3, max_length=300)


class FIRCreate(BaseModel):
    fir_number: str = Field(..., min_length=3, max_length=80)
    csr_id: Optional[str] = None
    person_id: str
    station_id: str
    registration_date: date
    legal_sections: str = Field(..., min_length=2, max_length=300)
    description: str = Field(..., min_length=5, max_length=2500)
    investigating_officer_id: Optional[str] = None
    investigating_officer_name: Optional[str] = Field(default=None, max_length=150)
    status: FIRStatus = "Registered"
    is_demo: bool = False


class FIRUpdate(BaseModel):
    legal_sections: Optional[str] = Field(default=None, min_length=2, max_length=300)
    description: Optional[str] = Field(default=None, min_length=5, max_length=2500)
    investigating_officer_name: Optional[str] = Field(default=None, max_length=150)
    status: Optional[FIRStatus] = None
    reason: str = Field(..., min_length=3, max_length=300)


class CaseCreate(BaseModel):
    case_number: str = Field(..., min_length=3, max_length=80)
    fir_id: Optional[str] = None
    csr_id: Optional[str] = None
    person_id: str
    associated_person_ids: List[str] = Field(default_factory=list)
    station_id: str
    registration_date: date
    legal_sections: str = Field(..., min_length=2, max_length=300)
    case_description: str = Field(..., min_length=5, max_length=2500)
    investigating_officer_id: Optional[str] = None
    investigating_officer_name: Optional[str] = Field(default=None, max_length=150)
    case_status: CaseStatus = "Pending Investigation"
    court_reference: Optional[str] = Field(default=None, max_length=200)
    final_disposition: Optional[str] = Field(default=None, max_length=300)
    remarks: Optional[str] = Field(default=None, max_length=1000)
    is_demo: bool = False


class CaseUpdate(BaseModel):
    legal_sections: Optional[str] = Field(default=None, min_length=2, max_length=300)
    case_description: Optional[str] = Field(default=None, min_length=5, max_length=2500)
    investigating_officer_name: Optional[str] = Field(default=None, max_length=150)
    case_status: Optional[CaseStatus] = None
    court_reference: Optional[str] = Field(default=None, max_length=200)
    final_disposition: Optional[str] = Field(default=None, max_length=300)
    remarks: Optional[str] = Field(default=None, max_length=1000)
    reason: str = Field(..., min_length=3, max_length=300)


# ----------------------------------------------------------------------------
# Visitor Capture, Verification & Alerts
# ----------------------------------------------------------------------------
class VerificationRequestCreate(BaseModel):
    visitor_event_id: Optional[str] = None
    person_id: str
    station_id: str
    csr_id: Optional[str] = None
    fir_id: Optional[str] = None
    identity_verified_manually: bool = False
    verification_status: VerificationStatus = "Pending"
    officer_notes: Optional[str] = Field(default=None, max_length=1000)

    @field_validator("officer_notes")
    @classmethod
    def clean_notes(cls, v: Optional[str]) -> Optional[str]:
        return v.strip() if v else v


class VerificationDecisionUpdate(BaseModel):
    verification_status: VerificationStatus
    identity_verified_manually: bool
    officer_notes: str = Field(..., min_length=3, max_length=1000)


class AlertAcknowledgePayload(BaseModel):
    status: AlertStatus = "Acknowledged"
    note: Optional[str] = Field(default=None, max_length=500)


# ----------------------------------------------------------------------------
# Notifications
# ----------------------------------------------------------------------------
class PushSubscriptionPayload(BaseModel):
    station_id: Optional[str] = None
    endpoint: str = Field(..., min_length=5, max_length=1000)
    p256dh_key: Optional[str] = Field(default=None, max_length=500)
    auth_key: Optional[str] = Field(default=None, max_length=500)
    device_label: Optional[str] = Field(default="Official Browser Device", max_length=150)
    user_agent: Optional[str] = Field(default=None, max_length=400)
    is_simulation: bool = False


class SimulationAlertPayload(BaseModel):
    station_id: str
    person_id: Optional[str] = None
    reference_label: str = Field(default="CSR-DEMO-SIM-001", max_length=120)
    associated_case_count: int = Field(default=1, ge=0, le=999)


class AuditLoginPayload(BaseModel):
    app_name: Literal["admin-web", "officials-pwa"]
    metadata: Dict[str, Any] = Field(default_factory=dict)
