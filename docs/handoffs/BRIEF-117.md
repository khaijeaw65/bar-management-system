# Handoff — BRIEF-117 Shift open → check → close → review (shift-cash-close slice S①)

| | |
|---|---|
| **Implementer** | kj (Claude Code, Opus 5.5) · **Brief revision** 3 · **Date** 2026-12-12 |
| **Branch** | `feat/BRIEF-117-shift-core` (worktree `.worktrees/BRIEF-117`) |
| **Status** | Audit PASS |

> Committed as S. After the push, append **Work commit** and **CI run** below (uncommitted — they land in the ship commit H).

**Work commit:** `6a2cb05` · **CI run:** https://github.com/khaijeaw65/bar-management-system/actions/runs/48974184052 (green after re-running the failed `checks` job: attempt 1 timed out at 15 s on `app/frontend/.../PoliciesScreen.test.tsx` AC-1, outside the diff — 909 ms locally; the earlier S `4698f97` also failed the decisions trailer check, fixed by the seed reword)

## Gates
All through `scripts/field-kit/run.sh` from the worktree root; logs in `.field-kit/logs/`. Backend e2e on its own DB `bar_test_brief117` and a throwaway Redis (`redis117`, port 6417), run alone. CI skips e2e, so these local runs are the e2e evidence.

| Gate | Command | Exit | Result |
|---|---|---|---|
| Contracts lint / typecheck / test / build | `pnpm --filter @bar/contracts lint` · `typecheck` · `test` · `build` | 0 | 23 files / 293 passed (`g-contracts-*.log`, after the merge of `origin/main`) |
| Backend lint | `pnpm --filter @bar/backend lint` (oxlint + `check-class-files.mjs`) | 0 | `be-lint.log` at `222473b` |
| Backend typecheck | `pnpm --filter @bar/backend typecheck` | 0 | `be-typecheck.log` at `222473b` |
| Backend unit | `pnpm --filter @bar/backend test` | 0 | 138 files / 757 passed (`be-unit.log` at `222473b`) |
| Backend e2e (full) | `REDIS_URL=redis://127.0.0.1:6417 PGDATABASE_TEST=bar_test_brief117 pnpm --filter @bar/backend test:e2e` | 0 | 82 files / 611 passed (`g-backend-e2e.log` at `417cba7`, fresh DB) |
| Backend e2e after the review fix | same env · `test/shift.e2e-spec.ts test/updated-at-trigger.e2e-spec.ts test/iam-guard.e2e-spec.ts test/iam-staff.e2e-spec.ts` | 0 | 4 files / 57 passed (`e2e-shift-final.log` at `222473b`; the fix touched `modules/shift/application/*` and `shift.sql.ts` only) |
| OpenAPI | `pnpm --filter @bar/backend openapi:check` | 0 | no diff (`openapi-final.log` at `222473b`) |
| Frontend typecheck | `pnpm --filter @bar/frontend typecheck` | 0 | `g-frontend-typecheck.log` |
| Mobile typecheck | `pnpm --filter @bar/mobile typecheck` | 0 | `g-mobile-typecheck.log` |
| Lock check (local) | `bash scripts/field-kit/check-lock.sh` | 0 | "locked at bbc3b44 (6 files incl. runner config)" |

Earlier red runs in this session, all explained:
1. Full e2e at the merge commit: 188 failures in 45 files. Cause: the locked `updated-at-trigger` AC-5 reverts every migration down to `UpdatedAtTrigger`. Dropping `set_updated_at` failed on the two new shift triggers, which left the DB half-reverted (IAM tables gone). Every later spec then failed. Fixed by the approved e2e-change `417cba7`; the DB was dropped and rebuilt.
2. With that spec excluded: 597 passed / 2 failed — `iam-guard` AC-7 and `iam-staff` AC-9 hardcode the permission counts. Fixed in the same approved commit.
3. The first force-push: the pre-push hook (turbo typecheck + unit) failed. Its output was cut off; it overlapped the review-fix edits in the working tree, at host load ~52. The re-push after committing the fix passed: 9/9 turbo tasks (`push.log`).

`--no-verify` not used.

