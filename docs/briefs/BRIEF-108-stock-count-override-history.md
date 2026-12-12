# BRIEF-108 — Owner counts stock blind, reviews "ยังมีของ" claims and reads stock history on the POS (stock slice ⑧b + ⑧c)

| | |
|---|---|
| **Owner** | Field · **Implementer** kj (Claude Code) · **Auditor** Cowork |
| **Type** | Feature |
| **Link** | `Feature: stock` → [requirements](../features/stock/requirements.md) · [design](../features/stock/design.md) *Slices* ⑧ (last two of 3 — Field, in session, 2026-12-12: "All of ⑧", one big brief) · [ui](../features/stock/ui.md) CD-17 `override`, `count · 1280`, `history`, `phone · 390` |
| **Status** | Ready · **Revision** 4 |
| **Depends on** | BRIEF-090 (overrides created), BRIEF-094 (history API, open resolution), BRIEF-096 (count API, count resolution), BRIEF-106 (stock tabs, loss sub-tab) — all merged (`origin/main` `13bd945`) · **Unblocks** ⑨ (needs the G2 design first) |
| **Sections on** | `e2e` `runproof` `ui` `guard` |
| **UI** | screens (CD-17 rev 2, approved 2026-11-15, snapshot `design-source/CD-17/`) |
| **Run with** | build: strongest / high · audit: strongest / high |
| **Flags** | none hard · **owner-accepted oversize** — 2 surfaces (2 override endpoints + web), 3 flows (count · claims · history) (Field, in session, 2026-12-12: "make it big brief") |

## 1. Goal
After closing, the owner or manager opens สต็อก › นับสต็อก / ของหาย and finds three more sub-tabs next to ของหาย:
- **นับสต็อก:** a blind count sheet. They type what is on the shelf, never seeing the system number. They save a draft and continue later. On submit the system shows the variance per item in ฿, and one confirm sets stock to the count.
- **ยังมีของ:** every time the bar overrode an automatic "หมด", with what the system had, what the bar claimed and whether the next open or count proved it. The owner marks each one ตรวจแล้ว, with a note.
- **ประวัติ:** every stock movement, newest first, filterable by item and type.

Requirements: R5 (claims), R8 (count), R6 (history).

## 2. Scope
**In:**
- **Backend:** `GET /inventory/overrides` and `POST /inventory/overrides/:id/check` (design P2 — contract C3, approved 2026-11-22; shape P-1, P-2).
- **Web:**
  - sub-tabs ของหาย · ยังมีของ · นับสต็อก · ประวัติ (P-3);
  - `/pos/stock/overrides`: `override` ·1–3 (P-4, P-5);
  - `/pos/stock/count`: `count · 1280` ·1–5 and `phone · 390` count draft and variance (P-6 … P-8);
  - `/pos/stock/history`: `history` ·1–2 (P-9).
- **Locked e2e:** one line in `stock-loss.spec.ts` for the new sub-tabs (P-11, Field e2e-change).

**Out:**
- the "ยังมีของ" button on POS order entry, staff and guest QR (⑨ — G2 not drawn);
- the threshold settings link (S4) and the จัดซื้อ tab;
- auto-save of the count draft — the board's "บันทึกร่างอัตโนมัติ"; here the draft is saved by a button (P-6);
- highlighting fresh history rows after a confirm (J2·4 tint);
- "แก้ยอดนับ" on the variance (§11 Q1) · history "คงเหลือหลัง" (Q2) · claim rows and the ยังมีของ chip in history (Q3) · a cursor on the override list (Q5) · BRIEF-106 audit risk #1 (390 tile values — waits for the shell backlog, Q4).

