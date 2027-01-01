'use strict';

const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const os = require('node:os');
const http = require('node:http');
const crypto = require('node:crypto');

const { openDatabase } = require('../backend/dist/database/connection');
const { runMigrations } = require('../backend/dist/database/migrations');
const { calculateDocumentTotals } = require('../backend/dist/domain/money');
const { calculateMeasurements } = require('../backend/dist/domain/sqft');
const { getLocalDateString } = require('../backend/dist/domain/validation');
const { parseCookieHeader } = require('../backend/dist/auth/session');
const { hashPassword } = require('../backend/dist/auth/password');
const { LoginRateLimiter } = require('../backend/dist/auth/rateLimit');
const { createAppServer } = require('../backend/dist/app');

function httpReq({ port, method = 'GET', path: reqPath = '/', headers = {}, body = undefined }) {
  return new Promise((resolve, reject) => {
    const req = http.request(
      { hostname: '127.0.0.1', port, path: reqPath, method, headers: { Host: `127.0.0.1:${port}`, ...headers } },
      (res) => {
        const chunks = [];
        res.on('data', (c) => chunks.push(c));
        res.on('end', () => {
          const text = Buffer.concat(chunks).toString('utf8');
          let json = null;
          try {
            json = JSON.parse(text);
          } catch {
            /* non-json */
          }
          resolve({ status: res.statusCode, headers: res.headers, text, json });
        });
      }
    );
    req.on('error', reject);
    if (body !== undefined) req.write(body);
    req.end();
  });
}

function createTempTestServer() {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'arvika-audit-'));
  const dbPath = path.join(dir, 'arvika.db');
  const backupsDir = path.join(dir, 'backups');
  const logosDir = path.join(dir, 'logos');
  fs.mkdirSync(backupsDir, { recursive: true });
  fs.mkdirSync(logosDir, { recursive: true });

  let db = openDatabase(dbPath);
  runMigrations(db);

  let port = 0;
  const server = createAppServer({
    ctx: {
      getDb: () => db,
      setDb: (next) => {
        db = next;
      },
      paths: {
        dataDir: dir,
        dbPath,
        backupsDir,
        logosDir,
        lockFilePath: path.join(dir, 'arvika.lock')
      },
      version: '2.1.0',
      startedAt: Date.now(),
      rateLimiter: new LoginRateLimiter(20, 60_000),
      requestShutdown: () => {}
    },
    staticDir: path.join(__dirname, '..', 'frontend', 'dist'),
    getBoundPort: () => port
  });

  return {
    dir,
    getDb: () => db,
    start: () =>
      new Promise((resolve) => {
        server.listen(0, '127.0.0.1', () => {
          port = server.address().port;
          resolve(port);
        });
      }),
    stop: async () => {
      await new Promise((resolve) => server.close(resolve));
      try {
        db.close();
      } catch {
        // ignore
      }
      fs.rmSync(dir, { recursive: true, force: true });
    }
  };
}

