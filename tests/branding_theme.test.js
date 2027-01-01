'use strict';

const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const os = require('node:os');
const http = require('node:http');
const crypto = require('node:crypto');
const { pathToFileURL } = require('node:url');

const { openDatabase } = require('../backend/dist/database/connection');
const { runMigrations } = require('../backend/dist/database/migrations');
const { createOnlineBackup, restoreFromBackup } = require('../backend/dist/database/backup');
const { validateImageBuffer } = require('../backend/dist/domain/imageValidation');
const { LoginRateLimiter } = require('../backend/dist/auth/rateLimit');
const { createAppServer } = require('../backend/dist/app');
const { hashPassword } = require('../backend/dist/auth/password');

async function loadThemeEngine() {
  const fileUrl = pathToFileURL(path.join(__dirname, '..', 'frontend', 'src', 'utils', 'themeEngine.ts')).href;
  return await import(fileUrl);
}

function makeMinimalPng(width = 32, height = 32) {
  const sig = Buffer.from([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a]);
  const ihdrLen = Buffer.alloc(4);
  ihdrLen.writeUInt32BE(13, 0);
  const ihdrType = Buffer.from('IHDR', 'ascii');
  const ihdrData = Buffer.alloc(13);
  ihdrData.writeUInt32BE(width, 0);
  ihdrData.writeUInt32BE(height, 4);
  ihdrData[8] = 8; // bit depth
  ihdrData[9] = 6; // RGBA
  const crc = Buffer.alloc(4);
  return Buffer.concat([sig, ihdrLen, ihdrType, ihdrData, crc]);
}

function makeMinimalJpeg(width = 64, height = 48) {
  const soi = Buffer.from([0xff, 0xd8]);
  const sof0 = Buffer.alloc(11);
  sof0[0] = 0xff;
  sof0[1] = 0xc0; // SOF0
  sof0.writeUInt16BE(9, 2);
  sof0[4] = 8;
  sof0.writeUInt16BE(height, 5);
  sof0.writeUInt16BE(width, 7);
  sof0[9] = 3;
  const eoi = Buffer.from([0xff, 0xd9]);
  return Buffer.concat([soi, sof0, eoi]);
}

function makeMinimalWebp(width = 40, height = 40) {
  const buf = Buffer.alloc(30);
  buf.write('RIFF', 0, 'ascii');
  buf.writeUInt32LE(22, 4);
  buf.write('WEBP', 8, 'ascii');
  buf.write('VP8X', 12, 'ascii');
  buf.writeUInt32LE(10, 16);
  const w = width - 1;
  const h = height - 1;
  buf[24] = w & 0xff;
  buf[25] = (w >> 8) & 0xff;
  buf[26] = (w >> 16) & 0xff;
  buf[27] = h & 0xff;
  buf[28] = (h >> 8) & 0xff;
  buf[29] = (h >> 16) & 0xff;
  return buf;
}

function httpReq({ port, method = 'GET', path: reqPath = '/', headers = {}, body = undefined }) {
  return new Promise((resolve, reject) => {
    const req = http.request(
      { hostname: '127.0.0.1', port, path: reqPath, method, headers: { Host: `127.0.0.1:${port}`, ...headers } },
      (res) => {
        const chunks = [];
        res.on('data', (c) => chunks.push(c));
        res.on('end', () => {
          const buf = Buffer.concat(chunks);
          const text = buf.toString('utf8');
          let json = null;
          try { json = JSON.parse(text); } catch { /* binary or html */ }
          resolve({ status: res.statusCode, headers: res.headers, buf, text, json });
        });
      }
    );
    req.on('error', reject);
    if (body !== undefined) req.write(body);
    req.end();
  });
}

