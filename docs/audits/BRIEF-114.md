# Audit — BRIEF-114 Staff put an out-of-stock menu back on sale from the POS ("ยังมีของ"), one claim per bottle; guests see "หมดชั่วคราว" (stock slice ⑨ + DR-056)

| | |
|---|---|
| **Auditor** | Cowork (separate tool — builder was Antigravity; assigned by brief header) · **Date** 2026-12-12 |
| **Brief revision** | 3 · **Audited S** `2452b10` · **Lock commit** `c105d32` |
| **Flags** | concurrency/tx (hard) → TX-1 … TX-6 · owner-accepted oversize (2 surfaces) |
| **Recommendation** | CHANGES REQUIRED |

## Rows
| Row | Result | Evidence |
|---|---|---|
| A1 | pass | `stock-claim-per-ingredient.e2e-spec.ts` "AC 1 + AC 2" (one uncleared Jameson row, Y detail no `blockedBy`, Y order 201, events for X and Y); `stock-override.e2e-spec.ts` AC-15 (P-3); run proof: both Gin menus back on sale after one claim (runproof-tiles-before / after) |
| A2 | pass | same spec: repeat on Y returns X's row, no event, count settles once `unmetQty "655.000"` |
| A3 | pass | same spec "AC 3": parallel X / Y → both 200, equal `overrides`, one uncleared row |
| A4 | pass | `order-entry-stock.spec.ts` AC 4 ×2; AC4-pos-stock-tiles (สิงห์ หมด + ยังมีของ, วิสกี้ซาวร์ plain หมด), AC4-pos-disconnected (banner, button disabled) |
| A5 | pass | AC 5; modal-container ("ระบบนับ Jameson = 0 ขวด", stepper, "1 ขวด = 700 ml", note), modal-base (Syrup ml, typing only, "พิมพ์เป็น ml · ไม่มีขนาดขวด"), modal-multi (Jameson, Gin, no field, 2+ helper) |
| A6 | pass | AC 6 (`claimedQty "700"`, empty → no key, pending); AC6-pos-claim-success (Toast "เปิดขาย สิงห์ แล้ว" + description, tile on sale, cart unchanged) |
| A7 | pass | AC 7; already-open ("สิงห์ ขายได้แล้ว"), closed-meanwhile ("สิงห์ ถูกปิดขายแล้ว", tile หมด, no button) |
| A8 | pass | AC 8 (network, 0 / abc, badQty, secondBlocker, 403, disconnect while open, 404); network-error (Toast, qty 1 kept), second-blocker (Alert "มีวัตถุดิบหมดเพิ่ม", 2+ mode), forbidden (403 Alert, buttons off) — see Outside #3 |
| A9 | pass | AC 9; partial-variant (ใหญ่ radio disabled, หมด + ยังมีของ, helper line, ปกติ preselected), partial-restored (ใหญ่ selectable, Toast) |
| A10 | pass | AC 10; void-lines (banner "มีรายการที่หมดแล้ว 2 รายการ", per line chip หมด + สต็อก, "ระบบนับ Jameson = 0", ยังมีของ / ลบออก, send disabled), void-revived (both lines back, ฿420.00, send enabled) |
| A11 | pass | `customer-stock.spec.ts`; AC11-guest-menu (ช้างดราฟต์ "หมดชั่วคราว" in the price slot, no +), guest-cart-void ("หมดชั่วคราว — ลบออกเพื่อสั่งต่อ") |
| A12 | pass | CI run 48952554640 on S `2452b10`: `lock`, `checks`, `ci` success (GitHub API) |
| T1 · T2 | pass | Lock `c105d32` = first `acceptance (red)` after the seed, trailer `Approved-by: Field (e2e-change)`; red proof (backend 3 failed, web 9 failed, assertions). P-3 edits exact: stock-override AC-14a (`afterFirst`) and AC-15 (title + `blockedBy` undefined); stock-open AC 8 singha → Item C with its own open / pour / override / adjust / open, `resolved_by_id: openC`. Net diff lock → S on locked files: only `order-entry-stock.spec.ts` `getByText("หมด", { exact: true })` in `6ccb3f7`, trailer + Owner approvals row. No `.only` / `.skip` |
| P1 · P2 · P3 | pass | Protected: `DR-056` (seed `011c6cd`, `Approved-by: Field (decision)`), brief (seed only), locked e2e (P-3 + `6ccb3f7`), `design.md` (P2 / P3 / ⑨ as P-4), `openapi.json` (§9). Outside the code map, disclosed: `CartFooter.tsx`, `ItemVariantPicker.tsx`, `OrderOverlays.tsx` (FE-30 / FE-31 splits) |
| F: TX-1 | pass | AC 3 parallel test; create keeps menu share-lock → `lockRecipeItems` (FOR UPDATE) → `findUnclearedOverridesForItems` as a separate statement (`stock-availability.service.ts` `findUnclearedForLocked`) |
| F: TX-2 | pass | read-then-insert under the inventory row lock; `insertOverrides` single caller |
| F: TX-3 | n/a | no constraint error caught |
| F: TX-4 | pass | publish after `@Transactional` returns (`stock-override.service.ts` `publishInserted`) |
| F: TX-5 | pass | repeat → existing row, no insert, no event (AC 2, AC-14a) |
| F: TX-6 | pass | *Callers affected* lists `blockedFor` / `verifyNotBlocked` / `createOverride` paths and 14 e2e files re-run; placement SQL now selects the input pair (`p.inventory_item_id`, `p.menu_item_id`), unit row "allows deduction past 0 when an open override exists … for a different menu item" |
| U1 · U2 | pass | U1: CD-04 / CD-06 G2 matrix states implemented (tile, no permission, disconnected, partial row, modal 1 / base / 2+, pending, success, already open, closed meanwhile, network, validation, 400 second blocker, 403, offline in modal, void line + revive, guest copy); 404 Toast-only as drawn. U2: 20 shots opened (17 AC + 3 run proof) — each shows its AC's result and follows the G2 boards |
| R1 | fail → #1 | CORE-04: `publishItems` left with no production caller. Otherwise: no `as any` / `@ts-ignore`; one `as unknown as MenuItem` in a unit test (Outside #2); `(blockedBy?.length ?? 0) > 0` is an optional-array check, not an invented value |
| D1 · D2 | pass | design.md P2 / P3 / ⑨; DR-056 committed; openapi regenerated; handoff complete (gates, approvals incl. decision trailer, review, choices, run proof with curls, callers) |