test('BG-02: Pre-GST proportional document discount allocation & validation', () => {
  // 1. 710 sqft @ 100 INR/sqft with 1,000 INR doc discount (GST off)
  const noGst = calculateDocumentTotals({
    items: [{ item_name: 'Epoxy Coating', quantity_milli: 710000, unit_price_paise: 10000, gst_rate_bps: 1800 }],
    gstEnabled: false,
    businessGstin: null,
    businessStateCode: '29',
    customerStateCode: '33',
    documentDiscountPaise: 100000
  });
  assert.equal(noGst.subtotal_paise, 7100000);
  assert.equal(noGst.discount_paise, 100000);
  assert.equal(noGst.taxable_paise, 7000000);
  assert.equal(noGst.cgst_paise, 0);
  assert.equal(noGst.sgst_paise, 0);
  assert.equal(noGst.igst_paise, 0);
  assert.equal(noGst.total_paise, 7000000);

  // 2. Intra-state 18% GST on post-discount ₹70,000 => CGST ₹6,300 + SGST ₹6,300 = ₹82,600
  const intra = calculateDocumentTotals({
    items: [{ item_name: 'Epoxy Coating', quantity_milli: 710000, unit_price_paise: 10000, gst_rate_bps: 1800 }],
    gstEnabled: true,
    businessGstin: '29ABCDE1234F1Z5',
    businessStateCode: '29',
    customerStateCode: '29',
    documentDiscountPaise: 100000
  });
  assert.equal(intra.taxable_paise, 7000000);
  assert.equal(intra.cgst_paise, 630000);
  assert.equal(intra.sgst_paise, 630000);
  assert.equal(intra.igst_paise, 0);
  assert.equal(intra.total_paise, 8260000);

  // 3. Inter-state 18% GST on post-discount ₹70,000 => IGST ₹12,600 = ₹82,600
  const inter = calculateDocumentTotals({
    items: [{ item_name: 'Epoxy Coating', quantity_milli: 710000, unit_price_paise: 10000, gst_rate_bps: 1800 }],
    gstEnabled: true,
    businessGstin: '29ABCDE1234F1Z5',
    businessStateCode: '29',
    customerStateCode: '33',
    documentDiscountPaise: 100000
  });
  assert.equal(inter.taxable_paise, 7000000);
  assert.equal(inter.cgst_paise, 0);
  assert.equal(inter.sgst_paise, 0);
  assert.equal(inter.igst_paise, 1260000);
  assert.equal(inter.total_paise, 8260000);

  // 4. Deterministic largest-remainder allocation across 3 equal lines with mixed GST rates
  const multi = calculateDocumentTotals({
    items: [
      { item_name: 'Item A', quantity_milli: 1000, unit_price_paise: 10000, gst_rate_bps: 1800 },
      { item_name: 'Item B', quantity_milli: 1000, unit_price_paise: 10000, gst_rate_bps: 500 },
      { item_name: 'Item C', quantity_milli: 1000, unit_price_paise: 10000, gst_rate_bps: 1200 }
    ],
    gstEnabled: true,
    businessGstin: '29ABCDE1234F1Z5',
    businessStateCode: '29',
    customerStateCode: '33',
    documentDiscountPaise: 100
  });
  assert.deepEqual(
    multi.lines.map((l) => l.allocated_document_discount_paise),
    [34, 33, 33]
  );
  assert.equal(
    multi.lines.reduce((s, l) => s + l.taxable_paise, 0),
    multi.taxable_paise
  );
  assert.equal(
    multi.lines.reduce((s, l) => s + l.igst_paise, 0),
    multi.igst_paise
  );
  assert.equal(
    multi.lines.reduce((s, l) => s + l.line_total_paise, 0),
    multi.total_paise
  );

  // 5. Validation guards
  assert.throws(
    () =>
      calculateDocumentTotals({
        items: [{ item_name: 'A', quantity_milli: 1000, unit_price_paise: 1000, gst_rate_bps: 0 }],
        gstEnabled: false,
        businessGstin: null,
        businessStateCode: null,
        customerStateCode: null,
        documentDiscountPaise: -1
      }),
    /non-negative/
  );
  assert.throws(
    () =>
      calculateDocumentTotals({
        items: [{ item_name: 'A', quantity_milli: 1000, unit_price_paise: 1000, gst_rate_bps: 0 }],
        gstEnabled: false,
        businessGstin: null,
        businessStateCode: null,
        customerStateCode: null,
        documentDiscountPaise: 1001
      }),
    /exceed/
  );
});

test('BG-06, BG-13, BG-16: Unit checks for safe cookie decoding, sqft upper bounds, and local date helper', () => {
  // BG-06
  assert.deepEqual(parseCookieHeader('arvika_session=%E0%A4%A'), {});
  assert.deepEqual(parseCookieHeader('bad=%E0%A4%A; arvika_session=abc123'), { arvika_session: 'abc123' });

  // BG-13
  assert.throws(
    () =>
      calculateMeasurements([
        { section_name: 'Extreme', unit_mode: 'decimal_ft', length_ft: '10000000', width_ft: '10000000' }
      ]),
    /exceed/
  );
  assert.throws(
    () =>
      calculateMeasurements([
        { section_name: 'OverflowQty', unit_mode: 'decimal_ft', length_ft: '100000', width_ft: '100000', quantity: '1000' }
      ]),
    /exceeds maximum/
  );
  assert.throws(
    () =>
      calculateMeasurements([
        { section_name: 'FtInHuge', unit_mode: 'ft_in', length_ft: '1000001', length_in: '0', width_ft: '10', width_in: '0' }
      ]),
    /exceed/
  );

  // BG-16
  assert.equal(getLocalDateString(new Date(2026, 0, 5, 0, 30, 0)), '2026-01-05');
  assert.equal(getLocalDateString(new Date(2026, 11, 31, 23, 59, 59)), '2026-12-31');
});

