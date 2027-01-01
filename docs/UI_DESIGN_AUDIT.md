# ARVIKA Business Management Software — Senior UI/UX Design Audit (Stage 2)

**Repository:** `D:\ARVIKA`  
**Audit Stage:** Stage 2 — UI/UX Design Audit (Read-Only Assessment)  
**Audit Date:** 2026-12-31  
**Baseline Cross-Reference:** [BUG_AND_GAP_REGISTER.md](file:///D:/ARVIKA/docs/BUG_AND_GAP_REGISTER.md) (`BG-01` – `BG-20`)  
**Browser Visual Inspection Status:** **`NOT TESTED`** — Chrome DevTools MCP is not attached in this subagent session. All findings below are derived from an exhaustive static audit of all 23 files under `D:\ARVIKA\frontend\src\` and `D:\ARVIKA\frontend\index.html`, CSS variable token math, WCAG 2.1 contrast calculations, Tailwind responsive breakpoints, and `@media print` rules.

---

## Executive Summary

ARVIKA already has a strong visual foundation: a clean SaaS layout, an integer-paise financial UI discipline, a thoughtfully constructed CSS custom-property system (`theme.css` + `themeEngine.ts`) centered on ARVIKA's luxury gold/black/turquoise/porcelain palette, and dedicated white-paper A4 print modals for Quotations, Invoices, and Standalone Measurement Sheets.

However, static inspection identified **38 concrete UI/UX, responsive, contrast, branding, form-UX, and print defects**—including **all UI-impacting items from `BUG_AND_GAP_REGISTER.md`** (`BG-01`, `BG-03`, `BG-07`, `BG-08`, `BG-09`, `BG-10`, `BG-11`, `BG-12`, `BG-13`, `BG-14`, `BG-15`, `BG-16`, `BG-17`, `BG-18`) plus **newly discovered visual, responsive, accessibility, and token-bypass issues**.

### Highest-Priority UI Findings
1. **Blank Print Report (`BG-01`):** `ReportsView` renders inside `<div className="no-print min-h-screen flex">` (`App.tsx:257`), and clicking **Print Report** calls `window.print()` directly, producing a completely blank sheet.
2. **Print Pagination & Internal Data Exposure (`BG-15`):** `index.css` lacks `thead { display: table-header-group; }` and `tr { break-inside: avoid; }`; `PrintDocumentModal.tsx` omits `print-avoid-break` on totals, omits `Taxable Amount` when discounted, and prints internal material consumption estimates on customer-facing quotations without an opt-in toggle.
3. **Broken Responsive Breakpoints at `1366x768` & `< 1024px`:** Fixed `w-64` sidebar (`AppSidebar.tsx:61`) has no drawer/collapse fallback below `1024px`; `DocumentComposer` and `SqftCalculator` use `md:grid-cols-12` (`768px` viewport minus `256px` sidebar = `512px`, squeezing `col-span-1` inputs to ~32px); `StandaloneSqftView` uses `xl:grid-cols-12` (`1366px` viewport leaves `xl:col-span-8` at ~690px for a `min-w-[660px]` table); `<main>` uses `max-w-6xl` (`1152px`), wasting ~512px on `1920x1080`.
4. **WCAG Contrast Failures Using `--brand-primary` (`#d6a747`) on Light Surfaces:** `#d6a747` against `#ffffff` (`2.22:1`) and `#f5f3ed` (`2.00:1`) fails WCAG AA (`4.5:1` text / `3:1` icon) in `DashboardView` links, `EmptyState` icons, `SqftCalculator` icons, and `AppHeader` user icon—despite `--brand-primary-text` (`#866213`, `5.57:1`) already existing in `theme.css`.
5. **Logo Extraction Sidebar Override & Theme Token Gaps:** `extractPaletteFromRgba` hardcodes `sidebar: '#11151d'` (`themeEngine.ts:606`), discarding the extracted `darkHex` for arbitrary non-ARVIKA logos. Dark-mode secondary buttons share `surfaceBg` (`#17212b`), blending into cards. Manual HEX inputs (`ThemeCustomizer.tsx:395-406`) reject typing/backspace (`BG-14`).
6. **Hardcoded Tailwind Colors & Pre-Hydration Flash:** `index.html:9,13` uses a `#2563eb` blue favicon and `bg-slate-50` body class (causing a light flash in dark mode); `AuthPage.tsx:210,216` and `AppSidebar.tsx:205` bypass CSS variables with hardcoded `rose`/`emerald` classes.
7. **Modal/Validation/Form UX Friction:** `ConfirmDialog` errors render behind the `z-50` backdrop (`BG-17`); `PaymentsView` allows opening Record Payment with 0 open invoices (`BG-17`); `DocumentComposer` omits `due_date`, `valid_until`, `terms`, and drops SQFT lines when rate is blank (`BG-08`, `BG-12`); `StandaloneSqftView` clears the Grand Total banner when adding a blank row (`BG-13`).

---

## 1. Existing UI Problems Discovered (Exact File & Line Inventory)

### 1.1 Print & Media Defects
| ID | File & Line | Defect Description | Severity |
| :--- | :--- | :--- | :---: |
| **UI-P1 (`BG-01`)** | `frontend/src/App.tsx:257-478`<br>`frontend/src/components/ReportsAndSettings.tsx:154-163`<br>`frontend/src/index.css:18-20` | Entire authenticated layout (`AppSidebar`, `AppHeader`, `<main>`, `<ReportsView />`) is wrapped in `.no-print`. Clicking **Print Report** triggers `window.print()` with `.no-print { display: none !important; }`, outputting a blank page. | **High** |
| **UI-P2 (`BG-15`)** | `frontend/src/index.css:4-45` | `@media print` is missing `thead { display: table-header-group; }`, `tfoot { display: table-footer-group; }`, and `tr { break-inside: avoid; page-break-inside: avoid; }`. Multi-page tables can split rows mid-line and drop column headers on page 2+. | **Medium** |
| **UI-P3 (`BG-15`)** | `frontend/src/components/PrintDocumentModal.tsx:207-266`<br>`frontend/src/components/StandaloneSqftPage.tsx:179-223` | Totals box lacks `print-avoid-break` (can split across pages) and omits a **Taxable Amount** row when `discount_paise > 0` and GST is active. Customer quotation printout renders `materialEstimates` (marked `"Internal Reference Only"` in `SqftCalculator.tsx:444`) unconditionally. | **Medium** |
| **UI-P4** | `frontend/src/components/PrintDocumentModal.tsx:42-44`<br>`frontend/src/components/StandaloneSqftPage.tsx:84-85` | Both the fixed overlay backdrop (`bg-black/65`) and the inner A4 paper card share class `print-only-container`. `index.css:21-38` forces `background: #ffffff !important; position: static !important;` on both, which is fragile if nested styles diverge. Only the sheet card should be `.print-only-container` (backdrop should hide or collapse cleanly in `@media print`). | **Low** |
| **UI-P5** | `frontend/src/components/PrintDocumentModal.tsx:55-58,96-98`<br>`frontend/src/components/StandaloneSqftPage.tsx:96-99,129-132` | Non-print toolbar Print button uses `style={{ backgroundColor: brandDark }}` with hardcoded `text-white`, and document type pill uses `${brandPrimary}18` with `color: brandDark` without checking contrast if `brandDark` was manually customized to a light color. | **Low** |

### 1.2 Hardcoded Colors & CSS Variable Bypasses
| ID | File & Line | Defect Description | Fix Direction |
| :--- | :--- | :--- | :--- |
| **UI-C1** | `frontend/index.html:9,13` | SVG favicon is hardcoded `#2563eb` (classic blue instead of ARVIKA `#d6a747` / `#0b0d12`), and `<body>` has `bg-slate-50 text-slate-900` causing a white flash before `ThemeContext` applies dark-mode CSS variables. | Update favicon to neutral/gold or match ARVIKA heritage; remove `bg-slate-50 text-slate-900` from `<body>` (let `theme.css` `body` rule drive background/color). |
| **UI-C2** | `frontend/src/components/AuthPage.tsx:210,216` | Error and notice alerts use hardcoded `bg-rose-500/10 border-rose-500/30 text-rose-600` and `bg-emerald-500/10 border-emerald-500/30 text-emerald-700` instead of `var(--status-danger-soft)` / `var(--status-danger)` and `var(--status-success-soft)` / `var(--status-success)`. | Use `--status-danger*` and `--status-success*` CSS vars (matching `App.tsx:282-302`). |
| **UI-C3** | `frontend/src/components/layout/AppSidebar.tsx:73,83,108,176,205` | Uses hardcoded `border-white/10`, `hover:bg-white/10`, `bg-white/[0.03]`, and `bg-rose-600/90 hover:bg-rose-600 text-white` on Exit button. If a user sets a light custom `sidebar` color, `border-white/10` and `hover:bg-white/10` become invisible. | Derive `--sidebar-border` and `--sidebar-hover` in `themeEngine.ts` based on `sidebarIsDark`; style Exit with `var(--status-danger)` or danger token. |
| **UI-C4** | `frontend/src/components/branding/ThemeCustomizer.tsx:167,295,332`<br>`frontend/src/components/branding/ThemePreview.tsx:31` | Color swatches use `border-black/15`. In Dark Mode on `#17212b` cards, dark swatches (`#0b0d12`, `#11151d`) lose edge definition. | Use `border` with `borderColor: 'var(--border-color)'` or `ring-1 ring-white/15` in dark mode. |
| **UI-C5** | `frontend/src/components/ui/Modal.tsx:28` | Modal backdrop uses hardcoded `bg-slate-950/55`. | Acceptable neutrally, or standardize with `--backdrop-bg: rgba(11, 13, 18, 0.60)`. |

### 1.3 Accessibility & WCAG Contrast Issues
| ID | File & Line | Defect Description | Exact Ratio / Rule |
| :--- | :--- | :--- | :--- |
| **UI-A1** | `frontend/src/components/DashboardView.tsx:280,309,338`<br>`frontend/src/components/ui/Primitives.tsx:128`<br>`frontend/src/components/SqftCalculator.tsx:180,206,331,488`<br>`frontend/src/components/layout/AppHeader.tsx:83` | Uses `var(--brand-primary)` (`#d6a747`) for text links (`"View all"`), headings/areas, and icons directly on `#ffffff` / `#f5f3ed` light surfaces. Also `SqftCalculator.tsx:206,331,419` uses `var(--brand-secondary)` instead of `var(--brand-secondary-text)`. | `#d6a747` on `#ffffff` = **`2.22:1`**; on `#f5f3ed` = **`2.00:1`** (Fails WCAG AA `4.5:1` text & `3.0:1` UI). Replace with `var(--brand-primary-text)` (`#866213` = **`5.57:1`**) and `var(--brand-secondary-text)`. |
| **UI-A2** | `frontend/src/components/StandaloneSqftPage.tsx:543` | `<Badge tone="secondary">Standalone Workspace</Badge>` renders inside the dark `#11151d` banner. In Light Mode, `--brand-secondary-text` is `#087f8c` (calibrated for white), yielding low contrast over `#11151d` (`3.85:1` raw, lower with soft alpha). | Fails WCAG AA `4.5:1` for `11px` uppercase text. Use a dark-surface-safe pill (`backgroundColor: 'rgba(244, 229, 191, 0.14)', color: 'var(--brand-champagne)'` or `border: 1px solid rgba(255,255,255,0.16)`). |
| **UI-A3** | `frontend/src/components/ui/Primitives.tsx:61-89` | `Input` and `Select` render `<label>` without `htmlFor` and `<input>`/`<select>` without `id` (unless caller manually passes `id`). Screen readers cannot associate labels with fields. | Generate `useId()` in `Input` and `Select` when `props.id` is omitted, linking `htmlFor={id}` and `id={id}`. |
| **UI-A4** | `frontend/src/components/AuthPage.tsx:271,306` | Password show/hide toggle buttons set `tabIndex={-1}`, making them unreachable via keyboard `Tab`. | Remove `tabIndex={-1}` so keyboard users can toggle password visibility. |
| **UI-A5** | `frontend/src/components/ui/Modal.tsx:26-59` | Dialog lacks `aria-labelledby`, focus trap (Tab escapes behind backdrop), and focus restoration to the triggering button on close. | Add `useId()` for `aria-labelledby`, focus first focusable element / dialog on open, trap Tab/Shift+Tab, and restore `document.activeElement` on close. |
| **UI-A6** | `frontend/src/components/ui/Primitives.tsx:49`<br>`frontend/src/styles/theme.css:89-92` | `Button` uses `focus-visible:outline-2 focus-visible:outline-offset-2` with no explicit color (browser default blue/black can clash or vanish on `#d6a747`/`#0b0d12`). `.themed-input:focus` uses `outline: 2px solid var(--brand-primary); outline-offset: -1px;` which clips at border-radius corners. | Set explicit `focus-visible:outline-[var(--brand-primary)]` (or `focus-visible:ring-2`); replace `.themed-input:focus` with `border-color: var(--brand-primary); box-shadow: 0 0 0 3px var(--brand-primary-soft); outline: none;`. |
| **UI-A7** | `frontend/src/components/SqftCalculator.tsx:228-323`<br>`frontend/src/components/DocumentPages.tsx:321-385`<br>`frontend/src/components/StandaloneSqftPage.tsx:621-699` | Inline grid/table `<input>` and `<select>` controls rely solely on `placeholder` and have no `aria-label`. | Add descriptive `aria-label` per column (e.g., `aria-label={`Row ${idx + 1} length in feet`}`). |

### 1.4 Form, Validation, State & Interaction UX Bugs
| ID | File & Line | Defect Description |
| :--- | :--- | :--- |
| **UI-F1 (`BG-14`)** | `frontend/src/components/branding/ThemeCustomizer.tsx:395-406` | Manual HEX text input binds `value={currentHex}` directly to validated 7-char state and ignores `onChange` unless `/^#[0-9a-fA-F]{6}$/` matches. Pressing Backspace or typing `#1` snaps back immediately. |
| **UI-F2 (`BG-17`)** | `frontend/src/components/ui/Modal.tsx:72-115`<br>`CatalogPages.tsx:91-102,299-310,495-506`<br>`DocumentPages.tsx:827-839,1020-1032`<br>`ReportsAndSettings.tsx:690-739` | `ConfirmDialog` catch blocks call `onError(msg)` behind the `z-50` modal backdrop without closing the dialog or showing an inline alert inside the modal. The user cannot see why confirmation failed. |
| **UI-F3 (`BG-17`)** | `frontend/src/components/DocumentPages.tsx:1084,1185-1192` | `PaymentsView` allows opening the **Record Payment** modal when `openInvoices.length === 0`, presenting an empty dropdown with no explanation or disabled submit state. |
| **UI-F4 (`BG-13`)** | `frontend/src/components/StandaloneSqftPage.tsx:288-296` | Debounced `useEffect` requires `rows.every(isRowReady)`; clicking **Add Room** adds an empty row and wipes `result` to `null`, resetting the Grand Total banner to `0 sqft`. |
| **UI-F5 (`BG-12`)** | `frontend/src/components/DocumentPages.tsx:113-125` | `initialLines` checks `prefillSqft && prefillSqft.rateRupees`, discarding the transferred SQFT measurement line item when the user left rate blank. |
| **UI-F6 (`BG-07, BG-08, BG-09, BG-10`)** | `frontend/src/components/DocumentPages.tsx:97-235,536-556`<br>`frontend/src/components/CatalogPages.tsx:290-305,485-508` | Missing form fields (`valid_until`, `due_date`, `terms`, supplier `notes`, item `description`, item `is_active` toggle) silently reset values on edit; editing a doc with `customer_id = null` loses snapshot name; `rejected` quotations still show **Convert** / **Edit** buttons. |
| **UI-F7 (`BG-16`)** | `DocumentPages.tsx:134,135,1045`<br>`ReportsAndSettings.tsx:28,29,83,90`<br>`StandaloneSqftPage.tsx:134,402` | Uses `new Date().toISOString().slice(0, 10)` (UTC), displaying yesterday's date in IST (`UTC+05:30`) between `00:00` and `05:29` local time. |
| **UI-F8** | `frontend/src/App.tsx:281-303` | Global `error` / `notice` banners have no close (`×`) button and sit only at the top of `<main>`. When scrolled down in `DocumentComposer` or `SettingsView`, errors triggered at the bottom are off-screen. |
| **UI-F9** | `frontend/src/components/CatalogPages.tsx:119-135` vs `263,463` | `CustomersView` uses server-side Search submit (`Search` button) while `SuppliersView`, `ItemsView`, `QuotationsView`, `InvoicesView`, and `PaymentsView` filter live on keystroke—inconsistent UX across directory pages. |
| **UI-F10** | `frontend/src/App.tsx:218-223`<br>`frontend/src/components/DashboardView.tsx:41-47` | Startup screen (`Starting ARVIKA...`) and Dashboard loading state (`Loading dashboard metrics...`) are plain text with no spinner/skeleton cards. |

---

## 2. Screen-by-Screen & Area Review (20 Areas Audited)

| # | Screen / Area | Source File(s) | Status | Key Findings & Recommendations |
| :-: | :--- | :--- | :---: | :--- |
| 1 | **App Loading & Stopped States** | `App.tsx:217-237` | Needs Polish | Plain unstyled `Starting ARVIKA...` text (`218-223`). Add subtle centered brand mark + spinner. `stopped` card (`226-237`) is clean and clear. |
| 2 | **Setup & Login (`AuthPage`)** | `AuthPage.tsx:1-356` | Minor Issues | Strong split-screen luxury layout (`lg:col-span-5` dark panel + `lg:col-span-7` light card). **Fixes:** replace hardcoded `rose`/`emerald` alerts (`210,216`) with `--status-*` tokens; remove `tabIndex={-1}` on eye toggles (`271,306`); add inline password-mismatch hint on setup. |
| 3 | **Sidebar (`AppSidebar`) & Header (`AppHeader`)** | `AppSidebar.tsx:1-219`<br>`AppHeader.tsx:1-92` | Responsive & Token Issues | Clean grouped navigation (`Overview`, `Directory & Catalog`, `Tools`, `Billing & Finance`, `System`). **Fixes:** add responsive slide-over drawer / auto-collapse below `1024px`; replace `bg-rose-600/90` (`205`) and `white/10` (`73,108`) with theme-aware tokens; replace `--brand-primary` on `UserIcon` (`AppHeader.tsx:83`) with `--brand-primary-text`; `header` height `h-16` can tighten to `h-14` (`56px`) for `1366x768`. |
| 4 | **Dashboard (`DashboardView`)** | `DashboardView.tsx:1-363` | Contrast & Chart Polish | Clear 6-KPI grid, executive quick-action strip, SVG collection ring, and 3 recent-activity cards. **Fixes:** replace `color: 'var(--brand-primary)'` on `"View all"` links (`280,309,338`) with `var(--brand-primary-text)`; replace plain `"Loading dashboard metrics..."` (`41-47`) with KPI skeleton cards; adapt chart grid (`184`) when `monthly.length !== 6`; avoid raw `divider` missing border color on `divide-y` (`285,314,343` — Tailwind `divide-y` uses default border color unless `divide-[var(--border-color)]` or explicit child border is set! Let's verify: in `DashboardView.tsx:285`, `divide-y` has `style={{ borderColor: 'var(--border-color)' }}` on the parent, which does NOT style `> * + *` border-color in CSS—those dividers fall back to Tailwind default `currentColor`/gray!). |
| 5 | **Customers (`CustomersView`)** | `CatalogPages.tsx:15-244` | Minor UX | Clean table, modal, and confirm delete. **Fixes:** wire inline `ConfirmDialog` error (`91-102`); make search consistent (debounced live search or clear button); add GSTIN/State Code badge/column when `gstEnabled` or tooltip. |
| 6 | **Suppliers (`SuppliersView`)** | `CatalogPages.tsx:246-411` | Gap (`BG-10`) | **Fixes:** add `Notes` textarea to `SuppliersView` form & `PUT` payload so `notes` aren't wiped (`BG-10`); wire inline `ConfirmDialog` error (`299-310`). |
| 7 | **Products & Services (`ItemsView`)** | `CatalogPages.tsx:413-725` | Gap (`BG-10`) | Nice All/Product/Service filter pills and conditional GST columns. **Fixes:** add `Description` input and `Active` toggle (`is_active`) to modal + Inactive badge in table (`BG-10`); wire inline `ConfirmDialog` error (`495-506`). |
| 8 | **Standalone Sqft Calculator (`StandaloneSqftView`)** | `StandaloneSqftPage.tsx:232-816` | High UX & Layout | Great dark Grand Total banner and live estimator layout. **Fixes:** keep valid rows calculated when a blank row is added (`BG-13`); switch `xl:grid-cols-12` (`594`) to `2xl:grid-cols-12` or compact column widths so `1366x768` doesn't horizontally scroll the `min-w-[660px]` table; fix dark-banner `<Badge tone="secondary">` contrast (`543`); sanitize `csvCell` (`BG-03`); use local date (`BG-16`). |
| 9 | **Quotations List (`QuotationsView`)** | `DocumentPages.tsx:457-844` | Gap (`BG-09`) | Clean status pills, inline status dropdown, and action buttons. **Fixes:** hide/disable **Convert** (and optionally **Edit**) on `rejected` quotations (`BG-09`); wire inline `ConfirmDialog` error (`827-839`). |
| 10 | **Document Composer (`DocumentComposer`)** | `DocumentPages.tsx:96-455` | Gaps (`BG-07,08,12,16`) & Responsive | **Fixes:** add `Valid Until` (quotations), `Due Date` (invoices), and `Terms & Conditions` fields (`BG-08`); preserve snapshot customer details when `customer_id = null` (`BG-07`); keep SQFT line item even when rate is blank (`BG-12`); change `md:grid-cols-12` (`316`) to `lg:grid-cols-12` with responsive mobile/tablet labels; show live calculated subtotal/GST/total preview bar in composer; use local date (`BG-16`). |
| 11 | **Embedded Epoxy Sqft Calculator (`SqftCalculator`)** | `SqftCalculator.tsx:55-519` | Contrast & Responsive | Clear 3-step visual hierarchy (`1` Rooms, `2` Epoxy Work Items, `3` Material Estimates). **Fixes:** replace `var(--brand-primary)`/`var(--brand-secondary)` text/icon usage (`180,206,331,419,488`) with `*-text` variants; change `md:grid-cols-12` (`224,458`) to `lg:grid-cols-12`; add `aria-label` to inline inputs. |
| 12 | **Sales Invoices (`InvoicesView`)** | `DocumentPages.tsx:846-1037` | Minor Issues | Clean filter tabs, `Print A4`, conditional `Edit` & `Cancel` on unpaid invoices. **Fixes:** wire inline `ConfirmDialog` error (`1020-1032`); expose `due_date` column/subtext when set (`BG-08`). |
| 13 | **Payments (`PaymentsView`)** | `DocumentPages.tsx:1039-1265` | UX Gap (`BG-16,17`) | **Fixes:** when `openInvoices.length === 0`, show clear inline notice inside modal and disable Save (or disable Record Payment button with tooltip); reset `date` to local date (`BG-16`) and clear stale form state on open; wire inline `ConfirmDialog` error (`1246-1258`). |
| 14 | **Reports (`ReportsView`)** | `ReportsAndSettings.tsx:25-445` | Broken Print (`BG-01`) & CSV (`BG-03,18`) | **Fixes:** add dedicated `PrintReportModal` outside `.no-print` (`BG-01`); sanitize `csvCell` (`BG-03`); add GST columns to Sales CSV when `gstEnabled` and label/filename Outstanding CSV as all-time (`BG-18`); use local dates (`BG-16`). |
| 15 | **Settings: Branding & Appearance** | `LogoUploader.tsx`<br>`ThemeCustomizer.tsx`<br>`ThemePreview.tsx` | HEX Input (`BG-14`) & Swatch/Preview Polish | Strong non-destructive preview banner before saving logo theme. **Fixes:** fix manual HEX typing with local draft state (`BG-14`); fix swatch borders in dark mode (`border-black/15` → `var(--border-color)`); fix `extractPaletteFromRgba` hardcoding `sidebar: '#11151d'`; refine `ThemePreview` to also preview secondary buttons and dark-mode contrast. |
| 16 | **Settings: Business Profile & GST** | `ReportsAndSettings.tsx:555-615` | Minor Polish | Clean 3-column form with clear GST disabled note. **Fixes:** add inline validation hint when `gst_enabled` is checked with blank `gstin`; style checkbox with `accent-color: var(--brand-primary)`. |
| 17 | **Settings: Categories & Units** | `ReportsAndSettings.tsx:617-683` | Gap (`BG-11`) & UX | **Fixes:** replace `divide-y` parent-only borderColor (`640,671`) with explicit child border (`style={{ borderColor: 'var(--border-color)' }}` on `<li>` or CSS variable); warn before deleting units/categories referenced by items (`BG-11`); wire inline `ConfirmDialog` error. |
| 18 | **Settings: Backup & Restore** | `ReportsAndSettings.tsx:685-737` | Minor (`BG-05` coordination) | Clean list and safety-backup description. **Fixes:** format `sizeBytes` in KB/MB (`(b.sizeBytes / 1024).toFixed(1) KB`) and display `createdAt`; wire inline `ConfirmDialog` error. |
| 19 | **A4 Print Modals & Views** | `PrintDocumentModal.tsx`<br>`StandaloneSqftPage.tsx:70-230` | Pagination & Fields (`BG-08,15`) | Crisp white-paper A4 layout. **Fixes:** add `thead`/`tr` pagination CSS; add `print-avoid-break` on totals; display `Valid Until` / `Due Date` (`BG-08`); show `Taxable Amount` when discounted (`BG-15`); add opt-in checkbox `"Include Internal Material Estimates"` (default off) on quotation print (`BG-15`); remove duplicate `.print-only-container` on backdrop. |
| 20 | **Shared UI Primitives & Modals** | `Primitives.tsx`, `Modal.tsx` | A11y & Error UX | **Fixes:** auto-link `htmlFor`/`id` in `Input`/`Select`; fix `EmptyState` icon contrast (`128`); add `error?: string` prop to `ConfirmDialog`; add modal focus trap + `aria-labelledby` + focus restoration. |

> **Note on Tailwind `divide-y` across screens:** In `DashboardView.tsx:285,314,343` and `ReportsAndSettings.tsx:640,671`, `divide-y` sets `border-color` on the parent `<ul>`/`<div>`, which in Tailwind v4 targets children via `--tw-divide-*` / `> :not(:last-child)`—meaning inline `style={{ borderColor: 'var(--border-color)' }}` on the parent does **not** color the child dividers! Use `divide-[var(--border-color)]` or explicit `border-b` with `style={{ borderColor: 'var(--border-color)' }}` on rows.

---

## 3. Concrete, Actionable Design Improvements (For Frontend Developer)

Keep all improvements clean, practical, and aligned with ARVIKA's business-software SaaS styling—**no decorative gradients, glassmorphism bloat, or rewrites**.

1. **Extract Shared Frontend Utilities (`frontend/src/utils/formatters.ts`):**
   - `getLocalDateString(date = new Date()): string` using `getFullYear()`, `getMonth() + 1`, `getDate()` to resolve `BG-16`.
   - `csvCell(val: unknown): string` with formula-injection neutralization (prefix `' '` / `'` on strings starting with `=`, `+`, `-`, `@`, `\t`, `\r` unless strictly numeric like `-123.45`) to resolve `BG-03`.
2. **Fix `ConfirmDialog` & Inline Error Visibility (`Modal.tsx`):**
   - Add optional `error?: string` prop to `ConfirmDialog` rendered inside the dialog body above the action buttons. All views (`CatalogPages`, `DocumentPages`, `ReportsAndSettings`) pass dialog error state into `ConfirmDialog` instead of letting errors hide behind the `z-50` backdrop (`BG-17`).
   - Add dismiss (`×`) button to the top alert banners in `App.tsx:281-303`.
3. **Fix Manual HEX Input Editing (`ThemeCustomizer.tsx:395-406`):**
   - Create a small internal `HexColorControl` component holding `const [draft, setDraft] = useState(currentHex)` synced via `useEffect` when `currentHex` changes externally. Allow unrestricted typing up to 7 chars; call `handleColorChange` immediately when `/^#[0-9a-fA-F]{6}$/` is valid, and revert/normalize `draft` on `onBlur` if incomplete (`BG-14`).
4. **Upgrade `DocumentComposer` & `PaymentsView` UX (`DocumentPages.tsx`):**
   - Add `Valid Until` (for quotations), `Due Date` (for invoices), and `Terms & Conditions` (`textarea`) inputs (`BG-08`).
   - When `editing` a document whose `customer_id === null`, preserve and display its existing `customer_name_snapshot` (e.g., an option or editable snapshot field) instead of reverting to `"Walk-in Customer"` (`BG-07`).
   - Ensure `prefillSqft` populates the `SQFT` line item whenever `totalAreaMilliSqft > 0` (`priceRupees: prefillSqft.rateRupees || '0'`) (`BG-12`).
   - Add a compact live summary footer (Subtotal, Discount, Estimated Total) inside `DocumentComposer` (marked as draft estimate; backend remains authoritative on save).
   - In `QuotationsView`, hide **Convert** when `q.status === 'rejected'` (`BG-09`).
   - In `PaymentsView` modal, show an inline info alert when `openInvoices.length === 0` and disable the submit button (`BG-17`).
5. **Stabilize `StandaloneSqftView` Live Calculation (`StandaloneSqftPage.tsx:288-296`):**
   - Filter `const readyRows = rows.filter(isRowReady);` and compute totals over `readyRows` while preserving per-row mapping (`readyRows` indices) so adding a new blank row never wipes the Grand Total banner (`BG-13`).
6. **Complete Catalog Edit Parity (`CatalogPages.tsx`):**
   - Add `Notes` field in `SuppliersView` modal (`BG-10`).
   - Add `Description` input and `Active` checkbox (`is_active`) in `ItemsView` modal (`BG-10`), and render an `"Inactive"` `neutral` badge when `is_active === 0`.
   - Standardize `CustomersView` search to debounced live filtering (plus instant clear `×`) matching all other views.
7. **Implement `PrintReportModal` (`ReportsAndSettings.tsx` + `App.tsx`):**
   - Lift a `printReportState` (or render `PrintReportModal` outside `.no-print` via `App.tsx` or React portal) matching `PrintDocumentModal` white-paper A4 styling, period header, KPI summary strip, GST breakdown (if `gstEnabled`), and full table for the active report tab (`BG-01`).

---

## 4. Branding & Logo Extraction Assessment

### 4.1 ARVIKA Signature Palette Verification (`THEME_PRESETS[0]`: `arvika-heritage`)
| Role | Hex | Usage & Verification |
| :--- | :--- | :--- |
| **Primary Metallic Gold** | `#d6a747` | Primary CTAs, active sidebar pill (`#0b0d12` fg = `8.77:1`), top accent bar, chart primary. Must use `--brand-primary-text` (`#866213`, `5.57:1`) when rendered as text/icons on light surfaces. |
| **Secondary Ocean Turquoise** | `#087f8c` | Secondary brand accents, chart secondary, collection ring, badges (`4.75:1` on white). |
| **Luxury Deep Black** | `#0b0d12` | Primary dark-mode canvas, primary button text on gold, dark foundation. |
| **Deep Slate Surface** | `#17212b` | Dark-mode card/modal/table surface (`#f5f3ed` text = `14.68:1`), crisp separation from `#0b0d12` canvas and `#11151d` sidebar. |
| **Champagne Highlight** | `#f4e5bf` | Warm accent tint & dark-banner eyebrow label. |
| **Warm Porcelain Light** | `#f5f3ed` | Light-mode app canvas (`#0b0d12` text = `16.4:1`), clean editorial warmth with `#ffffff` cards and `#dcd6c8` borders. |

### 4.2 Arbitrary-Logo Extraction Audit (`themeEngine.ts`)
The clustering engine in `extractPaletteFromRgba` (`themeEngine.ts:242-609`) handles transparent pixels, outer solid padding suppression (`borderBg`), Euclidean merge (`< 26`), and warm-gold/turquoise hue separation (`>= 42°`) well, **with 3 specific defects to fix for general business logos**:

1. **Hardcoded Sidebar Return (`themeEngine.ts:606`):**
   - `extractPaletteFromRgba` returns `sidebar: '#11151d'` unconditionally, overriding the `darkHex` it just computed at lines 470–486!
   - **Fix:** Return `sidebar: darkHex` (or a derived cool-charcoal/navy `hslToHex({ h: darkHsl.h, s: Math.min(0.28, darkHsl.s), l: Math.max(0.08, Math.min(0.14, darkHsl.l + 0.02)) })`) so a navy or forest-green business logo actually themes its sidebar naturally while still guarding against muddy brown (`isWarmMuddyHex`).
2. **Over-Broad Warm Gold Normalization (`themeEngine.ts:404-414` & `635`):**
   - `isWarmGoldHue = pHsl.h >= 24 && pHsl.h <= 58` normalizes `l` into `0.50..0.58` and forces `champagne = '#f4e5bf'`. For ARVIKA's gold (`h ≈ 40°`), this avoids muddy mustard/brown. However, an arbitrary burnt-orange (`h = 25°`) or deep bronze logo gets brightened into gold.
   - **Fix:** Restrict gold-family metallic normalization to `h >= 34 && h <= 54` (keeping `24..33` true orange/terracotta hues intact while still clamping `l >= 0.44` if muddy).
3. **Avoid Glowing Gradients & Muddy Browns:**
   - Current UI properly avoids neon glows/gradients; keep solid surfaces with subtle `1px` borders (`--border-color`) and `isWarmMuddyHex` guard (`themeEngine.ts:819-823`).

---

## 5. Light / Dark Mode Audit

| Component / Control | Light Mode | Dark Mode | Issue & Fix |
| :--- | :---: | :---: | :--- |
| **Root `<body>` & Flash** | OK | **Flash** | `index.html:13` sets `bg-slate-50 text-slate-900` before JS sets `data-theme="dark"`. Remove hardcoded classes from `index.html`. |
| **Cards & Modals** | Crisp (`#ffffff` on `#f5f3ed`) | Crisp (`#17212b` on `#0b0d12`) | Good 3-layer depth (`#0b0d12` < `#11151d` < `#17212b`). |
| **Secondary Buttons** | Crisp (`#ffffff` / `#dcd6c8`) | **Blends** | `themeEngine.ts:751` sets `--btn-secondary-bg: surfaceBg` (`#17212b`), matching the card underneath. Change dark `--btn-secondary-bg` to `surfaceMuted` (`#1f2c39` or `#1d2935`) so secondary buttons stand out clearly. |
| **Native `<select>` & `<input type="date">`** | OK | Partial | `html[data-theme="dark"] { color-scheme: dark; }` (`theme.css:62`) themes native date pickers & scrollbars cleanly, and `.themed-input option` uses `--dropdown-background`. Add `accent-color: var(--brand-primary);` to `input[type="checkbox"], input[type="radio"]` in `theme.css` so checkboxes match the active brand in both modes. |
| **Theme Swatches** | OK | **Low Edge** | `ThemeCustomizer.tsx` uses `border-black/15`, invisible for dark swatches in Dark Mode. Switch to `var(--border-color)`. |
| **`AuthPage` Alerts** | Hardcoded Tailwind | Forced Light | `AuthPage.tsx:31` intentionally forces `lightTokens` for brand showcase; replace `rose-500`/`emerald-500` classes with `var(--status-danger*)` / `var(--status-success*)`. |
| **Table Dividers (`divide-y`)** | Faint/Wrong | **Wrong** | `DashboardView.tsx:285,314,343` & `SettingsView:640,671` rely on parent `style={{ borderColor }}` with Tailwind `divide-y`, which does not apply to child dividers in dark mode. Add explicit `border-b` with `var(--border-color)` on items or `divide-[var(--border-color)]`. |

---

## 6. Responsive Layout Audit (`1366×768`, `1920×1080`, Small Laptop `< 1024px`)

| Viewport | Available Content Width | Current Behavior & Defects | Required Adjustments |
| :--- | :--- | :--- | :--- |
| **`1920×1080` (Desktop)** | `1664px` (sidebar expanded) / `1844px` (collapsed) | `App.tsx:280` caps `<main>` at `max-w-6xl` (`1152px`), leaving ~256px unused margin on both sides while dense composers (`DocumentComposer`, `StandaloneSqftView`) wrap early. | Expand `<main>` container to `max-w-[1440px]` (`2xl:max-w-[1440px]` / `max-w-7xl`), giving tables and 12-col composers comfortable breathing room without over-stretching prose. |
| **`1366×768` (Standard Business Laptop)** | `1110px` (sidebar expanded) / `1290px` (collapsed); `704px` height below `h-16` header | 1. `StandaloneSqftView` (`xl:grid-cols-12`, `xl` = `1280px`) triggers 2-pane split at `1366px`, giving `xl:col-span-8` only ~690px for a `min-w-[660px]` table → cramped inputs & horizontal scroll.<br>2. Header (`64px`) + `<main>` `p-6` + `PageHeader` + dark banner eats ~300px of `768px` vertical space.<br>3. `SettingsView` (`lg:grid-cols-12`) gives `lg:col-span-3` ~250px, tight for tab labels. | 1. Change `StandaloneSqftPage.tsx:594` from `xl:grid-cols-12` to `2xl:grid-cols-12` (or reduce table `min-w` and keep Cost Estimator cleanly stacked below `1440px` / when sidebar expanded).<br>2. Slightly tighten vertical spacing (`AppHeader` `h-14`, `<main>` `p-5`, compact `StandaloneSqftView` banner `p-4`).<br>3. Use `lg:col-span-3 xl:col-span-3` with `min-w-[200px]` or horizontal sub-tabs below `xl`. |
| **`< 1024px` (Small Laptop / Tablet / Half-Screen)** | `< 768px` if sidebar stays `w-64` | 1. `AppSidebar.tsx:61` has **no** responsive collapse or mobile drawer (`w-64` eats 33%+ of a `768px` screen).<br>2. `DocumentComposer` (`DocumentPages.tsx:316`) and `SqftCalculator` (`224,458`) use `md:grid-cols-12`—at `768px–1023px` minus `256px` sidebar, `md:col-span-1` is ~32px wide, breaking Qty/Unit/GST inputs! | 1. Below `lg:` (`< 1024px`), collapse sidebar to `76px` icon rail or render a slide-over drawer triggered from a hamburger button in `AppHeader`.<br>2. Change `md:grid-cols-12` in `DocumentComposer` and `SqftCalculator` to `lg:grid-cols-12`, and use a clean 2-col labeled layout (`grid-cols-2 sm:grid-cols-4 lg:grid-cols-12`) below `lg:`. |

---

## 7. Print Layout Audit (A4 Portrait White Paper)

| Print Document | Current Status | Defects & Required Changes |
| :--- | :---: | :--- |
| **Global `@media print` (`index.css:4-45`)** | Incomplete | Add `thead { display: table-header-group; }`, `tfoot { display: table-footer-group; }`, `tr { break-inside: avoid; page-break-inside: avoid; }`, and `h1, h2, h3 { break-after: avoid; }`. |
| **Quotation A4 (`PrintDocumentModal.tsx`)** | Needs Fixes (`BG-08,15`) | 1. Show `Valid Until` when present (`BG-08`).<br>2. Add `Taxable Amount` row when `doc.discount_paise > 0` (`BG-15`).<br>3. Add `print-avoid-break` to Totals Box and Notes/Terms block.<br>4. Add non-print checkbox `"Include Internal Material Estimates"` (default unchecked) so internal consumption notes don't leak onto customer quotes (`BG-15`).<br>5. Ensure GST columns (`HSN/SAC`, `GST %`, `CGST/SGST/IGST`, `Customer GSTIN`) stay hidden when `gstEnabled` is false (currently verified compliant). |
| **Invoice A4 (`PrintDocumentModal.tsx`)** | Needs Fixes (`BG-08,15`) | 1. Show `Due Date` when present (`BG-08`).<br>2. Add `Taxable Amount` row when `doc.discount_paise > 0` (`BG-15`).<br>3. Add `print-avoid-break` to Totals Box & Payment History.<br>4. Remove `.print-only-container` from the outer dark overlay (`line 42`) so only the white sheet (`line 44`) uses `.print-only-container`. |
| **Standalone Measurement Sheet A4 (`StandaloneSqftPage.tsx:70-230`)** | Needs Fixes (`BG-15,16`) | 1. Use local date helper instead of `toISOString()` (`line 134`).<br>2. Add `print-avoid-break` to pricing summary card (`line 179`) and show `Taxable Amount` when discounted.<br>3. Remove `.print-only-container` from the outer overlay (`line 84`). |
| **Reports Print (`ReportsAndSettings.tsx:154-163`)** | **Broken (`BG-01`)** | Clicking **Print Report** produces a blank page because `<ReportsView />` sits inside `.no-print` in `App.tsx:257`. Render a dedicated white-paper `PrintReportModal` outside `.no-print` (showing business header, date range, summary KPIs, GST totals if enabled, and active report table). |

---

## 8. Consolidated Design System Tokens & Component Standards

### 8.1 Recommended Token Additions (`styles/theme.css` & `utils/themeEngine.ts`)
Keep existing CSS variable names intact and add/refine the following tokens:

```css
/* Contrast-safe focus & divider tokens */
--focus-ring: rgba(214, 167, 71, 0.28);   /* derived from --brand-primary at 28% alpha */
--sidebar-border: rgba(255, 255, 255, 0.10); /* or rgba(11, 13, 18, 0.10) when sidebar is light */
--sidebar-hover: rgba(255, 255, 255, 0.09);
--backdrop-bg: rgba(11, 13, 18, 0.58);

/* Dark-mode secondary button refinement (themeEngine.ts) */
/* Light: bg #ffffff, border #dcd6c8, hover #f0ece0 */
/* Dark:  bg #1f2c39 (surfaceMuted), border rgba(primary, 0.42), hover #273646 */
```

### 8.2 Component Usage Rules (Design Governance)
1. **Text & Icon Color Rule:** Never apply `var(--brand-primary)` directly to text or icons on light card/page backgrounds (`2.22:1` contrast). Always use `var(--brand-primary-text)` (`5.57:1`) and `var(--brand-secondary-text)` (`4.75:1`) for text/links/icons on surface backgrounds, reserving `var(--brand-primary)` for fills (`Button`, active sidebar pill, top accent rules) paired with `var(--brand-primary-fg)`.
2. **Dark-Surface Pill Rule:** Any badge or chip placed on `--sidebar-background` (e.g., `StandaloneSqftView` header banner, `AuthPage` left panel) must use dark-surface-safe foregrounds (`var(--brand-champagne)` or `var(--sidebar-text)`), never light-mode `Badge` `--brand-secondary-text`.
3. **Interactive Control Accessibility Rule:**
   - Every `Input` and `Select` must auto-generate a `useId()` binding `<label htmlFor={id}>` to `<input id={id}>`.
   - Every icon-only button and inline table control must include `aria-label` (and never `tabIndex={-1}` on interactive toggles).
   - Every `Modal` / `ConfirmDialog` must trap focus, bind `aria-labelledby`, display inline API errors inside the modal, and restore focus on close.
4. **Numeric & Financial Formatting Rule:** Keep `tabular-nums` (`font-variant-numeric: tabular-nums`) on all amounts, quantities, GST rates, dates, and sqft totals, and continue delegating all financial and area calculations exclusively to the backend.

---

## 9. Post-Fix Verification Status (Stage 5 Re-Verification)

**Re-Verification Date:** 2026-12-31  
**Implementation Reference:** [FRONTEND_FIX_REPORT.md](file:///D:/ARVIKA/docs/FRONTEND_FIX_REPORT.md)  
**Method:** Exhaustive read-only source inspection across all updated frontend files (`frontend/index.html`, `index.css`, `styles/theme.css`, `utils/themeEngine.ts`, `utils/formatters.ts`, `Primitives.tsx`, `Modal.tsx`, `AppSidebar.tsx`, `AppHeader.tsx`, `App.tsx`, `AuthPage.tsx`, `DashboardView.tsx`, `CatalogPages.tsx`, `DocumentPages.tsx`, `SqftCalculator.tsx`, `StandaloneSqftPage.tsx`, `PrintDocumentModal.tsx`, `PrintReportModal.tsx`, `ReportsAndSettings.tsx`, `ThemeCustomizer.tsx`, `ThemePreview.tsx`).

### 9.1 Audit Item Verification Matrix

| ID / Area | Linked `BG-*` | Status | Code Verification Summary |
| :--- | :---: | :---: | :--- |
| **UI-P1** | `BG-01` | **FIXED** | `PrintReportModal.tsx` created and mounted in `App.tsx:522-528` outside `.no-print`; `ReportsView` `Print Report` invokes `onPrintReport` with period KPIs, GST strip, and active tab table. |
| **UI-P2** | `BG-15` | **FIXED** | `index.css:44-62` adds `thead { display: table-header-group; }`, `tfoot { display: table-footer-group; }`, `tr { break-inside: avoid; }`, and `h1,h2,h3 { break-after: avoid; }`. |
| **UI-P3** | `BG-15` | **FIXED** | `PrintDocumentModal.tsx` & `PrintMeasurementSheetModal` apply `print-avoid-break` to totals/sections, display `Taxable Amount` when `discount_paise > 0`, and gate `materialEstimates` behind an opt-in checkbox (`includeInternalMaterials`, default `false`). |
| **UI-P4** | — | **FIXED** | Separated `.print-modal-backdrop` on the overlay from `.print-only-container` on the white paper card in all 3 print modals (`index.css:21-40`). |
| **UI-P5** | — | **FIXED** | Non-print toolbar Print buttons use `bg-slate-900 text-white`, and paper doc badges use `bg-slate-100 text-slate-900` with `borderColor: brandPrimary`. |
| **UI-C1** | — | **FIXED** | `frontend/index.html:9,13` uses ARVIKA `#0b0d12`/`#087f8c`/`#d6a747` SVG favicon and removes `bg-slate-50 text-slate-900` from `<body>`. |
| **UI-C2** | — | **FIXED** | `AuthPage.tsx:215-237` replaces hardcoded `rose`/`emerald` alerts with `--status-danger*` / `--status-success*` CSS variables. |
| **UI-C3** | — | **FIXED** | `AppSidebar.tsx` uses `--sidebar-border`, `--sidebar-hover`, `--sidebar-surface`, and `var(--status-danger)`. |
| **UI-C4** | — | **FIXED** | `ThemeCustomizer.tsx` & `ThemePreview.tsx` replace `border-black/15` and `border-white/10` with `var(--border-color)` and `var(--sidebar-border)`. |
| **UI-C5** | — | **FIXED** | `Modal.tsx:90` & `AppSidebar.tsx:277` use `var(--backdrop-bg)`. |
| **UI-A1** | — | **FIXED** | All light-surface text/icon usages of `--brand-primary` / `--brand-secondary` in `DashboardView`, `Primitives.EmptyState`, `SqftCalculator`, and `AppHeader` replaced with `--brand-primary-text` / `--brand-secondary-text` (`>= 4.5:1` WCAG AA). |
| **UI-A2** | — | **FIXED** | `StandaloneSqftPage.tsx:548-556` replaces light-mode `<Badge tone="secondary">` inside the dark `#11151d` banner with `--banner-pill-bg` / `--banner-pill-text` / `--banner-pill-border`. |
| **UI-A3** | — | **FIXED** | `Primitives.tsx:66-123` generates `useId()` to bind `htmlFor`/`id` in `Input` & `Select` (plus `aria-invalid`/`aria-describedby`); `AuthPage.tsx` binds labels via `useId()`. |
| **UI-A4** | — | **FIXED** | `tabIndex={-1}` removed from `AuthPage.tsx` password toggles; `aria-label` added to icon buttons across header, sidebar, and tables. |
| **UI-A5** | — | **FIXED** | `Modal.tsx:16-86` adds `aria-labelledby`, Tab/Shift+Tab focus trap, and focus restoration on close. *(Minor note: print preview overlays handle Escape/click-outside and `role="dialog"` directly rather than full Tab trapping.)* |
| **UI-A6** | — | **FIXED** | `Primitives.tsx:60` sets `focus-visible:outline-[var(--brand-primary)]`; `theme.css:98-107` uses `border-color: var(--brand-primary); box-shadow: 0 0 0 3px var(--focus-ring);` and `accent-color: var(--brand-primary)`. |
| **UI-A7** | — | **FIXED** | Inline grid/table inputs and selects across `DocumentComposer`, `SqftCalculator`, `StandaloneSqftView`, `CatalogPages`, and `SettingsView` include descriptive `aria-label` attributes. |
| **UI-F1** | `BG-14` | **FIXED** | `HexColorControl` (`ThemeCustomizer.tsx:35-89`) uses local `draft` string state allowing smooth typing/Backspace and committing valid 6-digit hex. |
| **UI-F2** | `BG-17` | **FIXED** | `ConfirmDialog` (`Modal.tsx:138-179`) accepts `error?: string | null` rendered inline inside the dialog; wired across `CatalogPages`, `DocumentPages`, `ReportsAndSettings`, and `App.tsx`. |
| **UI-F3** | `BG-17` | **FIXED** | `PaymentsView` (`DocumentPages.tsx:1357-1434`) displays an inline info `Alert` and disables form inputs + Save button when `openInvoices.length === 0`. |
| **UI-F4** | `BG-13` | **FIXED** | `StandaloneSqftView` (`StandaloneSqftPage.tsx:321-405`) computes over `readyEntries` with `byRowIndex` mapping (adding a blank row preserves the Grand Total banner) and enforces `MAX_DIMENSION_FEET = 1_000_000`. |
| **UI-F5** | `BG-12` | **FIXED** | `DocumentComposer` (`DocumentPages.tsx:171-183`) populates the `SQFT` line item whenever `totalAreaMilliSqft > 0`, defaulting `priceRupees` to `prefillSqft.rateRupees || '0'`. |
| **UI-F6** | `BG-07,08,09,10` | **FIXED** | `DocumentComposer` adds `valid_until`, `due_date`, `terms`, and editable walk-in/snapshot customer details (`customer_id === null`); `QuotationsView` hides Edit & Convert on `rejected`; `SuppliersView` adds `notes`; `ItemsView` adds `description` & `is_active`. |
| **UI-F7** | `BG-16` | **FIXED** | `getLocalDateString` & `getLocalMonthStartString` (`utils/formatters.ts`) replace all `toISOString().slice(0, 10)` usages. |
| **UI-F8** | — | **FIXED** | Global `error` and `notice` banners in `App.tsx:332-341` use dismissible `Alert` components. |
| **UI-F9** | — | **FIXED** | `CustomersView` (`CatalogPages.tsx:37-46,120-147`) uses 250ms debounced live search + clear (`×`) button matching sibling screens. |
| **UI-F10** | — | **FIXED** | `App.tsx:253-271` renders a branded spinner screen; `DashboardView.tsx:41-79` renders animated KPI & chart skeleton cards. |
| **Section 4.2** | — | **FIXED** | `extractPaletteFromRgba` (`themeEngine.ts:500`) returns `sidebar: darkHex` instead of hardcoded `#11151d`; warm-gold normalization narrowed to `34..54°`. |
| **Section 5** | — | **FIXED** | Dark-mode `--btn-secondary-bg` elevated to `surfaceMuted` (`themeEngine.ts:763`); `ThemePreview` previews secondary button tokens; parent-only `divide-y` replaced with explicit child `border-b` (`var(--border-color)`). |
| **Section 6** | — | **FIXED** | `< 1024px` slide-over drawer (`AppSidebar.tsx` + `AppHeader.tsx`), tightened `h-14` header, `max-w-[1440px]` `<main>`, `lg:grid-cols-12` in `DocumentComposer`/`SqftCalculator`, and `2xl:grid-cols-12` in `StandaloneSqftView`. |
| **Section 3 / Reports & Settings** | `BG-03,05,11,18` | **FIXED** | `csvCell` formula-injection guard (`formatters.ts`), GST columns in Sales CSV & all-time Outstanding CSV filename (`ReportsAndSettings.tsx`), inline Category/Unit edit (`PUT`) + conflict error dialogs, `formatFileSize`, and `requiresRelogin` backup-restore handling. |
| **Live Browser Screenshot / Pixel Check** | — | **`NOT TESTED`** | Headless Chrome / Chrome DevTools MCP is not attached in this subagent session; live viewport (`1366×768`, `1920×1080`, `< 1024px`), dark/light toggle visual rendering, and actual print-to-PDF pagination remain pending final QA browser verification. |
