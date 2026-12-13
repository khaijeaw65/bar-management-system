# BRIEF-138 — QA pass: test expenses + P&L end to end on a live stack, as a tester, and report what breaks (no code changes)

| | |
|---|---|
| **Owner** | Field · **Implementer** kj (Claude Code) · **Auditor** Cowork |
| **Type** | Chore (QA) |
| **Link** | `Feature: expenses-pnl` → [requirements](../features/expenses-pnl/requirements.md) R1–R3, R5, I-1 · [design](../features/expenses-pnl/design.md) (P1–P3, F1–F6, PS2–PS8, *Slices* F① F② F④ F⑤ built) · [ui](../features/expenses-pnl/ui.md) CD-22, PG4–PG9 |
| **Status** | Ready · **Revision** 1 |
| **Depends on** | BRIEF-122 (#199), BRIEF-131 (#203), BRIEF-134 (#210), BRIEF-135 (#213) — all merged (`origin/main` `0657a6e` or later) |
| **Sections on** | `runproof` |
| **UI** | none (tests existing screens; builds none) |
| **Run with** | build: strongest / high · audit: standard / high |
| **Flags** | none |

## 1. Goal
Each expenses-pnl slice was tested on its own — the API on e2e fixtures, the screens on MSW mocks. This brief tests them **together, on the real API and database**, the way an owner uses them in a month: record expenses and recurring costs, sell drinks that take stock at a frozen cost, comp and void some, lose some stock, then read the P&L for the day, the month and the year, and margin per menu item. The deliverable is a QA report: every case with its expected result (and its source), the actual result and evidence; every failure written up so it can become a defect. **No app code, test or spec changes.** A bug is reported, never fixed. Format and rules follow BRIEF-127 (purchasing QA).

## 2. Scope
**In:**
- web POS — รายงาน › กำไรขาดทุน · ค่าใช้จ่าย and its five pages: P&L, กำไรต่อเมนู, ค่าใช้จ่าย, ค่าใช้จ่ายประจำ, หมวด;
- the API under `/api/expenses`, `/api/expense-categories`, `/api/recurring-expenses`, `/api/pnl`, `/api/pnl/items`, plus the order / void / comp / stock routes the dataset needs.

Roles: Owner, Manager, Staff (demo logins). Sizes: 1280, 1024, 390.

**Out:** F③ sources (receipt expense lines, event fees, other income, payroll — not built) · load / performance · the mobile app · fixing anything.

## 3. Acceptance Criteria
| AC | When | Then |
|---|---|---|
| 1 | The QA run finishes | `docs/quality/qa/QA-BRIEF-138-expenses-pnl.md` exists, listing every row of §6 with **ID · steps · expected (with its source) · actual · PASS / FAIL / BLOCKED / SPEC · evidence**, plus a summary count, in the shape of `docs/quality/qa/QA-BRIEF-127-purchasing.md`. |
| 2 | A case fails | a *Findings* entry: severity (S1 wrong money / data · S2 flow blocked or wrong state · S3 UI, copy or layout), repro steps from a clean dataset, expected vs actual, evidence (screenshot path and / or API request + raw response), suspected area (optional). |
| 3 | A case cannot run | BLOCKED with the reason; never PASS. |
| 4 | The run ends | `git diff --stat origin/main...HEAD` shows only `docs/quality/qa/**` and `docs/handoffs/BRIEF-138.md`. |
| 5 | The stack starts and the run ends | the run used **only its own copies** of Postgres and Redis (§6 *Isolation*) — proven by the checks listed there; the shared containers (5432, 6379), their data and the dev ports (3010, 3011) were never used, written or flushed, so other briefs and the main dev stack keep running; both QA containers are removed at teardown. |

## 4. Code map
| File | Owns |
|---|---|
| `docs/quality/qa/QA-BRIEF-138-expenses-pnl.md` (new) | the report (AC 1–3) |
| `docs/handoffs/BRIEF-138.md` (new) | handoff |
| `.field-kit/proof/qa/` (gitignored) | screenshots, throwaway Playwright / curl scripts, raw API outputs (`calls.log`) |

Nothing under `app/**`, `infra/**`, `.github/**` or `docs/features/**` changes.

## Read list
| File | Section / rows | Why |
|---|---|---|
| `docs/features/expenses-pnl/requirements.md` | Flow, R1–R3, R5, I-1 | expected behaviour |
| `docs/features/expenses-pnl/design.md` | *Decisions* (F2–F6, Loss row, P&L counting rules, *Periods*, *Category delete*), *Contracts* P2 + additions PS2–PS8 | rules and error codes |
| `docs/features/expenses-pnl/ui.md` | *Screen × State matrix*, *Action table*, *Behaviour decisions*, *Design gaps* PG4–PG9 | expected screens and copy |
| `docs/briefs/BRIEF-122-finance-expenses.md` · `BRIEF-131-finance-pnl-core.md` | §9 Pre-decided | API rules, buckets, loss, periods |
| `docs/briefs/BRIEF-134-finance-expenses-web.md` · `BRIEF-135-finance-pnl-web.md` | §8 / §9 Pre-decided | screen rules |
| `docs/briefs/BRIEF-127-purchasing-qa-pass.md` §6 · `docs/quality/qa/QA-BRIEF-127-purchasing.md` | *Isolation*, stack, report shape | the pattern this run repeats |

## 5. Gates
No build gates: nothing compiles changes. Before handoff:
```bash
git diff --stat origin/main...HEAD
```
It must list only the AC 4 paths. CI runs on the branch as usual.

## 6. QA plan — cases  *(runproof)*
**Isolation — this brief's own copies of the database and Redis**, so the main dev stack and every other brief keep working while this runs:

| Thing | Value |
|---|---|
| Postgres | container `bar-qa-138-pg` (`postgres:16-alpine`), host port **55138**, user / password `bar` / `bar`, DB `bar_qa_138` — a fresh copy of the schema built by `migration:run` (no data copied from the dev DB, so every expected number below starts from zero) |
| Redis | container `bar-qa-138-redis` (`redis:7-alpine`), host port **56138** |
| API | port **3381** |
| Web | port **3380** |

**Stack** (the worktree needs `app/backend/.env`, gitignored — copy it from the main checkout; shell variables win over `--env-file`):
```bash
docker run -d --name bar-qa-138-pg -e POSTGRES_USER=bar -e POSTGRES_PASSWORD=bar -e POSTGRES_DB=bar_qa_138 -p 55138:5432 postgres:16-alpine
docker run -d --name bar-qa-138-redis -p 56138:6379 redis:7-alpine
export PGHOST=localhost PGPORT=55138 PGUSER=bar PGPASSWORD=bar PGDATABASE=bar_qa_138 REDIS_URL=redis://localhost:56138 PORT=3381 FRONTEND_URL=http://localhost:3380 DEMO_LOGIN_ENABLED=true
pnpm install --frozen-lockfile
pnpm --filter @bar/contracts build
pnpm --filter @bar/backend migration:run
pnpm --filter @bar/backend seed:venue
pnpm --filter @bar/backend seed:menu
pnpm --filter @bar/backend start:dev        # :3381, poll GET http://localhost:3381/api/health
NEXT_PUBLIC_API_MOCKING=disabled NEXT_PUBLIC_API_URL=http://localhost:3381/api pnpm --filter @bar/frontend exec next dev -p 3380
```
- Each command runs in a shell with the `export` line.
- **Prove the isolation before P0** and record each output in the handoff: `docker ps --filter name=bar-qa-138` (both containers) · `docker exec bar-qa-138-pg psql -U bar -d bar_qa_138 -c 'select count(*) from expense_category'` → 7 (all `psql` in this run goes through `docker exec bar-qa-138-pg psql -U bar -d bar_qa_138`) · after P3 `docker exec bar-qa-138-redis redis-cli dbsize` (record it; if 0, record `redis-cli info stats` `total_commands_processed` before and after one API call — it must rise) · `curl -s localhost:3381/api/health` → `{"status":"ok","db":"up"}` · the browser network log of the run shows no request to `:3011` (the web's `next.config.ts` rewrites point at the shared dev API; the client must use `NEXT_PUBLIC_API_URL`).
- Never point a command at 5432, 6379, 3010 or 3011; never `flushdb` / `flushall`, `dropdb` or `docker compose down` against shared services.
- Log in with `POST http://localhost:3381/api/auth/demo-login {"role":"owner"|"manager"|"staff"}` — login sets cookies (no token in the body), so keep **one curl cookie jar per role** (`-c /tmp/qa138-owner` …); browse `http://localhost:3380` (not `127.0.0.1` — CORS matches `FRONTEND_URL` exactly).
- **Ids.** Variant and seat ids come from `psql` (as BRIEF-087 §7): `select v.id from menu_item_variant v join menu_item i on i.id = v.menu_item_id where i.name = '<item>' and v.name = 'ปกติ'` · `select id from table_seat where label = 'T1'`. Order lines are told apart by `lineNo` in the order response (L1 … L7 = lineNo 1 … 7 of order A; L8 = order B's line).
- **Dates.** T = today's **business date** (Bangkok, cut-off 06:00 — `seed:venue`); M = T's month; M−1 = the month before; d = T's day of month. Run between 06:00 and 23:30 Bangkok so every row lands on T.

**Order of work.** Phase 1 (P0–P12 + C-14) builds the dataset and reads the P&L; nothing else touches it. Phase 2 (cases marked *phase 2*) runs afterwards and changes data (deletes, ends, changes), so its checks come after phase 1's numbers are recorded.

**Dataset (phase 1)** — in this order. "(API)" values are checked with curl; the raw line goes to the report.

| # | Action (role) | Expected state |
|---|---|---|
| P0 | Demo-login Owner, Manager, Staff once each; Owner `PUT /api/me/pin {"pin":"1234"}` | 200s; Owner can later approve deletes with `1234` |
| P1 | Owner, `POST /api/inventory/items` (optional `Idempotency-Key: <uuid>`): **Gin** `{"name":"Gin","category":"A","unit":"ml","containerName":"ขวด","containerSize":"700","lowStockThreshold":"700","auto86Enabled":true,"purchaseUnit":null,"unitsPerPurchase":null,"openingQty":"7000","openingUnitCost":"1.0000"}` · **Tonic** `{"name":"Tonic","category":"B","unit":"ml","containerName":null,"containerSize":null,"lowStockThreshold":"100","auto86Enabled":false,"purchaseUnit":null,"unitsPerPurchase":null}` (no opening: an opening needs a cost, `stock.ts:73-76`), then `POST /api/inventory/items/<Tonic>/adjustments {"direction":"in","qty":"1000","reason":"other","note":"opening","clientKey":"<uuid>"}` | (API) Gin `quantityOnHand "7000.000"`, `averageCost "1.0000"` · Tonic `"1000.000"`, `averageCost null` (an adjustment never sets the average) |
| P2 | Recipes `PUT /api/menu/variants/<variant>/ingredients`: ช้างดราฟต์ ปกติ `{"lines":[{"inventoryItemId":"<Gin>","quantity":"50"}]}` · สิงห์ดราฟต์ ปกติ `{"lines":[{"inventoryItemId":"<Tonic>","quantity":"100"}]}` | 200 each (category B deducts too — only C is skipped, `stock-deduction.service.ts:86`) |
| P3 | Open a visit on seat T1 (`POST /api/visits {"tableSeatId":"<T1>"}`); **order A** `POST /api/visits/<visit>/orders {"items":[{"variantId":"<ช้าง>","quantity":1} ×4, {"variantId":"<สิงห์>","quantity":1}, {"variantId":"<ถั่ว>","quantity":1}, {"variantId":"<ค่าเปิดขวด>","quantity":1}]}` (lines are not merged); accept **the bar ticket** (L1–L6) with `POST /api/tickets/<id>/accept` — the charge ticket (L7) is born `sent`, accepting it is a 409, so leave it (kitchen display is off in `seed:venue`) | 201 · (API) Gin `"6800.000"`, Tonic `"900.000"` |
| P4 | Comp L2 (`POST /api/order-items/:id/comp {"reason":"special_service"}`) · void L3 (`…/void {"reason":"wrong_order"}`) | 200 each · Gin `"6800.000"` (comp keeps the usage; a void after accept writes waste and leaves stock) |
| P5 | **Order B**: ช้างดราฟต์ ×1 (L8); void it while its ticket is still `pending` | Gin `"6800.000"` (−50 then +50) |
| P6 | `POST /api/inventory/items/<Gin>/adjustments {"direction":"out","qty":"100","reason":"spill","clientKey":"<uuid>"}` then `{"direction":"in","qty":"40","reason":"other","note":"พบเพิ่ม","clientKey":"<new uuid>"}` (rows `adjustment`, reference `manual`, cost = average, business date T) | Gin `"6740.000"` |
| P7 | Owner, ค่าใช้จ่าย: บันทึกค่าใช้จ่าย **ค่าน้ำค่าไฟ ฿2,800.00**, date **T**, note "ค่าน้ำ" | Toast "บันทึกแล้ว · ค่าน้ำ ฿2,800.00"; row on month M |
| P8 | Owner, ค่าใช้จ่ายประจำ: เพิ่ม **ค่าเช่า ฿25,000.00**, หมวด ค่าเช่า, เริ่ม **M** | row "ใช้อยู่" (or "เริ่มเดือนหน้า" only if T is before M's 1st — never) |
| P9 | `psql`: a template that started last month (the API refuses past months — R1): `insert into recurring_expense (category_id, name, amount, active_from) values ((select id from expense_category where name='อื่นๆ'), 'ค่าอินเทอร์เน็ต', 890.00, '<1st of M−1>')` · and a manual expense last month: `POST /api/expenses {"categoryId":"<อื่นๆ>","amount":"1500.00","incurredOn":"<1st of M−1>","note":"ค่าซ่อมประตู"}` (`categoryId` from `GET /api/expense-categories`) | `GET /api/expenses?month=<M−1>` → the ฿1,500.00 manual row + ค่าอินเทอร์เน็ต ฿890.00 dated the 1st |
| P10 | `GET /api/pnl?period=day&date=T` | (API) `revenue "760.00"` · `costSold "100.00"` · `comps "50.00"` · `waste "50.00"` · `loss "100.00"` · `grossProfit "460.00"` · no `netProfit` key · `expenses.total "2800.00"` (no recurring on a day) · `buckets` sold 5 · comp 1 · waste 1 · returned 1 · `linesWithoutCost 1` (L5: Tonic has no cost) · `otherIncome.total "0.00"` |
| P11 | `GET /api/pnl?period=month&date=<1st of M>` | (API) the P10 figures for revenue … grossProfit · `expenses.total "28690.00"`, `byCategory` = ค่าเช่า 25,000.00 · ค่าน้ำค่าไฟ 2,800.00 · อื่นๆ 890.00 (amount desc) · `netProfit "-28230.00"` · `partial true` · `previous` = M−1 days 1…d: revenue `"0.00"`, `expenses.total "2390.00"` (manual 1,500.00 dated the 1st + ค่าอินเทอร์เน็ต's whole 890.00 — BRIEF-131 O-7), `netProfit "-2390.00"` |
| P12 | `GET /api/pnl/items?period=month&date=<1st of M>` | (API) rows in this order: ช้างดราฟต์ (qty 2, revenue "240.00", cost "100.00", profit "140.00", marginPct "58.3", costPerUnit "50.00", hasRecipe true) · สิงห์ดราฟต์ (qty 1, "140.00", cost "0.00", profit "140.00", "100.0", "0.00", hasRecipe true — null cost counts 0, BRIEF-131 P-2) · ถั่วทอดสมุนไพร (qty 1, "80.00", cost / profit / marginPct / costPerUnit null, hasRecipe false); ค่าเปิดขวด not listed (charge, O-2) |

Where P10–P12 come from: revenue = sold lines L1, L4 (2 × 120.00) + L5 140.00 + L6 80.00 + L7 300.00 (charge counts, O-2) · cost sold = L1 + L4 at 50 ml × 1.0000 · comps = L2 · waste = L3 · returned = L8 · loss = the −100 adjustment only (the +40 is ignored, O-5) · expenses per BRIEF-122 P-4 rules and BRIEF-131 O-7. If d is past M−1's last day, `previous` ends on that last day.

**Cases** (each also checks its screen copy against the board and `ui.md`):

| ID | Area | Check | Expected source |
|---|---|---|---|
| C-01 | Permissions | Manager and Staff: no "กำไรขาดทุน · ค่าใช้จ่าย" button on รายงาน; every `/pos/reports/pnl/**` URL → "ไม่มีสิทธิ์"; every finance / pnl API route → 403 · Owner: all five pages | BRIEF-122 AC 2, 16 · BRIEF-134 P-7, P-8 |
| C-02 | P&L screen, month | `/pos/reports/pnl` shows the P11 figures: hero กำไรสุทธิ ฿−28,230 vs "พ.ย. 1–d"-style span of M−1; cards (no satang); statement groups; buckets 5 / 1 / 1 / 1; loss ฿100.00 + link to `/pos/stock/loss`; the "เดือนนี้ยังไม่สิ้นสุด" badge, note and Alert | BRIEF-135 AC 1–2, P-9, P-10 |
| C-03 | P&L screen, day / year | วัน: hero กำไรขั้นต้น ฿460, no กำไรสุทธิ row, "เทียบกับ … ถึง <now>" · ปี: 12 bars, M dashed, months after M empty, no recurring in them | BRIEF-135 AC 2, BRIEF-131 P-9 |
| C-04 | No-recipe warning | the month view shows "1 รายการไม่มีต้นทุน — ต้นทุนขายอาจต่ำกว่าจริง" with "ดูกำไรต่อเมนู ›" (from L5) · note in the report: ถั่วทอดสมุนไพร (no recipe at all) does **not** add to the count — expected per BRIEF-131 P-2 (`linesWithoutCost` = null-snapshot lines) | BRIEF-135 P-9 |
| C-05 | กำไรต่อเมนู | the P12 rows on screen; chips ทั้งหมด 3 · มีสูตร 2 · ไม่มีสูตร 1; margin % sort; "—" cells on ถั่วทอดสมุนไพร | BRIEF-135 AC 6, P-5 |
| C-06 | Expenses list | month M: 3 rows (manual ฿2,800.00 · ค่าเช่า ฿25,000.00 · ค่าอินเทอร์เน็ต ฿890.00), total ฿28,690.00, chips ทั้งหมด 3 · บันทึกเอง 1 · ประจำ 2 · ใบรับของ 0 · อีเวนต์ 0 · ค่าแรง 0 (all five sources always show, `SourceChips.tsx:16-19`); month M−1: 2 rows, ฿2,390.00 · the expense dialog refuses amount 0 and a missing category with no request | BRIEF-134 AC 1–3 |
| C-07 | Edit expense *(phase 2)* | edit the ฿2,800.00 row to ฿3,000.00 → list and `GET /api/pnl?period=day&date=T` `expenses.total "3000.00"` | BRIEF-134 AC 4 · BRIEF-122 AC 6 |
| C-08 | Delete expense *(phase 2)* | delete the ฿1,500.00 M−1 row: PIN `0000` → "PIN ไม่ถูกต้อง — ลองอีกครั้ง" (422 `PIN_INVALID`), `1234` → gone; `audit_log` row `entity 'expense'`, action `UPDATE`, and `select changed_fields->'approved_by'->>'to' from audit_log where entity = 'expense'` = the Owner's id (no `approved_by` column — it lives in `changed_fields`) · the P11 `previous.expenses.total` drops to `"890.00"` | BRIEF-122 AC 10–11 |
| C-09 | Recurring change / end *(phase 2)* | เปลี่ยนจำนวน is UI only (`end` then `POST`; there is no PATCH on templates) — ค่าเช่า → ฿27,000.00: old row "สิ้นสุดแล้ว" until the end of M, new row "เริ่มเดือนหน้า" from M+1 · month M P&L still counts ฿25,000.00 · end ค่าอินเทอร์เน็ต: dialog text "นับถึง <M> แล้วหยุด", badge "สิ้นสุดแล้ว", M still counts ฿890.00 | BRIEF-134 P-5, P-9 · BRIEF-122 P-4 |
| C-10 | Categories + delete *(phase 2)* | add **ทดสอบQA**, record ฿500.00 in it (date T) and a template ฿300.00 from M+1; ลบหมวด lists both, PIN `1234` → category gone from pickers, the expense shows "ทดสอบQA (ลบแล้ว)" and still counts in month M (`byCategory` entry `deleted true`), the M+1 template gets `active_until` = T, **before** its `active_from` (expected — a category delete ends every open template, so this one never counts; `psql` both template rows) · the system category วัตถุดิบไม่นับสต็อก has no menu; `PATCH` / `DELETE` on it → 409 `SYSTEM_CATEGORY` | R5 · BRIEF-122 AC 5, 15 · BRIEF-134 AC 8–9 |
| C-11 | Past-month template refused | `POST /api/recurring-expenses` with `firstMonth` = M−1 → 400 | R1 · BRIEF-122 AC 12 |
| C-12 | Sizes | 1024: P&L cards 2×2, statement fits · 390: sub-nav Select, P&L list with Δ % under amounts, expense add as a bottom sheet, items table readable | BRIEF-134 AC 11 · BRIEF-135 AC 5 |
| C-13 | Navigation | the sub-nav keeps the month between expense pages and `?period&date` between P&L and กำไรต่อเมนู; the entry button opens P&L | BRIEF-134 P-2 · BRIEF-135 P-8 |
| C-14 | Cross-check | after P12, before phase 2: the P&L month `costSold + comps + waste` = Σ(−delta × unit_cost) of the `usage`, `waste` **and `cancel`** rows of L1–L8 in `inventory_transaction` (`psql`) = 200.00 (L8's usage −50 and cancel +50 net to 0; usage + waste alone give 250.00); `loss` = −(−100 × 1.0000) = 100.00 | I-1, F2, F3 |

## 7. Run proof  *(runproof)*
The QA run **is** the run proof.
- **Handoff:** stack start commands, the health response, the DB name, the four isolation outputs, the exact Playwright / curl commands used (paths under `.field-kit/proof/qa/`).
- **Report:** for every API-checked value, the raw response line.
- **Teardown:** stop the API and web servers by PID, then `docker rm -f bar-qa-138-pg bar-qa-138-redis`; record `docker ps --filter name=bar-qa-138` → empty.

## 8. Rules for the tester
- Never edit `app/**`, tests, specs, rules or briefs. If a case seems to need a code change to run, mark it BLOCKED and say why. Data changes on the throwaway DB through the app, its API or `psql` (P9, C-08, C-10 checks) are fine.
- A FAIL needs a reproduction from a clean dataset (a fresh DB `bar_qa_138_repro` in the same container, or minimal steps) before it goes in *Findings*.
- An expected number in §6 that the code shows to be wrong by design (not a bug) is reported as **SPEC** with the evidence — not as FAIL.
- Do not log defects yourself. *Findings* is the input; Cowork turns them into `DEFECT-###` files at audit.
- **Time box:** 4 hours of work. Then stop, report what ran and list the rest as BLOCKED (time).
- **2-attempt rule:** setup failing twice (stack, seed, login) → stop and report.

## 9. Guard  *(not switched on — no protected file, no Pre-decided item)*

## 10. Dry Run — walk the build steps (before Ready)
Walked by a fresh agent (general-purpose, sonnet) with only Rev 1 and the repo at `origin/main` `0657a6e`, 2026-12-13. **Every §6 number recomputed from the code:** P3–P6 stock (7000 → 6800 → 6740; Tonic 900); P10 revenue 760.00 (`pnl.sql.ts:14`), cost sold 100.00, comps 50.00, waste 50.00, loss 100.00 (+40 ignored, `stock-cost.sql.ts:63-66`), gross 460.00, buckets 5 / 1 / 1 / 1, `linesWithoutCost` 1, no `netProfit` on a day (`pnl-figures.ts:41`), day expenses 2,800.00 (`pnl.service.ts:96-98`); P11 28,690.00, `byCategory` order, net −28,230.00, previous 2,390.00 / −2,390.00 (`pnl-period.ts:33-40`); P12 rows and the ช-before-ส tie order (`pnl-items.ts:41-47`); C-09 / C-10 / C-11 effects.

| Step | Walked | Closed by |
|---|---|---|
| 1 | `PGUSER` / `PGPASSWORD` not exported; login is cookie-based; `next.config.ts` rewrites to `:3011`; Redis `dbsize` after login unconfirmed | §6 export line, cookie jars, `:3011` network check, Redis check after P3 |
| 2 | Tonic with an opening but no cost is refused (`stock.ts:73-76`); "ภาชนะ off" has no field; full item / recipe / adjustment / order bodies; the charge ticket is born `sent` (accept → 409); "Visit T1" clashed with T; lines by `lineNo`; ids from `psql` | P1, P2, P3, P6, §6 *Ids* |
| 3 | C-06 chips show all five sources; C-08 `approved_by` lives in `changed_fields` | C-06, C-08 |
| 4 | C-09 change is UI only (no PATCH); C-10 the M+1 template gets an inverted range | C-09, C-10 |
| 5 | C-14 sum is 200.00 only with `cancel` rows (250.00 without); P7 Toast copy | C-14, P7 |

`Reviewed: subagent · general-purpose (sonnet) · BR gaps 14 closed · 2026-12-13`.

## 11. Build steps
| # | Step | Done when |
|---|---|---|
| 1 | Start the stack on `bar_qa_138`, prove isolation | four outputs recorded |
| 2 | Phase 1: P0–P12 + C-14 | every row has a result and evidence |
| 3 | Phase 1 screen cases C-01 … C-06, C-11 … C-13 | every case has a result |
| 4 | Phase 2: C-07 … C-10 | every case has a result |
| 5 | Write the report and *Findings*; repro each FAIL on a clean DB | AC 1–3 |
| 6 | Teardown, `git diff --stat`, handoff | AC 4, AC 5 |

## Changelog
| Rev | Date | Change |
|---|---|---|
| 1 | 2026-12-13 | Initial draft (Cowork); Dry Run (fresh agent, 14 gaps, all numbers recomputed) closed. Field in session: "time for QA … draft brief for executor as QA to test expense p&l" · "make executor duplicate db and redis for its own brief so that main work can continue" → own Postgres + Redis containers and ports (§6 *Isolation*, AC 5). |
| 1 | 2026-12-13 | **Ready** — Field, in session, 2026-12-13 19:53 |
