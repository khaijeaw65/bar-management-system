# Audit — BRIEF-135 Owner reads P&L and margin per item on screen (expenses-pnl slice F⑤)

| | |
|---|---|
| **Auditor** | Cowork (separate tool — the implementer is Claude Code; assigned by the brief header *Auditor Cowork*) · **Date** 2026-12-13 |
| **Brief revision** | 4 · **Audited S** `2387392` · **Lock commit** `36ffbbb` |
| **Flags** | none — no flag checklist applies |
| **Recommendation** | PASS |

Read from the main checkout against `feat/BRIEF-135-finance-pnl-web` by ref (local = `origin/…` = `2387392`, merge base `47cf661`; `git fetch` refused by the VM proxy). CI on S: run 49108722503 green after one rerun of an `app/mobile` timeout this branch does not touch (handoff); CI skips e2e until 2026-12-14, so the e2e evidence is the local runs.

## Rows
| Row | Result | Evidence (`path:line` · test name · screenshot) |
|---|---|---|
| A1 | pass | `finance-pnl.spec.ts:72` "hero, cards, statement, buckets and loss of พ.ย. (pnl·1)" · `AC1-pnl-month.png`: hero ฿61,500 "+8.1 % vs ต.ค. ฿56,900", cards ฿412,000 / ฿131,000 / ฿267,000 "64.8 % ของรายได้" / ฿40,000, statement with "หัก ต้นทุนขาย 4" ฿145,000.00, buckets 1,820 / 34 / 12 / 21 lines, loss ฿6,200.00 + "ดูหน้าสูญหาย ›" |
| A2 | pass | AC 2 cases · `AC2-pnl-running-month.png` (badge, note "เทียบกับ พ.ย. วันที่ 1–10 (ช่วงเดียวกัน)", Alert "ข้อมูลถึง 10 ธ.ค.", hero "vs พ.ย. 1–10 ฿50,310") · `AC2-pnl-day.png` (hero กำไรขั้นต้น "vs พ. 2 ธ.ค.", no กำไรสุทธิ row, day cards "รายได้อื่น (วันนั้น)" / "ค่าใช้จ่ายลงวันที่ (วันนั้น)") · `AC2-pnl-today.png` ("เทียบกับ พฤ. 3 ธ.ค. ถึง 10:00") · `AC2-pnl-year.png` (12 bars, ธ.ค. dashed, hero ฿585,510, note "1 ม.ค.–10 ธ.ค. 2568") |
| A3 | pass | AC 3 · `AC3-pnl-no-recipe.png`: "1 รายการไม่มีต้นทุน — ต้นทุนขายอาจต่ำกว่าจริง" + "ดูกำไรต่อเมนู ›" (P-9) |
| A4 | pass | AC 4 · `AC4-pnl-loading.png` · `AC4-pnl-error.png` ("โหลด P&L ไม่สำเร็จ" + ลองอีกครั้ง) · `AC4-pnl-empty.png` ("ยังไม่มีข้อมูลเดือนนี้", ต.ค. 2569) |
| A5 | pass | AC 5 · `AC5-pnl-1024.png` · `AC5-pnl-390-month.png` (Select sub-nav "หน้า", cards stacked, no previous column, Δ % under each amount, buckets and loss below) |
| A6 | pass | `finance-pnl-items.spec.ts` · `AC6-items-profit.png` (7 rows with the P-5 figures, หมูยอทอด last with "ไม่มีสูตร" and "—", chips 7 · 6 · 1, sort กำไรรวม / margin %, footer "แสดง 7 จาก 7…") · `AC6-items-margin.png` · `AC6-items-390.png` |
| A7 | pass | AC 7 (both pages, no `/api/pnl*` request) · `AC7-pnl-denied.png` · `live-pnl-manager-denied.png` (live 403) |
| A8 | pass | AC 8 · `AC8-pnl-groups-open.png` (ต้นทุนขาย → 4 lines incl. สูญหาย with link; ค่าใช้จ่าย → 7 categories in API order, each "ดูรายการ ›", ค่าซ่อม Δ "ใหม่"; รายได้อื่น opens no rows) · `AC8-pnl-compare.png` (switch on → previous column) |
| T1 | pass | 19 cases in `finance-pnl.spec.ts` + the items spec assert exact strings from P-5 / P-6 / P-10 and request queries; failure states present (error, empty, denied) |
| T2 | pass | lock = first `test(BRIEF-135): acceptance (red)` in `origin/main..2387392` = `36ffbbb` (`Approved-by: Field (e2e-change)`); 28 / 28 red on assertions; `git diff 36ffbbb 2387392` on the 3 locked specs + `playwright.config.ts`: empty; no `.skip` / `.only` / `fixme` |
| P1 | pass | protected paths: `finance-recurring-categories.spec.ts` — exactly the §9 change at `:313-323` (title, URL `/pnl$`, h1 `กำไรขาดทุน (P&L)`, 5-page label loop, checked `P&L`), committed in the lock with the e2e-change trailer and an *Owner approvals* row · `docs/features/expenses-pnl/ui.md` (§9: *Frontend brief(s)* row, PG8, PG9) |
| P2 | pass | screen files ↔ `ui` · runtime ↔ `runproof` (live stack, BRIEF-131 §7 orders) · no schema / dependency / contract change |
| P3 | pass | outside §4: `FinanceSelect.tsx` (`hideLabel`, BRIEF-134 callers unchanged) and new files inside `pos/reports/pnl/**` — listed under handoff *Files outside the code map* |
| U1 | pass | `pnl` ·1–14, `items` ·1–8 and `phone · 390` each covered by a case; deferred parts named in the brief (loss kinds, other-income lines — PG8; popovers — P-7) |
| U2 | pass | 18 screenshots opened (listed above); each shows its AC result and matches the CD-22 boards within P-1 … P-10 |
| R1 | pass | no `as any`, `@ts-ignore`, `eslint-disable`, `?? ''` in `src/`; `PnlSubNav` current page by the longest match (`currentPage`, brief §4 row) instead of `startsWith`; reads parsed with `PnlSchema` / `PnlItemListSchema`; FE-08 respected (shared pieces under `pnl/`, pages never import each other's `_components`) |
| D1 | pass | `ui.md` *Frontend brief(s)* row + PG8 + PG9 |
| D2 | pass | gates with exits; full web e2e 452 passed locally (temporary uncommitted config raising only `webServer.timeout`, disclosed) at the commit before the review fixes, then the 5 affected specs 48 passed after `884d593` (which changes only files under `pos/reports/pnl/**`); lock red output; *Builder's choices* inside bounds; run proof (live, torn down); one non-reproduced timeout disclosed; Work commit + CI line |

## Findings
None.

## Outside the checklist (never blocks by itself)
| # | Type | What | `path:line` | Owner decision |
|---|---|---|---|---|
| 1 | `risk` | Year view: each category's "ดูรายการ ›" opens January's expenses (`?month` = month of `date`, and a year's `date` is 1 Jan — P-8 as written). Built as the brief says. | handoff *Questions* | accept · or a follow-up: year links open the current month |
| 2 | `taste` | A category only the previous span has is not listed (AC 8 lists `current.expenses.byCategory`), so its previous amount is in the group total but not on a line. | `pnl/_lib/statement.ts` | — |
| 3 | `taste` | On the live API a zero-profit month draws no bar (label "0.0k" still shows); not in the mock. | `YearChart` | — |
| 4 | `taste` | Day hero subtitle "รายได้ − ต้นทุนขาย − คอมพ์ − ของเสีย" omits สูญหาย although `grossProfit` subtracts it — copied from the board. | board `Screen.dc.html` | — |

`origin/main` has moved to `e51d46f` (BRIEF-075, a check-lock fix); `git merge-tree` with `2387392` shows no conflict.

## Next
▶️ **Next → Claude Code** · model standard · effort low — PASS; commit this report and the final handoff as H, open the PR
```text
ship BRIEF-135
```
