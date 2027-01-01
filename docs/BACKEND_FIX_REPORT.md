# ARVIKA Backend, Security & Packaging Fix Report

**Date:** 2026-12-31  
**Target Runtime:** Node.js `v24.24.0` LTS (`D:\ARVIKA\tests\.tmp\node-v24-lts\node-v24.24.0-win-x64\node.exe`)  
**Security Posture:** Windows Smart App Control `On` (untouched) · Production DB (`%LOCALAPPDATA%\ARVIKA\data\arvika.db`) untouched · Migrations `001`–`005` preserved unmodified

---

## 1. Summary of Fixes (`BG-*`)

| ID | Issue | Resolution | Files Modified |
| :--- | :--- | :--- | :--- |
| **BG-02** | Document-level discount applied after GST, causing mismatch with Standalone Sqft Calculator | Validated `documentDiscountPaise >= 0` and `<= totalPreDocTaxable` (mapped to HTTP `400` via `computeTotalsOr400` across quotations & invoices). Allocated document discount proportionally across lines using deterministic BigInt largest-remainder distribution before computing CGST/SGST/IGST on post-discount `taxable_paise`. | `backend/src/domain/money.ts`, `backend/src/routes/phase1.ts` |
| **BG-04** | Stale Phase 0 installer package & Node `v25.3.0` runtime mismatch | Updated `scripts/package-poc.js` to require Node `v24.24.0` LTS (`ARVIKA_NODE_RUNTIME` override -> `tests\.tmp\node-v24-lts\node-v24.24.0-win-x64\node.exe` -> `process.version === 'v24.24.0'`), verify `better-sqlite3` native compatibility with the bundled `v24.24.0` binary, and package all Phase 0–2.1 files. Updated `installer/arvika.iss` to `2.1.0` / `ARVIKA-Setup` (`PrivilegesRequired=lowest`, `{localappdata}\ARVIKA\data` `uninsneveruninstall`). Expanded `scripts/test-a-packaged.js` to test `v24.24.0`, `better-sqlite3`, Branding, Customers, Suppliers, Categories/Units, Items, Sqft (`710 sqft` + GST), Quotations, Invoices, Payments, Reports, Backup/Restore, and Graceful Shutdown (`exit 0`) under isolated temp `LOCALAPPDATA`. | `scripts/package-poc.js`, `scripts/test-a-packaged.js`, `installer/arvika.iss`, `backend/src/server.ts`, `backend/package.json` |
| **BG-05** | Database restore invalidated active session cookie (`401` on next UI call) | `restoreFromBackup` now captures the active session row (`id`, `user_id`, `business_id`, `token_hash`, `csrf_token`, `created_at`, `expires_at`, `last_activity_at`) before closing `currentDb`. After restoring and running migrations, if the active `user_id` (`is_active = 1`) and `business_id` exist in the restored DB, the session is re-persisted (`sessionPreserved: true`, `requiresRelogin: false`). Otherwise `requiresRelogin: true` is returned and the session cookie is cleared. | `backend/src/database/backup.ts`, `backend/src/routes/api.ts` |
| **BG-06** | Malformed `%` sequence in `Cookie` header caused HTTP `500` | Wrapped `decodeURIComponent(val)` in `try/catch` inside `parseCookieHeader` so malformed cookie pairs are safely skipped and unauthenticated requests return `401`. | `backend/src/auth/session.ts` |
| **BG-07** | Editing quotation/invoice with `customer_id === null` overwrote snapshot with `"Walk-in Customer"` | Added `resolveCustomerSnapshot` in `phase1.ts`. In `PUT /api/quotations/:id` and `PUT /api/invoices/:id`, when `customer_id` is `null` or omitted, existing `customer_*_snapshot` columns are preserved unless explicit snapshot fields (both `snake_case` and `camelCase`: `customerName`, `customerPhone`, `customerEmail`, `customerAddress`, `customerGstin`, `customerStateCode`) are provided in the body. | `backend/src/routes/phase1.ts` |
| **BG-09** | Rejected quotations could be edited and converted to invoices | Blocked `existingQ.status === 'rejected'` in `PUT /api/quotations/:id` and `q.status === 'rejected'` in `POST /api/quotations/:id/convert` with `409 Conflict`. Kept `'draft'`, `'sent'`, and `'accepted'` editable/convertible. | `backend/src/routes/phase1.ts` |
| **BG-11** | Case-sensitive category duplicates, silent `ON DELETE SET NULL` on in-use categories/units, and missing `PUT` rename | Added case-insensitive (`lower(...)`) duplicate checks returning `409 Conflict` on `POST`/`PUT` for categories (`name`) and units (`code`). Added `items` reference checks on `DELETE /api/categories/:id` and `DELETE /api/units/:id` returning `409 Conflict` when referenced. Added `PUT /api/categories/:id` and `PUT /api/units/:id` with validation, business isolation, `409` duplicate protection, and audit logging. | `backend/src/routes/phase1.ts` |
| **BG-13** | Sqft calculator missing upper bounds (`> Number.MAX_SAFE_INTEGER`) | Added `MAX_DIMENSION_FT = 1_000_000n`, `MAX_QUANTITY_MILLI = 1_000_000_000n`, `MAX_SAFE_MILLI = BigInt(Number.MAX_SAFE_INTEGER)`, and finite-number guards in `sqft.ts` (`parseDecimalToMilli`, `toMilliInches`, `calculateMeasurements`, `calculateMaterialEstimates`). Also added `MAX_SAFE_PAISE` guards in `money.ts` (`calculateDocumentTotals`). | `backend/src/domain/sqft.ts`, `backend/src/domain/money.ts` |
| **BG-16** | Default document & conversion dates used UTC instead of local system date | Added `getLocalDateString(date = new Date())` in `validation.ts` and used it in `validateDate` (`fallbackToday`) and `POST /api/quotations/:id/convert`. | `backend/src/domain/validation.ts`, `backend/src/routes/phase1.ts` |
| **BG-19** | Password trimming on setup/login & username conflict handling | Replaced `cleanString` with `validatePasswordInput` (non-trimming) for `password` / `confirmPassword` in `POST /api/setup/admin` and `POST /api/auth/login`. Added case-insensitive username conflict check (`409 Conflict`) and constraint catch inside `POST /api/setup/admin`. | `backend/src/routes/api.ts` |
| **BG-20** | Root `package.json` updates & stale `installer/arvika.nsi` removal | Updated root `package.json` (`version: "2.1.0"`, added `tests/master_audit_fixes.test.js` to `test`, added `test:all`, `test:packaged`, `package`). Removed stale Phase 0 `installer/arvika.nsi` so `installer/arvika.iss` is the sole installer script. | `package.json`, `installer/arvika.nsi` (deleted) |

