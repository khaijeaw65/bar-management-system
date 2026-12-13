# Handoff — BRIEF-143 Door check-in once per ticket, name / phone search and the owner's ticket report (ticketing T④)

| | |
|---|---|
| **Implementer** | kj (Claude Code, Opus 5.5) · **Brief revision** 1 · **Date** 2026-12-13 |
| **Branch** | `feat/BRIEF-143-ticketing-door-report` (worktree `.claude/worktrees/brief-143-2cbb55`, see *Disclosures*) |
| **Status** | Audit PASS |

> Committed as S. After the push, append **Work commit** and **CI run** below (uncommitted — they land in the ship commit H).

**Work commit:** `8e826c8` · **CI run:** https://github.com/khaijeaw65/bar-management-system/actions/runs/49135830163 (green; e2e skipped by `SKIP_E2E`, see *Gates*)

## Gates
| Gate | Command | Exit | Result |
|---|---|---|---|
| Contracts | `pnpm --filter @bar/contracts lint && pnpm --filter @bar/contracts typecheck && pnpm --filter @bar/contracts test` | 0 | 25 files, 363 passed |
| Backend lint + typecheck + unit | `pnpm --filter @bar/backend lint && pnpm --filter @bar/backend typecheck && pnpm --filter @bar/backend test --maxWorkers=50%` | 0 | lint clean (class-file check passes), typecheck clean, 163 files, 924 passed |
| e2e (brief §5) | `pnpm --filter @bar/backend test:e2e test/ticket-door.e2e-spec.ts test/ticket-report.e2e-spec.ts test/route-permissions.e2e-spec.ts` | 0 | 3 files, 18 passed |
| OpenAPI | `pnpm --filter @bar/backend openapi:check` | 0 | `docs/api/openapi.json` regenerated in `56fb907`; no diff after |
| e2e, widened (CI skips e2e) | `pnpm --filter @bar/backend test:e2e` + 29 specs: every `events-*`, `event-report`, `reservation*`, `ticket*`, `e-ticket`, `slip-ledger`, `payment-slip`, `checkout-deposit`, `phone-purge`, `route-permissions`, `openapi`, `iam-guard`, `demo-login` | 0 | 29 files, 203 passed (`.field-kit/logs/gate-e2e-wide.log`, on `a017c06`; the later commit `bff0308` changed only a report limit value and two private method names, and the brief's 3 e2e files were re-run green on it) |

All through `scripts/field-kit/run.sh` (logs `.field-kit/logs/gate-*.log`). e2e ran on an own database, `PGDATABASE_TEST=bar_test_brief143`, so other worktrees' runs on `bar_test` could not interfere. No `--no-verify`.

**CI does not run e2e right now.** The repo variable `SKIP_E2E=TRUE` (set 2026-12-12; `ci.yml:80-89` says "TEMP until 2026-12-14") makes CI skip backend e2e. The full backend e2e suite has **not** run on this branch anywhere, so brief §5's "CI: the full suite" is not met. To narrow the gap, as BRIEF-141 and BRIEF-142 did, the widened row above ran every spec that touches events, tickets, holds, slips and the payment slip path, plus `route-permissions` (every route's guard), `iam-guard` and `openapi`. Every spec boots `AppModule`, so a wiring break would fail them all. The full suite should run in CI once `SKIP_E2E` is lifted, before merge.

