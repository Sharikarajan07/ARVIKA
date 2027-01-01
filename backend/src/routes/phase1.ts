import http from 'node:http';
import crypto from 'node:crypto';
import type { SqliteDb } from '../database/connection';
import type { SessionInfo } from '../auth/session';
import type { AppContext } from './api';
import { HttpError, readJsonBody, sendJson } from '../middleware/security';
import { calculateDocumentTotals, type LineItemInput } from '../domain/money';
import {
  calculateMaterialEstimates,
  calculateMeasurements,
  type CalculatedMaterialEstimate,
  type CalculatedMeasurement,
  type MaterialEstimateInput,
  type MeasurementInput
} from '../domain/sqft';
import { writeAuditLog } from '../domain/audit';
import {
  getLocalDateString,
  resolveEffectiveStateCode,
  validateOptionalEmail,
  validateOptionalGstin,
  validateOptionalPhone,
  validateOptionalPincode,
  validateOptionalStateCode
} from '../domain/validation';

function optStr(val: unknown, field: string, maxLen: number): string | null {
  if (val === undefined || val === null || val === '') return null;
  if (typeof val !== 'string') throw new HttpError(400, `${field} must be a string`);
  const t = val.trim();
  if (t.length > maxLen) throw new HttpError(400, `${field} must be at most ${maxLen} characters`);
  return t.length === 0 ? null : t;
}

function reqStr(val: unknown, field: string, maxLen: number): string {
  const s = optStr(val, field, maxLen);
  if (!s) throw new HttpError(400, `${field} is required`);
  return s;
}

function reqInt(val: unknown, field: string, min: number, max: number): number {
  if (typeof val !== 'number' || !Number.isInteger(val) || val < min || val > max) {
    throw new HttpError(400, `${field} must be an integer between ${min} and ${max}`);
  }
  return val;
}

function validateGstin(gstin: string | null): string | null {
  return validateOptionalGstin(gstin);
}

function assertItemRelations(db: SqliteDb, businessId: string, categoryId: string | null, unitId: string | null): void {
  if (categoryId) {
    const cat = db.prepare('SELECT id FROM categories WHERE id = ? AND business_id = ?').get(categoryId, businessId);
    if (!cat) throw new HttpError(400, 'Selected category does not exist');
  }
  if (unitId) {
    const unit = db.prepare('SELECT id FROM units WHERE id = ? AND business_id = ?').get(unitId, businessId);
    if (!unit) throw new HttpError(400, 'Selected unit does not exist');
  }
}

function validateDate(val: unknown, field: string, fallbackToday = false): string {
  if ((val === undefined || val === null || val === '') && fallbackToday) {
    return getLocalDateString();
  }
  const s = reqStr(val, field, 10);
  if (!/^\d{4}-\d{2}-\d{2}$/.test(s)) {
    throw new HttpError(400, `${field} must be in YYYY-MM-DD format`);
  }
  return s;
}

interface ExistingCustomerSnapshotRow {
  customer_name_snapshot: string;
  customer_phone_snapshot: string | null;
  customer_email_snapshot: string | null;
  customer_address_snapshot: string | null;
  customer_gstin_snapshot: string | null;
  customer_state_code_snapshot: string | null;
}

interface ResolvedCustomerSnapshot {
  name: string;
  phone: string | null;
  email: string | null;
  address: string | null;
  gstin: string | null;
  state_code: string | null;
}

function getExplicitBodyProp(
  body: Record<string, unknown>,
  snakeKey: string,
  camelKey: string
): { provided: boolean; value: unknown } {
  if (Object.prototype.hasOwnProperty.call(body, snakeKey) && body[snakeKey] !== undefined) {
    return { provided: true, value: body[snakeKey] };
  }
  if (Object.prototype.hasOwnProperty.call(body, camelKey) && body[camelKey] !== undefined) {
    return { provided: true, value: body[camelKey] };
  }
  return { provided: false, value: undefined };
}

function resolveCustomerSnapshot(
  db: SqliteDb,
  businessId: string,
  customerId: string | null,
  body: Record<string, unknown>,
  existing?: ExistingCustomerSnapshotRow
): ResolvedCustomerSnapshot {
  if (customerId) {
    const cust = db
      .prepare('SELECT * FROM customers WHERE id = ? AND business_id = ?')
      .get(customerId, businessId) as
      | {
          customer_name: string;
          phone: string | null;
          email: string | null;
          address: string | null;
          gstin: string | null;
          state_code: string | null;
        }
      | undefined;
    if (!cust) throw new HttpError(404, 'Customer not found');
    return {
      name: cust.customer_name,
      phone: cust.phone,
      email: cust.email,
      address: cust.address,
      gstin: cust.gstin,
      state_code: cust.state_code
    };
  }

  const nameProp = getExplicitBodyProp(body, 'customer_name', 'customerName');
  const phoneProp = getExplicitBodyProp(body, 'customer_phone', 'customerPhone');
  const emailProp = getExplicitBodyProp(body, 'customer_email', 'customerEmail');
  const addressProp = getExplicitBodyProp(body, 'customer_address', 'customerAddress');
  const gstinProp = getExplicitBodyProp(body, 'customer_gstin', 'customerGstin');
  const stateProp = getExplicitBodyProp(body, 'customer_state_code', 'customerStateCode');

  const explicitName = nameProp.provided ? optStr(nameProp.value, 'customer_name', 150) : null;

  return {
    name: explicitName || (existing ? existing.customer_name_snapshot : 'Walk-in Customer'),
    phone: phoneProp.provided
      ? optStr(phoneProp.value, 'customer_phone', 30)
      : existing
        ? existing.customer_phone_snapshot
        : null,
    email: emailProp.provided
      ? optStr(emailProp.value, 'customer_email', 150)
      : existing
        ? existing.customer_email_snapshot
        : null,
    address: addressProp.provided
      ? optStr(addressProp.value, 'customer_address', 500)
      : existing
        ? existing.customer_address_snapshot
        : null,
    gstin: gstinProp.provided
      ? optStr(gstinProp.value, 'customer_gstin', 15)
      : existing
        ? existing.customer_gstin_snapshot
        : null,
    state_code: stateProp.provided
      ? optStr(stateProp.value, 'customer_state_code', 4)
      : existing
        ? existing.customer_state_code_snapshot
        : null
  };
}

function computeTotalsOr400(options: Parameters<typeof calculateDocumentTotals>[0]) {
  try {
    return calculateDocumentTotals(options);
  } catch (err) {
    throw new HttpError(400, err instanceof Error ? err.message : 'Invalid document calculation inputs');
  }
}

function formatDocNumber(prefix: string, seq: number): string {
  const year = new Date().getFullYear();
  return `${prefix}-${year}-${String(seq).padStart(4, '0')}`;
}

function parseLineItems(raw: unknown): LineItemInput[] {
  if (!Array.isArray(raw) || raw.length === 0) {
    throw new HttpError(400, 'At least one line item is required');
  }
  if (raw.length > 200) {
    throw new HttpError(400, 'Maximum 200 line items per document');
  }
  return raw.map((entry, idx) => {
    if (!entry || typeof entry !== 'object') {
      throw new HttpError(400, `Invalid line item at index ${idx}`);
    }
    const o = entry as Record<string, unknown>;
    return {
      item_id: optStr(o.item_id, 'item_id', 64),
      item_name: reqStr(o.item_name, 'item_name', 200),
      hsn_sac: optStr(o.hsn_sac, 'hsn_sac', 20),
      unit_code: optStr(o.unit_code, 'unit_code', 20),
      quantity_milli: reqInt(o.quantity_milli, 'quantity_milli', 1, 1_000_000_000),
      unit_price_paise: reqInt(o.unit_price_paise, 'unit_price_paise', 0, 100_000_000_000),
      discount_paise: o.discount_paise === undefined ? 0 : reqInt(o.discount_paise, 'discount_paise', 0, 100_000_000_000),
      gst_rate_bps: o.gst_rate_bps === undefined ? 0 : reqInt(o.gst_rate_bps, 'gst_rate_bps', 0, 2800)
    };
  });
}

function parseSqftPayload(body: Record<string, unknown>): {
  measurements: CalculatedMeasurement[];
  totalAreaMilliSqft: number;
  materialEstimates: CalculatedMaterialEstimate[];
} {
  const rawMeasurements = body.measurements;
  const rawMaterials = body.material_estimates;

  if (rawMeasurements === undefined || rawMeasurements === null) {
    return { measurements: [], totalAreaMilliSqft: 0, materialEstimates: [] };
  }
  if (!Array.isArray(rawMeasurements)) {
    throw new HttpError(400, 'measurements must be an array');
  }
  if (rawMeasurements.length === 0) {
    return { measurements: [], totalAreaMilliSqft: 0, materialEstimates: [] };
  }
  if (rawMeasurements.length > 100) {
    throw new HttpError(400, 'Maximum 100 measurement sections per quotation');
  }

  let measResult: { sections: CalculatedMeasurement[]; total_area_milli_sqft: number };
  try {
    measResult = calculateMeasurements(rawMeasurements as MeasurementInput[]);
  } catch (err) {
    throw new HttpError(400, err instanceof Error ? err.message : 'Invalid measurement data');
  }

  let materialEstimates: CalculatedMaterialEstimate[] = [];
  if (rawMaterials !== undefined && rawMaterials !== null) {
    if (!Array.isArray(rawMaterials)) {
      throw new HttpError(400, 'material_estimates must be an array');
    }
    try {
      materialEstimates = calculateMaterialEstimates(
        measResult.total_area_milli_sqft,
        rawMaterials as MaterialEstimateInput[]
      );
    } catch (err) {
      throw new HttpError(400, err instanceof Error ? err.message : 'Invalid material estimate data');
    }
  }

  return {
    measurements: measResult.sections,
    totalAreaMilliSqft: measResult.total_area_milli_sqft,
    materialEstimates
  };
}

