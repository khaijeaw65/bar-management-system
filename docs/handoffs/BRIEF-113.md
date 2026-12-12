# Handoff — BRIEF-113 The manager sees what to order and makes one draft PO per supplier in one tap (purchasing slices ④ + ⑧ — reorder)

| | |
|---|---|
| **Implementer** | kj — build steps 0–5 in an earlier session on 2026-12-12 (commits `17bd613` … `3e43bd5`; tool not recorded in the branch) · step 6 (gates re-run, run proof, pre-handoff review, handoff): kj (Claude Code, Opus 5.5) · **Brief revision** 4 · **Date** 2026-12-12 |
| **Branch** | `feat/BRIEF-113-purchasing-reorder` (worktree `.worktrees/BRIEF-113`) |
| **Status** | Audit PASS |

> Committed as S. After the push, append **Work commit** and **CI run** below (uncommitted — they land in the ship commit H).

**Work commit:** `3cee3c6` · **CI run:** https://github.com/khaijeaw65/bar-management-system/actions/runs/48968447375 (green; an earlier S `35fee23` was red on a 15 s timeout in `PoliciesScreen.test.tsx`, outside the diff, run 48966714684 — superseded by the merge of `origin/main`)

## Gates
All through `scripts/field-kit/run.sh` from the worktree root, re-run in this session at `3e43bd5` (= `origin/main` merged) and, for the backend after the review fix `321c4f0` (backend files only), at `321c4f0`; logs in `.field-kit/logs/g-*.log`. Backend e2e ran on its own DB `bar_test_brief113` and a throwaway Redis (`redis-brief-113`, port 6391). While `SKIP_E2E` is on in CI, these local e2e exits are the e2e evidence (brief §5).

| Gate | Command | Exit | Result |
|---|---|---|---|
| Contracts | `pnpm --filter @bar/contracts lint && … typecheck && … test` | 0 | 22 files / 287 passed (`g-contracts.log`) |
| Backend lint + typecheck + unit | `pnpm --filter @bar/backend lint && … typecheck && … test` | 0 | 134 files / 726 passed (`g-backend.log`, at `321c4f0`) |
| Backend e2e | `PGDATABASE_TEST=bar_test_brief113 REDIS_URL=redis://127.0.0.1:6391 pnpm --filter @bar/backend test:e2e` | 0 | 80 files / 590 passed (`g-backend-e2e-4.log`, at `321c4f0`) |
| OpenAPI | `pnpm --filter @bar/backend openapi:check` | 0 | no diff (`g-openapi.log`, at `321c4f0`) |
| Frontend lint + typecheck + unit | `pnpm --filter @bar/frontend lint && … typecheck && … test` | 0 | 111 files / 532 passed (`g-frontend.log`) |
| Frontend e2e | `pnpm --filter @bar/frontend test:e2e` | 0 | 258 passed (`g-frontend-e2e.log`) |
| Mobile | `pnpm --filter @bar/mobile typecheck` | 0 | (`g-mobile.log`) |

Earlier red backend e2e runs in this session, all outside the diff and all environmental: (1) shared Redis while the run-proof API's BullMQ workers were up → 3 queue specs (`payment` expiry, `push-delivery` AC-3/5) (`g-backend-e2e.log`, first run); (2) `iam-guard` AC-5 once, green alone together with `purchasing-reorder` (`iam-guard-solo.log`); (3) a starved run at load 15–20 (924 s, 30 s hook timeouts, "Connection terminated") (`g-backend-e2e-2.log`); one run stopped by the owner as too slow. The run-proof servers were stopped and `bar_proof_113` dropped (owner OK) before the final runs. The first frontend e2e attempt could not start while the run-proof `next dev` held `app/frontend`.

**After merging `origin/main` (BRIEF-114, BRIEF-115; only shared file `docs/api/openapi.json`, clean) — merge `5ef1d92`:**

| Gate | Exit | Result |
|---|---|---|
| OpenAPI check | 0 | no diff (`m-openapi.log`) |
| Contracts lint + typecheck + unit | 0 | 22 / 287 passed (`m-contracts.log`) |
| Backend lint + typecheck + unit | 0 | 134 / 728 passed (`m-backend.log`) |
| Frontend lint + typecheck + unit | 0 | 114 / 558 passed (`m-frontend.log`) |
| Mobile typecheck | 0 | (`m-mobile.log`) |
| Backend e2e (same env as above) | 1 → 0 | full run 591 / 592: `demo-login` "logs in as demo owner" 404 at load avg 54–69 (`m-backend-e2e.log`); that spec alone 9 / 9 (`demo-solo.log`) |
| Frontend e2e | 1 → 0 | full run 278 passed, 7 failed in specs outside the diff (events-report, order-entry-stock, settings-staff, stock-count-sheet, stock-overrides, stock-items, venue-page) at load avg 54–69 (`m-frontend-e2e.log`); those 7 files + both purchasing specs re-run: 124 / 124 (`m-frontend-e2e-retry.log`) |

No clean full-suite e2e run exists at the merge commit, because the host load spiked. Full suites were green at `321c4f0`, above.

