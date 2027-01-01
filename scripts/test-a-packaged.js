'use strict';

const fs = require('node:fs');
const os = require('node:os');
const path = require('node:path');
const http = require('node:http');
const net = require('node:net');
const assert = require('node:assert/strict');
const { spawn, execFileSync } = require('node:child_process');

const rootDir = path.resolve(__dirname, '..');
const pkgSrc = path.join(rootDir, 'installer', 'package');

function copyDir(src, dst) {
  fs.mkdirSync(dst, { recursive: true });
  for (const entry of fs.readdirSync(src, { withFileTypes: true })) {
    const s = path.join(src, entry.name);
    const d = path.join(dst, entry.name);
    if (entry.isDirectory()) copyDir(s, d);
    else fs.copyFileSync(s, d);
  }
}

function getFreePort() {
  return new Promise((resolve, reject) => {
    const srv = net.createServer();
    srv.unref();
    srv.on('error', reject);
    srv.listen(0, '127.0.0.1', () => {
      const addr = srv.address();
      const port = typeof addr === 'object' && addr ? addr.port : 0;
      srv.close(() => resolve(port));
    });
  });
}

function httpReq({ port, method = 'GET', reqPath = '/', headers = {}, body = undefined }) {
  return new Promise((resolve, reject) => {
    const req = http.request(
      {
        hostname: '127.0.0.1',
        port,
        path: reqPath,
        method,
        headers: { Host: `127.0.0.1:${port}`, ...headers }
      },
      (res) => {
        const chunks = [];
        res.on('data', (c) => chunks.push(c));
        res.on('end', () => {
          const text = Buffer.concat(chunks).toString('utf8');
          let json = null;
          try {
            json = JSON.parse(text);
          } catch {
            /* html/non-json */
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

async function waitForHealth(port, timeoutMs = 12_000) {
  const start = Date.now();
  while (Date.now() - start < timeoutMs) {
    try {
      const res = await httpReq({ port, reqPath: '/api/health' });
      if (res.status === 200) return res;
    } catch {
      // retry
    }
    await new Promise((r) => setTimeout(r, 200));
  }
  throw new Error('Timed out waiting for packaged backend health check');
}

async function main() {
  console.log('=== TEST A: PACKAGED FILES WITHOUT INSTALLATION (SAC ON) ===');
  const tmpRoot = fs.mkdtempSync(path.join(os.tmpdir(), 'arvika-test-a-'));
  const copyDst = path.join(tmpRoot, 'app');
  const localAppDataDir = path.join(tmpRoot, 'localappdata');
  const expectedDataDir = path.join(localAppDataDir, 'ARVIKA', 'data');
  fs.mkdirSync(localAppDataDir, { recursive: true });

  copyDir(pkgSrc, copyDst);
  const bundledNode = path.join(copyDst, 'runtime', 'node.exe');
  const bundledServer = path.join(copyDst, 'backend', 'dist', 'server.js');
  const bundledStatic = path.join(copyDst, 'frontend', 'dist');

  assert.ok(fs.existsSync(bundledNode), 'Bundled node.exe missing');
  assert.ok(fs.existsSync(bundledServer), 'Bundled server.js missing');
  assert.ok(fs.existsSync(path.join(bundledStatic, 'index.html')), 'Bundled index.html missing');

  // 1. Verify bundled node.exe is v24.24.0 LTS and loads better-sqlite3
  const nodeVersion = execFileSync(bundledNode, ['-p', 'process.version'], { encoding: 'utf8' }).trim();
  assert.equal(nodeVersion, 'v24.24.0', `Expected bundled Node v24.24.0, got ${nodeVersion}`);
  const sqliteCheck = execFileSync(
    bundledNode,
    [
      '-e',
      "const D = require('./backend/node_modules/better-sqlite3'); const db = new D(':memory:'); console.log(db.prepare('SELECT 1 AS ok').get().ok); db.close();"
    ],
    { cwd: copyDst, encoding: 'utf8' }
  ).trim();
  assert.equal(sqliteCheck, '1', 'Bundled better-sqlite3 failed to load on v24.24.0');
  console.log('[PASS] Bundled runtime verified as Node v24.24.0 LTS with better-sqlite3');

  const testPort = await getFreePort();
  const childEnv = { ...process.env };
  delete childEnv.ARVIKA_DATA_DIR;
  childEnv.LOCALAPPDATA = localAppDataDir;
  childEnv.ARVIKA_PORT = String(testPort);
  childEnv.ARVIKA_STATIC_DIR = bundledStatic;
  childEnv.ARVIKA_OPEN_BROWSER = '0';

  const child = spawn(bundledNode, [bundledServer], {
    cwd: copyDst,
    env: childEnv,
    stdio: ['ignore', 'pipe', 'pipe']
  });

  let stdout = '';
  let stderr = '';
  child.stdout.on('data', (d) => {
    stdout += d.toString();
  });
  child.stderr.on('data', (d) => {
    stderr += d.toString();
  });

  const exitPromise = new Promise((resolve) => child.on('exit', (code) => resolve(code)));

  try {
    const health = await waitForHealth(testPort);
    console.log('[PASS] Packaged server started & /api/health responded 200:', JSON.stringify(health.json));

    const html = await httpReq({ port: testPort, reqPath: '/' });
    assert.equal(html.status, 200);
    assert.match(html.text, /ARVIKA Business Management Software/);
    console.log('[PASS] Bundled frontend served from same origin (127.0.0.1:' + testPort + ')');

    // Public branding before auth
    const pubBrand = await httpReq({ port: testPort, reqPath: '/api/branding/public' });
    assert.equal(pubBrand.status, 200);
    assert.ok(pubBrand.json.branding);
    console.log('[PASS] /api/branding/public responded 200');

    // Setup & Login
    const setup = await httpReq({
      port: testPort,
      method: 'POST',
      reqPath: '/api/setup/admin',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        username: 'testa_admin',
        password: 'TestAPassword#2026',
        confirmPassword: 'TestAPassword#2026'
      })
    });
    assert.equal(setup.status, 201);

    const login = await httpReq({
      port: testPort,
      method: 'POST',
      reqPath: '/api/auth/login',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ username: 'testa_admin', password: 'TestAPassword#2026' })
    });
    assert.equal(login.status, 200);
    const cookie = String(login.headers['set-cookie']).split(';')[0];
    const csrf = login.json.csrfToken;
    const authHeaders = { Cookie: cookie, 'X-CSRF-Token': csrf, 'Content-Type': 'application/json' };
    console.log('[PASS] Auth setup & login succeeded with HttpOnly cookie + CSRF token');

    // Branding authenticated GET
    const brand = await httpReq({ port: testPort, reqPath: '/api/branding', headers: { Cookie: cookie } });
    assert.equal(brand.status, 200);

    // Business GST setup (Karnataka 29)
    const bizRes = await httpReq({
      port: testPort,
      method: 'PUT',
      reqPath: '/api/business',
      headers: authHeaders,
      body: JSON.stringify({
        business_name: 'ARVIKA Resin & Design',
        gst_enabled: true,
        gstin: '29ABCDE1234F1Z5',
        state_code: '29'
      })
    });
    assert.equal(bizRes.status, 200);

    // Customers & Suppliers
    const cust = await httpReq({
      port: testPort,
      method: 'POST',
      reqPath: '/api/customers',
      headers: authHeaders,
      body: JSON.stringify({ customer_name: 'Test A Client', phone: '9876543210', state_code: '33' })
    });
    assert.equal(cust.status, 201);
    const custId = cust.json.customer.id;

    const sup = await httpReq({
      port: testPort,
      method: 'POST',
      reqPath: '/api/suppliers',
      headers: authHeaders,
      body: JSON.stringify({ supplier_name: 'Resin Supplier', phone: '9876500000' })
    });
    assert.equal(sup.status, 201);

    // Categories, Units & Items
    const cat = await httpReq({
      port: testPort,
      method: 'POST',
      reqPath: '/api/categories',
      headers: authHeaders,
      body: JSON.stringify({ name: 'Epoxy Flooring' })
    });
    assert.equal(cat.status, 201);

    const unitsRes = await httpReq({ port: testPort, reqPath: '/api/units', headers: { Cookie: cookie } });
    assert.equal(unitsRes.status, 200);
    const sqftUnit = unitsRes.json.units.find((u) => u.code === 'SQFT');
    assert.ok(sqftUnit, 'Default SQFT unit missing');

    const item = await httpReq({
      port: testPort,
      method: 'POST',
      reqPath: '/api/items',
      headers: authHeaders,
      body: JSON.stringify({
        item_type: 'service',
        name: 'Epoxy Coating',
        category_id: cat.json.category.id,
        unit_id: sqftUnit.id,
        unit_price_paise: 10000,
        gst_rate_bps: 1800
      })
    });
    assert.equal(item.status, 201);
    console.log('[PASS] Branding, Customers, Suppliers, Categories, Units, Items verified');

    // Sqft Calculator (710 sqft case + GST + discount)
    const sqftCalc = await httpReq({
      port: testPort,
      method: 'POST',
      reqPath: '/api/quotations/calculate-sqft',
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
    assert.equal(sqftCalc.status, 200);
    assert.equal(sqftCalc.json.total_area_milli_sqft, 710000);
    assert.equal(sqftCalc.json.pricing.taxable_paise, 7000000);
    assert.equal(sqftCalc.json.pricing.igst_paise, 1260000);
    assert.equal(sqftCalc.json.pricing.total_paise, 8260000);
    console.log('[PASS] Standalone Sqft Calculator (710 sqft + GST + discount) verified');

    // Quotation create -> Convert to Invoice -> Payment -> Reports
    const qCreate = await httpReq({
      port: testPort,
      method: 'POST',
      reqPath: '/api/quotations',
      headers: authHeaders,
      body: JSON.stringify({
        customer_id: custId,
        discount_paise: 100000,
        measurements: sqftCalc.json.measurements.map((m) => ({
          section_name: m.section_name,
          unit_mode: 'decimal_ft',
          length_ft: String(m.length_milli_in / 12000),
          width_ft: String(m.width_milli_in / 12000)
        })),
        items: [
          {
            item_id: item.json.item.id,
            item_name: 'Epoxy Coating',
            unit_code: 'SQFT',
            quantity_milli: 710000,
            unit_price_paise: 10000,
            gst_rate_bps: 1800
          }
        ]
      })
    });
    assert.equal(qCreate.status, 201);
    assert.equal(qCreate.json.quotation.total_paise, 8260000);

    const invConv = await httpReq({
      port: testPort,
      method: 'POST',
      reqPath: `/api/quotations/${qCreate.json.quotation.id}/convert`,
      headers: authHeaders
    });
    assert.equal(invConv.status, 201);
    assert.equal(invConv.json.invoice.total_paise, 8260000);

    const pay = await httpReq({
      port: testPort,
      method: 'POST',
      reqPath: '/api/payments',
      headers: authHeaders,
      body: JSON.stringify({
        invoice_id: invConv.json.invoice.id,
        amount_paise: 260000,
        payment_mode: 'upi'
      })
    });
    assert.equal(pay.status, 201);
    assert.equal(pay.json.invoice.status, 'partial');
    assert.equal(pay.json.invoice.balance_due_paise, 8000000);

    const salesRep = await httpReq({ port: testPort, reqPath: '/api/reports/sales', headers: { Cookie: cookie } });
    assert.equal(salesRep.status, 200);
    assert.equal(salesRep.json.summary.total_paise, 8260000);
    assert.equal(salesRep.json.summary.paid_paise, 260000);
    console.log('[PASS] Quotation -> Convert to Invoice -> Payment -> Reports verified');

    // Online Backup & Restore (with active session continuity)
    const bkp = await httpReq({
      port: testPort,
      method: 'POST',
      reqPath: '/api/backup',
      headers: authHeaders
    });
    assert.equal(bkp.status, 201);
    assert.equal(bkp.json.backup.integrityCheck, 'ok');

    // Mutate after backup
    const extraCust = await httpReq({
      port: testPort,
      method: 'POST',
      reqPath: '/api/customers',
      headers: authHeaders,
      body: JSON.stringify({ customer_name: 'Post Backup Customer' })
    });
    assert.equal(extraCust.status, 201);

    const restore = await httpReq({
      port: testPort,
      method: 'POST',
      reqPath: '/api/backup/restore',
      headers: authHeaders,
      body: JSON.stringify({ filename: bkp.json.backup.filename })
    });
    assert.equal(restore.status, 200);
    assert.equal(restore.json.requiresRelogin, false);

    // Subsequent authenticated call must succeed seamlessly
    const postRestoreCusts = await httpReq({
      port: testPort,
      reqPath: '/api/customers',
      headers: { Cookie: cookie }
    });
    assert.equal(postRestoreCusts.status, 200);
    assert.equal(postRestoreCusts.json.customers.length, 1);
    console.log('[PASS] Online Backup & Restore + active session continuity verified');

    // Graceful shutdown
    const shutdown = await httpReq({
      port: testPort,
      method: 'POST',
      reqPath: '/api/app/shutdown',
      headers: authHeaders
    });
    assert.equal(shutdown.status, 200);

    const exitCode = await exitPromise;
    assert.equal(exitCode, 0, `Expected exit code 0, got ${exitCode}`);
    console.log('[PASS] Graceful shutdown exited with code 0');

    assert.ok(fs.existsSync(path.join(expectedDataDir, 'arvika.db')), 'SQLite DB missing from LOCALAPPDATA data dir');
    assert.equal(fs.existsSync(path.join(copyDst, 'arvika.db')), false, 'DB must not reside in install dir');
    console.log('[PASS] Database stored outside packaged install dir under isolated LOCALAPPDATA');

    console.log('\nTEST A SUMMARY: ALL CHECKS PASSED (SAC ON)');
  } catch (err) {
    console.error('[FAIL] Test A failed:', err.message);
    console.error('STDOUT:', stdout);
    console.error('STDERR:', stderr);
    child.kill();
    process.exitCode = 1;
  } finally {
    fs.rmSync(tmpRoot, { recursive: true, force: true });
  }
}

main();
