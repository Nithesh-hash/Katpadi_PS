-- ============================================================================
-- CENTRALIZED POLICE RECORD MANAGEMENT AND VISITOR VERIFICATION SYSTEM
-- Fictional DEMO Seed Data (All records strictly fictional and labelled DEMO)
-- NOTE: Run migrations 001 and 002 first.
-- For Auth users (1 Admin + 5 Officials), run: python backend/scripts/seed_demo_data.py
-- ============================================================================

-- ----------------------------------------------------------------------------
-- 1. Three Fictional DEMO Police Stations
-- ----------------------------------------------------------------------------
INSERT INTO public.police_stations (id, station_code, station_name, district, state, address, contact_phone, contact_email, is_active, is_demo)
VALUES
    ('11111111-1111-4111-8111-111111111101', 'STN-DEMO-01', 'Katpadi Central DEMO Police Station', 'Vellore DEMO', 'Tamil Nadu', '100 Station Road, Katpadi DEMO 632007', '+91-416-2200101', 'katpadi.demo@police-demo.local', TRUE, TRUE),
    ('11111111-1111-4111-8111-111111111102', 'STN-DEMO-02', 'Vellore North DEMO Police Station', 'Vellore DEMO', 'Tamil Nadu', '42 Fort Perimeter Road, Vellore DEMO 632004', '+91-416-2200102', 'vellorenorth.demo@police-demo.local', TRUE, TRUE),
    ('11111111-1111-4111-8111-111111111103', 'STN-DEMO-03', 'Gudiyatham West DEMO Police Station', 'Vellore DEMO', 'Tamil Nadu', '18 Bazaar Link Road, Gudiyatham DEMO 632602', '+91-416-2200103', 'gudiyatham.demo@police-demo.local', TRUE, TRUE)
ON CONFLICT (id) DO NOTHING;

