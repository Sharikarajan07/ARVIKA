# Phase 1 — Branding & Theme Engine Audit

**Date:** 2026-12-29  
**Project Directory:** `D:\ARVIKA` (current Git tag `theme-fix-baseline` at `3afb71e`)  
**Smart App Control Status:** `On` (`RealTimeProtectionEnabled: True`)

---

## 1. Existing Implementation Inspected
- `frontend/src/utils/themeEngine.ts`
- `frontend/src/contexts/ThemeContext.tsx`
- `frontend/src/styles/theme.css`
- `frontend/src/index.css`
- `frontend/src/components/ui/Primitives.tsx`
- `frontend/src/components/layout/AppSidebar.tsx` & `AppHeader.tsx`
- `frontend/src/components/branding/LogoUploader.tsx`, `ThemeCustomizer.tsx`, `ThemePreview.tsx`
- `frontend/src/components/DashboardView.tsx`, `CatalogPages.tsx`, `DocumentPages.tsx`, `SqftCalculator.tsx`, `ReportsAndSettings.tsx`, `PrintDocumentModal.tsx`, `AuthPage.tsx`
- `backend/src/routes/branding.ts` & `backend/src/database/migrations.ts` (`004_business_branding`)

---

## 2. Root Causes Identified

### A. Single-Dominant Bias & Brown Sidebar Bug (`themeEngine.ts`)
1. `extractPaletteFromRgba` weighted 4-bit RGB buckets heavily by saturation (`0.4 + s * 2.2`) and discarded dark pixels (`l < 0.10` or `r,g,b < 25`) and near-white/neutral pixels (`l > 0.90` or `s < 0.18`).
2. It did **not** cluster representative colors across dark, light, neutral, primary, and secondary/accent roles, so for a multi-color logo (e.g., gold + turquoise + deep navy/black + ivory), gold dominated and `sidebar` was synthesized by taking `primaryHsl.h` (~43° gold) at `s=0.36, l=0.14` — producing a **dark brown (`#312516`)** sidebar!
3. In `buildThemeTokens(palette, mode)`, `palette.sidebar` was applied verbatim in both Light and Dark modes, so the brown sidebar stayed brown even when Dark Mode switched the dashboard background to `#0b1120` navy!

### B. Backend Palette Key Filtering (`backend/src/routes/branding.ts`)
`validatePaletteObject` only whitelisted `['primary', 'secondary', 'accent', 'sidebar', 'background', 'surface', 'text']`, stripping structured palette fields (`dark`, `light`, `neutral`).

### C. Incomplete Design Token System & Hardcoded Component Colors
- Missing tokens for `--header-background`, `--input-background`, `--input-border`, `--table-header-bg`, `--table-row-hover`, `--modal-background`, `--dropdown-background`, `--status-*`, `--chart-*`, `--shadow-*`, `--radius-*`, and `color-scheme` on `document.documentElement`.
- Hardcoded Tailwind classes (`bg-emerald-600`, `text-emerald-700`, `text-amber-700`, `text-rose-600`, `dark:text-slate-300` without Tailwind dark selector match) appeared in `DashboardView.tsx`, `ReportsAndSettings.tsx`, `CatalogPages.tsx`, `DocumentPages.tsx`, `SqftCalculator.tsx`, and `Primitives.tsx`.

### D. Missing Regenerate-from-Logo Flow
`Settings → Business Branding & Appearance` allowed uploading a logo and resetting to the stored `generated_palette`, but lacked an explicit **"Regenerate from Current Logo"** action that re-analyses the stored logo image cleanly, plus explicit safe fallback messaging if extraction fails.

---

## 3. Plan to Fix
1. Upgrade `backend/src/routes/branding.ts` `allowedKeys` to persist `dark`, `light`, `neutral` alongside existing palette fields.
2. Rebuild `frontend/src/utils/themeEngine.ts` with k-means / spatial-representative multi-color clustering (4–6 representative colors: `primary`, `secondary`, `accent`, `dark`, `light`, `neutral`) and intelligent role-mapping for both Light and Dark modes (never synthesizing a brown sidebar from gold hue; deriving dark surfaces/sidebars from the extracted `dark` brand color or neutral slate/navy).
3. Expand `frontend/src/styles/theme.css` + `Primitives.tsx` + all module components to consume centralized CSS tokens and set `color-scheme` for native dropdowns/date inputs in Dark Mode.
4. Add **"Regenerate from Logo"** and display all 6 extracted brand colors in `ThemeCustomizer.tsx` / `LogoUploader.tsx`.
5. Expand `tests/branding_theme.test.js` to cover every requirement in Section 12 and verify live in Edge.
