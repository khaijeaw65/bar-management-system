# BRIEF-110 — Receiving 1 ลัง adds 12 ขวด, not 8,400: purchasing reads `units_per_purchase` as base units (DEFECT-018, DR-054)

| | |
|---|---|
| **Owner** | Field · **Implementer** kj (Claude Code) · **Auditor** Cowork |
| **Type** | Defect |
| **Link** | `Defect: DEFECT-018` · `Feature: purchasing` → [design](../features/purchasing/design.md) X3 (rewritten by DR-054) |
| **Status** | Ready · **Revision** 3 |
| **Depends on** | BRIEF-107 (purchasing web) — **not merged yet**; seed only after it merges (this brief edits its files) · BRIEF-098 merged · **Unblocks** real purchasing with container items |
| **Sections on** | `e2e` `repro` `runproof` `guard` `ui` |
| **UI** | small (existing purchasing screens show the right numbers; no new design) |
| **Run with** | build: strongest / medium · audit: strongest / medium |
| **Flags** | contract change (additive field) · no hard flag · **3 surfaces** (contracts + backend + web) for one outcome — **owner-accepted oversize** (Field, in session, 2026-12-12) |

## 1. Goal
An item saved in the stock editor as "1 ลัง = 12 ขวด" (ขวด 700 ml, stored `units_per_purchase = 8400`) gains 8,400 ml when 1 ลัง is received. Its average cost becomes the receipt cost ÷ 8,400 ml, and the PO message and the purchasing screens say "12 ขวด". DR-054 A: `units_per_purchase` is base units per purchase unit everywhere.

## 2. Scope
**In:** backend `computeQtyBaseUnits` (P-1) · PO message (P-2) · PO line response gains `containerSize` (P-3) · web purchasing helpers from BRIEF-107 (P-4) · mocks (P-5) · locked backend e2e fixture values (P-6) · new repro e2e.
**Out:** any migration or change to stored data (demo receipts recorded under the old reading: cancel and receive again — handoff note only) · the stock editor (already right) · `schema.sql` (already right).

## 3. Acceptance Criteria
| AC | When | Then |
|---|---|---|
| 1 | *(repro)* Gin created through `POST /inventory/items` (A, ml, ขวด 700, ลัง, `unitsPerPurchase "8400"`, opening 0); PO 1 ลัง @ 8,400.00 sent and received in full at 8,400.00 | send message line `• Gin — 1 ลัง (12 ขวด)`; receipt line `qtyBaseUnits "8400.000"`, `unitCostBase "1.0000"`; item `quantityOnHand "8400.000"`, `averageCost "1.0000"` (today: `5880000.000`, `0.0014`, "(8400 ขวด)") |
| 2 | Cash buy of the same Gin, qty 1, `lineTotal "8400.00"` (on hand 8400 after AC 1) | `qtyBaseUnits "8400.000"`; on hand `"16800.000"`, average `"1.0000"` |
| 3 | An item without a purchase unit (container 700, `unitsPerPurchase null`) and one without a container (`ถุง`, `units_per_purchase 1000`) | unchanged: qty × 700 · qty × 1000 (existing e2e green with only the P-6 fixture edits) |
| 4 | `GET /purchasing/orders` | every line has `containerSize` (`"700.000"` or `null`), matching the item |
| 5 | Web helpers on a PO line `unitsPerPurchase "8400.000"`, `containerSize "700.000"`, `purchaseUnit "ลัง"` (unit tests `_lib/units.test.ts` + a new `effectLines` test) | meta "ลัง = 12 ขวด", 2 ลัง → "= 24 ขวด", receive effect "Jameson +12 ขวด"; no purchase unit → no meta, "+{got}" as today. The BRIEF-107 e2e specs stay green unchanged (they assert no ขวด counts) |
| 6 | Web, PO editor price prefill for a stock item with `averageCost "1.0000"`, `unitsPerPurchase "8400.000"`, `containerSize "700.000"` | `"8400.00"` (unit test) |
| 7 | Full suites | green |

