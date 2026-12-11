---
id: CD-22
title: Expenses + P&L — P&L · margin per item · expenses · recurring · categories
revision: 9
status: approved   # Field approved 2026-12-11 00:04 on 1796922162-b70a · snapshot taken 2026-12-11 (34 files)
approved_by: Field
canvas: https://claude.ai/artifact/FxUYqTyaYLGuKi9wfFDn9p
canvas_version: 1796922162-b70a
ds_version: 1791561405-c72e
source: docs/features/expenses-pnl/design-source/CD-22/   # created at approval
surfaces: [web-backoffice]
sizes: [1280x800, 1024x768, 390x844]
drs: [DR-031]
depends_on: [CD-16, CD-18, CD-19]
---

# CD-22 — ค่าใช้จ่าย + กำไรขาดทุน

Built on The Loft Bar Design System (real DS components; dark/light Theme tweak). **Do not port canvas markup** — HeroUI v3 + tokens. Sample data only. Behaviour contract: `docs/features/expenses-pnl/design.md` (P1–P3 rev 2). Screens / states / actions: `docs/features/expenses-pnl/ui.md`.

## 0. Review items (stickies, orange)
| # | Item | Drawn |
|---|---|---|
| R1 | P&L for วัน · เดือน · ปี: hero (net; day = gross) + 4 supporting cards (2×2 at 1024, list at 390) · statement in R3 order + previous span + Δ · partial period badge "ยังไม่สิ้นสุด" | rev 2 (F1–F3) |
| R2 | Only manual expenses editable; other sources locked "แก้ที่ต้นทาง" | yes |
| R3 | Delete category (R5): confirm lists expenses + recurring templates · owner PIN · soft delete + audit · system category cannot be deleted | rev 2 (F4) |

## 1. Overview
Owner (`finance:manage`) · back office · sub-nav P&L / กำไรต่อเมนู / ค่าใช้จ่าย / ค่าใช้จ่ายประจำ / หมวด. Period filter วัน · เดือน · ปี applies to P&L and กำไรต่อเมนู. Journeys J1 (E1–E3), J2 (E1–E2), J3 delete category (E1–E3).

## 2. Boards
overview · journey-1 · journey-2 · journey-3 (delete category) · pnl (+ ต่อ 2, ต่อ 3 [12–17: กลุ่มเปิด · ยอดก่อนหน้า · picker เดือน/วัน/ปี]: month · current month · day · today · year + chart · no recipe · loading · error · empty · 1024 month · 1024 year) · items (+ ต่อ 2: month · margin · no recipe · day · current · year · empty · long) · expenses (+ ต่อ 2: incl. delete + PIN · PIN_INVALID · deleted) · recurring + categories (+ ต่อ 2, 3, 4 [ลบหมวด 12 รายการ ย่อ/ขยาย]: row menu · delete with expenses · empty · PIN_INVALID · deleted · deactivated · denied) · phone · 390 (P&L month / day / year, items, expenses, add sheet, delete sheet) · flow · Screen.

## 3. State coverage
`ui.md` → *Screen × State matrix*. Not drawn: export (PG2).

## 4. Action table
`ui.md` → *Action table* (P2 rev + every error: `PIN_INVALID` (inline under the PIN field), `EXPENSE_NOT_MANUAL` 409 (not reachable from the UI — only manual rows show ลบ), `VALIDATION_ERROR` 400, 403; `CATEGORY_IN_USE` dropped by R5).

## 5. e2e script
- **J1:** E1 record ค่าน้ำ พ.ย. ฿2,800.00 dated 30 พ.ย. (ค่าน้ำค่าไฟ) → toast "นับใน P&L พ.ย." · E2 P&L พ.ย.: net ฿61,500.00, +8.1 % vs ต.ค. · E3 items sorted by profit, Jameson Highball 71.0 %.
- **J3:** E1 หมวด ค่าซ่อม ⋯ → ลบหมวด · E2 confirm lists 3 expenses (฿6,250.00) + ดูแลเครื่องทำน้ำแข็ง "จะสิ้นสุดวันนี้", PIN → ลบหมวด · E3 Toast; expenses show "ค่าซ่อม (ลบแล้ว)" muted.
- **Day / year:** day พ. 9 ธ.ค. hero กำไรขั้นต้น ฿9,290 (+10.9 % vs พ. 2 ธ.ค.) · year 2569 to 10 ธ.ค. กำไรสุทธิ ฿585,510 (+33.5 % vs same span 2568) = sum of the 12 bars.
- **J2:** E1 ค่าเช่า → เปลี่ยนจำนวน ฿27,000.00 from ม.ค. 2570 · E2 two rows: old ends ธ.ค. 2569, new "เริ่มเดือนหน้า"; Nov P&L unchanged.

