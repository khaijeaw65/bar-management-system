# Handoff — BRIEF-151 Door staff get the check-in counter and the other event's name on a wrong-event ticket (ticketing T④b, DR-068)

| | |
|---|---|
| **Implementer** | kj (Claude Code, Opus 5.5) · **Brief revision** 1 · **Date** 2026-12-14 |
| **Branch** | `feat/BRIEF-151-ticketing-door-summary` (worktree `.claude/worktrees/brief-151-7194a8`, see *Disclosures*) |
| **Status** | Audit PASS |

> Committed as S. After the push, append **Work commit** and **CI run** below (uncommitted — they land in the ship commit H).

**Work commit:** `4778957` · **CI run:** https://github.com/khaijeaw65/bar-management-system/actions/runs/49147251100 (green; e2e skipped by `SKIP_E2E`, see *Gates*)

## Gates
| Gate | Command | Exit | Result |
|---|---|---|---|
| Contracts | `pnpm --filter @bar/contracts lint && pnpm --filter @bar/contracts typecheck && pnpm --filter @bar/contracts test` | 0 | 25 files, 366 passed |
| Backend lint + typecheck + unit | `pnpm --filter @bar/backend lint && pnpm --filter @bar/backend typecheck && pnpm --filter @bar/backend test --maxWorkers=50%` | 0 | lint clean, typecheck clean, 165 files, 935 passed |
| e2e (brief §5) | `pnpm --filter @bar/backend test:e2e test/ticket-door-summary.e2e-spec.ts test/ticket-door.e2e-spec.ts test/route-permissions.e2e-spec.ts` | 0 | 3 files, 19 passed |
| OpenAPI | `pnpm --filter @bar/backend openapi:check` | 0 | `docs/api/openapi.json` regenerated in `76867f3`; no diff after |

The widened e2e, OpenAPI and contracts rows ran on `691db77`; the later `b47cdcd` changed one line of `ticket-door.service.ts` (`summary` returns the counts as read), after which backend lint, typecheck, the full unit suite (165 files, 935 passed) and the brief's 3 e2e files (19 passed) were re-run green.
| e2e, widened (CI skips e2e) | `PGDATABASE_TEST=bar_test_brief151 pnpm --filter @bar/backend test:e2e` + 23 specs: every `ticket*`, `e-ticket`, `events-*`, `event-report`, `route-permissions`, `openapi`, `iam-guard`, `demo-login`, `phone-purge`, `slip-ledger` | 0 | 23 files, 123 passed (`.field-kit/logs/gate-e2e-wide.log`) |

All through `scripts/field-kit/run.sh` (logs `.field-kit/logs/gate-*.log`, untracked). No `--no-verify`.

**CI does not run e2e right now.** The repo variable `SKIP_E2E=TRUE` is still set (`gh variable list`, set 2026-12-12; `ci.yml:80-83` says "TEMP until 2026-12-14"), so CI skips backend e2e. The full backend e2e suite has **not** run on this branch anywhere, so brief §5's "CI: the full suite" is not met. To narrow the gap, as BRIEF-143 did, the widened row ran every spec that touches events, tickets, holds and slips, plus `route-permissions` (every route's guard), `iam-guard` and `openapi`, on its own database so other worktrees' runs on `bar_test` could not interfere. Every spec boots `AppModule`, so a wiring break would fail them all. The full suite should run in CI once `SKIP_E2E` is lifted, before merge.

## Acceptance lock
Lock commit `0d5b204` (pushed right after Step 0, trailer `Approved-by: Field (e2e-change)` for the P-4 edit) · CI run on it: https://github.com/khaijeaw65/bar-management-system/actions/runs/49144973423 (green, but e2e skipped by `SKIP_E2E`, so CI did not run the red specs). The red evidence is the local run before the lock (`.field-kit/logs/e2e-red.log` in the worktree, untracked):
```text
× ticket-door.e2e-spec.ts AC 4 … AssertionError: expected null to deeply equal { eventTitle: 'Jazz Night', …(1) }
× ticket-door-summary AC 1 … Error: expected 200 "OK", got 404 "Not Found"
× ticket-door-summary AC 2 … Error: expected 200 "OK", got 404 "Not Found"
× ticket-door-summary AC 3 … Error: expected 403 "Forbidden", got 404 "Not Found"
× ticket-door-summary AC 5 … AssertionError: expected null to deeply equal { eventTitle: 'Jazz Night', …(1) }
Tests  5 failed | 12 passed (17)
```
Every new case failed on the missing route or the missing error data, not on an import or the test itself. The 12 passing are the other, unchanged BRIEF-143 cases in `ticket-door.e2e-spec.ts`. Inside AC 2 the ended-event and unknown-event 404s would already be true today (a missing route also answers 404), but they sit after the 200 `{ 0, 0 }` call of the same case, which was red. They also assert the message `ไม่พบอีเวนต์`, which a missing route does not send. **Already true:** none as a whole case.

