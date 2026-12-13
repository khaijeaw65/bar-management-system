# Audit — BRIEF-151 Door staff get the check-in counter and the other event's name on a wrong-event ticket (ticketing T④b, DR-068)

| | |
|---|---|
| **Auditor** | Cowork (separate tool — the builder was Claude Code; assigned by the brief header) · **Date** 2026-12-14 |
| **Brief revision** | 1 · **Audited S** `4778957` · **Lock commit** `0d5b204` |
| **Flags** | none hard (two reads, one error-data change) · shared contract change |
| **Recommendation** | PASS |

Read by ref from the main checkout (`main`): `git diff 9917b26...4778957` (21 files; `9917b26` = BRIEF-145's merge, the seed base).

## Rows
| Row | Result | Evidence (`path:line` · test name · screenshot) |
|---|---|---|
| A1 | pass | `ticket-door-summary.e2e-spec.ts` AC 1 — `{ sold: 80, checkedIn: 73 }` · `DOOR_SUMMARY` (`ticket.sql.ts:102-105`) · run proof `{ sold 2, checkedIn 1 }` |
| A2 | pass | AC 2 — `{ 0, 0 }` · ended 13 h ago 404 `ไม่พบอีเวนต์` · unknown 404 · `abc` 400 · door window first (`ticket-door.service.ts:50-53`) |
| A3 | pass | AC 3 — no-group staff 403 · `@RequirePermissions('ticket:check_in')` |
| A4 | pass | `ticket-door.e2e-spec.ts` AC 4 (P-4 edit) — `data { eventTitle 'Jazz Night', startsAt }` read back by SQL; row unchanged |
| A5 | pass | AC 5 — two other events, the later `starts_at` wins; G inserted first so heap order cannot pass it (probe without `ORDER BY` fails — handoff) · `OTHER_EVENT_OF_CODE` `ORDER BY e.starts_at DESC, e.id DESC` |
| T1 | pass | every §6 row asserts bodies and messages, failure cases present |
| T2 | pass | lock `0d5b204` = first `test(BRIEF-151): acceptance (red)` with the P-4 edit (`Approved-by: Field (e2e-change)`); red = missing route / data. Post-lock: `7e72c9d` reorders AC 5's inserts — a strengthening, `Approved-by: Field (e2e-change)` + *Owner approvals* row 3. No `.only` / `.skip` |
| P1 | pass | protected: brief + DR-068 (seed `a8030bb`, `Approved-by: Field (decision)`) · locked `ticket-door.e2e-spec.ts` (P-4, lock trailer) · `ticketing/design.md`, `ui.md` (§9: DR-068 *Locks* lines only) |
| P2 | pass | runtime ↔ `runproof`; contract ↔ `guard`; no schema, no screen |
| P3 | pass | every file in §4, a test path or the brief's docs |
| F | n/a | no hard flag |
| R1 | pass | bound parameters, single read per call; `summary` returns the counts as read (NEST-11, review #1); `ticketWrongEvent(data)` typed by `TicketWrongEventData` in both `ErrorData` unions; log line unchanged, no event title (P-3) |
| D1 | pass | `ticketing/design.md` Staff line + *Contract additions — DR-068*; `ui.md` action row; `openapi.json` regenerated |
| D2 | pass | gates, run proof, owner approvals (3 rows), Builder's choices, disclosures |

## Findings
| # | Row | Reference | Must fix / Suggest | `path:line` | Current → Updated |
|---|---|---|---|---|---|
| — | | | | | none |

## Outside the checklist (never blocks by itself)
| # | Type | What | `path:line` | Owner decision |
|---|---|---|---|---|
| 1 | `risk` | Full backend e2e suite not run on the branch (CI `SKIP_E2E`, "TEMP until 2026-12-14"); 23 related specs ran locally. | handoff *Gates* | merge after CI runs e2e again · accept |
| 2 | `risk` | Worktree in `.claude/worktrees/brief-151-7194a8`, not `.worktrees/BRIEF-151` (AGENTS hard rule 7). | handoff *Disclosures* | accept · amend the rule for this tool |
| 3 | `taste` | No test of the `e.id` tie-break when two other events start at the same instant (review #3). | `ticket.sql.ts:81` | — |
| 4 | `taste` | `ticketing/design.md` P2 Staff line still shows the check-in body as `{ code }`; BRIEF-140 Q4 made it `{ eventId, code }` (recorded under *Contract additions — BRIEF-140 answers*, not in the P2 line). A docs-branch line can align it. | `design.md` P2 Staff | — |

## Next
▶️ **Next → Claude Code** · model standard · effort low — audit PASS; ship commits this report + the final handoff as H and opens the PR.
```text
ship BRIEF-151
```