## Acceptance lock
Lock commit `bbc3b44` (originally `f6bee85`, then `4151d9a`; pushed right after Step 0; its SHA changed with the history rewrite under *Owner approvals*; same tree). CI run on the original lock: https://github.com/khaijeaw65/bar-management-system/actions/runs/48968849614. Its `lock` job failed because the Rev 3 brief commit had no `(session)` trailer, now fixed. Red output, all assertions (`.field-kit/logs/step0-red.log`; copy at `../../.field-kit/state/BRIEF-117-step0-red.log`):
```text
19 failed: AC 1 · AC 2 · AC 4–5 … → Error: expected 201 "Created", got 404 "Not Found" (and 200 / 409 → 404)
AC 2 race → AssertionError: expected [ 404, 404 ] to deeply equal [ 201, 409 ]
AC 14 → AssertionError: expected 404 to be 403
AC 15 → the deposit fixtures ran clean; first failure at openShift: expected 201, got 404
```
Already true before the build: none.

## Owner approvals
| Trailer | Commit | What the owner OK'd (file + change) | Date |
|---|---|---|---|
| `Approved-by: Field (session)` | `158c9f8` | Brief Rev 3: `POST /shifts/:id/review` returns `Shift` (P-1 line). OK given in this session at Step 0. The trailer was missing on the first commit (`cee6e2f`). Field chose "reword + force-push": message only, same tree. Rewritten with `git filter-branch --msg-filter` over BRIEF-117's own commits; `main`'s commits are untouched, and the merge's second parent stays `eefea4d`. Pushed with `--force-with-lease` (`f6bee85...222473b`). | 2026-12-12 |
| `Approved-by: Field (decision)` | `93c84bc` | Seed commit carrying DR-059 with its Decision (Approved A, Field, 18:12). CI's `check-decisions.sh` failed on S `4698f97`: the seed (`0e1a8d6`) had no trailer (BRIEF-114 precedent `011c6cd`). Field OK'd a second message-only reword (same tree, BRIEF-117 commits only, `main` untouched). Pushed with `--force-with-lease` (`4698f97...` new S). | 2026-12-12 |
| `Approved-by: Field (e2e-change)` | `417cba7` | `test/iam-guard.e2e-spec.ts:181` 25→26 · `:186` 27→28 · `test/iam-staff.e2e-spec.ts:419` 27→28 · `test/updated-at-trigger.e2e-spec.ts`: `shift`, `shift_payment_check` added to `TRIGGERED_TABLES`, titles 29→31, AC-5 reverts `ShiftCore` first and restores it last. Field approved the exact edit command in session; the diff is kept at `../../.field-kit/state/kj-BRIEF-117-e2e-change.diff`. Same kind of edit as BRIEF-091 `48457b9` and BRIEF-093 `4533394`. | 2026-12-12 |

Brief Rev 2 (gap 1) is in the seed commit `93c84bc`, approved by Field in this session before seeding.

All SHAs in this handoff are post-rewrite. Pre-rewrite → now: lock `f6bee85` → `bbc3b44` · Rev 3 `cee6e2f` → `158c9f8` · e2e-change `3e81f06` → `417cba7` · review fix `3700ade` → `222473b` · first S `4698f97` (CI red: decisions trailer + a 15 s `PoliciesScreen.test.tsx` timeout outside the diff; that file passes locally 10/10, `fe-policies.log`).

## Pre-handoff review
subagent · sonnet (fresh context, reviews.md §5 CODE-1…4 + audit rows A T P F U R) · 1 Must fixed (`222473b`: NEST-11 — public `open`, `check`, `current`, `detail`, `list` carried an inline `if` or built objects inline; moved into private helpers) · 9 Suggest: 3 fixed in `222473b` (the `shift.unclassified_payment` warn now logs after commit from `close()`, not inside the transaction or on every poll; bucket lookup is a `Map<PaymentConfirmedVia, Bucket>` instead of `in` on a record; the list SQL has a `LIMIT 500` cap), 6 left as written and disclosed below · 2026-12-12

