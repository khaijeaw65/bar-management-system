# BRIEF-099 — Web: stock items list + editor, and the ตัดสต็อก recipe section in the menu editor (stock slice ⑥)

| | |
|---|---|
| **Owner** | Field · **Implementer** kj (Claude Code) · **Auditor** Cowork |
| **Type** | Feature |
| **Link** | `Feature: stock` → [requirements](../features/stock/requirements.md) · [design](../features/stock/design.md) *Slices* ⑥ · [ui](../features/stock/ui.md) CD-16 · `Defect: DEFECT-017` (frontend e2e red on `main` — fixed here, Field 2026-12-11) |
| **Status** | Ready · **Revision** 6 |
| **Depends on** | BRIEF-085 (items API) and BRIEF-087 (recipe PUT) — merged · seed from `origin/main` (`382bf3d` or later) · in flight: BRIEF-098 (purchasing receive — shares `inventory.module.ts` and the OpenAPI files; whichever merges second merges `main` and regenerates) · **Unblocks** stock ⑦ / ⑧ (web CD-17), the G2 sweep |
| **Sections on** | `e2e` `runproof` `ui` `guard` |
| **UI** | screens (CD-16 rev 2, approved 2026-11-15, snapshot `design-source/CD-16/`) |
| **Run with** | build: strongest / high · audit: strongest / high |
| **Flags** | none hard (read-only route under an existing permission, no migration) · **owner-accepted oversize** — 2 flows (stock item setup · menu recipe) on 2 surfaces (web + one backend read route) (Field, in session, 2026-12-11: "One brief, oversize") |

## 1. Goal
The owner or a manager sets up each stock item once on the POS back office (container, opening stock, cost, warning level, auto-86) and sees every item's quantity and status at a glance. In the menu editor they link each menu variant to the stock it uses ("ตัดสต็อก"), so every order deducts stock and the menu goes off sale at 0. Requirements: R1, R2, R4 (warning level, auto-86 switch).

## 2. Scope
**In:**
- **Backend:** `GET /menu/items/:id/ingredients` — every active variant's recipe lines with item details (P-1, P-2).
- **Web `/pos/stock`:** list (CD-16 `list · 1280`, `list · ค้นหา · 1024 · สิทธิ์`, `list · 390`), new / edit editor (`editor · 1280`, `editor · 1280 (ต่อ)`, `editor · 390`), archive, rail entry "สต็อก".
- **Web menu editor (CD-12):** new section "ตัดสต็อก" (`menu-recipe · 1280`, `menu-recipe · 390`), saved inside the menu Save (P-9 … P-12).
- MSW mocks for every route used, so the Playwright e2e runs on mocks.
- **DEFECT-017** (Field, in session, 2026-12-11 — fix inside this brief): the 4 red frontend e2e assertions on `main` (P-16) and a frontend e2e step in CI (P-17).

