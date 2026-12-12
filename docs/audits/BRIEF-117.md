# Audit — BRIEF-117 Shift open → check → close → review (shift-cash-close S①)

| | |
|---|---|
| **Auditor** | Cowork (separate tool; assigned by brief header "Auditor Cowork") · **Date** 2026-12-12 |
| **Brief revision** | 3 · **Audited S** `6a2cb05` · **Lock commit** `bbc3b44` |
| **Flags** | concurrency/tx (hard) → TX-1…TX-6 · money (hard) → SEC-1, SEC-2, SEC-4, SEC-5 (SEC-3, SEC-6 n/a) · migration, new tables only → MIG-1…MIG-4 |
| **Recommendation** | CHANGES REQUIRED |

Read by ref from the main checkout (`main` @ `eefea4d`): `git diff main...6a2cb05`, `git show 6a2cb05:<path>`. Handoff *Work commit* / *CI run* lines read from the worktree copy (uncommitted, as the template says).

## Rows

| Row | Result | Evidence (`path:line` · test name · screenshot) |
|---|---|---|
| A1 | pass | `shift.e2e-spec.ts` "AC 1: the manager opens the first shift ever" — body (status, businessDate, openedAt = windowStart, openedByName, note, closedAt null) + one row with `created_by` |
| A2 | pass | "AC 2: a second open while one is open…" — 409 code, `data.details` equal to the open shift, `shiftCount() = 1` · "AC 2: two opens at once…" 3× — sorted `[201, 409]`, `details` present, `openCount() = 1` |
| A3 | pass | "AC 3: with no open shift, current / check / un-check / close → 409 NO_OPEN_SHIFT" (placed after AC 8; behaviour as §6 — Builder's choice row) |
| A4 | pass | "AC 4–5" — full `summary` equality `1200.00 / 600.00 / 420.00 / 2220.00 / 1 / 1`; fixtures include 17:59, 18:00, pending, cancelled, created 17:00 → paid 22:00, promptpay confirmed `cash` |
| A5 | pass | "AC 4–5" — `handConfirmed` equals the one item (confirmedByName ต้น, reason, note null, checked null); `openTabs` C4, C3 by `openedAt`; closed C1/C2 absent |
| A6 | pass | "AC 6" — tick body, next GET `manualUnchecked 0`, repeat returns the first tick, 4 wrong targets 404, one row in `shift_payment_check` |
| A7 | pass | "AC 7" — `deleted_at` / `deleted_by` set, `auditUpdates = 1`, repeat writes nothing, 2 wrong targets 404, re-tick → 2 rows / 1 live, deleted row unchanged |
| A8 | pass | "AC 8" — whole `ShiftDetail` equality (summary 1200/1200/420/2820/2/1, both items, one checked) + `shift` row columns. Log line: `shift.service.spec.ts:261` asserts the exact `shift.closed …` text (ids and amounts only) |
| A9 | pass | "AC 9 (I-2)" — SQL refund on the 19:00 row; `GET /shifts/:id` summary and items equal AC 8; tick → 409 `NO_OPEN_SHIFT` |
| A10 | pass | "AC 10" — `windowStart` 02:10, `openedAt` 02:20, `businessDate 2026-12-09`, summary cash/total 80.00; AC 8 shift equals `closedA` |
| A11 | pass | "AC 11" ×4, 3× each — closes `[200, 409]` + row written once with `closed_at = closeAt`; ticks both 200, same `checked`, 1 live row; tick × close → `manual_unchecked = manual_count − live`; reviews both 200, same reviewer, row note = first |
| A12 | pass | "AC 12: review" — owner review body, manager repeat equal (first kept), open → 409 `SHIFT_NOT_CLOSED`, unknown / non-uuid → 404 |
| A13 | pass | "AC 13: history" — ids newest first incl. the open shift with live summary, every item has `summary`, 3 bad ranges → 400 `VALIDATION_ERROR`, unknown id → 404 |
| A14 | pass | "AC 14: permissions" — staff 403 on all 8 routes; manager and owner not 403 and < 500 |
| A15 | pass | "AC 15" — deltas: `transferManual` +450.00, `cash` +2450.00, verified unchanged, total +2900.00, one added `handConfirmed` item (T1, 450.00, cashier, reason null) |
| T1 | pass | Every §6 row has an outcome assertion (body equality, DB row reads, live/deleted counts, audit rows), failure cases included (404 ×4/×2, 409, 400 ×3, 403 ×8). Unit specs assert returned values / fake state (`shift-money.spec.ts`, `shift-summary.query.spec.ts`, `shift.service.spec.ts`) |
| T2 | pass | Red output is assertions (handoff *Acceptance lock*). First `test(BRIEF-117): acceptance (red)` in `git log main..6a2cb05` = `bbc3b44`; it holds `test/shift.e2e-spec.ts` only. The lock SHA changed with the owner-approved message rewrite; tree verified identical: `f6bee85`, `4151d9a`, `bbc3b44` all tree `0cf9cb3`. Net `git diff bbc3b44 6a2cb05 -- test/shift.e2e-spec.ts` = empty. Other locked specs changed only in `417cba7` (`Approved-by: Field (e2e-change)`, *Owner approvals* row): counts 25→26, 27→28 (one new permission), 29→31 triggers, AC-5 reverts/restores `ShiftCore` — nothing weakened. No `.skip` / `.only` / `xit` in the diff |
| P1 | pass | Protected paths in the diff: `docs/schema.sql` — hunk equals §9 unlock exactly (DR-059 A table, `uq_shift_payment_check_live` after `:1301`, trigger after `:1369`; `shift` untouched) · `docs/erd.html` regenerated (`f12c1e1`) · `docs/features/shift-cash-close/design.md` — `c5e1543` edits *Code map* + *Slices* S① only (§9 executor-allowed); requirements / ui / INVARIANTS / BACKLOG hunks in the seed `93c84bc` (Dry Run row E) · `docs/briefs/**` seed `93c84bc` (`Approved-by: Field (decision)`) + `158c9f8` (`Approved-by: Field (session)`) · `docs/decisions/DR-059` seed (`Approved-by: Field (decision)`) · locked e2e `417cba7` (`e2e-change`). Each trailer has an *Owner approvals* row. `test/staff-session.ts` is not protected (§9) |
| P2 | pass | Runtime code ↔ `runproof` on (handoff *Run proof*, 2 passes) · schema/migration ↔ `guard` on (§9) · no screen files ↔ UI none |
| P3 | fail | `app/backend/src/modules/venue/domain/visit.types.ts` (+7, `ILiveVisitRecord`) is not in the §4 Code map and not under the handoff's *Files outside the code map* → #2. All other files: Code map, test paths, the brief's own docs, or listed with a reason |
| F: TX-1 | pass | open — `uq_shift_one_open` + 23505 → `ShiftAlreadyOpenError` (`shift.typeorm-repository.ts:44`) · tick / un-tick / close — `LOCK_OPEN_SHIFT … FOR UPDATE` (`shift.sql.ts:44`) + `uq_shift_payment_check_live` · review — `LOCK_SHIFT … FOR UPDATE` (`shift.sql.ts:46`). Proven by AC 2 race, AC 11 ×4 |
| F: TX-2 | pass | Membership test, repeat-tick check and close read all run after the open-row lock in one `@Transactional()` (`shift-check.service.ts` `tickLocked` / `untickLocked` / `lockTarget`; `shift.service.ts` `closeLocked`); close does one window read + one tick read with one `now` (`shift-summary.query.ts` `snapshot`); review checks `reviewedAt` under `lockById` |
| F: TX-3 | pass | 23505 is caught inside the repository and rethrown as a typed error; the `@Transactional()` method rolls back; recovery runs in new statements / a new transaction (`shift.service.ts` `recoverOpen` → `retryOrConflict`; `shift-check.service.ts` `retryIfTaken`) |
| F: TX-4 | pass | No external call in the shift module. Logs written after commit by public methods (`openOnce` after `insertShift`; `logClosed` after `closeLocked`). `AuditLogService.record` is a DB write inside the transaction |
| F: TX-5 | pass | P-10 exception stated: retried open → 409 with details; retried close → 409 `NO_OPEN_SHIFT`; repeat tick keeps the first row; repeat un-tick writes nothing; repeat review returns the stored one (AC 2, 6, 7, 11, 12) |
| F: TX-6 | pass | Handoff *Callers affected*: `PaymentRepository.findPaidBetween` (+2 fakes), `PaymentModule.exports`, `VisitRepository` / `VisitService.listLive` (+fake), `ErrorData` / `ApiErrorDataSchema`, `clearStaffAndVenue`, `PERMISSION_CODES` — full backend e2e 611/611 at `417cba7` (after the merge of `origin/main`); the review fix `222473b` touched shift files only, re-run subset green |
| F: SEC-1 | pass | `@RequirePermissions('shift:manage')` on all 8 routes (`shifts.controller.ts`), `PermissionsGuard` only; AC 14 |
| F: SEC-2 | pass | `paymentId` is loaded only as a member of the open shift's hand-confirmed list under the lock, else 404 (`shift-check.service.ts` `lockTarget`); `requireUuid` on `:id` / `:paymentId`; shifts are venue-wide (no per-user ownership) |
| F: SEC-4 | pass | Totals computed on the server from stored `payment.amount` in satang (`shift-money.ts` `totalsOf`, `summaryOf`); shift never writes `payment` (P-4); buckets by `confirmed_via` with a NULL rule + warn |
| F: SEC-5 | pass | Logs carry ids and amounts only (`shift.service.ts` `logClosed`, `shift-read.service.ts` drift warn); notes never logged; 409 `details` = P-1 fields; fixtures use invented names |
| F: SEC-3 · SEC-6 | n/a | no token, session, CORS or socket change |
| F: MIG-1 | pass | `1764200000000-ShiftCore.ts` additive; `down` reverses every object, no CASCADE; up → down → up clean on `bar_mig117` (handoff Step 2) and in `updated-at-trigger` AC-5; not on `main` yet |
| F: MIG-2 | pass | New tables only; the permission seed is an insert with `ON CONFLICT DO NOTHING`; no existing row changed |
| F: MIG-3 | pass | Code live during the migration does not read `shift` / `shift_payment_check` |
| F: MIG-4 | n/a | no type or precision change to an existing column |
| U1 · U2 | n/a | UI none (brief header); no screen files in the diff |
| R1 | fail | CORE-02 → #1. Checked without finding: CORE-01/03/04/05/06/07, NEST-02 (`IShiftRepository` abstract class), NEST-03, NEST-04, NEST-05 (P-4 export pre-decided), NEST-11 (`222473b`), NEST-14, NEST-16 (`toListItem` spreads contract → contract, disclosed), NEST-18, NEST-19, NEST-42, NEST-43, NEST-44 (`LIMIT 500`, see notes), NEST-45 (P-10), NEST-50, NEST-52, NEST-53, NEST-55, NEST-56, NEST-58, NEST-71, NEST-80 |
| D1 | pass | `design.md` *Slices* S① ✓ built + *Code map* rows (`c5e1543`). INV-14 enforced by `uq_shift_one_open` + AC 2; INV-15 by the snapshot columns written once under the lock + AC 9 / AC 10 |
| D2 | pass | Gates with exact commands and exits, red runs explained, run proof (2 passes, raw output path), Builder's choices inside the §10 bounds, Questions, Read beyond the Read list, disclosures, *Owner approvals* with pre/post-rewrite SHAs |

## Findings

| # | Row | Reference | Must fix / Suggest | `path:line` | Current → Updated |
|---|---|---|---|---|---|
| 1 | R1 | CORE-02 (no invented fallbacks) | Must fix | `app/backend/src/modules/shift/infrastructure/persistence/shift-row.mapper.ts:10-13` · `app/backend/src/modules/payment/infrastructure/persistence/payment.typeorm-repository.ts:179`, `:245` | `rowsOf` returns `[]` when the query result is not an array, and `findPaidBetween` does the same; `toPaidRecord` turns a non-string `seat_label` into `''`. On the close path this would freeze `0.00` totals (or answer `NO_OPEN_SHIFT` from `lockOpen`) instead of failing → throw when the result is not an array; read `seat_label` with `readText` (the SQL already `COALESCE`s it to `''`, P-4). New code only — the older `findToday` lines are not in this brief's scope |
| 2 | P3 | brief §4 Code map · handoff *Files outside the code map* | Must fix | `docs/handoffs/BRIEF-117.md` *Disclosures → Files outside the code map* | `app/backend/src/modules/venue/domain/visit.types.ts` (`ILiveVisitRecord`) is changed but not listed → add it with its reason (the `listLive` return shape, P-7) |

`Suggest` never blocks PASS.

## Outside the checklist (never blocks by itself)
| # | Type | What | `path:line` | Owner decision |
|---|---|---|---|---|
| 1 | `risk` | The same CORE-02 pattern already sits on `main` in code this brief only reads: `findToday` / its mapper and the deposit adapter return `[]` / `''` on an unexpected shape | `payment.typeorm-repository.ts:173`, `:228`, `:258` · `visit-deposit.typeorm-adapter.ts:68` · `visit.typeorm-repository.ts:159` | fix now (separate chore brief) · accept · add to `docs/rules/audit.md` |
| 2 | `taste` | `GET /shifts` caps at `LIMIT 500` without telling the caller. The 92-day range keeps real lists far below it (≈1–2 shifts a day); the handoff asks Field whether P-1 meant no cap | `shift.sql.ts:35-42` | — (Field answers the handoff question) |
| 3 | `taste` | DR-059 *Option A, Under the hood 2* says `AuditSubscriber` writes the `UPDATE` audit row; it does not (Rev 2 moved it to `AuditLogService.record`). DR wording is Field-owned | `docs/decisions/DR-059-shift-payment-check-soft-delete.md` | — |
| 4 | `taste` | Brief §7 step 2 names `GET /api/menu`; the route is `GET /api/menu/items` — run-proof pass 1 skipped its money steps because of it (pass 2 covered them). The Dry Run also missed the three locked specs with hardcoded permission / trigger counts. Both are `/lesson` candidates for the planner | brief §7 · §10 | — |
| 5 | `taste` | Branch history was rewritten twice (message-only, owner-approved, BRIEF-117 commits only, `main` untouched). Lock tree verified identical across the three SHAs; noted because `check-lock.sh` states history is never rewritten | handoff *Owner approvals* | — |

## FIX
- #1 [R1] `rowsOf` and `findPaidBetween` throw on a non-array query result instead of returning `[]`; `toPaidRecord` reads `seat_label` with `readText`. Unit spec or existing e2e still green; show the reproduce-then-pass proof (e.g. a mapper spec feeding a non-array) in the fix round.
- #2 [P3] The handoff's *Files outside the code map* lists `app/backend/src/modules/venue/domain/visit.types.ts` with its reason.

## Next
▶️ **Next → kj (Claude Code)** · model strongest · effort high — fix round 1 runs at the brief's build level (workflow §4); two small fixes, then the fix-round handoff for re-audit.
```text
fix BRIEF-117 — audit round 1
```

## Re-audit — 2026-12-12 · 52280eb · round 1
Auditor: Cowork (separate tool)
Scope: findings #1 and #2 + the diff of `6a2cb05..52280eb` only (`docs/rules/audit.md` §4). Fix-round notes read from the worktree handoff *Fix round 1 — 52280eb* (uncommitted; lands in H).

| # | Row | Result | Evidence |
|---|---|---|---|
| 1 | R1 · CORE-02 | fixed | `shift-row.mapper.ts:11` throws on a non-array result · `payment.typeorm-repository.ts:180` throws on a non-array result · `:246` reads `seat_label` with `readText`. Reproduce-then-pass: `shift-row.mapper.spec.ts` "throws on a result that is not an array…" and `payment-paid-between.spec.ts` "throws on a result that is not an array…" + "throws when seat_label is missing…" — 3 red on assertions (`fix1-red.log`) → 6/6 green (`fix1-green.log`). The specs fake only the DB query boundary (CORE-03). Unit 763/763, lint, typecheck, `openapi:check`; caller e2e `shift`, `payment`, `payments-today`, `checkout-deposit`, `reports` 72/72 |
| 2 | P3 | fixed | `docs/handoffs/BRIEF-117.md` *Files outside the code map* now lists `app/backend/src/modules/venue/domain/visit.types.ts` with its reason (`ILiveVisitRecord`, P-7). New files in the fix are test paths |

Fix diff against the other rows: no locked e2e touched (T2 holds — `git diff bbc3b44 52280eb -- app/backend/test/shift.e2e-spec.ts` empty), no protected path, no route or response change, no transaction boundary moved.

Outside the checklist: the builder found the same CORE-02 shape in the existing `VisitTypeormRepository.listed()` helper used by `listLive` (open tabs only, no money). It is already covered by *Outside the checklist* #1 (`visit.typeorm-repository.ts:159`) — Field decides there. The committed handoff line "Out-of-scope defects found: none" predates that note (`taste`).

**Recommendation: PASS.**

▶️ **Next → kj (Claude Code)** · model standard · effort low — audit PASS; ship commits this report + the handoff as H.
```text
ship BRIEF-117
```
