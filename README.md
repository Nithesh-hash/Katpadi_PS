# Centralized Police Record Management and Visitor Verification System

A complete, secure, multi-station full-stack system consisting of **two separate web applications** connected to **one centralized Supabase PostgreSQL/Auth/Storage project** and a **local Python FastAPI backend**:

1. **Central Admin Website (`admin-web/`)** — Restricted exclusively to the Super Administrator for managing police stations, centralized person records, CSR/FIR/case histories, official accounts, permissions, audit logs, and PDF reports.
2. **Police Officials PWA (`officials-pwa/`)** — Mobile-first Progressive Web Application for authorized station officials to search permitted records, perform authorized visitor documentation & manual identifier verification, receive/acknowledge alerts, view authorized case histories, and download permitted PDF reports.

---

## Safeguards & Legal Compliance

- **Authorized Manual Lookup Only**: Visitor verification uses verified identifiers (`CSR ID`, `FIR Number`, `Person ID`, institutionally approved identifiers) and manual officer verification. Webcam capture is strictly for authorized documentation—**no automated facial identification or criminal-history inference from facial appearance is implemented**.
- **Distinguished Record Categories**: Person records distinguish `Convicted`, `Accused`, `Suspect`, `Complainant`, `Witness`, and `Other`. A CSR entry, allegation, FIR, or pending investigation is never equated with a criminal conviction.
- **Station-Scoped Access & RLS**: Officials can only access stations and records they are explicitly authorized for, enforced both at the FastAPI authorization layer and via Supabase PostgreSQL Row Level Security (RLS).
- **Immutable Audit Trail**: All logins, searches, record creations/corrections/archivals, verification decisions, alert acknowledgements, and PDF generations/downloads are recorded in `audit_logs`, which blocks updates and deletions at the database trigger level.

---

## Project Structure

```text
Katpadi_PS/
├── admin-web/              # Application A: Central Admin Website (React + Vite + TS + Tailwind)
├── officials-pwa/          # Application B: Police Officials PWA (React + Vite + TS + PWA)
├── backend/                # Local Python 3.12+ FastAPI + ReportLab PDF + Supabase SDK
│   ├── app/
│   ├── scripts/seed_demo_data.py
│   └── tests/test_backend.py
├── supabase/
│   ├── migrations/
│   │   ├── 001_initial_schema.sql
│   │   └── 002_rls_policies.sql
│   └── seed.sql
├── documentation/
│   ├── ARCHITECTURE.md
│   └── TEST_SCENARIOS.md
└── README.md
```

---

## Step 1: Supabase Setup (Database, Auth & Private Storage)

1. Create a Supabase project in [Supabase Cloud](https://supabase.com).
2. Open the **SQL Editor** in Supabase and run the migrations in order:
   - `supabase/migrations/001_initial_schema.sql` (creates all 15 tables, indexes, full-text search triggers, immutable audit log triggers, and 4 private storage buckets)
   - `supabase/migrations/002_rls_policies.sql` (enables RLS and station-based access policies on all 15 tables and storage buckets)
3. Load the fictional DEMO dataset by running `supabase/seed.sql` in the SQL Editor.
4. Copy your project's `SUPABASE_URL`, `SUPABASE_ANON_KEY`, `SUPABASE_SERVICE_ROLE_KEY`, and `SUPABASE_JWT_SECRET` from **Project Settings -> API**.

---

## Step 2: Python FastAPI Backend (PowerShell)

```powershell
cd backend
python -m venv venv
.\venv\Scripts\Activate.ps1
pip install -r requirements.txt
Copy-Item .env.example .env
# Edit backend\.env with your Supabase credentials
```

Seed the fictional DEMO Auth accounts (1 Super Admin + 5 Officials) and sample 5-page PDF report into Supabase Auth & Storage:

```powershell
python scripts/seed_demo_data.py
```

Start the FastAPI backend locally at `http://localhost:8000`:

```powershell
uvicorn app.main:app --reload --host 127.0.0.1 --port 8000
```

Run backend automated tests:

```powershell
pytest -v
```

---

## Step 3: Central Admin Website (`admin-web/`)

```powershell
cd admin-web
npm install
Copy-Item .env.example .env
# Set VITE_SUPABASE_URL, VITE_SUPABASE_ANON_KEY, VITE_API_BASE_URL=http://localhost:8000
npm run dev
```

Runs at `http://localhost:5173`. (Never put `SUPABASE_SERVICE_ROLE_KEY` in any frontend `.env`.)

---

## Step 4: Police Officials PWA (`officials-pwa/`)

```powershell
cd officials-pwa
npm install
Copy-Item .env.example .env
# Set VITE_SUPABASE_URL, VITE_SUPABASE_ANON_KEY, VITE_API_BASE_URL=http://localhost:8000
npm run dev
```

Runs at `http://localhost:5174`.

---

## Demo Accounts (Created by `seed_demo_data.py`)

Default password (override via `DEMO_USER_PASSWORD` env var): `DemoPolice#2026!`

| Role | Email | Station Scope | App |
|---|---|---|---|
| Super Administrator | `admin.demo@police-demo.local` | All Stations | Central Admin Website |
| Station Commander | `kavitha.katpadi@police-demo.local` | `STN-DEMO-01` (Katpadi Central DEMO) | Police Officials PWA |
| Verification Officer | `deepa.katpadi@police-demo.local` | `STN-DEMO-01` (Katpadi Central DEMO) | Police Officials PWA |
| Station Commander | `manoj.vellore@police-demo.local` | `STN-DEMO-02` (Vellore North DEMO) | Police Officials PWA |
| Station Commander | `arun.gudiyatham@police-demo.local` | `STN-DEMO-03` (Gudiyatham West DEMO) | Police Officials PWA |
| Duty Officer (No PDF) | `raghav.vellore@police-demo.local` | `STN-DEMO-02` (Vellore North DEMO) | Police Officials PWA |

---

## Deployment Notes (Vercel + Future Backend Migration)

- **Admin Website (`admin-web/`)** and **Officials PWA (`officials-pwa/`)** are completely independent Vite apps with their own `package.json`, `.env`, and `vercel.json` SPA routing rewrites. Deploy each directory as a separate Vercel project.
- **Localhost vs Remote Notifications**: During localhost development, `LOCALHOST_NOTIFICATION_SIMULATION=true` displays clearly labelled simulation banners and delivers in-app + simulated alerts. For remote PWA deployment, host the FastAPI backend on an institution-approved HTTPS server, update `VITE_API_BASE_URL`, configure `CORS_ORIGINS`, and supply VAPID keys for remote Web Push delivery.
