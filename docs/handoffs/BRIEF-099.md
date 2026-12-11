# Handoff — BRIEF-099 Web: stock items list + editor, and the ตัดสต็อก recipe section in the menu editor (stock slice ⑥)

| | |
|---|---|
| **Implementer** | kj (Claude Code · Opus 5.5) · **Brief revision** 6 · **Date** 2026-12-11 |
| **Branch** | `feat/BRIEF-099-stock-web-items-recipe` (worktree `.worktrees/BRIEF-099`) |
| **Status** | Audit PASS |

> Committed as S. After the push, append **Work commit** and **CI run** below (uncommitted — they land in the ship commit H).

**Work commit:** `263f99a` · **CI run:** https://github.com/khaijeaw65/bar-management-system/actions/runs/48826410380 (in progress at handoff). Previous run on `bd6ce98`: `lock` success after the trailer rewrite; `checks` red only on `PoliciesScreen.test.tsx` "AC-1 a new policy 'รับเงิน'…" — test timed out in 15000 ms (file outside this diff; the same test timed out locally under load at the baseline and passed on the CI run for `bd8d6c6`).

## Gates
Merged `origin/main` (`9d23bba`: BRIEF-098 purchasing receive, BRIEF-100 events bookings) before the final run — one conflict, `inventory.module.ts` exports, resolved by keeping both `StockReceiveService` and `RecipeService` (brief §0 *Depends on* expected it); `openapi:export` after the merge produced no diff. One command at a time, after the merge (`274e3fb`) and before the UI fixes (`1a48424`, frontend only — frontend gates re-run after it, below).

| Gate | Command | Exit | Result |
|---|---|---|---|
| Contracts lint · typecheck · unit | `pnpm --filter @bar/contracts lint && pnpm --filter @bar/contracts typecheck && pnpm --filter @bar/contracts test` | 0 | 256 passed |
| Backend lint · typecheck · unit | `pnpm --filter @bar/backend lint && pnpm --filter @bar/backend typecheck && pnpm --filter @bar/backend test` | 0 | 111 files, 597 passed |
| Backend e2e (full) | `PGDATABASE_TEST=bar_test_brief099 pnpm --filter @bar/backend test:e2e` | 0 | 67 files, 494 passed — see note |
| OpenAPI check | `pnpm --filter @bar/backend openapi:check` | 0 | matches the export |
| Frontend lint · typecheck · unit | `pnpm --filter @bar/frontend lint && pnpm --filter @bar/frontend typecheck && pnpm --filter @bar/frontend test` | 0 | 83 files, 396 passed |
| Frontend e2e (full) | `pnpm --filter @bar/frontend test:e2e` | 0 | 83 passed |
| Mobile typecheck | `pnpm --filter @bar/mobile typecheck` | 0 | passed |
| Acceptance lock | `bash scripts/field-kit/check-lock.sh` | 0 | `lock: pass — BRIEF-099 locked at f3481f6 (11 files incl. runner config)`; both P-18 specs match approved `8829576` |

- **Backend e2e note:** the first full run (host load avg 18) failed 2 cases in files outside the diff — `customer-session.e2e-spec.ts` "rejects an expired seat-only session" and `venue-payment-settings.e2e-spec.ts` "race …". Both passed alone (22 / 22), and a second full run at load avg 3 was green (67 / 494). Isolation: own database `bar_test_brief099`, default Redis — overriding `REDIS_URL` to DB 9 makes `payment` and `push-delivery` queue tests fail even on the untouched baseline, so it is not used.
- **After the UI fixes (`1a48424`) and the review fix (`66e3d4a`)**, frontend only, re-run on `66e3d4a`: `pnpm --filter @bar/frontend lint && … typecheck && … test` exit 0 (83 files, 396 passed) · `pnpm --filter @bar/frontend test:e2e` exit 0 (83 passed) · `bash scripts/field-kit/check-lock.sh` pass.
- **CI (P-17, AC 20):** run on `bd8d6c6` (pre-rewrite SHA of `274e3fb`) — job `checks` success; step *Frontend e2e when affected* printed `test:e2e @bar/frontend` and `83 passed (2.5m)`. Job `lock` failed there only because the Rev 5 / Rev 6 commits lacked their trailer — see *Owner approvals*.
- No `--no-verify` used.

