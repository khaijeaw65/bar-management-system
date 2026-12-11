# Handoff — BRIEF-091 Purchasing: suppliers and purchase orders, with the Thai message to copy (purchasing slice ①)

| | |
|---|---|
| **Implementer** | kj (Antigravity) · **Brief revision** 4 · **Date** 2026-12-11 |
| **Branch** | `feat/BRIEF-091-purchasing-suppliers-po` (worktree `.worktrees/BRIEF-091`) |
| **Status** | Audit PASS |

> Committed as S. After the push, append **Work commit** and **CI run** below (uncommitted — they land in the ship commit H).

**Work commit:** `719a806` · **CI run:** https://github.com/khaijeaw65/bar-management-system/actions/runs/48756418740

## Gates
Run on the final code (`819bc8b`, merged with `origin/main` @ `6d62154`), with no dev backend running during `test:e2e`. `--no-verify` was not used.

| Gate | Command | Exit | Result |
|---|---|---|---|
| Setup (seed) | `pnpm install && pnpm --filter @bar/contracts build` | 0 | passed |
| Contracts build | `pnpm --filter @bar/contracts build` | 0 | passed |
| Contracts lint | `pnpm --filter @bar/contracts lint` | 0 | 0 warnings, 0 errors (51 files) |
| Contracts typecheck | `pnpm --filter @bar/contracts typecheck` | 0 | passed |
| Contracts test | `pnpm --filter @bar/contracts test` | 0 | 20 files, 197 passed |
| Backend lint | `pnpm --filter @bar/backend lint` | 0 | 0 warnings, 0 errors (574 files); `class files OK` |
| Backend typecheck | `pnpm --filter @bar/backend typecheck` | 0 | passed |
| Backend unit | `pnpm --filter @bar/backend test` | 0 | 85 files, 423 passed |
| Backend e2e | `pnpm --filter @bar/backend test:e2e` | 0 | 55 files, 391 passed (143.53s) |
| OpenAPI check | `pnpm --filter @bar/backend openapi:check` | 0 | `docs/api/openapi.json` matches export |
| Frontend typecheck | `pnpm --filter @bar/frontend typecheck` | 0 | passed (`next typegen && tsc --noEmit`) |
| Frontend test | `pnpm --filter @bar/frontend test` | 0 | 79 files, 371 passed |
| Mobile typecheck | `pnpm --filter @bar/mobile typecheck` | 0 | passed |
| Acceptance lock | `LOCK_BASE_REF=origin/main bash scripts/field-kit/check-lock.sh` | 0 | `lock: pass — BRIEF-091 locked at 75cab08 (10 files incl. runner config)` |
| DR decisions | `LOCK_BASE_REF=origin/main bash scripts/field-kit/check-decisions.sh` | 0 | `decisions: pass` |
| Brief check script | `bash scripts/field-kit/check-brief.sh docs/briefs/BRIEF-091-purchasing-suppliers-po.md` | 0 | `brief: pass — no vague wording` |

## Acceptance lock
Lock commit `75cab08` (pushed right after Step 0, with trailer `Approved-by: Field (e2e-change)` for P-13(a)(b)) · CI run on it: https://github.com/khaijeaw65/bar-management-system/actions/runs/48749655037 (failure, as expected).

Local red run of the 5 lock specs: `5 failed (5)` · `21 failed | 13 passed (34)`. Every new-behaviour case failed on an assertion; the 13 passes are untouched existing cases in `stock-schema` (3) and `updated-at-trigger` (10):
```text
× purchasing-schema.e2e-spec.ts (3 failed)       AC 1 present ([] != 5 tables), AC 1 down/up (PurchasingCore1763900000000 registered), AC 2 grants ([] != 2 rows)
× purchasing-suppliers.e2e-spec.ts (5 failed)    AC 3/7 (404 != 201), AC 4/5 (supplier table exists), AC 13 (404 != 403)
× purchasing-orders.e2e-spec.ts (10 failed)      AC 6/8/10/11/13/14a (404 != 201), AC 7/9/12/14b (supplier table exists)
× stock-schema.e2e-spec.ts (1 failed | 3 passed) AC 1 down/up (PurchasingCore1763900000000 is registered in migrations.ts)
× updated-at-trigger.e2e-spec.ts (2 failed | 10 passed) 23 triggers ([] 20 != 23), AC-5 (PurchasingCore1763900000000 is registered in migrations.ts)
```
Cases already true before the build: none.

