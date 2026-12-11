# BRIEF-096 — Stock count: count blind, see the difference, confirm the correction (stock slice ⑤)

| | |
|---|---|
| **Owner** | Field · **Implementer** kj (Claude Code) · **Auditor** Cowork |
| **Type** | Feature |
| **Link** | `Feature: stock` → [requirements](../features/stock/requirements.md) · [design](../features/stock/design.md) *Slices* ⑤ |
| **Status** | Ready · **Revision** 3 |
| **Depends on** | BRIEF-094 — merged (`origin/main` @ `ca2938d`; the local `main` checkout is behind — seed from `origin/main`) · BRIEF-092 (ML) in flight, no file overlap · **Unblocks** stock ⑧ (CD-17 owner screens) |
| **Sections on** | `e2e` `runproof` `guard` |
| **UI** | none |
| **Run with** | build: strongest / high · audit: strongest / high |
| **Flags** | concurrency/tx (hard — confirm corrects stock and settles overrides under the item locks, and must be repeat-safe) |

## 1. Goal
The owner or a manager counts what is on the shelf without seeing the system number (blind count), saving as they go. When they submit, the system freezes its own number per item and shows the difference in quantity and baht. When they confirm, stock is corrected by that difference — sales made after submit stay on top — and any "ยังมีของ" claim on a counted item is settled as met or unmet, measured from the moment of the claim. A later "เปิดของใหม่" no longer writes off again what a count already corrected, and claims settled at a count show in the loss report. Requirements: R5 (resolution at count, หายรวม), R6 (loss), R8.

## 2. Scope
**In:**
- `PUT /inventory/counts/current` (draft) · `GET /inventory/counts/current` · `POST /inventory/counts/current/submit` · `POST /inventory/counts/:id/confirm`.
- Override settlement at count (L2, measured from the claim — P-5).
- `count` ledger rows through the BRIEF-094 stock-move path (events after commit, L3 clear).
- BRIEF-094 open: the `loss` row is reduced by a count correction inside the bottle's interval (P-8).
- BRIEF-094 loss report: claims settled at a count add to `unmetQty` / `unaccounted` (P-9).

**Out:** discarding a draft or an unconfirmed count (Field, in session, 2026-12-11: one open count at a time, no discard route) · the CD-17 count screens (⑧) · converting "full containers + open remainder" to base units (the web client does it; the API takes base units) · override list / check (⑧).

