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
const { calculateMeasurements, calculateMaterialEstimates, formatMilliNumber } = require('../backend/dist/domain/sqft');
const { calculateDocumentTotals } = require('../backend/dist/domain/money');
const { LoginRateLimiter } = require('../backend/dist/auth/rateLimit');
const { createAppServer } = require('../backend/dist/app');
const { hashPassword } = require('../backend/dist/auth/password');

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
          try { json = JSON.parse(text); } catch { /* non-json */ }
          resolve({ status: res.statusCode, headers: res.headers, text, json });
        });
      }
    );
    req.on('error', reject);
    if (body !== undefined) req.write(body);
    req.end();
  });
}

test('Sqft measurement engine: single/multiple rooms, decimals, ft+in, invalid inputs, material estimates', () => {
  // Single room
  const single = calculateMeasurements([
    { section_name: 'Hall', unit_mode: 'decimal_ft', length_ft: '20', width_ft: '20' }
  ]);
  assert.equal(single.total_area_milli_sqft, 400000);
  assert.equal(formatMilliNumber(single.total_area_milli_sqft), '400');

  // Multiple rooms -> 710 sqft
  const multi = calculateMeasurements([
    { section_name: 'Hall', unit_mode: 'decimal_ft', length_ft: '20', width_ft: '20' },
    { section_name: 'Bedroom 1', unit_mode: 'decimal_ft', length_ft: '15', width_ft: '10' },
    { section_name: 'Kitchen', unit_mode: 'decimal_ft', length_ft: '10', width_ft: '10' },
    { section_name: 'Balcony', unit_mode: 'decimal_ft', length_ft: '12', width_ft: '5' }
  ]);
  assert.equal(multi.total_area_milli_sqft, 710000);
  assert.equal(multi.sections.length, 4);

  // Decimal dimensions: 12.5 ft * 8.4 ft = 105.000 sqft
  const dec = calculateMeasurements([
    { section_name: 'Studio', unit_mode: 'decimal_ft', length_ft: '12.5', width_ft: '8.4' }
  ]);
  assert.equal(dec.total_area_milli_sqft, 105000);

  // Feet & inches: 10 ft 6 in * 10 ft 6 in = 110.250 sqft
  const ftIn = calculateMeasurements([
    { section_name: 'Room A', unit_mode: 'ft_in', length_ft: '10', length_in: '6', width_ft: '10', width_in: '6' }
  ]);
  assert.equal(ftIn.total_area_milli_sqft, 110250);
  assert.equal(ftIn.sections[0].length_display, '10 ft 6 in');
  assert.equal(formatMilliNumber(ftIn.total_area_milli_sqft), '110.25');

  // Invalid measurements
  assert.throws(() => calculateMeasurements([]), /At least one/);
  assert.throws(() => calculateMeasurements([{ section_name: 'Zero', unit_mode: 'decimal_ft', length_ft: '0', width_ft: '10' }]), /greater than 0/);
  assert.throws(() => calculateMeasurements([{ section_name: 'Neg', unit_mode: 'decimal_ft', length_ft: '-5', width_ft: '10' }]), /non-negative/);
  assert.throws(() => calculateMeasurements([{ section_name: 'BadIn', unit_mode: 'ft_in', length_ft: '10', length_in: '12', width_ft: '10', width_in: '0' }]), /less than 12/);

  // Material consumption: 710 sqft / 100 sqft per LTR = 7.100 LTR
  const mats = calculateMaterialEstimates(710000, [
    { material_name: 'Primer', unit_code: 'LTR', coverage_sqft_per_unit: '100' }
  ]);
  assert.equal(mats[0].estimated_qty_milli, 7100);
  assert.throws(() => calculateMaterialEstimates(710000, [{ material_name: 'Bad', unit_code: 'KG', coverage_sqft_per_unit: '0' }]), /greater than 0/);
});

