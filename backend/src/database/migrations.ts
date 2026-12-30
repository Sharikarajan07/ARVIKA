import crypto from 'node:crypto';
import type { SqliteDb } from './connection';

export const SEEDED_BUSINESS_NAME = 'ARVIKA Resin & Design';

interface Migration {
  version: string;
  description: string;
  up: (db: SqliteDb) => void;
}

const DEFAULT_UNITS: Array<{ code: string; name: string }> = [
  { code: 'PCS', name: 'Pieces' },
  { code: 'KG', name: 'Kilograms' },
  { code: 'GM', name: 'Grams' },
  { code: 'MTR', name: 'Meters' },
  { code: 'SQFT', name: 'Square Feet' },
  { code: 'SET', name: 'Sets' },
  { code: 'HR', name: 'Hours' },
  { code: 'JOB', name: 'Job / Service' }
];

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
  },
  {
    version: '002_phase1_schema',
    description: 'Add Phase 1 tables: suppliers, categories, units, items, quotations, invoices, payments, audit_logs; extend businesses and customers',
    up: (db) => {
      // Safe column additions on existing Phase 0 tables
      const addColumnIfMissing = (table: string, col: string, ddl: string) => {
        const cols = db.prepare(`PRAGMA table_info(${table})`).all() as Array<{ name: string }>;
        if (!cols.some((c) => c.name === col)) {
          db.exec(`ALTER TABLE ${table} ADD COLUMN ${ddl}`);
        }
      };

      addColumnIfMissing('businesses', 'state_code', 'state_code TEXT');
      addColumnIfMissing('businesses', 'invoice_prefix', "invoice_prefix TEXT NOT NULL DEFAULT 'INV'");
      addColumnIfMissing('businesses', 'quotation_prefix', "quotation_prefix TEXT NOT NULL DEFAULT 'QTN'");
      addColumnIfMissing('businesses', 'next_invoice_seq', 'next_invoice_seq INTEGER NOT NULL DEFAULT 1');
      addColumnIfMissing('businesses', 'next_quotation_seq', 'next_quotation_seq INTEGER NOT NULL DEFAULT 1');
      addColumnIfMissing('businesses', 'terms_and_conditions', 'terms_and_conditions TEXT');

      addColumnIfMissing('customers', 'gstin', 'gstin TEXT');
      addColumnIfMissing('customers', 'state_code', 'state_code TEXT');

      db.exec(`
        CREATE TABLE IF NOT EXISTS suppliers (
          id TEXT PRIMARY KEY,
          business_id TEXT NOT NULL,
          supplier_name TEXT NOT NULL,
          phone TEXT,
          email TEXT,
          address TEXT,
          gstin TEXT,
          state_code TEXT,
          notes TEXT,
          created_at TEXT NOT NULL,
          updated_at TEXT NOT NULL,
          FOREIGN KEY (business_id) REFERENCES businesses(id) ON DELETE RESTRICT
        );
        CREATE INDEX IF NOT EXISTS idx_suppliers_business_name
          ON suppliers (business_id, supplier_name);

        CREATE TABLE IF NOT EXISTS categories (
          id TEXT PRIMARY KEY,
          business_id TEXT NOT NULL,
          name TEXT NOT NULL,
          description TEXT,
          created_at TEXT NOT NULL,
          updated_at TEXT NOT NULL,
          UNIQUE (business_id, name),
          FOREIGN KEY (business_id) REFERENCES businesses(id) ON DELETE RESTRICT
        );

        CREATE TABLE IF NOT EXISTS units (
          id TEXT PRIMARY KEY,
          business_id TEXT NOT NULL,
          code TEXT NOT NULL,
          name TEXT NOT NULL,
          created_at TEXT NOT NULL,
          updated_at TEXT NOT NULL,
          UNIQUE (business_id, code),
          FOREIGN KEY (business_id) REFERENCES businesses(id) ON DELETE RESTRICT
        );

        CREATE TABLE IF NOT EXISTS items (
          id TEXT PRIMARY KEY,
          business_id TEXT NOT NULL,
          item_type TEXT NOT NULL CHECK (item_type IN ('product', 'service')),
          sku TEXT,
          name TEXT NOT NULL,
          description TEXT,
          category_id TEXT,
          unit_id TEXT,
          hsn_sac TEXT,
          unit_price_paise INTEGER NOT NULL CHECK (unit_price_paise >= 0),
          gst_rate_bps INTEGER NOT NULL DEFAULT 0 CHECK (gst_rate_bps >= 0 AND gst_rate_bps <= 2800),
          is_active INTEGER NOT NULL DEFAULT 1 CHECK (is_active IN (0, 1)),
          created_at TEXT NOT NULL,
          updated_at TEXT NOT NULL,
          FOREIGN KEY (business_id) REFERENCES businesses(id) ON DELETE RESTRICT,
          FOREIGN KEY (category_id) REFERENCES categories(id) ON DELETE SET NULL,
          FOREIGN KEY (unit_id) REFERENCES units(id) ON DELETE SET NULL
        );
        CREATE INDEX IF NOT EXISTS idx_items_business_name
          ON items (business_id, name);

        CREATE TABLE IF NOT EXISTS quotations (
          id TEXT PRIMARY KEY,
          business_id TEXT NOT NULL,
          quotation_number TEXT NOT NULL,
          customer_id TEXT,
          customer_name_snapshot TEXT NOT NULL,
          customer_phone_snapshot TEXT,
          customer_email_snapshot TEXT,
          customer_address_snapshot TEXT,
          customer_gstin_snapshot TEXT,
          customer_state_code_snapshot TEXT,
          issue_date TEXT NOT NULL,
          valid_until TEXT,
          status TEXT NOT NULL DEFAULT 'draft' CHECK (status IN ('draft', 'sent', 'accepted', 'rejected', 'converted', 'cancelled')),
          gst_enabled_snapshot INTEGER NOT NULL DEFAULT 0 CHECK (gst_enabled_snapshot IN (0, 1)),
          is_interstate INTEGER NOT NULL DEFAULT 0 CHECK (is_interstate IN (0, 1)),
          subtotal_paise INTEGER NOT NULL CHECK (subtotal_paise >= 0),
          discount_paise INTEGER NOT NULL DEFAULT 0 CHECK (discount_paise >= 0),
          taxable_paise INTEGER NOT NULL CHECK (taxable_paise >= 0),
          cgst_paise INTEGER NOT NULL DEFAULT 0 CHECK (cgst_paise >= 0),
          sgst_paise INTEGER NOT NULL DEFAULT 0 CHECK (sgst_paise >= 0),
          igst_paise INTEGER NOT NULL DEFAULT 0 CHECK (igst_paise >= 0),
          total_paise INTEGER NOT NULL CHECK (total_paise >= 0),
          notes TEXT,
          terms TEXT,
          converted_invoice_id TEXT,
          created_by TEXT,
          created_at TEXT NOT NULL,
          updated_at TEXT NOT NULL,
          UNIQUE (business_id, quotation_number),
          FOREIGN KEY (business_id) REFERENCES businesses(id) ON DELETE RESTRICT,
          FOREIGN KEY (customer_id) REFERENCES customers(id) ON DELETE SET NULL,
          FOREIGN KEY (created_by) REFERENCES users(id) ON DELETE SET NULL
        );
        CREATE INDEX IF NOT EXISTS idx_quotations_business_date
          ON quotations (business_id, issue_date DESC);

        CREATE TABLE IF NOT EXISTS quotation_items (
          id TEXT PRIMARY KEY,
          quotation_id TEXT NOT NULL,
          item_id TEXT,
          item_name_snapshot TEXT NOT NULL,
          hsn_sac_snapshot TEXT,
          unit_code_snapshot TEXT,
          quantity_milli INTEGER NOT NULL CHECK (quantity_milli > 0),
          unit_price_paise INTEGER NOT NULL CHECK (unit_price_paise >= 0),
          discount_paise INTEGER NOT NULL DEFAULT 0 CHECK (discount_paise >= 0),
          gst_rate_bps INTEGER NOT NULL DEFAULT 0 CHECK (gst_rate_bps >= 0 AND gst_rate_bps <= 2800),
          taxable_paise INTEGER NOT NULL CHECK (taxable_paise >= 0),
          cgst_paise INTEGER NOT NULL DEFAULT 0 CHECK (cgst_paise >= 0),
          sgst_paise INTEGER NOT NULL DEFAULT 0 CHECK (sgst_paise >= 0),
          igst_paise INTEGER NOT NULL DEFAULT 0 CHECK (igst_paise >= 0),
          line_total_paise INTEGER NOT NULL CHECK (line_total_paise >= 0),
          FOREIGN KEY (quotation_id) REFERENCES quotations(id) ON DELETE CASCADE,
          FOREIGN KEY (item_id) REFERENCES items(id) ON DELETE SET NULL
        );

        CREATE TABLE IF NOT EXISTS invoices (
          id TEXT PRIMARY KEY,
          business_id TEXT NOT NULL,
          invoice_number TEXT NOT NULL,
          quotation_id TEXT,
          customer_id TEXT,
          business_name_snapshot TEXT NOT NULL,
          business_gstin_snapshot TEXT,
          business_address_snapshot TEXT,
          customer_name_snapshot TEXT NOT NULL,
          customer_phone_snapshot TEXT,
          customer_email_snapshot TEXT,
          customer_address_snapshot TEXT,
          customer_gstin_snapshot TEXT,
          customer_state_code_snapshot TEXT,
          invoice_date TEXT NOT NULL,
          due_date TEXT,
          status TEXT NOT NULL DEFAULT 'unpaid' CHECK (status IN ('unpaid', 'partial', 'paid', 'cancelled')),
          gst_enabled_snapshot INTEGER NOT NULL DEFAULT 0 CHECK (gst_enabled_snapshot IN (0, 1)),
          is_interstate INTEGER NOT NULL DEFAULT 0 CHECK (is_interstate IN (0, 1)),
          subtotal_paise INTEGER NOT NULL CHECK (subtotal_paise >= 0),
          discount_paise INTEGER NOT NULL DEFAULT 0 CHECK (discount_paise >= 0),
          taxable_paise INTEGER NOT NULL CHECK (taxable_paise >= 0),
          cgst_paise INTEGER NOT NULL DEFAULT 0 CHECK (cgst_paise >= 0),
          sgst_paise INTEGER NOT NULL DEFAULT 0 CHECK (sgst_paise >= 0),
          igst_paise INTEGER NOT NULL DEFAULT 0 CHECK (igst_paise >= 0),
          total_paise INTEGER NOT NULL CHECK (total_paise >= 0),
          amount_paid_paise INTEGER NOT NULL DEFAULT 0 CHECK (amount_paid_paise >= 0),
          balance_due_paise INTEGER NOT NULL CHECK (balance_due_paise >= 0),
          notes TEXT,
          terms TEXT,
          created_by TEXT,
          created_at TEXT NOT NULL,
          updated_at TEXT NOT NULL,
          UNIQUE (business_id, invoice_number),
          FOREIGN KEY (business_id) REFERENCES businesses(id) ON DELETE RESTRICT,
          FOREIGN KEY (quotation_id) REFERENCES quotations(id) ON DELETE SET NULL,
          FOREIGN KEY (customer_id) REFERENCES customers(id) ON DELETE SET NULL,
          FOREIGN KEY (created_by) REFERENCES users(id) ON DELETE SET NULL
        );
        CREATE INDEX IF NOT EXISTS idx_invoices_business_date
          ON invoices (business_id, invoice_date DESC);

        CREATE TABLE IF NOT EXISTS invoice_items (
          id TEXT PRIMARY KEY,
          invoice_id TEXT NOT NULL,
          item_id TEXT,
          item_name_snapshot TEXT NOT NULL,
          hsn_sac_snapshot TEXT,
          unit_code_snapshot TEXT,
          quantity_milli INTEGER NOT NULL CHECK (quantity_milli > 0),
          unit_price_paise INTEGER NOT NULL CHECK (unit_price_paise >= 0),
          discount_paise INTEGER NOT NULL DEFAULT 0 CHECK (discount_paise >= 0),
          gst_rate_bps INTEGER NOT NULL DEFAULT 0 CHECK (gst_rate_bps >= 0 AND gst_rate_bps <= 2800),
          taxable_paise INTEGER NOT NULL CHECK (taxable_paise >= 0),
          cgst_paise INTEGER NOT NULL DEFAULT 0 CHECK (cgst_paise >= 0),
          sgst_paise INTEGER NOT NULL DEFAULT 0 CHECK (sgst_paise >= 0),
          igst_paise INTEGER NOT NULL DEFAULT 0 CHECK (igst_paise >= 0),
          line_total_paise INTEGER NOT NULL CHECK (line_total_paise >= 0),
          FOREIGN KEY (invoice_id) REFERENCES invoices(id) ON DELETE CASCADE,
          FOREIGN KEY (item_id) REFERENCES items(id) ON DELETE SET NULL
        );

        CREATE TABLE IF NOT EXISTS payments (
          id TEXT PRIMARY KEY,
          business_id TEXT NOT NULL,
          invoice_id TEXT NOT NULL,
          payment_date TEXT NOT NULL,
          amount_paise INTEGER NOT NULL CHECK (amount_paise > 0),
          payment_mode TEXT NOT NULL CHECK (payment_mode IN ('cash', 'upi', 'bank_transfer', 'cheque', 'card', 'other')),
          reference_number TEXT,
          notes TEXT,
          created_by TEXT,
          created_at TEXT NOT NULL,
          FOREIGN KEY (business_id) REFERENCES businesses(id) ON DELETE RESTRICT,
          FOREIGN KEY (invoice_id) REFERENCES invoices(id) ON DELETE RESTRICT,
          FOREIGN KEY (created_by) REFERENCES users(id) ON DELETE SET NULL
        );
        CREATE INDEX IF NOT EXISTS idx_payments_business_date
          ON payments (business_id, payment_date DESC);

        CREATE TABLE IF NOT EXISTS audit_logs (
          id TEXT PRIMARY KEY,
          business_id TEXT NOT NULL,
          user_id TEXT,
          entity_type TEXT NOT NULL,
          entity_id TEXT NOT NULL,
          action TEXT NOT NULL,
          details_json TEXT,
          created_at TEXT NOT NULL,
          FOREIGN KEY (business_id) REFERENCES businesses(id) ON DELETE RESTRICT,
          FOREIGN KEY (user_id) REFERENCES users(id) ON DELETE SET NULL
        );
        CREATE INDEX IF NOT EXISTS idx_audit_logs_business_created
          ON audit_logs (business_id, created_at DESC);
      `);

      // Seed default units for each existing business
      const businesses = db.prepare('SELECT id FROM businesses').all() as Array<{ id: string }>;
      const now = new Date().toISOString();
      const insertUnit = db.prepare(`
        INSERT OR IGNORE INTO units (id, business_id, code, name, created_at, updated_at)
        VALUES (?, ?, ?, ?, ?, ?)
      `);
      for (const b of businesses) {
        for (const u of DEFAULT_UNITS) {
          insertUnit.run(crypto.randomUUID(), b.id, u.code, u.name, now, now);
        }
      }
    }
  },
  {
    version: '003_phase1_sqft_calculator',
    description: 'Add quotation_measurements, quotation_material_estimates, and total_area_milli_sqft on quotations',
    up: (db) => {
      const cols = db.prepare('PRAGMA table_info(quotations)').all() as Array<{ name: string }>;
      if (!cols.some((c) => c.name === 'total_area_milli_sqft')) {
        db.exec('ALTER TABLE quotations ADD COLUMN total_area_milli_sqft INTEGER NOT NULL DEFAULT 0');
      }

      db.exec(`
        CREATE TABLE IF NOT EXISTS quotation_measurements (
          id TEXT PRIMARY KEY,
          quotation_id TEXT NOT NULL,
          business_id TEXT NOT NULL,
          section_name TEXT NOT NULL,
          unit_mode TEXT NOT NULL CHECK (unit_mode IN ('decimal_ft', 'ft_in')),
          length_milli_in INTEGER NOT NULL CHECK (length_milli_in > 0),
          width_milli_in INTEGER NOT NULL CHECK (width_milli_in > 0),
          length_display TEXT NOT NULL,
          width_display TEXT NOT NULL,
          area_milli_sqft INTEGER NOT NULL CHECK (area_milli_sqft > 0),
          sort_order INTEGER NOT NULL DEFAULT 0,
          FOREIGN KEY (quotation_id) REFERENCES quotations(id) ON DELETE CASCADE,
          FOREIGN KEY (business_id) REFERENCES businesses(id) ON DELETE RESTRICT
        );
        CREATE INDEX IF NOT EXISTS idx_q_measurements_quotation
          ON quotation_measurements (quotation_id, sort_order);

        CREATE TABLE IF NOT EXISTS quotation_material_estimates (
          id TEXT PRIMARY KEY,
          quotation_id TEXT NOT NULL,
          business_id TEXT NOT NULL,
          material_name TEXT NOT NULL,
          unit_code TEXT NOT NULL,
          coverage_milli_sqft_per_unit INTEGER NOT NULL CHECK (coverage_milli_sqft_per_unit > 0),
          estimated_qty_milli INTEGER NOT NULL CHECK (estimated_qty_milli > 0),
          notes TEXT,
          FOREIGN KEY (quotation_id) REFERENCES quotations(id) ON DELETE CASCADE,
          FOREIGN KEY (business_id) REFERENCES businesses(id) ON DELETE RESTRICT
        );
        CREATE INDEX IF NOT EXISTS idx_q_materials_quotation
          ON quotation_material_estimates (quotation_id);
      `);
    }
  },
  {
    version: '004_business_branding',
    description: 'Add business_branding table for persistent logo, extracted/manual/preset theme palettes, and appearance settings',
    up: (db) => {
      db.exec(`
        CREATE TABLE IF NOT EXISTS business_branding (
          id TEXT PRIMARY KEY,
          business_id TEXT NOT NULL UNIQUE,
          logo_filename TEXT,
          logo_mime TEXT,
          logo_width INTEGER,
          logo_height INTEGER,
          logo_size_bytes INTEGER,
          logo_blob BLOB,
          theme_mode TEXT NOT NULL DEFAULT 'light' CHECK (theme_mode IN ('light', 'dark')),
          theme_source TEXT NOT NULL DEFAULT 'preset' CHECK (theme_source IN ('logo', 'preset', 'manual')),
          preset_id TEXT NOT NULL DEFAULT 'classic',
          generated_palette_json TEXT,
          manual_palette_json TEXT,
          sidebar_collapsed INTEGER NOT NULL DEFAULT 0 CHECK (sidebar_collapsed IN (0, 1)),
          updated_at TEXT NOT NULL,
          FOREIGN KEY (business_id) REFERENCES businesses(id) ON DELETE CASCADE
        );
      `);

      const businesses = db.prepare('SELECT id FROM businesses').all() as Array<{ id: string }>;
      const now = new Date().toISOString();
      const ins = db.prepare(`
        INSERT OR IGNORE INTO business_branding (id, business_id, theme_mode, theme_source, preset_id, sidebar_collapsed, updated_at)
        VALUES (?, ?, 'light', 'preset', 'classic', 0, ?)
      `);
      for (const b of businesses) {
        ins.run(crypto.randomUUID(), b.id, now);
      }
    }
  },
  {
    version: '005_measurement_quantity',
    description: 'Add quantity_milli column on quotation_measurements to support Area = Length x Width x Quantity',
    up: (db) => {
      const cols = db.prepare('PRAGMA table_info(quotation_measurements)').all() as Array<{ name: string }>;
      if (!cols.some((c) => c.name === 'quantity_milli')) {
        db.exec('ALTER TABLE quotation_measurements ADD COLUMN quantity_milli INTEGER NOT NULL DEFAULT 1000');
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