## Owner approvals
| Trailer | Commit | What the owner OK'd (file + change) | Date |
|---|---|---|---|
| `Approved-by: Field (decision)` | `4f8e817` | DR-049 Option A (`line_no SMALLINT NOT NULL` + `UNIQUE` on `purchase_order_line` and `stock_receipt_line`) riding in the seed commit (`docs/decisions/DR-049-purchase-line-order.md`) | 2026-12-11 |
| `Approved-by: Field (e2e-change)` | `75cab08` | P-13(a)(b) in Step 0 lock commit: `stock-schema.e2e-spec.ts:75-92` (`PurchasingCore.down` before / `.up` after `StockCore`) and `updated-at-trigger.e2e-spec.ts:25-49,81,202-235` (20 → 23 tables, titles, `PurchasingCore` in AC-5) | 2026-12-11 |
| `Approved-by: Field (session)` | `7ae2900` | BRIEF-091 Rev 4 (`docs/briefs/BRIEF-091-purchasing-suppliers-po.md`): P-13(c) unlock + BRIEF-090 merge note | 2026-12-11 |
| `Approved-by: Field (e2e-change)` | `48457b9` | P-13(c) in Step 7: `iam-guard.e2e-spec.ts:181,186` (Manager 22 → 23, Owner 24 → 25) and `iam-staff.e2e-spec.ts:419` (Owner 24 → 25) | 2026-12-11 |

## Pre-handoff review
subagent (`research`, `flash`, fresh context on `git diff origin/main...HEAD` + brief + Read list + `core.md` + `backend.md` + `audit.md` §3 + handoff draft) · `1 Must fixed · 1 Suggest open · 2026-12-11`
- Fixed in `819bc8b`: Must `CODE-1 / R1 (NEST-15)` in `decimal-text.ts` (early return when `totalScale <= 2`, removed `else`); Suggest `CODE-1 / R1` in `purchase-order.service.ts` (`markSentInTx` passes loaded `supplier` to `loadAndAssemble` to avoid duplicate query).
- Open Suggest (`CODE-3`): `replaceAndSave` in `purchase-order.typeorm-repository.ts` writes `purchase_order` only when `supplierId` or `note` changes (matches `recipe.typeorm-repository.ts` pattern; line-only `PATCH` leaves `updated_at` unchanged). CODE-2 n/a (`UI: none`); CODE-4 (`1763900000000-PurchasingCore.ts`) passed.

## Brief check
`pass · 2026-12-11 · gaps 0 (Rev 3 at seed; Rev 4 closed P-13c unlock at Step 7)` (`check-brief.sh` pass; all Read list sections and `path:line` anchors verified).

Seed baseline on untouched worktree (`a9a1f23`, before BRIEF-090 merged): contracts 18/174, backend lint/typecheck, backend unit 71/372, `openapi:check`, frontend 79/371, and mobile typecheck all green. Local baseline `test:e2e` ran 3 times against shared `bar_test`/Redis DB 0 while `BRIEF-090` was executing concurrently and under high load: Run 1 (`15:42`) 49/50 (`push-delivery` AC-3/4 timeout); Run 2 (`15:44`) 47/50 (`push-delivery` AC-3, `payment` 401, `iam-guard` 501); individual re-run of those 3 specs passed 27/27; Run 3 (`15:49`, 292s) 48/50 (`push-delivery` AC-5 2/3 retries in 10s, `iam-admin` AC-8 404). `main` (`a9a1f23`) CI was green; final `test:e2e` after merge ran clean with no competing vitest processes (55/55, 391/391).

