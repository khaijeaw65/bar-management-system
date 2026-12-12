# BRIEF-102 — Bar staff open a new container on the POS (1 tap + 5 s undo), and stock becomes readable without cost for bar staff (stock slice ⑦ + DR-048 A1)

| | |
|---|---|
| **Owner** | Field · **Implementer** kj (Claude Code) · **Auditor** Cowork |
| **Type** | Feature |
| **Link** | `Feature: stock` → [requirements](../features/stock/requirements.md) · [design](../features/stock/design.md) *Slices* ⑦ · [ui](../features/stock/ui.md) CD-17 `open · POS` · [DR-048](../decisions/DR-048-staff-app-stock-access.md) *Decision* A1 |
| **Status** | Ready · **Revision** 3 |
| **Depends on** | BRIEF-094 (open / undo API) and BRIEF-099 (`/pos/stock` list) — merged (`origin/main` `17e6864`) · in flight: BRIEF-101 (events E③ — shares only `docs/api/openapi.json`; whichever merges second merges `main` and regenerates) · **Unblocks** CD-28 staff app (reads the same list), stock ⑧ |
| **Sections on** | `e2e` `runproof` `ui` `guard` |
| **UI** | screens (CD-17 rev 2, approved 2026-11-15, snapshot `design-source/CD-17/`) |
| **Run with** | build: strongest / high · audit: strongest / high |
| **Flags** | auth (hard — who may read stock changes; a new "any of" permission check in `PermissionsGuard`; cost fields hidden by permission) · **owner-accepted oversize** — 2 surfaces (backend A1 + web ⑦) (Field, in session, 2026-12-12: "One brief, oversize") |

## 1. Goal
A bartender opening a new bottle, keg or pack taps "เปิดของใหม่" once on the POS. There is no confirm dialog; they get 5 seconds to undo. A Toast shows how much of the previous container went missing. To do that they need to see the stock list: bar staff now get it without any cost, with a "ขายไป" bar showing how much has been sold from the container that is open now. Requirements: R6 (open per container), DR-048 A1.

## 2. Scope
**In:**
- **Backend:** `@RequireAnyPermission(...)` + `PermissionsGuard` support (P-1); `GET /inventory/items` readable with `inventory:manage` or `inventory:open_container`, cost only with `inventory:manage` (P-2); `sinceOpen` per listed item (P-3).
- **Web `/pos/stock`:** bar layout for callers without `inventory:manage` (CD-17 `open · POS` ·1, P-12); for managers the BRIEF-099 list gains a "ภาชนะที่เปิดอยู่" column (P-6); open with Toast result + undo (·2–·6, G3).
- Locked e2e updated to the A1 behaviour (P-10, Field e2e-change).

**Out:** adjust ("ปรับยอด") and explain ("ใส่เหตุผล") — ship with the loss detail in ⑧ (Field, in session, 2026-12-12: "Move adjust to ⑧") · `inventory:request_restock` / `POST /inventory/restock-requests` (DR-048 A2, CD-28 slice) and `shift:manage` (no such code yet — joins A1 with the shift-cash-close slice) · staff app (CD-28) · loss / override / count / history (⑧) · ยังมีของ on order entry (⑨) · tabs on the bar list (only รายการสต็อก exists) · a 390 layout for the bar list (not drawn).