test('Sqft pricing: coatings, labour, discount, GST disabled vs intra-state vs inter-state', () => {
  const workLines = [
    { item_name: 'Surface preparation', unit_code: 'SQFT', quantity_milli: 710000, unit_price_paise: 1200, gst_rate_bps: 1800 },
    { item_name: 'Primer coating', unit_code: 'SQFT', quantity_milli: 710000, unit_price_paise: 1800, gst_rate_bps: 1800 },
    { item_name: 'Base coat', unit_code: 'SQFT', quantity_milli: 710000, unit_price_paise: 4500, gst_rate_bps: 1800 },
    { item_name: 'Clear coat', unit_code: 'SQFT', quantity_milli: 710000, unit_price_paise: 2500, gst_rate_bps: 1800 },
    { item_name: 'Labour', unit_code: 'JOB', quantity_milli: 1000, unit_price_paise: 500000, gst_rate_bps: 1800 }
  ];

  // GST disabled -> exact 76,000.00 INR (7,600,000 paise)
  const noGst = calculateDocumentTotals({
    items: workLines,
    gstEnabled: false,
    businessGstin: null,
    businessStateCode: '33',
    customerStateCode: '33',
    documentDiscountPaise: 100000
  });
  assert.equal(noGst.subtotal_paise, 7600000);
  assert.equal(noGst.discount_paise, 100000);
  assert.equal(noGst.cgst_paise, 0);
  assert.equal(noGst.sgst_paise, 0);
  assert.equal(noGst.igst_paise, 0);
  assert.equal(noGst.total_paise, 7500000);

  // Intra-state GST enabled (18%)
  const intra = calculateDocumentTotals({
    items: workLines,
    gstEnabled: true,
    businessGstin: '33AAAAA0000A1Z5',
    businessStateCode: '33',
    customerStateCode: '33'
  });
  assert.equal(intra.is_interstate, false);
  assert.equal(intra.cgst_paise + intra.sgst_paise, 1368000);
  assert.equal(intra.total_paise, 8968000);

  // Inter-state GST enabled (18%)
  const inter = calculateDocumentTotals({
    items: workLines,
    gstEnabled: true,
    businessGstin: '33AAAAA0000A1Z5',
    businessStateCode: '33',
    customerStateCode: '29'
  });
  assert.equal(inter.is_interstate, true);
  assert.equal(inter.igst_paise, 1368000);
  assert.equal(inter.cgst_paise, 0);
  assert.equal(inter.sgst_paise, 0);
});

