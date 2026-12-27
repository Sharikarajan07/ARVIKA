# Phase 0 — Installer & Packaged-Runtime Report

**Date:** 2026-12-27

## 1. Compiled Windows Installer

| Property | Value |
| :--- | :--- |
| **Compiler** | Inno Setup `6.7.3` (`C:\Users\shaar\AppData\Local\Programs\Inno Setup 6\ISCC.exe`) |
| **Script** | `D:\ARVIKA_LOCAL_POC\installer\arvika.iss` |
| **Output Path** | `D:\ARVIKA_LOCAL_POC\installer\output\ARVIKA-Phase0-Setup.exe` |
| **File Size** | `32,557,344` bytes (`31.05 MB`) |
| **SHA-256** | `6252DE9322AE87C14BD4B3E87A58000C8A16BBC08B1C3E91BF8B2AC298941455` |
| **Signing Status** | Unsigned installer (bundles OpenJS-signed `node.exe` `v25.3.0`) |
| **Active DB Path** | `%LOCALAPPDATA%\ARVIKA\data\arvika.db` (outside install dir; preserved on uninstall) |

## 2. Test A — Developer Laptop (Packaged Files Without Installation, SAC ON)

### A1. Bundled Node.js `v25.3.0` (OpenJS-signed)
- **Result:** **PASS** (`node scripts/test-a-packaged.js`) — health, SPA, setup, login, customer CRUD, online backup (`integrity=ok`), graceful shutdown (`exit 0`), DB outside install dir.

### A2. Portable Node.js `v24.24.0` LTS (`abi 137`, OpenJS-signed, SHA-256 verified)
- Download SHA-256 match: `97cde0e6f2bfc44422cdb37ea507ca06f257b8bd70852ee532d44684e46561fc` (**PASS**)
- Authenticode signature: `Valid` (`CN=OpenJS Foundation, O=OpenJS Foundation, L=San Francisco, S=California, C=US`)
- Step 2 compatibility suite (`better-sqlite3` `13.2.0` + `crypto.scrypt` + CRUD + TX/rollback + FK + WAL + integrity): **20 PASS, 0 FAIL, 20 TOTAL**
- Packaged Test A (`ARVIKA_PORT=43201`): **PASS** — health, frontend HTML, setup, login, customer create/list, online backup (`integrity=ok`), graceful shutdown (`ExitCode=0`), DB outside install dir.
- System Node.js (`v25.3.0`) was **not** replaced.

## 3. Test B — Friend's Laptop (Actual `.exe` Installer)

- **Status:** **NOT TESTED** — awaiting execution on the friend's laptop.
- Do not report Test B as passed until actual evidence from the second laptop is recorded.

Smart App Control remained **On** (`RealTimeProtectionEnabled: True`) throughout.