## 3. Acceptance Criteria
| AC | When | Then |
|---|---|---|
| 1 | `GET /inventory/items` as Staff (`inventory:open_container`, no `inventory:manage`) · as Manager | 200 both; Staff items have **no `averageCost` key**; Manager items carry `averageCost` as before |
| 2 | `GET /inventory/items` as a staff member in no group (IAM enforcing) | 403 `FORBIDDEN`, `data.missing` = `['inventory:manage', 'inventory:open_container']` |
| 3 | Staff calls `POST /inventory/items`, `PATCH /inventory/items/:id`, `POST …/archive`, `GET /inventory/loss` · Manager `POST` / `PATCH` | 403 each · responses still carry `averageCost` |
| 4 | `sinceOpen` on the list: an item never opened · Jameson after open K1 and 2 orders × 50 ml · then a void-before-made of one line · then open K2 · then undo K2 · category C · an A item with no container | `null` · `{ used "100.000", size "700.000" }` · `used "50.000"` · `used "0.000"` · back to K1's window, `used "50.000"` · `null` · `null` |
| 5 | Route coverage | a probe route with `@RequireAnyPermission` counts as guarded; every real route still `@Public`, `@AnyStaff`, `@RequirePermissions` or `@RequireAnyPermission` (`route-permissions` e2e) |
| 6 | Guard behaviour (unit) | any-of: holds one → pass · holds none, enforcing → 403 `{ missing: codes }` · holds none, not enforcing → pass + warn log · handler or class carrying both decorators → both enforced |
| 7 | Staff opens `/pos` · `/pos/stock` · `/pos/stock/new` | rail shows "สต็อก" · bar layout (P-12): search, hint, table ชื่อ · คงเหลือ · ภาชนะที่เปิดอยู่; Jameson row "ขายไป 510 / 700 ml" + "เปิดของใหม่"; no "เพิ่มรายการ", no row link, no chips, no cost · denied screen |
| 8 | Rows that cannot be opened (P-4) | category C → คงเหลือ "—", "ไม่นับสต็อก", "ไม่มีภาชนะ", no button · A / B without a container → "—" in ภาชนะที่เปิดอยู่, "ไม่มีภาชนะ", no button · status `out` → "หมด — รอรับของ" (+ " (ปิดขายอัตโนมัติอยู่)" when auto-86 is on), no button · openable, never opened → "ยังไม่เคยเปิด" + button |
| 9 | Tap "เปิดของใหม่" whose result has `previous null` | one `POST /inventory/items/:id/open` with a fresh `clientKey`; success Toast "เปิด {name} {container}ใหม่แล้ว" with "เลิกทำ" (5 s); after the refetch the row shows "{container}ใหม่ · ขายไป 0 / {size} {unit}" |
| 10 | Tap with a result within threshold · over threshold · sold beyond | Toasts per P-7 (open·2 · ·3 · ·4), each with "เลิกทำ" |
| 11 | "เลิกทำ" within the Toast · the undo answers `409 UNDO_WINDOW_EXPIRED` or `403` (not the opener) | `DELETE /inventory/opens/:id`; info Toast "เลิกเปิด {name} {container}ใหม่แล้ว"; row back to the old bar (open·5) · error Toast "เลิกทำไม่ได้แล้ว", list refetched (G3) |
| 12 | The POST fails (network or 5xx) · another 4xx (archived, validation, key reused) · double click | error Toast "เปิดของใหม่ไม่สำเร็จ" + "ลองอีกครั้ง", which resends with the **same** `clientKey` (open·6) · error Toast with the server message, no retry, list refetched · exactly one POST |
| 13 | Manager opens `/pos/stock` | the BRIEF-099 list (chips, search, edit links) plus the "ภาชนะที่เปิดอยู่" column (bar text + button on openable rows); opening as AC 9–12 |
| 14 | Full backend and frontend suites | green, with the P-10 edits |

## 4. Code map
| File | Owns |
|---|---|
| `app/backend/src/common/decorators/require-any-permission.decorator.ts` (new) · `common/guards/permissions.guard.ts` · `permissions.guard.spec.ts` (new) | P-1, AC 6 |
| `app/backend/test/route-coverage.ts` · `test/route-permissions.e2e-spec.ts` (probe handler; not locked) | AC 5 — both kept **out** of the Step 0 lock commit |
| `app/backend/src/common/http/http-input.ts` | `staffAccess` wording for any-of (OpenAPI description) |
| `app/packages/contracts/src/schemas/stock.ts` · `stock.test.ts` | `StockListItemSchema`, `InventoryItemListSchema` (P-2, P-3) |
| `app/backend/src/modules/inventory/infrastructure/http/stock-items.controller.ts` · `application/stock-item.service.ts` (+ `.spec.ts`) · `domain/stock-item.types.ts` · `domain/ports/stock-item.repository.port.ts` · `infrastructure/persistence/stock-item.typeorm-repository.ts` · `stock-item.sql.ts` | list by permission, `sinceOpen` (P-2, P-3) |
| `docs/api/openapi.json` | regenerate (the export script needs no change — stubs exist) |
| `app/backend/test/stock-bar-read.e2e-spec.ts` (new) · `test/inventory-items.e2e-spec.ts` (P-10) | AC 1–4 |
| `app/frontend/src/lib/permissions/pos-routes.ts` (+ `.test.ts`) · `app/pos/_components/PosRail.tsx` (+ `.test.tsx`) · `RequirePermission.tsx` (+ `.test.tsx`) · `app/pos/settings/_components/SettingsNav.tsx` | any-of route rule through one helper (P-5) |
| `app/frontend/src/lib/api/inventory.ts` | list type, open, undo |
| `app/frontend/src/app/pos/stock/` — list components, bar layout, open hook, `_lib/` toast copy · `_components/editor/CurrentStock.tsx` · `app/pos/menu/_components/editor/RecipeSection.tsx` · `lib/stock/cost.ts` | P-4, P-6 … P-9, P-12; absent `averageCost` read as no cost |
| `app/frontend/src/mocks/inventory.ts` · `mocks/permissions.ts` (+ tests) | P-11 |
| `app/frontend/e2e/stock-open.spec.ts` (new) · `e2e/pos-permissions.spec.ts` · `e2e/stock-items.spec.ts` (P-10) | AC 7–14 |
| `docs/features/stock/design.md` | last step: *Slices* row ⑦ status only |

