'use strict';

const fs = require('node:fs');
const path = require('node:path');

const rootDir = path.resolve(__dirname, '..');
const outDir = path.join(rootDir, 'installer', 'package');

function copyDir(src, dst) {
  fs.mkdirSync(dst, { recursive: true });
  for (const entry of fs.readdirSync(src, { withFileTypes: true })) {
    const srcPath = path.join(src, entry.name);
    const dstPath = path.join(dst, entry.name);
    if (entry.isDirectory()) {
      copyDir(srcPath, dstPath);
    } else {
      fs.copyFileSync(srcPath, dstPath);
    }
  }
}

function main() {
  if (fs.existsSync(outDir)) {
    fs.rmSync(outDir, { recursive: true, force: true });
  }
  fs.mkdirSync(outDir, { recursive: true });

  // 1. Copy validly signed Node.js runtime
  const runtimeDir = path.join(outDir, 'runtime');
  fs.mkdirSync(runtimeDir, { recursive: true });
  fs.copyFileSync(process.execPath, path.join(runtimeDir, 'node.exe'));

  // 2. Copy compiled backend
  copyDir(path.join(rootDir, 'backend', 'dist'), path.join(outDir, 'backend', 'dist'));
  fs.copyFileSync(
    path.join(rootDir, 'backend', 'package.json'),
    path.join(outDir, 'backend', 'package.json')
  );

  // 3. Copy built frontend
  copyDir(path.join(rootDir, 'frontend', 'dist'), path.join(outDir, 'frontend', 'dist'));

  // 4. Copy required native SQLite dependency (better-sqlite3 + bindings/file-uri-to-path if present)
  const nmSrc = path.join(rootDir, 'node_modules');
  const nmDst = path.join(outDir, 'backend', 'node_modules');
  fs.mkdirSync(nmDst, { recursive: true });

  const needed = ['better-sqlite3', 'bindings', 'file-uri-to-path', 'node-addon-api'];
  for (const mod of needed) {
    const modSrc = path.join(nmSrc, mod);
    if (fs.existsSync(modSrc)) {
      copyDir(modSrc, path.join(nmDst, mod));
    }
  }
  const backendNmSrc = path.join(rootDir, 'backend', 'node_modules');
  if (fs.existsSync(backendNmSrc)) {
    for (const mod of fs.readdirSync(backendNmSrc)) {
      const mSrc = path.join(backendNmSrc, mod);
      const mDst = path.join(nmDst, mod);
      if (!fs.existsSync(mDst) && fs.statSync(mSrc).isDirectory()) {
        copyDir(mSrc, mDst);
      }
    }
  }

  // 5. Launcher script
  const launcher = [
    '@echo off',
    'setlocal',
    'set "APP_DIR=%~dp0"',
    'set "ARVIKA_STATIC_DIR=%APP_DIR%frontend\\dist"',
    'set "ARVIKA_OPEN_BROWSER=1"',
    '"%APP_DIR%runtime\\node.exe" "%APP_DIR%backend\\dist\\server.js"',
    'endlocal',
    ''
  ].join('\r\n');
  fs.writeFileSync(path.join(outDir, 'ARVIKA.cmd'), launcher, 'utf8');

  console.log(`[PACKAGE] Packaged ARVIKA Phase 0 files into: ${outDir}`);
  console.log(`[PACKAGE] Bundled Node.js: ${process.version} from ${process.execPath}`);
}

main();
