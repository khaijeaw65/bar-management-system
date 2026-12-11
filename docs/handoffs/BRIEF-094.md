# Handoff — BRIEF-094 Stock open + loss: "เปิดของใหม่", what went missing, adjust and history (stock slice ④)

| | |
|---|---|
| **Implementer** | kj (Claude Code · Opus 5.5) · **Brief revision** 5 · **Date** 2026-12-11 |
| **Branch** | `feat/BRIEF-094-stock-open-loss-adjust` (worktree `.worktrees/BRIEF-094`) |
| **Status** | Audit PASS |

> Committed as S. After the push, append **Work commit** and **CI run** below (uncommitted — they land in the ship commit H).

**Work commit:** `e1d263f` · **CI run:** https://github.com/khaijeaw65/bar-management-system/actions/runs/48762841621

## Gates
Merged `origin/main` (`80133f4`, BRIEF-059) before the final run. One command at a time.

| Gate | Command | Exit | Result |
|---|---|---|---|
| Contracts lint · typecheck · unit | `pnpm --filter @bar/contracts lint && pnpm --filter @bar/contracts typecheck && pnpm --filter @bar/contracts test` | 0 | lint clean · typecheck passed · 19 files, 187 tests passed |
| Backend lint · typecheck · unit | `pnpm --filter @bar/backend lint && pnpm --filter @bar/backend typecheck && pnpm --filter @bar/backend test` | 0 | lint clean, `class files OK` · typecheck passed · 81 files, 445 tests passed |
| Backend e2e (full) | `PGDATABASE_TEST=bar_test_094 REDIS_URL=redis://127.0.0.1:6381 pnpm --filter @bar/backend test:e2e` | 0 | 54 files, 393 tests passed (second run). First run on the same commit: exit 1, 53/54 files, 392/393 — `envelope.e2e-spec.ts` "maps DomainException to its code" got 404 on its own probe route (a test-only module, no AppModule, untouched by this brief); it passed 3/3 alone and in the full re-run — recorded as a flake |
| OpenAPI check | `pnpm --filter @bar/backend openapi:check` | 0 | `docs/api/openapi.json` matches the export |
| Frontend typecheck · unit · mobile typecheck | `pnpm --filter @bar/frontend typecheck && pnpm --filter @bar/frontend test && pnpm --filter @bar/mobile typecheck` | 0 | typecheck passed · 79 files, 371 tests passed · mobile typecheck passed |
| Mobile unit (extra — BRIEF-059 fixture) | `pnpm --filter @bar/mobile test` | 0 | 19 suites, 92 tests passed |
| Acceptance lock | `bash scripts/field-kit/check-lock.sh` | 0 | `lock: pass — BRIEF-094 locked at 244e688`; `stock-open.e2e-spec.ts` matches approved `1af5afb` (P-15) |

e2e isolation: `bar_test_094` + a temporary Redis on port 6381 (`docker run --rm --name redis-brief094`), because BRIEF-091 ran its gates in parallel on the shared `bar_test`. No `--no-verify` used.

## Acceptance lock
Lock commit `244e688` (pushed right after Step 0) · CI run on it: https://github.com/khaijeaw65/bar-management-system/actions/runs/48757037592 — `lock` job success; `checks` red only in *Backend e2e when affected* on the new cases. Local red output (all on assertions: routes 404, venue field 400):
```text
FAIL test/stock-open.e2e-spec.ts        AC 1–11, 17 → expected 200 / 201 / 400, got 404 Not Found · AC 17 → expected 200, got 400 · AC 18 → expected 403, got 404
FAIL test/stock-loss-adjust.e2e-spec.ts AC 12–16, 18 → expected 200 / 201, got 404 Not Found
Tests  20 failed (20)
```
Already true before the build: none.

Changed after the lock, with approval (net diff from `244e688`): `stock-open.e2e-spec.ts` fixture `โอลด์แฟชั่น` → `เนโกรนี` (P-15, `1af5afb`) — the first fixture had a required ice modifier, so its setup orders were 400, not a red on new behaviour (lesson L-003).

