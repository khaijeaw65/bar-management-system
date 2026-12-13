# BRIEF-151 — Door staff get the check-in counter and the other event's name on a wrong-event ticket (ticketing T④b, DR-068)

| | |
|---|---|
| **Owner** | Field · **Implementer** kj (Claude Code) · **Auditor** Cowork |
| **Type** | Feature |
| **Link** | `Feature: ticketing` → [requirements](../features/ticketing/requirements.md) R4 · [design](../features/ticketing/design.md) *Contracts* P2 Staff line · [DR-068](../decisions/DR-068-door-summary-wrong-event-data.md) |
| **Status** | Ready · **Revision** 1 |
| **Depends on** | T④ BRIEF-143 (merged — `TicketDoorController`, `TicketDoorService`, `ITicketRepository` door methods) · DR-068 (Approved A, Field, in session, 2026-12-14) · **Unblocks** T⑥ (BRIEF-147), T⑦ (BRIEF-148) |
| **Sections on** | `e2e` `runproof` `guard` |
| **UI** | none |
| **Run with** | build: standard / medium · audit: standard / medium |
| **Flags** | shared contract change (`TICKET_WRONG_EVENT` gains data; new schema) — no hard flag (two reads, no write) |

## 1. Goal
The door screens (POS fallback T⑥, staff app T⑦) show the approved boards' counter "เข้างาน / ขาย 72 / 80" and name the other event on a wrong-event ticket ("Vinyl Night vol.2 · ส. 14 พ.ย. 2569 — ใช้คืนนี้ไม่ได้"). This brief adds the read they call and the data on the error, nothing else. Requirement: R4.

## 2. Scope
**In:** `GET /tickets/door-summary?eventId` on `TicketDoorController`; `TicketDoorSummarySchema`, `TicketWrongEventDataSchema` in `tickets.ts`; `TICKET_WRONG_EVENT` carries `data { eventTitle, startsAt }`; regenerated `docs/api/openapi.json`; `ticketing/design.md` + `ui.md` lines (DR-068 *Locks*).
**Out:** screens (T⑥, T⑦) · any change to the check-in write, search or report.

## 3. Acceptance Criteria
| AC | When | Then |
|---|---|---|
| 1 | Staff `GET /api/tickets/door-summary?eventId=E` (event live now; 80 tickets, 73 checked in) | 200 `{ sold: 80, checkedIn: 73 }` |
| 2 | Same for a ticketed event with no tickets · an event that ended 13 h ago · an unknown event · `eventId=abc` | 200 `{ sold: 0, checkedIn: 0 }` · 404 `NOT_FOUND` · 404 · 400 `VALIDATION_ERROR` |
| 3 | A session without `ticket:check_in` (an Owner exists) | 403 `FORBIDDEN` |
| 4 | Check-in `{ eventId: E, code: 'Q6R7S8' }` where the code lives in event F "Jazz Night" (the existing fixture: started 1 h ago, ends in 4 h) | 409 `TICKET_WRONG_EVENT` `ตั๋วของงานอื่น`, `data { eventTitle: 'Jazz Night', startsAt: <F.starts_at ISO> }`; no row changed |
| 5 | The same code lives in two other events (G started 30 days ago, F started 1 h ago) | `data` names the one with the later `starts_at` (F) |

