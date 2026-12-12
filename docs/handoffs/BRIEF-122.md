# Handoff — BRIEF-122 Owner records expenses, recurring costs and categories (expenses-pnl slice F①)

| | |
|---|---|
| **Implementer** | kj (Claude Code, Opus 5.5) · **Brief revision** 3 · **Date** 2026-12-12 |
| **Branch** | `feat/BRIEF-122-finance-expenses` (worktree `.worktrees/BRIEF-122`) |
| **Status** | Audit PASS |

> Committed as S. After the push, append **Work commit** and **CI run** below (uncommitted — they land in the ship commit H).

## Gates
All through `scripts/field-kit/run.sh` from the worktree (logs in `app/backend/.field-kit/logs/` for backend runs, `.field-kit/logs/` for the root ones). Backend e2e runs on its own database `bar_test_brief122` (dropped `WITH (FORCE)` before the full run), because this branch adds a migration (lesson: shared `bar_test`). Redis DB 0 is shared with the other worktrees; no other worktree's vitest was running when the full e2e started. CI skips e2e (`SKIP_E2E=true` until 2026-12-14), so these local runs are the e2e evidence.

`origin/main` moved during the build (BRIEF-128, #198). I merged it at `1bf0631`. The only conflict was the stub list in `app/backend/scripts/create-openapi-document.ts`, where both sides add providers, so I kept both. Main changed no migration, permission or test-setup file (only `contracts/src/schemas/shift*`). The host was overloaded during the runs (load average 16–20 on 10 cores, from non-test desktop apps), and CPU-bound specs hit their timeouts. Every such failure is listed below with its rerun.

| Gate | Command | Exit | Result |
|---|---|---|---|
| Contracts lint / typecheck / test | `pnpm --filter @bar/contracts lint` · `typecheck` · `test` | 0 | 24 files / 306 passed (`g-c-*.log`); after the merge 24 / 309 passed (`m-contracts-test.log`) |
| Backend lint | `pnpm --filter @bar/backend lint` (oxlint + `check-class-files.mjs`) | 0 | `be-lint.log` at `37e88df`; `m-b-lint.log` at `1bf0631` |
| Backend typecheck | `pnpm --filter @bar/backend typecheck` | 0 | `be-typecheck.log` at `37e88df`; `m-b-typecheck.log` at `1bf0631` |
| Backend unit | `pnpm --filter @bar/backend test` | 0 | 146 files / 785 passed (`g-b-test.log` at `6a52fd7`); finance unit after the review fix 6 files / 22 passed (`unit-fin.log` at `37e88df`). Full run at the merge commit `1bf0631`: 148 files / 785 passed, 9 failed, all 5 s timeouts in CPU-bound specs this branch does not touch (`pin-hasher`, `staff-pin`, `reservation-payment`, `reservation-slip`, `transform-response`, `health`, `order.service`, `expo-push-sender`, `data-source`; `m-b-unit.log`). Rerun of those 9 files: 7 still timed out under the same load (`m-b-unit-rerun.log`). **Not green locally.** CI on S runs the full unit suite on a clean runner and is the evidence for this row. |
| Backend e2e (full) | `PGDATABASE_TEST=bar_test_brief122 pnpm --filter @bar/backend test:e2e` | 1 → 0 | Full run at `37e88df`: 87 files / 631 passed, 2 failed, neither a finance file nor a file this branch touched (`g-b-e2e.log`): `auth.e2e-spec.ts` › *revokes only the logged-out session* (expected 302, got 404: the macOS wrong-server port collision, lesson) and `stock-loss-flags.e2e-spec.ts` AC 1 (30 s timeout under host load). Rerun once at the merge commit `1bf0631`: those 2 files plus the 4 finance e2e files, 6 files / 28 passed, exit 0 (`e2e-rerun.log`). |
| OpenAPI | `pnpm --filter @bar/backend openapi:check` | 0 | no diff (`openapi-check.log` at `d2eb68f`; `m-b-openapi.log` at `1bf0631`) |
| Frontend typecheck / test | `pnpm --filter @bar/frontend typecheck` · `test` | 0 | 122 files / 591 passed (`g-f-*.log`); typecheck after the merge `m-f-typecheck.log` |
| Mobile typecheck | `pnpm --filter @bar/mobile typecheck` | 0 | `g-m-type.log`; `m-mobile-typecheck.log` at `1bf0631` |
| Lock check (local) | `bash scripts/field-kit/check-lock.sh` | 0 | "BRIEF-122 locked at 7da6dd7 (13 files incl. runner config)" |
| Decisions check (local) | `bash scripts/field-kit/check-decisions.sh` | 0 | pass |

**`--no-verify` used once, for the push of S, on the owner's instruction (KJ, session, 2026-12-13: "skip e2e and push let ci test").** The pre-push hook's `@bar/backend#test` failed with the same CPU-bound 5 s timeouts listed in the Backend unit row (load average 40–55 on 10 cores during the hook), so CI on S is the unit evidence. No other push skipped the hook. Earlier, one push was rejected by the pre-push hook, because the Rev 3 brief commit sat in the same push as the lock and its subject is neither the seed nor the lock. I pushed it in two parts instead: docs commits first (docs-only, gates skipped), then the lock alone (gates skipped by design).

## Acceptance lock
Lock commit `7da6dd7` (`Approved-by: Field (e2e-change)`), pushed right after Step 0. CI run on it: https://github.com/khaijeaw65/bar-management-system/actions/runs/48996143613. The `lock` job passed; `checks` failed by design, because `iam-seed.e2e-spec.ts` compares against `'finance:manage'` before Step 1 added it to `PERMISSION_CODES`. Red output, all 21 new-behaviour cases on assertions (`.field-kit/proof/step0-e2e-red.log`):
```text
14 × AssertionError: expense_category exists (FinanceCore migrated)       (categories / expenses / recurring specs)
 2 × AssertionError: FinanceCore1764300000000 is registered in migrations.ts   (finance-schema down/up · updated-at-trigger AC-5)
AssertionError: expected [] to deeply equal [ 'expense', 'expense_category', …(1) ]   (finance-schema AC 1)
AssertionError: expected [] to deeply equal [ { …(2) } ]                     (finance-schema AC 2 grant)
AssertionError: expected [ …(31) ] to deeply equal [ …(34) ]                 (updated-at-trigger: 31 → 34 triggered tables)
AssertionError: expected 404 to be 200 / 404 to be 201                      (route checks)
```
Already true before the build: the iam-seed, iam-guard and iam-staff cases (39 passing in those files and the untouched cases of updated-at-trigger). `finance:manage` was not yet in `PERMISSION_CODES`, so the counts and filters still matched. AC 2 itself is carried by `finance-schema.e2e-spec.ts`, which was red. The first red run hit 14 `QueryFailedError: relation "expense_category" does not exist` from the specs' `categoryId()` lookup. Before the lock, that helper now asserts the table exists first, so every case is red on an assertion.

## Owner approvals
| Trailer | Commit | What the owner OK'd (file + change) | Date |
|---|---|---|---|
| (in seed) | `2d869cf` | Brief Rev 2: brief check gaps 1–3. Permission count 28 → 29, with `finance:manage` and its catalog row placed after `shift` (BRIEF-117 merged after the Dry Run). Read list `schema.sql` line numbers. §5 *In flight* text. Field OK'd in this session ("OK, apply Rev 2") before seeding. | 2026-12-12 |
| `Approved-by: Field (session)` | `04f1fad` | Brief Rev 3: P-8 also names the `FinanceCore` entry in `updated-at-trigger.e2e-spec.ts`'s down/up chain. `UpdatedAtTrigger.down` drops `set_updated_at()` without CASCADE (`1762500000000-UpdatedAtTrigger.ts:16`); BRIEF-117 precedent `417cba7`. | 2026-12-12 |
| `Approved-by: Field (e2e-change)` | `7da6dd7` | The P-8 locked-e2e edits plus the Rev 3 one. `updated-at-trigger.e2e-spec.ts`: `TRIGGERED_TABLES` gains `expense_category`, `expense`, `recurring_expense`; AC-5 reverts `FinanceCore` (found through the registry) first and restores it last. `iam-seed.e2e-spec.ts:55`: the manager expectation also filters out `finance:manage`. `iam-guard.e2e-spec.ts:186` and `iam-staff.e2e-spec.ts:419`: `toHaveLength(28)` → `toHaveLength(PERMISSION_CODES.length)`, plus the `@bar/contracts` import. Same commit as the 4 new specs. | 2026-12-12 |

## Pre-handoff review
subagent · sonnet (fresh context, reviews.md §5 CODE-1…4, on `git diff origin/main...HEAD` at `6a52fd7`) · 0 Must · 3 Should, 2 fixed in `37e88df`, 1 disclosed · 8 Notes, 1 acted on, the rest disclosed below · 2026-12-12. The 2 fixes: (1) `ExpenseCategoryService.requireUsable` now takes a row lock (`lockLiveById`) inside the caller's transaction, so a concurrent deactivate or delete cannot slip between the category check and the expense / template write. (2) `RecurringExpenseService.create` reads today and checks the past-month rule before opening the transaction; the insert runs in a private `@Transactional insertTemplate`, as `end` does. Note acted on: a unit case for `PIN_LOCKED` 429 (a locked caller gets no PIN lookup). The Should disclosed: the planning edits to `requirements.md` and the `design.md` *Slices* block are in the diff; see *Files outside the code map*.

## Brief check
pass · 2026-12-12 (execute §1b) — gaps found: 4. Gaps 1–3 (stale after BRIEF-117 merged as #194: permission count / placement, Read list line numbers, §5 *In flight*) were closed in session as brief Rev 2, in the seed. Gap 4 (the trigger spec's down/up chain needs `FinanceCore`) was found at Step 0 before the lock and closed in session as Rev 3 + e2e-change. `check-brief.sh` passed. Gate baseline on `main`: CI green on `ad746fd` (https://github.com/khaijeaw65/bar-management-system/actions/runs/48982323528).

## Builder's choices
| Item | Chosen | Why (inside the bound) |
|---|---|---|
| File split inside `modules/finance/**` | Besides the §4 files: `application/finance-service.types.ts` (delete input, approval), `finance-errors.ts` (domain error → `DomainException`), `finance-audit.ts` (the P-6 audit row), `finance-responses.ts` (row mappers + P-4 month ordering), `infrastructure/http/finance-openapi.ts` (the 422 response decorator) | Keeps each class file to its class (NEST-18) and every file ≤ 124 lines. Shared by 2 services each. The 3 application services stay as in §4. No new exports. |
| Where the counts-in-month rule runs | In `finance-month.ts` (`countsInMonth`); the SQL reads templates that started by the month's last day, and the service filters | One home for the P-4 rule, unit-tested; the SQL only narrows. |
| Soft-delete time | The time the PIN was accepted (`FinancePinService.approve` returns `{ approvedBy, approvedAt }`); the same instant goes to `deleted_at` and the audit row's `deleted_at.to` | Keeps the row and its audit row equal, without a 6th injection. |
| Unit-test structure | `*.spec.ts` beside each file: in-memory category repository; prototype doubles (`fakeOf`, no casts) for the rest | Follows `reorder.service.spec.ts`. |
| Swagger text | `event-categories.controller.ts` style; every delete documents 404 / 409 / 422 / 429 in its description, and 422 as a response | — |
| List limit | `FINANCE_LIST_LIMIT = 500` on every list read (NEST-44); P-4 says no paging | A month or a category is tens of rows. |

## Questions the brief did not answer
- The trigger spec's down/up chain (gap 4 above) was answered by Field at Step 0 (Rev 3).
- Category check order on `PATCH /expenses/:id`: P-4 lists body parse → id → state, but says nothing about where the "usable category" 400 sits. I run it after 404 / 409, because it needs the database. No AC tells them apart.
- A whitespace-only `note` trims to `''` and is stored and listed as `label: ''`, not `null`. P-5 says trimmed, ≤ 500, nullable, and nothing about blank. F④ can send `null` for an empty field. Raise it if `''` should become `null`.

## Read beyond the Read list
- `test/purchasing-schema.e2e-spec.ts`, `purchasing-suppliers.e2e-spec.ts`, `void-comp.e2e-spec.ts:55-75`, `updated-at-trigger.e2e-spec.ts:215-262`: the setup the §6 plan says to mirror, and the down/up chain (gap 4).
- `modules/shift/application/shift-check.service.ts`, `shift-payment-check.entity.ts`: the newest soft-delete + audit pattern.
- `modules/purchasing/application/reorder.service.spec.ts:22-25`: the cast-free test-double pattern.
- `common/business-date.ts`, `common/persistence/row-values.ts`, `common/openapi/api-enveloped.ts`, `common/filters/http-exception/http-exception.filter.ts` (ZodError → 400): helpers the P items rely on.
- `docs/features/expenses-pnl/ui.md` action rows (in the Read list) and `scripts/schema/gen_erd.py -h` (needs `--date` / `--iso`).

## Run proof
An isolated stack so it shares nothing with the other worktrees: Postgres from `infra/docker-compose.yml` (already up), a fresh database `bar_runproof122`, its own Redis container `redis122` on port 6422, and the API on port 3122. The env overrides were `PGDATABASE` / `REDIS_URL` / `PORT`; `NODE_ENV=local` came from `.env`, so demo login was on. The brief's §7 uses `bar` / `3011`; I changed only the host and port, the steps are the same. Ran `pnpm migration:run` and `pnpm seed:venue`. `seed:staff` needs `--line-user-id`, and demo login provisions the Owner itself, so I skipped it. `GET /api/health` → 200. Transcript: `.field-kit/proof/runproof.txt`.

| Command | Expected | Got |
|---|---|---|
| categories | 7 rows | 200 · 7 rows, `วัตถุดิบไม่นับสต็อก` the only system one |
| POST expense | 201, `source "manual"` | 201 `{ source: "manual", amount: "2800.00", incurredOn: "2026-11-30", label: "ค่าน้ำ พ.ย." }` |
| POST recurring | 201, `status "upcoming"` | 201 `{ activeFrom: "2027-01-01", activeUntil: null, status: "upcoming" }` |
| GET `?month=2026-11` | the ฿2,800.00 row | 200 · that one row (the 2027-01 template does not count in Nov) |
| DELETE with `0000` → set PIN → DELETE with `1234` | 422 `PIN_INVALID`; then 200 and the row gone | 422 `PIN_INVALID` · `PUT /me/pin` 200 · DELETE 200 `{ ok: true }` · `GET ?month=2026-11` → `[]`; `audit_log`: `expense · UPDATE · { deleted_at: { from: null, to: … }, approved_by: { from: null, to: <owner id> } }` |

Migration round trip (NEST-54) on the same database: `migration:revert` dropped the 3 tables and the `finance` permission; `migration:run` brought back 7 categories (`rp-revert.log`, `rp-rerun.log`). `finance-schema.e2e-spec.ts` AC 1 also runs down → up. The dev server I started was stopped afterwards; `redis122` and `bar_runproof122` are throwaway.

## AC check
| AC | Met? | Evidence (test / step) | Screenshot *(screen ACs — mandatory)* |
|---|---|---|---|
| 1 | ✅ | `finance-schema.e2e-spec.ts` AC 1 ×2 (tables + soft-delete columns, index, 3 triggers, exactly 7 seeds; down → gone incl. permission + grant, up → back); `updated-at-trigger` 34 tables; run-proof revert / run | n/a (no screen) |
| 2 | ✅ | `finance-schema` AC 2 (grant only on `…a0001`; Owner lists it, Manager does not); `iam-seed` manager filter | n/a |
| 3 | ✅ | `finance-categories` AC 3; run proof | n/a |
| 4 | ✅ | `finance-categories` AC 4 (trim, sortOrder 8, rename, deactivate still listed, '' / 101 chars → 400) | n/a |
| 5 | ✅ | `finance-categories` AC 5 (PATCH name / isActive and DELETE → 409, row unchanged) | n/a |
| 6 | ✅ | `finance-expenses` AC 6 (exact body, no `deletedAt`); run proof | n/a |
| 7 | ✅ | `finance-expenses` AC 7 (11 bodies × POST and PATCH → 400, count and row unchanged) | n/a |
| 8 | ✅ | `finance-expenses` AC 8 (2 Nov manual + template A dated 11-01, order, exact recurring row) | n/a |
| 9 | ✅ | `finance-expenses` AC 9 (category rows across months, no recurring; both / neither / bad month → 400) | n/a |
| 10 | ✅ | `finance-expenses` AC 10 (soft delete, gone from list, 1 audit row with `approved_by.to` = Owner); run proof | n/a |
| 11 | ✅ | `finance-expenses` AC 11 (wrong + unentitled PIN 422 with throttle count 2, event / payroll 409, unknown / deleted 404, `'12'` 400) | n/a |
| 12 | ✅ | `finance-recurring` AC 12 (M+1 upcoming, M active, M−1 / 0.00 / '' / system → 400); run proof | n/a |
| 13 | ✅ | `finance-recurring` AC 13 (end → last day of M, again 400, unknown / `abc` 404) | n/a |
| 14 | ✅ | `finance-recurring` AC 14 (deleted-category template hidden, order, filter, `active=yes` 400) | n/a |
| 15 | ✅ | `finance-categories` AC 15 (wrong PIN changes nothing; delete → hidden, expenses `categoryDeleted true`, open template ends today, ended one unchanged, 1 audit row) | n/a |
| 16 | ✅ | AC 16 cases in the 3 route-family specs (Manager + Staff 403 on all 11 routes; Owner 404 on random uuid / `abc`) | n/a |

## Disclosures
- **Spec vs reality gaps:** The P2 *Errors* line said `PIN_INVALID 403`; per P-3 it is 422 and `design.md` is fixed (unlocked in §9). Gap 4 above (trigger down/up chain).
- **Compromises:** (1) Soft-delete `deleted_at` is the app clock at PIN approval, not SQL `NOW()`; it is the same instant as the audit row. (2) A whitespace-only note is stored as `''` (see *Questions*). (3) Concurrent category creates can share a `sort_order`: there is no unique index, and P-4 has no rule. (4) Every list read stops at 500 rows (NEST-44). Past 500 templates ever created, older still-counting templates would drop off a month list. Unreachable at bar scale; F② could push the `active_until` filter into SQL. (5) Today follows P-7 exactly (`businessDate(now, businessDayCutoff)`). Order / payment / shift also apply the previous-cut-off grace right after a cut-off change; F② / F③ should share one helper.
- **Callers affected:** none outside the module. No shared service, repository or transaction boundary changed. `staff-session.ts` gained the finance cleanup; the full e2e run covers every caller.
- **Files outside the code map** (brief §4 / §9) — each with why:
  - `docs/features/expenses-pnl/requirements.md` (*Briefs* row) and the `design.md` *Slices* block (F①–F⑤ table): Field's planning edits of 2026-12-11. The brief's *Depends on* says they "ride in the seed commit"; they are in `2d869cf`, unchanged.
  - The helper files listed under *Builder's choices*, inside `modules/finance/**`.
  - `docs/briefs/BRIEF-122-finance-expenses.md` Rev 2 / Rev 3 (owner-approved, above).
- **Out-of-scope defects found:** none. Noted for later: there is no index on `expense(category_id)` / `recurring_expense(category_id)`. P-1 forbids additions beyond the schema file; F② may want them.
- **Living docs updated / env keys / migrations to run:** `docs/schema.sql` (+2 × 2 columns), `docs/erd.html` (regenerated: `gen_erd.py --date "12 Dec 2026" --iso 2026-12-12`), `docs/api/openapi.json` (regenerated), `design.md` (F① built, PIN 422). Migration to run: `FinanceCore1764300000000`. No env keys.

**Work commit:** 927843a · **CI run:** https://github.com/khaijeaw65/bar-management-system/actions/runs/49016930082 (green: lint, typecheck and the full unit suite on a clean runner; e2e skipped in CI by `SKIP_E2E=true`, local e2e evidence above)