interface BusinessRow {
  id: string;
  business_name: string;
  business_type: string;
  gstin: string | null;
  gst_enabled: number;
  address_line1: string | null;
  address_line2: string | null;
  city: string | null;
  state: string | null;
  state_code: string | null;
  pincode: string | null;
  phone: string | null;
  email: string | null;
  invoice_prefix: string;
  quotation_prefix: string;
  next_invoice_seq: number;
  next_quotation_seq: number;
  terms_and_conditions: string | null;
  created_at: string;
  updated_at: string;
}

function getBusinessRow(db: SqliteDb, businessId: string): BusinessRow {
  const row = db.prepare('SELECT * FROM businesses WHERE id = ?').get(businessId) as BusinessRow | undefined;
  if (!row) throw new HttpError(404, 'Business not found');
  return row;
}

function formatBusinessAddress(b: BusinessRow): string {
  return [b.address_line1, b.address_line2, b.city, b.state, b.pincode]
    .filter((v): v is string => Boolean(v && v.trim()))
    .join(', ');
}

function recalcInvoicePaymentStatus(db: SqliteDb, businessId: string, invoiceId: string): void {
  const inv = db
    .prepare('SELECT id, total_paise, status FROM invoices WHERE id = ? AND business_id = ?')
    .get(invoiceId, businessId) as { id: string; total_paise: number; status: string } | undefined;
  if (!inv || inv.status === 'cancelled') return;

  const sumRow = db
    .prepare('SELECT COALESCE(SUM(amount_paise), 0) AS paid FROM payments WHERE invoice_id = ? AND business_id = ?')
    .get(invoiceId, businessId) as { paid: number };

  const paid = sumRow.paid;
  const balance = Math.max(0, inv.total_paise - paid);
  const newStatus = paid <= 0 ? 'unpaid' : paid >= inv.total_paise ? 'paid' : 'partial';

  db.prepare(`
    UPDATE invoices
    SET amount_paid_paise = ?, balance_due_paise = ?, status = ?, updated_at = ?
    WHERE id = ? AND business_id = ?
  `).run(paid, balance, newStatus, new Date().toISOString(), invoiceId, businessId);
}

