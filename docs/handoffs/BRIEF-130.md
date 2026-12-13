# Handoff — BRIEF-130 Manager opens and closes the shift on the POS: open dialog + 4-step close stepper (shift-cash-close S③)

| | |
|---|---|
| **Implementer** | kj (Claude Code · Opus 5.5) · **Brief revision** 2 · **Date** 2026-12-13 |
| **Branch** | `feat/BRIEF-130-shift-pos-open-close` (worktree `.worktrees/BRIEF-130`) |
| **Status** | Audit PASS |

> Committed as S. After the push, append **Work commit** and **CI run** below (uncommitted — they land in the ship commit H).

**Work commit:** `22cdec6` (fix round 1; round 0 S was `62f0678`) · **CI run:** https://github.com/khaijeaw65/bar-management-system/actions/runs/49073221553 — green on attempt 2; attempt 1 failed only on the unrelated `MenuEditor.test.tsx` "creates an item with two price options…" (15 s timeout; also seen timing out in the local pre-push run, passes alone 10/10). e2e jobs skipped by `SKIP_E2E=true` — e2e proof is local (Gates, Fix round 1)

## Gates
All through `bash scripts/field-kit/run.sh`; logs in `.field-kit/logs/` (untracked).

| Gate | Command | Exit | Result |
|---|---|---|---|
| Contracts | `pnpm --filter @bar/contracts lint && … typecheck && … test` | 0 | 309 passed (`g-contracts`) |
| Backend | `pnpm --filter @bar/backend lint && … typecheck && … test` | 0 | 795 passed (`g-backend`) |
| Backend e2e (full) | `REDIS_URL=redis://127.0.0.1:6430 PGDATABASE_TEST=bar_test_brief130 pnpm --filter @bar/backend test:e2e` (throwaway Redis `redis130`) | 1 → 0 | 646 / 647 (`g-be-e2e-full`): the one failure, `customer-session.e2e-spec.ts` "31st scan → expected 429, got 404", is the known macOS wrong-server reply (the spec has no `app.listen`; BRIEF-128 handoff; memory note). Re-run alone: 15 / 15 (`g-be-e2e-cs`). This diff does not touch it. |
| OpenAPI | `pnpm --filter @bar/backend openapi:check` | 0 | clean (`g-openapi`) |
| Frontend | `pnpm --filter @bar/frontend lint && … typecheck && … test` | 0 | 618 passed (`g-frontend`); lint: 1 warning, pre-existing in `tables/[visitId]/order/_hooks/useStockClaim.ts` |
| Web e2e (full) | `pnpm --filter @bar/frontend test:e2e` | 0 | 363 passed (`g-web-e2e-full`), incl. `shift-close.spec.ts` 39 / 39 |
| Mobile | `pnpm --filter @bar/mobile typecheck` | 0 | clean (`g-mobile`) |

CI history: the first handoff commit `807f097` went red on CI, run 49065705726, two attempts. In both, `PoliciesScreen.test.tsx` AC-1 timed out at 15.3 s (first attempt also `CheckoutModal.test.tsx` "expired …", which passed on the re-run). Neither file is touched by this diff. Locally AC-1 runs in ~0.9 s on `main` and here; it is the file's first test (cold render of the whole permission matrix). Field approved a 30 s timeout for that test (`41b1720`).
CI note: `ci.yml` skips both e2e jobs while the repo variable `SKIP_E2E=true` (TEMP until 2026-12-14). So a green CI run on this branch is **not** e2e proof. The e2e results above come from this machine.

