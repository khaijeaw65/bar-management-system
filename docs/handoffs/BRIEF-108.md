# Handoff — BRIEF-108 Owner counts stock blind, reviews "ยังมีของ" claims and reads stock history on the POS (stock slice ⑧b + ⑧c)

| | |
|---|---|
| **Implementer** | kj (Claude Code, Opus 5.5) · **Brief revision** 4 · **Date** 2026-12-12 |
| **Branch** | `feat/BRIEF-108-stock-count-override-history` (worktree `.worktrees/BRIEF-108`) |
| **Status** | Audit PASS |

> Committed as S. After the push, append **Work commit** and **CI run** below (uncommitted — they land in the ship commit H).

**Work commit:** `4594511` · **CI run:** https://github.com/khaijeaw65/bar-management-system/actions/runs/48933839265 (green, all jobs)


## Gates
On the branch at `029b0fd` (`origin/main` unchanged since the seed — no merge needed). Backend code is unchanged since `cbf473a`. The web gates re-ran after the review fixes (`82c8051`). Backend e2e ran on its own DB (`PGDATABASE_TEST=bar_test_brief108`) with the default Redis, as §5 says.

| Gate | Command | Exit | Result |
|---|---|---|---|
| Setup | `pnpm install` · `pnpm --filter @bar/contracts build` | 0 | — |
| Contracts | `pnpm --filter @bar/contracts lint && … typecheck && … test` | 0 | 272 passed (22 files) |
| Backend | `pnpm --filter @bar/backend lint && … typecheck && … test` | 0 | 685 passed (127 files) |
| Backend e2e | `PGDATABASE_TEST=bar_test_brief108 pnpm --filter @bar/backend test:e2e` | 0 | 550 passed (75 files); CI on `82c8051` also gave 550 passed |
| OpenAPI | `pnpm --filter @bar/backend openapi:check` | 0 | `docs/api/openapi.json` regenerated in `cbf473a` (2 routes); no drift |
| Web | `pnpm --filter @bar/frontend lint && … typecheck && … test` | 0 | 457 passed (94 files), re-run after `82c8051` |
| Web e2e | `pnpm --filter @bar/frontend test:e2e` | 1 locally · CI on S decides | On `029b0fd`: 130 passed, 1 failed in `e2e/pos-alerts.spec.ts:36` (AC-1/AC-2), a file this branch does not touch. All 35 BRIEF-108 cases and every stock-loss case passed, AC 3 included. That spec alone with `--repeat-each=3` failed 1 of 3 at `:48`: the bell list dialog did not open while the call Toast (`alertdialog`) was on screen, so the click did not reach it. It passed in CI on `82c8051` and in the earlier local full run. Its code (`NotificationBell`, `lib/pos/alerts.ts`) does not use the changed date helpers. Logs: `.field-kit/logs/fe-e2e-full-029b0fd.log`, `fe-e2e-pos-alerts.log` |
| Mobile | `pnpm --filter @bar/mobile typecheck` | 0 | — |