## Builder's choices
| Item | Chosen | Why (inside the bound) |
|---|---|---|
| Decimal / money arithmetic | `application/decimal-text.ts` using scaled `BigInt` (`trimDecimal`, `multiplyTrimmed`, `multiplyMoneyHalfUp`, `sumMoney`) | Exact decimal math with no JS float drift, no grouping separators, and no new package (P-5, P-9). |
| Service view / helper types | `application/purchase-order.types.ts` (`IPurchaseOrderView`, `IPurchaseOrderListView`, `ISendPurchaseOrderView`, `ISentPoOutcome`, `IAssemblePoInput`) | Keeps `PurchaseOrderService` compliant with `NEST-18` (class-only file) and `NEST-19` (≤ 3 params). |
| SQL & error helpers | `domain/purchase-order.errors.ts` (`InvalidPoCursorError`), `infrastructure/persistence/supplier.sql.ts`, `po-item.sql.ts`, `purchasing.entities.ts` | Inside `modules/purchasing/`; keeps repository/query files under 300 lines (`NEST-70`) and mirrors `inventory` conventions. |
| PATCH line replace | Delete PO's lines + insert numbered `line_no` 1…n inside `@Transactional()` | Explicitly bounded in §10 Builder's choice and P-7; `purchase_order_line` has no audit columns or child FKs. |

## Questions the brief did not answer
none

## Read beyond the Read list
- `docs/rules/core.md` (`CORE-01`…`CORE-07`), `docs/rules/reviews.md` (§2, §5), `docs/rules/workflow.md` (§3.3–3.5, §4).
- `app/backend/test/inventory-items.e2e-spec.ts`, `test/slip-ledger.e2e-spec.ts`, `test/iam-guard.e2e-spec.ts`, `test/iam-staff.e2e-spec.ts`, `test/iam-admin.e2e-spec.ts`, `test/route-permissions.e2e-spec.ts` — e2e conventions, lock patterns, and permission count checks.
- `app/packages/contracts/src/schemas/stock.ts`, `common.ts`, `reports.ts`, `notifications.ts`, `app/backend/src/common/http/http-input.ts`, `common/base/base.entity.ts`, `common/constants/sql-column.constant.ts`, `common/openapi/api-enveloped.ts`, `providers/database/snake-naming.strategy.ts`, `modules/inventory/inventory.module.ts`, `modules/inventory/application/stock-deduction.service(.spec).ts`, `modules/venue/infrastructure/persistence/table-seat-admin.typeorm-repository.spec.ts` — exact project conventions for schemas, entities, repositories, Logger format, and NestJS module wiring.

