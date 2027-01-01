import http from 'node:http';
import crypto from 'node:crypto';
import path from 'node:path';
import type { SqliteDb } from '../database/connection';
import type { AppPaths } from '../database/paths';
import { SEEDED_BUSINESS_NAME } from '../database/migrations';
import {
  createOnlineBackup,
  listBackups,
  restoreFromBackup
} from '../database/backup';
import { hashPassword, verifyPassword } from '../auth/password';
import { LoginRateLimiter } from '../auth/rateLimit';
import {
  SESSION_COOKIE_NAME,
  DEFAULT_SESSION_TTL_MS,
  buildClearSessionCookie,
  buildSessionCookie,
  createSession,
  parseCookieHeader,
  revokeSessionByToken,
  validateSessionToken,
  type SessionInfo
} from '../auth/session';
import {
  HttpError,
  readJsonBody,
  sendJson,
  verifyCsrfToken
} from '../middleware/security';
import { handlePhase1Request } from './phase1';
import { handleBrandingRequest } from './branding';
import {
  validateOptionalEmail,
  validateOptionalGstin,
  validateOptionalPhone,
  validateOptionalStateCode
} from '../domain/validation';

export interface AppContext {
  getDb: () => SqliteDb;
  setDb: (db: SqliteDb) => void;
  paths: AppPaths;
  version: string;
  startedAt: number;
  rateLimiter: LoginRateLimiter;
  requestShutdown: () => void;
}

function cleanString(value: unknown, field: string, maxLen: number, required = false): string | null {
  if (value === undefined || value === null || value === '') {
    if (required) throw new HttpError(400, `${field} is required`);
    return null;
  }
  if (typeof value !== 'string') {
    throw new HttpError(400, `${field} must be a string`);
  }
  const trimmed = value.trim();
  if (required && trimmed.length === 0) {
    throw new HttpError(400, `${field} is required`);
  }
  if (trimmed.length > maxLen) {
    throw new HttpError(400, `${field} must be at most ${maxLen} characters`);
  }
  return trimmed.length === 0 ? null : trimmed;
}

function validatePasswordInput(value: unknown, field: string, maxLen = 128): string {
  if (value === undefined || value === null || value === '') {
    throw new HttpError(400, `${field} is required`);
  }
  if (typeof value !== 'string') {
    throw new HttpError(400, `${field} must be a string`);
  }
  if (value.length === 0) {
    throw new HttpError(400, `${field} is required`);
  }
  if (value.length > maxLen) {
    throw new HttpError(400, `${field} must be at most ${maxLen} characters`);
  }
  return value;
}

function getAuthenticatedSession(ctx: AppContext, req: http.IncomingMessage): SessionInfo {
  const cookies = parseCookieHeader(req.headers.cookie);
  const rawToken = cookies[SESSION_COOKIE_NAME];
  const session = validateSessionToken(ctx.getDb(), rawToken);
  if (!session) {
    throw new HttpError(401, 'Authentication required');
  }
  return session;
}

function assertCsrf(req: http.IncomingMessage, session: SessionInfo): void {
  const token = req.headers['x-csrf-token'];
  const provided = Array.isArray(token) ? token[0] : token;
  if (!verifyCsrfToken(provided, session.csrfToken)) {
    throw new HttpError(403, 'Invalid or missing CSRF token');
  }
}