## 6. Strings & sample data
`Screen.dc.html` `renderVals()` (A / B month figures, rows, buckets, items, expenses, categories, templates, toasts).

## 7. Layout & tokens
Rail + header (POS shell, rail value รายงาน) · page head + SegmentedControl sub-nav · period bar (SegmentedControl วัน · เดือน · ปี + picker + partial badge + comparison note) · P&L: hero card (44 px figure, 34 on phone) + grid 4 / 2×2 / list · year chart card (12 bars, current month dashed) · statement table + 380 side column (buckets, loss) · cards: no satang, nowrap tabular figures; tables keep .00 · delete dialogs 640 with PIN · dialogs bottom sheet on phone · tokens only.

## 8. Components → platform
Select · SegmentedControl · Tag(count) · StatTile · Badge · Alert · Toast (action null) · Input · IconButton · Card → HeroUI v3. Tables and dialogs from tokens.

## 9. Behaviour rules
Each order line in one bucket (sold · comp · waste · returned) · cost frozen on the deduction (F3) · only `is_expense` receipt lines are expenses (F1) · recurring computed on read, edit = end + new (F4) · revenue by business day of placement (F6) · other income = whole-bar fees + forfeited deposits + ค่าตั๋ว.

## 10. Review result
**Rev 4 (Field render check, 20:30) — fresh reviewer (sonnet, medium) on RENDERED frames (icons do not draw in the check viewer). Verdict PASS, no Must fix.** ✅ F5: `.tr .num` is `white-space: nowrap` (shared style) · P&L at 390 is 2 columns — amount with Δ % under it in small text (no Δ column), amount column 150 px · P&L Δ column 108 px (1280) / 96 px (1024) · items 390 margin column 84 px; checked pnl 1280 "+100.0 %", "-฿1,392,000.00", 1024 frames, items 1280 / 390, phone · 1–4 · ✅ F6: phone · 5 expenses as stacked rows (line 1 date + title + actions; line 2 category · source + amount), total row and footnote inside the frame. Not rendered by the reviewer: expenses 1280 / recurring / categories boards.
- Open (observed in the check viewer, not changed): pnl frames 1, 3, 4, 5, 10, 11 end mid-row at the frame bottom (heights 1100–1860) — may be the viewer's fallback font; Field to confirm on render · items 390 badge "ไม่มีสูตร — ไม่มีต้นทุน" clipped at the cell edge.
**Rev 3 (Field review round 2, 18:59) — fresh reviewer (sonnet, medium), from source; counts cross-checked.** Verdict PASS WITH FIXES, no Must fix. Should fix done anyway: category header "พ.ย. (31)" no-wrap · system row shows a lock + "ระบบ" · after deleting ค่าซ่อม the header reads 30 · journey-1 frames say "before / after ค่าน้ำ". Open (interactive only): the phone Select sub-nav sits in an overflow-hidden row — the native dropdown is unaffected in the app; check on render.
- Should fix (rev 2) → rev 3: ✅ category counts = expense list (31 items = ฿245,500 = P&L rows; per category: ค่าเช่า 1 · ค่าแรง 2 · ค่าน้ำค่าไฟ 2 · ค่านักดนตรี 4 · ค่าซ่อม 1 · วัตถุดิบไม่นับสต็อก 12 · อื่นๆ 9) · ✅ phone sub-nav with 5 pages = Select (shared rule: > 3 sub-pages on 390) · ✅ D2 "ต้องใช้สิทธิ์ จัดการค่าใช้จ่ายและกำไร (finance:manage)".
**Rev 2 (Field review round, 2026-12-10) — fresh subagent reviewer (sonnet, medium), from source, not rendered; numbers recomputed in node.**
- Verdict: PASS WITH FIXES — F1–F4 + PS2 applied; arithmetic checks (month net ฿61,500 +8.1 % · current ฿51,010 +1.4 % · day gross ฿9,290 +10.9 % · today ฿6,220 +7.2 % · year ฿585,510 +33.5 % = sum of bars; expense total after delete ฿227,100 / 29). 5 Must fix, all fixed once: P&L / journey frame heights (month 1500 · current 1600 · year 1760 · 1024 1620 / 1860) · items follow the day filter (+ day / current-month frames) · empty-category delete copy names no other category · phone expense action column 76 px · ui.md CATEGORY_IN_USE rows removed. Also done: dialog list scrolls, Thai wording instead of "soft delete / audit log" in copy, chart labels one decimal + month numbers on phone, revenue sub-label per unit, day note row wraps.
- Open Should fix (not done): category counts table (25) vs expense filter total (31) · phone sub-nav with 5 segments may clip at 390 (verify on render).
- Rev 1 history: 2 passes PASS WITH FIXES, all Must fix fixed (current-month compare, J1 new bill, tones, 1024 widths).