export async function handlePhase1Request(params: {
  ctx: AppContext;
  req: http.IncomingMessage;
  res: http.ServerResponse;
  url: URL;
  getAuthenticatedSession: (ctx: AppContext, req: http.IncomingMessage) => SessionInfo;
  assertCsrf: (req: http.IncomingMessage, session: SessionInfo) => void;
}): Promise<boolean> {
  const { ctx, req, res, url, getAuthenticatedSession, assertCsrf } = params;
  const method = (req.method || 'GET').toUpperCase();
  const pathname = url.pathname;
  const db = ctx.getDb();

  // ---------------- BUSINESS PROFILE ----------------
  if (pathname === '/api/business') {
    const session = getAuthenticatedSession(ctx, req);
    if (method === 'GET') {
      const b = getBusinessRow(db, session.businessId);
      sendJson(res, 200, {
        business: {
          ...b,
          gst_enabled: b.gst_enabled === 1
        }
      });
      return true;
    }
    if (method === 'PUT') {
      assertCsrf(req, session);
      const body = await readJsonBody(req);
      const businessName = reqStr(body.business_name, 'business_name', 150);
      const gstEnabled = Boolean(body.gst_enabled);
      const gstin = validateGstin(optStr(body.gstin, 'gstin', 15));
      if (gstEnabled && !gstin) {
        throw new HttpError(400, 'Cannot enable GST while GSTIN is blank');
      }
      const email = validateOptionalEmail(optStr(body.email, 'email', 150));
      const phone = validateOptionalPhone(optStr(body.phone, 'phone', 30));
      const pincode = validateOptionalPincode(optStr(body.pincode, 'pincode', 12));
      const invoicePrefix = reqStr(body.invoice_prefix ?? 'INV', 'invoice_prefix', 12).toUpperCase();
      const quotationPrefix = reqStr(body.quotation_prefix ?? 'QTN', 'quotation_prefix', 12).toUpperCase();
      const stateCode = validateOptionalStateCode(optStr(body.state_code, 'state_code', 4));
      const now = new Date().toISOString();

      db.prepare(`
        UPDATE businesses SET
          business_name = ?, gstin = ?, gst_enabled = ?,
          address_line1 = ?, address_line2 = ?, city = ?, state = ?, state_code = ?,
          pincode = ?, phone = ?, email = ?,
          invoice_prefix = ?, quotation_prefix = ?, terms_and_conditions = ?,
          updated_at = ?
        WHERE id = ?
      `).run(
        businessName,
        gstin,
        gstEnabled ? 1 : 0,
        optStr(body.address_line1, 'address_line1', 200),
        optStr(body.address_line2, 'address_line2', 200),
        optStr(body.city, 'city', 100),
        optStr(body.state, 'state', 100),
        stateCode,
        pincode,
        phone,
        email,
        invoicePrefix,
        quotationPrefix,
        optStr(body.terms_and_conditions, 'terms_and_conditions', 1000),
        now,
        session.businessId
      );
      writeAuditLog(db, {
        businessId: session.businessId,
        userId: session.userId,
        entityType: 'business',
        entityId: session.businessId,
        action: 'updated',
        details: { gstEnabled, hasGstin: Boolean(gstin) }
      });
      const updated = getBusinessRow(db, session.businessId);
      sendJson(res, 200, { business: { ...updated, gst_enabled: updated.gst_enabled === 1 } });
      return true;
    }
  }

  // ---------------- SUPPLIERS ----------------
  if (pathname === '/api/suppliers') {
    const session = getAuthenticatedSession(ctx, req);
    if (method === 'GET') {
      const q = (url.searchParams.get('q') || '').trim();
      const rows = q
        ? db
            .prepare(`
              SELECT * FROM suppliers
              WHERE business_id = ? AND (supplier_name LIKE ? OR COALESCE(phone,'') LIKE ? OR COALESCE(email,'') LIKE ?)
              ORDER BY supplier_name ASC
            `)
            .all(session.businessId, `%${q}%`, `%${q}%`, `%${q}%`)
        : db.prepare('SELECT * FROM suppliers WHERE business_id = ? ORDER BY supplier_name ASC').all(session.businessId);
      sendJson(res, 200, { suppliers: rows });
      return true;
    }
    if (method === 'POST') {
      assertCsrf(req, session);
      const body = await readJsonBody(req);
      const id = crypto.randomUUID();
      const now = new Date().toISOString();
      const gstin = validateGstin(optStr(body.gstin, 'gstin', 15));
      const phone = validateOptionalPhone(optStr(body.phone, 'phone', 30));
      const email = validateOptionalEmail(optStr(body.email, 'email', 150));
      const stateCode = validateOptionalStateCode(optStr(body.state_code, 'state_code', 4));
      db.prepare(`
        INSERT INTO suppliers (id, business_id, supplier_name, phone, email, address, gstin, state_code, notes, created_at, updated_at)
        VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
      `).run(
        id,
        session.businessId,
        reqStr(body.supplier_name, 'supplier_name', 150),
        phone,
        email,
        optStr(body.address, 'address', 500),
        gstin,
        stateCode,
        optStr(body.notes, 'notes', 500),
        now,
        now
      );
      sendJson(res, 201, { supplier: db.prepare('SELECT * FROM suppliers WHERE id = ?').get(id) });
      return true;
    }
  }
  const supMatch = /^\/api\/suppliers\/([a-zA-Z0-9-]+)$/.exec(pathname);
  if (supMatch) {
    const id = supMatch[1];
    const session = getAuthenticatedSession(ctx, req);
    assertCsrf(req, session);
    if (method === 'PUT') {
      const body = await readJsonBody(req);
      const phone = validateOptionalPhone(optStr(body.phone, 'phone', 30));
      const email = validateOptionalEmail(optStr(body.email, 'email', 150));
      const gstin = validateGstin(optStr(body.gstin, 'gstin', 15));
      const stateCode = validateOptionalStateCode(optStr(body.state_code, 'state_code', 4));
      const info = db
        .prepare(`
          UPDATE suppliers SET supplier_name = ?, phone = ?, email = ?, address = ?, gstin = ?, state_code = ?, notes = ?, updated_at = ?
          WHERE id = ? AND business_id = ?
        `)
        .run(
          reqStr(body.supplier_name, 'supplier_name', 150),
          phone,
          email,
          optStr(body.address, 'address', 500),
          gstin,
          stateCode,
          optStr(body.notes, 'notes', 500),
          new Date().toISOString(),
          id,
          session.businessId
        );
      if (info.changes === 0) throw new HttpError(404, 'Supplier not found');
      sendJson(res, 200, { supplier: db.prepare('SELECT * FROM suppliers WHERE id = ?').get(id) });
      return true;
    }
    if (method === 'DELETE') {
      const info = db.prepare('DELETE FROM suppliers WHERE id = ? AND business_id = ?').run(id, session.businessId);
      if (info.changes === 0) throw new HttpError(404, 'Supplier not found');
      sendJson(res, 200, { ok: true });
      return true;
    }
  }

  // ---------------- CATEGORIES ----------------
  if (pathname === '/api/categories') {
    const session = getAuthenticatedSession(ctx, req);
    if (method === 'GET') {
      const rows = db.prepare('SELECT * FROM categories WHERE business_id = ? ORDER BY name ASC').all(session.businessId);
      sendJson(res, 200, { categories: rows });
      return true;
    }
    if (method === 'POST') {
      assertCsrf(req, session);
      const body = await readJsonBody(req);
      const name = reqStr(body.name, 'name', 100);
      const description = optStr(body.description, 'description', 300);
      const dup = db
        .prepare('SELECT id FROM categories WHERE business_id = ? AND lower(name) = lower(?)')
        .get(session.businessId, name);
      if (dup) {
        throw new HttpError(409, 'Category with this name already exists');
      }
      const id = crypto.randomUUID();
      const now = new Date().toISOString();
      try {
        db.prepare(`
          INSERT INTO categories (id, business_id, name, description, created_at, updated_at)
          VALUES (?, ?, ?, ?, ?, ?)
        `).run(id, session.businessId, name, description, now, now);
      } catch {
        throw new HttpError(409, 'Category with this name already exists');
      }
      writeAuditLog(db, {
        businessId: session.businessId,
        userId: session.userId,
        entityType: 'category',
        entityId: id,
        action: 'created',
        details: { name }
      });
      sendJson(res, 201, { category: db.prepare('SELECT * FROM categories WHERE id = ?').get(id) });
      return true;
    }
  }
  const catMatch = /^\/api\/categories\/([a-zA-Z0-9-]+)$/.exec(pathname);
  if (catMatch) {
    const id = catMatch[1];
    const session = getAuthenticatedSession(ctx, req);
    assertCsrf(req, session);
    if (method === 'PUT') {
      const existing = db
        .prepare('SELECT id FROM categories WHERE id = ? AND business_id = ?')
        .get(id, session.businessId);
      if (!existing) throw new HttpError(404, 'Category not found');

      const body = await readJsonBody(req);
      const name = reqStr(body.name, 'name', 100);
      const description = optStr(body.description, 'description', 300);
      const dup = db
        .prepare('SELECT id FROM categories WHERE business_id = ? AND lower(name) = lower(?) AND id != ?')
        .get(session.businessId, name, id);
      if (dup) {
        throw new HttpError(409, 'Category with this name already exists');
      }
      try {
        db.prepare('UPDATE categories SET name = ?, description = ?, updated_at = ? WHERE id = ? AND business_id = ?').run(
          name,
          description,
          new Date().toISOString(),
          id,
          session.businessId
        );
      } catch {
        throw new HttpError(409, 'Category with this name already exists');
      }
      writeAuditLog(db, {
        businessId: session.businessId,
        userId: session.userId,
        entityType: 'category',
        entityId: id,
        action: 'updated',
        details: { name }
      });
      sendJson(res, 200, { category: db.prepare('SELECT * FROM categories WHERE id = ?').get(id) });
      return true;
    }
    if (method === 'DELETE') {
      const existing = db
        .prepare('SELECT id, name FROM categories WHERE id = ? AND business_id = ?')
        .get(id, session.businessId) as { id: string; name: string } | undefined;
      if (!existing) throw new HttpError(404, 'Category not found');

      const ref = db
        .prepare('SELECT COUNT(*) AS cnt FROM items WHERE business_id = ? AND category_id = ?')
        .get(session.businessId, id) as { cnt: number };
      if (ref.cnt > 0) {
        throw new HttpError(409, 'Cannot delete category because one or more products/services reference it.');
      }

      db.prepare('DELETE FROM categories WHERE id = ? AND business_id = ?').run(id, session.businessId);
      writeAuditLog(db, {
        businessId: session.businessId,
        userId: session.userId,
        entityType: 'category',
        entityId: id,
        action: 'deleted',
        details: { name: existing.name }
      });
      sendJson(res, 200, { ok: true });
      return true;
    }
  }

  // ---------------- UNITS ----------------
  if (pathname === '/api/units') {
    const session = getAuthenticatedSession(ctx, req);
    if (method === 'GET') {
      const rows = db.prepare('SELECT * FROM units WHERE business_id = ? ORDER BY code ASC').all(session.businessId);
      sendJson(res, 200, { units: rows });
      return true;
    }
    if (method === 'POST') {
      assertCsrf(req, session);
      const body = await readJsonBody(req);
      const code = reqStr(body.code, 'code', 16).toUpperCase();
      const name = reqStr(body.name, 'name', 60);
      const dup = db
        .prepare('SELECT id FROM units WHERE business_id = ? AND lower(code) = lower(?)')
        .get(session.businessId, code);
      if (dup) {
        throw new HttpError(409, 'Unit with this code already exists');
      }
      const id = crypto.randomUUID();
      const now = new Date().toISOString();
      try {
        db.prepare(`
          INSERT INTO units (id, business_id, code, name, created_at, updated_at)
          VALUES (?, ?, ?, ?, ?, ?)
        `).run(id, session.businessId, code, name, now, now);
      } catch {
        throw new HttpError(409, 'Unit with this code already exists');
      }
      writeAuditLog(db, {
        businessId: session.businessId,
        userId: session.userId,
        entityType: 'unit',
        entityId: id,
        action: 'created',
        details: { code, name }
      });
      sendJson(res, 201, { unit: db.prepare('SELECT * FROM units WHERE id = ?').get(id) });
      return true;
    }
  }
  const unitMatch = /^\/api\/units\/([a-zA-Z0-9-]+)$/.exec(pathname);
  if (unitMatch) {
    const id = unitMatch[1];
    const session = getAuthenticatedSession(ctx, req);
    assertCsrf(req, session);
    if (method === 'PUT') {
      const existing = db
        .prepare('SELECT id FROM units WHERE id = ? AND business_id = ?')
        .get(id, session.businessId);
      if (!existing) throw new HttpError(404, 'Unit not found');

      const body = await readJsonBody(req);
      const code = reqStr(body.code, 'code', 16).toUpperCase();
      const name = reqStr(body.name, 'name', 60);
      const dup = db
        .prepare('SELECT id FROM units WHERE business_id = ? AND lower(code) = lower(?) AND id != ?')
        .get(session.businessId, code, id);
      if (dup) {
        throw new HttpError(409, 'Unit with this code already exists');
      }
      try {
        db.prepare('UPDATE units SET code = ?, name = ?, updated_at = ? WHERE id = ? AND business_id = ?').run(
          code,
          name,
          new Date().toISOString(),
          id,
          session.businessId
        );
      } catch {
        throw new HttpError(409, 'Unit with this code already exists');
      }
      writeAuditLog(db, {
        businessId: session.businessId,
        userId: session.userId,
        entityType: 'unit',
        entityId: id,
        action: 'updated',
        details: { code, name }
      });
      sendJson(res, 200, { unit: db.prepare('SELECT * FROM units WHERE id = ?').get(id) });
      return true;
    }
    if (method === 'DELETE') {
      const existing = db
        .prepare('SELECT id, code FROM units WHERE id = ? AND business_id = ?')
        .get(id, session.businessId) as { id: string; code: string } | undefined;
      if (!existing) throw new HttpError(404, 'Unit not found');

      const ref = db
        .prepare('SELECT COUNT(*) AS cnt FROM items WHERE business_id = ? AND unit_id = ?')
        .get(session.businessId, id) as { cnt: number };
      if (ref.cnt > 0) {
        throw new HttpError(409, 'Cannot delete unit because one or more products/services reference it.');
      }

      db.prepare('DELETE FROM units WHERE id = ? AND business_id = ?').run(id, session.businessId);
      writeAuditLog(db, {
        businessId: session.businessId,
        userId: session.userId,
        entityType: 'unit',
        entityId: id,
        action: 'deleted',
        details: { code: existing.code }
      });
      sendJson(res, 200, { ok: true });
      return true;
    }
  }

  // ---------------- ITEMS (PRODUCTS & SERVICES) ----------------
  if (pathname === '/api/items') {
    const session = getAuthenticatedSession(ctx, req);
    if (method === 'GET') {
      const q = (url.searchParams.get('q') || '').trim();
      const sql = q
        ? `SELECT i.*, c.name AS category_name, u.code AS unit_code
           FROM items i
           LEFT JOIN categories c ON c.id = i.category_id
           LEFT JOIN units u ON u.id = i.unit_id
           WHERE i.business_id = ? AND (i.name LIKE ? OR COALESCE(i.sku,'') LIKE ? OR COALESCE(i.hsn_sac,'') LIKE ?)
           ORDER BY i.name ASC`
        : `SELECT i.*, c.name AS category_name, u.code AS unit_code
           FROM items i
           LEFT JOIN categories c ON c.id = i.category_id
           LEFT JOIN units u ON u.id = i.unit_id
           WHERE i.business_id = ?
           ORDER BY i.name ASC`;
      const rows = q ? db.prepare(sql).all(session.businessId, `%${q}%`, `%${q}%`, `%${q}%`) : db.prepare(sql).all(session.businessId);
      sendJson(res, 200, { items: rows });
      return true;
    }
    if (method === 'POST') {
      assertCsrf(req, session);
      const body = await readJsonBody(req);
      const itemType = reqStr(body.item_type ?? 'product', 'item_type', 20);
      if (itemType !== 'product' && itemType !== 'service') {
        throw new HttpError(400, 'item_type must be product or service');
      }
      const categoryId = optStr(body.category_id, 'category_id', 64);
      const unitId = optStr(body.unit_id, 'unit_id', 64);
      assertItemRelations(db, session.businessId, categoryId, unitId);
      const id = crypto.randomUUID();
      const now = new Date().toISOString();
      db.prepare(`
        INSERT INTO items (
          id, business_id, item_type, sku, name, description,
          category_id, unit_id, hsn_sac, unit_price_paise, gst_rate_bps,
          is_active, created_at, updated_at
        ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, 1, ?, ?)
      `).run(
        id,
        session.businessId,
        itemType,
        optStr(body.sku, 'sku', 50),
        reqStr(body.name, 'name', 200),
        optStr(body.description, 'description', 500),
        categoryId,
        unitId,
        optStr(body.hsn_sac, 'hsn_sac', 20),
        reqInt(body.unit_price_paise, 'unit_price_paise', 0, 100_000_000_000),
        body.gst_rate_bps === undefined ? 0 : reqInt(body.gst_rate_bps, 'gst_rate_bps', 0, 2800),
        now,
        now
      );
      const created = db
        .prepare(`SELECT i.*, c.name AS category_name, u.code AS unit_code FROM items i LEFT JOIN categories c ON c.id = i.category_id LEFT JOIN units u ON u.id = i.unit_id WHERE i.id = ?`)
        .get(id);
      sendJson(res, 201, { item: created });
      return true;
    }
  }
  const itemMatch = /^\/api\/items\/([a-zA-Z0-9-]+)$/.exec(pathname);
  if (itemMatch) {
    const id = itemMatch[1];
    const session = getAuthenticatedSession(ctx, req);
    assertCsrf(req, session);
    if (method === 'PUT') {
      const body = await readJsonBody(req);
      const itemType = reqStr(body.item_type ?? 'product', 'item_type', 20);
      if (itemType !== 'product' && itemType !== 'service') {
        throw new HttpError(400, 'item_type must be product or service');
      }
      const categoryId = optStr(body.category_id, 'category_id', 64);
      const unitId = optStr(body.unit_id, 'unit_id', 64);
      assertItemRelations(db, session.businessId, categoryId, unitId);
      const info = db
        .prepare(`
          UPDATE items SET
            item_type = ?, sku = ?, name = ?, description = ?,
            category_id = ?, unit_id = ?, hsn_sac = ?,
            unit_price_paise = ?, gst_rate_bps = ?, is_active = ?, updated_at = ?
          WHERE id = ? AND business_id = ?
        `)
        .run(
          itemType,
          optStr(body.sku, 'sku', 50),
          reqStr(body.name, 'name', 200),
          optStr(body.description, 'description', 500),
          categoryId,
          unitId,
          optStr(body.hsn_sac, 'hsn_sac', 20),
          reqInt(body.unit_price_paise, 'unit_price_paise', 0, 100_000_000_000),
          body.gst_rate_bps === undefined ? 0 : reqInt(body.gst_rate_bps, 'gst_rate_bps', 0, 2800),
          body.is_active === false ? 0 : 1,
          new Date().toISOString(),
          id,
          session.businessId
        );
      if (info.changes === 0) throw new HttpError(404, 'Item not found');
      const updated = db
        .prepare(`SELECT i.*, c.name AS category_name, u.code AS unit_code FROM items i LEFT JOIN categories c ON c.id = i.category_id LEFT JOIN units u ON u.id = i.unit_id WHERE i.id = ?`)
        .get(id);
      sendJson(res, 200, { item: updated });
      return true;
    }
    if (method === 'DELETE') {
      const info = db.prepare('DELETE FROM items WHERE id = ? AND business_id = ?').run(id, session.businessId);
      if (info.changes === 0) throw new HttpError(404, 'Item not found');
      sendJson(res, 200, { ok: true });
      return true;
    }
  }

  // ---------------- QUOTATIONS ----------------
  if (pathname === '/api/quotations/calculate-sqft' && method === 'POST') {
    const session = getAuthenticatedSession(ctx, req);
    assertCsrf(req, session);
    const body = await readJsonBody(req);
    const sqft = parseSqftPayload(body);

    let pricing: Record<string, unknown> | null = null;
    if (body.pricing !== undefined && body.pricing !== null) {
      if (typeof body.pricing !== 'object' || Array.isArray(body.pricing)) {
        throw new HttpError(400, 'pricing must be an object');
      }
      const p = body.pricing as Record<string, unknown>;
      const ratePaise = p.rate_per_sqft_paise === undefined ? 0 : reqInt(p.rate_per_sqft_paise, 'rate_per_sqft_paise', 0, 100_000_000_000);
      const discountPaise = p.discount_paise === undefined ? 0 : reqInt(p.discount_paise, 'discount_paise', 0, 100_000_000_000);
      const applyGst = Boolean(p.apply_gst);
      const gstRateBps = p.gst_rate_bps === undefined ? 0 : reqInt(p.gst_rate_bps, 'gst_rate_bps', 0, 2800);
      const isInterstate = Boolean(p.is_interstate);

      if (sqft.totalAreaMilliSqft > 0) {
        try {
          const calc = calculateDocumentTotals({
            items: [
              {
                item_name: 'Measured Area Estimate',
                unit_code: 'SQFT',
                quantity_milli: sqft.totalAreaMilliSqft,
                unit_price_paise: ratePaise,
                discount_paise: discountPaise,
                gst_rate_bps: applyGst ? gstRateBps : 0
              }
            ],
            gstEnabled: applyGst,
            businessGstin: applyGst ? '29STANDALONE1Z5' : null,
            businessStateCode: '29',
            customerStateCode: isInterstate ? '33' : '29'
          });
          pricing = {
            subtotal_paise: calc.subtotal_paise,
            discount_paise: calc.discount_paise,
            taxable_paise: calc.taxable_paise,
            cgst_paise: calc.cgst_paise,
            sgst_paise: calc.sgst_paise,
            igst_paise: calc.igst_paise,
            total_paise: calc.total_paise,
            gst_applied: calc.gst_applied,
            is_interstate: calc.is_interstate
          };
        } catch (err) {
          throw new HttpError(400, err instanceof Error ? err.message : 'Invalid pricing values');
        }
      }
    }

    sendJson(res, 200, {
      measurements: sqft.measurements,
      total_area_milli_sqft: sqft.totalAreaMilliSqft,
      material_estimates: sqft.materialEstimates,
      pricing
    });
    return true;
  }

  if (pathname === '/api/quotations') {
    const session = getAuthenticatedSession(ctx, req);
    if (method === 'GET') {
      const rows = db
        .prepare('SELECT * FROM quotations WHERE business_id = ? ORDER BY created_at DESC')
        .all(session.businessId);
      sendJson(res, 200, { quotations: rows });
      return true;
    }
    if (method === 'POST') {
      assertCsrf(req, session);
      const body = await readJsonBody(req);
      const customerId = optStr(body.customer_id, 'customer_id', 64);
      const lineItems = parseLineItems(body.items);
      const sqft = parseSqftPayload(body);
      const business = getBusinessRow(db, session.businessId);

      const custSnap = resolveCustomerSnapshot(db, session.businessId, customerId, body);

      const totals = computeTotalsOr400({
        items: lineItems,
        gstEnabled: business.gst_enabled === 1,
        businessGstin: business.gstin,
        businessStateCode: resolveEffectiveStateCode(business.state_code, business.gstin),
        customerStateCode: resolveEffectiveStateCode(custSnap.state_code, custSnap.gstin),
        documentDiscountPaise: body.discount_paise === undefined ? 0 : reqInt(body.discount_paise, 'discount_paise', 0, 100_000_000_000)
      });

      const qId = crypto.randomUUID();
      const issueDate = validateDate(body.issue_date, 'issue_date', true);
      const validUntil = body.valid_until ? validateDate(body.valid_until, 'valid_until') : null;
      const now = new Date().toISOString();

      const tx = db.transaction(() => {
        const seqRow = db
          .prepare('SELECT quotation_prefix, next_quotation_seq FROM businesses WHERE id = ?')
          .get(session.businessId) as { quotation_prefix: string; next_quotation_seq: number };
        const qNumber = formatDocNumber(seqRow.quotation_prefix, seqRow.next_quotation_seq);
        db.prepare('UPDATE businesses SET next_quotation_seq = next_quotation_seq + 1 WHERE id = ?').run(session.businessId);

        db.prepare(`
          INSERT INTO quotations (
            id, business_id, quotation_number, customer_id,
            customer_name_snapshot, customer_phone_snapshot, customer_email_snapshot,
            customer_address_snapshot, customer_gstin_snapshot, customer_state_code_snapshot,
            issue_date, valid_until, status, gst_enabled_snapshot, is_interstate,
            subtotal_paise, discount_paise, taxable_paise,
            cgst_paise, sgst_paise, igst_paise, total_paise,
            total_area_milli_sqft, notes, terms, created_by, created_at, updated_at
          ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, 'draft', ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
        `).run(
          qId, session.businessId, qNumber, customerId,
          custSnap.name, custSnap.phone, custSnap.email,
          custSnap.address, custSnap.gstin, custSnap.state_code,
          issueDate, validUntil, totals.gst_applied ? 1 : 0, totals.is_interstate ? 1 : 0,
          totals.subtotal_paise, totals.discount_paise, totals.taxable_paise,
          totals.cgst_paise, totals.sgst_paise, totals.igst_paise, totals.total_paise,
          sqft.totalAreaMilliSqft,
          optStr(body.notes, 'notes', 1000),
          optStr(body.terms, 'terms', 1000) ?? business.terms_and_conditions,
          session.userId, now, now
        );

        const insLine = db.prepare(`
          INSERT INTO quotation_items (
            id, quotation_id, item_id, item_name_snapshot, hsn_sac_snapshot, unit_code_snapshot,
            quantity_milli, unit_price_paise, discount_paise, gst_rate_bps,
            taxable_paise, cgst_paise, sgst_paise, igst_paise, line_total_paise
          ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
        `);
        for (const l of totals.lines) {
          insLine.run(
            crypto.randomUUID(), qId, l.item_id, l.item_name_snapshot, l.hsn_sac_snapshot, l.unit_code_snapshot,
            l.quantity_milli, l.unit_price_paise, l.discount_paise, l.gst_rate_bps,
            l.taxable_paise, l.cgst_paise, l.sgst_paise, l.igst_paise, l.line_total_paise
          );
        }

        const insMeas = db.prepare(`
          INSERT INTO quotation_measurements (
            id, quotation_id, business_id, section_name, unit_mode,
            length_milli_in, width_milli_in, length_display, width_display,
            quantity_milli, area_milli_sqft, sort_order
          ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
        `);
        for (const m of sqft.measurements) {
          insMeas.run(
            crypto.randomUUID(), qId, session.businessId, m.section_name, m.unit_mode,
            m.length_milli_in, m.width_milli_in, m.length_display, m.width_display,
            m.quantity_milli, m.area_milli_sqft, m.sort_order
          );
        }

        const insMat = db.prepare(`
          INSERT INTO quotation_material_estimates (
            id, quotation_id, business_id, material_name, unit_code,
            coverage_milli_sqft_per_unit, estimated_qty_milli, notes
          ) VALUES (?, ?, ?, ?, ?, ?, ?, ?)
        `);
        for (const mat of sqft.materialEstimates) {
          insMat.run(
            crypto.randomUUID(), qId, session.businessId, mat.material_name, mat.unit_code,
            mat.coverage_milli_sqft_per_unit, mat.estimated_qty_milli, mat.notes
          );
        }

        writeAuditLog(db, {
          businessId: session.businessId,
          userId: session.userId,
          entityType: 'quotation',
          entityId: qId,
          action: 'created',
          details: {
            quotation_number: qNumber,
            total_paise: totals.total_paise,
            total_area_milli_sqft: sqft.totalAreaMilliSqft
          }
        });
      });
      tx();

      const quotation = db.prepare('SELECT * FROM quotations WHERE id = ?').get(qId);
      const items = db.prepare('SELECT * FROM quotation_items WHERE quotation_id = ?').all(qId);
      const measurements = db
        .prepare('SELECT * FROM quotation_measurements WHERE quotation_id = ? ORDER BY sort_order ASC')
        .all(qId);
      const material_estimates = db
        .prepare('SELECT * FROM quotation_material_estimates WHERE quotation_id = ?')
        .all(qId);
      sendJson(res, 201, { quotation, items, measurements, material_estimates });
      return true;
    }
  }

  const qDetailMatch = /^\/api\/quotations\/([a-zA-Z0-9-]+)$/.exec(pathname);
  if (qDetailMatch) {
    const id = qDetailMatch[1];
    const session = getAuthenticatedSession(ctx, req);
    if (method === 'GET') {
      const quotation = db.prepare('SELECT * FROM quotations WHERE id = ? AND business_id = ?').get(id, session.businessId);
      if (!quotation) throw new HttpError(404, 'Quotation not found');
      const items = db.prepare('SELECT * FROM quotation_items WHERE quotation_id = ?').all(id);
      const measurements = db
        .prepare('SELECT * FROM quotation_measurements WHERE quotation_id = ? AND business_id = ? ORDER BY sort_order ASC')
        .all(id, session.businessId);
      const material_estimates = db
        .prepare('SELECT * FROM quotation_material_estimates WHERE quotation_id = ? AND business_id = ?')
        .all(id, session.businessId);
      sendJson(res, 200, { quotation, items, measurements, material_estimates });
      return true;
    }
    if (method === 'PUT') {
      assertCsrf(req, session);
      const existingQ = db
        .prepare(`
          SELECT status,
                 customer_name_snapshot, customer_phone_snapshot, customer_email_snapshot,
                 customer_address_snapshot, customer_gstin_snapshot, customer_state_code_snapshot
          FROM quotations
          WHERE id = ? AND business_id = ?
        `)
        .get(id, session.businessId) as (ExistingCustomerSnapshotRow & { status: string }) | undefined;
      if (!existingQ) throw new HttpError(404, 'Quotation not found');
      if (existingQ.status === 'converted' || existingQ.status === 'cancelled' || existingQ.status === 'rejected') {
        throw new HttpError(409, 'Converted, rejected, or cancelled quotations cannot be edited');
      }

      const body = await readJsonBody(req);
      const customerId = optStr(body.customer_id, 'customer_id', 64);
      const lineItems = parseLineItems(body.items);
      const sqft = parseSqftPayload(body);
      const business = getBusinessRow(db, session.businessId);

      const custSnap = resolveCustomerSnapshot(db, session.businessId, customerId, body, existingQ);

      const totals = computeTotalsOr400({
        items: lineItems,
        gstEnabled: business.gst_enabled === 1,
        businessGstin: business.gstin,
        businessStateCode: resolveEffectiveStateCode(business.state_code, business.gstin),
        customerStateCode: resolveEffectiveStateCode(custSnap.state_code, custSnap.gstin),
        documentDiscountPaise: body.discount_paise === undefined ? 0 : reqInt(body.discount_paise, 'discount_paise', 0, 100_000_000_000)
      });

      const issueDate = validateDate(body.issue_date, 'issue_date', true);
      const validUntil = body.valid_until ? validateDate(body.valid_until, 'valid_until') : null;
      const now = new Date().toISOString();

      const tx = db.transaction(() => {
        db.prepare(`
          UPDATE quotations SET
            customer_id = ?, customer_name_snapshot = ?, customer_phone_snapshot = ?,
            customer_email_snapshot = ?, customer_address_snapshot = ?,
            customer_gstin_snapshot = ?, customer_state_code_snapshot = ?,
            issue_date = ?, valid_until = ?, gst_enabled_snapshot = ?, is_interstate = ?,
            subtotal_paise = ?, discount_paise = ?, taxable_paise = ?,
            cgst_paise = ?, sgst_paise = ?, igst_paise = ?, total_paise = ?,
            total_area_milli_sqft = ?, notes = ?, terms = ?, updated_at = ?
          WHERE id = ? AND business_id = ?
        `).run(
          customerId, custSnap.name, custSnap.phone, custSnap.email, custSnap.address,
          custSnap.gstin, custSnap.state_code, issueDate, validUntil,
          totals.gst_applied ? 1 : 0, totals.is_interstate ? 1 : 0,
          totals.subtotal_paise, totals.discount_paise, totals.taxable_paise,
          totals.cgst_paise, totals.sgst_paise, totals.igst_paise, totals.total_paise,
          sqft.totalAreaMilliSqft,
          optStr(body.notes, 'notes', 1000),
          optStr(body.terms, 'terms', 1000) ?? business.terms_and_conditions,
          now, id, session.businessId
        );

        db.prepare('DELETE FROM quotation_items WHERE quotation_id = ?').run(id);
        db.prepare('DELETE FROM quotation_measurements WHERE quotation_id = ?').run(id);
        db.prepare('DELETE FROM quotation_material_estimates WHERE quotation_id = ?').run(id);

        const insLine = db.prepare(`
          INSERT INTO quotation_items (
            id, quotation_id, item_id, item_name_snapshot, hsn_sac_snapshot, unit_code_snapshot,
            quantity_milli, unit_price_paise, discount_paise, gst_rate_bps,
            taxable_paise, cgst_paise, sgst_paise, igst_paise, line_total_paise
          ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
        `);
        for (const l of totals.lines) {
          insLine.run(
            crypto.randomUUID(), id, l.item_id, l.item_name_snapshot, l.hsn_sac_snapshot, l.unit_code_snapshot,
            l.quantity_milli, l.unit_price_paise, l.discount_paise, l.gst_rate_bps,
            l.taxable_paise, l.cgst_paise, l.sgst_paise, l.igst_paise, l.line_total_paise
          );
        }

        const insMeas = db.prepare(`
          INSERT INTO quotation_measurements (
            id, quotation_id, business_id, section_name, unit_mode,
            length_milli_in, width_milli_in, length_display, width_display,
            quantity_milli, area_milli_sqft, sort_order
          ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
        `);
        for (const m of sqft.measurements) {
          insMeas.run(
            crypto.randomUUID(), id, session.businessId, m.section_name, m.unit_mode,
            m.length_milli_in, m.width_milli_in, m.length_display, m.width_display,
            m.quantity_milli, m.area_milli_sqft, m.sort_order
          );
        }

        const insMat = db.prepare(`
          INSERT INTO quotation_material_estimates (
            id, quotation_id, business_id, material_name, unit_code,
            coverage_milli_sqft_per_unit, estimated_qty_milli, notes
          ) VALUES (?, ?, ?, ?, ?, ?, ?, ?)
        `);
        for (const mat of sqft.materialEstimates) {
          insMat.run(
            crypto.randomUUID(), id, session.businessId, mat.material_name, mat.unit_code,
            mat.coverage_milli_sqft_per_unit, mat.estimated_qty_milli, mat.notes
          );
        }

        writeAuditLog(db, {
          businessId: session.businessId,
          userId: session.userId,
          entityType: 'quotation',
          entityId: id,
          action: 'updated',
          details: { total_paise: totals.total_paise, total_area_milli_sqft: sqft.totalAreaMilliSqft }
        });
      });
      tx();

      const quotation = db.prepare('SELECT * FROM quotations WHERE id = ?').get(id);
      const items = db.prepare('SELECT * FROM quotation_items WHERE quotation_id = ?').all(id);
      const measurements = db
        .prepare('SELECT * FROM quotation_measurements WHERE quotation_id = ? ORDER BY sort_order ASC')
        .all(id);
      const material_estimates = db
        .prepare('SELECT * FROM quotation_material_estimates WHERE quotation_id = ?')
        .all(id);
      sendJson(res, 200, { quotation, items, measurements, material_estimates });
      return true;
    }
    if (method === 'DELETE') {
      assertCsrf(req, session);
      const q = db.prepare('SELECT status, quotation_number FROM quotations WHERE id = ? AND business_id = ?').get(id, session.businessId) as
        | { status: string; quotation_number: string }
        | undefined;
      if (!q) throw new HttpError(404, 'Quotation not found');
      if (q.status === 'converted') throw new HttpError(409, 'Converted quotations cannot be deleted');
      db.transaction(() => {
        db.prepare('DELETE FROM quotations WHERE id = ? AND business_id = ?').run(id, session.businessId);
        writeAuditLog(db, {
          businessId: session.businessId,
          userId: session.userId,
          entityType: 'quotation',
          entityId: id,
          action: 'deleted',
          details: { quotation_number: q.quotation_number }
        });
      })();
      sendJson(res, 200, { ok: true });
      return true;
    }
  }

  const qStatusMatch = /^\/api\/quotations\/([a-zA-Z0-9-]+)\/status$/.exec(pathname);
  if (qStatusMatch && method === 'POST') {
    const id = qStatusMatch[1];
    const session = getAuthenticatedSession(ctx, req);
    assertCsrf(req, session);
    const body = await readJsonBody(req);
    const status = reqStr(body.status, 'status', 20);
    if (!['draft', 'sent', 'accepted', 'rejected', 'cancelled'].includes(status)) {
      throw new HttpError(400, 'Invalid quotation status');
    }
    const info = db
      .prepare("UPDATE quotations SET status = ?, updated_at = ? WHERE id = ? AND business_id = ? AND status != 'converted'")
      .run(status, new Date().toISOString(), id, session.businessId);
    if (info.changes === 0) throw new HttpError(404, 'Quotation not found or already converted');
    sendJson(res, 200, { quotation: db.prepare('SELECT * FROM quotations WHERE id = ?').get(id) });
    return true;
  }

  const qConvertMatch = /^\/api\/quotations\/([a-zA-Z0-9-]+)\/convert$/.exec(pathname);
  if (qConvertMatch && method === 'POST') {
    const id = qConvertMatch[1];
    const session = getAuthenticatedSession(ctx, req);
    assertCsrf(req, session);

    const invId = crypto.randomUUID();
    const tx = db.transaction(() => {
      const q = db.prepare('SELECT * FROM quotations WHERE id = ? AND business_id = ?').get(id, session.businessId) as Record<string, unknown> | undefined;
      if (!q) throw new HttpError(404, 'Quotation not found');
      if (q.status === 'converted' || q.status === 'cancelled' || q.status === 'rejected') {
        throw new HttpError(409, 'Quotation cannot be converted in its current status');
      }
      const existingInv = db
        .prepare("SELECT id, invoice_number FROM invoices WHERE quotation_id = ? AND business_id = ? AND status != 'cancelled' LIMIT 1")
        .get(id, session.businessId) as { id: string; invoice_number: string } | undefined;
      if (existingInv) {
        throw new HttpError(409, `Quotation is already converted (${existingInv.invoice_number})`);
      }
      const qItems = db.prepare('SELECT * FROM quotation_items WHERE quotation_id = ?').all(id) as Array<Record<string, unknown>>;
      const business = getBusinessRow(db, session.businessId);
      const invNumber = formatDocNumber(business.invoice_prefix, business.next_invoice_seq);
      const now = new Date().toISOString();
      const today = getLocalDateString();

      db.prepare('UPDATE businesses SET next_invoice_seq = next_invoice_seq + 1 WHERE id = ?').run(session.businessId);

      db.prepare(`
        INSERT INTO invoices (
          id, business_id, invoice_number, quotation_id, customer_id,
          business_name_snapshot, business_gstin_snapshot, business_address_snapshot,
          customer_name_snapshot, customer_phone_snapshot, customer_email_snapshot,
          customer_address_snapshot, customer_gstin_snapshot, customer_state_code_snapshot,
          invoice_date, due_date, status, gst_enabled_snapshot, is_interstate,
          subtotal_paise, discount_paise, taxable_paise,
          cgst_paise, sgst_paise, igst_paise, total_paise,
          amount_paid_paise, balance_due_paise, notes, terms, created_by, created_at, updated_at
        ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, NULL, 'unpaid', ?, ?, ?, ?, ?, ?, ?, ?, ?, 0, ?, ?, ?, ?, ?, ?)
      `).run(
        invId, session.businessId, invNumber, id, q.customer_id,
        business.business_name,
        q.gst_enabled_snapshot === 1 ? business.gstin : null,
        formatBusinessAddress(business),
        q.customer_name_snapshot, q.customer_phone_snapshot, q.customer_email_snapshot,
        q.customer_address_snapshot, q.customer_gstin_snapshot, q.customer_state_code_snapshot,
        today, q.gst_enabled_snapshot, q.is_interstate,
        q.subtotal_paise, q.discount_paise, q.taxable_paise,
        q.cgst_paise, q.sgst_paise, q.igst_paise, q.total_paise,
        q.total_paise, q.notes, q.terms, session.userId, now, now
      );

      const insItem = db.prepare(`
        INSERT INTO invoice_items (
          id, invoice_id, item_id, item_name_snapshot, hsn_sac_snapshot, unit_code_snapshot,
          quantity_milli, unit_price_paise, discount_paise, gst_rate_bps,
          taxable_paise, cgst_paise, sgst_paise, igst_paise, line_total_paise
        ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
      `);
      for (const l of qItems) {
        insItem.run(
          crypto.randomUUID(), invId, l.item_id, l.item_name_snapshot, l.hsn_sac_snapshot, l.unit_code_snapshot,
          l.quantity_milli, l.unit_price_paise, l.discount_paise, l.gst_rate_bps,
          l.taxable_paise, l.cgst_paise, l.sgst_paise, l.igst_paise, l.line_total_paise
        );
      }

      db.prepare("UPDATE quotations SET status = 'converted', converted_invoice_id = ?, updated_at = ? WHERE id = ?").run(
        invId, now, id
      );
      writeAuditLog(db, {
        businessId: session.businessId,
        userId: session.userId,
        entityType: 'invoice',
        entityId: invId,
        action: 'converted_from_quotation',
        details: { quotation_id: id, invoice_number: invNumber }
      });
    });
    tx();

    const invoice = db.prepare('SELECT * FROM invoices WHERE id = ?').get(invId);
    const items = db.prepare('SELECT * FROM invoice_items WHERE invoice_id = ?').all(invId);
    sendJson(res, 201, { invoice, items });
    return true;
  }

  // ---------------- INVOICES ----------------
  if (pathname === '/api/invoices') {
    const session = getAuthenticatedSession(ctx, req);
    if (method === 'GET') {
      const statusFilter = (url.searchParams.get('status') || '').trim();
      const rows = statusFilter
        ? db.prepare('SELECT * FROM invoices WHERE business_id = ? AND status = ? ORDER BY created_at DESC').all(session.businessId, statusFilter)
        : db.prepare('SELECT * FROM invoices WHERE business_id = ? ORDER BY created_at DESC').all(session.businessId);
      sendJson(res, 200, { invoices: rows });
      return true;
    }
    if (method === 'POST') {
      assertCsrf(req, session);
      const body = await readJsonBody(req);
      const customerId = optStr(body.customer_id, 'customer_id', 64);
      const lineItems = parseLineItems(body.items);
      const business = getBusinessRow(db, session.businessId);

      const custSnap = resolveCustomerSnapshot(db, session.businessId, customerId, body);

      const totals = computeTotalsOr400({
        items: lineItems,
        gstEnabled: business.gst_enabled === 1,
        businessGstin: business.gstin,
        businessStateCode: resolveEffectiveStateCode(business.state_code, business.gstin),
        customerStateCode: resolveEffectiveStateCode(custSnap.state_code, custSnap.gstin),
        documentDiscountPaise: body.discount_paise === undefined ? 0 : reqInt(body.discount_paise, 'discount_paise', 0, 100_000_000_000)
      });

      const invId = crypto.randomUUID();
      const invoiceDate = validateDate(body.invoice_date, 'invoice_date', true);
      const dueDate = body.due_date ? validateDate(body.due_date, 'due_date') : null;
      const now = new Date().toISOString();

      const tx = db.transaction(() => {
        const seqRow = db
          .prepare('SELECT invoice_prefix, next_invoice_seq FROM businesses WHERE id = ?')
          .get(session.businessId) as { invoice_prefix: string; next_invoice_seq: number };
        const invNumber = formatDocNumber(seqRow.invoice_prefix, seqRow.next_invoice_seq);
        db.prepare('UPDATE businesses SET next_invoice_seq = next_invoice_seq + 1 WHERE id = ?').run(session.businessId);

        db.prepare(`
          INSERT INTO invoices (
            id, business_id, invoice_number, quotation_id, customer_id,
            business_name_snapshot, business_gstin_snapshot, business_address_snapshot,
            customer_name_snapshot, customer_phone_snapshot, customer_email_snapshot,
            customer_address_snapshot, customer_gstin_snapshot, customer_state_code_snapshot,
            invoice_date, due_date, status, gst_enabled_snapshot, is_interstate,
            subtotal_paise, discount_paise, taxable_paise,
            cgst_paise, sgst_paise, igst_paise, total_paise,
            amount_paid_paise, balance_due_paise, notes, terms, created_by, created_at, updated_at
          ) VALUES (?, ?, ?, NULL, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, 'unpaid', ?, ?, ?, ?, ?, ?, ?, ?, ?, 0, ?, ?, ?, ?, ?, ?)
        `).run(
          invId, session.businessId, invNumber, customerId,
          business.business_name,
          totals.gst_applied ? business.gstin : null,
          formatBusinessAddress(business),
          custSnap.name, custSnap.phone, custSnap.email,
          custSnap.address, custSnap.gstin, custSnap.state_code,
          invoiceDate, dueDate, totals.gst_applied ? 1 : 0, totals.is_interstate ? 1 : 0,
          totals.subtotal_paise, totals.discount_paise, totals.taxable_paise,
          totals.cgst_paise, totals.sgst_paise, totals.igst_paise, totals.total_paise,
          totals.total_paise,
          optStr(body.notes, 'notes', 1000),
          optStr(body.terms, 'terms', 1000) ?? business.terms_and_conditions,
          session.userId, now, now
        );

        const insLine = db.prepare(`
          INSERT INTO invoice_items (
            id, invoice_id, item_id, item_name_snapshot, hsn_sac_snapshot, unit_code_snapshot,
            quantity_milli, unit_price_paise, discount_paise, gst_rate_bps,
            taxable_paise, cgst_paise, sgst_paise, igst_paise, line_total_paise
          ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
        `);
        for (const l of totals.lines) {
          insLine.run(
            crypto.randomUUID(), invId, l.item_id, l.item_name_snapshot, l.hsn_sac_snapshot, l.unit_code_snapshot,
            l.quantity_milli, l.unit_price_paise, l.discount_paise, l.gst_rate_bps,
            l.taxable_paise, l.cgst_paise, l.sgst_paise, l.igst_paise, l.line_total_paise
          );
        }

        writeAuditLog(db, {
          businessId: session.businessId,
          userId: session.userId,
          entityType: 'invoice',
          entityId: invId,
          action: 'created',
          details: { invoice_number: invNumber, total_paise: totals.total_paise, gst_applied: totals.gst_applied }
        });
      });
      tx();

      const invoice = db.prepare('SELECT * FROM invoices WHERE id = ?').get(invId);
      const items = db.prepare('SELECT * FROM invoice_items WHERE invoice_id = ?').all(invId);
      sendJson(res, 201, { invoice, items });
      return true;
    }
  }

  const invDetailMatch = /^\/api\/invoices\/([a-zA-Z0-9-]+)$/.exec(pathname);
  if (invDetailMatch) {
    const id = invDetailMatch[1];
    const session = getAuthenticatedSession(ctx, req);
    if (method === 'GET') {
      const invoice = db.prepare('SELECT * FROM invoices WHERE id = ? AND business_id = ?').get(id, session.businessId);
      if (!invoice) throw new HttpError(404, 'Invoice not found');
      const items = db.prepare('SELECT * FROM invoice_items WHERE invoice_id = ?').all(id);
      const payments = db.prepare('SELECT * FROM payments WHERE invoice_id = ? AND business_id = ? ORDER BY payment_date DESC').all(id, session.businessId);
      sendJson(res, 200, { invoice, items, payments });
      return true;
    }
    if (method === 'PUT') {
      assertCsrf(req, session);
      const existingInv = db
        .prepare(`
          SELECT id, status, amount_paid_paise,
                 customer_name_snapshot, customer_phone_snapshot, customer_email_snapshot,
                 customer_address_snapshot, customer_gstin_snapshot, customer_state_code_snapshot
          FROM invoices
          WHERE id = ? AND business_id = ?
        `)
        .get(id, session.businessId) as (ExistingCustomerSnapshotRow & { id: string; status: string; amount_paid_paise: number }) | undefined;
      if (!existingInv) throw new HttpError(404, 'Invoice not found');
      if (existingInv.status === 'cancelled') {
        throw new HttpError(409, 'Cancelled invoices cannot be edited');
      }
      const payCountRow = db
        .prepare('SELECT COUNT(*) AS cnt FROM payments WHERE invoice_id = ? AND business_id = ?')
        .get(id, session.businessId) as { cnt: number };
      if (existingInv.amount_paid_paise > 0 || payCountRow.cnt > 0 || existingInv.status !== 'unpaid') {
        throw new HttpError(409, 'Invoices with recorded payments cannot be edited');
      }

      const body = await readJsonBody(req);
      const customerId = optStr(body.customer_id, 'customer_id', 64);
      const lineItems = parseLineItems(body.items);
      const business = getBusinessRow(db, session.businessId);

      const custSnap = resolveCustomerSnapshot(db, session.businessId, customerId, body, existingInv);

      const totals = computeTotalsOr400({
        items: lineItems,
        gstEnabled: business.gst_enabled === 1,
        businessGstin: business.gstin,
        businessStateCode: resolveEffectiveStateCode(business.state_code, business.gstin),
        customerStateCode: resolveEffectiveStateCode(custSnap.state_code, custSnap.gstin),
        documentDiscountPaise: body.discount_paise === undefined ? 0 : reqInt(body.discount_paise, 'discount_paise', 0, 100_000_000_000)
      });

      const invoiceDate = validateDate(body.invoice_date, 'invoice_date', true);
      const dueDate = body.due_date ? validateDate(body.due_date, 'due_date') : null;
      const now = new Date().toISOString();

      const tx = db.transaction(() => {
        db.prepare(`
          UPDATE invoices SET
            customer_id = ?,
            business_name_snapshot = ?, business_gstin_snapshot = ?, business_address_snapshot = ?,
            customer_name_snapshot = ?, customer_phone_snapshot = ?, customer_email_snapshot = ?,
            customer_address_snapshot = ?, customer_gstin_snapshot = ?, customer_state_code_snapshot = ?,
            invoice_date = ?, due_date = ?, gst_enabled_snapshot = ?, is_interstate = ?,
            subtotal_paise = ?, discount_paise = ?, taxable_paise = ?,
            cgst_paise = ?, sgst_paise = ?, igst_paise = ?, total_paise = ?,
            balance_due_paise = ?, notes = ?, terms = ?, updated_at = ?
          WHERE id = ? AND business_id = ?
        `).run(
          customerId,
          business.business_name,
          totals.gst_applied ? business.gstin : null,
          formatBusinessAddress(business),
          custSnap.name, custSnap.phone, custSnap.email,
          custSnap.address, custSnap.gstin, custSnap.state_code,
          invoiceDate, dueDate, totals.gst_applied ? 1 : 0, totals.is_interstate ? 1 : 0,
          totals.subtotal_paise, totals.discount_paise, totals.taxable_paise,
          totals.cgst_paise, totals.sgst_paise, totals.igst_paise, totals.total_paise,
          totals.total_paise,
          optStr(body.notes, 'notes', 1000),
          optStr(body.terms, 'terms', 1000) ?? business.terms_and_conditions,
          now, id, session.businessId
        );

        db.prepare('DELETE FROM invoice_items WHERE invoice_id = ?').run(id);
        const insLine = db.prepare(`
          INSERT INTO invoice_items (
            id, invoice_id, item_id, item_name_snapshot, hsn_sac_snapshot, unit_code_snapshot,
            quantity_milli, unit_price_paise, discount_paise, gst_rate_bps,
            taxable_paise, cgst_paise, sgst_paise, igst_paise, line_total_paise
          ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
        `);
        for (const l of totals.lines) {
          insLine.run(
            crypto.randomUUID(), id, l.item_id, l.item_name_snapshot, l.hsn_sac_snapshot, l.unit_code_snapshot,
            l.quantity_milli, l.unit_price_paise, l.discount_paise, l.gst_rate_bps,
            l.taxable_paise, l.cgst_paise, l.sgst_paise, l.igst_paise, l.line_total_paise
          );
        }

        writeAuditLog(db, {
          businessId: session.businessId,
          userId: session.userId,
          entityType: 'invoice',
          entityId: id,
          action: 'updated',
          details: { total_paise: totals.total_paise, gst_applied: totals.gst_applied }
        });
      });
      tx();

      const invoice = db.prepare('SELECT * FROM invoices WHERE id = ?').get(id);
      const items = db.prepare('SELECT * FROM invoice_items WHERE invoice_id = ?').all(id);
      const payments = db.prepare('SELECT * FROM payments WHERE invoice_id = ? AND business_id = ? ORDER BY payment_date DESC').all(id, session.businessId);
      sendJson(res, 200, { invoice, items, payments });
      return true;
    }
  }

  const invCancelMatch = /^\/api\/invoices\/([a-zA-Z0-9-]+)\/cancel$/.exec(pathname);
  if (invCancelMatch && method === 'POST') {
    const id = invCancelMatch[1];
    const session = getAuthenticatedSession(ctx, req);
    assertCsrf(req, session);
    const inv = db
      .prepare('SELECT id, amount_paid_paise, status FROM invoices WHERE id = ? AND business_id = ?')
      .get(id, session.businessId) as { id: string; amount_paid_paise: number; status: string } | undefined;
    if (!inv) throw new HttpError(404, 'Invoice not found');
    if (inv.amount_paid_paise > 0) {
      throw new HttpError(409, 'Cannot cancel an invoice that has recorded payments');
    }
    if (inv.status === 'cancelled') {
      throw new HttpError(409, 'Invoice is already cancelled');
    }
    db.prepare("UPDATE invoices SET status = 'cancelled', balance_due_paise = 0, updated_at = ? WHERE id = ? AND business_id = ?").run(
      new Date().toISOString(), id, session.businessId
    );
    writeAuditLog(db, {
      businessId: session.businessId,
      userId: session.userId,
      entityType: 'invoice',
      entityId: id,
      action: 'cancelled'
    });
    sendJson(res, 200, { invoice: db.prepare('SELECT * FROM invoices WHERE id = ?').get(id) });
    return true;
  }

  // ---------------- PAYMENTS ----------------
  if (pathname === '/api/payments') {
    const session = getAuthenticatedSession(ctx, req);
    if (method === 'GET') {
      const rows = db
        .prepare(`
          SELECT p.*, i.invoice_number, i.customer_name_snapshot
          FROM payments p
          JOIN invoices i ON i.id = p.invoice_id
          WHERE p.business_id = ?
          ORDER BY p.payment_date DESC, p.created_at DESC
        `)
        .all(session.businessId);
      sendJson(res, 200, { payments: rows });
      return true;
    }
    if (method === 'POST') {
      assertCsrf(req, session);
      const body = await readJsonBody(req);
      const invoiceId = reqStr(body.invoice_id, 'invoice_id', 64);
      const amountPaise = reqInt(body.amount_paise, 'amount_paise', 1, 100_000_000_000);
      const paymentDate = validateDate(body.payment_date, 'payment_date', true);
      const paymentMode = reqStr(body.payment_mode, 'payment_mode', 30);
      if (!['cash', 'upi', 'bank_transfer', 'cheque', 'card', 'other'].includes(paymentMode)) {
        throw new HttpError(400, 'Invalid payment mode');
      }

      const payId = crypto.randomUUID();
      const tx = db.transaction(() => {
        const inv = db
          .prepare('SELECT id, balance_due_paise, status FROM invoices WHERE id = ? AND business_id = ?')
          .get(invoiceId, session.businessId) as { id: string; balance_due_paise: number; status: string } | undefined;
        if (!inv) throw new HttpError(404, 'Invoice not found');
        if (inv.status === 'cancelled') throw new HttpError(409, 'Cannot record payment for a cancelled invoice');
        if (amountPaise > inv.balance_due_paise) {
          throw new HttpError(400, 'Payment amount exceeds remaining invoice balance');
        }
        db.prepare(`
          INSERT INTO payments (id, business_id, invoice_id, payment_date, amount_paise, payment_mode, reference_number, notes, created_by, created_at)
          VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
        `).run(
          payId, session.businessId, invoiceId, paymentDate, amountPaise, paymentMode,
          optStr(body.reference_number, 'reference_number', 100),
          optStr(body.notes, 'notes', 500),
          session.userId, new Date().toISOString()
        );
        recalcInvoicePaymentStatus(db, session.businessId, invoiceId);
        writeAuditLog(db, {
          businessId: session.businessId,
          userId: session.userId,
          entityType: 'payment',
          entityId: payId,
          action: 'recorded',
          details: { invoice_id: invoiceId, amount_paise: amountPaise, payment_mode: paymentMode }
        });
      });
      tx();

      const payment = db.prepare('SELECT * FROM payments WHERE id = ?').get(payId);
      const invoice = db.prepare('SELECT * FROM invoices WHERE id = ?').get(invoiceId);
      sendJson(res, 201, { payment, invoice });
      return true;
    }
  }

  const payMatch = /^\/api\/payments\/([a-zA-Z0-9-]+)$/.exec(pathname);
  if (payMatch && method === 'DELETE') {
    const id = payMatch[1];
    const session = getAuthenticatedSession(ctx, req);
    assertCsrf(req, session);
    const tx = db.transaction(() => {
      const p = db
        .prepare('SELECT id, invoice_id, amount_paise FROM payments WHERE id = ? AND business_id = ?')
        .get(id, session.businessId) as { id: string; invoice_id: string; amount_paise: number } | undefined;
      if (!p) throw new HttpError(404, 'Payment not found');
      db.prepare('DELETE FROM payments WHERE id = ? AND business_id = ?').run(id, session.businessId);
      recalcInvoicePaymentStatus(db, session.businessId, p.invoice_id);
      writeAuditLog(db, {
        businessId: session.businessId,
        userId: session.userId,
        entityType: 'payment',
        entityId: id,
        action: 'deleted',
        details: { invoice_id: p.invoice_id, amount_paise: p.amount_paise }
      });
    });
    tx();
    sendJson(res, 200, { ok: true });
    return true;
  }

  // ---------------- DASHBOARD & SALES REPORTS ----------------
  if (method === 'GET' && pathname === '/api/reports/dashboard') {
    const session = getAuthenticatedSession(ctx, req);
    const counts = db
      .prepare(`
        SELECT
          (SELECT COUNT(*) FROM customers WHERE business_id = ?) AS customers,
          (SELECT COUNT(*) FROM suppliers WHERE business_id = ?) AS suppliers,
          (SELECT COUNT(*) FROM items WHERE business_id = ?) AS items,
          (SELECT COUNT(*) FROM quotations WHERE business_id = ?) AS quotations,
          (SELECT COUNT(*) FROM invoices WHERE business_id = ? AND status != 'cancelled') AS invoices
      `)
      .get(session.businessId, session.businessId, session.businessId, session.businessId, session.businessId) as Record<string, number>;

    const sales = db
      .prepare(`
        SELECT
          COALESCE(SUM(total_paise), 0) AS total_sales_paise,
          COALESCE(SUM(amount_paid_paise), 0) AS total_collected_paise,
          COALESCE(SUM(balance_due_paise), 0) AS total_pending_paise,
          COALESCE(SUM(cgst_paise + sgst_paise + igst_paise), 0) AS total_gst_paise
        FROM invoices
        WHERE business_id = ? AND status != 'cancelled'
      `)
      .get(session.businessId) as Record<string, number>;

    const pendingQuotations = (
      db
        .prepare("SELECT COUNT(*) AS cnt FROM quotations WHERE business_id = ? AND status IN ('draft', 'sent', 'accepted')")
        .get(session.businessId) as { cnt: number }
    ).cnt;

    const recentInvoices = db
      .prepare(`
        SELECT id, invoice_number, customer_name_snapshot, invoice_date, status, total_paise, balance_due_paise
        FROM invoices
        WHERE business_id = ?
        ORDER BY invoice_date DESC, created_at DESC
        LIMIT 5
      `)
      .all(session.businessId);

    const recentQuotations = db
      .prepare(`
        SELECT id, quotation_number, customer_name_snapshot, issue_date, status, total_paise
        FROM quotations
        WHERE business_id = ?
        ORDER BY issue_date DESC, created_at DESC
        LIMIT 5
      `)
      .all(session.businessId);

    const recentPayments = db
      .prepare(`
        SELECT p.id, p.payment_date, p.amount_paise, p.payment_mode, i.invoice_number, i.customer_name_snapshot
        FROM payments p
        JOIN invoices i ON i.id = p.invoice_id
        WHERE p.business_id = ?
        ORDER BY p.payment_date DESC, p.created_at DESC
        LIMIT 5
      `)
      .all(session.businessId);

    const monthlyRevenue = db
      .prepare(`
        SELECT
          substr(invoice_date, 1, 7) AS month,
          COALESCE(SUM(total_paise), 0) AS invoiced_paise,
          COALESCE(SUM(amount_paid_paise), 0) AS collected_paise
        FROM invoices
        WHERE business_id = ? AND status != 'cancelled'
        GROUP BY substr(invoice_date, 1, 7)
        ORDER BY month DESC
        LIMIT 6
      `)
      .all(session.businessId)
      .reverse();

    sendJson(res, 200, {
      counts: { ...counts, pending_quotations: pendingQuotations },
      sales,
      recent_invoices: recentInvoices,
      recent_quotations: recentQuotations,
      recent_payments: recentPayments,
      monthly_revenue: monthlyRevenue
    });
    return true;
  }

  if (method === 'GET' && pathname === '/api/reports/sales') {
    const session = getAuthenticatedSession(ctx, req);
    const from = (url.searchParams.get('from') || '0000-01-01').trim();
    const to = (url.searchParams.get('to') || '9999-12-31').trim();
    if (!/^\d{4}-\d{2}-\d{2}$/.test(from) || !/^\d{4}-\d{2}-\d{2}$/.test(to)) {
      throw new HttpError(400, 'Report dates must use YYYY-MM-DD format');
    }
    if (from > to) {
      throw new HttpError(400, '"From" date cannot be after "To" date');
    }

    const summary = db
      .prepare(`
        SELECT
          COUNT(*) AS invoice_count,
          COALESCE(SUM(taxable_paise), 0) AS taxable_paise,
          COALESCE(SUM(cgst_paise), 0) AS cgst_paise,
          COALESCE(SUM(sgst_paise), 0) AS sgst_paise,
          COALESCE(SUM(igst_paise), 0) AS igst_paise,
          COALESCE(SUM(total_paise), 0) AS total_paise,
          COALESCE(SUM(amount_paid_paise), 0) AS paid_paise,
          COALESCE(SUM(balance_due_paise), 0) AS balance_paise
        FROM invoices
        WHERE business_id = ? AND status != 'cancelled' AND invoice_date >= ? AND invoice_date <= ?
      `)
      .get(session.businessId, from, to);
    const invoices = db
      .prepare(`
        SELECT id, invoice_number, invoice_date, customer_name_snapshot, status,
               taxable_paise, cgst_paise, sgst_paise, igst_paise, total_paise, amount_paid_paise, balance_due_paise
        FROM invoices
        WHERE business_id = ? AND status != 'cancelled' AND invoice_date >= ? AND invoice_date <= ?
        ORDER BY invoice_date DESC, created_at DESC
      `)
      .all(session.businessId, from, to);
    const payments = db
      .prepare(`
        SELECT p.id, p.invoice_id, p.payment_date, p.amount_paise, p.payment_mode, p.reference_number, p.notes,
               i.invoice_number, i.customer_name_snapshot
        FROM payments p
        JOIN invoices i ON i.id = p.invoice_id
        WHERE p.business_id = ? AND p.payment_date >= ? AND p.payment_date <= ?
        ORDER BY p.payment_date DESC, p.created_at DESC
      `)
      .all(session.businessId, from, to);
    const payment_summary = db
      .prepare(`
        SELECT
          COUNT(*) AS payment_count,
          COALESCE(SUM(amount_paise), 0) AS total_collected_paise
        FROM payments
        WHERE business_id = ? AND payment_date >= ? AND payment_date <= ?
      `)
      .get(session.businessId, from, to);
    const outstanding_invoices = db
      .prepare(`
        SELECT id, invoice_number, invoice_date, customer_name_snapshot, status, total_paise, amount_paid_paise, balance_due_paise
        FROM invoices
        WHERE business_id = ? AND status IN ('unpaid', 'partial') AND balance_due_paise > 0
        ORDER BY invoice_date ASC, created_at ASC
      `)
      .all(session.businessId);
    sendJson(res, 200, { from, to, summary, invoices, payments, payment_summary, outstanding_invoices });
    return true;
  }

  // ---------------- AUDIT LOGS ----------------
  if (method === 'GET' && pathname === '/api/audit-logs') {
    const session = getAuthenticatedSession(ctx, req);
    const logs = db
      .prepare('SELECT id, entity_type, entity_id, action, details_json, created_at FROM audit_logs WHERE business_id = ? ORDER BY created_at DESC LIMIT 100')
      .all(session.businessId);
    sendJson(res, 200, { logs });
    return true;
  }

  return false;
}