## Run proof
Executed §7 against Docker Compose `postgres` + `redis` on dev DB `bar` (`NODE_ENV=local`, port `3011`), after `pnpm migration:run && pnpm seed:venue`:
```text
=== HEALTH ===
{"status":200,"code":"","message":"success","data":{"status":"ok","db":"up"}}
=== DEMO LOGIN ===
{"status":200,"code":"","message":"success","data":{"ok":true}}
ITEM=123c362a-16b9-4382-a34a-c70a5ba4c68f
SUP=3eaf48a1-0fd8-455a-819d-1d69b6828b0f
PO=6ceaf446-139f-481b-b817-25dc0d09b470
=== SEND ===
{"status":200,"code":"","message":"success","data":{"order":{"id":"6ceaf446-139f-481b-b817-25dc0d09b470","poNo":"PO-0001","supplierId":"3eaf48a1-0fd8-455a-819d-1d69b6828b0f","supplierName":"เจริญผล ลิคเคอร์","status":"sent","sentAt":"2026-12-11T09:14:42.326Z","note":null,"lines":[{"id":"b6fea0c1-9b8c-4085-81e1-b895746776d6","inventoryItemId":"123c362a-16b9-4382-a34a-c70a5ba4c68f","itemName":"Jim Beam","unit":"ml","containerName":"ขวด","purchaseUnit":"ลัง","unitsPerPurchase":"12.000","qtyPurchaseUnits":"1.000","expectedUnitCost":"8520.00","lineTotal":"8520.00"}],"expectedTotal":"8520.00","createdAt":"2026-12-11T09:14:42.273Z","updatedAt":"2026-12-11T09:14:42.323Z"},"message":"สวัสดีครับ คุณเอ็ม\nThe Loft Bar ขอสั่งของครับ (PO-0001 · 11 ธ.ค.)\n• Jim Beam — 1 ลัง (12 ขวด)\nขอบคุณครับ — Field (demo)"}}
=== UNSEND ===
{"status":200,"code":"","message":"success","data":{"id":"6ceaf446-139f-481b-b817-25dc0d09b470","poNo":"PO-0001",...,"status":"draft","sentAt":null,...}}
=== CANCEL ===
{"status":200,"code":"","message":"success","data":{"id":"6ceaf446-139f-481b-b817-25dc0d09b470","poNo":"PO-0001",...,"status":"cancelled","sentAt":null,...}}
=== SEND AFTER CANCEL ===
{"status":409,"code":"PO_NOT_OPEN","message":"ใบสั่งซื้อนี้ปิดแล้ว","data":null}
=== LIST ===
{"status":200,"code":"","message":"success","data":{"items":[{"id":"6ceaf446-139f-481b-b817-25dc0d09b470","poNo":"PO-0001",...,"status":"cancelled",...}],"nextCursor":null,"counts":{"all":1,"draft":0,"sent":0,"received":0,"closed_short":0,"cancelled":1}}}
=== LOG ===
[Nest] 73242  - 12/11/2026, 4:14:42 PM     LOG [PurchaseOrderService] po.sent {"poId":"6ceaf446-139f-481b-b817-25dc0d09b470","supplierId":"3eaf48a1-0fd8-455a-819d-1d69b6828b0f"}
=== MIGRATION REVERT + RUN ===
PurchasingCore1763900000000 reverted cleanly (even with existing Jim Beam inventory_item row), then PurchasingCore1763900000000 re-executed cleanly.
```
Proof `Jim Beam` row in dev DB `bar` was removed afterwards (`DELETE FROM inventory_item WHERE name = 'Jim Beam'`). No screen in this brief (`UI: none`).

## AC check
| AC | Met? | Evidence (test / step) | Screenshot |
|---|---|---|---|
| 1 | ✅ | `purchasing-schema.e2e-spec.ts` AC 1 (5 tables incl. `line_no`, 6 indexes, 3 triggers, `purchase_order_no_seq`, 3 constraints; `down` removes all & keeps `inventory_item`, `up` restores with `default_supplier_id NULL`); `stock-schema` & `updated-at-trigger` AC-5; run proof `migration:revert && migration:run` | n/a (`UI: none`) |
| 2 | ✅ | `purchasing-schema.e2e-spec.ts` AC 2 (`policy_permission` on `…a0001` & `…a0002` only + `GET /api/me/permissions`); `iam-seed.e2e-spec.ts` | n/a |
| 3 | ✅ | `purchasing-suppliers.e2e-spec.ts` AC 3; run proof `POST /api/purchasing/suppliers` | n/a |
| 4 | ✅ | `purchasing-suppliers.e2e-spec.ts` AC 4; `supplier.typeorm-repository.spec.ts` | n/a |
| 5 | ✅ | `purchasing-suppliers.e2e-spec.ts` AC 5 (`GET` active sorted, `PATCH` whole form `updatedAt > createdAt`, repeat-safe `archive`, 404); `supplier.service.spec.ts` | n/a |
| 6 | ✅ | `purchasing-orders.e2e-spec.ts` AC 6 (`poNo` sequence, `draft`, `line_no` 1, 2 in request order, `lineTotal`, `expectedTotal`); `purchase-order.service.spec.ts` | n/a |
| 7 | ✅ | `purchasing-suppliers.e2e-spec.ts` AC 7 (cases 1–2 on `POST` & `PATCH`); `purchasing-orders.e2e-spec.ts` AC 7 (cases 3–8 on `POST` & `PATCH`); `purchasing.test.ts` | n/a |
| 8 | ✅ | `purchasing-orders.e2e-spec.ts` AC 8 (cursor pagination, `status=sent`, consistent `counts`, unknown cursor → 400); `purchase-order.typeorm-query.spec.ts` | n/a |
| 9 | ✅ | `purchasing-orders.e2e-spec.ts` AC 9 (`PATCH` draft & sent preserving status/`sentAt`; 409 `PO_NOT_OPEN` on `received`, `closed_short`, `cancelled`) | n/a |
| 10 | ✅ | `purchasing-orders.e2e-spec.ts` AC 10 (with/without `contactName` & `note`, idempotent repeat `send`, cancelled → 409); `po-message.spec.ts`; `purchase-order.service.spec.ts` (`po.sent` log); run proof | n/a |
| 11 | ✅ | `purchasing-orders.e2e-spec.ts` AC 11 (`unsend` sent → draft, draft unchanged, cancelled → 409); run proof | n/a |
| 12 | ✅ | `purchasing-orders.e2e-spec.ts` AC 12 (`cancel` draft & sent → `cancelled`, cancelled & received → 409); run proof | n/a |
| 13 | ✅ | `purchasing-suppliers.e2e-spec.ts` AC 13 & `purchasing-orders.e2e-spec.ts` AC 13 (Staff 403 ×10 routes; Owner random uuid & `'abc'` → 404); `route-permissions.e2e-spec.ts` | n/a |
| 14 | ✅ | `purchasing-orders.e2e-spec.ts` AC 14 (10 rounds `Promise.all([send, cancel])` + deterministic `SELECT ... FOR UPDATE` held-tx lock test → 409 `PO_NOT_OPEN`) | n/a |