## 11. Spec questions / gaps
PS1–PS8 answered (Field, 2026-12-10); PG1–PG3 in `ui.md` (end of file).

## 12. Revisions
| Rev | Date | Change | Authority |
|---|---|---|---|
| 1 | 2026-12-10 | Canvas built (13 boards + Screen) · in-review | design.md P1–P3 rev 2; requirements Confirmed 2026-12-09 |
| 9 | 2026-12-11 | F19 สูญหาย cause rows: Δ uses the cost rule (decrease green, increase red) like the rest of หัก ต้นทุนขาย | Cowork render check 00:05 |
| 8 | 2026-12-10 | F14 flow strip removed (desk + 390), hero + collapsed grouped table stay, frame heights re-fit (desk −80, 390 −280) · F15 ต.ค. สูญหาย causes sum ฿7,400 (2,600 / 1,500 / 3,300) so Δ shows · F16 สูญหาย at the คอมพ์ / ของเสีย indent, causes one level in, link "ดูหน้าสูญหาย ›" · F17 phone · 3 badge "ปีนี้ยังไม่สิ้นสุด" below the row, "ปีนี้" on the label row · F18 880 cap dropped: full content width, amount 160 / Δ 96 right-aligned, row hover (1024 / 390 unchanged) | Field, in session, 2026-12-10 23:56; Cowork render check 23:58 |
| 7 | 2026-12-10 | F11 P&L: flow strip (day view stops at กำไรขั้นต้น) · 1 amount column + Δ, prior-period column behind switch · groups หัก ต้นทุนขาย (4) · บวก รายได้อื่น (3) · หัก ค่าใช้จ่าย (7) collapsed with count chip + subtotal · สูญหาย row expands to 3 causes · line counts in sub-labels · right rail removed · expense rows link `?month&category`, สูญหาย → CD-17 loss page · max-width 880. F12 one period control + compare chip (same on items) · picker per unit · 390 bottom sheet. F13 delete-category: summary line + 3 recent + "ดูทั้งหมด n" · scroll ≈5 rows, pinned total. New frames: pnl ต่อ 3 (12–17) · recurring ต่อ 4 (13–14) · phone 8–11; pnl 1–11 heights reduced | Field round 3 (2026-12-10 23:43) |
| 6 | 2026-12-10 | Cowork render check: F7 pnl · 2 and pnl (ต่อ 2) · 6 → 1760 · F8 expenses · 5 → 1000 (board +100, boards below moved) · F9 Toast bottom-right desk / bottom full-width phone · F10 "฿0.00" (no minus on zero) + sub-label wraps at 1024 | Field, in session, 2026-12-10 21:30 (Cowork render check) |
| 5 | 2026-12-10 | Field round 4: pnl frames 1 · 3 · 4 · 5 · 10 · 11 taller so the last row (กำไรสุทธิ) shows (real clip, not the font) · items 390 badge "ไม่มีสูตร" (info box already explains no cost) | Field, in session, 2026-12-10 20:45 (round 4) |
| 4 | 2026-12-10 | Field render check: F5 numbers never wrap (nowrap + tabular · Δ under the amount at 390 · wider % columns) · F6 phone expenses list as stacked rows | Field, in session, 2026-12-10 20:30 (Cowork render check) |
| 3 | 2026-12-10 | Field round 2: category counts = expense data · phone sub-nav Select · D2 denied copy · reviewer Should fix | Field, in session, 2026-12-10 18:59; board-convention.md (D2) |
| 2 | 2026-12-10 | Field review: F1 hero + supporting grid / list · F2 period วัน · เดือน · ปี (P&L + items, year chart) · F3 "ยังไม่สิ้นสุด" copy · F4 delete category with PIN (replaces CATEGORY_IN_USE) · PS2 delete manual expense with PIN · PS8 per-unit comparisons · reviewer Must fix ×5 | Field, in session, 2026-12-10; requirements R3, R5; design.md › Contract additions |


