# Phase 0 — Installer & Packaged-Runtime Report

**Date:** 2026-12-27

## 1. Packaged Application Files

- Produced by: `npm run package:poc` (`scripts/package-poc.js`)
- Output directory: `D:\ARVIKA_LOCAL_POC\installer\package\`
- Contents:
  - `runtime\node.exe` (`v25.3.0`, Authenticode `Valid`, signed by `OpenJS Foundation`)
  - `backend\dist\` (compiled TypeScript server)
  - `backend\node_modules\` (`better-sqlite3` `13.2.0` + native `win32-x64.node`)
  - `frontend\dist\` (compiled React + Tailwind v4 SPA)
  - `ARVIKA.cmd` (launcher script setting `ARVIKA_OPEN_BROWSER=1` and `ARVIKA_STATIC_DIR`)
- Installer scripts prepared:
  - `installer\arvika.iss` (Inno Setup)
  - `installer\arvika.nsi` (NSIS)

## 2. Test A — Developer Laptop (Packaged Files Without Installation, SAC ON)

Executed via `node scripts/test-a-packaged.js` (`SmartAppControlState: On`):

| Check | Status |
| :--- | :---: |
| Bundled `runtime\node.exe` Authenticode signature | **PASS** (`Valid` — OpenJS Foundation) |
| Bundled `node.exe` launch under SAC ON | **PASS** |
| Bundled `better-sqlite3` native module load | **PASS** |
| Backend startup & `/api/health` (`127.0.0.1:43199`) | **PASS** |
| Frontend HTML served from same origin | **PASS** |
| First-run admin setup & login | **PASS** |
| Customer create & list | **PASS** |
| Online WAL-safe backup + integrity check | **PASS** |
| Graceful shutdown (exit code `0`) | **PASS** |
| Database stored outside install dir | **PASS** |

## 3. Test B — Friend's Laptop (Actual `.exe` Installer)

- **Compiled `.exe` installer (`ARVIKA-Phase0-Setup.exe`):** **BLOCKED** — Neither Inno Setup (`ISCC.exe`) nor NSIS (`makensis.exe`) is installed on this development laptop. Scripts (`installer/arvika.iss` and `installer/arvika.nsi`) are ready to compile once either tool is installed.
- **Friend's laptop installation, shortcut launch, persistence, and uninstall test:** **NOT TESTED** — Pending compiled `.exe` installer and friend's laptop test results.

Smart App Control remained **On** throughout all tests.