**Out (not built — no API or another slice):** delete item (dropped — NEST-50) · editor "ผู้ขายประจำ" (set from purchasing's reorder picker, purchasing Q1) · editor card "ใช้ในเมนู" and the "ใช้อยู่ใน n เมนู" hint · list sub-line "ปิดขายอยู่ n เมนู" · list tabs นับสต็อก / ของหาย and จัดซื้อ (⑧ and purchasing UI) · keg alert `menu-recipe · 1280` ·4 (the `out_of_stock` state lands with ⑨, G2) · stale-edit check on items (not drawn; no `updatedAt` in the PATCH) · CD-17 screens (⑦ ⑧) · `venue.loss_threshold_pct` field (S4, CD-17 slice).

## 3. Acceptance Criteria
- **Stock display** = `floor(qty ÷ size)` + container name, then `+ remainder unit` when the remainder is not 0 (e.g. "4 ขวด", "1 ขวด + 420 ml"); no container → the base-unit quantity only; category C → "—". Numbers show without trailing zeros ("420", not "420.000"). Unit words: `ml` ml · `piece` ชิ้น · `portion` ที่.
- **Status words** = `ok` ปกติ · `low` ใกล้หมด · `out` หมด; category C shows no status.

| AC | When | Then |
|---|---|---|
| 1 | Manager `GET /menu/items/:id/ingredients` for an item with 2 active variants (one with 2 lines, one with none) and 1 switched-off variant that still has a line | 200 `{ menuItemId, variants: [{ variantId, lines: [{ inventoryItemId, name, category, unit, containerName, containerSize, quantity, isActive }] }] }` — both active variants (the empty one with `lines: []`), the switched-off one absent; lines ordered by name; no cost field anywhere |
| 2 | The same read · an archived item still in a recipe · an unknown menu item id · a Staff session | the archived line with `isActive false` · 404 `NOT_FOUND` · 403 `FORBIDDEN` |
| 3 | Owner opens `/pos` · Staff opens `/pos` · Staff opens `/pos/stock` by URL | rail shows "สต็อก" · rail hides it · permission-denied screen (`list · ค้นหา` ·8) |
| 4 | Owner opens `/pos/stock` | rows of active items by name with category, stock display, status word (`list · 1280` ·1); while loading the skeleton (·2); no items → empty (·3); load error → error + retry (·4) |
| 5 | Filters and search on the list | chips ทั้งหมด · A · นับแม่น · B · คร่าว ๆ · C · ไม่นับ · ใกล้หมด / หมด, each with its count, single select, ทั้งหมด default (·5); search is trimmed, case-insensitive, substring on name; no match → ·6; chip counts stay the same while searching (P-4) |
| 6 | Owner creates "Bulleit Bourbon": A, ml, ขวด 700, opening 4 ขวด + เศษ 0, cost ฿900.00 / ขวด, warning 2 ขวด, หน่วยซื้อ ลัง = 6 ขวด, auto-86 on | one `POST /inventory/items` with an `Idempotency-Key`, body in base units (P-6): `openingQty "2800"`, `openingUnitCost "1.2857"`, `lowStockThreshold "1400"`, `purchaseUnit "ลัง"`, `unitsPerPurchase "4200"`; back on the list with the new row "4 ขวด" ปกติ and Toast (`list · 390` ·5) |
| 7 | Create with an empty name · container name without size · opening qty without cost · a name that exists | inline errors under each field, nothing sent (`editor · 1280` ·5) · inline error · inline error · 409 → "ชื่อนี้มีอยู่แล้ว" under the name (·7); while a save is pending the Save button is locked (·6) |
| 8 | Owner edits Jameson · the server answers `409 INVENTORY_UNIT_IN_USE` to a unit change · `409 INVENTORY_ITEM_ARCHIVED` | editor shows current values in containers, no opening fields (·1); `PATCH` sends the whole form in base units; back to the list with Toast · unit field locked with "เปลี่ยนหน่วยไม่ได้ — ใช้อยู่ในสูตรเมนู", the form stays (P-14) · Toast error, back to the list |
| 9 | Category C on the editor | warning level, auto-86 and opening fields hidden (·4) |
| 10 | Archive from the editor | confirm dialog (·9) → `POST /inventory/items/:id/archive` → list without the row + Toast |
| 11 | Leave the editor with unsaved changes | leave dialog (·8); "อยู่ต่อ" keeps the form |
| 12 | Owner opens the menu editor of a saved bar item with 2 variants, one with a recipe | section "ตัดสต็อก" per variant: lines (name · qty + unit; category C line marked "ไม่นับ", no qty) (`menu-recipe · 1280` ·3); a variant without lines shows "ไม่ตัดสต็อก — ตัวเลือกนี้ไม่นับสต็อก" (·1); cost per drink line (R6, P-11) |
| 13 | Add a line: open the picker, search, pick · qty 0 · open the picker on the same variant again | picker lists active items with their unit, searchable (·2) · inline error, Save blocked (·5) · the picked item is not offered again |
| 14 | Save an existing menu after changing one variant's recipe | `PATCH /menu/items/:id` first, then one `PUT /menu/variants/:id/ingredients` for the changed variant only; Toast and back to the menu list (·9) |
| 15 | Save a **new** menu with 2 variants, each with lines · two variants with the same name where one is new with lines | `POST /menu/items`, then one PUT per variant, each to the id whose name matches (P-10) · inline "ชื่อตัวเลือกซ้ำ" under the name, nothing sent |
| 16 | The second variant's PUT fails (network, or `409 INVENTORY_ITEM_ARCHIVED`) | the editor stays; an alert names the variant that failed and why; "ลองอีกครั้ง" resumes from that variant (earlier variants are not sent again) (S1, P-12) |
| 17 | A recipe line whose item is archived · a food item with a ชิ้น line at 390 px | warning on the line ("ปิดใช้งานแล้ว"), Save allowed (`menu-recipe · 390` ·6) · "6 ชิ้น" (·7) |
| 18 | A role with `menu:write` but not `inventory:manage` opens the menu editor · a `charge` item | read-only "ตัดสต็อก n รายการ" per variant, no picker, no cost, no `GET /inventory/items` call (S3) · no section |
| 19 | The full frontend e2e and unit suites | green; DEFECT-017 cases pass with the P-16 edits; `pos-permissions.spec.ts:70` expects 7 owner rail links (P-15); `PosRail.test.tsx` lists "สต็อก" |
| 20 | A push that changes `app/frontend` (or a package it depends on) | the CI job `checks` runs the frontend Playwright suite and fails the run when it is red; a push that does not affect `@bar/frontend` skips it (P-17) |

## 4. Code map
| File | Owns |
|---|---|
| `app/packages/contracts/src/schemas/stock.ts` · `stock.test.ts` | `MenuItemRecipesSchema` (P-1) |
| `app/backend/src/modules/inventory/application/recipe.service.ts` (+ `.spec.ts`) · `domain/ports/recipe.repository.port.ts` · `infrastructure/persistence/recipe.typeorm-repository.ts` · `recipe.sql.ts` | `findForVariants(variantIds)` — lines joined to `inventory_item` (P-2) |
| `app/backend/src/modules/inventory/inventory.module.ts` | export `RecipeService` (P-2) |
| `app/backend/src/modules/menu/application/menu-recipe.query.ts` (new, + `.spec.ts`) · `infrastructure/http/menu-item-write.controller.ts` · `menu.module.ts` | the route: `MenuCatalogRepository.findItem` → active variant ids → `RecipeService.findForVariants` (P-1, P-2) |
| `app/backend/scripts/create-openapi-document.ts` · `docs/api/openapi.json` | route + stub for `MenuRecipeQuery`; regenerate |
| `app/backend/test/menu-recipe-read.e2e-spec.ts` (new) | AC 1–2 |
| `app/frontend/src/lib/api/inventory.ts` (new) · `lib/api/menu.ts` | items list / create / update / archive · recipe read / replace (FE-20, FE-21) |
| `app/frontend/src/lib/stock/` (new: quantity display, unit conversions, cost per drink) + tests | P-5, P-6, P-11 |
| `app/frontend/src/lib/permissions/pos-routes.ts` (+ `pos-routes.test.ts`) · `app/pos/_components/PosRail.tsx` (+ `PosRail.test.tsx`) | `/pos/stock` → `inventory:manage`; rail "สต็อก" (P-3) |
| `app/frontend/src/app/pos/stock/` (new: `page.tsx`, `new/page.tsx`, `[id]/page.tsx`, `_components/`, `_hooks/`, `_lib/`) | CD-16 list + editor |
| `app/frontend/src/app/pos/menu/_components/editor/` — new recipe components · `MenuEditor.tsx` · `MenuEditorScreen.tsx` · `EditorAlerts.tsx` · `MenuEditor.test.tsx` | the ตัดสต็อก section; loading recipes (+ items with `inventory:manage`); the S1 alert |
| `app/frontend/src/app/pos/menu/_hooks/useRecipeDraft.ts` · `useRecipeSave.ts` (new) · `useMenuSave.ts` · `useMenuDraft.ts` · `_lib/recipe.ts` (new) · `_lib/draft.ts` (+ tests) | recipe state, the save sequence, duplicate-name rule (P-9 … P-12; FE-32: the existing hooks already hold 3 `useState`) |
| `app/frontend/src/mocks/inventory.ts` (new) · `mocks/handlers.ts` · `mocks/menu.ts` · `mocks/permissions.ts` | MSW: items CRUD, recipe read / replace, controls + write log, role `menu_writer` (P-13) |
| `app/frontend/e2e/stock-items.spec.ts` · `e2e/menu-recipe.spec.ts` (new) · `e2e/pos-permissions.spec.ts:17, :70` · `e2e/settings.spec.ts:17, :28` · `e2e/order-entry.spec.ts:26-27` | AC 3–18 · AC 19 (P-15, P-16) |
| `.github/workflows/ci.yml` | frontend e2e step (P-17) |
| `docs/defects/DEFECT-017-frontend-e2e-red-on-main.md` | *Fixed by* `BRIEF-099` at the seed commit |
| `docs/features/stock/design.md` | last step: *Slices* row ⑥ status only |

## Read list
| File | Section / rows | Why |
|---|---|---|
| `docs/features/stock/ui.md` | CD-16 *Overview* · *Screens (boards)* · *Screen × State matrix* · *Action table* · *Messages & strings* · *Behaviour decisions* · *Spec questions* S1–S3 · *Design gaps* G1 · R3 notes R3-1, R3-4 | the screens, states, copy and decided gaps |
| `docs/features/stock/design-source/CD-16/project/` | `Screen.dc.html` (`renderVals()` copy and sample data), `Main`, `ListMore`, `ListPhone`, `EditorDesk`, `EditorDesk2`, `EditorPhone`, `RecipeDesk`, `RecipePhone` boards | what to build (approved snapshot) |
| `docs/features/stock/design.md` | P1 `inventory_item` bullet · P2 *Items* and *Recipe* lines | contracts |
| `docs/decisions/DR-048-staff-app-stock-access.md` | *Decision* A1 | cost fields only with `inventory:manage` |
| `app/backend/src/modules/inventory/domain/ports/recipe.repository.port.ts:17-21` | NEST-94 exception note | inventory reads `menu_variant_ingredient` only (BRIEF-085 P-14) |
| `docs/rules/frontend.md` | FE-03, FE-10, FE-11, FE-20 … FE-23, FE-30 … FE-33, FE-50 | client, size limits |
| `docs/rules/backend.md` | NEST-05, NEST-44, NEST-71, NEST-94 | module boundary, limits |
| `docs/lessons.md` | L-002, L-003 | shared rules everywhere; fixtures that really run |
| `app/frontend/e2e/menu-editor.spec.ts` · `e2e/pos-permissions.spec.ts` · `src/mocks/browser.ts` | whole · `:60-80` · whole | editor flows to keep green; mock-state read-back; `window.__posMock` controls |

## 5. Gates
**Setup** (a fresh worktree has nothing installed — run before the baseline, zsh-safe):
```bash
pnpm install
pnpm --filter @bar/contracts build
```
**Gates:**
```bash
pnpm --filter @bar/contracts lint && pnpm --filter @bar/contracts typecheck && pnpm --filter @bar/contracts test
pnpm --filter @bar/backend lint && pnpm --filter @bar/backend typecheck && pnpm --filter @bar/backend test
pnpm --filter @bar/backend test:e2e
pnpm --filter @bar/backend openapi:check
pnpm --filter @bar/frontend lint && pnpm --filter @bar/frontend typecheck && pnpm --filter @bar/frontend test
pnpm --filter @bar/frontend test:e2e
pnpm --filter @bar/mobile typecheck   # contracts consumer
```
One command at a time. Backend `test:e2e` with no dev backend running and its own test DB / Redis when another worktree runs e2e (BRIEF-096 handoff *Gates*). Frontend `test:e2e` starts its own `next dev` on port 3100 with mocks (`playwright.config.ts:17-22`).

## 6. Acceptance test plan  *(e2e)*
Executor writes these at Step 0, runs them red, commits them — with the P-15 and P-16 edits — as `test(BRIEF-099): acceptance (red)` + trailer `Approved-by: Field (e2e-change)`. **Every setup call asserts its 2xx** (L-003).

**Backend** `test/menu-recipe-read.e2e-spec.ts` — setup as `test/stock-availability.e2e-spec.ts:109-120` (Owner inserted first, Manager + Staff sessions, `seedVenue`, `seedMenu`); items through `POST /api/inventory/items` with body `{ name, category "A", unit "ml", containerName "ขวด", containerSize "700", lowStockThreshold null, auto86Enabled false, purchaseUnit null, unitsPerPurchase null }` (no opening); recipes through `PUT /api/menu/variants/:id/ingredients`; variant changes through `PATCH /api/menu/items/:id` with the item's whole form, as `menu-write.e2e-spec.ts:308` `patch` + `:402` `edit` do.

| AC | Given | When | Then |
|---|---|---|---|
| 1 | `เนโกรนี` (seed: one variant `ปกติ`, no groups, `seed-menu-catalog.ts:91`); items `Gin`, `Campari`. PATCH ① variants `[ปกติ (its id), ดับเบิล, ทดลอง]`; PUT `ปกติ` [Gin 30, Campari 30], PUT `ทดลอง` [Gin 30]; PATCH ② `[ปกติ, ดับเบิล]` with ①'s `updatedAt` (ทดลอง switched off) | GET | 200; exactly `ปกติ` and `ดับเบิล`; `ปกติ` lines `[Campari, Gin]` with `quantity "30.000"`, `unit "ml"`, `isActive true`; `ดับเบิล` `lines: []`; JSON has no `averageCost` |
| 2 | Gin archived after the recipe · random uuid · Staff | GET | Gin line `isActive false` · 404 · 403 |

**Web** (Playwright, MSW mocks, viewport 1280×1000 unless the row says): `e2e/stock-items.spec.ts` (AC 3–11), `e2e/menu-recipe.spec.ts` (AC 12–18). Mock state and the write log are read with `page.evaluate` (in-page `fetch` as `menu-editor.spec.ts:33-41`, or `window.__posMock`); failures are switched on through `window.__posMock` (P-13) — `page.route` does not see MSW-answered requests. Mock data (P-13):
- **Stock items:** Jameson (A, ml, ขวด 700, qty 1120, warning 1400, avg 1.5000) · Gin (A, ml, ขวด 700, qty 0, warning 700, avg 1.0000) · Syrup (B, ml, no container, qty 450, warning 200, avg 0.1000) · มะนาว (C, piece) · ปีกไก่ (A, piece, no container, qty 40, warning 10, avg 15.0000) · Bulleit (A, ml, ขวด 700, archived — not in the list).
- **Recipes** on the existing mock menu (`mocks/handlers.ts:56-104`): โมฮิโต้ `ปกติ` (`22222222-…`) [Jameson 45, Syrup 20, มะนาว 1] · โมฮิโต้ `ใหญ่` (`55555555-…`) [] · สิงห์ `ปกติ` (`11111111-…`) [Bulleit 30] · ปีกไก่ทอด `ปกติ` (`33333333-…`) [ปีกไก่ 6]. No menu item is added (keeps `menu.spec.ts:9`).

| AC | Given | When | Then |
|---|---|---|---|
| 3 | role owner · staff | open `/pos` · staff opens `/pos/stock` | link "สต็อก" visible · absent · the denied state's text |
| 4 | owner · list delayed · empty list · 500 | open `/pos/stock` | rows Gin / Jameson / Syrup / ปีกไก่ / มะนาว in API order; Jameson "1 ขวด + 420 ml" ใกล้หมด, Gin "0 ขวด" หมด, Syrup "450 ml" ปกติ, ปีกไก่ "40 ชิ้น" ปกติ, มะนาว "—" no status · skeleton · empty copy · error + "ลองอีกครั้ง" reloads |
| 5 | owner | chip ใกล้หมด / หมด · chip C · search "  JAM " · search "zz" | Jameson + Gin (chip count 2) · มะนาว only · Jameson only, every chip count unchanged · no-result state |
| 6 | owner | fill as AC 6, Save | URL `/pos/stock`; row "Bulleit Bourbon" "4 ขวด" ปกติ; write log has one POST with an `Idempotency-Key` and the AC 6 base-unit body |
| 7 | owner | the four failure inputs (409 for the name "Jameson") | each inline message; no POST logged for the first three; name error on 409; Save disabled during a delayed POST |
| 8 | owner | open Jameson: fields "ขวด", "700", warning "2", "1 หน่วยซื้อ" empty; change warning to 1, Save · unit change with `409 INVENTORY_UNIT_IN_USE` switched on · `409 INVENTORY_ITEM_ARCHIVED` switched on | write log PATCH `lowStockThreshold "700"`; Toast; URL `/pos/stock` · unit field disabled with the hint, URL unchanged · Toast error, URL `/pos/stock` |
| 9 | owner | new item, pick C | no warning / auto-86 / opening fields |
| 10 | owner | open Syrup, ปิดใช้งาน, confirm | URL `/pos/stock`, no Syrup row, Toast |
| 11 | owner | edit a field, click the rail "เมนู" | leave dialog; "อยู่ต่อ" keeps the value |
| 12 | owner | open โมฮิโต้ editor | ปกติ: Jameson "45 ml", Syrup "20 ml", มะนาว "ไม่นับ"; ใหญ่: "ไม่ตัดสต็อก — ตัวเลือกนี้ไม่นับสต็อก"; ปกติ cost "ต้นทุนวัตถุดิบ ≈ ฿69.50 · 39% ของราคา" |
| 13 | owner | ใหญ่: picker, search "gin", pick Gin · qty "0" · open the picker on ใหญ่ again | Gin line · inline error, Save blocked · Gin not offered |
| 14 | owner | ใหญ่: Gin 60, Save | write log: PATCH `/menu/items/22222222-…`, then exactly one PUT `/menu/variants/55555555-…/ingredients` `{ lines: [{ inventoryItemId: <Gin>, quantity: "60" }] }`; URL `/pos/menu?highlight=` |
| 15 | owner | new item "จินโทนิค" (ค็อกเทล, บาร์) variants ปกติ ฿180 [Gin 30] and ดับเบิล ฿260 [Gin 60], Save · a second new item with variants ปกติ [Gin 30] and ปกติ | POST, then two PUTs; each PUT URL holds the id the mock state gives that variant name; bodies match · "ชื่อตัวเลือกซ้ำ" under the second name, nothing logged |
| 16 | owner; `window.__posMock` fails the 2nd recipe PUT once | the AC 15 จินโทนิค save, then "ลองอีกครั้ง" | alert names ดับเบิล; after retry the log has exactly one more PUT (ดับเบิล's); then Toast + `/pos/menu` |
| 17 | owner | open สิงห์ · open ปีกไก่ทอด at 390×844 | Bulleit line "ปิดใช้งานแล้ว", Save enabled · "6 ชิ้น" |
| 18 | role `menu_writer` · owner | open โมฮิโต้ · owner sets สิงห์'s type to ค่าบริการ | ปกติ "ตัดสต็อก 3 รายการ", no picker button, no cost text, no `/inventory/items` request logged · no "ตัดสต็อก" heading |
| 19 | — | full frontend `test` + `test:e2e` | green, with P-15, P-16 and the `PosRail.test.tsx` label list updated |
| 20 | the P-17 step | CI run on the branch's first push after Step 6 | the `checks` log shows "test:e2e @bar/frontend" and the suite's pass count |

All cases fail red before the build: the route, the pages and the section do not exist; `pos-permissions.spec.ts:70` fails on 6 vs 7 links. Already true at the lock: the three P-16 edits other than `:70` (they correct assertions to what `main` already shows — DEFECT-017) and AC 20 (checked on CI, not in the lock).

## 7. Run proof  *(runproof)*
Live stack on a throwaway database. zsh-safe. Demo login works locally (`auth.controller.ts:117`; `NODE_ENV=local` in `.env`).
```bash
docker compose -f infra/docker-compose.yml up -d postgres redis
docker compose -f infra/docker-compose.yml exec -T postgres psql -U bar -c 'create database bar_proof_099'
(cd app/backend && PGDATABASE=bar_proof_099 pnpm migration:run && PGDATABASE=bar_proof_099 pnpm seed:venue && PGDATABASE=bar_proof_099 pnpm seed:menu)
(cd app/backend && DEMO_LOGIN_ENABLED=true PGDATABASE=bar_proof_099 pnpm start:dev > /tmp/api.log 2>&1 &)
until curl -sf localhost:3011/api/health > /dev/null; do sleep 2; done
(cd app/frontend && NEXT_PUBLIC_API_URL=http://localhost:3011/api NEXT_PUBLIC_DEMO_LOGIN=enabled pnpm dev > /tmp/web.log 2>&1 &)
until curl -sf localhost:3010 > /dev/null; do sleep 2; done
```
In a browser on `http://localhost:3010` (a throwaway Playwright script is fine; not committed): demo login owner → สต็อก → เพิ่มรายการ "Gin" (A, ml, ขวด 700, opening 2 ขวด, ฿700 / ขวด, warning 1 ขวด) → เมนู › เนโกรนี › ตัดสต็อก ปกติ: Gin 30 → บันทึก → โต๊ะ: open a table, order one เนโกรนี ปกติ. Then:
```bash
curl -s -c /tmp/j -H 'content-type: application/json' -d '{"role":"owner"}' localhost:3011/api/auth/demo-login
curl -s -b /tmp/j 'localhost:3011/api/inventory/items?q=gin' | jq '.data[0] | {quantityOnHand, averageCost, lowStockThreshold}'   # 1370.000 · 1.0000 · 700.000
MENU=$(curl -s -b /tmp/j 'localhost:3011/api/menu/items?includeHidden=true' | jq -r '.data.items[] | select(.name=="เนโกรนี") | .id')
curl -s -b /tmp/j "localhost:3011/api/menu/items/$MENU/ingredients" | jq '.data'
pkill -f 'nest start'; pkill -f 'next dev'
docker compose -f infra/docker-compose.yml exec -T postgres psql -U bar -c 'drop database bar_proof_099'
```
If a `jq` path returns `null`, record the raw response and the path used. The handoff records each output. Screenshots: one per screen AC from the e2e runs (mock data) at the board sizes (1280 · 1024 · 390), in `.field-kit/proof/`.

## 8. UI  *(ui)*
`screens` — CD-16 rev 2 (approved, snapshot `design-source/CD-16/`):
- `/pos/stock` — `list · 1280` ·1–5 · `list · ค้นหา · 1024 · สิทธิ์` ·6–8 · `list · 390` ·1–5. No tabs row (only รายการสต็อก exists yet); no "ปิดขายอยู่ n เมนู" sub-line.
- `/pos/stock/new`, `/pos/stock/[id]` — `editor · 1280` ·1–5 · `editor · 1280 (ต่อ)` ·6–10 · `editor · 390` ·1–3. Without "ผู้ขายประจำ" and the "ใช้ในเมนู" card. Board ·10 (1024 + long name) is the narrow-desk check.
- `/pos/menu/[id]`, `/pos/menu/new` — `menu-recipe · 1280` ·1–3, ·5 · `menu-recipe · 390` ·6–9 (·4 keg deferred to ⑨).
- Not drawn, built from existing patterns: G1 archive confirm reuses editor·9 · S1 partial save = an `Alert` in `EditorAlerts` · S3 read-only count · P-14 unit lock hint as editor·1.
- HeroUI v3 components and DS tokens only (FE-10); copy from `Screen.dc.html` `renderVals()`; the "(ไม่บังคับ)" on the opening cost label is dropped (P-7). Forms follow the menu editor pattern (`draft.ts` `validate` against the contract schema) — no new form library.

## 9. Guard — unlocks and pre-decided items  *(guard)*
- **Unlocked protected files:** `docs/api/openapi.json` (regenerated only) · locked e2e, exact edits only, in the lock commit with `Approved-by: Field (e2e-change)`: `app/frontend/e2e/pos-permissions.spec.ts:17` and `:70` (P-15, P-16), `e2e/settings.spec.ts:17, :28`, `e2e/order-entry.spec.ts:26-27` (P-16) · `.github/workflows/ci.yml` — the P-17 step only, commit trailer `Approved-by: Field (session)`. · after the lock, the BRIEF-099 Step 0 specs, exact P-18 edits only, one commit with `Approved-by: Field (e2e-change)`: `app/frontend/e2e/stock-items.spec.ts:96-97, :101-102, :138, :246` and `e2e/menu-recipe.spec.ts:229`. Nothing else.
- **Pre-decided:**
  - **P-1** Route `GET /menu/items/:id/ingredients`, `menu:write`, 200 `MenuItemRecipes = { menuItemId, variants: [{ variantId, lines: [{ inventoryItemId, name, category, unit, containerName, containerSize, quantity, isActive }] }] }`. Variants = the item's variants with `isAvailable true` (a switched-off one is a dropped option, BRIEF-038), ordered by id; lines ordered by item name, then id; quantities at DB scale. No cost field (DR-048 A1). Unknown menu item → 404 `NOT_FOUND` "ไม่พบเมนู". — Source: Field, in session, 2026-12-11 ("Per menu item") · response shape: Cowork proposal, confirmed by Field at Ready.
  - **P-2** Module boundary — NEST-94 with the BRIEF-085 P-14 exception (`recipe.repository.port.ts:17-21`: inventory reads `menu_variant_ingredient` only): the route is on `MenuItemWriteController` (2 → 3 injections) and calls a new `MenuRecipeQuery` in `menu/application/` (injects `MenuCatalogRepository`, `RecipeService`). It reads `MenuCatalogRepository.findItem(id)` (`menu-catalog.typeorm-repository.ts:113`; hidden categories included; null → 404), keeps `isAvailable` variants, sorts by id, then calls `RecipeService.findForVariants(variantIds)`. `InventoryModule` now **exports** `RecipeService` (the import `MenuModule → InventoryModule` already exists, `menu.module.ts:25`; no cycle). The SQL reads `menu_variant_ingredient` joined to `inventory_item`, `LIMIT 1000` (20 variants × 50 lines, the contract caps). `MenuWriteService` is not touched (already 6 injections). — Source: Cowork proposal, confirmed by Field at Ready (architecture: one new export).
  - **P-3** `/pos/stock` (and `/new`, `/[id]`) needs `inventory:manage` — one `pos-routes.ts` rule; rail item "สต็อก" (lucide `Package`, the board's rail icon) between เมนู and แขก; not added to `POS_START_PAGES`. — Source: ui.md CD-16 *Overview* (entry "rail สต็อก") · position: Cowork proposal, confirmed by Field at Ready.
  - **P-4** The list loads `GET /inventory/items` once with no query; the chips — ทั้งหมด · A · นับแม่น · B · คร่าว ๆ · C · ไม่นับ · ใกล้หมด / หมด (= `low` or `out`), as the board (`Screen.dc.html` `filters`) — and the search filter on the client, so chip counts come from the whole list and do not change while searching (ui.md *Behaviour decisions* "open — brief"). — Source: board + Cowork proposal, confirmed by Field at Ready.
  - **P-5** Stock display and unit words per §3; quantities parsed as thousandths integers (no float maths). — Source: ui.md CD-16 *Behaviour decisions* first bullet · board `unitOpts`.
  - **P-6** Editor units: with a container, warning level, "1 หน่วยซื้อ =" and opening quantity are typed in **containers** (opening = containers + "เศษที่เปิดแล้ว" in the base unit) and the opening cost **per container**; without a container everything is in the base unit. Sent in base units: `value × containerSize` rounded to 3 decimals; `openingUnitCost = ROUND(cost per container ÷ containerSize, 4)` half up (฿900 ÷ 700 → `1.2857`), integer maths. Edit shows base ÷ size, trailing zeros trimmed. — Source: CD-16 editor board labels (`Screen.dc.html`: "เตือนเมื่อเหลือ … {{E.contUnit}}", "ต้นทุนต่อภาชนะ") + design P1 (base units) · rounding: Cowork proposal, confirmed by Field at Ready.
  - **P-7** Opening cost is required when opening stock > 0 (API `checkOpening`, design P1 C5); the board's "(ไม่บังคับ)" is dropped. — Source: design P1 C5 (spec wins over the canvas, as R3 notes do).
  - **P-8** `/pos/stock/[id]` takes its item from the list query (no single-item read exists); an id not in the list (archived or unknown) → "ไม่พบรายการนี้" with a link back. While the list loads, the list skeleton (ui.md matrix "open: brief decides skeleton"). — Source: Cowork proposal, confirmed by Field at Ready.
  - **P-9** Recipe save is part of the menu Save (one primary action): menu `POST` / `PATCH` first; on success, one `PUT /menu/variants/:id/ingredients` per variant whose lines differ from what was loaded (a new variant: when it has ≥ 1 line), in the draft's variant order, one at a time; all done → the existing Toast + navigation. A menu `409 MENU_ITEM_STALE` stops before any PUT. Unsaved recipe changes count as unsaved for the leave guard. A category C line has no qty input and is sent as `"1"` (the API needs > 0; C is never deducted). — Source: Field, in session, 2026-12-11 ("Inside the menu Save") · C qty: Cowork proposal, confirmed by Field at Ready.
  - **P-10** New variants get their id from the save response by **trimmed name** among the response's variants with `isAvailable true` whose id was not in the draft before; if two draft variants share a trimmed name and one of them is new with lines, validation shows "ชื่อตัวเลือกซ้ำ" under that name field and nothing is sent. — Source: Field, in session, 2026-12-11 ("Match by name, block duplicates").
  - **P-11** Cost per drink (R6) per variant, only with `inventory:manage`: Σ `averageCost × quantity` over lines whose item is in the `GET /inventory/items` list with a non-null `averageCost` (C lines included only if they have a cost), rounded half up to 2 decimals, as "ต้นทุนวัตถุดิบ ≈ ฿x.xx · y% ของราคา" (y = `Math.round(cost ÷ variant price × 100)`; no % when the price is 0; no line when no line has a cost). — Source: CD-16 handoff R6 (accepted) + DR-048 A1 · rounding: Cowork proposal, confirmed by Field at Ready.
  - **P-12** Partial save (S1): a failed PUT stops the run; the editor stays with an alert naming the variant and the reason (network · `INVENTORY_ITEM_ARCHIVED` "เพิ่มรายการที่ปิดใช้งานแล้วไม่ได้" · `NOT_FOUND`); while the run is unfinished the Save button is replaced by "ลองอีกครั้ง", which resumes from that variant (a new menu is never POSTed twice); the menu itself is saved, so leaving is allowed (the leave dialog warns only about the unsent recipes). — Source: ui.md S1 (decided as recommended, Field 2026-12-11) · retry-only button: Cowork proposal, confirmed by Field at Ready.
  - **P-13** Mocks: `mocks/inventory.ts` holds the §6 stock items and recipes; every stock and recipe write and the menu POST / PATCH (`mocks/menu.ts:222-243`) append `{ method, url, body, idempotencyKey }` to one write log; the log, delays, empty / 500 list and one-shot failures (`409 INVENTORY_ITEM_NAME_TAKEN` by name, `409 INVENTORY_UNIT_IN_USE`, `409 INVENTORY_ITEM_ARCHIVED`, fail the n-th recipe PUT once) are controls on `posMockControls` (`window.__posMock`, `mocks/browser.ts:10`). `mocks/permissions.ts` gains role `menu_writer` = staff codes + `menu:write` (and `currentRole()` accepts it). Mocks load only with `NEXT_PUBLIC_API_MOCKING=enabled` (FE-23). — Source: Cowork proposal, confirmed by Field at Ready.
  - **P-14** Base unit on edit: editable; a `409 INVENTORY_UNIT_IN_USE` locks the field with "เปลี่ยนหน่วยไม่ได้ — ใช้อยู่ในสูตรเมนู" and keeps the form (ui.md *Action table* edit row). — Source: Field, in session, 2026-12-11 ("Editable, server decides").
  - **P-15** `pos-permissions.spec.ts:70` owner rail links `toHaveCount(5)` → `toHaveCount(7)`: 6 today (BRIEF-073 added ชำระเงิน, DEFECT-017) + the new "สต็อก". No other change. — Source: Field, in session, 2026-12-11 ("Yes, approve 5 → 6", then 6 → 7 once DEFECT-017 showed the live count is 6).
  - **P-16** DEFECT-017 edits — each corrects an assertion to the screen `main` already shows; none drops a check:
    - `pos-permissions.spec.ts:17` staff rail links `toHaveCount(3)` → `toHaveCount(4)` (ชำระเงิน, `payments:read`);
    - `settings.spec.ts:17` and `:28` (the same rail link, clicked again after saving) `getByRole("link", { name: "โต๊ะ" })` → `getByRole("link", { name: "โต๊ะ", exact: true })` (SettingsNav "โต๊ะและ QR" also matched);
    - `order-entry.spec.ts:26` `drawer.getByText(/สิงห์/)` `.toBeVisible()` → `.toHaveCount(2)` and `:27` `drawer.getByText(/โมฮิโต้/)` `.toBeVisible()` → `.toHaveCount(2)` — the seeded T3 ticket already holds สิงห์ and โมฮิโต้ (`mocks/handlers.ts:228-231`), so each name shows on the seeded line and on the one just sent.
    — Source: Field, in session, 2026-12-11 (DEFECT-017 option A, "Inside BRIEF-099").
  - **P-18** Post-lock e2e-change on this brief's own Step 0 specs (test mechanics only — every assertion stays, two are added per radio):
    - `stock-items.spec.ts` AC 4 (`:96-97`, `:101-102`): after each rail click on "เมนู", add `await expect(page).toHaveURL(/\/pos\/menu$/);` before the click on "สต็อก" (the second click raced the first navigation);
    - `stock-items.spec.ts:138` (AC 6, A), `:246` (AC 9, C) and `menu-recipe.spec.ts:229` (AC 18, ค่าบริการ): `getByRole("radio", { name: … }).check()` → `getByText("<label>", { exact: true }).click()` + `await expect(getByRole("radio", { name: … })).toBeChecked();` (HeroUI radios hide the native input, so `.check()` cannot click it).
    — Source: Field, in session, 2026-12-11 (builder request, diff reviewed by Cowork: additions only, no assertion removed or loosened).
  - **P-17** CI (DEFECT-017 option B, Field, in session, 2026-12-11 "Yes, inside the fix"): in `.github/workflows/ci.yml` job `checks`, right after the step "Backend e2e when affected", add exactly:
    ```yaml
          - name: Frontend e2e when affected
            run: |
              set -euo pipefail
              dry=$(pnpm exec turbo run lint typecheck test --filter="...[origin/main]" --dry=json)
              if printf '%s\n' "$dry" | jq -e 'any(.packages[]?; . == "@bar/frontend")' >/dev/null; then
                echo "test:e2e @bar/frontend"
                pnpm --filter @bar/contracts build
                pnpm --filter @bar/frontend exec playwright install --with-deps chromium
                pnpm --filter @bar/frontend test:e2e
              else
                echo "Skipping test:e2e — @bar/frontend is not affected"
              fi
    ```
    Same affected-set test as the backend step (`:82-83`); Playwright starts its own mocked `next dev` (`playwright.config.ts:17-22`), so no service or env is added. If the step cannot go green on CI within 2 attempts (browser install, timeouts), stop and report — never `continue-on-error`.

## 10. Dry Run — walk the build steps (before Ready)
Walked by a fresh agent (general-purpose subagent with only Rev 1 and the repo at `origin/main` `382bf3d`, 2026-12-11). No hard flag → no BR-10 agent. Gaps and their resolution:

| Step | Touches | Needs → exists? | Would block / have to guess → resolved by |
|---|---|---|---|
| 0 | three new specs + `pos-permissions.spec.ts:70` | seed `เนโกรนี` plain (`seed-menu-catalog.ts:91`) ✓ · Owner-first setup `stock-availability.e2e-spec.ts:109-120` ✓ · PATCH helper `menu-write.e2e-spec.ts:308, :402` ✓ · `window.__posMock` ✓ | AC 1 needs two PATCHes + item bodies → **§6 backend row 1** · web mocks had no โอลด์แฟชั่น / ดับเบิล / charge item and adding menu items breaks `menu.spec.ts:9` → **§6 rewritten on existing mock menu** · Jameson 1820 was `ok`, not ใกล้หมด → **1120** · failure switches → **P-13** |
| 1 | contracts | `QuantitySchema`, `InventoryUnitSchema` ✓ | — |
| 2 | recipe repo / service, menu query, controller | `findItem` returns all variants with `isAvailable`, hidden categories included (`menu-catalog.typeorm-repository.ts:113-122`) ✓ · no cycle ✓ | which read → **P-2 `findItem`** · NEST-71 (`MenuWriteService` at 6) → **P-2 new query class** |
| 3 | web lib, mocks | `apiPut`, `apiPost` with key ✓ | menu POST / PATCH mocks did not log → **P-13 write log** · `currentRole()` only manager / staff → **P-13** |
| 4 | list, rail, route | rule + `RequirePermission` ✓ | rail count in a locked e2e + unit tests → **P-15 (Field), code map** · board chips differ from Rev 1 → **P-4** · tabs, "ปิดขายอยู่", C cell, unit words → **§2 Out, §3** |
| 5 | editor | `useLeaveGuard`, `LeaveDialog`, error codes ✓ | unit-lock needs data the API lacks → **P-14 (Field)** · "ใช้ในเมนู" → **§2 Out** · react-hook-form not installed → **§8: draft pattern, no new dependency** · AC 6 body missing `purchaseUnit` → **AC 6** |
| 6 | menu editor | save flow `useMenuSave.ts:36-40` ✓ | `MenuEditorScreen`, `EditorAlerts`, new hooks (FE-32) missing from map → **§4** · response includes switched-off variants → **P-10 `isAvailable`** · C lines need qty → **P-9 `"1"`** · retry vs re-POST, leave guard → **P-9, P-12** · keg ·4 → **§2 Out** · cost rounding → **P-11** · `menu_writer` must not call `/inventory/items` → **AC 18** |
| 7 | design.md, proof | ports 3011 / 3010, jq paths ✓ | `sleep 20` → **§7 health polling** · threshold value → **§7** |

**Builder's choice**
| Item | Bound |
|---|---|
| Component / hook split, file names | inside `app/frontend/src/app/pos/stock/`, `app/pos/menu/_components/editor/`, `_hooks/`, `_lib/`, `lib/stock/`; FE-30 … FE-33 |

Whole-brief checks:
| # | Check | `path:line` evidence | Result |
|---|---|---|---|
| A | Gate scripts in §5 exist | contracts / backend (`package.json:17-34`) / frontend (`:8-15`) / mobile | pass |
| B | Depends-on merged · overlap | BRIEF-085 (`9d11837`), BRIEF-087 (`3e141dd`) merged. BRIEF-098 in flight: `inventory.module.ts` exports (one-line conflict), `create-openapi-document.ts`, `openapi.json` — merge `main` and regenerate | pass |
| C | Design snapshot vs frontend | CD-16 snapshot present (9 boards); no stock screens on `main` yet | pass |
| D | Run proof + screenshots feasible | ports `configuration.ts:14` / `next dev -p 3010`; demo login `auth.controller.ts:117`; tables seeded `seed-venue.ts:40`; CORS `configure-app.ts:55-73`; Playwright screenshots on mocks | pass |
| E | Read list sections exist | ui.md CD-16 headings `:16-79`, S1–S4 `:180`, G1 `:191` · design.md `:78`, `:89-90` · DR-048 · rule IDs · L-002 / L-003 | pass |

`Reviewed: subagent · general-purpose · BR gaps 22 closed · 2026-12-11`. The builder walks again at `execute` §1b; gaps it closes with the owner bump the Revision.

## 11. Build steps (ordered steps · inside → out · 1 step = 1 commit · stop after 2 failed fixes)
| # | Step | Done when |
|---|---|---|
| 0 | Write the backend e2e and the two Playwright specs from §6 (setup asserts 2xx) and the P-15 + P-16 edits; run red; commit the lock with `Approved-by: Field (e2e-change)`. | red output on assertions in handoff; lock pushed |
| 1 | Contracts `MenuItemRecipesSchema` + test | contracts green; frontend + mobile typecheck green |
| 2 | Backend: `RecipeService.findForVariants` + repo + SQL, export; `MenuRecipeQuery` + route; openapi | AC 1–2 green; unit green; `route-permissions` + `stock-deduction` + `menu-write` e2e green |
| 3 | Web lib: `lib/api/inventory.ts`, menu recipe calls, `lib/stock/` helpers + unit tests; mocks (P-13) | unit green |
| 4 | Web `/pos/stock` list + rail + route rule (+ `PosRail.test.tsx`, `pos-routes.test.ts`) | AC 3–5 green; unit green |
| 5 | Web editor new / edit / archive / leave | AC 6–11 green |
| 6 | Web ตัดสต็อก section + save sequence | AC 12–18 green; full frontend `test` + `test:e2e` green (AC 19) |
| 7 | P-17 CI step (trailer `Approved-by: Field (session)`), push; then gates (§5) + run proof (§7) + screenshots + `design.md` *Slices* row ⑥ status `built — BRIEF-099` | all green, CI `checks` green with the frontend e2e step running (AC 20), proof recorded |

## Changelog
| Rev | Date | Change |
|---|---|---|
| 1 | 2026-12-11 | Initial draft (Cowork). Field in session: next slice = stock ⑥; one brief, oversize (incl. the recipe read route); route per menu item; recipe saved inside the menu Save; new variants matched by name, duplicates blocked; implementer kj (Claude Code). |
| 2 | 2026-12-11 | Dry Run (fresh agent, 22 gaps) closed: §6 rewritten on the existing mock menu (Jameson 1120), backend AC 1 two-PATCH setup, `findItem` + new `MenuRecipeQuery`, chips as the board, Out list (supplier, ใช้ในเมนู, tabs, keg), C line qty, P-10 `isAvailable`, retry-only button, write log + controls on `window.__posMock`, role `menu_writer`, code-map additions (FE-32 hooks), cost rounding, health polling. Field in session: `pos-permissions.spec.ts:70` 5 → 6 as an e2e-change (P-15); base unit editable, server 409 locks it (P-14). |
| 3 | 2026-12-11 | Ready — Field, in session. Confirms the Cowork proposals marked "confirmed by Field at Ready": P-1 shape, P-2 `RecipeService` export + `MenuRecipeQuery`, P-3, P-4, P-6 rounding, P-8, P-9 C qty, P-11 rounding, P-12 retry-only button, P-13 mocks. |
| 4 | 2026-12-11 | Builder baseline found `main`'s frontend e2e red → DEFECT-017. Field in session: fix inside this brief (P-16, 3 e2e-changes) + a frontend e2e CI step (P-17, `ci.yml` unlocked); P-15 owner rail 5 → 7 (6 live + สต็อก); AC 12 empty-variant copy follows the board ("ไม่ตัดสต็อก — ตัวเลือกนี้ไม่นับสต็อก"); AC 19 widened, AC 20 added. |
| 5 | 2026-12-11 | Builder at Step 0: `settings.spec.ts:28` clicks the same "โต๊ะ" link after saving — added to P-16, §4 and §9 (`exact: true`), DEFECT-017 evidence #3 updated. Field in session. |
| 6 | 2026-12-11 | Builder at Step 1+: post-lock e2e-change on the Step 0 specs (P-18) — URL waits between rail clicks (AC 4), HeroUI radio label clicks + `toBeChecked()` (AC 6, 9, 18); unlocked in §9. Field in session. |