## Read list
| File | Section / rows | Why |
|---|---|---|
| `docs/decisions/DR-048-staff-app-stock-access.md` | *Decision* · Option A *A1* | the read rule |
| `docs/features/stock/ui.md` | CD-17 *Screens (boards)* `open · POS` row · *Screen × State matrix* "Open (POS)" column · *Action table* rows "open container", "undo open" · *Behaviour decisions* (undo window, sold beyond) · *Design gaps* G3 | the screen |
| `docs/features/stock/design-source/CD-17/project/` | `OpenPos.dc.html` · `Screen.dc.html` open layout (`:176-200`), rows (`:446-475`), `TOASTS.open` (`:557-563`) | what to build |
| `docs/briefs/BRIEF-094-stock-open-loss-adjust.md` | §9 P-1, P-2, P-4 | open / undo contract and the window |
| `docs/briefs/BRIEF-099-stock-web-items-recipe.md` | §9 P-3, P-4, P-5, P-13 | the list, route rule, mocks |
| `CLAUDE.md` · `docs/rules/backend.md` · `frontend.md` | *Architecture* IAM bullet · NEST-44, NEST-71 · FE-20 … FE-23, FE-30 … FE-32 | guard only, limits |
| `docs/lessons.md` | L-002, L-003 | shared rules; fixtures that really run |

## 5. Gates
**Setup** (zsh-safe):
```bash
pnpm install
pnpm --filter @bar/contracts build
```
**Gates** (one command at a time):
```bash
pnpm --filter @bar/contracts lint && pnpm --filter @bar/contracts typecheck && pnpm --filter @bar/contracts test
pnpm --filter @bar/backend lint && pnpm --filter @bar/backend typecheck && pnpm --filter @bar/backend test
pnpm --filter @bar/backend test:e2e
pnpm --filter @bar/backend openapi:check
pnpm --filter @bar/frontend lint && pnpm --filter @bar/frontend typecheck && pnpm --filter @bar/frontend test
pnpm --filter @bar/frontend test:e2e
pnpm --filter @bar/mobile typecheck
```
Backend e2e on its own test DB when another worktree runs e2e; keep the default Redis (BRIEF-099 handoff *Gates*).

## 6. Acceptance test plan  *(e2e)*
Step 0: write these, run red, commit with the P-10 edits as `test(BRIEF-102): acceptance (red)` + `Approved-by: Field (e2e-change)`. **Every setup call asserts its 2xx** (L-003). `route-coverage.ts`, the `route-permissions` probe and `permissions.guard.spec.ts` are not in the lock (Step 2).

**Backend** `test/stock-bar-read.e2e-spec.ts` — setup as `test/stock-open.e2e-spec.ts:126-141` (Owner first; Manager + Staff sessions; `seedVenue`, `seedMenu`; items through `POST /api/inventory/items`; recipe `PUT /api/menu/variants/:id/ingredients` on `เนโกรนี` `ปกติ` [Jameson 50]; orders as that spec places them; opens through `POST /api/inventory/items/:id/open`; undo `DELETE /api/inventory/opens/:id` by the opener). The no-group staff: `insertStaff(dataSource, 'Nobody', null)` (the พนักงาน group holds `inventory:open_container`, `StockCore.ts:21-23`). Void-before-made: `POST /api/order-items/:id/void` with the Manager token on the pending ticket (as `stock-deduction.e2e-spec.ts:396-398`).

