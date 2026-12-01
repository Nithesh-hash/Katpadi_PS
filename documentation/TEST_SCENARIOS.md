# Demo Test Scenarios Verification Guide (Scenarios A–H)

All demo records are strictly fictional and labelled `DEMO`.

## Test Scenarios

| Scenario | How to Test | Expected Behavior |
|---|---|---|
| **A. Search returns no existing record** | In Officials PWA **Search** or **Visitor Verification**, search for `NONEXISTENT-999`. | Displays `"No Existing Record Found"` state cleanly without error. |
| **B. Search returns one existing person record** | Sign in as `kavitha.katpadi@police-demo.local` and search `PRS-DEMO-0001` (`Ramesh Babu DEMO`). | Returns 1 match (`result_state = "single_match"`) with prominent verification notice, CSRs, FIRs, and 2 cases. |
| **C. Search returns multiple possible records requiring disambiguation** | Sign in as Super Admin (`admin-web`) and search `Karthik` (or `Sundar` in `STN-DEMO-01`). | Returns multiple matching records with `requires_disambiguation = true` and a prominent disambiguation banner. |
| **D. Record contains multiple CSR entries** | Open `PRS-DEMO-0001` (`Ramesh Babu DEMO`) or `PRS-DEMO-0004` (`Meenakshi Devi DEMO`). | Lists 2+ CSR entries with distinct dates, categories, and statuses. |
| **E. Record contains multiple FIR and case references** | Open `PRS-DEMO-0001` or `PRS-DEMO-0005` (`Selvamani Natarajan DEMO`). | Lists multiple FIR numbers and associated case records across linked stations. |
| **F. Case history contains pending, closed, and disposed cases** | Open `PRS-DEMO-0005` (`Selvamani Natarajan DEMO`). | Displays `Disposed` (`CASE-DEMO-2023-0088`), `Closed` (`CASE-DEMO-2024-0219`), and `Pending Investigation` (`CASE-DEMO-2026-0305`). |
| **G. PDF generation with missing fields** | Open `PRS-DEMO-0006` (`Lakshmi Narayanan DEMO`) and click **Generate Case History PDF**. | Generates a 5-page ReportLab PDF explicitly displaying `"Not Available in Records"` for missing DOB, Address, Contact, Photo, Reviewing Officer, and Court Reference, plus the mandatory verification disclaimer. |
| **H. Unauthorized officer attempts to access another station's records** | Sign in as Katpadi Officer (`kavitha.katpadi@police-demo.local`, `STN-DEMO-01`) and request `PRS-DEMO-0008` (`STN-DEMO-02` Vellore North) or search `station_id` for `STN-DEMO-02`. | Backend returns `HTTP 403 Forbidden` (`Cross-station access denied`) and RLS blocks direct database access. |