-- ----------------------------------------------------------------------------
-- 2. Twenty Fictional DEMO Person Records (Covering Test Scenarios A-H)
-- ----------------------------------------------------------------------------
INSERT INTO public.person_records (
    id, person_code, full_name, date_of_birth, gender, address,
    known_identifiers, contact_phone, contact_email, photo_lawfully_collected,
    record_category, source_of_information, legal_basis, original_station_id,
    reviewing_officer_name, review_date, current_status, authorized_remarks, is_demo
)
VALUES
    -- PRS-DEMO-0001: Scenario B (Exact single match), D (Multiple CSRs), E (Multiple FIRs/Cases)
    ('22222222-2222-4222-8222-222222222201', 'PRS-DEMO-0001', 'Ramesh Babu DEMO', '1986-04-12', 'Male', '14 Gandhi Nagar, Katpadi DEMO',
     '[{"type": "DEMO_GOV_ID", "value": "ID-DEMO-8841"}, {"type": "DL_DEMO", "value": "TN23-DEMO-0011"}]'::jsonb,
     '+91-90000-10001', 'ramesh.demo@example.invalid', FALSE,
     'Accused', 'Station Intake & Court Registry (DEMO)', 'Section 41 CrPC / BNSS Documentation (DEMO)',
     '11111111-1111-4111-8111-111111111101', 'Inspector Kavitha Rao DEMO', '2026-10-15', 'Active',
     'DEMO record with multiple CSR and FIR references for workflow verification.', TRUE),

    -- PRS-DEMO-0002: Scenario C (Disambiguation match 1 for "Karthik")
    ('22222222-2222-4222-8222-222222222202', 'PRS-DEMO-0002', 'Karthik Subramanian DEMO', '1991-08-23', 'Male', '22 Silk Mill Road, Katpadi DEMO',
     '[{"type": "DEMO_GOV_ID", "value": "ID-DEMO-8842"}]'::jsonb,
     '+91-90000-10002', NULL, FALSE,
     'Complainant', 'Citizen Petition Desk (DEMO)', 'Voluntary Complainant Statement (DEMO)',
     '11111111-1111-4111-8111-111111111101', 'Inspector Kavitha Rao DEMO', '2026-09-20', 'Active',
     'Complainant in property boundary dispute CSR (DEMO). Not an accused.', TRUE),

    -- PRS-DEMO-0003: Scenario C (Disambiguation match 2 for "Karthik") + Scenario H (Station 2)
    ('22222222-2222-4222-8222-222222222203', 'PRS-DEMO-0003', 'Karthik Velan DEMO', '1989-11-05', 'Male', '9 Officer Line, Vellore North DEMO',
     '[{"type": "DEMO_GOV_ID", "value": "ID-DEMO-8843"}]'::jsonb,
     '+91-90000-10003', NULL, FALSE,
     'Witness', 'Investigating Officer Memo (DEMO)', 'Witness Statement under Sec 161 CrPC (DEMO)',
     '11111111-1111-4111-8111-111111111102', 'SI Manoj Kumar DEMO', '2026-10-02', 'Active',
     'Material witness in commercial dispute (DEMO).', TRUE),

    -- PRS-DEMO-0004: Scenario D (Multiple CSR entries)
    ('22222222-2222-4222-8222-222222222204', 'PRS-DEMO-0004', 'Meenakshi Devi DEMO', '1979-02-17', 'Female', '71 Temple Street, Katpadi DEMO',
     '[{"type": "DEMO_GOV_ID", "value": "ID-DEMO-8844"}]'::jsonb,
     '+91-90000-10004', NULL, FALSE,
     'Complainant', 'Community Service Register (DEMO)', 'CSR Petition Verification (DEMO)',
     '11111111-1111-4111-8111-111111111101', 'Inspector Kavitha Rao DEMO', '2026-10-18', 'Active',
     'Filed multiple civic nuisance CSR petitions (DEMO).', TRUE),

    -- PRS-DEMO-0005: Scenario E & F (Multiple FIR/Cases: Pending, Closed, Disposed)
    ('22222222-2222-4222-8222-222222222205', 'PRS-DEMO-0005', 'Selvamani Natarajan DEMO', '1982-06-30', 'Male', '55 Lake View Colony, Katpadi DEMO',
     '[{"type": "DEMO_GOV_ID", "value": "ID-DEMO-8845"}, {"type": "PASSPORT_DEMO", "value": "P-DEMO-4421"}]'::jsonb,
     '+91-90000-10005', NULL, FALSE,
     'Convicted', 'Court Conviction Register (DEMO)', 'Judicial Conviction Order C.C. 114/2023 (DEMO)',
     '11111111-1111-4111-8111-111111111101', 'Inspector Kavitha Rao DEMO', '2026-11-01', 'Active',
     'Has one disposed conviction case, one closed case, and one pending inquiry (DEMO).', TRUE),

    -- PRS-DEMO-0006: Scenario G (Missing optional fields for PDF "Not Available in Records")
    ('22222222-2222-4222-8222-222222222206', 'PRS-DEMO-0006', 'Lakshmi Narayanan DEMO', NULL, 'Not Disclosed', NULL,
     '[]'::jsonb,
     NULL, NULL, FALSE,
     'Suspect', 'Preliminary Patrol Memo (DEMO)', 'Preliminary Inquiry Reference (DEMO)',
     '11111111-1111-4111-8111-111111111101', NULL, NULL, 'Under Review',
     NULL, TRUE),

    -- PRS-DEMO-0007 (Station 1)
    ('22222222-2222-4222-8222-222222222207', 'PRS-DEMO-0007', 'Anitha Krishnan DEMO', '1994-09-14', 'Female', '8B Bharathi Avenue, Katpadi DEMO',
     '[{"type": "DEMO_GOV_ID", "value": "ID-DEMO-8847"}]'::jsonb,
     '+91-90000-10007', NULL, FALSE,
     'Witness', 'Traffic Accident Inquiry (DEMO)', 'Eyewitness Record (DEMO)',
     '11111111-1111-4111-8111-111111111101', 'SI Deepa Sundar DEMO', '2026-09-11', 'Active',
     'Witness to highway incident (DEMO).', TRUE),

    -- PRS-DEMO-0008 (Station 2 - Scenario H cross-station restriction)
    ('22222222-2222-4222-8222-222222222208', 'PRS-DEMO-0008', 'Prakash Rajagopal DEMO', '1984-12-01', 'Male', '30 Anna Salai, Vellore North DEMO',
     '[{"type": "DEMO_GOV_ID", "value": "ID-DEMO-8848"}]'::jsonb,
     '+91-90000-10008', NULL, FALSE,
     'Accused', 'Station FIR Registry (DEMO)', 'Pending Investigation Case (DEMO)',
     '11111111-1111-4111-8111-111111111102', 'SI Manoj Kumar DEMO', '2026-10-12', 'Active',
     'Vellore North station record (DEMO).', TRUE),

    -- PRS-DEMO-0009 (Station 2)
    ('22222222-2222-4222-8222-222222222209', 'PRS-DEMO-0009', 'Senthil Murugan DEMO', '1990-03-19', 'Male', '12 Market Lane, Vellore North DEMO',
     '[{"type": "DEMO_GOV_ID", "value": "ID-DEMO-8849"}]'::jsonb,
     '+91-90000-10009', NULL, FALSE,
     'Suspect', 'Night Patrol Verification (DEMO)', 'Inquiry Under Sec 107 CrPC (DEMO)',
     '11111111-1111-4111-8111-111111111102', 'SI Manoj Kumar DEMO', '2026-10-20', 'Active',
     'Suspect listed for verification only; no conviction (DEMO).', TRUE),

    -- PRS-DEMO-0010 (Station 2)
    ('22222222-2222-4222-8222-222222222210', 'PRS-DEMO-0010', 'Revathi Balasubramanian DEMO', '1988-07-25', 'Female', '65 Green Circle, Vellore North DEMO',
     '[{"type": "DEMO_GOV_ID", "value": "ID-DEMO-8850"}]'::jsonb,
     '+91-90000-10010', NULL, FALSE,
     'Other', 'Authorized Visitor Clearance (DEMO)', 'Surety / Legal Representative Record (DEMO)',
     '11111111-1111-4111-8111-111111111102', 'SI Manoj Kumar DEMO', '2026-10-25', 'Active',
     'Registered surety and legal representative (DEMO).', TRUE),

    -- PRS-DEMO-0011 (Station 2)
    ('22222222-2222-4222-8222-222222222211', 'PRS-DEMO-0011', 'Vigneshwaran Pillai DEMO', '1995-01-08', 'Male', '4 East Main Road, Vellore North DEMO',
     '[{"type": "DEMO_GOV_ID", "value": "ID-DEMO-8851"}]'::jsonb,
     '+91-90000-10011', NULL, FALSE,
     'Complainant', 'Cyber Desk Intake (DEMO)', 'Financial Fraud CSR (DEMO)',
     '11111111-1111-4111-8111-111111111102', 'SI Manoj Kumar DEMO', '2026-11-02', 'Active',
     'Reported online payment fraud (DEMO).', TRUE),

    -- PRS-DEMO-0012 (Station 2)
    ('22222222-2222-4222-8222-222222222212', 'PRS-DEMO-0012', 'Harishankar Menon DEMO', '1975-10-10', 'Male', '88 Fort Gate, Vellore North DEMO',
     '[{"type": "DEMO_GOV_ID", "value": "ID-DEMO-8852"}]'::jsonb,
     '+91-90000-10012', NULL, FALSE,
     'Convicted', 'Judicial Archive Sync (DEMO)', 'Final Conviction Order 2021 (DEMO)',
     '11111111-1111-4111-8111-111111111102', 'SI Manoj Kumar DEMO', '2026-08-14', 'Archived',
     'Sentence completed; record archived for reference (DEMO).', TRUE),

    -- PRS-DEMO-0013 (Station 2)
    ('22222222-2222-4222-8222-222222222213', 'PRS-DEMO-0013', 'Divya Bharathi DEMO', '1997-05-22', 'Female', '19 College Road, Vellore North DEMO',
     '[{"type": "DEMO_GOV_ID", "value": "ID-DEMO-8853"}]'::jsonb,
     '+91-90000-10013', NULL, FALSE,
     'Witness', 'Station Inquiry File (DEMO)', 'Statement Recorded (DEMO)',
     '11111111-1111-4111-8111-111111111102', 'SI Manoj Kumar DEMO', '2026-11-05', 'Active',
     'Witness in lost document CSR (DEMO).', TRUE),

    -- PRS-DEMO-0014: Scenario C (Disambiguation match 3 for "Karthik") + Station 3
    ('22222222-2222-4222-8222-222222222214', 'PRS-DEMO-0014', 'Karthik Rajendran DEMO', '1993-12-11', 'Male', '27 Mill Street, Gudiyatham West DEMO',
     '[{"type": "DEMO_GOV_ID", "value": "ID-DEMO-8854"}]'::jsonb,
     '+91-90000-10014', NULL, FALSE,
     'Accused', 'Gudiyatham FIR Desk (DEMO)', 'Bailable Offence Investigation (DEMO)',
     '11111111-1111-4111-8111-111111111103', 'Inspector Arunachalam DEMO', '2026-11-08', 'Active',
     'Gudiyatham West station record (DEMO).', TRUE),

    -- PRS-DEMO-0015 (Station 3)
    ('22222222-2222-4222-8222-222222222215', 'PRS-DEMO-0015', 'Muthukumar Selvam DEMO', '1980-04-02', 'Male', '15 Rice Mill Road, Gudiyatham West DEMO',
     '[{"type": "DEMO_GOV_ID", "value": "ID-DEMO-8855"}]'::jsonb,
     '+91-90000-10015', NULL, FALSE,
     'Suspect', 'Inter-Station Memo (DEMO)', 'Inquiry Pending (DEMO)',
     '11111111-1111-4111-8111-111111111103', 'Inspector Arunachalam DEMO', '2026-11-10', 'Active',
     'Pending verification at Gudiyatham West (DEMO).', TRUE),

    -- PRS-DEMO-0016 (Station 3)
    ('22222222-2222-4222-8222-222222222216', 'PRS-DEMO-0016', 'Kalyani Venkatesh DEMO', '1987-08-29', 'Female', '33 Hill View, Gudiyatham West DEMO',
     '[{"type": "DEMO_GOV_ID", "value": "ID-DEMO-8856"}]'::jsonb,
     '+91-90000-10016', NULL, FALSE,
     'Complainant', 'CSR Desk (DEMO)', 'Civil Boundary CSR (DEMO)',
     '11111111-1111-4111-8111-111111111103', 'Inspector Arunachalam DEMO', '2026-11-12', 'Active',
     'CSR complainant record (DEMO).', TRUE),

    -- PRS-DEMO-0017 (Station 3)
    ('22222222-2222-4222-8222-222222222217', 'PRS-DEMO-0017', 'Balamurugan Das DEMO', '1978-11-17', 'Male', '50 Weaver Colony, Gudiyatham West DEMO',
     '[{"type": "DEMO_GOV_ID", "value": "ID-DEMO-8857"}]'::jsonb,
     '+91-90000-10017', NULL, FALSE,
     'Other', 'Community Liaison Registry (DEMO)', 'Authorized Surety Record (DEMO)',
     '11111111-1111-4111-8111-111111111103', 'Inspector Arunachalam DEMO', '2026-11-14', 'Active',
     'Local community mediator & surety (DEMO).', TRUE),

    -- PRS-DEMO-0018 (Station 1)
    ('22222222-2222-4222-8222-222222222218', 'PRS-DEMO-0018', 'Sundar Pichaimuthu DEMO', '1992-03-04', 'Male', '60 VIT Link Road, Katpadi DEMO',
     '[{"type": "DEMO_GOV_ID", "value": "ID-DEMO-8858"}]'::jsonb,
     '+91-90000-10018', NULL, FALSE,
     'Witness', 'Station Investigation (DEMO)', 'Witness Statement (DEMO)',
     '11111111-1111-4111-8111-111111111101', 'SI Deepa Sundar DEMO', '2026-11-15', 'Active',
     'Witness in commercial theft inquiry (DEMO).', TRUE),

    -- PRS-DEMO-0019 (Station 1 - Corrected record example)
    ('22222222-2222-4222-8222-222222222219', 'PRS-DEMO-0019', 'Sundar Narasimhan DEMO', '1985-06-18', 'Male', '92 Chittoor Bus Stand Road, Katpadi DEMO',
     '[{"type": "DEMO_GOV_ID", "value": "ID-DEMO-8859"}]'::jsonb,
     '+91-90000-10019', NULL, FALSE,
     'Complainant', 'CSR Correction Review (DEMO)', 'Corrected Complainant Category (DEMO)',
     '11111111-1111-4111-8111-111111111101', 'Inspector Kavitha Rao DEMO', '2026-11-18', 'Corrected',
     'Record corrected from Suspect to Complainant after administrative review (DEMO).', TRUE),

    -- PRS-DEMO-0020 (Station 1)
    ('22222222-2222-4222-8222-222222222220', 'PRS-DEMO-0020', 'Nandhini Govindaraj DEMO', '1996-10-21', 'Female', '7 Railway Colony, Katpadi DEMO',
     '[{"type": "DEMO_GOV_ID", "value": "ID-DEMO-8860"}]'::jsonb,
     '+91-90000-10020', NULL, FALSE,
     'Accused', 'Station FIR Registry (DEMO)', 'Pending Trial Reference (DEMO)',
     '11111111-1111-4111-8111-111111111101', 'SI Deepa Sundar DEMO', '2026-11-22', 'Active',
     'Pending adjudication; presumption of innocence applies (DEMO).', TRUE)