## Disclosures
- **Spec vs reality gaps:** none.
- **Compromises:**
  - `CORE-01`: `supplier.typeorm-repository.spec.ts`, `purchase-order.typeorm-repository.spec.ts`, `purchase-order.typeorm-query.spec.ts`, `po-item.typeorm-reader.spec.ts`, `po-message-context.service.spec.ts`, and `purchase-order.service.spec.ts` cast structural mocks with `as unknown as` in unit tests (following the `table-seat-admin.typeorm-repository.spec.ts` / `slip-ledger.typeorm-repository.spec.ts` precedent because `TransactionHost` and Nest services hold private fields). Zero type cheats in production code.
- **Callers affected:**
  - `clearStaffAndVenue` (`app/backend/test/staff-session.ts`) now deletes purchasing tables (`stock_receipt_line`, `stock_receipt`, `purchase_order_line`, `purchase_order`, `supplier`) — full 55-file e2e suite passed.
  - `PERMISSION_CODES` (24 → 25), `PERMISSION_CATALOG`, `ErrorCodeSchema` — `@bar/contracts`, `@bar/backend`, `@bar/frontend`, `@bar/mobile` typechecks and tests all passed.
- **Files outside the code map** (brief §4 / §9):
  - `docs/handoffs/BRIEF-091.md` — this handoff.
  - `docs/decisions/DR-049-purchase-line-order.md` — carried in seed (`4f8e817`, `Approved-by: Field (decision)`).
  - `app/backend/src/modules/purchasing/application/purchase-order.types.ts` — service view types inside `modules/purchasing/`, under *Builder's choice*.
  - `app/backend/test/iam-guard.e2e-spec.ts`, `app/backend/test/iam-staff.e2e-spec.ts` — unlocked in BRIEF-091 Rev 4 §9 (P-13c, `48457b9`, `Approved-by: Field (e2e-change)`).
- **Out-of-scope defects found:** none.
- **Living docs updated / env keys / migrations to run:**
  - `docs/features/purchasing/design.md` *Slices* row ① → `built — BRIEF-091`.
  - `docs/schema.sql`, `docs/erd.html`, `docs/api/openapi.json` updated/regenerated.
  - New migration `PurchasingCore1763900000000` (`app/backend/src/providers/database/migrations/1763900000000-PurchasingCore.ts`) — run `pnpm migration:run` ops task **before** redeploying `api` (BRIEF-091 P-1 / MIG-3). No new env keys, no new dependencies.