## Acceptance lock
Lock commit `ba574a0` (pushed right after Step 0) · CI run on it: https://github.com/khaijeaw65/bar-management-system/actions/runs/49027788397 — green only because `SKIP_E2E=true` skipped the e2e jobs. Red output came from local runs (logs copied to `.field-kit/state/BRIEF-130-step0-*.log`):
```text
backend  venue-shift-flag.e2e-spec.ts — 3 failed: AssertionError: expected undefined to be true / false (shiftCloseEnabled missing)
web      shift-close.spec.ts — every case for new behaviour red on the missing link / route / screen, e.g.
         getByRole('navigation', { name: 'เมนูหลัก' }).getByRole('link', { name: 'กะ', exact: true }) — element(s) not found
         getByRole('heading', { name: 'ยังไม่มีกะที่เปิดอยู่', level: 1 }) — element(s) not found
```
Already true at the lock (absences): AC 2 "flag off: no link", "staff with the flag on: no link", "no shift:manage: the rail sends no GET /venue".
Test bug fixed **before** the lock: staff already send `GET /venue` for the booking warnings (`hooks/useTodayBookings.ts:10-12`), so the "no GET /venue from the rail" check uses `menu_writer` (no `shift:manage`, no other venue reader); staff keep the "no link" check.

Names used (never guessed): `venue.shift_close_enabled` → `migrations/1762000000000-VenueAndMenu.ts:33`, `venue.entity.ts:56-57` · `GET /api/venue`, `PATCH /api/venue/settings` → `venue-booking-setting.e2e-spec.ts` · "ต้องระบุอย่างน้อยหนึ่งค่า" → `venue-booking-setting.e2e-spec.ts:62` · shift routes → `shifts.controller.ts:50-127` · `CurrentShift`, `HandConfirmedItem`, `OpenTab`, `RestockChecklistResult`, `ShiftAlreadyOpenData` → `contracts/src/schemas/shift.ts` · Toast = `alertdialog` named by title → `stock-count-sheet.spec.ts:63` · checkbox via its `label` → `purchasing-reorder.spec.ts:72` · Forbidden copy → `RequirePermission.tsx:20` · role storage `pos-mock-role` → `mocks/permissions.ts`.

## Owner approvals
| Trailer | Commit | What the owner OK'd (file + change) | Date |
|---|---|---|---|
| `Approved-by: Field (session)` | `861c23f` | Brief Rev 2: AC 7 drops the "sticky side panel" clause (the board draws `sumLines` / "ยังค้างอยู่" in ④ only) | 2026-12-13 |
| `Approved-by: Field (e2e-change)` | `74eeefa` | `app/backend/test/menu.e2e-spec.ts` — the `toEqual` gains `shiftCloseEnabled: true` (brief §9 unlock) | 2026-12-13 |
| `Approved-by: Field (session)` | `41b1720` | `app/frontend/src/app/pos/settings/policies/_components/PoliciesScreen.test.tsx` — AC-1 gets a 30 s timeout (CI red on the first S only from this test, see Gates) | 2026-12-13 |
| `Approved-by: Field (e2e-change)` | `3c08360` | `app/frontend/e2e/shift-close.spec.ts` — `stepTitle()` escapes regex characters (the `+` in "④ สรุป + ปิดกะ" was a quantifier, so the ④ heading never matched); no assertion changed | 2026-12-13 |

