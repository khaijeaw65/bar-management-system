# Handoff — BRIEF-102 Bar staff open a new container on the POS (1 tap + 5 s undo); stock readable without cost for bar staff

| | |
|---|---|
| **Implementer** | kj (Claude Code, Opus 5.5) · **Brief revision** 3 · **Date** 2026-12-12 |
| **Branch** | `feat/BRIEF-102-stock-bar-open` (worktree `.worktrees/BRIEF-102`) |
| **Status** | Implemented — awaiting audit |

> Committed as S. After the push, append **Work commit** and **CI run** below (uncommitted — they land in the ship commit H).

**Work commit:** `f9bafcb` · **CI run:** https://github.com/khaijeaw65/bar-management-system/actions/runs/48865705499

## Gates
All on the branch after `origin/main` (`63bfcfd`, BRIEF-101) was merged in (`e9869cb`). Backend e2e on its own DB (`PGDATABASE_TEST=bar_test_brief102`, dropped before the run), default Redis. Host load average 5–25 during the runs.

| Gate | Command | Exit | Result |
|---|---|---|---|
| Setup | `pnpm install` · `pnpm --filter @bar/contracts build` | 0 | contracts rebuilt after the merge (main added `BOT_CHECK_FAILED`) |
| Contracts | `pnpm --filter @bar/contracts lint && … typecheck && … test` | 0 | 262 passed |
| Backend | `pnpm --filter @bar/backend lint && … typecheck && … test` | 0 | 632 passed (120 files) |
| Backend e2e | `pnpm --filter @bar/backend test:e2e` | 0 | 511 passed (70 files) |
| OpenAPI | `pnpm --filter @bar/backend openapi:check` | 0 | `docs/api/openapi.json` regenerated in step 3, no drift |
| Web | `pnpm --filter @bar/frontend lint && … typecheck && … test` | 0 | 409 passed (84 files) — first run 2 failed in `PoliciesScreen.test.tsx` (mock policy count follows `ROLE_CODES.staff`, see *Disclosures*), fixed in `23a3ab5`, re-run green |
| Web e2e | `pnpm --filter @bar/frontend test:e2e` | 0 | 96 passed |
| Mobile | `pnpm --filter @bar/mobile typecheck` | 0 | — |

Backend gates ran at `67c0049`; the commits after it (`a3d289e`, `23a3ab5`) touch only `app/frontend/**`, and the web gates ran after them. No `--no-verify`.

