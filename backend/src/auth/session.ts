import crypto from 'node:crypto';
import type { SqliteDb } from '../database/connection';

export const SESSION_COOKIE_NAME = 'arvika_session';
export const DEFAULT_SESSION_TTL_MS = 8 * 60 * 60 * 1000; // 8 hours

export interface SessionInfo {
  sessionId: string;
  userId: string;
  username: string;
  role: string;
  businessId: string;
  businessName: string;
  gstEnabled: boolean;
  gstin: string | null;
  csrfToken: string;
  expiresAt: string;
}

export function hashSessionToken(rawToken: string): string {
  return crypto.createHash('sha256').update(rawToken, 'utf8').digest('hex');
}

export function createSession(
  db: SqliteDb,
  userId: string,
  businessId: string,
  ttlMs = DEFAULT_SESSION_TTL_MS
): { rawToken: string; csrfToken: string; expiresAt: string; sessionId: string } {
  const sessionId = crypto.randomUUID();
  const rawToken = crypto.randomBytes(32).toString('hex');
  const tokenHash = hashSessionToken(rawToken);
  const csrfToken = crypto.randomBytes(24).toString('hex');
  const now = new Date();
  const expires = new Date(now.getTime() + ttlMs);

  db.prepare(`
    INSERT INTO sessions (
      id, user_id, business_id, token_hash, csrf_token,
      created_at, expires_at, revoked_at, last_activity_at
    ) VALUES (?, ?, ?, ?, ?, ?, ?, NULL, ?)
  `).run(
    sessionId,
    userId,
    businessId,
    tokenHash,
    csrfToken,
    now.toISOString(),
    expires.toISOString(),
    now.toISOString()
  );

  return { rawToken, csrfToken, expiresAt: expires.toISOString(), sessionId };
}

export function validateSessionToken(db: SqliteDb, rawToken: string | undefined): SessionInfo | null {
  if (!rawToken || rawToken.length < 32) {
    return null;
  }

  const tokenHash = hashSessionToken(rawToken);
  const row = db
    .prepare(`
      SELECT
        s.id AS session_id,
        s.user_id,
        s.business_id,
        s.csrf_token,
        s.expires_at,
        s.revoked_at,
        u.username,
        u.role,
        u.is_active,
        b.business_name,
        b.gst_enabled,
        b.gstin
      FROM sessions s
      JOIN users u ON u.id = s.user_id
      JOIN businesses b ON b.id = s.business_id
      WHERE s.token_hash = ?
    `)
    .get(tokenHash) as
    | {
        session_id: string;
        user_id: string;
        business_id: string;
        csrf_token: string;
        expires_at: string;
        revoked_at: string | null;
        username: string;
        role: string;
        is_active: number;
        business_name: string;
        gst_enabled: number;
        gstin: string | null;
      }
    | undefined;

  if (!row) return null;
  if (row.revoked_at !== null) return null;
  if (row.is_active !== 1) return null;
  if (new Date(row.expires_at).getTime() <= Date.now()) return null;

  db.prepare('UPDATE sessions SET last_activity_at = ? WHERE id = ?').run(
    new Date().toISOString(),
    row.session_id
  );

  return {
    sessionId: row.session_id,
    userId: row.user_id,
    username: row.username,
    role: row.role,
    businessId: row.business_id,
    businessName: row.business_name,
    gstEnabled: row.gst_enabled === 1,
    gstin: row.gst_enabled === 1 && row.gstin ? row.gstin : null,
    csrfToken: row.csrf_token,
    expiresAt: row.expires_at
  };
}

export function revokeSessionByToken(db: SqliteDb, rawToken: string | undefined): void {
  if (!rawToken) return;
  const tokenHash = hashSessionToken(rawToken);
  db.prepare('UPDATE sessions SET revoked_at = ? WHERE token_hash = ? AND revoked_at IS NULL').run(
    new Date().toISOString(),
    tokenHash
  );
}

export function parseCookieHeader(cookieHeader: string | undefined): Record<string, string> {
  const cookies: Record<string, string> = {};
  if (!cookieHeader) return cookies;
  for (const part of cookieHeader.split(';')) {
    const idx = part.indexOf('=');
    if (idx === -1) continue;
    const key = part.slice(0, idx).trim();
    const val = part.slice(idx + 1).trim();
    if (!key) continue;
    try {
      cookies[key] = decodeURIComponent(val);
    } catch {
      // Skip malformed percent-encoding instead of throwing URIError -> 500
    }
  }
  return cookies;
}

export function buildSessionCookie(rawToken: string, maxAgeSeconds: number): string {
  return `${SESSION_COOKIE_NAME}=${encodeURIComponent(rawToken)}; Path=/; HttpOnly; SameSite=Strict; Max-Age=${maxAgeSeconds}`;
}

export function buildClearSessionCookie(): string {
  return `${SESSION_COOKIE_NAME}=; Path=/; HttpOnly; SameSite=Strict; Max-Age=0`;
}
