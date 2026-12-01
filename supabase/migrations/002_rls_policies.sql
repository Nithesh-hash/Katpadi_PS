-- ============================================================================
-- CENTRALIZED POLICE RECORD MANAGEMENT AND VISITOR VERIFICATION SYSTEM
-- Migration 002: Row Level Security (RLS) & Storage Access Policies
-- ============================================================================

-- ----------------------------------------------------------------------------
-- Helper Security Functions (SECURITY DEFINER to avoid recursive RLS lookups)
-- ----------------------------------------------------------------------------
CREATE OR REPLACE FUNCTION public.is_active_user()
RETURNS BOOLEAN AS $$
    SELECT EXISTS (
        SELECT 1 FROM public.profiles
        WHERE id = auth.uid() AND is_active = TRUE
    );
$$ LANGUAGE sql STABLE SECURITY DEFINER SET search_path = public;

CREATE OR REPLACE FUNCTION public.is_super_admin()
RETURNS BOOLEAN AS $$
    SELECT EXISTS (
        SELECT 1 FROM public.profiles
        WHERE id = auth.uid() AND role = 'super_admin' AND is_active = TRUE
    );
$$ LANGUAGE sql STABLE SECURITY DEFINER SET search_path = public;

CREATE OR REPLACE FUNCTION public.user_has_station_access(target_station_id UUID)
RETURNS BOOLEAN AS $$
    SELECT
        public.is_super_admin()
        OR EXISTS (
            SELECT 1
            FROM public.station_user_assignments sua
            JOIN public.profiles p ON p.id = sua.user_id
            WHERE sua.user_id = auth.uid()
              AND sua.station_id = target_station_id
              AND sua.is_active = TRUE
              AND p.is_active = TRUE
        );
$$ LANGUAGE sql STABLE SECURITY DEFINER SET search_path = public;

CREATE OR REPLACE FUNCTION public.user_can_access_person(target_person_id UUID)
RETURNS BOOLEAN AS $$
    SELECT
        public.is_super_admin()
        OR EXISTS (
            SELECT 1 FROM public.person_records pr
            WHERE pr.id = target_person_id
              AND public.user_has_station_access(pr.original_station_id)
        )
        OR EXISTS (
            SELECT 1 FROM public.csr_records c
            WHERE c.person_id = target_person_id
              AND public.user_has_station_access(c.station_id)
        )
        OR EXISTS (
            SELECT 1 FROM public.fir_records f
            WHERE f.person_id = target_person_id
              AND public.user_has_station_access(f.station_id)
        )
        OR EXISTS (
            SELECT 1 FROM public.case_records cr
            WHERE (cr.person_id = target_person_id OR target_person_id = ANY(cr.associated_person_ids))
              AND public.user_has_station_access(cr.station_id)
        );
$$ LANGUAGE sql STABLE SECURITY DEFINER SET search_path = public;

-- ----------------------------------------------------------------------------
-- Enable RLS on all 15 tables
-- ----------------------------------------------------------------------------
ALTER TABLE public.profiles ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.police_stations ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.station_user_assignments ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.person_records ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.csr_records ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.fir_records ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.case_records ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.visitor_events ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.verification_requests ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.alerts ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.alert_recipients ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.notification_subscriptions ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.generated_reports ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.audit_logs ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.record_documents ENABLE ROW LEVEL SECURITY;

-- ----------------------------------------------------------------------------
-- 1. profiles
-- ----------------------------------------------------------------------------
CREATE POLICY "profiles_select_self_or_admin" ON public.profiles
    FOR SELECT USING (id = auth.uid() OR public.is_super_admin());

CREATE POLICY "profiles_admin_insert" ON public.profiles
    FOR INSERT WITH CHECK (public.is_super_admin());

CREATE POLICY "profiles_admin_update" ON public.profiles
    FOR UPDATE USING (public.is_super_admin())
    WITH CHECK (public.is_super_admin());

-- ----------------------------------------------------------------------------
-- 2. police_stations
-- ----------------------------------------------------------------------------
CREATE POLICY "stations_select_authorized" ON public.police_stations
    FOR SELECT USING (public.is_super_admin() OR public.user_has_station_access(id));

CREATE POLICY "stations_admin_all" ON public.police_stations
    FOR ALL USING (public.is_super_admin())
    WITH CHECK (public.is_super_admin());

-- ----------------------------------------------------------------------------
-- 3. station_user_assignments
-- ----------------------------------------------------------------------------
CREATE POLICY "assignments_select_own_or_admin" ON public.station_user_assignments
    FOR SELECT USING (user_id = auth.uid() OR public.is_super_admin());

CREATE POLICY "assignments_admin_all" ON public.station_user_assignments
    FOR ALL USING (public.is_super_admin())
    WITH CHECK (public.is_super_admin());

-- ----------------------------------------------------------------------------
-- 4. person_records
-- ----------------------------------------------------------------------------
CREATE POLICY "person_records_select_authorized" ON public.person_records
    FOR SELECT USING (public.user_can_access_person(id));

CREATE POLICY "person_records_admin_insert" ON public.person_records
    FOR INSERT WITH CHECK (public.is_super_admin());

CREATE POLICY "person_records_admin_update" ON public.person_records
    FOR UPDATE USING (public.is_super_admin())
    WITH CHECK (public.is_super_admin());

-- ----------------------------------------------------------------------------
-- 5. csr_records
-- ----------------------------------------------------------------------------
CREATE POLICY "csr_select_authorized" ON public.csr_records
    FOR SELECT USING (public.user_has_station_access(station_id));

CREATE POLICY "csr_admin_all" ON public.csr_records
    FOR ALL USING (public.is_super_admin())
    WITH CHECK (public.is_super_admin());