## Acceptance lock
Lock commit `f3481f6` (originally `a776c27`, pushed right after Step 0; re-hashed by the Field-approved trailer rewrite, tree unchanged) · CI run on the original: https://github.com/khaijeaw65/bar-management-system/actions/runs/48816091928 — `checks` red on the new cases; `lock` red on the then-missing Rev 5 trailer. Local red output — every setup call asserted its 2xx (L-003):
```text
Backend  test/menu-recipe-read.e2e-spec.ts  AC-1, AC-2 → expected 200 "OK", got 404 "Not Found" (:116, :154 — the new GET)
Web      23 failed, 8 passed: every AC 3–18 case red on an assertion (element(s) not found / expect.poll for
         window.__posMock.stock), pos-permissions.spec.ts:70 → expected 7, received 6 links
```
Already true at the lock: the P-16 DEFECT-017 edits other than `:70` (`pos-permissions.spec.ts:17`, `settings.spec.ts:17, :28`, `order-entry.spec.ts:26-27`) — they correct assertions to what `main` shows.
Changed after the lock: `stock-items.spec.ts` and `menu-recipe.spec.ts` by `8829576` (P-18, `Approved-by: Field (e2e-change)`).

## Owner approvals
| Trailer | Commit | What the owner OK'd (file + change) | Date |
|---|---|---|---|
| `Field (session)` | `fe00831` (was `f252e5b`) | Brief Rev 5 — `settings.spec.ts:28` added to P-16 | 2026-12-11 |
| `Field (e2e-change)` | `f3481f6` (lock) | P-15 `pos-permissions.spec.ts:70` 5 → 7; P-16 `pos-permissions.spec.ts:17` 3 → 4, `settings.spec.ts:17, :28` `exact: true`, `order-entry.spec.ts:26-27` `toHaveCount(2)` | 2026-12-11 |
| `Field (session)` | `99ed4fd` (was `e788b0c`) | Brief Rev 6 — P-18 unlock | 2026-12-11 |
| `Field (e2e-change)` | `8829576` | P-18 — `stock-items.spec.ts` AC 4 URL wait ×2; AC 6, AC 9 and `menu-recipe.spec.ts` AC 18 radio label click + `toBeChecked()` | 2026-12-11 |
| `Field (session)` | `89bea32` | P-17 `.github/workflows/ci.yml` step *Frontend e2e when affected*, exact text from the brief | 2026-12-11 |
| — (history rewrite) | branch `fe00831..bd6ce98` | Field, in session ("Yes, rewrite"): add the missing `Approved-by: Field (session)` trailer to the Rev 5 and Rev 6 brief commits and force-push (`--force-with-lease`). Every tree identical to the pre-rewrite branch; only those two messages gained one line; `main`'s commits untouched. | 2026-12-11 |

## Pre-handoff review
`subagent · general-purpose · Sonnet (builder: Opus) · 1 Must fixed · 2 Suggest open · 2026-12-11`
- Must #1 FE-31 — `MenuEditor.tsx` returned ~81 JSX lines (~70 on `main` before this brief) → fixed in `66e3d4a`: `EditorHeading` + `EditorColumns`, return now 31 lines; menu unit (48) and the five menu e2e specs (17) re-run green, then the full frontend gates (below).
- Suggest #2 — `RecipeService.toLineDetail` / `MenuRecipeQuery.toResponse` look like pass-through copies: kept. `toLineDetail` drops the row's `variantId` (the line contract has none) with explicit field mapping (NEST-16); `toResponse` keeps the public method a pipeline without inline object construction (NEST-11).
- Suggest #3 — the 390 screenshots are 609 px wide: the shared POS shell (top bar + rail) overflows at 390 on every page — the existing menu editor shot `AC17-menu-recipe-390-food.png` is 609 px too; the stock table itself fits. Not changed here (shell, outside scope).

## Brief check
`pass · 2026-12-11` (execute §1b) — gaps at the walk: 0 (Rev 3). Found later, each sent back to the planner by Field ("raise to planner"):
1. Seed baseline red on `main` (frontend e2e, 4 cases) → DEFECT-017, P-15 5 → 7 (Rev 4);
2. Step 0: `settings.spec.ts:28` has the same collision as `:17` (Rev 5);
3. Step 4–6: two of my own locked specs were wrong — a rail-click race and `.check()` on HeroUI radios (Rev 6, P-18).
Gate baseline on `main` `382bf3d`: contracts, backend unit, backend e2e, openapi, mobile, frontend unit green; frontend e2e red (DEFECT-017) → stopped until Rev 4.

