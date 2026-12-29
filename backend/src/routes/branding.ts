import http from 'node:http';
import fs from 'node:fs';
import path from 'node:path';
import crypto from 'node:crypto';
import type { SqliteDb } from '../database/connection';
import type { SessionInfo } from '../auth/session';
import type { AppContext } from './api';
import { HttpError, readBinaryBody, readJsonBody, sendJson } from '../middleware/security';
import { MAX_LOGO_BYTES, validateImageBuffer } from '../domain/imageValidation';
import { writeAuditLog } from '../domain/audit';

interface BrandingRow {
  id: string;
  business_id: string;
  logo_filename: string | null;
  logo_mime: string | null;
  logo_width: number | null;
  logo_height: number | null;
  logo_size_bytes: number | null;
  logo_blob: Buffer | null;
  theme_mode: 'light' | 'dark';
  theme_source: 'logo' | 'preset' | 'manual';
  preset_id: string;
  generated_palette_json: string | null;
  manual_palette_json: string | null;
  sidebar_collapsed: number;
  updated_at: string;
}

const HEX_COLOR_RE = /^#[0-9a-fA-F]{6}$/;

function validatePaletteObject(obj: unknown, label: string): string | null {
  if (obj === undefined || obj === null) return null;
  if (typeof obj !== 'object' || Array.isArray(obj)) {
    throw new HttpError(400, `${label} must be an object`);
  }
  const allowedKeys = [
    'primary',
    'secondary',
    'accent',
    'dark',
    'light',
    'neutral',
    'sidebar',
    'darkSurface',
    'darkBackground',
    'background',
    'surface',
    'text'
  ];
  const out: Record<string, string> = {};
  for (const [k, v] of Object.entries(obj as Record<string, unknown>)) {
    if (!allowedKeys.includes(k)) continue;
    if (typeof v !== 'string' || !HEX_COLOR_RE.test(v.trim())) {
      throw new HttpError(400, `${label}.${k} must be a valid 6-digit HEX color`);
    }
    out[k] = v.trim().toLowerCase();
  }
  return Object.keys(out).length > 0 ? JSON.stringify(out) : null;
}

function safeJsonParse(raw: string | null): Record<string, string> | null {
  if (!raw) return null;
  try {
    return JSON.parse(raw) as Record<string, string>;
  } catch {
    return null;
  }
}

function ensureBrandingRow(db: SqliteDb, businessId: string): BrandingRow {
  const existing = db
    .prepare('SELECT * FROM business_branding WHERE business_id = ?')
    .get(businessId) as BrandingRow | undefined;
  if (existing) return existing;

  const id = crypto.randomUUID();
  const now = new Date().toISOString();
  db.prepare(`
    INSERT INTO business_branding (id, business_id, theme_mode, theme_source, preset_id, sidebar_collapsed, updated_at)
    VALUES (?, ?, 'light', 'preset', 'arvika-heritage', 0, ?)
  `).run(id, businessId, now);
  return db.prepare('SELECT * FROM business_branding WHERE business_id = ?').get(businessId) as BrandingRow;
}

function serializeBranding(row: BrandingRow, businessName?: string) {
  return {
    business_id: row.business_id,
    business_name: businessName,
    has_logo: Boolean(row.logo_filename || row.logo_blob),
    logo_mime: row.logo_mime,
    logo_width: row.logo_width,
    logo_height: row.logo_height,
    logo_size_bytes: row.logo_size_bytes,
    theme_mode: row.theme_mode,
    theme_source: row.theme_source,
    preset_id: row.preset_id,
    generated_palette: safeJsonParse(row.generated_palette_json),
    manual_palette: safeJsonParse(row.manual_palette_json),
    sidebar_collapsed: row.sidebar_collapsed === 1,
    updated_at: row.updated_at
  };
}

function resolveSafeLogoPath(logosDir: string, filename: string): string {
  const base = path.basename(filename);
  const resolved = path.resolve(logosDir, base);
  const rootResolved = path.resolve(logosDir);
  if (!resolved.startsWith(rootResolved + path.sep)) {
    throw new HttpError(400, 'Invalid logo reference');
  }
  return resolved;
}

function removeLogoFileIfExists(logosDir: string, filename: string | null): void {
  if (!filename) return;
  try {
    const p = resolveSafeLogoPath(logosDir, filename);
    if (fs.existsSync(p)) {
      fs.unlinkSync(p);
    }
  } catch {
    // Ignore missing file on cleanup
  }
}

