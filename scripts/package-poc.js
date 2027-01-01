'use strict';

const fs = require('node:fs');
const path = require('node:path');
const { execFileSync } = require('node:child_process');

const TARGET_NODE_VERSION = 'v24.24.0';
const rootDir = path.resolve(__dirname, '..');
const outDir = path.join(rootDir, 'installer', 'package');
const defaultLtsNodePath = path.join(
  rootDir,
  'tests',
  '.tmp',
  'node-v24-lts',
  'node-v24.24.0-win-x64',
  'node.exe'
);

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

function resolveTargetNodeRuntime() {
  const envOverride = process.env.ARVIKA_NODE_RUNTIME ? process.env.ARVIKA_NODE_RUNTIME.trim() : '';
  let candidate = '';

  if (envOverride) {
    candidate = path.resolve(envOverride);
    if (!fs.existsSync(candidate)) {
      throw new Error(`ARVIKA_NODE_RUNTIME does not exist: ${candidate}`);
    }
  } else if (fs.existsSync(defaultLtsNodePath)) {
    candidate = defaultLtsNodePath;
  } else if (process.version === TARGET_NODE_VERSION) {
    candidate = process.execPath;
  } else {
    throw new Error(
      `Node.js ${TARGET_NODE_VERSION} LTS runtime is required for packaging (current process is ${process.version}). ` +
        `Set ARVIKA_NODE_RUNTIME or place Node ${TARGET_NODE_VERSION} at ${defaultLtsNodePath}.`
    );
  }

  const reportedVersion = execFileSync(candidate, ['-p', 'process.version'], { encoding: 'utf8' }).trim();
  if (!envOverride && reportedVersion !== TARGET_NODE_VERSION) {
    throw new Error(`Resolved Node runtime at ${candidate} reported ${reportedVersion}, expected ${TARGET_NODE_VERSION}`);
  }

  return { nodeExe: candidate, nodeVersion: reportedVersion };
}

function assertRequiredBuildArtifacts() {
  const required = [
    path.join(rootDir, 'backend', 'dist', 'server.js'),
    path.join(rootDir, 'backend', 'dist', 'routes', 'phase1.js'),
    path.join(rootDir, 'backend', 'dist', 'routes', 'branding.js'),
    path.join(rootDir, 'backend', 'package.json'),
    path.join(rootDir, 'frontend', 'dist', 'index.html')
  ];
  for (const filePath of required) {
    if (!fs.existsSync(filePath)) {
      throw new Error(`Missing build artifact required for packaging: ${filePath}. Run npm run build first.`);
    }
  }
}

function main() {
  const { nodeExe, nodeVersion } = resolveTargetNodeRuntime();
  assertRequiredBuildArtifacts();

  if (fs.existsSync(outDir)) {
    fs.rmSync(outDir, { recursive: true, force: true });
  }
  fs.mkdirSync(outDir, { recursive: true });

  // 1. Copy target Node.js LTS runtime
  const runtimeDir = path.join(outDir, 'runtime');
  fs.mkdirSync(runtimeDir, { recursive: true });
  const bundledNodeExe = path.join(runtimeDir, 'node.exe');
  fs.copyFileSync(nodeExe, bundledNodeExe);

  // 2. Copy compiled backend (all Phase 0 - 2.1 modules)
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

  // 5. Verify bundled better-sqlite3 native addon loads cleanly with the bundled Node.js LTS runtime
  const nativeCheck = execFileSync(
    bundledNodeExe,
    [
      '-e',
      "const Database = require('./backend/node_modules/better-sqlite3'); const db = new Database(':memory:'); const row = db.prepare('SELECT 1 AS ok').get(); db.close(); console.log(process.version + ':' + row.ok);"
    ],
    { cwd: outDir, encoding: 'utf8' }
  ).trim();
  if (nativeCheck !== `${nodeVersion}:1`) {
    throw new Error(`Bundled better-sqlite3 verification failed: got "${nativeCheck}"`);
  }

  // 6. Launcher script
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

  console.log(`[PACKAGE] Packaged ARVIKA files into: ${outDir}`);
  console.log(`[PACKAGE] Bundled Node.js: ${nodeVersion} from ${nodeExe}`);
  console.log(`[PACKAGE] Verified better-sqlite3 native addon compatibility (${nativeCheck})`);
}

main();
