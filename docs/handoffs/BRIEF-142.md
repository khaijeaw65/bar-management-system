# Handoff — BRIEF-142 Guest's slip pays the hold once and issues the tickets (ticketing T③)

| | |
|---|---|
| **Implementer** | kj (Claude Code, Opus 5.5) · **Brief revision** 2 · **Date** 2026-12-13 |
| **Branch** | `feat/BRIEF-142-ticketing-slip-issue` (worktree `.claude/worktrees/brief-142-298e48`, see *Disclosures*) |
| **Status** | Audit PASS |

> Committed as S. After the push, append **Work commit** and **CI run** below (uncommitted — they land in the ship commit H).

**Work commit:** `3739d0f` · **CI run:** https://github.com/khaijeaw65/bar-management-system/actions/runs/49131483120 (green; e2e skipped by `SKIP_E2E`, see *Gates*)

## Gates
| Gate | Command | Exit | Result |
|---|---|---|---|
| Lint | `pnpm --filter @bar/backend lint` | 0 | clean (oxlint warnings only, none new in `src/`; class-file check passes) |
| Typecheck | `pnpm --filter @bar/backend typecheck` | 0 | clean |
| Unit | `pnpm --filter @bar/backend test --maxWorkers=50%` | 0 | 161 files, 912 passed |
| e2e | `pnpm --filter @bar/backend test:e2e test/ticket-slip.e2e-spec.ts test/ticket-slip-concurrency.e2e-spec.ts test/e-ticket.e2e-spec.ts test/slip-ledger.e2e-spec.ts test/ticket-holds.e2e-spec.ts` | 0 | 5 files, 33 passed |
| OpenAPI | `pnpm --filter @bar/backend openapi:check` | 0 | `docs/api/openapi.json` regenerated and committed in `e8585d9`; no diff after |
| e2e, widened (CI skips e2e) | `pnpm --filter @bar/backend test:e2e` + the 24 related specs: every `events-*`, `event-report`, `reservation*`, `ticket-holds*`, `tickets-schema`, `slip-ledger`, `payment-slip`, `checkout-deposit`, `phone-purge`, `venue-booking-setting`, `route-permissions`, `openapi`, and this brief's 3 | 0 | 24 files, 164 passed (`.field-kit/logs/gate-e2e-wide.log`) |

All through `scripts/field-kit/run.sh` (logs `.field-kit/logs/gate-*.log`). No `--no-verify`.

**CI does not run e2e right now.** The repo variable `SKIP_E2E=TRUE` (set 2026-12-12; `ci.yml:80-101` says "TEMP until 2026-12-14") makes CI print "e2e SKIPPED … this green is NOT e2e proof". So the full backend e2e suite has **not** run on this branch anywhere, and brief §5's "CI: the full suite" is not met. To narrow the gap, as BRIEF-141 did, the widened row above ran every spec that touches events, reservations, tickets, slips or the payment slip path, plus `route-permissions` (every route's guard) and `openapi` (the document). Every spec boots `AppModule`, so a wiring break would fail them all. No frontend, mobile or contracts file changed. The full suite should run in CI once `SKIP_E2E` is lifted, before merge.

## Acceptance lock
Lock commit `bfe0503` (pushed right after Step 0) · CI run on it: https://github.com/khaijeaw65/bar-management-system/actions/runs/49129238730 (green. Its log shows the `E2E skipped notice` step, so CI did not run the red specs on the lock commit; the red evidence is the local run below. Unit: 155 files passed. Checked after S, review Suggest #22). Red output, run locally before the lock (`.field-kit/proof/step0-red-slip.log`, untracked):
```text
× AC 1 … Error: expected 200 "OK", got 404 "Not Found"
× AC 2 … Error: expected 422 "Unprocessable Entity", got 404 "Not Found"
× AC 5 … Error: expected 409 "Conflict", got 404 "Not Found"
× AC 10 … AssertionError: expected [ 404, 404 ] to deeply equal [ 200, 409 ]
× AC 12 … Error: expected 200 "OK", got 404 "Not Found"
Tests  13 failed | 1 passed (14)
```
Every new-behaviour case failed on the missing route, not on an import or the test itself. One fixture bug was fixed before the lock: Postgres could not type `$5` used as both a column value and a `CASE` operand, so it now has a `::varchar` cast. **Already true:** AC 13. A route that does not exist also answers 404 `NOT_FOUND`, so that case passed before the build; it still pins the answer once the route exists.

