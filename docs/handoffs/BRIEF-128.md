# Handoff — BRIEF-128 Restock checklist at shift close (shift-cash-close S②)

| | |
|---|---|
| **Implementer** | kj (Claude Code, Opus 5.5) · **Brief revision** 1 · **Date** 2026-12-12 |
| **Branch** | `feat/BRIEF-128-shift-restock-checklist` (worktree `.worktrees/BRIEF-128`) |
| **Status** | Audit PASS |

> Committed as S. After the push, append **Work commit** and **CI run** below (uncommitted — they land in the ship commit H).

**Work commit:** `a367eac` · **CI run:** https://github.com/khaijeaw65/bar-management-system/actions/runs/49002692340 (green on re-run of the failed jobs; attempt 1 failed only `CheckoutModal.test.tsx` "expired shows the timeout", a frontend timing test with a 4 s `findByText` wait that this diff does not touch; it ran only because contracts changed. CI skips e2e until 2026-12-14, `SKIP_E2E`)

## Gates
All through `scripts/field-kit/run.sh` (logs in `.field-kit/logs/`, untracked).

| Gate | Command | Exit | Result |
|---|---|---|---|
| Contracts lint | `pnpm --filter @bar/contracts lint` | 0 | |
| Contracts typecheck | `pnpm --filter @bar/contracts typecheck` | 0 | |
| Contracts unit | `pnpm --filter @bar/contracts test` | 0 | 23 files · 298 passed |
| Backend lint | `pnpm --filter @bar/backend lint` | 0 | oxlint + `check-class-files` |
| Backend typecheck | `pnpm --filter @bar/backend typecheck` | 0 | |
| Backend unit | `pnpm --filter @bar/backend test` | 0 | 142 files · 772 passed |
| Backend e2e | `REDIS_URL=redis://127.0.0.1:6428 PGDATABASE_TEST=bar_test_brief128 pnpm --filter @bar/backend test:e2e` | 1 | **Accepted by Field** (in session, 2026-12-13: "Accept, hand off") after the root cause was proven. Never green in one full pass. Every brief file is green (`shift-restock` 11/11 after `1d6ff60`, `stock-bar-read`, `shift`, `route-permissions`, `stock-schema`, the 5 step-2 callers). Each full run failed 1–2 tests in other files, each time different, each green when run alone. See *e2e full runs* below |
| OpenAPI | `pnpm --filter @bar/backend openapi:check` | 0 | after the Step 4 commit `7ee1821` |
| Frontend typecheck | `pnpm --filter @bar/frontend typecheck` | 0 | |
| Mobile typecheck | `pnpm --filter @bar/mobile typecheck` | 0 | |

### e2e full runs (after the AC 9 change `1d6ff60`, unless noted)
| Log | Load | Failed (files) | Signature | Same file alone |
|---|---|---|---|---|
| `e2e-full.log` (before `1d6ff60`) | ~6 | `shift-restock` AC 9 (expected) · `venue-payment-settings` | mark-paid → 404 | 7/7 green (`e2e-venue-pay.log`) |
| `e2e-full.log` (rerun) | ~5 | `updated-at-trigger` | order place → 404 | 12/12 green (`e2e-updated-at.log`) |
| `e2e-full2.log` | 15 | `demo-history-seed`, `stock-open` | 30 s / 120 s timeouts (host starved, memory note) | — (test DB dropped `WITH (FORCE)` after it) |
| `e2e-full3.log` | ~5 | `iam-guard`, `menu-photos` (both run **before** `shift-restock`) | 404 where 401 was expected · `Parse Error: Expected HTTP/` | — |
| `e2e-full4.log` | ~6 | `stock-bar-read` AC 4 (only line 120 changed here; AC 4 untouched) | plain `GET /inventory/items` → 400 | green in the step 3 run (`e2e-step3.log`) |
| `e2e-quiet.log` (waited for load < 4 for 90 s; fresh test DB + Redis flush) | 2.3 → 6 | `iam-staff` AC-2 (runs **before** `shift-restock`; diff does not touch IAM staff) | POST → 404 | — |

