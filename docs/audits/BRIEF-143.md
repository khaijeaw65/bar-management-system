# Audit — BRIEF-143 Door check-in once per ticket, name / phone search and the owner's ticket report (ticketing T④)

| | |
|---|---|
| **Auditor** | Cowork (separate tool — the builder was Claude Code; assigned by the brief header) · **Date** 2026-12-13 |
| **Brief revision** | 1 · **Audited S** `8e826c8` · **Lock commit** `7b89b82` |
| **Flags** | concurrency/tx (I-1) · reads buyer data → TX-1…TX-6, SEC-1…SEC-6 |
| **Recommendation** | PASS |

Read by ref from the main checkout (`main`): `git diff 8db8192...8e826c8` (24 files; `8db8192` = BRIEF-142's merge, the seed base).

## Rows
| Row | Result | Evidence (`path:line` · test name · screenshot) |
|---|---|---|
| A1 | pass | `ticket-door.e2e-spec.ts` "AC 1" (upper-cased code, position 2 / 2, `otherUnused`) · run proof |
| A2 | pass | "AC 2" — 409 `TICKET_USED`, `checkedInByName 'แนน'`, row unchanged · run proof (`Demo พนักงาน`) |
| A3 | pass | "AC 3" `Promise.all` → `[200, 409]`, winner in `checked_in_by` · `ticket-door.service.spec.ts` asserts one write call on both paths |
| A4 | pass | "AC 4" + unit (no write on wrong event) · `CODE_IN_OTHER_EVENT` |
| A5 | pass | "AC 5" — 404 `TICKET_NOT_FOUND` · 400 ×2 (`TicketCodeSchema`) |
| A6 | pass | "AC 6" ×5 — name, phone suffix, literal wildcards incl. `\`, 50-row cap, 400 for 1 char · `SEARCH_TICKETS` with bound `$2` / `$3` and `ESCAPE` |
| A7 | pass | "AC 7" ×2 — purged phone → `null`; event ended 13 h ago → 404 after a live-event control call (Q9) · `IN_DOOR_WINDOW` |
| A8 | pass | `ticket-report.e2e-spec.ts` "AC 8" — every total, 32 buyers by `paidAt` desc, purged row `phoneLast4 null`, no 5-digit phone slice · run proof |
| A9 | pass | "AC 9" — zeros with stored capacity 50 · open · unknown · `abc` → 404 |
| A10 | pass | `ticket-door` "AC 10" (no-group 403 ×2, row unchanged) · `ticket-report` "AC 10" (Staff 403) · `route-permissions` green |
| T1 | pass | every §6 row asserts outcomes (bodies, rows, counts, orders); failure cases present |
| T2 | pass | lock `7b89b82` = first `test(BRIEF-143): acceptance (red)`; red = missing-route assertions (AC 7 got a control call before the lock so its 404 cannot pass by accident); `git diff 7b89b82 8e826c8 -- app/backend/test` empty; no `.only` / `.skip` / `xit` |
| P1 | pass | protected paths: the brief (seed `d108a37`, Ready with `Source: Field, in session`) · `ticketing/design.md` and `INVARIANTS.md` INV-18 (§9 unlock, exact row text). No locked e2e touched |
| P2 | pass | runtime ↔ `runproof`; no schema, no screen file |
| P3 | pass | outside §4: `ticket-issuer.spec.ts` — its fake implements the whole extended port; 6 inert stubs, disclosed |
| F: TX-1 | pass | two scans of one ticket → one conditional `UPDATE … WHERE checked_in_at IS NULL` (`ticket.sql.ts` `CHECK_IN`) · AC 3 |
| F: TX-2 | pass | the write is that single statement; the follow-up read for `TICKET_USED` data is safe because nothing resets `checked_in_at` (`CHECK_IN_RECORD` comment, P-2) |
| F: TX-3 | n/a | no transaction, no caught constraint |
| F: TX-4 | n/a | no external call |
| F: TX-5 | pass | a retry answers 409 with the caller's own name — approved behaviour (P-2) |
| F: TX-6 | pass | port only gained methods; BRIEF-142 callers (`ticket-issuer.spec.ts`, `e-ticket.e2e-spec.ts`) green in the 29-file widened run |
| F: SEC-1 | pass | `@RequirePermissions('ticket:check_in')` on check-in and search, `event:manage` on the report (P-1) · AC 10 |
| F: SEC-2 | pass | single venue — every event is in `ticket:check_in` scope; search limited to events ended < 12 h ago (Q9); check-in answers show only the scanned ticket's own hold |
| F: SEC-3 | n/a | no token or session change |
| F: SEC-4 | pass | revenue = sum of stored `amount` of paid holds |
| F: SEC-5 | pass | phone leaves SQL only as `right(…, 4)`; log lines carry event id + result only (run proof); a 400 carries Zod messages, never `q` (`http-exception.filter.ts:44-50`) |
| F: SEC-6 | n/a | no CORS or socket change |
| R1 | pass | raw SQL through `txHost` with bound parameters; byte-order `COLLATE "C"` for stable order; buyer list bounded by the exact paid-hold count (NEST-44); classes ≤ 2 injections, files ≤ 153 lines; controller named `TicketDoorController` (no clash with the kitchen `TicketsController`) |
| D1 | pass | `ticketing/design.md` T④ built, code map, report line; `INVARIANTS.md` INV-18 "A ticket is checked in once" → `ticket.checked_in_at`; `openapi.json` regenerated |
| D2 | pass | gates with exits, run proof (incl. the repeat-run cleanup), Builder's choices in bound, disclosures |

## Findings
| # | Row | Reference | Must fix / Suggest | `path:line` | Current → Updated |
|---|---|---|---|---|---|
| — | | | | | none |

## Outside the checklist (never blocks by itself)
| # | Type | What | `path:line` | Owner decision |
|---|---|---|---|---|
| 1 | `risk` | The full backend e2e suite has not run on the branch (CI `SKIP_E2E`, "TEMP until 2026-12-14"); 29 related specs ran locally. | handoff *Gates* | run the full suite once before merge · accept |
| 2 | `risk` | Worktree in `.claude/worktrees/brief-143-2cbb55`, not `.worktrees/BRIEF-143` (AGENTS hard rule 7) — fourth brief in a row. | handoff *Disclosures* | accept · amend the rule for this tool |
| 3 | `taste` | Two test gaps left open because they would touch the locked e2e: no assertion that the 400 omits `q`, and no mixed-case Latin name to pin `ILIKE` over `LIKE` (pre-handoff Suggests #2, #3). The code does both. | `ticket-door.e2e-spec.ts` AC 6 | — |
| 4 | `taste` | Brief §7's fixture builds `code_hash` from the code alone, so a second run on the same database hits `ticket_code_hash_key`; future run-proof SQL should salt it with the event id. Planner note for BRIEF-147. | brief §7 | — |

## Next
▶️ **Next → Claude Code** · model standard · effort low — audit PASS; ship commits this report + the final handoff as H and opens the PR.
```text
ship BRIEF-143
```
