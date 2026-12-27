# ARVIKA — Architecture Documentation (Phase 0)

## 1. Stack Summary

| Layer | Technology |
| :--- | :--- |
| Frontend | React 19 + TypeScript + Vite + Tailwind CSS v4 |
| Backend | Node.js `v25.3.0` + TypeScript (`node:http`, zero HTTP framework bloat) |
| Database | Local SQLite via `better-sqlite3` `13.2.0` |
| Password Hashing | Node.js built-in `crypto.scrypt` (`N=16384, r=8, p=1, keylen=64`) |
| Browser | Microsoft Edge / Google Chrome |
| Packaging | Bundled signed `node.exe` + `installer/arvika.iss` (Inno Setup) / `installer/arvika.nsi` (NSIS) |
| Security | Windows Smart App Control **ON** |

## 2. Process & Origin Model

- The backend binds exclusively to `127.0.0.1` (default port `43127`, configurable via `ARVIKA_PORT`).
- It serves both the REST API (`/api/*`) and the compiled React frontend (`frontend/dist`) from the **same origin**.
- No Electron, no Tauri, no cloud database, no VPS, no background Windows service.

## 3. Directory & Responsibility Separation

- `frontend/` — React UI components and API client (`src/api.ts`). Never accesses SQLite or Node APIs directly.
- `backend/src/database/` — Path resolution (`paths.ts`), connection & PRAGMAs (`connection.ts`), versioned migrations (`migrations.ts`), WAL-safe online backup/restore (`backup.ts`).
- `backend/src/auth/` — Password hashing (`password.ts`), rate limiting (`rateLimit.ts`), session creation/validation/revocation (`session.ts`).
- `backend/src/middleware/` — Host/Origin validation, security headers, CSRF check, 64 KB body limit (`security.ts`).
- `backend/src/routes/` — Validated REST API handlers (`api.ts`).
- `backend/src/app.ts` — HTTP request router and static SPA server.
- `backend/src/server.ts` — Single-instance lock (`arvika.lock`), startup migrations, integrity check, loopback listener, graceful shutdown.

## 4. Data Directory vs. Install Directory

- **Install directory (packaged):** `installer/package/` (or `%LOCALAPPDATA%\Programs\ARVIKA` when installed via NSIS/Inno Setup).
- **Active database directory:** `%LOCALAPPDATA%\ARVIKA\data\arvika.db` (overridable via `ARVIKA_DATA_DIR` for tests).
- **Backups directory:** `%LOCALAPPDATA%\ARVIKA\data\backups\`.
- Normal uninstall and updates do **not** delete `%LOCALAPPDATA%\ARVIKA\data`.

## 5. Offline Behaviour & Multi-Business Readiness

- Core UI and API assets are bundled locally; zero CDNs, external fonts, or cloud APIs are required.
- All business-owned records carry `business_id`, derived strictly from the authenticated server-side session (`sessions.business_id`). Phase 0 seeds `ARVIKA Resin & Design` with `gstin = NULL` and `gst_enabled = 0`.