## Brief check
pass · 2026-12-12 (execute §1b) — gaps found: 2 · closed in session. Rev 2: AC 7's `audit_log` row is written through `AuditLogService.record`, because `AuditSubscriber` only stamps `created_by` / `updated_by` (`audit.subscriber.ts:32-45`); `ShiftModule` provides `AuditLogService`. Rev 3 (found while writing Step 0): review returns `Shift`. A third gap surfaced later, in the gates: three locked e2e specs hardcode permission and trigger counts. It was closed by the e2e-change above, and the Dry Run should list these specs for every brief that adds a permission or an `updated_at` table. Gate baseline on `main`: green (CI run 48965078421 on `11ef078`).

## Builder's choices
| Item | Chosen | Why (inside the bound) |
|---|---|---|
| Service split | `ShiftService` (open, close, review) · `ShiftCheckService` (tick / un-tick) · `ShiftReadService` (current, `:id`, list) | One service would need 6 injections (NEST-71 caps at 5); the split also keeps each file well under NEST-70 |
| Helper files | `shift-money.ts` (P-3 rules as pure functions) · `shift-presenter.ts` · application `shift.types.ts` · `shift-row.mapper.ts` · `shift.sql.ts` · `shifts.openapi.ts` | NEST-18: a class file holds only its class |
| `window_start` | computed in SQL on every shift read (`COALESCE(max(prev.closed_at) WHERE prev.closed_at <= s.opened_at, s.opened_at)`) | P-3, with no stored column (no schema change) and no query per row in the list |
| History filter | `business_date` in `[from, to]`, newest `opened_at` first | `from` / `to` are dates (P-1), and `idx_shift_business_date` exists |
| Hand-confirmed order | `paid_at` ascending, then `id` | Stable; matches the close-flow reading order |
| Close response list | closed-shift rule (manual, any status), from the single close read | the close answer equals a later `GET /shifts/:id`; totals stay completed-only (P-3) |
| 92-day check | inclusive days, as `reports.ts` `checkPeriod` | same rule the owner already sees on reports |
| Audit row on un-tick | `entity 'shift_payment_check'`, `changedFields { deletedAt, deletedBy }` | DR-059 A + Rev 2 |
| e2e fixtures | settable `TestClock`, payment rows by SQL on `C1`–`C5` visits, deposit helpers copied locally on `T1`/`T2`; AC 3 sits after AC 8 in the file (it needs no open shift); AC 15 arrives both bookings before opening the shift | §6 Builder's choice row; the order kept the deposit fixtures exercised in the red run |
| OpenAPI script | stubs all three shift services | the controller injects three services (brief said "`ShiftService` stub") |

## Questions the brief did not answer
- Review response shape → asked, Rev 3.
- `AuditSubscriber` does not write `audit_log` (DR-059 text says it does) → asked, Rev 2. DR-059 *Option A, Under the hood 2* still says "`AuditSubscriber` writes the `UPDATE` audit row". Cowork may want to correct the DR wording.
- The three locked specs with hardcoded counts were not in the brief or the Dry Run → asked, e2e-change.
- §7 says `GET /api/menu`; the route is `GET /api/menu/items`.

## Read beyond the Read list
- `common/audit/audit-log.service.ts`, `providers/database/subscribers/audit.subscriber.ts` — to place AC 7's audit row (gap 1).
- `test/updated-at-trigger.e2e-spec.ts`, `test/iam-guard.e2e-spec.ts`, `test/iam-staff.e2e-spec.ts`, `scripts/field-kit/check-lock.sh` — the red gates.
- `docs/handoffs/BRIEF-113.md` — handoff form.

## Run proof
Own DB `bar_brief117`, API `dist/main.js` on `:3117` from this worktree; migrations run, `seed:venue`, `seed:menu`, PromptPay set by SQL; `/api/health` 200 `{"db":"up"}`. Raw output: `.field-kit/proof/runproof-BRIEF-117.txt`.
- Pass 1 (manager): open → 201. `GET /shifts/current` → zero summary, open tabs C1 C2. Close → 200, snapshot row all zeros. Owner review → 200. List → 1 item. The money steps were skipped because my script looked the variant up under `/api/menu` (404).
- Pass 2: open → 201 with `windowStart` = pass 1's `closed_at` (contiguous). Order + cash checkout → `completed / cash / 240.00`. Second seat: promptpay → `mark-paid {via: manual, reason: direct_transfer}` → completed. `GET /shifts/current` → `transferManual 240.00 · cash 240.00 · total 480.00 · manualCount 1 · manualUnchecked 1`, one hand-confirmed item. Tick → 200, `manualUnchecked 0`. Close → 200. Row: `0.00 | 240.00 | 240.00 | 1 | 0 | closed_at`. Owner review `{note: ok}` → 200, `reviewedByName "Demo เจ้าของ"`. `GET /shifts?from=2026-12-12&to=2026-12-12` → 2 items, newest first.
- API stopped; port 3117 free.