## 4. Code map
| File | Owns |
|---|---|
| `app/backend/src/modules/purchasing/domain/receipt-math.ts` (+ `receipt-math.spec.ts`) | P-1 |
| `app/backend/src/modules/purchasing/application/po-message.ts` (+ spec) · `purchase-order.service.ts` (`:301` view line) · `purchase-order.types.ts` · `infrastructure/http/purchase-orders.controller.ts` (`:136` mapping) | P-2, P-3 |
| `app/backend/src/modules/purchasing/application/decimal-text.ts` (+ spec if one exists) | `divideTrimmed` (P-2) |
| unit specs to the stored meaning (P-6 rule, no other change): `domain/receipt-math.spec.ts:11` (`'12.000'` → `'8400.000'`, still 16800), `:35` Giant (optional `'999999000.000'`, still overflow) · `application/po-message.spec.ts:16,24,56,64,72` (add `containerSize`; ลัง row `'8400.000'` + `'700.000'`, still "(24 ขวด)"; Lime Juice `1000.000` no container still "(1500 ml)") · `receipt-recorder.service.spec.ts:138` · `purchase-order.service.spec.ts:123` · `po-item.typeorm-reader.spec.ts:51` (optional) | fixtures only |
| `app/packages/contracts/src/schemas/purchasing.ts` (+ test) · `docs/api/openapi.json` | P-3 |
| `app/backend/test/purchasing-units.e2e-spec.ts` (new) | AC 1, AC 2, AC 4 |
| `app/backend/test/purchasing-orders.e2e-spec.ts` · `purchasing-receipts.e2e-spec.ts` · `purchasing-receipts-admin.e2e-spec.ts` · `purchasing-schema.e2e-spec.ts` | P-6 only |
| `app/frontend/src/app/pos/stock/purchasing/_lib/units.ts` (new, + test) and its users: `_lib/money.ts`, `_lib/receipt-copy.ts`, `_lib/po-form.ts`, `_lib/receipt-form.ts`, `_components/receipt/ReceiveLineCard.tsx`, `orders/_components/PoLineRow.tsx`, `receipts/cash-buy/_components/CashBuyScreen.tsx` (+ their `_lib` tests) | P-4 |
| `app/frontend/src/mocks/purchasing.ts` (+ `purchasing.test.ts`) · frontend tests `_lib/money.test.ts:30-34`, `_lib/receipt-form.test.ts:18-19`, new `_lib/units.test.ts`, new `_lib/receipt-copy.test.ts` | P-5 · AC 5, AC 6 |
| `docs/defects/DEFECT-018-units-per-purchase-two-meanings.md` | `Fixed by` at seed |

## Read list
| File | Section / rows | Why |
|---|---|---|
| `docs/decisions/DR-054-units-per-purchase-base-units.md` | all | the rule |
| `docs/defects/DEFECT-018-units-per-purchase-two-meanings.md` | §2, §4 | repro, root cause |
| `docs/features/purchasing/design.md` | X3 row (`:29`, rewritten), X4 | formula |
| `docs/schema.sql` | `:346-360` (`inventory_item`) | stored meaning |
| `docs/briefs/BRIEF-107-purchasing-web.md` | §9 P-5 (labels, prefill), P-8 (effect line) | the web wording that stays |
| `docs/rules/backend.md` · `frontend.md` | NEST-11, NEST-70 · FE-20, FE-21, FE-30 … FE-33 | limits |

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
Backend e2e on its own test DB when another worktree runs e2e.

