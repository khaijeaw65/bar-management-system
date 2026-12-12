# BRIEF-106 — Owner sees what went missing (ของหาย list + detail), explains a loss and adjusts stock on the POS (stock slice ⑧a)

| | |
|---|---|
| **Owner** | Field · **Implementer** kj (Claude Code) · **Auditor** Cowork |
| **Type** | Feature |
| **Link** | `Feature: stock` → [requirements](../features/stock/requirements.md) · [design](../features/stock/design.md) *Slices* ⑧ (first of 3 — Field, in session, 2026-12-12: "3 briefs") · [ui](../features/stock/ui.md) CD-17 `loss`, `detail`, `adjust`, `phone · 390` |
| **Status** | Ready · **Revision** 4 |
| **Depends on** | BRIEF-094 (loss / explain / adjust API), BRIEF-096 (count-settled unmet in the loss report), BRIEF-102 (stock routes, `sinceOpen`) — merged (`origin/main` `10bca34`) · in flight: BRIEF-104 (purchasing receipts — shares only `docs/api/openapi.json`; whichever merges second re-exports) · **Unblocks** ⑧b count screens, ⑧c override list + history |
| **Sections on** | `e2e` `runproof` `ui` `guard` |
| **UI** | screens (CD-17 rev 2, approved 2026-11-15, snapshot `design-source/CD-17/`) |
| **Run with** | build: strongest / high · audit: strongest / high |
| **Flags** | none hard · **owner-accepted oversize** — 2 surfaces (two booleans on the loss API + web) (Field, in session, 2026-12-12: "Add 2 flags to the API") |

## 1. Goal
The next morning the owner or manager opens สต็อก › นับสต็อก / ของหาย and sees, per stock item, how much went missing in baht, sorted by value. Each row is flagged with why it needs a look: over the threshold, an open that may have been forgotten, or a "ยังมีของ" claim that did not hold. A row opens the item's containers one by one. There they record a known cause ("ใส่เหตุผล", e.g. spilt 60 ml), or correct stock for an unopened container that broke ("ปรับยอด"). Requirements: R6, R8 (adjust).

## 2. Scope
**In:**
- **Backend:** `GET /inventory/loss` rows gain `overThreshold` and `soldBeyond` (P-1).
- **Web:** tabs on the manager's `/pos/stock` (P-2) · `/pos/stock/loss` list (CD-17 `loss · 1280` ·1–5, `detail · 1024 · สิทธิ์` ·8–9, `phone · 390` ·3) · `/pos/stock/loss/[id]` detail (`detail` ·6–7, `phone` ·4) · explain and adjust drawers (`adjust` ·1–3).
- Locked e2e updated for the two new fields (P-10, Field e2e-change).

**Out:** blind count screens (⑧b) · ยังมีของ list + ตรวจแล้ว and ประวัติ (⑧c — override endpoints not built) · the detail card for comp / void (R3-2 "นับเป็นของที่ใช้ไปแล้ว"; no API — Field 2026-12-12) · the "+30 % จาก 7 วันก่อน" comparison (P-4) · the list hint "เกณฑ์ของหาย 10% · แก้ที่ ตั้งค่า" link (S4) · จัดซื้อ tab.