## Owner approvals
| Commit | Trailer | What | Source |
|---|---|---|---|
| `f3ae691` | `Approved-by: Field (e2e-change)` | `menu.e2e-spec.ts` expected venue object + `lossThresholdPct: '10.00'` only | brief P-14 (Field, in session, 2026-12-11) |
| `84155c8` | `Approved-by: Field (session)` | brief Rev 5 (planner edit committed by the builder) | brief changelog Rev 5 (Field, session, 17:01) |
| `1af5afb` | `Approved-by: Field (e2e-change)` | `stock-open.e2e-spec.ts` `oldFashioned` → `negroni` (`เนโกรนี`), uses at AC 3 and AC 8; no assertion change | brief P-15 (Field, in session, 2026-12-11 17:01) |

## Pre-handoff review
`subagent · general-purpose (Sonnet, a different tier from the builder's Opus) · 1 Must fixed · 5 Suggest (2 fixed, 3 open) · 2026-12-11` — CODE-1…4 on `git diff origin/main...HEAD`; fixes in `edbba25`, then re-run: backend unit 445/445, the 6 touched e2e files 68/68, openapi:check 0.
- **Must #1 (NEST-11) — fixed:** inline `if` in `StockAvailabilityService.notifyItemChanged` / `notifyStockChanged` → private `invokeSink`; inline object in `StockDeductionService.applyStockMoves` → private `toChange`.
- **Suggest #2 (TX-5, P-7/P-8 rule) — fixed:** the explanation controller cancelled the Idempotency-Key when the name read after the committed insert failed. `LossExplanationService` now splits `explain` (write) from `present` (names); the key is cancelled only when the write fails.
- **Suggest #5 — fixed in the unit spec** (`stock-history.query.spec.ts` throws on a missing fixture row). The `?? ''` in the locked e2e `onHand` helpers is left (locked; test-only).
- **Suggest #3 — open, disclosed:** replay of an open whose measured predecessor was itself undone later (K1, K2, undo K2, undo K1, replay K2) finds no active predecessor → 500. The two undos must each happen within 5 s; P-1 defines `size` from the latest *non-undone* earlier open.
- **Suggest #4 — open, disclosed:** the DB-backstop replay of an adjustment returns today's on-hand (see *Questions*); the Redis layer replays the original body first.
- **Suggest #6 — open, disclosed:** the raced-key-on-two-items 23505 path (TX-3) is covered by `container-open.service.spec.ts` only; AC 6 "at once" (same item) is serialised by the item lock. An e2e case would need an e2e-change on the locked file.

## Brief check
`pass · 2026-12-11 · gaps 1 (sent back → closed in Rev 4)` (execute §1b) — `check-brief.sh` passed; BR-1…BR-10 walk found 1 gap: P-8 adjust did not say reason `other` needs a note although the CD-17 adjust drawer shares the explain drawer's reason list (`Screen.dc.html:543`). Sent back; the planner closed it in Rev 4 (Field 16:36). Gate baseline on `main` `6d62154`: green (contracts, backend unit 74/391, backend e2e 52/373, openapi:check, frontend 79/371, mobile typecheck).
A second post-Ready round came at Step 4 (fixture bug, see *Acceptance lock*) → Rev 5 / P-15.

