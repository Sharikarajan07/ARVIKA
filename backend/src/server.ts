import fs from 'node:fs';
import path from 'node:path';
import { execFile } from 'node:child_process';
import { resolveAppPaths } from './database/paths';
import { openDatabase, runIntegrityCheck, type SqliteDb } from './database/connection';
import { runMigrations } from './database/migrations';
import { LoginRateLimiter } from './auth/rateLimit';
import { createAppServer } from './app';

const APP_VERSION = '2.1.0';
const DEFAULT_PORT = 43127;
const HOST = '127.0.0.1';

function isPidAlive(pid: number): boolean {
  try {
    process.kill(pid, 0);
    return true;
  } catch {
    return false;
  }
}

function acquireInstanceLock(lockFilePath: string): void {
  if (fs.existsSync(lockFilePath)) {
    try {
      const content = fs.readFileSync(lockFilePath, 'utf8').trim();
      const existingPid = Number(content.split(':')[0]);
      if (Number.isInteger(existingPid) && existingPid > 0 && isPidAlive(existingPid)) {
        throw new Error(`ARVIKA is already running (PID ${existingPid}). Close the existing instance first.`);
      }
    } catch (err) {
      if (err instanceof Error && err.message.includes('already running')) {
        throw err;
      }
    }
  }
  fs.writeFileSync(lockFilePath, `${process.pid}:${new Date().toISOString()}`, 'utf8');
}

function releaseInstanceLock(lockFilePath: string): void {
  try {
    if (fs.existsSync(lockFilePath)) {
      fs.unlinkSync(lockFilePath);
    }
  } catch {
    // Ignore cleanup errors on exit
  }
}

function openDefaultBrowser(url: string): void {
  if (process.platform !== 'win32') return;
  execFile('cmd.exe', ['/c', 'start', '', url], { windowsHide: true }, () => {
    // Browser launch is best-effort; URL is also printed to console
  });
}

function start(): void {
  const paths = resolveAppPaths();
  acquireInstanceLock(paths.lockFilePath);

  let db: SqliteDb = openDatabase(paths.dbPath);
  const migrations = runMigrations(db);
  const integrity = runIntegrityCheck(db);
  if (!integrity.ok) {
    db.close();
    releaseInstanceLock(paths.lockFilePath);
    throw new Error(`Database integrity check failed on startup: ${integrity.result}`);
  }

  const envPort = process.env.ARVIKA_PORT ? Number(process.env.ARVIKA_PORT) : DEFAULT_PORT;
  const requestedPort = Number.isInteger(envPort) && envPort >= 0 && envPort <= 65535 ? envPort : DEFAULT_PORT;
  const staticDir = process.env.ARVIKA_STATIC_DIR
    ? path.resolve(process.env.ARVIKA_STATIC_DIR)
    : path.resolve(__dirname, '..', '..', 'frontend', 'dist');

  let boundPort = requestedPort;
  let shuttingDown = false;

  const shutdown = () => {
    if (shuttingDown) return;
    shuttingDown = true;
    server.close(() => {
      try {
        db.close();
      } catch {
        // Ignore close errors during shutdown
      }
      releaseInstanceLock(paths.lockFilePath);
      console.log('[ARVIKA] Server stopped cleanly.');
      process.exit(0);
    });
    setTimeout(() => process.exit(0), 3000).unref();
  };

  const server = createAppServer({
    ctx: {
      getDb: () => db,
      setDb: (newDb) => {
        db = newDb;
      },
      paths,
      version: APP_VERSION,
      startedAt: Date.now(),
      rateLimiter: new LoginRateLimiter(),
      requestShutdown: shutdown
    },
    staticDir,
    getBoundPort: () => boundPort
  });

  server.on('error', (err: NodeJS.ErrnoException) => {
    try {
      db.close();
    } catch {
      // Ignore
    }
    releaseInstanceLock(paths.lockFilePath);
    if (err.code === 'EADDRINUSE') {
      console.error(`[ARVIKA] Port ${requestedPort} on ${HOST} is already in use.`);
    } else {
      console.error(`[ARVIKA] Server failed to start: ${err.message}`);
    }
    process.exit(1);
  });

  server.listen(requestedPort, HOST, () => {
    const addr = server.address();
    if (addr && typeof addr === 'object') {
      boundPort = addr.port;
    }
    const url = `http://${HOST}:${boundPort}`;
    console.log(`[ARVIKA] Version ${APP_VERSION} running at ${url}`);
    console.log(`[ARVIKA] Data dir: ${paths.dataDir}`);
    console.log(`[ARVIKA] Migrations: ${migrations.currentVersion} (applied: ${migrations.applied.length})`);
    if (process.env.ARVIKA_OPEN_BROWSER === '1') {
      openDefaultBrowser(url);
    }
  });

  process.on('SIGINT', shutdown);
  process.on('SIGTERM', shutdown);
}

try {
  start();
} catch (err) {
  console.error('[ARVIKA] Startup error:', err instanceof Error ? err.message : String(err));
  process.exit(1);
}
