import Database from 'better-sqlite3';

export type SqliteDb = Database.Database;

export function openDatabase(dbPath: string): SqliteDb {
  const db = new Database(dbPath);
  db.pragma('foreign_keys = ON');
  db.pragma('journal_mode = WAL');
  db.pragma('busy_timeout = 5000');

  const fk = db.pragma('foreign_keys', { simple: true });
  if (fk !== 1) {
    db.close();
    throw new Error('Failed to enforce SQLite foreign keys');
  }

  return db;
}

export function runIntegrityCheck(db: SqliteDb): { ok: boolean; result: string } {
  const result = String(db.pragma('integrity_check', { simple: true }));
  return { ok: result.toLowerCase() === 'ok', result };
}
