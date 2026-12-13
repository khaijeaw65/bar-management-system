# Audit — BRIEF-113 Reorder → one draft PO per supplier in one tap (purchasing ④ + ⑧)

| | |
|---|---|
| **Auditor** | Cowork (separate tool; assigned by brief header) · **Date** 2026-12-12 |
| **Brief revision** | 4 · **Audited S** `3cee3c6` · **Lock commit** `17bd613` |
| **Flags** | idempotency / transaction (hard) — TX-1 … TX-6 · owner-accepted oversize |
| **Recommendation** | PASS |

Read by ref from the main checkout on `main`; handoff and 11 screenshots from the worktree. Implementer per handoff: kj (steps 0–5, tool not recorded; step 6 Claude Code). Cowork built nothing.

## Rows
| Row | Result | Evidence |
|---|---|---|
| A1 | pass | `purchasing-reorder.e2e-spec.ts` "AC 1-3" (8 fixtures → Jim Beam, Keg, Soda, Tonic; Soda once with the newer note; reasons; `suggestedQty`); `reorder-math.spec.ts`; `reorder.sql.ts` LATERAL `LIMIT 1`, `NOT EXISTS` open-PO rule, C excluded from the threshold / ≤ 0 rule |
| A2 | pass | e2e "AC 1-3" (two drafts in supplier-name order, `unassigned` Soda, follow-up GET = Soda, Tonic); unit: second-group failure rolls back (`reorder.service.spec.ts`) |
| A3 | pass | e2e (replay, 409 `IDEMPOTENCY_KEY_REUSED`, missing / empty / non-UUID → 400); controller checks the header before parsing the body and before `begin` (`reorder.controller.ts` `requireIdempotencyKey`) |
| A4 | pass | e2e "AC 4" holds the advisory lock from a test connection, waits for 2 waiters in `pg_locks`, then one PO and `orders` vs `alreadyOrdered`; unit: lock is the first statement |
| A5 | pass | e2e "AC 5"; `stock-item-supplier.service.spec.ts` (lock before save) |
| A6 | pass | e2e "AC 6" 403 × 3 |
| A7–A11 | pass | `purchasing-reorder.spec.ts` AC 7–11 + `purchasing-orders.spec.ts:118`; screenshots below |
| A12 | pass | gates green at `321c4f0` (backend e2e 590, frontend e2e 258); after merging `main` (`5ef1d92`) unit / lint / typecheck / openapi green, e2e full runs had load-induced failures outside the diff, re-run green alone (disclosed) |
| T1 | pass | every §6 row asserts values (bodies, ids, texts); failure cases present |
| T2 | pass | lock `17bd613` = first `acceptance (red)`; red = assertion failures (404 vs expected, missing elements). Post-lock change `8500298` to `purchasing-reorder.spec.ts`: checkbox via label, 390 `<main>` fits, bar width = card width — none weakens an AC (the last one is stricter); trailer `Approved-by: Field (e2e-change)` + *Owner approvals* row, **confirmed by Field in this audit session (2026-12-12)**. No `.skip` / `.only` |
| P1 | pass | protected: `purchasing-orders.spec.ts:118` (P-12, lock commit, trailer) · `openapi.json` (§9) · `design.md` ④ ⑧ status (§4) |
| P2 | pass | contracts + backend + web ↔ `e2e` `runproof` `ui` `guard` |
| P3 | pass | outside §4, disclosed with reasons: `reorder.types.ts` (NEST-70 split), two inventory spec fakes implementing the new port method |
| F: TX-1 | pass | same key concurrently → `begin` in-progress 409; different keys serialised by `LOCK_REORDER_PO_SQL` inside `createPosInTx` |
| F: TX-2 | pass | lock first, then `LOCK_REORDER_ITEMS_SQL` `ORDER BY i.id FOR KEY SHARE OF i` and suppliers `ORDER BY s.id FOR KEY SHARE` before the PO inserts; READ COMMITTED (no isolation override); accepted limit (manual PO concurrently) written in P-4 |
| F: TX-3 | pass | no try/catch around `purchaseOrderService.create` per group (`saveGroupedOrders`) |
| F: TX-4 | pass | Redis `begin` / `finish` / `cancel` in the controller, outside the transaction; logs written after commit (`createPos` → `logCreatedOrders`) |
| F: TX-5 | pass | replay body from `finish`; post-commit `finish` failure → accepted limit in P-4; web key renewed when lines change (web AC 9) |
| F: TX-6 | pass | handoff *Callers affected*: `PurchaseOrderService` (error constants only), `IStockItemRepository.saveDefaultSupplier`; purchasing + inventory e2e green |
| U1 | pass | Reorder states: default, loading, empty, error, pending, created, denied, 1024 / 390 — all with ACs; PG5 picker on unassigned rows |
| U2 | pass | opened all 11: `AC7-reorder-loaded` (4 sub-tabs; เจริญผล / ช้างทอง / ยังไม่มีผู้ขายประจำ groups; terms "เครดิต 30 วัน · LINE คุณเอ็ม"; ≈ totals; Gin row unchecked with "ตั้งผู้ขายประจำ" picker; "เตือนที่ 2 ขวด", "ลัง = 12 ขวด") · `AC10-reorder-assigned` (Gin under เจริญผล, checked) · `AC9-reorder-created` (Toast with both PO numbers + ดูใบสั่งซื้อ; created rows gone) · `AC8-*` (skeleton, empty copy, error + retry) · `AC7-reorder-denied` · `AC11-reorder-1024` (fits, names truncate) · `AC11-reorder-390` (cards, full-width button) · live `RP-reorder-before/after` (Gin → PO-0001, list empty). Matches board `reorder · 1280` / `phone · 390` and P-8 copy |
| R1 | pass | no casts (pre-handoff fix `321c4f0` replaced `as unknown as` doubles), no silent catch; `ReorderService` 5 injections; controller methods small; `REORDER_LIST_LIMIT 500` — Builder's choice, **accepted by Field in this session** |
| D1 | pass | `design.md` ④ ⑧ status; `openapi.json` regenerated |
| D2 | pass | gates with exits incl. post-merge re-runs and their environment notes, run proof raw output matches §7, Builder's choices, disclosures |

## Findings
None.

## Outside the checklist (never blocks by itself)
| # | Type | What | `path:line` | Owner decision |
|---|---|---|---|---|
| 1 | `risk` | No single clean full-suite e2e run exists at the merge commit `5ef1d92` (host load 54–69); the 7 failing web specs and 1 backend spec are outside this diff and passed on re-run. While `SKIP_E2E` is on, CI does not cover this either. | handoff *Gates* | accept for this merge; run the full e2e suite once on `main` before the 14 Dec demo (CI decision note) |

## Next
PASS — purchasing slices ①–⑧ complete with this merge.

▶️ **Next → Claude Code** · standard · low — the step-6 implementer in the handoff
```text
ship BRIEF-113
```
