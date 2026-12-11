# Handoff — BRIEF-096 Stock count: count blind, see the difference, confirm the correction (stock slice ⑤)

| | |
|---|---|
| **Implementer** | kj (Claude Code · Opus 5.5) · **Brief revision** 3 · **Date** 2026-12-11 |
| **Branch** | `feat/BRIEF-096-stock-count` (worktree `.worktrees/BRIEF-096`) |
| **Status** | Implemented — awaiting audit |

> Committed as S. After the push, append **Work commit** and **CI run** below (uncommitted — they land in the ship commit H).

**Work commit:** `fb41b0d` · **CI run:** https://github.com/khaijeaw65/bar-management-system/actions/runs/48793773973

## Gates
Merged `origin/main` (`eddb00a`, docs only: BRIEF-093 planning, DR-048) before the final run. One command at a time. After the review fixes (`025335a`) the backend lint · typecheck · unit (501), full e2e (59 / 440) and `openapi:check` were run again on that commit — all exit 0; contracts and the web / mobile consumers did not change after the first run.

| Gate | Command | Exit | Result |
|---|---|---|---|
| Contracts lint · typecheck · unit | `pnpm --filter @bar/contracts lint && pnpm --filter @bar/contracts typecheck && pnpm --filter @bar/contracts test` | 0 | lint clean · typecheck passed · 20 files, 207 tests passed |
| Backend lint · typecheck · unit | `pnpm --filter @bar/backend lint && pnpm --filter @bar/backend typecheck && pnpm --filter @bar/backend test` | 0 | lint clean, `class files OK` · typecheck passed · 94 files, 501 tests passed |
| Backend e2e (full) | `PGDATABASE_TEST=bar_test_096 REDIS_URL=redis://127.0.0.1:6382 pnpm --filter @bar/backend test:e2e` | 0 | 59 files, 440 tests passed (host load avg ~26 during the run) |
| OpenAPI check | `pnpm --filter @bar/backend openapi:check` | 0 | `docs/api/openapi.json` matches the export |
| Frontend · mobile typecheck | `pnpm --filter @bar/frontend typecheck && pnpm --filter @bar/mobile typecheck` | 0 | both passed |
| Acceptance lock | `bash scripts/field-kit/check-lock.sh` | 0 | `lock: pass — BRIEF-096 locked at 6220d0e` |

e2e isolation: `bar_test_096` (dropped `WITH (FORCE)` before each fresh run) + a temporary Redis on port 6382 (`docker run --rm --name redis-brief096`). No `--no-verify` used.

## Acceptance lock
Lock commit `6220d0e` (pushed right after Step 0) · CI run on it: https://github.com/khaijeaw65/bar-management-system/actions/runs/48789493672 — `lock` job success; `checks` red only in *Backend e2e when affected* on the new count cases. Local red output — every fixture call (items, recipes, overrides, adjustments, orders, opens) asserted its 2xx and passed; the reds are the count routes (L-003):
```text
FAIL test/stock-count.e2e-spec.ts  AC 1–16 → expected 200 "OK", got 404 "Not Found" (first count route call)
                                   AC 5 → expected 404 to be 200 · AC 17 → expected 403 "Forbidden", got 404
Tests  24 failed (24)
```
Already true before the build: none (the AC 15 "+30 count → loss -100.000" case was red at the lock because the count route did not exist; its open/loss assertion would already hold on `main`).
No change to the locked file after the lock.

## Owner approvals
none