## Findings
| # | Row | Reference | Must fix / Suggest | `path:line` | Current → Updated |
|---|---|---|---|---|---|
| 1 | R1 | CORE-04 (no dead code) | Must fix | `app/backend/src/modules/order/application/stock-events.publisher.ts:41` · `stock-events.publisher.spec.ts:207` | `publishItems` is called only by its own spec after P-2 replaced its one caller → delete the method and its spec case |
| 2 | R1 | CORE-04 | Suggest | `app/backend/src/modules/order/application/stock-override.service.ts` `publishInserted` | the try / catch wraps `publishByInventoryItems`, which already catches and warns, so it never fires → call it directly (the unit row "still resolves when the publisher rejects" can stub a rejecting publisher either way) |

## Outside the checklist (never blocks by itself)
| # | Type | What | `path:line` | Owner decision |
|---|---|---|---|---|
| 1 | risk | After a 200, `freshItems = refetched?.items ?? items ?? []`: if the menu refetch fails, the stale menu decides the Toast, so a successful claim can read "{menu} ถูกปิดขายแล้ว" | `order/_hooks/useStockClaim.ts` (submit) | fix now (on refetch failure show the success Toast and leave the tile to the next refetch) · accept |
| 2 | risk | `as unknown as MenuItem` on a partial fixture in a unit test — the open CORE-01 test-double question | `lib/stock/claim.test.ts` (`distinctBlockers` case) | decide the CORE-01 test-double exception once |
| 3 | taste | AC8-pos-second-blocker and AC8-pos-forbidden keep the previous step's network-error Toast on screen (the spec shoots mid-flow; the AC result is visible); not disclosed this time | `.field-kit/proof/` | — |
| 4 | taste | Next dev indicator in several shots | `.field-kit/proof/` | — |
| 5 | coordination | `origin/main` moved to `7b7f07d` since the seed `cbe3d35` — ship merges main; CI on H decides | — | — |

## FIX
#1 [R1 · CORE-04] `StockEventsPublisher.publishItems` and its spec case are removed; no other caller exists; backend lint / typecheck / unit green.

## Next
CHANGES REQUIRED → `fix BRIEF-114 — audit round 1`.

## Re-audit — 2026-12-12 · `6f23db4` · round 2
Auditor: Cowork (separate tool). Scope (`audit.md` §4): finding #1 and the fix commit `6f23db4` only. CI run 48955459597 on `6f23db4`: success (GitHub API).