No `--no-verify`. Before `029b0fd`, web e2e (local and in CI run https://github.com/khaijeaw65/bar-management-system/actions/runs/48899584989 on `82c8051`) had 130 passed and 1 failed: AC 3 "the tabs stay while a page loads". That case hit a strict-mode violation in the locked locator (see *Owner approvals*). Every other CI job on `82c8051` was green.

## Acceptance lock
Lock commit `37305c0` (pushed right after Step 0) · CI run on it: https://github.com/khaijeaw65/bar-management-system/actions/runs/48895353054 — `checks` failed on the red acceptance tests. Red output (assertions and missing UI; every setup call was 2xx — L-003):
```text
backend  test/stock-override-review.e2e-spec.ts  × AC 1, × AC 2   Error: expected 200 "OK", got 404 "Not Found"   (routes not there yet)
web      21 failed — 18 click / visibility timeouts on the missing sub-tabs and screens, 3 assertion failures
         (stock-loss.spec.ts:89 AC 2 toHaveText on the P-11 tab texts; stock-overrides AC 3 ×2 on the tablist)
         14 passed — already true: the 3 staff "ไม่มีสิทธิ์" cases (BRIEF-102 P-5 gates ^/pos/stock/.+) and the 11 untouched stock-loss cases
```
Full logs (untracked): `.field-kit/logs/lock-red-backend.log` and `lock-red-web.log`.

## Owner approvals
| Trailer | Commit | What the owner OK'd (file + change) | Date |
|---|---|---|---|
| `Approved-by: Field (e2e-change)` | `37305c0` | Brief P-11, approved at Ready: `app/frontend/e2e/stock-loss.spec.ts:97` tab texts become `["ของหาย", /^ยังมีของ/, "นับสต็อก", "ประวัติ"]`. Nothing else in a locked file. | 2026-12-12 |
| `Approved-by: Field (e2e-change)` | `029b0fd` | Field in session ("Yes, approve"): `app/frontend/e2e/stock-overrides.spec.ts:47` `getByRole("tablist", { name: "สต็อก" })` → `{ name: "สต็อก", exact: true }`. Accessible names match by substring, so the old locator also matched the sub-tab list "นับสต็อก / ของหาย", and AC 3 hit a strict-mode violation. That list's name comes from P-3, so no app change could fix it. | 2026-12-12 |

## Pre-handoff review
subagent · general-purpose (Sonnet, a different tier from the builder's Opus) · 0 Must · 5 Should: 4 fixed in `82c8051`, 1 disclosed below · several Notes left as is · 2026-12-12
- Fixed in `82c8051`:
  - The mock count read from sessionStorage now parses through `StockCountCurrentSchema` (no cast).
  - A 409 / 404 refetch restarts the sheet from the server's count and clears the danger Alert.
  - Editing a field clears the Alert.
  - Item search trims the query, and a deep link shows the item's name (the ComboBox is keyed on stock load).
- Disclosed: "บันทึกร่าง" is blocked while a field has an error (see *Questions*).
- Notes left as is:
  - "0 ขวด + 300 ml" for amounts under one container (the run-proof wording).
  - A possible "−0%" for a tiny difference on a large base.
  - The variance Alert uses `status="accent"`.
  - `mocks/inventory.ts` is 931 lines (the mock area file; FE-30 covers components).

## Brief check
`pass · 2026-12-12` (execute §1b) — `check-brief.sh` passed; gaps found: 1, closed in session (brief Rev 4, Field: "Yes, use 404"). §6 AC 1 and §9 P-2 said a non-uuid check id → 400, but the named precedent (`requireUuid`, `stock-counts.controller.ts:89` → `common/http/http-input.ts:4-7`) answers 404 `NOT_FOUND`. Gate baseline on `main` (`8d60034`): CI green, run https://github.com/khaijeaw65/bar-management-system/actions/runs/48890518115.

## Builder's choices
| Item | Chosen | Why (inside the bound) |
|---|---|---|
| Backend names | `StockOverrideReviewService`, `IStockOverrideReviewRepository` (`list`, `findRow`, `lockCheckedAt`, `markChecked`), `STOCK_OVERRIDE_REVIEW_SQL`, `StockOverrideReviewController` | §4: "names inside these bounds are the builder's". The check locks the row (`FOR UPDATE`), returns the stored row unchanged when already checked, and otherwise sets the check with `findOneByOrFail` + `save()` (CLAUDE.md DB rules) |
| Shared stock components | `LossBadge` → `stock/_components/StockBadge.tsx`; skeleton / error moved from `LossStates` → `StockStates.tsx`; new `StockSubTabs` (moved from `LossSubTabs`, as §4 says), `StockSubNav`, `StockPageFallback`, `_hooks/useStockOverrides` | used by loss + overrides + count + history, so they live at the parent `stock/` level (FE-08); loss callers were re-pointed |
| Web component / hook split | `overrides/` (`OverridesScreen`, `OverridesBody`, `OverrideTable`, `OverrideCards`, `OverrideAction`, `OverridesEmpty`, `CheckDialog`, `useCheckOverride`, `override-copy`) · `count/` (`CountScreen`, `CountBody`, `CountHeader`, `CountSheet`, `CountTable`, `CountCards`, `CountRowFields`, `CountField`, `CountFooter`, `VarianceView`, `VarianceTable`, `VarianceCards`, `useCountData`, `useCountSheet`, `useCountConfirm`, `count-sheet`, `variance-view`) · `history/` (`HistoryScreen`, `HistoryBody`, `HistoryTable`, `HistoryCards`, `HistoryEmpty`, `TypeChips`, `ItemSearch`, `useHistory`, `history-copy`) · `lib/stock/signed.ts`, `count.ts` | one visual boundary each; component files ≤ 150 lines, JSX ≤ 40, ≤ 3 `useState` (FE-30 … FE-32); maths and texts in pure, unit-tested `_lib` / `lib/stock` functions |
| Count mock persistence | the mock's current count is kept in sessionStorage `pos-mock-count`, read back through the contract schema | AC 8 "a page reload shows the same variance" needs the mock state to survive a reload |
| First-error text | the Alert's field error reads "นับได้ {name} ต้องเป็นตัวเลข" / the เศษ rule per P-7 | P-7 sets the Alert line; the per-field text follows the board's field-error style |
| Item search | HeroUI `ComboBox` over the stock list, client-side filter | P-9 sends `itemId=` only; the stock list is already loaded for the sheet |

## Questions the brief did not answer
- **Locked locator matched two tablists:** the AC 3 locator `name: "สต็อก"` also matched "นับสต็อก / ของหาย" (Playwright matches names by substring). Closed with Field's e2e-change (`029b0fd`). Future specs that name a tablist after a word inside another tablist's name need `exact: true`.
- **Draft save with field errors:** P-6 says "บันทึกร่าง" sends one PUT with every sheet row, but does not say what happens when a field holds a non-number. Such a value cannot go into the line's `qty`. So "บันทึกร่าง" runs the same P-7 check as "ส่งยอดนับ" and shows the Alert instead of sending.
- **History row of an archived item:** the transaction carries an item id that is no longer in the stock list, so there is no unit. The row shows the signed number without a unit rather than an invented one.
- **Toast role:** HeroUI's toast is an `alertdialog` named by its title (react-aria), not a `status`. The specs find it by that role.

## Read beyond the Read list
- `app/backend/src/common/http/http-input.ts`: `requireUuid` (the brief-check gap).
- `app/backend/test/stock-count.e2e-spec.ts`, `stock-loss-adjust.e2e-spec.ts`: claim set-up the new spec repeats.
- `app/backend/src/modules/inventory/application/count-math.ts:28-51`: the claim rule named in the Read list.
- `app/backend/src/modules/staff/…/staff-names.service.ts`: staff names for rows.
- Frontend: `app/pos/stock/loss/**` (the BRIEF-106 patterns); `lib/utils/business-date.ts`; `lib/api/client.ts`; `mocks/handlers.ts`; `app/pos/tables/_components/TableGrid.tsx` (`as Route` precedent).
- HeroUI type definitions: `ComboBox`, `AlertDialog`, `Tabs`, `Alert`.

## Run proof
Live stack on the throwaway DB `bar_proof_108` (dropped after): `migration:run`, `seed:venue`, `seed:menu`. The API ran with `start:dev` and demo login on `:3011` (`GET /api/health` → 200, db up); the web app ran with `pnpm dev` on `:3010` against the API (mocks off).

Data through the API:
- Owner creates Gin (opening 700 @ 1.0000).
- Recipe: เนโกรนี ปกติ uses Gin 30.
- T1 visit with one order of 24 × เนโกรนี ปกติ → on-hand −20.000.
- Staff claims "ยังมีของ" 300 → `systemQty "-20.000"`.

A throwaway Playwright script (not committed) then did the owner's part in the browser:
```text
count variance:  Gin  0 ขวด + 100 ml  −20 ml  +120 ml  +฿120.00   · total +฿120.00 · button "ยืนยันปรับยอด 1 รายการ"
confirm toast:   ปรับยอดตามนับแล้ว · 1 รายการ · +฿120.00 · นับขาดรวมใน ของหาย   → lands on ประวัติ
history row:     นับ  +120 ml  Demo เจ้าของ  นับสต็อก
claim row:       ไม่ตรง · นับสต็อก 12 ธ.ค. · ขาด 200 ml · ฿200.00 (รวมในของหาย)  → ตรวจแล้ว → "ตรวจแล้ว · Demo เจ้าของ 12 ธ.ค."
```
Then §7's curls (owner cookie):
```text
GET /api/inventory/overrides?status=unmet  → { status "unmet", unmetQty "200.000", unmetValue "200.00", resolvedByType "count", checkNote "นับแล้ว ขาดจริง" }
GET /api/inventory/transactions?type=count → deltaQuantity "120.000"
GET /api/inventory/items?q=gin             → quantityOnHand "100.000"
```
All as §7 expects: the claim of 300 against the count of 100 is unmet by 200 at ฿1 / ml, and the count moved on-hand from −20 to 100. Servers stopped by their own PIDs; DB dropped.

Live screenshots:
- `.field-kit/proof/runproof-1-variance.png`: variance with +฿120.00.
- `.field-kit/proof/runproof-2-history.png`: the นับ row in ประวัติ.
- `.field-kit/proof/runproof-3-checked.png`: the claim row checked.

The screen-AC screenshots below come from Playwright on the MSW mocks (the locked specs, `reducedMotion: "reduce"`), at the board sizes, from this branch's code.

## AC check
| AC | Met? | Evidence (test / step) | Screenshot *(screen ACs — mandatory)* |
|---|---|---|---|
| 1 | ✅ | `stock-override-review.e2e-spec.ts` AC 1 (K1–K3 newest first, names, resolver, `unmetValue` "225.00" for 150 @ 1.5, `?status=unmet`, Staff 403); `stock-override-review.service.spec.ts`; `stock.test.ts`; run proof curl | n/a (no screen) |
| 2 | ✅ | `stock-override-review.e2e-spec.ts` AC 2 (200 + checked fields; a second call leaves the row unchanged; unknown id 404; non-uuid 404 (Rev 4); 501-char note 400 `VALIDATION_ERROR`; Staff 403; blank note → null); service spec (idempotent, 404 message "ไม่พบรายการนี้") | n/a (no screen) |
| 3 | ✅ | `stock-overrides.spec.ts` AC 3 ×2 (four routes, selected tab; tabs stay while loading; staff "ไม่มีสิทธิ์"); `stock-loss.spec.ts:97` (P-11) | `.field-kit/proof/AC3-subtabs.png` — "ของหาย · ยังมีของ (2) · นับสต็อก · ประวัติ", ยังมีของ selected |
| 4 | ✅ | `stock-overrides.spec.ts` AC 4 ×2; `override-copy.test.ts`; `mocks/inventory.test.ts` | `.field-kit/proof/AC4-overrides-loaded.png` — intro, Gin open / Jameson unmet / ปีกไก่ met (checked) · `.field-kit/proof/AC4-overrides-loading.png` · `.field-kit/proof/AC4-overrides-empty.png` · `.field-kit/proof/AC4-overrides-error.png` |
| 5 | ✅ | `stock-overrides.spec.ts` AC 5 ×2 (one POST `{ note }`; Toast; row and sub-tab count update; network failure keeps the dialog; 404 → "ไม่พบรายการนี้", refetch, closed); run proof | `.field-kit/proof/AC5-check-dialog.png` · `.field-kit/proof/AC5-checked.png` — "ตรวจแล้ว · {name} {date}", count (1) · `.field-kit/proof/AC5-check-error.png` |
| 6 | ✅ | `stock-count-sheet.spec.ts` AC 6 ×3; `count-sheet.test.ts` | `.field-kit/proof/AC6-count-empty.png` — blind banner, every countable item, actions off · `.field-kit/proof/AC6-count-draft.png` — draft values, "กรอกแล้ว n / m" · `.field-kit/proof/AC6-count-loading.png` · `.field-kit/proof/AC6-count-error.png` |
| 7 | ✅ | `stock-count-sheet.spec.ts` AC 7 (field errors, Alert "แก้ n จุดก่อนส่ง · ยังไม่ได้นับ m รายการ", no request); `count.test.ts` | `.field-kit/proof/AC7-count-invalid.png` |
| 8 | ✅ | `stock-count-sheet.spec.ts` AC 8 ×2 (PUT then submit; variance; reload shows it; 400 message in the Alert; network Toast, sheet kept); `variance-view.test.ts`, `signed.test.ts`; run proof | `.field-kit/proof/AC8-count-variance.png` · `.field-kit/proof/AC8-count-refused.png` |
| 9 | ✅ | `stock-count-sheet.spec.ts` AC 9 ×2 (locked "กำลังปรับยอด…", one confirm, Toast, lands on ประวัติ; network failure keeps the variance); run proof | `.field-kit/proof/AC9-count-confirming.png` · `.field-kit/proof/AC9-count-confirmed.png` |
| 10 | ✅ | `stock-history.spec.ts` AC 10 ×3 (rows, `type=`, `itemId=`, `cursor=` append; loading, empty and error states); `history-copy.test.ts` | `.field-kit/proof/AC10-history-loaded.png` · `.field-kit/proof/AC10-history-filtered.png` · `.field-kit/proof/AC10-history-loading.png` · `.field-kit/proof/AC10-history-empty.png` · `.field-kit/proof/AC10-history-error.png` |
| 11 | ✅ | `stock-overrides.spec.ts` AC 11, `stock-count-sheet.spec.ts` AC 11, `stock-history.spec.ts` AC 11 (390 × 844) | `.field-kit/proof/AC11-overrides-390.png` — the sub-tab row scrolls, claim cards · `.field-kit/proof/AC11-count-draft-390.png` · `.field-kit/proof/AC11-count-variance-390.png` · `.field-kit/proof/AC11-history-390.png` |
| 12 | ✅ pending CI | *Gates* — every suite green with the P-11 edit and the `029b0fd` locator fix; CI on S is recorded below | n/a (no screen) |

## Disclosures
- **Spec vs reality gaps:** run proof creates Gin, the recipe, the order and the claim through the API (§7 allows it; the staff "ยังมีของ" action is a mobile / BRIEF-090 surface). "บันทึกร่าง" runs the P-7 check before the PUT (see *Questions*).
- **Compromises:** `as Route` in the history filter's `router.replace` (typed routes cannot see a run-time query; precedent `TableGrid.tsx:33`). The count sheet and check dialog use a `useState` draft plus pure, unit-tested checks instead of `react-hook-form`, like the BRIEF-106 drawers (FE-27 Suggest).
- **Callers affected:**
  - Loss screens re-pointed to the shared `StockBadge`, `StockStates`, `StockSubTabs` and `StockSubNav`: `LossBody`, `LossScreen`, `LossDetailScreen`, `loss/page.tsx`, `loss/[id]/page.tsx`, `loss-copy`, `ContainerCards`, `ContainerTable`, `LossTableRow`, `LossCards`. `stock-loss.spec.ts` and the loss unit tests are green.
  - `formatShortDateTime` in `business-date.ts` now composes the two new formatters; its tests and the BRIEF-106 screens are unchanged and green.
  - No backend shared service or transaction boundary changed; `inventory.module.ts` only registers the new controller, service and repository.
- **Files outside the code map** (brief §4 / §9) — each with why:
  - `app/frontend/src/lib/utils/business-date.ts`: `formatInstantDate` / `formatInstantClock` for "ตรวจแล้ว · {name} {date}" and the history time column, next to the existing date helpers. `formatShortDateTime` was refactored onto them.
  - `app/frontend/src/app/pos/stock/_components/StockBadge.tsx`, `StockStates.tsx`, `StockSubNav.tsx`, `StockPageFallback.tsx` and `_hooks/useStockOverrides.ts`: inside §4's `app/pos/stock/` but not named there. They are shared by the four stock routes (FE-08).
  - The loss files listed under *Callers affected*: import re-pointing only.
- **Out-of-scope defects found:** `e2e/pos-alerts.spec.ts:36` AC-1/AC-2 is flaky locally (1 of 3 alone): the bell list click can land while the call Toast is up. Not fixed here (out of scope); worth a `/new-defect` if CI shows it too.
- **Living docs updated / env keys / migrations to run:**
  - `docs/features/stock/design.md` *Slices* ⑧ → `built — BRIEF-106, BRIEF-108`.
  - `docs/api/openapi.json` regenerated.
  - No env keys, no migration.

### Fix round 1 — `4fe4137`
- Implementer: kj (Claude Code, Opus 5.5) · audited S `1c1fbf4` · **CI run:** https://github.com/khaijeaw65/bar-management-system/actions/runs/48933839265 (green)
- `#1 [R1 · CORE-02]` ✓ Reproduced: `grep -rn '?? ""' src/app/pos/stock/count src/lib/stock` (non-test) found `count-sheet.ts:25`, `:26` and `lib/stock/count.ts:37`. Fixed: a new `containerOf(item)` in `lib/stock/count.ts` returns `{ name, size } | null`, narrowing the name and size once. `sheetRows` branches on it for the container column and units. `restError` builds "น้อยกว่า {size} {unit}" from `container.size`; the comparison still uses the parsed size, which stays `null` when the size cannot be read. Proof: the same `grep` now finds nothing; a new unit test covers `containerOf` (both fields, none, and each half missing). Web lint, typecheck and unit: 458 passed (94 files). `stock-count-sheet.spec.ts`: 9 passed. Its retaken shots (`.field-kit/proof/AC7-count-invalid.png` and others) are unchanged: "ขวด 700 ml", "น้อยกว่า 700 ml", "—" without a container.
- `#2 [A5 · U2]` ✓ Reproduced: the old `.field-kit/proof/AC5-check-error.png` was taken while the Toast was still entering, so only its bottom edge showed. Retaken with a throwaway Playwright script (not committed): web app on the MSW mocks (`NEXT_PUBLIC_API_MOCKING=enabled next dev --port 3012`), 1280 × 1000, `reducedMotion: "reduce"`. The script ran the locked AC 5 steps (`failCheckOnce: network` → ยังมีของ → Gin ตรวจแล้ว → ตรวจแล้ว) and waited until the Toast's box stopped moving inside the viewport (`y` 16, height 64) before the shot. `.field-kit/proof/AC5-check-error.png` now shows "บันทึกไม่สำเร็จ · ยังไม่ได้บันทึก — กดอีกครั้ง" in full, with the "ตรวจแล้ว · Gin" dialog still open. The server was stopped by its PID. `stock-overrides.spec.ts` was not re-run after the shot, so the spec's own capture does not overwrite it; its code is unchanged since `029b0fd`, where it was green in CI on `1c1fbf4`.
- Found, not fixed (outside the FIX list):
  - Outside #2: the claim reads "อีก 0 ขวด + 300 ml" (`override-copy.ts`).
  - Outside #3: the variance header wording.
  - Outside #6: `stock/_lib/draft.ts:61` `?? ""` (BRIEF-099).
  - `history/_components/ItemSearch.tsx:16` `?.name ?? ""`: the empty search box when the URL names no item. I read it as a real empty state rather than invented data, but it is the same pattern.
- Gates re-run: web lint / typecheck / unit (458), `stock-count-sheet.spec.ts` (9). Backend, contracts and mobile are unchanged since S, and CI on the new S runs them all. Run proof: not affected; the count maths output is unchanged.