Names used (never guessed):
- `event` (`kind`, `title`, `starts_at`, `ends_at`, `status`, `ticket_price`, `capacity`) and the insert → `test/ticket-door.e2e-spec.ts:236-240` (BRIEF-143 fixture, copied as §6 says).
- `ticket_hold` columns and insert → `test/ticket-door.e2e-spec.ts:249-257`; `ticket` (`event_id`, `hold_id`, `code_hash`, `short_code`, `checked_in_at`) → `docs/schema.sql:988-996`, insert → `test/ticket-door.e2e-spec.ts:260-264`.
- `insertStaff` / `staffSession` / `clearStaffAndVenue` → `test/staff-session.ts:7,27,34`; groups `พนักงาน`, `null` → `test/ticket-door.e2e-spec.ts:54-56`.
- Routes `POST /api/tickets/check-in` → `ticket-door.controller.ts:52`; `GET /api/tickets/door-summary` → brief P-1. Response `{ sold, checkedIn }` → brief §4 `TicketDoorSummarySchema`; error `data { eventTitle, startsAt }` → brief §4 `TicketWrongEventDataSchema`, DR-068.
- Error codes `VALIDATION_ERROR`, `FORBIDDEN`, `NOT_FOUND`, `TICKET_WRONG_EVENT` → `app/packages/contracts/src/schemas/errors.ts`; messages `ไม่พบอีเวนต์` (P-1), `ตั๋วของงานอื่น` (P-2).
- Short codes: R1 symbols (`tickets.ts:8`, `TicketCodeSchema`) for the 80 generated codes; `Q6R7S8` from the BRIEF-143 fixture.