| AC | Given | When | Then |
|---|---|---|---|
| 1 | Jameson (A, ml, ขวด 700, opening 1400 @ 1.0000) | GET as Staff · Manager | 200 ×2; every Staff item has no `averageCost` key (`'averageCost' in item` false); Manager `averageCost "1.0000"` |
| 2 | "Nobody" | GET | 403, `data.missing` = `['inventory:manage', 'inventory:open_container']` |
| 3 | Staff · Manager | the 4 calls · `POST` + `PATCH` | 403 ×4 · both bodies have `averageCost` |
| 4 | Jameson; Lime (C); Syrup (A, ml, no container, opening 500 @ 0.5000) | the AC 4 sequence, reading the list after each step | the AC 4 values; Lime and Syrup `null` |

**Web** (Playwright on MSW mocks, 1280×1000; role through `sessionStorage` as `pos-permissions.spec.ts:4-6`; writes and controls through `window.__posMock` as BRIEF-099). Mock items gain `sinceOpen` (P-11): Jameson `{ used 510, size 700 }`; Gin, Syrup, ปีกไก่, มะนาว `null`.

| AC | Given | When | Then |
|---|---|---|---|
| 7 | role staff | `/pos` · `/pos/stock` · `/pos/stock/new` | rail link "สต็อก" · table "รายการสต็อก", rowheader Jameson, text "ขายไป 510 / 700 ml", button "เปิดของใหม่"; no button "เพิ่มรายการ", no link in the Jameson rowheader · denied heading |
| 8 | role staff; control `sinceOpen` Jameson → `null` for one case | `/pos/stock` | มะนาว "ไม่นับสต็อก" · Syrup, ปีกไก่ "ไม่มีภาชนะ" · Gin "หมด — รอรับของ" · no button on those four · Jameson "ยังไม่เคยเปิด" + button |
| 9 | staff; control `openResult: first` | tap Jameson | write log: one POST with a uuid `clientKey`; Toast "เปิด Jameson ขวดใหม่แล้ว" with "เลิกทำ"; row "ขวดใหม่ · ขายไป 0 / 700 ml" |
| 10 | `openResult: normal` (used 630, missing "70.000", pct "10.00") · `over` (510, "190.000", "27.14", overThreshold) · `beyond` (1050, "0.000", "0.00", soldBeyond) | tap | the P-7 texts: "…อยู่ในเกณฑ์" · "เปิด Jameson ขวดใหม่ · หาย 27%" · "Jameson ขายเกิน 1 ขวด" + body "ขายไป 1,050 ml …" |
| 11 | after AC 9 · control `undoFailOnce: 409` · `undoFailOnce: 403` | "เลิกทำ" | log DELETE `/inventory/opens/<id>`; info Toast; row "ขายไป 510 / 700 ml" · "เลิกทำไม่ได้แล้ว" ×2 |
| 12 | control `failOpenOnce: network` · `failOpenOnce: 409 INVENTORY_ITEM_ARCHIVED` · none | tap then "ลองอีกครั้ง" · tap · `dblclick` | two POSTs with the **same** `clientKey`, second succeeds · error Toast with the server message, no "ลองอีกครั้ง" · one POST |
| 13 | role owner | `/pos/stock` | chips + "เพิ่มรายการ" + Jameson row link as BRIEF-099; Jameson row also "ขายไป 510 / 700 ml" + "เปิดของใหม่" |
| 14 | — | full suites | green with P-10 |

All AC 1–13 cases fail red before the build (staff GET is 403; no `sinceOpen`; no bar layout or button; no any-of decorator).

## 7. Run proof  *(runproof)*
As BRIEF-099 §7 (throwaway DB `bar_proof_102`, health polling, web on `:3010` against the API, demo login). In a browser (a throwaway Playwright script is fine): owner → สต็อก → add "Gin" (A, ml, ขวด 700, opening 2 ขวด, ฿700 / ขวด); เนโกรนี ปกติ recipe Gin 30; switch to demo staff → สต็อก → Gin row "ยังไม่เคยเปิด" → เปิดของใหม่ → Toast "เปิด Gin ขวดใหม่แล้ว" → row "ขวดใหม่ · ขายไป 0 / 700 ml" → order 2 เนโกรนี from a table → สต็อก shows "ขายไป 60 / 700 ml". Then:
```bash
curl -s -c /tmp/s -H 'content-type: application/json' -d '{"role":"staff"}' localhost:3011/api/auth/demo-login
curl -s -b /tmp/s 'localhost:3011/api/inventory/items?q=gin' | jq '.data[0] | {quantityOnHand, sinceOpen, hasCost: has("averageCost")}'
```
Expected: `quantityOnHand "1340.000"`, `sinceOpen {"used":"60.000","size":"700.000"}`, `hasCost false`. Record raw output if a path returns `null`. Screenshots: one per screen AC (7–13) from the e2e runs at 1280, taken with `reducedMotion: "reduce"` after the Toast / row settles.

