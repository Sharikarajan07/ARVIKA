'use strict';

const fs = require('node:fs');
const path = require('node:path');
const http = require('node:http');
const assert = require('node:assert/strict');
const { spawn } = require('node:child_process');

const rootDir = path.resolve(__dirname, '..');
const pkgSrc = path.join(rootDir, 'installer', 'package');
const tmpBase = path.join(rootDir, 'tests', '.tmp');
const copyDst = path.join(tmpBase, 'test-a-packaged');
const dataDir = path.join(tmpBase, 'test-a-data');
const TEST_PORT = 43199;

function copyDir(src, dst) {
  fs.mkdirSync(dst, { recursive: true });
  for (const entry of fs.readdirSync(src, { withFileTypes: true })) {
    const s = path.join(src, entry.name);
    const d = path.join(dst, entry.name);
    if (entry.isDirectory()) copyDir(s, d);
    else fs.copyFileSync(s, d);
  }
}

function httpReq({ method = 'GET', reqPath = '/', headers = {}, body = undefined }) {
  return new Promise((resolve, reject) => {
    const req = http.request(
      {
        hostname: '127.0.0.1',
        port: TEST_PORT,
        path: reqPath,
        method,
        headers: { Host: `127.0.0.1:${TEST_PORT}`, ...headers }
      },
      (res) => {
        const chunks = [];
        res.on('data', (c) => chunks.push(c));
        res.on('end', () => {
          const text = Buffer.concat(chunks).toString('utf8');
          let json = null;
          try { json = JSON.parse(text); } catch { /* html */ }
          resolve({ status: res.statusCode, headers: res.headers, text, json });
        });
      }
    );
    req.on('error', reject);
    if (body !== undefined) req.write(body);
    req.end();
  });
}

async function waitForHealth(timeoutMs = 10_000) {
  const start = Date.now();
  while (Date.now() - start < timeoutMs) {
    try {
      const res = await httpReq({ reqPath: '/api/health' });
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
  fs.rmSync(copyDst, { recursive: true, force: true });
  fs.rmSync(dataDir, { recursive: true, force: true });
  fs.mkdirSync(dataDir, { recursive: true });

  copyDir(pkgSrc, copyDst);
  const bundledNode = path.join(copyDst, 'runtime', 'node.exe');
  const bundledServer = path.join(copyDst, 'backend', 'dist', 'server.js');
  const bundledStatic = path.join(copyDst, 'frontend', 'dist');

  assert.ok(fs.existsSync(bundledNode), 'Bundled node.exe missing');
  assert.ok(fs.existsSync(bundledServer), 'Bundled server.js missing');
  assert.ok(fs.existsSync(path.join(bundledStatic, 'index.html')), 'Bundled index.html missing');

  const child = spawn(bundledNode, [bundledServer], {
    cwd: copyDst,
    env: {
      ...process.env,
      ARVIKA_PORT: String(TEST_PORT),
      ARVIKA_DATA_DIR: dataDir,
      ARVIKA_STATIC_DIR: bundledStatic,
      ARVIKA_OPEN_BROWSER: '0'
    },
    stdio: ['ignore', 'pipe', 'pipe']
  });

  let stdout = '';
  let stderr = '';
  child.stdout.on('data', (d) => { stdout += d.toString(); });
  child.stderr.on('data', (d) => { stderr += d.toString(); });

  const exitPromise = new Promise((resolve) => child.on('exit', (code) => resolve(code)));

  try {
    const health = await waitForHealth();
    console.log('[PASS] Bundled node.exe started & /api/health responded 200:', JSON.stringify(health.json));

    const html = await httpReq({ reqPath: '/' });
    assert.equal(html.status, 200);
    assert.match(html.text, /ARVIKA Business Management Software/);
    console.log('[PASS] Bundled frontend served from same origin (127.0.0.1:' + TEST_PORT + ')');

    const setup = await httpReq({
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
    console.log('[PASS] First-run admin setup succeeded using bundled better-sqlite3');

    const login = await httpReq({
      method: 'POST',
      reqPath: '/api/auth/login',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ username: 'testa_admin', password: 'TestAPassword#2026' })
    });
    assert.equal(login.status, 200);
    const cookie = String(login.headers['set-cookie']).split(';')[0];
    const csrf = login.json.csrfToken;
    console.log('[PASS] Login succeeded with HttpOnly cookie + CSRF token');

    const created = await httpReq({
      method: 'POST',
      reqPath: '/api/customers',
      headers: { Cookie: cookie, 'X-CSRF-Token': csrf, 'Content-Type': 'application/json' },
      body: JSON.stringify({ customer_name: 'Test A Customer', phone: '9876543210' })
    });
    assert.equal(created.status, 201);
    const custId = created.json.customer.id;
    console.log('[PASS] Customer created via packaged backend:', custId);

    const listed = await httpReq({ reqPath: '/api/customers', headers: { Cookie: cookie } });
    assert.equal(listed.status, 200);
    assert.equal(listed.json.customers.length, 1);
    console.log('[PASS] Customer listed via packaged backend');

    const bkp = await httpReq({
      method: 'POST',
      reqPath: '/api/backup',
      headers: { Cookie: cookie, 'X-CSRF-Token': csrf }
    });
    assert.equal(bkp.status, 201);
    assert.equal(bkp.json.backup.integrityCheck, 'ok');
    console.log('[PASS] Online backup created & verified via packaged backend:', bkp.json.backup.filename);

    const shutdown = await httpReq({
      method: 'POST',
      reqPath: '/api/app/shutdown',
      headers: { Cookie: cookie, 'X-CSRF-Token': csrf }
    });
    assert.equal(shutdown.status, 200);

    const exitCode = await exitPromise;
    assert.equal(exitCode, 0, `Expected exit code 0, got ${exitCode}`);
    console.log('[PASS] Graceful shutdown exited with code 0');

    assert.ok(fs.existsSync(path.join(dataDir, 'arvika.db')), 'SQLite DB missing from data dir');
    assert.equal(fs.existsSync(path.join(copyDst, 'arvika.db')), false, 'DB must not reside in install dir');
    console.log('[PASS] Database stored outside packaged install dir');

    console.log('\nTEST A SUMMARY: ALL CHECKS PASSED (SAC ON)');
  } catch (err) {
    console.error('[FAIL] Test A failed:', err.message);
    console.error('STDOUT:', stdout);
    console.error('STDERR:', stderr);
    child.kill();
    process.exitCode = 1;
  } finally {
    fs.rmSync(copyDst, { recursive: true, force: true });
    fs.rmSync(dataDir, { recursive: true, force: true });
  }
}

main();