export async function handleApiRequest(
  ctx: AppContext,
  req: http.IncomingMessage,
  res: http.ServerResponse,
  url: URL
): Promise<boolean> {
  const method = (req.method || 'GET').toUpperCase();
  const pathname = url.pathname;

  if (!pathname.startsWith('/api/')) {
    return false;
  }

  // Non-sensitive health endpoint
  if (method === 'GET' && pathname === '/api/health') {
    sendJson(res, 200, {
      status: 'ok',
      version: ctx.version,
      uptimeSeconds: Math.floor((Date.now() - ctx.startedAt) / 1000)
    });
    return true;
  }

  // Setup status
  if (method === 'GET' && pathname === '/api/setup/status') {
    const row = ctx
      .getDb()
      .prepare("SELECT COUNT(*) AS count FROM users WHERE role = 'admin'")
      .get() as { count: number };
    sendJson(res, 200, {
      setupRequired: row.count === 0,
      businessName: SEEDED_BUSINESS_NAME
    });
    return true;
  }

  // First-run admin setup
  if (method === 'POST' && pathname === '/api/setup/admin') {
    const db = ctx.getDb();
    const existingAdmin = db
      .prepare("SELECT COUNT(*) AS count FROM users WHERE role = 'admin'")
      .get() as { count: number };
    if (existingAdmin.count > 0) {
      throw new HttpError(409, 'Administrator account is already configured');
    }

    const body = await readJsonBody(req);
    const username = cleanString(body.username, 'username', 64, true)!;
    const password = validatePasswordInput(body.password, 'password', 128);
    const confirmPassword = validatePasswordInput(body.confirmPassword, 'confirmPassword', 128);

    if (!/^[a-zA-Z0-9._-]{3,64}$/.test(username)) {
      throw new HttpError(400, 'Username must be 3-64 characters (letters, numbers, ., _, -)');
    }
    if (password.length < 8) {
      throw new HttpError(400, 'Password must be at least 8 characters long');
    }
    if (password !== confirmPassword) {
      throw new HttpError(400, 'Passwords do not match');
    }

    const business = db
      .prepare('SELECT id, business_name FROM businesses WHERE business_name = ?')
      .get(SEEDED_BUSINESS_NAME) as { id: string; business_name: string } | undefined;
    if (!business) {
      throw new HttpError(500, 'Initial business record not found');
    }

    const passwordHash = await hashPassword(password);
    const userId = crypto.randomUUID();
    const now = new Date().toISOString();

    const setupTx = db.transaction(() => {
      const checkAgain = db
        .prepare("SELECT COUNT(*) AS count FROM users WHERE role = 'admin'")
        .get() as { count: number };
      if (checkAgain.count > 0) {
        throw new HttpError(409, 'Administrator account is already configured');
      }
      const existingUser = db
        .prepare('SELECT id FROM users WHERE lower(username) = lower(?)')
        .get(username) as { id: string } | undefined;
      if (existingUser) {
        throw new HttpError(409, 'Username already exists');
      }
      try {
        db.prepare(`
          INSERT INTO users (id, business_id, username, password_hash, role, is_active, created_at, updated_at)
          VALUES (?, ?, ?, ?, 'admin', 1, ?, ?)
        `).run(userId, business.id, username, passwordHash, now, now);
      } catch (err) {
        if (err instanceof Error && err.message.includes('UNIQUE constraint failed')) {
          throw new HttpError(409, 'Username already exists');
        }
        throw err;
      }
    });
    setupTx();

    sendJson(res, 201, {
      user: {
        id: userId,
        username,
        role: 'admin',
        businessName: business.business_name
      }
    });
    return true;
  }

  // Login
  if (method === 'POST' && pathname === '/api/auth/login') {
    const body = await readJsonBody(req);
    const username = cleanString(body.username, 'username', 64, true)!;
    const password = validatePasswordInput(body.password, 'password', 128);

    const rateKey = `${req.socket.remoteAddress || 'local'}:${username.toLowerCase()}`;
    if (ctx.rateLimiter.isBlocked(rateKey)) {
      throw new HttpError(429, 'Too many failed login attempts. Please wait a minute and try again.');
    }

    const db = ctx.getDb();
    const user = db
      .prepare(`
        SELECT u.id, u.business_id, u.username, u.password_hash, u.role, u.is_active,
               b.business_name, b.gst_enabled, b.gstin
        FROM users u
        JOIN businesses b ON b.id = u.business_id
        WHERE lower(u.username) = lower(?)
      `)
      .get(username) as
      | {
          id: string;
          business_id: string;
          username: string;
          password_hash: string;
          role: string;
          is_active: number;
          business_name: string;
          gst_enabled: number;
          gstin: string | null;
        }
      | undefined;

    if (!user || user.is_active !== 1) {
      ctx.rateLimiter.recordFailure(rateKey);
      throw new HttpError(401, 'Invalid username or password');
    }

    const valid = await verifyPassword(password, user.password_hash);
    if (!valid) {
      ctx.rateLimiter.recordFailure(rateKey);
      throw new HttpError(401, 'Invalid username or password');
    }

    ctx.rateLimiter.reset(rateKey);
    const session = createSession(db, user.id, user.business_id, DEFAULT_SESSION_TTL_MS);

    sendJson(
      res,
      200,
      {
        user: {
          id: user.id,
          username: user.username,
          role: user.role,
          businessName: user.business_name,
          gstEnabled: user.gst_enabled === 1,
          gstin: user.gst_enabled === 1 && user.gstin ? user.gstin : null
        },
        csrfToken: session.csrfToken
      },
      {
        'Set-Cookie': buildSessionCookie(session.rawToken, Math.floor(DEFAULT_SESSION_TTL_MS / 1000))
      }
    );
    return true;
  }

  // Logout
  if (method === 'POST' && pathname === '/api/auth/logout') {
    const cookies = parseCookieHeader(req.headers.cookie);
    const rawToken = cookies[SESSION_COOKIE_NAME];
    const session = validateSessionToken(ctx.getDb(), rawToken);
    if (session) {
      assertCsrf(req, session);
    }
    revokeSessionByToken(ctx.getDb(), rawToken);
    sendJson(
      res,
      200,
      { ok: true },
      { 'Set-Cookie': buildClearSessionCookie() }
    );
    return true;
  }

  // Current user
  if (method === 'GET' && pathname === '/api/auth/me') {
    const session = getAuthenticatedSession(ctx, req);
    sendJson(res, 200, {
      user: {
        id: session.userId,
        username: session.username,
        role: session.role,
        businessName: session.businessName,
        gstEnabled: session.gstEnabled,
        gstin: session.gstin
      },
      csrfToken: session.csrfToken
    });
    return true;
  }

  // Customers: list & search (business scoped strictly from session)
  if (method === 'GET' && pathname === '/api/customers') {
    const session = getAuthenticatedSession(ctx, req);
    const query = (url.searchParams.get('q') || '').trim();
    const db = ctx.getDb();

    const rows = query
      ? db
          .prepare(`
            SELECT id, customer_name, phone, email, address, gstin, state_code, created_at, updated_at
            FROM customers
            WHERE business_id = ?
              AND (customer_name LIKE ? OR COALESCE(phone, '') LIKE ? OR COALESCE(email, '') LIKE ?)
            ORDER BY created_at DESC
          `)
          .all(session.businessId, `%${query}%`, `%${query}%`, `%${query}%`)
      : db
          .prepare(`
            SELECT id, customer_name, phone, email, address, gstin, state_code, created_at, updated_at
            FROM customers
            WHERE business_id = ?
            ORDER BY created_at DESC
          `)
          .all(session.businessId);

    sendJson(res, 200, { customers: rows });
    return true;
  }

  // Customers: create (never trusts frontend business_id)
  if (method === 'POST' && pathname === '/api/customers') {
    const session = getAuthenticatedSession(ctx, req);
    assertCsrf(req, session);
    const body = await readJsonBody(req);

    const customerName = cleanString(body.customer_name, 'customer_name', 150, true)!;
    const phone = validateOptionalPhone(cleanString(body.phone, 'phone', 30, false));
    const email = validateOptionalEmail(cleanString(body.email, 'email', 150, false));
    const address = cleanString(body.address, 'address', 500, false);
    const gstin = validateOptionalGstin(cleanString(body.gstin, 'gstin', 15, false));
    const stateCode = validateOptionalStateCode(cleanString(body.state_code, 'state_code', 4, false));

    const id = crypto.randomUUID();
    const now = new Date().toISOString();
    const db = ctx.getDb();

    db.prepare(`
      INSERT INTO customers (id, business_id, customer_name, phone, email, address, gstin, state_code, created_at, updated_at)
      VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
    `).run(id, session.businessId, customerName, phone, email, address, gstin, stateCode, now, now);

    const created = db
      .prepare(`
        SELECT id, customer_name, phone, email, address, gstin, state_code, created_at, updated_at
        FROM customers
        WHERE id = ? AND business_id = ?
      `)
      .get(id, session.businessId);

    sendJson(res, 201, { customer: created });
    return true;
  }

  // Customers: update & delete
  const customerMatch = /^\/api\/customers\/([a-zA-Z0-9-]+)$/.exec(pathname);
  if (customerMatch) {
    const customerId = customerMatch[1];
    const session = getAuthenticatedSession(ctx, req);
    assertCsrf(req, session);
    const db = ctx.getDb();

    if (method === 'PUT') {
      const body = await readJsonBody(req);
      const customerName = cleanString(body.customer_name, 'customer_name', 150, true)!;
      const phone = validateOptionalPhone(cleanString(body.phone, 'phone', 30, false));
      const email = validateOptionalEmail(cleanString(body.email, 'email', 150, false));
      const address = cleanString(body.address, 'address', 500, false);
      const gstin = validateOptionalGstin(cleanString(body.gstin, 'gstin', 15, false));
      const stateCode = validateOptionalStateCode(cleanString(body.state_code, 'state_code', 4, false));

      const now = new Date().toISOString();
      const info = db
        .prepare(`
          UPDATE customers
          SET customer_name = ?, phone = ?, email = ?, address = ?, gstin = ?, state_code = ?, updated_at = ?
          WHERE id = ? AND business_id = ?
        `)
        .run(customerName, phone, email, address, gstin, stateCode, now, customerId, session.businessId);

      if (info.changes === 0) {
        throw new HttpError(404, 'Customer not found');
      }

      const updated = db
        .prepare(`
          SELECT id, customer_name, phone, email, address, gstin, state_code, created_at, updated_at
          FROM customers
          WHERE id = ? AND business_id = ?
        `)
        .get(customerId, session.businessId);

      sendJson(res, 200, { customer: updated });
      return true;
    }

    if (method === 'DELETE') {
      const info = db
        .prepare('DELETE FROM customers WHERE id = ? AND business_id = ?')
        .run(customerId, session.businessId);
      if (info.changes === 0) {
        throw new HttpError(404, 'Customer not found');
      }
      sendJson(res, 200, { ok: true });
      return true;
    }
  }

  // Backup: list
  if (method === 'GET' && pathname === '/api/backup/list') {
    getAuthenticatedSession(ctx, req);
    sendJson(res, 200, {
      backupsDir: ctx.paths.backupsDir,
      backups: listBackups(ctx.paths.backupsDir)
    });
    return true;
  }

  // Backup: create online WAL-safe backup
  if (method === 'POST' && pathname === '/api/backup') {
    const session = getAuthenticatedSession(ctx, req);
    assertCsrf(req, session);
    const result = await createOnlineBackup(ctx.getDb(), ctx.paths.backupsDir);
    sendJson(res, 201, { backup: result });
    return true;
  }

  // Backup: restore from backup file inside backupsDir
  if (method === 'POST' && pathname === '/api/backup/restore') {
    const session = getAuthenticatedSession(ctx, req);
    assertCsrf(req, session);
    const body = await readJsonBody(req);
    const filename = cleanString(body.filename, 'filename', 255, true)!;

    // Prevent path traversal strictly
    const safeName = path.basename(filename);
    if (safeName !== filename || !safeName.endsWith('.db')) {
      throw new HttpError(400, 'Invalid backup filename');
    }

    const candidatePath = path.join(ctx.paths.backupsDir, safeName);
    try {
      const restored = await restoreFromBackup({
        currentDb: ctx.getDb(),
        dbPath: ctx.paths.dbPath,
        backupsDir: ctx.paths.backupsDir,
        backupFilePath: candidatePath,
        replaceDbHandle: (newDb) => ctx.setDb(newDb),
        activeSessionId: session.sessionId
      });

      const headers = restored.requiresRelogin
        ? { 'Set-Cookie': buildClearSessionCookie() }
        : undefined;
      sendJson(
        res,
        200,
        {
          restored,
          requiresRelogin: restored.requiresRelogin,
          sessionPreserved: restored.sessionPreserved
        },
        headers
      );
    } catch (err) {
      const msg = err instanceof Error ? err.message : 'Restore failed';
      if (msg.startsWith('Invalid backup:')) {
        throw new HttpError(400, msg);
      }
      throw err;
    }
    return true;
  }

  // Graceful application shutdown
  if (method === 'POST' && pathname === '/api/app/shutdown') {
    const session = getAuthenticatedSession(ctx, req);
    assertCsrf(req, session);
    sendJson(res, 200, { ok: true, message: 'Shutting down ARVIKA backend...' });
    setTimeout(() => ctx.requestShutdown(), 150);
    return true;
  }

  // Delegate branding routes
  const handledBranding = await handleBrandingRequest({
    ctx,
    req,
    res,
    url,
    getAuthenticatedSession,
    assertCsrf
  });
  if (handledBranding) {
    return true;
  }

  // Delegate Phase 1 business routes
  const handledPhase1 = await handlePhase1Request({
    ctx,
    req,
    res,
    url,
    getAuthenticatedSession,
    assertCsrf
  });
  if (handledPhase1) {
    return true;
  }

  throw new HttpError(404, 'API endpoint not found');
}