## 3. Acceptance Criteria
- **Current count** = the one `stock_count` with `status` `draft` or `submitted` (at most one exists, P-3).
- **Countable item** = category A or B, `is_active`.
- **Difference** = `counted_qty − system_qty` (system frozen at submit).
| AC | When | Then |
|---|---|---|
| 1 | Manager `PUT /inventory/counts/current { lines: [{ inventoryItemId, countedQty }] }` with no current count | 200 draft `{ id, status 'draft', countedBy, lines: [{ inventoryItemId, name, unit, countedQty }] }` ordered by name — **no system quantity anywhere** (blind); one `stock_count` row, `counted_by` = caller |
| 2 | The same PUT again with changed lines (one changed, one set to `null`, one removed) | 200; the draft's lines are exactly the new set (null kept as blank); same `id` |
| 3 | PUT with a category C item · an archived item · an unknown item · the same item twice · a negative qty · 501 lines | 400 `VALIDATION_ERROR`, draft unchanged |
| 4 | `GET /inventory/counts/current` · with a draft · with a submitted count · with none | the draft as AC 1 · the variance as AC 6 · 200 `null` |
| 5 | Two first PUTs at once (no current count) | both 200 with the same draft `id`; one `stock_count` row |
| 6 | `POST /inventory/counts/current/submit` | 200 variance `{ id, status 'submitted', submittedAt, lines: [{ inventoryItemId, name, unit, countedQty, systemQty, difference, differenceValue }], totalDifferenceValue }` for the counted lines only (blank lines skipped); `system_qty` frozen on each line; values signed money (P-4) |
| 7 | Submit again · two submits at once · submit with every line blank · submit with no current count · a counted item archived or turned category C since the PUT | 200 same body · both 200 same body, `system_qty` written once · 400 · 404 · 400 "รายการนี้นับไม่ได้", count stays `draft` and editable |
| 8 | PUT while a count is `submitted` | 409 `CONFLICT` "มีการนับที่รอยืนยันอยู่" |
| 9 | Orders take stock between submit and confirm (sequential, and one `Promise.all` of an order and the confirm), then `POST /inventory/counts/:id/confirm` | 200 `{ id, status 'confirmed', confirmedAt, applied, totalDifferenceValue }`; one `count` row per line with a non-zero difference, delta = difference (`reason` null, `reference_type 'stock_count'`, `reference_id` = count id, `unit_cost_snapshot` = `average_cost`, `created_by` = confirmer); on-hand = (on-hand at confirm) + difference whatever the interleave |
| 10 | Confirm again (after a purchase changed the item's average cost) · two confirms at once · confirm a draft · confirm an unknown id | 200 same body, no new rows · one set of rows · 409 `INVALID_STATE_TRANSITION` · 404 |
| 11 | Claims on counted items at confirm (C = claimed, O = stock at the claim, S = frozen system, N = counted): C 300, O 0, S −90, N 150 · C 300, O 0, S −90, N 300 · C 300, O −40, S −90, N 150 · no claim, S 200, N 140 · no claim, S 200, N 200 (difference 0) | `unmet "60.000"` · `met` · `unmet "100.000"` · `unmet "60.000"` · `met`, no `count` row; all `resolved_by_type 'count'`, `resolved_by_id` = the count; settled whether or not `cleared_at` is set |
| 12 | Confirm takes an item from ≤ 0 to > 0 · another from above its warning level to at or below it | after commit `menu.availability_changed` available, open overrides get `cleared_at` · `stock.low` `low` |
| 13 | After confirm, a new PUT | a new draft (new `id`) |
| 14 | A counted item is archived or turned category C between submit and confirm | confirm skips that line: no `count` row, its claims untouched; `applied` counts written rows only |
| 15 | A count corrects an item by −60 inside a bottle's interval, then "เปิดของใหม่" measures that bottle `missing 100` | the open's `previous` still says `missing "100.000"` (report numbers unchanged) but its `loss` row is `-40.000` (100 − 60); a count of +30 instead → `loss -100.000` (an increase never adds) |
| 16 | `GET /inventory/loss` / item detail for a range that contains the count's `confirmed_at` | the counted item's `unmetQty` / `unaccounted` / `unaccountedValue` include the count-settled unmet, `flagged true`; the detail lists those overrides |
| 17 | A Staff session calls any of the 4 count routes | 403 `FORBIDDEN` |

## 4. Code map
| File | Owns |
|---|---|
| `app/packages/contracts/src/schemas/stock.ts` · `stock.test.ts` | `SignedMoneySchema`; `StockCountLineInputSchema`, `PutStockCountSchema`, `StockCountDraftSchema`, `StockCountVarianceSchema`, `StockCountCurrentSchema` (draft · variance · null), `StockCountResultSchema` (P-1 … P-5) |
| `app/backend/src/modules/inventory/domain/stock-ledger.types.ts` | `LedgerTxType` + `'count'` (P-10) |
| `app/backend/src/modules/inventory/infrastructure/persistence/stock-count.entity.ts` · `stock-count-line.entity.ts` (new) · `inventory.entities.ts` | entities (P-7) |
| `app/backend/src/modules/inventory/domain/ports/stock-count.repository.port.ts` · `domain/stock-count.types.ts` (new) · `infrastructure/persistence/stock-count.typeorm-repository.ts` · `stock-count.sql.ts` (new) | count rows, lines, advisory lock, countable check, variance read |
| `app/backend/src/modules/inventory/domain/count-math.ts` (new) + `.spec.ts` | difference, rounded value, claim settlement (P-4, P-5) |
| `app/backend/src/modules/inventory/application/stock-count.service.ts` (new) + `.spec.ts` | draft, current, submit, confirm (P-1 … P-6, P-11) |
| `app/backend/src/modules/inventory/application/stock-availability.service.ts` · `.spec.ts` · `domain/ports/stock-availability.repository.port.ts` · `stock-availability.typeorm-repository.ts` · `stock-availability.sql.ts` | `resolveOverridesAtCount` (P-5); every spec fake of the port gets the method |
| `app/backend/src/modules/inventory/application/container-open.service.ts` · `.spec.ts` · `infrastructure/persistence/container-open.sql.ts` · `container-open.typeorm-repository.ts` · `domain/ports/container-open.repository.port.ts` | loss row reduced by the count correction in the interval (P-8) |
| `app/backend/src/modules/inventory/application/stock-loss.query.ts` · `.spec.ts` · `infrastructure/persistence/stock-loss.sql.ts` | count-settled unmet in list / detail (P-9) |
| `app/backend/src/modules/inventory/infrastructure/http/stock-counts.controller.ts` (new) · `inventory.module.ts` | the 4 routes |
| `app/backend/scripts/create-openapi-document.ts` · `docs/api/openapi.json` | add the controller + stub; regenerate |
| `app/backend/test/stock-count.e2e-spec.ts` (new) | AC 1–17 |
| `docs/features/stock/design.md` | last step: *Slices* row ⑤ status only |

**Callers affected (TX-6):** `StockDeductionService.applyStockMoves` (new caller; entry type widened by `'count'`, body unchanged) · `StockAvailabilityService` + its port fakes · `ContainerOpenService.writeLoss` (behaviour changes only when a `count` row sits in the interval) · `StockLossReport` · `StockChangeSink.stockChanged` (new caller). e2e that must stay green unchanged: `stock-open`, `stock-loss-adjust`, `stock-override`, `stock-availability`, `stock-deduction`, `inventory-items`, `stock-schema`, `updated-at-trigger`.

## Read list
| File | Section / rows | Why |
|---|---|---|
| `docs/features/stock/requirements.md` | Flow step 7 · R5, R6, R8 | what this slice delivers |
| `docs/features/stock/design.md` | *Decisions* L2, L3 · *Contracts* P1 `stock_count` / `stock_count_line` bullet, `inv_tx_type` bullet · P2 *Count* line · P3 *Override resolution* (count) · *Code map* row `stock-count.service.ts` · *Slices* row ⑤ | what to build against |
| `docs/features/stock/ui.md` | CD-17 *Action table* row `count draft / submit / confirm` · CD-17 *Behaviour decisions* "Count:" bullet · CD-17 *Screen × State* row `stale / conflict` (count) | blind, blanks skipped, frozen system qty |
| `docs/briefs/BRIEF-094-stock-open-loss-adjust.md` | §9 P-1 step 6, P-2 (timestamp after the lock), P-5, P-6, P-11, P-13 | open, loss report, stock-move path, override write rule, sink, staff names |
| `docs/lessons.md` | L-002, L-003 | shared rules applied everywhere; fixtures that really order |
| `docs/rules/backend.md` | NEST-02, NEST-42, NEST-44, NEST-50, NEST-51, NEST-52, NEST-55, NEST-71 | ports, money strings, caps, saves, conflicts, injections |
| `docs/rules/audit.md` | §3 TX-1 … TX-6 | the checklist the audit answers |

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
pnpm --filter @bar/frontend typecheck && pnpm --filter @bar/mobile typecheck   # contracts consumers
```
One command at a time. `test:e2e` with no dev backend running; when another worktree runs e2e at the same time, use a separate test DB and Redis port (BRIEF-094 handoff *Gates*).

## 6. Acceptance test plan  *(e2e)*
Executor writes these at Step 0, runs them red, commits them as `test(BRIEF-096): acceptance (red)`. Setup mirrors `test/stock-loss-adjust.e2e-spec.ts` (BRIEF-094): **insert an Owner first**, Manager + Staff sessions, `seedVenue`, `seedMenu`, items through `POST /api/inventory/items`, events on the `/staff` socket. **Every setup call asserts its 2xx** — a case red because a setup call failed is a broken fixture, not a valid red (L-003). Orders use only `ช้างดราฟต์`, `สิงห์ดราฟต์`, `ลีโอขวด`, `เนโกรนี` (`ปกติ`; plain drinks, no modifier group, no window, `seed-menu-catalog.ts:83-91`). Adjustments need `clientKey` + `reason` (`other` needs a `note`).

Fixture: `Jameson` A, ml, `auto86Enabled true`, `lowStockThreshold "100"`, opening `1000` at `1.0000` · `Gin` A, ml, `auto86Enabled false`, `lowStockThreshold "400"`, opening `500` at `2.0000` · `Lime` C · `Rum` A, ml, opening 0, then archived.

| AC | Given | When | Then |
|---|---|---|---|
| 1 | fixture | Manager PUT [Jameson 980, Gin null] | as AC 1; response JSON contains no `systemQty` / `quantityOnHand` |
| 2 | AC 1 draft | PUT [Jameson 970, Gin 480] · then PUT [Jameson 970] | lines updated · Gin line gone; same `id` |
| 3 | fixture | PUT with Lime · Rum · random uuid · Jameson twice · `"-1"` · 501 lines of random uuids | 400 each; draft unchanged |
| 4 | none · AC 1 draft · submitted | GET current | `null` · draft · variance |
| 5 | fixture | `Promise.all` of two PUTs | same `id`; one row |
| 6 | draft [Jameson 980, Gin 480, `Syrup` B (opening 100 at 0.5000) `null`] | submit | Jameson `{ 980, 1000, -20, "-20.00" }`, Gin `{ 480, 500, -20, "-40.00" }`; Syrup skipped; total `"-60.00"` |
| 7 | AC 6 submitted · `Promise.all` of two submits on a fresh draft · a draft with only `null` lines · nothing · a draft [Gin 480] then Gin archived | submit | as AC 7 |
| 8 | AC 6 submitted | PUT | 409 |
| 9 | AC 6 submitted; recipe `ช้างดราฟต์` [Jameson 50]; 2 orders (on-hand 900) · second run: `Promise.all([order, confirm])` | confirm | Jameson `count -20.000` → `880.000`, Gin `count -20.000` → `480.000`; `applied 2`, total `"-60.00"` · second run ends at 1000 − 50 × orders − 20 |
| 10 | AC 9 confirmed, then `UPDATE inventory_item SET average_cost = 3` on Jameson by SQL (stands in for a purchase) · a fresh submitted count · a draft · random uuid | confirm again · `Promise.all` two confirms · confirm the draft · unknown | same body (total still `"-60.00"`), no new rows · one set of rows · 409 · 404 |
| 11 | items `K1`…`K5`: A, ml, `auto86Enabled true`, opening 0; each the only ingredient (qty 10) of one `ปกติ` variant: `ช้างดราฟต์`→K1, `สิงห์ดราฟต์`→K2, `ลีโอขวด`→K3, `เนโกรนี`→K4 and K5 (K4, K5 carry no claim). At 0: override with `claimedQty "300"` on K1 and K2; K3 `out` 40 → −40 then override with `claimedQty "300"`; override without claim on `เนโกรนี` (K4, K5). Then: K1, K2 `out` 90 → −90; K3 `out` 50 → −90; K4, K5 `in` 200 → 200. Count K1 150 · K2 300 · K3 150 · K4 140 · K5 200 | submit, confirm | K1 `unmet 60` · K2 `met` · K3 `unmet 100` · K4 `unmet 60` · K5 `met`, no K5 `count` row |
| 12 | recipe `ช้างดราฟต์` [Jameson 45]; Jameson `out` 1000 → 0; override (no claim) on `ช้างดราฟต์`; 1 order → −45; count Jameson 100, Gin 390 | submit, confirm | `menu.availability_changed` available, Jameson override `met` + `cleared_at` set; `stock.low` `low` for Gin only |
| 13 | AC 9 confirmed | PUT | new draft `id` |
| 14 | draft [Jameson 980, Gin 480] submitted; then Gin archived | confirm | Jameson `count` row only; `applied 1`; Gin untouched |
| 15 | Jameson container ขวด 700: open K1; 12 orders × `ช้างดราฟต์` [Jameson 50] (600 used); count Jameson at (on-hand − 60) → confirm (−60); open K2 · second run with a +30 count | — | K2 `previous.missing "100.000"`, `loss -40.000` · second run `loss -100.000` |
| 16 | AC 11 confirmed | `GET /inventory/loss` (default range) · K1 detail | K1 row `unmetQty "60.000"`, `flagged true`; detail lists the K1 override (`status 'unmet'`) |
| 17 | Staff session | each route | 403 |

All cases fail red before the build: none of the count routes exist, and AC 15 / 16 assert numbers the current open and report do not produce.

## 7. Run proof  *(runproof)*
Throwaway database so the item name is free; demo login is off by default (`configuration.ts:16-20`), so it is turned on for this run only. zsh-safe.
```bash
docker compose -f infra/docker-compose.yml up -d postgres redis
docker compose -f infra/docker-compose.yml exec -T postgres psql -U bar -c 'create database bar_proof_096'
(cd app/backend && PGDATABASE=bar_proof_096 pnpm migration:run && PGDATABASE=bar_proof_096 pnpm seed:venue && PGDATABASE=bar_proof_096 pnpm seed:menu)
(cd app/backend && DEMO_LOGIN_ENABLED=true PGDATABASE=bar_proof_096 pnpm start:dev > /tmp/api.log 2>&1 &) ; sleep 20
curl -s -c /tmp/j -H 'content-type: application/json' -d '{"role":"owner"}' localhost:3011/api/auth/demo-login
API=localhost:3011/api
ITEM=$(curl -s -b /tmp/j -H 'content-type: application/json' -H "Idempotency-Key: $(node -e 'console.log(crypto.randomUUID())')" \
  -d '{"name":"Jameson","category":"A","unit":"ml","containerName":"ขวด","containerSize":"700","lowStockThreshold":"100","auto86Enabled":true,"purchaseUnit":null,"unitsPerPurchase":null,"openingQty":"1000","openingUnitCost":"1.0000"}' \
  "$API/inventory/items" | jq -r '.data.id')
curl -s -b /tmp/j -X PUT -H 'content-type: application/json' -d "{\"lines\":[{\"inventoryItemId\":\"$ITEM\",\"countedQty\":\"980\"}]}" "$API/inventory/counts/current" | jq '.data'
COUNT=$(curl -s -b /tmp/j -X POST "$API/inventory/counts/current/submit" | jq -r '.data.id')
curl -s -b /tmp/j "$API/inventory/counts/current" | jq '.data'
curl -s -b /tmp/j -X POST "$API/inventory/counts/$COUNT/confirm" | jq '.data'
curl -s -b /tmp/j "$API/inventory/items?q=jameson" | jq -r '.data[0].quantityOnHand'      # 980.000
curl -s -b /tmp/j "$API/inventory/transactions?itemId=$ITEM&type=count" | jq '.data.items | map({txType, deltaQuantity, referenceType})'
pkill -f 'nest start'
docker compose -f infra/docker-compose.yml exec -T postgres psql -U bar -c 'drop database bar_proof_096'
```
If a `jq` path returns `null`, record the raw response and the path used. The handoff records each output.

## 9. Guard — unlocks and pre-decided items  *(guard)*
- **Unlocked protected files:** `docs/api/openapi.json` (regenerated only). Nothing else.
- **Pre-decided:**
  - **P-1** Draft: `PUT /inventory/counts/current { lines: [{ inventoryItemId: uuid, countedQty: quantity ≥ 0 | null }] }`, `inventory:manage`, 200, at most 500 lines, no duplicate item; validation runs before any write. Replaces the current draft's line set (null = blank, kept; delete + insert under the advisory lock); creates the draft with `counted_by` = caller when there is no current count; a `submitted` current → 409 `CONFLICT` "มีการนับที่รอยืนยันอยู่". Every item must be countable, checked in the count repository (else 400 "รายการนี้นับไม่ได้"). Response `StockCountDraft = { id, status: 'draft', countedBy: { staffId, displayName }, lines: [{ inventoryItemId, name, unit, countedQty }] }`, lines ordered by name — never a system quantity (blind, CD-17). — Source: design P2 *Count* + CD-17 *Behaviour decisions* · line-set replace + shape: Cowork proposal, confirmed by Field at Ready.
  - **P-2** `GET /inventory/counts/current` (`inventory:manage`): the draft (P-1 shape), the submitted variance (P-4 shape) or `null`. — Source: Field, in session, 2026-12-11 ("Yes, add it"); Cowork folds it into design P2.
  - **P-3** One open count (Field, in session, 2026-12-11): every count write (PUT, submit, confirm) first takes `pg_advisory_xact_lock(hashtextextended('stock-count', 0))` (precedent `recipe.sql.ts:4`), so a draft is never created twice and a PUT never meets a half-submitted count. No constraint error is caught; a `23505` here is a bug and surfaces as 500. No discard route.
  - **P-4** Submit: `POST /inventory/counts/current/submit`, 200. Advisory lock → current count (none → 404) → already `submitted` → return its variance → lock the `stock_count` row → lines with non-null `counted_qty` (none → 400 "ยังไม่ได้นับรายการใด") → lock those items `pessimistic_write` in id order → an item no longer countable → 400 "รายการนี้นับไม่ได้" (count stays `draft`) → `system_qty` = locked `quantity_on_hand` per counted line → `status 'submitted'`, `submitted_at = now()`. Variance `StockCountVariance = { id, status: 'submitted', submittedAt, lines: [{ inventoryItemId, name, unit, countedQty, systemQty, difference, differenceValue }], totalDifferenceValue }`: counted lines only, ordered by name; `differenceValue = ROUND(difference × average_cost, 2)` half away from zero (precedent `stock-loss.sql.ts:47`), null cost → 0, **live** `average_cost` until confirm; total = sum of the rounded line values. Money here is `SignedMoneySchema = /^-?\d+\.\d{2}$/` (`MoneySchema` rejects negatives); zero is `0.00`, never `-0.00`. — Source: design P2 *Count* + CD-17 "system qty frozen at submit; rows left blank are skipped" · shape + rounding: Cowork proposal, confirmed by Field at Ready.
  - **P-5** Confirm: `POST /inventory/counts/:id/confirm`, 200, idempotent per id. Public `confirm` → private `@Transactional confirmLocked` (returns `{ result, change }`; replay returns `{ crossings: [] }`) → after it returns, `notifyStockChanged(change)`. Inside: advisory lock → lock the count row → unknown 404 · `draft` 409 `INVALID_STATE_TRANSITION` · `confirmed` → stored result → lock the counted items in id order → lines whose locked item is archived or category C are **skipped** (no row, no settlement) → **settle claims first**, one set-based UPDATE (under the item locks, BRIEF-094 P-5 rule): every `stock_override` of a remaining counted item with `status = 'open'` (whatever `cleared_at`), with C = `claimed_qty`, O = `override.system_qty`, S = the line's frozen `system_qty`, N = `counted_qty`:
    - C not null (Field, in session, 2026-12-11 — measure from the claim): `unmet = min(C, max(0, S − O + C − N))`;
    - C null (Field, in session, 2026-12-11): `unmet = max(0, S − N)`;
    - `unmet = 0` → `met`, `unmet_qty` null; else `unmet`; `resolved_by_type 'count'`, `resolved_by_id` = count id; `cleared_at` untouched. A claim created after submit is settled by the same formula (its O already reflects the moves since).

    → then one `count` ledger row per remaining line with a non-zero difference, delta = `counted − system` (Field, in session, 2026-12-11: apply the difference), through `applyStockMoves` (BRIEF-094 P-11: `reason` null, `reference_type 'stock_count'`, `reference_id` = count id, `unit_cost_snapshot` = `average_cost`, `created_by` = confirmer; L3 clear on ≤ 0 → > 0) → `status 'confirmed'`, `confirmed_by`, `confirmed_at = now()`. Response `StockCountResult = { id, status: 'confirmed', confirmedAt, applied, totalDifferenceValue }`: `applied` = number of its `count` rows; `totalDifferenceValue` = Σ over its `count` rows of `ROUND(delta × unit_cost_snapshot, 2)` (null → 0) — the same on the first response and every replay. — Source: design P3 *Override resolution* (count) + L3 · formula: Field, in session, 2026-12-11 (Cowork folds the wording into design P3).
  - **P-6** Order of locks: advisory → `stock_count` row → `inventory_item` rows (id order) → `stock_override` rows. No menu lock is taken, so BRIEF-090's menu → stock order is not inverted.
  - **P-7** Entities: `stock_count` maps `updatedAt` with `@UpdateDateColumn` as `common/base/base.entity.ts` does (the trigger `trg_stock_count_updated_at` sets the value; the app never writes it, DR-023), status changes by `save()` of the loaded entity; `stock_count_line` plain, composite key. — Source: `StockCore.ts:142-160, :182`, DR-023.
  - **P-8** Open after a count (Field, in session, 2026-12-11 — fix in this brief): in `ContainerOpenService`, after P-2 of BRIEF-094 measures `missing`, read `net = Σ delta` of the item's `count` rows in the same interval (`created_at` after the previous open's `opened_at`, up to this open's). The `loss` row = `max(0, missing − max(0, −net))`. `used`, `missing`, `pct`, flags, the stored result and the loss report stay as measured; only stock is not taken twice. No `loss` row when the result is 0.
  - **P-9** Loss report (Field, in session, 2026-12-11 — in this brief): `stock-loss.sql.ts` also sums `unmet_qty` of overrides with `resolved_by_type 'count'` whose count's `confirmed_at` falls in the range, into the item's `unmetQty` / `unaccounted` / `unaccountedValue` (`× average_cost`) / `flagged`; an item with only such unmet still gets a row. The item detail lists those overrides next to the open-resolved ones.
  - **P-10** `LedgerTxType` (`domain/stock-ledger.types.ts:2`) gains `'count'`.
  - **P-11** NEST-71: `StockCountService` injects the count repository, the ledger repository (`lockItems`), `StockDeductionService`, `StockAvailabilityService`, `StaffNamesService` (5). The countable check and item reads go through the count repository (no `IStockItemRepository`). More → split the service inside `inventory/` (Builder's choice).

## 10. Dry Run — walk the build steps (before Ready)
Walked by a fresh agent (general-purpose subagent with only Rev 1 and the repo at `origin/main` `ca2938d`, 2026-12-11). BR-10 (concurrency/tx) by a second fresh agent. Gaps and their resolution:

| Step | Touches | Needs → exists? | Would block / have to guess → resolved by |
|---|---|---|---|
| 0 | `stock-count.e2e-spec.ts` | helpers, routes ✓ · the four seeded drinks are plain (`seed-menu-catalog.ts:83-91`) ✓ | AC 11 items / recipes / how to reach +200 with an open claim, difference-0 row → **§6 row 11** · AC 12 Gin no threshold, Jameson auto-86 → **fixture line** · concurrent submit, order ∥ confirm → **AC 7, AC 9** |
| 1 | contracts | `QuantitySchema` signed ✓ · error codes ✓ | `MoneySchema` rejects negatives → **`SignedMoneySchema` (P-4)** · line order → **by name (P-1)** |
| 2 | `count-math.ts` | thousandths helpers ✓ | rounding, cost source → **P-4 / P-5** · which "system" → **P-5 S vs O** · claim made below 0 → **P-5 formula (Field)** |
| 3 | entities, repo, SQL | DDL ✓ · `updated-at-trigger` already lists `stock_count` ✓ | `updatedAt` mapping → **P-7** · "open" = `cleared_at` vs `status` → **P-5 `status = 'open'`** · port fakes → **§4** |
| 4 | service, controller | `applyStockMoves`, `lockItems`, `StaffNamesService`, sink ✓ | `LedgerTxType` lacks `'count'` → **P-10** · NEST-71 → **P-11** · archived / C mid-count → **P-4 400, P-5 skip** · replay total drift → **P-5 from snapshots** |
| 5 | gates, proof | scripts ✓ · jq paths ✓ | demo login off, name clash on a used DB → **§7 throwaway DB + env** |

BR-10 (TX-1 … TX-6): TX-1 → AC 5, 7, 10, P-3 · TX-2 → P-3 advisory first, P-4 / P-5 item locks, settle under the item lock · TX-3 → P-3 (nothing caught) · TX-4 → P-5 public / private split, sink after return · TX-5 → AC 7, 10, P-5 total from row snapshots · TX-6 → §4 *Callers affected*. No deadlock path (nothing else takes the count lock; every item lock is id-ordered; no menu lock). Cross-feature finding closed in scope by Field: count then open wrote stock off twice → **P-8**; count-settled unmet missing from หายรวม → **P-9**.

**Accepted (Field, in session, 2026-12-11 — confirmed at Ready):**
- A line counted during service: sales between counting that line and submit show as a difference (the board's frozen-at-submit rule; count before service or between rounds).
- An open of a counted item **between submit and confirm**: the open writes its loss, then the confirm applies `counted − system` frozen before that loss, so that item is reduced twice. P-8 covers count-before-open only.
- Confirm holds up to 500 item locks; orders of those items wait for its length.

**Builder's choice**
| Item | Bound |
|---|---|
| File split, private helper names | inside `app/backend/src/modules/inventory/` and the §4 files; `InventoryModule` exports stay the two services |

Whole-brief checks:
| # | Check | `path:line` evidence | Result |
|---|---|---|---|
| A | Gate scripts in §5 exist | backend / contracts / frontend / mobile scripts | pass |
| B | Depends-on merged · no code-map overlap | BRIEF-094 merged (`ca2938d`). In flight: BRIEF-092 (ML migration + its e2e, no overlap), BRIEF-095 (mobile) | pass |
| D | Run proof feasible | throwaway DB + `DEMO_LOGIN_ENABLED=true` (`configuration.ts:16-20`) | pass |
| E | Read list sections exist | design.md rows · ui.md CD-17 rows · BRIEF-094 §9 · lessons L-002 / L-003 | pass |

`Reviewed: subagent · general-purpose · BR gaps 16 closed · 2026-12-11` (+ `BR-10 risk: subagent · 9`). The builder walks again at `execute` §1b; gaps it closes with the owner bump the Revision.

## 11. Build steps (ordered steps · inside → out · 1 step = 1 commit · stop after 2 failed fixes)
| # | Step | Done when |
|---|---|---|
| 0 | Write `stock-count.e2e-spec.ts` from §6 (every setup call asserts 2xx); run red; commit the lock. | red output on assertions in handoff; lock pushed |
| 1 | Contracts (P-1, P-2, P-4, P-5, `SignedMoneySchema`) + tests; `LedgerTxType` `'count'` (P-10) | contracts green; frontend + mobile typecheck green |
| 2 | `count-math.ts` (difference, rounded value, claim settlement) + spec | unit green |
| 3 | Entities, port, repository + SQL (advisory lock, lines, countable check, variance read); `resolveOverridesAtCount` | unit green; BRIEF-094 e2e green |
| 4 | `StockCountService` (P-1 … P-7, P-11) + controller; openapi script + export | AC 1–14, 17 green; `route-permissions` green |
| 5 | Open loss reduction (P-8) and loss report count-unmet (P-9) | AC 15, 16 green; `stock-open`, `stock-loss-adjust` e2e green unchanged |
| 6 | Gates (§5) + run proof (§7) + `design.md` *Slices* row ⑤ status `built — BRIEF-096` | all green, proof recorded |

## Changelog
| Rev | Date | Change |
|---|---|---|
| 1 | 2026-12-11 | Initial draft (Cowork). Field in session: one brief; confirm applies the difference; one open count, no discard; a no-qty claim settles on the shortfall vs system. |
| 2 | 2026-12-11 | Dry Run (fresh agent, 16 gaps) + BR-10 agent (9) closed: signed money, `'count'` ledger type, rounding + cost source, replay total from snapshots, archived / C mid-count, `updatedAt` mapping, NEST-71, fixtures AC 11 / 12, run proof DB + demo login. Field in session: claim settlement measured from the claim (P-5), GET current added (P-2), open after a count no longer writes off twice (P-8), count-settled unmet in the loss report (P-9). |
| 3 | 2026-12-11 | Ready — Field, in session. Confirms the P-1 line-set replace + draft shape, the P-4 variance shape + rounding, and the §10 *Accepted* items. |