### Fix round 1 — `3af66f6`
- Implementer: kj (Antigravity) · **CI run:** https://github.com/khaijeaw65/bar-management-system/actions/runs/48759158239
- `#1 [R1] ✓` Reproduced (`PurchaseOrderService.list` used `page.hasMore ? (page.rows.at(-1)?.id ?? null) : null` + inline `{ items, nextCursor, counts }`; `send` returned inline `{ order: sent.order, message: ... }` against `NEST-11` / `CORE-02`) → extracted `buildListView`, `nextCursorOf` (reads last row only when `hasMore`, no `?? null`), and `buildSendView`; verified via diff check (`NEST-11` / `CORE-02` / `NEST-15` / `NEST-19`), `lint`, unit + e2e + HTTP run proof (`send` + `list` `nextCursor: null`).
- `#2 [R1] ✓` Reproduced (`PurchaseOrderService.create` and `update` passed inline `{ order: saved.order, lines: saved.lines, supplier, itemsById }` to `assembleOrder` against `NEST-11`) → extracted `buildSavedView(saved, supplier, itemsById)` (3 params, `NEST-19`); verified via diff check (`NEST-11` / `NEST-19`), `lint`, unit + e2e + HTTP run proof (`POST /orders`).
- Found, not fixed (outside the FIX list): none.
- Gates re-run: `@bar/backend` lint (`0 warnings, 0 errors`, 574 files, `class files OK`), typecheck, `openapi:check`, unit (`85` files, `423` passed), `test:e2e` (`55` files, `391` passed in `140.74s`; one earlier run hit transient `socket hang up` in `auth.e2e-spec.ts`); `@bar/contracts` build/lint/typecheck/test (`20` files, `197` passed); `@bar/frontend` typecheck + test (`79` files, `371` passed); `@bar/mobile` typecheck; `pre-push` (`9/9` turbo tasks) — all exit `0` (`--no-verify` not used). · Run proof: `health` 200, `demo-login` 200, `item`/`supplier`/`PO` create 201, `send` 200 (Thai message), `cancel` 200, `list` 200 (`nextCursor: null`, `counts.cancelled: 1`), `po.sent` log verified, proof rows removed. · Caller tests: `purchase-orders.controller.ts` covered by `@bar/backend` unit + `purchasing-orders.e2e-spec.ts`.

### Fix round 2 — `a3be267`
- Implementer: kj (Antigravity) · **CI run:** https://github.com/khaijeaw65/bar-management-system/actions/runs/48760584546
- `#1 [R1 · CORE-02] ✓` Reproduced (`purchase-order.service.ts:117` `if (!last) return null;` in `nextCursorOf` returned an invented `null` fallback for the impossible `hasMore && !last` state) → replaced with `if (!last) throw new Error('page.hasMore without a last row');`; verified via diff check (`CORE-02`), `lint`, unit + e2e + HTTP run proof (`GET /api/purchasing/orders` `nextCursor: null`, `counts: { all: 1, draft: 0, sent: 1, ... }`).
- Found, not fixed (outside the FIX list): none.
- Gates re-run: `@bar/backend` lint (`0 warnings, 0 errors`, 574 files, `class files OK`), typecheck, `openapi:check`, unit (`85` files, `423` passed), `test:e2e` (`55` files, `391` passed in `140.24s`); `@bar/contracts` build/lint/typecheck/test (`20` files, `197` passed); `@bar/frontend` typecheck + test (`79` files, `371` passed); `@bar/mobile` typecheck; `pre-push` (`9/9` turbo tasks) — all exit `0` (`--no-verify` not used). · Run proof: `health` 200, `demo-login` 200, `item`/`supplier`/`PO` create 201, `send` 200 (Thai message), `list` 200 (`nextCursor: null`, `counts.sent: 1`), `po.sent` log verified, proof rows removed. · Caller tests: `purchase-orders.controller.ts` covered by `@bar/backend` unit + `purchasing-orders.e2e-spec.ts`.
