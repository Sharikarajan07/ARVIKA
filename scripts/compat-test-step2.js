'use strict';

const fs = require('fs');
const path = require('path');
const crypto = require('crypto');
const assert = require('assert');

const results = [];
function record(name, fn) {
  try {
    const detail = fn();
    results.push({ name, status: 'PASS', detail: detail ?? 'ok' });
    console.log(`[PASS] ${name}${detail ? ' — ' + detail : ''}`);
  } catch (err) {
    results.push({ name, status: 'FAIL', detail: err.message });
    console.error(`[FAIL] ${name} — ${err.message}`);
  }
}

async function recordAsync(name, fn) {
  try {
    const detail = await fn();
    results.push({ name, status: 'PASS', detail: detail ?? 'ok' });
    console.log(`[PASS] ${name}${detail ? ' — ' + detail : ''}`);
  } catch (err) {
    results.push({ name, status: 'FAIL', detail: err.message });
    console.error(`[FAIL] ${name} — ${err.message}`);
  }
}

const SCRYPT_PARAMS = { N: 16384, r: 8, p: 1, keylen: 64 };

function hashPassword(password) {
  return new Promise((resolve, reject) => {
    const salt = crypto.randomBytes(16).toString('hex');
    crypto.scrypt(password, salt, SCRYPT_PARAMS.keylen, { N: SCRYPT_PARAMS.N, r: SCRYPT_PARAMS.r, p: SCRYPT_PARAMS.p }, (err, derived) => {
      if (err) return reject(err);
      const paramStr = `N=${SCRYPT_PARAMS.N},r=${SCRYPT_PARAMS.r},p=${SCRYPT_PARAMS.p},keylen=${SCRYPT_PARAMS.keylen}`;
      resolve(`scrypt$${paramStr}$${salt}$${derived.toString('hex')}`);
    });
  });
}

function verifyPassword(password, storedHash) {
  return new Promise((resolve, reject) => {
    const parts = storedHash.split('$');
    if (parts.length !== 4 || parts[0] !== 'scrypt') return resolve(false);
    const params = Object.fromEntries(parts[1].split(',').map((kv) => kv.split('=').map((v, i) => (i === 1 ? Number(v) : v))));
    const salt = parts[2];
    const expectedHex = parts[3];
    crypto.scrypt(password, salt, params.keylen, { N: params.N, r: params.r, p: params.p }, (err, derived) => {
      if (err) return reject(err);
      const expectedBuf = Buffer.from(expectedHex, 'hex');
      if (expectedBuf.length !== derived.length) return resolve(false);
      resolve(crypto.timingSafeEqual(expectedBuf, derived));
    });
  });
}