## 4. Code map
| File | Owns |
|---|---|
| `app/packages/contracts/src/schemas/tickets.ts` · `tickets.test.ts` | `TicketDoorSummaryQuerySchema { eventId: UuidSchema }`, `TicketDoorSummarySchema { sold: int ≥ 0, checkedIn: int ≥ 0 }`, `TicketWrongEventDataSchema { eventTitle: string, startsAt: IsoDateTimeSchema }` |
| `app/packages/contracts/src/schemas/api-error.ts` | `ApiErrorDataSchema` union + `TicketWrongEventDataSchema` |
| `app/backend/src/common/filters/http-exception/http-exception.types.ts` | `ErrorData` union + `TicketWrongEventData` |
| `app/backend/src/modules/events/domain/ports/ticket.repository.port.ts` · `domain/tickets.types.ts` | `existsInOtherEvent` → `findOtherEvent(eventId, code): Promise<{ title, startsAt } \| null>` (replaces it); new `doorSummary(eventId)` |
| `app/backend/src/modules/events/infrastructure/persistence/ticket.sql.ts` · `ticket.typeorm-repository.ts` | `CODE_IN_OTHER_EVENT` → `OTHER_EVENT_OF_CODE` (the latest `starts_at`); `DOOR_SUMMARY` |
| `app/backend/src/modules/events/application/ticket-door.service.ts` (+ spec) · `ticket-errors.ts` | `summary(eventId)` (door window check first, as `search`); `ticketWrongEvent(data)` |
| `app/backend/src/modules/events/application/ticket-issuer.spec.ts` (`:35`) · `ticket-door.service.spec.ts` (`:42` fake, `:125-131` wrong-event case) | port fakes follow `findOtherEvent`; the wrong-event unit case asserts the new `errorData`; new `summary` cases (window closed → 404, open → counts) |
| `app/backend/src/modules/events/infrastructure/http/ticket-door.controller.ts` | `GET /tickets/door-summary` |
| `docs/api/openapi.json` | regenerated |
| `app/backend/test/ticket-door-summary.e2e-spec.ts` (new) · `ticket-door.e2e-spec.ts` | AC 1–3, 5 · the P-4 locked edit for AC 4 |
| `docs/features/ticketing/design.md` · `ui.md` | DR-068 *Locks* lines (§9) |

## Read list
| File | Section / rows | Why |
|---|---|---|
| `docs/decisions/DR-068-door-summary-wrong-event-data.md` | Option A, *Locks*, *Decision* | what to build |
| `docs/briefs/BRIEF-143-ticketing-door-report.md` | §9 P-1, P-2, P-4 (door window) | the code this extends |
| `app/backend/src/modules/events/application/ticket-door.service.ts` | `refuseMissingTicket`, `search`, `verifyDoorWindow` | where the changes go |
| `docs/features/ticketing/design-source/CD-23/project/Screen.dc.html` | the `RES.wrong` and `DR.count` blocks (`grep -o`) | the copy the screens build from this data |

## 5. Gates
**Setup:** `pnpm install` · `pnpm --filter @bar/contracts build`
**Local gates:**
```bash
pnpm --filter @bar/contracts lint && pnpm --filter @bar/contracts typecheck && pnpm --filter @bar/contracts test
pnpm --filter @bar/backend lint && pnpm --filter @bar/backend typecheck && pnpm --filter @bar/backend test --maxWorkers=50%
pnpm --filter @bar/backend test:e2e test/ticket-door-summary.e2e-spec.ts test/ticket-door.e2e-spec.ts test/route-permissions.e2e-spec.ts
pnpm --filter @bar/backend openapi:check
```
**CI:** the full suite, read with `bash scripts/field-kit/ci-wait.sh` after S, each fix and H.

## 6. Acceptance test plan  *(e2e)*
Executor writes `ticket-door-summary.e2e-spec.ts` and the P-4 edit at Step 0, runs them red, commits them as `test(BRIEF-151): acceptance (red)` with trailer `Approved-by: Field (e2e-change)`. Setup, staff and fixtures mirror `ticket-door.e2e-spec.ts` (BRIEF-143 §6): the new spec copies its file-local `insertEvent(title, endsInHours)` (`:233-244` — starts at `min(now − 1 h, ends − 5 h)`) and `insertHoldWithTickets` (`:247`), `insertStaff(ds, 'แนน', 'พนักงาน')`, `insertStaff(ds, 'โอ๊ต', null)`.
| AC | Given | When | Then | File |
|---|---|---|---|---|
| 1 | E live (`starts_at` now − 1 h, `ends_at` now + 4 h), one paid hold with 80 tickets, 73 `checked_in_at` set | `GET /api/tickets/door-summary?eventId=E` as แนน | 200 `{ sold: 80, checkedIn: 73 }` | `ticket-door-summary.e2e-spec.ts` |
| 2 | E2 ticketed, no tickets · E5 `insertEvent('E5', -13)` (ended 13 h ago) · random uuid · `abc` | 4 calls | 200 `{ sold: 0, checkedIn: 0 }` · 404 · 404 · 400 (`TicketDoorSummaryQuerySchema.parse`, as `search` — not `requireUuid`) | same |
| 3 | Owner exists · โอ๊ต (no group) | call as โอ๊ต | 403 | same |
| 5 | code `Q6R7S8` in G "Old Night" (SQL: `starts_at` now − 30 d, `ends_at` now − 30 d + 5 h) and F "Jazz Night" (`insertEvent('Jazz Night', 4)`) | check-in `{ eventId: E, code: 'Q6R7S8' }` | 409, `data.eventTitle 'Jazz Night'`, `data.startsAt` = F's `starts_at` read back by SQL (`SELECT starts_at FROM event WHERE id = $1` → `.toISOString()`) | same |
| 4 | as `ticket-door.e2e-spec.ts` AC 4 | same call | `data` = `{ eventTitle: 'Jazz Night', startsAt: <F> }` (P-4 edit) | `ticket-door.e2e-spec.ts` |

