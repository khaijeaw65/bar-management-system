# Audit — BRIEF-141 Guest holds tickets for 15 minutes without overselling (ticketing T②)

| | |
|---|---|
| **Auditor** | Cowork (separate tool — the builder was Claude Code; assigned by the brief header) · **Date** 2026-12-13 |
| **Brief revision** | 2 · **Audited S** `ee34869` · **Lock commit** `9d8b9fe` |
| **Flags** | concurrency/tx (I-2) + personal data — owner-accepted oversize → checklists TX-1…TX-6, SEC-1…SEC-6 |
| **Recommendation** | PASS |

Read by ref from the main checkout (`main`): `git diff origin/main...ee34869` (40 files; `origin/main` @ `36676f1` = the seed base).

## Rows
| Row | Result | Evidence (`path:line` · test name · screenshot) |
|---|---|---|
| A1 | pass | `ticket-holds.e2e-spec.ts` AC 1 (body + `promptPayPayload(…,'600.00')`, row: normalised phone, 15-min hold, `phone_purge_at = starts_at + 30 d`, `created_by` null) · run proof |
| A2 | pass | AC 2 · `ticket-hold-fields.spec.ts` `unitPriceAt` · run proof (฿250.00 early bird) |
| A3 | pass | AC 3 (`fail` and `unavailable` → 403, 0 rows) |
| A4 | pass | AC 4 · writer `verifyWithinCaps` (`ticket-hold-writer.ts:62-66`) · run proof `qty 7` |
| A5 | pass | AC 5 (paid 6 + held 3; expired / rejected excluded; `+66 81 234 5678` matched) · `PHONE_USE` (`ticket.sql.ts`) |
| A6 | pass | AC 6 (`Retry-After` > 0) · `hitHoldPhone` · `HoldLimitException.retryAfterSeconds` |
| A7 | pass | AC 7 (verifier not called on the 6th) |
| A8 | pass | AC 8 (`available 3`, then `0`) |
| A9 | pass | `ticket-holds-concurrency.e2e-spec.ts` ×2 — `[201×5, 409×3]` all `SOLD_OUT`, held sum 5 · same phone `[201, 201, 409]` `per_phone remaining 2` |
| A10 | pass | AC 10 (7 cases, exact message, 0 rows) · `onSaleEvent` |
| A11 | pass | AC 11 · writer `verifyNoWholeBar` (night lock, then overlap) |
| A12 | pass | AC 12 (400 ×5, verifier never called, then 201 from the same IP) |
| A13 | pass | AC 13 — replay, reuse 409, parallel same key → one id, other token → first id (`ticket-hold.service.ts` `requestHashOf` hashes no token) |
| A14 | pass | AC 14 · run proof first try (409 `PROMPTPAY_NOT_SET` seen live) |
| A15 | pass | `phone-purge.e2e-spec.ts` BRIEF-141 AC 15 (due nulled, future kept, reservations still purged, no digits in logs) · `clearPhones` uses `save()` (`ticket-hold.typeorm-repository.ts:38-42`) |
| A16 | pass | `events-public-sale.e2e-spec.ts` AC 16 · `events-public.e2e-spec.ts` AC 12 (`sale: null`) · `presentSale` = the hold's on-sale rule + `seatsAvailable` · run proof (`available 78`) |
| T1 | pass | every §6 row asserts the outcome (bodies, rows, counts, headers), failure cases present |
| T2 | pass | lock `9d8b9fe` = first `test(BRIEF-141): acceptance (red)`; red = assertions (handoff); `git diff 9d8b9fe ee34869 -- app/backend/test` is empty; the P-7 edits in the lock are append-only (`phone-purge`) and one added `sale: null` line (`events-public`), trailer `Approved-by: Field (e2e-change)` + *Owner approvals* row 2. No `.only` / `.skip` / `xit` |
| P1 | pass | protected paths: brief + DR-066 (seed `41924e3`, `Approved-by: Field (decision)`, Rev 2 OK'd in session) · the 2 locked e2e (lock trailer) · `ticketing/design.md`, `events-reservations/design.md:88`, `INVARIANTS.md` (§9 unlock, Rev 2) |
| P2 | pass | runtime ↔ `runproof`; no schema, no screen file |
| P3 | pass | outside §4: `hold-limit.exception.ts` (NEST-18 split — disclosed) · brief + DR-066 (seed) |
| F: TX-1 | pass | same key → one hold (AC 13, incl. `Promise.all`); a keyless double submit makes two holds, bounded by the per-phone cap and rate (P-1 accepted) |
| F: TX-2 | pass | per-phone and seat counts read after `lockById` `FOR UPDATE` in one transaction (`ticket-hold-writer.ts:42-47`) · AC 9 both races |
| F: TX-3 | pass | writer catches nothing (`ticket-hold-writer.ts` header); no constraint caught |
| F: TX-4 | pass | Turnstile, Redis and idempotency outside `@Transactional()` (`ticket-hold.service.ts:91-96`); `payloadFor` is DB only |
| F: TX-5 | pass | key checked first, replay before any counter or bot check; `cancel` on refusal (`createOnce`). See *Outside the checklist* #1 |
| F: TX-6 | pass | handoff *Callers affected*: `PublicRateLimit.phoneHash` → shared `normalisePhone`, `PhonePurgeService`, `IPublicEventRow` / `EVENTS_SQL`; `reservation-requests`, `phone-purge`, `events-public` + 27 affected e2e files green |
| F: SEC-1 | pass | public route creates a hold only, reads nothing back; IP limit + Turnstile + phone limit before the write |
| F: SEC-2 | pass | event loaded and locked server-side; not on sale → 404 (AC 10) |
| F: SEC-3 | n/a | no token or session change |
| F: SEC-4 | pass | price from the stored event (`unitPriceAt`), amount in satang (`holdAmount`) |
| F: SEC-5 | pass | log line has event id, qty, result only (`logResult`); `TicketHoldSchema` / idempotency body carry no name or phone; e2e asserts no phone digits in purge logs; run proof: 0 matches of the phone in the API log |
| F: SEC-6 | n/a | no CORS or socket change |
| R1 | pass | `save()` on `TicketHoldEntity` for insert and purge; one class per file (NEST-18 — the reason for the extra file); writer 5 / service 4 injections (NEST-71); files ≤ 137 lines (NEST-70); no invented fallbacks |
| D1 | pass | `ticketing/design.md` T② built + code-map split + *Contract additions — DR-066*; `events-reservations/design.md:88`; `INVARIANTS.md` INV-17 naming `ticket-holds-concurrency.e2e-spec.ts`; `openapi.json` regenerated (`openapi:check` 0) |
| D2 | pass | gates with exits, run proof transcript, Builder's choices inside bounds, owner approvals, disclosures (worktree path, `SKIP_E2E`, lock order, out-of-scope `check-docs` warning) |

## Findings
| # | Row | Reference | Must fix / Suggest | `path:line` | Current → Updated |
|---|---|---|---|---|---|
| — | | | | | none |

## Outside the checklist (never blocks by itself)
| # | Type | What | `path:line` | Owner decision |
|---|---|---|---|---|
| 1 | `risk` | If `IdempotencyService.finish` throws after the hold committed, `cancel` runs and a retry with the same key makes a second hold — the same pattern as `EventsController.createNew`. Bounded by the per-phone cap and the hold expiry. | `ticket-hold.service.ts` `createOnce` | accept · fix later for both callers |
| 2 | `risk` | The full backend e2e suite still has not run on the branch (CI `SKIP_E2E`, "TEMP until 2026-12-14"); the builder ran the brief's 6 files + 27 affected files. | handoff *Gates* | run the full suite once before merge · accept |
| 3 | `risk` | Worktree in `.claude/worktrees/brief-141-7bdeda`, not `.worktrees/BRIEF-141` (AGENTS hard rule 7) — same as BRIEF-140, disclosed. | handoff *Disclosures* | accept · amend the rule for this tool |
| 4 | `taste` | The idempotency hash uses the phone as sent, so `081-234-5678` vs `0812345678` under one key is a different body (409). Matches P-1's wording; a hand-edited retry only. | `requestHashOf` | — |
| 5 | `taste` | A replay returns the stored 201 for 24 h, still `status: 'held'` after expiry — T⑤ (BRIEF-146) must not treat a replayed `expiresAt` as live; noted for that brief. | handoff *Questions* | — |

## Next
▶️ **Next → Claude Code** · model standard · effort low — audit PASS; ship commits this report + the final handoff as H and opens the PR.
```text
ship BRIEF-141
```
