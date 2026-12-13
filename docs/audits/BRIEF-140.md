# Audit — BRIEF-140 Ticket tables, door permission and sale settings on the event (ticketing T①)

| | |
|---|---|
| **Auditor** | Cowork (separate tool — the builder was Claude Code; assigned by the brief header) · **Date** 2026-12-13 |
| **Brief revision** | 2 · **Audited S** `766c4cc` · **Lock commit** `139757f` |
| **Flags** | none hard (new tables + permission seed, shared contract) — no flag checklist applies |
| **Recommendation** | PASS |

Read by ref from the main checkout (`main`); the brief's own diff is `git diff 1b5f72c 766c4cc` (38 files — the local `main` is behind `origin/main` @ `1b5f72c`, which the branch merged in `8e24429`, so `main...S` also shows that merge's docs).

## Rows
| Row | Result | Evidence (`path:line` · test name · screenshot) |
|---|---|---|
| A1 | pass | `tickets-schema.e2e-spec.ts` AC 1 ×2 — columns / checks / both unique keys / one trigger; `down` removes tables + permission + grants, `up` again · migration matches `schema.sql:965-996` column for column (`1764500000000-TicketingCore.ts:14-46`) |
| A2 | pass | `tickets-schema.e2e-spec.ts` AC 2 (grants on `…a0001/2/3`, each `/me/permissions` lists it) · seed `TicketingCore.ts:65-79` · run proof: staff lists 15 codes incl. `ticket:check_in` |
| A3 | pass | `events-sale-settings.e2e-spec.ts` "AC 3" — 201 body + stored six columns |
| A4 | pass | "AC 4" — stored sale values unchanged after a PATCH without sale keys · `event-sale-fields.ts` `keep()` |
| A5 | pass | "AC 5" — exact message + `data { field, minimum 72, sold 68, held 4 }`, row unchanged; 72 → 200 · check after the row lock (`event.service.ts` `saveEvent` → `verifyCapacity`, counts in a separate statement after `lockById`) |
| A6 | pass | "AC 6" — 9 bodies on POST (count unchanged) and on PATCH of a fresh all-null event (row unchanged) · rules in `event-sale-fields.ts` `verifySaleRules` / `verifyOpenHasNoSale` |
| A7 | pass (Rev 2) | "AC 7" — `GET /api/events` rows: ticketed 68 / 4, open nulls + caps 6 / 10 + 0 / 0. Rev 2 dropped the detail call (no `GET /events/:id` route) on Field's OK |
| A8 | pass | `tickets.test.ts` (P-5 schemas, P-3 codes, error data in `ApiErrorDataSchema`) · `permissions.test.ts` (30) · `iam-admin.test.ts` |
| T1 | pass | every §6 row has a test asserting the outcome (bodies, stored rows, counts), failure cases present (AC 5 refusal, AC 6 ×18) |
| T2 | pass | lock `139757f` = first `test(BRIEF-140): acceptance (red)` in `main..S`; the history rewrite kept it (`backup/BRIEF-140-pre-rewrite` shows the same lock SHA); red output = assertions (handoff *Acceptance lock*). Net post-lock change to locked files: `events-sale-settings.e2e-spec.ts` AC 7 drops the two detail calls — `baed8c2` `Approved-by: Field (e2e-change)` + *Owner approvals* row 2. No `.only` / `.skip` / `xit` |
| P1 | pass | protected paths in the diff: the 5 P-6 locked e2e files (lock trailer, row 1) · `events-sale-settings` AC 7 (row 2) · `docs/briefs/BRIEF-140-…md` Rev 2 (`f9bb9dd`, `eed9509`, `Approved-by: Field (session)`, rows 3–4) · `docs/features/ticketing/design.md` (§9 unlock: *Slices* T①, contracts row, Q-answer lines). No other protected path |
| P2 | pass | runtime code ↔ `runproof` · schema ↔ `guard` · no screen file (`app/frontend/src/mocks/events.ts` is a mock, in §4) |
| P3 | pass | every file is in §4 / a test path / the brief's docs, except `docs/lessons.md` and the brief itself — both disclosed under *Files outside the code map* |
| F | n/a | no hard flag on the brief |
| R1 | pass | `save()` on `EventEntity` for every write (`event.typeorm-repository.ts:58-99`); reads by raw SQL through `txHost`; count SQL fragments interpolate only the constants `e.id` / `$1` (no input); `readInt` throws instead of inventing 0 (CORE-02); `event.service.ts` 209 lines, 4 injections (NEST-70 / 71). See Suggest #1 on NEST-16 |
| D1 | pass | `ticketing/design.md`: T① built, `tickets.ts` code-map row, *Contract additions — BRIEF-140 answers* (Q1–Q5); `openapi.json` regenerated (`openapi:check` exit 0). No invariant touched (I-2's index row comes with BRIEF-141) |
| D2 | pass | handoff has gates with exits, run proof transcript, Builder's choices (all inside their bounds), owner approvals, disclosures (rewrite, worktree path, `SKIP_E2E`, callers affected) |

## Findings
| # | Row | Reference | Must fix / Suggest | `path:line` | Current → Updated |
|---|---|---|---|---|---|
| 1 | R1 | NEST-16 | Suggest | `event.sql.ts` `toEventView` | `{ ...toEventRecord(row), ticketCounts }` spreads a domain record into a domain view. The row → record mapping stays explicit, so no unmapped persistence field crosses; listing the fields would match NEST-16's wording exactly. Not blocking. |

`Suggest` never blocks PASS.

## Outside the checklist (never blocks by itself)
| # | Type | What | `path:line` | Owner decision |
|---|---|---|---|---|
| 1 | `risk` | The full backend e2e suite has not run on the finished branch: CI runs with `SKIP_E2E=true`, and locally only the brief's 8 files ran (plus the whole suite once by accident on the lock commit, where the 88 untouched files passed). The change touches shared reads (`IEventRepository.list` / `findById`) and the migration chain. | handoff *Gates* | fix now (one local full `test:e2e` on S before merge) · accept |
| 2 | `risk` | The brief ran in `.claude/worktrees/brief-140-c4cae0`, not `.worktrees/BRIEF-140` (AGENTS hard rule 7) — the session's worktree guard refused the standard path. Disclosed; the branch and lock are intact. | handoff *Disclosures* | accept · add to `docs/rules/audit.md` |
| 3 | `taste` | Brief-side defects found during the build, all planner-owned: AC 7 / §7 named a route that does not exist (lesson `BRIEF-140-L-1`); §5's `test:e2e -- <files>` runs the whole suite with this pnpm; §7's `pnpm seed:staff` needs arguments. The same two command patterns sit in the BRIEF-141 / 142 / 143 drafts and are fixed there before their Ready. | brief §5, §7 | — |

## Next
▶️ **Next → Claude Code** · model standard · effort low — audit PASS; ship commits this report + the final handoff as H and opens the PR.
```text
ship BRIEF-140
```