`--no-verify` not used. The first pre-push hook run of S failed under load; the plain retry passed.

## Acceptance lock
Lock commit `17bd613` (pushed right after Step 0) · CI run on it: https://github.com/khaijeaw65/bar-management-system/actions/runs/48951454943 (green; CI skips e2e). Red output, assertions not import errors (`.field-kit/logs/step0-be-red.log`, `step0-fe-red.log`):
```text
backend: 4 failed — AC 1-3 AssertionError: expected 404 to be 200 · AC 4 expected 404 to be 201 ·
  AC 5 expected 404 to be 200 · AC 6 expected 404 to be 403
web: AC 7 sub-tab list — expect(locator).toHaveText(expected) failed (ต้องสั่ง missing, incl. the P-12 line in
  purchasing-orders.spec.ts:118) · AC 7–11 — expect(locator).toBeVisible() failed (no reorder screen)
```
Already true before the build: none.

## Owner approvals
| Trailer | Commit | What the owner OK'd (file + change) | Date |
|---|---|---|---|
| `Approved-by: Field (e2e-change)` | `17bd613` | P-12: `app/frontend/e2e/purchasing-orders.spec.ts:118` → `["ต้องสั่ง", "ใบสั่งซื้อ", "รับของ / ใบเสร็จ", "ผู้ขาย"]` — approved at Ready (brief §9 P-12, Rev 3) | 2026-12-12 |
| `Approved-by: Field (e2e-change)` | `8500298` | `app/frontend/e2e/purchasing-reorder.spec.ts` after the lock: checkbox clicks go through the label (HeroUI v3, BRIEF-112 `1ff5d93` precedent) · AC 11 at 390 checks `<main>` fits instead of the document (shared POS top bar, BRIEF-107 / 112 precedent) and the bar width equals the card width instead of `> 300`. OK given in the earlier build session — **not witnessed in the step-6 session; Field please confirm this row** | 2026-12-12 |

