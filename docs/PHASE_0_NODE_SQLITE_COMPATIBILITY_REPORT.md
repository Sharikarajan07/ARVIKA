# Phase 0 — Node.js, SQLite (`better-sqlite3`) & `crypto.scrypt` Compatibility Report

**Date:** 2026-12-27  
**Project Directory:** `D:\ARVIKA_LOCAL_POC`  
**Test Script:** `scripts/compat-test-step2.js`  
**Smart App Control Status:** `On` (`VerifiedAndReputablePolicyState = 1`)

---

## 1. Tested Versions

| Component | Version / Path |
| :--- | :--- |
| **OS** | Windows 11 Home Single Language (`10.0.26200`, Build `26200`, `64-bit`) |
| **Node.js** | `v25.3.0` (`C:\Program Files\nodejs\node.exe`, Authenticode `Valid`, signed by OpenJS Foundation) |
| **npm** | `11.6.2` |
| **`better-sqlite3`** | `13.2.0` (`@arvika/backend` dependency; prebuilt `win32-x64.node`) |
| **`crypto.scrypt`** | Built-in Node.js `crypto` (`N=16384, r=8, p=1, keylen=64`) |

---

## 2. Commands Executed

```powershell
Set-Location "D:\ARVIKA_LOCAL_POC"
git init
npm install --workspace=@arvika/backend better-sqlite3
node scripts/compat-test-step2.js
```

Install output summary:
- `added 3 packages, and audited 5 packages in 2s`
- `found 0 vulnerabilities`

---

## 3. Exact Test Results (20 PASS, 0 FAIL, 20 TOTAL)

```text
=== STEP 2: NODE.JS + BETTER-SQLITE3 + CRYPTO.SCRYPT COMPATIBILITY TEST ===
Node.js: v25.3.0 (win32/x64)
ExecPath: C:\Program Files\nodejs\node.exe
[PASS] 1. Start Node.js runtime — v25.3.0 (win32/x64)
[PASS] 2. Load better-sqlite3 native module — better-sqlite3 v13.2.0
[PASS] 3. Create test SQLite database on disk — D:\ARVIKA_LOCAL_POC\tests\.tmp\compat-test.db
[PASS] 14a. Enable foreign keys (PRAGMA foreign_keys = ON) — foreign_keys=1
[PASS] 15. Enable and verify WAL mode (PRAGMA journal_mode = WAL) — journal_mode=wal
[PASS] 4. Create parent and child tables — test_parents, test_children created
[PASS] 5. Insert a record — changes=1
[PASS] 6. Read the record — {"id":"p-1","name":"Initial Parent"}
[PASS] 7. Update the record — name=Updated Parent
[PASS] 8. Delete the record — deleted p-del cleanly
[PASS] 9. Execute transaction (commit) — parent p-tx-ok + child c-tx-ok committed
[PASS] 10. Force transaction failure and verify rollback — 0 rows persisted after forced error
[PASS] 14b. Verify foreign-key enforcement — rejected orphan insert (SQLITE_CONSTRAINT_FOREIGNKEY)
[PASS] 11. Close database — closed cleanly
[PASS] 12. Reopen database and verify persistence — reopened and verified p-tx-ok + c-tx-ok
[PASS] 13. Run PRAGMA integrity_check — integrity_check=ok
[PASS] scrypt.1 Generate password hash with stored parameters — scrypt$N=16384,r=8,p=1,keylen=64$12154b398c6b838... (len=194)
[PASS] scrypt.2 Verify correct password — verified=true
[PASS] scrypt.3 Reject incorrect password — verified=false
[PASS] scrypt.4 Verify unique random salts across hashes — salt1=12154b39... != salt2=7419f714...

SUMMARY: 20 PASS, 0 FAIL, 20 TOTAL
```

Disposable test database files under `tests\.tmp\` were cleaned up automatically at the end of the run and are excluded by `.gitignore`.

---

## 4. Security & Integrity Check

- Smart App Control remained **ON** throughout installation and testing.
- No Windows Defender exclusions, registry edits, or Code Integrity policy changes were made.
- `better-sqlite3`'s native addon loaded cleanly inside the OpenJS-signed `node.exe` process with no Smart App Control block.
- Password hashes encode algorithm parameters (`scrypt$N=16384,r=8,p=1,keylen=64$<saltHex>$<hashHex>`) to support future parameter upgrades without breaking existing hashes.

---

## 5. Limitations / Notes

- This report proves compatibility in **development mode** using the installed `C:\Program Files\nodejs\node.exe` (`v25.3.0`).
- Packaged-runtime compatibility (bundled `node.exe` copied to a separate folder, Test A) and installer compatibility (Test B on friend's laptop) are **NOT TESTED** yet and will be verified in **Step 8**.

---

## 6. Conclusion

**PASS — Safe to proceed to Step 3 (Local Node.js Backend) after user review and approval.**