## Pre-handoff review
`subagent · general-purpose (Sonnet, a different tier from the builder's Opus) · 0 Must · 6 Suggest (2 fixed in code, 2 fixed in this handoff, 2 open) · 2026-12-11` — CODE-1…4 on `git diff origin/main...HEAD`; code fixes in `025335a`, then re-run: backend unit 501/501, `stock-count` / `stock-override` / `stock-availability` / `stock-open` e2e 59/59, full gates below.
- **#1.4 — fixed:** a PUT against a submitted count with an uncountable line answered 400; it now checks the count state first, so AC 8's 409 wins (still no write before the checks, P-1).
- **#1.2 (NEST-44) — fixed:** the settle read of open overrides had no `LIMIT`; now `LIMIT 5001` and the confirm fails loudly past 5000 (never settles a partial set).
- **#3.1 — fixed here:** the `design.md` *Slices* row ⑤ edit is listed under *Disclosures* as the §4 / step 6 item (not a §9 unlock).
- **#3.2 — fixed here:** the spec fakes outside §4 are named under *Files outside the code map*.
- **#1.1 — open, disclosed:** `submitted_at` / `confirmed_at` = `now()` as P-4 / P-5 say (transaction start), not `statement_timestamp()` after the lock like BRIEF-094 P-2. A confirm queued on the count lock carries a time from before the wait; P-9 windows by `confirmed_at`, so a count confirmed seconds around a business-day cut-off can land in the earlier day. Kept to the brief's literal wording — changing it is Field's call.
- **#1.3 — open, accepted:** `GET /inventory/counts/current` reads the header and the lines in two statements without the count lock; a submit or confirm committing between them can show a just-replaced state for one read. Read-only and never shows a system qty on a draft.

## Brief check
`pass · 2026-12-11 · gaps 1 (handled as a disclosed code-map extension, brief not edited)` (execute §1b) — `check-brief.sh` passed; BR walk found 1 gap: P-9 says the item loss detail lists count-settled overrides, but the detail's overrides come from `IStockLossRepository.listResolvedOverrides(openIds)` (`stock-loss.repository.port.ts:23`), which cannot reach them — the port and `stock-loss.typeorm-repository.ts` must change, and neither is in §4. Nothing to guess (the behaviour is fixed by P-9), so it is recorded under *Files outside the code map* instead of a brief revision. Gate baseline on `origin/main` `de346f7`: green (contracts 204, backend unit 477, e2e 58 files / 416, openapi:check, frontend + mobile typecheck).