Sequence probes (`e2e-seq*.log`, `e2e-noseq*.log`): `shift-restock` + the flaky files 5 of 6 green, and the 1 red was again `Parse Error`; without `shift-restock` 3 of 3 green. A 400 on a GET with no query, or a non-HTTP reply, cannot come from this API. Something else seems to answer on the test's ephemeral port: many apps listen in 49152–65535 on this Mac (`lsof`). A quiet host did not help, so load is not the cause.

**Root cause (proven, Field asked to investigate, 2026-12-13).** 30 of 84 specs never call `app.listen`. For those, supertest calls `server.listen(0)` for each request with no host (`supertest/lib/test.js:60-69`), which binds `:::<port>` (IPv6 wildcard, dual stack), and then connects to `127.0.0.1:<port>`. macOS allows that bind even while another process holds `127.0.0.1:<port>`, and the connection goes to that other process. Linux refuses that bind, so CI is not exposed. Evidence:
- A probe preloaded through `NODE_OPTIONS` (scratchpad, not in the repo) logged listens, accepts and every ≥ 400 reply. In `e2e-probe.log` the failing `iam-staff` AC-8 `PATCH /api/staff/:id` went `127.0.0.1:56040 → 127.0.0.1:56039`. Our server was on `:::56039` and never accepted that connection. The body was plain text `not found`, not our envelope. `lsof` showed a `claude` app process listening on `127.0.0.1:56039`.
- A standalone script reproduced it: bind `127.0.0.1:P`, then bind `:: P` succeeds, and `GET 127.0.0.1:P` is answered by the first server.
- All 6 files with wrong-server replies (`iam-staff`, `iam-guard`, `menu-photos`, `stock-bar-read`, `updated-at-trigger`, `venue-payment-settings`) have no `listen(`. `shift-restock` (this brief) calls `app.listen(0, '127.0.0.1')` like 53 other specs.
- A preload that pins host-less `listen()` to `127.0.0.1` can't be used as a workaround: a host makes `listen` async, and supertest reads `address().port` right away (`e2e-pinned.log`: 35 × `Cannot read properties of null (reading 'port')`).

Fix (not done here, out of scope; specs are locked and protected): add `await app.listen(0, '127.0.0.1')` after `app.init()` in the 30 specs. Needs a defect + brief from a planning session. A probe on unmodified `main` was not usable (main checkout build stale: 79 files failed at setup).

e2e baseline on the untouched worktree (before Step 0): 83 files · 614 passed (`e2e-baseline.log`). During that run I was writing Step 1–2 files in the worktree; none was wired into a route then, and the new spec file was not picked up by the run.

## Acceptance lock
Lock commit `ca168a4` (pushed right after Step 0) · CI run on it: https://github.com/khaijeaw65/bar-management-system/actions/runs/48995696869 — green, but CI skips e2e right now (repo variable `SKIP_E2E=true`, temporary until 2026-12-14), so that green is not e2e proof. Local red run (`e2e-red.log`), 11 of 11 failing on assertions:
```text
× AC 6 … Error: expected 409 "Conflict", got 404 "Not Found"
× AC 1 … Error: expected 200 "OK", got 404 "Not Found"
× AC 9 … Error: expected 200 "OK", got 403 "Forbidden"
× AC 4 … AssertionError: expected 'Cannot POST /api/shifts/current/resto…' to be 'ไม่พบรายการสต็อก'
× AC 5 … Error: expected 400 "Bad Request", got 404 "Not Found"
× AC 8 … Error: expected 403 "Forbidden", got 404 "Not Found"
× AC 7 … AssertionError: expected [ 404, 404 ] to deeply equal [ 200, 200 ]
× AC 10 … AssertionError: expected [ 404, 200 ] to deeply equal [ 200, 200 ]
× AC 11 … AssertionError: expected [ 200, 409 ] to include 404
```
Already true before the build: inside AC 9, the Manager 200 and Cashier 200 calls (existing route). They share one test case with the red rows, so the case as a whole was red.

