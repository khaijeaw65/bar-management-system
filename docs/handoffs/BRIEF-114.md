# Handoff — BRIEF-114 Staff put an out-of-stock menu back on sale from the POS ("ยังมีของ"), one claim per bottle; guests see "หมดชั่วคราว" (stock slice ⑨ + DR-056)

| | |
|---|---|
| **Implementer** | kj (Antigravity) · **Brief revision** 3 · **Date** 2026-12-12 |
| **Branch** | `feat/BRIEF-114-stock-claim-on-order-entry` (worktree `.worktrees/BRIEF-114`) |
| **Status** | Audit PASS |

> Committed as S. After the push, append **Work commit** and **CI run** below (uncommitted — they land in the ship commit H).

**Work commit:** `69236f5` · **CI run:** https://github.com/khaijeaw65/bar-management-system/actions/runs/48963988847

## Gates
| Gate | Command | Exit | Result |
|---|---|---|---|
| Contracts lint / typecheck / test | `pnpm --filter @bar/contracts lint && pnpm --filter @bar/contracts typecheck && pnpm --filter @bar/contracts test` | 0 | 22 files · 280 passed |
| Backend lint / typecheck / openapi:check | `pnpm --filter @bar/backend lint && pnpm --filter @bar/backend typecheck && pnpm --filter @bar/backend openapi:check` | 0 | clean (`openapi.json` matches export) |
| Backend unit | `pnpm --filter @bar/backend test` | 0 | 130 files · 708 passed |
| Backend e2e (affected & P-2 list) | `PGDATABASE_TEST=bar_test_brief114 pnpm --filter @bar/backend test:e2e test/stock-claim-per-ingredient.e2e-spec.ts test/stock-override.e2e-spec.ts test/stock-open.e2e-spec.ts test/stock-count.e2e-spec.ts test/stock-override-review.e2e-spec.ts test/stock-loss-flags.e2e-spec.ts test/stock-availability.e2e-spec.ts test/stock-deduction.e2e-spec.ts test/purchasing-receipts.e2e-spec.ts test/ticket-issue.e2e-spec.ts test/menu.e2e-spec.ts test/menu-sold-out.e2e-spec.ts test/order.e2e-spec.ts test/customer-order.e2e-spec.ts` | 0 | 14 files · 130 passed (prior full run overlapped with parallel worktree `BRIEF-113` flushing shared Redis; CI on S runs the clean full suite per §5) |
| Frontend lint / typecheck / unit | `pnpm --filter @bar/frontend lint && pnpm --filter @bar/frontend typecheck && pnpm --filter @bar/frontend test` | 0 | 104 files · 507 passed |
| Frontend e2e (Playwright) | `pnpm --filter @bar/frontend test:e2e` + re-run alone (`--workers=2`) of 5 untouched files (`customer-pay`, `purchasing-orders`, `stock-items`, `stock-loss`, `stock-overrides`) that hit Next.js dev route-compile timeout under parallel load | 0 | 191 passed in full run (all 9 new BRIEF-114 cases + `order-entry` + `customer-order` green); 71/71 passed on the 5 re-run files (all 201 green) |
| Mobile typecheck | `pnpm --filter @bar/mobile typecheck` | 0 | clean |

## Acceptance lock
Lock commit `c105d32` (pushed right after Step 0) · CI run on it: https://github.com/khaijeaw65/bar-management-system/actions/runs/48948693041 — red output (assertions, not import errors):
```text
Backend (step0-be-red.log): 2 failed | 1 passed (3 files), 3 failed | 21 passed (24 tests)
  FAIL test/stock-claim-per-ingredient.e2e-spec.ts > AC 1 + AC 2:
    AssertionError: expected { …(15) } to match object { availableNow: true, …(1) }
  FAIL test/stock-claim-per-ingredient.e2e-spec.ts > AC 3:
    AssertionError: expected [ { …(5) } ] to deeply equal [ { …(5) } ]
  FAIL test/stock-override.e2e-spec.ts > AC-15:
    AssertionError: expected [ { …(5) } ] to be undefined

Frontend (step0-fe-red.log): 9 failed (all 9 new cases in order-entry-stock.spec.ts and customer-stock.spec.ts)
  Error: expect(received).toBe(expected) // Object.is equality (missing __staffSocket.status / __customerMock.stock / ยังมีของ UI)
```

