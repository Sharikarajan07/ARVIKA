# ARVIKA Business Management Software — Installer Readiness Report

**Repository:** `D:\ARVIKA`  
**Date:** 2026-12-31  
**Target Runtime:** Node.js `v24.24.0` LTS (`win-x64`)  
**Installer Compiler:** Inno Setup `6.7.3` (`C:\Users\shaar\AppData\Local\Programs\Inno Setup 6\ISCC.exe`)

---

## 1. Packaged Artifact Summary

| Artifact / Check | Observed Details | Status |
| :--- | :--- | :---: |
| **Installer Script** | [arvika.iss](file:///D:/ARVIKA/installer/arvika.iss) (`AppId`, `MyAppVersion "2.1.0"`, `OutputBaseFilename=ARVIKA-Setup`, `PrivilegesRequired=lowest`, `{localappdata}\ARVIKA\data` marked `uninsneveruninstall`). Obsolete Phase 0 `installer/arvika.nsi` removed. | **PASS** |
| **Packaging Script** | [package-poc.js](file:///D:/ARVIKA/scripts/package-poc.js) bundles `backend/dist`, `frontend/dist`, runtime `node_modules` (including `better-sqlite3`), `ARVIKA.cmd`, and enforces Node `v24.24.0` LTS with native addon load check (`[PACKAGE] Verified better-sqlite3 native addon compatibility (v24.24.0:1)`). | **PASS** |
| **Bundled Node.js Runtime** | `D:\ARVIKA\installer\package\runtime\node.exe` — version `v24.24.0`, Authenticode signature **`Valid`** (`CN=OpenJS Foundation, O=OpenJS Foundation, L=San Francisco, S=California, C=US`). | **PASS** |
| **Compiled Setup Executable** | `D:\ARVIKA\installer\output\ARVIKA-Setup.exe` — size **`33,584,632` bytes** (~32.0 MB), SHA-256 `BC89A7C8B17432011A0F5745DEA841C9FAE00E0E82FDF334FF749C3F4BE0389A`, Authenticode `NotSigned` (unsigned Inno Setup wrapper, as required; legacy Dec 27 `ARVIKA-Phase0-Setup.exe` remains separately in `installer/output/`). | **PASS** (Generated) |
| **Test A (Packaged Runtime Without Install, SAC On)** | Executed `node-v24.24.0 scripts\test-a-packaged.js` (`TEST A SUMMARY: ALL CHECKS PASSED (SAC ON)`) across health (`2.1.0`), SPA, branding, auth/CSRF, catalog, `710 sqft`, quotation->invoice->payment->reports, backup/restore session continuity, clean shutdown (`exit 0`), and isolated `LOCALAPPDATA` DB path. | **PASS** |
| **Test B (Clean Second-Laptop Install, Run & Uninstall)** | Requires transferring `ARVIKA-Setup.exe` to a separate Windows 11 laptop with Smart App Control ON. | **`NOT TESTED`** |

---

## 2. Second-Laptop Test B Instructions (Owner Execution)

1. Copy **`D:\ARVIKA\installer\output\ARVIKA-Setup.exe`** (`33,584,632` bytes; SHA-256 `BC89A7C8B17432011A0F5745DEA841C9FAE00E0E82FDF334FF749C3F4BE0389A`) to the test Windows 11 laptop.
2. Confirm Windows **Smart App Control** is `On` before running.
3. Run `ARVIKA-Setup.exe` (note whether Windows Defender SmartScreen prompts on the unsigned `.exe` wrapper and whether Smart App Control permits execution and installed `node.exe` startup).
4. Complete the first-run admin setup, test Dashboard, Light/Dark modes, Logo Upload/Theme, Standalone & Quotation `710 sqft` workflow, Quotations -> Sales Invoices -> Payments -> Reports -> Print Preview, Online Backup/Restore, and Graceful Exit.
5. Uninstall via Windows Installed Apps, confirm `%LOCALAPPDATA%\ARVIKA\data\arvika.db` persists after uninstall, reinstall `ARVIKA-Setup.exe`, and confirm data remains intact.
