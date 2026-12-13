# Handoff — BRIEF-133 Owner looks back at closed shifts and marks them reviewed: history + closed summary in the back office (shift-cash-close S④)

| | |
|---|---|
| **Implementer** | kj (Claude Code · Opus 5.5) · **Brief revision** 1 · **Date** 2026-12-13 |
| **Branch** | `feat/BRIEF-133-shift-back-office-review` (worktree `.worktrees/BRIEF-133`) |
| **Status** | Audit PASS |

> Committed as S. After the push, append **Work commit** and **CI run** below (uncommitted — they land in the ship commit H).

**Work commit:** `2a08fe5` (fix round 1; round 0 S was `980c4a0`, CI green run 49110283562) · **CI run:** https://github.com/khaijeaw65/bar-management-system/actions/runs/49111350942 — green (e2e jobs skipped while `SKIP_E2E=TRUE`; e2e results above are from this machine)

## Blockers
None open. Resolved in session (Field, 2026-12-13):
1. **Locked e2e change — `row()`** → `1e7f775`: `filter({ has: page.getByText(date, { exact: true }) })`. The 8 ธ.ค. row's AC 5 sub-line "โดย เจ้าของ 9 ธ.ค." also contains "9 ธ.ค.", so the substring filter matched two rows (AC 5, AC 8, AC 13 × 3).
2. **DR-065 decision trailer** → `ceb8854` touches DR-065 with `Approved-by: Field (decision)`; the seed `5d8af71` carried the DR without it (CI *DR decisions* row). CI green on `ceb8854` (run 49108577496).
3. **Locked e2e change — AC 5 "7 ธ.ค." line** → `b2bea1b`: `not.toContainText(/(?<!ปิด)โดย /)`. The old `not.toContainText("โดย ")` also matched the row's AC 5 span "· ปิดโดย Beam".

## Gates
All through `bash scripts/field-kit/run.sh`; logs in `.field-kit/logs/` (untracked). Machine load was 30–60 on 10 cores for most of the session (another session's game stream and two other worktrees' heavy runs); runs are niced.

| Gate | Command | Exit | Result |
|---|---|---|---|
| Contracts | `pnpm --filter @bar/contracts lint && … typecheck && … test` | 0 | 315 passed (`s1-contracts`) |
| Backend | `pnpm --filter @bar/backend lint && … typecheck && … test` | 0 | 815 passed (`s3-be`; again in the pre-push of `af060de`) |
| Backend e2e (BRIEF-133 + callers) | `REDIS_URL=redis://127.0.0.1:6433 PGDATABASE_TEST=bar_test_brief133 pnpm --dir app/backend exec vitest run --config ./vitest.config.e2e.ts <file>` | 0 | `shift-open-tab-count` 6/6 (`s3-ac13`) · `shift` + `shift-restock` 30/30 (`s4-shift-e2e`) · `updated-at-trigger` 12/12 (`s2-trigger-2`; first run 11/12: "menu PATCH" 404 = the known macOS wrong-server reply in a spec without `app.listen`) |
| Backend e2e (full) | `REDIS_URL=redis://127.0.0.1:6433 PGDATABASE_TEST=bar_test_brief133 pnpm --filter @bar/backend test:e2e` | 1 | 666 / 668 (`g-be-e2e-full`): `iam-staff` "AC-2 reject…" and `customer-session` "nickname (AC-6)" got 404. Re-run of those two specs alone (`g-be-e2e-two`): 28 / 31, three **different** cases failed with "Parse Error: Expected HTTP/" / 404. That is the known macOS wrong-server reply: neither spec calls `app.listen`, and neither touches `shift` or `visit`. The diff does not touch them; BRIEF-130 saw the same `customer-session` failure |
| Migration check | `CREATE DATABASE bar_mig133`; `PGDATABASE=bar_mig133 pnpm migration:run` → `migration:revert` → `migration:run` | 0 · 0 · 0 | column gone after revert, back after run (`integer`, nullable, no default) (`mig-run1`, `mig-revert`, `mig-run2`); DB dropped |
| OpenAPI | `pnpm --filter @bar/backend openapi:check` | 0 | clean (`s5-openapi-check`) |
| Frontend | `pnpm --filter @bar/frontend lint && … typecheck` · `vitest run` (touched files) · full `test` in pre-push | 0 | lint: 1 warning, pre-existing (`tables/[visitId]/order/_hooks/useStockClaim.ts`); typecheck clean (`s6-fe`, `s10-tsc`); unit 705 passed (pre-push of `af060de`) |
| Web e2e (BRIEF-133 + locked S③) | `pnpm --dir app/frontend exec playwright test e2e/shift-history.spec.ts e2e/shift-close.spec.ts --workers=2` | 1 → 0 | `shift-close.spec.ts` 39 / 39 unchanged (`s9-web-e2e`); `shift-history.spec.ts` 26 / 31 (`s9-web-e2e`) → 30 / 31 after `1e7f775` (`s9-web-e2e-fix`) → **31 / 31** after `b2bea1b` (`s11-history`) |
| Web e2e (full) | `pnpm --filter @bar/frontend test:e2e` | 1 → 0 | 453 / 456 (`g-web-e2e-full`), incl. `shift-history` 31 / 31 and `shift-close` 39 / 39. The 3 failures were navigations that did not arrive in time under load: `purchasing-receipts` AC 14 (URL stayed on receipts), `purchasing-receive` AC 8 (URL stayed on the PO), `settings-staff` J2 390 (heading not found). These specs touch nothing in this diff. Re-run alone: 32 / 32 (`g-web-e2e-three`) |
| Mobile | `pnpm --filter @bar/mobile typecheck` | 0 | in the pre-push turbo typecheck |

