# DR-056 — One "ยังมีของ" claim per stock ingredient, not per menu item

| | |
|---|---|
| **Status** | Approved — A |
| **Raised by** | Cowork (G2 review) · 2026-12-12 |
| **Brief / Feature** | `docs/features/stock/design.md` P1 `stock_override`, P2 *Override*, P3 · BRIEF-090 §6 row 15 (locked e2e) · stock slice ⑨ · ui.md G2 R8 / R9 |
| **Category** | Flow/Architecture · Data |

## Context
"ยังมีของ" (an override) lets staff put a menu item back on sale when the system counts one of its ingredients at 0 or below. As built (BRIEF-090), a claim is stored per **(ingredient, menu item)**:
- the "is this ingredient still blocking?" read skips an override only when it names the **same menu item** (`stock-availability.sql.ts:21-25`);
- placement does the same (`FIND_OPEN_OVERRIDES_FOR_PAIRS_SQL`, `:31-40`);
- the duplicate check on create reads only that menu item's open claims (`findOpenOverridesForMenuItem`, `stock-availability.typeorm-repository.ts:58-63`).

BRIEF-090 locked this on purpose (§6 row 15: "item Y uses the same ingredient → Y stays blocked").

Two problems show up once ⑨ puts the button on the POS:
1. **Double-counted loss.** ต้น taps ยังมีของ "1 ขวด" on โอลด์แฟชั่น and later on whisky sour. That is one Bulleit bottle, but there are now two open claims of 700 ml each. Both settle on their own:
   - at the next open, `MARK_OVERRIDES_MET_SQL` / unmet runs per claim;
   - at the next count, `count-math.ts` `settleClaim` runs once per claim.

   A bottle that was not there shows up as 1,400 ml missing in หายรวม.
2. **Staff intent.** "ยังมีของ" means "there is still Bulleit", not "there is still Bulleit for this one cocktail". Staff must tap once per menu that uses the bottle.

The approved G2 design assumed the first meaning (ui.md G2 R8: "other items blocked only by the same ingredient come back with the refetch"). Field picked the direction in session (2026-12-12: "Per ingredient (Recommended)"). This DR spells out what that means under the hood, for approval.

## Options

### Option A — A claim belongs to the ingredient *(recommended; Field's pick in session)*
- **Pros / Cons:**
  - Pros: one bottle = one claim, so no double count; one tap frees every menu that uses that ingredient; G2 R8 becomes true as written; no schema change (`menu_item_id` stays as "claimed from").
  - Cons: three reads change and BRIEF-090's locked row 15 flips (e2e-change); the create call must announce every freed menu item, not only the tapped one.
- **Under the hood:**
  1. **Create:** POS → `POST /inventory/overrides { menuItemId, claimedQty? }` → `StockOverrideService.create`. It keeps BRIEF-090 P-10: share-lock `menu_item` first, then `StockAvailabilityService.createOverride`.
  2. `createOverride` locks the recipe's inventory rows `FOR UPDATE` (unchanged). It then reads the uncleared (`cleared_at IS NULL`) claims of **those ingredients**, whatever the menu item (new `findOpenOverridesForItems(itemIds)` replaces `findOpenOverridesForMenuItem`). It inserts only for depleted ingredients with no open claim. `menu_item_id` = the item tapped (kept for history and the ยังมีของ list).
  3. **Blocked read** (`FIND_BLOCKED_INGREDIENTS_SQL`) and **placement** (`FIND_OPEN_OVERRIDES_FOR_PAIRS_SQL`): drop `AND so.menu_item_id = p.menu_item_id`. An open claim on the ingredient unblocks every variant that uses it.
  4. **After commit:** `menu.availability_changed` for every menu item whose recipe uses an inserted ingredient (its current state), found the same way the depletion path finds them (BRIEF-090 row 9). That replaces `publishItems([menuItemId])`.
  5. Settlement (`MARK_OVERRIDES_MET_SQL`, unmet at open, `settleClaim` at count) is unchanged: it already works per ingredient, and new writes keep at most one uncleared claim per ingredient.
  - **Transaction boundary:** steps 1–3 run in the existing `@Transactional()` create (menu share-lock → inventory `FOR UPDATE` → read → insert). The inventory row lock serializes two devices tapping two different menus for the same bottle, so the second call sees the first claim and inserts nothing (200, the existing claim). Step 4 runs after commit, as today.
  - **Failure & cleanup:**
    - If the insert fails, the transaction rolls back and nothing is left.
    - If the after-commit publish fails, the claim stands; screens catch up on their next menu read (as today, BRIEF-090).
    - Duplicate open claims that already exist from before the change (dev / test data only — not yet in production) still settle twice. No migration: test databases are rebuilt, and the run-proof DB is throwaway.
    - The guarantee is **one uncleared claim (`cleared_at IS NULL`) per ingredient**. If stock goes above 0 (the claim is cleared, L3) and back to 0, a new claim is a second claim made at a different time; both settle as two claims — accepted (Field, in session, 2026-12-12: "Accept + reword").