## Owner approvals
| Trailer | Commit | What the owner OK'd (file + change) | Date |
|---|---|---|---|
| — (decision, no commit) | — | Backend e2e gate accepted although no full run was green in one pass: the failures are the macOS port collision in specs without `app.listen` (root cause under *e2e full runs*), not this diff. Field in session: "Accept, hand off" | 2026-12-13 |
| `Approved-by: Field (e2e-change)` | `1d6ff60` | `app/backend/test/shift-restock.e2e-spec.ts:175`: Manager rows `typeof row.averageCost === 'string'` → `'averageCost' in row` (items without opening stock have `averageCost: null`). Field in session: "Approve e2e-change" | 2026-12-12 |
| `Approved-by: Field (e2e-change)` | `494d502` | `app/backend/test/stock-bar-read.e2e-spec.ts:120`: expected `missing` gains `'shift:manage'` (brief §9 unlock, Field in session 2026-12-12) | 2026-12-12 |

## Pre-handoff review
subagent · standard (Sonnet; builder is Opus) · 1 Must fixed (AC 9 locked-test line, `shift-restock.e2e-spec.ts:175`: Field-approved e2e-change `1d6ff60`) · 3 Suggest: trailing blank line fixed (`restock-request.types.ts`); `monthLabel` throw kept (the month comes from a DB date; `noUncheckedIndexedAccess` needs a branch, and a throw is not an invented fallback); flaky `venue-payment-settings` noted under *Disclosures*, full re-run after the AC 9 fix · 2026-12-12

## Brief check
pass · 2026-12-12 (execute §1b): `check-brief.sh` passed · gaps 0 (BR-1…BR-10 walked against the code; every Read list ref exists). Gate baseline on `main`: green, `ci-wait.sh origin/main --no-wait` → https://github.com/khaijeaw65/bar-management-system/actions/runs/48982323528 (`ad746fd`).

## Builder's choices
| Item | Chosen | Why (inside the bound) |
|---|---|---|
| AC 10 competing write | stock count submit (`PUT /inventory/counts/current` with `[I1, I2]` counted `0`, then `POST …/current/submit` raced with the checklist; confirm after each round) | `freezeSystemQty` locks the counted items `FOR UPDATE` in id order (`stock-count.service.ts:113`, `:200-203`); no supplier / PO fixture needed |
| SQL constant | `LOCK_ACTIVE_ITEMS_SQL` inside `restock-request.typeorm-repository.ts` | one query, used only there |
| Port method names | `lockActiveItems` · `findOpenItemIds` · `insertPending` | one per P-3 step |
| Insert shape | `insertPending` takes `IRestockRequestInput` (`{ itemIds, note }`) | same shape as the service input; no second type |
| `send` signature | `ShiftRestockService.send(itemIds)` | the only input; no `staffId` (P-3, P-4) |
| e2e fixture names | `Restock <label> <n>` items; AC 9 policy `คุมกะ` | distinct names |

## Questions the brief did not answer
- **AC 9 "rows carry `averageCost`":** items created without opening stock have `averageCost: null`, so "carry" can only mean the key is present (`stock.ts:137`, `nullable().optional()`). My locked test asserted a string. See *Disclosures*.
- **E body:** §6 says "category C, no opening fields"; the C shape rules (`stock.ts:57-62`) also need `lowStockThreshold: null`, `auto86Enabled: false` and no container. I used the `untracked()` body from `inventory-items.e2e-spec.ts:382-394`.

## Read beyond the Read list
- `stock-count.service.ts` (`submitLocked`, `freezeSystemQty`, `lockItemsOf`) and `stock-counts.controller.ts`: to pick the AC 10 competing write.
- `reorder.controller.ts:41-56`: `purchasing:manage` on `GET /purchasing/reorder`, so AC 1 reads it as the owner.
- `permissions.guard.ts:40-55`: the order of the `missing` list.
- `stock-items.controller.ts:121-128` and contracts `stock.ts:110-140`: `averageCost` presence and nullability.
- `.github/workflows/ci.yml:77-95`: why CI green on the lock commit is not e2e proof.

