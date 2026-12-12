# DR-048 — Staff app stock screen: who can read stock, how staff flag "ของใกล้หมด", what unit "ยังมีของ" counts in

| | |
|---|---|
| **Status** | Approved — A |
| **Raised by** | Cowork (CD planner) · 2026-12-11 |
| **Brief / Feature** | `docs/features/stock/design.md` P2 / P3 / P4 · `docs/features/stock/ui.md` CD-28 · CD-04 / CD-14 G2 sweep (gap 3 only) |
| **Category** | Data (shared contract + permission) |

> Plain words: **contract** = the request / response shape of an endpoint in `design.md` P2. **Permission** = an IAM code such as `inventory:manage` checked by `PermissionsGuard`. **Base unit** = ml · piece · portion, the unit stock is stored in.

## Context
CD-28 (staff app, stock only — Field 2026-12-11) has three buttons: **ของใกล้หมด** (tell the manager to reorder), **เปิดของใหม่**, **ยังมีของ**. Writing its action table against `design.md` P2 found three things the approved contract does not cover:

1. **Reading stock levels.** The staff app needs a list of items with qty + status (ปกติ / ใกล้หมด / หมด). The only read is `GET /inventory/items`, permission `inventory:manage` (Owner, Manager). CD-17 R3 (accepted by Field, 2026-11-15) says `inventory:open_container` gives a "read-only stock list", and shift-cash-close PS4 already lets `shift:manage` read `?status=low` — but P2 never wrote either down. The same gap hits the approved POS bartender list (CD-17 open·1). The item also carries `averageCost`, which bar staff do not need.
2. **Flagging "ของใกล้หมด" during service.** Restock requests exist (`restock_request`, stock port `requestRestock(itemIds, staffId)`, read by purchasing `GET /purchasing/reorder`). The only HTTP way in is `POST /shifts/current/restock-checklist` — needs `shift:manage` **and** an open shift. A bartender mid-service has neither.
3. **Unit of the optional "how many left" in ยังมีของ.** `POST /inventory/overrides { menuItemId, claimedQty? }` — the override is per menu item (`stock_override.menu_item_id NOT NULL`), but `claimed_qty` is stored per ingredient in base units. The app cannot ask "เหลือ Bulleit ประมาณกี่ขวด" because the menu read only says `out_of_stock`, not **which** ingredient ran out or its container size. Same gap on CD-04 / CD-14 (G2 sweep).

No schema change in any option (79 tables stay as they are). DR-009 notification table is unchanged: no low-stock push or feed on the staff app.

## Options

### Option A — Fill the three gaps with the smallest contract additions *[familiar baseline pattern: existing port + guard, nothing new to Field]*
- **A1 read:** `GET /inventory/items` also accepts `inventory:open_container`, `inventory:request_restock` and `shift:manage` (any one). Without `inventory:manage` the response omits `averageCost` (and any cost field). Writes are unchanged.
- **A2 restock:** new `POST /inventory/restock-requests { itemIds: uuid[] }` → `requestRestock(itemIds, staffId)` → `{ created: [itemId], alreadyRequested: [itemId] }` (same semantics as the shift checklist, PS4). New permission **`inventory:request_restock`** — Thai name **"แจ้งของใกล้หมด"** — seeded to Staff, Manager, Owner.
- **A3 ยังมีของ unit:** the menu read adds, for a variant whose reason is `out_of_stock`, `blockedBy: [{ inventoryItemId, name, containerName, containerSize, unit }]` (tracked ingredients at ≤ 0). `claimedQty` stays in **base units**; the app converts "1 ขวด" × `containerSize`. `claimedQty` is allowed only when `blockedBy` has exactly one item — otherwise `400 VALIDATION_ERROR` and the app hides the field (claim with no qty).
- **Pros / Cons:** every button works on the phone with no new table and one new permission; same endpoints serve POS and app. / Three P2 lines + one seed line + one shared-contract field (`blockedBy` in `@bar/contracts`); response shape of the item list depends on permission (one serializer rule).
- **Under the hood (A2, the only new write):**
  1. App → `POST /inventory/restock-requests` → `PermissionsGuard(inventory:request_restock)`
  2. Controller → `RestockRequestService.requestRestock(itemIds, staffId)` (existing port) → skips items with an open (`pending`) request → inserts `restock_request` rows
  3. Response `{ created, alreadyRequested }` → purchasing reorder list shows them as `พนักงานแจ้ง`
  - **Transaction boundary:** step 2 inserts all rows in one transaction; no event after commit (purchasing reads on load).
  - **Failure & cleanup:** insert fails → nothing written, app shows Toast error, retry is safe (duplicates come back as `alreadyRequested`). Archived / unknown item id → `400 VALIDATION_ERROR`, nothing written.

### Option B — Read-only stock screen, no new write *[familiar baseline: today's contract]*
- A1 only (read list with `inventory:open_container`). No ของใกล้หมด tap in the app — staff tell the manager, who ticks it in the shift-close checklist (CD-19). ยังมีของ in the app has **no qty field** (claim without qty); qty stays a POS-only field after Field picks a unit rule there.
- **Pros / Cons:** no new endpoint or permission; smallest diff. / Drops one of the three CD-28 buttons Field scoped today; the "how many left" requirement (R5) is only half-met on the phone and still unresolved on POS.
- **Under the hood:** reads only — no transaction, nothing to clean up.

### Option A-alt (sub-choices inside A, if Field prefers)
- A2 permission: reuse `inventory:open_container` instead of a new code — one less seed row, but the denied copy would read "ต้องใช้สิทธิ์ เปิดของใหม่" on the ของใกล้หมด button (D2 naming rule), and an owner cannot allow one without the other.
- A3 unit: `claimedQty` = "ขายได้อีกประมาณกี่ที่" (servings of the menu item) — no `blockedBy` needed, but variants (single / double) make a serving ambiguous and the claim no longer matches the requirement example "เหลือประมาณ 1 ขวด".

## Recommendation
**Option A.** It keeps all three buttons Field scoped for CD-28, reuses the existing restock port and override endpoint, and adds no table. The cost is three P2 lines, one permission and one contract field; the permission-dependent `averageCost` is a one-line serializer rule. B is cheaper but drops a scoped button and leaves R5's qty unanswered on both surfaces.

## If Approved — Locks
- `stock/design.md` P2: `GET /inventory/items` readable with any of `inventory:manage` · `inventory:open_container` · `inventory:request_restock` · `shift:manage`; cost fields only with `inventory:manage` · `POST /inventory/restock-requests { itemIds }` → `{ created, alreadyRequested }` (`inventory:request_restock`)
- `stock/design.md` P3: out-of-stock variants carry `blockedBy[]`; `claimedQty` is in base units and only valid when `blockedBy` has one item
- `stock/design.md` P4 + `docs/design/board-convention.md` names table: `inventory:request_restock` = "แจ้งของใกล้หมด" (Staff, Manager, Owner)

---

## Decision — Field only
**Decision:** Approved: A (A1 read with `inventory:open_container` / `inventory:request_restock`, no cost fields · A2 `POST /inventory/restock-requests` + new permission `inventory:request_restock` "แจ้งของใกล้หมด" · A3 `blockedBy[]` + `claimedQty` in base units, single-ingredient only)
**Why:** Field, in session, 2026-12-11: "DR-048 -> A" (recorded by Cowork). Keeps all three CD-28 buttons, no schema change.
**Date:** 2026-12-11
Approved-by: Field — 2026-12-11
**Pending follow-up:** fold the Locks into `stock/design.md` P2 / P3 / P4 (protected `docs/features/**` ownership — planning session or the stock brief's seed commit).
