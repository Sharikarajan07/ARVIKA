'use strict';

const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const os = require('node:os');
const http = require('node:http');

const { openDatabase } = require('../backend/dist/database/connection');
const { runMigrations } = require('../backend/dist/database/migrations');
const { calculateDocumentTotals, formatPaiseToDecimal, parseRupeesToPaise } = require('../backend/dist/domain/money');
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

test('Money & GST engine: integer paise, disabled GST, intra-state CGST/SGST odd paisa, inter-state IGST', () => {
  assert.equal(parseRupeesToPaise('125.50'), 12550);
  assert.equal(parseRupeesToPaise('99'), 9900);
  assert.equal(formatPaiseToDecimal(12550), '125.50');

  // GST disabled -> strictly 0 GST even when item has 18% rate
  const noGst = calculateDocumentTotals({
    items: [{ item_name: 'Resin Art', quantity_milli: 2000, unit_price_paise: 150000, gst_rate_bps: 1800 }],
    gstEnabled: false,
    businessGstin: null,
    businessStateCode: '33',
    customerStateCode: '33'
  });
  assert.equal(noGst.gst_applied, false);
  assert.equal(noGst.subtotal_paise, 300000);
  assert.equal(noGst.cgst_paise, 0);
  assert.equal(noGst.sgst_paise, 0);
  assert.equal(noGst.igst_paise, 0);
  assert.equal(noGst.total_paise, 300000);

  // Intra-state GST enabled with odd tax paisa (10001 paise * 5% = 500.05 -> 500; 101 * 5% = 5.05 -> 5 -> 2 + 3)
  const intraOdd = calculateDocumentTotals({
    items: [{ item_name: 'Coaster', quantity_milli: 1000, unit_price_paise: 101, gst_rate_bps: 500 }],
    gstEnabled: true,
    businessGstin: '33AAAAA0000A1Z5',
    businessStateCode: '33',
    customerStateCode: '33'
  });
  assert.equal(intraOdd.gst_applied, true);
  assert.equal(intraOdd.is_interstate, false);
  assert.equal(intraOdd.cgst_paise + intraOdd.sgst_paise, 5);
  assert.equal(intraOdd.igst_paise, 0);
  assert.equal(intraOdd.total_paise, 106);

  // Inter-state GST enabled -> full IGST, CGST=0, SGST=0
  const inter = calculateDocumentTotals({
    items: [{ item_name: 'Table', quantity_milli: 1500, unit_price_paise: 100000, gst_rate_bps: 1800 }],
    gstEnabled: true,
    businessGstin: '33AAAAA0000A1Z5',
    businessStateCode: '33',
    customerStateCode: '29'
  });
  assert.equal(inter.gst_applied, true);
  assert.equal(inter.is_interstate, true);
  assert.equal(inter.taxable_paise, 150000);
  assert.equal(inter.cgst_paise, 0);
  assert.equal(inter.sgst_paise, 0);
  assert.equal(inter.igst_paise, 27000);
  assert.equal(inter.total_paise, 177000);
});