test('BG-02, BG-05, BG-06, BG-07, BG-09, BG-11, BG-13, BG-16, BG-19: Full API integration regression suite', async () => {
  const srv = createTempTestServer();
  const port = await srv.start();

  try {
    // BG-06: Malformed % cookie returns 401 (never 500)
    const badCookieRes = await httpReq({
      port,
      path: '/api/auth/me',
      headers: { Cookie: 'arvika_session=%E0%A4%A' }
    });
    assert.equal(badCookieRes.status, 401);

    // BG-19: Username conflict check during setup/admin when non-admin user already has that username
    const db = srv.getDb();
    const bizId = db.prepare('SELECT id FROM businesses LIMIT 1').get().id;
    const preHash = await hashPassword('ExistingStaff#1');
    const nowIso = new Date().toISOString();
    db.prepare(
      'INSERT INTO users (id, business_id, username, password_hash, role, is_active, created_at, updated_at) VALUES (?, ?, ?, ?, ?, 1, ?, ?)'
    ).run(crypto.randomUUID(), bizId, 'taken_name', preHash, 'staff', nowIso, nowIso);

    const dupSetup = await httpReq({
      port,
      method: 'POST',
      path: '/api/setup/admin',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        username: 'TAKEN_NAME',
        password: 'AdminPassword#1',
        confirmPassword: 'AdminPassword#1'
      })
    });
    assert.equal(dupSetup.status, 409);

    // BG-19: Setup admin with intentional leading & trailing spaces in password
    const spacedPassword = '  Admin Secret #2026  ';
    const setupOk = await httpReq({
      port,
      method: 'POST',
      path: '/api/setup/admin',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        username: 'audit_admin',
        password: spacedPassword,
        confirmPassword: spacedPassword
      })
    });
    assert.equal(setupOk.status, 201);

    // Trimmed password must fail login; exact spaced password must succeed
    const trimmedLogin = await httpReq({
      port,
      method: 'POST',
      path: '/api/auth/login',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ username: 'audit_admin', password: spacedPassword.trim() })
    });
    assert.equal(trimmedLogin.status, 401);

    const login = await httpReq({
      port,
      method: 'POST',
      path: '/api/auth/login',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ username: 'audit_admin', password: spacedPassword })
    });
    assert.equal(login.status, 200);
    const cookie = String(login.headers['set-cookie']).split(';')[0];
    const authHeaders = { Cookie: cookie, 'X-CSRF-Token': login.json.csrfToken, 'Content-Type': 'application/json' };

    // Enable GST (Karnataka 29)
    const bizUpdate = await httpReq({
      port,
      method: 'PUT',
      path: '/api/business',
      headers: authHeaders,
      body: JSON.stringify({
        business_name: 'ARVIKA Resin & Design',
        gst_enabled: true,
        gstin: '29ABCDE1234F1Z5',
        state_code: '29'
      })
    });
    assert.equal(bizUpdate.status, 200);

    // BG-13 API: extreme measurement returns 400
    const badSqft = await httpReq({
      port,
      method: 'POST',
      path: '/api/quotations/calculate-sqft',
      headers: authHeaders,
      body: JSON.stringify({
        measurements: [{ section_name: 'TooBig', unit_mode: 'decimal_ft', length_ft: '10000000', width_ft: '10000000' }]
      })
    });
    assert.equal(badSqft.status, 400);

    // BG-02 API parity: /api/quotations/calculate-sqft vs POST /api/quotations & POST /api/invoices
    const calcRes = await httpReq({
      port,
      method: 'POST',
      path: '/api/quotations/calculate-sqft',
      headers: authHeaders,
      body: JSON.stringify({
        measurements: [
          { section_name: 'Hall', unit_mode: 'decimal_ft', length_ft: '20', width_ft: '20' },
          { section_name: 'Bedroom', unit_mode: 'decimal_ft', length_ft: '15', width_ft: '10' },
          { section_name: 'Kitchen', unit_mode: 'decimal_ft', length_ft: '10', width_ft: '10' },
          { section_name: 'Balcony', unit_mode: 'decimal_ft', length_ft: '12', width_ft: '5' }
        ],
        pricing: {
          rate_per_sqft_paise: 10000,
          discount_paise: 100000,
          apply_gst: true,
          gst_rate_bps: 1800,
          is_interstate: true
        }
      })
    });
    assert.equal(calcRes.status, 200);
    assert.equal(calcRes.json.pricing.total_paise, 8260000);

    const cust = await httpReq({
      port,
      method: 'POST',
      path: '/api/customers',
      headers: authHeaders,
      body: JSON.stringify({
        customer_name: 'Snapshot Client',
        phone: '9876543210',
        email: 'snap@example.com',
        address: '12 Residency Rd',
        gstin: '33AAACK8811M1Z4',
        state_code: '33'
      })
    });
    assert.equal(cust.status, 201);
    const custId = cust.json.customer.id;

    // Excess discount returns 400 (not 500)
    const excessDiscQ = await httpReq({
      port,
      method: 'POST',
      path: '/api/quotations',
      headers: authHeaders,
      body: JSON.stringify({
        customer_id: custId,
        discount_paise: 99999999,
        items: [{ item_name: 'Epoxy', unit_code: 'SQFT', quantity_milli: 710000, unit_price_paise: 10000, gst_rate_bps: 1800 }]
      })
    });
    assert.equal(excessDiscQ.status, 400);

    const qParity = await httpReq({
      port,
      method: 'POST',
      path: '/api/quotations',
      headers: authHeaders,
      body: JSON.stringify({
        customer_id: custId,
        discount_paise: 100000,
        items: [{ item_name: 'Epoxy', unit_code: 'SQFT', quantity_milli: 710000, unit_price_paise: 10000, gst_rate_bps: 1800 }]
      })
    });
    assert.equal(qParity.status, 201);
    assert.equal(qParity.json.quotation.taxable_paise, calcRes.json.pricing.taxable_paise);
    assert.equal(qParity.json.quotation.igst_paise, calcRes.json.pricing.igst_paise);
    assert.equal(qParity.json.quotation.total_paise, calcRes.json.pricing.total_paise);
    assert.equal(qParity.json.quotation.issue_date, getLocalDateString());

    const invParity = await httpReq({
      port,
      method: 'POST',
      path: '/api/invoices',
      headers: authHeaders,
      body: JSON.stringify({
        customer_id: custId,
        discount_paise: 100000,
        items: [{ item_name: 'Epoxy', unit_code: 'SQFT', quantity_milli: 710000, unit_price_paise: 10000, gst_rate_bps: 1800 }]
      })
    });
    assert.equal(invParity.status, 201);
    assert.equal(invParity.json.invoice.taxable_paise, calcRes.json.pricing.taxable_paise);
    assert.equal(invParity.json.invoice.igst_paise, calcRes.json.pricing.igst_paise);
    assert.equal(invParity.json.invoice.total_paise, calcRes.json.pricing.total_paise);
    assert.equal(invParity.json.invoice.invoice_date, getLocalDateString());

    // BG-07: Delete customer -> customer_id becomes NULL, snapshot must be preserved on PUT
    const delCust = await httpReq({ port, method: 'DELETE', path: `/api/customers/${custId}`, headers: authHeaders });
    assert.equal(delCust.status, 200);

    const qUpdateNoCust = await httpReq({
      port,
      method: 'PUT',
      path: `/api/quotations/${qParity.json.quotation.id}`,
      headers: authHeaders,
      body: JSON.stringify({
        customer_id: null,
        discount_paise: 100000,
        items: [{ item_name: 'Epoxy Updated', unit_code: 'SQFT', quantity_milli: 710000, unit_price_paise: 10000, gst_rate_bps: 1800 }]
      })
    });
    assert.equal(qUpdateNoCust.status, 200);
    assert.equal(qUpdateNoCust.json.quotation.customer_name_snapshot, 'Snapshot Client');
    assert.equal(qUpdateNoCust.json.quotation.customer_phone_snapshot, '9876543210');
    assert.equal(qUpdateNoCust.json.quotation.customer_state_code_snapshot, '33');

    const invUpdateNoCust = await httpReq({
      port,
      method: 'PUT',
      path: `/api/invoices/${invParity.json.invoice.id}`,
      headers: authHeaders,
      body: JSON.stringify({
        customer_id: null,
        discount_paise: 100000,
        items: [{ item_name: 'Epoxy Updated', unit_code: 'SQFT', quantity_milli: 710000, unit_price_paise: 10000, gst_rate_bps: 1800 }]
      })
    });
    assert.equal(invUpdateNoCust.status, 200);
    assert.equal(invUpdateNoCust.json.invoice.customer_name_snapshot, 'Snapshot Client');
    assert.equal(invUpdateNoCust.json.invoice.customer_gstin_snapshot, '33AAACK8811M1Z4');

    // Explicit camelCase snapshot override works too
    const invUpdateCamel = await httpReq({
      port,
      method: 'PUT',
      path: `/api/invoices/${invParity.json.invoice.id}`,
      headers: authHeaders,
      body: JSON.stringify({
        customer_id: null,
        customerName: 'Custom Walk-in Buyer',
        items: [{ item_name: 'Epoxy Updated', unit_code: 'SQFT', quantity_milli: 710000, unit_price_paise: 10000, gst_rate_bps: 1800 }]
      })
    });
    assert.equal(invUpdateCamel.status, 200);
    assert.equal(invUpdateCamel.json.invoice.customer_name_snapshot, 'Custom Walk-in Buyer');

    // BG-09: Rejected quotation cannot be edited or converted; draft/sent remain editable & convertible
    const sentStatus = await httpReq({
      port,
      method: 'POST',
      path: `/api/quotations/${qParity.json.quotation.id}/status`,
      headers: authHeaders,
      body: JSON.stringify({ status: 'sent' })
    });
    assert.equal(sentStatus.status, 200);

    const rejStatus = await httpReq({
      port,
      method: 'POST',
      path: `/api/quotations/${qParity.json.quotation.id}/status`,
      headers: authHeaders,
      body: JSON.stringify({ status: 'rejected' })
    });
    assert.equal(rejStatus.status, 200);

    const rejEdit = await httpReq({
      port,
      method: 'PUT',
      path: `/api/quotations/${qParity.json.quotation.id}`,
      headers: authHeaders,
      body: JSON.stringify({
        items: [{ item_name: 'Blocked', unit_code: 'SQFT', quantity_milli: 1000, unit_price_paise: 1000, gst_rate_bps: 0 }]
      })
    });
    assert.equal(rejEdit.status, 409);

    const rejConvert = await httpReq({
      port,
      method: 'POST',
      path: `/api/quotations/${qParity.json.quotation.id}/convert`,
      headers: authHeaders
    });
    assert.equal(rejConvert.status, 409);

    // BG-11: Categories & Units duplicate 409, PUT rename, in-use delete protection 409
    const cat1 = await httpReq({
      port,
      method: 'POST',
      path: '/api/categories',
      headers: authHeaders,
      body: JSON.stringify({ name: 'Epoxy' })
    });
    assert.equal(cat1.status, 201);

    const catDup = await httpReq({
      port,
      method: 'POST',
      path: '/api/categories',
      headers: authHeaders,
      body: JSON.stringify({ name: 'epoxy' })
    });
    assert.equal(catDup.status, 409);

    const cat2 = await httpReq({
      port,
      method: 'POST',
      path: '/api/categories',
      headers: authHeaders,
      body: JSON.stringify({ name: 'Resin' })
    });
    assert.equal(cat2.status, 201);

    const catPutDup = await httpReq({
      port,
      method: 'PUT',
      path: `/api/categories/${cat2.json.category.id}`,
      headers: authHeaders,
      body: JSON.stringify({ name: 'EPOXY' })
    });
    assert.equal(catPutDup.status, 409);

    const catRename = await httpReq({
      port,
      method: 'PUT',
      path: `/api/categories/${cat2.json.category.id}`,
      headers: authHeaders,
      body: JSON.stringify({ name: 'Art Resin', description: 'Updated cat' })
    });
    assert.equal(catRename.status, 200);
    assert.equal(catRename.json.category.name, 'Art Resin');

    const unit1 = await httpReq({
      port,
      method: 'POST',
      path: '/api/units',
      headers: authHeaders,
      body: JSON.stringify({ code: 'LTR', name: 'Litres' })
    });
    assert.equal(unit1.status, 201);

    const unitDup = await httpReq({
      port,
      method: 'POST',
      path: '/api/units',
      headers: authHeaders,
      body: JSON.stringify({ code: 'ltr', name: 'Litre lower' })
    });
    assert.equal(unitDup.status, 409);

    const unitRename = await httpReq({
      port,
      method: 'PUT',
      path: `/api/units/${unit1.json.unit.id}`,
      headers: authHeaders,
      body: JSON.stringify({ code: 'LTRS', name: 'Litres Updated' })
    });
    assert.equal(unitRename.status, 200);
    assert.equal(unitRename.json.unit.code, 'LTRS');

    const refItem = await httpReq({
      port,
      method: 'POST',
      path: '/api/items',
      headers: authHeaders,
      body: JSON.stringify({
        item_type: 'product',
        name: 'Epoxy Hardener',
        category_id: catRename.json.category.id,
        unit_id: unit1.json.unit.id,
        unit_price_paise: 50000
      })
    });
    assert.equal(refItem.status, 201);

    const delCatInUse = await httpReq({
      port,
      method: 'DELETE',
      path: `/api/categories/${catRename.json.category.id}`,
      headers: authHeaders
    });
    assert.equal(delCatInUse.status, 409);

    const delUnitInUse = await httpReq({
      port,
      method: 'DELETE',
      path: `/api/units/${unit1.json.unit.id}`,
      headers: authHeaders
    });
    assert.equal(delUnitInUse.status, 409);

    await httpReq({ port, method: 'DELETE', path: `/api/items/${refItem.json.item.id}`, headers: authHeaders });
    assert.equal(
      (await httpReq({ port, method: 'DELETE', path: `/api/categories/${catRename.json.category.id}`, headers: authHeaders })).status,
      200
    );
    assert.equal(
      (await httpReq({ port, method: 'DELETE', path: `/api/units/${unit1.json.unit.id}`, headers: authHeaders })).status,
      200
    );

    // BG-05: Backup -> new login session -> mutate -> restore -> session continuity works (200)
    const bkp = await httpReq({ port, method: 'POST', path: '/api/backup', headers: authHeaders });
    assert.equal(bkp.status, 201);

    const login2 = await httpReq({
      port,
      method: 'POST',
      path: '/api/auth/login',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ username: 'audit_admin', password: spacedPassword })
    });
    assert.equal(login2.status, 200);
    const cookie2 = String(login2.headers['set-cookie']).split(';')[0];
    const authHeaders2 = { Cookie: cookie2, 'X-CSRF-Token': login2.json.csrfToken, 'Content-Type': 'application/json' };

    // Create post-backup customer
    const postCust = await httpReq({
      port,
      method: 'POST',
      path: '/api/customers',
      headers: authHeaders2,
      body: JSON.stringify({ customer_name: 'Temporary Customer' })
    });
    assert.equal(postCust.status, 201);

    // Restore using the post-backup session!
    const restoreRes = await httpReq({
      port,
      method: 'POST',
      path: '/api/backup/restore',
      headers: authHeaders2,
      body: JSON.stringify({ filename: bkp.json.backup.filename })
    });
    assert.equal(restoreRes.status, 200);
    assert.equal(restoreRes.json.requiresRelogin, false);
    assert.equal(restoreRes.json.sessionPreserved, true);

    // Next UI calls immediately succeed with the same session cookie
    const bizAfter = await httpReq({ port, path: '/api/business', headers: { Cookie: cookie2 } });
    assert.equal(bizAfter.status, 200);
    const custsAfter = await httpReq({ port, path: '/api/customers', headers: { Cookie: cookie2 } });
    assert.equal(custsAfter.status, 200);
    assert.equal(custsAfter.json.customers.length, 0);

    // BG-05 Edge Case: Restoring an older backup where the current user does NOT exist returns requiresRelogin: true
    const tempUserId = crypto.randomUUID();
    const tempHash = await hashPassword('TempUser#123');
    const now2 = new Date().toISOString();
    srv.getDb()
      .prepare('INSERT INTO users (id, business_id, username, password_hash, role, is_active, created_at, updated_at) VALUES (?, ?, ?, ?, ?, 1, ?, ?)')
      .run(tempUserId, bizId, 'ephemeral_user', tempHash, 'staff', now2, now2);

    const loginTemp = await httpReq({
      port,
      method: 'POST',
      path: '/api/auth/login',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ username: 'ephemeral_user', password: 'TempUser#123' })
    });
    assert.equal(loginTemp.status, 200);
    const tempCookie = String(loginTemp.headers['set-cookie']).split(';')[0];
    const tempHeaders = { Cookie: tempCookie, 'X-CSRF-Token': loginTemp.json.csrfToken, 'Content-Type': 'application/json' };

    const restoreWithoutUser = await httpReq({
      port,
      method: 'POST',
      path: '/api/backup/restore',
      headers: tempHeaders,
      body: JSON.stringify({ filename: bkp.json.backup.filename })
    });
    assert.equal(restoreWithoutUser.status, 200);
    assert.equal(restoreWithoutUser.json.requiresRelogin, true);
    assert.equal(restoreWithoutUser.json.sessionPreserved, false);

    const afterMissingUser = await httpReq({ port, path: '/api/business', headers: { Cookie: tempCookie } });
    assert.equal(afterMissingUser.status, 401);
  } finally {
    await srv.stop();
  }
});