## Builder's choices
| Item | Chosen | Why (inside the bound) |
|---|---|---|
| Component / hook split | `app/pos/stock/{_components,_components/editor,_hooks,_lib}`; menu editor: `RecipeSection` · `RecipeVariant` · `RecipeLine` · `RecipePicker` · `EditorActions`, hooks `useRecipeDraft` · `useRecipeSave`, `_lib/recipe.ts`; `lib/stock/{decimal,quantity,units,cost}.ts` | FE-30 … FE-33; one visual boundary per file |
| Stock list table | plain semantic `<table aria-label="รายการสต็อก">` (all controls still HeroUI) | HeroUI `Table` renders `role="grid"`; the locked spec reads `role="table"`. Auto layout below `md` so names keep their width at 390 |
| Decimal maths | scaled `BigInt` (no float) for display, P-6 conversions, P-11 cost | P-5 "thousandths integers, no float maths"; `BigInt(…)` calls because the TS target is ES2017 |
| Edit-form round trip | an amount whose typed text is untouched is sent back as the stored base value | `1000 ÷ 700` shows `1.429`; re-sending it would turn 1000 into 1000.3 on any unrelated save |
| End of the menu Save | Toast + navigation moved from `useMenuSave` into `useRecipeSave` (runs after the last PUT, or at once when none) | P-9: the existing Toast and navigation come after all PUTs |
| 409 name error | shown while the form still holds the refused name | otherwise "แก้ 1 จุด" stays after a rename |
| AC 18 "no `/inventory/items` request" | asserted with Playwright `page.on("request")`, not the write log | P-13's log is writes only |

## Questions the brief did not answer
- Board vs brief copy, decided by the brief: unit lock hint "เปลี่ยนหน่วยไม่ได้ — ใช้อยู่ในสูตรเมนู" (P-14) instead of the board's "ใช้อยู่ใน 1 เมนู"; "ตัดเมื่อสั่งออเดอร์" (R3-1, placed) instead of the board's "ตัดเมื่อส่งออเดอร์"; opening cost label without "(ไม่บังคับ)" (P-7), and "ต้นทุนต่อ ml / ชิ้น / ที่" when there is no container.
- Denied screen: the shared `RequirePermission` "ไม่มีสิทธิ์" screen, not the board's "ไม่มีสิทธิ์จัดการสต็อก" copy.
- Negative stock shows in the base unit ("-30 ml"), not as containers (qty may go below 0; not drawn).

## Read beyond the Read list
- `app/frontend/src/hooks/useLeaveGuard.ts`, `components/ui/LeaveDialog.tsx`, `RequirePermission.tsx`, `lib/api/client.ts` — reused patterns.
- `app/backend/scripts/create-openapi-document.ts`, `scripts/field-kit/check-lock.sh` — stub wiring; why CI `lock` failed.
- `docs/features/stock/design-source/CD-16/project/Screen.dc.html` template (not only `renderVals()`) — field labels.

## Run proof
Live stack, throwaway database `bar_proof_099` (dropped after): migrations, `seed:venue`, `seed:menu`; API `start:dev` with demo login on `:3011` — `GET /api/health` 200 `{"status":"ok","db":"up"}`; web `pnpm dev` on `:3010` against the API (mocks off). A throwaway Playwright script (not committed) did the §7 walk: demo owner → สต็อก → เพิ่มรายการ Gin (A, ml, ขวด 700, opening 2 ขวด, ฿700 / ขวด, warning 1 ขวด) → เมนู › เนโกรนี › ตัดสต็อก ปกติ Gin 30 → บันทึก → โต๊ะ T1 opened, one เนโกรนี ปกติ sent ("ส่งออเดอร์ T1 แล้ว").
```text
GET /api/inventory/items?q=gin  .data[0] → {"quantityOnHand":"1370.000","averageCost":"1.0000","lowStockThreshold":"700.000"}   (expected 1370.000 · 1.0000 · 700.000)
GET /api/menu/items/<เนโกรนี>/ingredients .data → {"menuItemId":"96bacb68-…","variants":[{"variantId":"5a8887c9-…","lines":[{"inventoryItemId":"4ee1e0cf-…","name":"Gin","category":"A","unit":"ml","containerName":"ขวด","containerSize":"700.000","quantity":"30.000","isActive":true}]}]}
```
Servers stopped by task id (not `pkill` — other worktrees run servers). Screenshots: `.field-kit/proof/RUNPROOF-stock-list-live-gin.png` (live list with Gin) · `.field-kit/proof/RUNPROOF-negroni-recipe-live.png` (live เนโกรนี ตัดสต็อก with Gin 30 ml).
Screen-AC screenshots below: Playwright on the MSW mocks at 1280 / 1024 / 390, taken at `1a48424`'s code.

