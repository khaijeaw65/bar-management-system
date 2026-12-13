# Handoff — BRIEF-134 Owner manages expenses, recurring costs and categories on screen (expenses-pnl F④)

| | |
|---|---|
| **Implementer** | kj (Claude Code · Opus 5.5) · **Brief revision** 3 · **Date** 2026-12-13 |
| **Branch** | `feat/BRIEF-134-finance-expenses-web` (worktree `.worktrees/BRIEF-134`) |
| **Status** | Audit PASS |

> Committed as S. After the push, append **Work commit** and **CI run** below (uncommitted — they land in the ship commit H).

**Work commit:** `bfa2d16` · **CI run:** https://github.com/khaijeaw65/bar-management-system/actions/runs/49092802186 (green)

## Gates
| Gate | Command | Exit | Result |
|---|---|---|---|
| Setup | `pnpm install && pnpm --filter @bar/contracts build` | 0 | `setup.log` |
| Lint | `pnpm --filter @bar/frontend lint` | 0 | `fe-lint.log` |
| Typecheck | `pnpm --filter @bar/frontend typecheck` | 0 | `fe-typecheck.log` |
| Unit | `pnpm --filter @bar/frontend test` | 0 | 133 files / 669 passed (`fe-unit.log`) |
| e2e (this brief + affected) | `npx playwright test e2e/finance-expenses.spec.ts e2e/finance-recurring-categories.spec.ts e2e/reports.spec.ts e2e/pos-permissions.spec.ts e2e/pos-void-comp.spec.ts e2e/settings-groups-policies.spec.ts e2e/settings-staff.spec.ts` (in `app/frontend`, `run.sh --heavy`) | 0 | 37 passed (`e2e-local.log`) — the brief's two specs: 19 / 19 |
| e2e (full) | `pnpm --filter @bar/frontend test:e2e` through `run.sh --heavy` (audit round 1 #2 — Field's one-time exception, 2026-12-13 16:45; CI skips e2e until 2026-12-14) | 1 | at `bfa2d16`: 401 tests — 396 passed, 5 failed, 4.0 min (`fe-e2e-full.log`). None of the 5 is a spec this branch touches; each failed on a 5 s URL / heading wait while `next dev` compiled a route on first visit: `order-entry-stock.spec.ts:68`, `order-entry.spec.ts:5`, `purchasing-orders.spec.ts:347`, `settings-staff.spec.ts:34`, `shift-close.spec.ts:151`. Re-run alone: 5 / 5 passed, exit 0 (`fe-e2e-rerun5.log`); their 5 spec files in full: 84 / 84 passed, exit 0 (`fe-e2e-rerun5-files.log`) |
| Bans · lock | `bash scripts/field-kit/check-bans.sh origin/main` · `bash scripts/field-kit/check-lock.sh` | 0 · 0 | `bans: pass` · `lock: pass — BRIEF-134 locked at 41548d6` |

## Acceptance lock
Lock commit `41548d6` (pushed right after Step 0) · CI run on it: https://github.com/khaijeaw65/bar-management-system/actions/runs/49089332399 (success — CI's e2e job did not fail on the new red specs) · local red: 19 failed / 0 passed, every case on a missing screen element (red log kept at `.field-kit/state/BRIEF-134-step0-red.log` in the main checkout):
```text
1) finance-expenses.spec.ts:85 › AC 1 … Locator: getByRole('heading', { name: 'ค่าใช้จ่าย · ธ.ค. 2569', level: 1 }) — element(s) not found
2) finance-recurring-categories.spec.ts:79 › AC 7 … Locator: getByRole('heading', { name: 'ค่าใช้จ่ายประจำ', level: 1 }) — element(s) not found
18) finance-recurring-categories.spec.ts:293 › AC 10 … Locator: getByRole('heading', { name: 'ไม่มีสิทธิ์' }) — element(s) not found
```
Names used (never guessed): request / response shapes `ExpenseWriteSchema`, `FinancePinSchema`, `CreateRecurringExpenseSchema`, `UpdateExpenseCategorySchema`, `ExpenseRowSchema`, `RecurringExpenseSchema` → `app/packages/contracts/src/schemas/finance.ts:55-121` · routes `/api/expenses`, `/api/expense-categories`, `/api/recurring-expenses`, `/:id/end` → `app/backend/src/modules/finance/infrastructure/http/{expenses,expense-categories,recurring-expenses}.controller.ts` · denied heading "ไม่มีสิทธิ์" → `app/frontend/src/app/pos/_components/RequirePermission.tsx:19` · `__posMock.<area>.control / writes()` → `e2e/purchasing-orders.spec.ts:15-60` · `__posMock.setRole` → `app/frontend/src/mocks/handlers.ts` `posMockControls.setRole` · clock → `e2e/events-report.spec.ts:24` · DateField segments → `e2e/purchasing-receipts.spec.ts:213-224` · `ToggleButtonGroup` renders `radiogroup` / `radio` (probed with a throwaway Vitest render before the lock, not committed) · board copy → CD-22 `Screen.dc.html:204-250` and line 53 (dialogs).

## Owner approvals
none

## Pre-handoff review
subagent · sonnet (fresh context) · 0 Must · 3 Should fixed in `fix(BRIEF-134): pre-handoff review` (category ปิดใช้ / เปิดใช้ failure now shows a Toast; the expense total names the source chip when one filters it — "รวม พ.ย. 2569 · บันทึกเอง (9 รายการ)"; stray run logs under `app/frontend/.field-kit/` moved to the root `.field-kit/logs/`, never staged) · 1 Note fixed (categories skeleton while the month loads) · 1 Suggest open (FE-27 react-hook-form — not installed; adding it is a dependency, Guard) · 2026-12-13. After the fix: pnl + mock unit 10 files / 34 passed, the brief's 2 specs 19 / 19, lint 0.

## Brief check
Rev 2: pass · 2026-12-13 — gaps found: 5 · sent back to the planner (lessons BRIEF-134-L-1 … L-5) → Rev 3 Ready (Field, 2026-12-13 15:38). Rev 3: pass · 2026-12-13 — gaps found: 0. Gate baseline on `main`: green (`ci-wait.sh origin/main --no-wait` → run 49086919689 on `691c752`).

## Builder's choices
| Item | Chosen | Why (inside the bound) |
|---|---|---|
| File split | shared pieces in `pnl/_components` (`PnlHead`, `FinanceDialogFrame`, `FinanceField`, `FinanceSelect`, `FinancePinDialog`, `InfoLine`), `pnl/_hooks` (`useFinanceMonth`, `useFinanceQueries`), `pnl/_lib` (`months`, `money`, `errors`, `categories`); each page has its own `_components` / `_hooks` / `_lib` | inside the code-map folders; FE-08 keeps the three pages from importing each other's private folders, so what two pages share sits one level up under `pnl/` |
| Shared month (P-2) | `?month=YYYY-MM` in the URL; the sub-nav links carry it; no `?month` = the current business month (venue cutoff) | the categories page reads the expenses page's month with no shared client store (FE-22) |
| Fixture ids · the 22 generated rows (P-3) | ids `f1…` categories, `f2…` templates, `f3…` expenses (`mocks/finance-fixture.ts`); 1 recurring อินเทอร์เน็ต ฿890 + 7 manual อื่นๆ (฿4,200) + 11 receipt (฿21,270) + 3 event (฿14,000); ค่าซ่อม also holds the 11 older board E12 rows so its delete confirm lists 12 (฿21,840, ก.พ.–พ.ย. 2569) | totals and counts exactly as P-3 (30 / ฿242,700.00 → 31 / ฿245,500.00); `finance.test.ts` asserts them |
| Dialog layout | a HeroUI Modal on the POS, a bottom Drawer below 640 px (`FinanceDialogFrame`, mirrors `ShiftDialogFrame`) | board phone add / delete sheets; AC 11 |
| Expense table at 390 | one `<table>`; below `sm` each row wraps: title left, amount right, "date · category · source" under them | board `phone · 390` stacked rows; the row header keeps its exact name |
| Date in the expense dialog | en-GB `DateField` (as `MarkPaidDialog`) with a line under it in the board's form "30 พ.ย. 2569" (P-2 formatter) | proven segment typing in e2e; the board text still shows |
| Row trash on manual rows | the board's trash icon beside the pencil, and AC 5's ลบ in the edit dialog — both open the same PIN dialog | board EX row draws both |
| Category toggle | the menu says เปิดใช้ on an inactive category (board draws ปิดใช้ only on active ones) | the API's `isActive: true` path needed a way in |
| Retry | the finance reads set `retry: false` | their error states have ลองอีกครั้ง (purchasing pattern); default retries hid expenses·10 for ~7 s |

## Questions the brief did not answer
- **§6 AC 1 row says "31 rows, total ฿245,500.00" for the default mock**, while P-3 and §6 row 8–9 say the default is 30 rows / ฿242,700.00 (31 after the J1 save). The locked spec asserts 30 / ฿242,700.00 on open and 31 / ฿245,500.00 after the J1 save — both from the brief's own P-3.
- **`apiDelete` had no body**, but `DELETE /expenses/:id` and `DELETE /expense-categories/:id` take `{ pin }` (BRIEF-122). `lib/api/client.ts` gained an optional `body` argument (3 lines) — outside the code map, below.
- **P-7 says "a button"**; it navigates, so it is a `Link` styled with `buttonVariants` (the `ReportButton` pattern). The locked e2e finds it by its text, not its role.
- **The add-recurring dialog is not drawn**; its fields follow the create body (ชื่อรายการ · หมวด · จำนวน / เดือน · เริ่มเดือน).

## Read beyond the Read list
- `docs/rules/frontend.md`, `docs/rules/reviews.md` §2 / §5 — rule IDs and the review rows (required by execute).
- `app/backend/src/modules/finance/**` controllers, `finance-pin.service.ts`, `recurring-expense.service.spec.ts:77` — route list, PIN rule and "end ⇒ ended at once" (the L-4 gap) for the mock and the brief check.
- `docs/design/CD-22-handoff.md` rev 3 — the per-category counts P-3 cites.
- `app/frontend/src/app/pos/shift/_components/ShiftDialogFrame.tsx`, `stock/purchasing/receipts/_components/MarkPaidDialog.tsx`, `reservations/events/_components/ReportButton.tsx` — patterns mirrored.

## Run proof
Live stack, no MSW: throwaway DB `bar_proof_134` on the infra Postgres (created → `migration:run` → `seed-venue-main`), Redis `redis134p` on :6434, API :3011 (`DEMO_LOGIN_ENABLED=true`, health 200), web :3010 (`next dev`, `NEXT_PUBLIC_API_URL=http://localhost:3011/api`, mocking unset). Driven by a throwaway Playwright script (not committed).
1. Owner demo login → `PUT /me/pin { pin: "1234" }` 200. รายงาน shows "กำไรขาดทุน · ค่าใช้จ่าย" → it opens `/pos/reports/pnl/expenses` (empty month). `.field-kit/proof/run2-reports-entry.png`, `.field-kit/proof/run2-expenses-empty.png`.
2. บันทึกค่าใช้จ่าย: ค่าน้ำค่าไฟ · 2800 · 30/11/2026 · "ค่าน้ำ พ.ย." → Toast "บันทึกแล้ว · ค่าน้ำ พ.ย. ฿2,800.00"; month พ.ย. 2569 shows the row; `GET /expenses?month=2026-11` → one manual row, amount `2800.00`, incurredOn `2026-11-30`. `.field-kit/proof/run3-add-dialog.png`, `.field-kit/proof/run3-expenses-nov.png`.
3. Edit → ฿3,000.00 in the row. Delete from the edit dialog: PIN 0000 → "PIN ไม่ถูกต้อง — ลองอีกครั้ง"; 1234 → Toast "ลบค่าใช้จ่าย ค่าน้ำ พ.ย. แล้ว", empty month, `GET` → `[]`. `.field-kit/proof/run5-expense-pin-invalid.png`.
4. ค่าใช้จ่ายประจำ: add ค่าเช่า ฿25,000 (this month) → เปลี่ยนจำนวน ฿27,000 → Toast "เปลี่ยนค่าเช่าแล้ว"; add อินเทอร์เน็ต ฿890 → สิ้นสุด. `GET /recurring-expenses` → ค่าเช่า 27000 from 2027-01-01 `upcoming` · ค่าเช่า 25000 2026-12-01 → 2026-12-31 `ended` · อินเทอร์เน็ต 2026-12-01 → 2026-12-31 `ended`. `.field-kit/proof/run6-recurring-change.png`, `.field-kit/proof/run6-recurring-open.png`, `.field-kit/proof/run6-recurring-ended.png`.
5. Setup through the API: a ค่าซ่อม expense (฿3,500, 20 พ.ย.) and an upcoming ค่าซ่อม template (ดูแลเครื่องทำน้ำแข็ง ฿600 from 2027-01). หมวด (พ.ย.): add ค่าโฆษณา → ปิดใช้ (Toast); ลบหมวด ค่าซ่อม lists the expense and the template "จะสิ้นสุดวันนี้" → PIN 1234 → Toast; ลบหมวด ค่าโฆษณา (empty) → Toast. ค่าใช้จ่าย shows "ค่าซ่อม (ลบแล้ว)". DB: the template's `active_until` = `2026-12-13`; `GET /expense-categories` no longer lists either. `.field-kit/proof/run7-categories.png`, `.field-kit/proof/run7-category-delete.png`, `.field-kit/proof/run7-categories-after.png`, `.field-kit/proof/run7-expenses-deleted-category.png`.
6. 390: the expenses list and the add sheet. `.field-kit/proof/run8-expenses-390.png`, `.field-kit/proof/run8-add-sheet-390.png`.
7. Manager demo login: `/pos/reports/pnl/expenses` → "ไม่มีสิทธิ์"; รายงาน has 0 entry links; 0 finance requests from the web; `GET /expenses` → 403. `.field-kit/proof/run9-manager-denied.png`.
8. API and web stopped, `redis134p` removed, `bar_proof_134` dropped; :3010 / :3011 / :6434 free.

## AC check
| AC | Met? | Evidence (test / step) | Screenshot *(screen ACs — mandatory)* |
|---|---|---|---|
| 1 | ✅ | `finance-expenses.spec.ts` AC 1 (13 months, 30 rows, ฿242,700.00, chips 30/9/3/12/4/2, API order) · run proof 2 | `.field-kit/proof/AC1-expenses-list.png` — พ.ย. 2569 list, chips, total |
| 2 | ✅ | AC 2–3 J1 (reminder line, 6 categories, date default, POST body, Toast, 31 / ฿245,500.00) · run proof 2 | `.field-kit/proof/AC2-expense-add.png` — filled dialog · `.field-kit/proof/AC2-expense-saved.png` — new row and total |
| 3 | ✅ | AC 2–3 invalid (Alert "แก้ 2 จุด", two field errors, no POST) | n/a (covered by the e2e assertions; same dialog as AC 2) |
| 4 | ✅ | AC 4–5 edit (prefilled, PATCH body, locked rows with "แก้ที่ต้นทาง") · run proof 3 | `.field-kit/proof/AC1-expenses-list.png` — pencils on manual rows, locks on the others |
| 5 | ✅ | AC 4–5 delete (0000 inline, 1234 → gone, 29 / ฿227,100.00, DELETE bodies) · run proof 3 | `.field-kit/proof/AC5-expense-pin-invalid.png` — PIN error · `.field-kit/proof/AC5-expense-deleted.png` — row gone |
| 6 | ✅ | AC 6 empty and error + retry | `.field-kit/proof/run2-expenses-empty.png` — empty month (live) |
| 7 | ✅ | AC 7 four cases (status badges, add, J2 order `end` → `POST`, end) · run proof 4 | `.field-kit/proof/AC7-recurring-list.png` · `.field-kit/proof/AC7-recurring-changed.png` · `.field-kit/proof/AC7-recurring-end.png` |
| 8 | ✅ | AC 8 counts per category for พ.ย. (30), system row locked, add / rename / ปิดใช้ · run proof 5 | `.field-kit/proof/AC8-categories.png` · `.field-kit/proof/AC8-category-menu.png` |
| 9 | ✅ | AC 9 J3 (12 rows ฿21,840.00, latest 3, ดูทั้งหมด, template, 0000 → 1234, header 30 → 29, "(ลบแล้ว)") and empty ค่าโฆษณา · run proof 5 | `.field-kit/proof/AC9-category-delete.png` · `.field-kit/proof/AC9-category-pin-invalid.png` · `.field-kit/proof/AC9-category-deleted.png` |
| 10 | ✅ | AC 10 no_finance on the 3 pages (Forbidden, 0 finance requests, no entry) · owner entry → expenses · run proof 7 (manager, live 403) | `.field-kit/proof/AC10-finance-denied.png` · `.field-kit/proof/run9-manager-denied.png` |
| 11 | ✅ | AC 11 1024 and 390 (Select sub-nav, no `main` overflow, amount right of title, bottom sheet) · run proof 6 | `.field-kit/proof/AC11-expenses-1024.png` · `.field-kit/proof/AC11-expenses-390.png` · `.field-kit/proof/AC11-expense-add-sheet-390.png` |

## Disclosures
- **Spec vs reality gaps:** §6 AC 1 row's "31 / ฿245,500.00" vs P-3 (above). Board J2·3 / rec·12 drift is recorded in `ui.md` PG5 (planning) and PG6 / PG7 (this brief).
- **Compromises:** none.
- **Callers affected:** `apiDelete` gained an optional third argument; its 3 existing callers (`venue-profile.ts:31`, `inventory.ts:55`, `menu.ts:104`) pass none — unchanged behaviour (full unit suite green). `ROLE_CODES.manager` loses `finance:manage` (§4) — the IAM mock's manager policy mirrors it; settings e2e re-run green.
- **Files outside the code map** (brief §4 / §9) — each with why:
  - `app/frontend/src/lib/api/client.ts` — `apiDelete` body for the `{ pin }` deletes (see Questions).
  - `app/frontend/src/mocks/finance-fixture.ts` — the P-3 fixture split from `mocks/finance.ts` (as `shift-fixture.ts`), so the handler file stays readable.
  - `app/frontend/src/app/pos/reports/pnl/_components/*`, `_hooks/*`, `_lib/*` beyond `PnlSubNav.tsx` / `sub-nav.ts` / `FinancePinDialog.tsx` — shared by the three pages (Builder's choice: file split inside the `pnl/` folder).
- **Out-of-scope defects found:** none.
- **Living docs updated / env keys / migrations to run:** `docs/features/expenses-pnl/ui.md` — *Frontend brief(s)* row, *Design gaps* PG6, PG7. No env keys, no migrations. The lessons BRIEF-134-L-1 … L-5 sit in `docs/lessons.md` in the main checkout (uncommitted) — they reach `main` through the docs-branch line, not this branch.

### Fix round 1 — d9fc528
- Implementer: kj (Claude Code · Opus 5.5)
- `#2 [D2] ✓` before: the *Gates* row "e2e (full)" said "Not run locally" (and CI skips e2e) → `pnpm --filter @bar/frontend test:e2e` run once through `run.sh --heavy` at `bfa2d16`: 396 passed / 5 failed (`fe-e2e-full.log`). The 5 are outside this brief's specs and all timed out on a first-visit route compile under load; alone 5 / 5 passed and their spec files in full 84 / 84 passed (`fe-e2e-rerun5.log`, `fe-e2e-rerun5-files.log`). Row updated in `d9fc528`.
- `#1 [U2] ✓` (Suggest) `.field-kit/proof/AC8-category-menu.png` retaken from the MSW dev build (`next dev` :3110, clock 10 ธ.ค. 2569) after the menu's enter animation finished — เปลี่ยนชื่อ · ปิดใช้ · ลบหมวด legible. Throwaway script, not committed; :3110 stopped.
- Found, not fixed (outside the FIX list): none.
- CI on `d9fc528`: green — https://github.com/khaijeaw65/bar-management-system/actions/runs/49095388798 (still `SKIP_E2E`).
- Gates re-run: no runtime file changed this round (docs only), so lint / typecheck / unit / run proof stand from S `bfa2d16`; the full web e2e above is this round's run. Caller tests: n/a.
