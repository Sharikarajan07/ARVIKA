# ARVIKA — Database Documentation (Phase 0)

## 1. Engine & PRAGMAs

- Library: `better-sqlite3` `13.2.0` (accessed **only** from `backend/`).
- Active DB path: `%LOCALAPPDATA%\ARVIKA\data\arvika.db` (outside install directory).
- Enforced on every connection (`backend/src/database/connection.ts`):
  - `PRAGMA foreign_keys = ON` (verified `=== 1` or throws)
  - `PRAGMA journal_mode = WAL`
  - `PRAGMA busy_timeout = 5000`
  - Startup `PRAGMA integrity_check`

## 2. ID Strategy & Migrations

- Primary keys are UUID v4 strings generated via `crypto.randomUUID()`.
- Migrations live in `backend/src/database/migrations.ts`, tracked in `schema_migrations (version PRIMARY KEY, applied_at)`.
- Each migration runs inside an atomic `db.transaction()`.
- Current applied version: `001_initial_schema`.

## 3. Initial Tables (Exact 5 Tables)

1. **`businesses`**
   - `id TEXT PK`, `business_name TEXT UNIQUE NOT NULL`, `business_type TEXT NOT NULL`, `gstin TEXT NULL`, `gst_enabled INTEGER NOT NULL DEFAULT 0 CHECK (gst_enabled IN (0,1))`, `address_line1`, `address_line2`, `city`, `state`, `pincode`, `phone`, `email`, `created_at`, `updated_at`
   - Seeded row: `ARVIKA Resin & Design`, `business_type = 'resin_and_design'`, `gstin = NULL`, `gst_enabled = 0`.
2. **`users`**
   - `id TEXT PK`, `business_id TEXT FK -> businesses(id)`, `username TEXT NOT NULL`, `password_hash TEXT NOT NULL`, `role CHECK ('admin','staff')`, `is_active CHECK (0,1)`, `created_at`, `updated_at`
   - Unique `(business_id, username)`, index `idx_users_business_username`.
3. **`customers`** (Phase 0 test table)
   - `id TEXT PK`, `business_id TEXT FK -> businesses(id)`, `customer_name TEXT NOT NULL`, `phone`, `email`, `address`, `created_at`, `updated_at`
   - Index `idx_customers_business_name (business_id, customer_name)`.
4. **`sessions`** (approved server-side session infrastructure)
   - `id TEXT PK`, `user_id TEXT FK -> users(id) ON DELETE CASCADE`, `business_id TEXT FK -> businesses(id)`, `token_hash TEXT UNIQUE NOT NULL` (SHA-256 of raw token), `csrf_token TEXT NOT NULL`, `created_at`, `expires_at`, `revoked_at`, `last_activity_at`
   - Index `idx_sessions_token_hash (token_hash)`.
5. **`schema_migrations`**
   - `version TEXT PK`, `applied_at TEXT NOT NULL`.

## 4. Monetary Policy (Future Phases)

All future monetary/tax values will use integer paise or explicit fixed-precision decimal math in the backend only. JavaScript floating-point arithmetic must never be authoritative for money or tax.