test('Color extraction & dynamic theme engine: gold+turquoise+navy logo, light/dark sync, no brown sidebar', async () => {
  const { extractPaletteFromRgba, buildThemeTokens, getContrastRatio, hexToRgb, rgbToHsl, THEME_PRESETS } = await loadThemeEngine();

  function makeRgba(blocks) {
    const pixels = [];
    for (const { r, g, b, a = 255, count } of blocks) {
      for (let i = 0; i < count; i++) pixels.push(r, g, b, a);
    }
    return new Uint8ClampedArray(pixels);
  }

  // 1. Multi-color logo (white padding + transparent + metallic gold + turquoise + deep navy)
  const arvikaLikeRgba = makeRgba([
    { r: 255, g: 255, b: 255, a: 255, count: 700 },
    { r: 0, g: 0, b: 0, a: 0, count: 400 },
    { r: 249, g: 184, b: 16, a: 255, count: 220 },  // Metallic gold
    { r: 16, g: 163, b: 178, a: 255, count: 140 },  // Turquoise / ocean blue
    { r: 12, g: 26, b: 54, a: 255, count: 180 }     // Deep navy
  ]);
  const palette = extractPaletteFromRgba(arvikaLikeRgba);
  const pHsl = rgbToHsl(hexToRgb(palette.primary));
  const sHsl = rgbToHsl(hexToRgb(palette.secondary));
  const dHsl = rgbToHsl(hexToRgb(palette.dark));

  assert.ok(pHsl.h >= 25 && pHsl.h <= 65, `Expected gold primary hue, got ${pHsl.h}`);
  assert.ok(sHsl.h >= 160 && sHsl.h <= 220, `Expected turquoise/ocean secondary hue, got ${sHsl.h}`);
  assert.ok(dHsl.l <= 0.22 && (dHsl.h >= 180 || dHsl.s < 0.2), `Expected deep navy/slate dark role (never brown), got ${palette.dark}`);
  assert.ok(palette.light && rgbToHsl(hexToRgb(palette.light)).l >= 0.9, 'Expected light ivory/off-white role');
  assert.ok(palette.neutral, 'Expected supporting neutral role');

  // Verify Light and Dark mode token synchronization
  const lightTokens = buildThemeTokens(palette, 'light');
  const darkTokens = buildThemeTokens(palette, 'dark');

  assert.ok(lightTokens['--sidebar-background'] && !rgbToHsl(hexToRgb(lightTokens['--sidebar-background'])).s ? true : rgbToHsl(hexToRgb(lightTokens['--sidebar-background'])).l <= 0.22);
  assert.ok(rgbToHsl(hexToRgb(darkTokens['--sidebar-background'])).l <= 0.22);
  assert.notEqual(lightTokens['--header-background'], darkTokens['--header-background']);
  assert.notEqual(lightTokens['--app-background'], darkTokens['--app-background']);
  assert.notEqual(lightTokens['--surface-background'], darkTokens['--surface-background']);
  assert.notEqual(darkTokens['--app-background'], darkTokens['--surface-background']);
  assert.ok(getContrastRatio(lightTokens['--surface-background'], lightTokens['--text-primary']) >= 4.5);
  assert.ok(getContrastRatio(darkTokens['--surface-background'], darkTokens['--text-primary']) >= 4.5);
  assert.ok(getContrastRatio(lightTokens['--brand-primary'], lightTokens['--brand-primary-fg']) >= 4.5);
  assert.ok(getContrastRatio(darkTokens['--brand-primary'], darkTokens['--brand-primary-fg']) >= 4.5);

  // 2. Guard against legacy muddy brown sidebar stored in DB
  const guarded = buildThemeTokens({ primary: '#f9b810', secondary: '#10a3b2', accent: '#0ea5e9', sidebar: '#312516' }, 'dark');
  const guardedSidebarHsl = rgbToHsl(hexToRgb(guarded['--sidebar-background']));
  assert.ok(!(guardedSidebarHsl.h >= 20 && guardedSidebarHsl.h <= 70 && guardedSidebarHsl.s > 0.22), 'Muddy brown sidebar must be replaced');

  // 3. Green logo -> extracts green primary
  const greenRgba = makeRgba([
    { r: 250, g: 250, b: 250, a: 255, count: 500 },
    { r: 20, g: 150, b: 85, a: 255, count: 180 }
  ]);
  const greenPalette = extractPaletteFromRgba(greenRgba);
  const greenHsl = rgbToHsl(hexToRgb(greenPalette.primary));
  assert.ok(greenHsl.h >= 110 && greenHsl.h <= 170, `Expected green hue, got ${greenHsl.h}`);
  assert.equal(THEME_PRESETS.length, 7);

  // 4. Verify ARVIKA Luxury Gold & Black initial brand palette in both Light & Dark modes
  const heritage = THEME_PRESETS.find((p) => p.id === 'arvika-heritage');
  assert.ok(heritage, 'ARVIKA Gold & Luxury Black preset must exist');
  const hLight = buildThemeTokens(heritage.palette, 'light');
  const hDark = buildThemeTokens(heritage.palette, 'dark');

  assert.equal(hLight['--brand-primary'], '#d6a747');
  assert.equal(hLight['--brand-secondary'], '#087f8c');
  assert.equal(hLight['--brand-champagne'], '#f4e5bf');
  assert.equal(hLight['--sidebar-background'], '#11151d');
  assert.equal(hLight['--app-background'], '#f5f3ed');
  assert.equal(hLight['--surface-background'], '#ffffff');
  assert.equal(hLight['--text-primary'], '#0b0d12');
  assert.equal(hLight['--btn-secondary-bg'], '#ffffff');
  assert.equal(hLight['--btn-secondary-fg'], '#0b0d12');

  assert.equal(hDark['--brand-primary'], '#d6a747');
  assert.equal(hDark['--brand-secondary'], '#087f8c');
  assert.equal(hDark['--sidebar-background'], '#11151d');
  assert.equal(hDark['--header-background'], '#11151d');
  assert.equal(hDark['--app-background'], '#0b0d12');
  assert.equal(hDark['--surface-background'], '#17212b');
  assert.equal(hDark['--text-primary'], '#f5f3ed');
  assert.equal(hDark['--text-secondary'], '#b8c2cc');
  assert.equal(hDark['--btn-secondary-bg'], hDark['--surface-muted']);
  assert.notEqual(hDark['--btn-secondary-bg'], hDark['--surface-background']);
  assert.ok(getContrastRatio(hDark['--btn-secondary-bg'], hDark['--btn-secondary-fg']) >= 4.5);
  assert.ok(getContrastRatio(hDark['--surface-background'], hDark['--text-primary']) >= 4.5);
  assert.ok(getContrastRatio(hDark['--surface-background'], hDark['--brand-secondary-text']) >= 4.5);
  assert.ok(getContrastRatio(hLight['--surface-background'], hLight['--brand-primary-text']) >= 4.5);

  // 5. Large near-black luxury logo background & shaded dark-brown gold bevels must never beat ocean turquoise secondary
  const blackBgLogo = makeRgba([
    { r: 11, g: 13, b: 18, a: 255, count: 1400 },   // Large #0B0D12 luxury black field
    { r: 214, g: 167, b: 71, a: 255, count: 400 },  // #D6A747 metallic gold emblem
    { r: 157, g: 94, b: 15, a: 255, count: 250 },   // #9d5e0f dark brown/bronze bevel shadow (must NOT win secondary!)
    { r: 6, g: 87, b: 117, a: 255, count: 95 },     // Deep ocean turquoise resin wave inside 'A'
    { r: 244, g: 229, b: 191, a: 255, count: 80 }   // #F4E5BF champagne highlight
  ]);
  const blackLogoPalette = extractPaletteFromRgba(blackBgLogo);
  const bpHsl = rgbToHsl(hexToRgb(blackLogoPalette.primary));
  const bsHsl = rgbToHsl(hexToRgb(blackLogoPalette.secondary));
  assert.ok(bpHsl.h >= 25 && bpHsl.h <= 60, `Expected gold primary even on black logo background, got ${blackLogoPalette.primary}`);
  assert.ok(bsHsl.h >= 165 && bsHsl.h <= 220, `Expected ocean turquoise secondary (never brown #9d5e0f), got ${blackLogoPalette.secondary}`);
});

