# Audit — BRIEF-128 Restock checklist at shift close (shift-cash-close S②)

| | |
|---|---|
| **Auditor** | Cowork (separate tool; assigned by brief header "Auditor Cowork") · **Date** 2026-12-13 |
| **Brief revision** | 1 · **Audited S** `a367eac` · **Lock commit** `ca168a4` |
| **Flags** | concurrency/tx (hard) → TX-1…TX-6 · auth (hard) → SEC-1, SEC-2, SEC-5 (SEC-3, SEC-4, SEC-6 n/a) — owner-accepted oversize |
| **Recommendation** | PASS |

Read by ref from the main checkout (`main` @ `ad746fd`): `git diff main...a367eac`, `git show a367eac:<path>`.

## Rows

| Row | Result | Evidence (`path:line` · test name · screenshot) |
|---|---|---|
| A1 | pass | `shift-restock.e2e-spec.ts` "AC 1: the manager sends two free items…" — body, two `restock_request` rows (`pending`, `created_by` manager, note `ปิดกะ 18:00 · 9 ธ.ค.`), reorder `request { requestedByName, note }` as the owner · run proof 4, 6, 7 |
| A2 | pass | "AC 2" — repeat → all `alreadyRequested`, count stays 2; `[C,A]` split; D with only a fulfilled row → requested, fulfilled row unchanged |
| A3 | pass | "AC 3: an untracked (C) item is requested; an acknowledged request counts as open" |
| A4 | pass | "AC 4" — archived / unknown → 404 `NOT_FOUND` `'ไม่พบรายการสต็อก'`, the free item has no row · `restock-request.service.spec.ts:85-88` (only the lock call ran) |
| A5 | pass | "AC 5: bad bodies → 400 VALIDATION_ERROR, nothing written" · `shift.test.ts` `RestockChecklistBodySchema` cases |
| A6 | pass | "AC 6: no open shift → 409 NO_OPEN_SHIFT, nothing written" · `shift-restock.service.spec.ts:94-102` |
| A7 | pass | "AC 7" — 3 rounds, sorted statuses `[200, 200]`, one open row, one `requested` / one `alreadyRequested` |
| A8 | pass | "AC 8: a cashier without shift:manage → 403; manager and owner are allowed" |
| A9 | pass | "AC 9" — `shift:manage`-only user: A, B listed, no row has the `averageCost` key · nobody: 403 `FORBIDDEN`, `missing` = the three codes · manager: rows carry the key · cashier 200 |
| A10 | pass | "AC 10" — 3 rounds, checklist `[I2, I1]` raced with a stock count submit on `[I1, I2]` (locks `FOR UPDATE` in id order); both 200, one open row each |
| A11 | pass | "AC 11" — 3 rounds, close always 200; checklist 200 with a row or 409 with none |
| T1 | pass | Every §6 row asserts outcomes (bodies, DB rows and counts, reorder body, 403 body); failure cases present (404 ×2, 400 ×6, 409, 403). Unit specs assert results plus the P-4 call order on recording fakes (`restock-request.service.spec.ts`, `shift-restock.service.spec.ts`) |
| T2 | pass | Red output is assertions (handoff *Acceptance lock*, 11/11). First `test(BRIEF-128): acceptance (red)` in `git log main..a367eac` = `ca168a4`, holding `test/shift-restock.e2e-spec.ts` only. Net post-lock diff on locked files: `shift-restock.e2e-spec.ts:175` `typeof row.averageCost === 'string'` → `'averageCost' in row` (`1d6ff60`, `Approved-by: Field (e2e-change)`). Not a weakening of AC 9: the AC says rows "carry" `averageCost`, the controller's gate is key presence (`stock-items.controller.ts:121-128`), and the items have no cost yet (`null`); the shift-only row still asserts the key is absent. `stock-bar-read.e2e-spec.ts:120` gains `'shift:manage'` (`494d502`, §9 unlock + trailer). No `.skip` / `.only` / `xit` |
| P1 | pass | Protected paths: `docs/briefs/BRIEF-128…` (seed `f52368f`, unchanged after) · `docs/features/shift-cash-close/design.md:76` + `docs/features/stock/design.md:129` (planner hunks in the seed, §9) · `design.md` *Code map* / *Slices* S② (`134c44b`, executor-allowed) · locked e2e `stock-bar-read:120` (§9 unlock, `Approved-by: Field (e2e-change)`) · `shift-restock:175` (`Approved-by: Field (e2e-change)`). Each change has an *Owner approvals* row |
| P2 | pass | Runtime code ↔ `runproof` (8 steps) · contract + auth change ↔ `guard` (§9) · no screen files ↔ UI none |
| P3 | pass | Every file in `git diff --name-only main...a367eac` is in §4, a test path or the brief's own docs, except `shift/application/shift.types.ts` (`ISentRestock`), which is listed under *Files outside the code map* with its reason |
| F: TX-1 | pass | `ShiftRestockService.sendLocked` (`shift-restock.service.ts`) locks the open shift with `lockOpen()` (`shift.sql.ts:44` `FOR UPDATE`) before `requestRestock`; every checklist call serializes there; AC 7 |
| F: TX-2 | pass | Inside the lock: P-3 step 1 `LOCK_ACTIVE_ITEMS_SQL` (`restock-request.typeorm-repository.ts:15-20`, `ORDER BY id FOR KEY SHARE`), then the open-request read, then one `save()` of the new rows in id order (`restock-request.service.ts` `withoutOpen` keeps the locked order). Same id order as `stock-ledger.query.ts:4-10` → no lock cross with order-send / receive / count; AC 10 |
| F: TX-3 | pass | No unique index on `restock_request`; no catch inside the transaction |
| F: TX-4 | pass | No external call; the log is written by the public `send` after `sendLocked` returns |
| F: TX-5 | pass | P-2 "same state" exception (Field, 2026-12-12): a retry answers 200 with the ids under `alreadyRequested`, writes nothing (AC 2 first row) |
| F: TX-6 | pass | Handoff *Callers affected*: port +3 methods → the 5 fakes updated; `purchasing-receipts`, `purchasing-receipts-admin`, `purchasing-reorder`, `stock-deduction`, `inventory-items` e2e green (54); `InventoryModule` export + `ShiftModule` import (no cycle); `GET /inventory/items` widening → `shift`, `route-permissions`, `stock-bar-read`, `stock-schema` e2e green (29) |
| F: SEC-1 | pass | `@RequirePermissions('shift:manage')` on the new route (`shifts.controller.ts:110-125`); `@RequireAnyPermission(…, 'shift:manage')` on `GET /inventory/items`; cost gate unchanged (`inventory:manage` only); AC 8, AC 9 |
| F: SEC-2 | pass | Single venue; item ids re-read and locked server-side (active only); the shift is the singleton open row, no client shift id |
| F: SEC-5 | pass | Note = shift open time + business date; log = shift id + counts |
| F: SEC-3 · SEC-4 · SEC-6 | n/a | no token, money or origin / socket change |
| U1 · U2 | n/a | UI none |
| R1 | pass | Checked: CORE-01…07, NEST-02, NEST-04, NEST-05 (P-3 export pre-decided), NEST-11 (`requestRestock`, `send` are pipelines; the `if`s sit in private methods), NEST-14 (direct `DomainException`, as P-3), NEST-18 / CORE-05 (`restock-request.types.ts`, `shift.types.ts` types only), NEST-45 (P-2), NEST-50 / NEST-51 (one `save` of a list), NEST-53 (≤ 200 ids, one query per step), NEST-55, NEST-71, NEST-80. `monthLabel` throws on an impossible month — not an invented fallback |
| D1 | pass | `design.md` *Slices* S② ✓ built + *Code map* rows (`134c44b`); port wording at shift `:76` / stock `:129` in the seed. No invariant touched |
| D2 | pass | Gates with exits — backend e2e exit 1 recorded honestly, with six full runs, the failing files, the proven root cause (supertest host-less `listen(0)` on macOS dual-stack, 30 specs without `app.listen`; all six failing files are among them, `shift-restock` is not) and Field's acceptance in *Owner approvals*. Every file the brief touches or calls is green. Run proof, Builder's choices inside §10 bounds, Questions, Read beyond, disclosures present |