async function main() {
  console.log('=== STEP 2: NODE.JS + BETTER-SQLITE3 + CRYPTO.SCRYPT COMPATIBILITY TEST ===');
  console.log(`Node.js: ${process.version} (${process.platform}/${process.arch})`);
  console.log(`ExecPath: ${process.execPath}`);

  const tmpDir = path.join(__dirname, '..', 'tests', '.tmp');
  fs.mkdirSync(tmpDir, { recursive: true });
  const dbPath = path.join(tmpDir, 'compat-test.db');
  for (const suffix of ['', '-wal', '-shm', '-journal']) {
    const f = dbPath + suffix;
    if (fs.existsSync(f)) fs.unlinkSync(f);
  }

  let Database;
  let db;

  record('1. Start Node.js runtime', () => `${process.version} (${process.platform}/${process.arch})`);

  record('2. Load better-sqlite3 native module', () => {
    Database = require('better-sqlite3');
    const pkg = require(require.resolve('better-sqlite3/package.json'));
    return `better-sqlite3 v${pkg.version}`;
  });

  if (!Database) {
    console.error('STOP: better-sqlite3 failed to load.');
    process.exit(1);
  }

  record('3. Create test SQLite database on disk', () => {
    db = new Database(dbPath);
    assert.ok(fs.existsSync(dbPath), 'Database file not created');
    return dbPath;
  });

  record('14a. Enable foreign keys (PRAGMA foreign_keys = ON)', () => {
    db.pragma('foreign_keys = ON');
    const fk = db.pragma('foreign_keys', { simple: true });
    assert.strictEqual(fk, 1, `Expected foreign_keys=1, got ${fk}`);
    return `foreign_keys=${fk}`;
  });

  record('15. Enable and verify WAL mode (PRAGMA journal_mode = WAL)', () => {
    const mode = db.pragma('journal_mode = WAL', { simple: true });
    assert.strictEqual(String(mode).toLowerCase(), 'wal', `Expected wal, got ${mode}`);
    return `journal_mode=${mode}`;
  });

  record('4. Create parent and child tables', () => {
    db.exec(`
      CREATE TABLE test_parents (
        id TEXT PRIMARY KEY,
        name TEXT NOT NULL
      );
      CREATE TABLE test_children (
        id TEXT PRIMARY KEY,
        parent_id TEXT NOT NULL,
        label TEXT NOT NULL,
        FOREIGN KEY (parent_id) REFERENCES test_parents(id) ON DELETE RESTRICT
      );
    `);
    return 'test_parents, test_children created';
  });

  record('5. Insert a record', () => {
    const info = db.prepare('INSERT INTO test_parents (id, name) VALUES (?, ?)').run('p-1', 'Initial Parent');
    assert.strictEqual(info.changes, 1);
    return 'changes=1';
  });

  record('6. Read the record', () => {
    const row = db.prepare('SELECT id, name FROM test_parents WHERE id = ?').get('p-1');
    assert.deepStrictEqual(row, { id: 'p-1', name: 'Initial Parent' });
    return JSON.stringify(row);
  });

  record('7. Update the record', () => {
    const info = db.prepare('UPDATE test_parents SET name = ? WHERE id = ?').run('Updated Parent', 'p-1');
    assert.strictEqual(info.changes, 1);
    const row = db.prepare('SELECT name FROM test_parents WHERE id = ?').get('p-1');
    assert.strictEqual(row.name, 'Updated Parent');
    return `name=${row.name}`;
  });

  record('8. Delete the record', () => {
    const delInfo = db.prepare('INSERT INTO test_parents (id, name) VALUES (?, ?)').run('p-del', 'To Delete');
    assert.strictEqual(delInfo.changes, 1);
    const info = db.prepare('DELETE FROM test_parents WHERE id = ?').run('p-del');
    assert.strictEqual(info.changes, 1);
    const row = db.prepare('SELECT * FROM test_parents WHERE id = ?').get('p-del');
    assert.strictEqual(row, undefined);
    return 'deleted p-del cleanly';
  });

  record('9. Execute transaction (commit)', () => {
    const tx = db.transaction(() => {
      db.prepare('INSERT INTO test_parents (id, name) VALUES (?, ?)').run('p-tx-ok', 'Committed Parent');
      db.prepare('INSERT INTO test_children (id, parent_id, label) VALUES (?, ?, ?)').run('c-tx-ok', 'p-tx-ok', 'Committed Child');
    });
    tx();
    const child = db.prepare('SELECT * FROM test_children WHERE id = ?').get('c-tx-ok');
    assert.ok(child, 'Committed child missing');
    return 'parent p-tx-ok + child c-tx-ok committed';
  });

  record('10. Force transaction failure and verify rollback', () => {
    const failingTx = db.transaction(() => {
      db.prepare('INSERT INTO test_parents (id, name) VALUES (?, ?)').run('p-tx-fail', 'Should Roll Back');
      db.prepare('INSERT INTO test_children (id, parent_id, label) VALUES (?, ?, ?)').run('c-tx-fail', 'p-tx-fail', 'Should Roll Back');
      throw new Error('INTENTIONAL_ROLLBACK_ERROR');
    });
    let threw = false;
    try {
      failingTx();
    } catch (e) {
      threw = e.message === 'INTENTIONAL_ROLLBACK_ERROR';
    }
    assert.strictEqual(threw, true, 'Transaction did not throw as expected');
    const p = db.prepare('SELECT * FROM test_parents WHERE id = ?').get('p-tx-fail');
    const c = db.prepare('SELECT * FROM test_children WHERE id = ?').get('c-tx-fail');
    assert.strictEqual(p, undefined, 'Parent leaked after rollback');
    assert.strictEqual(c, undefined, 'Child leaked after rollback');
    return '0 rows persisted after forced error';
  });

  record('14b. Verify foreign-key enforcement', () => {
    let fkError = null;
    try {
      db.prepare('INSERT INTO test_children (id, parent_id, label) VALUES (?, ?, ?)').run('c-orphan', 'nonexistent', 'Orphan');
    } catch (e) {
      fkError = e.code || e.message;
    }
    assert.ok(fkError && String(fkError).includes('SQLITE_CONSTRAINT_FOREIGNKEY'), `Expected FK error, got ${fkError}`);
    return `rejected orphan insert (${fkError})`;
  });

  record('11. Close database', () => {
    db.close();
    db = null;
    return 'closed cleanly';
  });

  record('12. Reopen database and verify persistence', () => {
    db = new Database(dbPath);
    db.pragma('foreign_keys = ON');
    const p = db.prepare('SELECT * FROM test_parents WHERE id = ?').get('p-tx-ok');
    const c = db.prepare('SELECT * FROM test_children WHERE id = ?').get('c-tx-ok');
    assert.ok(p && p.name === 'Committed Parent', 'Persisted parent missing');
    assert.ok(c && c.label === 'Committed Child', 'Persisted child missing');
    return 'reopened and verified p-tx-ok + c-tx-ok';
  });

  record('13. Run PRAGMA integrity_check', () => {
    const check = db.pragma('integrity_check', { simple: true });
    assert.strictEqual(check, 'ok', `Integrity check returned: ${check}`);
    return `integrity_check=${check}`;
  });

  if (db) {
    db.close();
    db = null;
  }

  // Cleanup disposable test DB
  for (const suffix of ['', '-wal', '-shm', '-journal']) {
    const f = dbPath + suffix;
    if (fs.existsSync(f)) fs.unlinkSync(f);
  }

  // Password hashing tests
  const testPassword = 'TestOnly!NotARealPassword#2026';
  let hash1;
  let hash2;

  await recordAsync('scrypt.1 Generate password hash with stored parameters', async () => {
    hash1 = await hashPassword(testPassword);
    assert.ok(hash1.startsWith('scrypt$N=16384,r=8,p=1,keylen=64$'), 'Missing scrypt params prefix');
    assert.ok(!hash1.includes(testPassword), 'Plaintext password leaked in hash');
    return `${hash1.slice(0, 48)}... (len=${hash1.length})`;
  });

  await recordAsync('scrypt.2 Verify correct password', async () => {
    const ok = await verifyPassword(testPassword, hash1);
    assert.strictEqual(ok, true, 'Correct password rejected');
    return 'verified=true';
  });

  await recordAsync('scrypt.3 Reject incorrect password', async () => {
    const ok = await verifyPassword('WrongPassword!123', hash1);
    assert.strictEqual(ok, false, 'Incorrect password accepted');
    return 'verified=false';
  });

  await recordAsync('scrypt.4 Verify unique random salts across hashes', async () => {
    hash2 = await hashPassword(testPassword);
    const salt1 = hash1.split('$')[2];
    const salt2 = hash2.split('$')[2];
    assert.notStrictEqual(salt1, salt2, 'Salts collided');
    assert.notStrictEqual(hash1, hash2, 'Hashes matched');
    return `salt1=${salt1.slice(0, 8)}... != salt2=${salt2.slice(0, 8)}...`;
  });

  const passed = results.filter((r) => r.status === 'PASS').length;
  const failed = results.filter((r) => r.status === 'FAIL').length;
  console.log(`\nSUMMARY: ${passed} PASS, ${failed} FAIL, ${results.length} TOTAL`);
  if (failed > 0) process.exit(1);
}

main().catch((err) => {
  console.error('UNEXPECTED ERROR:', err);
  process.exit(1);
});
