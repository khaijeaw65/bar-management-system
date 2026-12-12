# Handoff — BRIEF-110 Purchasing reads `units_per_purchase` as base units (DEFECT-018, DR-054)

| | |
|---|---|
| **Implementer** | kj (Claude Code, Opus 5.5) · **Brief revision** 3 · **Date** 2026-12-12 |
| **Branch** | `feat/BRIEF-110-purchasing-units-base` (worktree `.worktrees/BRIEF-110`) |
| **Status** | Audit PASS |

> Committed as S. After the push, append **Work commit** and **CI run** below (uncommitted — they land in the ship commit H).

**Work commit:** `10c0227` · **CI run:** https://github.com/khaijeaw65/bar-management-system/actions/runs/48941586878 (green)

## Gates
All run through `scripts/field-kit/run.sh` (logs in `.field-kit/logs/`). Backend e2e on `PGDATABASE_TEST=bar_test_brief110` (own DB, no other run in flight).

| Gate | Command | Exit | Result |
|---|---|---|---|
| Contracts | `pnpm --filter @bar/contracts lint && … typecheck && … test` | 0 | 280 passed |
| Backend lint / typecheck / unit | `pnpm --filter @bar/backend lint && … typecheck && … test` | 0 | 705 passed |
| Backend e2e | `pnpm --filter @bar/backend test:e2e` | 0 | 580 passed (full run on `737a3c5`). One earlier full run had 1 red in `auth.e2e-spec.ts` ("rotates refresh cookies…": 404 for 401), outside this diff; that file then passed 3/3 alone and the next full run was 580/580 — shared Redis across worktrees |
| OpenAPI | `pnpm --filter @bar/backend openapi:check` | 0 | clean (`docs/api/openapi.json` regenerated: `containerSize` on the PO line) |
| Frontend lint / typecheck / unit | `pnpm --filter @bar/frontend lint && … typecheck && … test` | 0 | 501 passed |
| Frontend e2e | `pnpm --filter @bar/frontend test:e2e` | 0 | 192 passed — BRIEF-107 specs unchanged |
| Mobile | `pnpm --filter @bar/mobile typecheck` | 0 | clean |

No `--no-verify`. The first push of `737a3c5` was rejected by the pre-push hook run (host busy with the proof stack); the retry ran the hook green and pushed.

## Acceptance lock
Lock commit `f6206eb` (pushed right after Step 0) · CI run on it: https://github.com/khaijeaw65/bar-management-system/actions/runs/48938852689 (failure — expected red). Local red: 10 failed / 28 passed across the five purchasing specs, all `AssertionError` (log copy `.field-kit/state/BRIEF-110-step0-red.log` in the main checkout):
```text
purchasing-units      AC 1 + AC 4, AC 2   expected [ 'สวัสดีครับ', …(3) ] to include '• Gin — 1 ลัง (12 ขวด)'
purchasing-orders     AC 10               expected '… (8400 ขวด) …' to be '… (24 ขวด) …'
purchasing-receipts   AC 1, AC 5, AC 10   expected '123480700.000' to be '177100.000' (lines × 700)
receipts-admin        AC 4, 5, 6, 9       expected '11760700.000' to be '17500.000'
purchasing-schema     —                   green (stores the value only — already true)
```
Expected red set matches §6: the new spec plus every Jim Beam assertion whose value depends on the reading.

## Owner approvals
| Trailer | Commit | What the owner OK'd (file + change) | Date |
|---|---|---|---|
| `Approved-by: Field (e2e-change)` | `f6206eb` | P-6 fixture edits in the four locked specs + the new spec (approved at Ready, brief §9 P-6) | 2026-12-12 |
| `Approved-by: Field (e2e-change)` | `737a3c5` | `purchasing-units.e2e-spec.ts` AC 4 check: read `data.items` (the PO list is a page), one line — Field, in session: "Yes, approve" | 2026-12-12 |
| `Approved-by: Field (decision)` | `1137937` | DR-054 Decision A carried by the seed commit (DR text: "The commit that carries this file needs `Approved-by: Field (decision)`") | 2026-12-12 |

