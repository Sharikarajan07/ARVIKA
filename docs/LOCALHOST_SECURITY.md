# ARVIKA — Localhost Security Design (Phase 0)

## Implemented Controls

1. **Loopback-only binding:** `server.listen(port, '127.0.0.1')` — never binds to `0.0.0.0` or LAN interfaces.
2. **Strict `Host` header validation:** Accepts only `127.0.0.1:<port>` or `localhost:<port>`; rejects all others with `403`.
3. **Strict `Origin` validation:** Rejects unexpected `Origin` headers with `403`. No permissive CORS headers are sent.
4. **CSRF protection:** Every authenticated session receives a random `csrfToken` validated via constant-time `crypto.timingSafeEqual` against `X-CSRF-Token` on state-changing endpoints.
5. **Session cookies:** Cryptographically random 32-byte token stored only as SHA-256 hash in `sessions.token_hash`, delivered in an `HttpOnly; SameSite=Strict` cookie (`arvika_session`). Never stored in `localStorage`.
6. **Password hashing:** `crypto.scrypt` with per-user 16-byte random salt and stored parameters (`scrypt$N=16384,r=8,p=1,keylen=64$<salt>$<hash>`). Verified with `crypto.timingSafeEqual`.
7. **Login rate limiting:** In-memory limiter rejects repeated failed attempts with `429`.
8. **Input validation & body limits:** JSON body limit of `64 KB` (`413` returned cleanly without socket reset), strict `Content-Type: application/json` (`415`), typed field length/regex checks (`400`).
9. **Parameterised SQL only:** All queries use `better-sqlite3` bound parameters. No arbitrary SQL endpoint exists.
10. **Business scope enforcement:** `business_id` is always derived from the authenticated session; frontend-supplied `business_id` is ignored.
11. **Security headers:** `X-Content-Type-Options: nosniff`, `X-Frame-Options: DENY`, `Referrer-Policy: no-referrer`, `Cache-Control: no-store`, and strict CSP.
12. **Safe errors:** Internal stack traces, SQL errors, and password hashes are never returned to clients.