## AC check
| AC | Met? | Evidence (test / step) | Screenshot |
|---|---|---|---|
| 1 | ✅ | `menu-recipe-read.e2e-spec.ts` AC-1; `menu-recipe.query.spec.ts`; `recipe.service.spec.ts` findForVariants | n/a (no screen) |
| 2 | ✅ | `menu-recipe-read.e2e-spec.ts` AC-2 (archived line, 404, 403) | n/a (no screen) |
| 3 | ✅ | `stock-items.spec.ts` AC-3; `PosRail.test.tsx`; `pos-routes.test.ts` | `.field-kit/proof/AC3-AC4-stock-list-1280-loaded.png` — rail with สต็อก active · `.field-kit/proof/AC3-stock-1024-denied-staff.png` — staff: no สต็อก, ไม่มีสิทธิ์ |
| 4 | ✅ | `stock-items.spec.ts` AC-4 ×2; `stock.test.ts` formatStock | `.field-kit/proof/AC3-AC4-stock-list-1280-loaded.png` — rows, "1 ขวด + 420 ml" ใกล้หมด · `.field-kit/proof/AC4-stock-list-1280-loading.png` · `.field-kit/proof/AC4-stock-list-1280-empty.png` · `.field-kit/proof/AC4-stock-list-1280-error.png` · `.field-kit/proof/AC4-stock-list-390-loaded.png` |
| 5 | ✅ | `stock-items.spec.ts` AC-5 | `.field-kit/proof/AC5-stock-list-1280-filter-low.png` — Gin + Jameson · `.field-kit/proof/AC5-stock-list-1024-no-result.png` |
| 6 | ✅ | `stock-items.spec.ts` AC-6 (one keyed POST, base-unit body); `draft.test.ts` | `.field-kit/proof/AC6-editor-1280-new-filled.png` · `.field-kit/proof/AC6-editor-390-new-filled.png` · `.field-kit/proof/AC6-stock-list-390-saved-toast.png` — new row + Toast |
| 7 | ✅ | `stock-items.spec.ts` AC-7 | `.field-kit/proof/AC7-editor-1280-validation.png` · `.field-kit/proof/AC7-editor-1280-duplicate-409.png` · `.field-kit/proof/AC7-editor-1280-saving.png` — "กำลังบันทึก…" locked |
| 8 | ✅ | `stock-items.spec.ts` AC-8 ×3 | `.field-kit/proof/AC8-editor-1280-edit-jameson.png` · `.field-kit/proof/AC8-editor-1280-unit-locked.png` — hint, select disabled · `.field-kit/proof/AC8-editor-1024-edit-syrup.png` |
| 9 | ✅ | `stock-items.spec.ts` AC-9 | `.field-kit/proof/AC9-editor-1280-category-c.png` |
| 10 | ✅ | `stock-items.spec.ts` AC-10 | `.field-kit/proof/AC10-editor-1280-archive-confirm.png` · `.field-kit/proof/AC10-stock-list-1280-archived-toast.png` |
| 11 | ✅ | `stock-items.spec.ts` AC-11 | `.field-kit/proof/AC11-editor-1280-leave-dialog.png` |
| 12 | ✅ | `menu-recipe.spec.ts` AC-12; `stock.test.ts` costPerDrink | `.field-kit/proof/AC12-menu-recipe-1280-filled.png` — lines, C "ไม่นับ", ใหญ่ "ไม่ตัดสต็อก…", "≈ ฿69.50 · 39%" |
| 13 | ✅ | `menu-recipe.spec.ts` AC-13; `recipe.test.ts` | `.field-kit/proof/AC13-menu-recipe-1280-picker.png` · `.field-kit/proof/AC13-menu-recipe-1280-validation.png` |
| 14 | ✅ | `menu-recipe.spec.ts` AC-14 (PATCH, then one PUT) | `.field-kit/proof/AC14-menu-list-1280-saved-toast.png` |
| 15 | ✅ | `menu-recipe.spec.ts` AC-15 ×2; `recipe.test.ts` savedVariantId, duplicate names | `.field-kit/proof/AC15-menu-recipe-1280-duplicate-name.png` |
| 16 | ✅ | `menu-recipe.spec.ts` AC-16 (retry sends only ดับเบิล) | `.field-kit/proof/AC16-menu-recipe-1280-partial-save.png` — alert names ดับเบิล, ลองอีกครั้ง |
| 17 | ✅ | `menu-recipe.spec.ts` AC-17 ×2 | `.field-kit/proof/AC17-menu-recipe-390-archived-line.png` · `.field-kit/proof/AC17-menu-recipe-390-food.png` — "6 ชิ้น" |
| 18 | ✅ | `menu-recipe.spec.ts` AC-18 ×2 | `.field-kit/proof/AC18-menu-recipe-1280-read-only.png` — "ตัดสต็อก 3 รายการ" · `.field-kit/proof/AC18-menu-editor-1280-charge-no-section.png` |
| 19 | ✅ | full frontend unit (396) + e2e (83) green; DEFECT-017 cases pass; `:70` = 7; `PosRail.test.tsx` lists สต็อก | n/a (suite) |
| 20 | ✅ | CI `checks` on `bd8d6c6`: "test:e2e @bar/frontend" · "83 passed (2.5m)" | n/a (CI) |