## 3. Acceptance Criteria
| AC | When | Then |
|---|---|---|
| 1 | Manager `GET /inventory/overrides` (all · `?status=unmet`); Staff calls it | rows per P-1 newest first, at most 200, with item name, staff names, resolver and time, `unmetValue`; the filter returns only that status · 403 `FORBIDDEN` |
| 2 | Manager `POST /inventory/overrides/:id/check { note }` · again with another note · unknown id · note over 500 chars · Staff | 200, the row with `checkedBy` / `checkedAt` / `checkNote` set · 200, the stored row unchanged · 404 `NOT_FOUND` · 400 `VALIDATION_ERROR` · 403 |
| 3 | Manager opens each of `/pos/stock/loss`, `/overrides`, `/count`, `/history`; Staff opens the last three | the sub-tab row "ของหาย · ยังมีของ (n) · นับสต็อก · ประวัติ" with the right one selected (P-3), also while the page loads (Q4) · "ไม่มีสิทธิ์" |
| 4 | The ยังมีของ list loads | intro line, rows per P-4 (claim, status Badge with a word, result text, ตรวจแล้ว button or "ตรวจแล้ว · {name} {date}") (`override` ·1) · loading skeleton · empty copy (·3) · error + ลองอีกครั้ง |
| 5 | ตรวจแล้ว on a row: with note · network failure · 404 | dialog per P-5 (·2); one POST `{ note }`; Toast "ตรวจแล้ว"; the row and the sub-tab count update · Toast error, dialog kept · Toast "ไม่พบรายการนี้", list refetched, dialog closed |
| 6 | นับสต็อก with no current count · with a draft | every countable item (P-6), blind banner, "ส่งยอดนับ" disabled until a value is typed (`count · 1280` ·1) · the draft's values in the inputs, progress "กรอกแล้ว n / m" (·2); "บันทึกร่าง" → one PUT with the sheet lines (P-6) and Toast "บันทึกร่างแล้ว"; loading skeleton and error + ลองอีกครั้ง (shared loss·2 / ·4) |
| 7 | เศษ ≥ the container size · a non-number | field error under that input; on "ส่งยอดนับ" the danger Alert "แก้ n จุดก่อนส่ง · ยังไม่ได้นับ m รายการ" (P-7) and no request (·3) |
| 8 | "ส่งยอดนับ" with 3 of 4 typed · the server refuses (400) · network failure | PUT then POST submit; the variance table per P-8 (·4); a page reload shows the same variance (GET current) · the server message in the danger Alert, sheet kept · Toast error, sheet kept |
| 9 | "ยืนยันปรับยอด k รายการ" · network failure | button "กำลังปรับยอด…" locked (·5); one POST confirm; Toast "ปรับยอดตามนับแล้ว" (P-8); lands on ประวัติ · Toast error, variance kept |
| 10 | ประวัติ loads · type chip · item search · "โหลดเพิ่ม" | rows per P-9 (`history` ·1) · the captured GET has `type=` · picking an item sends `itemId=` (·2) · the next GET carries `cursor=nextCursor`, rows append; loading, empty and error states |
| 11 | 390 × 844 | count sheet and variance as cards (`phone · 390` count draft, variance); the sub-tab row scrolls sideways and keeps all four tabs; override and history readable (cards) |
| 12 | Full backend and frontend suites | green, with the P-11 edit |

## 4. Code map
| File | Owns |
|---|---|
| `app/packages/contracts/src/schemas/stock.ts` · `stock.test.ts` | `StockOverrideQuerySchema`, `StockOverrideRowSchema`, `StockOverrideRowListSchema`, `CheckStockOverrideSchema` (P-1, P-2) |
| `app/backend/src/modules/inventory/` — `application/stock-override-review.service.ts` (+ spec) · `domain/ports/stock-override-review.repository.port.ts` · `infrastructure/persistence/stock-override-review.sql.ts` · `…typeorm-repository.ts` · `infrastructure/http/stock-override-review.controller.ts` · `inventory.module.ts` (register) | list + check (P-1, P-2). Names inside these bounds are the builder's |
| `app/backend/scripts/create-openapi-document.ts` | register the new controller + service stub (as `:47-53, :133, :149, :181-189`) |
| `docs/api/openapi.json` | regenerate |
| `app/backend/test/stock-override-review.e2e-spec.ts` (new) | AC 1–2 |
| `app/frontend/src/lib/api/inventory.ts` | overrides, check, count current / put / submit / confirm, transactions page |
| `app/frontend/src/lib/stock/` | count and variance maths (P-7, P-8) + tests |
| `app/frontend/src/app/pos/stock/` — `loss/_components/LossSubTabs.tsx` → moved to `_components/StockSubTabs.tsx` (callers re-pointed), `loss/page.tsx` (Q4), `overrides/`, `count/`, `history/` (pages, `_components/`, `_hooks/`, `_lib/`) | P-3 … P-9 |
| `app/frontend/src/mocks/inventory.ts` (+ test) | overrides, count, transactions handlers + controls (P-10) |
| `app/frontend/e2e/stock-overrides.spec.ts` · `stock-count-sheet.spec.ts` · `stock-history.spec.ts` (new) · `e2e/stock-loss.spec.ts:97` (P-11) | AC 3–11 |
| `docs/features/stock/design.md` | last step: *Slices* row ⑧ status `built — BRIEF-106, BRIEF-108` only |

## Read list
| File | Section / rows | Why |
|---|---|---|
| `docs/features/stock/ui.md` | CD-17 *Screens (boards)* `override`, `count · 1280`, `history`, `phone · 390` · *Screen × State matrix* Override, Count, History columns · *Action table* rows "override — list / check", "count draft / submit / confirm", "history" · *Behaviour decisions* (Count, Override) · R3-3 | the screens |
| `docs/features/stock/design-source/CD-17/project/` | `Override.dc.html`, `Count.dc.html`, `History.dc.html`, `Phone.dc.html` · `Screen.dc.html` override (`:203-222`), count (`:224-294`), history (`:296-316`), dialog (`:353-361`), data V (`:477-487`), CR / C (`:489-521`), HT / H0 / H (`:523-541`), `TOASTS.history` (`:566`), sub-tabs (`:583-587`) | what to build |
| `docs/features/stock/design.md` | P1 `stock_override` row · P2 *Override*, *Count*, *History* | the data — the count claim formula in P3 / ui.md is stale; the rule is BRIEF-096 P-5 (`count-math.ts:28-51`) |
| `docs/briefs/BRIEF-096-stock-count.md` | §9 P-1 … P-5 | count API (no discard, 409 rules) |
| `docs/briefs/BRIEF-094-stock-open-loss-adjust.md` | §9 P-9 (history page) | cursor |
| `docs/briefs/BRIEF-106-stock-loss-screens.md` | §9 P-2, P-6 (dates), P-9 (mocks) · `docs/handoffs/BRIEF-106.md` *Questions* (native radios, URL race) | patterns to repeat |
| `docs/rules/frontend.md` · `backend.md` | FE-06, FE-20 … FE-23, FE-30 … FE-33 · NEST-44, NEST-71 | limits |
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
Backend e2e on its own test DB (`PGDATABASE_TEST=bar_test_brief108`) when another worktree runs e2e; keep the default Redis. A red file this branch does not touch is re-run alone and recorded (BRIEF-106 *Gates*); CI on S is the clean full run.