test('Phase 1 API: business/GST rules, catalog, quotation->invoice snapshot, payments, reports, audit', async () => {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'arvika-p1-'));
  const dbPath = path.join(dir, 'arvika.db');
  const backupsDir = path.join(dir, 'backups');
  fs.mkdirSync(backupsDir, { recursive: true });
  let db = openDatabase(dbPath);
  const mig = runMigrations(db);
  assert.ok(mig.applied.includes('001_initial_schema'));
  assert.ok(mig.applied.includes('002_phase1_schema'));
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
    // Unauthenticated check on Phase 1 endpoints
    assert.equal((await httpReq({ port, path: '/api/business' })).status, 401);
    assert.equal((await httpReq({ port, path: '/api/suppliers' })).status, 401);
    assert.equal((await httpReq({ port, path: '/api/invoices' })).status, 401);

    // Setup & Login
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
    const csrf = login.json.csrfToken;
    const authHeaders = { Cookie: cookie, 'X-CSRF-Token': csrf, 'Content-Type': 'application/json' };

    // Missing CSRF check on Phase 1 mutation
    assert.equal((await httpReq({
      port, method: 'POST', path: '/api/categories',
      headers: { Cookie: cookie, 'Content-Type': 'application/json' },
      body: JSON.stringify({ name: 'Resin' })
    })).status, 403);

    // Reject enabling GST without GSTIN
    const badGst = await httpReq({
      port, method: 'PUT', path: '/api/business', headers: authHeaders,
      body: JSON.stringify({ business_name: 'ARVIKA Resin & Design', gst_enabled: true, gstin: '' })
    });
    assert.equal(badGst.status, 400);

    // Default units seeded
    const units = await httpReq({ port, path: '/api/units', headers: { Cookie: cookie } });
    assert.ok(units.json.units.length >= 8);

    // Create category, supplier, customer, item
    const cat = await httpReq({ port, method: 'POST', path: '/api/categories', headers: authHeaders, body: JSON.stringify({ name: 'Resin Decor' }) });
    assert.equal(cat.status, 201);

    const sup = await httpReq({ port, method: 'POST', path: '/api/suppliers', headers: authHeaders, body: JSON.stringify({ supplier_name: 'Epoxy Supply Co', phone: '9876543210' }) });
    assert.equal(sup.status, 201);

    const cust = await httpReq({ port, method: 'POST', path: '/api/customers', headers: authHeaders, body: JSON.stringify({ customer_name: 'Original Name', phone: '9000000000', state_code: '33' }) });
    assert.equal(cust.status, 201);

    const item = await httpReq({
      port, method: 'POST', path: '/api/items', headers: authHeaders,
      body: JSON.stringify({
        item_type: 'product', name: 'River Table', category_id: cat.json.category.id,
        unit_id: units.json.units[0].id, unit_price_paise: 1000000, gst_rate_bps: 1800
      })
    });
    assert.equal(item.status, 201);

    // Quotation created while GST disabled -> 0 GST
    const qtn = await httpReq({
      port, method: 'POST', path: '/api/quotations', headers: authHeaders,
      body: JSON.stringify({
        customer_id: cust.json.customer.id,
        items: [{ item_id: item.json.item.id, item_name: 'River Table', quantity_milli: 1000, unit_price_paise: 1000000, gst_rate_bps: 1800 }]
      })
    });
    assert.equal(qtn.status, 201);
    assert.equal(qtn.json.quotation.gst_enabled_snapshot, 0);
    assert.equal(qtn.json.quotation.total_paise, 1000000);

    // Convert quotation -> invoice
    const conv = await httpReq({ port, method: 'POST', path: `/api/quotations/${qtn.json.quotation.id}/convert`, headers: authHeaders });
    assert.equal(conv.status, 201);
    const invId = conv.json.invoice.id;
    assert.equal(conv.json.invoice.status, 'unpaid');
    assert.equal(conv.json.invoice.balance_due_paise, 1000000);

    // Historical snapshot preservation: mutate customer name after invoice
    await httpReq({
      port, method: 'PUT', path: `/api/customers/${cust.json.customer.id}`, headers: authHeaders,
      body: JSON.stringify({ customer_name: 'Renamed Customer' })
    });
    const invDetail = await httpReq({ port, path: `/api/invoices/${invId}`, headers: { Cookie: cookie } });
    assert.equal(invDetail.json.invoice.customer_name_snapshot, 'Original Name');

    // Payments: partial -> paid, overpayment rejected, cancel blocked when paid
    const overPay = await httpReq({
      port, method: 'POST', path: '/api/payments', headers: authHeaders,
      body: JSON.stringify({ invoice_id: invId, amount_paise: 1000001, payment_mode: 'upi' })
    });
    assert.equal(overPay.status, 400);

    const partPay = await httpReq({
      port, method: 'POST', path: '/api/payments', headers: authHeaders,
      body: JSON.stringify({ invoice_id: invId, amount_paise: 400000, payment_mode: 'upi' })
    });
    assert.equal(partPay.status, 201);
    assert.equal(partPay.json.invoice.status, 'partial');
    assert.equal(partPay.json.invoice.balance_due_paise, 600000);

    const cancelBlocked = await httpReq({ port, method: 'POST', path: `/api/invoices/${invId}/cancel`, headers: authHeaders });
    assert.equal(cancelBlocked.status, 409);

    const fullPay = await httpReq({
      port, method: 'POST', path: '/api/payments', headers: authHeaders,
      body: JSON.stringify({ invoice_id: invId, amount_paise: 600000, payment_mode: 'cash' })
    });
    assert.equal(fullPay.status, 201);
    assert.equal(fullPay.json.invoice.status, 'paid');
    assert.equal(fullPay.json.invoice.balance_due_paise, 0);

    // Deleting a payment recalculates back to partial
    await httpReq({ port, method: 'DELETE', path: `/api/payments/${fullPay.json.payment.id}`, headers: authHeaders });
    const afterDel = await httpReq({ port, path: `/api/invoices/${invId}`, headers: { Cookie: cookie } });
    assert.equal(afterDel.json.invoice.status, 'partial');
    assert.equal(afterDel.json.invoice.balance_due_paise, 600000);

    // Dashboard & sales report accuracy
    const dash = await httpReq({ port, path: '/api/reports/dashboard', headers: { Cookie: cookie } });
    assert.equal(dash.json.sales.total_sales_paise, 1000000);
    assert.equal(dash.json.sales.total_collected_paise, 400000);
    assert.equal(dash.json.sales.total_pending_paise, 600000);

    const logs = await httpReq({ port, path: '/api/audit-logs', headers: { Cookie: cookie } });
    assert.ok(logs.json.logs.length >= 3);
  } finally {
    await new Promise((resolve) => server.close(resolve));
    db.close();
    fs.rmSync(dir, { recursive: true, force: true });
  }
});
