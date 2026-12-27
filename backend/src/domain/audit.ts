import crypto from 'node:crypto';
import type { SqliteDb } from '../database/connection';

export function writeAuditLog(
  db: SqliteDb,
  params: {
    businessId: string;
    userId: string | null;
    entityType: string;
    entityId: string;
    action: string;
    details?: Record<string, unknown>;
  }
): void {
  db.prepare(`
    INSERT INTO audit_logs (id, business_id, user_id, entity_type, entity_id, action, details_json, created_at)
    VALUES (?, ?, ?, ?, ?, ?, ?, ?)
  `).run(
    crypto.randomUUID(),
    params.businessId,
    params.userId,
    params.entityType,
    params.entityId,
    params.action,
    params.details ? JSON.stringify(params.details) : null,
    new Date().toISOString()
  );
}
