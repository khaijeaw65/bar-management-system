# BRIEF-143 — Door check-in once per ticket, name / phone search and the owner's ticket report (ticketing slice T④)

| | |
|---|---|
| **Owner** | Field · **Implementer** kj (Claude Code) · **Auditor** Cowork |
| **Type** | Feature |
| **Link** | `Feature: ticketing` → [requirements](../features/ticketing/requirements.md) R4 · I-1 · [design](../features/ticketing/design.md) *Slices* T④ |
| **Status** | Ready · **Revision** 1 |
| **Depends on** | T① BRIEF-140, T② BRIEF-141, T③ BRIEF-142 — all **merged** (`origin/main` @ `8db8192`, PR #224); this brief's tests still insert tickets by SQL · **Unblocks** T⑥ (BRIEF-147), T⑦ (BRIEF-148) |
| **Sections on** | `e2e` `runproof` |
| **UI** | none |
| **Run with** | build: standard / high · audit: strongest / high |
| **Flags** | concurrency/tx (I-1: two door devices scan the same ticket) · reads buyer data (phone last 4 only, PS7) |

## 1. Goal
Door staff (`ticket:check_in`) check a ticket in by its 6-character code — typed on the POS or read from the e-ticket QR by the staff app — and each ticket gets in exactly once, even when two devices scan it at the same moment (I-1). The answer says valid / already used (with time and staff) / wrong event / not found, and lists the buyer's other unused tickets ("ใบถัดไป"). Staff can search by name or phone when the code fails. The owner (`event:manage`) sees sold vs checked in, ticket income, buyers (phone last 4) and a hold / slip summary. Requirements: R4.

## 2. Scope
**In:**
- `POST /tickets/check-in`, `GET /tickets/search`, `GET /events/:id/tickets/report` in a new `TicketDoorController`; `TicketDoorService`, `TicketReportService`, the report contract (`TicketReportSchema`) appended to `tickets.ts`.
- Regenerated `docs/api/openapi.json`; `design.md` *Slices* T④ row; the I-1 index row in `INVARIANTS.md`.

**Out:**
- POS door + report screens — T⑥ (BRIEF-147). Staff app scan — T⑦ (BRIEF-148).
- Undo of a check-in, check-in time windows, event status checks at the door — not in the spec.
- Ticket income in P&L (R6) — expenses F③.

## 3. Acceptance Criteria
| AC | When | Then |
|---|---|---|
| 1 | Staff `POST /api/tickets/check-in` `{ eventId: E, code: 'k7q2md' }` for an unused ticket `K7Q2MD` of hold "คุณบี" (qty 2, codes `A2B3C4`, `K7Q2MD`) | 200 `{ shortCode: 'K7Q2MD', buyerName: 'คุณบี', position: 2, holdQty: 2, checkedInAt, otherUnused: ['A2B3C4'] }`; row has `checked_in_at`, `checked_in_by` = caller |
| 2 | The same code again | 409 `TICKET_USED` `ตั๋วนี้เข้างานไปแล้ว`, `data { checkedInAt, checkedInByName: 'แนน' }`; row unchanged |
| 3 | Two requests for the same unused ticket at the same moment | exactly one 200 and one 409 `TICKET_USED`; `checked_in_by` = the winner (I-1) |
| 4 | A code that exists only in another event | 409 `TICKET_WRONG_EVENT` `ตั๋วของงานอื่น` |
| 5 | A code that exists in no event · a malformed code (`'K7Q2M'`, `'K7Q2M0'`) | 404 `TICKET_NOT_FOUND` `ไม่พบรหัสนี้` · 400 `VALIDATION_ERROR` |
| 6 | `GET /api/tickets/search?eventId=E&q=บี` · `q=4421` (last phone digits) · `q=x` · `q=a%_\` · 51 matching tickets | 200 rows `{ shortCode, buyerName, phoneLast4, checkedInAt }` for every ticket whose buyer name contains `บี` (case-insensitive) · whose phone ends in `4421` · 400 (`q` under 2 characters) · 200 `[]` (wildcards and `\` taken literally) · 50 rows |
| 7 | Search hits a hold whose phone was purged · search on an event that ended 13 h ago | its rows have `phoneLast4: null` · 404 `NOT_FOUND` (Q9) |
| 8 | Owner `GET /api/events/E2/tickets/report` (the §6 AC 8 fixture) | 200 `TicketReportSchema`: `capacity 80`, `sold 80`, `checkedIn 73`, `notArrived 7`, `revenue '22500.00'`, `revenueByPrice [{ unitPrice: '250.00', qty: 30 }, { unitPrice: '300.00', qty: 50 }]`, `buyers` 32 rows (P-5; the purged buyer has `phoneLast4: null`; no field carries more than 4 phone digits), `holds { total: 43, paid: 32, paidSeats: 80, paidLate: 2, expiredUnpaid: 10, rejectedLate: 1 }` |
| 9 | Report of a ticketed event with no sales (capacity 50) · an `open` event · an unknown id · `'abc'` | 200 with `capacity 50` (the stored value), zeros, `revenue '0.00'`, `revenueByPrice []`, `buyers: []` · 404 · 404 · 404 |
| 10 | A Staff session calls the report · a session without `ticket:check_in` calls check-in or search (an Owner exists) | 403 `FORBIDDEN` · 403 `FORBIDDEN` |

## 4. Code map
| File | Owns |
|---|---|
| `app/backend/src/modules/events/application/ticket-door.service.ts` (+ spec) (new) | design *Code map* `ticket.service.ts` "check-in" part: P-2, P-3 |
| `app/backend/src/modules/events/application/ticket-report.service.ts` (+ spec) (new) | "report" part: P-5 |
| `app/backend/src/modules/events/application/ticket-errors.ts` (exists — BRIEF-141 / 142; append) | + `ticketUsed(data)`, `ticketWrongEvent()`, `ticketNotFound()` |
| `app/backend/src/modules/events/domain/ports/ticket.repository.port.ts` · `domain/tickets.types.ts` (exist — BRIEF-142; extend `ITicketRepository`, reuse `ticketsOfHold` for P-3) · `domain/ports/ticket-report.queries.port.ts` (new) | port methods for P-2 … P-5; wired as `IEventReportQueries` is (`events.module.ts`) |
| `app/backend/src/modules/events/infrastructure/persistence/ticket.typeorm-repository.ts` · `ticket.sql.ts` (exist — BRIEF-141 / 142; extend) · `ticket-report.typeorm-queries.ts` (new) | the conditional `UPDATE`, lookups, search, report SQL — raw SQL through `TransactionHost` (`txHost.tx.query`, as `event-report.typeorm-queries.ts`); **no `TicketEntity`** (`ticket` has no audit columns) |
| `app/backend/src/modules/events/infrastructure/http/ticket-door.controller.ts` (new) | `TicketDoorController`, the 3 routes (P-1) — not `TicketsController`: that name is the kitchen tickets controller (`modules/order/infrastructure/http/tickets.controller.ts:22`) |
| `app/backend/src/modules/events/events.module.ts` | wiring |
| `app/packages/contracts/src/schemas/tickets.ts` · `tickets.test.ts` | + `TicketReportSchema` (P-5) |
| `app/backend/scripts/create-openapi-document.ts` · `docs/api/openapi.json` | controller + stubs; regenerate |
| `app/backend/test/ticket-door.e2e-spec.ts` · `ticket-report.e2e-spec.ts` (new) | AC 1–7, 10 · AC 8–10 |
| `docs/features/ticketing/design.md` · `docs/features/INVARIANTS.md` | last step (§9) |

## Read list
| File | Section / rows | Why |
|---|---|---|
| `docs/features/ticketing/requirements.md` | Flow steps 3–4 · R4 · I-1 | behaviour |
| `docs/features/ticketing/design.md` | *Decisions* T4 · *Flow* step 10 · *Contracts* P2 Staff + Owner lines, Errors · *Contract additions* PS4 PS5 PS7, code alphabet · *Invariant enforcement* I-1 · *Observability* · *Slices* T④ | what to build against |
| `docs/features/ticketing/ui.md` | *Action table* rows "Check in by code …", "Search", "Report" · *Messages* door + report lines · *Behaviour decisions* bullet 4 | copy and report content |
| `docs/features/ticketing/design-source/CD-23/project/Screen.dc.html` | the `RP = {…}` block (tiles, rows, holds) | report fields |
| `app/packages/contracts/src/schemas/tickets.ts` (BRIEF-140) | check-in and search schemas, `TicketUsedDataSchema` | contract |
| `app/backend/src/modules/events/infrastructure/http/reservations.controller.ts` | `@CurrentUser()` use (`:188`) | caller id |
| `docs/rules/audit.md` | §3 TX-1, TX-2, TX-5 · SEC-1, SEC-2, SEC-5 | checklists the audit answers |

## 5. Gates
**Setup** (fresh worktree, zsh-safe):
```bash
pnpm install
pnpm --filter @bar/contracts build
```
**Local gates:**
```bash
pnpm --filter @bar/contracts lint && pnpm --filter @bar/contracts typecheck && pnpm --filter @bar/contracts test
pnpm --filter @bar/backend lint && pnpm --filter @bar/backend typecheck && pnpm --filter @bar/backend test --maxWorkers=50%
pnpm --filter @bar/backend test:e2e test/ticket-door.e2e-spec.ts test/ticket-report.e2e-spec.ts test/route-permissions.e2e-spec.ts
pnpm --filter @bar/backend openapi:check
```
**CI:** the full suite, read with `bash scripts/field-kit/ci-wait.sh` after S, each fix and H.

## 6. Acceptance test plan  *(e2e)*
Executor writes the 2 specs at Step 0, runs them red, commits them as `test(BRIEF-143): acceptance (red)` (no locked file changes). Setup mirrors `test/events-cms.e2e-spec.ts` (app, migrations, `insertStaff` / `staffSession`, Owner first). Staff: `insertStaff(ds, 'แนน', 'พนักงาน')` and `insertStaff(ds, 'ฝน', 'พนักงาน')`; a staff member without the permission: `insertStaff(ds, 'โอ๊ต', null)` (no group — `staff-session.ts:7-19`). Events by SQL (`title`, `kind 'ticketed'`, `status 'published'`, `starts_at` = now − 1 h, `ends_at` = now + 4 h, `capacity`). Holds and tickets by SQL with every NOT NULL column (as BRIEF-140 §6), **fixed** codes (`'A2B3C4'`, `'K7Q2MD'`, …) and phones; every hold in AC 1–7 has qty = its number of tickets (คุณบี 2, บีม 1, จอย 1, ต่อ 1). **AC 8 fixture** (event E2, capacity 80, `early_bird_until` = now − 3 days, no unexpired `held` hold): 15 `paid` holds qty 2, `unit_price 250.00`, `amount 500.00`, `consent_at` = now − 5 days · 17 `paid` holds `unit_price 300.00`, 16 × qty 3 (`amount 900.00`) + 1 × qty 2 (`600.00`), `consent_at` = now − 1 day · each paid hold `paid_at` = `consent_at` + its index in seconds (all distinct), `expires_at` = `paid_at` + 5 min, except 2 holds with `expires_at` = `paid_at` − 1 min (paid late) · one of the paid holds has `buyer_phone NULL` · 10 `held` holds qty 1, `expires_at` = now − 1 h · 1 `rejected` hold qty 2 · 80 tickets on the paid holds (`short_code` = `'T' || lpad(i::text, 5, '0')`), the first 73 by code with `checked_in_at` set and `checked_in_by` = แนน. Every hold `phone_purge_at` = now + 30 days. Search AC 6 last case: 51 tickets on one hold named `บีบี`.

| AC | Given | When | Then | File |
|---|---|---|---|---|
| 1 | E, hold "คุณบี" qty 2 with `A2B3C4`, `K7Q2MD` | Staff `POST /api/tickets/check-in` `{ eventId: E, code: 'k7q2md' }` | 200 body as AC 1 (code upper-cased) | `ticket-door.e2e-spec.ts` |
| 2 | after AC 1 | same call | 409 `TICKET_USED`, `data.checkedInByName 'แนน'`, `data.checkedInAt` = AC 1's | same |
| 3 | fresh ticket `M3N4P5` | `Promise.all` of 2 check-ins by two staff | statuses sorted `[200, 409]`; `checked_in_by` = the 200's caller | same |
| 4 | event F with ticket `Q6R7S8` | check-in `{ eventId: E, code: 'Q6R7S8' }` | 409 `TICKET_WRONG_EVENT` | same |
| 5 | — | `code 'Z9Z9Z9'` · `'K7Q2M'` · `'K7Q2M0'` | 404 `TICKET_NOT_FOUND` · 400 · 400 | same |
| 6 | holds "คุณบี" (`0810004421`, 2 tickets), "บีม" (`0810000917`, 1), "จอย" (`0810003380`, 1) in E · for the last case a second event E4 with 51 tickets of `บีบี` | search `q=บี` · `q=4421` · `q=x` · `q=a%_\` · on E4 `q=บีบี` | 3 rows (คุณบี ×2 then บีม — Postgres code-point order of the default collation), `phoneLast4` `'4421'` / `'0917'` · คุณบี rows only · 400 · `[]` · 50 rows | same |
| 7 | hold "ต่อ" with `buyer_phone NULL` · event E5 with `ends_at` = now − 13 h and one ticket | search `q=ต่อ` · search E5 `q=บี` | rows with `phoneLast4: null` · 404 | same |
| 10 | Owner exists · no-group staff | check-in · search | 403 ×2 | same |
| 8 | E2 fixture | Owner `GET /api/events/E2/tickets/report` | body as AC 8; `buyers` ordered by `paidAt` desc; one buyer row checked as P-5 | `ticket-report.e2e-spec.ts` |
| 9 | ticketed E3 no holds · open event · random uuid | report ×3 | 200 zeros, `revenue '0.00'`, `revenueByPrice []`, `buyers []` · 404 · 404 | same |
| 10 | Staff (`พนักงาน`) | report on E2 | 403 | same |

Cases already true before the build: none (routes absent).

## 7. Run proof  *(runproof)*
Run the BRIEF-140 §7 block up to and including the `EV=$(…)` line, without `pnpm seed:staff` (it needs arguments; demo login provisions its own users — BRIEF-140 handoff) **in the same shell** (it sets `$EV` and the owner cookie `/tmp/j`), then insert one paid hold with two tickets by SQL and check in as staff:
```bash
docker compose -f infra/docker-compose.yml exec -T postgres psql -U bar bar -c "WITH h AS (INSERT INTO ticket_hold (event_id, buyer_name, buyer_phone, consent_at, qty, unit_price, amount, qr_payload, expires_at, status, paid_at, phone_purge_at) VALUES ('$EV', 'คุณบี', '0810004421', now(), 2, 300.00, 600.00, 'x', now() + interval '15 minutes', 'paid', now(), now() + interval '30 days') RETURNING id) INSERT INTO ticket (event_id, hold_id, code_hash, short_code) SELECT '$EV', h.id, md5(c) || md5(c || 'x'), c FROM h, (VALUES ('A2B3C4'), ('K7Q2MD')) AS v(c)"
curl -s -c /tmp/s -H 'content-type: application/json' -d '{"role":"staff"}' localhost:3011/api/auth/demo-login
curl -s -b /tmp/s -H 'content-type: application/json' -d "{\"eventId\":\"$EV\",\"code\":\"K7Q2MD\"}" localhost:3011/api/tickets/check-in
curl -s -b /tmp/s -H 'content-type: application/json' -d "{\"eventId\":\"$EV\",\"code\":\"K7Q2MD\"}" localhost:3011/api/tickets/check-in
curl -s -b /tmp/s "localhost:3011/api/tickets/search?eventId=$EV&q=4421"
curl -s -b /tmp/j "localhost:3011/api/events/$EV/tickets/report"
```
| Command | Expected |
|---|---|
| first check-in | 200, `position 2`, `otherUnused ["A2B3C4"]` |
| second | 409 `TICKET_USED`, `checkedInByName "Demo พนักงาน"` (`demo-user.service.ts:25-38`) |
| search | 2 rows, `phoneLast4 "4421"` |
| report (owner cookie `/tmp/j`) | `sold 2`, `checkedIn 1`, `revenue "600.00"` |

## 9. Guard — unlocks and pre-decided items
- **Unlocked protected files:** `docs/features/ticketing/design.md` — *Slices* T④ row, *Code map* row names, *Contracts* report line gains the schema name · `docs/features/INVARIANTS.md` — one row numbered after the highest `INV-` in the file when the step runs: `| INV-<n> | A ticket is checked in once | [ticketing](ticketing/requirements.md) I-1 | `ticket.checked_in_at` · `POST /tickets/check-in` |`.
- **Pre-decided:**
  - **P-1 Routes** in `TicketDoorController` (`@Controller()`, tag `events`): `POST /tickets/check-in` `@RequirePermissions('ticket:check_in')` `@HttpCode(200)`, body `TicketCheckInSchema` · `GET /tickets/search` `@RequirePermissions('ticket:check_in')`, query `TicketSearchQuerySchema` · `GET /events/:id/tickets/report` `@RequirePermissions('event:manage')`, bad id → 404. Source: design P2 Staff / Owner lines, *Permission*, PS7, Field 2026-12-09 / 2026-12-10 · `eventId` in the body: BRIEF-140 Q4.
  - **P-2 Check-in** (one statement does the write — I-1): find the ticket by `(event_id, short_code)`. None → `SELECT EXISTS (… short_code = $code AND event_id <> $event)` → 409 `TICKET_WRONG_EVENT` `ตั๋วของงานอื่น` (no data), else 404 `TICKET_NOT_FOUND` `ไม่พบรหัสนี้`. Found → `UPDATE ticket SET checked_in_at = now(), checked_in_by = $caller WHERE id = $1 AND checked_in_at IS NULL RETURNING checked_in_at`; 0 rows → read `checked_in_at` + `staff_user.display_name` (LEFT JOIN) of `checked_in_by` → 409 `TICKET_USED` `ตั๋วนี้เข้างานไปแล้ว` `data { checkedInAt, checkedInByName }` — safe because nothing ever sets `checked_in_at` back to NULL (no undo). A unit spec asserts the service makes exactly one write call (the conditional update), so a read-then-write build fails even if the HTTP race in AC 3 does not overlap. A staff member who retries after a lost response gets 409 `TICKET_USED` with **their own** name (accepted: the door screens show the name and time — T⑥ / T⑦). No transaction is needed (single conditional statement); no `audit_log` row (`ticket` has no audit columns, schema §14). Event status and time are not checked. Source: design I-1 enforcement, PS4, PS5, `ui.md` *Messages*, Field 2026-12-09 / 2026-12-10 · wrong-event lookup, no audit row, retry answer: approved — Field, in session, 2026-12-13.
  - **P-3 Check-in result**: the hold's tickets ordered by `short_code`; `position` = 1-based index of this ticket; `holdQty` = hold `qty`; `otherUnused` = other codes of the hold with `checked_in_at IS NULL`, same order. Source: PS5, `ui.md` "ใช้ได้ · คุณบี · ใบที่ 1 / 2".
  - **P-4 Search**: tickets of `eventId` joined to their hold; `q` is a bound parameter; for the name match escape `\` first, then `%` and `_`, and use `buyer_name ILIKE '%' || $q || '%' ESCAPE '\'`; when `q` has ≥ 4 digits, also match `regexp_replace(buyer_phone, '\D', '', 'g') LIKE '%' || <digits of q>` (a suffix — the last digits). Order `buyer_name`, `short_code`; at most 50 rows. `phoneLast4` = last 4 digits of `buyer_phone`, or `null` when purged. The `400 VALIDATION_ERROR` for a bad `q` does not echo `q`. Source: R4 "name / phone search", PS7 "phone last 4", Field 2026-12-09 / 2026-12-10 · match rules, the 50-row cap: approved — Field, in session, 2026-12-13; Search only runs for an event whose `ends_at` is after now − 12 h; an older (or unknown) event → 404 `NOT_FOUND` (BRIEF-140 Q9, Field, in session, 2026-12-13).
  - **P-5 Report** (`TicketReportSchema`, appended to `tickets.ts`): `{ eventId, capacity: int | null, sold: int (count of tickets), checkedIn: int, notArrived: int (sold − checkedIn), revenue: MoneySchema (sum of `amount` of `paid` holds), revenueByPrice: [{ unitPrice: MoneySchema, qty: int }] (paid holds grouped by `unit_price`, ascending), buyers: [{ buyerName, phoneLast4: string | null, qty, paidAt: IsoDateTime, earlyBird: boolean, checkedIn: int }] (paid holds, `paidAt` desc; `earlyBird` = `consent_at < event.early_bird_until`), holds: { total, paid, paidSeats, paidLate (paid_at > expires_at), expiredUnpaid (status 'held' and expires_at ≤ now), rejectedLate (status 'rejected' — a hold is only rejected by a late slip on a full event, BRIEF-142 P-3.4) } }`. Unknown or non-ticketed event → 404. Source: `ui.md` *Action table* "Report" ("tiles + buyers (phone last 4) + hold + slip summary"), CD-23 `RP` block, PS7, `ui.md` *Messages* ("ขาย 80 · เข้างาน 73", "ค่าตั๋ว ฿22,500.00 (30 early bird × ฿250.00 + 50 × ฿300.00)"), Field 2026-12-10 / 2026-12-11 · field names, `earlyBird` rule, 404 for open events: approved — Field, in session, 2026-12-13.
  - **P-6 Logging** `ticket.check_in eventId=<id> result=<ok|used|wrong_event|not_found>` (design *Observability*); never name or phone.

## 10. Dry Run — walk the build steps (before Ready)
Walked by a fresh subagent with only this brief and the repo (`main` @ `66342e0`, BRIEF-140 read as built), 2026-12-13; BR-10 risk walk by a second subagent (strongest tier).
| Step | Touches (`path:line`, or `new`) | Needs → exists? (`path:line`) | Would block / have to guess → resolved by |
|---|---|---|---|
| 0 | 2 new specs | `insertStaff` / `staffSession` (`staff-session.ts:7,24`) · setup `events-cms.e2e-spec.ts:1-20` | event insert columns, AC 8 hold counts, search ticket counts → **§6 intro gives them** |
| 1 | `tickets.ts` + test | BRIEF-140 schemas ✅ | `capacity` for no sales → **AC 9 says stored value** |
| 2 | types, ports, errors, SQL | **none exist on `main`**; BRIEF-141 / 142 also create `ticket-errors.ts`, `tickets.types.ts`, `ticket.repository.port.ts`, `ticket.typeorm-repository.ts`, `ticket.sql.ts` | **BLOCKER closed:** §4 marks them new here unless 141 / 142 merged first (whichever lands second merges the other's additions) · no entity → **raw SQL (§4)** · report port wired like `IEventReportQueries` |
| 3 | door + report services | `DomainException` · caller id `user.sub` (`reservations.controller.ts:188-190`) | null `checked_in_by` → `checkedInByName: null` (BRIEF-140 type) ✅ |
| 4 | controller, module, openapi | guards satisfied by `@RequirePermissions` (`route-coverage.ts`) | **`TicketsController` already exists** (`order/…/tickets.controller.ts:22`, openapi script `:103,:171`) → **renamed `TicketDoorController`** |
| 5 | design.md, INVARIANTS.md, proof | highest INV-16 · demo staff name `Demo พนักงาน` | proof depends on the BRIEF-140 block in the same shell → **§7 says so** |

BR-10 risk walk (audit.md §3): TX-1 / TX-2 → P-2 single conditional `UPDATE` + AC 3 + unit spec on one write call · TICKET_USED follow-up read → safe while no undo exists (P-2) · TX-5 retry → 409 with the caller's own name, accepted (P-2) · SEC-1 → P-1 + AC 10 · SEC-2 → there is one venue, every event is in `ticket:check_in` scope; search across past events could rebuild a buyer list → **Q9 answered: P-4 limits search to events ended < 12 h ago, AC 7** · search escaping incl. `\`, ≥ 4-digit phone suffix, 50-row cap → P-4 + AC 6 · purged phone in the report → AC 8 · SEC-5 → P-6 logs, `q` never echoed.

Whole-brief checks:
| # | Check | `path:line` evidence | Result |
|---|---|---|---|
| A | Gate scripts in §5 exist | contracts + backend `package.json` | ✅ |
| B | Depends-on · overlap | BRIEF-140 / 141 / 142 merged (`8db8192`); no open branch touches §4 | ✅ |
| D | Run proof feasible | SQL fixture, demo roles (`auth.ts:42`) | ✅ |
| E | Read list sections exist | all present | ✅ |

**Delta check against the built T② / T③ (`3739d0f`, merged in `8db8192`), 2026-12-13:** the five shared files now exist — `ITicketRepository` (`existingCodes`, `insertTickets`, `ticketsOfHold`, `rotateTokens`, `findPurchaseByTokenHash`), `TicketTypeormRepository` (raw SQL, no entity — as §4 says), `ticket.sql.ts` (`TICKETS_OF_HOLD` already orders by `short_code COLLATE "C"` → P-3's order), `ticket-errors.ts` (functions only; `HoldLimitException` in its own file — NEST-18), `IEventReportQueries` wiring pattern at `events.module.ts:106`. The 2-step BLOCKER above is moot: this brief extends them. No other gap.

`Reviewed: subagent · standard · BR gaps 10 closed · 2026-12-13` · `BR-10 risk: subagent · 8 closed (Q9 answered by Field 2026-12-13)`.

**Builder's choice**
| Item | Bound |
|---|---|
| File split inside `app/backend/src/modules/events/**`, helper names, SQL text | each file ≤ 300 lines, each class ≤ 5 injections; no new exports |
| Unit-test structure | `*.spec.ts` beside the file |

## 11. Build steps (ordered steps, never "phases" · inside → out · 1 step = 1 commit · stop after 2 failed fixes)
| # | Step | Done when |
|---|---|---|
| 0 | Write the 2 specs from §6 → run → red → lock commit `test(BRIEF-143): acceptance (red)`, push | red assertion output in handoff |
| 1 | Contracts: `TicketReportSchema` + test | contracts gates green |
| 2 | Types, ports, error helpers; persistence SQL (conditional update, lookups, search, report) | typecheck green |
| 3 | `TicketDoorService` + spec · `TicketReportService` + spec | unit green |
| 4 | `TicketDoorController`, module, openapi script + `openapi:export` | the 2 e2e files + `route-permissions` green, `openapi:check` green |
| 5 | Gates + run proof (§7) + `design.md` / `INVARIANTS.md` (§9) | all green, proof recorded |

## Changelog
| Rev | Date | Change |
|---|---|---|
| 1 | 2026-12-13 | Initial draft (Cowork, from design.md *Slices* T④) |
| 1 | 2026-12-13 | BRIEF-140 Q1–Q9 answered (Field, in session, 2026-12-13, "OK on all recommendations") and applied here; this brief's own *proposed* items are confirmed at its Ready, after its *Depends on* merges |
| 1 | 2026-12-13 | From the BRIEF-140 audit: no `--` before e2e file lists or `--maxWorkers` (with this pnpm it makes vitest run the whole suite); run proof skips `pnpm seed:staff` |
| 1 | 2026-12-13 | **Ready** — Field, in session, 2026-12-13 23:1x ("Approve all"): wrong-event lookup, no audit row on check-in, retry answered `TICKET_USED` with the caller's own name · search rules (name anywhere, wildcards literal, phone ≥ 4 last digits, 50 rows) · report fields, `earlyBird` rule, 404 for open events · delta check against the built T② / T③ — no gap · BRIEF-142 merged (`8db8192`) |
