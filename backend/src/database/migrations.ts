import crypto from 'node:crypto';
import type { SqliteDb } from './connection';

export const SEEDED_BUSINESS_NAME = 'ARVIKA Resin & Design';

interface Migration {
  version: string;
  description: string;
  up: (db: SqliteDb) => void;
}

const MIGRATIONS: Migration[] = [
  {
    version: '001_initial_schema',
    description: 'Create businesses, users, customers, and sessions tables; seed ARVIKA Resin & Design',
    up: (db) => {
      db.exec(`
        CREATE TABLE IF NOT EXISTS businesses (
          id TEXT PRIMARY KEY,
          business_name TEXT NOT NULL UNIQUE,
          business_type TEXT NOT NULL,
          gstin TEXT,
          gst_enabled INTEGER NOT NULL DEFAULT 0 CHECK (gst_enabled IN (0, 1)),
          address_line1 TEXT,
          address_line2 TEXT,
          city TEXT,
          state TEXT,
          pincode TEXT,
          phone TEXT,
          email TEXT,
          created_at TEXT NOT NULL,
          updated_at TEXT NOT NULL
        );

        CREATE TABLE IF NOT EXISTS users (
          id TEXT PRIMARY KEY,
          business_id TEXT NOT NULL,
          username TEXT NOT NULL,
          password_hash TEXT NOT NULL,
          role TEXT NOT NULL CHECK (role IN ('admin', 'staff')),
          is_active INTEGER NOT NULL DEFAULT 1 CHECK (is_active IN (0, 1)),
          created_at TEXT NOT NULL,
          updated_at TEXT NOT NULL,
          UNIQUE (business_id, username),
          FOREIGN KEY (business_id) REFERENCES businesses(id) ON DELETE RESTRICT
        );

        CREATE INDEX IF NOT EXISTS idx_users_business_username
          ON users (business_id, username);

        CREATE TABLE IF NOT EXISTS customers (
          id TEXT PRIMARY KEY,
          business_id TEXT NOT NULL,
          customer_name TEXT NOT NULL,
          phone TEXT,
          email TEXT,
          address TEXT,
          created_at TEXT NOT NULL,
          updated_at TEXT NOT NULL,
          FOREIGN KEY (business_id) REFERENCES businesses(id) ON DELETE RESTRICT
        );

        CREATE INDEX IF NOT EXISTS idx_customers_business_name
          ON customers (business_id, customer_name);

        CREATE TABLE IF NOT EXISTS sessions (
          id TEXT PRIMARY KEY,
          user_id TEXT NOT NULL,
          business_id TEXT NOT NULL,
          token_hash TEXT NOT NULL UNIQUE,
          csrf_token TEXT NOT NULL,
          created_at TEXT NOT NULL,
          expires_at TEXT NOT NULL,
          revoked_at TEXT,
          last_activity_at TEXT NOT NULL,
          FOREIGN KEY (user_id) REFERENCES users(id) ON DELETE CASCADE,
          FOREIGN KEY (business_id) REFERENCES businesses(id) ON DELETE RESTRICT
        );

        CREATE INDEX IF NOT EXISTS idx_sessions_token_hash
          ON sessions (token_hash);
      `);

      const existing = db
        .prepare('SELECT id FROM businesses WHERE business_name = ?')
        .get(SEEDED_BUSINESS_NAME) as { id: string } | undefined;

      if (!existing) {
        const now = new Date().toISOString();
        db.prepare(`
          INSERT INTO businesses (
            id, business_name, business_type, gstin, gst_enabled,
            created_at, updated_at
          ) VALUES (?, ?, ?, NULL, 0, ?, ?)
        `).run(crypto.randomUUID(), SEEDED_BUSINESS_NAME, 'resin_and_design', now, now);
      }
    }
  }
];

export const LATEST_MIGRATION_VERSION = MIGRATIONS[MIGRATIONS.length - 1].version;

export function runMigrations(db: SqliteDb): { applied: string[]; currentVersion: string } {
  db.exec(`
    CREATE TABLE IF NOT EXISTS schema_migrations (
      version TEXT PRIMARY KEY,
      applied_at TEXT NOT NULL
    );
  `);

  const appliedRows = db
    .prepare('SELECT version FROM schema_migrations')
    .all() as Array<{ version: string }>;
  const appliedSet = new Set(appliedRows.map((r) => r.version));
  const newlyApplied: string[] = [];

  for (const migration of MIGRATIONS) {
    if (appliedSet.has(migration.version)) {
      continue;
    }

    const applyTx = db.transaction(() => {
      migration.up(db);
      db.prepare('INSERT INTO schema_migrations (version, applied_at) VALUES (?, ?)').run(
        migration.version,
        new Date().toISOString()
      );
    });

    applyTx();
    newlyApplied.push(migration.version);
  }

  return {
    applied: newlyApplied,
    currentVersion: LATEST_MIGRATION_VERSION
  };
}
