# QA-BRIEF-118 — Stock module, end to end on a live stack

| | |
|---|---|
| **Brief** | [BRIEF-118](../../briefs/BRIEF-118-stock-qa-pass.md) Rev 4 |
| **Tester** | kj (Claude Code, Opus 5.5) |
| **Date** | 2026-12-12 · run 11:08–11:45 UTC (18:08–18:45 ICT) |
| **Build** | `origin/main` `11ef078` (branch `feat/BRIEF-118-stock-qa-pass`, no app change) |
| **Stack** | own containers `bar-qa-118-pg` (55118, DB `bar_qa_118`) and `bar-qa-118-redis` (56118) · API `:3181` · web `:3180` (MSW off) · repro DB `bar_qa_118_repro` in the same container |
| **Tools** | Playwright Chromium (throwaway scripts), curl + jq, psql in the QA container. Scripts, raw calls and screenshots: `.field-kit/proof/qa/` (gitignored: `calls.log` holds every API request + raw response line) |

## Summary

| Result | Count |
|---|---|
| PASS | 33 |
| FAIL | 3 |
| BLOCKED | 2 |
| **Total rows** | **38** (D0–D16 · C-01–C-17 · 2 extra checks found while testing · 2 sub-checks that could not run) |

| Finding | Severity | Case | One line |
|---|---|---|---|
| [F-1](#f-1) | S2 | C-02 | Owner / manager stock list: the name column collapses to 0 px at 1024 and the page overflows at 390. Names can't be read or clicked to open the editor |
| [F-2](#f-2) | S2 | X-01 | The bar can't tap เปิดของใหม่ while stock ≤ 0, so a ยังมีของ claim never settles at the next open the way design L2 and the claim modal say. This is a spec conflict with BRIEF-102 P-4 |
| [F-3](#f-3) | S3 | X-02 | The bar row says "(ปิดขายอัตโนมัติอยู่)" while an open claim keeps the menus on sale. The negative amount is written "-20 ml" with an ASCII hyphen; history uses U+2212 |

Phase 1 night scenario: every expected number matched (D0–D16, C-17 ledger).

## Isolation proof (AC 5)

Recorded before D0 (`.field-kit/proof/qa/isolation.txt`):

```
bar-qa-118-redis 0.0.0.0:56118->6379/tcp, [::]:56118->6379/tcp
bar-qa-118-pg 0.0.0.0:55118->5432/tcp, [::]:55118->5432/tcp
venue count: 1                      (psql -h localhost -p 55118 -U bar -d bar_qa_118 · run as docker exec … psql)
redis dbsize: 25                    (after the first demo logins)
health: {"status":200,"code":"","message":"success","data":{"status":"ok","db":"up"}}
```

No command pointed at 5432, 6379, 3010 or 3011. The single `redis-cli flushdb` of the run went to this run's own container on 56118 (before switching the API to the repro DB). Teardown: `docker ps --filter name=bar-qa-118` → empty.

## Phase 1 — night scenario (Gin / Syrup / Lime, เนโกรนี / ไฮบอลมะนาวโซดา)

Roles by demo login. POS at 1280 unless noted. Evidence = `.field-kit/proof/qa/shots/<file>.png` + `calls.log`.

| ID | Steps | Expected (source) | Actual | Result | Evidence |
|---|---|---|---|---|---|
| D0 | Staff: โต๊ะ → T1 → เปิดโต๊ะ | open visit (brief §6) | Toast "เปิด T1 แล้ว"; visit `06feb8f4…` | PASS | `D0-tables-T1-open` |
| D1 | Owner editor: Gin (A, ml, ขวด 700, 2 ขวด, ฿700, เตือน 1 ขวด, auto-86 on) · Syrup (B, no container, 1000, ฿0.10, auto-86 off) · Lime (C, ชิ้น) | Gin 1,400 ml, avg 1.0000, ปกติ · Syrup 1,000 · Lime not tracked · one `opening` row each for Gin and Syrup (CD-16, design C5) | API `Gin quantityOnHand "1400.000" averageCost "1.0000" lowStockThreshold "700.000" auto86Enabled true status "ok"` · `Syrup "1000.000" "0.1000" auto86Enabled false` · `Lime category C unit piece status null` · history `opening 1400.000` (Gin), `opening 1000.000` (Syrup), no Lime row. Gin auto-86 defaulted on, Syrup off | PASS | `D1-editor-gin-filled`, `D1-editor-syrup-filled`, `D1-editor-lime-filled`, `D1-stock-list-1280` |
| D2 | Owner menu editor: เนโกรนี ปกติ = Gin 30 · ไฮบอลมะนาวโซดา ปกติ = Gin 45 + Syrup 20 + Lime 1 | saved; Lime line accepted (design P2) | `GET /menu/items/:id/ingredients`: เนโกรนี `Gin 30.000`; ไฮบอล `Gin 45.000, Lime 1.000, Syrup 20.000`. The C line shows "Lime C · ไม่นับ" with no qty field (saved as 1) | PASS | `D2-recipe-negroni-saved`, `D2-recipe-highball-saved` |
| D3 | Staff order entry T1: 10 × เนโกรนี → ส่งออเดอร์ | Gin 1,100 (design L1) | Toast "ส่งออเดอร์ T1 แล้ว · 10 รายการ"; `Gin "1100.000"` | PASS | `D3-cart`, `D3-sent` |
| D4 | Staff `/pos/stock` → Gin เปิดของใหม่ | first open: no previous-bottle loss; undo 5 s (BRIEF-102 P-7, CD-17) | Toast "เปิด Gin ขวดใหม่แล้ว", เลิกทำ shown ≈5.3 s; `POST /open → 200 … "previous":null`; row "ขวดใหม่ · ขายไป 0 / 700 ml" | PASS | `D4-toast`, `D4-after` |
| D5 | Staff: 12 × ไฮบอลมะนาวโซดา | Gin 560 ใกล้หมด, Syrup 760 | `Gin "560.000" status "low"`, `Syrup "760.000"`; Lime has 0 transactions | PASS | `D5-sent`, `D5-list-owner-1280` |
| D6 | Staff: Gin เปิดของใหม่ again | used 540 / 700, missing 160 (22.86 %, > 10 %), warning Toast, `loss` −160 → 400 (BRIEF-094 P-2, P-11) | `previous {"used":"540.000","size":"700.000","missing":"160.000","pct":"22.86","overThreshold":true,"soldBeyond":false}`; Toast "เปิด Gin ขวดใหม่ · หาย 23%" / "ขวดก่อนขายไป 540 / 700 ml · หาย 160 ml เกินเกณฑ์ — เจ้าของจะเห็นใน ของหาย"; `Gin "400.000"` | PASS | `D6-toast`, `D6-after` |
| D7 | Owner ของหาย → Gin → ขวดที่ 1 ใส่เหตุผล 40 ml แตก / หก | missing 160, explained 40, "120 ml · 17%", ฿120.00; on-hand unchanged (BRIEF-106 P-5, P-7) | drawer "หายไม่ทราบเหตุ 160 → 120 ml · ≈฿40.00 ย้ายไป ตัดออกมีเหตุผล · คงเหลือไม่เปลี่ยน"; list row "120 ml · 17% ฿120.00"; API `"missing":"160.000","explained":"40.000","unaccounted":"120.000","unaccountedValue":"120.00"`; `Gin "400.000"` | PASS | `D7-explain-drawer`, `D7-detail-after`, `D7-loss-list-after` |
| D8 | Staff: 14 × เนโกรนี | Gin −20; POS เนโกรนี and ไฮบอล หมด + ยังมีของ; guest หมดชั่วคราว (design P3, G2 R1, R13) | `Gin "-20.000" status "out"`; POS 1280 / 1024: both tiles "หมด" + one "ยังมีของ — {menu}" button each; ยำหมูยอ (manual) "หมด", no button; guest 390: both "หมดชั่วคราว" | PASS | `D8-pos-1280`, `D8-pos-1024`, `D8-guest-390` |
| D9 | Staff 1024: ยังมีของ on เนโกรนี, + 1 ขวด → เปิดขายต่อ | one claim (Gin, 700, system −20); both menus back; guest back (DR-056, G2 R4, R8) | modal "ระบบนับ Gin = 0 ขวด · ≈ 700 ml (1 ขวด = 700 ml) · ขายได้จนกว่าจะรับของหรือนับสต็อก · ระบบตรวจตอนเปิดขวดใหม่"; POST body `{"menuItemId":"f821…","claimedQty":"700"}`; Toast "เปิดขาย เนโกรนี แล้ว"; both tiles on sale; claim `Gin claimedQty "700.000" systemQty "-20.000" status "open"`; guest cards back (D11 shot) | PASS | `D9-claim-modal-1024`, `D9-tiles-after-1024` |
| D10 | ยังมีของ on ไฮบอลมะนาวโซดา | no button; API → 200 with the existing claim, no new row (BRIEF-114, DR-056) | no button on either tile; `POST /inventory/overrides {"menuItemId":"ae6f…"}` → `200 … "overrides":[{"id":"2c1795c8…","claimedQty":"700.000"…}]`; `select count(*) from stock_override` → 1 | PASS | `D9-tiles-after-1024`, `calls.log` |
| D11 | Staff: 5 × เนโกรนี | Gin −170; menus stay on sale (L3) | `Gin "-170.000"`; tiles on sale, no ยังมีของ; guest cards orderable; bill ฿9,120 (29 × 240 + 12 × 180) | PASS | `D11-pos-1024`, `D11-guest-390` |
| D12 | Owner นับสต็อก: Gin 0 ขวด + 100 ml, Syrup 760 → ส่งยอดนับ | variance Gin 100 vs −170 = +270 ml, no %, +฿270.00; Syrup ตรง (BRIEF-096, BRIEF-108 P-6…P-8) | rows "Gin 0 ขวด + 100 ml · −170 ml · +270 ml · +฿270.00", "Syrup 760 ml · 760 ml · ตรง · —", "รวม 1 รายการที่ต่าง +฿270.00"; API `countedQty "100.000" systemQty "-170.000" difference "270.000" differenceValue "270.00"` | PASS | `D12-variance` |
| D13 | Owner: ยืนยันปรับยอด 1 รายการ | Gin 100; claim unmet 450 = min(700, max(0, −170 − (−20) + 700 − 100)); cleared; history `count` +270 (BRIEF-096 P-5) | confirm `200 … "applied":1`; `Gin "100.000"`; claim `"status":"unmet","unmetQty":"450.000","unmetValue":"450.00","resolvedByType":"count","clearedAt":"2026-12-12T11:22:03.782Z"`; history `count 270.000`; Toast "ปรับยอดตามนับแล้ว" | PASS | `D13-after-confirm` |
| D14 | Owner ของหาย (7 วันล่าสุด) | screen "120 ml · 17%", ฿570.00 + "รวม ยังมีของ ไม่ตรง ฿450.00", ต้องตรวจ 1 · API missing 160, explained 40, unmet 450, unaccounted 570, value 570.00 (BRIEF-106 P-3…P-6) | tiles "หายรวม (ที่มูลค่าทุน) ฿570.00", "ต้องตรวจ 1 อาจลืมกด 0 · ยังมีของ ไม่ตรง 1", "ตัดออกมีเหตุผล ≈ ฿40.00"; Gin row "120 ml · 17% ฿570.00 รวม ยังมีของ ไม่ตรง ฿450.00"; API `{"missing":"160.000","explained":"40.000","unmetQty":"450.000","unaccounted":"570.000","unaccountedValue":"570.00","flagged":true}` | PASS | `D14-loss-list` |
| D15 | Owner ของหาย → Gin → ปรับยอด → ลด 0 ขวด + 50 ml, แตก / หก | Gin 50; history `adjustment` −50 (BRIEF-106 P-8) | effect "คงเหลือ 0 ขวด + 100 ml → 0 ขวด + 50 ml · −≈฿50.00 · บันทึกเป็น ปรับยอด"; `201 {"direction":"out","qty":"50","reason":"spill","clientKey":"c2a7…"} → quantityOnHand "50.000"`; history `adjustment -50.000 spill`; Toast "ปรับยอดแล้ว · Gin · −0 ขวด + 50 ml" | PASS | `D15-adjust-drawer`, `D15-after` |
| D16 | Owner ยังมีของ tab → Gin ไม่ตรง → ตรวจแล้ว + note | "ตรวจแล้ว · {owner} {date}"; tab "ยังมีของ (1)" → no count (BRIEF-108 P-1, P-2) | row "… ไม่ตรง นับสต็อก 12 ธ.ค. · ขาด 450 ml · ฿450.00 (รวมในของหาย)" → "ตรวจแล้ว · Demo เจ้าของ 12 ธ.ค."; dialog "Demo พนักงาน บอกว่ายังมี 1 ขวด · ขาด 450 ml (฿450.00) ยังนับรวมใน ของหาย"; tab "ยังมีของ (1)" → "ยังมีของ" | PASS | `D16-overrides-before`, `D16-overrides-after` |

## Cases

| ID | Steps | Expected (source) | Actual | Result | Evidence |
|---|---|---|---|---|---|
| C-01 | Editor: create "  gin " (B) · create a long-name B item · edit Rum threshold 1 → 2 ขวด · PATCH Rum unit → piece · archive Rum, then open ลีโอขวด recipe, picker "rum" on ไฮบอล, PUT Rum onto ไฮบอล, re-save ลีโอขวด | 409 name text; edit saved; archived item kept in old recipe lines, blocked as a new line (CD-16 action table, BRIEF-099, S2) | `POST 409 INVENTORY_ITEM_NAME_TAKEN "ชื่อนี้มีอยู่แล้ว"` shown inline, stays on /new; `PATCH 200`, row "เตือนที่ 2 ขวด" (`lowStockThreshold "1400.000"`); unit change → `409 INVENTORY_UNIT_IN_USE "เปลี่ยนหน่วยไม่ได้ — ใช้อยู่ในสูตรเมนู"`; archive dialog "ปิดใช้งาน Rum? …" → Toast "ปิดใช้งานแล้ว", Rum gone from list; ลีโอขวด recipe keeps "Rum · ปิดใช้งานแล้ว — บรรทัดนี้ไม่ตัดสต็อก"; picker "ไม่พบรายการที่ค้นหา"; PUT → `409 INVENTORY_ITEM_ARCHIVED "เพิ่มรายการที่ปิดใช้งานแล้วลงในสูตรไม่ได้"`; re-save existing line → 200 | PASS | `C01-duplicate-name`, `C01-edit-rum`, `C01-archive-dialog`, `C01-archived-in-recipe`, `C01-picker-no-archived` |
| C-02 | Owner list: status after D1 / D5 / D8, chips, search, 1024, 390 | ปกติ / ใกล้หมด / หมด; single-select chips, counts fixed while searching; search trimmed, substring, case-insensitive; names truncate at 1024; 390 cards (CD-16 behaviour decisions) | statuses right (API `ok` → `low` → `out`; screen ใกล้หมด / หมด / ปกติ). Chips "ทั้งหมด 5 · A 2 · B 2 · C 1 · ใกล้หมด / หมด 3"; ใกล้หมด / หมด → Gin, QA…, Rum; "  RU " → Rum, Syrup with counts unchanged; "zz" → "ไม่พบรายการที่ค้นหา". **1024: name column 0 px, no names visible. 390: table clipped, page 610 px wide, no cards** | FAIL → [F-1](#f-1) | `D5-list-owner-1024`, `C02-list-1024`, `D5-list-owner-390`, `C02-search-empty` |
| C-03 | Items list API + screens per role | Staff without cost; Manager / Owner with cost (DR-048 A1) | `GET /inventory/items` keys: staff has no `averageCost`; manager and owner have it. Staff bar list shows no cost; owner editor shows "ต้นทุนเฉลี่ย ฿700.00 / ขวด" | PASS | `D5-list-staff-1280`, `C01-edit-rum` |
| C-04 | D2–D5 history · โอลด์แฟชั่น ดับเบิล = Rum 60 in the editor | per-variant save; C deducts nothing (design P2, R2) | Lime: 0 transactions after D3 / D5. Editing ดับเบิล sent one `PUT /menu/variants/03b0…/ingredients {"lines":[{"inventoryItemId":"8da1…","quantity":"60"}]}`; ปกติ stays empty | PASS | `P0-recipe-oldfashioned` |
| C-05 | Phase 2, Rum: owner `POST /order-items/:id/void {"reason":"wrong_order"}` on a pending line, then on a line after `POST /tickets/:id/accept` | pending → `cancel`, stock back · accepted → `waste`, stock stays used (design L1, BRIEF-087, `order-adjustment.service.ts:143-146`) | pending: Rum 1,350 → 1,400, row `cancel +50`; accepted: Rum stays 1,350, rows `usage +50` + `waste −50` (by design, `stock-deduction.service.ts:193`); `sinceOpen.used "50.000"` counts the waste as used | PASS | `calls.log` |
| C-06 | D8 states · order while blocked · waiting orders · manual 86 on blocked ลีโอขวด (Rum 0) | blocked orders refused with out-of-stock; waiting untouched; manual 86 wins with no ยังมีของ (design P3, G2 R1, R13) | `POST /visits/:id/orders` 1 × เนโกรนี → `409 ITEM_UNAVAILABLE … "reason":"out_of_stock"`, Gin unchanged; the 3 waiting tickets stay `pending`, no line cancelled. Manual: tile "ลีโอขวด หมด", disabled, 0 ยังมีของ; guest "หมด" (not หมดชั่วคราว). After `mark-available` the stock block stays: "ลีโอขวด หมด" + ยังมีของ (L4) | PASS | `D8-pos-1024`, `C06-tile-1024`, `C06-guest-390`, `C06-after-manual-lift-tile-1024` |
| C-07 | D4 / D6 Toasts · Rum: double tap · open with loss → เลิกทำ in 5 s → open again → `DELETE /inventory/opens/:id` (same staff, > 5 s) · after a receive: open settles the claim → เลิกทำ | Toasts; undo restores (loss row reversed, claims reopened); late undo 409 `UNDO_WINDOW_EXPIRED` "เลิกทำไม่ได้แล้ว"; double tap = one open; `sinceOpen` (BRIEF-094 P-3, P-4, BRIEF-102) | double tap: 1 `POST /open`, 1 `container_open` row. Toast "เปิด Rum ขวดใหม่ · หาย 14%" → เลิกทำ → "เลิกเปิด Rum ขวดใหม่แล้ว", row back "ขายไป 600 / 700 ml", rows `loss −100`, `loss +100`; reopen → same previous; late DELETE → `409 {"code":"UNDO_WINDOW_EXPIRED","message":"เลิกทำไม่ได้แล้ว"}`. Claim: open → `met by container_open` → เลิกทำ → `open`, resolved fields null. Sold-beyond Toast "Rum ขายเกิน 1 ขวด · ขายไป 750 ml ตั้งแต่เปิดครั้งก่อน — อาจลืมกด เปิดของใหม่ …". `sinceOpen` on the list after every step | PASS | `C07-double-tap-after`, `C07-open-toast`, `C07-after-undo`, `C07b-open-soldbeyond-toast` |
| C-08 | Loss list: 7 วัน, เดือนนี้, ต้องดู, custom 1 Jan–1 Jun 2026 | numbers as D7 / D14; > 92 days refused before any request; filter; tiles (BRIEF-106 P-3…P-6) | 7 วัน tiles "฿670.00 · เกินเกณฑ์ 10% 2 รายการ Gin อีก 1 · ต้องตรวจ 1 · ≈ ฿40.00"; เดือนนี้ → `GET /inventory/loss?from=2026-12-01&to=2026-12-12`; ต้องดู (2) → `&flagged=true`; custom → "ช่วงเวลาต้องไม่เกิน 92 วัน", no GET with `from=2026-01-01` | PASS | `C08-loss-7d`, `C08-loss-flagged`, `C08-loss-custom-over92` |
| C-09 | Gin and Rum detail | containers oldest first "ขวดที่ n"; explain chip; ตัดออกมีเหตุผล card; ปรับยอด maths (BRIEF-106 P-5, P-7, P-8) | Rum: "ขวดที่ 1" (600 ml, 100 ml · 14%, เกินเกณฑ์, ใส่เหตุผล) → "ขวดที่ 2" (750 ml, —, อาจลืมกดเปิดของใหม่, no ใส่เหตุผล) → "ขวดที่เปิดอยู่"; Alert "อาจลืมกด เปิดของใหม่ ใช้ไป 750 ml หลังเปิดครั้งเดียว (ขวดละ 700 ml) …"; header "เปิด 2 ขวด · ใช้ไป 1,350 ml", "หายไม่ทราบเหตุ 100 ml (7%) · ฿100.00". Gin: chip "แตก / หก 40 ml", card "ขวดที่ 1 · แตก / หก 40 ml · ≈฿40.00 · Demo เจ้าของ …", line "ยังมีของ · ไม่ตรง · 700 ml"; adjust maths in D15 | PASS | `C09-rum-detail-2opens`, `D7-detail-after`, `D15-detail-before` |
| C-10 | Rum −50 with an open claim → owner `POST /api/purchasing/receipts` (brief body, 1 unit, ฿700) | on-hand +700; claim `clearedAt` set, status stays `open` (L2); average cost recomputed (design L2 / L3, `stock-receive.service.ts:61-70`) | `201`; Rum −50 → 650; history `purchase 700.000 unitCost 1.0000`; claim `{"status":"open","clearedAt":"2026-12-12T11:29:23.488Z","unmetQty":null,"resolvedByType":null}` | PASS | `calls.log` |
| C-10b | Average cost after the receive | recomputed weighted average (design: cost method) | `averageCost "1.0000"` before and after: the brief's receive price (฿700 / 700 ml = 1.0000) equals the old average, so a recompute can't be told apart from no recompute | BLOCKED (data: a second price would need a receive outside the brief's exact call) | `calls.log` |
| C-11 | D9 / D10 · variant row on โอลด์แฟชั่น (ดับเบิล = Rum, Rum 0) · cart line blocked live, then revived · guest send 409 · no-toggle (remove `menu:toggle_availability` from policy "งานพนักงาน", then restore) | G2 R2, R6, R8, R12, R13; BRIEF-114 | sheet: "ปกติ ฿260.00 · ดับเบิล หมด ยังมีของ · เปิดขายทั้งเมนู (ทุกตัวเลือกที่หมดเพราะสต็อก)"; claim → Toast "เปิดขาย โอลด์แฟชั่น แล้ว", ดับเบิล ฿360.00 back. Cart line voided live "ลีโอขวด หมด สต็อก … ระบบนับ Rum = 0 ยังมีของ ลบออก", revived after the claim, send OK. Guest ดับเบิล → `409 ITEM_UNAVAILABLE out_of_stock` → "หมดชั่วคราว — ลบออกเพื่อสั่งต่อ", สั่งเลย disabled, no ยังมีของ. No-toggle (policy edit through the API, §8): staff tile plain, `POST /inventory/overrides` → `403 … "missing":["menu:toggle_availability"]`; restored (14 codes) → ยังมีของ back. Staff-side send-409 not hit: the socket voided the line before send (R12 covers both sources) | PASS | `C11-variant-row-1024`, `C11-variant-claim-modal-1024`, `C11-after-claim-1024`, `C16-A-blocked-live-1024`, `C11-guest-cart-409`, `C11-no-toggle-tile-1024`, `C11-toggle-restored-tile-1024` |
| C-12 | D16 · second check via API · list order | idempotent check keeps the first note; newest first (BRIEF-108 P-1, P-2) | `POST /inventory/overrides/2c17…/check {"note":"second check note"}` → `checkNote "QA ตรวจแล้ว ขวดหาย"`, same `checkedAt`; list `Rum 11:27:56` before `Gin 11:19:07` | PASS | `D16-overrides-after`, `calls.log` |
| C-12b | List cap ≤ 200 | newest 200 only (BRIEF-108 P-1) | only 2 claims exist; reaching 201 claims needs 201 stock-outs | BLOCKED (data) | — |
| C-13 | Count sheet: blind · validation · draft save + reload · D12 / D13 · after submit | no system numbers before submit; เศษ ≥ size and non-number refused; draft kept; no "แก้ยอดนับ" (BRIEF-096, BRIEF-108 P-6…P-8) | banner "นับแบบไม่เห็นยอดในระบบ — นับของจริงแล้วกรอก ยอดในระบบจะขึ้นหลังกด ส่งยอดนับ", no system figure on the sheet; Gin เศษ 800 → "น้อยกว่า 700 ml", Syrup "abc" → "กรอกเป็นตัวเลข", Alert "แก้ 2 จุดก่อนส่ง …"; บันทึกร่าง → reload keeps "Gin 0 + 100 · Syrup 760", "ร่างของ Demo เจ้าของ · ทำต่อภายหลังได้"; after submit 0 "แก้ยอดนับ" buttons | PASS | `D12-count-empty`, `D12-count-invalid`, `D12-count-draft-reloaded`, `D12-variance` |
| C-14 | ประวัติ: rows · chips · item search · โหลดเพิ่ม (50 extra `in` adjustments on the long-name item) | newest first, type labels, signed with U+2212; chips; search; next page by cursor (BRIEF-108 P-9) | rows newest first: ปรับยอด −50, นับ +270, ขาย −150 / −420, เปิดของใหม่ −160, ขาย −540 / −240 / −300, ยอดเริ่มต้น +1,000 ml / +2 ขวด; every minus is U+2212; chip นับ → `?type=count`; "  SYR " → 1 option → `?itemId=8450…`; 50 rows + โหลดเพิ่ม → `GET ?cursor=…` → 74 rows (DB 74), button gone | PASS | `C14-history-all`, `C14-history-count-chip`, `C14-history-syrup`, `C14-history-load-more` |
| C-15 | Staff: `/pos/stock` · `/pos/stock/{loss,overrides,count,history,new}` · `inventory:manage` API routes | list + เปิดของใหม่ yes; others "ไม่มีสิทธิ์"; API 403 (design P4, BRIEF-102 P-5) | list + เปิดของใหม่ (D4, D6); every screen shows heading "ไม่มีสิทธิ์"; `GET loss / overrides / counts/current / transactions`, `POST items`, `PATCH items/:id`, `POST adjustments`, `POST archive` → `403 FORBIDDEN "ไม่มีสิทธิ์ใช้งานส่วนนี้"` | PASS | `C15-staff-pos-stock-*` |
| C-16 | A (staff T1, 1024) + B (staff T2, 1280) on order entry; API order on T2 takes Rum to 0; A claims | the other session's tiles update without reload (BRIEF-090 events, G2 R11) | after the API order: A and B both "ลีโอขวด หมด" + ยังมีของ, A's cart line voided live; after A's claim: B's tile back on sale, no reload | PASS | `C16-A-blocked-live-1024`, `C16-B-blocked-live-1280`, `C16-B-after-claim-live-1280` |
| C-17 | After D16: Σ history deltas vs on-hand | Gin +1,400 −300 −540 −160 −420 −150 +270 −50 = 50 · Syrup 1,000 − 240 = 760 (design P1 ledger) | API rows Gin `opening 1400, usage −300 −540 −420 −150, loss −160, count +270, adjustment −50` → Σ 50 = on-hand 50; Syrup Σ 760 = 760; psql `Gin|50.000|50.000`, `Syrup|760.000|760.000` | PASS | `calls.log` |
| X-01 | (found during C-07) After ยังมีของ on Rum (stock −50, claim open), the bartender opens the claimed bottle at `/pos/stock` | the next เปิดของใหม่ settles the claim (design L2; G2 R5 modal note "ระบบตรวจตอนเปิดขวดใหม่") | row "-50 ml หมด — รอรับของ (ปิดขายอัตโนมัติอยู่)", **no เปิดของใหม่ button** (BRIEF-102 P-4: status `out` → no button). The claim can settle only after a receive / count / adjust lifts stock | FAIL → [F-2](#f-2) | `F-rum-row-staff-1280`, `REPRO-F2-staff-1280` |
| X-02 | (found during X-01) Same row while the claim keeps the menus on sale | wording matches the state (menus orderable, L3); negative amounts use U+2212 like history (BRIEF-108 P-9) | "(ปิดขายอัตโนมัติอยู่)" although the staff menu reads `availableNow true`; "-50 ml" / "-20 ml" with U+002D | FAIL → [F-3](#f-3) | `F-rum-row-staff-1280`, `REPRO-F2-staff-1280` |

## Findings

All three were reproduced from a clean dataset: fresh DB `bar_qa_118_repro` (migrate + `seed:venue` + `seed:menu`), minimal steps below, run 11:43–11:45 UTC.

### F-1
**S2 — Owner / manager stock list loses the name column at 1024 and overflows at 390** (C-02)
- **Repro (clean DB):** owner demo login → `POST /api/inventory/items` Gin (A, ml, ขวด 700, opening 700, cost 1) → open `http://localhost:3180/pos/stock` at 1024 × 800, then at 390 × 844.
- **Expected:** the names show and truncate in the table at 1024, the minimum desk size; 390 shows cards (CD-16 *Behaviour decisions*: "min size 1024 desk / 360 phone (390 drawn) · names truncate in table"; brief §2 sizes).
- **Actual:**
  - Name link width by viewport: 1440 → 352 px · 1280 → 192 px · 1180 → 92 px · **1024 → 0 px**. At 1024 the table is 928 px inside an 888 px wrapper.
  - At 1024 no row shows its name, and the header reads "ชื่อหมวด". The row header is the editor's only entry and is 0 px wide, so it can't be clicked.
  - At 390 the document is 610 px wide: the table is clipped, the เปิดของใหม่ button is cut, and there are no cards.
  - The staff bar list at 1024 is fine.
- **Evidence:** `D5-list-owner-1024.png`, `C02-list-1024.png` (main DB) · `F-names-owner-1024.png`, `F-names-owner-1280.png`, `REPRO-F1-owner-390.png` (repro DB) · `D5-list-owner-390.png` · `C02-bar-staff-1024.png` (staff, fine).
- **Suspected area:** `app/frontend/src/app/pos/stock/_components/StockTable.tsx` / `StockRow.tsx` (column widths; the name `md:truncate` link shrinks to 0).

### F-2
**S2 — A ยังมีของ claim can't settle at the next open, because the bar can't tap เปิดของใหม่ while stock ≤ 0** (X-01, spec conflict)
- **Repro (clean DB):**
  1. Gin as F-1.
  2. `PUT /menu/variants/<เนโกรนี ปกติ>/ingredients` Gin 30.
  3. Staff `POST /inventory/items/<Gin>/open`.
  4. Staff `POST /visits` on T1, then `POST /visits/:id/orders` 24 × เนโกรนี → Gin −20.
  5. Staff `POST /inventory/overrides {"menuItemId":<เนโกรนี>,"claimedQty":"700"}` → 200; the staff menu shows เนโกรนี `availableNow: true`.
  6. Staff opens `/pos/stock`.
- **Expected:** the bartender opens the bottle they claimed and taps เปิดของใหม่, and that open settles the claim (met / unmet). Sources: design L2 ("a claim becomes met / unmet only at the next เปิดของใหม่ of that item or the next count"), the CD-17 override decision, and the G2 R5 note in the claim modal shown to staff: "ระบบตรวจตอนเปิดขวดใหม่".
- **Actual:**
  - The Gin row reads "-20 ml หมด — รอรับของ (ปิดขายอัตโนมัติอยู่)" with **no เปิดของใหม่ button**.
  - Claims exist only at stock ≤ 0, and the button is hidden at status `out`. So the open path is unreachable from the bar until a receive, count or adjust lifts stock, and a count settles the claim first anyway.
  - In the main run, the open settled the claim (`met by container_open`) only after a receive took Rum to 650.
  - The API itself accepts an open at ≤ 0 (BRIEF-094 has no such guard). The block is BRIEF-102 P-4: "status `out` → 'หมด — รอรับของ' …, no button".
  - Side effect: bottles opened during a claim go unrecorded, so the next open shows "ขายเกิน 1 ขวด / อาจลืมกด เปิดของใหม่" (seen on Rum).
- **Evidence:** `F-rum-row-staff-1280.png` (main DB), `REPRO-F2-staff-1280.png` (repro DB), `C07b-open-soldbeyond-toast.png`.
- **Suspected area:** `app/frontend/src/app/pos/stock/_components/OpenAction.tsx` / `_lib/open-copy.ts` (P-4 rule). Field decides between BRIEF-102 P-4 and design L2 / G2 R5.

### F-3
**S3 — Bar row wording and minus sign while a claim is open** (X-02)
- **Repro (clean DB):** steps 1–6 of F-2.
- **Expected:**
  - The row doesn't say auto-86 is in force while the menus are orderable (L3: the item stays orderable until stock is back above 0).
  - Negative amounts use U+2212, as history does (BRIEF-108 P-9 "signed"; history rows use "−").
- **Actual:**
  - "(ปิดขายอัตโนมัติอยู่)" is shown although `GET /menu/items` (staff) returns เนโกรนี `availableNow: true, unavailableReason: null`.
  - The amount reads "-20 ml" with U+002D. The same item in history reads "−150 ml" (U+2212).
- **Evidence:** `REPRO-F2-staff-1280.png`, `F-rum-row-staff-1280.png`, `C14-history-all.png`.
- **Suspected area:** `app/frontend/src/app/pos/stock/_lib/open-copy.ts` (status line), the stock amount formatter used by `BarStockRow.tsx`.

## Observations (no case failed — for Field's information)

- **Category C hides the unit picker** in the editor. A C item's unit (here ชิ้น) must be picked before switching to C, otherwise it saves as `ml`. Not in any spec I could find.
- **Adjust Toast** "Gin · −0 ขวด + 50 ml" (BRIEF-106 P-8 body with the BRIEF-099 stock display) vs history "−50 ml" for the same row. Both follow their own rule.
- **Waste void** writes `usage +50` and `waste −50`, so history shows a positive ขาย row next to ของเสีย. This is intended (`stock-deduction.service.ts:193`).
- **Loss detail** lists only settled claims, so an open Rum claim isn't shown there. This matches BRIEF-094 P-6 ("overrides resolved by those opens"), although BRIEF-106 P-5 maps `open → รอตรวจ`.

## Run commands

Stack (shell with `export PGHOST=localhost PGPORT=55118 PGDATABASE=bar_qa_118 REDIS_URL=redis://localhost:56118 PORT=3181 FRONTEND_URL=http://localhost:3180 DEMO_LOGIN_ENABLED=true`):
```bash
docker run -d --name bar-qa-118-pg -e POSTGRES_USER=bar -e POSTGRES_PASSWORD=bar -e POSTGRES_DB=bar_qa_118 -p 55118:5432 postgres:16-alpine
docker run -d --name bar-qa-118-redis -p 56118:6379 redis:7-alpine
pnpm install --frozen-lockfile && pnpm --filter @bar/contracts build
pnpm --filter @bar/backend migration:run      # 25 migrations
pnpm --filter @bar/backend seed:venue && pnpm --filter @bar/backend seed:menu
pnpm --filter @bar/backend start:dev          # GET :3181/api/health → {"status":"ok","db":"up"}
NEXT_PUBLIC_API_MOCKING=disabled NEXT_PUBLIC_API_URL=http://localhost:3181/api pnpm --filter @bar/frontend exec next dev -p 3180
```
Scripts (each `NODE_PATH=app/frontend/node_modules node .field-kit/proof/qa/<file>`):
- `d0-d1.cjs`, `d1b.cjs`, `d1c.cjs`, `d2.cjs`;
- `order.cjs <menu> <qty> <prefix>`, `open.cjs <item> <prefix>`, `list.cjs`, `menus.cjs`;
- `d7.cjs`, `d9.cjs`, `d12.cjs`, `d13.cjs`, `d14.cjs`, `d15.cjs`, `d16.cjs`;
- `p0.cjs`, `dbltap.cjs`, `undo.cjs`, `p5.cjs`, `p6.cjs`;
- `c01.cjs`, `c01b.cjs`, `c02.cjs`, `c08.cjs`, `c09.cjs`, `c14.cjs`, `c14b.cjs`, `c15.cjs`;
- `guest.cjs`, `guest409.cjs`, `tile.cjs`, `rumrow.cjs`, `namew.cjs`, `w390.cjs`.

API calls: `.field-kit/proof/qa/api.sh <role> <METHOD> <path> [json]` (demo login, retry on 401, Idempotency-Key on writes, logs to `calls.log`).

Teardown: servers stopped by PID (API 32132 tree, web 14669 tree), `docker rm -f bar-qa-118-pg bar-qa-118-redis`; `docker ps --filter name=bar-qa-118` → empty.
