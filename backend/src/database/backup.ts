import fs from 'node:fs';
import path from 'node:path';
import Database from 'better-sqlite3';
import { openDatabase, runIntegrityCheck, type SqliteDb } from './connection';
import { runMigrations } from './migrations';

export interface BackupMetadata {
  filename: string;
  filePath: string;
  sizeBytes: number;
  createdAt: string;
  integrityCheck: string;
}

export interface RestoreResult {
  restoredFrom: string;
  safetyBackupPath: string;
  integrityCheck: string;
  businessCount: number;
  customerCount: number;
}

function makeTimestamp(): string {
  return new Date().toISOString().replace(/[:.]/g, '-');
}

export async function createOnlineBackup(
  db: SqliteDb,
  backupsDir: string,
  prefix = 'arvika-backup'
): Promise<BackupMetadata> {
  fs.mkdirSync(backupsDir, { recursive: true });
  const filename = `${prefix}-${makeTimestamp()}.db`;
  const destPath = path.join(backupsDir, filename);

  await db.backup(destPath);

  if (!fs.existsSync(destPath)) {
    throw new Error('Backup file was not created');
  }

  let verifyDb: SqliteDb | null = null;
  try {
    verifyDb = new Database(destPath, { readonly: true });
    const check = runIntegrityCheck(verifyDb);
    if (!check.ok) {
      fs.unlinkSync(destPath);
      throw new Error(`Backup integrity check failed: ${check.result}`);
    }
    const stat = fs.statSync(destPath);
    return {
      filename,
      filePath: destPath,
      sizeBytes: stat.size,
      createdAt: new Date().toISOString(),
      integrityCheck: check.result
    };
  } finally {
    verifyDb?.close();
  }
}

export function listBackups(backupsDir: string): Array<{
  filename: string;
  sizeBytes: number;
  createdAt: string;
}> {
  if (!fs.existsSync(backupsDir)) {
    return [];
  }
  return fs
    .readdirSync(backupsDir)
    .filter((f) => f.endsWith('.db') && !f.includes('.tmp'))
    .map((filename) => {
      const full = path.join(backupsDir, filename);
      const stat = fs.statSync(full);
      return {
        filename,
        sizeBytes: stat.size,
        createdAt: stat.mtime.toISOString()
      };
    })
    .sort((a, b) => b.createdAt.localeCompare(a.createdAt));
}

export function validateBackupFile(candidatePath: string): {
  ok: boolean;
  reason?: string;
} {
  if (!fs.existsSync(candidatePath)) {
    return { ok: false, reason: 'Backup file does not exist' };
  }

  const stat = fs.statSync(candidatePath);
  if (stat.size < 100) {
    return { ok: false, reason: 'Backup file is too small to be a valid SQLite database' };
  }

  let probe: SqliteDb | null = null;
  try {
    // Validate SQLite header magic bytes before opening
    const fd = fs.openSync(candidatePath, 'r');
    const header = Buffer.alloc(16);
    fs.readSync(fd, header, 0, 16, 0);
    fs.closeSync(fd);
    if (header.toString('utf8') !== 'SQLite format 3\0') {
      return { ok: false, reason: 'File is not a valid SQLite 3 database' };
    }

    probe = new Database(candidatePath, { readonly: true });
    const integrity = runIntegrityCheck(probe);
    if (!integrity.ok) {
      return { ok: false, reason: `Integrity check failed: ${integrity.result}` };
    }

    const tables = probe
      .prepare("SELECT name FROM sqlite_master WHERE type='table'")
      .all() as Array<{ name: string }>;
    const tableSet = new Set(tables.map((t) => t.name));

    for (const required of ['schema_migrations', 'businesses', 'users', 'customers', 'sessions']) {
      if (!tableSet.has(required)) {
        return { ok: false, reason: `Backup is missing required ARVIKA table: ${required}` };
      }
    }

    const migrations = probe
      .prepare('SELECT version FROM schema_migrations')
      .all() as Array<{ version: string }>;
    if (migrations.length === 0) {
      return { ok: false, reason: 'Backup contains no applied schema migrations' };
    }

    return { ok: true };
  } catch (err) {
    return {
      ok: false,
      reason: err instanceof Error ? err.message : 'Unable to validate backup file'
    };
  } finally {
    probe?.close();
  }
}

export async function restoreFromBackup(options: {
  currentDb: SqliteDb;
  dbPath: string;
  backupsDir: string;
  backupFilePath: string;
  replaceDbHandle: (newDb: SqliteDb) => void;
}): Promise<RestoreResult> {
  const { currentDb, dbPath, backupsDir, backupFilePath, replaceDbHandle } = options;

  // 1. Validate candidate backup BEFORE touching current DB
  const validation = validateBackupFile(backupFilePath);
  if (!validation.ok) {
    throw new Error(`Invalid backup: ${validation.reason}`);
  }

  // 2. Create a verified safety backup of the current DB
  const safety = await createOnlineBackup(currentDb, backupsDir, 'arvika-safety-before-restore');

  // 3. Close active connection cleanly
  currentDb.close();

  // Remove stale WAL/SHM sidecar files before replacing the main DB file
  const removeSidecars = () => {
    for (const suffix of ['-wal', '-shm', '-journal']) {
      const f = dbPath + suffix;
      if (fs.existsSync(f)) {
        fs.unlinkSync(f);
      }
    }
  };

  let restoredDb: SqliteDb | null = null;
  try {
    const tempPath = `${dbPath}.restore.tmp`;
    fs.copyFileSync(backupFilePath, tempPath);
    removeSidecars();
    fs.renameSync(tempPath, dbPath);

    restoredDb = openDatabase(dbPath);
    runMigrations(restoredDb);
    const check = runIntegrityCheck(restoredDb);
    if (!check.ok) {
      throw new Error(`Restored database failed integrity check: ${check.result}`);
    }

    const businessCount = (
      restoredDb.prepare('SELECT COUNT(*) AS count FROM businesses').get() as { count: number }
    ).count;
    const customerCount = (
      restoredDb.prepare('SELECT COUNT(*) AS count FROM customers').get() as { count: number }
    ).count;

    replaceDbHandle(restoredDb);

    return {
      restoredFrom: path.basename(backupFilePath),
      safetyBackupPath: safety.filePath,
      integrityCheck: check.result,
      businessCount,
      customerCount
    };
  } catch (err) {
    restoredDb?.close();
    // Roll back to safety backup
    try {
      removeSidecars();
      fs.copyFileSync(safety.filePath, dbPath);
      const recovered = openDatabase(dbPath);
      replaceDbHandle(recovered);
    } catch {
      // Leave safety backup intact on disk for manual recovery
    }
    throw err;
  }
}