### Option B — Keep claims per menu item, count one claim per bottle at settlement
- **Pros / Cons:**
  - Pros: reads, events and BRIEF-090 row 15 stay as they are.
  - Cons: staff still tap once per menu; G2 R8 must be rewritten; settlement must pick which claim "counts" (oldest? largest qty?). That is a new rule in two places (open and count) and is harder to explain in the ยังมีของ list.
- **Under the hood:**
  1. At the next open, `MARK_OVERRIDES_MET` / unmet runs on the oldest open claim per ingredient; the others are marked `met` with a note "นับรวมกับรายการแรก".
  2. At count, `settleClaim` runs on the oldest claim only; the others settle `met`.
  - **Transaction boundary:** inside the existing settlement transactions (container open, count confirm), under their item locks.
  - **Failure & cleanup:** rolls back with the settlement; nothing left.

### Option C — Keep as built *(familiar baseline)*
- **Pros / Cons:** no code change / the loss report double-counts whenever two menus share a claimed bottle; staff tap once per menu; G2 R8 / R9 must be corrected.
- **Under the hood:** unchanged (BRIEF-090).

## Recommendation
Option A. It matches what staff mean, removes the double count at the source rather than patching it at settlement, needs no migration, and makes the approved G2 design true as written. The cost is one small backend change: three reads, the event list, and the flip of BRIEF-090 row 15. It ships as its own backend brief before the ⑨ web brief, or as the first step of ⑨.

## If Approved — Locks
- `docs/features/stock/design.md` → P3, new bullet: "A ยังมีของ claim belongs to the **ingredient**: an open claim (`cleared_at IS NULL`) on an inventory item unblocks every variant that uses it, and create inserts nothing for an ingredient that already has one; `stock_override.menu_item_id` records where it was claimed (DR-056)."
- `design.md` P2 *Override*: "one row per tracked ingredient at ≤ 0" → "one open row per tracked ingredient at ≤ 0 (any menu item — DR-056)".
- `ui.md` G2 R9 and action-table idempotency: "one open claim per ingredient" already matches once A ships; R8 unchanged.
- BRIEF-090 §6 row 15 (locked e2e): "Y stays blocked" → "Y is unblocked too" — an `Approved-by: Field (e2e-change)` edit in the brief that ships A.
- Places that say per menu item today (DOC-7):
  - `design.md:85` (P1 column list — meaning only, column stays);
  - `stock-availability.sql.ts:21-25, :31-40`;
  - `stock-availability.typeorm-repository.ts:58`;
  - BRIEF-090 §6 row 15;
  - `ui.md` CD-28 action table ("a repeat creates another claim" — already flagged stale in G2 review notes).

---

## Decision — Field only
**Decision:** Approved: A (Field, in session, 2026-12-12: "approve DR-056 A")
**Why:** one bottle = one claim — no double-counted loss, one tap frees every menu that uses the ingredient, G2 R8 holds as approved.
**Date:** 2026-12-12
