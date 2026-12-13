# Audit — BRIEF-126 Stock list fixes: names readable at 1024 and cards at 390; bar can open when stock is out; out-row copy and minus sign

| | |
|---|---|
| **Auditor** | Cowork (separate tool; assigned by brief header) · **Date** 2026-12-12 |
| **Brief revision** | 2 · **Audited S** `f392345` · **Lock commit** `4f3e1ed` |
| **Flags** | none — no flag checklist applies |
| **Recommendation** | **PASS** |

## Rows
| Row | Result | Evidence |
|---|---|---|
| A1 | pass | `stock-list-fixes.spec.ts` "AC-1 an out item…": button visible, one Gin `POST …/open`, `clientKey` UUID, Toast · `stock-open.spec.ts` AC-8 (P-7) · run proof: live open 200, then owner `GET /inventory/overrides` → `"status":"met","resolvedByType":"container_open"` (DEFECT-020 replayed end to end) |
| A2 | pass | "AC-2 …": Gin `auto86Enabled` true in the mock, open cell `toHaveText("หมด — รอรับของ")`, "ปิดขายอัตโนมัติอยู่" count 0 · `open-copy.ts:86`, `open-copy.test.ts:55` |
| A3 | pass | "AC-3 …" bar and manager: "−20 ml" present, "-20 ml" count 0 · `quantity.ts:27-28` · `stock.test.ts:29` |
| A4 | pass | "AC-4 …": five name links ≥ 200 px at 1024, headers exactly ชื่อ · คงเหลือ · ภาชนะที่เปิดอยู่ · สถานะ, Gin second line "A · นับแม่น · ml · ขวด 700 ml", click → `/pos/stock/<Gin>` · live: 320 px at 1024 |
| A5 | pass | "AC-5 …": six headers; row headers `toHaveText` exact names (would catch a hidden second line) |
| A6 | pass | "AC-6 …": no table, list of 5 cards with name link, meta, คงเหลือ, status word, button on Gin and Jameson only; list `scrollWidth ≤ clientWidth`; Jameson's button inside 0…390 |
| A7 | pass | handoff *Gates*: lint 0 · typecheck 0 · unit 559 passed · e2e 292 passed (full local run at `1fe3ee6`; the later commits are docs only). CI skips e2e (`SKIP_E2E`, see Outside #2) |
| T1 | pass | every §6 row has a test asserting text / request / geometry, not classes; AC 1 and AC 4 were red for the defect reason |
| T2 | pass | lock `4f3e1ed` = first `test(BRIEF-126): acceptance (red)` in `main..f392345`; red output in the handoff is 7 assertion failures; `git diff 4f3e1ed f392345 -- app/frontend/e2e/` empty; no `.skip` / `.only` / `xit` |
| P1 | pass | `e2e/stock-open.spec.ts`: exactly the P-7 edit (title, loop without Gin, Gin button visible), trailer `Approved-by: Field (e2e-change)` on `4f3e1ed`, *Owner approvals* row · `docs/features/stock/ui.md`: R3-5 row only (P-8) · `docs/defects/DEFECT-019…021`: only *Status* → In progress and *Fixed by* → BRIEF-126 (workflow §3.3 seed rule), the rest byte-identical to the logged files · brief identical to the Ready Rev 2 file |
| P2 | pass | web only; screen files ↔ `ui` on; runtime change ↔ `runproof` on; no schema / contract / deps |
| P3 | pass | every changed file is in §4 or §9 (StockCards, StockList, StockRow, StockTable, `useIsBelowXl`, `list-copy`, `open-copy`(+test), `quantity`, `signed`, `stock.test`, `mocks/inventory`(+test), the two e2e files, ui.md, defects, brief, handoff) |
| F | n/a | no flags on the brief |
| U1 | pass | CD-16 `list · 390` states: 1 loaded = cards; 2 loading, 3 empty and 4 error / filter keep the shared `StockListSkeleton` / `StockEmpty` / `StockListError` / chips (`StockList.tsx:22-35`, branch taken before the cards); 5 saved: Toast unchanged, fresh-row highlight wired as the table (`opener.freshId`) |
| U2 | pass | opened 7 result shots + 3 before shots: **AC1-stock-bar-out-button** (live, staff 1280) Gin row "−20 ml", "หมด — รอรับของ", เปิดของใหม่ button — the same image is filed as AC2 and AC3 and shows both (no suffix; the minus); **AC1-stock-bar-open-toast** warning Toast "Gin ขายเกิน 1 ขวด" with เลิกทำ, row highlighted; **AC4-stock-owner-1024** four columns, names Gin / Jameson / Syrup / มะนาว readable with the category line under each; **AC5-stock-owner-1280** six columns as before, Gin out with button; **AC6-stock-owner-390** cards: name + status badge + chevron, "A · นับแม่น · ml · ขวด 700 ml", "คงเหลือ −20 ml" in red, open line with button — matches `ListPhone` / `Screen.dc.html` card; **before-owner-1024** header "ชื่อหมวด", no names (the defect); before-owner-390, before-bar-out-1280 show the old states |
| R1 | pass | core.md: no type cheats, no silent catch, no dead code (old private `metaOf` / `warningOf` moved, not left) · FE rules: one finding Suggest (#1) |
| D1 | pass | ui.md R3-5 added (P-8); no `design.md` / INVARIANTS change needed (L2 unchanged) |
| D2 | pass | handoff has gates with exits, lock red output, run proof with raw override line and teardown, Builder's choices inside their bounds, *Callers affected* for `formatStock`, disclosures |

## Findings
| # | Row | Reference | Must fix / Suggest | `path:line` | Current → Updated |
|---|---|---|---|---|---|
| 1 | R1 | FE-03 (one component per file) | Suggest | `app/frontend/src/app/pos/stock/_components/StockCards.tsx:21` | `StockCard` and `StockCards` share a file → move `StockCard` to `StockCard.tsx` |
| 2 | T1 | CORE-03 (assert the outcome) | Suggest | `app/frontend/e2e/stock-list-fixes.spec.ts` AC-6 Gin texts | "หมด" also matches "หมด — รอรับของ", so the status word is not proven on its own → assert the badge text exactly (locked file: next time a brief touches it, with an `e2e-change` OK) |

`Suggest` never blocks PASS.

## Outside the checklist
| # | Kind | Note |
|---|---|---|
| 1 | risk | At 390 the toolbar's เพิ่มรายการ button is clipped at the right edge and the shell header makes the page 610 px wide — present before and after (`before-owner-390.png`, `AC6-stock-owner-390.png`). Not in this brief (§2 *Out*: shell header). Owner decides: log a defect now · accept. |
| 2 | risk | CI e2e is switched off (`SKIP_E2E=TRUE`, `ci.yml` "TEMP until 2026-12-14"), so the only full e2e proof is the builder's local run (292 passed). Owner decides: merge on the local run · wait for CI e2e to be back and re-run on H. |
| 3 | note | The first local full e2e run had 8 timing failures in files this branch does not touch (load ≈ 32); each passed alone and the next full run was clean. Same pattern as the known frontend flake. |
| 4 | note | As decided with DEFECT-020 A: the bar can now tap เปิดของใหม่ on an item that really is out. The result is an extra open (and possibly a loss row) the owner sees — the accepted trade-off. |