## Run proof
Brief §7 on Docker Compose `postgres` + `redis`, a throwaway database `bar_proof_094` (dropped at the end), 22 migrations (`migration:run`), `seed:venue`, `seed:menu`, live dev server (`DEMO_LOGIN_ENABLED=true PGDATABASE=bar_proof_094 PORT=3011 pnpm start:dev`). Script kept zsh-safe (a `compose` function instead of a word-split variable).
```text
=== HEALTH ===
HTTP/1.1 200 OK
{"status":200,"code":"","message":"success","data":{"status":"ok","db":"up"}}
=== RECIPE === 200
=== OPEN 1 (first) ===
{ "id": "d0d68223-…", "openedAt": "2026-12-11T10:14:04.242Z", "previous": null }
=== ORDER 12 x V === 201
=== OPEN 2 ===
{ "id": "40165fba-…", "openedAt": "2026-12-11T10:14:04.376Z",
  "previous": { "used": "600.000", "size": "700.000", "missing": "100.000", "pct": "14.29", "overThreshold": true, "soldBeyond": false } }
=== LOSS LIST ===
{ "items": [ { "name": "Jameson", "unit": "ml", "opens": 1, "used": "600.000", "missing": "100.000", "explained": "0.000",
  "unmetQty": "0.000", "unaccounted": "100.000", "unaccountedValue": "100.00", "flagged": true } ] }
=== EXPLAIN 40 spill ===
{ "qty": "40.000", "reason": "spill", "note": "ขวดหล่น", "createdBy": { "staffId": "b9b17b66-…", "displayName": "Demo เจ้าของ" }, … }
=== ITEM LOSS DETAIL ===
item { "containerName": "ขวด", "containerSize": "700.000" } · opens[0] { "openedBy": { "displayName": "Demo เจ้าของ" }, "size": "700.000",
  "used": "600.000", "missing": "100.000", "pct": "14.29", "overThreshold": true, "explanations": [ { "qty": "40.000", "reason": "spill" } ] } · overrides []
=== ADJUST out 100 expired ===
{ "transactionId": "a2e9a87e-…", "quantityOnHand": "1300.000" }
=== HISTORY ===
[{"txType":"adjustment","deltaQuantity":"-100.000","reason":"expired"},{"txType":"loss","deltaQuantity":"-100.000","reason":null},
 {"txType":"usage","deltaQuantity":"-600.000","reason":null},{"txType":"opening","deltaQuantity":"2100.000","reason":null}]
=== LOG container.open ===
LOG [ContainerOpenService] container.open {"itemId":"5b764db2-…","missingPct":null}
LOG [ContainerOpenService] container.open {"itemId":"5b764db2-…","missingPct":"14.29"}
=== bar_proof_094 dropped ===
```
On-hand 2100 − 600 (orders) − 100 (open loss) − 100 (adjust) = 1300 ✓. Events (`stock.low`, `menu.availability_changed`) are socket-only and proven in `stock-open.e2e-spec.ts` AC 11a / 11b.

## AC check
| AC | Met? | Evidence (test / step) | Screenshot |
|---|---|---|---|
| 1 | ✅ | `stock-open.e2e-spec.ts` AC 1 · `container-open.service.spec.ts` · run proof OPEN 1 | n/a (no screen) |
| 2 | ✅ | `stock-open` AC 2 · `loss-math.spec.ts` · run proof OPEN 2 | n/a |
| 3 | ✅ | `stock-open` AC 3 · `loss-math.spec.ts` | n/a |
| 4 | ✅ | `stock-open` AC 4 · `loss-math.spec.ts` (sold beyond) | n/a |
| 5 | ✅ | `stock-open` AC 5 (comp + waste counted, cancel 0) | n/a |
| 6 | ✅ | `stock-open` AC 6 (sequence, `Promise.all`, other item 409) · `container-open.service.spec.ts` (raced 23505) | n/a |
| 7 | ✅ | `stock-open` AC 7 · `container-open.service.spec.ts` | n/a |
| 8 | ✅ | `stock-open` AC 8 (unmet 30 / unmet 100 / met; first open leaves open) | n/a |
| 9 | ✅ | `stock-open` AC 9 · `container-undo.service.spec.ts` (order of writes) | n/a |
| 10 | ✅ | `stock-open` AC 10 · `container-undo.service.spec.ts` | n/a |
| 11 | ✅ | `stock-open` AC 11a / 11b · `stock-events.publisher.spec.ts` (sink `stockChanged`) | n/a |
| 12 | ✅ | `stock-loss-adjust` AC 12 · `stock-loss.query.spec.ts` · run proof LOSS LIST | n/a |
| 13 | ✅ | `stock-loss-adjust` AC 13 · run proof ITEM LOSS DETAIL | n/a |
| 14 | ✅ | `stock-loss-adjust` AC 14 · `loss-explanation.service.spec.ts` · `stock.test.ts` (other needs note) | n/a |
| 15 | ✅ | `stock-loss-adjust` AC 15 · `stock-adjustment.service.spec.ts` · run proof ADJUST | n/a |
| 16 | ✅ | `stock-loss-adjust` AC 16 · `stock-history.query.spec.ts` · run proof HISTORY | n/a |
| 17 | ✅ | `stock-open` AC 17 · `venue-settings.service.spec.ts` · `venue-settings.test.ts` · `menu.e2e-spec.ts` (P-14) | n/a |
| 18 | ✅ | `stock-open` AC 18 (no group → 403) · `stock-loss-adjust` AC 18 (Staff → 403 ×5) | n/a |