ON CONFLICT (id) DO NOTHING;

-- ----------------------------------------------------------------------------
-- 3. CSR Records (Including multiple CSRs for PRS-DEMO-0001 and PRS-DEMO-0004)
-- ----------------------------------------------------------------------------
INSERT INTO public.csr_records (
    id, csr_number, person_id, station_id, registration_date, description,
    complaint_category, assigned_officer_name, status, is_demo
)
VALUES
    ('33333333-3333-4333-8333-333333333301', 'CSR-DEMO-2025-101', '22222222-2222-4222-8222-222222222201', '11111111-1111-4111-8111-111111111101', '2025-04-10',
     'DEMO: Dispute regarding commercial shop lease boundary at Katpadi Bazaar.', 'Property Dispute', 'SI Deepa Sundar DEMO', 'Converted to FIR', TRUE),
    ('33333333-3333-4333-8333-333333333302', 'CSR-DEMO-2026-014', '22222222-2222-4222-8222-222222222201', '11111111-1111-4111-8111-111111111101', '2026-02-18',
     'DEMO: Follow-up civic mediation entry regarding parking obstruction.', 'Civic Mediation', 'Inspector Kavitha Rao DEMO', 'Closed', TRUE),
    ('33333333-3333-4333-8333-333333333303', 'CSR-DEMO-2026-022', '22222222-2222-4222-8222-222222222202', '11111111-1111-4111-8111-111111111101', '2026-05-12',
     'DEMO: Petition filed for lost educational certificates during transit.', 'Lost Property', 'SI Deepa Sundar DEMO', 'Closed', TRUE),
    ('33333333-3333-4333-8333-333333333304', 'CSR-DEMO-2026-031', '22222222-2222-4222-8222-222222222204', '11111111-1111-4111-8111-111111111101', '2026-06-03',
     'DEMO: First neighbourhood noise complaint petition.', 'Public Nuisance', 'SI Deepa Sundar DEMO', 'Closed', TRUE),
    ('33333333-3333-4333-8333-333333333305', 'CSR-DEMO-2026-079', '22222222-2222-4222-8222-222222222204', '11111111-1111-4111-8111-111111111101', '2026-09-14',
     'DEMO: Second petition requesting mediation over shared water pipeline.', 'Civic Mediation', 'Inspector Kavitha Rao DEMO', 'Under Inquiry', TRUE),
    ('33333333-3333-4333-8333-333333333306', 'CSR-DEMO-2026-088', '22222222-2222-4222-8222-222222222205', '11111111-1111-4111-8111-111111111101', '2026-10-01',
     'DEMO: Inquiry entry logged for routine surety verification.', 'Verification Inquiry', 'SI Deepa Sundar DEMO', 'Registered', TRUE),
    ('33333333-3333-4333-8333-333333333307', 'CSR-DEMO-2026-201', '22222222-2222-4222-8222-222222222211', '11111111-1111-4111-8111-111111111102', '2026-10-28',
     'DEMO: Complaint regarding unauthorized UPI transfer.', 'Cyber Inquiry', 'SI Manoj Kumar DEMO', 'Under Inquiry', TRUE),
    ('33333333-3333-4333-8333-333333333308', 'CSR-DEMO-2026-305', '22222222-2222-4222-8222-222222222216', '11111111-1111-4111-8111-111111111103', '2026-11-09',
     'DEMO: Agricultural boundary survey inquiry petition.', 'Civil Dispute', 'Inspector Arunachalam DEMO', 'Registered', TRUE)