## Acceptance lock
Lock commit `7b89b82` (pushed right after Step 0) · CI run on it: https://github.com/khaijeaw65/bar-management-system/actions/runs/49134103947 (green, but e2e skipped by `SKIP_E2E`, so CI did not run the red specs). The red evidence is the local run before the lock (`.field-kit/state/BRIEF-143-step0-red.log` in the main checkout, untracked):
```text
× AC 1 … Error: expected 200 "OK", got 404 "Not Found"
× AC 3 … AssertionError: expected [ 404, 404 ] to deeply equal [ 200, 409 ]
× AC 5 … AssertionError: expected 'NOT_FOUND' to be 'TICKET_NOT_FOUND'
× AC 6 … Error: expected 400 "Bad Request", got 404 "Not Found"
× AC 10 … Error: expected 403 "Forbidden", got 404 "Not Found"
× AC 8, AC 9 … Error: expected 200 "OK", got 404 "Not Found"
Tests  16 failed (16)
```
Every case failed on the missing routes, not on an import or the test itself. Three fixture bugs were fixed before the lock: Postgres could not type `$4` (qty), `$5` (qty) and `$1` (event id) when the same parameter was used both as a column value and in an expression, so they now carry `::int` / `::uuid` casts. One case passed before the build only because a missing route also answers 404 `NOT_FOUND` (AC 7, ended event). It got a control call before the lock: the same search on a live event must answer 200, so the 404 can only come from the event's age. **Already true:** none.

Names used (never guessed):
- `ticket_hold` columns (`event_id`, `buyer_name`, `buyer_phone`, `consent_at`, `qty`, `unit_price`, `amount`, `qr_payload`, `expires_at`, `status`, `paid_at`, `phone_purge_at`) → `docs/schema.sql:966-986`; insert shape → `test/e-ticket.e2e-spec.ts:134-140`.
- `ticket` (`event_id`, `hold_id`, `code_hash`, `short_code`, `checked_in_at`, `checked_in_by`, `UNIQUE (event_id, short_code)`, `code_hash` UNIQUE) → `docs/schema.sql:988-996`; ticket insert → `test/events-sale-settings.e2e-spec.ts:232-237`.
- `event` (`kind`, `title`, `starts_at`, `ends_at`, `status`, `ticket_price`, `early_bird_price`, `early_bird_until`, `capacity`) → `docs/schema.sql:909-932`; insert → `test/e-ticket.e2e-spec.ts:122-129`.
- `staff_user.display_name` → `docs/schema.sql:152`.
- `insertStaff` / `staffSession` / `clearStaffAndVenue` → `test/staff-session.ts:7,27,34`; groups `พนักงาน`, `เจ้าของ`, `null` (no group) → `test/staff-session.ts:7-19`. App bootstrap → `test/events-cms.e2e-spec.ts:40-56`.
- Request / response shapes `TicketCheckInSchema`, `TicketCheckInResultSchema`, `TicketUsedDataSchema`, `TicketSearchQuerySchema`, `TicketSearchRowSchema` → `app/packages/contracts/src/schemas/tickets.ts:86,93,104,110,116`; `TicketReportSchema` → `tickets.ts:135` (new, brief P-5).
- Error codes `VALIDATION_ERROR`, `FORBIDDEN`, `NOT_FOUND`, `TICKET_USED`, `TICKET_WRONG_EVENT`, `TICKET_NOT_FOUND` → `app/packages/contracts/src/schemas/errors.ts:5,7,8,70-72`; messages → brief §3 / P-2.
- Envelope `body.code` / `body.data` / `body.message` → `docs/rules/backend.md` *API Response*.

## Owner approvals
none (no `Approved-by:` commit)

## Pre-handoff review
subagent · Sonnet (standard tier; builder is Opus) · reviews.md §5 CODE-1…4 on BRIEF-143's own commits (`d108a37..HEAD`; local `main` is behind `origin/main`) · 0 Must · 9 Suggest: #4 fixed (buyer rows bounded by `holds.paid`, the exact count, not `sold`) and #6 fixed (the two helpers that log are renamed `refuse*`) in `bff0308`; #8 recorded under *Disclosures*; #1 and #9 confirm the I-1 single write, the escaping and the phone masking (no action); #2 (assert the 400 does not echo `q`) and #3 (exercise `ILIKE` with a Latin name) would change the locked e2e, so they are left open (see *Disclosures*); #5 (the report's four reads have no shared snapshot) accepted for a read-only report; #7 (`readInt` duplicated in two adapters) left: a shared helper belongs in `common/`, outside the code map · 2026-12-13

