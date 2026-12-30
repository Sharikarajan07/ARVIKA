# ARVIKA Business Management Software — Phase 2.1
## Dedicated Square Feet Calculator & Quotation Integration Report

**Project Directory:** `D:\ARVIKA`  
**Date:** 2026-12-30  
**Runtime:** Node.js `v24.24.0` LTS  
**Smart App Control:** `On` (`RealTimeProtectionEnabled: True`)

---

## 1. Architecture & Two Entry Points Sharing One Calculation Engine
Both calculators execute through the exact same authoritative backend calculation engine (`backend/src/domain/sqft.ts` + `backend/src/domain/money.ts` via `POST /api/quotations/calculate-sqft`) using `BigInt` fixed-precision milli-inch and integer-paise half-up arithmetic (zero duplicated calculation math in React):

1. **Standalone Square Feet Calculator Page** ([StandaloneSqftPage.tsx](file:///D:/ARVIKA/frontend/src/components/StandaloneSqftPage.tsx))
   - Accessible from the sidebar under **Tools → Square Feet Calculator**.
   - Supports multiple room entries (`section_name`, `decimal_ft` or `ft_in`, `length`, `width`, `quantity`), live debounced area calculation (`Area = Length × Width × Quantity`), Grand Total square feet banner, optional rate/sqft, optional discount, optional GST (CGST+SGST or IGST), Export CSV, white-paper A4 Print Measurement Sheet (`PrintMeasurementSheetModal`), Clear All (`ConfirmDialog`), Reset, and **Use in Quotation** handoff.
   - Performs zero database writes automatically (no quotations, invoices, or audit rows created during standalone calculation).
2. **Quotation-Integrated Square Feet Calculator** ([SqftCalculator.tsx](file:///D:/ARVIKA/frontend/src/components/SqftCalculator.tsx) + [DocumentPages.tsx](file:///D:/ARVIKA/frontend/src/components/DocumentPages.tsx))
   - Preserves all existing quotation creation, room editing, work-item generation, material estimation, and invoice conversion workflows.
   - Extended to support per-room `quantity` (`quantity_milli`, persisted safely via additive migration `005_measurement_quantity` in `backend/src/database/migrations.ts`) and accepts seamless handoffs from the standalone page (`Use in Quotation`) without duplicating rows or line items.
   - [PrintDocumentModal.tsx](file:///D:/ARVIKA/frontend/src/components/PrintDocumentModal.tsx) automatically includes the `Qty` column on quotation A4 prints when any room uses `quantity !== 1`.

---

## 2. Files Added & Modified
- **Added:**
  - `frontend/src/components/StandaloneSqftPage.tsx` (`StandaloneSqftView` + `PrintMeasurementSheetModal`)
  - `tests/phase2_1_standalone_sqft.test.js`
  - `docs/PHASE_2_1_STANDALONE_SQFT_REPORT.md`
- **Modified:**
  - `backend/src/database/migrations.ts` (`005_measurement_quantity` additive column on `quotation_measurements`)
  - `backend/src/domain/sqft.ts` (`quantity` field on `MeasurementInput` & `CalculatedMeasurement`, `Area = Length × Width × Quantity`)
  - `backend/src/routes/phase1.ts` (optional `pricing` calculation via `calculateDocumentTotals` on `/api/quotations/calculate-sqft`, persist `quantity_milli` on quotation create/update)
  - `frontend/src/api.ts`, `frontend/src/App.tsx`, `frontend/src/components/layout/AppSidebar.tsx`, `frontend/src/components/SqftCalculator.tsx`, `frontend/src/components/DocumentPages.tsx`, `frontend/src/components/PrintDocumentModal.tsx`, `package.json`

---

## 3. Test Results (Observed on Node.js `v24.24.0` LTS)

| Test Case / Area | Status | Notes |
| :--- | :---: | :--- |
| Backend Typecheck & Build (`tsc --noEmit`, `tsc`) | **PASS** | `0` errors |
| Frontend Typecheck & Production Build (`tsc --noEmit`, `vite build`) | **PASS** | `2260` modules built (`dist/assets/index-y8kJYJzc.js`, `312ms`) |
| Single room, multiple rooms, decimals & feet+inches | **PASS** | `tests/phase1_sqft.test.js` & `tests/phase2_1_standalone_sqft.test.js` |
| Multiple room quantities (`Area = Length × Width × Qty`) | **PASS** | `12.5 × 10 × 3 = 375 sqft`, `10 ft 6 in × 8 ft × 2 = 168 sqft`, `Total = 543 sqft` |
| Zero, negative & invalid inputs (`0` qty, `-2` qty, `0` dim, `>=12` in) | **PASS** | Cleanly rejected without writing DB rows |
| Large measurements (`250.5 × 120.25 × 2 = 60,245.25 sqft`) | **PASS** | Exact `BigInt` calculation without overflow or float drift |
| Optional rate, discount & GST (disabled / CGST+SGST / IGST) | **PASS** | Verified exact integer-paise results and zero automatic DB quotations/invoices |
| Quotation calculator regression + quantity persistence & convert | **PASS** | `tests/phase1_sqft.test.js` & `tests/phase2_1_standalone_sqft.test.js` |
| Full Suite (`14 / 14` tests across 6 test files) | **PASS** | `0` failed, `0` skipped (`1111.53ms`) |
| Interactive Browser Check (CSV download, Print Sheet preview, Light/Dark modes) | **NOT TESTED** | Pending manual browser inspection in Edge/Chrome after restarting the local server |