## Builder's choices
| Item | Chosen | Why (inside the bound) |
|---|---|---|
| File split | `StockCountService` (5 injections, P-11) + function-only `stock-count.mapper.ts` for the response shapes; domain types in `domain/stock-count.types.ts`; raw-row type in `infrastructure/persistence/stock-count.rows.ts` | keeps the service at 238 lines (NEST-70) and class files class-only (NEST-18) |
| Claim settlement (P-5) | read the counted items' `status = 'open'` overrides under the item locks, compute each with `count-math.settleClaim`, then **one** `UPDATE … FROM unnest(...)` (`SETTLE_OVERRIDES_AT_COUNT_SQL`) | the formula lives once, unit-tested in `count-math.spec.ts`; the write is still one set-based statement under the item locks |
| Money maths | `count-math.ts` with BigInt for `difference × cost` | thousandths × ten-thousandths passes 2^53 at NUMERIC(12,3) × NUMERIC(12,4) extremes |
| `submitted_at` / `confirmed_at` | `SELECT now()` in the transaction, then `save()` of the loaded entity | P-4 / P-5 say `now()`; P-7: status changes by `save()`. Note: transaction start, not after the lock (review #1.1) |

## Questions the brief did not answer
- Response quantities: the AC table writes `{ 980, 1000, -20, "-20.00" }`; built as DB-scale strings (`"980.000"`, `"1000.000"`, `"-20.000"`) like every other stock quantity (`QuantitySchema`).
- AC 16 value: the K items have no opening stock, so `average_cost` is null and `unaccountedValue` would be `0.00`; the e2e sets K1 `average_cost = 2` by SQL (the AC 10 precedent) so the case checks `unmetQty × average_cost` = `120.00`.

## Read beyond the Read list
- `container-open.service.ts`, `container-undo.service.ts` (undo answers the open's loss row by its own delta — so the smaller P-8 row is reversed exactly), `stock-loss.sql.ts`, `stock-deduction.service.ts`, `stock-events.publisher.ts` (AC 12 low / availability rules), `StockCore` migration (`uq_stock_count_one_draft`, trigger), `audit.subscriber.ts` (listens to `BaseEntity` only, so the non-Base `StockCountEntity` is untouched) — the code each step changes or calls.

## Run proof
Brief §7 on Docker Compose `postgres` + `redis`, throwaway database `bar_proof_096` (dropped at the end), `migration:run` (through `MlInsightCore`), `seed:venue`, `seed:menu`, live dev server from this worktree (`DEMO_LOGIN_ENABLED=true PGDATABASE=bar_proof_096 pnpm start:dev`, port 3011, started through the app's preview runner), `GET /api/health` → 200 `{"status":"ok","db":"up"}`. Cookie jar kept in the session scratchpad instead of `/tmp/j`.
- `POST /auth/demo-login {"role":"owner"}` → 200.
- `POST /inventory/items` Jameson (opening 1000 at 1.0000) → id.
- `PUT /inventory/counts/current [Jameson 980]` → `{ status: "draft", countedBy: { displayName: "Demo เจ้าของ" }, lines: [{ name: "Jameson", unit: "ml", countedQty: "980.000" }] }` — no system quantity.
- `POST /inventory/counts/current/submit` → count id; `GET /inventory/counts/current` → `{ status: "submitted", lines: [{ countedQty "980.000", systemQty "1000.000", difference "-20.000", differenceValue "-20.00" }], totalDifferenceValue "-20.00" }`.
- `POST /inventory/counts/:id/confirm` → `{ status: "confirmed", applied: 1, totalDifferenceValue: "-20.00" }`.
- `GET /inventory/items?q=jameson` → `quantityOnHand` **`980.000`**.
- `GET /inventory/transactions?itemId&type=count` → `[{"txType":"count","deltaQuantity":"-20.000","referenceType":"stock_count"}]`.
No screen in this brief (UI none) — no screenshots.

## AC check
| AC | Met? | Evidence (test / step) | Screenshot *(screen ACs — mandatory)* |
|---|---|---|---|
| 1 | ✅ | `stock-count.e2e-spec.ts` AC 1 (shape, name order, no `systemQty` / `quantityOnHand` in the JSON, one row, `counted_by`) · run proof | n/a (no screen) |
| 2 | ✅ | AC 2 (changed, blanked → null kept, removed; same id; one row) | n/a |
| 3 | ✅ | AC 3 (Lime C · Rum archived · unknown · duplicate · `-1` · 501 lines → 400; draft unchanged) | n/a |
| 4 | ✅ | AC 4 (null → draft → variance) | n/a |
| 5 | ✅ | AC 5 (`Promise.all` of two first PUTs → same id, one row) | n/a |
| 6 | ✅ | AC 6 (variance body, Syrup blank skipped, `system_qty` frozen in `stock_count_line`) · run proof | n/a |
| 7 | ✅ | AC 7 × 4 cases (replay · two at once · all blank 400 / none 404 · archived 400 + still editable draft) | n/a |
| 8 | ✅ | AC 8 (409 `CONFLICT` "มีการนับที่รอยืนยันอยู่") | n/a |
| 9 | ✅ | AC 9 × 2 (sequential: `count` rows, snapshots, `created_by`, 880 / 480 · `Promise.all([order, confirm])` → 930) · run proof | n/a |
| 10 | ✅ | AC 10 × 3 (replay after `average_cost = 3` same body · two at once one set of rows · draft 409 / unknown 404) | n/a |
| 11 | ✅ | AC 11 (K1 unmet 60 · K2 met · K3 unmet 100 · K4 unmet 60 · K5 met, all `resolved_by_type 'count'`; K4 settled with `cleared_at` set; no K5 row; 4 rows) | n/a |
| 12 | ✅ | AC 12 (`menu.availability_changed` available for ช้างดราฟต์ · `stock.low` `low` for Gin only · Jameson override met + `cleared_at`) | n/a |
| 13 | ✅ | AC 13 (new draft id after confirm) | n/a |
| 14 | ✅ | AC 14 (Gin archived after submit → skipped; `applied 1`, `-20.00`; Gin on-hand 500) | n/a |
| 15 | ✅ | AC 15 × 2 (−60 count → open `missing "100.000"`, loss `-40.000`, on-hand 300 · +30 count → loss `-100.000`) | n/a |
| 16 | ✅ | AC 16 (K1 list row `unmetQty "60.000"`, `unaccounted "60.000"`, `unaccountedValue "120.00"`, `flagged true`, `opens 0`; detail lists the K1 override `unmet`) | n/a |
| 17 | ✅ | AC 17 (Staff → 403 `FORBIDDEN` on all 4 routes) | n/a |

## Disclosures
- **Spec vs reality gaps:** none beyond the brief-check gap above.
- **Compromises:** the §10 *Accepted* items stand as written (a line counted during service; an open between submit and confirm reduces that item twice; confirm holds up to 500 item locks).
- **Callers affected** (TX-6): `StockDeductionService.applyStockMoves` (new caller, body unchanged; `LedgerTxType` + `'count'`) · `StockAvailabilityService` + both port fakes (`stock-availability.service.spec.ts`, `stock-deduction.service.spec.ts`) · `ContainerOpenService.writeLoss` now takes the P-8 amount (`container-open.service.spec.ts` + 2 cases) · `StockLossReport` (list SQL restructured to `open_items` + `count_unmet`; detail adds count-resolved overrides) · `StockChangeSink.stockChanged` (new caller). e2e re-run green, unchanged: `stock-open`, `stock-loss-adjust`, `stock-override`, `stock-availability`, `stock-deduction`, `inventory-items`, `stock-schema`, `updated-at-trigger`, `route-permissions` (all inside the full run above).
- **Files outside the code map** (brief §4 / §9):
  - `app/backend/src/modules/inventory/domain/ports/stock-loss.repository.port.ts` + `infrastructure/persistence/stock-loss.typeorm-repository.ts` — P-9 item detail: new `listCountResolvedOverrides` (the open-based method cannot reach count-settled overrides); `container-open.service.spec.ts` `FakeLoss` gets the method.
  - `app/backend/src/modules/inventory/infrastructure/persistence/stock-count.rows.ts` — raw-row type (nullable `system_qty`) for the count repository; inside `inventory/` (Builder's choice: file split).
  - `app/backend/src/modules/inventory/application/stock-count.mapper.ts` — response shapes, function-only; inside `inventory/` (file split).
  - `app/backend/src/modules/inventory/application/container-open.service.spec.ts` — `FakeLoss` gets `listCountResolvedOverrides` (spec only, follows the stock-loss port change); `stock-loss.query.spec.ts` (in §4) asserts the detail reads it.
  - `docs/features/stock/design.md` — only the *Slices* row ⑤ status (`built — BRIEF-096`), the §4 / step 6 item; not a §9 unlock and no other line changed.
- **Out-of-scope defects found:** none.
- **Living docs updated / env keys / migrations to run:** `docs/features/stock/design.md` *Slices* row ⑤ → `built — BRIEF-096`; `docs/api/openapi.json` regenerated (the one unlocked protected file). No migration, no env key.

### Fix round 1 — f666d03
- Implementer: kj (Claude Code · Opus 5.5) · CI run: https://github.com/khaijeaw65/bar-management-system/actions/runs/48795307380
- `#1 [NEST-44] ✓` reproduced: `findCountedLines` (`stock-count.typeorm-repository.ts:82-86`) called `find()` with no `take` → fixed: `take: STOCK_COUNT_MAX_LINES` (500, the P-1 draft cap, so a real count is never cut) · proof: backend unit 501/501, `stock-count` + `stock-open` + `stock-loss-adjust` e2e 44/44 (incl. submit / confirm paths that read the counted lines).
- `#2` (`DB_NOW_SQL` → `statement_timestamp()`) — not done: the FIX list makes it conditional on Field's word for Outside #1, and Field has not given it. `submitted_at` / `confirmed_at` stay `now()` as P-4 / P-5 say.
- Found, not fixed (outside the FIX list): none.
- Gates re-run: `pnpm --filter @bar/backend lint && pnpm --filter @bar/backend typecheck && pnpm --filter @bar/backend test` → exit 0 (lint clean, `class files OK`, 94 files / 501 tests) · `PGDATABASE_TEST=bar_test_096 REDIS_URL=redis://127.0.0.1:6382 pnpm vitest run --config ./vitest.config.e2e.ts test/stock-count.e2e-spec.ts test/stock-open.e2e-spec.ts test/stock-loss-adjust.e2e-spec.ts` → exit 0, 3 files / 44 tests · `pnpm --filter @bar/backend openapi:check` → exit 0 · pre-push hook (turbo tests) passed. Run proof: not re-run — read path unchanged in behaviour for counts ≤ 500 lines (the draft cap). Caller tests: the same three e2e files.
