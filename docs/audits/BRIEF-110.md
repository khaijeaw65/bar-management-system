# Audit — BRIEF-110 Purchasing reads `units_per_purchase` as base units (DEFECT-018, DR-054)

| | |
|---|---|
| **Auditor** | Cowork (separate tool; assigned by brief header) · **Date** 2026-12-12 |
| **Brief revision** | 3 · **Audited S** `10c0227` · **Lock commit** `f6206eb` |
| **Flags** | none hard (owner-accepted oversize, 3 surfaces) — no flag checklist applies |
| **Recommendation** | PASS |

Read by ref from the main checkout on `main` (`git diff origin/main...origin/feat/BRIEF-110-purchasing-units-base`); handoff and proof screenshots from the worktree. Implementer Claude Code (kj); Cowork built nothing.

## Rows
| Row | Result | Evidence |
|---|---|---|
| A1 | pass | `purchasing-units.e2e-spec.ts` AC 1 (message `• Gin — 1 ลัง (12 ขวด)`, receipt line `8400.000` / `1.0000`, item `8400.000` / `1.0000`); run proof `items?q=gin`, `receipts[0]` · before on `3115e4e`: `5880000.000` / `0.0014`, "(8400 ขวด)" — the DEFECT-018 repro |
| A2 | pass | same spec AC 2 (cash buy → `8400.000`, on hand `16800.000`, average `1.0000`) |
| A3 | pass | `purchasing-orders`, `-receipts`, `-receipts-admin`, `-schema` green with only the P-6 edits; `receipt-math.spec.ts` no-purchase-unit case (2 × 700) |
| A4 | pass | spec AC 4 (`containerSize "700.000"`, `unitsPerPurchase "8400.000"`); contract test; run proof `orders[0]` |
| A5 | pass | `_lib/units.test.ts`, `_lib/receipt-copy.test.ts` (`effectLines` "Jameson +12 ขวด", "+24 ขวด", no purchase unit "+{got}"); BRIEF-107 e2e unchanged and green (192) |
| A6 | pass | `money.test.ts` / `units.test.ts`: `averageCost "1.0000"` × 8400 → `"8400.00"` |
| A7 | pass | handoff gates, all exit 0 (contracts 280, backend 705 + e2e 580, openapi clean, frontend 501 + e2e 192, mobile clean); one earlier `auth.e2e-spec.ts` red outside the diff, green 3/3 alone and in the next full run — disclosed |
| T1 | pass | every §6 row has a spec asserting values (message text, quantities, costs, response fields) |
| T2 | pass | lock `f6206eb` = first `acceptance (red)`; red = 10 `AssertionError`s matching §6's expected red set (new spec + reading-dependent Jim Beam assertions; `-schema` already green, as §6 allowed). Lock diff on the four locked specs = exactly P-6 (`orders :86` 12 → 8400 and `:135` `'12.000'` → `'8400.000'`; `receipts :96` 12 → 8400, `:463` Giant 999999 → 999999000; `receipts-admin :103`; `schema :78`). Post-lock: one line in the new spec (`737a3c5`, reads `data.items` of the paged PO list — a test-shape fix, not a weakening) with `Approved-by: Field (e2e-change)` + *Owner approvals* row. No `.skip` / `.only` |
| P1 | pass | protected paths: the four locked specs (trailer, lock commit) · `docs/api/openapi.json` (§9 unlock) · `docs/features/purchasing/{design,ui,requirements}.md` + `DR-054` (planning-session files carried by the seed `1137937` with `Approved-by: Field (decision)`) · `DEFECT-018` (`Fixed by`) |
| P2 | pass | contracts + backend + web ↔ `e2e` `repro` `runproof` `guard` `ui`; no migration, matching §2 |
| P3 | pass | `decimal-text.spec.ts` (code-map row "+ spec if one exists"); seed-commit docs disclosed; nothing else outside §4 |
| F | n/a | no hard flag |
| U2 *(small)* | pass | opened before / after pairs: `before-send-sheet-live.png` "(8400 ขวด)" → `RP-send-sheet-live.png` "• Gin — 1 ลัง (12 ขวด)"; `before-receive-live.png` "ลัง = 8400 ขวด", "Gin +8400 ขวด" → `RP-receive-live.png` "ลัง = 12 ขวด", "Gin +12 ขวด"; `before-po-editor-live.png` "= 8400 ขวด" → `RP-po-editor-live.png` "= 12 ขวด"; `AC8-receive-default.png` (mocks 8400 / 700) "Jameson +12 ขวด", "Gin +24 ขวด". Only the numbers differ |
| R1 | pass | `computeQtyBaseUnits` (`receipt-math.ts` P-1: `qty × (unitsPerPurchase ?? containerSize ?? 1)`), one caller; `divideTrimmed` BigInt half-up, no float; `po-message.ts` P-2 with the container-null branch (Builder's choice, inside P-2); web `_lib/units.ts` P-4; no casts, no silent catch. `containersPerPurchase` returns `null` on an unparsable value — unreachable with contract-validated strings, disclosed as a Builder's choice |
| D1 | pass | X3 (`design.md:29`) and `ui.md:97` say base units (DR-054 locks); `openapi.json` regenerated; DEFECT-018 `In progress · Fixed by BRIEF-110` |
| D2 | pass | gates, lock CI link, run proof raw output with before / after, Builder's choices, disclosures (API-driven proof steps 1–3 and 5; old demo receipts stay wrong until cancelled and received again) |

## Findings
None.

## Outside the checklist (never blocks by itself)
| # | Type | What | `path:line` | Owner decision |
|---|---|---|---|---|
| 1 | `risk` | Live run proof: after บันทึกรับของ the screen shown is the closed-PO page "ใบสั่งซื้อนี้ปิดแล้ว" (`RP-receive-saved-live.png`), although the Toast "รับของแล้ว · PO-0001 ปิด" fired. BRIEF-107 P-9 says the app goes to `/pos/stock/purchasing/receipts?new=<id>`; its e2e (mocks) proves that, so this may be a capture-timing artifact or a real race between the PO refetch (closed-PO guard on `/receive`) and the navigation. Not caused by this brief (no file of that flow changed). | BRIEF-107 receive screen / closed-PO guard | check once by hand on the live stack: save a receive and see whether the page lands on รับของ / ใบเสร็จ; if it stays, `/new-defect` |

## Next
PASS.

▶️ **Next → Claude Code** · standard · low
```text
ship BRIEF-110
```
