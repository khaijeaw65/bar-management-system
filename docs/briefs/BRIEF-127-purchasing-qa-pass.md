# BRIEF-127 — QA pass: test the whole purchasing module end to end on a live stack, as a tester, and report what breaks (no code changes)

| | |
|---|---|
| **Owner** | Field · **Implementer** kj (Claude Code) · **Auditor** Cowork |
| **Type** | Chore (QA) |
| **Link** | `Feature: purchasing` → [requirements](../features/purchasing/requirements.md) R1–R8, I-1 · [design](../features/purchasing/design.md) (P1–P3, X3 / DR-054, X4, PS1–PS3, Q1, *Slices* ①–⑧ all built) · [ui](../features/purchasing/ui.md) CD-18 · DEFECT-018 |
| **Status** | Ready · **Revision** 3 |
| **Depends on** | BRIEF-091, 098, 104, 107, 110, 113 — all merged (`origin/main` `eefea4d` or later) |
| **Sections on** | `runproof` |
| **UI** | none (tests existing screens; builds none) |
| **Run with** | build: strongest / high · audit: standard / high |
| **Flags** | none |

## 1. Goal
Each purchasing slice was tested on its own, mostly on MSW mocks. This brief tests them **together, on the real API and database**, the way a bar uses them over a week:
- set up suppliers and stock;
- see what to order and make POs in one tap;
- edit, send (copy) and undo a PO;
- receive a short, more expensive delivery with a photo;
- receive an over-delivery;
- buy at Makro without a PO;
- track who is owed what, mark paid, and cancel wrong receipts.

The deliverable is a QA report: every case with its expected result (and where that expectation comes from), the actual result and evidence. Every failure is written up so it can become a defect. **No app code, test or spec changes.** A bug is reported, never fixed. Format and rules follow BRIEF-118 (stock QA), which passed this way.

## 2. Scope
**In:**
- web POS — สต็อก › จัดซื้อ: ต้องสั่ง, ใบสั่งซื้อ (list, editor, send sheet), รับของ, ซื้อหน้าร้าน, รับของ / ใบเสร็จ (filters, mark paid, cancel), ผู้ขาย; the stock list and history as far as purchasing changes them;
- the API under `/api/purchasing/*`, plus `/api/inventory/items` and the history endpoint for cross-checks.

Roles: Owner, Manager, Staff (demo logins). Sizes: 1280 and 1024; 390 for the screens the board draws on a phone (send sheet, receive, cash buy, reorder).

**Out:** LINE OA send · P&L / expenses (CD-22) · load / performance · security beyond the role checks below · the mobile app · fixing anything.

## 3. Acceptance Criteria
| AC | When | Then |
|---|---|---|
| 1 | The QA run finishes | `docs/quality/qa/QA-BRIEF-127-purchasing.md` exists. It lists every row of §6 with **ID · steps · expected (with its source) · actual · PASS / FAIL / BLOCKED · evidence**, plus a summary count, in the shape of `docs/quality/qa/QA-BRIEF-118-stock.md`. |
| 2 | A case fails | A *Findings* entry with: severity (S1 wrong stock / money / data · S2 flow blocked or wrong state · S3 UI, copy or layout), exact repro steps from a clean dataset, expected vs actual, evidence (screenshot path and / or API request + raw response), suspected area (file or endpoint, optional). |
| 3 | A case cannot run (missing env, crash) | BLOCKED with the reason; never PASS. |
| 4 | The run ends | `git diff --stat origin/main...HEAD` shows only `docs/quality/qa/**` and `docs/handoffs/BRIEF-127.md`. |
| 5 | The stack starts and the run ends | only this run's own Postgres and Redis containers and ports were used (§6 *Isolation*), proven by the checks listed there; the shared containers (5432, 6379) and dev ports (3010, 3011) were never used or flushed; both QA containers removed at teardown. |