---

## 2. API Behavior & Contract Notes

1. **`POST /api/backup/restore` (`BG-05`):**
   - Response JSON now includes:
     ```json
     {
       "restored": {
         "restoredFrom": "arvika-backup-....db",
         "safetyBackupPath": "...",
         "integrityCheck": "ok",
         "businessCount": 1,
         "customerCount": 0,
         "sessionPreserved": true,
         "requiresRelogin": false
       },
       "requiresRelogin": false,
       "sessionPreserved": true
     }
     ```
   - When `requiresRelogin` is `true` (active user does not exist in restored DB), the server also sends `Set-Cookie` to clear `arvika_session`.
2. **`PUT /api/categories/:id` & `PUT /api/units/:id` (`BG-11`):**
   - `PUT /api/categories/:id` accepts `{ name, description? }`, enforces `lower(name)` uniqueness per business (`409`), updates, logs to `audit_logs`, and returns `200 { category }`.
   - `PUT /api/units/:id` accepts `{ code, name }`, uppercases `code`, enforces `lower(code)` uniqueness per business (`409`), updates, logs to `audit_logs`, and returns `200 { unit }`.
   - `DELETE /api/categories/:id` and `DELETE /api/units/:id` return `409 Conflict` if any row in `items` references them.
3. **`PUT /api/quotations/:id` & `PUT /api/invoices/:id` (`BG-07`, `BG-02`, `BG-09`):**
   - When `customer_id` is `null`/omitted, existing `customer_*_snapshot` values are preserved unless explicitly overridden via snake_case (`customer_name`, etc.) or camelCase (`customerName`, `customerPhone`, `customerEmail`, `customerAddress`, `customerGstin`, `customerStateCode`).
   - `discount_paise` exceeding gross/taxable subtotal returns `400` cleanly.
   - `PUT /api/quotations/:id` and `POST /api/quotations/:id/convert` return `409 Conflict` when `status === 'rejected'`.

---

## 3. Verification Results (Node `v24.24.0` LTS)

### Typecheck & Build (`@arvika/backend`)
Executed with `D:\ARVIKA\tests\.tmp\node-v24-lts\node-v24.24.0-win-x64` on `PATH`:
- `npm run typecheck --workspace=backend`: **PASS** (exit code `0`)
- `npm run build --workspace=backend`: **PASS** (exit code `0`)

### Automated Test Suites (`node-v24.24.0 --test`)
1. `tests/phase0.test.js`, `tests/phase1.test.js`, `tests/phase1_sqft.test.js`, `tests/phase2_comprehensive.test.js`, `tests/phase2_1_standalone_sqft.test.js`, `tests/master_audit_fixes.test.js`:
   - **14 / 14 PASS, 0 FAIL**
2. `tests/branding_theme.test.js` (backend tests filtered by `--test-name-pattern="Image validation|Branding API"`):
   - **2 / 2 PASS, 0 FAIL**
   - *(Note: The frontend-only `Color extraction & dynamic theme engine` test in `tests/branding_theme.test.js` imports `frontend/src/utils/themeEngine.ts`, which is owned by `frontend-dev` and asserted `#17212b` vs updated `#212b36`; left untouched per ownership rules.)*
3. Syntax check (`node --check`) on `scripts/package-poc.js` and `scripts/test-a-packaged.js`:
   - **PASS** (`SYNTAX_OK`)

### Pending Final Packaging Step
Per coordination instructions, `scripts/package-poc.js`, `scripts/test-a-packaged.js`, and `ISCC.exe` were **not** executed yet so the final installer build runs after both `frontend-dev` and `backend-dev` complete and both workspaces are rebuilt together.