## Pre-handoff review
`subagent · general-purpose (sonnet, other tier than the builder's Opus) · 0 Must · 3 Suggest, all closed in this handoff (proof wording, seed-commit feature docs disclosed, receivedCount choice recorded) · 2026-12-12`

## Brief check
`pass · 2026-12-12` (execute §1b) — gaps found: 0 (every `path:line` in §4, §9 and §10 matched `origin/main` 3115e4e; `check-brief.sh` pass). Gate baseline on `main`: green (CI run 48938520253 on 3115e4e).

## Builder's choices
| Item | Chosen | Why (inside the bound) |
|---|---|---|
| P-2 message, container present but `containerName` or `containerSize` null | base-unit label branch when either is null | P-2: "no container (null) → base units"; a container needs both to be shown in containers |
| P-4 `containersPerPurchase` on an unparsable value | `null` (no meta) | P-4's `null` case; values come from the contract (3-dp), so not reachable in practice |
| `po-item.typeorm-reader.spec.ts:51` | left unchanged | §4 marks it optional; it maps a raw row and its input row also says 12 — changing only the expectation broke it |
| `receipt-copy.ts` `receivedCount` | keeps the existing `multiplyQty(…) ?? got` | same fallback as the BRIEF-107 line it replaces; `per` and `got` are already-validated 3-dp strings, so `multiplyQty` cannot return null here |
| Contract test | one new case: `containerSize` 3-dp or null, required | §4 "(+ test)" |

## Questions the brief did not answer
- BRIEF-107's *before* screenshots (`RP-send-sheet-live.png`, `RP-receive-live.png`, §8) no longer existed — its worktree was removed at merge and `.field-kit/proof/` is untracked. Re-took them from `origin/main` (3115e4e) in a temporary detached worktree on `bar_proof_110_before`, then removed both.

## Read beyond the Read list
- `app/backend/test/purchasing-receipts.e2e-spec.ts` helpers and `inventory-items.e2e-spec.ts` item body — the §6 setup pattern.
- `docs/briefs/BRIEF-107-purchasing-web.md` §7 and `BRIEF-099` §7 — the run-proof stack the brief points to.
- `app/frontend/src/lib/stock/decimal.ts`, `_lib/labels.ts` — helpers P-4 names.