test('Image validation: PNG/JPG/WebP accepted; executables, bad dimensions, MIME mismatches rejected', () => {
  const png = validateImageBuffer(makeMinimalPng(64, 64), 'image/png');
  assert.equal(png.mimeType, 'image/png');
  assert.equal(png.width, 64);

  const jpg = validateImageBuffer(makeMinimalJpeg(120, 80), 'image/jpeg');
  assert.equal(jpg.mimeType, 'image/jpeg');
  assert.equal(jpg.width, 120);

  const webp = validateImageBuffer(makeMinimalWebp(40, 40), 'image/webp');
  assert.equal(webp.mimeType, 'image/webp');

  assert.throws(() => validateImageBuffer(Buffer.from('MZ\x90\x00executable'), 'image/png'), /Executable/);
  assert.throws(() => validateImageBuffer(makeMinimalPng(8, 8), 'image/png'), /at least 16x16/);
  assert.throws(() => validateImageBuffer(makeMinimalPng(32, 32), 'image/jpeg'), /does not match PNG/);
  assert.throws(() => validateImageBuffer(Buffer.alloc(6 * 1024 * 1024, 1), 'image/png'), /5 MB/);
});

test('Branding API: upload/replace/remove logo, theme persistence, backup/restore & business isolation', async () => {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'arvika-brand-'));
  const dbPath = path.join(dir, 'arvika.db');
  const backupsDir = path.join(dir, 'backups');
  const logosDir = path.join(dir, 'logos');
  fs.mkdirSync(backupsDir, { recursive: true });
  fs.mkdirSync(logosDir, { recursive: true });

  let db = openDatabase(dbPath);
  const mig = runMigrations(db);
  assert.ok(mig.applied.includes('004_business_branding'));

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

    // 1. Reject unauthenticated & missing CSRF
    assert.equal((await httpReq({ port, path: '/api/branding' })).status, 401);
    assert.equal(
      (await httpReq({ port, method: 'POST', path: '/api/branding/logo', headers: { Cookie: cookie, 'Content-Type': 'image/png' }, body: makeMinimalPng() })).status,
      403
    );

    // 2. Reject invalid file & executable
    assert.equal(
      (await httpReq({ port, method: 'POST', path: '/api/branding/logo', headers: { Cookie: cookie, 'X-CSRF-Token': csrf, 'Content-Type': 'image/png' }, body: Buffer.from('MZbad') })).status,
      400
    );
    assert.equal(
      (await httpReq({ port, method: 'POST', path: '/api/branding/logo', headers: { Cookie: cookie, 'X-CSRF-Token': csrf, 'Content-Type': 'text/plain' }, body: Buffer.from('hello') })).status,
      415
    );

    // 3. Upload PNG, replace with JPG, then WebP
    const pngBytes = makeMinimalPng(48, 48);
    const upPng = await httpReq({
      port, method: 'POST', path: '/api/branding/logo',
      headers: { Cookie: cookie, 'X-CSRF-Token': csrf, 'Content-Type': 'image/png' },
      body: pngBytes
    });
    assert.equal(upPng.status, 200);
    assert.equal(upPng.json.branding.has_logo, true);
    assert.equal(upPng.json.branding.logo_width, 48);

    const jpgBytes = makeMinimalJpeg(80, 50);
    const upJpg = await httpReq({
      port, method: 'POST', path: '/api/branding/logo',
      headers: { Cookie: cookie, 'X-CSRF-Token': csrf, 'Content-Type': 'image/jpeg' },
      body: jpgBytes
    });
    assert.equal(upJpg.status, 200);
    assert.equal(upJpg.json.branding.logo_mime, 'image/jpeg');

    const webpBytes = makeMinimalWebp(60, 60);
    const upWebp = await httpReq({
      port, method: 'POST', path: '/api/branding/logo',
      headers: { Cookie: cookie, 'X-CSRF-Token': csrf, 'Content-Type': 'image/webp' },
      body: webpBytes
    });
    assert.equal(upWebp.status, 200);
    assert.equal(upWebp.json.branding.logo_mime, 'image/webp');
    assert.equal(fs.readdirSync(logosDir).length, 1); // Old logo files cleaned up

    // Serve uploaded logo
    const logoFetch = await httpReq({ port, path: '/api/branding/logo', headers: { Cookie: cookie } });
    assert.equal(logoFetch.status, 200);
    assert.equal(logoFetch.headers['content-type'], 'image/webp');
    assert.ok(logoFetch.buf.equals(webpBytes));

    // 4. Save dark mode + logo theme with 6 extracted roles + collapsed sidebar
    const saveTheme = await httpReq({
      port, method: 'PUT', path: '/api/branding',
      headers: { Cookie: cookie, 'X-CSRF-Token': csrf, 'Content-Type': 'application/json' },
      body: JSON.stringify({
        theme_mode: 'dark',
        theme_source: 'logo',
        generated_palette: {
          primary: '#f2b10d',
          secondary: '#129fb0',
          accent: '#18b5c7',
          dark: '#0f1b33',
          light: '#f7f6f2',
          neutral: '#64748b'
        },
        sidebar_collapsed: true
      })
    });
    assert.equal(saveTheme.status, 200);
    assert.equal(saveTheme.json.branding.theme_mode, 'dark');
    assert.equal(saveTheme.json.branding.sidebar_collapsed, true);
    assert.equal(saveTheme.json.branding.generated_palette.dark, '#0f1b33');
    assert.equal(saveTheme.json.branding.generated_palette.light, '#f7f6f2');
    assert.equal(saveTheme.json.branding.generated_palette.neutral, '#64748b');

    // Manual override persistence & verify business/invoice data untouched
    const custCreate = await httpReq({
      port, method: 'POST', path: '/api/customers',
      headers: { Cookie: cookie, 'X-CSRF-Token': csrf, 'Content-Type': 'application/json' },
      body: JSON.stringify({ customer_name: 'Theme Check Customer' })
    });
    assert.equal(custCreate.status, 201);

    const manualSave = await httpReq({
      port, method: 'PUT', path: '/api/branding',
      headers: { Cookie: cookie, 'X-CSRF-Token': csrf, 'Content-Type': 'application/json' },
      body: JSON.stringify({
        theme_source: 'manual',
        manual_palette: {
          primary: '#e6a800',
          secondary: '#0e9aa7',
          accent: '#3b82f6',
          dark: '#0b1324',
          background: '#0a101d',
          surface: '#111b2e',
          text: '#f8fafc'
        }
      })
    });
    assert.equal(manualSave.status, 200);
    assert.equal(manualSave.json.branding.theme_source, 'manual');
    assert.equal(manualSave.json.branding.manual_palette.dark, '#0b1324');

    const custCheck = await httpReq({ port, path: '/api/customers', headers: { Cookie: cookie } });
    assert.equal(custCheck.json.customers.length, 1);

    // Switch back to logo source for subsequent backup/restore assertion
    await httpReq({
      port, method: 'PUT', path: '/api/branding',
      headers: { Cookie: cookie, 'X-CSRF-Token': csrf, 'Content-Type': 'application/json' },
      body: JSON.stringify({ theme_source: 'logo' })
    });

    // Public branding reflects saved theme on login screen
    const pub = await httpReq({ port, path: '/api/branding/public' });
    assert.equal(pub.status, 200);
    assert.equal(pub.json.branding.theme_mode, 'dark');
    assert.equal(pub.json.branding.has_logo, true);

    // 5. Backup & restore preserves logo + theme settings even after removing logo
    const bkp = await createOnlineBackup(db, backupsDir);
    const delLogo = await httpReq({
      port, method: 'DELETE', path: '/api/branding/logo',
      headers: { Cookie: cookie, 'X-CSRF-Token': csrf }
    });
    assert.equal(delLogo.status, 200);
    assert.equal(delLogo.json.branding.has_logo, false);
    assert.equal((await httpReq({ port, path: '/api/branding/logo', headers: { Cookie: cookie } })).status, 404);

    await restoreFromBackup({
      currentDb: db, dbPath, backupsDir, backupFilePath: bkp.filePath,
      replaceDbHandle: (next) => { db = next; }
    });

    const afterRestore = await httpReq({ port, path: '/api/branding', headers: { Cookie: cookie } });
    assert.equal(afterRestore.json.branding.has_logo, true);
    assert.equal(afterRestore.json.branding.theme_mode, 'dark');
    const restoredLogo = await httpReq({ port, path: '/api/branding/logo', headers: { Cookie: cookie } });
    assert.equal(restoredLogo.status, 200);
    assert.ok(restoredLogo.buf.equals(webpBytes));

    // 6. Business isolation: second business has independent branding & cannot see first business's logo
    const biz2Id = crypto.randomUUID();
    const user2Id = crypto.randomUUID();
    const now = new Date().toISOString();
    db.prepare("INSERT INTO businesses (id, business_name, business_type, gst_enabled, created_at, updated_at) VALUES (?, 'Second Biz', 'other', 0, ?, ?)").run(biz2Id, now, now);
    db.prepare("INSERT INTO users (id, business_id, username, password_hash, role, is_active, created_at, updated_at) VALUES (?, ?, 'biz2_admin', ?, 'admin', 1, ?, ?)").run(user2Id, biz2Id, await hashPassword('Biz2Pass#1'), now, now);
    const login2 = await httpReq({
      port, method: 'POST', path: '/api/auth/login',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ username: 'biz2_admin', password: 'Biz2Pass#1' })
    });
    const cookie2 = String(login2.headers['set-cookie']).split(';')[0];
    const b2 = await httpReq({ port, path: '/api/branding', headers: { Cookie: cookie2 } });
    assert.equal(b2.json.branding.has_logo, false);
    assert.equal(b2.json.branding.theme_mode, 'light');
    assert.equal((await httpReq({ port, path: '/api/branding/logo', headers: { Cookie: cookie2 } })).status, 404);
  } finally {
    await new Promise((resolve) => server.close(resolve));
    try { db.close(); } catch { /* ignore */ }
    fs.rmSync(dir, { recursive: true, force: true });
  }
});