export async function handleBrandingRequest(params: {
  ctx: AppContext;
  req: http.IncomingMessage;
  res: http.ServerResponse;
  url: URL;
  getAuthenticatedSession: (ctx: AppContext, req: http.IncomingMessage) => SessionInfo;
  assertCsrf: (req: http.IncomingMessage, session: SessionInfo) => void;
}): Promise<boolean> {
  const { ctx, req, res, url, getAuthenticatedSession, assertCsrf } = params;
  const method = (req.method || 'GET').toUpperCase();
  const pathname = url.pathname;
  const db = ctx.getDb();

  // Public non-sensitive branding for Login / Setup screens (seeded primary business only)
  if (method === 'GET' && pathname === '/api/branding/public') {
    const biz = db
      .prepare('SELECT id, business_name FROM businesses ORDER BY created_at ASC LIMIT 1')
      .get() as { id: string; business_name: string } | undefined;
    if (!biz) {
      sendJson(res, 200, { branding: null });
      return true;
    }
    const row = ensureBrandingRow(db, biz.id);
    sendJson(res, 200, { branding: serializeBranding(row, biz.business_name) });
    return true;
  }

  // Public logo image fetch for Login screen (primary business) or authenticated session's business
  if (method === 'GET' && pathname === '/api/branding/logo') {
    let businessId: string | undefined;
    try {
      const session = getAuthenticatedSession(ctx, req);
      businessId = session.businessId;
    } catch {
      const biz = db
        .prepare('SELECT id FROM businesses ORDER BY created_at ASC LIMIT 1')
        .get() as { id: string } | undefined;
      businessId = biz?.id;
    }
    if (!businessId) {
      throw new HttpError(404, 'Logo not found');
    }

    const row = ensureBrandingRow(db, businessId);
    if (!row.logo_filename && !row.logo_blob) {
      throw new HttpError(404, 'No logo uploaded');
    }

    let bytes: Buffer | null = null;
    if (row.logo_filename) {
      const diskPath = resolveSafeLogoPath(ctx.paths.logosDir, row.logo_filename);
      if (fs.existsSync(diskPath)) {
        bytes = fs.readFileSync(diskPath);
      }
    }
    // Restore local file cleanly from SQLite blob if database was restored on a new machine
    if (!bytes && row.logo_blob) {
      bytes = Buffer.from(row.logo_blob);
      if (row.logo_filename) {
        fs.mkdirSync(ctx.paths.logosDir, { recursive: true });
        fs.writeFileSync(resolveSafeLogoPath(ctx.paths.logosDir, row.logo_filename), bytes);
      }
    }
    if (!bytes) {
      throw new HttpError(404, 'Logo file missing');
    }

    res.writeHead(200, {
      'Content-Type': row.logo_mime || 'image/png',
      'Content-Length': bytes.length,
      'Cache-Control': 'no-store'
    });
    res.end(bytes);
    return true;
  }

  // Authenticated branding endpoints
  if (pathname === '/api/branding') {
    const session = getAuthenticatedSession(ctx, req);
    if (method === 'GET') {
      const row = ensureBrandingRow(db, session.businessId);
      sendJson(res, 200, { branding: serializeBranding(row, session.businessName) });
      return true;
    }
    if (method === 'PUT') {
      assertCsrf(req, session);
      const body = await readJsonBody(req);
      const current = ensureBrandingRow(db, session.businessId);

      const themeMode = body.theme_mode ?? current.theme_mode;
      if (themeMode !== 'light' && themeMode !== 'dark') {
        throw new HttpError(400, 'theme_mode must be light or dark');
      }

      const themeSource = body.theme_source ?? current.theme_source;
      if (themeSource !== 'logo' && themeSource !== 'preset' && themeSource !== 'manual') {
        throw new HttpError(400, 'theme_source must be logo, preset, or manual');
      }

      const presetId =
        typeof body.preset_id === 'string' && /^[a-z0-9_-]{1,32}$/.test(body.preset_id.trim())
          ? body.preset_id.trim()
          : current.preset_id;

      const generatedJson =
        body.generated_palette !== undefined
          ? validatePaletteObject(body.generated_palette, 'generated_palette')
          : current.generated_palette_json;

      const manualJson =
        body.manual_palette !== undefined
          ? validatePaletteObject(body.manual_palette, 'manual_palette')
          : current.manual_palette_json;

      const sidebarCollapsed =
        body.sidebar_collapsed !== undefined
          ? (body.sidebar_collapsed ? 1 : 0)
          : current.sidebar_collapsed;

      const now = new Date().toISOString();
      db.prepare(`
        UPDATE business_branding
        SET theme_mode = ?, theme_source = ?, preset_id = ?,
            generated_palette_json = ?, manual_palette_json = ?,
            sidebar_collapsed = ?, updated_at = ?
        WHERE business_id = ?
      `).run(
        themeMode,
        themeSource,
        presetId,
        generatedJson,
        manualJson,
        sidebarCollapsed,
        now,
        session.businessId
      );

      writeAuditLog(db, {
        businessId: session.businessId,
        userId: session.userId,
        entityType: 'branding',
        entityId: session.businessId,
        action: 'theme_updated',
        details: { themeMode, themeSource, presetId }
      });

      const updated = ensureBrandingRow(db, session.businessId);
      sendJson(res, 200, { branding: serializeBranding(updated, session.businessName) });
      return true;
    }
  }

  if (pathname === '/api/branding/logo') {
    const session = getAuthenticatedSession(ctx, req);
    assertCsrf(req, session);

    if (method === 'POST') {
      const contentType = String(req.headers['content-type'] || '').split(';')[0].trim().toLowerCase();
      if (!['image/png', 'image/jpeg', 'image/jpg', 'image/webp'].includes(contentType)) {
        throw new HttpError(415, 'Logo must be uploaded as image/png, image/jpeg, or image/webp');
      }

      const rawBuf = await readBinaryBody(req, MAX_LOGO_BYTES);
      let validated;
      try {
        validated = validateImageBuffer(rawBuf, contentType);
      } catch (err) {
        throw new HttpError(400, err instanceof Error ? err.message : 'Invalid image file');
      }

      const current = ensureBrandingRow(db, session.businessId);
      const newFilename = `${crypto.randomUUID()}.${validated.ext}`;
      const targetPath = resolveSafeLogoPath(ctx.paths.logosDir, newFilename);

      fs.mkdirSync(ctx.paths.logosDir, { recursive: true });
      fs.writeFileSync(targetPath, rawBuf);

      const now = new Date().toISOString();
      try {
        db.prepare(`
          UPDATE business_branding
          SET logo_filename = ?, logo_mime = ?, logo_width = ?, logo_height = ?,
              logo_size_bytes = ?, logo_blob = ?, updated_at = ?
          WHERE business_id = ?
        `).run(
          newFilename,
          validated.mimeType,
          validated.width,
          validated.height,
          rawBuf.length,
          rawBuf,
          now,
          session.businessId
        );
        removeLogoFileIfExists(ctx.paths.logosDir, current.logo_filename);
      } catch (err) {
        removeLogoFileIfExists(ctx.paths.logosDir, newFilename);
        throw err;
      }

      writeAuditLog(db, {
        businessId: session.businessId,
        userId: session.userId,
        entityType: 'branding',
        entityId: session.businessId,
        action: 'logo_uploaded',
        details: { mime: validated.mimeType, width: validated.width, height: validated.height, sizeBytes: rawBuf.length }
      });

      const updated = ensureBrandingRow(db, session.businessId);
      sendJson(res, 200, { branding: serializeBranding(updated, session.businessName) });
      return true;
    }

    if (method === 'DELETE') {
      const current = ensureBrandingRow(db, session.businessId);
      const now = new Date().toISOString();
      db.prepare(`
        UPDATE business_branding
        SET logo_filename = NULL, logo_mime = NULL, logo_width = NULL,
            logo_height = NULL, logo_size_bytes = NULL, logo_blob = NULL,
            theme_source = CASE WHEN theme_source = 'logo' THEN 'preset' ELSE theme_source END,
            updated_at = ?
        WHERE business_id = ?
      `).run(now, session.businessId);

      removeLogoFileIfExists(ctx.paths.logosDir, current.logo_filename);

      writeAuditLog(db, {
        businessId: session.businessId,
        userId: session.userId,
        entityType: 'branding',
        entityId: session.businessId,
        action: 'logo_removed'
      });

      const updated = ensureBrandingRow(db, session.businessId);
      sendJson(res, 200, { branding: serializeBranding(updated, session.businessName) });
      return true;
    }
  }

  return false;
}