## 13. Field review (2026-12-10) — changes for rev 2

| # | Change | Boards | Source |
|---|---|---|---|
| F1 ✅ | **Stat cards: "1 hero + small group".** Net profit is a full-width hero card (Δ% under the number). Supporting figures (รายได้ · ต้นทุนขาย · กำไรขั้นต้น · รายได้อื่น) in a grid: 4 columns at 1280, **2×2 at 1024**; on **390 a list** (label left, amount right) instead of cards. Numbers never wrap — the label wraps instead; tabular figures; no satang on cards (tables keep .00). Day view: the hero is กำไรขั้นต้น. | `pnl · *`, `phone · 390` | Field, in session, 2026-12-10 |
| F2 ✅ | **Period filter วัน · เดือน · ปี** (segmented control + date picker for the chosen unit). Day: gross profit headline, day-dated expenses + other income, note "ค่าใช้จ่ายรายเดือน (ค่าเช่า ฯลฯ) ดูในมุมมองเดือน", no net profit; compare with the same weekday last week. Month: as drawn; compare same days of last month. Year: totals + 12-bar month chart; current year = year to date vs same span last year. `/pnl/items` follows the same filter. Spec already updated: requirements R3, design `GET /pnl?period=day|month|year&date=`. | `pnl · *`, `items`, journey, `phone · 390` | Field, in session, 2026-12-10 |
| F3 ✅ | **Copy: "ยังไม่สิ้นสุด"** replaces "ยังไม่จบ" everywhere — per unit: "วันนี้ยังไม่สิ้นสุด" · "เดือนนี้ยังไม่สิ้นสุด" · "ปีนี้ยังไม่สิ้นสุด" (partial-period badge next to the period picker and in the comparison note). | `pnl · *`, `items`, `phone · 390` | Field, in session, 2026-12-10 |
| F4 ✅ | **Delete category (spec R5):** ลบ in the category row menu → confirm dialog lists the expenses in that category (date · amount · note, scroll if long, total) and active recurring templates ("จะสิ้นสุดวันนี้") → 4-digit **PIN** field (same as void / comp) → ลบ (danger). After: Toast "ลบหมวด … แล้ว"; past expenses show "{ชื่อ} (ลบแล้ว)" (muted); the category leaves every picker. States: no expenses (short confirm, PIN still required) · wrong PIN (`PIN_INVALID`) · system category (no ลบ in its menu). Replaces the `CATEGORY_IN_USE` frame. | `recurring + categories · *`, `expenses · 1` | Field, in session, 2026-12-10 |
| F5 ✅ | **MUST — numbers wrap (breaks F1 "numbers never wrap").** 390: the minus sign drops to its own line on large negatives (ปี view: ต้นทุนขาย "-" / "฿1,392,000.00", ค่าแรง); every compare cell wraps "+5.8" / "%" (P&L 390, items 390 margin "71.0 / %", and "+100.0 / %" at 1280). Fix: `white-space: nowrap` + tabular numbers on all money / % cells; at 390 show Δ under the amount instead of a separate column. | `pnl · *`, `phone · 1–4` | Cowork render check, 2026-12-10 |
| F6 ✅ | **MUST — expenses list clipped at 390** (`phone · 5`): the amount column runs past the frame ("฿25,000.0…"). Use the stacked-row pattern (date + item line 1, category + amount line 2) at 390. | `phone · 5` | Cowork render check, 2026-12-10 |
| F7 ✅ | **MUST — net profit row still cut on 2 frames** (not in the rev-5 +160 list): pnl · 2 (เดือนยังไม่สิ้นสุด, 1600) and pnl (ต่อ 2) · 6 (1 เมนูไม่มีสูตร, 1600) end at "อื่นๆ" — no กำไรสุทธิ row, card bottom cut. Make both 1760. | `pnl · 2`, `pnl (ต่อ 2) · 6` | Cowork render check, 2026-12-10 21:30 |
| F8 ✅ | **MUST — expenses · 5 (saved)**: the new row "ค่าน้ำ พ.ย." is cut at the frame bottom and the total row is hidden (the frame is the proof the save landed). Frame 900 → 1000 so the new row + "รวม พ.ย. 2569 (31 รายการ) ฿245,500.00" show. | `expenses · 5` | Cowork render check, 2026-12-10 21:30 |
| F9 ✅ | Toast top-right covers the page-head primary button (บันทึกค่าใช้จ่าย / เพิ่มหมวด) on expenses · 5, expenses (ต่อ 2) · 8, recurring (ต่อ 2) · 10, (ต่อ 3) · 11 — same rule as CD-20 F13: bottom-right on desk, bottom full-width on phone. | `expenses · 5 / 8`, `recurring · 10 / 11` | Cowork render check, 2026-12-10 21:30 |
| F10 ✅ | Small: "-฿0.00" (negative zero) in compare columns → "฿0.00" · at 1024 the sub-label "น้ำแข็ง มะนาว — ใบรับของ (ไม่นับสต็อก" is cut with no ellipsis (pnl (ต่อ 2) · 10–11) → ellipsis or wrap. | `pnl · *` | Cowork render check, 2026-12-10 21:30 |
| F11 ✅ | **P&L layout: show each number once, group the statement.** (a) Replace the 4 supporting tiles with a **flow strip**: รายได้ − ต้นทุนขาย = กำไรขั้นต้น + รายได้อื่น − ค่าใช้จ่าย = กำไรสุทธิ (each number once; last step tinted success / danger). Hero card stays (F1). Day view: strip stops at กำไรขั้นต้น. 390: strip = the F1 list. (b) **Statement table:** one amount column + Δ % ; previous-period column only behind a toggle "แสดงยอดเดือนก่อน" (label follows the unit). Groups **หัก ต้นทุนขาย (4) · บวก รายได้อื่น (3) · หัก ค่าใช้จ่าย (7)** collapsed by default with a count chip and subtotal; no minus sign on rows inside a group (the group says หัก / บวก); sub-labels only when the group is open. Subtotal rows รายได้ · กำไรขั้นต้น · กำไรสุทธิ always visible. (c) **Remove the right rail.** "ทุกบรรทัดออเดอร์…" → line counts move into the ต้นทุนขาย rows' sub-labels (ขาย 1,820 · คอมพ์ 34 · ของเสีย 12 บรรทัด); "ยกเลิกก่อนทำ 21 บรรทัด — ไม่มีต้นทุน" = footnote under the group; the one-bucket rule = info hint on the group header. "สูญหาย" breakdown → the สูญหาย row expands (same pattern) to its 3 causes. (d) **Drill-down, no filter on the P&L:** expense rows open the expenses page for the same month with that category chip selected (`?month=&category=`); สูญหาย opens the CD-17 loss page for the same period; คอมพ์ / ของเสีย show counts only (no link — no order-line list in Phase 1). (e) Table max-width ≈ 880 px at 1280, left-aligned. Frames: pnl · 1 collapsed, one frame with ต้นทุนขาย + สูญหาย expanded, toggle on, day view, 1024, 390 (strip list + groups). | `pnl · *`, `phone · 1–4`, journey-1 E2 | Field, in session, 2026-12-10 23:43 |
| F12 ✅ | **One period control (Google-Calendar pattern), replaces F2's picker UI** (API unchanged: `period=day\|month\|year&date=`). One row: `[วัน · เดือน · ปี]  ‹  พ.ย. 2569 ▾  ›  [เดือนนี้]`. The segment only sets the step of ‹ ›; the label opens a picker for that unit (calendar / month grid / year list); the jump button follows the unit (วันนี้ · เดือนนี้ · ปีนี้); "ยังไม่สิ้นสุด" badge (F3) sits next to the label. Comparison moves into a chip in the same row ("เทียบ ต.ค. 2569", day view "เทียบ พ. ที่แล้ว") — remove the separate "เทียบกับ…" line and the "เดือน" caption above the picker. Same control on `/pnl/items`. 390: segment on its own line, ‹ label › below, picker = bottom sheet. Frames: picker open per unit (3), 390. | `pnl · *`, `items · *`, `phone · *` | Field, in session, 2026-12-10 23:43 |
| F13 ✅ | **Delete category with many expenses: summary first, list capped** (extends F4). Top of the dialog: one warning line "ค่าใช้จ่าย {n} รายการ · ฿{sum} ({first}–{last} เดือน)" + what happens ("ยังอยู่ใน P&L เดิม แสดงเป็น '{ชื่อ} (ลบแล้ว)'"). Then the 3 most recent rows + "ดูทั้งหมด {n} รายการ"; expanded = list scrolls inside the dialog at ≈ 5 rows, total row pinned at the bottom. Recurring templates: same rule, separate block. PIN as F4. 390 = bottom sheet, same rule. Frames: 0 expenses (short confirm) · 3 · 12 collapsed · 12 expanded. | `recurring + categories · *`, journey-3 | Field, in session, 2026-12-10 23:43 |
| F14 ✅ | **Net profit shows 3 times in the default view** (hero ฿61,500 · flow strip last step · collapsed table last row) — with the groups collapsed, the table already reads as the flow (รายได้ · หัก ต้นทุนขาย · กำไรขั้นต้น · บวก รายได้อื่น · หัก ค่าใช้จ่าย · กำไรสุทธิ), so the strip repeats all 6 numbers. Cause: F11 (a) + (b) together. **Remove the flow strip** (desk + 390); hero + collapsed table carry the flow. Confirmed by Field, in session, 2026-12-10 23:56. | `pnl · *`, `pnl (ต่อ 2–3)`, `phone · 1–3` | Cowork render check, 2026-12-10 23:58 (on 1796921424-3510) |
| F15 ✅ | สูญหาย causes show Δ "ใหม่" on all 3 rows (no ต.ค. cause data in the sample) — add ต.ค. values that sum to ฿7,400 so Δ shows, or "—" when no breakdown exists for the earlier period. | `pnl (ต่อ 3) · 1`, `phone` | Cowork render check, 2026-12-10 23:58 (on 1796921424-3510) |
| F16 ✅ | Expanded ต้นทุนขาย: สูญหาย is indented one level deeper than its siblings (คอมพ์ · ของเสีย) and its 3 causes sit at its own level — สูญหาย at the sibling level, causes one level in. Link label "ดูการนับสต็อก ›" → "ดูหน้าสูญหาย ›" (it opens the CD-17 loss page). | `pnl (ต่อ 3) · 1` | Cowork render check, 2026-12-10 23:58 (on 1796921424-3510) |
| F17 ✅ | phone · 3 (ปี, 390): "ปีนี้" drops to its own line under the label while phone · 1–2 keep the jump button on the label row — same row as 1–2 (move the "ปีนี้ยังไม่สิ้นสุด" badge under the row). | `phone · 3` | Cowork render check, 2026-12-10 23:58 (on 1796921424-3510) |
| F18 ✅ | **Drop the 880 px table cap** (F11 e) — hero + statement table use the full content width at 1280, same as items / expenses; amount column ≈ 160 px and Δ ≈ 96 px right-aligned, label column flexible; row hover highlight. 1024 / 390 unchanged. | `pnl · *`, `pnl (ต่อ 2–3)` | Field, in session, 2026-12-10 23:56 |
| F19 ✅ | สูญหาย cause rows color Δ as revenue (−19.2 % · −13.3 % · −15.2 % in red) while the สูญหาย row above shows −16.2 % in green — cause rows are costs: a decrease is green, an increase red (same rule as every row in หัก ต้นทุนขาย). | `pnl (ต่อ 3) · 1` | Cowork render check, 2026-12-11 00:05 (on 1796921902-e15d) |

## 14. Source snapshot
Taken 2026-12-11 at canvas version `1796922162-b70a`: `docs/features/expenses-pnl/design-source/CD-22/` (34 files). SHA-256 inventory + drift note in `docs/features/expenses-pnl/ui.md`.