## 6. Acceptance test plan  *(e2e)*
Step 0: write these and the P-11 edit, run red, commit as `test(BRIEF-108): acceptance (red)` + `Approved-by: Field (e2e-change)`. **Every setup call asserts its 2xx** (L-003).

**Backend** `test/stock-override-review.e2e-spec.ts`. Setup and helpers as `test/stock-count.e2e-spec.ts` (Owner first, then a Manager and a Staff session; `seedVenue`, `seedMenu`; `stockItem()`, `createItem`, `putRecipe`, `override`, `adjust`, `putCount` / `submit` / `confirm`, `countAndConfirmOne`). Fixture:
The helpers are closures inside that spec's `describe`, so the new spec copies the ones it needs (`stockItem` `:58`, `createItem` `:644`, `putRecipe` `:661`, `override` `:677`, `countAndConfirmOne` `:610`). Items start at 0 on hand (no opening), so a claim creates a row.
- K1 on `beer` [K1 10], `average_cost` set to `1.5000` by SQL as `:524`, claim 300, counted 150 → `unmet`, `unmetQty "150.000"` (min(300, max(0, 0 − 0 + 300 − 150))), `unmetValue "225.00"`;
- K2 on `singha` [K2 10], claim 300, counted 300 → `met`;
- K3 on `leo` [K3 10], claim without a qty, no count → `open`, `unmetValue null`.

