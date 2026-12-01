-- ============================================================================
-- CENTRALIZED POLICE RECORD MANAGEMENT AND VISITOR VERIFICATION SYSTEM
-- Migration 001: Initial Schema (15 Core Tables, Indexes, Triggers, Storage)
-- ============================================================================

CREATE EXTENSION IF NOT EXISTS "pgcrypto";
CREATE EXTENSION IF NOT EXISTS "pg_trgm";

-- ----------------------------------------------------------------------------
-- Helper Function: Auto-update updated_at timestamp
-- ----------------------------------------------------------------------------
CREATE OR REPLACE FUNCTION public.set_updated_at()
RETURNS TRIGGER AS $$
BEGIN
    NEW.updated_at = NOW();
    RETURN NEW;
END;
$$ LANGUAGE plpgsql;

-- ----------------------------------------------------------------------------
-- 1. profiles
-- ----------------------------------------------------------------------------
CREATE TABLE IF NOT EXISTS public.profiles (
    id UUID PRIMARY KEY REFERENCES auth.users(id) ON DELETE CASCADE,
    email TEXT NOT NULL UNIQUE,
    full_name TEXT NOT NULL,
    role TEXT NOT NULL CHECK (role IN ('super_admin', 'station_commander', 'officer')),
    badge_number TEXT UNIQUE,
    rank TEXT,
    phone TEXT,
    is_active BOOLEAN NOT NULL DEFAULT TRUE,
    is_demo BOOLEAN NOT NULL DEFAULT FALSE,
    last_login_at TIMESTAMPTZ,
    created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
    updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE INDEX IF NOT EXISTS idx_profiles_role ON public.profiles(role);
CREATE INDEX IF NOT EXISTS idx_profiles_is_active ON public.profiles(is_active);

CREATE TRIGGER trg_profiles_updated_at
    BEFORE UPDATE ON public.profiles
    FOR EACH ROW EXECUTE FUNCTION public.set_updated_at();

-- ----------------------------------------------------------------------------
-- 2. police_stations
-- ----------------------------------------------------------------------------
CREATE TABLE IF NOT EXISTS public.police_stations (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    station_code TEXT NOT NULL UNIQUE,
    station_name TEXT NOT NULL,
    district TEXT NOT NULL,
    state TEXT NOT NULL DEFAULT 'Tamil Nadu',
    address TEXT,
    contact_phone TEXT,
    contact_email TEXT,
    is_active BOOLEAN NOT NULL DEFAULT TRUE,
    is_demo BOOLEAN NOT NULL DEFAULT FALSE,
    created_by UUID REFERENCES public.profiles(id),
    created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
    updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE INDEX IF NOT EXISTS idx_police_stations_district ON public.police_stations(district);
CREATE INDEX IF NOT EXISTS idx_police_stations_active ON public.police_stations(is_active);

CREATE TRIGGER trg_police_stations_updated_at
    BEFORE UPDATE ON public.police_stations
    FOR EACH ROW EXECUTE FUNCTION public.set_updated_at();

-- ----------------------------------------------------------------------------
-- 3. station_user_assignments
-- ----------------------------------------------------------------------------
CREATE TABLE IF NOT EXISTS public.station_user_assignments (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    user_id UUID NOT NULL REFERENCES public.profiles(id) ON DELETE CASCADE,
    station_id UUID NOT NULL REFERENCES public.police_stations(id) ON DELETE CASCADE,
    role_at_station TEXT NOT NULL DEFAULT 'Assigned Officer'
        CHECK (role_at_station IN ('Station Commander', 'Investigating Officer', 'Duty Officer', 'Verification Officer', 'Assigned Officer')),
    can_view_all_records BOOLEAN NOT NULL DEFAULT TRUE,
    can_acknowledge_alerts BOOLEAN NOT NULL DEFAULT TRUE,
    can_submit_verifications BOOLEAN NOT NULL DEFAULT TRUE,
    can_generate_reports BOOLEAN NOT NULL DEFAULT TRUE,
    is_primary BOOLEAN NOT NULL DEFAULT FALSE,
    is_active BOOLEAN NOT NULL DEFAULT TRUE,
    assigned_by UUID REFERENCES public.profiles(id),
    created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
    updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
    UNIQUE (user_id, station_id)
);

CREATE INDEX IF NOT EXISTS idx_sua_user_id ON public.station_user_assignments(user_id);
CREATE INDEX IF NOT EXISTS idx_sua_station_id ON public.station_user_assignments(station_id);

CREATE TRIGGER trg_sua_updated_at
    BEFORE UPDATE ON public.station_user_assignments
    FOR EACH ROW EXECUTE FUNCTION public.set_updated_at();

-- ----------------------------------------------------------------------------
-- 4. person_records
-- ----------------------------------------------------------------------------
CREATE TABLE IF NOT EXISTS public.person_records (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    person_code TEXT NOT NULL UNIQUE,
    full_name TEXT NOT NULL,
    date_of_birth DATE,
    gender TEXT CHECK (gender IN ('Male', 'Female', 'Other', 'Not Disclosed')),
    address TEXT,
    known_identifiers JSONB NOT NULL DEFAULT '[]'::jsonb,
    contact_phone TEXT,
    contact_email TEXT,
    photo_storage_path TEXT,
    photo_lawfully_collected BOOLEAN NOT NULL DEFAULT FALSE,
    record_category TEXT NOT NULL
        CHECK (record_category IN ('Convicted', 'Accused', 'Suspect', 'Complainant', 'Witness', 'Other')),
    source_of_information TEXT NOT NULL,
    legal_basis TEXT NOT NULL,
    original_station_id UUID NOT NULL REFERENCES public.police_stations(id),
    reviewing_officer_id UUID REFERENCES public.profiles(id),
    reviewing_officer_name TEXT,
    review_date DATE,
    current_status TEXT NOT NULL DEFAULT 'Active'
        CHECK (current_status IN ('Active', 'Under Review', 'Corrected', 'Archived')),
    authorized_remarks TEXT,
    correction_history JSONB NOT NULL DEFAULT '[]'::jsonb,
    is_demo BOOLEAN NOT NULL DEFAULT FALSE,
    search_vector TSVECTOR,
    created_by UUID REFERENCES public.profiles(id),
    created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
    updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE INDEX IF NOT EXISTS idx_person_records_code ON public.person_records(person_code);
CREATE INDEX IF NOT EXISTS idx_person_records_name_trgm ON public.person_records USING GIN (full_name gin_trgm_ops);
CREATE INDEX IF NOT EXISTS idx_person_records_search ON public.person_records USING GIN (search_vector);
CREATE INDEX IF NOT EXISTS idx_person_records_station ON public.person_records(original_station_id);
CREATE INDEX IF NOT EXISTS idx_person_records_category ON public.person_records(record_category);
CREATE INDEX IF NOT EXISTS idx_person_records_status ON public.person_records(current_status);
CREATE INDEX IF NOT EXISTS idx_person_records_identifiers ON public.person_records USING GIN (known_identifiers);

CREATE OR REPLACE FUNCTION public.update_person_search_vector()
RETURNS TRIGGER AS $$
BEGIN
    NEW.search_vector :=
        setweight(to_tsvector('english', COALESCE(NEW.person_code, '')), 'A') ||
        setweight(to_tsvector('english', COALESCE(NEW.full_name, '')), 'A') ||
        setweight(to_tsvector('english', COALESCE(NEW.known_identifiers::text, '')), 'B') ||
        setweight(to_tsvector('english', COALESCE(NEW.address, '')), 'C') ||
        setweight(to_tsvector('english', COALESCE(NEW.record_category, '')), 'C');
    RETURN NEW;
END;
$$ LANGUAGE plpgsql;

CREATE TRIGGER trg_person_search_vector
    BEFORE INSERT OR UPDATE ON public.person_records
    FOR EACH ROW EXECUTE FUNCTION public.update_person_search_vector();

CREATE TRIGGER trg_person_records_updated_at
    BEFORE UPDATE ON public.person_records
    FOR EACH ROW EXECUTE FUNCTION public.set_updated_at();

-- ----------------------------------------------------------------------------
-- 5. csr_records
-- ----------------------------------------------------------------------------
CREATE TABLE IF NOT EXISTS public.csr_records (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    csr_number TEXT NOT NULL UNIQUE,
    person_id UUID NOT NULL REFERENCES public.person_records(id) ON DELETE RESTRICT,
    station_id UUID NOT NULL REFERENCES public.police_stations(id),
    registration_date DATE NOT NULL DEFAULT CURRENT_DATE,
    description TEXT NOT NULL,
    complaint_category TEXT NOT NULL,
    assigned_officer_id UUID REFERENCES public.profiles(id),
    assigned_officer_name TEXT,
    status TEXT NOT NULL DEFAULT 'Registered'
        CHECK (status IN ('Registered', 'Under Inquiry', 'Converted to FIR', 'Closed', 'Archived')),
    related_documents JSONB NOT NULL DEFAULT '[]'::jsonb,
    is_demo BOOLEAN NOT NULL DEFAULT FALSE,
    created_by UUID REFERENCES public.profiles(id),
    created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
    updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE INDEX IF NOT EXISTS idx_csr_number ON public.csr_records(csr_number);
CREATE INDEX IF NOT EXISTS idx_csr_person_id ON public.csr_records(person_id);
CREATE INDEX IF NOT EXISTS idx_csr_station_id ON public.csr_records(station_id);
CREATE INDEX IF NOT EXISTS idx_csr_reg_date ON public.csr_records(registration_date);

CREATE TRIGGER trg_csr_records_updated_at
    BEFORE UPDATE ON public.csr_records
    FOR EACH ROW EXECUTE FUNCTION public.set_updated_at();

-- ----------------------------------------------------------------------------
-- 6. fir_records
-- ----------------------------------------------------------------------------
CREATE TABLE IF NOT EXISTS public.fir_records (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    fir_number TEXT NOT NULL UNIQUE,
    csr_id UUID REFERENCES public.csr_records(id) ON DELETE SET NULL,
    person_id UUID NOT NULL REFERENCES public.person_records(id) ON DELETE RESTRICT,
    station_id UUID NOT NULL REFERENCES public.police_stations(id),
    registration_date DATE NOT NULL DEFAULT CURRENT_DATE,
    legal_sections TEXT NOT NULL,
    description TEXT NOT NULL,
    investigating_officer_id UUID REFERENCES public.profiles(id),
    investigating_officer_name TEXT,
    status TEXT NOT NULL DEFAULT 'Registered'
        CHECK (status IN ('Registered', 'Under Investigation', 'Chargesheet Filed', 'Pending Trial', 'Disposed', 'Closed', 'Acquitted', 'Convicted')),
    is_demo BOOLEAN NOT NULL DEFAULT FALSE,
    created_by UUID REFERENCES public.profiles(id),
    created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
    updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE INDEX IF NOT EXISTS idx_fir_number ON public.fir_records(fir_number);
CREATE INDEX IF NOT EXISTS idx_fir_person_id ON public.fir_records(person_id);
CREATE INDEX IF NOT EXISTS idx_fir_station_id ON public.fir_records(station_id);
CREATE INDEX IF NOT EXISTS idx_fir_csr_id ON public.fir_records(csr_id);

CREATE TRIGGER trg_fir_records_updated_at
    BEFORE UPDATE ON public.fir_records
    FOR EACH ROW EXECUTE FUNCTION public.set_updated_at();

-- ----------------------------------------------------------------------------
-- 7. case_records
-- ----------------------------------------------------------------------------
CREATE TABLE IF NOT EXISTS public.case_records (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    case_number TEXT NOT NULL UNIQUE,
    fir_id UUID REFERENCES public.fir_records(id) ON DELETE SET NULL,
    csr_id UUID REFERENCES public.csr_records(id) ON DELETE SET NULL,
    person_id UUID NOT NULL REFERENCES public.person_records(id) ON DELETE RESTRICT,
    associated_person_ids UUID[] NOT NULL DEFAULT ARRAY[]::UUID[],
    station_id UUID NOT NULL REFERENCES public.police_stations(id),
    registration_date DATE NOT NULL DEFAULT CURRENT_DATE,
    legal_sections TEXT NOT NULL,
    case_description TEXT NOT NULL,
    investigating_officer_id UUID REFERENCES public.profiles(id),
    investigating_officer_name TEXT,
    case_status TEXT NOT NULL DEFAULT 'Pending Investigation'
        CHECK (case_status IN ('Pending Investigation', 'Chargesheet Filed', 'Trial Ongoing', 'Pending Judgment', 'Disposed', 'Closed', 'Acquitted', 'Convicted')),
    court_reference TEXT,
    final_disposition TEXT,
    remarks TEXT,
    is_demo BOOLEAN NOT NULL DEFAULT FALSE,
    created_by UUID REFERENCES public.profiles(id),
    created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
    updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE INDEX IF NOT EXISTS idx_case_number ON public.case_records(case_number);
CREATE INDEX IF NOT EXISTS idx_case_person_id ON public.case_records(person_id);
CREATE INDEX IF NOT EXISTS idx_case_assoc_persons ON public.case_records USING GIN (associated_person_ids);
CREATE INDEX IF NOT EXISTS idx_case_fir_id ON public.case_records(fir_id);
CREATE INDEX IF NOT EXISTS idx_case_station_id ON public.case_records(station_id);
CREATE INDEX IF NOT EXISTS idx_case_status ON public.case_records(case_status);

CREATE TRIGGER trg_case_records_updated_at
    BEFORE UPDATE ON public.case_records
    FOR EACH ROW EXECUTE FUNCTION public.set_updated_at();

-- ----------------------------------------------------------------------------
-- 8. visitor_events
-- ----------------------------------------------------------------------------
CREATE TABLE IF NOT EXISTS public.visitor_events (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    visitor_event_code TEXT NOT NULL UNIQUE,
    station_id UUID NOT NULL REFERENCES public.police_stations(id),
    captured_by UUID NOT NULL REFERENCES public.profiles(id),
    capture_photo_path TEXT,
    capture_consent_confirmed BOOLEAN NOT NULL DEFAULT FALSE,
    search_query_type TEXT CHECK (search_query_type IN ('csr_id', 'fir_number', 'person_id', 'identifier', 'name', 'none')),
    search_query_value TEXT,
    matched_person_ids UUID[] NOT NULL DEFAULT ARRAY[]::UUID[],
    visit_purpose TEXT,
    notes TEXT,
    is_demo BOOLEAN NOT NULL DEFAULT FALSE,
    created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
    updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE INDEX IF NOT EXISTS idx_visitor_events_station ON public.visitor_events(station_id);
CREATE INDEX IF NOT EXISTS idx_visitor_events_captured_by ON public.visitor_events(captured_by);

CREATE TRIGGER trg_visitor_events_updated_at
    BEFORE UPDATE ON public.visitor_events
    FOR EACH ROW EXECUTE FUNCTION public.set_updated_at();

-- ----------------------------------------------------------------------------
-- 9. verification_requests
-- ----------------------------------------------------------------------------
CREATE TABLE IF NOT EXISTS public.verification_requests (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    request_code TEXT NOT NULL UNIQUE,
    visitor_event_id UUID REFERENCES public.visitor_events(id) ON DELETE SET NULL,
    person_id UUID NOT NULL REFERENCES public.person_records(id) ON DELETE RESTRICT,
    station_id UUID NOT NULL REFERENCES public.police_stations(id),
    requested_by UUID NOT NULL REFERENCES public.profiles(id),
    assigned_officer_id UUID REFERENCES public.profiles(id),
    verification_status TEXT NOT NULL DEFAULT 'Pending'
        CHECK (verification_status IN ('Pending', 'Verified Match', 'Mismatch', 'Inconclusive', 'Escalated')),
    identity_verified_manually BOOLEAN NOT NULL DEFAULT FALSE,
    officer_notes TEXT,
    verified_at TIMESTAMPTZ,
    is_demo BOOLEAN NOT NULL DEFAULT FALSE,
    created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
    updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE INDEX IF NOT EXISTS idx_vr_station ON public.verification_requests(station_id);
CREATE INDEX IF NOT EXISTS idx_vr_person ON public.verification_requests(person_id);
CREATE INDEX IF NOT EXISTS idx_vr_status ON public.verification_requests(verification_status);

CREATE TRIGGER trg_verification_requests_updated_at
    BEFORE UPDATE ON public.verification_requests
    FOR EACH ROW EXECUTE FUNCTION public.set_updated_at();

-- ----------------------------------------------------------------------------
-- 10. alerts
-- ----------------------------------------------------------------------------
CREATE TABLE IF NOT EXISTS public.alerts (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    alert_code TEXT NOT NULL UNIQUE,
    title TEXT NOT NULL,
    message TEXT NOT NULL,
    alert_category TEXT NOT NULL DEFAULT 'VERIFICATION_REQUIRED'
        CHECK (alert_category IN ('VERIFICATION_REQUIRED', 'RECORD_REVIEW', 'CASE_UPDATE', 'SYSTEM_NOTICE')),
    station_id UUID NOT NULL REFERENCES public.police_stations(id),
    person_id UUID REFERENCES public.person_records(id) ON DELETE SET NULL,
    csr_id UUID REFERENCES public.csr_records(id) ON DELETE SET NULL,
    fir_id UUID REFERENCES public.fir_records(id) ON DELETE SET NULL,
    visitor_event_id UUID REFERENCES public.visitor_events(id) ON DELETE SET NULL,
    verification_request_id UUID REFERENCES public.verification_requests(id) ON DELETE SET NULL,
    reference_label TEXT,
    associated_case_count INTEGER NOT NULL DEFAULT 0,
    status TEXT NOT NULL DEFAULT 'New'
        CHECK (status IN ('New', 'Acknowledged', 'Under Review', 'Verified', 'Rejected', 'Closed')),
    priority TEXT NOT NULL DEFAULT 'Normal'
        CHECK (priority IN ('Normal', 'High', 'Urgent')),
    is_demo BOOLEAN NOT NULL DEFAULT FALSE,
    created_by UUID REFERENCES public.profiles(id),
    created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
    updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE INDEX IF NOT EXISTS idx_alerts_station ON public.alerts(station_id);
CREATE INDEX IF NOT EXISTS idx_alerts_status ON public.alerts(status);
CREATE INDEX IF NOT EXISTS idx_alerts_person ON public.alerts(person_id);

CREATE TRIGGER trg_alerts_updated_at
    BEFORE UPDATE ON public.alerts
    FOR EACH ROW EXECUTE FUNCTION public.set_updated_at();

-- ----------------------------------------------------------------------------
-- 11. alert_recipients
-- ----------------------------------------------------------------------------
CREATE TABLE IF NOT EXISTS public.alert_recipients (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    alert_id UUID NOT NULL REFERENCES public.alerts(id) ON DELETE CASCADE,
    user_id UUID NOT NULL REFERENCES public.profiles(id) ON DELETE CASCADE,
    station_id UUID NOT NULL REFERENCES public.police_stations(id),
    is_read BOOLEAN NOT NULL DEFAULT FALSE,
    read_at TIMESTAMPTZ,
    acknowledged_at TIMESTAMPTZ,
    acknowledgement_note TEXT,
    delivery_channel TEXT NOT NULL DEFAULT 'IN_APP'
        CHECK (delivery_channel IN ('IN_APP', 'WEB_PUSH', 'LOCALHOST_SIMULATION')),
    delivery_status TEXT NOT NULL DEFAULT 'DELIVERED'
        CHECK (delivery_status IN ('PENDING', 'DELIVERED', 'FAILED', 'SIMULATED')),
    created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
    updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
    UNIQUE (alert_id, user_id)
);

CREATE INDEX IF NOT EXISTS idx_ar_user_id ON public.alert_recipients(user_id);
CREATE INDEX IF NOT EXISTS idx_ar_alert_id ON public.alert_recipients(alert_id);

CREATE TRIGGER trg_alert_recipients_updated_at
    BEFORE UPDATE ON public.alert_recipients
    FOR EACH ROW EXECUTE FUNCTION public.set_updated_at();

-- ----------------------------------------------------------------------------
-- 12. notification_subscriptions
-- ----------------------------------------------------------------------------
CREATE TABLE IF NOT EXISTS public.notification_subscriptions (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    user_id UUID NOT NULL REFERENCES public.profiles(id) ON DELETE CASCADE,
    station_id UUID REFERENCES public.police_stations(id) ON DELETE SET NULL,
    endpoint TEXT NOT NULL,
    p256dh_key TEXT,
    auth_key TEXT,
    device_label TEXT,
    user_agent TEXT,
    is_simulation BOOLEAN NOT NULL DEFAULT FALSE,
    is_active BOOLEAN NOT NULL DEFAULT TRUE,
    created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
    updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
    UNIQUE (user_id, endpoint)
);

CREATE INDEX IF NOT EXISTS idx_ns_user_id ON public.notification_subscriptions(user_id);

CREATE TRIGGER trg_notification_subscriptions_updated_at
    BEFORE UPDATE ON public.notification_subscriptions
    FOR EACH ROW EXECUTE FUNCTION public.set_updated_at();

-- ----------------------------------------------------------------------------
-- 13. generated_reports
-- ----------------------------------------------------------------------------
CREATE TABLE IF NOT EXISTS public.generated_reports (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    report_reference_id TEXT NOT NULL UNIQUE,
    report_type TEXT NOT NULL CHECK (report_type IN ('PERSON_CASE_HISTORY', 'CSR_REPORT')),
    person_id UUID REFERENCES public.person_records(id) ON DELETE SET NULL,
    csr_id UUID REFERENCES public.csr_records(id) ON DELETE SET NULL,
    station_id UUID NOT NULL REFERENCES public.police_stations(id),
    generated_by UUID NOT NULL REFERENCES public.profiles(id),
    storage_bucket TEXT NOT NULL DEFAULT 'generated-reports',
    storage_path TEXT NOT NULL,
    file_size_bytes BIGINT,
    missing_fields_noted TEXT[] NOT NULL DEFAULT ARRAY[]::TEXT[],
    is_demo BOOLEAN NOT NULL DEFAULT FALSE,
    generated_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
    expires_at TIMESTAMPTZ,
    created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
    updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE INDEX IF NOT EXISTS idx_gr_person_id ON public.generated_reports(person_id);
CREATE INDEX IF NOT EXISTS idx_gr_station_id ON public.generated_reports(station_id);
CREATE INDEX IF NOT EXISTS idx_gr_generated_by ON public.generated_reports(generated_by);

CREATE TRIGGER trg_generated_reports_updated_at
    BEFORE UPDATE ON public.generated_reports
    FOR EACH ROW EXECUTE FUNCTION public.set_updated_at();

-- ----------------------------------------------------------------------------
-- 14. audit_logs (Immutable - Update/Delete blocked)
-- ----------------------------------------------------------------------------
CREATE TABLE IF NOT EXISTS public.audit_logs (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    user_id UUID REFERENCES public.profiles(id) ON DELETE SET NULL,
    user_email TEXT,
    user_role TEXT,
    action TEXT NOT NULL,
    entity_type TEXT NOT NULL,
    record_id TEXT,
    station_id UUID REFERENCES public.police_stations(id) ON DELETE SET NULL,
    reason TEXT,
    metadata JSONB NOT NULL DEFAULT '{}'::jsonb,
    ip_address TEXT,
    created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE INDEX IF NOT EXISTS idx_audit_logs_user_id ON public.audit_logs(user_id);
CREATE INDEX IF NOT EXISTS idx_audit_logs_action ON public.audit_logs(action);
CREATE INDEX IF NOT EXISTS idx_audit_logs_station_id ON public.audit_logs(station_id);
CREATE INDEX IF NOT EXISTS idx_audit_logs_created_at ON public.audit_logs(created_at DESC);

CREATE OR REPLACE FUNCTION public.prevent_audit_log_mutation()
RETURNS TRIGGER AS $$
BEGIN
    RAISE EXCEPTION 'Audit logs are immutable and cannot be modified or deleted.';
END;
$$ LANGUAGE plpgsql;

CREATE TRIGGER trg_audit_logs_no_update
    BEFORE UPDATE ON public.audit_logs
    FOR EACH ROW EXECUTE FUNCTION public.prevent_audit_log_mutation();

CREATE TRIGGER trg_audit_logs_no_delete
    BEFORE DELETE ON public.audit_logs
    FOR EACH ROW EXECUTE FUNCTION public.prevent_audit_log_mutation();

-- ----------------------------------------------------------------------------
-- 15. record_documents
-- ----------------------------------------------------------------------------
CREATE TABLE IF NOT EXISTS public.record_documents (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    person_id UUID REFERENCES public.person_records(id) ON DELETE CASCADE,
    csr_id UUID REFERENCES public.csr_records(id) ON DELETE CASCADE,
    fir_id UUID REFERENCES public.fir_records(id) ON DELETE CASCADE,
    case_id UUID REFERENCES public.case_records(id) ON DELETE CASCADE,
    station_id UUID NOT NULL REFERENCES public.police_stations(id),
    document_type TEXT NOT NULL CHECK (document_type IN ('PERSON_PHOTO', 'CSR_DOCUMENT', 'FIR_DOCUMENT', 'CASE_DOCUMENT', 'VERIFICATION_SUPPORT', 'OTHER')),
    title TEXT NOT NULL,
    file_name TEXT NOT NULL,
    mime_type TEXT NOT NULL,
    file_size_bytes BIGINT NOT NULL,
    storage_bucket TEXT NOT NULL,
    storage_path TEXT NOT NULL,
    uploaded_by UUID REFERENCES public.profiles(id),
    is_archived BOOLEAN NOT NULL DEFAULT FALSE,
    created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
    updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE INDEX IF NOT EXISTS idx_rd_person_id ON public.record_documents(person_id);
CREATE INDEX IF NOT EXISTS idx_rd_csr_id ON public.record_documents(csr_id);
CREATE INDEX IF NOT EXISTS idx_rd_case_id ON public.record_documents(case_id);
CREATE INDEX IF NOT EXISTS idx_rd_station_id ON public.record_documents(station_id);

CREATE TRIGGER trg_record_documents_updated_at
    BEFORE UPDATE ON public.record_documents
    FOR EACH ROW EXECUTE FUNCTION public.set_updated_at();

-- ----------------------------------------------------------------------------
-- Private Storage Buckets
-- ----------------------------------------------------------------------------
INSERT INTO storage.buckets (id, name, public, file_size_limit, allowed_mime_types)
VALUES
    ('person-photos', 'person-photos', FALSE, 5242880, ARRAY['image/jpeg', 'image/png', 'image/webp']),
    ('case-documents', 'case-documents', FALSE, 15728640, ARRAY['application/pdf', 'image/jpeg', 'image/png', 'image/webp']),
    ('visitor-captures', 'visitor-captures', FALSE, 5242880, ARRAY['image/jpeg', 'image/png', 'image/webp']),
    ('generated-reports', 'generated-reports', FALSE, 20971520, ARRAY['application/pdf'])
ON CONFLICT (id) DO NOTHING;