## 3. Acceptance Criteria
| AC | When | Then |
|---|---|---|
| 1 | `GET /inventory/loss` for a range with Jameson (one open over the threshold), Jim (one open sold beyond), K1 (count-settled unmet only) | each row has `overThreshold` / `soldBeyond` = any of its measured opens in the range: Jameson `true / false`, Jim `false / true`, K1 `false / false`; every other field unchanged |
| 2 | Manager opens `/pos/stock` · `/pos/stock/loss` · Staff opens `/pos/stock/loss` | tabs (P-2) · the loss list under sub-tab "ของหาย" · the shared denied screen ("ไม่มีสิทธิ์") |
| 3 | The loss list loads | four tiles (P-4); rows in API order (P-3) (`loss · 1280` ·1); loading skeleton (·2); no rows → "ยังไม่มีการเปิดของใหม่ในช่วงนี้" + how to start (·3); error + ลองอีกครั้ง (·4) |
| 4 | Period chips (P-6) | "7 วันล่าสุด" (default) · "เดือนนี้" · "กำหนดเอง" · "ต้องดู n" (·5); a custom range with `from > to` or over 92 days → inline error, no request |
| 5 | Tap a row · back | `/pos/stock/loss/<id>` with the period in the query · the list with the same period |
| 6 | Detail of Jameson (3 measured opens + 1 open now) | breadcrumb "ของหาย › Jameson" + back, period line, sums, "ปรับยอด"; rows oldest first "ขวดที่ 1…3" per P-5 with their explanation chips; "ขวดที่เปิดอยู่" (P-5); card "ตัดออกมีเหตุผล" listing each explanation (P-5) (`detail` ·6) |
| 7 | Detail of an item with a sold-beyond open | warning Alert "อาจลืมกด เปิดของใหม่" (P-5); that row's หายไม่ทราบเหตุ "—", no "ใส่เหตุผล" (·7) |
| 8 | "ใส่เหตุผล": qty 60, แตก / หก · qty over the unexplained · อื่น ๆ without note · pending · network failure | one `POST /inventory/opens/:id/explanations` with an `Idempotency-Key`; Toast "บันทึกเหตุผลแล้ว"; detail + list refetched (J1·5) · inline under qty · inline under note, effect line "ยังบันทึกไม่ได้ — แก้ n จุด" (`adjust` ·2) · button "กำลังบันทึก…" locked (·3) · Toast error, form kept, same key on resubmit |
| 9 | "ปรับยอด": ลด 1 ขวด, แตก / หก · client errors · server 400 / 409 · network failure | effect line (P-8); one `POST /inventory/items/:id/adjustments` with a `clientKey`; Toast; detail, list and stock refetched (`adjust` ·1) · inline errors (P-8) · form-level message, form kept · Toast error, form kept, same `clientKey` on resubmit |
| 10 | 1024 × 768 · 390 × 844 | table narrower, names truncated (`detail · 1024` ·8) · list and detail as cards, tabs "รายการ" / "นับ / ของหาย", drawer full width, "ปรับยอด" kept in the header (`phone · 390` ·3, ·4) |
| 11 | Full backend and frontend suites | green, with the P-10 edits |

## 4. Code map
| File | Owns |
|---|---|
| `app/packages/contracts/src/schemas/stock.ts` · `stock.test.ts` | `StockLossRowSchema` + `overThreshold`, `soldBeyond` (P-1) |
| `app/backend/src/modules/inventory/infrastructure/persistence/stock-loss.sql.ts` · `stock-loss.typeorm-repository.ts` · `domain/stock-loss.types.ts` (+ `stock-loss.query.spec.ts` fixtures) | the two flags (P-1); port, query and controller pass rows through unchanged |
| `docs/api/openapi.json` | regenerate |
| `app/backend/test/stock-loss-flags.e2e-spec.ts` (new) · `test/stock-loss-adjust.e2e-spec.ts` · `test/stock-count.e2e-spec.ts` (P-10) | AC 1 |
| `app/frontend/src/lib/api/inventory.ts` | loss list, detail, explain, adjust |
| `app/frontend/src/lib/utils/business-date.ts` (new; `businessToday`, `addDays`, `formatShortDate` moved from `app/pos/reports/period.ts`) · `app/pos/reports/period.ts` (+ `.test.ts`) and its importers (`DailyTable.tsx`, `RevenueChart.tsx`, `useOverviewReports.ts`) | shared business-date helpers (P-6) |
| `app/frontend/src/lib/stock/` | P-3 … P-5 maths (pct, ควรได้, cost) + tests |
| `app/frontend/src/app/pos/stock/` — tabs on the manager `StockScreen`, `loss/page.tsx`, `loss/[id]/page.tsx`, `loss/_components/`, `_hooks/`, `_lib/` | P-2 … P-8 |
| `app/frontend/src/mocks/inventory.ts` (+ test) | loss list / detail / explain / adjust handlers + controls (P-9) |
| `app/frontend/e2e/stock-loss.spec.ts` (new) | AC 2–10 |
| `docs/features/stock/design.md` | last step: *Slices* row ⑧ status `in progress — BRIEF-106 (loss, explain, adjust)` only |