## Pre-handoff review
subagent (fresh context) · Sonnet (standard tier) · 0 Must · 26 rows, 2 Suggest fixed (#16 the stale stepper frame on "ไปหน้าเปิดกะ"; #18 a loading skeleton in ③), the rest are passes or disclosed below · 2026-12-13

## Brief check
pass · 2026-12-13 (execute §1b) — gaps found: 1 · closed in session (brief Rev 2: AC 7 asked for a ① side panel the approved board does not draw; Field chose "follow the board"). Gate baseline on `main`: CI green on `2dcd7db` (run 49026271354).

## Builder's choices
| Item | Chosen | Why (inside the bound) |
|---|---|---|
| File split | `app/pos/shift/`: `ShiftScreen` → `NoShiftState` + `OpenShiftDialog` / `CloseStepper` → `StepRail`, `StepMoney`, `StepManual`(+`ManualRow`), `StepRestock`(+`RestockRow`, `RestockSearch`), `StepSummary`, `CloseConfirmDialog`, `StepFooter`, `ShiftPageHead`; shared `ShiftDialogFrame` (Modal / bottom Drawer), `InfoLine`, `MoneyTile`, `PanelAlert`, `StepperSkeleton`; hooks `useCurrentShift`, `useOpenShift`, `useShiftWrites`, `useRestock`, `useNow`; pure rules `_lib/steps.ts`, `_lib/shift-format.ts`, `_lib/restock.ts` | one component per file, largest 84 lines (FE-30) |
| Mock internals | `pos-mock-shift` = JSON `[{kind}]`, `pos-mock-venue` = JSON `{shiftCloseEnabled}`; fixture in `mocks/shift-fixture.ts`; a write answered `NO_OPEN_SHIFT` leaves the mock with no open shift; `delay` = 1.5 s on every shift request | `mocks/shift.ts` bound |
| Extra mock kind `noTabs` | added beside the 16 P-5 kinds | the clean ④ (·7) needs a shift with no open tabs, and P-5 has no kind for it |
| Unit-test structure | `_lib/*.test.ts`, `mocks/shift.test.ts`, `PosRail.test.tsx`, `pos-routes.test.ts` | `*.test.ts(x)` |
| Raw board grids → tokens | Tailwind scale + DS tokens only (`w-55`/`xl:w-65` step rail, `grid-cols-1 sm:grid-cols-2 xl:grid-cols-4` money) | FE-10 |

## Questions the brief did not answer
- **Open-failure Toast copy** (AC 4 says only "danger Toast"): "เปิดกะไม่สำเร็จ ลองอีกครั้ง", the same form as AC 9's "ส่งไม่สำเร็จ ลองอีกครั้ง".
- **Hand-confirm reason**: `HandConfirmedItem.reason` holds the payment's code (`direct_transfer` / `webhook_missing` / `other`, `shift-money.ts:77`), and `note` holds the free text. ② shows the checkout's Thai labels (`ManualConfirm.tsx:9-13`, copied into `_lib/shift-format.ts`), passes any other text through as-is, and appends the note. Seen in the run proof, which showed "direct_transfer" before this mapping.
- **"ลองปิดอีกครั้ง"** (·13) re-sends the close directly, without the confirm dialog. The manager already confirmed once, and the P-7 guard still applies.
- **③ while the inventory loads**: a skeleton in the card; the step-rail sub reads "ยังโหลดรายการไม่ได้" and the step is never marked ✓ until the list has loaded.
- **·14 page head**: "ปิดกะ" with no elapsed badge. The board's "ปิดแล้ว 02:08" needs a close time the API does not return (P-6).
- **Step buttons** carry `data-state="current|done|warn|todo"` so the e2e can read ✓ / ⚠ / ○ (the icons are `aria-hidden`).
- **Search results** are buttons named "เพิ่ม <name>"; a sent row shows a "ส่งแล้ว" chip, stays ticked and is locked (P-9).

## Read beyond the Read list
- `components/ui/ConfirmDialog.tsx`, `reservations/events/_components/categories/CategoriesDialog.tsx` — the dialog / sheet patterns §8 names.
- `purchasing-reorder.spec.ts`, `stock-count-sheet.spec.ts`, `pos-permissions.spec.ts`, `ReorderDesktopRow.tsx` — the checkbox and Toast locators (FE-52).
- `hooks/useReservations.ts`, `hooks/useTodayBookings.ts` — why staff already send `GET /venue` (the AC 2 test fix).
- `lib/stock/quantity.ts`, `stock/_lib/list-copy.ts` — P-10 quantity text (`formatStock` gives "1 ขวด + 100 ml").
- `shift-money.ts`, `payment` contracts — what `reason` / `note` hold; visits / orders / payments routes for the run-proof setup.
- `.github/workflows/ci.yml` — found `SKIP_E2E`.

## Run proof
Live stack: throwaway DB `bar_proof_130` (created → `migration:run` → `seed:venue` → `seed:menu` → PromptPay `UPDATE` → dropped), Redis `redis130p` on :6431, API :3011 (`DEMO_LOGIN_ENABLED=true`, health 200), web :3010. Driven by a throwaway Playwright script (not committed). The stock items and the two paid tables were set up through the API; every shift step ran in the UI.
1. `GET /api/venue` (owner demo login) → `.data.shiftCloseEnabled` = `true`.
2. Owner `POST /inventory/items` "Run A", "Run B" (A, ml, ขวด 700, warning 700 ml, no opening stock) → status `out`.
3. Manager UI: rail กะ → no-shift state → เปิดกะ (note "run proof") → ① "ปิดกะ · กะ 11:02", window "11:02 → ตอนนี้ 11:02", all totals ฿0.00. `.field-kit/proof/run3-open-none.png`, `.field-kit/proof/run3-open-dialog.png`, `.field-kit/proof/run3-step1-zero.png`.
4. API: C5 paid cash, C6 promptpay → `mark-paid` `{via: manual, reason: direct_transfer}`. Two earlier setup attempts also left cash payments and open visits. Reload กะ → ① cash ฿360.00, manual ฿120.00 "1 รายการ · ยังไม่ตรวจ 1", total ฿480.00, 6 open tabs → ② the C6 row → ticked "ตรวจแล้ว · Demo ผู้จัดการ 11:03". `.field-kit/proof/run4-step1-totals.png`, `.field-kit/proof/run4-step2-ticked.png`.
5. ③ tick Run A + Run B → "ส่งเข้ารายการต้องสั่ง (2)" → Toast "ส่ง 2 รายการไปหน้า ต้องสั่งแล้ว"; `GET /purchasing/reorder` → both with `request.note` "ปิดกะ 11:02 · 13 ธ.ค.". `.field-kit/proof/run5-step3-sent.png`.
6. ④ → ปิดกะ → confirm (lines "บิลค้าง 6 โต๊ะ ยกไปกะถัดไป", "ส่งเข้ารายการต้องสั่งแล้ว 2 รายการ") → no-shift state + Toast "ปิดกะแล้ว · กะ 11:02 / รวม ฿480.00". `select … from shift` → `total_transfer_manual 120.00 · total_cash 360.00 · manual_unchecked 0 · closed_at 2026-12-13 04:03:38+00`. `.field-kit/proof/run6-step4.png`, `.field-kit/proof/run6-confirm.png`, `.field-kit/proof/run6-closed-toast.png`.
7. `UPDATE venue SET shift_close_enabled = false` → a fresh manager session → 0 "กะ" links in the rail. `.field-kit/proof/run7-flag-off-rail.png`.
8. API and web stopped by PID, `redis130p` stopped, `bar_proof_130` dropped; :3010 / :3011 free.

## AC check
| AC | Met? | Evidence (test / step) | Screenshot *(screen ACs — mandatory)* |
|---|---|---|---|
| 1 | ✅ | `venue-shift-flag.e2e-spec.ts` 3/3; `menu.e2e-spec.ts` 5/5; run proof 1 | n/a (no screen) |
| 2 | ✅ | `shift-close.spec.ts` AC 2 (6 cases); `PosRail.test.tsx`, `pos-routes.test.ts`; `pos-permissions.spec.ts` unchanged and green; run proof 7 | `.field-kit/proof/run7-flag-off-rail.png` — flag off, no กะ; `.field-kit/proof/run4-step2-ticked.png` — กะ in the rail after สต็อก |
| 3 | ✅ | AC 3 case | `.field-kit/proof/AC3-shift-open-none-1280.png` — no-shift state, เปิดกะ only |
| 4 | ✅ | AC 4 (4 cases: lines, trimmed note + one POST on a double click, pending, failure Toast) | `.field-kit/proof/AC4-shift-open-dialog-1280.png` — dialog lines; `.field-kit/proof/AC4-shift-open-pending-1280.png` — pending button |
| 5 | ✅ | AC 5 case | `.field-kit/proof/AC5-shift-open-conflict-1280.png` — "มีกะเปิดอยู่แล้ว", ต้น, 8 ชม. 4 นาที |
| 6 | ✅ | AC 6 (skeleton, error + retry) | `.field-kit/proof/AC6-shift-close-loading-1280.png`; `.field-kit/proof/AC6-shift-close-error-1280.png` |
| 7 | ✅ | AC 7 (2 cases) | `.field-kit/proof/AC7-shift-close-step1-1280.png` — head, badge, window, money, tabs, footer |
| 8 | ✅ | AC 8 (4 cases) | `.field-kit/proof/AC8-shift-close-step2-ticked-1280.png`; `.field-kit/proof/AC8-shift-close-tick-failed-1280.png` |
| 9 | ✅ | AC 9 (6 cases); run proof 5 | `.field-kit/proof/AC9-shift-close-step3-sent-1280.png`; `.field-kit/proof/run5-step3-sent.png` |
| 10 | ✅ | AC 10 case; `_lib/steps.test.ts` | `.field-kit/proof/AC11-shift-close-step4-1280.png` — ✓ ① · ⚠ ② "ยังไม่ตรวจ 1 รายการ" · ⚠ ③ "ติ๊ก 2 · ยังไม่ส่ง" · ● ④, footer ย้อนกลับ / ปิดกะ |
| 11 | ✅ | AC 11 (3 cases) | `.field-kit/proof/AC11-shift-close-step4-1280.png`; `.field-kit/proof/AC11-shift-close-step4-skipped-1280.png`; `.field-kit/proof/AC11-shift-close-step4-clean-1280.png` |
| 12 | ✅ | AC 12 (3 cases); run proof 6 | `.field-kit/proof/AC12-shift-close-confirm-1280.png`; `.field-kit/proof/AC12-shift-close-confirm-unsent-1280.png`; `.field-kit/proof/AC12-shift-close-just-closed-1280.png` |
| 13 | ✅ | AC 13 (2 cases) | `.field-kit/proof/AC13-shift-close-failed-1280.png`; `.field-kit/proof/AC13-shift-close-no-shift-1280.png` |
| 14 | ✅ | AC 14 (4 cases: no horizontal scroll at 1024 and 390, tooltips, sheets) | `.field-kit/proof/AC14-shift-close-step2-long-1024.png`; `.field-kit/proof/AC14-shift-close-step3-long-1024.png`; `.field-kit/proof/AC14-shift-close-step4-1024.png`; `.field-kit/proof/AC14-shift-open-1024.png`; `.field-kit/proof/AC14-shift-open-sheet-390.png`; `.field-kit/proof/AC14-shift-close-step1-390.png`; `.field-kit/proof/AC14-shift-close-step2-390.png`; `.field-kit/proof/AC14-shift-close-step4-390.png`; `.field-kit/proof/AC14-shift-close-confirm-sheet-390.png` |

## Disclosures
- **Spec vs reality gaps:** AC 7's ① side panel is not on the board (closed in Rev 2). The lock's `stepTitle()` regex bug was fixed by an approved e2e-change (`3c08360`). The AC 2 "no GET /venue" check moved to `menu_writer` before the lock (staff already read the venue elsewhere).
- **Compromises:** Steps 6–10 landed in one commit (`f3b2ebc`), because `ShiftScreen` switches between the open state and the stepper, so the parts don't build apart. Follow-ups: `a01f131` (Thai reason labels) and the review fixes. At 390 the phone step labels and footer hint truncate (the POS layout's 88 px rail plus `p-6` leave about 254 px). There's no horizontal scroll and the full step names are in each button's `aria-label`. The shared top bar also crowds at 390; that is DEFECT-023, not this brief.
- **Callers affected:** every `VenueSettingsSchema` consumer — backend `get()` (also feeds the PATCH reply and the `venue.settings_changed` payload, no emit change), frontend mocks / fixtures (`handlers.ts`, `session.fixture.ts`, `OrdersBoard.test.tsx`, `VenueSettingsScreen.test.tsx`), mobile `mocks/venue.ts` (mobile typecheck clean). The `menu` e2e is updated (`74eeefa`). Rail: the mock flag defaults to off, so the locked rail counts (`pos-permissions.spec.ts`, `PosRail.test.tsx`) are unchanged and green.
- **Files outside the code map** (brief §4 / §9): `app/frontend/src/app/pos/settings/policies/_components/PoliciesScreen.test.tsx` — AC-1 timeout 30 s, Field's OK in session (CI timing, not behaviour) · `app/frontend/src/mocks/shift-fixture.ts` (fixture split out of `mocks/shift.ts`, mock-internals bound) · `app/frontend/src/mocks/shift.test.ts` (contract check of the fixtures, frontend.md *Mocks*) · `app/frontend/src/app/pos/shift/_components/**` and `_lib/**` tests are inside §4's `app/pos/shift/**`.
- **Out-of-scope defects found:** none new. CI `SKIP_E2E` is a known temporary switch.
- **Living docs updated / env keys / migrations to run:** `design.md` (*Slices* S③ ✓, *Code map* rows) and `ui.md` (*Frontend brief(s)* → BRIEF-130), commit `69a026e`; `docs/api/openapi.json` regenerated (`9a0d24a`). No env keys, no migrations. Existing databases keep `shift_close_enabled = false` until someone turns it on (`seed:venue` only seeds a new venue).

