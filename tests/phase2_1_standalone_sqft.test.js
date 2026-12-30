'use strict';

const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const os = require('node:os');
const http = require('node:http');

const { openDatabase } = require('../backend/dist/database/connection');
const { runMigrations } = require('../backend/dist/database/migrations');
const { calculateMeasurements } = require('../backend/dist/domain/sqft');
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

test('Phase 2.1 Shared Sqft Engine: quantities, decimals, ft+in, invalid values & large areas', () => {
  // 1. Multiple rooms with quantities: Area = Length * Width * Qty
  const multiQty = calculateMeasurements([
    { section_name: 'Bedroom', unit_mode: 'decimal_ft', length_ft: '12.5', width_ft: '10', quantity: '3' },
    { section_name: 'Utility', unit_mode: 'ft_in', length_ft: '10', length_in: '6', width_ft: '8', width_in: '0', quantity: '2' }
  ]);
  // 12.5 * 10 * 3 = 375 sqft; 10.5 * 8 * 2 = 168 sqft -> Total = 543 sqft
  assert.equal(multiQty.sections[0].quantity_milli, 3000);
  assert.equal(multiQty.sections[0].area_milli_sqft, 375000);
  assert.equal(multiQty.sections[1].quantity_milli, 2000);
  assert.equal(multiQty.sections[1].area_milli_sqft, 168000);
  assert.equal(multiQty.total_area_milli_sqft, 543000);

  // 2. Large measurements with quantity: 250.5 * 120.25 * 2 = 60245.250 sqft
  const large = calculateMeasurements([
    { section_name: 'Warehouse Bay', unit_mode: 'decimal_ft', length_ft: '250.5', width_ft: '120.25', quantity: '2' }
  ]);
  assert.equal(large.total_area_milli_sqft, 60245250);

  // 3. Invalid & zero quantities rejected
  assert.throws(
    () => calculateMeasurements([{ section_name: 'ZeroQty', unit_mode: 'decimal_ft', length_ft: '10', width_ft: '10', quantity: '0' }]),
    /greater than 0/
  );
  assert.throws(
    () => calculateMeasurements([{ section_name: 'NegQty', unit_mode: 'decimal_ft', length_ft: '10', width_ft: '10', quantity: '-2' }]),
    /non-negative/
  );
});

test('Phase 2.1 Standalone Sqft API + Quotation Integration: pricing, zero DB side effects & quotation quantity persistence', async () => {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'arvika-p21-'));
  const dbPath = path.join(dir, 'arvika.db');
  const backupsDir = path.join(dir, 'backups');
  fs.mkdirSync(backupsDir, { recursive: true });
  let db = openDatabase(dbPath);
  const mig = runMigrations(db);
  assert.ok(mig.applied.includes('005_measurement_quantity'));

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

    // 1. Standalone estimate with rate, discount & intra-state GST (18%)
    const estIntra = await httpReq({
      port, method: 'POST', path: '/api/quotations/calculate-sqft', headers: authHeaders,
      body: JSON.stringify({
        measurements: [
          { section_name: 'Bedroom', unit_mode: 'decimal_ft', length_ft: '10', width_ft: '10', quantity: '2' }
        ],
        pricing: {
          rate_per_sqft_paise: 10000, // ₹100/sqft => ₹20,000.00 subtotal
          discount_paise: 200000,     // ₹2,000.00 discount => ₹18,000.00 taxable
          apply_gst: true,
          gst_rate_bps: 1800,
          is_interstate: false
        }
      })
    });
    assert.equal(estIntra.status, 200);
    assert.equal(estIntra.json.total_area_milli_sqft, 200000);
    assert.equal(estIntra.json.pricing.subtotal_paise, 2000000);
    assert.equal(estIntra.json.pricing.discount_paise, 200000);
    assert.equal(estIntra.json.pricing.taxable_paise, 1800000);
    assert.equal(estIntra.json.pricing.cgst_paise, 162000);
    assert.equal(estIntra.json.pricing.sgst_paise, 162000);
    assert.equal(estIntra.json.pricing.igst_paise, 0);
    assert.equal(estIntra.json.pricing.total_paise, 2124000);

    // 2. Standalone estimate with inter-state GST & GST disabled
    const estInter = await httpReq({
      port, method: 'POST', path: '/api/quotations/calculate-sqft', headers: authHeaders,
      body: JSON.stringify({
        measurements: [
          { section_name: 'Showroom', unit_mode: 'ft_in', length_ft: '10', length_in: '6', width_ft: '10', width_in: '0', quantity: '1' }
        ],
        pricing: {
          rate_per_sqft_paise: 10000,
          discount_paise: 0,
          apply_gst: true,
          gst_rate_bps: 1800,
          is_interstate: true
        }
      })
    });
    assert.equal(estInter.status, 200);
    assert.equal(estInter.json.pricing.taxable_paise, 1050000);
    assert.equal(estInter.json.pricing.igst_paise, 189000);
    assert.equal(estInter.json.pricing.total_paise, 1239000);

    // Reject discount exceeding estimated amount
    const badDisc = await httpReq({
      port, method: 'POST', path: '/api/quotations/calculate-sqft', headers: authHeaders,
      body: JSON.stringify({
        measurements: [{ section_name: 'Hall', unit_mode: 'decimal_ft', length_ft: '10', width_ft: '10', quantity: '1' }],
        pricing: { rate_per_sqft_paise: 1000, discount_paise: 999999, apply_gst: false, gst_rate_bps: 0 }
      })
    });
    assert.equal(badDisc.status, 400);

    // Verify ZERO quotations or invoices were automatically written by standalone calculations!
    const qListBefore = await httpReq({ port, path: '/api/quotations', headers: { Cookie: cookie } });
    const invListBefore = await httpReq({ port, path: '/api/invoices', headers: { Cookie: cookie } });
    assert.equal(qListBefore.json.quotations.length, 0);
    assert.equal(invListBefore.json.invoices.length, 0);

    // 3. Handoff into Quotation saves & reloads quantity_milli cleanly
    const qSaved = await httpReq({
      port, method: 'POST', path: '/api/quotations', headers: authHeaders,
      body: JSON.stringify({
        measurements: [
          { section_name: 'Guest Suite', unit_mode: 'decimal_ft', length_ft: '15', width_ft: '10', quantity: '2' }
        ],
        items: [
          { item_name: 'Epoxy Base Coat', unit_code: 'SQFT', quantity_milli: 300000, unit_price_paise: 5000, gst_rate_bps: 0 }
        ]
      })
    });
    assert.equal(qSaved.status, 201);
    assert.equal(qSaved.json.quotation.total_area_milli_sqft, 300000);
    assert.equal(qSaved.json.measurements[0].quantity_milli, 2000);

    const qReload = await httpReq({ port, path: `/api/quotations/${qSaved.json.quotation.id}`, headers: { Cookie: cookie } });
    assert.equal(qReload.status, 200);
    assert.equal(qReload.json.measurements[0].quantity_milli, 2000);
    assert.equal(qReload.json.measurements[0].area_milli_sqft, 300000);
  } finally {
    await new Promise((resolve) => server.close(resolve));
    db.close();
    fs.rmSync(dir, { recursive: true, force: true });
  }
});
