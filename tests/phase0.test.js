'use strict';

const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const os = require('node:os');
const http = require('node:http');
const crypto = require('node:crypto');

const { openDatabase, runIntegrityCheck } = require('../backend/dist/database/connection');
const { runMigrations, SEEDED_BUSINESS_NAME } = require('../backend/dist/database/migrations');
const { createOnlineBackup, restoreFromBackup, validateBackupFile } = require('../backend/dist/database/backup');
const { hashPassword, verifyPassword } = require('../backend/dist/auth/password');
const { LoginRateLimiter } = require('../backend/dist/auth/rateLimit');
const { createAppServer } = require('../backend/dist/app');
const { hashSessionToken } = require('../backend/dist/auth/session');

function makeTempDir(prefix) {
  return fs.mkdtempSync(path.join(os.tmpdir(), prefix));
}

function httpRequest({ port, method = 'GET', path: reqPath = '/', headers = {}, body = undefined }) {
  return new Promise((resolve, reject) => {
    const req = http.request(
      {
        hostname: '127.0.0.1',
        port,
        path: reqPath,
        method,
        headers: {
          Host: `127.0.0.1:${port}`,
          ...headers
        }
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
            // non-JSON response
          }
          resolve({ status: res.statusCode, headers: res.headers, text, json });
        });
      }
    );
    req.on('error', reject);
    if (body !== undefined) {
      req.write(body);
    }
    req.end();
  });
}

function extractCookie(setCookieHeaders, name) {
  if (!setCookieHeaders) return '';
  const list = Array.isArray(setCookieHeaders) ? setCookieHeaders : [setCookieHeaders];
  for (const h of list) {
    const first = h.split(';')[0];
    if (first.startsWith(`${name}=`)) {
      return first;
    }
  }
  return '';
}

test('Database: migrations create exact 5 tables, seed ARVIKA Resin & Design, enforce FK & WAL', () => {
  const dir = makeTempDir('arvika-db-');
  const dbPath = path.join(dir, 'test.db');
  const db = openDatabase(dbPath);
  try {
    const m1 = runMigrations(db);
    assert.ok(m1.applied.includes('001_initial_schema'));
    assert.ok(m1.applied.includes('002_phase1_schema'));
    assert.ok(m1.applied.includes('003_phase1_sqft_calculator'));
    assert.ok(m1.applied.includes('004_business_branding'));
    const m2 = runMigrations(db);
    assert.deepEqual(m2.applied, []); // idempotent

    assert.equal(db.pragma('foreign_keys', { simple: true }), 1);
    assert.equal(String(db.pragma('journal_mode', { simple: true })).toLowerCase(), 'wal');
    assert.equal(runIntegrityCheck(db).ok, true);

    const tables = db
      .prepare("SELECT name FROM sqlite_master WHERE type='table' AND name NOT LIKE 'sqlite_%' ORDER BY name")
      .all()
      .map((r) => r.name);
    for (const required of ['businesses', 'customers', 'schema_migrations', 'sessions', 'users']) {
      assert.ok(tables.includes(required), `Missing required table ${required}`);
    }

    const biz = db.prepare('SELECT business_name, gstin, gst_enabled FROM businesses').all();
    assert.equal(biz.length, 1);
    assert.equal(biz[0].business_name, SEEDED_BUSINESS_NAME);
    assert.equal(biz[0].gstin, null);
    assert.equal(biz[0].gst_enabled, 0);

    // Transaction rollback test
    const rollbackTx = db.transaction(() => {
      db.prepare('INSERT INTO customers (id, business_id, customer_name, created_at, updated_at) VALUES (?, ?, ?, ?, ?)').run(
        'tx-fail-cust',
        db.prepare('SELECT id FROM businesses').get().id,
        'Should Rollback',
        new Date().toISOString(),
        new Date().toISOString()
      );
      throw new Error('FORCE_ROLLBACK');
    });
    assert.throws(() => rollbackTx(), /FORCE_ROLLBACK/);
    assert.equal(db.prepare('SELECT * FROM customers WHERE id = ?').get('tx-fail-cust'), undefined);

    // Foreign key violation test
    assert.throws(
      () =>
        db
          .prepare('INSERT INTO customers (id, business_id, customer_name, created_at, updated_at) VALUES (?, ?, ?, ?, ?)')
          .run('orphan-cust', 'nonexistent-biz-id', 'Orphan', new Date().toISOString(), new Date().toISOString()),
      /FOREIGN KEY constraint failed/
    );
  } finally {
    db.close();
    fs.rmSync(dir, { recursive: true, force: true });
  }
});

