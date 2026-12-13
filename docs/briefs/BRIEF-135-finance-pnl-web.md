# BRIEF-135 — Owner reads P&L and margin per item on screen (expenses-pnl slice F⑤)

| | |
|---|---|
| **Owner** | Field · **Implementer** kj (Claude Code) · **Auditor** Cowork |
| **Type** | Feature |
| **Link** | `Feature: expenses-pnl` → [requirements](../features/expenses-pnl/requirements.md) R3 · [design](../features/expenses-pnl/design.md) *Slices* F⑤ · [ui](../features/expenses-pnl/ui.md) CD-22 `pnl`, `items`, `phone · 390` |
| **Status** | Ready · **Revision** 4 |
| **Depends on** | BRIEF-131 (F② API) — merged (#203) · BRIEF-134 (F④: `pnl/layout.tsx`, sub-nav, route permission, `lib/api/finance.ts`, `mocks/finance.ts`) — merged (#210) · **Unblocks** none |
| **Sections on** | `e2e` `runproof` `ui` |
| **UI** | screens (CD-22 rev 9, approved Field 2026-12-11 00:04, snapshot `docs/features/expenses-pnl/design-source/CD-22/`) |
| **Run with** | build: standard / high · audit: standard / medium |
| **Flags** | none hard (web only, read-only screens on the F② API) |

## 1. Goal
The owner picks วัน · เดือน · ปี and a date and sees the P&L: a hero figure (net profit; gross profit on the day view), cards รายได้ · ต้นทุนขาย · กำไรขั้นต้น · รายได้อื่น, the statement in R3 order with the previous span and Δ %, line buckets and loss, a 12-month chart on the year view, and a "ยังไม่สิ้นสุด" badge on a running period. กำไรต่อเมนู shows margin per item for the same period. Requirements: R3 · ui.md journey J1 (P&L + items part).

## 2. Scope
**In:**
- Pages `/pos/reports/pnl` (P&L) and `/pos/reports/pnl/items`; prepend `P&L · กำไรต่อเมนู` to `PNL_PAGES`; the entry link (BRIEF-134 P-7) moves to `/pos/reports/pnl`.
- Period bar (P-1, P-7, P-10), `getPnl` / `getPnlItems` in `lib/api/finance.ts`, mock handlers + fixtures (P-6).
- Board states: `pnl` ·1–14 (·12 fold open, ·13 groups + links, ·14 compare switch), `items` ·1–8, `phone · 390` P&L month / day / year, items, open group.

**Out:**
- **F③ — other sources:** other-income lines (ค่าเหมาร้าน · มัดจำที่ริบ · ค่าตั๋ว) and receipt / event / payroll expense rows arrive with F③ (waits for ticketing T①). `otherIncome.lines` is untyped today (`finance.ts:144`), so only the รายได้อื่น total is shown (P-9).
- Loss by kind (เปิดขวดใหม่ แต่ขวดเดิมขาด · แจ้ง ยังมีของ แต่ไม่พบ · นับสต็อกขาด): no `/pnl` field; the loss card shows the total and links to `/pos/stock/loss` (P-9).
- The board's picker popovers (P-7), export (PG2), a category filter on the expenses page.

## 3. Acceptance Criteria
Figures are the mock's (P-6); "month" = พ.ย. 2569 unless named.
| AC | When | Then |
|---|---|---|
| 1 | Owner opens `/pos/reports/pnl?period=month&date=2026-11-01` | `pnl`·1: hero กำไรสุทธิ ฿61,500 with "+8.1 % vs ต.ค. ฿56,900" · cards (no satang) รายได้ ฿412,000 (+5.8 %) · ต้นทุนขาย ฿131,000 (+5.6 %, cost colour) · กำไรขั้นต้น ฿267,000 ("64.8 % ของรายได้") · รายได้อื่น ฿40,000 (+23.1 %) · statement in R3 order with .00, the "หัก ต้นทุนขาย" group row = `costSold + comps + waste + loss` = ฿145,000.00 · buckets card ขาย · คอมพ์ · ของเสีย · คืน from `buckets` · loss card = `loss` total + "ดูหน้าสูญหาย ›" (`/pos/stock/loss`) |
| 2 | `?period=month&date=2026-12-01` · `period=day&date=2026-12-09` · `day&date=2026-12-10` · `year&date=2026-01-01` | ·2 badge "เดือนนี้ยังไม่สิ้นสุด" + note "เทียบกับ พ.ย. วันที่ 1–10 (ช่วงเดียวกัน)" + Alert "เดือนนี้ยังไม่สิ้นสุด — ข้อมูลถึง 10 ธ.ค." · ·3 hero = กำไรขั้นต้น, no กำไรสุทธิ row, day cards per P-9 · ·4 badge "วันนี้ยังไม่สิ้นสุด" + "เทียบกับ พฤ. 3 ธ.ค. ถึง 10:00" · ·5 12 bars from `months[].netProfit`, ธ.ค. dashed, hero ฿585,510, note "เทียบกับ 1 ม.ค.–10 ธ.ค. 2568" |
| 3 | `pnlMode: 'noRecipe'` (`linesWithoutCost` 1) | ·6 warning (P-9 copy) with "ดูกำไรต่อเมนู ›" to `/pos/reports/pnl/items` (same period) |
| 4 | `pnlMode` `'loading'` · `'error'` · `'empty'` | ·7 skeleton (`role="status"`, name "กำลังโหลด P&L") · ·8 Alert "โหลด P&L ไม่สำเร็จ" + ลองอีกครั้ง (retry refetches) · ·9 empty state per P-10 |
| 5 | 1024 · 390 | ·10–11 cards 2×2 at 1024 · phone list, previous column hidden, Δ % under each amount, sub-nav Select |
| 6 | กำไรต่อเมนู (`/pos/reports/pnl/items?period=month&date=2026-11-01`) | items ·1 the 7 P-5 rows in API order (profit desc, หมูยอทอด last) · ·2 "margin %" order · ·3 หมูยอทอด: badge "ไม่มีสูตร", "—" in cost / profit / margin / cost per glass · ·4–6 the period bar re-requests `/pnl/items` · ·7 `itemsMode: 'empty'` · ·8 `itemsMode: 'long'` long name truncates without pushing the figures · chips ทั้งหมด 7 · มีสูตร 6 · ไม่มีสูตร 1 filter client-side · "ดูกำไรต่อเมนู" button on P&L (desktop only) opens this page with the same period |
| 7 | No `finance:manage` (`__posMock.setRole('no_finance')`) | both pages show the shared Forbidden screen; no `/api/pnl*` request (route rule `pos-routes.ts:19` already covers them) |
| 8 | Statement groups and compare switch | ·12–14: groups "หัก ต้นทุนขาย" · "บวก รายได้อื่น" · "หัก ค่าใช้จ่าย" start collapsed (`aria-expanded="false"`); opening ต้นทุนขาย shows ต้นทุนขาย · คอมพ์ · ของเสีย · สูญหาย; opening ค่าใช้จ่าย shows `expenses.byCategory` in API order, each with "ดูรายการ ›" to `/pos/reports/pnl/expenses?month=<YYYY-MM>`; รายได้อื่น has no sub-rows (P-9); the switch "แสดงยอดเดือนก่อน" (day: "…สัปดาห์ก่อน", year: "…ปีก่อน") is off by default and shows / hides the previous column on desktop |

## 4. Code map
| File | Owns |
|---|---|
| `app/frontend/src/lib/api/finance.ts` · `mocks/finance.ts` (+ new `mocks/finance-pnl-fixture.ts`) · `mocks/finance.test.ts` | + `getPnl(query)`, `getPnlItems(query)` parsed with `PnlSchema` / `PnlItemListSchema` (`contracts/src/schemas/finance.ts:166,195`); handlers for `GET /api/pnl` and `/api/pnl/items` added to `financeHandlers` (`mocks/finance.ts:232`); `FinanceControl` (`:21`) gains `{ kind: 'pnlMode', mode: 'loading' \| 'empty' \| 'error' \| 'noRecipe' \| null }`; fixtures per P-6 |
| `app/frontend/src/app/pos/reports/pnl/_lib/sub-nav.ts` (`PNL_PAGES`) | prepend `{ href: '/pos/reports/pnl', label: 'P&L' }`, `{ href: '/pos/reports/pnl/items', label: 'กำไรต่อเมนู' }`; `pnlHref` keeps carrying `?month` to the expense pages (P-8) |
| `app/frontend/src/app/pos/reports/pnl/page.tsx` · `_components/**` (period bar, hero, cards, statement, buckets, loss, year chart) · `_lib/pnl-view.ts` (+ test) (new) | P&L page; pure display rules (no satang on cards, Δ %, partial note) |
| `app/frontend/src/app/pos/reports/pnl/items/**` (new) | items page |
| `app/frontend/src/app/pos/reports/_components/PnlEntryLink.tsx:14` (BRIEF-134) | link target → `/pos/reports/pnl` |
| `app/frontend/src/app/pos/reports/pnl/_components/PnlSubNav.tsx` | the current page = the longest matching `href` (exact for `/pos/reports/pnl`) — `startsWith` would mark P&L on every page once it is first; stays `ToggleButtonGroup` / `radio` (`finance-recurring-categories.spec.ts:68` clicks `radio "หมวด"`) |
| `app/frontend/src/app/pos/reports/pnl/_hooks/useFinanceMonth.ts` · `_components/PnlHead.tsx` | read `?month` or derive it from `?period&date` (P-8); title / action per page |
| `app/frontend/e2e/finance-pnl.spec.ts` · `finance-pnl-items.spec.ts` (new) · `finance-recurring-categories.spec.ts:313-323` (§9 e2e-change) | §6 · the entry-link test now expects P&L |
| `docs/features/expenses-pnl/ui.md` (§9 unlock) | last step: *Frontend brief(s)* row · PG8, PG9 |

## Read list
| File | Section / rows | Why |
|---|---|---|
| `docs/features/expenses-pnl/ui.md` | *Overview* (Period) · *Screens* rows pnl, items, phone · *Screen × State* P&L + Items rows · *Action table* rows "Open P&L", "Margin per item" · *Messages & strings* · *Behaviour decisions* bullets 1–2 · *Design gaps* PG1 | states, copy |
| `docs/features/expenses-pnl/design-source/CD-22/project/` | `Pnl.dc.html`, `Pnl2.dc.html`, `Pnl3.dc.html`, `Items.dc.html`, `Items2.dc.html`, `Journey1.dc.html`, `Phone.dc.html`; `Screen.dc.html` `PL` block and period picker sheet (`:53`) | look + copy |
| `app/packages/contracts/src/schemas/finance.ts` (BRIEF-131 P-4) | `PnlSchema`, `PnlItemSchema` | shapes |
| `app/frontend/src/app/pos/reports/_components/RevenueChart.tsx`, `StatTile.tsx` | existing chart / tile | reuse or stay local (FE-08) |

## 5. Gates
```bash
pnpm install && pnpm --filter @bar/contracts build
pnpm --filter @bar/frontend lint && pnpm --filter @bar/frontend typecheck && pnpm --filter @bar/frontend test
pnpm --filter @bar/frontend test:e2e
```

## 6. Acceptance test plan  *(e2e)*
Playwright on the MSW mock (as `e2e/finance-expenses.spec.ts`); fixed clock 2026-12-10 10:00 Bangkok; controls `window.__posMock.finance.control({ kind: 'pnlMode' | 'itemsMode', mode })`; requests read with the BRIEF-134 `writes()` / request-capture helpers. Every expected string comes from P-6 (board data) and is written in the spec.
| AC | Given | When | Then | File |
|---|---|---|---|---|
| 1 | default | open month พ.ย. | the AC 1 figures; request `GET /api/pnl?period=month&date=2026-11-01` | `finance-pnl.spec.ts` |
| 2 | default | open each of the 4 AC 2 URLs; then switch unit and use prev / next / jump | badges, notes, hero per AC 2; switching unit resets `date` (P-10); requests carry the P-3 `date` | same |
| 3 | `noRecipe` | open month | warning + link | same |
| 4 | `loading` → `null` · `error` → retry · `empty` | open month | skeleton then figures · Alert then figures after ลองอีกครั้ง · empty state | same |
| 5 | default | 1024 · 390 | cards grid · phone list without previous column, no horizontal scroll of `main` | same |
| 7 | `no_finance` | open both pages | Forbidden, no `/api/pnl*` request | same |
| 8 | default | open groups, toggle switch | per AC 8 | same |
| 6 | default · `empty` · `long` | open items, sort, filter chips, change period, P&L "ดูกำไรต่อเมนู" | per AC 6 | `finance-pnl-items.spec.ts` |

## 7. Run proof  *(runproof)*
Backend at BRIEF-131 with orders placed as BRIEF-131 §7, web dev with `NEXT_PUBLIC_API_URL=http://localhost:3011/api` and mocking off, Owner login: P&L month / day / year, items; one screenshot per screen AC in `.field-kit/proof/`.

## 8. UI  *(ui)*
`screens`: CD-22 `pnl`, `items`, `phone · 390`.
- **P-1 Controls:** period kind = `ToggleButtonGroup` วัน · เดือน · ปี (no SegmentedControl in HeroUI 3.2.6); prev / next buttons; the "วันนี้ / เดือนนี้ / ปีนี้" jump button; the picker is one `Select` per kind (P-7); labels and rules in P-10. The board's popovers (month grid, day calendar, year list, `Screen.dc.html:178-190`) are not built.
- **P-7 Picker (O-2):** day → the last 31 business days, newest first, labels "พฤ. 10 ธ.ค." (today labelled "(วันนี้)"); month → the last 12 months + current, newest first, "ธ.ค. 2569 (เดือนนี้)"; year → current + 2 previous, "2569 (ปีนี้)". Next is disabled at today's day / month / year; prev stops at the oldest option. No new API field. Source: Field, in session, 2026-12-13 · ui.md PG1.
- **P-8 URL state:** P&L and กำไรต่อเมนู keep `?period=day|month|year&date=YYYY-MM-DD` (default: month of today's business date); arriving with BRIEF-134's `?month=YYYY-MM` opens that month; the sub-nav links to the expense pages carry `?month` = the month of `date` (`pnlHref`); links between P&L and กำไรต่อเมนู keep `?period&date` unchanged (brief check gap 4). Source: BRIEF-134 Builder's choice (shared month in the URL), extended here.
- **P-2 Formats:** cards without satang (a local `thb0`; `formatTHB` always shows satang, `format.ts:6-8`); tables `.00`; Δ % 1 dp with sign ("+8.1 %"); Thai short month + Buddhist year ("พ.ย. 2569"), weekday short ("พฤ.") per `Screen.dc.html:145,177`; chart labels `(v / 1000).toFixed(1) + "k"`; partial notes per P-10 (e2e day note ends "ถึง 10:00").
- **P-3 Request:** `date` sent = the picked day; month → the 1st; year → 1 Jan.
- **P-4 Chart:** local 12-bar chart with recharts (installed); `RevenueChart` is a line chart and stays as it is.
- **P-5 Items fixture + rules:** month = the 7 board rows (`Screen.dc.html:171`): Jameson Highball 420 → revenue ฿92,400.00, cost per glass ฿63.80, profit ฿65,604.00, "71.0" · Jim Beam Highball 380 → ฿76,000.00, ฿55.00, ฿55,100.00, "72.5" · Aperol Spritz 160 → ฿41,600.00, ฿88.40, ฿27,456.00, "66.0" · Old Fashioned (Bulleit) 140 → ฿39,200.00, ฿98.00, ฿25,480.00, "65.0" · Negroni 110 → ฿30,800.00, ฿112.00, ฿18,480.00, "60.0" · ซิงห์ (ขวด) 300 → ฿36,000.00, ฿62.00, ฿17,400.00, "48.3" · หมูยอทอด 90 → ฿13,500.00, cost / profit / margin / cost per glass `null`, `hasRecipe false`. Other periods scale quantity as the board does (day × 0.04, current month × 0.33, year × 11, rounded) with money recomputed. Default order = API order (profit desc, nulls last); "margin %" = `marginPct` desc, nulls last, ties by name; chips count the fixture (7 · 6 · 1), not the board's 42 · 41 · 1; footer "แสดง <n> จาก <total> เมนูที่ขายใน<ช่วง>". Null cells show "—"; margin shows `marginPct + " %"`. `itemsMode: 'long'` renames ซิงห์ to "ซิงห์ ขวดใหญ่ 620 ml (ขายเป็นขวด เสิร์ฟพร้อมน้ำแข็งและแก้ว)". Source: CD-22 board data (approved 2026-12-11).
- **P-6 P&L fixture:** `current` / `previous` copy the board's constants (`Screen.dc.html:100-107`: month A0 / B0, day D / DB, year Y / YB); the mock answers: month in 2026-11 → full พ.ย. (`partial false`, previous = ต.ค.) · month in 2026-12 → running month (`partial true`, previous 2026-11-01 … 2026-11-10) · day 2026-12-09 → D · day 2026-12-10 → today (`partial true`) · year 2026 → Y with `months[].netProfit` = 48,000 · 41,000 · 55,000 · 52,000 · 46,000 · 38,000 · 44,000 · 50,000 · 42,000 · 57,000 · 61,500 · 51,010 (hero ฿585,510) · any other query → all-zero figures. `otherIncome.total` takes the board's value (฿40,000.00 for พ.ย.) with `lines: []`, and `netProfit` = gross + other income − expenses as the board computes. The board's previous net computes to ฿56,900 (+8.1 %), as ui.md's sample says. Source: CD-22 board data (approved 2026-12-11).
- **P-9 Shown from `/pnl` only (O-3, O-4):** the cards, buckets card and loss card are described in `ui.md` *Behaviour decisions* 1 (not drawn on a board frame) and use the board data at `Screen.dc.html:164-168`; layout inside `ui.md`'s rule (4 columns at 1280, 2×2 at 1024, list at 390, desktop right column = buckets + loss) is a Builder's choice. Day cards: รายได้ · ต้นทุนขาย · "รายได้อื่น (วันนั้น)" · "ค่าใช้จ่ายลงวันที่ (วันนั้น)" (board `:164`). Loss card and the สูญหาย row = the `loss` total only, with "ดูหน้าสูญหาย ›" to `/pos/stock/loss`; no kind sub-rows. รายได้อื่น = the total only; its group has no sub-rows until F③ types `otherIncome.lines`. No-recipe warning: title "<linesWithoutCost> รายการไม่มีต้นทุน — ต้นทุนขายอาจต่ำกว่าจริง", link "ดูกำไรต่อเมนู ›" to the items page with the same period; no menu name or amount. Source: Field, in session, 2026-12-13 (totals only · count + link) · ui.md *Design gaps* PG8, PG9.
- **P-10 Period bar and states:** switching the unit sets `date` to today (day), the current month (month) or the current year; the jump button (วันนี้ / เดือนนี้ / ปีนี้) is disabled on the current period; a `?date=` outside the P-7 options falls back to today's period; prev / next move within the P-7 options. Labels: group `aria-label="ช่วงเวลา"`, picker label "เลือกวัน" / "เลือกเดือน" / "เลือกปี", buttons "วันก่อน" / "เดือนก่อน" / "ปีก่อน" and "วันถัดไป" / "เดือนถัดไป" / "ปีถัดไป". Partial notes: month "เดือนนี้ยังไม่สิ้นสุด · เทียบกับ <prev month> วันที่ 1–<d> (ช่วงเดียวกัน)" + Alert "เดือนนี้ยังไม่สิ้นสุด — ข้อมูลถึง <d> <month>"; year "ปีนี้ยังไม่สิ้นสุด · เทียบกับ 1 ม.ค.–<d month> <prev year>"; day "วันนี้ยังไม่สิ้นสุด · เทียบกับ <weekday d month> ถึง <HH:mm>" (BRIEF-131 cuts last week's lines at the same time, `pnl.service.ts` `previousRead`), all built from `previous.from` / `to` and the page clock. Empty = `revenue`, `expenses.total` and `otherIncome.total` all "0.00" and every `buckets` count 0 → the board ·9 empty state; its title is "ยังไม่มีข้อมูลเดือนนี้" on month, "ยังไม่มีข้อมูลวันที่เลือก" on day and "ยังไม่มีข้อมูลปีที่เลือก" on year, and the body says "วัน" / "ปี" where the board says "เดือน" (brief check gap 5). Δ per the board's `dtxt` (`Screen.dc.html:40`): previous 0 and current ≠ 0 → "ใหม่"; both 0 → "—"; else (a − b) ÷ |b| to 1 dp with sign; cost rows invert the good / bad colour; |Δ| < 0.05 is neutral. Hero = `netProfit` (day: `grossProfit`); its comparison reads "<Δ> vs <span> ฿<previous>" with span = "ต.ค." (full month) · "พ.ย. 1–10" (running month) · "พ. 2 ธ.ค." (day 9 Dec) · "พฤ. 3 ธ.ค." (today) · "2568" (year), built from `previous.from` / `to` (brief check gap 3); a previous category missing from `byCategory` shows ฿0.00 and "ใหม่" (matched by `categoryId`). Source: CD-22 `Screen.dc.html:40,98,164-196` (approved 2026-12-11).

## 9. Guard — unlocks and pre-decided items
- **Unlocked protected files:** the locked BRIEF-134 test `app/frontend/e2e/finance-recurring-categories.spec.ts:313-323` ("owner: the entry link on รายงาน opens ค่าใช้จ่าย") — retitled "… opens P&L", expects URL `/pos/reports/pnl`, h1 `กำไรขาดทุน (P&L)` (`Screen.dc.html:246`), its label loop lists all 5 sub-nav pages, and the checked radio is `P&L`; nothing else in that file; committed with the Step 0 lock under `Approved-by: Field (e2e-change)` (brief check gap 2) · `docs/features/expenses-pnl/ui.md` — last step only: *Frontend brief(s)* row and *Design gaps* rows PG8 (loss by kind and other-income lines not shown — P-9) and PG9 (no-recipe warning copy — P-9).
- **Pre-decided:** P-1 … P-10 in §8.

## Open questions — answered
O-1 — BRIEF-131's O-1…O-8 answered 2026-12-13 and built (#203). O-2 — answered by Field in session, 2026-12-13 → P-7. O-3 (loss kinds / other-income lines: totals only) and O-4 (no-recipe copy: count + link) — answered by Field in session, 2026-12-13 → P-9.

## 10. Dry Run — walk the build steps (before Ready)
Walked by a fresh subagent with only this brief, BRIEF-131, BRIEF-134 and the repo, 2026-12-12.
| Step | Touches | Needs → exists? | Would block / have to guess → resolved by |
|---|---|---|---|
| 0 | 2 specs | clock + `__posMock.finance` (BRIEF-134 §4) | concrete values → **P-6** · request query asserted with `captureGets` (`purchasing-orders.spec.ts:70-78`) |
| 1 | api + mock | `PnlSchema`, `PnlItemSchema` (merged, `finance.ts:166,179`) | partial time label → **P-2** · year list → **P-7** |
| 2 | `pnl-view.ts`, period bar | `formatTHB` shows satang (`format.ts:6-8`) | no-satang formatter, Thai formats → **P-2** · SegmentedControl → **P-1** · picker scope → **P-7** · `date` sent → **P-3** · URL → **P-8** |
| 3 | P&L page | `StatTile.tsx:1-18` reusable · `RevenueChart.tsx` is a line chart | chart → **P-4** · statement sub-rows under ต้นทุนขาย, no-recipe warning copy → follow the board text (`Pnl*.dc.html`) |
| 4 | items page | `PnlItemSchema` | chips, sort, nulls → **P-5** |
| 5 | sub-nav, link | BRIEF-134 files | entry-link file → **§4 names `PnlEntryLink.tsx`** |
| 6 | proof | env | → **§7** |

Whole-brief checks: A ✅ · B BRIEF-131 (#203) and BRIEF-134 (#210) merged ✅; no brief in flight edits `pos/reports/pnl/**` or `mocks/finance*` (BRIEF-133 edits `reports/page.tsx` and `pos-routes.ts`, which this brief does not touch) ✅ · C CD-22 approved ✅ · D run proof through the API as BRIEF-131 §7 ✅ · E ✅.

`Reviewed: subagent · standard · BR gaps 11 closed (9 at the walk · O-1 by BRIEF-131, O-2 by Field 2026-12-13) · 2026-12-12`

**Re-walk of Rev 2 (fresh subagent, 2026-12-13, against BR-1…BR-9 and lessons BRIEF-134-L-1…L-5):** 13 findings, all closed in Rev 3 —
| # | Gap | Resolved by |
|---|---|---|
| F1 | cards, buckets, loss card not drawn on a board frame | P-9 (ui.md rule + board data `:164-168`; layout Builder's choice) |
| F2 | loss by kind has no `/pnl` field | P-9, Field (totals only) |
| F3 | `otherIncome.lines` untyped | P-9 (total only) · P-6 (mock total, `lines: []`) |
| F4 | fold / groups / compare switch (·12–14) missing | AC 8, §6 row 8 |
| F5 | only พ.ย. fixtured | P-6 (all states from board constants; the reviewer's ฿56,800 was a miscount — `B0` computes to ฿56,900, brief check gap 1) |
| F6 | no-recipe copy not derivable | P-9, Field (count + link) |
| F7 | items fixture undefined, chips 42 vs 7 rows | P-5 (7 rows, counts from the fixture) |
| F8 | Δ / null rules | P-10, P-5 |
| F9 | empty / loading rule | P-10, AC 4 |
| F10 | partial notes per unit | P-10 (day note uses BRIEF-131's same-time cut) |
| F11 | `PnlSubNav` `startsWith` bug, files missing from §4 | §4 rows |
| F12 | period-bar controls | P-10 |
| F13 | no §9 for `ui.md` | §9 |

**Builder's choice**
| Item | Bound |
|---|---|
| Component names, file split | inside `pos/reports/pnl/**`; layout within the approved boards |
| Fixture figures beyond P-6 / P-5 | copied from the board constants for that state; the spec asserts the board's computed strings |
| Layout of cards, buckets and loss (P-9) | inside `ui.md` *Behaviour decisions* 1 |
| Chart: reuse `RevenueChart` or a local one | no new dependency |

## 11. Build steps
| # | Step | Done when |
|---|---|---|
| 0 | Write the 2 specs from §6 and the §9 edit of `finance-recurring-categories.spec.ts:313-323` → red → lock commit `test(BRIEF-135): acceptance (red)` with `Approved-by: Field (e2e-change)`, push | red output in handoff |
| 1 | API calls + mock fixtures | unit green |
| 2 | `pnl-view.ts` + test, period bar | unit green |
| 3 | P&L page (hero, cards, statement with groups + switch, buckets, loss, year chart, states) | P&L e2e green |
| 4 | Items page | items e2e green |
| 5 | Sub-nav entries + `PnlSubNav` current-page rule + `useFinanceMonth` (P-8) + entry link target | unit green; `finance-*` e2e of BRIEF-134 still green |
| 6 | Gates + run proof + screenshots + ui.md row | all green |

## Changelog
| Rev | Date | Change |
|---|---|---|
| 1 | 2026-12-12 | Initial draft (Cowork, from design.md *Slices* F⑤); Dry Run recorded — open questions O-1, O-2 |
| 2 | 2026-12-13 | Renumbered BRIEF-125 → BRIEF-135 (Field, 2026-12-13); BRIEF-131 and BRIEF-134 merged; code map on the merged files; P-7 picker (O-2, Field), P-8 URL state |
| 3 | 2026-12-13 | Re-walk F1–F13 closed: AC 1–8 rewritten with figures, §6 per AC, P-5 / P-6 fixtures from board data, P-9 (Field: totals only · count + link), P-10, §9, §4 rows · Source: Field, in session, 2026-12-13 |
| 3 | 2026-12-13 | **Ready** — Field, in session, 2026-12-13 17:32 |
| 4 | 2026-12-13 | Brief check gaps 1–5 (`.field-kit/state/kj-BRIEF-135.md`): AC 1 / P-6 previous net ฿56,900 (+8.1 %) — `B0` recomputed · §9 e2e-change unlock of the BRIEF-134 entry-link test · P-10 hero comparison spans · P-8 P&L ↔ items keep `?period&date` · P-10 empty-state titles per unit |
| 4 | 2026-12-13 | **Ready** — Field, in session, 2026-12-13 17:39 (incl. the §9 e2e-change unlock of `finance-recurring-categories.spec.ts:313-323`) |