## 4. Code map
| File | Owns |
|---|---|
| `docs/quality/qa/QA-BRIEF-127-purchasing.md` (new) | the report (AC 1–3) |
| `docs/handoffs/BRIEF-127.md` (new) | handoff |
| `.field-kit/proof/qa/` (gitignored) | screenshots, throwaway Playwright / curl scripts, raw API outputs (`calls.log`) |

Nothing under `app/**`, `infra/**`, `.github/**` or `docs/features/**` changes.

## Read list
| File | Section / rows | Why |
|---|---|---|
| `docs/features/purchasing/requirements.md` | Flow, R1–R8, I-1 | expected behaviour |
| `docs/features/purchasing/design.md` | Decisions (X3 / DR-054, X4, PS1–PS3, Q1), *Contracts* P2 (`:85-88`) | rules and error codes |
| `docs/features/purchasing/ui.md` | *Screen × State matrix*, *Action table*, *Behaviour decisions*, PG1–PG5 | expected screens and copy |
| `docs/briefs/BRIEF-107-purchasing-web.md` · `BRIEF-110-purchasing-units-base.md` · `BRIEF-113-purchasing-reorder.md` | §9 Pre-decided | exact screen rules, unit display, reorder maths |
| `docs/briefs/BRIEF-098-purchasing-receive.md` · `BRIEF-104-purchasing-receipts.md` | §9 Pre-decided | receive / cancel maths and errors |
| `docs/briefs/BRIEF-118-stock-qa-pass.md` · `docs/quality/qa/QA-BRIEF-118-stock.md` | §6 *Isolation* + stack commands · report shape | the pattern this run repeats |

## 5. Gates
No build gates: nothing compiles changes. Before handoff:
```bash
git diff --stat origin/main...HEAD
```
It must list only the AC 4 paths. CI runs on the branch as usual.

## 6. QA plan — cases  *(runproof)*
**Isolation** — as BRIEF-118 §6, with this run's own names:

| Thing | Value |
|---|---|
| Postgres | container `bar-qa-127-pg` (`postgres:16-alpine`), host port **55127**, user / password `bar` / `bar`, DB `bar_qa_127` |
| Redis | container `bar-qa-127-redis` (`redis:7-alpine`), host port **56127** |
| API | port **3271** |
| Web | port **3270** |

**Stack** (the worktree needs `app/backend/.env`, gitignored — copy it from the main checkout; shell variables win over `--env-file`):
```bash
docker run -d --name bar-qa-127-pg -e POSTGRES_USER=bar -e POSTGRES_PASSWORD=bar -e POSTGRES_DB=bar_qa_127 -p 55127:5432 postgres:16-alpine
docker run -d --name bar-qa-127-redis -p 56127:6379 redis:7-alpine
export PGHOST=localhost PGPORT=55127 PGDATABASE=bar_qa_127 REDIS_URL=redis://localhost:56127 PORT=3271 FRONTEND_URL=http://localhost:3270 DEMO_LOGIN_ENABLED=true
pnpm install --frozen-lockfile
pnpm --filter @bar/contracts build
pnpm --filter @bar/backend migration:run
pnpm --filter @bar/backend seed:venue
pnpm --filter @bar/backend seed:menu
pnpm --filter @bar/backend start:dev        # :3271, poll GET http://localhost:3271/api/health
NEXT_PUBLIC_API_MOCKING=disabled NEXT_PUBLIC_API_URL=http://localhost:3271/api pnpm --filter @bar/frontend exec next dev -p 3270
```
- Each command runs in a shell with the `export` line.
- **Prove the isolation before P0** and record each output in the handoff: `docker ps --filter name=bar-qa-127` (both containers) · `docker exec bar-qa-127-pg psql -U bar -d bar_qa_127 -c 'select count(*) from venue'` → 1 (all `psql` in this run goes through `docker exec bar-qa-127-pg psql -U bar -d bar_qa_127`; no host psql needed) · after the first demo login `docker exec bar-qa-127-redis redis-cli dbsize` > 0 · `curl -s localhost:3271/api/health` → db up.
- Never point a command at 5432, 6379, 3010 or 3011; never `flushdb` / `flushall`, `dropdb` or `docker compose down` against shared services.
- Log in with `POST http://localhost:3271/api/auth/demo-login {"role":"owner"|"manager"|"staff"}`; browse `http://localhost:3270` (not `127.0.0.1` — CORS matches `FRONTEND_URL` exactly).
- **Photo upload uses the real dev bucket** in `.env` (`S3_BUCKET=bar-app-dev`) — outside this run's isolation: record every key the run writes (`tmp/…`, `receipts/<id>/…`) in the handoff. The browser POSTs to S3 directly, so the bucket's CORS must allow `http://localhost:3270`; if the upload fails for CORS or missing keys, C-07 is BLOCKED (env), not FAIL.
- **Restock requests have no creating screen yet** (CD-19 / CD-28 not built). P1 inserts one row with `psql` — test data on the throwaway DB, allowed. Demo users exist only after their first demo login (`demo-user.service.ts:14-45`).
- **Known open defects:** DEFECT-019 / 020 / 021 (stock list at 1024 / 390, from QA-118) are not fixed yet. A stock-list layout failure in P15 or C-13 is reported as "known DEFECT-019/020/021", not a new finding.
- **PO numbers** come from a sequence that does not roll back: a failed and retried create skips a number. If that happens, record the numbers actually given and carry on — not a FAIL.