Names used (never guessed):
- `ticket_hold` columns (`event_id`, `buyer_name`, `buyer_phone`, `consent_at`, `qty`, `unit_price`, `amount`, `qr_payload`, `expires_at`, `status`, `slip_trans_ref`, `slip_amount`, `paid_at`, `phone_purge_at`) → `docs/schema.sql:966-986`; fixture shape → `test/ticket-holds.e2e-spec.ts:364-380`.
- `ticket` (`event_id`, `hold_id`, `code_hash`, `short_code`, `checked_in_at`) → `docs/schema.sql:988-996`; issued-ticket fixture → `test/ticket-holds.e2e-spec.ts:383-392`.
- `used_slip` (`slip_trans_ref`, `owner_type`, `owner_id`) → `docs/schema.sql:689-694`; bill slip insert → brief §6 / `test/slip-ledger.e2e-spec.ts`.
- `audit_log` (`entity`, `entity_id`, `action`, `changed_fields`, `changed_at`) → `docs/schema.sql:727-735`; reject fields `reason` / `transRef` / `amount` → `reservation-slip-errors.ts:53-63`.
- `payment` → `docs/schema.sql:634`.
- `event` insert → `test/ticket-holds.e2e-spec.ts:340-362`.
- Response shapes `TicketPurchaseSchema`, `PublicETicketSchema`, `TicketViewSchema` → `app/packages/contracts/src/schemas/tickets.ts:55-81`.
- Error codes → `errors.ts:8,10,13,29,69,73`, plus `providerRejection` and the receiver helpers in `reservation-slip-errors.ts:20-37`.
- Envelope `body.data` / `body.code` → `docs/rules/backend.md` *API Response*.
- `ScriptedSlipVerifier` → `test/reservation-payments.e2e-spec.ts:36-47`.
- `X-Forwarded-For` with trust proxy 1 → `src/bootstrap/configure-app.ts:17`.

## Owner approvals
none (no `Approved-by:` commit; the brief Rev 2 OK is recorded under *Brief check*)

## Pre-handoff review
subagent · Sonnet (standard tier; builder is Opus) · reviews.md §5 CODE-1…4 on `git diff origin/main...HEAD` + this draft · 0 Must · 4 Suggest: #9 noted under *Disclosures* (no code change); #8 (an e2e for a hold expiring during the lock wait), #18 (the 404 string and `parseSlip` duplicated in two controllers) left open; #22 checked after S: CI skipped e2e on the lock commit (*Acceptance lock*) · 2026-12-13

## Brief check
pass · 2026-12-13 (execute §1b): `check-brief.sh` passed. Gaps 2, closed in session as brief **Rev 2** after Field's OK in the session ("Apply both"):
1. P-3.4 cannot compare against a NULL `event.capacity`. Capacity goes NULL when an event is switched to `open` after holds exist (`event-sale-fields.ts:58`; `event.service.ts:129` skips the seat check). Now a late slip there counts as no free seat and takes the rejected path.
2. The 404 wording for an unknown hold (`ไม่พบรายการซื้อตั๋ว`) and an unknown e-ticket token (`ไม่พบตั๋ว`).

Gate baseline on `main`: green, `ci-wait.sh origin/main --no-wait` → https://github.com/khaijeaw65/bar-management-system/actions/runs/49128171178 (`0c07c44`).

**Executor-owned Assumed row (§7):** **true.** EasySlip's v2 `POST /verify/bank` docs (`document.easyslip.com/en/v2/verify/bank/`, error-code table `…/en/reference/error-codes`) describe a `success: true` response that carries `amountInSlip` (the real amount), `amountInOrder` and `isAmountMatched`. No amount error code exists. The verifier already reads `amountInSlip` (`easyslip-slip-verifier.ts:84`), so a live mismatched slip reaches AC 2's `SLIP_AMOUNT_MISMATCH`, not `unavailable`. One limit: the docs give only a matching example; the mismatch case (`isAmountMatched: false` with the real amount) is read from the field definitions.