ON CONFLICT (id) DO NOTHING;

-- ----------------------------------------------------------------------------
-- 4. FIR Records (Including multiple FIRs for PRS-DEMO-0001 and PRS-DEMO-0005)
-- ----------------------------------------------------------------------------
INSERT INTO public.fir_records (
    id, fir_number, csr_id, person_id, station_id, registration_date,
    legal_sections, description, investigating_officer_name, status, is_demo
)
VALUES
    ('44444444-4444-4444-8444-444444444401', 'FIR-DEMO-2025-401', '33333333-3333-4333-8333-333333333301', '22222222-2222-4222-8222-222222222201', '11111111-1111-4111-8111-111111111101', '2025-04-22',
     'BNS Sec 329 / 324 (DEMO)', 'DEMO: Alleged trespass and damage to commercial shutter.', 'Inspector Kavitha Rao DEMO', 'Pending Trial', TRUE),
    ('44444444-4444-4444-8444-444444444402', 'FIR-DEMO-2026-112', NULL, '22222222-2222-4222-8222-222222222201', '11111111-1111-4111-8111-111111111102', '2026-03-19',
     'BNS Sec 281 (DEMO)', 'DEMO: Cross-station traffic obstruction incident near Vellore Fort.', 'SI Manoj Kumar DEMO', 'Under Investigation', TRUE),
    ('44444444-4444-4444-8444-444444444403', 'FIR-DEMO-2023-088', NULL, '22222222-2222-4222-8222-222222222205', '11111111-1111-4111-8111-111111111101', '2023-01-15',
     'IPC Sec 420 (DEMO)', 'DEMO: Cheating and forged invoice case.', 'Inspector Kavitha Rao DEMO', 'Convicted', TRUE),
    ('44444444-4444-4444-8444-444444444404', 'FIR-DEMO-2024-219', NULL, '22222222-2222-4222-8222-222222222205', '11111111-1111-4111-8111-111111111101', '2024-06-11',
     'IPC Sec 336 (DEMO)', 'DEMO: Negligent storage complaint; closed due to insufficient evidence.', 'SI Deepa Sundar DEMO', 'Closed', TRUE),
    ('44444444-4444-4444-8444-444444444405', 'FIR-DEMO-2026-305', '33333333-3333-4333-8333-333333333306', '22222222-2222-4222-8222-222222222205', '11111111-1111-4111-8111-111111111101', '2026-10-08',
     'BNS Sec 318 (DEMO)', 'DEMO: Pending inquiry into alleged contractual misrepresentation.', 'Inspector Kavitha Rao DEMO', 'Under Investigation', TRUE),
    ('44444444-4444-4444-8444-444444444406', 'FIR-DEMO-2026-501', NULL, '22222222-2222-4222-8222-222222222208', '11111111-1111-4111-8111-111111111102', '2026-07-04',
     'BNS Sec 303 (DEMO)', 'DEMO: Warehouse inventory misappropriation allegation at Vellore North.', 'SI Manoj Kumar DEMO', 'Chargesheet Filed', TRUE),
    ('44444444-4444-4444-8444-444444444407', 'FIR-DEMO-2026-612', NULL, '22222222-2222-4222-8222-222222222214', '11111111-1111-4111-8111-111111111103', '2026-08-21',
     'BNS Sec 115 (DEMO)', 'DEMO: Minor altercation case at Gudiyatham bus terminal.', 'Inspector Arunachalam DEMO', 'Registered', TRUE),
    ('44444444-4444-4444-8444-444444444408', 'FIR-DEMO-2026-701', NULL, '22222222-2222-4222-8222-222222222220', '11111111-1111-4111-8111-111111111101', '2026-09-30',
     'BNS Sec 316 (DEMO)', 'DEMO: Alleged breach of trust in cooperative society audit.', 'SI Deepa Sundar DEMO', 'Pending Trial', TRUE)