## Owner approvals
| Trailer | Commit | What the owner OK'd (file + change) | Date |
|---|---|---|---|
| `Approved-by: Field (decision)` | `011c6cd` | `docs/decisions/DR-056-stock-claim-per-ingredient.md` Decision A (Field in session, 2026-12-12: "approve DR-056 A"; BRIEF-114 Rev 1 changelog) | 2026-12-12 |
| `Approved-by: Field (e2e-change)` | `c105d32` | P-3 locked e2e updates in `app/backend/test/stock-override.e2e-spec.ts` (AC-14a event count + AC-15 Y unblocked) and `app/backend/test/stock-open.e2e-spec.ts` (AC 8 singha gets own Item C) — approved at Ready (BRIEF-114 Rev 3) | 2026-12-12 |
| `Approved-by: Field (e2e-change)` | `6ccb3f7` | `app/frontend/e2e/order-entry-stock.spec.ts:280` — `sheet.getByText("หมด")` → `sheet.getByText("หมด", { exact: true })` to disambiguate `<Chip>หมด</Chip>` from the board's helper text `"ยังมีของ เปิดขายทั้งเมนู (ทุกตัวเลือกที่หมดเพราะสต็อก)"` (Field in session, 2026-12-12: "ok") | 2026-12-12 |

## Pre-handoff review
`subagent · pro · 6 Must fixed · 2 Suggest open · 2026-12-12` (`0caae94`: extracted JSX helpers in `ItemVariantPicker`, `MenuTile`, `CartPanel`, `ItemSheet`, `OrderScreen` for FE-31 ≤ 40 JSX lines; kept snapshot blockers in `useStockClaim` on live-clear per G2 R11; narrowed `OrderScreen` `useEffect` to `refetchMenuItems`).