## Builder's choices
| Item | Chosen | Why (inside the bound) |
|---|---|---|
| Split of the design's `ticket.service.ts` "slip → issue" part | `TicketSlipService` (outside the transaction) · `TicketIssueWriter` (the transaction) · `TicketHoldSettler` (marks the hold paid / rejected, with its audit row) · `TicketIssuer` (codes, collisions, insert, re-token) · `ETicketService` | The writer needed six dependencies: event repo, hold repo, ledger, ticket repo, audit and clock. Two helpers keep every class at ≤ 5 injections (NEST-71) and every file under 300 lines. |
| Command type | `application/ticket-slip.types.ts` | The command carries the payment port's `SlipCheck`. Keeping it in an application file keeps the events domain types free of another module's import, as `reservation-payment.types.ts` does. |
| Hold port names | `findSlipHold` (P-2's read without a lock) beside the brief's `lockHold`, `savePaid`, `saveRejected` · ticket port `ticketsOfHold` beside the listed ones | P-2 needs a read without a lock; P-4 needs the hold's tickets |
| Expiry inside the transaction | `LOCK_SLIP_HOLD` judges `expires_at <= clock_timestamp()` after the event lock, and returns `expires_at > now()` as `in_held_count` | `heldCount` uses `now()`, the transaction's start, which can be before the wait on the event lock. Judging expiry at lock time sees every hold transaction that already treated this hold as expired (they took the lock first), which closes an I-2 gap. `in_held_count` stops the hold's own seats being counted twice when it expires during that wait. The writer subtracts them. |
| Ticket order | sorted by code in JS; `TICKETS_OF_HOLD` orders `COLLATE "C"` | Issue and re-token answer in the same order whatever the database collation (P-3.8, AC 8) |
| Order inside P-3.4 | spend the slip, then mark rejected and audit | The same transaction either way; spending first stops at a spent ref before any write (AC 7 second case) |
| Repeat-slip log | no log line | P-6 names two lines only; the first issue was already logged |
| `INVALID_STATE_TRANSITION` copy | reuses `invalidPaymentTransition()` (`reservation-payment-fields.ts:20`) | Existing copy for "this payment is not in a payable state"; no new wording invented |
| Code collisions after 5 rounds | plain `Error` → the filter's 500 `INTERNAL_ERROR` (logged) | P-3.7 asks for `INTERNAL_ERROR`; there is no guest-facing copy for an impossible case (32^6 codes per event) |
| Run proof server | `node dist/main.js` after `pnpm build` instead of `start:dev` | Same build, and it stops cleanly by pid; see *Run proof* |
| OpenAPI stubs | `TicketSlipService`, `ETicketService` | The brief's §10 named `TicketIssueWriter` too, but the controller does not inject it, so a stub would be dead code |

## Questions the brief did not answer
- The two in §1b (closed as Rev 2).
- Bad `:id` on the slip route is answered 404 by the controller (`requireUuid`) before the IP limit counts. A malformed id touches neither the DB nor EasySlip, so leaving it out of the 10-per-10-min count costs nothing.
- `e-ticket` `Cache-Control: no-store` is set on every answer, 404 included, not only on success. The token is a bearer secret in the URL, so a 404 must not be cached either.

## Read beyond the Read list
- BRIEF-141 code (`ticket-hold-writer.ts`, `ticket-hold.service.ts`, `ticket-hold.typeorm-repository.ts`, `ticket.sql.ts`, `public-tickets.controller.ts`, `public-rate-limit.ts` + spec, `ticket-errors.ts`, `tickets.types.ts`), `event.sql.ts` and `event.repository.port.ts`, read to build on T② (the brief's delta check names them).
- `reservation-payments.controller.ts:217-222` (`parseSlip`), `public.controller.ts` (guard and Cache-Control pattern), `public-rate-limit.guard.ts`, `client-ip.ts`, `http-input.ts` (`requireUuid`), `event-photo.service.ts:54`, `guest-token.ts`, `row-values.ts`, `audit-log.service.ts` / `audit.subscriber.ts` (confirmed `save()` writes no audit row of its own), `http-exception.filter.ts` (plain `Error` → `INTERNAL_ERROR`), `easyslip-slip-verifier.ts` (Assumed row).
- `event-sale-fields.ts`, `event.service.ts:128-131` (the NULL-capacity gap).
- Test patterns: `ticket-holds.e2e-spec.ts`, `ticket-holds-concurrency.e2e-spec.ts`, `slip-ledger.e2e-spec.ts:180-215`, `staff-session.ts` (`clearStaffAndVenue` keeps `audit_log`, so the specs filter by hold id), unit-spec harnesses in `ticket-hold-writer.spec.ts` and `reservation-slip.service.spec.ts`.
- BRIEF-140 and BRIEF-141 §7 blocks (this brief's run proof runs them first).

## Run proof
Dev stack `infra/docker-compose.yml` (`infra-postgres-1`, `infra-redis-1`), already running and shared with other checkouts: not started, restarted or taken down by this run. No `flushdb` (first run). Script: `/private/tmp/claude-501/s/950519024447/scratchpad/runproof.sh`. Output: `.field-kit/proof/runproof.txt` (untracked).
1. `migration:run` + `seed:venue`, then `pnpm build`.
2. API `EASYSLIP_API_KEY= TURNSTILE_SECRET_KEY=<Cloudflare's published always-pass test secret> node dist/main.js` on 3011 → health **200**.
3. BRIEF-140 §7 to `EV` (owner demo login, ticketed event ฿300.00, early bird ฿250.00, capacity 80), then BRIEF-141 §7: publish 200, PromptPay set, hold 201 `unitPrice "250.00"` `amount "500.00"`, `qrPayload` `000201…`.
4. This brief's block (`HOLD=10b5d140-…`):

| Command | Expected | Got |
|---|---|---|
| slip `{"payload":"0041…EXAMPLE"}` | 503 `SLIP_SERVICE_UNAVAILABLE` (no key) | **503** `SLIP_SERVICE_UNAVAILABLE` `ตรวจสลิปไม่ได้ชั่วคราว` |
| `GET /public/tickets/not-a-token` | 404 `NOT_FOUND` | **404** `NOT_FOUND` `ไม่พบตั๋ว`, `Cache-Control: no-store` |
| SQL status | `held` | **`held`**; also 0 `ticket` rows and 0 `used_slip` rows for the hold |

API log line: `ticket.slip_rejected holdId=10b5d140-… code=SLIP_SERVICE_UNAVAILABLE`, with no name, phone or slip ref (P-6).

**Stop:** `kill` on the recorded pid stopped only the nohup wrapper. The `node dist/main.js` child (pid 10625, cwd this worktree, parent 1) was found still on 3011 and stopped by its pid. Then `lsof -iTCP:3011 -sTCP:LISTEN` → nothing. Nothing of this brief is left running. The live EasySlip path is narrowed out (brief §7); AC 1–11 prove the slip paths with the scripted verifier.

## AC check
| AC | Met? | Evidence (test / step) | Screenshot |
|---|---|---|---|
| 1 | ✅ | `ticket-slip.e2e-spec.ts` AC 1: 200 body; hold `paid` / `RT-1` / `600.00` / `paid_at`; 2 tickets matching `^[A-HJ-NP-Z2-9]{6}$`, unique; first `code_hash` = SQL `sha256` of the token; `used_slip` (`ticket_hold`, hold id); `payment` count unchanged; 1 audit row `held → paid` | n/a (no screen) |
| 2 | ✅ | AC 2: ฿500.00 / ฿700.00 / ฿600.01 → 422 `SLIP_AMOUNT_MISMATCH` with the copy; hold `held`, 0 tickets, 0 `used_slip`; 3 `REJECT` rows with each ref and amount | n/a |
| 3 | ✅ | AC 3: 422 `SLIP_WRONG_RECEIVER` · 422 `SLIP_RECEIVER_UNCLEAR`; hold unchanged; a `REJECT` row each | n/a |
| 4 | ✅ | AC 4: 422 `SLIP_INVALID` · 409 `SLIP_PENDING` · 503 `SLIP_SERVICE_UNAVAILABLE`; no audit row, nothing written | n/a |
| 5 | ✅ | AC 5: bill slip `RT-BILL` → 409 `SLIP_ALREADY_USED`; hold unchanged; 1 `REJECT` row | n/a |
| 6 | ✅ | AC 6: cap 80, 70 sold, 6 held elsewhere, hold expired 5 min → 200, 2 tickets | n/a |
| 7 | ✅ | AC 7: 79 sold → 409 `HOLD_EXPIRED_SOLD_OUT` with the copy; hold `rejected`, `RT-7`, `600.00`, no `paid_at`; `used_slip` `RT-7`; exactly 1 `REJECT` row (`HOLD_EXPIRED_SOLD_OUT`); then `RT-7B` already spent → 409 `SLIP_ALREADY_USED`, second hold `held` with no slip fields | n/a |
| 8 | ✅ | AC 8: same slip → 200, same hold and codes, new token; old token 404, new token 200; 2 tickets, 1 `used_slip`, audit still 1 row | n/a |
| 9 | ✅ | AC 9: unknown 404 · rejected hold 409 `HOLD_EXPIRED_SOLD_OUT`, verifier not called · paid by `RT-X` + `RT-Y` → 409 `INVALID_STATE_TRANSITION`, `RT-Y` not spent, 1 `REJECT` · paid + `invalid` → 422 `SLIP_INVALID`, old link still 200 | n/a |
| 10 | ✅ | `ticket-slip-concurrency.e2e-spec.ts` AC 10: `[200, 409 INVALID_STATE_TRANSITION]`, 2 tickets, 1 `used_slip`, 1 `REJECT` row | n/a |
| 11 | ✅ | AC 11: `[200, 409 HOLD_EXPIRED_SOLD_OUT]`, `count(ticket)` = 80, holds `paid` + `rejected` | n/a |
| 12 | ✅ | `e-ticket.e2e-spec.ts` AC 12: keys `buyerName`, `event`, `tickets`; event fields, `posterUrl` null, tickets by code; no phone in the body; `Cache-Control: no-store`; after a check-in, that ticket's `checkedInAt` set, the other null | n/a |
| 13 | ✅ | AC 13: `x` and `'A'.repeat(43)` → 404 `NOT_FOUND` | n/a |
| 14 | ✅ | `ticket-slip.e2e-spec.ts` AC 14: 10 × 422 from `203.0.113.7`, the 11th → 429 `RATE_LIMITED` + `Retry-After`, verifier calls = 10 | n/a |

## Disclosures
- **Spec vs reality gaps:** design.md's code map said "T③ adds `ISlipLedger` to `PaymentModule` exports", but it was already exported by BRIEF-089 (`payment.module.ts:62`); the row now says so (inside the §9 code-map unlock).
- **Compromises:** step 1's commit carries the new `ticket.repository.port.ts` only. The hold port's new methods moved to step 2's commit, so step 1 still typechecks without the repository that implements them (1 step = 1 green commit).
- **Callers affected:** `ITicketHoldRepository` gained methods (its adapter implements them); `TicketHoldTypeormRepository`'s existing methods are unchanged. `PublicRateLimit` gained `hitSlipIp` (its spec has a new case). `PublicTicketsController` now takes three services (its hold route is unchanged); `ticket-holds.e2e-spec.ts` re-run green in the gate. No transaction boundary of an existing flow moved.
- **Files outside the code map:**
  - `application/ticket-hold-settler.ts` (+ spec), `application/ticket-issuer.ts` (+ spec), `application/ticket-slip.types.ts`: *Builder's choices* (NEST-71 split; command type), inside the brief's file-split bound.
  - `application/public-rate-limit.spec.ts`: the code map lists "(+ spec)".
- **Worktree:** this ran in the Claude desktop session's own worktree (`.claude/worktrees/brief-142-298e48`), with its branch renamed to `feat/BRIEF-142-ticketing-slip-issue` and reset to `origin/main` before seeding, as BRIEF-139 did. Hard rule 7 names `.worktrees/BRIEF-###`. The main checkout stayed on `main`; the brief file was moved from it into this worktree at seed.
- **Same slip sent twice at once (review Suggest #9):** the second request waits on the hold lock, then takes the P-4 repeat path and re-tokens. So the first response's `eTicketToken` is already dead when the guest reads it; the second response's token works, and the door codes are unchanged. This follows from P-4 as approved. No test covers this concurrent case.
- **Out-of-scope defects found:** none.
- **Living docs updated / env keys / migrations to run:** `docs/features/ticketing/design.md` (*Slices* T③ built, *Code map* names, I-2 late-slip e2e, all inside the §9 unlock) · `docs/api/openapi.json` regenerated · no env keys · no migrations.
