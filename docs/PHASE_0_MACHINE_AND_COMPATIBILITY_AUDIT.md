# Phase 0 — Machine and Compatibility Audit

**Date:** 2026-12-27  
**Project Directory:** `D:\ARVIKA_LOCAL_POC` (did not exist prior to Step 1; safe to use as permanent project foundation)  
**Audit Mode:** Read-only (no Windows security settings, registry values, or Defender policies were modified)

---

## 1. Windows Environment

| Property | Observed Value |
| :--- | :--- |
| **Edition / Caption** | Microsoft Windows 11 Home Single Language |
| **Version** | `10.0.26200` |
| **Build Number** | `26200` |
| **OS Architecture** | `64-bit` |
| **Last Boot** | `15-12-2026 12:34:56` |
| **Drive C: Space** | `79.25 GB` free / `229.67 GB` used |
| **Drive D: Space** | `102.81 GB` free / `64.13 GB` used |

---

## 2. Smart App Control & Windows Defender (Read-Only)

| Check | Observed Value |
| :--- | :--- |
| **Smart App Control (`SmartAppControlState`)** | `On` |
| **Code Integrity Policy (`VerifiedAndReputablePolicyState`)** | `1` (Enforced / On) |
| **Defender Real-Time Protection** | `True` |
| **Defender Antivirus Enabled** | `True` |
| **Defender AM Service Enabled** | `True` |
| **Antivirus Signature Last Updated** | `11-11-2026 02:33:57` |

Smart App Control remains **ON** and untouched.

---

## 3. Node.js & Runtime Compatibility

| Property | Observed Value |
| :--- | :--- |
| **Node.js Version** | `v25.3.0` |
| **npm Version** | `11.6.2` |
| **Node Executable Path** | `C:\Program Files\nodejs\node.exe` (`25.3.0.0`) |
| **Authenticode Signature** | `Valid` — `CN=OpenJS Foundation, O=OpenJS Foundation, L=San Francisco, S=California, C=US` |
| **Execution under SAC ON** | **PASS** — `NODE_EXEC_OK v25.3.0 x64 win32` |

---

## 4. Development Tools & Existing Directories

| Tool / Item | Status / Version |
| :--- | :--- |
| **Git** | `git version 2.52.0.windows.1` |
| **npm** | `C:\Program Files\nodejs\npm.ps1` / `npm.cmd` (`11.6.2`) |
| **pnpm** | `C:\Users\shaar\AppData\Roaming\npm\pnpm.ps1` |
| **yarn** | NOT FOUND |
| **winget** | `C:\Users\shaar\AppData\Local\Microsoft\WindowsApps\winget.exe` |
| **choco** | NOT FOUND |
| **Microsoft Edge** | `C:\Program Files (x86)\Microsoft\Edge\Application\msedge.exe` (`156.0.4314.42`) |
| **Google Chrome** | `C:\Program Files\Google\Chrome\Application\chrome.exe` (`159.0.8154.113`) |
| **NSIS (`makensis.exe`)** | NOT FOUND in PATH or standard Program Files paths |
| **Inno Setup (`ISCC.exe`)** | NOT FOUND in PATH or standard Program Files paths |
| **`D:\ARVIKA_LOCAL_POC` existed before Step 1?** | `False` |

Existing ARVIKA-related directories on `D:\` (not modified in this step):
- `D:\ARVIKA` (empty)
- `D:\ARVIKA_ELECTRON_SAC_POC` (prior Electron POC; blocked by SAC)
- `D:\ARVIKA_ITEM0_SMOKE` (prior Item 0 smoke test; Electron blocked by SAC)

---

## 5. Historical Compatibility Evidence (Reference Only)

Earlier isolated tests on this machine showed:
- `electron.exe` (`45.8.2`, unsigned `NotSigned`) was **blocked** by Smart App Control (`An Application Control policy has blocked this file`, Event IDs `3033`, `3077`, `3118`).
- `node.exe` (`v25.3.0`, validly signed by OpenJS Foundation) executed successfully with SAC ON.
- `better-sqlite3` (`prebuilds\win32-x64.node`) loaded and ran `SELECT 1` in Node.js `v25.3.0`.
- `crypto.scrypt` hashed and verified a test password in Node.js `v25.3.0`.

These historical results are re-verified in `docs/PHASE_0_NODE_SQLITE_COMPATIBILITY_REPORT.md`.

---

## 6. Risks & Notes

1. **Missing Installer Compiler:** Neither NSIS (`makensis.exe`) nor Inno Setup (`ISCC.exe`) is currently installed. One will need to be installed before Step 8 (Windows installer build).
2. **Unsigned Installer vs. SAC:** While the bundled official `node.exe` is validly signed by OpenJS Foundation, any unsigned `.exe` installer built in Step 8 may be blocked by Smart App Control on this laptop. Step 8 must keep Test A (packaged files without installer) and Test B (actual installer on friend's laptop) strictly separated.
3. **Node.js `v25.3.0` is a Current (odd) release:** Verify native addon (`better-sqlite3`) prebuild availability for `win32-x64` under `v25.3.0` (verified in Step 2) and keep track of bundled runtime version for deployment consistency.

---

## 7. Recommended Next Action

Proceed with **Step 1** (permanent foundation in `D:\ARVIKA_LOCAL_POC`) and **Step 2** (full `better-sqlite3` + `crypto.scrypt` compatibility test suite), then stop at the review checkpoint for user approval before Step 3.
