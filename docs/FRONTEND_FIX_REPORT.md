# ARVIKA Business Management Software — Frontend Fix & UI/UX Upgrade Report

**Repository:** `D:\ARVIKA`  
**Scope:** `frontend/**` only (no `backend/**`, `installer/**`, `scripts/**`, or `tests/**` files modified)  
**Date:** 2026-12-31  
**Baseline References:**  
- [UI_DESIGN_AUDIT.md](file:///D:/ARVIKA/docs/UI_DESIGN_AUDIT.md)  
- [BUG_AND_GAP_REGISTER.md](file:///D:/ARVIKA/docs/BUG_AND_GAP_REGISTER.md)

---

## 1. Executive Summary

All frontend defects (`BG-01`, `BG-03`, `BG-05` UI continuity, `BG-07`, `BG-08`, `BG-09`, `BG-10`, `BG-11` UI edit/conflict handling, `BG-12`, `BG-13`, `BG-14`, `BG-15`, `BG-16`, `BG-17`, `BG-18`) and Stage 2 UI/UX audit findings (`UI-P1`–`P5`, `UI-C1`–`C5`, `UI-A1`–`A7`, `UI-F1`–`F10`, Dark Mode contrast, responsive breakpoints `< 1024px` & `1366×768` / `1920×1080`, and logo extraction refinements) have been implemented and verified via TypeScript (`tsc --noEmit`) and Vite production build (`vite build`).

---

## 2. Design Tokens, Branding & Accessibility Fixes

| File | Changes Made | Audit / Bug IDs |
| :--- | :--- | :--- |
| [index.html](file:///D:/ARVIKA/frontend/index.html) | Replaced hardcoded `#2563eb` SVG favicon with ARVIKA luxury SVG (`#0b0d12` + `#087f8c` + `#d6a747`); removed `bg-slate-50 text-slate-900` from `<body>` to prevent light flash in dark mode. | `UI-C1` |
| [theme.css](file:///D:/ARVIKA/frontend/src/styles/theme.css) | Added `--sidebar-border`, `--sidebar-hover`, `--banner-pill-bg`, `--banner-pill-text`, `--banner-pill-border`, `--focus-ring`, and `--backdrop-bg`; upgraded `.themed-input:focus` to themed border + `3px` `--focus-ring`; added `accent-color: var(--brand-primary)` on checkboxes and radios. | `UI-A6`, `UI-C3`, `UI-C5`, Section 5 |
| [themeEngine.ts](file:///D:/ARVIKA/frontend/src/utils/themeEngine.ts) | - Fixed `extractPaletteFromRgba` to return derived cool-guarded `darkHex` as `sidebar` instead of hardcoded `#11151d`.<br>- Tightened warm-gold metallic normalization hue window to `34..54` so arbitrary orange/terracotta logos retain their hue.<br>- Elevated dark-mode `--btn-secondary-bg` to `surfaceMuted` (`#1f2c39`) so secondary buttons stand out cleanly from `#17212b` cards.<br>- Generated theme-aware `--sidebar-border`, `--sidebar-hover`, `--banner-pill-*`, `--focus-ring`, and `--backdrop-bg` tokens. | Section 4.2, Section 5, Section 8.1 |
| [Primitives.tsx](file:///D:/ARVIKA/frontend/src/components/ui/Primitives.tsx) | - Added `useId()` in `Input` and `Select` to auto-bind `<label htmlFor>` to `<input id>` / `<select id>`, plus `error` prop with `aria-invalid` & `aria-describedby`.<br>- Added explicit `focus-visible:outline-[var(--brand-primary)]` on `Button`.<br>- Added standardized dismissible `Alert` component.<br>- Fixed `EmptyState` icon color from `--brand-primary` to `--brand-primary-text` (`>= 4.5:1` contrast). | `UI-A1`, `UI-A3`, `UI-A6` |
| [Modal.tsx](file:///D:/ARVIKA/frontend/src/components/ui/Modal.tsx) | - Added `useId()` `aria-labelledby`, Tab/Shift+Tab focus trap, and focus restoration on close.<br>- Replaced hardcoded `bg-slate-950/55` backdrop with `var(--backdrop-bg)`.<br>- Added `error?: string | null` prop to `ConfirmDialog` rendered as an inline danger `Alert` above action buttons. | `UI-A5`, `UI-C5`, `BG-17` |

---

## 3. Shared Utilities & API Contract Updates

| File | Changes Made | Audit / Bug IDs |
| :--- | :--- | :--- |
| [formatters.ts](file:///D:/ARVIKA/frontend/src/utils/formatters.ts) *(New)* | Created shared helpers: `formatCurrencyFromPaise`, `formatDate`, `getLocalDateString`, `getLocalMonthStartString` (local system calendar dates avoiding UTC IST drift), `csvCell` (neutralizes leading `=`, `+`, `-`, `@`, `\t`, `\r` while keeping valid negative numbers intact), and `formatFileSize`. | `BG-03`, `BG-16` |
| [api.ts](file:///D:/ARVIKA/frontend/src/api.ts) | - Added `updateCategory` (`PUT /api/categories/:id`) and `updateUnit` (`PUT /api/units/:id`).<br>- Added optional `customer_state_code_snapshot` on `QuotationRecord` and `InvoiceRecord`.<br>- Updated `restoreBackup` response type to support `requiresRelogin?: boolean`. | `BG-05`, `BG-07`, `BG-11` |

---

## 4. Layout, Navigation & Core Views

| File | Changes Made | Audit / Bug IDs |
| :--- | :--- | :--- |
| [AppSidebar.tsx](file:///D:/ARVIKA/frontend/src/components/layout/AppSidebar.tsx) | - Added responsive slide-over drawer for `< 1024px` (`lg:`) with Escape/backdrop close while retaining desktop sticky rail (`76px` / `256px`).<br>- Replaced hardcoded `white/10` and `rose-600` classes with `--sidebar-border`, `--sidebar-hover`, `--sidebar-surface`, and `var(--status-danger)`.<br>- Added `aria-label` and `aria-current="page"` on navigation controls. | `UI-C3`, `UI-A4`, Section 6 |
| [AppHeader.tsx](file:///D:/ARVIKA/frontend/src/components/layout/AppHeader.tsx) | - Added mobile/tablet hamburger menu toggle (`lg:hidden`, `aria-label="Open navigation menu"`).<br>- Tightened header height to `h-14` (`56px`) for `1366×768` comfort.<br>- Replaced `--brand-primary` on `UserIcon` with `--brand-primary-text` and added `aria-label` on icon toggles. | `UI-A1`, `UI-A4`, Section 6 |
| [App.tsx](file:///D:/ARVIKA/frontend/src/App.tsx) | - Expanded `<main>` container from `max-w-6xl` to `max-w-[1440px]` with `p-4 sm:p-5`.<br>- Replaced plain loading text with centered branded spinner screen.<br>- Converted global `error` and `notice` banners to dismissible `Alert` components.<br>- Mounted `PrintReportModal` outside `.no-print` and wired `onRequiresRelogin` for post-restore session transitions. | `BG-01`, `BG-05`, `UI-F8`, `UI-F10`, Section 6 |
| [AuthPage.tsx](file:///D:/ARVIKA/frontend/src/components/AuthPage.tsx) | - Replaced hardcoded `rose-500`/`emerald-500` classes with `--status-danger*` / `--status-success*` tokens.<br>- Replaced `border-white/10` with `--sidebar-border`, `--brand-primary` footer icon with `--brand-primary-text`.<br>- Bound `<label htmlFor>` to `<input id>`, removed `tabIndex={-1}` on password visibility buttons, and added inline password mismatch hint during setup while preserving raw untrimmed password input. | `UI-C2`, `UI-A4`, `BG-19` |
| [DashboardView.tsx](file:///D:/ARVIKA/frontend/src/components/DashboardView.tsx) | - Added animated KPI & chart skeleton cards replacing plain loading text.<br>- Fixed `"View all"` link contrast to `--brand-primary-text`.<br>- Replaced parent-only `divide-y` with explicit child `border-b` using `var(--border-color)`.<br>- Made monthly chart column count dynamic (`repeat(monthly.length, minmax(0, 1fr))`). | `UI-A1`, `UI-F10`, Section 2 (#4), Section 5 |

---

## 5. Catalog, Documents, Sqft Calculator, Print & Settings Fixes

| File | Changes Made | Audit / Bug IDs |
| :--- | :--- | :--- |
| [CatalogPages.tsx](file:///D:/ARVIKA/frontend/src/components/CatalogPages.tsx) | - **CustomersView:** Live 250ms debounced search + clear (`×`) button, GSTIN/State Code subtext, inline `ConfirmDialog` error.<br>- **SuppliersView:** Added `Notes` textarea and included `notes` in `POST`/`PUT` payloads + clear search + inline `ConfirmDialog` error.<br>- **ItemsView:** Added `Description` input and `Active` (`is_active`) toggle in modal, rendered `Inactive` badge in table when `is_active === 0`, and wired inline `ConfirmDialog` error. | `BG-10`, `BG-17`, `UI-F9` |
| [DocumentPages.tsx](file:///D:/ARVIKA/frontend/src/components/DocumentPages.tsx) | - Replaced UTC date defaults with `getLocalDateString()`.<br>- Added `Valid Until` (quotations), `Due Date` (invoices), and `Terms & Conditions` inputs to `DocumentComposer`.<br>- Preserved & allowed editing `customer_name_snapshot` when `customer_id === null` (instead of overwriting with `"Walk-in Customer"`).<br>- Fixed `prefillSqft` so `SQFT` line item is always populated when `totalAreaMilliSqft > 0` (`priceRupees: prefillSqft.rateRupees || '0'`).<br>- Added live pre-save draft summary footer (pre-GST proportional discount estimate, marked draft with server authoritative).<br>- Changed `md:grid-cols-12` to `lg:grid-cols-12` with `aria-label` on line controls.<br>- Hid **Edit** & **Convert** on `'rejected'` quotations; exposed `due_date` in `InvoicesView`; disabled `PaymentsView` modal submit with info `Alert` when `openInvoices.length === 0`; wired `ConfirmDialog` `error` props. | `BG-07`, `BG-08`, `BG-09`, `BG-12`, `BG-16`, `BG-17`, `UI-A7`, Section 6 |
| [SqftCalculator.tsx](file:///D:/ARVIKA/frontend/src/components/SqftCalculator.tsx) | - Replaced `--brand-primary` and `--brand-secondary` light-surface text/icons with `--brand-primary-text` and `--brand-secondary-text`.<br>- Changed `md:grid-cols-12` to `lg:grid-cols-12` and added `aria-label` to inline inputs/selects. | `UI-A1`, `UI-A7`, Section 6 |
| [StandaloneSqftPage.tsx](file:///D:/ARVIKA/frontend/src/components/StandaloneSqftPage.tsx) | - Filtered ready rows (`isRowReady`) for debounced live calculation so adding a new blank row preserves the Grand Total banner, with `byRowIndex` mapping and client-side `1,000,000` ft upper-bound check.<br>- Switched `xl:grid-cols-12` to `2xl:grid-cols-12` for `1366×768` comfort.<br>- Replaced dark-banner `<Badge tone="secondary">` with `--banner-pill-*` dark-safe pill.<br>- Used `csvCell` and `getLocalDateString()`; cleaned `.print-modal-backdrop` vs `.print-only-container` and added `print-avoid-break` + `Taxable Amount` row on print sheet. | `BG-03`, `BG-13`, `BG-15`, `BG-16`, `UI-A2`, `UI-P4`, Section 6 |
| [index.css](file:///D:/ARVIKA/frontend/src/index.css)<br>[PrintDocumentModal.tsx](file:///D:/ARVIKA/frontend/src/components/PrintDocumentModal.tsx)<br>[PrintReportModal.tsx](file:///D:/ARVIKA/frontend/src/components/PrintReportModal.tsx) *(New)* | - Added `thead { display: table-header-group; }`, `tfoot { display: table-footer-group; }`, `tr { break-inside: avoid; }`, `h1,h2,h3 { break-after: avoid; }`, and `.print-modal-backdrop` in `@media print`.<br>- Created `PrintReportModal.tsx` outside `.no-print` for white-paper A4 report printing (business header, period, KPI cards, GST strip, active tab table).<br>- Updated `PrintDocumentModal.tsx`: separated `.print-modal-backdrop` from `.print-only-container`, added `Valid Until` / `Due Date`, `Taxable Amount` row when `discount_paise > 0`, `print-avoid-break` on totals/payment history/notes, and opt-in non-print checkbox `"Include Internal Material Estimates"` (default unchecked). | `BG-01`, `BG-08`, `BG-15`, `UI-P1`–`P5` |
| [ReportsAndSettings.tsx](file:///D:/ARVIKA/frontend/src/components/ReportsAndSettings.tsx) | - **ReportsView:** Wired `PrintReportModal`, used `csvCell` and `getLocalDateString()`, added GST breakdown columns to Sales CSV when `gstEnabled`, and updated Outstanding CSV filename to `arvika-outstanding-invoices-as-of-YYYY-MM-DD.csv`.<br>- **SettingsView:** Added GSTIN blank warning in Business Profile; added inline Edit/Save/Cancel (`PUT`) for Categories & Units, replaced `divide-y` with explicit child borders, and wired `ConfirmDialog` `error` props for `409` reference conflicts; formatted backup sizes (`KB`/`MB`), improved backup empty-state guidance, and handled `requiresRelogin` cleanly on restore. | `BG-01`, `BG-03`, `BG-05`, `BG-11`, `BG-16`, `BG-17`, `BG-18` |
| [ThemeCustomizer.tsx](file:///D:/ARVIKA/frontend/src/components/branding/ThemeCustomizer.tsx)<br>[ThemePreview.tsx](file:///D:/ARVIKA/frontend/src/components/branding/ThemePreview.tsx) | - Added `HexColorControl` with local `draft` string state so manual HEX typing and Backspace work smoothly and commit valid 6-digit hex.<br>- Replaced `border-black/15` swatches and `border-white/10` mini-sidebar borders with `var(--border-color)` and `var(--sidebar-border)`.<br>- Added secondary button preview using `--btn-secondary-*` tokens in `ThemePreview`. | `BG-14`, `UI-C4`, Section 5 |

> **Note on Backup Download Prefix:** `api.ts` does not expose a browser-download backup endpoint (backups are created and stored directly on disk in the local SQLite backups directory via `POST /api/backup`). The Backup & Restore UI formats sizes cleanly, displays creation timestamps, improves empty-state guidance, and handles `requiresRelogin` on restore.

---

## 6. Verification Results

Ran after all final edits:

```text
> npm run typecheck --workspace=frontend
> tsc --noEmit
(exit code 0 — zero errors)

> npm run build --workspace=frontend
> vite build
vite v8.4.6 building client environment for production...
✓ 2262 modules transformed.
dist/index.html                   0.91 kB │ gzip:   0.55 kB
dist/assets/index-Cbkx7Bbv.css   35.59 kB │ gzip:   7.29 kB
dist/assets/index-BkPz8N2A.js   470.32 kB │ gzip: 121.83 kB
✓ built in 197ms
```

**Static Verification Notes:**
- Verified zero remaining `rose-`/`emerald-`/`border-black/`/`border-white/`/`tabIndex={-1}`/`toISOString()`/`divide-y` bypasses outside A4 white-paper print sheets (`PrintDocumentModal.tsx`, `PrintReportModal.tsx`, `PrintMeasurementSheetModal`).
- **Browser Visual / Interactive Check:** `NOT TESTED` in a live browser in this subagent session (CLI verification only; recommended for final QA browser pass alongside backend integration).