ON CONFLICT (id) DO NOTHING;

-- ----------------------------------------------------------------------------
-- 5. Case Records (Scenario F: Pending Investigation, Closed, Disposed)
-- ----------------------------------------------------------------------------
INSERT INTO public.case_records (
    id, case_number, fir_id, csr_id, person_id, station_id, registration_date,
    legal_sections, case_description, investigating_officer_name, case_status,
    court_reference, final_disposition, remarks, is_demo
)
VALUES
    ('55555555-5555-4555-8555-555555555501', 'CASE-DEMO-2025-0401', '44444444-4444-4444-8444-444444444401', '33333333-3333-4333-8333-333333333301', '22222222-2222-4222-8222-222222222201', '11111111-1111-4111-8111-111111111101', '2025-05-02',
     'BNS Sec 329 / 324 (DEMO)', 'DEMO: Trial ongoing before Judicial Magistrate Court, Katpadi.', 'Inspector Kavitha Rao DEMO', 'Trial Ongoing',
     'JM-I Katpadi C.C. 204/2025 (DEMO)', NULL, 'Accused on court bail; allegation not yet adjudicated.', TRUE),
    ('55555555-5555-4555-8555-555555555502', 'CASE-DEMO-2026-0112', '44444444-4444-4444-8444-444444444402', NULL, '22222222-2222-4222-8222-222222222201', '11111111-1111-4111-8111-111111111102', '2026-03-20',
     'BNS Sec 281 (DEMO)', 'DEMO: Traffic obstruction investigation at Vellore North.', 'SI Manoj Kumar DEMO', 'Pending Investigation',
     NULL, NULL, 'CCTV & log verification pending.', TRUE),
    ('55555555-5555-4555-8555-555555555503', 'CASE-DEMO-2023-0088', '44444444-4444-4444-8444-444444444403', NULL, '22222222-2222-4222-8222-222222222205', '11111111-1111-4111-8111-111111111101', '2023-02-01',
     'IPC Sec 420 (DEMO)', 'DEMO: Forged commercial invoice prosecution.', 'Inspector Kavitha Rao DEMO', 'Disposed',
     'CJM Vellore C.C. 114/2023 (DEMO)', 'Convicted & Fine Paid (DEMO)', 'Final judicial disposition recorded.', TRUE),
    ('55555555-5555-4555-8555-555555555504', 'CASE-DEMO-2024-0219', '44444444-4444-4444-8444-444444444404', NULL, '22222222-2222-4222-8222-222222222205', '11111111-1111-4111-8111-111111111101', '2024-06-20',
     'IPC Sec 336 (DEMO)', 'DEMO: Administrative closure after field inspection.', 'SI Deepa Sundar DEMO', 'Closed',
     'RCS No. 41/2024 (DEMO)', 'Closed - No Offence Made Out (DEMO)', 'Do not treat closed case as adverse finding.', TRUE),
    ('55555555-5555-4555-8555-555555555505', 'CASE-DEMO-2026-0305', '44444444-4444-4444-8444-444444444405', '33333333-3333-4333-8333-333333333306', '22222222-2222-4222-8222-222222222205', '11111111-1111-4111-8111-111111111101', '2026-10-10',
     'BNS Sec 318 (DEMO)', 'DEMO: Active preliminary investigation.', 'Inspector Kavitha Rao DEMO', 'Pending Investigation',
     NULL, NULL, 'Under active inquiry.', TRUE),
    ('55555555-5555-4555-8555-555555555506', 'CASE-DEMO-2026-0501', '44444444-4444-4444-8444-444444444406', NULL, '22222222-2222-4222-8222-222222222208', '11111111-1111-4111-8111-111111111102', '2026-07-15',
     'BNS Sec 303 (DEMO)', 'DEMO: Chargesheet submitted at Vellore Judicial Court.', 'SI Manoj Kumar DEMO', 'Chargesheet Filed',
     'JM-II Vellore C.C. 88/2026 (DEMO)', NULL, 'Station 2 restricted case.', TRUE),
    ('55555555-5555-4555-8555-555555555507', 'CASE-DEMO-2026-0612', '44444444-4444-4444-8444-444444444407', NULL, '22222222-2222-4222-8222-222222222214', '11111111-1111-4111-8111-111111111103', '2026-08-25',
     'BNS Sec 115 (DEMO)', 'DEMO: Investigation ongoing at Gudiyatham West.', 'Inspector Arunachalam DEMO', 'Pending Investigation',
     NULL, NULL, 'Station 3 restricted case.', TRUE),
    ('55555555-5555-4555-8555-555555555508', 'CASE-DEMO-2026-0701', '44444444-4444-4444-8444-444444444408', NULL, '22222222-2222-4222-8222-222222222220', '11111111-1111-4111-8111-111111111101', '2026-10-05',
     'BNS Sec 316 (DEMO)', 'DEMO: Cooperative society audit record under trial.', 'SI Deepa Sundar DEMO', 'Trial Ongoing',
     'JM-I Katpadi C.C. 319/2026 (DEMO)', NULL, 'Pending judicial determination.', TRUE)
