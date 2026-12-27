# Phase 0 — Security Test Report

**Date:** 2026-12-27  
**Command:** `npm test` (`node --test tests/phase0.test.js`)  
**Result:** **3/3 test suites PASS, 0 FAIL**

| Security Check | Status | Evidence |
| :--- | :---: | :--- |
| Unauthenticated API requests rejected (`401`) | PASS | `GET /api/customers` returned `401` |
| Wrong password rejected (`401`) | PASS | 3 wrong logins returned `401` |
| Login rate limiting (`429`) | PASS | 4th consecutive wrong login returned `429` |
| Inactive user login blocked (`401`) | PASS | `is_active = 0` user returned `401` |
| Correct login sets `HttpOnly; SameSite=Strict` cookie | PASS | Verified in `Set-Cookie` header |
| Raw session token absent from DB | PASS | `token_hash` stores SHA-256 hash only |
| Password hashes absent from API responses | PASS | Verified `undefined` on setup & login responses |
| Logout revokes session | PASS | Subsequent `GET /api/customers` returned `401` |
| Expired session rejected | PASS | Past `expires_at` returned `401` |
| Renderer cannot override `business_id` | PASS | Fake `business_id` ignored; session's `business_id` stored |
| SQL injection neutralized | PASS | `"Original Customer' OR '1'='1' --"` stored literally |
| Invalid JSON rejected (`400`) | PASS | `'{invalid'` returned `400` |
| Oversized request body rejected (`413`) | PASS | 70 KB JSON returned `413` cleanly |
| CSRF protection enforced (`403`) | PASS | Missing `X-CSRF-Token` returned `403` |
| Invalid `Origin` rejected (`403`) | PASS | `https://evil.example.com` returned `403` |
| Invalid `Host` header rejected (`403`) | PASS | `evil.example.com` returned `403` |
| Loopback-only binding (`127.0.0.1`) | PASS | Verified `server.address().address === '127.0.0.1'` |
| Corrupt backup restore rejected safely (`400`) | PASS | Invalid file rejected; existing DB record intact |
| No secrets committed to Git | PASS | `.gitignore` excludes `.db`, `.env`, keys, backups |
