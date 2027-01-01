# ARVIKA Business Management Software — Regression Test Report

**Repository:** `D:\ARVIKA` (`main`, post-remediation build `2.1.0`)  
**Target Runtime:** Node.js `v24.24.0` LTS (`D:\ARVIKA\tests\.tmp\node-v24-lts\node-v24.24.0-win-x64\node.exe`)  
**Baseline Tag:** `master-audit-baseline` (`a608936`)  
**Date:** 2026-12-31

---

## 1. Compiler & Bundle Verification

| Check | Command | Outcome | Observed Output |
| :--- | :--- | :---: | :--- |
| Backend Typecheck | `npm run --workspace=@arvika/backend typecheck` | **PASS** | `tsc --noEmit` exited `0` |
| Frontend Typecheck | `npm run --workspace=@arvika/frontend typecheck` | **PASS** | `tsc --noEmit` exited `0` |
| Backend Build | `npm run --workspace=@arvika/backend build` | **PASS** | `tsc` exited `0` |
| Frontend Production Build | `npm run --workspace=@arvika/frontend build` | **PASS** | `vite v8.4.6`: `2262 modules transformed`, `dist/index.html` (`0.91 kB`), `dist/assets/index-Cbkx7Bbv.css` (`35.59 kB`), `dist/assets/index-BkPz8N2A.js` (`470.32 kB`) in `202ms` |

---

## 2. Automated Test Suite Results (Node.js `v24.24.0` LTS)

Command executed:
```text
.\tests\.tmp\node-v24-lts\node-v24.24.0-win-x64\node.exe --test tests\phase0.test.js tests\phase1.test.js tests\phase1_sqft.test.js tests\branding_theme.test.js tests\phase2_comprehensive.test.js tests\phase2_1_standalone_sqft.test.js tests\master_audit_fixes.test.js
```

**Overall Run Summary:** `17 / 17` tests **PASS**, `0` failed, `0` skipped, `0` cancelled (`798.3644ms`).

| Test File | Tests Covered | Result |
| :--- | :--- | :---: |
| [phase0.test.js](file:///D:/ARVIKA/tests/phase0.test.js) | Database schema & FK/WAL, `crypto.scrypt` auth hashing, HTTP security/CSRF/Host/Origin/session lifecycle/backup & restore | **3 / 3 PASS** |
| [phase1.test.js](file:///D:/ARVIKA/tests/phase1.test.js) | Money & GST BigInt engine (disabled GST, intra-state CGST/SGST odd paisa, inter-state IGST), Phase 1 CRUD/quotations/invoices/payments/reports/audit | **2 / 2 PASS** |
| [phase1_sqft.test.js](file:///D:/ARVIKA/tests/phase1_sqft.test.js) | Room measurement engine, epoxy coatings/labour/discount pricing (disabled vs intra vs inter GST), quotation persistence & invoice conversion | **3 / 3 PASS** |
| [branding_theme.test.js](file:///D:/ARVIKA/tests/branding_theme.test.js) | Color extraction & dynamic theme tokens (light/dark separation, `surfaceMuted` secondary button, brown guard), image MIME/magic-byte validation, branding API persistence & isolation | **3 / 3 PASS** |
| [phase2_comprehensive.test.js](file:///D:/ARVIKA/tests/phase2_comprehensive.test.js) | Validation, inter-state GST, invoice editing, quotation lifecycle, partial/full payments, reports, SQLite restart persistence | **1 / 1 PASS** |
| [phase2_1_standalone_sqft.test.js](file:///D:/ARVIKA/tests/phase2_1_standalone_sqft.test.js) | Standalone Sqft shared engine (quantities, decimals, ft+in, invalid values, large areas), API zero DB side effects & quotation integration | **2 / 2 PASS** |
| [master_audit_fixes.test.js](file:///D:/ARVIKA/tests/master_audit_fixes.test.js) | Targeted regression suite for `BG-02`, `BG-05`, `BG-06`, `BG-07`, `BG-09`, `BG-11`, `BG-13`, `BG-16`, `BG-19` (unit + full HTTP integration) | **3 / 3 PASS** |

---

## 3. Packaged Bundle Verification (`scripts/test-a-packaged.js`)

Executed against `D:\ARVIKA\installer\package` using `.\tests\.tmp\node-v24-lts\node-v24.24.0-win-x64\node.exe scripts\test-a-packaged.js` with Windows Smart App Control `On`:
- Bundled `runtime\node.exe` verified as `v24.24.0` with native `better-sqlite3` loading cleanly.
- Server started on loopback `127.0.0.1` (`200 /api/health` `version: 2.1.0`), served built SPA (`/`), `/api/branding/public`, admin setup & cookie/CSRF login, catalog CRUD, `710 sqft` calculator (`₹82,600.00` total with `₹1,000` pre-GST discount and `18%` GST), quotation -> invoice conversion -> partial payment -> reports, online backup/restore with active session continuity, and clean shutdown (`exit 0`).
- **Outcome:** **PASS** (`TEST A SUMMARY: ALL CHECKS PASSED (SAC ON)`).

---

## 4. Isolated E2E Scenario (`710 sqft` Floor Estimate to Partial Payment & Restore)

Independently executed by Stage 5 Tester (`tester` subagent) against compiled `backend/dist/server.js` using Node `v24.24.0` LTS and a disposable temporary `LOCALAPPDATA` directory:
- Rooms (`Hall` 20×20, `Bedroom 1` 15×10, `Kitchen` 10×10, `Balcony` 12×5): `710000` milli-sqft (`710 sqft`).
- Standalone estimate vs Quotation (`Primer coating ₹40/sqft` + `Clear coat ₹60/sqft`, `₹1,000` discount, `18%` intra-state GST): exact parity (`subtotal = 7100000`, `discount = 100000`, `taxable = 7000000`, `cgst = 630000`, `sgst = 630000`, `total = 8260000` paise).
- Conversion -> partial payment (`3260000` paise): invoice `status = partial`, `balance_due_paise = 5000000` paise; Dashboard & Reports totals matched; online backup & restore preserved session (`sessionPreserved: true`, `requiresRelogin: false`); graceful shutdown exited `0`.

---

## 5. Pending Interactive / Environment Regression Items

| Check | Status | Notes |
| :--- | :---: | :--- |
| Live Chromium/Chrome interactive UI walkthrough | **BLOCKED** | Chrome DevTools remote debugging unavailable (`DevToolsActivePort` `ENOENT`); code + built SPA verified instead. |
| Interactive Edge A4 Print Preview (`PrintDocumentModal`, `PrintReportModal`, `PrintMeasurementSheetModal`) | **NOT TESTED** | Requires manual Edge/Chrome print preview inspection by the owner. |
| Physical offline disconnect check | **NOT TESTED** | Localhost architectural isolation verified; physical network-off verification pending owner test. |
| Clean Windows second-laptop installer test (Test B) | **NOT TESTED** | Pending execution of `ARVIKA-Setup.exe` by owner/user. |