## Read list
| File | Section / rows | Why |
|---|---|---|
| `docs/features/stock/ui.md` | CD-17 *Screens (boards)* `loss`, `detail`, `adjust`, `phone · 390` · *Screen × State matrix* Loss, Detail, Adjust / explain columns · *Action table* rows "loss report", "explain loss", "adjust stock" · *Behaviour decisions* · R3-2 ("ใช้ไป") | the screens |
| `docs/features/stock/design-source/CD-17/project/` | `Main.dc.html`, `LossMore.dc.html`, `Adjust.dc.html`, `Phone.dc.html`, `Screen.dc.html` list (`:84-124`), loss data (`:386-410`), detail (`:128-175`, data `:416-439`), drawer (`:542-552`), `TOASTS.detail` (`:565`), denied (`:321-323`) | what to build |
| `docs/briefs/BRIEF-094-stock-open-loss-adjust.md` | §9 P-2 (what an open measures), P-6, P-7, P-8 | the API |
| `docs/briefs/BRIEF-099-stock-web-items-recipe.md` · `BRIEF-102-stock-bar-open.md` | §9 P-5, P-6 · §9 P-2, P-5 | display, conversion, list cost, routes |
| `docs/rules/frontend.md` · `backend.md` | FE-06, FE-20 … FE-23, FE-30 … FE-33 · NEST-44 | limits |
| `docs/lessons.md` | L-002, L-003 | shared rules; fixtures that really run |

## 5. Gates
**Setup** (zsh-safe):
```bash
pnpm install
pnpm --filter @bar/contracts build
```
**Gates** (one command at a time):
```bash
pnpm --filter @bar/contracts lint && pnpm --filter @bar/contracts typecheck && pnpm --filter @bar/contracts test
pnpm --filter @bar/backend lint && pnpm --filter @bar/backend typecheck && pnpm --filter @bar/backend test
pnpm --filter @bar/backend test:e2e
pnpm --filter @bar/backend openapi:check
pnpm --filter @bar/frontend lint && pnpm --filter @bar/frontend typecheck && pnpm --filter @bar/frontend test
pnpm --filter @bar/frontend test:e2e
pnpm --filter @bar/mobile typecheck
```
Backend e2e on its own test DB when another worktree runs e2e; keep the default Redis.

## 6. Acceptance test plan  *(e2e)*
Step 0: write these and the P-10 edits, run red, commit as `test(BRIEF-106): acceptance (red)` + `Approved-by: Field (e2e-change)`. **Every setup call asserts its 2xx** (L-003).

**Backend** `test/stock-loss-flags.e2e-spec.ts` — setup and helpers as `test/stock-loss-adjust.e2e-spec.ts:40-54, :333-384` (Owner first; Manager session; `seedVenue`, `seedMenu`; `item()` = A, ml, ขวด 700, opening 2100 @ 1.0000; `putRecipe`, `pour`, `open`). Jameson → recipe `ช้างดราฟต์` [Jameson 30]; open; 17 orders (510); open → missing 190 (27 %). Jim → `สิงห์ดราฟต์` [Jim 50]; open; 21 orders (1050); open → sold beyond. K1 → `ลีโอขวด` [K1 10]; claim and count as `stock-count.e2e-spec.ts:569-612` (`override(leo, '300')`, `adjust(k1, 'out', '90')`, count K1 `150`) → unmet 60.

| AC | Given | When | Then |
|---|---|---|---|
| 1 | the three items | `GET /api/inventory/loss` (default range) | Jameson `missing "190.000"`, `overThreshold true`, `soldBeyond false` · Jim `false / true` · K1 `false / false`, `unmetQty "60.000"` |

**Web** (Playwright on MSW mocks, 1280×1000 unless stated; role via `sessionStorage` `pos-mock-role`; GETs captured with `page.on("request")` as `reports.spec.ts:4-8`; writes and controls through `window.__posMock`; screenshots with `reducedMotion: "reduce"`). Mock loss data (P-9) uses the existing seed items only: Jameson (3 measured opens, one over; one explanation), Gin (sold beyond), Syrup and ปีกไก่ (no flags), plus Jameson's `unmetQty`.