## Run proof
Own DB `bar_brief128`, API from `dist/` on port 3128, Postgres + Redis from `infra/docker-compose.yml`. Output saved to `.field-kit/proof/runproof-BRIEF-128.txt` (untracked). Paths: I used the session scratchpad instead of `/tmp` for the pid / log / cookie files, and a bash script for the curl calls (the harness shell is zsh, which does not split `$M`); the requests are the brief's.
- migrations + `seed:venue` exit 0 · `GET /api/health` → 200 `{ status: ok, db: up }` · demo-login manager / owner → 200.
1. `POST /api/inventory/items` ×2 ("Run A", "Run B", no opening fields) → two ids.
2. `GET /api/inventory/items?status=low` → 200, both listed.
3. `POST /api/shifts {}` → 201.
4. `POST /api/shifts/current/restock-checklist {itemIds:[A,B]}` → 200 `requested [A,B]`, `alreadyRequested []`.
5. Same call → 200 `requested []`, `alreadyRequested [A,B]`.
6. `restock_request` → 2 rows, `pending`, notes `ปิดกะ 23:17 · 12 ธ.ค.` (the shift opened 23:17 Bangkok), `created_by` = Demo ผู้จัดการ.
7. Owner `GET /api/purchasing/reorder` → Run A and Run B with `request { requestedByName: 'Demo ผู้จัดการ', note: 'ปิดกะ 23:17 · 12 ธ.ค.' }`.
8. Server stopped; port 3128 free.

## AC check
| AC | Met? | Evidence (test / step) | Screenshot *(screen ACs — mandatory)* |
|---|---|---|---|
| 1 | ✅ | `shift-restock` AC 1 · run proof 4, 6, 7 | n/a (no screen) |
| 2 | ✅ | `shift-restock` AC 2 · run proof 5 | n/a (no screen) |
| 3 | ✅ | `shift-restock` AC 3 | n/a (no screen) |
| 4 | ✅ | `shift-restock` AC 4 · `restock-request.service.spec.ts` (archived / unknown → 404, only the lock call) | n/a (no screen) |
| 5 | ✅ | `shift-restock` AC 5 · `shift.test.ts` `RestockChecklistBodySchema` | n/a (no screen) |
| 6 | ✅ | `shift-restock` AC 6 · `shift-restock.service.spec.ts` (no open shift) | n/a (no screen) |
| 7 | ✅ | `shift-restock` AC 7 (3 rounds) | n/a (no screen) |
| 8 | ✅ | `shift-restock` AC 8 | n/a (no screen) |
| 9 | ✅ | `shift-restock` AC 9 (after the approved e2e-change `1d6ff60`) · `stock-bar-read` AC 2 with the §9 change | n/a (no screen) |
| 10 | ✅ | `shift-restock` AC 10 (3 rounds, stock count submit) | n/a (no screen) |
| 11 | ✅ | `shift-restock` AC 11 (3 rounds) | n/a (no screen) |

## Disclosures
- **Spec vs reality gaps:** AC 9's locked test line (`shift-restock.e2e-spec.ts:175`) asserted `typeof row.averageCost === 'string'` for Manager rows, but the items have no cost yet, so the value is `null` (contract `UnitCostSchema.nullable().optional()`). It was my test bug, not a code bug. Fixed by the Field-approved e2e-change `1d6ff60`; no code changed for it.
- **Compromises:** none.
- **Callers affected:** `IRestockRequestRepository` gained 3 methods → the 5 fakes updated (`stock-receive`, `receipt-admin`, `receipt-canceller`, `receipt-recorder`, `receipt` specs) and `purchasing-receipts`, `purchasing-receipts-admin`, `purchasing-reorder`, `stock-deduction`, `inventory-items` e2e re-run green (54 tests). `InventoryModule` exports `RestockRequestService`; `ShiftModule` imports `InventoryModule` (no cycle: nothing in inventory imports shift). `GET /inventory/items` gained `shift:manage` → `shift`, `route-permissions`, `stock-bar-read`, `stock-schema` e2e green (29 tests); `averageCost` stays `inventory:manage`-only.
- **Files outside the code map:** `app/backend/src/modules/shift/application/shift.types.ts` — `ISentRestock` (the answer + what is logged after commit), next to `IClosedShift`.
- **Out-of-scope defects found:** macOS e2e port collision (root cause under *e2e full runs*): the 30 specs without `app.listen(0, '127.0.0.1')` get replies from other local apps at random. Not logged yet; it needs a planning-session `/new-defect`.
- **Living docs updated / env keys / migrations to run:** `docs/features/shift-cash-close/design.md` (S② built, code map rows); the seed carried the planner hunks for shift design `:76` and stock design `:129`. `docs/api/openapi.json` regenerated. No env keys, no migrations.