## Pre-handoff review
subagent · sonnet (fresh context, reviews.md §5 CODE-1…4) · 1 Must fixed (`321c4f0`: new unit specs used `as unknown as` doubles, CORE-01 → prototype-based typed fakes) · 4 Suggest: 1 fixed (`321c4f0`: unreachable early return in `appendToGroup`), 1 fixed with a WHY comment (inventory's copy of the item message — inventory may not import purchasing), 2 disclosed (`LIMIT 500`, `design.md` edit — below) · 2026-12-12

## Brief check
pass · 2026-12-12 (execute §1b) — gaps found: 2 · closed in session (brief Rev 4: signed `QuantitySchema` for `quantityOnHand`; supplier lock as a separate `ORDER BY id FOR KEY SHARE` query; `Depends on` refreshed). Re-checked at step 6: `check-brief.sh` pass. Gate baseline on `main`: green (lock-commit CI run 48951454943 on top of `origin/main`).

## Builder's choices
| Item | Chosen | Why (inside the bound) |
|---|---|---|
| File split under `reorder/` and `_lib/reorder.ts` | `reorder/_components/` ReorderScreen, ReorderGroupCard, ReorderDesktopTable, ReorderDesktopRow, ReorderPhoneRow, ReorderSourceCell, ReorderBar · `_hooks/useReorder.ts` · pure grouping / totals / n / key logic in `_lib/reorder.ts` (unit-tested) | FE-30 … FE-33 |
| Reorder list bound | `REORDER_LIST_LIMIT = 500` in `reorder.sql.ts` (one query, no paging, as P-2 says) | NEST-44 / NEST-53 require a limit on every list query; same cap as the stock list. A shop with > 500 rows to order would see the first 500 by name — **Field: say if P-2 meant no cap at all** |
| Newest open request | `LEFT JOIN LATERAL … ORDER BY created_at DESC, id DESC LIMIT 1` | the bound, and P-2's own wording |

## Questions the brief did not answer
- `reorder.types.ts` (application-level row / result types) is not in the code map; split out to keep `reorder.service.ts` under NEST-70. See *Files outside the code map*.
- Two locked web-spec assertions only failed once the screen existed (HeroUI checkbox input under its label; 390 document width is set by the shared top bar). Changed with Field's e2e-change OK (above).

## Read beyond the Read list
- `docs/briefs/BRIEF-099*.md` §7 — the run-proof stack recipe §7 points to.
- `docs/briefs/BRIEF-112*.md` / `docs/handoffs/BRIEF-112.md` — precedents for the two e2e-change fixes and handoff form.

## Run proof
Stack per BRIEF-099 §7 with `bar_proof_113`: API `:3011` (`app/backend/dist/main` from this worktree, `PGDATABASE=bar_proof_113`) and web `:3010`; migrations run; `/api/health` 200. Owner through the screens: stock item Gin (A, ml, ขวด 700, opening 0, เตือนที่ 1 ขวด, ลัง = 12 ขวด) → supplier เจริญผล ลิคเคอร์ (credit 30) → จัดซื้อ › ต้องสั่ง: Gin under ยังไม่มีผู้ขายประจำ → picked เจริญผล → row moved, checked → สร้างใบสั่งซื้อ 1 ใบ → Toast "สร้างร่างใบสั่งซื้อ 1 ใบ · PO-0001 เจริญผล ลิคเคอร์ — ตรวจแล้วกด ส่ง", list empty.
§7 curl (raw: `.field-kit/proof/runproof-api.txt`): `PO-0001` · `draft` · `เจริญผล ลิคเคอร์` · Gin `"1.000"` · `"8400.000"`; reorder length `0` — all as expected.
- `.field-kit/proof/RP-reorder-before-live.png` — live: Gin under เจริญผล after the pick, button "สร้างใบสั่งซื้อ 1 ใบ" (ราคา "—": no average cost yet)
- `.field-kit/proof/RP-reorder-after-live.png` — live: success Toast with ดูใบสั่งซื้อ, "ไม่มีของต้องสั่ง"

## AC check
| AC | Met? | Evidence (test / step) | Screenshot *(screen ACs — mandatory)* |
|---|---|---|---|
| 1 | ✅ | `purchasing-reorder.e2e-spec.ts` "AC 1-3" (8 fixtures → 4 rows, reasons, `suggestedQty`) · `reorder-math.spec.ts` · `reorder.typeorm-query.spec.ts` | n/a (no screen) |
| 2 | ✅ | e2e "AC 1-3" (two drafts in supplier-name order, `unassigned`, follow-up GET = Soda, Tonic) · unit: second-group failure rolls back (`reorder.service.spec.ts`) | n/a (no screen) |
| 3 | ✅ | e2e "AC 1-3" (replay, 409 `IDEMPOTENCY_KEY_REUSED`, missing / empty / non-UUID → 400) | n/a (no screen) |
| 4 | ✅ | e2e "AC 4" (held advisory lock, 2 waiters in `pg_locks`, one PO, `orders` vs `alreadyOrdered`) · unit: lock is the first statement, step-2 SQL `ORDER BY` id + `FOR KEY SHARE` | n/a (no screen) |
| 5 | ✅ | e2e "AC 5" · `stock-item-supplier.service.spec.ts` (lock before save) | n/a (no screen) |
| 6 | ✅ | e2e "AC 6" (403 × 3) | n/a (no screen) |
| 7 | ✅ | `purchasing-reorder.spec.ts` AC 7 · `purchasing-orders.spec.ts:118` | `.field-kit/proof/AC7-reorder-loaded.png` — four sub-tabs, เจริญผล / ช้างทอง / ยังไม่มีผู้ขายประจำ groups · `.field-kit/proof/AC7-reorder-denied.png` — staff "ไม่มีสิทธิ์" |
| 8 | ✅ | web AC 8 | `.field-kit/proof/AC8-reorder-loading.png` — skeleton · `.field-kit/proof/AC8-reorder-empty.png` — "ไม่มีของต้องสั่ง" + hint · `.field-kit/proof/AC8-reorder-error.png` — error + ลองอีกครั้ง |
| 9 | ✅ | web AC 9 (body + key, qty 0 inline, pending lock, same key on unchanged retry, new key after a qty change) · `_lib/reorder.test.ts` | `.field-kit/proof/AC9-reorder-created.png` — success Toast + ดูใบสั่งซื้อ |
| 10 | ✅ | web AC 10 (PUT body, row moves checked; failure Toast, row stays) | `.field-kit/proof/AC10-reorder-assigned.png` — Gin under เจริญผล, checked |
| 11 | ✅ | web AC 11 | `.field-kit/proof/AC11-reorder-1024.png` — table fits, names truncate · `.field-kit/proof/AC11-reorder-390.png` — cards, full-width bar |
| 12 | ✅ | all suites green — *Gates* | n/a |

## Disclosures
- **Spec vs reality gaps:** none beyond the two e2e-change fixes above.
- **Compromises:** the accepted limits of P-4 (reorder vs manual PO at the same moment; post-commit `finish` failure → retry returns `alreadyOrdered`) stand as written.
- **Callers affected:** `PurchaseOrderService` — only the two messages now come from `purchase-order.errors.ts` constants (code map) → `purchasing-orders` / `purchasing-receipts` e2e re-run green in the full backend e2e. `IStockItemRepository` gained `saveDefaultSupplier` → inventory unit and e2e green.
- **Files outside the code map** (brief §4 / §9):
  - `app/backend/src/modules/purchasing/application/reorder.types.ts` — row / result types for `ReorderService` and the query port, split out for NEST-70 file size.
  - `app/backend/src/modules/inventory/application/container-open.service.spec.ts`, `stock-item.service.spec.ts` — their fake `IStockItemRepository` classes must implement the new abstract method (one line each).
- **Out-of-scope defects found:** none.
- **Living docs updated / env keys / migrations to run:** `docs/features/purchasing/design.md` Slices ④ ⑧ marked built · `docs/api/openapi.json` regenerated · no env keys · no migrations (`inventory_item.default_supplier_id` already exists).