## 7. Run proof  *(runproof)*
Run the BRIEF-140 §7 block up to the `EV=$(…)` line without `pnpm seed:staff`, then:
```bash
curl -s -b /tmp/j -X POST "localhost:3011/api/events/$EV/publish"
docker compose -f infra/docker-compose.yml exec -T postgres psql -U bar bar -c "WITH h AS (INSERT INTO ticket_hold (event_id, buyer_name, buyer_phone, consent_at, qty, unit_price, amount, qr_payload, expires_at, status, paid_at, phone_purge_at) VALUES ('$EV', 'คุณบี', '0810004421', now(), 2, 300.00, 600.00, 'x', now() + interval '15 minutes', 'paid', now(), now() + interval '30 days') RETURNING id) INSERT INTO ticket (event_id, hold_id, code_hash, short_code) SELECT '$EV', h.id, md5('$EV' || c) || md5(c || '$EV'), c FROM h, (VALUES ('A2B3C4'), ('K7Q2MD')) AS v(c)"
curl -s -c /tmp/s -H 'content-type: application/json' -d '{"role":"staff"}' localhost:3011/api/auth/demo-login
curl -s -b /tmp/s -H 'content-type: application/json' -d "{\"eventId\":\"$EV\",\"code\":\"K7Q2MD\"}" localhost:3011/api/tickets/check-in
curl -s -b /tmp/s "localhost:3011/api/tickets/door-summary?eventId=$EV"
```
`code_hash` is salted with the event id, so a re-run does not hit `ticket_code_hash_key`. The event starts in 10 days, inside the door window (`ends_at` > now − 12 h).
Expected: `{ "sold": 2, "checkedIn": 1 }`.