## Disclosures
- **Spec vs reality gaps:** none against the contracts. The DEFECT-017 / P-16 edits and P-18 are recorded above.
- **Compromises:** steps 4 and 5 are one commit (`e8a9922`): with typed routes the list's links to `/pos/stock/new` and `/pos/stock/[id]` do not typecheck until those pages exist. The three UI fixes in `1a48424` were found while taking the screenshots (390 table, field suffix overflow, stale 409 name error).
- **Callers affected:** `useMenuSave` now takes `{ extraErrors, onSaved }` and no longer toasts or navigates itself; its only caller is `MenuEditor` (`MenuEditor.test.tsx` and `menu-editor.spec.ts` green). `InventoryModule` exports `RecipeService` (read-only use by `MenuRecipeQuery`); `MenuItemWriteController` 2 → 3 injections (P-2).
- **Files outside the code map** (brief §4 / §9):
  - `app/frontend/src/test/setup.ts` — calls `resetInventory()` after each unit test, as it already does for the menu mock.
  - `app/frontend/src/app/pos/menu/_components/editor/EditorActions.tsx` — the Save / ลองอีกครั้ง bar (P-12), split out of `MenuEditor.tsx` (FE-30 / FE-31).
  - `app/frontend/src/app/pos/menu/_components/editor/EditorHeading.tsx`, `EditorColumns.tsx` — the review's FE-31 fix; existing sections moved, no behaviour change. (All three sit in the code map's `editor/` folder; the row names only the recipe components.)
  - `app/frontend/src/mocks/inventory.test.ts`, `src/lib/stock/stock.test.ts`, `src/app/pos/stock/_lib/draft.test.ts`, `src/app/pos/menu/_lib/recipe.test.ts` — unit tests of the code-map files.
  - `docs/defects/DEFECT-017-frontend-e2e-red-on-main.md` — moved in at the seed (code map row), status `In progress · Fixed by BRIEF-099`.
- **Out-of-scope defects found:** none.
- **Living docs updated / env keys / migrations to run:** `docs/features/stock/design.md` *Slices* ⑥ → built; `docs/api/openapi.json` regenerated; `.github/workflows/ci.yml` P-17 step. No env keys, no migrations.
- **Lesson candidates (`/lesson`):** commit a brief revision with its `Approved-by: <owner> (session)` trailer; at Step 0 never use `.check()` on HeroUI radios and wait for the URL between rail clicks; DEFECT evidence for strict-mode failures should re-run past the first failure.

### Fix round 1 — audit finding #1 (screenshots) — S unchanged `263f99a`
No tracked file changed: the findings are untracked proof screenshots, so there is no fix commit and S stays `263f99a`. The retakes lie in `.field-kit/proof/` and are unchanged in name, so the *AC check* paths above still hold.
How they were taken: a throwaway Playwright spec (deleted after the run, never committed) on the same MSW mocks as before, `reducedMotion: "reduce"` so no fade-in, 1280×1000 (AC 5: 1024×800), and an explicit wait for the dialog heading and its buttons (or the "ไม่พบรายการที่ค้นหา" text) to be visible, then 600 ms, before `page.screenshot`. All four cases passed (4 passed); each shot was opened and checked.
- #1 [U2] ✓ `AC10-editor-1280-archive-confirm.png` — dialog "ปิดใช้งาน Syrup?", body text, ยกเลิก and ปิดใช้งาน buttons readable
- #1 [U2] ✓ `AC11-editor-1280-leave-dialog.png` — dialog "ยังไม่ได้บันทึก", body text, อยู่ต่อ and ออกโดยไม่บันทึก readable
- #1 [U2] ✓ `AC5-stock-list-1024-no-result.png` — ทั้งหมด 5 chip selected, the other chips settled, "ไม่พบรายการที่ค้นหา" shown
- Suggest #2 ✓ `AC13-menu-recipe-1280-validation.png` — "ใส่มากกว่า 0" under ใหญ่ · Gin now in view above the sticky footer
Gates not re-run: no code, test or config changed (`git status` shows only the handoff and the audit report).
Found, not fixed: none.
