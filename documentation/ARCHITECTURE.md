# System Architecture & Security Design

## 1. Multi-Application Architecture

- **Application A (`admin-web`)**: Exclusive administrative console for the Super Administrator (`profiles.role = 'super_admin'`). Public registration is disabled; official accounts are provisioned exclusively via `POST /api/admin/officials` using the Supabase Admin Auth API on the backend.
- **Application B (`officials-pwa`)**: Mobile-first PWA with `manifest.webmanifest` and `sw.js` Service Worker. Officials sign in via Supabase Auth and receive station-scoped data validated against `station_user_assignments`.
- **Backend (`backend/`)**: FastAPI service acting as the policy enforcement point for:
  - JWT validation (`SUPABASE_JWT_SECRET` / Supabase Auth `get_user`)
  - Station-level authorization checks (`verify_station_access`, `verify_person_access`)
  - ReportLab 5-page Case History PDF generation and CSR PDF generation
  - Private Supabase Storage uploads & expiring signed URL issuance
  - Automated alert fan-out to assigned station officials
  - Immutable `audit_logs` recording

## 2. Centralized Database Schema (15 Tables)

1. `profiles`
2. `police_stations`
3. `station_user_assignments`
4. `person_records` (with `tsvector` + GIN full-text search index and `pg_trgm` name index)
5. `csr_records`
6. `fir_records`
7. `case_records`
8. `visitor_events`
9. `verification_requests`
10. `alerts`
11. `alert_recipients`
12. `notification_subscriptions`
13. `generated_reports`
14. `audit_logs` (PostgreSQL triggers prevent `UPDATE` and `DELETE`)
15. `record_documents`

## 3. Private Storage Buckets

- `person-photos` (5 MB max, JPEG/PNG/WebP)
- `case-documents` (15 MB max, PDF/JPEG/PNG/WebP)
- `visitor-captures` (5 MB max, JPEG/PNG/WebP)
- `generated-reports` (20 MB max, PDF)

All buckets have `public = FALSE`. Access is granted strictly via short-lived signed URLs (`SIGNED_URL_EXPIRY_SECONDS=300`) after backend authorization checks.