## 9. Guard — unlocks and pre-decided items
- **Seed commit:** carries `docs/decisions/DR-068-door-summary-wrong-event-data.md` (uncommitted in the main checkout, *Decision* filled from Field's answers) with trailer `Approved-by: Field (decision)`.
- **Unlocked protected files:** `docs/features/ticketing/design.md`, `docs/features/ticketing/ui.md` — the DR-068 *Locks* lines only · the locked `ticket-door.e2e-spec.ts:120` (P-4).
- **Pre-decided:**
  - **P-1 Route** `GET /tickets/door-summary` `@RequirePermissions('ticket:check_in')`, query `TicketDoorSummaryQuerySchema`; the door window of `search` (`IN_DOOR_WINDOW`, `ends_at > now() − 12 h`) checked first → 404 `ไม่พบอีเวนต์`; then `SELECT count(*)::int AS sold, count(*) FILTER (WHERE checked_in_at IS NOT NULL)::int AS checked_in FROM ticket WHERE event_id = $1`. A non-ticketed event inside the window answers `{ 0, 0 }`. Source: DR-068 A, Field, in session, 2026-12-14.
  - **P-2 Wrong event**: `OTHER_EVENT_OF_CODE` = `SELECT e.title, e.starts_at FROM ticket t JOIN event e ON e.id = t.event_id WHERE t.short_code = $2 AND t.event_id <> $1 ORDER BY e.starts_at DESC, e.id DESC LIMIT 1` (the `id` breaks a tie); `ticketWrongEvent(data)` takes the row; a row → `409 TICKET_WRONG_EVENT` `data { eventTitle, startsAt }`; none → 404 `TICKET_NOT_FOUND` as today. Message unchanged. Source: DR-068 A.
  - **P-3 Logging** unchanged (`result=wrong_event`), no event title in the log line.
  - **P-4 Locked e2e edit** (Step 0, `Approved-by: Field (e2e-change)`): `ticket-door.e2e-spec.ts:120` `expect(response.body.data).toBeNull()` → `toEqual({ eventTitle: 'Jazz Night', startsAt: <F's starts_at read back by SQL, ISO> })` (the fixture's event F, `:113`, started 1 h ago). Source: Field, in session, 2026-12-14 ("Approve, set Ready" — e2e-change approved; DR-068 changes what AC 4 of BRIEF-143 pinned).

## 10. Dry Run
Walked by a fresh subagent with only this brief and the repo (`origin/main` @ `9917b26`), 2026-12-14.
| Step | Touches (`path:line`, or `new`) | Needs → exists? (`path:line`) | Would block / have to guess → resolved by |
|---|---|---|---|
| 0 | new spec · `ticket-door.e2e-spec.ts:112-123` | `insertEvent` `:233` (ends in N h, starts `min(now − 1 h, ends − 5 h)`), `insertHoldWithTickets` `:247` | F "in 4 days" was wrong (the fixture starts 1 h ago) → **AC 4 / 5, §6, P-4 corrected; F's `starts_at` read back by SQL; G by explicit SQL** |
| 1 | `tickets.ts:104`, `tickets.test.ts:165`, `api-error.ts:11,44`, `http-exception.types.ts:15,39` | `IsoDateTimeSchema`, `UuidSchema` imported (`tickets.ts:2`) | — |
| 2 | port `:26`, `ticket.sql.ts:73`, repository `:77` | callers of `existsInOtherEvent`: service `:49`, repo `:77`, fakes `ticket-issuer.spec.ts:35`, `ticket-door.service.spec.ts:42` | second fake missing from §4 → **added** · tie order → **P-2 adds `e.id`** |
| 3 | service `:48-52, :82`, `ticket-errors.ts:82`, controller `:65`, `openapi.json` | new route on an existing controller → no openapi script change; `route-permissions` generic | unit case `:130` asserts `errorData` null → **§4 names it** · 400 source → **AC 2 says `parse`** |
| 4 | `design.md` (Staff line `:80`, *Contract additions*), `ui.md:49` | DR-068 *Locks* | — |

Whole-brief checks: A gate scripts exist ✅ · B no overlap with `feat/BRIEF-150-public-site` (its backend files are `configure-app.ts` + a CORS spec) ✅ · D run proof feasible — §7 now has every command (publish, salted SQL, staff login, check-in) ✅ · E Read list exists ✅.

`Reviewed: subagent · standard · BR gaps 7 closed · 2026-12-14` — no hard flag. P-4 approved by Field, in session, 2026-12-14.

**Builder's choice**
| Item | Bound |
|---|---|
| Helper names, SQL text | inside `app/backend/src/modules/events/**`; classes ≤ 5 injections |

## 11. Build steps
| # | Step | Done when |
|---|---|---|
| 0 | Write the new spec + P-4 edit → red → lock commit `test(BRIEF-151): acceptance (red)` (trailer `Approved-by: Field (e2e-change)`), push | red output in handoff |
| 1 | Contracts: the 3 schemas + test, `ApiErrorDataSchema`; backend `ErrorData` | contracts gates green |
| 2 | Port + SQL + repository (`findOtherEvent`, `doorSummary`), fake in `ticket-issuer.spec.ts` | typecheck green |
| 3 | Service `summary` + wrong-event data + spec; controller route; `openapi:export` | the 2 e2e files + `route-permissions` green, `openapi:check` green |
| 4 | Gates + run proof + DR-068 *Locks* lines in `design.md` / `ui.md` | all green |

## Changelog
| Rev | Date | Change |
|---|---|---|
| 1 | 2026-12-14 | Initial draft (Cowork) from DR-068 A — Field chose a staff door summary and wrong-event data while T⑥ was being drafted |
| 1 | 2026-12-14 | Dry Run recorded (7 gaps closed): fixture times (F started 1 h ago, not in 4 days), second port fake, tie order, 400 source, complete §7 commands |
| 1 | 2026-12-14 | **Ready** — Field, in session, 2026-12-14: P-4 locked e2e edit of `ticket-door.e2e-spec.ts:120` approved; DR-068 Approved A; *Depends on* BRIEF-143 merged |
| 1 | 2026-12-14 | Seed note: the seed commit carries `docs/decisions/DR-068-door-summary-wrong-event-data.md` (uncommitted in the main checkout) with trailer `Approved-by: Field (decision)` — `check-decisions.sh` needs it |