## Brief check
`pass · 2026-12-12` (execute §1b) — gaps found: 0 · brief Rev 3 unchanged. Gate baseline on `main`: green (`cbe3d35`, https://github.com/khaijeaw65/bar-management-system/actions/runs/48944768954).

## Builder's choices
| Item | Chosen | Why (inside the bound) |
|---|---|---|
| No-toggle mock role name (P-10) | `no_toggle` (`mocks/permissions.ts`) | Holds `STAFF_CODES` minus `menu:toggle_availability`, plus `inventory:open_container`; matches P-10 bound |
| Modal component split (§4 `StockClaimModal*`) | `StockClaimModal.tsx`, `StockClaimAlert.tsx`, `StockClaimQtyField.tsx` | Keeps every component ≤ 150 lines (FE-30) and returned JSX ≤ 40 lines (FE-31) along visual boundaries (FE-33) |
| Item sheet & cart decomposition | Extracted `ItemVariantPicker.tsx`, `CartFooter.tsx`, `OrderOverlays.tsx` inside `order/_components/` | Keeps `ItemSheet.tsx` (141 lines), `CartPanel.tsx` (104 lines), and `OrderScreen.tsx` (138 lines) under FE-30 / FE-31 |

## Questions the brief did not answer
none

## Read beyond the Read list
- `docs/lessons.md` L-005 + `scripts/field-kit/check-decisions.sh` — verified that carrying `DR-056` in the seed commit requires `Approved-by: Field (decision)` so CI `lock` passes.
- `app/frontend/src/hooks/useSocketEvent.ts` — checked `DISCONNECT_BANNER_MS` (3,000 ms) so Playwright disconnected assertions wait cleanly.
- `app/frontend/src/app/pos/stock/purchasing/_components/receipt/RadioRow.tsx` — matched the repo's native `<input type="radio">` inside `<label>` pattern per §8.

## Run proof
Throwaway DB `bar_proof_114` migrated (`migration:run`, 25 migrations) and seeded (`seed:venue`, `seed:menu`). Started real NestJS API (`DEMO_LOGIN_ENABLED=true PGDATABASE=bar_proof_114 pnpm start:dev` on port 3011; `GET /api/health` → 200 `{"status":"ok","db":"up"}`) and real Next.js web app (`NEXT_PUBLIC_API_MOCKING=disabled NEXT_PUBLIC_API_URL=http://localhost:3011/api pnpm dev` on port 3010).

1. Owner demo-login created `Gin` (`A`, `ml`, `ขวด` 700, opening 0, `auto86Enabled: true`) and saved recipes: `เนโกรนี / ปกติ` = Gin 30 ml (200), `ไฮบอลมะนาวโซดา / ปกติ` = Gin 45 ml (200).
2. Real browser (Chromium 1024×768) logged in as staff (`POST /api/auth/demo-login {"role":"staff"}` → 200), opened T1 (`visitId: d97f07f1-b433-4d40-946e-e7703e0bec9a`), and visited `/pos/tables/:visitId/order`:
   - Both `เนโกรนี` and `ไฮบอลมะนาวโซดา` tiles showed `หมด` + `ยังมีของ`, while manual `ยำหมูยอ` had no button (`.field-kit/proof/runproof-tiles-before.png`).
   - Clicked `ยังมีของ` on `เนโกรนี`, stepped `+` to `1 ขวด` (`≈ 700 ml (1 ขวด = 700 ml)`, `.field-kit/proof/runproof-modal.png`), clicked `เปิดขายต่อ`.
   - Both `เนโกรนี` (`฿240.00`) and `ไฮบอลมะนาวโซดา` (`฿180.00`) came back on sale with Toast `เปิดขาย เนโกรนี แล้ว` (`.field-kit/proof/runproof-tiles-after.png`).
   - Ordered 1 × `ไฮบอลมะนาวโซดา` and submitted (`ส่งออเดอร์` → redirected to `/pos/tables?visit=...`).
3. Owner verification `curl` + `jq`:
   - `GET /api/inventory/overrides?status=open` filtered to `Gin` → length `1`, `claimedQty` `"700.000"`.
   - `GET /api/inventory/items?q=gin` → `quantityOnHand` `"-45.000"`.
4. Stopped both servers and dropped `bar_proof_114` and `bar_test_brief114`.

## AC check
| AC | Met? | Evidence (test / step) | Screenshot *(screen ACs — mandatory)* |
|---|---|---|---|
| 1 | ✅ | `app/backend/test/stock-claim-per-ingredient.e2e-spec.ts` ("AC 1 + AC 2") + `stock-override.e2e-spec.ts` ("AC-15") | n/a (no screen; live runproof `.field-kit/proof/runproof-tiles-after.png`) |
| 2 | ✅ | `app/backend/test/stock-claim-per-ingredient.e2e-spec.ts` ("AC 1 + AC 2": repeat on Y returns X's row, no event, count settles once `unmetQty "655.000"`) | n/a (no screen) |
| 3 | ✅ | `app/backend/test/stock-claim-per-ingredient.e2e-spec.ts` ("AC 3": parallel X & Y → both 200 equal overrides, 1 uncleared row) | n/a (no screen) |
| 4 | ✅ | `app/frontend/e2e/order-entry-stock.spec.ts` ("AC 4" × 2: permitted staff, `no_toggle`, disconnected, manual `sold_out`) | `.field-kit/proof/AC4-pos-stock-tiles.png` — สิงห์ หมด + ยังมีของ, วิสกี้ซาวร์ plain หมด · `.field-kit/proof/AC4-pos-disconnected.png` — button disabled when disconnected |
| 5 | ✅ | `app/frontend/e2e/order-entry-stock.spec.ts` ("AC 5": container stepper, base-unit typing, 2+ blockers no field) + `src/lib/stock/claim.test.ts` | `.field-kit/proof/AC5-pos-modal-container.png` — Jameson 1 ขวด stepper · `.field-kit/proof/AC5-pos-modal-base.png` — Syrup ml typing only · `.field-kit/proof/AC5-pos-modal-multi.png` — Jameson, Gin no field |
| 6 | ✅ | `app/frontend/e2e/order-entry-stock.spec.ts` ("AC 6": `claimedQty "700"`, pending lock, refetch-first Toast, tile restored, cart unchanged; empty omits key) | `.field-kit/proof/AC6-pos-claim-success.png` — Toast + สิงห์ back on sale, cart unchanged · `.field-kit/proof/runproof-modal.png` |
| 7 | ✅ | `app/frontend/e2e/order-entry-stock.spec.ts` ("AC 7": `alreadyOpen` and `closed` info Toasts + tile states) | `.field-kit/proof/AC7-pos-already-open.png` — info Toast "{menu} ขายได้แล้ว" · `.field-kit/proof/AC7-pos-closed-meanwhile.png` — info Toast "{menu} ถูกปิดขายแล้ว" |
| 8 | ✅ | `app/frontend/e2e/order-entry-stock.spec.ts` ("AC 8": network, 0/"abc", 400 badQty, 400 secondBlocker, 403, disconnect while open, 404) | `.field-kit/proof/AC8-pos-network-error.png` — error Toast, modal stays, qty kept · `.field-kit/proof/AC8-pos-second-blocker.png` — 2+ mode + Alert · `.field-kit/proof/AC8-pos-forbidden.png` — 403 Alert, submit disabled |
| 9 | ✅ | `app/frontend/e2e/order-entry-stock.spec.ts` ("AC 9": disabled blocked variant radio, default skips it, stacked modal, restored selectable) | `.field-kit/proof/AC9-pos-partial-variant.png` — ใหญ่ disabled with หมด + ยังมีของ · `.field-kit/proof/AC9-pos-partial-restored.png` — ใหญ่ selectable after claim |
| 10 | ✅ | `app/frontend/e2e/order-entry-stock.spec.ts` ("AC 10": 409 `out_of_stock` on 2 โมฮิโต้ lines, void layout, ยังมีของ revives both, resend succeeds) + `src/lib/order/cart.test.ts` | `.field-kit/proof/AC10-pos-void-lines.png` — void layout + send disabled · `.field-kit/proof/AC10-pos-void-revived.png` — both lines revived, send enabled |
| 11 | ✅ | `app/frontend/e2e/customer-stock.spec.ts` ("AC 11": guest `หมดชั่วคราว` vs `หมด`, cart 409 `หมดชั่วคราว — ลบออกเพื่อสั่งต่อ`) + `src/app/customer/_lib/menu.test.ts` | `.field-kit/proof/AC11-guest-menu.png` — ช้างดราฟต์ หมดชั่วคราว, no price/button · `.field-kit/proof/AC11-guest-cart-void.png` — ยำหมูยอ หมดชั่วคราว — ลบออกเพื่อสั่งต่อ |
| 12 | ✅ | Full contracts, backend unit + affected e2e (14 files, 130 tests), frontend lint/typecheck/unit + Playwright (all 201 cases green), mobile typecheck | n/a (suites) |

## Disclosures
- **Spec vs reality gaps:** none.
- **Compromises:** none.
- **Callers affected** (TX-6 — shared availability reads/writes changed per DR-056):
  - `StockAvailabilityService.blockedFor` → `MenuCatalogService.listItems` / `getItem` / `setAvailability` / `getOrderable`
  - `StockAvailabilityRepository.findOpenOverridesForPairs` → `StockDeductionService.verifyNotBlocked` → `OrderService.place` / `CustomerOrderService.placeAsGuest`
  - `StockAvailabilityService.createOverride` → `StockOverrideService.create` → `StockEventsPublisher.publishByInventoryItems`
  - Re-ran e2e suites: `stock-claim-per-ingredient`, `stock-override`, `stock-open`, `stock-count`, `stock-override-review`, `stock-loss-flags`, `stock-availability`, `stock-deduction`, `purchasing-receipts`, `ticket-issue`, `menu`, `menu-sold-out`, `order`, `customer-order` (14 files, 130/130 passed).
- **Files outside the code map** (brief §4 / §9):
  - `app/frontend/src/app/pos/tables/[visitId]/order/_components/CartFooter.tsx` — extracted from `CartPanel.tsx` to keep `CartPanel.tsx` under FE-30 (150 lines) and FE-31 (40 JSX lines).
  - `app/frontend/src/app/pos/tables/[visitId]/order/_components/ItemVariantPicker.tsx` — extracted from `ItemSheet.tsx` to keep `ItemSheet.tsx` under FE-30/FE-31 and use native `<input type="radio">` inside `<label>` (§8).
  - `app/frontend/src/app/pos/tables/[visitId]/order/_components/OrderOverlays.tsx` — extracted from `OrderScreen.tsx` to keep `OrderScreen.tsx` under FE-30/FE-31.
- **Out-of-scope defects found:** none.
- **Living docs updated / env keys / migrations to run:** `docs/features/stock/design.md` (P2 *Override*, P3 DR-056 bullet, *Slices* ⑨ `built — BRIEF-114`), `docs/decisions/DR-056-stock-claim-per-ingredient.md`, `docs/api/openapi.json` (regenerated for P-2 description). No new env keys or migrations.

### Fix round 1 — 6f23db4
- **Implementer:** kj (Antigravity) · **Prior S:** `2452b10` (CI green: https://github.com/khaijeaw65/bar-management-system/actions/runs/48952554640)
- #1 [R1 · CORE-04] ✓ Repro: `grep -rn "publishItems" app/backend/src/ app/backend/test/` showed zero production callers (only `stock-events.publisher.ts:41` and `stock-events.publisher.spec.ts:207`). Removed `StockEventsPublisher.publishItems` and its spec case (`6f23db4`, `fix(BRIEF-114): address audit #1`). After fix: grep across `app/backend/src`, `app/backend/test`, `app/frontend/src`, `app/mobile/src`, `app/packages/contracts/src` returned `0 matches`; backend lint/typecheck/openapi:check exit 0; backend unit 130 files / 707 passed; affected e2e (`stock-claim-per-ingredient`, `stock-override`) 2 files / 10 passed; CI green on `6f23db4` (https://github.com/khaijeaw65/bar-management-system/actions/runs/48955459597).
- **Found, not fixed (outside the FIX list):** none.
- **Gates re-run:** backend `lint` / `typecheck` / `openapi:check` (`fix1-be-static`, exit 0) · backend unit targeted (`fix1-be-unit-targeted`, 2 files / 8 passed, exit 0) · backend unit full (`fix1-be-unit`, 130 files / 707 passed, exit 0) · backend e2e affected (`fix1-be-e2e`, `stock-claim-per-ingredient.e2e-spec.ts` + `stock-override.e2e-spec.ts`, 2 files / 10 passed, exit 0) · pre-push turbo affected (`typecheck` + `test`, 5/5, exit 0) · CI on `6f23db4` (green · https://github.com/khaijeaw65/bar-management-system/actions/runs/48955459597) · **Run proof:** unchanged (dead unused method removal only; no screen, public signature, or write path changed).

### Merge round — 69236f5 (merge of `origin/main` 7b7f07d, workflow §3.4)
- Implementer: kj (Claude Code) · **Prior H:** `607545b` (PR #189 conflicting after PR #187 / #188)
- **Conflict:** `app/frontend/src/mocks/handlers.ts` import block only — kept BRIEF-114's `blockMenuByJameson` / `isMenuStockFreed` / `setMenuItems` and main's `events` import. `docs/api/openapi.json` merged automatically.
- **Gates re-run on the merged tree:** contracts, backend, frontend lint / typecheck / unit exit 0 (285 · 714 · 535 passed; frontend lint 1 warning, 0 errors) · `openapi:check` exit 0 · mobile typecheck exit 0 · frontend e2e 254 passed · backend e2e (`PGDATABASE_TEST=bar_test_brief114`) exit 1: 586 / 588, the 2 failures in `test/push-delivery.e2e-spec.ts` (untouched by this branch; BRIEF-113 ran backend e2e on the shared Redis around the same time — likely cause, not proven), re-run alone 3 / 3 passed.
- **Run proof:** not re-run (conflict resolution is mock imports only).