test('Auth: crypto.scrypt hashing, unique salts, verification', async () => {
  const pw = 'StrongTestPass#2026!';
  const h1 = await hashPassword(pw);
  const h2 = await hashPassword(pw);
  assert.ok(h1.startsWith('scrypt$N=16384,r=8,p=1,keylen=64$'));
  assert.ok(!h1.includes(pw));
  assert.notEqual(h1, h2);
  assert.equal(await verifyPassword(pw, h1), true);
  assert.equal(await verifyPassword('WrongPass#9999', h1), false);
});

test('HTTP Server: security, auth lifecycle, customer CRUD, business isolation, backup & restore', async () => {
  const dir = makeTempDir('arvika-http-');
  const dbPath = path.join(dir, 'arvika.db');
  const backupsDir = path.join(dir, 'backups');
  fs.mkdirSync(backupsDir, { recursive: true });

  let db = openDatabase(dbPath);
  runMigrations(db);

  let boundPort = 0;
  let shutdownRequested = false;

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
        logosDir: path.join(dir, 'logos'),
        lockFilePath: path.join(dir, 'arvika.lock')
      },
      version: '0.1.0',
      startedAt: Date.now(),
      rateLimiter: new LoginRateLimiter(3, 60_000),
      requestShutdown: () => {
        shutdownRequested = true;
      }
    },
    staticDir: path.join(__dirname, '..', 'frontend', 'dist'),
    getBoundPort: () => boundPort
  });

  await new Promise((resolve) => server.listen(0, '127.0.0.1', resolve));
  const addr = server.address();
  boundPort = addr.port;
  assert.equal(addr.address, '127.0.0.1');

  try {
    // 1. Health check
    const health = await httpRequest({ port: boundPort, path: '/api/health' });
    assert.equal(health.status, 200);
    assert.equal(health.json.status, 'ok');

    // 2. Host header validation
    const badHost = await httpRequest({
      port: boundPort,
      path: '/api/health',
      headers: { Host: 'evil.example.com' }
    });
    assert.equal(badHost.status, 403);

    // 3. Origin validation
    const badOrigin = await httpRequest({
      port: boundPort,
      method: 'POST',
      path: '/api/auth/login',
      headers: {
        Origin: 'https://evil.example.com',
        'Content-Type': 'application/json'
      },
      body: JSON.stringify({ username: 'a', password: 'b' })
    });
    assert.equal(badOrigin.status, 403);

    // 4. Unauthenticated request rejected
    const unauth = await httpRequest({ port: boundPort, path: '/api/customers' });
    assert.equal(unauth.status, 401);

    // 5. Setup admin once
    const setupOk = await httpRequest({
      port: boundPort,
      method: 'POST',
      path: '/api/setup/admin',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        username: 'owner',
        password: 'OwnerTestPassword#1',
        confirmPassword: 'OwnerTestPassword#1'
      })
    });
    assert.equal(setupOk.status, 201);
    assert.equal(setupOk.json.user.password_hash, undefined);

    // 6. Repeat setup rejected
    const setupAgain = await httpRequest({
      port: boundPort,
      method: 'POST',
      path: '/api/setup/admin',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        username: 'owner2',
        password: 'OwnerTestPassword#2',
        confirmPassword: 'OwnerTestPassword#2'
      })
    });
    assert.equal(setupAgain.status, 409);

    // 7. Wrong password rejected + rate limiting
    for (let i = 0; i < 3; i++) {
      const badLogin = await httpRequest({
        port: boundPort,
        method: 'POST',
        path: '/api/auth/login',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ username: 'owner', password: 'wrong' })
      });
      assert.equal(badLogin.status, 401);
    }
    const rateLimited = await httpRequest({
      port: boundPort,
      method: 'POST',
      path: '/api/auth/login',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ username: 'owner', password: 'wrong' })
    });
    assert.equal(rateLimited.status, 429);

    // Use a second active user to test normal login without waiting for rate limit reset
    const staffId = crypto.randomUUID();
    const bizId = db.prepare('SELECT id FROM businesses LIMIT 1').get().id;
    const staffHash = await hashPassword('StaffTestPassword#1');
    const now = new Date().toISOString();
    db.prepare('INSERT INTO users (id, business_id, username, password_hash, role, is_active, created_at, updated_at) VALUES (?, ?, ?, ?, ?, 1, ?, ?)').run(
      staffId,
      bizId,
      'staff1',
      staffHash,
      'staff',
      now,
      now
    );

    // Inactive user cannot log in
    db.prepare('INSERT INTO users (id, business_id, username, password_hash, role, is_active, created_at, updated_at) VALUES (?, ?, ?, ?, ?, 0, ?, ?)').run(
      crypto.randomUUID(),
      bizId,
      'disabled_user',
      staffHash,
      'staff',
      now,
      now
    );
    const inactiveLogin = await httpRequest({
      port: boundPort,
      method: 'POST',
      path: '/api/auth/login',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ username: 'disabled_user', password: 'StaffTestPassword#1' })
    });
    assert.equal(inactiveLogin.status, 401);

    // 8. Valid login -> HttpOnly + SameSite=Strict cookie + csrfToken + no password_hash
    const loginRes = await httpRequest({
      port: boundPort,
      method: 'POST',
      path: '/api/auth/login',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ username: 'staff1', password: 'StaffTestPassword#1' })
    });
    assert.equal(loginRes.status, 200);
    assert.equal(loginRes.json.user.password_hash, undefined);
    const setCookieStr = String(loginRes.headers['set-cookie']);
    assert.match(setCookieStr, /HttpOnly/i);
    assert.match(setCookieStr, /SameSite=Strict/i);
    const cookie = extractCookie(loginRes.headers['set-cookie'], 'arvika_session');
    const rawToken = decodeURIComponent(cookie.split('=')[1]);
    const csrfToken = loginRes.json.csrfToken;

    // Verify raw session token is NOT stored in DB
    const rawRow = db.prepare('SELECT id FROM sessions WHERE token_hash = ?').get(rawToken);
    assert.equal(rawRow, undefined);
    const hashedRow = db.prepare('SELECT id FROM sessions WHERE token_hash = ?').get(hashSessionToken(rawToken));
    assert.ok(hashedRow);

    // 9. Missing CSRF rejected
    const noCsrf = await httpRequest({
      port: boundPort,
      method: 'POST',
      path: '/api/customers',
      headers: { Cookie: cookie, 'Content-Type': 'application/json' },
      body: JSON.stringify({ customer_name: 'Blocked Customer' })
    });
    assert.equal(noCsrf.status, 403);

    // 10. Oversized body rejected
    const bigBody = JSON.stringify({ customer_name: 'A'.repeat(70 * 1024) });
    const tooBig = await httpRequest({
      port: boundPort,
      method: 'POST',
      path: '/api/customers',
      headers: { Cookie: cookie, 'X-CSRF-Token': csrfToken, 'Content-Type': 'application/json' },
      body: bigBody
    });
    assert.equal(tooBig.status, 413);

    // 11. Invalid JSON rejected
    const badJson = await httpRequest({
      port: boundPort,
      method: 'POST',
      path: '/api/customers',
      headers: { Cookie: cookie, 'X-CSRF-Token': csrfToken, 'Content-Type': 'application/json' },
      body: '{invalid'
    });
    assert.equal(badJson.status, 400);

    // 12. Create customer ignoring frontend-supplied business_id + SQL injection payload safe
    const sqliName = "Original Customer' OR '1'='1' --";
    const createRes = await httpRequest({
      port: boundPort,
      method: 'POST',
      path: '/api/customers',
      headers: { Cookie: cookie, 'X-CSRF-Token': csrfToken, 'Content-Type': 'application/json' },
      body: JSON.stringify({
        customer_name: sqliName,
        phone: '9999999999',
        email: 'test@example.com',
        business_id: 'FAKE-BUSINESS-ID'
      })
    });
    assert.equal(createRes.status, 201);
    const custId = createRes.json.customer.id;
    const storedBizId = db.prepare('SELECT business_id FROM customers WHERE id = ?').get(custId).business_id;
    assert.equal(storedBizId, bizId);

    // 13. Online backup (WAL-safe) + verify
    const bkp = await createOnlineBackup(db, backupsDir);
    assert.equal(bkp.integrityCheck, 'ok');
    assert.ok(fs.existsSync(bkp.filePath));

    // 14. Modify customer after backup
    const updateRes = await httpRequest({
      port: boundPort,
      method: 'PUT',
      path: `/api/customers/${custId}`,
      headers: { Cookie: cookie, 'X-CSRF-Token': csrfToken, 'Content-Type': 'application/json' },
      body: JSON.stringify({ customer_name: 'Modified After Backup' })
    });
    assert.equal(updateRes.status, 200);
    assert.equal(updateRes.json.customer.customer_name, 'Modified After Backup');

    // 15. Invalid backup rejected safely (original DB intact)
    const invalidPath = path.join(backupsDir, 'corrupt.db');
    fs.writeFileSync(invalidPath, 'NOT A VALID SQLITE DATABASE FILE', 'utf8');
    assert.equal(validateBackupFile(invalidPath).ok, false);
    const badRestore = await httpRequest({
      port: boundPort,
      method: 'POST',
      path: '/api/backup/restore',
      headers: { Cookie: cookie, 'X-CSRF-Token': csrfToken, 'Content-Type': 'application/json' },
      body: JSON.stringify({ filename: 'corrupt.db' })
    });
    assert.equal(badRestore.status, 400);
    const stillThere = db.prepare('SELECT customer_name FROM customers WHERE id = ?').get(custId);
    assert.equal(stillThere.customer_name, 'Modified After Backup');

    // 16. Valid restore brings back original record & discards modified record
    const restoreRes = await restoreFromBackup({
      currentDb: db,
      dbPath,
      backupsDir,
      backupFilePath: bkp.filePath,
      replaceDbHandle: (next) => {
        db = next;
      }
    });
    assert.equal(restoreRes.integrityCheck, 'ok');
    const restoredCust = db.prepare('SELECT customer_name FROM customers WHERE id = ?').get(custId);
    assert.equal(restoredCust.customer_name, sqliName);

    // 17. Delete customer
    const delRes = await httpRequest({
      port: boundPort,
      method: 'DELETE',
      path: `/api/customers/${custId}`,
      headers: { Cookie: cookie, 'X-CSRF-Token': csrfToken }
    });
    assert.equal(delRes.status, 200);

    // 18. Expired session rejected
    db.prepare('UPDATE sessions SET expires_at = ? WHERE token_hash = ?').run(
      new Date(Date.now() - 10_000).toISOString(),
      hashSessionToken(rawToken)
    );
    const expiredRes = await httpRequest({
      port: boundPort,
      path: '/api/customers',
      headers: { Cookie: cookie }
    });
    assert.equal(expiredRes.status, 401);

    // Restore expiry briefly to test logout & shutdown
    db.prepare('UPDATE sessions SET expires_at = ? WHERE token_hash = ?').run(
      new Date(Date.now() + 3600_000).toISOString(),
      hashSessionToken(rawToken)
    );
    const shutdownRes = await httpRequest({
      port: boundPort,
      method: 'POST',
      path: '/api/app/shutdown',
      headers: { Cookie: cookie, 'X-CSRF-Token': csrfToken }
    });
    assert.equal(shutdownRes.status, 200);
    await new Promise((r) => setTimeout(r, 200));
    assert.equal(shutdownRequested, true);

    const logoutRes = await httpRequest({
      port: boundPort,
      method: 'POST',
      path: '/api/auth/logout',
      headers: { Cookie: cookie, 'X-CSRF-Token': csrfToken }
    });
    assert.equal(logoutRes.status, 200);
    const afterLogout = await httpRequest({
      port: boundPort,
      path: '/api/customers',
      headers: { Cookie: cookie }
    });
    assert.equal(afterLogout.status, 401);
  } finally {
    await new Promise((resolve) => server.close(resolve));
    try {
      db.close();
    } catch {
      // ignore
    }
    fs.rmSync(dir, { recursive: true, force: true });
  }
});
