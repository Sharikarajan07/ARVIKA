# ARVIKA Business Management Software — Security Review Report

**Repository:** `D:\ARVIKA`  
**Date:** 2026-12-31  
**Target Runtime:** Node.js `v24.24.0` LTS  
**Windows Security Posture Verified Live:**
- `HKLM:\SYSTEM\CurrentControlSet\Control\CI\Policy\VerifiedAndReputablePolicyState` = `1` (Smart App Control **On**)
- `Get-MpComputerStatus`: `RealTimeProtectionEnabled = True`, `AntivirusEnabled = True`, `AMServiceEnabled = True`

---

## 1. Host, Network & Transport Controls

| Control | Implementation Reference | Verification Status |
| :--- | :--- | :---: |
| Loopback-only binding (`127.0.0.1`) | `backend/src/server.ts` (`HOST = '127.0.0.1'`) | **PASS** |
| Host header validation (`127.0.0.1:<port>`, `localhost:<port>`) | `backend/src/middleware/security.ts#isAllowedHost` | **PASS** |
| Origin header validation on state-changing routes | `backend/src/middleware/security.ts#isAllowedOrigin` | **PASS** |
| Request payload ceiling (`64 KB` JSON, `413` / `415` enforcement; `5 MB` branding image with magic-byte validation) | `backend/src/middleware/security.ts#MAX_BODY_BYTES`, `backend/src/routes/branding.ts` | **PASS** |
| Security response headers (`X-Content-Type-Options: nosniff`, `X-Frame-Options: DENY`, `Referrer-Policy: no-referrer`, `Cache-Control: no-store`, strict `Content-Security-Policy` with `default-src 'self'`, `script-src 'self'`, `frame-ancestors 'none'`) | `backend/src/middleware/security.ts#setSecurityHeaders` | **PASS** |

---

## 2. Authentication, Session & Password Security

| Control | Implementation Reference | Verification Status |
| :--- | :--- | :---: |
| Password hashing (`crypto.scrypt`, `N=16384, r=8, p=1, keylen=64`, per-user salt, `crypto.timingSafeEqual`) | `backend/src/auth/password.ts`, `tests/phase0.test.js` | **PASS** |
| Password whitespace preservation & username conflict (`409`) | `backend/src/routes/api.ts#validatePasswordInput` (`BG-19`) | **FIXED** |
| HttpOnly cookie sessions stored as SHA-256 token hashes in SQLite `sessions` table; TTL expiration & logout revocation | `backend/src/auth/session.ts`, `tests/phase0.test.js` | **PASS** |
| Malformed `Cookie` header resilience (no `500` URIError leak) | `backend/src/auth/session.ts#parseCookieHeader` (`BG-06`) | **FIXED** |
| CSRF validation on state-changing requests (`X-CSRF-Token` via `timingSafeEqual`) | `backend/src/middleware/security.ts#verifyCsrfToken`, `tests/phase0.test.js` | **PASS** |
| Login brute-force rate limiting (`5` failures -> `429`) | `backend/src/auth/rateLimit.ts`, `COMPLETE_TEST_AUDIT.md#AUD-B03` | **PASS** |
| Post-restore session continuity without leaking cross-user sessions | `backend/src/database/backup.ts` (`BG-05`) | **FIXED** |

---

## 3. Authorization, Data Isolation & Injection Controls

| Control | Implementation Reference | Verification Status |
| :--- | :--- | :---: |
| Session-derived `business_id` on every protected endpoint (never trusting client `business_id`) | `backend/src/routes/api.ts`, `phase1.ts`, `branding.ts`, `tests/phase1_sqft.test.js`, `tests/branding_theme.test.js` | **PASS** |
| Parameterised SQL queries (`better-sqlite3` prepared statements, `PRAGMA foreign_keys = ON`) | `backend/src/database/connection.ts`, `routes/*.ts` | **PASS** |
| CSV DDE / Formula Injection neutralization (`=`, `+`, `-`, `@`, `\t`, `\r` prefixed with `'` except numeric negatives) | `frontend/src/utils/formatters.ts#csvCell` (`BG-03`) | **FIXED** |
| Uploaded logo validation (PNG/JPG/WebP magic bytes, size `<= 5 MB`, valid dimensions; rejects masqueraded EXEs) | `backend/src/domain/imageValidation.ts`, `tests/branding_theme.test.js` | **PASS** |
| No browser Node/SQLite/FS exposure; no external CDN or cloud API calls | `frontend/` Vite bundle & strict CSP | **PASS** |
| Sensitive fields redacted from user errors & audit logs | Verified across routes & `audit_logs` checks | **PASS** |

---

## 4. Windows Binary & Smart App Control Verification

| Binary | Expected Role | Authenticode Status |
| :--- | :--- | :--- |
| `D:\ARVIKA\installer\package\runtime\node.exe` (`v24.24.0`) | Bundled LTS runtime executed with SAC `On` | `Valid` (`CN=OpenJS Foundation`) — **PASS** |
| `D:\ARVIKA\installer\output\ARVIKA-Setup.exe` (`33,584,632` bytes) | Unsigned Inno Setup installer wrapper for Test B laptop | `NotSigned` (expected; no certificate purchased) — Pending Test B |

No Windows security settings, Smart App Control policies, Code Integrity keys, or Defender exclusions were modified at any point.