## Builder's choices
| Item | Chosen | Why (inside the bound) |
|---|---|---|
| File split | Undo in its own `application/container-undo.service.ts`; open + resolution in `container-open.service.ts` | One service would need 6 injections (NEST-71 ≤ 5) |
| New domain files | `domain/container-open.types.ts`, `container-open.errors.ts`, `stock-loss.types.ts` | NEST-18 (types / errors out of class files); inside `inventory/` |
| Display names | `application/staff-names.service.ts` (`StaffNamesService`, not exported) wraps `StaffUserService.findById` once per distinct id | P-13; shared by the loss, explanation and history reads |
| Loss read class name | `StockLossReport` in `stock-loss.query.ts` | `StockLossQuery` clashes with the contract type of the same name |
| Contracts staff ref | private `StockStaffSchema` (`displayName` nullable) | `orders.ts` already exports `StaffRef` (non-null name); P-13 allows null |
| Loss period check | in the service after defaults (from ≤ to, ≤ 92 days → 400) | defaults depend on the venue cut-off; the schema stays a plain object so the detail route can `pick` from/to |
| Interval bound | sum query bounded by the two opens' own `opened_at` read in SQL (ids, not JS Dates) | keeps Postgres microseconds; P-2 boundary exact |
| Open row numbers | insert with nulls at `statement_timestamp()`, then `saveMeasure` | P-2 wants the INSERT's own time as the bound, so the sum runs after the insert |

## Questions the brief did not answer
- Explanation response shape: `LossExplanationSchema` reuses the P-6 detail explanation object (`{ id, qty, reason, note, createdBy, createdAt }`).
- Adjust DB-backstop replay returns today's on-hand (the Redis layer holds the original body).
None changes behaviour beyond the brief.

## Read beyond the Read list
- `app/backend/test/stock-override.e2e-spec.ts`, `stock-deduction.e2e-spec.ts`, `void-comp.e2e-spec.ts`, `customer-fixtures.ts`, `staff-session.ts` — mirror for the two new e2e files (§6 asks for it).
- `app/backend/src/cli/seed-menu-catalog.ts` — seeded item names / modifier groups (found the P-15 fixture bug).
- `app/backend/src/modules/menu/infrastructure/http/menu-item-write.controller.ts:55-97` — idempotency flow named in P-8.
- `app/backend/src/modules/reports/**` (`reports.sql.ts`, `reports.module.ts`) — P-13 precedents.
- `node_modules/typeorm/.../InsertQueryBuilder.js` — confirmed a function value is written as raw SQL for `@CreateDateColumn` (`statement_timestamp()`).
- `docs/rules/mobile.md` *Mocks* — fixtures must pass the contract schema (mobile mock fix below).