ON CONFLICT (id) DO NOTHING;

-- ----------------------------------------------------------------------------
-- 6. Sample Alerts (DEMO)
-- ----------------------------------------------------------------------------
INSERT INTO public.alerts (
    id, alert_code, title, message, alert_category, station_id, person_id, csr_id, fir_id,
    reference_label, associated_case_count, status, priority, is_demo
)
VALUES
    ('66666666-6666-4666-8666-666666666601', 'ALT-DEMO-0001',
     'Existing Police Record – Verification Required',
     'An authorized record search at Katpadi Central DEMO Police Station returned an existing record requiring verification. Reference: CSR-DEMO-2025-101. Associated Cases: 2. Open the secure Police Officials PWA.',
     'VERIFICATION_REQUIRED', '11111111-1111-4111-8111-111111111101', '22222222-2222-4222-8222-222222222201',
     '33333333-3333-4333-8333-333333333301', '44444444-4444-4444-8444-444444444401',
     'CSR-DEMO-2025-101', 2, 'New', 'High', TRUE),
    ('66666666-6666-4666-8666-666666666602', 'ALT-DEMO-0002',
     'Existing Police Record – Verification Required',
     'An authorized record search at Katpadi Central DEMO Police Station returned an existing record requiring verification. Reference: CSR-DEMO-2026-088. Associated Cases: 3. Open the secure Police Officials PWA.',
     'VERIFICATION_REQUIRED', '11111111-1111-4111-8111-111111111101', '22222222-2222-4222-8222-222222222205',
     '33333333-3333-4333-8333-333333333306', '44444444-4444-4444-8444-444444444403',
     'CSR-DEMO-2026-088', 3, 'Acknowledged', 'Normal', TRUE),
    ('66666666-6666-4666-8666-666666666603', 'ALT-DEMO-0003',
     'Existing Police Record – Verification Required',
     'An authorized record search at Vellore North DEMO Police Station returned an existing record requiring verification. Reference: FIR-DEMO-2026-501. Associated Cases: 1. Open the secure Police Officials PWA.',
     'VERIFICATION_REQUIRED', '11111111-1111-4111-8111-111111111102', '22222222-2222-4222-8222-222222222208',
     NULL, '44444444-4444-4444-8444-444444444406',
     'FIR-DEMO-2026-501', 1, 'New', 'High', TRUE)
ON CONFLICT (id) DO NOTHING;

-- ----------------------------------------------------------------------------
-- 7. Initial Audit Log Entry (DEMO)
-- ----------------------------------------------------------------------------
INSERT INTO public.audit_logs (
    id, user_email, user_role, action, entity_type, record_id, station_id, reason, metadata
)
VALUES
    ('77777777-7777-4777-8777-777777777701', 'system-seed@police-demo.local', 'super_admin',
     'DEMO_SEED_INITIALIZED', 'system', 'DEMO-SEED-V1', '11111111-1111-4111-8111-111111111101',
     'Initial fictional DEMO seed data loaded for verification and testing.',
     '{"stations": 3, "persons": 20, "csrs": 8, "firs": 8, "cases": 8}'::jsonb)
ON CONFLICT (id) DO NOTHING;
