# ARVIKA Business Management Software — Bug & Gap Register (Stage 5 Verified)

**Repository:** `D:\ARVIKA`  
**Stage 1 Baseline:** `main` · `master-audit-baseline` (`a608936`)  
**Stage 5 Re-verification Date:** 2026-12-31  
**Target Runtime:** Node.js `v24.24.0` LTS (`D:\ARVIKA\tests\.tmp\node-v24-lts\node-v24.24.0-win-x64\node.exe`)  
**Security Posture:** Smart App Control `On` (unmodified) · Production DB (`%LOCALAPPDATA%\ARVIKA\data\arvika.db`) untouched

---

## 1. Historical Phase 2 Report Verification Note

The Stage 1 prompt referenced *"two confirmed bugs and 15 known gaps from the existing Phase 2 report"*. Inspection of all historical documentation in `docs/` confirms:
- [PHASE_2_STABILIZATION_REPORT.md](file:///D:/ARVIKA/docs/PHASE_2_STABILIZATION_REPORT.md) (dated `2026-12-30`) **does not contain an identifiable numbered list of 2 confirmed bugs and 15 known gaps**. Its Section 1 lists 10 module-level rows (`8 FIXED`, `1 PASS`, `1 FIXED`), Sections 2–4 summarize Sqft/Theme/DB results (`12/12` automated tests `PASS`, `1 NOT TESTED` browser walkthrough), and Section 6 (*Remaining Known Issues / Next Step Before Phase 3*) lists only **2** items: (1) Manual Browser Verification (`NOT TESTED`), and (2) Restart Backend Process.
- [PHASE_2_1_STANDALONE_SQFT_REPORT.md](file:///D:/ARVIKA/docs/PHASE_2_1_STANDALONE_SQFT_REPORT.md) similarly lists only **1** `NOT TESTED` item (Interactive Browser Check).

No historical items were fabricated. All **20** bugs and gaps (`BG-01` through `BG-20`) were independently discovered in Stage 1 and independently re-verified in Stage 5 after remediation.

---

## 2. Severity & Stage 5 Status Summary

| Severity | Total | `FIXED` | Remaining `FAIL` | IDs |
| :--- | :---: | :---: | :---: | :--- |
| **Critical** | 0 | 0 | 0 | — |
| **High** | 5 | 5 | 0 | `BG-01`, `BG-02`, `BG-03`, `BG-04`, `BG-05` |
| **Medium** | 10 | 10 | 0 | `BG-06`, `BG-07`, `BG-08`, `BG-09`, `BG-10`, `BG-11`, `BG-12`, `BG-13`, `BG-14`, `BG-15` |
| **Low** | 5 | 5 | 0 | `BG-16`, `BG-17`, `BG-18`, `BG-19`, `BG-20` |
| **Total** | **20** | **20** | **0** | `BG-01` – `BG-20` |

> **Stage 5 Build & Suite Evidence:** `npm run typecheck` (0 errors), `npm run build` (`vite build` 2262 modules in `219ms`), `17/17` tests `PASS` across all 7 test files under Node `v24.24.0` LTS (`934.32ms`), `scripts/test-a-packaged.js` `PASS`, isolated live `710 sqft` E2E `PASS`, and `D:\ARVIKA\installer\output\ARVIKA-Setup.exe` compiled (`33,584,632` bytes). Note: interactive live-browser print/DOM rendering and second-laptop Test B remain `NOT TESTED` (recorded in `COMPLETE_TEST_AUDIT.md`).

---

## 3. Detailed Bug & Gap Register

### BG-01 — Print Report Renders a Completely Blank Page — **FIXED**
- **Severity:** High · **Stage 5 Status:** **FIXED**
- **Module:** K (Reports) / N (Print Layouts)
- **Root Cause (Stage 1):** [App.tsx](file:///D:/ARVIKA/frontend/src/App.tsx) wrapped `<ReportsView />` inside `<div className="no-print min-h-screen flex">`, so calling `window.print()` hid the entire report via `@media print { .no-print { display: none !important; } }`.
- **Stage 5 Verification:** Added [PrintReportModal.tsx](file:///D:/ARVIKA/frontend/src/components/PrintReportModal.tsx) rendered outside the `.no-print` shell in [App.tsx](file:///D:/ARVIKA/frontend/src/App.tsx#L502-L526); [ReportsAndSettings.tsx](file:///D:/ARVIKA/frontend/src/components/ReportsAndSettings.tsx#L168-L176) opens `PrintReportModal` via `onPrintReport`. Verified built strings (`All Time Open Invoices`, `Offline Local SQLite Report`) in `frontend/dist/assets/index-BkPz8N2A.js` and clean `tsc`/`vite build`. (Live browser print dialog remains `NOT TESTED`.)

### BG-02 — Document-Level Discount Applied After GST Calculation — **FIXED**
- **Severity:** High · **Stage 5 Status:** **FIXED**
- **Module:** H (Quotations) / I (Sales Invoices) / M (Standalone Sqft Calculator)
- **Root Cause (Stage 1):** `calculateDocumentTotals` in [money.ts](file:///D:/ARVIKA/backend/src/domain/money.ts) subtracted `documentDiscountPaise` after per-line GST calculation, causing a mismatch against `/api/quotations/calculate-sqft` (`₹82,780` vs `₹82,600` on `710 sqft @ ₹100`, `₹1,000` discount, `18%` GST).
- **Stage 5 Verification:** Updated [money.ts](file:///D:/ARVIKA/backend/src/domain/money.ts#L140-L235) to proportionally allocate `documentDiscountPaise` across line taxable bases using deterministic BigInt largest-remainder distribution *before* computing CGST/SGST/IGST. Verified by `master_audit_fixes.test.js` (`BG-02` unit & API parity tests), `test-a-packaged.js`, and isolated live Node `v24.24.0` E2E (`710 sqft @ ₹100 = ₹71,000`, `₹1,000` discount, `₹70,000` taxable, `₹6,300` CGST + `₹6,300` SGST = `₹82,600` exact parity across Standalone, Quotation, Invoice, and Reports).

### BG-03 — CSV Exports Lack Formula Injection (DDE) Protection — **FIXED**
- **Severity:** High · **Stage 5 Status:** **FIXED**
- **Module:** K (Reports) / M (Standalone Sqft Calculator)
- **Root Cause (Stage 1):** `csvCell` in `ReportsAndSettings.tsx` and `StandaloneSqftPage.tsx` emitted leading `=`, `+`, `-`, `@`, `\t`, `\r` characters unescaped.
- **Stage 5 Verification:** Consolidated `csvCell` into [formatters.ts](file:///D:/ARVIKA/frontend/src/utils/formatters.ts#L31-L40), prefixing non-numeric strings starting with `[=+\-@\t\r]` with `'` while preserving negative numbers (`-123.45`). Imported by both [ReportsAndSettings.tsx](file:///D:/ARVIKA/frontend/src/components/ReportsAndSettings.tsx#L11) and [StandaloneSqftPage.tsx](file:///D:/ARVIKA/frontend/src/components/StandaloneSqftPage.tsx#L18); compiled into `frontend/dist/assets/index-BkPz8N2A.js`.

### BG-04 — Stale Phase 0 Installer Package & Node Runtime Mismatch (`v25.3.0` Instead of `v24.24.0` LTS) — **FIXED**
- **Severity:** High · **Stage 5 Status:** **FIXED**
- **Module:** P (Installer & Deployment)
- **Root Cause (Stage 1):** `installer/package/` held stale Phase 0 files with `node.exe v25.3.0`; `scripts/package-poc.js` copied `process.execPath` unconditionally; `installer/arvika.iss` targeted `ARVIKA-Phase0-Setup`; `scripts/test-a-packaged.js` only probed Phase 0 routes.
- **Stage 5 Verification:**
  - [package-poc.js](file:///D:/ARVIKA/scripts/package-poc.js) enforces Node `v24.24.0` LTS, verifies `routes/phase1.js` + `routes/branding.js` + `frontend/dist/index.html`, and runs a native `better-sqlite3` load test with the bundled `node.exe`.
  - Bundled `D:\ARVIKA\installer\package\runtime\node.exe --version` confirmed as `v24.24.0` with `Valid` Authenticode signature (`CN=OpenJS Foundation`).
  - [test-a-packaged.js](file:///D:/ARVIKA/scripts/test-a-packaged.js) executed under Node `v24.24.0` LTS: **ALL CHECKS PASSED (SAC ON)** covering health (`2.1.0`), SPA, branding, setup/login, catalog, `710 sqft` calculator, quotation->invoice->payment->reports, backup/restore session continuity, clean `exit 0`, and isolated `LOCALAPPDATA` DB storage.
  - [arvika.iss](file:///D:/ARVIKA/installer/arvika.iss) updated (`2.1.0`, `OutputBaseFilename=ARVIKA-Setup`); `D:\ARVIKA\installer\output\ARVIKA-Setup.exe` compiled (`33,584,632` bytes, SHA-256 `BC89A7C8B17432011A0F5745DEA841C9FAE00E0E82FDF334FF749C3F4BE0389A`, `NotSigned` installer executable; note legacy `ARVIKA-Phase0-Setup.exe` remains in `installer/output/` from Dec 27).

### BG-05 — Database Restore Invalidates Active Session Cookie — **FIXED**
- **Severity:** High · **Stage 5 Status:** **FIXED**
- **Module:** O (Backup & Restore)
- **Root Cause (Stage 1):** Restoring a backup created before the active login deleted the caller's session row, causing immediate `401` on `SettingsView` post-restore `onReloadAll()`.
- **Stage 5 Verification:** [backup.ts](file:///D:/ARVIKA/backend/src/database/backup.ts#L162-L265) captures the active session before closing `currentDb` and re-inserts it in `restoredDb` if the same active user & business exist (`sessionPreserved: true, requiresRelogin: false`), otherwise returning `requiresRelogin: true`. [App.tsx](file:///D:/ARVIKA/frontend/src/App.tsx) and [ReportsAndSettings.tsx](file:///D:/ARVIKA/frontend/src/components/ReportsAndSettings.tsx) route `requiresRelogin` back to login cleanly. Verified in `master_audit_fixes.test.js` (both cases), `test-a-packaged.js`, and isolated live E2E.

### BG-06 — Malformed Percent-Encoding in `Cookie` Header Causes HTTP 500 — **FIXED**
- **Severity:** Medium · **Stage 5 Status:** **FIXED**
- **Module:** B (Auth & Security)
- **Stage 5 Verification:** `parseCookieHeader` in [session.ts](file:///D:/ARVIKA/backend/src/auth/session.ts) wraps `decodeURIComponent` in `try/catch`; verified in `master_audit_fixes.test.js` (`arvika_session=%E0%A4%A` -> `401`, no `URIError` 500).

### BG-07 — Editing Unpaid Invoice or Quotation with `customer_id = null` Overwrites Snapshot — **FIXED**
- **Severity:** Medium · **Stage 5 Status:** **FIXED**
- **Module:** D (Customers) / H (Quotations) / I (Sales Invoices)
- **Stage 5 Verification:** Backend `PUT` handlers in `phase1.ts` and `DocumentComposer` in [DocumentPages.tsx](file:///D:/ARVIKA/frontend/src/components/DocumentPages.tsx#L148-L270) preserve existing `customer_*_snapshot` values when `customer_id === null` and expose an editable walk-in customer name field. Verified in `master_audit_fixes.test.js`.

### BG-08 — Missing `due_date`, `valid_until`, and `terms` Inputs in UI Composer & Print View — **FIXED**
- **Severity:** Medium · **Stage 5 Status:** **FIXED**
- **Module:** H (Quotations) / I (Sales Invoices) / N (Print Layouts)
- **Stage 5 Verification:** `DocumentComposer` ([DocumentPages.tsx](file:///D:/ARVIKA/frontend/src/components/DocumentPages.tsx)) exposes `valid_until`, `due_date`, and `terms`; [PrintDocumentModal.tsx](file:///D:/ARVIKA/frontend/src/components/PrintDocumentModal.tsx#L139-L144) renders `Valid Until` and `Due Date`. Verified by inspection & `tsc`/`vite build`.

### BG-09 — Rejected Quotations Can Be Edited and Converted to Invoices — **FIXED**
- **Severity:** Medium · **Stage 5 Status:** **FIXED**
- **Module:** H (Quotations)
- **Stage 5 Verification:** `phase1.ts` rejects `PUT /api/quotations/:id` and `POST /api/quotations/:id/convert` with `409 Conflict` when `status === 'rejected'`; `QuotationsView` hides `Edit`/`Convert` on `rejected` quotations. Verified in `master_audit_fixes.test.js`.

### BG-10 — Supplier `notes` and Item `description` / `is_active` Silently Wiped on UI Edit — **FIXED**
- **Severity:** Medium · **Stage 5 Status:** **FIXED**
- **Module:** E (Suppliers) / F (Products & Services)
- **Stage 5 Verification:** [CatalogPages.tsx](file:///D:/ARVIKA/frontend/src/components/CatalogPages.tsx#L305-L535) adds `Notes` to `SuppliersView` and `Description` + `is_active` toggle to `ItemsView` (plus `phase1.ts` preserves omitted fields cleanly). Verified by inspection & `tsc`/`vite build`.

### BG-11 — Category Duplicates Case-Sensitive & Referenced Unit/Category Deletion Silently Nulls Item FKs — **FIXED**
- **Severity:** Medium · **Stage 5 Status:** **FIXED**
- **Module:** G (Categories & Units)
- **Stage 5 Verification:** `phase1.ts` enforces case-insensitive duplicate checks (`409`), adds `PUT /api/categories/:id` and `PUT /api/units/:id`, and rejects deletion (`409 Conflict`) when referenced by items; `SettingsView` adds inline edit/rename UI. Verified in `master_audit_fixes.test.js`.

### BG-12 — `Use in Quotation` Drops Measured SQFT Line Item When Rate Is Left Blank — **FIXED**
- **Severity:** Medium · **Stage 5 Status:** **FIXED**
- **Module:** M (Standalone Sqft Calculator) / H (Quotations)
- **Stage 5 Verification:** [DocumentPages.tsx](file:///D:/ARVIKA/frontend/src/components/DocumentPages.tsx#L166-L176) prefills the `SQFT` line item whenever `prefillSqft.totalAreaMilliSqft > 0`, defaulting `priceRupees` to `prefillSqft.rateRupees || '0'`. Verified by inspection & `tsc`/`vite build`.

### BG-13 — Standalone Sqft Live Banner Clears on Blank Row & Missing `MAX_SAFE_INTEGER` Guard — **FIXED**
- **Severity:** Medium · **Stage 5 Status:** **FIXED**
- **Module:** M (Standalone Sqft Calculator)
- **Stage 5 Verification:** [sqft.ts](file:///D:/ARVIKA/backend/src/domain/sqft.ts#L105-L170) enforces `1,000,000` ft, `1,000,000` qty, and `MAX_SAFE_MILLI` guards (`400` on overflow); [StandaloneSqftPage.tsx](file:///D:/ARVIKA/frontend/src/components/StandaloneSqftPage.tsx#L298-L355) calculates ready rows via `byRowIndex` without clearing the Grand Total when a blank row is added. Verified in `master_audit_fixes.test.js`.

### BG-14 — Manual Color HEX Text Input in `ThemeCustomizer` Rejects Interactive Typing — **FIXED**
- **Severity:** Medium · **Stage 5 Status:** **FIXED**
- **Module:** L (Settings & Branding)
- **Stage 5 Verification:** `HexColorControl` in [ThemeCustomizer.tsx](file:///D:/ARVIKA/frontend/src/components/branding/ThemeCustomizer.tsx) maintains local draft text state and commits valid 6-digit hex values cleanly. Verified by inspection & `tsc`/`vite build`.

### BG-15 — Print Layout Pagination Guards, Missing Taxable Subtotal Line & Internal Material Estimates — **FIXED**
- **Severity:** Medium · **Stage 5 Status:** **FIXED**
- **Module:** N (Print Layouts)
- **Stage 5 Verification:** [index.css](file:///D:/ARVIKA/frontend/src/index.css#L51-L71) adds `thead { display: table-header-group; }`, `tfoot { display: table-footer-group; }`, `tr { break-inside: avoid; }`; [PrintDocumentModal.tsx](file:///D:/ARVIKA/frontend/src/components/PrintDocumentModal.tsx#L244-L315) adds `print-avoid-break`, `Taxable Amount` when discounted, and opt-in `includeInternalMaterials` toggle. Verified in `frontend/dist/assets/index-Cbkx7Bbv.css` and `index-BkPz8N2A.js`.

### BG-16 — Default Document & Report Dates Use UTC Instead of Local System Date — **FIXED**
- **Severity:** Low · **Stage 5 Status:** **FIXED**
- **Module:** A / H / I / J / K / M
- **Stage 5 Verification:** Added `getLocalDateString` in `backend/src/domain/validation.ts` and [formatters.ts](file:///D:/ARVIKA/frontend/src/utils/formatters.ts#L8-L20), replacing UTC `toISOString().slice(0, 10)` defaults across backend & frontend. Verified in `master_audit_fixes.test.js`.

### BG-17 — `ConfirmDialog` Failures Render Error Behind Backdrop & Empty Open-Invoice Modal UX — **FIXED**
- **Severity:** Low · **Stage 5 Status:** **FIXED**
- **Module:** D / E / F / H / I / J / L
- **Stage 5 Verification:** [Modal.tsx](file:///D:/ARVIKA/frontend/src/components/ui/Modal.tsx#L140-L180) adds `error?: string | null` inside `ConfirmDialog` (wired across `CatalogPages.tsx`, `DocumentPages.tsx`, `ReportsAndSettings.tsx`, `App.tsx`); `PaymentsView` renders an inline alert when `openInvoices.length === 0`. Verified by inspection & `tsc`/`vite build`.

### BG-18 — Sales CSV Export Omits GST Breakdown Columns & Outstanding CSV Filename Uses Period Dates — **FIXED**
- **Severity:** Low · **Stage 5 Status:** **FIXED**
- **Module:** K (Reports)
- **Stage 5 Verification:** [ReportsAndSettings.tsx](file:///D:/ARVIKA/frontend/src/components/ReportsAndSettings.tsx#L93-L148) adds `Taxable`, `CGST`, `SGST`, `IGST` columns when `gstEnabled` is true and names the outstanding CSV `arvika-outstanding-invoices-as-of-${getLocalDateString()}.csv`. Verified by inspection & `tsc`/`vite build`.

### BG-19 — Password Trimming on Setup/Login & Non-Unique Global Username Schema — **FIXED**
- **Severity:** Low · **Stage 5 Status:** **FIXED**
- **Module:** B (Auth & Security)
- **Stage 5 Verification:** Password inputs in `routes/api.ts` preserve leading/trailing whitespace verbatim, and `/api/setup/admin` enforces case-insensitive global username conflict detection (`409`). Verified in `master_audit_fixes.test.js`.

### BG-20 — `package.json` Scripts Rely on System PATH `node` & Stale `installer/arvika.nsi` Remains — **FIXED**
- **Severity:** Low · **Stage 5 Status:** **FIXED**
- **Module:** P (Installer & Deployment)
- **Stage 5 Verification:** `scripts/package-poc.js` targets Node `v24.24.0` LTS regardless of caller `node` version, `package.json` updated (`2.1.0`, `test:all`, `test:packaged`, `package`), and stale `installer/arvika.nsi` removed (`Test-Path` -> `False`).
