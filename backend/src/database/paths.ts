import path from 'node:path';
import fs from 'node:fs';
import os from 'node:os';

export interface AppPaths {
  dataDir: string;
  dbPath: string;
  backupsDir: string;
  logosDir: string;
  lockFilePath: string;
}

export function resolveAppPaths(): AppPaths {
  const overrideDir = process.env.ARVIKA_DATA_DIR?.trim();
  const baseDir = overrideDir
    ? path.resolve(overrideDir)
    : path.join(
        process.env.LOCALAPPDATA || path.join(os.homedir(), 'AppData', 'Local'),
        'ARVIKA',
        'data'
      );

  const backupsDir = path.join(baseDir, 'backups');
  const logosDir = path.join(baseDir, 'logos');
  fs.mkdirSync(baseDir, { recursive: true });
  fs.mkdirSync(backupsDir, { recursive: true });
  fs.mkdirSync(logosDir, { recursive: true });

  return {
    dataDir: baseDir,
    dbPath: path.join(baseDir, 'arvika.db'),
    backupsDir,
    logosDir,
    lockFilePath: path.join(baseDir, 'arvika.lock')
  };
}
