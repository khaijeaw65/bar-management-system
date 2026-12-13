# Handoff — BRIEF-135 Owner reads P&L and margin per item on screen (expenses-pnl F⑤)

| | |
|---|---|
| **Implementer** | kj (Claude Code) · **Brief revision** 4 · **Date** 2026-12-13 |
| **Branch** | `feat/BRIEF-135-finance-pnl-web` (worktree `.worktrees/BRIEF-135`) |
| **Status** | Audit PASS |

> Committed as S. After the push, append **Work commit** and **CI run** below (uncommitted — they land in the ship commit H).

**Work commit:** `23873923d595ae90b8b72225636ceb8f8a096b09` · **CI run:** https://github.com/khaijeaw65/bar-management-system/actions/runs/49108722503 — green after one rerun of the failed job. The first attempt failed in `app/mobile` `src/__tests__/app/tables.test.tsx` (timeout "Unable to find an element with testID: seat-call-T2"); this branch changes no file under `app/mobile`, and the frontend's 138 test files passed in both attempts. e2e is skipped in CI until 2026-12-14.

## Gates
| Gate | Command | Exit | Result |
|---|---|---|---|
| Lint | `pnpm --filter @bar/frontend lint` | 0 | clean |
| Typecheck | `pnpm --filter @bar/frontend typecheck` | 0 | clean |
| Unit | `pnpm --filter @bar/frontend test` | 0 | 708 passed (138 files) |
| e2e, full web suite | `playwright test -c <slow config> --workers=3` (see note) | 0 | 452 passed — run before the review-fix commit |
| e2e, after the review fixes | the 5 affected specs: `finance-pnl`, `finance-pnl-items`, `finance-expenses`, `finance-recurring-categories`, `reports` | 0 | 48 passed |

**Note on e2e.** CI skips e2e until 2026-12-14 (`SKIP_E2E`, `.github/workflows/ci.yml:80-89`), so a green CI on S is not e2e proof; the runs above are local. The Playwright command was `pnpm --filter @bar/frontend exec playwright test` with a temporary, uncommitted config that only raised `webServer.timeout` to 900 s (this Mac was at load 30–50 while other sessions ran). Tests, assertions and timeouts per test (60 s) are the committed ones. An earlier run of the finance specs had 6 failures: five were the 390 px overflow of the period picker (fixed in `c82ebac`), one was `error, then ลองอีกครั้ง refetches (pnl·8)` timing out on the retry click under load; it passed in 2 reruns and in both full runs — I could not reproduce it.

## Acceptance lock
Lock commit `36ffbbb` (pushed right after Step 0) · CI run on it: https://github.com/khaijeaw65/bar-management-system/actions/runs/49106101137 (green; e2e skipped there) — red output, local, 28 of 28 cases failing on an assertion about the missing screens:
```text
28 failed
  [chromium] › e2e/finance-pnl.spec.ts:72:7 › AC 1 — a full month › hero, cards, statement, buckets and loss of พ.ย. (pnl·1)
    Error: expect(locator).toBeVisible() failed
    Locator: getByRole('heading', { name: 'กำไรขาดทุน (P&L)', level: 1 })   Expected: visible   Error: element(s) not found
  [chromium] › e2e/finance-pnl-items.spec.ts:72:7 › AC 6 — margin per item › the month's rows … (items·1)
    Locator: getByRole('heading', { name: 'กำไรต่อเมนู', level: 1 })   Expected: visible   Error: element(s) not found
  [chromium] › e2e/finance-recurring-categories.spec.ts:313 › owner: the entry link on รายงาน opens P&L
    Error: expect(page).toHaveURL(expected) failed   Expected pattern: /\/pos\/reports\/pnl$/   Received string: "http://localhost:3100/pos/reports/pnl/expenses"
  [chromium] › e2e/finance-pnl.spec.ts:348:7 › AC 7 … Forbidden
    Locator: getByRole('heading', { name: 'ไม่มีสิทธิ์' })   Expected: visible   (the route has no page yet)
```
Already true today: none. (A first red attempt ran no tests: the dev server missed its 120 s start-up window under load.)