### Fix round 1 — 22cdec6
- Implementer: kj (Claude Code · Opus 5.5) · audit `docs/audits/BRIEF-130.md` (Cowork, 2026-12-13, CHANGES REQUIRED — one FIX item)
- `#1 [D2 / workflow §3.4] ✓` Reproduced: `git merge origin/main` (`bd75520`, BRIEF-129 `depositPerHead`, DR-063) → 11 conflicted files (`menu.ts`, `venue-settings.test.ts`, `venue-settings.service.ts` + `.spec.ts`, locked `menu.e2e-spec.ts`, `handlers.ts`, `OrdersBoard.test.tsx`, `VenueSettingsScreen.test.tsx`, `session.fixture.ts`, `mobile/src/mocks/venue.ts`, `openapi.json`). Fixed in merge commit `fe58e1a` (parents `62f0678` + `bd75520`, `Approved-by: Field (e2e-change)` — Field OK'd the exact locked diff in session: `menu.e2e-spec.ts` = main + `shiftCloseEnabled: true` after `depositPerHead: null`). Every hunk keeps both fields, and `openapi.json` is regenerated, not hand-merged. One semantic conflict git could not see: BRIEF-129's new contract test literal `venue-settings.test.ts:65` lacked `shiftCloseEnabled` → `f4437a8`. Proof: contracts 311 passed (red 1 → green after `f4437a8`), `menu.e2e-spec.ts` 5/5, live `GET /venue` → `{"depositPerHead":null,"shiftCloseEnabled":true}`.
- Found, not fixed (outside the FIX list): none.
- Gates re-run: contracts lint / typecheck / test 311 · backend lint / typecheck / test 796 · `openapi:check` clean · frontend lint / typecheck / test 647 · mobile typecheck clean. Backend e2e: `menu`, `venue-shift-flag`, `venue-deposit-setting`, `venue-booking-setting`, `shift`, `shift-restock`, `openapi`, `events-cms` 58/58. Full backend e2e 648/649: the one failure, `iam-staff.e2e-spec.ts` (404, the spec has no `app.listen`; the same wrong-server collision as the round-0 `customer-session`), passes 16/16 twice alone. Web e2e: `shift-close`, `pos-permissions`, `bookings` 67/67. Full web e2e 381/382: the one failure, `events-report.spec.ts` "18:00: click opens the report" (URL wait under load), passes 18/18 alone. Logs `.field-kit/logs/f1-*`.
- Run proof: fresh `bar_proof_130` → migrate → `seed:venue` → API :3011 (health 200) → owner `GET /api/venue` → `depositPerHead: null`, `shiftCloseEnabled: true` → API stopped, Redis stopped, DB dropped. No screen changed in this round (venue literals only), so no screenshot was retaken.
- Caller tests: every `VenueSettingsSchema` consumer re-run above (contracts, backend unit + venue / menu e2e, frontend unit, mobile typecheck).
- **Pushed with `--no-verify`** (Field's OK in session, 2026-12-13): the pre-push hook (`ops/gates/pre-push.sh`, turbo typecheck + affected unit tests in parallel) failed twice, each time on a different unrelated test timing out under load. First run: backend `data-source.spec.ts`, frontend `PhotoField.test.tsx`, mobile `orders-live.test.tsx`; second run: frontend `MenuEditor.test.tsx` at 15.4 s. Each passes alone, and every package passes run on its own: contracts 311, backend 796, frontend 647, mobile 170 (`pp-mob-full`). CI runs the same affected unit tests on the push.