test('Sqft Quotation Integration: save, reopen, edit rooms, convert to invoice, business isolation', async () => {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'arvika-sqft-'));
  const dbPath = path.join(dir, 'arvika.db');
  const backupsDir = path.join(dir, 'backups');
  fs.mkdirSync(backupsDir, { recursive: true });
  let db = openDatabase(dbPath);
  const mig = runMigrations(db);
  assert.ok(mig.applied.includes('003_phase1_sqft_calculator'));

  let port = 0;
  const server = createAppServer({
    ctx: {
      getDb: () => db,
      setDb: (n) => { db = n; },
      paths: { dataDir: dir, dbPath, backupsDir, logosDir: path.join(dir, 'logos'), lockFilePath: path.join(dir, 'arvika.lock') },
      version: '0.1.0',
      startedAt: Date.now(),
      rateLimiter: new LoginRateLimiter(10, 60_000),
      requestShutdown: () => {}
    },
    staticDir: path.join(__dirname, '..', 'frontend', 'dist'),
    getBoundPort: () => port
  });
  await new Promise((resolve) => server.listen(0, '127.0.0.1', resolve));
  port = server.address().port;

  try {
    await httpReq({
      port, method: 'POST', path: '/api/setup/admin',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ username: 'admin', password: 'AdminPassword#1', confirmPassword: 'AdminPassword#1' })
    });
    const login = await httpReq({
      port, method: 'POST', path: '/api/auth/login',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ username: 'admin', password: 'AdminPassword#1' })
    });
    const cookie = String(login.headers['set-cookie']).split(';')[0];
    const authHeaders = { Cookie: cookie, 'X-CSRF-Token': login.json.csrfToken, 'Content-Type': 'application/json' };

    const cust = await httpReq({
      port, method: 'POST', path: '/api/customers', headers: authHeaders,
      body: JSON.stringify({ customer_name: 'Epoxy Client', phone: '9876543210', state_code: '33' })
    });
    assert.equal(cust.status, 201);

    // 1. Preview endpoint
    const calcRes = await httpReq({
      port, method: 'POST', path: '/api/quotations/calculate-sqft', headers: authHeaders,
      body: JSON.stringify({
        measurements: [
          { section_name: 'Hall', unit_mode: 'decimal_ft', length_ft: '20', width_ft: '20' },
          { section_name: 'Room', unit_mode: 'ft_in', length_ft: '10', length_in: '6', width_ft: '10', width_in: '0' }
        ],
        material_estimates: [
          { material_name: 'Epoxy Primer', unit_code: 'LTR', coverage_sqft_per_unit: '100' }
        ]
      })
    });
    assert.equal(calcRes.status, 200);
    assert.equal(calcRes.json.total_area_milli_sqft, 505000);
    assert.equal(calcRes.json.material_estimates[0].estimated_qty_milli, 5050);

    // 2. Save quotation with measurements & materials
    const qCreate = await httpReq({
      port, method: 'POST', path: '/api/quotations', headers: authHeaders,
      body: JSON.stringify({
        customer_id: cust.json.customer.id,
        measurements: [
          { section_name: 'Hall', unit_mode: 'decimal_ft', length_ft: '20', width_ft: '20' },
          { section_name: 'Room', unit_mode: 'ft_in', length_ft: '10', length_in: '6', width_ft: '10', width_in: '0' }
        ],
        material_estimates: [
          { material_name: 'Epoxy Primer', unit_code: 'LTR', coverage_sqft_per_unit: '100' }
        ],
        items: [
          { item_name: 'Primer coating', unit_code: 'SQFT', quantity_milli: 505000, unit_price_paise: 1800, gst_rate_bps: 0 },
          { item_name: 'Labour', unit_code: 'JOB', quantity_milli: 1000, unit_price_paise: 500000, gst_rate_bps: 0 }
        ]
      })
    });
    assert.equal(qCreate.status, 201);
    const qId = qCreate.json.quotation.id;
    assert.equal(qCreate.json.quotation.total_area_milli_sqft, 505000);
    assert.equal(qCreate.json.measurements.length, 2);
    assert.equal(qCreate.json.material_estimates.length, 1);

    // 3. Reopen quotation and verify persisted measurements
    const qGet = await httpReq({ port, path: `/api/quotations/${qId}`, headers: { Cookie: cookie } });
    assert.equal(qGet.status, 200);
    assert.equal(qGet.json.measurements[1].length_display, '10 ft 6 in');
    assert.equal(qGet.json.measurements[1].area_milli_sqft, 105000);

    // 4. Edit quotation (remove Room, keep Hall -> 400 sqft)
    const qEdit = await httpReq({
      port, method: 'PUT', path: `/api/quotations/${qId}`, headers: authHeaders,
      body: JSON.stringify({
        customer_id: cust.json.customer.id,
        measurements: [
          { section_name: 'Hall', unit_mode: 'decimal_ft', length_ft: '20', width_ft: '20' }
        ],
        items: [
          { item_name: 'Primer coating', unit_code: 'SQFT', quantity_milli: 400000, unit_price_paise: 1800, gst_rate_bps: 0 }
        ]
      })
    });
    assert.equal(qEdit.status, 200);
    assert.equal(qEdit.json.quotation.total_area_milli_sqft, 400000);
    assert.equal(qEdit.json.measurements.length, 1);
    assert.equal(qEdit.json.quotation.total_paise, 720000);

    // 5. Convert quotation to invoice & verify snapshot
    const conv = await httpReq({
      port, method: 'POST', path: `/api/quotations/${qId}/convert`, headers: authHeaders
    });
    assert.equal(conv.status, 201);
    assert.equal(conv.json.invoice.total_paise, 720000);
    assert.equal(conv.json.items[0].item_name_snapshot, 'Primer coating');
    assert.equal(conv.json.items[0].quantity_milli, 400000);

    // 6. Business isolation: quotation belonging to another business cannot be read
    const otherBizId = crypto.randomUUID();
    const otherUserId = crypto.randomUUID();
    const now = new Date().toISOString();
    db.prepare("INSERT INTO businesses (id, business_name, business_type, gst_enabled, created_at, updated_at) VALUES (?, 'Other Biz', 'other', 0, ?, ?)").run(otherBizId, now, now);
    db.prepare("INSERT INTO users (id, business_id, username, password_hash, role, is_active, created_at, updated_at) VALUES (?, ?, 'other_admin', ?, 'admin', 1, ?, ?)").run(otherUserId, otherBizId, await hashPassword('OtherPass#1'), now, now);
    const otherLogin = await httpReq({
      port, method: 'POST', path: '/api/auth/login',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ username: 'other_admin', password: 'OtherPass#1' })
    });
    const otherCookie = String(otherLogin.headers['set-cookie']).split(';')[0];
    const crossRead = await httpReq({ port, path: `/api/quotations/${qId}`, headers: { Cookie: otherCookie } });
    assert.equal(crossRead.status, 404);
  } finally {
    await new Promise((resolve) => server.close(resolve));
    db.close();
    fs.rmSync(dir, { recursive: true, force: true });
  }
});