| AC | Given | When | Then |
|---|---|---|---|
| 2 | owner · staff | `/pos/stock` · `/pos/stock/loss` | tab texts · list · "ไม่มีสิทธิ์" |
| 3 | owner · list delayed · empty · 500 | `/pos/stock/loss` | tile and row texts computed per P-3 / P-4 from the P-9 mock values · skeleton · empty copy · error + retry |
| 4 | owner | each chip; custom 2026-01-01 → 2026-06-01 | the captured GET query per chip (P-6); custom over 92 days → "ช่วงเวลาต้องไม่เกิน 92 วัน", no GET |
| 5 | owner | click Jameson, then back | URL `/pos/stock/loss/<id>?period=…`; back keeps the chip |
| 6 | owner | Jameson detail | "ขวดที่ 1" … "ขวดที่ 3", "ขวดที่เปิดอยู่"; texts per P-5; card "ตัดออกมีเหตุผล" with the explanation |
| 7 | owner | Gin detail | Alert text; "—"; no "ใส่เหตุผล" on that row |
| 8 | owner; `failExplainOnce: network` | explain flows | write log POST body `{ qty: "60", reason: "spill" }` + `Idempotency-Key`; inline errors; pending label; after the failure the resubmit carries the same key |
| 9 | owner; `failAdjustOnce: network` · `adjustRefuse: INVENTORY_ITEM_ARCHIVED` | adjust flows | effect text; body `{ direction: "out", qty: "700", reason: "spill", clientKey }`; same `clientKey` on resubmit; form-level message on 409 |
| 10 | owner at 1024×768 · 390×844 | list, detail, drawer | truncation · cards, short tab labels, full-width drawer, ปรับยอด visible |
| 11 | — | full suites | green |

All AC 1–10 cases fail red before the build (no flags on the API; no loss pages).

## 7. Run proof  *(runproof)*
As BRIEF-099 §7 (throwaway DB `bar_proof_106`, health polling, web `:3010` against the API, demo login). Owner: add "Gin" (A, ml, ขวด 700, opening 3 ขวด, ฿700 / ขวด); เนโกรนี ปกติ recipe Gin 30 (`PUT /api/menu/variants/:id/ingredients` is fine). Staff opens Gin; order 15 เนโกรนี (450 ml); staff opens Gin again (missing 250 ml, 36 %). Owner → สต็อก → นับสต็อก / ของหาย → Gin row "เกินเกณฑ์", ฿250.00 → detail → ใส่เหตุผล 50 ml แตก / หก → chip shows → ปรับยอด ลด 1 ขวด แตก / หก. Then:
```bash
curl -s -c /tmp/o -H 'content-type: application/json' -d '{"role":"owner"}' localhost:3011/api/auth/demo-login
curl -s -b /tmp/o 'localhost:3011/api/inventory/loss' | jq '.data.items[0] | {name, missing, explained, unaccounted, overThreshold, soldBeyond}'
curl -s -b /tmp/o 'localhost:3011/api/inventory/items?q=gin' | jq -r '.data[0].quantityOnHand'
```
Expected: `missing "250.000"`, `explained "50.000"`, `unaccounted "200.000"`, `overThreshold true`, `soldBeyond false`; on-hand `700.000` (2100 − 450 sold − 250 loss − 700 adjust; explanations never change stock). Record raw output if a path returns `null`. Screenshots per screen AC from the e2e runs at 1280 / 1024 / 390.

## 8. UI  *(ui)*
`screens` — CD-17 rev 2 `loss · 1280` ·1–5, `detail · 1024 · สิทธิ์` ·6–9, `adjust` ·1–3, `phone · 390` ·3–4. HeroUI v3 + DS tokens; copy from `Screen.dc.html`; reason labels = the shared REASONS list (`:543`, L-002); the "used" label is "ใช้ไป" (R3-2, Field 2026-11-22), never "ขายไป". Board deviations decided here: denied = the shared `RequirePermission` screen ("ไม่มีสิทธิ์"), not the board's "ดูของหายไม่ได้" · no comp / void card · no period comparison · no threshold settings link · sub-tabs show only "ของหาย" · on phone "ปรับยอด" stays in the header (the board hides it).