## Brief check
pass · 2026-12-13 (execute §1b): `check-brief.sh` passed; every AC has a §6 row; every build step names its files; every Read list section exists. Gaps 0. The brief's delta check against the built T② / T③ matched the code (`ticket.sql.ts` `TICKETS_OF_HOLD` orders `COLLATE "C"`; `IEventReportQueries` wiring at `events.module.ts:106`; no route collision with the kitchen `TicketsController`, whose routes are `GET /tickets` and `POST /tickets/:id/<action>`).

Gate baseline on `main`: green, `ci-wait.sh origin/main --no-wait` → https://github.com/khaijeaw65/bar-management-system/actions/runs/49132892105 (`8db8192`).

## Builder's choices
| Item | Chosen | Why (inside the bound) |
|---|---|---|
| Port split | door methods on `ITicketRepository` (`findDoorTicket`, `existsInOtherEvent`, `markCheckedIn`, `findCheckIn`, `isWithinDoorWindow`, `search`); report reads on the new `ITicketReportQueries` (`findTicketedEvent`, `ticketCounts`, `holdSummary`, `revenueByPrice`, `buyers`) | §4: extend `ITicketRepository` for P-2 … P-4, a new report port wired as `IEventReportQueries` is |
| SQL placement | door SQL appended to `ticket.sql.ts`; report SQL inline in `ticket-report.typeorm-queries.ts` | Same placement as the files they extend (`event-report.typeorm-queries.ts` keeps its SQL inline) |
| Search order | `ORDER BY buyer_name COLLATE "C", short_code COLLATE "C"` | §6 AC 6 expects code-point order; `"C"` gives it whatever the database collation, as `TICKETS_OF_HOLD` already does |
| Phone last 4 | `right(regexp_replace(buyer_phone, '\D', '', 'g'), 4)` in SQL | Only 4 digits ever leave the database (PS7); NULL stays NULL for a purged phone |
| Buyer-row bound | `LIMIT` = the paid-hold count (`holds.paid`) | NEST-44 asks every list query for a limit; P-5 lists every paid hold, and the paid-hold count is exactly that many rows, so the bound never cuts one |
| `earlyBird` with no early-bird date | `COALESCE(consent_at < early_bird_until, false)` | P-5's rule; an event with no early bird has no early-bird buyers |
| 404 copy for search and report | `ไม่พบอีเวนต์` | The existing copy for an unknown event (`event-report.service.ts:39`, `event.service.ts:112`); no new wording invented |
| Contract shape | only `TicketReportSchema` + `TicketReport` exported; nested row shapes inline | §4 names only `TicketReportSchema`; the screens can take `TicketReport['buyers'][number]` |
| File split | `ticket-door.service.ts` (111 lines, 1 injection) · `ticket-report.service.ts` (66 lines, 1 injection) · `ticket.typeorm-repository.ts` 153 lines · `ticket-report.typeorm-queries.ts` 105 lines · `ticket-door.controller.ts` (2 injections) | each file ≤ 300 lines, each class ≤ 5 injections |

## Questions the brief did not answer
- The 404 wording for search on an old or unknown event and for the report. Reused `ไม่พบอีเวนต์` (above).
- The report's buyer list needs a `LIMIT` under NEST-44, but P-5 lists every paid hold. Solved with the exact paid-hold count (above), which keeps both.