| # | Row | Result | Evidence |
|---|---|---|---|
| 1 | R1 · CORE-04 | fixed | `6f23db4` deletes `StockEventsPublisher.publishItems` and its spec case (17 lines, 2 files). `git grep publishItems` on S in `app/backend/src`: no hit. The catch-and-warn path stays covered by `stock-events.publisher.spec.ts:203` ("publishByInventoryItems … catches read failures"). Handoff fix round (worktree, uncommitted — lands at ship) shows reproduce (grep: 2 hits, both the method and its spec) → pass (0 hits, backend unit 707 passed, affected e2e 10 passed) |

Fix diff touches no locked, protected or frontend file. Suggest #2 (redundant try / catch in `publishInserted`) left as is — not on the FIX list.

**Recommendation: PASS**

## Re-audit — 2026-12-12 · `69236f5` · round 3
Auditor: Claude Code (subagent) · the brief header assigned Cowork; this round is a clean-context subagent of the builder tool, which wrote none of the code. Scope (`workflow.md` §3.4, `audit.md` §4): merge commit `69236f5` only (parents `607545b`, `7b7f07d`; merge base `cbe3d35`). No tests or servers started.

| # | Row | Result | Evidence |
|---|---|---|---|
| M1 | Conflict resolution | pass | `git show --remerge-diff 69236f5`: one conflict, the import block of `app/frontend/src/mocks/handlers.ts`. Keeps BRIEF-114's `blockMenuByJameson` / `isMenuStockFreed` / `setMenuItems` and main's `events` import; main's `venue-profile` import and `...eventsHandlers` / `...venueProfileHandlers` merged beside `createInventoryHandlers(currentMenuItems, setMenuItems)` |
| M2 | Files both sides changed | pass | Only `handlers.ts` and `docs/api/openapi.json`. For each, the +/- lines `cbe3d35`→`607545b` equal `7b7f07d`→`69236f5`, and `cbe3d35`→`7b7f07d` equal `607545b`→`69236f5`. `openapi.json` parses (154 paths); `merge-openapi.log` shows no diff |
| M3 · P1 | Nothing added or dropped; locked / protected files | pass | `git merge-tree --write-tree 607545b 7b7f07d` against `69236f5` differs only by the 5 removed conflict lines in `handlers.ts`, so every e2e file, brief, DR, design doc and audit equals its parent's version. No conflict markers in `app/` or `docs/` |
| M4 | Semantic interaction | pass | Main adds events / venue-profile (backend: venue-profile only; no stock, order or menu code). Its mocks import `logWrite` / `mockWrites` from `inventory.ts` and `mockBucket` from `menu.ts`, all still exported; new routes do not overlap the stock mocks; BRIEF-114's `no_toggle` mock role is additive. `merge-fe-e2e.log`: 254 passed, including the 9 stock tests and main's events / venue specs |
| M5 | CI on `69236f5` | pass, without e2e | Run 48963988847: `lock`, `checks`, `ci` success, head SHA matches. The run prints `e2e SKIPPED (SKIP_E2E=true)` (`.github/workflows` TEMP until 2026-12-14) — it is not e2e proof |
| M6 | Local gates on the merged tree | pass with a recorded red | Logs: unit contracts 285, backend 714, frontend 535 passed; lint / typecheck no errors; frontend e2e 254 passed; backend e2e 586 / 588, both failures in `test/push-delivery.e2e-spec.ts` (not in this branch's diff), re-run alone 3 / 3 (`merge-be-e2e-push.log`) — handled as brief §5 says (re-run alone, recorded) |
| D2 | Handoff *Merge round* | pass | Counts and conflict description match the logs and the diff (worktree, uncommitted) |

### Outside the checklist
| # | Type | What | Owner decision |
|---|---|---|---|
| 6 | risk | Brief §5 names "CI on S" as the clean full e2e run, but e2e is skipped in CI, so the full backend suite has no all-green run on this tree | accept · or re-run the full backend e2e once when Redis is idle |
| 7 | coordination | `origin/main` has since moved to `c62eddd` (PR #190, BRIEF-115). `git merge-tree` of `69236f5` with it is clean and it touches no file BRIEF-114 changed; the CI run above predates it | — |
| 8 | taste | `react-hooks/exhaustive-deps` warning at `order/_hooks/useStockClaim.ts:52` (CI annotation; from before the merge) | — |

Not verified: gate exit codes and the `bar_test_brief114` database (not printed in the logs); the stated cause of the push-delivery failures (shared Redis) is unproven; run proof not re-run.

### FIX
none

**Recommendation: PASS**