## Run proof
Stack per BRIEF-099 §7 (docker Postgres + Redis, `bar_proof_110`, migrations + venue + menu seed, API `:3011` health 200, web `:3010`, demo login owner). Gin created through `POST /api/inventory/items` (the stock editor's path: ขวด 700, ลัง, `unitsPerPurchase "8400"` → stored `8400.000`), supplier เจริญผล ลิคเคอร์ (credit 30), PO 1 ลัง @ 8,400.00. In the browser (throwaway Playwright script, not committed): open the PO → ส่งใบสั่งซื้อ → send sheet → รับของ → บันทึกรับของ (got 1, ฿8,400.00, ยังไม่จ่าย) → toast "รับของแล้ว · PO-0001 ปิด". Step 5 mark-paid via `POST /api/purchasing/receipts/:id/mark-paid`. After step 5:
```text
items?q=gin   {"quantityOnHand":"8400.000","averageCost":"1.0000"}
receipts[0]   {"paid":true,"cancelledAt":null,"total":"8400.00","line":{"qtyBaseUnits":"8400.000","unitCostBase":"1.0000"}}
orders[0]     {"poNo":"PO-0001","status":"received","line":{"unitsPerPurchase":"8400.000","containerSize":"700.000"}}
```
Before (same steps on `origin/main` 3115e4e, `bar_proof_110_before`): message `• Gin — 1 ลัง (8400 ขวด)`, receipt line `{"qtyBaseUnits":"5880000.000","unitCostBase":"0.0014"}`, item `{"quantityOnHand":"5880000.000","averageCost":"0.0014"}` — the DEFECT-018 repro.
Both proof databases dropped; servers stopped.

## AC check
| AC | Met? | Evidence (test / step) | Screenshot *(screen ACs — mandatory)* |
|---|---|---|---|
| 1 | ✅ | `purchasing-units.e2e-spec.ts` AC 1 (message line, receipt line, item values); run proof step 3–5 | `.field-kit/proof/RP-send-sheet-live.png` — "• Gin — 1 ลัง (12 ขวด)" (before: `before-send-sheet-live.png` "(8400 ขวด)") |
| 2 | ✅ | `purchasing-units.e2e-spec.ts` AC 2 (cash buy → 8400.000, on hand 16800.000, avg 1.0000) | n/a (no screen) |
| 3 | ✅ | `purchasing-orders`, `-receipts`, `-receipts-admin`, `-schema` e2e green with only P-6 edits; `receipt-math.spec.ts` container-only case (2 × 700 = 1400) | n/a (no screen) |
| 4 | ✅ | `purchasing-units.e2e-spec.ts` AC 4 (`containerSize "700.000"`, `unitsPerPurchase "8400.000"`); contract test; run proof `orders[0]` | n/a (no screen) |
| 5 | ✅ | `_lib/units.test.ts` (12, "= 24 ขวด", null without purchase unit), `_lib/receipt-copy.test.ts` (`effectLines`: "Jameson +12 ขวด", "+24 ขวด", "Syrup +1 ชิ้น"); BRIEF-107 e2e unchanged and green | `.field-kit/proof/RP-receive-live.png` — "ลัง = 12 ขวด", "Gin +12 ขวด" (before: `before-receive-live.png` "ลัง = 8400 ขวด", "Gin +8400 ขวด") · `RP-po-editor-live.png` — "ลัง = 12 ขวด" · `AC8-receive-default.png` (e2e, mocks at 8400/700) — "ลัง = 12 ขวด", "Jameson +12 ขวด", "Gin +24 ขวด" · `RP-receive-saved-live.png` — the closed-PO page after บันทึกรับของ ("ใบสั่งซื้อนี้ปิดแล้ว"; the saved toast text was confirmed by the script: "รับของแล้ว · PO-0001 ปิด") |
| 6 | ✅ | `_lib/units.test.ts` AC 6 and `money.test.ts` prefill: `averageCost "1.0000"` × 8400 → `"8400.00"` | n/a (unit) |
| 7 | ✅ | Gates table above | — |

## Disclosures
- **Spec vs reality gaps:** none in the code. The brief's Run-proof *before* shots were gone (see Questions).
- **Compromises:** run-proof steps 1–3 (item, supplier, PO) and step 5 (mark paid) went through the API, not the screens; send, receive and save were done on screen. The item is created through the same endpoint the stock editor calls, with the value it saves (`8400`).
- **Callers affected:** `computeQtyBaseUnits` has one caller (`receipt-math.ts` `buildItemReceiptLine`) — receive and cash-buy e2e re-run green. `buildPoMessage` caller `purchase-order.service.ts` send — `purchasing-orders` e2e green. No transaction boundary moved.
- **Files outside the code map:** `docs/features/purchasing/design.md` (X3 row), `ui.md` (behaviour line) and `requirements.md` (Briefs row) — the DR-054 locks and status row written in the planning session, moved into the seed commit `1137937` (trailer `Approved-by: Field (decision)`) per execute §2 step 2; no other file. (`app/backend/src/modules/purchasing/application/decimal-text.spec.ts` gains `divideTrimmed` cases — the code map row "(+ spec if one exists)".)
- **Out-of-scope defects found:** none.
- **Living docs updated / env keys / migrations to run:** `docs/features/purchasing/design.md` X3 and `ui.md` behaviour line (DR-054 locks) and `requirements.md` Briefs row carried in the seed commit from the planning session; `docs/api/openapi.json` regenerated. No env keys, no migrations. Demo / test receipts recorded under the old reading stay wrong until cancelled and received again (brief §2).
- **DEFECT-018:** `Status: In progress · Fixed by: BRIEF-110` (seed commit).