## Findings

None.

## Outside the checklist (never blocks by itself)
| # | Type | What | `path:line` | Owner decision |
|---|---|---|---|---|
| 1 | `risk` | No full backend e2e pass is green at S, and CI skips e2e until 2026-12-14 (`SKIP_E2E`), so the only e2e evidence is per-file local runs. Field accepted this for BRIEF-128 on the proven port-collision cause. The cause sits in 30 locked specs without `app.listen(0, '127.0.0.1')` and will keep hitting every brief on macOS until fixed | handoff *e2e full runs* · `app/backend/test/*.e2e-spec.ts` (30 files) | fix now (planner: `/new-defect` + brief, e2e-change on the 30 specs) · accept |
| 2 | `risk` | `UuidSchema` accepts upper-case uuids. The DB returns lower case, so `toResult` compares two spellings: an upper-case id that was just inserted is reported under `alreadyRequested`, and the same id in two cases passes the duplicate refine and then answers 404. No client sends upper case today (the POS gets ids from the API) | `restock-request.service.ts` `toResult` · `shift.ts` `RestockChecklistBodySchema` | fix now (lower-case in the schema) · accept |
| 3 | `taste` | The brief's E body (§6) left out the C-shape rules (`lowStockThreshold: null`, `auto86Enabled: false`, no container); the builder used `untracked()` from `inventory-items.e2e-spec.ts:382-394`. Lesson candidate for item fixtures in briefs | brief §6 | — |

## Next
▶️ **Next → kj (Claude Code)** · model standard · effort low — audit PASS; ship commits this report + the handoff as H.
```text
ship BRIEF-128
```
