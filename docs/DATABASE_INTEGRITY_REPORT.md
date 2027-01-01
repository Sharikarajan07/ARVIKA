# ARVIKA Business Management Software — Database Integrity Report

**Repository:** `D:\ARVIKA`  
**Database Engine:** SQLite via `better-sqlite3` (`WAL` journal mode, `PRAGMA foreign_keys = ON`)  
**Live User Database:** `%LOCALAPPDATA%\ARVIKA\data\arvika.db` (`C:\Users\shaar\AppData\Local\ARVIKA\data\arvika.db`)  
**Baseline Safety Backup Created (Stage 0):** `C:\Users\shaar\AppData\Local\ARVIKA\data\backups\master-audit-baseline-2026-12-31T18-54-21-651Z.db` (`4,149,248` bytes, `integrityCheck: 'ok'`)

---

## 1. Live Production Database Read-Only Verification

Inspected directly after Stage 5 using Node.js `v24.24.0` LTS (`new Database(dbPath, { readonly: true })`):

| Check | Observed Result | Status |
| :--- | :--- | :---: |
| `PRAGMA integrity_check` | `ok` | **PASS** |
| `PRAGMA foreign_key_check` | `[]` (zero violations) | **PASS** |
| Schema Migrations Applied (`schema_migrations`) | `001_initial_schema`, `002_phase1_schema`, `003_phase1_sqft_calculator`, `004_business_branding` *(Migration `005_measurement_quantity` applies automatically on next startup of v2.1.0)* | **PASS** |
| Existing Data Preservation | `businesses: 1`, `users: 1`, `customers: 5`, `suppliers: 4`, `items: 6`, `quotations: 4`, `invoices: 6`, `payments: 4`, `audit_logs: 34` (0 records deleted or mutated) | **PASS** |

---

## 2. Schema Inventory & Constraints (Migrations `001`–`005`)

Migrations `001_initial_schema` through `005_measurement_quantity` remain backward-compatible and unmodified:
- **`001_initial_schema`:** `businesses` (`ARVIKA Resin & Design`, default `gst_enabled = 0, gstin = NULL`), `users`, `customers`, `sessions`
- **`002_phase1_schema`:** `suppliers`, `categories`, `units` (8 seeded defaults), `items`, `quotations`, `quotation_items`, `invoices`, `invoice_items`, `payments`, `audit_logs`
- **`003_phase1_sqft_calculator`:** `quotation_measurements`, `quotation_material_estimates`
- **`004_business_branding`:** `business_branding`
- **`005_measurement_quantity`:** `quantity` column addition for room/section measurement entries (`phase2_1_standalone_sqft`)

---

## 3. Remediated Data & Financial Integrity Safeguards

1. **Pre-GST Discount & Integer Paise Accuracy (`BG-02`, `BG-13`):**
   - `calculateDocumentTotals` in [money.ts](file:///D:/ARVIKA/backend/src/domain/money.ts) uses BigInt paise arithmetic, enforces `0 <= documentDiscountPaise <= taxableBase`, and proportionally distributes document discount across lines using largest-remainder allocation *before* computing CGST/SGST/IGST.
   - Upper bounds (`MAX_DIMENSION_FT = 1_000_000n`, `MAX_QUANTITY_MILLI = 1_000_000_000n`, `MAX_SAFE_PAISE`) reject overflow inputs with `400`.
2. **Historical Document Snapshot Preservation (`BG-07`):**
   - `PUT /api/quotations/:id` and `PUT /api/invoices/:id` preserve existing `customer_*_snapshot` values when `customer_id === null` unless explicit override snapshot fields are provided, protecting invoices linked to deleted customers.
3. **Referential & State Guards (`BG-09`, `BG-11`):**
   - Rejected quotations (`status === 'rejected'`) cannot be edited or converted (`409 Conflict`).
   - Categories and units block case-insensitive duplicates (`409`) and block deletion (`409`) when referenced by rows in `items`.
4. **Online Backup & Session-Safe Restore (`BG-05`):**
   - Backups are created via SQLite's online backup API (`sqlite-backup`) and validated before replacement.
   - Restoring from backup now preserves the active admin session when the same `user_id` (`is_active = 1`) + `business_id` exist in the restored DB (`requiresRelogin: false`), or returns `requiresRelogin: true` cleanly otherwise.
5. **Local Calendar Date Consistency (`BG-16`):**
   - Replaced UTC `toISOString().slice(0, 10)` document/conversion defaults with local calendar dates (`getLocalDateString`) so IST-timezone financial dates match local business dates.

---

## 4. Storage Separation Guarantee

Database files remain stored in `%LOCALAPPDATA%\ARVIKA\data\arvika.db` outside the installation directory (`{autopf}\ARVIKA` / `installer\package\`), and `installer/arvika.iss` marks `{localappdata}\ARVIKA\data` with `uninsneveruninstall` so upgrades and uninstalls preserve business data.