## Read beyond the Read list
- `docs/schema.sql` §14 (`ticket_hold`, `ticket`), `event`, `staff_user`: column names for the SQL and the fixtures.
- BRIEF-142 code the brief extends: `ticket.repository.port.ts`, `tickets.types.ts`, `ticket.typeorm-repository.ts`, `ticket.sql.ts`, `ticket-errors.ts`, `e-ticket.service.ts` (contract-shaped return pattern), `ticket-issuer.spec.ts` (its fake implements the whole port), `events.module.ts`, `event-report.typeorm-queries.ts`, `event-report.service.ts`.
- `common/`: `domain-exception.ts`, `http-input.ts` (`requireUuid`, `staffAccess`), `money.ts`, `persistence/row-values.ts`, `openapi/api-enveloped.ts`, `filters/http-exception/http-exception.filter.ts` (a Zod 400 carries the issue messages, never the input), `staff-admin.typeorm-repository.ts:69` (TypeORM answers `UPDATE … RETURNING` as `[rows, count]`).
- `order/infrastructure/http/tickets.controller.ts` routes (collision check), `public-tickets.controller.ts` and `reservations.controller.ts` (decorator pattern), `scripts/create-openapi-document.ts`.
- Test patterns: `events-cms.e2e-spec.ts`, `e-ticket.e2e-spec.ts`, `events-sale-settings.e2e-spec.ts`, `event-report.e2e-spec.ts`, `staff-session.ts`, `route-permissions.e2e-spec.ts`.
- BRIEF-140 §7 (the run proof's first half) and the BRIEF-142 handoff (run proof and CI e2e notes).

## Run proof
Dev stack `infra/docker-compose.yml` (`infra-postgres-1`, `infra-redis-1`), already running and shared with other checkouts: not started, restarted or taken down by this run. Script: `/private/tmp/claude-501/s/717332378755/scratchpad/runproof.sh`. Output: `.field-kit/proof/runproof.txt` (untracked), run on `bff0308`.
1. `migration:run` + `seed:venue`, then `pnpm build`; API `node dist/main.js` on 3011 → health **200**. Stopped by pid at the end; nothing left listening on 3011.
2. BRIEF-140 §7 up to `EV` (owner demo login, ticketed event ฿300.00 / early bird ฿250.00, capacity 80), without `seed:staff`. Then this brief's SQL: one paid hold "คุณบี" qty 2 with `A2B3C4`, `K7Q2MD` (`INSERT 0 2`).

| Command | Expected | Got |
|---|---|---|
| first check-in (staff) | 200, `position 2`, `otherUnused ["A2B3C4"]` | **200** `{ shortCode "K7Q2MD", buyerName "คุณบี", position 2, holdQty 2, checkedInAt, otherUnused ["A2B3C4"] }` |
| second check-in | 409 `TICKET_USED`, `checkedInByName "Demo พนักงาน"` | **409** `TICKET_USED` `ตั๋วนี้เข้างานไปแล้ว`, `data { checkedInAt (same as the first), checkedInByName "Demo พนักงาน" }` |
| search `q=4421` | 2 rows, `phoneLast4 "4421"` | **200**, 2 rows `A2B3C4` / `K7Q2MD`, `phoneLast4 "4421"`, the second with its `checkedInAt` |
| report (owner cookie) | `sold 2`, `checkedIn 1`, `revenue "600.00"` | **200** `capacity 80, sold 2, checkedIn 1, notArrived 1, revenue "600.00", revenueByPrice [{ "300.00", 2 }]`, one buyer `phoneLast4 "4421"`, `earlyBird true` (consent before the early-bird date), `holds { total 1, paid 1, paidSeats 2, … 0 }` |
| report (staff cookie), extra | 403 | **403** `FORBIDDEN`, `data.missing ["event:manage"]` |

API log lines: `ticket.check_in eventId=3e85aa1b-… result=ok` and `… result=used`, with no name, phone or code (P-6).

Repeat note: §7's SQL builds `code_hash` from the code alone (`md5(c) || md5(c || 'x')`), and `code_hash` is UNIQUE across events. A second run on the same database fails with `ticket_code_hash_key`, the hold insert rolls back, and the check-ins answer `TICKET_WRONG_EVENT`. That happened on the second run here. The run's own two proof tickets and their hold from the first run (event `9dee04b7-…`) were deleted, and the third run above passed. The proof rows of that third run stay in the dev database (event `3e85aa1b-…`), as do two proof events created through the API, so the next §7 run on this database needs the same cleanup.

## AC check
| AC | Met? | Evidence (test / step) | Screenshot *(screen ACs — mandatory)* |
|---|---|---|---|
| 1 | ✅ | `ticket-door.e2e-spec.ts` "AC 1"; run proof first check-in | n/a (no screen) |
| 2 | ✅ | "AC 2" (409, data, row unchanged); run proof second check-in | n/a |
| 3 | ✅ | "AC 3" (`Promise.all`, statuses `[200, 409]`, winner in `checked_in_by`); `ticket-door.service.spec.ts` asserts one write on both the 200 and the 409 path | n/a |
| 4 | ✅ | "AC 4"; unit "TICKET_WRONG_EVENT … without writing" | n/a |
| 5 | ✅ | "AC 5" (404 `TICKET_NOT_FOUND` · 400 · 400) | n/a |
| 6 | ✅ | "AC 6" ×5 (name, phone suffix, checked-in time, 400 / literal wildcards, 50 rows); unit escape test; run proof search | n/a |
| 7 | ✅ | "AC 7" ×2 (purged phone → `null`; ended 13 h ago and unknown → 404 after a live-event control 200) | n/a |
| 8 | ✅ | `ticket-report.e2e-spec.ts` "AC 8" (every total, 32 buyers by `paidAt` desc, latest and purged rows checked whole, no 5-digit phone slice); run proof report | n/a |
| 9 | ✅ | "AC 9" (zeros with capacity 50 · open · unknown · `abc` → 404) | n/a |
| 10 | ✅ | `ticket-door` "AC 10" (no-group staff 403 ×2, row unchanged) · `ticket-report` "AC 10" (staff 403); `route-permissions` green | n/a |

## Disclosures
- **Spec vs reality gaps:** none.
- **Compromises:** the CI e2e gap (*Gates*). Review Suggests #2 and #3 are open: the AC 6 test does not assert that the 400 leaves `q` out of the body (the filter sends only Zod issue messages, `http-exception.filter.ts:44-50`, and the schema has no custom message), and no fixture name has letter case, so `ILIKE` vs `LIKE` is not pinned. Both would change the locked e2e and need the owner's `e2e-change` OK.
- **Callers affected:** none. No transaction boundary or shared repository method changed; `ITicketRepository` only gained methods. `ticket-issuer.spec.ts` and `e-ticket.e2e-spec.ts` (BRIEF-142 callers of the port) are green in the widened run.
- **Files outside the code map** (brief §4 / §9) — each with why: `app/backend/src/modules/events/application/ticket-issuer.spec.ts`: its fake implements the whole `ITicketRepository`, so extending the port (§4) broke typecheck. It gained the 6 new methods as inert stubs plus a comment, with no other change.
- **Worktree path:** `.claude/worktrees/brief-143-2cbb55` (the Claude Code session's worktree), not `.worktrees/BRIEF-143` (hard rule 7). The branch was renamed to `feat/BRIEF-143-ticketing-door-report`, does not track `main`, and the main checkout stayed on `main`. This is the same setup as BRIEF-142, BRIEF-139 and BRIEF-149.
- **Out-of-scope defects found:** none. One §7 repeat issue is noted under *Run proof* (a fixture-text matter for future briefs, not a code defect).
- **Living docs updated / env keys / migrations to run:** `docs/features/ticketing/design.md` (*Slices* T④ ✅ built, *Code map* row names, *Contracts* report line names `TicketReportSchema`) · `docs/features/INVARIANTS.md` row **INV-18** (the highest was INV-17 when the step ran) · `docs/api/openapi.json` regenerated. No env keys, no migrations.
