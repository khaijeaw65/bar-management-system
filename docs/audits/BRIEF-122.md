# Audit — BRIEF-122 Owner records expenses, recurring costs and categories (expenses-pnl slice F①)

| | |
|---|---|
| **Auditor** | Cowork (separate tool — the implementer is Claude Code; assigned by the brief header *Auditor Cowork*) · **Date** 2026-12-13 |
| **Brief revision** | 3 · **Audited S** `927843a` · **Lock commit** `7da6dd7` |
| **Flags** | migration — new tables + a permission seed only (not hard) → MIG-1…MIG-4 answered; no other checklist applies |
| **Recommendation** | PASS |

Read from the main checkout on `main` (`686d236`) against `feat/BRIEF-122-finance-expenses` by ref (local ref = `origin/…` = `927843a`; `git fetch` was refused by the VM proxy, so refs are as of the last host fetch). CI on S was not re-checked from here (no network); the handoff records run 49016930082 green on `927843a`.

## Rows
| Row | Result | Evidence (`path:line` · test name · screenshot) |
|---|---|---|
| A1 | pass | `finance-schema.e2e-spec.ts` AC 1 (tables, soft-delete columns, index, 3 triggers, exactly 7 seeds; `down` removes tables + permission + grant, `up` restores); `updated-at-trigger` 34 tables; run-proof `migration:revert` / `run` |
| A2 | pass | `finance-schema` AC 2 (grant only on `…a0001`; Owner lists `finance:manage`, Manager does not); migration `1764300000000-FinanceCore.ts:15-21` |
| A3 | pass | `finance-categories` AC 3; `expense-category.typeorm-repository.ts` `listLive` |
| A4 | pass | `finance-categories` AC 4 (trimmed, `sortOrder 8`, rename, deactivate still listed, `''` / 101 chars → 400) |
| A5 | pass | `finance-categories` AC 5; `expense-category.service.ts` `verifyNotSystem` on PATCH and DELETE |
| A6 | pass | `finance-expenses` AC 6 (exact row body, no `deletedAt`); run proof POST 201 |
| A7 | pass | `finance-expenses` AC 7 (11 bodies × POST and PATCH → 400, counts / row unchanged); `finance.ts` `ExpenseAmountSchema`, `requireUsable` |
| A8 | pass | `finance-expenses` AC 8 (2 Nov manual + template A dated 11-01, P-4 order); `finance-responses.ts` `compareRows`, `finance-month.ts` `countsInMonth` |
| A9 | pass | `finance-expenses` AC 9; `ExpenseListQuerySchema` one-of refine |
| A10 | pass | `finance-expenses` AC 10 (soft delete, gone from list, 1 audit row `UPDATE`, `approved_by.to` = Owner); run proof |
| A11 | pass | `finance-expenses` AC 11 (wrong and unentitled PIN → 422 with throttle count 2; event / payroll → 409; unknown / deleted → 404; `'12'` → 400); `finance-pin.service.ts:20-41` |
| A12 | pass | `finance-recurring` AC 12; `recurring-expense.service.ts` `verifyNotPastMonth` |
| A13 | pass | `finance-recurring` AC 13 (`activeUntil` = last day of M, `ended`; again → 400; unknown / `abc` → 404) |
| A14 | pass | `finance-recurring` AC 14; `finance.sql.ts` `TEMPLATES_LIVE_SQL` (`c.deleted_at IS NULL`, `active=true` → `active_until IS NULL`) |
| A15 | pass | `finance-categories` AC 15 (`:115-159`): wrong PIN changes nothing; delete → hidden, expenses `categoryDeleted true`, open template ends today, ended one unchanged, 1 audit row |
| A16 | pass | AC 16 cases in the 3 route-family specs (Manager + Staff 403 on all 11 routes; Owner 404 on random uuid / `abc`) |
| T1 | pass | every §6 row has a test asserting the outcome (bodies, rows, audit rows, row counts), not status alone; failure cases present (AC 7, 9, 11, 12–14, 16) |
| T2 | pass | lock = first `test(BRIEF-122): acceptance (red)` in `main..927843a` = `7da6dd7` (`Approved-by: Field (e2e-change)`); red output all on assertions (handoff *Acceptance lock*); `git diff 7da6dd7 927843a` on the 8 locked specs: empty; no `.skip` / `.only` / `xit` in `test/finance-*` |
| P1 | pass | protected paths in the diff: `docs/schema.sql` (exactly the §9 4 lines), `docs/erd.html` (regenerated, `gen_erd.py`), `docs/features/expenses-pnl/design.md` (§9: F① row + PIN 422; the *Slices* block and `requirements.md` *Briefs* row are Field's 2026-12-11 planning edits the brief's *Depends on* says ride in the seed — disclosed), `docs/briefs/BRIEF-122…` (Rev 2 / Rev 3, *Owner approvals* rows), 4 locked e2e files (`7da6dd7`, e2e-change row) |
| P2 | pass | runtime code ↔ `runproof` (done) · schema + contracts ↔ `guard` (§9) · no screen files, `ui` off |
| P3 | pass | every path in `git diff --name-only main...927843a` is in §4 / §9 / a test path / the brief's docs, or listed under handoff *Files outside the code map* (helper files inside `modules/finance/**`, planning edits) |
| F: MIG-1 | pass | additive (3 new tables, 1 index, 3 triggers, seed rows, 1 permission + grant); `down` drops the tables and removes the grant + permission (`FinanceCore.ts:93-105`); not yet merged, so no edit-after-merge question |
| F: MIG-2 | n/a | no existing table gains a column; no existing row changes |
| F: MIG-3 | pass | live code reads none of the new tables; the new permission only widens the Owner policy |
| F: MIG-4 | n/a | no type or precision change on existing columns |
| R1 | pass | no `as any` / `as unknown as` / `@ts-ignore` / silent catch / `?? ''` in the diff (CORE-01, CORE-02); audited entities written with `save()` (repositories `:45-60`); every finance file ≤ 124 lines (NEST-70); list reads bounded at 500 (NEST-44); row locks inside `@Transactional()` (NEST-52); domain errors mapped to `DomainException` outside the transaction (NEST-14) |
| D1 | pass | `design.md` *Slices* F① ✅ built and P2 `PIN_INVALID 422` (§9 unlock); `schema.sql` + `erd.html` + `openapi.json` regenerated; no `INVARIANTS.md` row touched (I-1 is F②'s) |
| D2 | pass | handoff has gates with exits (local unit timeouts under host load disclosed, CI on S named as unit evidence; e2e full run + rerun at the merge commit), run proof transcript, *Builder's choices* inside their bounds, disclosures, *Owner approvals*, the `--no-verify` push with the owner's instruction, Work commit + CI run line |

## Findings
| # | Row | Reference | Must fix / Suggest | `path:line` | Current → Updated |
|---|---|---|---|---|---|
| 1 | R1 | NEST-44 | Suggest | `app/backend/src/modules/finance/infrastructure/persistence/finance.sql.ts` `TEMPLATES_STARTED_BY_SQL` | `WHERE r.active_from <= $1 … ORDER BY r.created_at DESC LIMIT 500`, filtered in the service → also `AND (r.active_until IS NULL OR r.active_until >= $2)` with the month's first day, so the 500 cap only ever cuts templates that count in the month (the service filter can stay) |

`Suggest` never blocks PASS.

## Outside the checklist (never blocks by itself)
| # | Type | What | `path:line` | Owner decision |
|---|---|---|---|---|
| 1 | `taste` | A whitespace-only `note` is stored and listed as `label: ''` rather than `null` (handoff *Questions*). P-5 does not say. F④ sends `null` for an empty field, so the screens never produce it. | `app/packages/contracts/src/schemas/finance.ts` `ExpenseWriteSchema.note` | — |
| 2 | `taste` | Two concurrent category creates can take the same `sort_order` (no unique index; P-4 has no rule). Ordering then falls back to name. | `expense-category.typeorm-repository.ts:68-69` | — |
| 3 | `risk` | No index on `expense(category_id)` / `recurring_expense(category_id)`; P-1 kept to the schema file. Harmless at bar scale; F② (`/pnl` expense totals by category) is where it would show. | `FinanceCore.ts` | accept now · add in F② (BRIEF-123) with a schema line |

## Next
▶️ **Next → Claude Code** · model **standard** · effort **low** — PASS; commit this report and the final handoff as H, open the PR

```text
ship BRIEF-122
```