## Owner approvals
| Commit | Trailer | What | Source |
|---|---|---|---|
| `a8030bb` | `Approved-by: Field (decision)` | seed commit carries DR-068 (Approved A) | brief §9 *Seed commit*; DR-068 *Decision*, Field, in session, 2026-12-14 |
| `0d5b204` | `Approved-by: Field (e2e-change)` | P-4 edit of locked `ticket-door.e2e-spec.ts:120` (AC 4 now expects `data { eventTitle, startsAt }`) | brief §9 P-4, Field, in session, 2026-12-14 ("Approve, set Ready") |
| `7e72c9d` | `Approved-by: Field (e2e-change)` | locked `ticket-door-summary.e2e-spec.ts` AC 5 inserts G (older) before F, so insertion order cannot pass it (review #2) | Field (kj), in this session, 2026-12-14 ("Approve e2e change") |

## Pre-handoff review
subagent · Sonnet (standard tier; builder is Opus) · reviews.md §5 CODE-1…4 on `git diff origin/main...HEAD` · 1 Must · 2 Suggest: #1 (NEST-11, `summary()` built an inline object) fixed in `b47cdcd` — returns the counts as read; unit, brief e2e and full unit suite re-run green. #2 (AC 5 inserted F before G, so an `ORDER BY`-less query would likely still pass on heap order) fixed in `7e72c9d` with Field's `e2e-change` OK: G goes in first; a probe run with the `ORDER BY` removed (uncommitted, restored) failed AC 5 with `eventTitle 'Old Night'` (`.field-kit/logs/e2e-ac5-probe.log`), and the brief's 3 e2e files are green after. #3 (no test of the `e.id` tie-break) left open (see *Disclosures*). Confirmed: SQL matches P-1 / P-2, no earlier union member strips the wrong-event data, P-3 logging unchanged, no test file changed after the lock · 2026-12-14

## Brief check
pass · 2026-12-14 · gaps 0 (execute §1b): `check-brief.sh` passed; every AC has a §6 row; every build step names its files; every Read list section exists (`RES.wrong` / `DR.count` found in `CD-23/project/Screen.dc.html`). Walked against BR-1…BR-10: callers of `existsInOtherEvent` are exactly the 4 the Dry Run listed; `route-permissions.e2e-spec.ts` is generic (no route list to edit); `docs/api/openapi.json` is not protected; *Depends on* BRIEF-143 merged (`e33bcbc`).

Gate baseline on `main`: green, `ci-wait.sh origin/main --no-wait` → https://github.com/khaijeaw65/bar-management-system/actions/runs/49143754435 (`9917b26`).

## Builder's choices
| Item | Chosen | Why (inside the bound) |
|---|---|---|
| Port return types | `findOtherEvent` → new `IOtherEvent { title, startsAt: Date }`; `doorSummary` → the existing `ITicketCounts { sold, checkedIn }` (`tickets.types.ts`, BRIEF-143) | Reuse the counts type that already has these two fields; the ISO string is made in the service, as `refuseUsedTicket` does |
| SQL text | `OTHER_EVENT_OF_CODE` and `DOOR_SUMMARY` exactly as P-1 / P-2, in `ticket.sql.ts` next to the door SQL | Same file as the code it replaces |
| Step 2 / 3 split | step 2 swaps the service call to `findOtherEvent` with no data (so typecheck stays green); step 3 adds the data and `summary` | 1 step = 1 green commit |
| Controller handler | `doorSummary(@Query() query: unknown)` parsing `TicketDoorSummaryQuerySchema` | As `search` (P-1, AC 2 "`parse`, as `search`") |
| OpenAPI text | `DOOR_SUMMARY_RULES` description; the check-in description and 409 response name the new data | NEST-41 coverage; no 400 response block, as `search` has none |

## Questions the brief did not answer
none

## Read beyond the Read list
- `ticket.repository.port.ts`, `tickets.types.ts`, `ticket.sql.ts`, `ticket.typeorm-repository.ts`, `ticket-errors.ts`, `ticket-door.controller.ts`, `ticket-door.service.spec.ts`, `ticket-issuer.spec.ts`: the files §4 changes.
- `contracts/schemas/tickets.ts`, `tickets.test.ts`, `api-error.ts`, backend `http-exception.types.ts`: where the schemas and unions go.
- `test/ticket-door.e2e-spec.ts` (fixtures §6 copies), `test/route-permissions.e2e-spec.ts` (generic check), `test/test-database.ts` (`PGDATABASE_TEST`).
- `docs/schema.sql` `ticket` table; BRIEF-140 §7 (first half of the run proof); BRIEF-143 handoff (CI e2e note).
- `docs/features/ticketing/design.md` P2 / *Contract additions*, `ui.md` *Action table*: the DR-068 lock lines.

## Run proof
Dev stack `infra/docker-compose.yml` (`infra-postgres-1`, `infra-redis-1`), already running and shared with other checkouts: not started, restarted or taken down by this run. Run on `691db77`.
1. `migration:run` + `seed:venue`; `pnpm start:dev` on 3011 → health **200**. Stopped by pid at the end; nothing left listening on 3011.
2. BRIEF-140 §7 up to `EV` without `seed:staff` (owner demo login, ticketed event ฿300.00, capacity 80, starts in 10 days), then this brief's §7.

| Command | Expected | Got |
|---|---|---|
| `POST /events/$EV/publish` | 200 | **200**, event `55c84d99-…` published |
| SQL hold + 2 tickets (salted `code_hash`) | `INSERT 0 2` | **`INSERT 0 2`** |
| staff check-in `K7Q2MD` | 200 | **200** `{ shortCode "K7Q2MD", buyerName "คุณบี", position 2, holdQty 2, checkedInAt, otherUnused ["A2B3C4"] }` |
| staff `GET /tickets/door-summary?eventId=$EV` | `{ "sold": 2, "checkedIn": 1 }` | **200** `{ "sold": 2, "checkedIn": 1 }` |

The proof rows stay in the dev database (event `55c84d99-…`); §7's salted `code_hash` lets the next run insert again.

## AC check
| AC | Met? | Evidence (test / step) | Screenshot *(screen ACs — mandatory)* |
|---|---|---|---|
| 1 | ✅ | `ticket-door-summary.e2e-spec.ts` "AC 1" (80 tickets, 73 checked in → `{ 80, 73 }`); unit `summary` "answers the counts…"; run proof door-summary | n/a (UI none) |
| 2 | ✅ | "AC 2" (no tickets `{ 0, 0 }` · ended 13 h ago 404 `NOT_FOUND` `ไม่พบอีเวนต์` · unknown 404 · `abc` 400 `VALIDATION_ERROR`); unit "404 … without counting" | n/a |
| 3 | ✅ | "AC 3" (no-group staff → 403 `FORBIDDEN`, Owner exists); `route-permissions` green | n/a |
| 4 | ✅ | `ticket-door.e2e-spec.ts` "AC 4" (P-4 edit: `data { eventTitle 'Jazz Night', startsAt }` = F's `starts_at` read by SQL; row unchanged); unit wrong-event case asserts `errorData` | n/a |
| 5 | ✅ | `ticket-door-summary.e2e-spec.ts` "AC 5" (G 30 days ago inserted before F; `data` names F; no row checked in); fails without the `ORDER BY` (probe, *Pre-handoff review*) | n/a |

## Disclosures
- **Spec vs reality gaps:** none.
- **Compromises:** the CI e2e gap (*Gates*). Review Suggest #3 is open: no test has two other events with the same `starts_at`, so the `e.id DESC` tie-break of P-2 is in the SQL but not pinned by a test (P-2 does not ask for one).
- **Callers affected:** `ITicketRepository.existsInOtherEvent` is replaced by `findOtherEvent`; its callers were the door service and the two unit fakes (`ticket-door.service.spec.ts`, `ticket-issuer.spec.ts`), all updated and green. No transaction boundary changed. `TICKET_WRONG_EVENT` now has data: no screen reads it yet (T⑥ / T⑦ are not built), and `ApiErrorDataSchema` parses it unchanged (contracts test).
- **Files outside the code map** (brief §4 / §9): none. The `design.md` P2 *Staff* line gained the new route next to the *Contract additions* section; the brief's Dry Run row 4 names both places.
- **Worktree:** the app created this worktree at `.claude/worktrees/brief-151-7194a8` (not `.worktrees/BRIEF-151`); its branch was renamed to `feat/BRIEF-151-ticketing-door-summary` before the seed commit and tracks nothing on `main`.
