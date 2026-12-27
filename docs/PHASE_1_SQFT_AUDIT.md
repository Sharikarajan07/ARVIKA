# Phase 1 — Square-Feet Calculator Pre-Implementation Audit

**Date:** 2026-12-27  
**Baseline Commit:** `0320204` (tagged `phase1-sqft-baseline`)  
**Runtime Tested:** Node.js `v24.24.0` LTS  
**Smart App Control:** `On` (`RealTimeProtectionEnabled: True`)

## 1. Existing Test Verification
- `node-v24.24.0 --test tests/phase0.test.js tests/phase1.test.js` → **5/5 PASS** (`0` failed, `0` skipped, `783ms`).

## 2. Architecture Review Summary
- `backend/src/domain/money.ts` already uses `BigInt` half-up rounding (`divRoundHalfUp`) with integer paise, milli-units (`1000 = 1.000`), and basis points (`1800 = 18.00%`). Square-foot areas in `milli-sqft` map 1:1 to `quantity_milli`.
- `backend/src/database/migrations.ts` uses `schema_migrations` (`001_initial_schema`, `002_phase1_schema`) and already seeds `SQFT` in `units`.
- `backend/src/routes/phase1.ts` handles quotations (`GET/POST /api/quotations`, `GET/DELETE /api/quotations/:id`, `status`, `convert`) inside atomic transactions with audit logging. `PUT /api/quotations/:id` is currently absent and will be added for editing draft quotations.
- `frontend/src/components/DocumentPages.tsx` and `PrintDocumentModal.tsx` handle quotation creation and A4 printing, and need integrated Square-Feet Calculator & measurement/material display.

## 3. Exact Planned Changes
1. **`backend/src/domain/sqft.ts` (new):** BigInt milli-inch & milli-sqft measurement math (`decimal_ft` and `ft_in`), validation, and optional material consumption calculation.
2. **`backend/src/database/migrations.ts`:** Add `003_phase1_sqft_calculator` (`total_area_milli_sqft` on `quotations`, new `quotation_measurements` and `quotation_material_estimates` tables).
3. **`backend/src/routes/phase1.ts`:** Support `measurements` and `material_estimates` on `POST /api/quotations`, `PUT /api/quotations/:id`, `GET /api/quotations/:id`, and `POST /api/quotations/calculate-sqft`.
4. **`frontend/src/api.ts`, `frontend/src/components/SqftCalculator.tsx` (new), `frontend/src/components/DocumentPages.tsx`, `frontend/src/components/PrintDocumentModal.tsx`:** Integrate Square-Feet Calculator into Quotation creation/editing and display measurements in A4 print layout.
5. **`tests/phase1_sqft.test.js` (new):** Comprehensive unit, pricing, integration, persistence, conversion, and isolation tests.