Names used (never guessed):
- `GET /api/pnl?period&date` and `GET /api/pnl/items?period&date` → `app/packages/contracts/src/schemas/finance.ts:124` (`PnlQuerySchema`), `:166` (`PnlSchema`), `:179` (`PnlItemSchema`); path and query read by BRIEF-134's request-capture pattern `e2e/purchasing-orders.spec.ts:65-72` (`captureGets`).
- `window.__posMock.finance.control({ kind: 'pnlMode' | 'itemsMode', mode })` → brief §4 / §6 (added to `FinanceControl`, `src/mocks/finance.ts:23-26`); `__posMock.setRole('no_finance')` → `src/mocks/permissions.ts:4`; route rule `src/lib/permissions/pos-routes.ts:19`.
- Figures and strings → CD-22 board constants `Screen.dc.html:100-107`, `:164-168`, `:171`, `:246` via brief P-5, P-6, P-10 (recomputed: October's net is ฿56,900, see Brief check).
- Screen locators (roles, aria-labels, test id `pnl-bar`) are the executor's own, written in the spec and built to match: `ช่วงเวลา` radiogroup, `เลือกเดือน|วัน|ปี` pickers, `ตัวเลขหลัก`, `ตัวเลขประกอบ`, `งบกำไรขาดทุน` table, `บรรทัดออเดอร์`, `สูญหาย`, `กำไรสุทธิรายเดือน`, `กรองสูตร`, `เรียงตาม`, `กำไรต่อเมนู` table.

## Owner approvals
| Trailer | Commit | What the owner OK'd (file + change) | Date |
|---|---|---|---|
| `Approved-by: Field (e2e-change)` | `36ffbbb` | `app/frontend/e2e/finance-recurring-categories.spec.ts:313-323` only: the test "owner: the entry link on รายงาน opens ค่าใช้จ่าย" → "… opens P&L" (URL `/pos/reports/pnl`, h1 `กำไรขาดทุน (P&L)`, 5 sub-nav pages, checked radio `P&L`). OK given with brief Rev 4 "Ready" (brief §9, changelog Rev 4, Field in session 2026-12-13 17:39). | 2026-12-13 |

## Pre-handoff review
subagent (fresh, `general-purpose`) · opus (builder is Sonnet) · 0 Must · 6 Suggest: 3 fixed in `884d593` (year-chart cast, `pnl.months ?? []` fallback, chip accessible names), 3 open (year-view expense links open January per P-8; the ต้นทุนขาย `title` hint is not keyboard-reachable — it is how the board draws it; stray `tsconfig.json` / temp Playwright config — both removed, never committed) · 2026-12-13.

## Brief check
pass · 2026-12-13 (execute §1b) — gaps found: 5 · sent back to the planner, closed in brief Rev 4 (AC 1 / P-6 October net ฿56,900 not ฿56,800; §9 unlock of the BRIEF-134 entry-link test; hero comparison text; P&L ↔ items keep the period; empty-state title per unit). Gate baseline on `main`: green (https://github.com/khaijeaw65/bar-management-system/actions/runs/49096368053).

## Builder's choices
| Item | Chosen | Why (inside the bound) |
|---|---|---|
| Component names, file split | `pnl/_components/{PeriodBar,PeriodStepper,PnlHero,PnlCards,Statement,StatementLine,BucketsCard,LossCard,YearChart,PnlNotices,PnlStates,PnlReport,PnlScreen,CompareSwitch,DeltaText}`, `items/_components/{ItemsScreen,ItemsReport,ItemsFilters,ItemsTable,ItemsRow}`, lib `period.ts` `pnl-view.ts` `cards.ts` `statement.ts` `items-view.ts` | all inside `pos/reports/pnl/**` |
| Fixture figures beyond P-6 / P-5 | previous `buckets` copy the same board line counts; `months[].revenue` / `grossProfit` copy `netProfit` (not shown); items for a past month other than พ.ย. = none (empty), as P-6's "any other query → zero"; mock `byCategory` in the real API's order (largest first, `pnl-figures.ts expensesByCategory`) | copied from board constants / the real API's rule for that state |
| Layout of cards, buckets, loss (P-9) | `ul` 1 / 2 / 4 columns at <640 / 640–1279 / ≥1280 px; desktop right column = buckets + loss (`xl:grid-cols-3`) | inside ui.md Behaviour 1 |
| Chart | local recharts `BarChart`, bars as `Rectangle` with `data-testid="pnl-bar"`; running month dashed | brief P-4, no new dependency |
| Compare badge | the board's neutral `เทียบ …` chip beside the jump button, built locally from the period and today (`period.ts compareBadge`) on both pages | board draws it on pnl and items; no brief row |
| Items loading / error copy | skeleton "กำลังโหลดกำไรต่อเมนู"; error as P&L's "โหลด P&L ไม่สำเร็จ" | ui.md "(as pnl·7 / pnl·8)" |
| Weekday names | a fixed list `อา. จ. อ. พ. พฤ. ศ. ส.` (board `pkDay`) instead of `Intl` | `Intl`'s short form differs by ICU version ("พฤหัส") |

## Questions the brief did not answer
- Year view, "ดูรายการ ›" on a category: P-8 / AC 8 say `?month=<month of date>`, and the year's `date` is 1 January, so the link opens January's expenses. Built as written; Field may want "this month" or the whole year instead.
- An expense category that only the previous span has is not listed (AC 8 lists `current.expenses.byCategory`); the previous column therefore cannot show it, and the group's previous total still includes it.
- AC 8 gives รายได้อื่น a collapsible group with nothing under it until F③; built as written (toggle with `aria-expanded`, no rows).
- Zero-profit months draw no bar in the year chart (recharts draws no rectangle for 0); their label "0.0k" and month name still show. Seen with real data, not in the mock (every mock month has a profit).
- The hero text under day view ("รายได้ − ต้นทุนขาย − คอมพ์ − ของเสีย") omits สูญหาย although `grossProfit` subtracts it; copied from the board.

## Read beyond the Read list
- `docs/rules/frontend.md`, `docs/rules/reviews.md` §5, `docs/rules/audit.md` — required by execute.
- `app/backend/src/modules/finance/domain/pnl-period.ts`, `pnl-figures.ts` — the real previous-span rule and the `byCategory` order, so the mock matches the API (AC 8 "API order").
- `app/frontend/e2e/finance-recurring-categories.spec.ts:295-325`, `finance-expenses.spec.ts` — the locked BRIEF-134 test the entry-link change would break (brief check gap 2).
- `.github/workflows/ci.yml` — to learn that CI skips e2e (`SKIP_E2E`).
- `docs/briefs/BRIEF-087-*.md` §7 and `docs/handoffs/BRIEF-134.md` *Run proof* — the stack recipe BRIEF-131 §7 builds on.

## Run proof
Live stack, no MSW: throwaway DB `bar_proof_135` on the infra Postgres (created → `migration:run` → `seed:venue` → `seed:menu`), Redis `redis135p` on :6435, API `nest start` on :3011 (`DEMO_LOGIN_ENABLED=true`, health 200 `{"status":"ok","db":"up"}`), web `next dev` on :3010 (`NEXT_PUBLIC_API_URL=http://localhost:3011/api`, mocking unset). Orders placed as BRIEF-131 §7 (Jameson with opening cost, recipe, 3-glass order accepted, one comped, one voided after accept, one voided while pending) plus one manual expense ฿2,800.00 (ค่าน้ำค่าไฟ, today). Driven by a throwaway Playwright spec and config (deleted, not committed). Torn down after: API, web, `redis135p` and the DB removed, :3010 / :3011 / :6435 free.
1. API (owner login): `GET /pnl` day / month / year / `pnl/items` → 200; day has no `netProfit`; month and year `partial true`; revenue ฿120.00, costSold ฿50.14, comps ฿50.14, waste ฿50.14, buckets sold 1 · comp 1 · waste 1 · returned 1, expenses ฿2,800.00, net ฿−2,830.42; year has 12 `months`; items → ช้างดราฟต์ qty 1, revenue ฿120.00, cost ฿50.14, profit ฿69.86, margin 58.2, `hasRecipe true`.
2. Web, owner: รายงาน → "กำไรขาดทุน · ค่าใช้จ่าย" opens `/pos/reports/pnl` (the new target); month shows the live figures; วัน → hero "กำไรขั้นต้น", no กำไรสุทธิ row; ปี → chart with the 12 month labels, 1 bar drawn (only December is non-zero); "ดูกำไรต่อเมนู" opens the items table for the same period; 390 px month view renders. The web made 200 responses to `/pnl?period=month&date=2026-12-01`, `…day&date=2026-12-13`, `…year&date=2026-01-01`, `/pnl/items?period=month&date=2026-12-01`. `.field-kit/proof/live-pnl-month.png`, `live-pnl-day.png`, `live-pnl-year.png`, `live-items-month.png`, `live-pnl-390.png`.
3. Web, manager: `/pos/reports/pnl` → "ไม่มีสิทธิ์"; 0 `/api/pnl` requests from the web; `GET /pnl` as manager → 403. `.field-kit/proof/live-pnl-manager-denied.png`.

## AC check
| AC | Met? | Evidence (test / step) | Screenshot *(screen ACs — mandatory)* |
|---|---|---|---|
| 1 | ✅ | `finance-pnl.spec.ts` AC 1 (hero ฿61,500 "+8.1 % vs ต.ค. ฿56,900", 4 cards, 6 statement rows with .00, ฿145,000.00 group, buckets, loss, request `?period=month&date=2026-11-01`) · run proof 2 | `.field-kit/proof/AC1-pnl-month.png` — พ.ย. hero, cards, statement, buckets, loss |
| 2 | ✅ | AC 2 five cases (running month, past day, today, year with 12 bars / dashed ธ.ค., unit / prev / next / jump / picker + P-3 dates, `?month=` P-8) | `.field-kit/proof/AC2-pnl-running-month.png` · `AC2-pnl-day.png` · `AC2-pnl-today.png` · `AC2-pnl-year.png` |
| 3 | ✅ | AC 3 no-recipe warning + link `/pos/reports/pnl/items?period=month&date=2026-11-01` | `.field-kit/proof/AC3-pnl-no-recipe.png` — warning with the link |
| 4 | ✅ | AC 4 skeleton → figures, error → ลองอีกครั้ง → figures (request count rises), empty per unit | `.field-kit/proof/AC4-pnl-loading.png` · `AC4-pnl-error.png` · `AC4-pnl-empty.png` |
| 5 | ✅ | AC 5 1024 cards 2×2, 390 phone (previous column hidden, Δ % under the amount, Select sub-nav, no `main` overflow) for month / day / year / open group · run proof 2 | `.field-kit/proof/AC5-pnl-1024.png` · `AC5-pnl-390-month.png` · `AC5-pnl-390-day.png` · `AC5-pnl-390-year.png` · `AC5-pnl-390-open-group.png` |
| 6 | ✅ | `finance-pnl-items.spec.ts`: 7 rows with figures and footnote, margin sort, chips 7 · 6 · 1 and the no-recipe row, day / running month / year re-request and rescale, empty, long name, P&L → items → P&L with the same period, 390 columns · run proof 2 | `.field-kit/proof/AC6-items-profit.png` · `AC6-items-margin.png` · `AC6-items-no-recipe.png` · `AC6-items-day.png` · `AC6-items-empty.png` · `AC6-items-long.png` · `AC6-items-390.png` |
| 7 | ✅ | AC 7 both pages Forbidden, no `/api/pnl*` request · run proof 3 (manager, live 403) | `.field-kit/proof/AC7-pnl-denied.png` · `.field-kit/proof/live-pnl-manager-denied.png` |
| 8 | ✅ | AC 8 groups closed (`aria-expanded`), ต้นทุนขาย / ค่าใช้จ่าย open to their lines in API order with "ดูรายการ ›" links, รายได้อื่น opens no rows, switch shows / hides the previous column and its Δ / "ใหม่" | `.field-kit/proof/AC8-pnl-groups-open.png` · `AC8-pnl-compare.png` |

## Disclosures
- **Spec vs reality gaps:** the brief's October net (฿56,800, +8.3 %) did not match its own board constants (฿56,900, +8.1 %); corrected in Rev 4. On the live API, zero-profit months draw no bar (see Questions).
- **Compromises:** CI skips e2e until 2026-12-14, so e2e evidence is local only. `pnl·8` (error retry) timed out once under load and passed in all later runs; not reproduced.
- **Callers affected:** `FinanceSelect` (new optional `hideLabel`; its BRIEF-134 callers unchanged) and `useFinanceMonth` / `PnlSubNav` / `sub-nav.ts` (shared with the expense, recurring and category pages) — `finance-expenses`, `finance-recurring-categories` and `reports` e2e re-run: 48 passed with the new specs; full web e2e 452 passed.
- **Files outside the code map** (brief §4 / §9) — each with why: `pnl/_components/FinanceSelect.tsx` — the period picker's label is screen-reader only (`hideLabel`); new files inside `pos/reports/pnl/**` (Builder's choice, bound): `_hooks/usePeriod.ts`, `_hooks/usePnlQueries.ts`, `_lib/period.ts` (+ test), `_lib/cards.ts`, `_lib/statement.ts`, `_lib/sub-nav.test.ts`, `items/_lib/items-view.ts` (+ test), the components named above.
- **Out-of-scope defects found:** none.
- **Living docs updated / env keys / migrations to run:** `docs/features/expenses-pnl/ui.md` (*Frontend brief(s)* row, PG8, PG9, as unlocked in §9). No env keys, no migrations, no new dependency.