## AC check
| AC | Met? | Evidence (test / step) | Screenshot *(screen ACs — mandatory)* |
|---|---|---|---|
| 1 | ✅ | `shift.e2e-spec.ts` "AC 1" · `shift.service.spec.ts` open (business date by cut-off) | n/a (no screen) |
| 2 | ✅ | e2e "AC 2" (409 + details) and "AC 2: two opens at once" (3×) · unit: details read after the failed insert, retry once | n/a (no screen) |
| 3 | ✅ | e2e "AC 3" (409 ×4) | n/a (no screen) |
| 4 | ✅ | e2e "AC 4–5" summary · `shift-money.spec.ts`, `shift-summary.query.spec.ts` | n/a (no screen) |
| 5 | ✅ | e2e "AC 4–5" `handConfirmed`, `openTabs` · `visit.service.spec.ts` listLive | n/a (no screen) |
| 6 | ✅ | e2e "AC 6" · unit: lock first, repeat keeps the first tick, 404 outside the list | n/a (no screen) |
| 7 | ✅ | e2e "AC 7" (soft delete, 1 `audit_log` UPDATE, re-tick = new live row) · unit: audit record shape | n/a (no screen) |
| 8 | ✅ | e2e "AC 8" (body + `shift` row) · unit: call order lock → ticks → close, one window read, `shift.closed` log | n/a (no screen) |
| 9 | ✅ | e2e "AC 9" (I-2) | n/a (no screen) |
| 10 | ✅ | e2e "AC 10" (contiguous window) · run proof pass 2 | n/a (no screen) |
| 11 | ✅ | e2e "AC 11" ×4 races, 3× each | n/a (no screen) |
| 12 | ✅ | e2e "AC 12" · unit: first review wins, note kept when absent | n/a (no screen) |
| 13 | ✅ | e2e "AC 13" · `shift.test.ts` (contracts) range rules · unit: one live read in the list | n/a (no screen) |
| 14 | ✅ | e2e "AC 14" (8 routes) · `route-permissions` e2e green | n/a (no screen) |
| 15 | ✅ | e2e "AC 15" (deltas +450.00 manual, +2450.00 cash; item by the cashier, reason null) | n/a (no screen) |

## Disclosures
- **Spec vs reality gaps:** DR-059 says `AuditSubscriber` writes the audit row; it does not, so the service writes it (Rev 2). Brief §7's `/api/menu` should read `/api/menu/items`.
- **Compromises / review Suggests left as written:**
  - `toListItem` spreads `toShift(shift)` into the list item. Contract to contract, not a persistence boundary (NEST-16 scope).
  - When the second open attempt also hits 23505 and no open shift is found, the 409 is a plain `CONFLICT` without `details`. There is no open shift to describe; it is a two-race edge outside P-5's wording.
  - The close response list may carry a non-completed hand-confirmed row while `manualCount` counts completed ones only. No app path makes such a row today. `GET /shifts/:id` logs `shift.snapshot_drift` when the counts differ. Unit-covered in `shift-summary.query.spec.ts`.
  - `payment.paid_at` has no index, so the window read scans `payment`. Adding one is a schema change → a later DR / brief if it matters.
  - The minor typed casts in the row mappers follow existing precedent (`payment.typeorm-repository.ts`).
  - `LIMIT 500` on `GET /shifts`: the 92-day range is the real bound; the cap keeps the read finite (NEST-44 / 53). **Field: say if P-1 meant no cap at all.**