## Acceptance lock
Lock commit `3935b3b` (pushed right after Step 0) · CI run on it: https://github.com/khaijeaw65/bar-management-system/actions/runs/48857111458 — job `lock` success; `checks` failed on "Backend e2e when affected" (the red acceptance tests). Red output (assertions, not import errors):
```text
backend  test/stock-bar-read.e2e-spec.ts
  × AC 1  Error: expected 200 "OK", got 403 "Forbidden"                     (staff GET)
  × AC 2  AssertionError: expected { missing: [ 'inventory:manage' ] } to deeply equal { missing: [ …(2) ] }
  × AC 4  AssertionError: expected 'absent' to be null                       (no sinceOpen key)
  ✓ AC 3  already true (writes and the loss read refuse staff; manager writes carry averageCost)
web  e2e/stock-open.spec.ts — 13 failed, all "expect(locator).toBeVisible() failed" / "toContainText failed"
  (staff: rail link สต็อก absent; AC-13 owner: row has no "ขายไป 510 / 700 ml")
web  e2e/pos-permissions.spec.ts:17  expect(locator).toHaveCount(5) failed (4)
web  e2e/stock-items.spec.ts:66      expect(locator).toBeVisible() failed (no สต็อก for staff)
```
Before the lock two red reasons were made into assertions (L-003): `stock-bar-read` AC 4 reads `sinceOpen` as the Manager (the staff 403 is AC 1's case), and `stock-open`'s `stockWith` asserts the rail link is visible before clicking it (it was a click timeout).

## Owner approvals
| Trailer | Commit | What the owner OK'd (file + change) | Date |
|---|---|---|---|
| `Approved-by: Field (e2e-change)` | `3935b3b` | Brief P-10, approved at Ready (Rev 3): `app/frontend/e2e/pos-permissions.spec.ts:17` count 4 → 5; `app/frontend/e2e/stock-items.spec.ts:59` title, `:66` `toHaveCount(0)` → `toBeVisible()`, `:67` `/pos/stock` → `/pos/stock/new`; `app/backend/test/inventory-items.e2e-spec.ts:288` title, `:295` staff GET removed, expected array 4 → 3 rows | 2026-12-12 |

## Pre-handoff review
subagent · general-purpose (Sonnet, a different tier from the builder's Opus) · 1 Must fixed (`a3d289e`: CORE-02 `containerName ?? ""` → open texts typed on items narrowed by `hasContainer`) · 3 Suggests fixed in the same commit (unreadable decimals throw instead of falling back; non-`ApiError` / `INVALID_RESPONSE` open errors offer the retry with the same key; type alias moved below the imports) · 3 Suggests open (below) · 2026-12-12
- Open, with reason: NEST-16 spread in `StockItemService.withSinceOpen` — domain item → domain list item in the same layer, not a domain/persistence boundary; `MenuEditorScreen.tsx:35` keeps key `["inventory","items"]` — outside the code map, enabled only with `inventory:manage` so it always holds cost (P-8's leak cannot happen), a second cache entry only; no unit test on the manager open column — covered by locked Playwright AC-13.

## Brief check
`pass · 2026-12-12` (execute §1b) — `check-brief.sh` pass; gaps found: 0 before the seed (two wording notes, no gap: P-2's Dry Run "3 → 4 injections" is 5 with `Clock`, still within NEST-71; P-11 "every mock role holds a list code" is not true for `menu_writer`, which never reads the list). Two more found while building, both closed inside scope with no brief edit — see *Questions the brief did not answer*. Gate baseline on `main` (`17e6864`, untouched worktree): green except 3 timeouts in `staff-pin.service.spec.ts` (5 s test timeout under load avg ~30); the file re-run alone passed 4/4 — load, not `main`.

## Builder's choices
| Item | Chosen | Why (inside the bound) |
|---|---|---|
| Component / hook split, file names | `_components/StockScreen` (layout by permission), `BarStockList` / `BarStockTable` / `BarStockRow` (P-12), `OpenStatus` (bar text + HeroUI `ProgressBar`), `OpenAction` (button or note), `StockSearch` (split from `StockToolbar`, used by both layouts); `_hooks/useContainerOpen` (P-8); `_lib/open-copy` (P-4, P-7, P-9, P-12 texts) | one visual boundary each, all inside `app/pos/stock/`; every file ≤ 125 lines, JSX ≤ 40, ≤ 2 `useState` (FE-30 … FE-32) |
| Manager column width / position | after คงเหลือ, `md:w-80`, bar text and a `size="sm"` button side by side | P-6; side by side keeps the BRIEF-099 row height — the locked `stock-items.spec` helper clicks the centre of the name cell, and a stacked column made the row taller so that click missed the link (seen and fixed in step 5) |

## Questions the brief did not answer
- §6 AC 7 says staff opens `/pos`; the app has no `/pos` page (no `app/pos/page.tsx`, unmatched URLs render the root not-found without the rail). The rail case is asserted on `/pos/tables` (the rail is the same on every POS page).
- `StockListItem` (optional `averageCost`) is not assignable to `InventoryItem`, so every web file typed with `InventoryItem` that receives list items needed a type rename, not only the 3 the Dry Run named (`CurrentStock`, `RecipeSection`, `cost.ts`). `cost.ts` needed no change (`RecipeSection` maps an absent cost to `null` before it); the stock editor and menu recipe files changed type-only (listed under *Disclosures*). The editor form uses `Omit<StockListItem, "sinceOpen">` so both a list item and a saved item fit.

## Read beyond the Read list
- `app/frontend/e2e/stock-items.spec.ts`, `pos-permissions.spec.ts`, `app/backend/test/stock-open.e2e-spec.ts`, `stock-deduction.e2e-spec.ts` — to mirror setup and to check the P-10 line numbers.
- `docs/handoffs/BRIEF-099.md` *Run proof* — the run-proof recipe §7 points to.
- HeroUI `toast` / `ProgressBar` type definitions in `node_modules/@heroui/react` — `timeout`, `actionProps`, `onClose`, colours.
- `app/frontend/src/app/globals.css` — `text-warning-fg` is the warning text token (no `text-text-warning`).

## Run proof
Live stack on throwaway DB `bar_proof_102` (dropped after): `migration:run` (through `EventsCore1764100000000`), `seed:venue`, `seed:menu`; API `start:dev` with demo login on `:3011` — `GET /api/health` → `200 {"status":"ok","db":"up"}`; web `pnpm dev` on `:3010` against the API (mocks off). A throwaway Playwright script (not committed) walked §7:
- owner → สต็อก → เพิ่มรายการ Gin (A, ml, ขวด 700, 2 ขวด + 0 ml, ฿700.00 / ขวด) → บันทึก → row "2 ขวด" (browser);
- เนโกรนี ปกติ recipe Gin 30 — **sent as the owner through `PUT /api/menu/variants/:id/ingredients`**, not through the menu editor screen (BRIEF-099 owns that screen; this brief does not change it);
- demo staff → rail สต็อก → Gin "ยังไม่เคยเปิด" → เปิดของใหม่ → Toast "เปิด Gin ขวดใหม่แล้ว" with เลิกทำ → row "ขวดใหม่ · ขายไป 0 / 700 ml" (browser);
- 2 × เนโกรนี ordered on C1 — **through `POST /api/visits` + `POST /api/visits/:id/orders` as the staff member**, not the order screen (unchanged here);
- staff สต็อก reloaded → Gin "ขายไป 60 / 700 ml" (browser).
```text
$ curl … -d '{"role":"staff"}' localhost:3011/api/auth/demo-login            → {"status":200,"code":""}
$ curl -b staff 'localhost:3011/api/inventory/items?q=gin' | jq '.data[0] | {quantityOnHand, sinceOpen, hasCost: has("averageCost")}'
{"quantityOnHand":"1340.000","sinceOpen":{"used":"60.000","size":"700.000"},"hasCost":false}     (expected 1340.000 · 60/700 · false)
$ curl -b owner 'localhost:3011/api/inventory/items?q=gin' | jq '.data[0] | {quantityOnHand, sinceOpen, averageCost}'
{"quantityOnHand":"1340.000","sinceOpen":{"used":"60.000","size":"700.000"},"averageCost":"1.0000"}
```
Servers stopped by task id. Live screenshots: `.field-kit/proof/RUNPROOF-owner-list-gin-open-column.png` (manager list, new column, "ยังไม่เคยเปิด" + button) · `.field-kit/proof/RUNPROOF-staff-bar-list-never-opened.png` · `.field-kit/proof/RUNPROOF-staff-opened-toast.png` (Toast + highlighted row "ขวดใหม่ · ขายไป 0 / 700 ml") · `.field-kit/proof/RUNPROOF-staff-sold-60.png`.
Screen-AC screenshots below: Playwright on the MSW mocks at 1280, `reducedMotion: "reduce"`, taken at `a3d289e`'s code.

## AC check
| AC | Met? | Evidence (test / step) | Screenshot *(screen ACs — mandatory)* |
|---|---|---|---|
| 1 | ✅ | `stock-bar-read.e2e-spec.ts` AC 1; `stock-item.service.spec.ts` listFor ×2; run proof curl (`hasCost false` / owner `1.0000`) | n/a (no screen) |
| 2 | ✅ | `stock-bar-read.e2e-spec.ts` AC 2 (`missing` = both codes); `permissions.guard.spec.ts` | n/a (no screen) |
| 3 | ✅ | `stock-bar-read.e2e-spec.ts` AC 3; `inventory-items.e2e-spec.ts` AC 13 (P-10) | n/a (no screen) |
| 4 | ✅ | `stock-bar-read.e2e-spec.ts` AC 4 (never · 100 · void 50 · K2 0 · undo 50 · C null · no container null); run proof `60.000` | n/a (no screen) |
| 5 | ✅ | `route-permissions.e2e-spec.ts` (probe `either` counted as guarded; every real route guarded) | n/a (no screen) |
| 6 | ✅ | `permissions.guard.spec.ts` 5 cases (one held, none + enforcing, none + not enforcing + warn, both on a handler, class + handler) | n/a (no screen) |
| 7 | ✅ | `stock-open.spec.ts` AC-7; `stock-items.spec.ts` AC-3 (P-10); `pos-permissions.spec.ts` (P-10); `PosRail.test.tsx`; `RequirePermission.test.tsx`; `pos-routes.test.ts` | `.field-kit/proof/AC7-stock-bar-1280-staff-list.png` — rail สต็อก, bar layout, Jameson "ขายไป 510 / 700 ml" + เปิดของใหม่, no chips / add / links · `.field-kit/proof/AC7-stock-new-1280-staff-denied.png` — ไม่มีสิทธิ์ |
| 8 | ✅ | `stock-open.spec.ts` AC-8; `open-copy.test.ts` row texts | `.field-kit/proof/AC8-stock-bar-1280-not-openable-rows.png` — Gin "หมด — รอรับของ (ปิดขายอัตโนมัติอยู่)", Syrup / ปีกไก่ "—" + "ไม่มีภาชนะ", มะนาว "ไม่นับสต็อก" + "ไม่มีภาชนะ", Jameson "ยังไม่เคยเปิด" + button |
| 9 | ✅ | `stock-open.spec.ts` AC-9 (one POST, uuid `clientKey`) | `.field-kit/proof/AC9-stock-bar-1280-opened-toast.png` — Toast + เลิกทำ, row "ขวดใหม่ · ขายไป 0 / 700 ml" highlighted |
| 10 | ✅ | `stock-open.spec.ts` AC-10 ×3; `open-copy.test.ts` toasts | `.field-kit/proof/AC10-stock-bar-1280-toast-normal.png` · `.field-kit/proof/AC10-stock-bar-1280-toast-over.png` — "หาย 27%" warning · `.field-kit/proof/AC10-stock-bar-1280-toast-beyond.png` — "ขายเกิน 1 ขวด" |
| 11 | ✅ | `stock-open.spec.ts` AC-11 ×3 (DELETE logged; 409; 403); `mocks/inventory.test.ts` | `.field-kit/proof/AC11-stock-bar-1280-undone-toast.png` — info Toast, row back to 510 / 700 · `.field-kit/proof/AC11-stock-bar-1280-undo-refused.png` — "เลิกทำไม่ได้แล้ว" |
| 12 | ✅ | `stock-open.spec.ts` AC-12 ×3 (retry same key; 4xx server message, no retry; dblclick one POST) | `.field-kit/proof/AC12-stock-bar-1280-open-failed-retry.png` — "เปิดของใหม่ไม่สำเร็จ" + ลองอีกครั้ง · `.field-kit/proof/AC12-stock-bar-1280-open-refused-4xx.png` — server message |
| 13 | ✅ | `stock-open.spec.ts` AC-13; `stock-items.spec.ts` (BRIEF-099 list unchanged) | `.field-kit/proof/AC13-stock-manager-1280-open-column.png` — chips, เพิ่มรายการ, ภาชนะที่เปิดอยู่ column · `.field-kit/proof/AC13-stock-manager-1280-opened-toast.png` |
| 14 | ✅ | *Gates* — all suites green with the P-10 edits | n/a (no screen) |

## Disclosures
- **Spec vs reality gaps:** AC 7 `/pos` → `/pos/tables` (no `/pos` page); run proof sends the recipe and the 2 orders by API, not their screens (neither screen changes here). See *Questions* and *Run proof*.
- **Compromises:** none. Board deviations decided in brief §8 kept as written (no tabs row; row updates after the response; undone body has no numbers).
- **Callers affected:** `IStockItemRepository` gained `sinceOpenFor` — its fakes in `stock-item.service.spec.ts` and `container-open.service.spec.ts` updated; `StockItemService.list` replaced by `listFor` (only caller: the list handler). `PermissionsGuard` now also reads the any-of key — `iam-guard`, `route-permissions` and the full backend e2e re-run green. No transaction boundary moved.
- **Files outside the code map** (brief §4 / §9) — each with why:
  - `app/frontend/src/app/pos/menu/_components/editor/EditorColumns.tsx`, `MenuEditor.tsx`, `RecipePicker.tsx`, `app/pos/menu/_hooks/useRecipeDraft.ts`, `app/pos/menu/_lib/recipe.ts` — type-only `InventoryItem` → `StockListItem` (they receive list items; reviewer confirmed no runtime change).
  - `app/frontend/src/app/pos/settings/policies/_components/PoliciesScreen.test.tsx` — the mock policy "พนักงานหน้าร้าน" is built from `ROLE_CODES.staff`, which P-11 extends; code counts 12 → 13 and 13 → 14.
  - `app/frontend/src/app/pos/stock/_components/StockToolbar.tsx` (in the `app/pos/stock/` row) — its search field moved to `StockSearch.tsx`, shared with the bar layout.
  - `app/backend/src/modules/inventory/application/container-open.service.spec.ts` — its fake repository gains the new port method.
- **Out-of-scope defects found:** none.
- **Living docs updated / env keys / migrations to run:** `docs/features/stock/design.md` *Slices* ⑦ status `built — BRIEF-102` (status only; brief §10's follow-ups for Cowork — ⑦ text drops "adjust", ⑧ gains it; DR-048 Locks into design P2 — not done here). `docs/api/openapi.json` regenerated. No env keys, no migration.
- **Merged `main`:** `e9869cb` merges `origin/main` `63bfcfd` (BRIEF-101); clean, no conflict, `openapi.json` auto-merged and `openapi:check` green.