-- ----------------------------------------------------------------------------
-- 6. fir_records
-- ----------------------------------------------------------------------------
CREATE POLICY "fir_select_authorized" ON public.fir_records
    FOR SELECT USING (public.user_has_station_access(station_id));

CREATE POLICY "fir_admin_all" ON public.fir_records
    FOR ALL USING (public.is_super_admin())
    WITH CHECK (public.is_super_admin());

-- ----------------------------------------------------------------------------
-- 7. case_records
-- ----------------------------------------------------------------------------
CREATE POLICY "case_select_authorized" ON public.case_records
    FOR SELECT USING (public.user_has_station_access(station_id));

CREATE POLICY "case_admin_all" ON public.case_records
    FOR ALL USING (public.is_super_admin())
    WITH CHECK (public.is_super_admin());

-- ----------------------------------------------------------------------------
-- 8. visitor_events
-- ----------------------------------------------------------------------------
CREATE POLICY "visitor_events_select_authorized" ON public.visitor_events
    FOR SELECT USING (public.user_has_station_access(station_id));

CREATE POLICY "visitor_events_insert_authorized" ON public.visitor_events
    FOR INSERT WITH CHECK (
        public.is_active_user()
        AND captured_by = auth.uid()
        AND public.user_has_station_access(station_id)
    );

-- ----------------------------------------------------------------------------
-- 9. verification_requests
-- ----------------------------------------------------------------------------
CREATE POLICY "vr_select_authorized" ON public.verification_requests
    FOR SELECT USING (public.user_has_station_access(station_id));

CREATE POLICY "vr_insert_authorized" ON public.verification_requests
    FOR INSERT WITH CHECK (
        public.is_active_user()
        AND requested_by = auth.uid()
        AND public.user_has_station_access(station_id)
    );

CREATE POLICY "vr_update_authorized" ON public.verification_requests
    FOR UPDATE USING (public.user_has_station_access(station_id))
    WITH CHECK (public.user_has_station_access(station_id));

-- ----------------------------------------------------------------------------
-- 10. alerts
-- ----------------------------------------------------------------------------
CREATE POLICY "alerts_select_authorized" ON public.alerts
    FOR SELECT USING (public.user_has_station_access(station_id));

CREATE POLICY "alerts_insert_authorized" ON public.alerts
    FOR INSERT WITH CHECK (
        public.is_super_admin()
        OR (public.is_active_user() AND public.user_has_station_access(station_id))
    );

CREATE POLICY "alerts_update_authorized" ON public.alerts
    FOR UPDATE USING (public.user_has_station_access(station_id))
    WITH CHECK (public.user_has_station_access(station_id));

-- ----------------------------------------------------------------------------
-- 11. alert_recipients
-- ----------------------------------------------------------------------------
CREATE POLICY "alert_recipients_select_own_or_admin" ON public.alert_recipients
    FOR SELECT USING (user_id = auth.uid() OR public.is_super_admin());

CREATE POLICY "alert_recipients_update_own_or_admin" ON public.alert_recipients
    FOR UPDATE USING (user_id = auth.uid() OR public.is_super_admin())
    WITH CHECK (user_id = auth.uid() OR public.is_super_admin());

CREATE POLICY "alert_recipients_admin_insert" ON public.alert_recipients
    FOR INSERT WITH CHECK (public.is_super_admin() OR public.user_has_station_access(station_id));

-- ----------------------------------------------------------------------------
-- 12. notification_subscriptions
-- ----------------------------------------------------------------------------
CREATE POLICY "notif_subs_own_all" ON public.notification_subscriptions
    FOR ALL USING (user_id = auth.uid() OR public.is_super_admin())
    WITH CHECK (user_id = auth.uid() OR public.is_super_admin());

-- ----------------------------------------------------------------------------
-- 13. generated_reports
-- ----------------------------------------------------------------------------
CREATE POLICY "generated_reports_select_authorized" ON public.generated_reports
    FOR SELECT USING (public.user_has_station_access(station_id));

CREATE POLICY "generated_reports_insert_authorized" ON public.generated_reports
    FOR INSERT WITH CHECK (
        public.is_active_user()
        AND generated_by = auth.uid()
        AND public.user_has_station_access(station_id)
    );

-- ----------------------------------------------------------------------------
-- 14. audit_logs (Read only for Admin; Insert via backend/authorized actors; Update/Delete forbidden by trigger)
-- ----------------------------------------------------------------------------
CREATE POLICY "audit_logs_select_admin" ON public.audit_logs
    FOR SELECT USING (public.is_super_admin());

CREATE POLICY "audit_logs_insert_active" ON public.audit_logs
    FOR INSERT WITH CHECK (public.is_active_user());

-- ----------------------------------------------------------------------------
-- 15. record_documents
-- ----------------------------------------------------------------------------
CREATE POLICY "record_documents_select_authorized" ON public.record_documents
    FOR SELECT USING (public.user_has_station_access(station_id));

CREATE POLICY "record_documents_admin_all" ON public.record_documents
    FOR ALL USING (public.is_super_admin())
    WITH CHECK (public.is_super_admin());

-- ----------------------------------------------------------------------------
-- Storage Bucket Policies (Private Buckets)
-- ----------------------------------------------------------------------------
CREATE POLICY "storage_admin_full_access" ON storage.objects
    FOR ALL USING (
        bucket_id IN ('person-photos', 'case-documents', 'visitor-captures', 'generated-reports')
        AND public.is_super_admin()
    )
    WITH CHECK (
        bucket_id IN ('person-photos', 'case-documents', 'visitor-captures', 'generated-reports')
        AND public.is_super_admin()
    );

CREATE POLICY "storage_official_visitor_upload" ON storage.objects
    FOR INSERT WITH CHECK (
        bucket_id = 'visitor-captures'
        AND public.is_active_user()
    );