- **Callers affected:**
  - `PaymentRepository` gained `findPaidBetween` → both `MemoryPayments` fakes updated; `payment`, `payments-today` and `checkout-deposit` e2e green (Step 3) and in the full run.
  - `PaymentModule.exports` gained `PaymentWindowQuery`.
  - `VisitRepository` / `VisitService` gained `listLive` → spec fake updated; `venue`, `tables-admin` e2e green.
  - `ErrorData` / `ApiErrorDataSchema` gained `ShiftAlreadyOpenData`; `api-error` contract test covers it.
  - `clearStaffAndVenue` deletes `shift_payment_check`, `shift` first → every e2e spec (full run green).
  - `PERMISSION_CODES` 27 → 28 → `iam-seed`, `iam-admin` read the list dynamically; `iam-guard`, `iam-staff` count edits approved.
  - No transaction boundary in an existing module moved.
- **Files outside the code map** (brief §4 / §9):
  - `app/backend/src/modules/shift/application/shift-check.service.ts`, `shift-read.service.ts`, `shift-money.ts` (+ spec), `shift-presenter.ts`, `shift.types.ts` · `infrastructure/persistence/shift-row.mapper.ts`, `shift.sql.ts` · `infrastructure/http/shifts.openapi.ts` — file split inside the code-map folders (Builder's choice row; NEST-18 / NEST-71).
  - `app/backend/src/modules/payment/application/payment-window.query.spec.ts` — the code map said "(+ spec)".
  - `app/backend/src/modules/venue/domain/visit.types.ts` — adds `ILiveVisitRecord`, the `listLive()` return shape `{ id, seatLabel, openedAt }` (P-7); the code map names the three venue files that use it but not the types file (audit round 1, #2).
  - `app/backend/test/iam-guard.e2e-spec.ts`, `iam-staff.e2e-spec.ts`, `updated-at-trigger.e2e-spec.ts` — locked specs, `Approved-by: Field (e2e-change)` `417cba7`.
  - `docs/BACKLOG.md`, `docs/features/INVARIANTS.md` (INV-14, INV-15), `docs/features/shift-cash-close/requirements.md`, `ui.md` — the planner's uncommitted hunks carried by the seed (brief Dry Run row E).
- **Out-of-scope defects found:** none.
- **Living docs updated / env keys / migrations to run:**
  - `docs/features/shift-cash-close/design.md`: *Slices* S① built + *Code map* rows.
  - `docs/schema.sql` DR-059 hunk + `docs/erd.html` regenerated (`gen_erd.py --date "12 Dec 2026" --iso 2026-12-12`; still 52 built / 29 approved — the ERD tags move on Cowork's docs branch after merge, brief §2 Out).
  - `docs/api/openapi.json` regenerated.
  - Migration `1764200000000-ShiftCore` to run (up → down → up clean on `bar_mig117`).
  - No env keys.

### Fix round 1 — 52280eb
- Implementer: kj (Claude Code, Opus 5.5)
- `#1 [R1] ✓` reproduced: `shift-row.mapper.spec.ts` "throws on a result that is not an array" and `payment-paid-between.spec.ts` "throws on a result that is not an array" + "throws when seat_label is missing" → 3 red on assertions (`fix1-red.log`: `expected [Function] to throw` · `promise resolved "[]" instead of rejecting` · `promise resolved "[ { …(10) } ]" instead of rejecting`) → `rowsOf` and `findPaidBetween` throw on a non-array result, `toPaidRecord` reads `seat_label` with `readText` (the SQL `COALESCE`s it, P-4) → 6/6 green (`fix1-green.log`)
- `#2 [P3] ✓` `visit.types.ts` was in `git diff origin/main...HEAD` and 0 times in the handoff → now listed under *Files outside the code map* with its reason (`ILiveVisitRecord`, P-7)
- Found, not fixed (outside the FIX list): `VisitTypeormRepository.listLive` maps rows through the existing private `listed()` helper, which returns `[]` for a non-array result (`visit.typeorm-repository.ts`, pre-existing helper shared by older methods) — the same CORE-02 shape as #1, on the open-tabs read only (no money, no snapshot)
- Gates re-run at the fix: backend lint ✓ · typecheck ✓ · unit 140 files / 763 passed (`fx-unit.log`) · `openapi:check` ✓ · pre-push turbo 9/9
- Caller tests: `shift`, `payment`, `payments-today`, `checkout-deposit`, `reports` e2e — 5 files / 72 passed (`fx-e2e.log`; own DB `bar_test_brief117`, Redis `:6417`). No transaction boundary moved; run proof unchanged (no route or response changed)