## 8. UI  *(ui)*
`screens` — CD-17 rev 2 `open · POS` ·1–6 (snapshot `design-source/CD-17/`) and G3 (not drawn → Toast error). Bar layout per P-12; manager column per P-6 (not drawn; reuses open·1's bar + button). HeroUI v3 + DS tokens; Toast copy per P-7. Board deviations, decided here: no tabs row (one tab only) · the row updates after the response (< 1 s) instead of optimistically (`ui.md` matrix "optimistic + undo") so a failed open never shows as done · the undone Toast body has no numbers.

## 9. Guard — unlocks and pre-decided items  *(guard)*
- **Unlocked protected files:** `docs/api/openapi.json` (regenerated) · locked e2e, exact P-10 edits only, in the lock commit with `Approved-by: Field (e2e-change)`. Nothing else.
- **Pre-decided:**
  - **P-1** `@RequireAnyPermission(first: PermissionCode, ...rest: PermissionCode[])` (zero codes fails typecheck) sets its own metadata key. `PermissionsGuard` (`getAllAndOverride` per key, handler then class): when the any-of list is present the caller must hold ≥ 1 of it; when `@RequirePermissions` is also present, both must pass (fail closed). A miss → 403 `FORBIDDEN` `{ missing: codes }` — for any-of `missing` lists every code (none held); same enforcement grace and warn log ("needs any of …"). `route-coverage.ts` counts any-of as guarded only with ≥ 1 code; a probe handler in `route-permissions.e2e-spec.ts` proves it. No inline permission check (CLAUDE.md *Architecture*). — Source: DR-048 A1 (Approved) · decorator / guard rules: Cowork proposal, confirmed by Field at Ready.
  - **P-2** `GET /inventory/items`: `@RequireAnyPermission('inventory:manage', 'inventory:open_container')` (`inventory:request_restock` joins with DR-048 A2, `shift:manage` with the shift-cash-close slice — neither code exists yet). The handler takes `@CurrentUser()` and calls `StockItemService.listFor(staffId, query)`, which asks `PermissionResolver.effectiveFor(staffId, clock.now())` (exported, `iam.module.ts:55`; same cache the guard uses) and returns `{ items, showCost }`; the controller's **list** mapper omits `averageCost` when `showCost` is false. `toResponse` for POST / PATCH / archive is unchanged (cost stays). Contract: `StockListItemSchema = InventoryItemSchema.extend({ averageCost: UnitCostSchema.nullable().optional(), sinceOpen })`, `InventoryItemListSchema = z.array(StockListItemSchema)`; `InventoryItemSchema` unchanged. Web reads an absent `averageCost` as "no cost", never as a value. No socket or CORS change (`stock.low` carries no cost). — Source: DR-048 *Decision* A1 · shape: Cowork proposal, confirmed by Field at Ready.
  - **P-3** `sinceOpen: { used, size } | null` on list items only: second raw SQL in `stock-item.sql.ts` for the listed ids (`inventory_item_id = ANY($1::uuid[])`), latest open with `undone_at IS NULL` by `DISTINCT ON (inventory_item_id) … ORDER BY opened_at DESC, id DESC`; `used = GREATEST(0, −Σ delta_quantity)` of that item's `usage` / `cancel` / `waste` rows with `created_at > opened_at` (the BRIEF-094 P-2 window, open-ended, floored like P-2), `size = container_size_snapshot`, both `::numeric(12,3)::text`; `LIMIT 500` (the list cap). No open, category C or no container → `null`. — Source: Field, in session, 2026-12-12 ("Add it to the list read") · window + floor: BRIEF-094 P-2.
  - **P-4** Openable row = active, category A or B, has a container, status not `out`; button only for holders of `inventory:open_container`. — Source: CD-17 `OpenPos.dc.html` note + `Screen.dc.html:471` (`canOpen: !r.out`).
  - **P-5** One helper `canOpenPath(pathname, can)` in `pos-routes.ts`; rules may list several codes (any of): `/pos/stock` exact → `['inventory:manage', 'inventory:open_container']`; `^/pos/stock/.+` → `inventory:manage` (covers ⑧'s deeper paths). `PosRail`, `RequirePermission`, `SettingsNav` and `firstAllowedPage` use the helper. — Source: Field, in session, 2026-12-12 ("By permission, one route") · helper: Cowork proposal, confirmed by Field at Ready.
  - **P-6** Layout by permission on one route: without `inventory:manage` → bar layout (P-12); with it → the BRIEF-099 list plus a "ภาชนะที่เปิดอยู่" column after คงเหลือ: bar text + button on openable rows, the P-12 texts on the others (never the word "หมด" on a category C row — `stock-items.spec.ts:84`). Column width / order inside the row: Builder's choice. — Source: Field, in session, 2026-12-12.
  - **P-7** Toasts (precedence `previous null` → first; `soldBeyond` → beyond; `overThreshold` → over; else normal). Numbers with thousands separators (board `fmt`), quantities trimmed, `pct` whole (half up). `{container}` = container name, `{unit}` = ml / ชิ้น / ที่. Toasts with "เลิกทำ" use `timeout: 5000`; the rest the default. HeroUI: success → `toast.success`, warning → `toast.warning`, info → `toast.info`, error → `toast.danger`.
    - first — success "เปิด {name} {container}ใหม่แล้ว", no body;
    - normal — success "เปิด {name} {container}ใหม่แล้ว", body "{container}ก่อนขายไป {used} / {size} {unit} · หาย {missing} {unit} ({pct}%) อยู่ในเกณฑ์";
    - over — warning "เปิด {name} {container}ใหม่ · หาย {pct}%", body "{container}ก่อนขายไป {used} / {size} {unit} · หาย {missing} {unit} เกินเกณฑ์ — เจ้าของจะเห็นใน ของหาย";
    - beyond — warning "{name} ขายเกิน 1 {container}", body "ขายไป {used} {unit} ตั้งแต่เปิดครั้งก่อน — อาจลืมกด เปิดของใหม่ · ไม่คิดเป็นของหาย · ครั้งหน้ากดทุกครั้งที่เปิด{container}";
    - undone — info "เลิกเปิด {name} {container}ใหม่แล้ว", body "กลับไปนับ{container}เดิม";
    - undo refused (409 / 403 / any undo error) — error "เลิกทำไม่ได้แล้ว", body "ถ้าเปิดผิด แจ้งผู้จัดการ";
    - open failed, network / 5xx — error "เปิดของใหม่ไม่สำเร็จ", body "ยังไม่ได้บันทึก — กดอีกครั้ง", action "ลองอีกครั้ง";
    - open refused, other 4xx — error "เปิดของใหม่ไม่สำเร็จ", body = the server message, no action; list refetched.
    The board's "เกินเกณฑ์ 10%" and "ระบบนับเป็น 2 ขวด" are not shown (the open result carries neither). — Source: `Screen.dc.html:557-563` · variants: Cowork proposal, confirmed by Field at Ready.
  - **P-8** Open flow: one `clientKey` per tap, held in a ref and reused only by that tap's "ลองอีกครั้ง"; the row's button is locked while its POST is in flight; on success the Toast and a refetch of the list; undo = `DELETE /inventory/opens/:id` → refetch. The list query key carries the cost bit (`["inventory", "items", { cost }]`), so a list fetched without cost never feeds a manager screen. — Source: ui.md CD-17 *Action table* (C7) + *Behaviour decisions* (undo 5 s) · cache key: Cowork proposal, confirmed by Field at Ready.
  - **P-9** Bar text in ภาชนะที่เปิดอยู่: `used = 0` → "{container}ใหม่ · ขายไป 0 / {size} {unit}"; `used ≤ size` → "ขายไป {used} / {size} {unit}"; `used > size` → the same + " · เกิน 1 {container}" in warning colour; bar width min(100 %, used ÷ size). `sinceOpen null` on an openable row → "ยังไม่เคยเปิด", no bar. — Source: `Screen.dc.html:466-470` · null text: Cowork proposal, confirmed by Field at Ready.
  - **P-10** Locked e2e edits (Field e2e-change — approved at Ready, in session, 2026-12-12), nothing else:
    - `app/frontend/e2e/pos-permissions.spec.ts:17` `toHaveCount(4)` → `toHaveCount(5)`;
    - `app/frontend/e2e/stock-items.spec.ts:59` title → "AC-3 owner and staff see สต็อก in the rail; staff gets the denied state on /pos/stock/new"; `:66` `.toHaveCount(0)` → `.toBeVisible()`; `:67` `page.goto("/pos/stock")` → `page.goto("/pos/stock/new")`;
    - `app/backend/test/inventory-items.e2e-spec.ts:288` title → "AC 13: Staff is refused on the 3 write routes; an unknown id is 404"; `:295` (the GET) removed; `:300-305` expected array 4 → 3 rows. (Staff GET = 200 without cost is asserted in the new spec, AC 1.)
  - **P-11** Mocks: `ROLE_CODES.staff` (not `STAFF_CODES`, so `menu_writer` is unchanged) gains `inventory:open_container` (mirrors `StockCore.ts:21-23`); `mocks/inventory.ts` list items get `sinceOpen` and omit `averageCost` for roles without `inventory:manage`; open / undo handlers with controls `openResult` (`first` · `normal` · `over` · `beyond`, values as §6 AC 10), `failOpenOnce` (`network` · a 4xx code), `undoFailOnce` (409 · 403), `sinceOpen` (item, value); writes logged. Every mock role holds one of the list codes, so the mock list has no 403. — Source: Cowork proposal, confirmed by Field at Ready.
  - **P-12** Bar layout (open·1): search field (as BRIEF-099), the hint line with the eye icon from `Screen.dc.html:181`, table "รายการสต็อก" (rowheader = name) with columns ชื่อ · คงเหลือ · ภาชนะที่เปิดอยู่ · (button); name cell: name + meta "{category} · {container} {size} {unit}" (board `:451`; no container → "{category} · {unit}"; C → "C · ไม่นับ"); คงเหลือ = BRIEF-099 stock display; rows ordered as the list; no chips, no tabs, no add / edit / archive. Texts for non-openable rows per AC 8 (board `:463, :468`). The just-opened row is highlighted (`accent-soft`) while its Toast shows. — Source: CD-17 board `open · POS` ·1 · omissions and no-container texts: Cowork proposal, confirmed by Field at Ready.

## 10. Dry Run — walk the build steps (before Ready)
Walked by a fresh agent (general-purpose subagent with only Rev 1 and the repo at `origin/main` `17e6864`, 2026-12-12) + BR-10 auth risk by a second fresh agent. Gaps and their resolution:

| Step | Touches | Needs → exists? | Would block / have to guess → resolved by |
|---|---|---|---|
| 0 | new specs + P-10 files | setup `stock-open.e2e-spec.ts:126-141` ✓ · `iam-guard` 403 shape `{ missing }` ✓ | `shift:manage` not a code (blocker) → **dropped (§2 Out, P-2)** · group helpers / no-group staff → **§6 `insertStaff(…, null)`** · void-before-made → **§6** · AC 5 had no row → **AC 5, probe** · AC 9 premise false on mocks → **control `sinceOpen`, AC 8** · exact P-10 lines → **P-10** |
| 1 | contracts | `QuantitySchema` ✓ | optional `averageCost` broke 3 web files → **code map** · `sinceOpen` on writes too? → **list-only schema (P-2, P-3)** |
| 2 | guard, decorator, coverage | `route-coverage.ts` not locked ✓ (BRIEF-053 feat) | empty any-of, both decorators, no guard spec → **P-1, AC 6, spec new** |
| 3 | items read + SQL | `PermissionResolver` exported ✓ · `IamModule` imported ✓ · service 3 → 4 injections (NEST-71) ✓ | caller source, where cost drops (`toResponse` is shared) → **P-2** · SQL shape, floor, tie-break → **P-3** |
| 4 | route rule, rail, mocks | `canAny` ✓ · `apiDelete` ✓ | `permissionForPath` consumers unmapped → **P-5 helper, code map** · `/pos/stock/<id>/…` fails open → **P-5 `.+`** · staff vs `menu_writer` codes → **P-11** |
| 5 | bar layout, toasts | toast with action precedent `OrderScreen.tsx:93-99` ✓ · default timeout 4 s | board elements (tabs, hint, headers, meta, texts, separators) → **P-12, P-9, P-7** · manager column → **P-6** · other 4xx / undo 403 → **AC 11, 12, P-7** · timeouts → **P-7** · cache across permissions → **P-8** · optimistic deviation → **§8** |
| 6 | design.md, proof | demo login `staff` ✓ (`demo-user.service.ts:37-39`) · jq paths ✓ | Gin "ขายไป 60" before any open was wrong → **§7 sequence** · 390 bar layout not drawn → **§2 Out, §7** |

BR-10 (SEC-1 … SEC-6): SEC-1 → P-1, P-2, AC 1–3, 5, 6 · SEC-2 → AC 11 (non-opener undo, server-scoped `container-undo.service.ts:56-58`) · SEC-3 → same resolver + cache as the guard (`permission-resolver.service.ts:57-59`); web cache key P-8 · SEC-4 → cost only on the list path (P-2), every other cost read stays `inventory:manage` / `purchasing:manage`, recipe read / `blockedBy` / open result carry no cost · SEC-5 → codes only in 403 / log · SEC-6 → no socket / CORS change. TX-1 / TX-5 → AC 12, P-8 + BRIEF-094 server idempotency.

**Builder's choice**
| Item | Bound |
|---|---|
| Component / hook split, file names | inside `app/frontend/src/app/pos/stock/`, the §4 files; FE-30 … FE-33 |
| Manager column width / position | P-6 |

Whole-brief checks:
| # | Check | `path:line` evidence | Result |
|---|---|---|---|
| A | Gate scripts in §5 exist | contracts / backend / frontend / mobile `package.json` | pass |
| B | Depends-on merged · overlap | BRIEF-094 (`ca2938d`), BRIEF-099 (`17e6864`) merged. BRIEF-101 in flight: overlap `docs/api/openapi.json` only | pass |
| C | Design snapshot vs frontend | CD-17 snapshot present; no CD-17 screen on `main` yet | pass |
| D | Run proof + screenshots feasible | demo staff login; ports 3011 / 3010; CORS `configure-app.ts:58-72`; Playwright on mocks | pass |
| E | Read list sections exist | DR-048 `:24, :54-59` · ui.md `:109, :120, :141-142, :156, :197` · BRIEF-094 / 099 §9 · rule IDs · L-002 / L-003 | pass |

Follow-ups for Cowork (docs branch, not this brief): `design.md` *Slices* ⑦ text drops "adjust" and ⑧ gains it; DR-048 Locks folded into design P2 (GET read rule, `sinceOpen`). `Reviewed: subagent · general-purpose · BR gaps 18 closed · 2026-12-12` (+ `BR-10 risk: subagent · 12`). The builder walks again at `execute` §1b.

## 11. Build steps (ordered steps · inside → out · 1 step = 1 commit · stop after 2 failed fixes)
| # | Step | Done when |
|---|---|---|
| 0 | Write the backend e2e + Playwright spec from §6 and the P-10 edits; run red; commit the lock with `Approved-by: Field (e2e-change)`. | red output in handoff; lock pushed |
| 1 | Contracts: `StockListItemSchema` (`averageCost` optional, `sinceOpen`) + tests; web files read absent cost | contracts green; frontend + mobile typecheck green |
| 2 | Backend: `@RequireAnyPermission` + guard + `permissions.guard.spec.ts` + `route-coverage.ts` + probe | AC 5, 6 green; `iam-guard` e2e green |
| 3 | Backend: list by permission + `sinceOpen` SQL; openapi | AC 1–4 green |
| 4 | Web: `canOpenPath` + rail + RequirePermission + SettingsNav; API open / undo; mocks (P-11) | unit green; AC 7 rail case green |
| 5 | Web: bar layout + manager column + open / undo / Toasts | AC 7–13 green; full frontend suites green |
| 6 | Gates (§5) + run proof (§7) + screenshots + `design.md` *Slices* ⑦ status `built — BRIEF-102` | all green, proof recorded |

## Changelog
| Rev | Date | Change |
|---|---|---|
| 1 | 2026-12-12 | Initial draft (Cowork). Field in session: one brief, oversize (DR-048 A1 + ⑦ web); add `sinceOpen` to the list read; adjust moves to ⑧; one `/pos/stock` route, layout by permission. |
| 2 | 2026-12-12 | Dry Run (fresh agent, 18 gaps) + BR-10 auth agent (12) closed: `shift:manage` dropped (no such code); guard rules + unit spec + probe; cost dropped on the list path only, list-only `StockListItemSchema`; `sinceOpen` SQL shape + floor; `canOpenPath` helper for all route consumers; bar layout texts (P-12), toast variants incl. other 4xx and undo 403, 5 s timeouts, cache key by cost; exact P-10 lines; §6 fixtures and §7 sequence fixed. |
| 3 | 2026-12-12 | Ready — Field, in session. Approves the P-10 e2e-changes and confirms the Cowork proposals marked "confirmed by Field at Ready" (P-1, P-2, P-5, P-6, P-7, P-8, P-9, P-11, P-12). |