CI note: repo variable `SKIP_E2E=TRUE`, so CI skips both e2e jobs — a green CI run here is not e2e proof.

## Acceptance lock
Lock commit `340454d` (pushed right after Step 0) · CI run on it went red only on the *DR decisions* row (Blocker 2); *Acceptance lock* row: "lock: pass — BRIEF-133 locked at 340454d". Red output (`.field-kit/state/BRIEF-133-step0-{be,web}-red.log` in the main checkout):
```text
backend  shift-open-tab-count.e2e-spec.ts — 6 failed:
         AssertionError: ShiftOpenTabCount1764400000000 is registered in migrations.ts
         AssertionError: expected undefined to be 2 / +0 / null (openTabCount missing)
         QueryFailedError: column "open_tab_count" of relation "shift" does not exist
web      shift-history.spec.ts — 30 failed on the missing link / route / screen, e.g.
         getByRole('link', { name: 'ประวัติกะ', exact: true }) — element(s) not found
         getByRole('heading', { name: 'ประวัติกะ', level: 1, exact: true }) — element(s) not found
```
Already true at the lock: "reports:read without shift:manage: no ประวัติกะ link" (no link existed; the `reports_reader` mock role was added in Step 6). Not already true: "staff → Forbidden" (the route 404'd before Step 6).
Test bug fixed **before** the lock: AC 2's last case closed its shift after the failing assertions, so AC 3 inherited an open shift (409) — the close moved first.

Names used (never guessed): `shift.open_tab_count` → brief P-1 / DR-065; `visit (table_seat_id, state, opened_at, closed_at)`, `visit_state` → `migrations/1761187200000-VenueTables.ts:14,38`, `shift.e2e-spec.ts:671-681`; `POST /api/shifts`, `/shifts/current/close`, `GET /shifts/:id`, `GET /shifts?from&to` → `shift.e2e-spec.ts:123-566`; `POST /api/visits/:id/close` → `visits.controller.ts:89`; `ShiftOpenTabCount1764400000000` lookup pattern → `updated-at-trigger.e2e-spec.ts:221-238`; web: `sessionStorage "pos-mock-role"` / `"pos-mock-shift"`, `window.__posMock.shift.writes()` → `shift-close.spec.ts:51-80`; Forbidden copy → `shift-close.spec.ts:89`; range / chip button groups with `aria-pressed` → `bookings.spec.ts:91-94`; toasts as `alertdialog` → `shift-close.spec.ts:96`; demo clock 09:20 Bangkok → board `owner` clock (`Screen.dc.html`).

## Owner approvals
| Trailer | Commit | What the owner OK'd (file + change) | Date |
|---|---|---|---|
| `Approved-by: Field (e2e-change)` | `50ad9e1` | `app/backend/test/updated-at-trigger.e2e-spec.ts` AC-5: `ShiftOpenTabCount` `down` before `financeCore.down`, `up` after `financeCore.up` (brief §9) | 2026-12-13 |
| `Approved-by: Field (decision)` | `ceb8854` | `docs/decisions/DR-065-shift-open-tab-count.md` — one trailer line recording Field's Approved A on this branch (the seed `5d8af71` carried the DR without the trailer; CI *DR decisions* row) | 2026-12-13 |
| `Approved-by: Field (e2e-change)` | `b2bea1b` | `app/frontend/e2e/shift-history.spec.ts:184` — the 7 ธ.ค. no-reviewer check becomes `not.toContainText(/(?<!ปิด)โดย /)` (Blocker 3) | 2026-12-13 |
| `Approved-by: Field (e2e-change)` | `1e7f775` | `app/frontend/e2e/shift-history.spec.ts` — `row()` matches the exact date text instead of a substring (Blocker 1) | 2026-12-13 |
| `Approved-by: Field (e2e-change)` | `cc67f6b` | `app/backend/test/shift.e2e-spec.ts` AC 8: `closedA` gains `openTabCount: 2` (brief §9) | 2026-12-13 |

## Pre-handoff review
subagent (fresh context) · Sonnet (standard tier) · 0 Must · 32 rows, 9 Suggest: 2 fixed in `5ff2e69` (#13 unused `status` field on the row copy, #17 comma-operator setter); open with reason — #9 (trailers are on their own commits, see *Owner approvals*), #12 (arbitrary grid template: not caught by the FE-10 lint regex; the repo already uses `grid-cols-[repeat(...)]`), #22 (`Alert status="accent"` is HeroUI's info tone, as `VoidCompModal.tsx:211`), #25 (the crumb stays a `nav` "ตำแหน่งหน้า" as `ShiftPageHead.tsx:16`; the locked AC 9 case reads it), #27 (`title` tooltips, the BRIEF-130 precedent; §8 names HeroUI `Tooltip`), #28 (`reviewOf` throws on a reviewed shift with no reviewer — CORE-02, server invariant), #30 (screenshots checked by me, below) · 2026-12-13

## Brief check
pass · 2026-12-13 (execute §1b) — gaps found: 0 · noted drift since the Dry Run (`691c752`): BRIEF-134 added the `pnl` rule at `pos-routes.ts:18` and `PnlEntryLink` in the รายงาน head; P-2's "before the reports rule" still holds. Found after the check (Step 0): no mock role holds `reports:read` without `shift:manage` → `reports_reader` added (*Files outside the code map*). Gate baseline on `main`: CI green `47cf661` (run 49096368053).

## Builder's choices
| Item | Chosen | Why (inside the bound) |
|---|---|---|
| File split | `reports/shifts/`: `ShiftHistory` → `HistoryToolbar`, `HistoryRow`, `ReviewBadge`, `HistoryStates`; `ShiftSummary` → `SummaryHead`, `ClosedSummary` → `MoneyCard`, `ManualCard` (+`LockedManualRow`), `CloseResultCard` (+`ResultRow`), `ReviewCard` (+`ReviewDialog`), `SummaryStates`; hooks `useShiftHistory`, `useShiftDetail`, `useReviewShift`; pure rules `_lib/history.ts`, `_lib/summary.ts` | one component per file, all ≤ 60 lines (FE-30) |
| Mock internals | history fixture in `mocks/shift-fixture.ts` (`HISTORY_IDS` 5e…05–09, open 5e…10); 7 ธ.ค. `openTabCount` 0, 6 ธ.ค. `null` (closed before the column), 8 ธ.ค. reviewed by เจ้าของ 2026-12-09 09:14 with no note; GET `/shifts` filters by business date and logs to `writes()`; review state in memory, reset by `resetShiftMock` / `control()` | AC 9's 0 / null cases need a row each |
| Locators the locked spec fixed | list "กะที่ปิดแล้ว", groups "ช่วงเวลา" / "ตัวกรองประวัติกะ" (`aria-pressed`), cards = `section` named by their heading, dialog "ตรวจทานกะ" | mirrors `bookings.spec.ts` / BRIEF-130 |
| DS tokens | rows: CSS grid from `sm` (table) / stacked card below (`phone · 390`); badges = HeroUI `Chip` soft success / warning | FE-10 |

## Questions the brief did not answer
- AC 4 needs a role with `reports:read` and no `shift:manage`; no mock role had it.
- AC 11's not-found card uses `LoadError`, which always rendered a retry → `onRetry` made optional + an `action` slot (back link).
- The review sheet's two buttons did not span the 390 sheet (`ShiftDialogFrame` grid; BRIEF-136 fixed the same elsewhere) → `w-full` on this dialog's buttons only.

## Read beyond the Read list
`app/frontend/src/mocks/permissions.ts` (AC 4 role) · `components/ui/LoadError.tsx` (AC 11) · `reservations/_components/BookingsToolbar.tsx` + `bookings.spec.ts:91-94` (chip / range pattern) · `docs/handoffs/BRIEF-130.md` (gate / proof format) · `scripts/field-kit/check-decisions.sh` (Blocker 2).

## Run proof
Live stack: throwaway DB `bar_proof_133` (created → `migration:run` → `seed:venue` → `seed:menu` → PromptPay `UPDATE` → dropped), Redis `redis133p` on :6434, API :3011 (`DEMO_LOGIN_ENABLED=true`, health 200), web :3010 against the real API. Driven by a throwaway Playwright script (not committed), one browser context per role. Tables were set up through the API; every shift step ran in the UI.
1. Owner `GET /api/venue` → `shiftCloseEnabled: true`.
2. Manager UI: เปิดกะ. API: C1 ordered + paid cash + closed; C2 ordered + PromptPay confirmed by hand (left open); C3 open. Manager UI: ④ → ปิดกะ → confirm with the transfer unticked. `.field-kit/proof/run2-close-step4.png`.
3. `select open_tab_count, manual_unchecked, reviewed_at from shift` → `2 | 1 | NULL`.
4. Owner UI: รายงาน → ประวัติกะ → row "13 ธ.ค. · กะ 18:55 · 18:55 → 18:55 · ปิดโดย Demo ผู้จัดการ · ฿240.00 · รอตรวจทาน · ยังไม่ตรวจ 1" → summary: ผลตอนปิดกะ "บิลค้าง 2 โต๊ะ ยกไปกะถัดไป" + "สรุปถูกล็อกแล้ว" → ตรวจทานกะนี้ → ตรวจทาน → Toast "ตรวจทานกะ 13 ธ.ค. แล้ว / ล็อกแล้ว — ยังมี 1 รายการที่ยังไม่ตรวจ" → badge ตรวจทานแล้ว; `reviewed_at` = 2026-12-13 11:55:50 UTC. `.field-kit/proof/run4-history.png`, `.field-kit/proof/run4-summary.png`, `.field-kit/proof/run4-reviewed.png`.
5. Manager UI: no-shift page → ดูประวัติกะ → `/pos/reports/shifts`. `.field-kit/proof/run5-manager-history.png`.
6. API and web stopped by PID, `redis133p` stopped, `bar_proof_133` dropped; :3010 / :3011 free.

## AC check
| AC | Met? | Evidence (test / step) | Screenshot *(screen ACs — mandatory)* |
|---|---|---|---|
| 1 | ✅ | `shift-open-tab-count` AC 1; migration check | n/a (no screen) |
| 2 | ✅ | `shift-open-tab-count` AC 2 (4 cases); `shift` AC 8 (e2e-change); run proof 3 | n/a (no screen) |
| 3 | ✅ | `shift-open-tab-count` AC 3 (3 rounds) | n/a (no screen) |
| 4 | ✅ | `shift-history` AC 4 (5 cases); `pos-routes.test.ts` | `.field-kit/proof/AC4-reports-history-link-owner-1280.png` — รายงาน as the owner: the ประวัติกะ link beside "กำไรขาดทุน · ค่าใช้จ่าย" (fix round 1); `.field-kit/proof/AC4-reports-history-link-1280.png` — the history page the link opens (taken after the click) |
| 5 | ✅ | `shift-history` AC 5 (2 cases: row copy + one GET per range with `from` / `to`; range resets the chip); `history.test.ts`; run proof 4 | `.field-kit/proof/AC5-shift-history-1280.png` — 30 วัน, 5 rows newest first; `.field-kit/proof/run4-history.png` — live row |
| 6 | ✅ | `shift-history` AC 6; `history.test.ts` | `.field-kit/proof/AC6-shift-history-pending-1280.png` — รอตรวจทาน 2 selected, 2 rows |
| 7 | ✅ | `shift-history` AC 7 (empty, error + retry, loading) | `.field-kit/proof/AC7-shift-history-empty-1280.png`; `.field-kit/proof/AC7-shift-history-error-1280.png`; `.field-kit/proof/AC7-shift-history-loading-1280.png` |
| 8 | ✅ | `shift-history` AC 8; run proof 4 (row → summary) | `.field-kit/proof/run4-summary.png` — the summary opened from the row |
| 9 | ✅ | `shift-history` AC 9 (3 cases); `summary.test.ts`; run proof 4 | `.field-kit/proof/AC9-shift-summary-1280.png` — head, money, T3 / T9, บิลค้าง 2, review card |
| 10 | ✅ | `shift-history` AC 10 (5 cases) | `.field-kit/proof/AC10-shift-review-dialog-1280.png`; `.field-kit/proof/AC10-shift-reviewed-1280.png`; `.field-kit/proof/AC10-shift-review-failed-1280.png` |
| 11 | ✅ | `shift-history` AC 11 (4 cases) | `.field-kit/proof/AC11-shift-summary-reviewed-1280.png`; `.field-kit/proof/AC11-shift-summary-notfound-1280.png`; `.field-kit/proof/AC11-shift-summary-error-1280.png`; `.field-kit/proof/AC11-shift-summary-open-1280.png` |
| 12 | ✅ | `shift-history` AC 12 (2 cases); `shift-close.spec.ts` 39 / 39 unchanged; run proof 5 | `.field-kit/proof/AC12-shift-none-history-link-1280.png`; `.field-kit/proof/AC12-shift-closed-elsewhere-link-1280.png` |
| 13 | ✅ | `shift-history` AC 13 (5 cases: history + summary fit at 1280 / 1024 / 390, the 390 sheet, title tooltips) | `.field-kit/proof/AC13-shift-history-1280.png`; `.field-kit/proof/AC13-shift-history-1024.png`; `.field-kit/proof/AC13-shift-history-390.png`; `.field-kit/proof/AC13-shift-summary-1280.png`; `.field-kit/proof/AC13-shift-summary-1024.png`; `.field-kit/proof/AC13-shift-summary-390.png`; `.field-kit/proof/AC13-shift-review-sheet-390.png` |

## Disclosures
- **Spec vs reality gaps:** none in the brief; two bugs in the locked spec I wrote at Step 0 (Blockers 1 and 3), each fixed with Field's e2e-change OK.
- **Compromises:** none.
- **Callers affected:** `ShiftService` constructor (5th injection, `VisitService`) → `shift.service.spec.ts`; `IShiftRecord` / `IShiftClose` → `shift-restock.service.spec.ts`, mapper, repository; `ShiftDetail` / `ShiftListItem` → backend presenter / read service, `lib/api/shifts.ts` close parse, `mocks/shift.ts` `close()`, `mocks/shift.test.ts`; close transaction gains one read → `shift` + `shift-restock` e2e 30/30, `shift-open-tab-count` AC 3; the two locked e2e (§9). `PanelAlert.body` → `ReactNode` (only `CloseStepper` passes it).
- **Files outside the code map** (brief §4 / §9): `app/frontend/src/mocks/permissions.ts` — `reports_reader` role for AC 4 · `app/frontend/src/components/ui/LoadError.tsx` — optional retry + `action` slot for AC 11's not-found card (other callers unchanged) · `app/frontend/src/app/pos/shift/_components/ClosedElsewhereBody.tsx` — the ·14 body with its link (AC 12).
- **Out-of-scope defects found:** none.
- **Living docs updated / env keys / migrations to run:** `design.md` (P1 DR-065 line, S④ built, Code map) and `ui.md` (frontend brief, PG3) in `8a272f1`; `docs/schema.sql` + `docs/erd.html` in `8775d85`; `docs/api/openapi.json` in `291a462`. Deploy (P-8): run the migration `ops` task before `redeploy.sh api`.
- **Session note:** one stray `pnpm install` ran in the main checkout (a failed command did not keep its `cd`); it only re-applied main's lockfile, no tracked file changed.

### Fix round 1 — `2a08fe5`
- Implementer: kj (Claude Code · Opus 5.5)
- `#1 [U2] ✓` reproduced: `AC4-reports-history-link-1280.png` shows the history page (the spec takes it after the click, `shift-history.spec.ts:135`), not the link on รายงาน → proof: a throwaway Playwright script (not committed) on the mocked dev build at :3133, owner role, clock 2026-12-10 09:20 Bangkok, opened `/pos/reports` and found the ประวัติกะ link (`href` `/pos/reports/shifts`) beside "กำไรขาดทุน · ค่าใช้จ่าย" → `.field-kit/proof/AC4-reports-history-link-owner-1280.png`; *AC check* row 4 points at it with a caption that matches the image. The locked spec is unchanged; :3133 stopped.
- Found, not fixed (outside the FIX list): the audit's *Outside the checklist* #1 — at 1280 the reviewed sub-line "โดย เจ้าของ 9 ธ.ค." truncates in the history row and the "ตรวจทานแล้ว" badge wraps to two lines (visible in `AC4-reports-history-link-1280.png` / `AC5-shift-history-1280.png`); left for the owner.
- Gates re-run: none — the fix changes evidence and the handoff only, no runtime code · Run proof: not re-run (no screen or path changed) · Caller tests: n/a.