**Order of work.** Phase 1 (P0–P15 + C-17) runs first, on the P0 items only, with nothing else touching them. Phase 2 (the cases marked *phase 2*) runs afterwards on a separate item **Rum** (A, ml, ขวด 700, opening 0, threshold 1 ขวด, ลัง = 12 ขวด) and a separate supplier **ร้านทดสอบ** (credit 7), so a phase-2 cancel, archive or error never moves the phase-1 numbers. **Today** = the Bangkok calendar date of the run.

**Dataset (phase 1)** — in this order. Each step lists the state to check at that point. Values "(API)" are checked with curl and the raw line goes to the report.

| # | Action (role) | Expected state |
|---|---|---|
| P0 | Owner, stock editor: **Gin** (A, ml, ขวด 700, opening 1 ขวด, cost ฿700 / ขวด, เตือนที่ 1 ขวด, หน่วยซื้อ ลัง = 12 ขวด, auto-86 on) · **Jim Beam** (A, ml, ขวด 700, opening 0, เตือนที่ 1 ขวด, ลัง = 6 ขวด, auto-86 on) · **Soda** (B, turn the ภาชนะ toggle **off** — it defaults on — unit ชิ้น, opening 24, cost ฿10, เตือนที่ 12, หน่วยซื้อ แพ็ค = 6) · then in the menu editor create the recipe เนโกรนี ปกติ = Jim Beam 30 (the seed has no recipe) | (API) Gin `quantityOnHand "700.000"`, `averageCost "1.0000"`, `unitsPerPurchase "8400.000"` · Jim Beam `"0.000"`, `averageCost null`, `"4200.000"` · Soda `"24.000"`, `"10.0000"`, `"6.000"` · เนโกรนี หมด on the POS (Jim Beam 0, auto-86) |
| P1 | `POST /api/auth/demo-login {"role":"staff"}` once (creates the Staff user), then `psql`: `select user_id from staff_user_identity where provider='line' and external_id='U-demo-staff'` → `insert into restock_request (inventory_item_id, notes, status, created_by) values ('<Soda id>', 'เหลือแพ็คเดียว', 'pending', '<user_id>')` | one row; ต้องสั่ง will show it as "พนักงานแจ้ง" with the Staff display name ("Demo พนักงาน" or whatever `staff_user.display_name` holds) |
| P2 | Owner, ผู้ขาย: **เจริญผล ลิคเคอร์** (คุณเอ็ม, LINE @charoenphol-sales, credit 30) · **ช้างทอง ดิสทริบิวชั่น** (คุณนก, credit 0) · **แม็คโคร สาขาลาดพร้าว** (credit 0) | rows "เครดิต 30 วัน" / "เงินสด" / "เงินสด" (BRIEF-107 P-3) |
| P3 | Owner, ต้องสั่ง | three rows, all under "ยังไม่มีผู้ขายประจำ", unchecked: Gin ใกล้หมด, ระบบ "เตือนที่ 1 ขวด", suggested **1 ลัง**, ≈ ฿8,400.00 · Jim Beam หมด, suggested **1 ลัง**, ราคา "—" · Soda ปกติ, "พนักงานแจ้ง … เหลือแพ็คเดียว", suggested **1 แพ็ค**, ≈ ฿60.00 (BRIEF-113 P-3, P-8; DR-054) |
| P4 | Pick เจริญผล on Gin and Jim Beam, ช้างทอง on Soda | rows move into those groups, checked; button "สร้างใบสั่งซื้อ 2 ใบ" |
| P5 | Tap it | Toast "สร้างร่างใบสั่งซื้อ 2 ใบ" naming **PO-0001 เจริญผล ลิคเคอร์ · PO-0002 ช้างทอง ดิสทริบิวชั่น** (supplier-name order, `localeCompare 'th'`, `reorder.service.ts` `sortGroups`); ต้องสั่ง now empty (items on open POs are hidden) · (API) PO-0001 lines Gin `qtyPurchaseUnits "1.000"`, `expectedUnitCost "8400.00"`, `lineTotal "8400.00"` · Jim Beam `"1.000"`, `null`, `null`; PO-0002 Soda `"1.000"`, `"60.00"`, `"60.00"`; picking a supplier in P4 also saved it as the item's default (`PUT …/reorder/items/:id/supplier`) |
| P6 | PO-0001 editor: Gin qty 2, Jim Beam price 4,800.00 → บันทึก | (API) PATCH with the full `{ supplierId, note, lines }`; PO-0001 `expectedTotal "21600.00"`; "= 24 ขวด" and "= 6 ขวด" under the lines |
| P7 | ส่งใบสั่งซื้อ → คัดลอกข้อความ → Toast เลิกทำ → ส่งใบสั่งซื้อ → คัดลอก again | message has `• Gin — 2 ลัง (24 ขวด)` and `• Jim Beam — 1 ลัง (6 ขวด)` (DR-054); after เลิกทำ the badge is ร่าง; ends `sent` with `sentAt` |
| P8 | รับของ PO-0001 (prices here are **per purchase unit**; the line total is qty × price): Gin got **1** @ **8,640.00**, Jim Beam got 1 @ 4,800.00; ยังไม่จ่าย (due prefilled today + 30); photo (if S3) → บันทึกรับของ | Gin "ขาด 1 ลัง", "+฿240.00 จากราคาที่สั่ง"; after save the page lands on รับของ / ใบเสร็จ with the new row highlighted (BRIEF-107 P-9 — the BRIEF-110 audit's open risk) · (API) receipt total `"13440.00"`, PO-0001 `closed_short`; Gin on hand `"9100.000"`, average **`"1.0264"`** ((700 × 1.0000 + 8400 × 1.0286) ÷ 9100, X4 / `average-cost.ts`); Jim Beam `"4200.000"`, `"1.1429"`; เนโกรนี back on sale (availability is live from stock; the guest menu may need a reload) |
| P9 | รับของ PO-0002 (ช้างทอง, credit 0): Soda got **2** @ 66.00 per แพ็ค | "เกินที่สั่ง 1 แพ็ค" warning (PG2), still saves; payment defaults จ่ายแล้ว · โอน (BRIEF-107 P-8) · (API) line `overOrdered true`, `lineTotal "132.00"`; PO-0002 `received`; Soda `"36.000"`, `"10.3333"`; the Soda restock request `fulfilled` (`psql`) |
| P10 | ซื้อหน้าร้าน (here the price field is the **line total**): ร้าน แม็คโคร · Soda 1 แพ็ค ราคารวม 70.00 · ค่าใช้จ่าย "น้ำแข็ง 2 ถุง" 120.00 · จ่ายแล้ว เงินสด | Toast "บันทึกซื้อหน้าร้านแล้ว" · (API) total `"190.00"`, expense line `isExpense true`; Soda `"42.000"`, `"10.5238"` |
| P11 | รับของ / ใบเสร็จ | 3 rows, newest first: ซื้อหน้าร้าน (จ่ายแล้ว · เงินสด), PO-0002 (จ่ายแล้ว · โอน / PromptPay), PO-0001 (ค้างจ่าย, ครบกำหนด today + 30) · chips ทั้งหมด 3 · ค้างจ่าย 1 · เลยกำหนด 0 (`counts.all` also counts cancelled receipts later) |
| P12 | Mark PO-0001 paid with **yesterday's** date | (API) `paid true`, `paidAt` = the instant yesterday 12:00 Asia/Bangkok — the API returns it in UTC (`…T05:00:00.000Z`); compare the instant, not the string; row จ่ายแล้ว · โอน / PromptPay · yesterday |
| P13 | Cancel the PO-0002 receipt | blocked dialog "ยกเลิกใบรับ PO-0002 ไม่ได้" with the API message "มีใบรับที่ใหม่กว่าใช้รายการนี้แล้ว — ใช้การปรับสต็อกแทน" (409 `RECEIPT_CANCEL_BLOCKED`; the cash buy is later and holds Soda) (BRIEF-104, PS3) |
| P14 | Cancel the cash-buy receipt, then the PO-0002 receipt | both rows stay with ยกเลิก; (API) Soda `"36.000"` / `"10.3333"` after the first, `"24.000"` / `"10.0000"` after the second (inverse average, BRIEF-104 P-5 — exact here, no drift); PO-0002 back to `sent` |
| P15 | Stock list + history (`GET /api/inventory/transactions?itemId=<id>`) | Gin 1 ขวด → 13 ขวด; Gin `opening` +700, `purchase` +8,400 · Jim Beam `purchase` +4,200 (no opening row — opening 0) · Soda `opening` +24, `purchase` +12, +6, then −6, −12 (reason `receipt_cancel`) |

**Cases** (each also checks its screen copy against the board and `ui.md`):

| ID | Area | Check | Expected source |
|---|---|---|---|
| C-01 | Permissions | Staff: จัดซื้อ tab absent, every `/pos/stock/purchasing/*` URL → "ไม่มีสิทธิ์", every `/api/purchasing/*` → 403 · Manager: all screens work | R1, BRIEF-107 P-1, BRIEF-113 AC 6 |
| C-02 | Suppliers *(phase 2)* | duplicate name → inline "มีผู้ขายชื่อนี้แล้ว" (UI copy; the API message is "ชื่อผู้ขายนี้มีอยู่แล้ว", 409 `SUPPLIER_NAME_TAKEN`) · empty name → contract message · archive ร้านทดสอบ → gone from the list and every picker; old POs keep its name | BRIEF-107 P-3, PG3 |
| C-03 | PO editor *(phase 2, on Rum)* | client errors (no supplier, no line, qty 0) with no request · ลบร่าง → ยกเลิก · a `closed_short` / `cancelled` PO opens read-only · editing a sent PO keeps it sent | BRIEF-107 P-5 |
| C-04 | Send | share button only where `navigator.share` exists · `POST …/send` on a `closed_short` PO → 409 `PO_NOT_OPEN`; the screen shows "ใบสั่งซื้อนี้ปิดแล้ว" | BRIEF-107 P-6, PG1 |
| C-05 | Receive *(phase 2, on Rum)* | client errors (ใส่ราคา, เลือกวันที่, all 0) · the same `clientKey` POST twice → one receipt (API replay) · receive on a `received` PO → 409 `PO_NOT_OPEN` · navigation after save (P8) | BRIEF-107 P-8, P-9, BRIEF-098 |
| C-06 | Units (DR-054) | Gin / Jim Beam / Soda: meta "ลัง = 12 ขวด", "ลัง = 6 ขวด", "แพ็ค = 6 ชิ้น"; PO message and effect lines in containers; on-hand in base units (P0–P10) · an item with a container but no purchase unit (Rum before setting one, *phase 2*): qty counts containers | DR-054, BRIEF-110 P-1 … P-4 |
| C-07 | Photo | upload → thumbnail → `photoUrl` on the receipt (API) · a non-image file → error state, save without photo | BRIEF-107 P-10; BLOCKED (env) when S3 keys or bucket CORS do not allow the upload (§6) |
| C-08 | Overdue *(phase 2)* | Rum received from ร้านทดสอบ via the API with `paid false`, `dueDate` = 3 days ago → row "เลยกำหนด 3 วัน" (danger); chip เลยกำหนด 1 and `counts.overdue 1` (API) | BRIEF-104, BRIEF-107 P-11 |
| C-09 | Mark paid | a future date cannot be picked; `POST …/mark-paid {"paidAt": <tomorrow>}` → 400; mark paid on a cancelled receipt → 409 `CONFLICT` "ใบรับนี้ยกเลิกแล้ว"; on an already-paid receipt → 200, no change | BRIEF-104 |
| C-10 | Cancel | P13 / P14 · cancelled rows show under ทั้งหมด only (the `paid` filters leave them out) | BRIEF-104, PS3, PG4 |
| C-11 | Reorder *(phase 2)* | `POST /purchasing/reorder/po` without `Idempotency-Key` → 400 "ต้องมี Idempotency-Key"; the same UUID key twice → same body, no new PO; same key, other body → 409 `IDEMPOTENCY_KEY_REUSED` · `PUT …/supplier` to the archived ร้านทดสอบ → 400 · a category C item with an open request shows "—" and no badge | BRIEF-113 P-4, P-5, P-8 |
| C-12 | Reorder after receive | after P8–P10, ต้องสั่ง lists nothing for Gin / Jim Beam / Soda (above the warning level or on an open PO) | BRIEF-113 P-2 |
| C-13 | Sizes | 1024: PO list, editor, receipts, suppliers, reorder fit (names truncate) · stock list at 1024 / 390 → known DEFECT-019/020/021 · 390: send sheet bottom sheet, receive and cash buy one column, reorder cards — and the sticky footer never covers a field you must fill (scroll to the end) | BRIEF-107 P-13, BRIEF-113 AC 11, BRIEF-107 audit Outside #2 |
| C-14 | Stock-driven 86 | P0 เนโกรนี หมด → after P8 back on sale on POS and guest menu; a manual 86 on another item stays | ui.md *Behaviour decisions*, stock L2 / L4 |
| C-15 | Money and dates | every ฿ amount with two decimals and separators; dates as "12 ธ.ค."; due date = receive date + credit days in Bangkok time | BRIEF-107 P-7, P-8 |
| C-16 | Unsend / reopen | after P14, PO-0002 shows ส่งแล้ว again and can be received again *(phase 2: receive it 1 แพ็ค, then cancel that receipt to restore P14's numbers)* | PS3 |
| C-17 | Cross-check | after P15, before phase 2: on-hand = sum of history deltas — Gin 700 + 8,400 = 9,100 · Jim Beam 0 + 4,200 = 4,200 · Soda 24 + 12 + 6 − 6 − 12 = 24 | I-1, design P1 ledger |

## 7. Run proof  *(runproof)*
The QA run **is** the run proof.
- **Handoff:** stack start commands, the health response, the DB name, the isolation outputs, and the exact Playwright / curl commands used (paths under `.field-kit/proof/qa/`).
- **Report:** for every API-checked value, the raw response line.
- **Teardown:** stop the API and web servers by PID, then `docker rm -f bar-qa-127-pg bar-qa-127-redis`; record `docker ps --filter name=bar-qa-127` → empty.

## 8. Rules for the tester
- Never edit `app/**`, tests, specs, rules or briefs. If a case seems to need a code change to run, mark it BLOCKED and say why. Data changes on the throwaway DB through the app, its API or `psql` (P1) are fine.
- A FAIL needs a reproduction from a clean dataset (fresh DB `bar_qa_127_repro` in the same container, or minimal steps) before it goes in *Findings*.
- An expected number in §6 that the code shows to be wrong by design (not a bug) is reported as **SPEC** with the evidence — not as FAIL.
- Do not log defects yourself. *Findings* is the input; Cowork turns them into `DEFECT-###` files at audit.
- **Time box:** 4 hours of work. Then stop, report what ran and list the rest as BLOCKED (time).
- **2-attempt rule:** setup failing twice (stack, seed, login) → stop and report.

## 9. Guard  *(not switched on — no protected file, no Pre-decided item)*

## 10. Dry Run — walk the build steps (before Ready)
Walked by a fresh agent (general-purpose, sonnet) with only Rev 1 and the repo at `origin/main` `cef6892`, 2026-12-12. **Every §6 number recomputed from the code** (node for the decimals and the Thai sort): reorder suggestions 1 / 1 / 1 and prices 8,400.00 / — / 60.00 (`reorder-math.ts:41-52`, `money.ts`); PO-0001 = เจริญผล under ICU `localeCompare 'th'`; PO message "(24 ขวด)" / "(6 ขวด)" (`po-message.ts:33-43`); Gin 1.0286 → average 1.0264; Jim Beam 1.1429; Soda 10.3333 → 10.5238 → 10.3333 → 10.0000 exactly (`average-cost.ts`); `closed_short` / `received`; restock request `fulfilled` (`stock-receive.service.ts:76`); blocked cancel (`receipt.sql.ts:36-46`); PO back to `sent`; C-17 sums.

| Step | Walked | Closed by |
|---|---|---|
| 1 | stack lacked install + contracts build; host `psql` assumed; S3 is the real dev bucket (CORS, shared keys) | §6 stack lines, `docker exec` psql, S3 rule |
| 2 | Staff user missing for P1 FK; Soda container toggle defaults on; no seed recipe on เนโกรนี; field names `expectedUnitCost` / `lineTotal`; receive price per unit vs cash-buy total; `paidAt` returned in UTC; history includes `opening` rows; PO number gaps on retry | P0, P1, P5, P8, P10, P12, P15, §6 notes |
| 3 | UI vs API copy for duplicate supplier; mark-paid / reorder error texts; stock list 1024 / 390 already known broken (DEFECT-019/020/021) | C-02, C-09, C-11, C-13 |
| 4–5 | number collision with an untracked `BRIEF-126-stock-list-defects.md` | renumbered to **BRIEF-127** (own ports 55127 / 56127 / 3271 / 3270) |

`Reviewed: subagent · general-purpose (sonnet) · BR gaps 16 closed · 2026-12-12`.

## 11. Build steps
| # | Step | Done when |
|---|---|---|
| 1 | Start the stack on `bar_qa_127`, prove isolation | four outputs recorded |
| 2 | Phase 1: P0–P15 + C-17 | every row has a result and evidence |
| 3 | Phase 2: the side checks on Rum / ร้านทดสอบ | every case has a result |
| 4 | Write the report and *Findings*; repro each FAIL on a clean DB | AC 1–3 |
| 5 | Teardown, `git diff --stat`, handoff | AC 4, AC 5 |

## Changelog
| Rev | Date | Change |
|---|---|---|
| 1 | 2026-12-12 | Initial draft (Cowork). Field in session: "gen brief for QA test for purchasing" — report + defects, no code fixes; journeys + edge cases. |
| 2 | 2026-12-12 | Dry Run (fresh agent, 16 gaps; all numbers recomputed) closed; renumbered 126 → 127 (collision with `BRIEF-126-stock-list-defects`), own ports 55127 / 56127 / 3271 / 3270. |
| 3 | 2026-12-12 | Ready — Field, in session ("Ready, Claude Code"); photo checks may write to the dev bucket `bar-app-dev` (keys recorded). |