## Disclosures
- **Spec vs reality gaps:** two, both closed by the planner during the build: Rev 4 (P-8 note rule) and Rev 5 (P-15 fixture). Lessons L-002, L-003 in `docs/lessons.md` (written by the planner).
- **Callers affected** (TX-6 — re-tested green, then in the full gate runs):
  - `insertEntries` / `ILedgerEntry` / `applyEntries`: `OrderService`, `OrderAdjustmentService`, `SoldOutService` via `stock-deduction.e2e-spec.ts`, `void-comp.e2e-spec.ts`, `menu-sold-out.e2e-spec.ts`, `order.e2e-spec.ts`; specs `stock-deduction.service.spec.ts`, `order-adjustment.service.spec.ts`.
  - `StockChangeSink` (function → object): `StockAvailabilityService`, `StockItemService`, `StockEventsPublisher` via `stock-availability.e2e-spec.ts`, `stock-override.e2e-spec.ts`, `inventory-items.e2e-spec.ts`, `inventory-recipes.e2e-spec.ts`; specs `stock-availability.service.spec.ts`, `stock-item.service.spec.ts`, `stock-events.publisher.spec.ts`.
  - `VenueSettingsSchema`: `menu.e2e-spec.ts` (P-14), `venue.e2e-spec.ts`, `venue-settings.e2e-spec.ts`, `updated-at-trigger` (full run); frontend `lib/api/venue.ts`, `useSettingsForm.ts`, `SettingsForm.tsx` + 4 fixtures (frontend 79/371); mobile `lib/api/venue.ts` (BRIEF-059) + mock (mobile 19/92).
- **Files outside the code map:**
  - `app/mobile/src/mocks/venue.ts` — + `lossThresholdPct: '10.00'` (`c6f8361`). BRIEF-059 merged to `main` during this build and added a `VenueSettings` mock; without the field the §5 mobile typecheck is red. Same one-line fixture edit as P-10's four web fixtures; `docs/rules/mobile.md` *Mocks* requires fixtures to pass the contract schema.
  - `app/backend/src/modules/inventory/application/staff-names.service.ts`, `stock-adjustment.service.spec.ts`, `container-undo.service(.spec).ts` and the new domain / persistence files listed under *Builder's choices* — inside `inventory/` (bound of the Builder's choice row).
  - `app/backend/src/modules/inventory/infrastructure/persistence/stock-history.sql.ts` · `stock-loss.sql.ts` · `container-open.sql.ts` — the `.sql.ts` files §4 names.
  - `docs/lessons.md` — L-002, L-003 rows written by the planner in this worktree; shipped with the handoff.
- **Out-of-scope defects found:** none. One flake seen once: `menu.e2e-spec.ts` "treats a turned-off variant as sold out in getOrderable" failed in a run together with the venue specs, then passed in 2 reruns and in the full gate. `envelope.e2e-spec.ts` "maps DomainException to its code" failed once in the first full gate run (404 on its probe route) and passed 3/3 alone plus the full re-run.
- **Compromises:** `StaffNamesService.namesOf` runs one `findById` per distinct staff id (P-13 names this call); bounded by page size (history 50, detail ≤ 200 opens).
- **Living docs / env / migrations:** `docs/features/stock/design.md` *Slices* ④ → `built — BRIEF-094`; `docs/api/openapi.json` regenerated (§9 unlock). No new migration (columns exist since BRIEF-085). No new env keys.

## Merge round — main moved during ship (BRIEF-091, PR #159)
`origin/main` `f9e0348` conflicted with H `e3074d9` in `create-openapi-document.ts` and `errors.ts` (both sides kept — controllers, providers, error codes) and `docs/api/openapi.json` (regenerated with `pnpm --filter @bar/backend openapi:export`; carries BRIEF-091 and BRIEF-094 routes). Merge commit `f8c3034`.
Gates after the merge: contracts 204 · backend unit 477 · e2e 57 files / 411 tests · frontend 79 / 371 · mobile typecheck — all green. e2e was red twice from other sessions sharing `bar_test` (one BRIEF-092 run at the same time; a single `menu-photos` flake that passes alone), green on the clean re-run.
Compact re-audit needed: S..H must again hold only audit + handoff.