## 9. Guard — unlocks and pre-decided items  *(guard)*
- **Unlocked protected files:** `docs/api/openapi.json` (regenerated) · locked e2e, exact P-10 edits only, in the lock commit with `Approved-by: Field (e2e-change)`. Nothing else.
- **Pre-decided:**
  - **P-1** In `LOSS_LIST_SQL` `open_items` also selects `BOOL_OR(p.over_threshold) AS over_threshold`, `BOOL_OR(p.sold_beyond) AS sold_beyond`; `per_item` exposes `COALESCE(o.over_threshold, false)`, `COALESCE(o.sold_beyond, false)`; `flagged` keeps its meaning. `IStockLossRow` and the contract row gain `overThreshold`, `soldBeyond` (booleans). — Source: Field, in session, 2026-12-12 ("Add 2 flags to the API").
  - **P-2** Manager tabs on `/pos/stock`: "รายการสต็อก" (`/pos/stock`) · "นับสต็อก / ของหาย" (`/pos/stock/loss`); at 390 "รายการ" · "นับ / ของหาย". Under the second, a sub-tab row with only "ของหาย" for now. No tabs in the bar layout. Routes `^/pos/stock/.+` already need `inventory:manage` (BRIEF-102 P-5). — Source: board `Screen.dc.html:583-586` · shown subset: Cowork proposal, confirmed by Field at Ready.
  - **P-3** List row, joined in the browser with the stock list (`["inventory","items",{cost:true}]`) by id; no match (archived item) → name only, no meta, cost 0:
    - name + meta "{category letter} · {container} {size} {unit}" ("{category letter} · {unit}" without a container);
    - เปิดใหม่ "{opens} {container}"; opens 0 → "—";
    - ใช้ไป / ควรได้ "{used} / {opens × size} {unit}"; opens 0 or no container → "—";
    - หายไม่ทราบเหตุ = `missing − explained` (the board's column; unmet shows in the value sub-line): "{x} {unit} · {pct}%", pct = x ÷ (opens × size), whole %, half up, danger colour when `overThreshold`; x = 0 → "—"; opens 0 → "{x} {unit}" without pct;
    - มูลค่า = `unaccountedValue` (includes unmet); a row whose only flag is `soldBeyond` and value 0 → "—"; sub-line: `unmetQty > 0` → "รวม ยังมีของ ไม่ตรง ฿{unmetQty × averageCost}"; else `soldBeyond` → "ขายเกิน 1 {container}"; else with a cost "฿{averageCost} / {unit}"; no cost → no sub-line;
    - chips: "เกินเกณฑ์" (danger) when `overThreshold`, "อาจลืมกดเปิดของใหม่" (warning) when `soldBeyond`, "ยังมีของ ไม่ตรง" (warning) when `unmetQty > 0`.
    Numbers with thousands separators; money `฿x,xxx.xx` (`formatTHB`). — Source: board `:386-396` · R3-2 · formulas: Cowork proposal, confirmed by Field at Ready.
  - **P-4** Tiles: "หายรวม (ที่มูลค่าทุน)" = Σ `unaccountedValue`, sub-line = the period text; "เกินเกณฑ์ {threshold}%" = count of `overThreshold` rows, sub-line = the first such name (+ " อีก n"); "ต้องตรวจ" = count of rows with `soldBeyond` or `unmetQty > 0`, sub-line "อาจลืมกด a · ยังมีของ ไม่ตรง b"; "ตัดออกมีเหตุผล" = Σ `explained × averageCost` shown "≈ ฿x" (explanations only — adjustments are not loss rows), sub-line "ไม่นับเป็นของหาย". Threshold = `GET /venue` `lossThresholdPct` (`getVenue()`, `VENUE_KEY`), whole %. No previous-period comparison. — Source: board `:401-410` · formulas: Cowork proposal, confirmed by Field at Ready.
  - **P-5** Detail. The API's opens (newest first) each **measure the container opened by the next older active open** (BRIEF-094 P-2; `size` = that container's snapshot; explanations hang on the measuring open's id). Shown oldest first as "{container}ที่ 1…n":
    - row i: "เปิด {older.openedAt} · {older.openedBy}" (the oldest row: "เปิดครั้งก่อน", no date) "→ {this.openedAt}"; times as "8 พ.ย. 18:05" (`formatShortDate` + `HH:mm`, Bangkok); `displayName` null → "—";
    - ใช้ไป `used`; หายไม่ทราบเหตุ "{missing − Σ its explanations} {unit} · {pct}%", pct = that ÷ size, whole %, half up (recomputed, not the API `pct`); `soldBeyond` → "—";
    - chips: "เกินเกณฑ์" when `overThreshold`, "อาจลืมกดเปิดของใหม่" when `soldBeyond`, and one per explanation "{reason label} {qty} {unit}" (reason label outside the drawer radios: `other` → "อื่น ๆ"; the other three as the shared list — Field, in session, 2026-12-12);
    - "ใส่เหตุผล" only on rows with unexplained > 0 and not `soldBeyond`;
    - then "{container}ที่เปิดอยู่" — only when the period ends today (7 วันล่าสุด, เดือนนี้) and the stock list's `sinceOpen` is not null: "เปิด {newest.openedAt} · {newest.openedBy}", "ยังเปิดอยู่", ใช้ไป `sinceOpen.used`, chip "กำลังใช้"; no row when the detail has no opens.
    Header: breadcrumb "ของหาย › {name}", back "กลับไปของหาย", period line "{from}–{to} · {container} {size} {unit} · เกณฑ์ {threshold}%" (cross-month "28 พ.ย.–4 ธ.ค."); sums "เปิด {n} {container} · ใช้ไป {Σ used} {unit}" and "หายไม่ทราบเหตุ {Σ unexplained} {unit} ({pct}%) · ฿{the list row's unaccountedValue}", pct = Σ unexplained ÷ (n × size). Any `soldBeyond` open → warning Alert "อาจลืมกด เปิดของใหม่", body "ใช้ไป {used} {unit} หลังเปิดครั้งเดียว ({container}ละ {size} {unit}) — คำนวณของหายของช่วงนี้ไม่ได้ · บอกบาร์ให้กดทุกครั้งที่เปิด{container}". Card "ตัดออกมีเหตุผล": one line per explanation "{container}ที่ {n} · {reason label} {qty} {unit} · ≈฿{qty × averageCost} · {createdBy} {time} · {note}". Overrides under the rows: "ยังมีของ · {open → รอตรวจ, met → ตรงแล้ว, unmet → ไม่ตรง} · {claimedQty} {unit}" (null → "ไม่ระบุจำนวน"), no menu name. Detail states: loading = list skeleton; error + retry; 404 → "ไม่พบรายการนี้" + back; no opens → "ยังไม่มีการเปิดของใหม่ในช่วงนี้". — Source: board `:128-175, :416-439` · BRIEF-094 P-2 · texts: Cowork proposal, confirmed by Field at Ready.
  - **P-6** Period: today = `businessToday(now, venue.businessDayCutoff)` (moved to `lib/utils/business-date.ts`); "7 วันล่าสุด" → no query, shown as `addDays(today, −6)`–today (the server default); "เดือนนี้" → `from` = the 1st of today's month, `to` = today; "กำหนดเอง" → two date inputs (`DateRangePicker` as `PeriodSelect.tsx:55-94`), validated before any request: "วันสิ้นสุดต้องไม่ก่อนวันเริ่มต้น", "ช่วงเวลาต้องไม่เกิน 92 วัน"; "ต้องดู n" adds `flagged=true`, n = flagged rows of the unfiltered period. URL query `?period=7d|month|custom&from&to&flagged=1`. — Source: ui.md *Behaviour decisions* + `StockLossQuerySchema` + `stock-loss.query.ts:47-69` · encoding: Cowork proposal, confirmed by Field at Ready.
  - **P-7** Explain drawer: title "ใส่เหตุผล · {name} {container}ที่ {n}", sub "หายไม่ทราบเหตุ {x} {unit} · {container open time} → {this open time}"; qty in the base unit ≤ the row's unexplained ("ไม่เกิน {x} {unit} ที่หายใน{container}นี้"; empty / 0 → "ต้องมากกว่า 0"); reasons = the four shared labels (`spill`, `expired`, `internal_use`, `other`); note label "หมายเหตุ (ไม่บังคับ)", for `other` "หมายเหตุ (บังคับ)" with error "กรุณาใส่หมายเหตุ"; effect "หายไม่ทราบเหตุ {x} → {x − qty} {unit} · ≈฿{qty × averageCost} ย้ายไป ตัดออกมีเหตุผล · คงเหลือไม่เปลี่ยน", or "ยังบันทึกไม่ได้ — แก้ n จุด" while invalid; one `Idempotency-Key` per open drawer, kept on failure. Server 400 → its message under qty; any other 4xx (404 open undone, 409 `IDEMPOTENCY_KEY_REUSED`) → the server message as a form-level line above the buttons, form kept (as P-8 — Field, in session, 2026-12-12). Success Toast "บันทึกเหตุผลแล้ว", body "{name} {container}ที่ {n} · {reason label} {qty} {unit} · หายไม่ทราบเหตุเหลือ {rest} {unit}"; network / 5xx → Toast error "บันทึกเหตุผลไม่สำเร็จ", body "ยังไม่ได้บันทึก — กดบันทึกอีกครั้ง". — Source: board `:542-552, :565` · BRIEF-094 P-7 · computed parts: Cowork proposal, confirmed by Field at Ready.
  - **P-8** Adjust drawer: title "ปรับยอด · {name}", sub "คงเหลือ {stock display} · ใช้กับของที่ยังไม่ได้เปิด เช่น ขวดแตกทั้งขวด"; direction radios "ลด" (default) / "เพิ่ม"; qty as containers + "เศษ" (base) with a container, base only without (BRIEF-099 P-6 conversion; "ต้องมากกว่า 0"; เศษ ≥ size → "เศษต้องน้อยกว่า {size} {unit}"); reasons + note as P-7; effect "คงเหลือ {before} → {after} · {−|+}≈฿{qty × averageCost} · บันทึกเป็น ปรับยอด" (or the invalid line); one `clientKey` per open drawer, kept on failure. Server 400 / 409 (`INVENTORY_ITEM_ARCHIVED`, `IDEMPOTENCY_KEY_REUSED`) → the server message as a form-level line above the buttons, form kept. Success Toast "ปรับยอดแล้ว", body "{name} · {−|+}{qty display}"; network / 5xx → Toast error "ปรับยอดไม่สำเร็จ", body "ยังไม่ได้บันทึก — กดบันทึกอีกครั้ง"; refetch the detail, the loss list and the stock list. — Source: board `Adjust.dc.html`, `:545` · BRIEF-094 P-8 · toast copy: Cowork proposal, confirmed by Field at Ready.
  - **P-9** Mocks: `mocks/inventory.ts` gains loss list / detail data built on the existing seed items (Jameson, Gin, Syrup, ปีกไก่ — no new stock items, so the BRIEF-099 chip counts hold), explain and adjust handlers that update it and append to the write log (writes only — GETs are captured in the specs), controls `lossMode` (`delay` · `empty` · `error`), `failExplainOnce`, `failAdjustOnce` (`network`), `adjustRefuse` (error code). — Source: Cowork proposal, confirmed by Field at Ready.
  - **P-10** Locked e2e edits (Field e2e-change — approved at Ready, in session, 2026-12-12), nothing else: after `flagged: true,` add `overThreshold: true, soldBeyond: false,` at `app/backend/test/stock-loss-adjust.e2e-spec.ts:129` (Jameson) and `overThreshold: false, soldBeyond: true,` at `:142` (Gin, sold beyond); `app/backend/test/stock-count.e2e-spec.ts:538` add `overThreshold: false, soldBeyond: false,` (K1).

## 10. Dry Run — walk the build steps (before Ready)
Walked by a fresh agent (general-purpose subagent with only Rev 1 and the repo at `origin/main` `10bca34`, 2026-12-12). No hard flag → no BR-10 agent. Gaps and their resolution:

| Step | Touches | Needs → exists? | Would block / have to guess → resolved by |
|---|---|---|---|
| 0 | new specs | helpers `stock-loss-adjust.e2e-spec.ts:333-384`, `stock-count.e2e-spec.ts:569-612` ✓ · GET capture `reports.spec.ts:4-8` ✓ | recipes / order counts → **§6 backend** · mock items would break `stock-items.spec.ts:115-128` → **P-9 existing seed** · GETs in the write log break `menu-recipe.spec.ts` → **P-9 writes only** |
| 1 | contracts, SQL | `domain/stock-loss.types.ts` owns the row type | locked `toEqual` rows (`stock-loss-adjust` `:116-145`, `stock-count` `:527-539`) → **P-10 (Field)** · code map → **§4** |
| 2 | lib, api, mocks | `getVenue()` ✓ · `formatTHB` ✓ · `businessToday` only in reports | where date helpers live → **P-6 move to `lib/utils`** |
| 3 | tabs, list | `Tabs` precedent ✓ · `DateRangePicker` ✓ | R3-2 "ใช้ไป" → **§8, P-3, P-5** · cells for opens 0 / no container / archived / null cost / sold beyond → **P-3** · which column value (unmet) → **P-3 `missing − explained`** · route name → **P-4 `GET /venue`** · denied copy → **§8** |
| 4 | detail, drawers | API shapes ✓ · Idempotency-Key on explain ✓ · `clientKey` on adjust ✓ | oldest-row text, open-now row for past periods → **P-5** · overrides line → **P-5** · 400 placement, 409s, explain network failure, client copy, invalid effect line → **P-7, P-8** · adjust ≠ "ตัดออกมีเหตุผล" → **P-4, P-8** |
| 5 | 1024 / 390 | board phone cards ✓ | ปรับยอด on phone, tab labels → **§8, P-2** |
| 6 | design.md, proof | arithmetic ✓ (700.000) | — |

**Builder's choice**
| Item | Bound |
|---|---|
| Component / hook split, file names | inside `app/frontend/src/app/pos/stock/`, the §4 files; FE-30 … FE-33 |
| Drawer component | HeroUI 3 `Drawer` or the existing custom pattern (`TicketDrawer.tsx`), full width at 390 |

Whole-brief checks:
| # | Check | `path:line` evidence | Result |
|---|---|---|---|
| A | Gate scripts in §5 exist | contracts / backend (`package.json:33-34`) / frontend / mobile | pass |
| B | Depends-on merged · overlap | BRIEF-094 (`ca2938d`), BRIEF-096 (`3c39e84`), BRIEF-102 (`10bca34`) merged. In flight: BRIEF-104 (`openapi.json` only) | pass |
| C | Design snapshot vs frontend | CD-17 snapshot present; no loss screen on `main` yet | pass |
| D | Run proof + screenshots feasible | demo login; `?q=`; jq `.data.items[0]`; arithmetic | pass |
| E | Read list sections exist | ui.md CD-17 rows + R3-2 · board line ranges · BRIEF-094 / 099 / 102 §9 · rule IDs · L-002 / L-003 | pass |

`Reviewed: subagent · general-purpose · BR gaps 13 closed · 2026-12-12`. The builder walks again at `execute` §1b.

## 11. Build steps (ordered steps · inside → out · 1 step = 1 commit · stop after 2 failed fixes)
| # | Step | Done when |
|---|---|---|
| 0 | Write the backend e2e + Playwright spec from §6 and the P-10 edits; run red; commit the lock with `Approved-by: Field (e2e-change)`. | red output in handoff; lock pushed |
| 1 | Contracts + backend flags (P-1); openapi | AC 1 green; `stock-loss-adjust`, `stock-count` e2e green |
| 2 | Web: business-date helpers moved (reports green); API wrappers; `lib/stock` maths; mocks (P-9) | unit green; reports e2e green |
| 3 | Tabs + loss list (P-2 … P-4, P-6) | AC 2–5 green |
| 4 | Detail (P-5) + explain (P-7) + adjust (P-8) | AC 6–9 green |
| 5 | 1024 / 390 layouts | AC 10 green; full frontend suites green |
| 6 | Gates (§5) + run proof (§7) + screenshots + `design.md` ⑧ status | all green, proof recorded |

## Changelog
| Rev | Date | Change |
|---|---|---|
| 1 | 2026-12-12 | Initial draft (Cowork). Field in session: ⑧ in 3 briefs (this = loss + explain + adjust); add `overThreshold` / `soldBeyond` to the loss API; comp / void card dropped. |
| 2 | 2026-12-12 | Dry Run (fresh agent, 13 gaps) closed: P-10 locked e2e edits for the two new fields; mocks on the existing seed, writes-only log; "ใช้ไป" (R3-2); cells for every row kind; column = missing − explained; detail open mapping, oldest-row and open-now rules, overrides line, states; drawer errors, 409s, network failures, client copy; period helpers moved to `lib`; `GET /venue`; §6 fixtures named; board deviations listed. |
| 3 | 2026-12-12 | Ready — Field, in session. Approves the P-10 e2e-changes and confirms the Cowork proposals marked "confirmed by Field at Ready" (P-2 … P-9). |
| 4 | 2026-12-12 | Rev 4 — brief check gaps · Source: Field, session, 2026-12-12. P-5: `other` reads "อื่น ๆ" on chips, the card and the Toast (radios keep the board label). P-7: explain 4xx other than 400 → form-level line, form kept. |