## 6. Acceptance test plan  *(e2e · repro)*
Step 0: write `purchasing-units.e2e-spec.ts`, apply the P-6 fixture edits, run red, commit as `test(BRIEF-110): acceptance (red)` with `Approved-by: Field (e2e-change)`. Setup and helpers as `purchasing-receipts.e2e-spec.ts` (Owner session, supplier + PO helpers); **every setup call asserts its 2xx** (L-003). The item is created through `POST /api/inventory/items` (the stock editor's path; body as `inventory-items.e2e-spec.ts:327-330`: `name "Gin"`, `category "A"`, `unit "ml"`, `containerName "ขวด"`, `containerSize "700"`, `lowStockThreshold null`, `auto86Enabled false`, `purchaseUnit "ลัง"`, `unitsPerPurchase "8400"`, no opening fields), never by SQL — that is what the old fixtures hid. Receive body: `paid false`, `dueDate` = any `YYYY-MM-DD`, `paymentMethod "transfer"`, `photoKey null`, `supplierId null`. The message comes from the send response `data.message`.

| AC | Given | When | Then | File |
|---|---|---|---|---|
| 1 (repro) | Gin via the stock API (P-1 values), supplier เจริญผล (credit 30), PO 1 ลัง @ 8400.00 | send · receive 1 ลัง, `lineTotal "8400.00"`, unpaid | message line `• Gin — 1 ลัง (12 ขวด)`; receipt line + item values of AC 1 | `purchasing-units.e2e-spec.ts` |
| 2 | after AC 1 | cash buy Gin qty `"1"`, `lineTotal "8400.00"`, paid cash | AC 2 values | same |
| 4 | after AC 1 | `GET /api/purchasing/orders` | Gin line `containerSize "700.000"`, `unitsPerPurchase "8400.000"` | same |
| 3 | existing suites | run | green with only the P-6 edits | the four locked specs |

Expected red at Step 0: AC 1, 2 and 4 of the new spec (5,880,000 ml; "(8400 ขวด)"; no `containerSize`) **and** every Jim Beam assertion in `purchasing-orders`, `purchasing-receipts`, `purchasing-receipts-admin` and `purchasing-schema` whose value depends on the reading — after the P-6 fixture edits the old code reads 8400 × 700 per ลัง; the handoff lists which ones went red. AC 3 is checked green at Step 1.

## 7. Run proof  *(runproof)*
BRIEF-107 §7 stack (database `bar_proof_110`, ports as free), steps 1–5 only. Expected after step 5: `quantityOnHand "8400.000"`, `averageCost "1.0000"`, `paid true`, `total "8400.00"`, PO `received`; the send sheet's message line reads "1 ลัง (12 ขวด)"; the receive screen shows "ลัง = 12 ขวด" and "Gin +12 ขวด". Same curl lines as BRIEF-107 §7. Screenshots: send sheet, receive screen (live), and the AC 5 screens from the e2e runs.

## 8. UI  *(ui)*
`small` — no layout or copy change; numbers only. Before / after shots: `RP-send-sheet-live.png` and `RP-receive-live.png` from BRIEF-107's proof are the *before*; take the *after* at the same steps.

## 9. Guard — unlocks and pre-decided items  *(guard)*
- **Unlocked protected files:** `docs/api/openapi.json` (regenerated) · locked e2e, exact P-6 edits only, in the lock commit with `Approved-by: Field (e2e-change)` · `docs/defects/DEFECT-018-*.md` (`Fixed by` only). Nothing else.
- **Pre-decided:**
  - **P-1** `computeQtyBaseUnits(qty, unitsPerPurchase, containerSize)`: `unitsPerPurchase !== null` → `qty × unitsPerPurchase`; else `qty × (containerSize ?? 1)`; same rounding (half-up 3 dp) and the same `rounds_to_zero` / `overflow` results. Doc comment states DR-054. — Source: DR-054 A (Field, in session, 2026-12-12).
  - **P-2** PO message: with a purchase unit, `(n {containerName})` where n = `divideTrimmed(multiply(qty, unitsPerPurchase), containerSize)` — a new `decimal-text.ts` helper: exact decimal division, half-up to 3 dp (as `receipt-math.ts:46-54`), trailing zeros trimmed; no container (null) → `(n {UNIT_LABELS[unit]})` with n = `qty × unitsPerPurchase`. `IPoMessageLineInput` gains `containerSize: string | null`; the send path already passes the view lines (`purchase-order.service.ts:151-156`), so it arrives through P-3. A container size is always > 0 (contract), so no zero guard. — Source: DR-054 A.
  - **P-3** Contract: `PurchaseOrderLineSchema` gains `containerSize: ScaledQuantitySchema.nullable()` (additive, after `containerName`); the service view line (`purchase-order.service.ts:301`) and the controller mapping (`purchase-orders.controller.ts:136`) pass the item's `container_size`; openapi regenerated. — Source: Cowork proposal, approved by Field at Ready (in session, 2026-12-12).
  - **P-4** Web `_lib/units.ts`: `basePerPurchase(line) = unitsPerPurchase ?? containerSize ?? "1"` (base units one purchase unit adds — same rule as P-1); `containersPerPurchase(line)` = `unitsPerPurchase ÷ containerSize` (half-up 3 dp, trimmed, BigInt via `divRoundHalfUp` in `@/lib/stock/decimal`) when both are set; `unitsPerPurchase` when there is no container; `null` when `unitsPerPurchase` is null (no meta line, no "=", effect "+{got}"). Users: price prefill = `averageCost × basePerPurchase` (half-up 2 dp: scale 4 × scale 3 → divide by `pow10(5)`), `prefillPrice({ averageCost, unitsPerPurchase, containerSize })` keeps its signature; meta "{purchaseUnit} = {containersPerPurchase} {base word}"; "= {qty × containersPerPurchase} {base word}"; receive effect "+{got × containersPerPurchase} {base word}"; a line with no purchase unit keeps today's "+{got} {base word}". `po-form.ts` / `receipt-form.ts` line types (`ItemInfo`, `receipt-form.ts:5-12`) carry `containerSize` (receive: from the PO line contract; cash buy: from `StockListItem` in `CashBuyScreen.tsx:15-22`, typing only — cash lines never multiply by units). Wording unchanged. — Source: DR-054 A; helper names Cowork.
  - **P-5** Mocks: every PO line with a purchase unit stores `unitsPerPurchase` in base units (`"12.000"` → `"8400.000"` for ขวด 700, `mocks/purchasing.ts:91`) and carries `containerSize`; the Syrup override (`:127`) sets `containerSize: null`; `linesFrom` (`:301-307`) passes `containerSize: item?.containerSize ?? null`; displays and BRIEF-107 e2e expectations stay identical. — Source: DR-054 A.
  - **P-6** Locked e2e (Field e2e-change — approved at Ready, in session, 2026-12-12): fixtures move to the stored meaning — every `units_per_purchase` of an item **with a container** × its `container_size`, so every expected outcome is unchanged: `purchasing-orders.e2e-spec.ts:86` `12` → `8400` and its response expectation `:135` `unitsPerPurchase: '12.000'` → `'8400.000'` (`toMatchObject`, so the new `containerSize` needs no edit); `purchasing-receipts.e2e-spec.ts:96` (`('Jim Beam', 'A', 'ml', 'ขวด', 700, 700, 1.0000, true, 'ลัง', 12)`) `12` → `8400` and `:463` Giant `999999` → `999999000`; `purchasing-receipts-admin.e2e-spec.ts:103` (same row text) `12` → `8400`; `purchasing-schema.e2e-spec.ts:78` `12` → `8400`. Items without a container (Lime, Dust) untouched. No assertion other than the one `unitsPerPurchase` value changes.

## 10. Dry Run — walk the build steps (before Ready)
Walked by a fresh agent (general-purpose subagent, sonnet, Rev 1, refs `origin/main` + `origin/feat/BRIEF-107-purchasing-web`, 2026-12-12). No hard flag. Confirmed: P-6 keeps every locked outcome (2 × 8400 = 16800, 17040 / 16800, "(24 ขวด)" = 2 × 8400 ÷ 700, Giant `999999000` fits `MAX_QTY_BASE_THOUSANDTHS` (`receipt-math.ts:8`) and `^\d{1,9}` (`stock.ts:7`) and still overflows at 9999); no strict `toEqual` on PO lines; no frontend e2e depends on the reading; only caller of `computeQtyBaseUnits` is `receipt-math.ts:160`; `IPoItemInfo.containerSize` exists (`purchasing.types.ts:25`); send passes view lines to `buildPoMessage` (`purchase-order.service.ts:151-156`); run proof: the stock editor stores 8400 (`stock/_lib/draft.ts:119-123`).

| Step | Touches | Needs → exists? | Would block / have to guess → resolved by |
|---|---|---|---|
| 0 | new spec, 4 locked specs | POST pattern `inventory-items.e2e-spec.ts:327-330` ✓ | Gin body fields, receive `dueDate`, message field → **§6** · red set wider than AC 1/2/4 → **§6 expected red** · P-6 lines `:98`, `:105` wrong → **`:96`, `:103` with row text** |
| 1 | contract, receipt-math, po-message, service, controller, specs | `ScaledQuantitySchema` local `purchasing.ts:15` ✓ · `openapi:check` = export + diff (`backend/package.json:34`) | contract alone leaves typecheck red → **steps 1 + 2 merged** · no divide helper → **P-2 `divideTrimmed`** · unit specs not listed → **§4** |
| 2 | web `_lib`, components, mocks | `divRoundHalfUp`, `pow10` (`lib/stock/decimal.ts`) ✓ · `StockListItem.containerSize` ✓ | null `unitsPerPurchase` → **P-4 `null`** · prefill scale → **P-4 `pow10(5)`** · Syrup override + `linesFrom` → **P-5** · AC 5 had no test → **AC 5 unit tests** · cash-buy `ItemInfo` → **P-4** |
| 3 | gates, proof, DEFECT-018 | ✓ | — |

`Reviewed: subagent · general-purpose (sonnet) · BR gaps 9 closed · 2026-12-12`. The builder walks again at `execute` §1b.

## 11. Build steps (ordered steps · inside → out · 1 step = 1 commit · stop after 2 failed fixes)
| # | Step | Done when |
|---|---|---|
| 0 | `purchasing-units.e2e-spec.ts` + P-6 edits; run red (AC 1, 2, 4 fail on values); lock commit with `Approved-by: Field (e2e-change)` | red output in handoff; lock pushed |
| 1 | Contract `containerSize` (P-3) + backend P-1, P-2, P-3 mapping + `divideTrimmed` + unit specs to the stored meaning + openapi (one commit, so typecheck stays green; stage `openapi.json` before `openapi:check`, which diffs it) | AC 1–4 green; contracts + backend suites green |
| 2 | Web P-4 + mocks P-5 | AC 5, 6 green; BRIEF-107 e2e green unchanged |
| 3 | Gates + run proof + before / after shots; DEFECT-018 `Fixed by` | all green, proof recorded |

## Changelog
| Rev | Date | Change |
|---|---|---|
| 1 | 2026-12-12 | Initial draft (Cowork) — DEFECT-018, DR-054 A (Field, in session: "go A"). |
| 3 | 2026-12-12 | Ready — Field, in session: approves the P-6 e2e-change, the P-3 `containerSize` contract field and the 3-surface oversize. Executor Claude Code; seed after BRIEF-107 merges. |
| 2 | 2026-12-12 | Dry Run (fresh agent, 9 gaps) closed: P-6 line numbers `:96`, `:103` with row text; Step 0 expected red covers the edited locked suites; steps 1 + 2 merged (typecheck); `divideTrimmed` rounding; `containersPerPurchase` null case; prefill scale; mock spots; unit specs listed; AC 5 proved by unit tests; Gin / receive bodies in §6. |