| AC | Given | When | Then |
|---|---|---|---|
| 1 | K1 · K2 · K3 | `GET /api/inventory/overrides` · `?status=unmet` · Staff | 3 rows, newest first: K3 `open` (`resolvedByType null`, `claimedQty null`), K2 `met` `resolvedByType "count"`, K1 `unmet`, `unmetQty` and `unmetValue = unmetQty × averageCost` (2 dp); each `itemName`, `unit`, `staff.displayName`, `resolvedAt` (count's `confirmedAt`) · only K1 · 403 · a non-uuid id on check → 404 `NOT_FOUND` |
| 2 | K1 | check `{ note: "ถังรั่ว" }` · again `{ note: "x" }` · random uuid · 501-char note · Staff | 200 `checkedBy.staffId` = manager, `checkedAt` set, `checkNote "ถังรั่ว"` · 200 same `checkedAt`, note still "ถังรั่ว" · 404 · 400 · 403; `GET` shows K1 checked |

**Web** (Playwright on MSW mocks, 1280×1000 unless stated; role via `sessionStorage` `pos-mock-role`; GETs captured with `page.on("request")` as `reports.spec.ts:4-8`; writes and controls through `window.__posMock`; screenshots with `reducedMotion: "reduce"`, proof frames after the state settles). Mock data (P-10) uses the existing seed items only. Tab locators use `exact: true` ("นับสต็อก" is also inside "นับสต็อก / ของหาย").

| AC | Given | When | Then |
|---|---|---|---|
| 3 | owner · staff | each of the 4 routes | sub-tab texts, `aria-selected` on the current one, URL · "ไม่มีสิทธิ์" |
| 4 | owner · overrides delayed · empty · 500 | `/pos/stock/overrides` | row texts per P-4 from the P-10 mock values · skeleton · empty copy · error + retry |
| 5 | owner; `failCheckOnce: network` · `checkMissing` | check Gin's row with a note | write log `{ note }`; row "ตรวจแล้ว · …"; sub-tab "ยังมีของ (n − 1)" · Toast error, dialog open · Toast "ไม่พบรายการนี้" |
| 6 | owner; no current · a draft (Jameson 1 ขวด + 200) · `countMode: delay` · `error` | `/pos/stock/count` | 4 rows (Gin, Jameson, Syrup, ปีกไก่ — no มะนาว (C), no Bulleit (archived)); banner; primary disabled · inputs "1" / "200"; "กรอกแล้ว 1 / 4"; "บันทึกร่าง" → PUT body per P-6 · skeleton · error + retry |
| 7 | owner | Jameson เศษ 800 · "abc" | "น้อยกว่า 700 ml" · "กรอกเป็นตัวเลข"; Alert text; no PUT / submit in the log |
| 8 | owner; `submitRefuse` · `failSubmitOnce: network` | type 3 rows, ส่งยอดนับ | PUT then submit in the log; variance texts per P-8 from the mock (incl. total and the button label); reload → variance · Alert with the server message · Toast error |
| 9 | owner; `failConfirmOnce: network` | ยืนยันปรับยอด | pending label; Toast texts; URL `/pos/stock/history` · Toast error, variance kept |
| 10 | owner | `/pos/stock/history`; chip ปรับยอด; pick Jameson; โหลดเพิ่ม | row texts per P-9; GET queries `type=adjustment`, `itemId=<jameson>`, `cursor=<mock nextCursor>`; loading (`historyMode: delay`), empty and error |
| 11 | owner at 390×844 | count draft, variance, overrides, history | cards; the four sub-tabs reachable |
| 12 | — | full suites | green |

All AC 1–11 cases fail red before the build (no override list / check route; no pages).

## 7. Run proof  *(runproof)*
As BRIEF-106 §7: throwaway DB `bar_proof_108`, `migration:run`, `seed:venue`, `seed:menu`, API `start:dev` with demo login, health polled, web `pnpm dev` against the API (mocks off).

Through the API:
1. Owner adds "Gin" (A, ml, ขวด 700, opening 700 @ 1.0000, `auto86Enabled: true`).
2. เนโกรนี ปกติ recipe = Gin 30 (`PUT /api/menu/variants/:id/ingredients`).
3. One order of 24 × เนโกรนี ปกติ → on-hand −20.
4. Staff (`demo-login` role `staff`) `POST /api/inventory/overrides { menuItemId: <เนโกรนี>, claimedQty: "300" }` → one row, `systemQty "-20.000"`.

In the browser (owner):
1. นับสต็อก → Gin 0 ขวด + 100 ml → ส่งยอดนับ → variance shows Gin นับ 0 ขวด + 100 ml, ระบบ −20 ml, ต่าง +120 ml (no % — system ≤ 0, P-8), +฿120.00.
2. Confirm → ประวัติ shows the นับ row +120 ml.
3. ยังมีของ → Gin "ไม่ตรง", ขาด 200 ml, ฿200.00 → ตรวจแล้ว with a note.
```bash
curl -s -c /tmp/o -H 'content-type: application/json' -d '{"role":"owner"}' localhost:3011/api/auth/demo-login
curl -s -b /tmp/o 'localhost:3011/api/inventory/overrides' | jq '.data.items[0] | {itemName, status, unmetQty, unmetValue, resolvedByType, checkNote}'
curl -s -b /tmp/o 'localhost:3011/api/inventory/transactions?type=count' | jq '.data.items[0] | {itemName, txType, deltaQuantity}'
curl -s -b /tmp/o 'localhost:3011/api/inventory/items?q=gin' | jq -r '.data[0].quantityOnHand'
```
Expected:
- override: `status "unmet"`, `unmetQty "200.000"` (BRIEF-096 P-5: min(C, max(0, S − O + C − N)) = min(300, max(0, −20 + 20 + 300 − 100))), `unmetValue "200.00"`, `resolvedByType "count"`, the note;
- count row: `deltaQuantity "120.000"`;
- on-hand: `100.000`.

Record raw output if a path returns `null`. Screenshots: one per screen AC from the e2e runs, plus 3 live shots (variance, history, the checked claim).

## 8. UI  *(ui)*
`screens` — CD-17 rev 2 `override` ·1–3, `count · 1280` ·1–5, `history` ·1–2, `phone · 390` (count draft, variance). HeroUI v3 + DS tokens; copy from `Screen.dc.html` except where P-items say otherwise; claim results per R3-3 (never "รับของ"). Status is never colour only (every Badge has a word). Signed numbers use U+2212 "−" and "+" with thousands separators ("−1,200 ml", "+฿120.00"), through one new signed formatter in `lib/stock` (`formatStock` writes ASCII "-" and no separators — not reused for signed values).

Board deviations decided here:
- denied = the shared `RequirePermission` screen;
- no auto-save (P-6);
- no fresh-row tint in history;
- no "แก้ยอดนับ" on the variance (Q1) · no "คงเหลือหลัง" column (Q2) · no claim rows or ยังมีของ chip in history (Q3).

Radios, if any, are native inside their labels (BRIEF-106 handoff *Questions*). The dialog is the `alertdialog` pattern of the board (`:353-361`). Toasts use the shared `toast` helper.

## 9. Guard — unlocks and pre-decided items  *(guard)*
- **Unlocked protected files:** `docs/api/openapi.json` (regenerated) · locked e2e: the exact P-11 edit only, in the lock commit with `Approved-by: Field (e2e-change)`. Nothing else.
- **Pre-decided:**
  - **P-1** `GET /inventory/overrides?status=open|met|unmet` (`inventory:manage`, `StockOverrideQuerySchema`: status optional, enum).
    - Answer `{ items: StockOverrideRow[] }`, newest first (`created_at desc, id desc`), `LIMIT 200` (NEST-44).
    - Row fields:
      - `id`, `inventoryItemId`, `itemName`, `unit`, `containerName`, `containerSize`;
      - `menuItemId`, `staff` (`StockStaffSchema`), `createdAt`;
      - `systemQty`, `claimedQty` (nullable), `status`, `unmetQty` (nullable);
      - `unmetValue` — `ROUND(unmet_qty × average_cost, 2)` as `MoneySchema`, null when `unmet_qty` is null;
      - `resolvedByType` (nullable);
      - `resolvedAt` — the resolving open's `opened_at` or the count's `confirmed_at`; null while open;
      - `clearedAt`;
      - `checkedBy` (`StockStaffSchema`, nullable), `checkedAt`, `checkNote`.
    - Names come through `StaffNamesService`, as the count service does.
    - `unmetValue`: a null `average_cost` counts 0 → `"0.00"` (the rule of `count-math.ts:16-18`).
    - One SQL query joining `inventory_item`, `container_open` (`opened_at`), `stock_count` (`confirmed_at`) — no menu join (no cross-module read).
    - The cap is accepted (§11 Q5): no cursor; the newest 200.

    — Source: design P1 `stock_override`, P2 *Override* (C3, Field 2026-11-22) · fields: Cowork proposal, confirmed by Field at Ready.
  - **P-2** `POST /inventory/overrides/:id/check { note? }` (`CheckStockOverrideSchema`, note = the existing `NoteInputSchema` rule, trimmed, ≤ 500, empty → null), `inventory:manage`, 200, answers the P-1 row.
    - Body: a blank note is sent as `{}`. Path id parsed as the counts controller does (`requireUuid`, `stock-counts.controller.ts:89`: non-uuid → 404 `NOT_FOUND`). 404 message "ไม่พบรายการนี้".
    - In one transaction: lock the row `FOR UPDATE` → unknown 404 `NOT_FOUND` → already checked → return it unchanged (idempotent, design P2 "check is idempotent") → set `checked_by` = caller, `checked_at = now()`, `check_note` → `save()`.
    - `stock_override` has no audit columns (BRIEF-090 P-13), so no `AuditSubscriber` change.
    - The controller lives in `inventory/` (route prefix `inventory/overrides`, like `order/…/stock-overrides.controller.ts:18`, which keeps `POST /`).

    — Source: design P2 · lock + idempotency: Cowork proposal, confirmed by Field at Ready.
  - **P-3** Sub-tabs under "นับสต็อก / ของหาย" (tablist name unchanged): "ของหาย" `/pos/stock/loss` · "ยังมีของ (n)" `/pos/stock/overrides` · "นับสต็อก" `/pos/stock/count` · "ประวัติ" `/pos/stock/history`.
    - n = rows with `checkedAt` null from `GET /inventory/overrides` (shared query key). While loading or with no unchecked row, the tab reads "ยังมีของ".
    - At 390 the row scrolls sideways.
    - Loading (Q4, BRIEF-106 audit risk #2): every `/pos/stock/{loss,overrides,count,history}` page's `Suspense` fallback renders `StockTabs` + `StockSubTabs` above its skeleton, so the tabs never pop in.
    - One shared component `app/pos/stock/_components/StockSubTabs.tsx` (`current` prop); the new screens pass `current` to `StockTabs` as `"loss"`.
    - Routes are already gated by `^/pos/stock/.+` (BRIEF-102 P-5).

    — Source: board `Screen.dc.html:583-587`.
  - **P-4** Override list: intro line (`:205`) with R3-3 wording "พนักงานกด ยังมีของ ตอนระบบปิดขายเพราะยอดเป็น 0 · ระบบตามดูจากการเปิดของใหม่หรือการนับครั้งถัดไป · ไม่ตรง = รวมใน ของหาย". Columns รายการ · ใคร · เมื่อ · ระบบ → บอกว่ามี · ผลตรวจ · (action):
    - ใคร · เมื่อ: `staff.displayName` (null → "—") over "8 พ.ย. 18:05" (`formatShortDate` + `HH:mm`, Bangkok);
    - claim: "{system} → อีก {claimed}" in the stock display (`formatStock`-style containers, BRIEF-099 P-6); claimed null → "{system} → ไม่ระบุจำนวน";
    - Badge: `open` "รอตรวจ" (warning) · `met` "ตรงแล้ว" (success) · `unmet` "ไม่ตรง" (danger);
    - result:
      - open → "รอเปิดของใหม่ หรือนับครั้งถัดไป";
      - met → "{เปิดของใหม่ | นับสต็อก} {d MMM}";
      - unmet → "{เปิดของใหม่ | นับสต็อก} {d MMM} · ขาด {unmet} · ฿{unmetValue} (รวมในของหาย)";
    - action: unchecked → button "ตรวจแล้ว"; checked → "ตรวจแล้ว · {checkedBy.displayName} {d MMM}".

    Empty: "ไม่มีรายการ ยังมีของ" + "ยังไม่มีใครกด ยังมีของ — ยอดในระบบตรงกับที่บาร์เห็น". Loading = the loss skeleton; error + ลองอีกครั้ง as `LossError`.

    — Source: board `:203-222, :477-487` · R3-3 · texts: Cowork proposal, confirmed by Field at Ready.
  - **P-5** Check dialog (`alertdialog`):
    - title "ตรวจแล้ว · {itemName}";
    - body "{who} บอกว่ายังมี {claimed or "—"}", then:
      - unmet → " · ขาด {unmet} (฿{unmetValue}) ยังนับรวมใน ของหาย";
      - met → " · ตรงแล้ว";
      - open → " · ยังรอเปิดของใหม่หรือนับครั้งถัดไป";
    - textarea "บันทึกผลตรวจ (ไม่บังคับ)" (≤ 500, error "หมายเหตุยาวเกิน 500 ตัวอักษร");
    - buttons ยกเลิก / ตรวจแล้ว (pending "กำลังบันทึก…", locked).

    Results:
    - success: Toast "ตรวจแล้ว" body "{itemName}", dialog closes, the list refetches;
    - 404: Toast error "ไม่พบรายการนี้" body "รายการอาจถูกลบไปแล้ว", list refetched, dialog closes;
    - other 4xx: server message under the textarea;
    - network / 5xx: Toast error "บันทึกไม่สำเร็จ" body "ยังไม่ได้บันทึก — กดอีกครั้ง", dialog kept.

    — Source: board `:353-361` · texts: Cowork proposal, confirmed by Field at Ready.
  - **P-6** Count sheet (`GET /inventory/counts/current` → `null` | draft | submitted).
    - Rows: every countable item = active, category A or B, from the stock list (`["inventory","items",{cost:true}]`), by name. Draft values fill their rows; a draft line whose item is no longer countable is left out of the sheet and the next PUT.
    - Header: "นับสต็อก · รอบ {d MMM}" (business today, `lib/utils/business-date.ts`); Badge "กรอกแล้ว {filled} / {rows}" (success when all filled); hint:
      - no current → "เริ่มรอบใหม่";
      - draft → "ร่างของ {countedBy.displayName} · ทำต่อภายหลังได้";
      - after a save in this session → "บันทึกร่างแล้ว {HH:mm} · ทำต่อภายหลังได้".
    - Blind banner verbatim (`:234`). Columns รายการ ("{name}" over "{A · นับแม่น | B · คร่าว ๆ}") · ภาชนะ ("{container} {size} {unit}" or "—") · นับได้ (containers, suffix the container name) · เศษที่เปิดอยู่ (base, suffix the unit) · done icon. Items without a container: one base input under นับได้, เศษ "—".
    - Value: `counted = c × size + r`; both blank → blank (`null`); one blank → 0.
    - Footer note "ยังไม่เห็นยอดในระบบจนกว่าจะส่ง"; secondary "บันทึกร่าง", primary "ส่งยอดนับ" (disabled while nothing is typed).
    - "บันทึกร่าง": `PUT /inventory/counts/current` with every sheet row (typed → `countedQty`, blank → `null`), Toast "บันทึกร่างแล้ว".
    - Network / 5xx: Toast error "บันทึกร่างไม่สำเร็จ" "ยังไม่ได้บันทึก — กดอีกครั้ง".
    - 409 (submitted elsewhere): refetch current and show its variance.
    - "บันทึกร่าง" disabled while nothing is typed. Loading (GET current or the stock list) = the loss skeleton; an error = `LossError` "โหลดการนับไม่สำเร็จ" + ลองอีกครั้ง.

    — Source: board `:224-258, :489-521` · BRIEF-096 P-1 · row set + hint: Cowork proposal, confirmed by Field at Ready.
  - **P-7** Count validation (client, before any request): each input a number ≥ 0 with ≤ 3 decimals (BRIEF-099 P-6 rule) else "กรอกเป็นตัวเลข"; เศษ < size else "น้อยกว่า {size} {unit}".
    - On ส่งยอดนับ with errors: danger Alert "แก้ {errors} จุดก่อนส่ง · ยังไม่ได้นับ {blank} รายการ", body "{first error, e.g. เศษ Jameson ต้องน้อยกว่า 700 ml} · รายการที่ไม่กรอก = ข้าม ไม่ปรับยอดรายการนั้น"; no request.
    - Without errors, blanks are allowed (skipped by the server).

    — Source: board `:503` (·3).
  - **P-8** Submit and variance:
    - Submit: PUT (as P-6) then `POST /inventory/counts/current/submit`. Server 400 → its message in the danger Alert, sheet kept; network / 5xx → Toast error "ส่งยอดนับไม่สำเร็จ" "ยังไม่ได้ส่ง — กดอีกครั้ง".
    - Variance screen:
      - Badge "ส่งแล้ว {lines} รายการ"; info Alert "ยอดในระบบ ณ เวลาส่ง {HH:mm of submittedAt}", body verbatim (`:503`);
      - table รายการ · นับได้ · ในระบบ · ต่าง · มูลค่า, quantities in containers + เศษ ("3 ขวด + 300 ml"; negative system "−20 ml");
      - ต่าง: 0 → "ตรง"; else "{±diff} {unit} · {±pct}%", pct = |diff| ÷ system whole, half up, with the diff's sign, left out when system ≤ 0;
      - มูลค่า: "0.00" → "—", else signed "−฿133.71" / "+฿120.00", danger colour when negative;
      - footer "รวม {k} รายการที่ต่าง" and `totalDifferenceValue` signed (k = lines with difference ≠ 0);
      - note "ยืนยัน = บันทึกการนับ 1 รายการต่อสินค้า (แก้ภายหลังด้วย ปรับยอด)";
      - no secondary button (Q1); primary "ยืนยันปรับยอด {k} รายการ" (k = 0 → "ยืนยันการนับ"), pending "กำลังปรับยอด…".
    - Confirm `POST /inventory/counts/:id/confirm`:
      - success → Toast "ปรับยอดตามนับแล้ว" body "{applied} รายการ · {±฿total} · นับขาดรวมใน ของหาย" (`:566`), invalidate items, loss, overrides, current, transactions; then route to `/pos/stock/history`;
      - network / 5xx → Toast error "ปรับยอดไม่สำเร็จ" "ยังไม่ได้ปรับยอด — กดอีกครั้ง", variance kept;
      - 404 / 409 → refetch current (a confirmed count reads `null` → the empty sheet).
    - Submit 404 (no current) → refetch current. A variance line keeps its container display from the stock list; an item missing there (archived) shows base units.

    — Source: board `:260-294, :500-521, :503, :566` · BRIEF-096 P-4, P-5 · formats: Cowork proposal, confirmed by Field at Ready.
  - **P-9** History (`GET /inventory/transactions`, 50 a page, `useInfiniteQuery`, "โหลดเพิ่ม" while `nextCursor`):
    - Search: a combobox "ค้นหารายการสต็อก" over the stock list names (trimmed, substring, case-insensitive; Escape clears the query only). Picking an item sets `itemId`; clearing removes it.
    - Type chips, single-select: ทั้งหมด · ขาย `usage` · รับของ `purchase` · เปิดของใหม่ `loss` · ปรับยอด `adjustment` · นับ `count`. URL `?itemId&type`.
    - Columns (5) เวลา ("d MMM HH:mm") · รายการ · ประเภท (Badge with a word: usage ขาย · purchase รับของ · loss เปิดของใหม่ · adjustment ปรับยอด · count นับ · opening ยอดเริ่มต้น · cancel คืนสต็อก · waste ของเสีย) · จำนวน (signed, in containers + เศษ; "+" green, "−" body) · โดย · อ้างอิง.
    - 390: overrides and history as cards with the table's fields, name first (not drawn — Builder's choice inside that bound).
    - One column "โดย · อ้างอิง" as the board: `createdBy.displayName` (null → "—") over the reference, by `referenceType`:
      - `order_item` → "ออเดอร์";
      - `container_open` → "เปิดของใหม่";
      - `manual` → the reason label (shared REASONS, `loss/_lib/reasons.ts`) + " · {note}" when a note;
      - `stock_count` → "นับสต็อก";
      - `stock_receipt` → "รับของ";
      - null (opening) or anything else → "—".
    - States: loading skeleton · empty "ไม่มีรายการ" + "ยังไม่มีการเคลื่อนไหวของสต็อกในตัวกรองนี้" · error + retry.

    — Source: board `:296-316, :523-541` · contract `InventoryTransactionQuerySchema` · labels for types the board lacks + ref text: Cowork proposal, confirmed by Field at Ready.
  - **P-10** Mocks (`mocks/inventory.ts`), on the existing seed items only (BRIEF-099 / 106 counts hold). The loss seed (`:137-178`) is not changed.
    - Overrides list (its own array; Jameson's row is the existing loss-detail override `f0…01`, same values):
      - Jameson — staff "ต้น", `createdAt` hoursAgo(30), system `0.000`, claim `100.000`, `unmet` `30.000`, `unmetValue "45.00"`, `container_open`, `resolvedAt` hoursAgo(20), unchecked;
      - Gin — staff "Beam", hoursAgo(5), system `0.000`, claim `300.000`, `open`, unchecked;
      - ปีกไก่ — staff "ต้น", hoursAgo(72), system `0.000`, claim `6.000`, `met`, `count`, `resolvedAt` hoursAgo(48), checked by "Beam" hoursAgo(47), no note.
      Unchecked n = 2 (sub-tab "ยังมีของ (2)"; after AC 5 "(1)").
    - Count: `countMode` (`none` · `draft` · `submitted` · `delay` · `error`). Submit: lines with a value, `difference = counted − seed quantityOnHand`, `differenceValue = difference × averageCost` half away from zero (null cost → `0.00`), total = Σ.
    - Transactions: page 1 (`nextCursor "page-2"`) = Jameson `count` −120 (Beam, `stock_count`) · Jameson `adjustment` −700 reason `spill` (Beam, `manual`) · Gin `usage` −30 (ต้น, `order_item`); page 2 (`nextCursor null`) = Syrup `purchase` +750 (Beam, `stock_receipt`) · ปีกไก่ `opening` +40 (`createdBy null`, `referenceType null`). `type` / `itemId` filter these rows.
    - Handlers append writes to the existing write log. Controls: `overridesMode` / `historyMode` (`delay` · `empty` · `error`), `failCheckOnce`, `checkMissing`, `failSubmitOnce`, `submitRefuse`, `failConfirmOnce`.

    — Source: Cowork proposal, confirmed by Field at Ready.
  - **P-11** Locked e2e edit (Field e2e-change — approved at Ready): `app/frontend/e2e/stock-loss.spec.ts:97` `toHaveText(["ของหาย"])` → `toHaveText(["ของหาย", /^ยังมีของ/, "นับสต็อก", "ประวัติ"])`. Nothing else.

## 10. Dry Run — walk the build steps (before Ready)
Build steps (1 step = 1 commit):
0. Acceptance tests red + P-11 (lock commit).
1. Contracts (P-1, P-2) + tests.
2. Backend list + check (port, SQL, service, controller), unit specs; openapi.
3. Web API client + `lib/stock` maths + mocks (P-10).
4. Sub-tabs (P-3) + ยังมีของ screen + dialog (P-4, P-5).
5. Count sheet + validation (P-6, P-7).
6. Variance + confirm (P-8).
7. History (P-9).
8. 390 layouts (AC 11) + full suites.
9. design.md ⑧ status; handoff.

| Step | Walked (fresh subagent) | Closed |
|---|---|---|
| 0 | spec helpers are closures (`stock-count.e2e-spec.ts:58-677`); K items have no cost; tab "นับสต็อก" matches the outer tab | §6: copy helpers, K1 cost by SQL, exact values; `exact: true` |
| 1 | `NoteInputSchema :253`, `StockStaffSchema :263` private — new schemas in the same file; `MoneySchema` exported | P-1 null cost → "0.00"; P-2 blank note `{}` |
| 2 | second controller under `inventory/overrides` — no clash with `order/…:18` (POST / only); `StaffNamesService` provided `inventory.module.ts:79`; openapi script lists controllers | code map + `create-openapi-document.ts`; table `container_open` |
| 3 | `formatStock` ASCII "-", no separators (`quantity.ts:21-33`); loss seed has override `f0…01` | §8 signed formatter; P-10 values pinned, loss seed untouched |
| 4 | `LossSubTabs.tsx:6-18`; gating `pos-routes.ts:15` ✓ | P-3 shared `StockSubTabs.tsx` |
| 5 | `useStockItems.ts:14` key ✓; `businessToday` needs the venue cutoff (`useLossBasics.ts:13-18`) | P-6 loading / error / disabled rules |
| 6 | count API matches P-6 / P-8 (`stock-counts.controller.ts:30-89`) | P-8 pct when system ≤ 0, submit 404, archived line |
| 7 | `referenceType` values (`order_item`, `container_open`, `manual`, `stock_count`, `stock_receipt`; opening null) | P-9 exact values, one "โดย · อ้างอิง" column |
| 8 | 390 boards only for count | P-9 cards bound |
| 9 | `design.md:184` ✓ | — |

Facts corrected: run-proof claim maths (200, not 180 — BRIEF-096 P-5 measures from the claim); variance shows no % when system ≤ 0; table name `container_open`. BR-4/5/7/8 OK.
Reviewed: subagent · general-purpose · BR gaps 16 closed (Q1–Q5 open for Field) · 2026-12-12

## 11. Decided by Field (Ready, in session, 2026-12-12: "ready" — all recommendations)
| # | Question | Decision |
|---|---|---|
| Q1 | Variance "แก้ยอดนับ" — no route from `submitted` back to draft (BRIEF-096 P-3) | dropped; a wrong count is fixed afterwards with ปรับยอด |
| Q2 | History "คงเหลือหลัง" — no balance per row in the API | dropped for now |
| Q3 | Claim rows and the ยังมีของ chip in history — claims are not ledger rows | dropped; claims live on the ยังมีของ tab |
| Q4 | BRIEF-106 audit risks | #2 fixed here (P-3 loading); #1 waits for the shell backlog |
| Q5 | Override list: newest 200, no cursor | accepted |

## Changelog
| Rev | Date | Change |
|---|---|---|
| 1 | 2026-12-12 | Initial draft (Cowork). Field in session: all of ⑧ in one brief ("All of ⑧", "make it big brief"); Field reviews before Ready. Renumbered 107 → 108 (Field: collision). |
| 2 | 2026-12-12 | Dry Run (fresh agent, 16 gaps) closed: claim maths per BRIEF-096 P-5; null cost → 0.00; mock values pinned on the existing loss override; signed formatter (U+2212, separators); exact `referenceType` values; count / history loading + error; openapi script in the code map; `container_open`; fixture costs and exact values; Q5 added. |
| 3 | 2026-12-12 | Ready — Field, in session ("ready"): Q1–Q5 as recommended; approves the P-11 e2e-change and the Cowork proposals marked "confirmed by Field at Ready" (P-1, P-2, P-4 … P-10). |
| 4 | 2026-12-12 | Brief check gaps (1): non-uuid check id → 404 as `requireUuid` (was 400, contradicted the named precedent) · Source: Field, session, 2026-12-12 |
