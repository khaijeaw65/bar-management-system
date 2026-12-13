# Audit — BRIEF-142 Guest's slip pays the hold once and issues the tickets (ticketing T③)

| | |
|---|---|
| **Auditor** | Cowork (separate tool — the builder was Claude Code; assigned by the brief header) · **Date** 2026-12-13 |
| **Brief revision** | 2 · **Audited S** `3739d0f` · **Lock commit** `bfe0503` |
| **Flags** | money (slip → paid, spent once) + concurrency/tx (I-2 late slip, I-3) — owner-accepted oversize → TX-1…TX-6, SEC-1…SEC-6, INT-1…INT-5 |
| **Recommendation** | PASS |

Read by ref from the main checkout (`main`): `git diff 0c07c44...3739d0f` (32 files; `0c07c44` = BRIEF-141's merge, the seed base).

## Rows
| Row | Result | Evidence (`path:line` · test name · screenshot) |
|---|---|---|
| A1 | pass | `ticket-slip.e2e-spec.ts` AC 1 — body, hold `paid` / ref / amount / `paid_at`, 2 codes in the alphabet, `code_hash` = SQL `sha256(token)`, `used_slip` row, `payment` count unchanged, 1 `held → paid` audit row |
| A2 | pass | AC 2 — ฿500.00 / ฿700.00 / ฿600.01 → 422 `SLIP_AMOUNT_MISMATCH`, hold unchanged, 3 `REJECT` rows · exact satang compare (`ticket-issue-writer.ts` `verifySlipMatches`) |
| A3 | pass | AC 3 — both receiver codes, hold unchanged, `REJECT` row each |
| A4 | pass | AC 4 — `SLIP_INVALID` / `SLIP_PENDING` / `SLIP_SERVICE_UNAVAILABLE`, nothing written, no audit (P-2 as approved) |
| A5 | pass | AC 5 — bill ref → 409 `SLIP_ALREADY_USED`, hold unchanged, 1 `REJECT` row (I-3) |
| A6 | pass | AC 6 — expired hold, seats free → 200, 2 tickets |
| A7 | pass | AC 7 — sold out → 409 `HOLD_EXPIRED_SOLD_OUT`, hold `rejected` with ref + amount, `used_slip` written, exactly 1 `REJECT` row; spent ref → 409 `SLIP_ALREADY_USED`, second hold untouched (full rollback) |
| A8 | pass | AC 8 — repeat slip → same hold + codes, new token; old link 404, new 200; no new `used_slip`, no audit row |
| A9 | pass | AC 9 — 404 · rejected → `HOLD_EXPIRED_SOLD_OUT` with verifier not called · `RT-Y` on a paid hold → 409 `INVALID_STATE_TRANSITION`, not spent, 1 `REJECT` · `invalid` on a paid hold → 422, old link still 200 |
| A10 | pass | `ticket-slip-concurrency.e2e-spec.ts` AC 10 — `[200, 409]`, 2 tickets, 1 `used_slip`, 1 `REJECT` |
| A11 | pass | AC 11 — `[200, 409 HOLD_EXPIRED_SOLD_OUT]`, `count(ticket)` = 80 (I-2) |
| A12 | pass | `e-ticket.e2e-spec.ts` AC 12 — keys exactly `buyerName`, `event`, `tickets`, no phone, `Cache-Control: no-store`, check-in state per ticket |
| A13 | pass | AC 13 — `x` and a well-formed unknown token → 404 (already true before the build — disclosed; it pins the answer) |
| A14 | pass | AC 14 — 11th POST from one IP → 429 + `Retry-After`, verifier calls = 10 |
| T1 | pass | every §6 row asserts outcomes (bodies, rows, ledger, audit counts, headers), failure cases present |
| T2 | pass | lock `bfe0503` = first `test(BRIEF-142): acceptance (red)`; red = missing-route assertions; `git diff bfe0503 3739d0f -- app/backend/test` empty; no `.only` / `.skip` / `xit` |
| P1 | pass | protected paths: the brief (seed `ad36d6d`, Rev 2 with changelog `Source: Field, session`, the brief-check path of workflow §3.3 step 0) · `ticketing/design.md` (§9 unlock: *Slices* T③, code map, I-2 late-slip line). No locked e2e touched |
| P2 | pass | runtime ↔ `runproof`; no schema, no screen file |
| P3 | pass | outside §4: `ticket-hold-settler.ts`, `ticket-issuer.ts`, `ticket-slip.types.ts` (+ specs) — the NEST-71 split inside the file-split bound, disclosed with reasons |
| F: TX-1 | pass | two slips for one hold → event + hold `FOR UPDATE`, `used_slip` PK (AC 10) |
| F: TX-2 | pass | seats, state and spend all after the event and hold locks; expiry judged with `clock_timestamp()` after the lock and own seats not double-counted (`ticket.sql.ts:28-36`, `isLateWithoutSeats`) · AC 11 |
| F: TX-3 | pass | `REJECT` audit in its own transaction after the rollback (handoff, `ticket-slip.service.ts`); late-reject path commits before the service throws (AC 7) |
| F: TX-4 | pass | EasySlip called before the writer, outside `@Transactional()` |
| F: TX-5 | pass | repeat of the same slip → same tickets and codes (P-4, AC 8). See *Outside the checklist* #1 |
| F: TX-6 | pass | handoff *Callers affected*: hold port gains methods, `PublicRateLimit.hitSlipIp`, controller with 3 services; `ticket-holds` e2e + 24 related specs green |
| F: SEC-1 | pass | public route; authority = the hold id + a slip EasySlip verifies for the exact amount; repeat path only after re-verification |
| F: SEC-2 | pass | hold loaded and locked server-side by id |
| F: SEC-3 | pass | token rotation in the same transaction under the hold lock; old token 404 (AC 8) |
| F: SEC-4 | pass | amount from the stored hold, satang equality; ticket money writes no `payment` row (AC 1) |
| F: SEC-5 | pass | log lines carry hold id, qty, code only (run proof shows no name, phone or ref); e-ticket has no phone; token only in the URL path, `no-store` |
| F: SEC-6 | n/a | no CORS or socket change |
| F: INT-1 | pass | verifier timeout → `unavailable` → 503, hold unchanged (AC 4, run proof) · executor *Assumed* row answered: EasySlip v2 returns `amountInSlip` on a mismatch (docs cited in the handoff) |
| F: INT-2 | n/a | no callback |
| F: INT-3 | pass | vendor results translated by `providerRejection` |
| F: INT-4 | pass | `hitSlipIp` fixed window with TTL (fails open like every public limit — accepted at Ready) |
| F: INT-5 | pass | EasySlip outside the transaction |
| R1 | pass | hold writes via `save()` (settler / repository); `ticket` by raw SQL (no audit columns — §4); classes ≤ 5 injections, files < 300 lines; 500 on 5 failed code rounds is a logged `Error` (P-3.7), not a silent fallback |
| D1 | pass | `ticketing/design.md` T③ built, code-map names, I-2 late-slip e2e; `openapi.json` regenerated; I-3 stays INV-06 (already lists the ticket slip endpoint) |
| D2 | pass | gates with exits, run proof (incl. the stray child process found and stopped), Builder's choices in bound, Assumed row answered, disclosures |

## Findings
| # | Row | Reference | Must fix / Suggest | `path:line` | Current → Updated |
|---|---|---|---|---|---|
| — | | | | | none |

## Outside the checklist (never blocks by itself)
| # | Type | What | `path:line` | Owner decision |
|---|---|---|---|---|
| 1 | `risk` | The same slip sent twice at the same moment (a double tap): the second request waits, takes the repeat path and re-tokens, so the **first** response's e-ticket link is already dead. Door codes are unchanged. Follows from P-4 as approved; no test covers the concurrent case. | `ticket-issue-writer.ts` `reissue` | accept, and T⑤ (BRIEF-146) disables the send button and keeps the last response's link · change P-4 later |
| 2 | `risk` | A hold that expires while waiting on the event lock: the builder's `clock_timestamp()` / `in_held_count` logic closes an I-2 gap, but no e2e exercises that timing (pre-handoff Suggest #8). | `ticket.sql.ts:28-36` | accept · add a test in a later brief |
| 3 | `risk` | The full backend e2e suite has not run on the branch (CI `SKIP_E2E`, "TEMP until 2026-12-14"); 24 related specs ran locally. | handoff *Gates* | run the full suite once before merge · accept |
| 4 | `risk` | Worktree in `.claude/worktrees/brief-142-298e48`, not `.worktrees/BRIEF-142` (AGENTS hard rule 7) — third brief in a row, disclosed. | handoff *Disclosures* | accept · amend the rule for this tool |
| 5 | `taste` | `parseSlip` and the 404 strings are duplicated across two controllers (pre-handoff Suggest #18). | `public-tickets.controller.ts` | — |

## Next
▶️ **Next → Claude Code** · model standard · effort low — audit PASS; ship commits this report + the final handoff as H and opens the PR.
```text
ship BRIEF-142
```
