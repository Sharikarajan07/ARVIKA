'use strict';

const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const os = require('node:os');
const http = require('node:http');

const { openDatabase, runIntegrityCheck } = require('../backend/dist/database/connection');
const { runMigrations } = require('../backend/dist/database/migrations');
const { calculateMeasurements, calculateMaterialEstimates } = require('../backend/dist/domain/sqft');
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

test('Phase 2 E2E Module Suite: Validation, Interstate GST, Invoice Edit, Quotations, Payments, Reports & Persistence', async () => {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'arvika-p2-'));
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
      setDb: (n) => { db = n; },
      paths: { dataDir: dir, dbPath, backupsDir, logosDir, lockFilePath: path.join(dir, 'arvika.lock') },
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
    // Setup & Auth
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

    // A. Validation checks across Business, Customer, Supplier, Items
    assert.equal((await httpReq({
      port, method: 'POST', path: '/api/customers', headers: authHeaders,
      body: JSON.stringify({ customer_name: 'Bad GST Cust', gstin: 'INVALID123' })
    })).status, 400);

    assert.equal((await httpReq({
      port, method: 'POST', path: '/api/customers', headers: authHeaders,
      body: JSON.stringify({ customer_name: 'Bad Phone Cust', phone: 'not-a-phone' })
    })).status, 400);

    assert.equal((await httpReq({
      port, method: 'POST', path: '/api/suppliers', headers: authHeaders,
      body: JSON.stringify({ supplier_name: 'Bad Email Sup', email: 'not-an-email' })
    })).status, 400);

    assert.equal((await httpReq({
      port, method: 'POST', path: '/api/items', headers: authHeaders,
      body: JSON.stringify({ item_type: 'service', name: 'Bad FK', unit_price_paise: 1000, category_id: 'nonexistent-cat' })
    })).status, 400);

    // Enable GST with GSTIN starting with '29' and state_code intentionally null to test GSTIN prefix derivation
    const bizRes = await httpReq({
      port, method: 'PUT', path: '/api/business', headers: authHeaders,
      body: JSON.stringify({
        business_name: 'ARVIKA Resin & Design',
        gst_enabled: true,
        gstin: '29ABCDE1234F1Z5',
        state_code: '',
        pincode: '600019',
        phone: '9876543210'
      })
    });
    assert.equal(bizRes.status, 200);

    // Create Customer in Tamil Nadu ('33' via GSTIN prefix only)
    const cust = await httpReq({
      port, method: 'POST', path: '/api/customers', headers: authHeaders,
      body: JSON.stringify({
        customer_name: 'Chennai Studio',
        phone: '+91 98400 12345',
        email: 'studio@example.com',
        gstin: '33AAACK8811M1Z4'
      })
    });
    assert.equal(cust.status, 201);

    // B. SqftCalculator edge cases (large values + fractional decimals + multiple rooms)
    const largeCalc = calculateMeasurements([
      { section_name: 'Warehouse Floor', unit_mode: 'decimal_ft', length_ft: '250.5', width_ft: '120.25' },
      { section_name: 'Mezzanine', unit_mode: 'ft_in', length_ft: '40', length_in: '6', width_ft: '20', width_in: '0' }
    ]);
    // 250.5 * 120.25 = 30122.625 sqft; 40.5 * 20 = 810.000 sqft -> Total 30932.625 sqft
    assert.equal(largeCalc.total_area_milli_sqft, 30932625);
    const mats = calculateMaterialEstimates(largeCalc.total_area_milli_sqft, [
      { material_name: 'Resin Base', unit_code: 'KG', coverage_sqft_per_unit: '25' }
    ]);
    assert.equal(mats[0].estimated_qty_milli, 1237305);

    // C. Quotation creation (Draft -> Sent -> Edit -> Convert once; verify IGST derived from 29 vs 33)
    const qCreate = await httpReq({
      port, method: 'POST', path: '/api/quotations', headers: authHeaders,
      body: JSON.stringify({
        customer_id: cust.json.customer.id,
        issue_date: '2026-12-01',
        measurements: [
          { section_name: 'Hall', unit_mode: 'decimal_ft', length_ft: '20', width_ft: '20' },
          { section_name: 'Room', unit_mode: 'ft_in', length_ft: '10', length_in: '6', width_ft: '10', width_in: '0' }
        ],
        items: [
          { item_name: 'Primer coating', unit_code: 'SQFT', quantity_milli: 505000, unit_price_paise: 2000, gst_rate_bps: 1800 }
        ]
      })
    });
    assert.equal(qCreate.status, 201);
    assert.equal(qCreate.json.quotation.status, 'draft');
    assert.equal(qCreate.json.quotation.is_interstate, 1);
    assert.equal(qCreate.json.quotation.igst_paise, 181800);
    assert.equal(qCreate.json.quotation.total_paise, 1191800);

    // Mark Sent
    const qSent = await httpReq({
      port, method: 'POST', path: `/api/quotations/${qCreate.json.quotation.id}/status`,
      headers: authHeaders, body: JSON.stringify({ status: 'sent' })
    });
    assert.equal(qSent.status, 200);
    assert.equal(qSent.json.quotation.status, 'sent');

    // Convert to Invoice
    const conv1 = await httpReq({
      port, method: 'POST', path: `/api/quotations/${qCreate.json.quotation.id}/convert`, headers: authHeaders
    });
    assert.equal(conv1.status, 201);
    const invId = conv1.json.invoice.id;

    // Prevent duplicate conversion
    const conv2 = await httpReq({
      port, method: 'POST', path: `/api/quotations/${qCreate.json.quotation.id}/convert`, headers: authHeaders
    });
    assert.equal(conv2.status, 409);

    // D. Edit Unpaid Invoice before payments
    const invEdit = await httpReq({
      port, method: 'PUT', path: `/api/invoices/${invId}`, headers: authHeaders,
      body: JSON.stringify({
        customer_id: cust.json.customer.id,
        invoice_date: '2026-12-05',
        notes: 'Updated site delivery schedule',
        discount_paise: 0,
        items: [
          { item_name: 'Primer coating + Top coat', unit_code: 'SQFT', quantity_milli: 505000, unit_price_paise: 3000, gst_rate_bps: 1800 }
        ]
      })
    });
    assert.equal(invEdit.status, 200);
    assert.equal(invEdit.json.invoice.subtotal_paise, 1515000);
    assert.equal(invEdit.json.invoice.igst_paise, 272700);
    assert.equal(invEdit.json.invoice.total_paise, 1787700);
    assert.equal(invEdit.json.invoice.balance_due_paise, 1787700);

    // Record partial payment -> Editing invoice afterwards must be rejected (409)
    const pay1 = await httpReq({
      port, method: 'POST', path: '/api/payments', headers: authHeaders,
      body: JSON.stringify({
        invoice_id: invId,
        amount_paise: 500000,
        payment_mode: 'upi',
        payment_date: '2026-12-06',
        reference_number: 'UPI-1001'
      })
    });
    assert.equal(pay1.status, 201);
    assert.equal(pay1.json.invoice.status, 'partial');

    const editAfterPay = await httpReq({
      port, method: 'PUT', path: `/api/invoices/${invId}`, headers: authHeaders,
      body: JSON.stringify({
        customer_id: cust.json.customer.id,
        invoice_date: '2026-12-05',
        items: [{ item_name: 'Locked', unit_code: 'SQFT', quantity_milli: 1000, unit_price_paise: 1000, gst_rate_bps: 0 }]
      })
    });
    assert.equal(editAfterPay.status, 409);

    // E. Sales, Payment & Outstanding Reports + invalid date validation
    assert.equal((await httpReq({
      port, path: '/api/reports/sales?from=2026-12-31&to=2026-12-01', headers: { Cookie: cookie }
    })).status, 400);

    const rep = await httpReq({
      port, path: '/api/reports/sales?from=2026-12-01&to=2026-12-31', headers: { Cookie: cookie }
    });
    assert.equal(rep.status, 200);
    assert.equal(rep.json.summary.total_paise, 1787700);
    assert.equal(rep.json.summary.paid_paise, 500000);
    assert.equal(rep.json.summary.balance_paise, 1287700);
    assert.equal(rep.json.payments.length, 1);
    assert.equal(rep.json.payment_summary.total_collected_paise, 500000);
    assert.equal(rep.json.outstanding_invoices.length, 1);
    assert.equal(rep.json.outstanding_invoices[0].balance_due_paise, 1287700);

    // F. Database Restart Persistence & Integrity Verification
    db.close();
    db = openDatabase(dbPath);
    assert.equal(runIntegrityCheck(db).ok, true);
    const invAfterRestart = await httpReq({ port, path: `/api/invoices/${invId}`, headers: { Cookie: cookie } });
    assert.equal(invAfterRestart.status, 200);
    assert.equal(invAfterRestart.json.invoice.total_paise, 1787700);
    assert.equal(invAfterRestart.json.invoice.balance_due_paise, 1287700);
  } finally {
    await new Promise((resolve) => server.close(resolve));
    try { db.close(); } catch { /* ignore */ }
    fs.rmSync(dir, { recursive: true, force: true });
  }
});
