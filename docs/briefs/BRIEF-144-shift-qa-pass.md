# BRIEF-144 — QA pass: test the whole shift close end to end on its own live stack, as a tester, and report what breaks (no code changes)

| | |
|---|---|
| **Owner** | Field · **Implementer** kj (Claude Code) · **Auditor** Cowork |
| **Type** | Chore (QA) |
| **Link** | `Feature: shift-cash-close` → [requirements](../features/shift-cash-close/requirements.md) Flow 1–6, R1–R7, I-1, I-2 · [design](../features/shift-cash-close/design.md) (P1–P3, PS1–PS8, *Slices* S①–S④ all built) · [ui](../features/shift-cash-close/ui.md) CD-19 · DR-059 · DR-065 |
| **Status** | Ready · **Revision** 3 |
| **Depends on** | BRIEF-117 (S①), 128 (S②), 130 (S③), 133 (S④) — all merged (`origin/main` `66342e0` or later) |
| **Sections on** | `runproof` |
| **UI** | none (tests existing screens; builds none) |
| **Run with** | build: strongest / high · audit: standard / high |
| **Flags** | none |

## 1. Goal
Each shift slice was tested on its own, mostly on test clocks and MSW mocks. This brief tests them **together, on the real API, database and Redis**, the way a bar runs one night and the next morning:
- the manager opens the shift on the POS;
- the night takes cash, hand-confirmed transfers and a verified transfer; some tables stay open;
- at close the manager ticks the transfers, sends low-stock items to purchasing and closes;
- the next shift opens and picks up the money that came in after the close;
- the owner reads the closed summary in the back office and marks it reviewed.

The deliverable is a QA report: every case with its expected result (and where that expectation comes from), the actual result and evidence. Every failure is written up so it can become a defect. **No app code, test or spec changes.** A bug is reported, never fixed. Format and rules follow BRIEF-127 (purchasing QA), which passed this way.

**Own stack — mandatory.** The executor runs this QA on **its own Postgres and its own Redis containers, created for this brief only** (§6 *Isolation*). It never uses the shared dev containers (5432, 6379), the dev ports (3010, 3011), or any other brief's QA or e2e containers, databases or Redis; it never flushes, drops or restarts them. Every result comes from this brief's stack, and the isolation is proven before the first step (AC 5).

## 2. Scope
**In:**
- web POS — the กะ rail item and `/pos/shift` (open dialog, the 4-step close stepper ① money · ② hand-confirmed transfers · ③ low-stock checklist · ④ summary + close, confirm dialog, conflict and failure states);
- back office — รายงาน › ประวัติกะ (`/pos/reports/shifts`), the closed summary and the owner review (`/pos/reports/shifts/[id]`);
- the API under `/api/shifts/*`, plus `/api/venue`, `/api/inventory/items` and `/api/purchasing/reorder` for cross-checks.

Roles: Owner, Manager, Staff (demo logins). Sizes: 1280 and 1024; 390 for the screens the boards draw on a phone (open sheet, close stepper ① ② ④, confirm sheet, history, summary, review sheet).

**Out:** staff check-out at close (R8, staff-schedule) · the `shift_close_enabled` settings toggle (PG1, not built) · LINE / push · load / performance · security beyond the role checks below · the mobile app · fixing anything.

## 3. Acceptance Criteria
| AC | When | Then |
|---|---|---|
| 1 | The QA run finishes | `docs/quality/qa/QA-BRIEF-144-shift.md` exists. It lists every row of §6 with **ID · steps · expected (with its source) · actual · PASS / FAIL / BLOCKED / SPEC · evidence**, plus a summary count, in the shape of `docs/quality/qa/QA-BRIEF-127-purchasing.md`. |
| 2 | A case fails | A *Findings* entry with: severity (S1 wrong money / totals / data · S2 flow blocked or wrong state · S3 UI, copy or layout), exact repro steps from a clean dataset, expected vs actual, evidence (screenshot path and / or API request + raw response), suspected area (file or endpoint, optional). |
| 3 | A case cannot run (missing env, crash) | BLOCKED with the reason; never PASS. |
| 4 | The run ends | `git diff --stat origin/main...HEAD` shows only `docs/quality/qa/**` and `docs/handoffs/BRIEF-144.md`. |
| 5 | The stack starts and the run ends | only this brief's own Postgres and Redis containers and its own ports were used (§6 *Isolation*), proven by the four checks listed there and recorded in the handoff; the shared containers (5432, 6379), the dev ports (3010, 3011) and every other brief's containers were never used, flushed or restarted; both QA containers removed at teardown (`docker ps -a --filter name=bar-qa-144` → empty). |

## 4. Code map
| File | Owns |
|---|---|
| `docs/quality/qa/QA-BRIEF-144-shift.md` (new) | the report (AC 1–3) |
| `docs/handoffs/BRIEF-144.md` (new) | handoff |
| `.field-kit/proof/qa/` (gitignored) | screenshots, throwaway Playwright / curl scripts, cookie jars, raw API outputs (`calls.log`), server logs |

Nothing under `app/**`, `infra/**`, `.github/**`, `docs/features/**` or any test file changes.

## Read list
| File | Section / rows | Why |
|---|---|---|
| `docs/features/shift-cash-close/requirements.md` | Flow 1–6, R1–R7, I-1, I-2 | expected behaviour |
| `docs/features/shift-cash-close/design.md` | *Decisions* S1 S2 S4 S6 · *Contracts* P1–P3 · *Contract additions* PS1–PS8 · *Rules* | rules and error codes |
| `docs/features/shift-cash-close/ui.md` | *Screen × State matrix* · *Action table* · *Messages & strings* · *Behaviour decisions* · PG1–PG3 | expected screens and copy |
| `docs/briefs/BRIEF-117-shift-open-check-close-review.md` | §9 P-1 … P-10 (money rule P-3, writes P-5, deposits P-6) | exact money and lock rules |
| `docs/briefs/BRIEF-128-shift-restock-checklist.md` · `BRIEF-130-shift-pos-open-close.md` · `BRIEF-133-shift-back-office-review.md` | §3 ACs · §9 Pre-decided | screen rules, copy, DR-065 |
| `docs/decisions/DR-059-shift-payment-check-soft-delete.md` · `DR-065-shift-open-tab-count.md` | Option A · Locks | un-tick history, carried-tables count |
| `docs/briefs/BRIEF-127-purchasing-qa-pass.md` · `docs/quality/qa/QA-BRIEF-127-purchasing.md` | §6 *Isolation* + stack commands · report shape | the pattern this run repeats |
| `app/backend/test/checkout-deposit.e2e-spec.ts` | lines 619–664 | the row shapes for the C-08 deposit seed |

## 5. Gates
No build gates: nothing compiles changes. Before handoff:
```bash
git diff --stat origin/main...HEAD
```
It must list only the AC 4 paths. CI runs on the branch as usual.

## 6. QA plan — cases  *(runproof)*
**Isolation** — this brief's own names; nothing here is shared with another brief or with dev:

| Thing | Value |
|---|---|
| Postgres | container `bar-qa-144-pg` (`postgres:16-alpine`), host port **55144**, user / password `bar` / `bar`, DB `bar_qa_144` |
| Redis | container `bar-qa-144-redis` (`redis:7-alpine`), host port **56144** |
| API | port **3441** |
| Web | port **3440** |

Other QA runs in flight use their own numbers (BRIEF-138: 55138 / 56138 / 3381 / 3380 · BRIEF-139: 55139 / 56139 / 3391 / 3390; e2e Redis 6390–6433, e2e API 3100–3128) — none overlaps these.

**Stack** (the worktree needs `app/backend/.env`, gitignored — copy it from the main checkout; shell variables win over the file):
```bash
mkdir -p .field-kit/proof/qa
lsof -nP -iTCP:55144 -iTCP:56144 -iTCP:3440 -iTCP:3441 -sTCP:LISTEN   # must print nothing — if anything listens, stop (BLOCKED), never reuse it
docker rm -f bar-qa-144-pg bar-qa-144-redis 2>/dev/null
docker run -d --name bar-qa-144-pg -e POSTGRES_USER=bar -e POSTGRES_PASSWORD=bar -e POSTGRES_DB=bar_qa_144 -p 55144:5432 postgres:16-alpine
docker run -d --name bar-qa-144-redis -p 56144:6379 redis:7-alpine
until docker exec bar-qa-144-pg pg_isready -U bar -d bar_qa_144; do sleep 1; done
export PGHOST=localhost PGPORT=55144 PGDATABASE=bar_qa_144 PGUSER=bar PGPASSWORD=bar REDIS_URL=redis://localhost:56144 PORT=3441 FRONTEND_URL=http://localhost:3440 DEMO_LOGIN_ENABLED=true
pnpm install --frozen-lockfile
pnpm --filter @bar/contracts build
pnpm --filter @bar/backend migration:run
pnpm --filter @bar/backend seed:venue
pnpm --filter @bar/backend seed:menu
docker exec bar-qa-144-pg psql -U bar -d bar_qa_144 -c "UPDATE venue SET promptpay_id = '0812345678', promptpay_id_type = 'mobile'"
docker exec bar-qa-144-redis redis-cli dbsize          # record: before any login
pnpm --filter @bar/backend start:dev > .field-kit/proof/qa/api.log 2>&1 &
until curl -s localhost:3441/api/health | grep -q '"db":"up"'; do sleep 2; done
NEXT_PUBLIC_API_MOCKING=disabled NEXT_PUBLIC_API_URL=http://localhost:3441/api pnpm --filter @bar/frontend exec next dev -p 3440 > .field-kit/proof/qa/web.log 2>&1 &
lsof -ti :3441; lsof -ti :3440                         # record the PIDs (teardown, C-05)
```
- Each command runs in a shell with the `export` line.
- **Prove the isolation before P1** and record each output in the handoff:
  1. `docker ps --filter name=bar-qa-144` → both containers, ports 55144 / 56144;
  2. `docker exec bar-qa-144-pg psql -U bar -d bar_qa_144 -c 'select shift_close_enabled from venue'` → one row, `t` (the fresh seed turns it on);
  3. Redis is this run's: `dbsize` before the first login (above) and again after it — the count grows; `redis-cli --scan | head` shows the session / IAM keys; `redis-cli info clients` → `connected_clients` ≥ 2 (the API and the CLI). All through `docker exec bar-qa-144-redis`;
  4. the API uses this DB: `curl -s localhost:3441/api/health` contains `"db":"up"`, and after the first login `select count(*) from staff_user where display_name like 'Demo%'` on `bar_qa_144` → ≥ 1.
- Every `psql` in this run goes through `docker exec bar-qa-144-pg psql -U bar -d bar_qa_144` (add `-Atc` for single values).
- Never point a command at 5432, 6379, 3010, 3011 or another brief's `bar-qa-*` / e2e containers; never `flushdb` / `flushall`, `dropdb`, `docker compose down` or `docker restart` against anything that is not `bar-qa-144-*`.

**Logins.**
- Browser: a **fresh Playwright browser context per role** (Owner, Manager, Staff), never the user's own browser profile — cookies are per host, not per port, so a login on `localhost` could replace a dev session. Open `http://localhost:3440/login` and press the demo button for the role. Use `localhost`, not `127.0.0.1` (CORS matches `FRONTEND_URL` exactly).
- curl: one cookie jar per role:
  ```bash
  curl -s -c .field-kit/proof/qa/manager.jar -H 'content-type: application/json' -d '{"role":"manager"}' localhost:3441/api/auth/demo-login
  curl -s -b .field-kit/proof/qa/manager.jar localhost:3441/api/shifts/current
  ```
  Answers come wrapped as `{"data": …}`. Every curl and its raw answer goes to `calls.log`.

**Lookups** (single values; run after the row that creates the thing):
| Need | Command |
|---|---|
| manager id | `select id from staff_user where display_name = 'Demo ผู้จัดการ'` |
| open visit of table Tn | `select v.id from visit v join table_seat s on s.id = v.table_seat_id where s.label = 'Tn' and v.state in ('open','active','idle')` |
| latest payment of table Tn | `select p.id, p.status, p.method, p.confirmed_via, p.status_reason, p.amount from payment p join visit v on v.id = p.visit_id join table_seat s on s.id = v.table_seat_id where s.label = 'Tn' order by p.created_at desc limit 1` |
| shift ids | `select id, opened_at, closed_at from shift order by opened_at` |
| stock item ids | `GET /api/inventory/items` with the manager jar, by name |

**Clock.** The run uses the real clock. The venue cut-off is 06:00 Bangkok, so run between 06:00 and 23:00 Bangkok: the business date is then today. **T0** = the time the shift in P1 opens (`openedAt` from the API answer, shown in Bangkok `HH:mm`). Short Thai month names below assume December; in another month use that month's short name.

**Test data by SQL.** Verified transfers need EasySlip, which this run does not call, so P5 inserts one with `psql`. P13, C-09 and C-13 also change rows directly. This is test data on the throwaway DB, allowed (BRIEF-127 P1 precedent).

**Visits.** A checkout does not close a visit: the table stays open until the POS ปิดโต๊ะ button (confirm "ปิดโต๊ะ Tn?") or `POST /api/visits/:id/close`. The dataset closes paid tables explicitly.

**Order of work.**
- Phase 1, in this order, with nothing else touching the venue: P1–P9 → C-06 → P10–P12 → C-15 → P13–P16.
- **Do not reload `/pos/shift` between P11 and P12** — the ③ "sent" state lives in the page only.
- Phase 2 afterwards: the cases marked *phase 2*. A phase-2 case that needs an open shift opens one first (`POST /api/shifts` as the manager) and closes it again before the next case.
- C-10 and C-11 are checked on every screen met in both phases; the 390 pass runs in phase 2.

**Dataset (phase 1).** "(API)" values are checked with curl or `psql` and the raw line goes to the report.

| # | Action (role) | Expected state |
|---|---|---|
| P1 | Owner: รายงาน › ประวัติกะ (before any shift) · Manager: POS rail | history shows "ยังไม่มีกะที่ปิดแล้ว" (BRIEF-133 AC 7) · rail shows กะ right after สต็อก (BRIEF-130 AC 2) |
| P2 | Manager: กะ → no-shift state → เปิดกะ, note "QA คืนนี้" | dialog lines "วันทำการ <d ธ.ค. พ.ศ.> (ตัดรอบ 06:00)" (Buddhist year, e.g. 13 ธ.ค. 2569) and "เวลาเปิด HH:mm · เปิดโดย Demo ผู้จัดการ" · then stepper ① with heading "ปิดกะ · กะ T0", the รวมทั้งกะ tile note "T0 → ตอนนี้", all ฿0.00, "ไม่มีบิลค้าง — ทุกโต๊ะปิดแล้ว" (BRIEF-130 AC 4, 7) · (API) `POST /shifts` 201, `status open`, `windowStart = openedAt` (first shift ever) |
| P3 | Manager, POS: T1 open → 2 × ช้างดราฟต์ (120.00) → checkout เงินสด → ปิดโต๊ะ T1 | (API) T1 payment `completed`, `method cash`, `confirmed_via cash`, `240.00` |
| P4 | T2 open → 1 × โอลด์แฟชั่น, น้ำแข็ง **ปกติ**, no เชอร์รี่ (260.00) → checkout พร้อมเพย์ → สร้าง QR → ยืนยันด้วยตนเอง, เหตุผล "ลูกค้าโอนเข้าบัญชีร้านโดยตรง" → ยืนยันว่าชำระแล้ว → ปิดโต๊ะ T2 | (API) `completed`, `confirmed_via manual`, `status_reason direct_transfer`, `updated_by` = manager id |
| P5 | T3 open → 1 × สิงห์ดราฟต์ (140.00), leave it open · `psql`: `insert into payment (visit_id, amount, method, status, confirmed_via, paid_at, attempt_id, created_by, updated_by) values ('<T3 visit id>', 140.00, 'promptpay', 'completed', 'slip_verify', now(), gen_random_uuid(), '<manager id>', '<manager id>')` | `INSERT 0 1`; T3 stays open |
| P6 | T4 open → 1 × ลีโอขวด (100.00) → checkout พร้อมเพย์ → สร้าง QR → **within 15 min** (QR life `PAYMENT_QR_TTL_SECONDS` = 900): `POST /api/payments/<T4 pending payment id>/mark-paid {"via":"cash"}` with the manager jar → ปิดโต๊ะ T4 | (API) mark-paid 200 · `method promptpay`, `confirmed_via cash` → counts as cash (BRIEF-117 P-3) |
| P7 | T5 open → 1 × ลีโอขวด (100.00) → checkout พร้อมเพย์ → สร้าง QR → ยืนยันด้วยตนเอง, เหตุผล "อื่นๆ", note "ลูกค้าส่งรูปโอนทางไลน์" → ปิดโต๊ะ T5 · T6 open → 1 × ช้างดราฟต์ (120.00), leave it open, unpaid | (API) T5 `confirmed_via manual`, `status_reason other`, `status_note` set |
| P8 | Manager: reload กะ → ① | tiles โอน (ตรวจสลิปแล้ว) **฿140.00** · โอน (ยืนยันเอง) **฿360.00** "2 รายการ · ยังไม่ตรวจ 2" · เงินสด (ยอดรวมเท่านั้น) **฿340.00** (240 + 100) · รวมทั้งกะ **฿840.00** · warning title "ยังมีบิลค้าง 2 โต๊ะ", body "ปิดกะได้ — บิลยกไปกะถัดไป ลูกค้าจ่ายแล้วนับเข้ากะที่รับเงิน", rows T3 and T6 with "เปิด HH:mm" (BRIEF-117 P-3, BRIEF-130 AC 7) · (API) `GET /shifts/current` `summary` = `{"transferVerified":"140.00","transferManual":"360.00","cash":"340.00","total":"840.00","manualCount":2,"manualUnchecked":2}` |
| P9 | ②: tick T2 → untick T2 → tick T2 again; leave T5 unticked | rows in order T2, T5: T2 "ตรวจแล้ว" + Demo ผู้จัดการ + time; T5 "ยังไม่ตรวจ" + "เหตุผล: อื่นๆ · ลูกค้าส่งรูปโอนทางไลน์" · (API) `manualUnchecked 1` · `select count(*), count(*) filter (where deleted_at is null) from shift_payment_check where payment_id = '<T2 payment>'` → `2 \| 1` · `select count(*) from audit_log where entity = 'shift_payment_check' and action = 'UPDATE'` → 1 (DR-059) |
| P10 | Owner, สต็อก: add **Gin** (A, unit ml, container ขวด 700, no opening stock, เตือนที่ 1 ขวด), **Tonic** (B, container off, unit ชิ้น, no opening, เตือนที่ 6) and **น้ำแข็ง** (C, container off, unit ชิ้น, no opening, เตือนที่ 1) · Manager: ③ | Gin and Tonic listed unticked (PS7), each with chip "หมด" and "เหลือ 0 ขวด" / "เหลือ 0 ชิ้น" (BRIEF-130 P-10); น้ำแข็ง (category C) not listed |
| P11 | ③: tick Gin + Tonic → ส่งเข้ารายการต้องสั่ง (2) · then `POST /api/shifts/current/restock-checklist {"itemIds":["<Gin id>","<Tonic id>"]}` once more by curl | Toast "ส่ง 2 รายการไปหน้า ต้องสั่งแล้ว", rows "ส่งแล้ว", button "ส่งแล้ว 2 รายการ" disabled · curl 200 `{"requested":[],"alreadyRequested":["<Gin id>","<Tonic id>"]}` (BRIEF-128 AC 2) · Owner: สต็อก › จัดซื้อ › ต้องสั่ง lists Gin and Tonic with "Demo ผู้จัดการ" and note "ปิดกะ T0 · d ธ.ค." (BRIEF-128 AC 1) |
| P12 | (no reload) ④ → ปิดกะ → confirm dialog → ปิดกะ | ④ lines exactly two: "ยังไม่ตรวจ 1 รายการ (T5 ฿100.00) — ขึ้นในสรุปของเจ้าของ" and "บิลค้าง 2 โต๊ะ ยกไปกะถัดไป" · confirm heading "ปิดกะ T0?", buttons ยังไม่ปิด / ปิดกะ · then the no-shift state + Toast "ปิดกะแล้ว · กะ T0" / "รวม ฿840.00 · ยังไม่ตรวจ 1" (BRIEF-130 AC 11, 12) · (API) `select total_transfer_verified, total_transfer_manual, total_cash, manual_count, manual_unchecked, open_tab_count from shift` → `140.00 \| 360.00 \| 340.00 \| 2 \| 1 \| 2` (DR-065) |
| P13 | I-2: `UPDATE payment SET status = 'refunded' WHERE id IN ('<T1 payment>', '<T2 payment>')` (test-only state) · `GET /shifts/<shift 1>` | `summary` unchanged from P12; `handConfirmed` still lists T2 with its tick and T5, `manualCount 2` (I-2) |
| P14 | T6: checkout เงินสด (120.00) → ปิดโต๊ะ T6 · Manager: เปิดกะ again (note empty) → ① | (API) new shift `windowStart` = shift 1 `closedAt` (contiguous, BRIEF-117 P-3), `openedAt` later · ① cash ฿120.00, total ฿120.00, open tab T3 only |
| P15 | Manager: reload กะ, close shift 2 without sending anything | ② "ไม่มีโอนที่ยืนยันเองในกะนี้ — ไม่ต้องตรวจ" · ③ lists Gin and Tonic again, unsent (the low list does not look at open requests) · ④ lines exactly two: "ของใกล้หมด 2 รายการยังไม่ได้ส่ง" and "บิลค้าง 1 โต๊ะ ยกไปกะถัดไป" · (API) `open_tab_count 1` |
| P16 | Owner: รายงาน › ประวัติกะ (30 วัน) → shift 1 → ตรวจทานกะนี้ → note "เช็คกับธนาคารแล้ว" → ตรวจทาน | history: 2 rows newest first, "HH:mm → HH:mm · ปิดโดย Demo ผู้จัดการ", chips ทั้งหมด 2 · รอตรวจทาน 2 · มีรายการยังไม่ตรวจ 1 · shift 1 summary: money tiles as P8, T2 ตรวจแล้ว / T5 ยังไม่ตรวจ, "บิลค้าง 2 โต๊ะ ยกไปกะถัดไป", "สรุปถูกล็อกแล้ว" · after review: badge ตรวจทานแล้ว, "ตรวจทานโดย Demo เจ้าของ · <date time>", "บันทึก: เช็คกับธนาคารแล้ว", Toast "ตรวจทานกะ d ธ.ค. แล้ว" / "ล็อกแล้ว — ยังมี 1 รายการที่ยังไม่ตรวจ" (BRIEF-133 AC 5, 9, 10) · history chip รอตรวจทาน 1 |

**Cases** (each also checks its screen copy against the boards and `ui.md`):

| ID | Area | Check | Expected source |
|---|---|---|---|
| C-01 | Permissions *(phase 2)* | Staff: no กะ rail item; `/pos/shift` and `/pos/reports/shifts` → the shared "ไม่มีสิทธิ์" screen; all 9 `/api/shifts` routes (POST `/shifts`, GET `current`, POST / DELETE `current/payments/:id/check`, POST `current/restock-checklist`, POST `current/close`, GET `/shifts`, GET `:id`, POST `:id/review`) → 403 with the staff jar · Manager and Owner: allowed | BRIEF-117 AC 14, BRIEF-128 AC 8, BRIEF-130 AC 2, BRIEF-133 AC 4 |
| C-02 | One open shift *(phase 2)* | Owner loads `/pos/shift` and opens the เปิดกะ dialog **first**; then the manager opens a shift by API; then the owner presses เปิดกะ → "มีกะเปิดอยู่แล้ว", "กะ HH:mm เปิดโดย Demo ผู้จัดการ · เปิดอยู่ …", ไปที่กะที่เปิดอยู่ → the stepper · (API) a second `POST /shifts` → 409 `SHIFT_ALREADY_OPEN` with `details` | I-1, BRIEF-130 AC 5 |
| C-03 | Two closes at once *(phase 2)* | open a shift; two `POST /shifts/current/close` in parallel (`curl … & curl … & wait`) → one 200, one 409 `NO_OPEN_SHIFT`; one `closed_at` | BRIEF-117 AC 11 |
| C-04 | Closed elsewhere *(phase 2)* | open a shift; Manager context A at ④, Owner context B closes it → in A, tick or ปิดกะ → "กะนี้ถูกปิดแล้วจากอีกเครื่อง · ยอดด้านล่างเป็นยอดก่อนปิด · สรุปอยู่ที่ รายงาน › ประวัติกะ" (link opens the history), ปิดกะ disabled, ไปหน้าเปิดกะ | BRIEF-130 AC 13, BRIEF-133 AC 12 |
| C-05 | Close fails *(phase 2)* | open a shift; with the confirm dialog open, stop this run's API (`kill $(lsof -ti :3441)` — the watch parent and child) → ปิดกะ → "ปิดกะไม่สำเร็จ — กะยังเปิดอยู่ …" + ลองปิดอีกครั้ง · restart the API with the stack command → ลองปิดอีกครั้ง → closed | BRIEF-130 AC 13 |
| C-06 | Tick rules *(phase 1, between P9 and P10)* | `POST /shifts/current/payments/<T3 slip_verify payment>/check` and the same for `<T1 cash payment>` → 404 `NOT_FOUND` · repeat tick of T2 → 200, same check, still one live row · `DELETE` on unticked T5 → 200, no row written (P9 counts unchanged) | BRIEF-117 AC 6, 7 |
| C-07 | Restock rules *(phase 2)* | open a shift; archive น้ำแข็ง (สต็อก › the item's archive dialog); `itemIds` with its id, or an unknown uuid → 404 "ไม่พบรายการสต็อก", nothing written · `[]`, 201 ids, duplicate ids → 400 · create one new low item, two parallel sends of it → one open request | BRIEF-128 AC 4, 5, 7 |
| C-08 | Booking deposit *(phase 2)* | Staff bookings carry no deposit and guest requests need Turnstile, so seed the rows by `psql` following `checkout-deposit.e2e-spec.ts:619-664`. Inside an open shift: a hand-confirmed PromptPay deposit 600.00 on a bill of 450.00 (ยำหมูยอ 150 + ค่าเปิดขวด 300) → manual +450.00, one hand-confirmed row by the cashier with no reason · a cash deposit 600.00 on a bill of 2,450.00 (7 × ค่าเปิดขวด 300 + 2 × ลีโอขวด 100 + 1 × ยำหมูยอ 150) → cash +2,450.00 · BLOCKED (setup) if the seed does not work within 20 min | BRIEF-117 P-6, AC 15 |
| C-09 | Venue flag *(phase 2)* | `UPDATE venue SET shift_close_enabled = false` → after a reload, no กะ in the rail; `/pos/shift` by URL still works for the manager · set it back to `true` | BRIEF-130 P-1, P-2 |
| C-10 | Sizes | 1024: stepper all four steps, confirm dialog, history, summary (long names truncate, `title` tooltip) · 390 *(phase 2)*: open sheet, stepper ① ② ④, confirm sheet, history cards, summary, review sheet — no horizontal scroll, no button under a sticky footer | BRIEF-130 AC 14, BRIEF-133 AC 13 |
| C-11 | Money and dates | every ฿ amount with two decimals and separators (e.g. ฿2,450.00); shift label "กะ HH:mm · d ธ.ค." (PS1); times in Bangkok; history row "HH:mm → HH:mm · ปิดโดย …" | BRIEF-130 P-8, BRIEF-133 AC 5 |
| C-12 | Review rules *(phase 2)* | review shift 2 as Manager, then as Owner → the first review stays (200, unchanged) · open a shift; `POST /shifts/<its id>/review` → 409 `SHIFT_NOT_CLOSED` · a review note of 501 characters → inline "หมายเหตุยาวเกิน 500 ตัวอักษร", no request sent | BRIEF-117 AC 12, BRIEF-133 AC 10 |
| C-13 | Summary edge states *(phase 2)* | `/pos/reports/shifts/<open shift id>` → "กะนี้ยังเปิดอยู่" + ไปที่หน้ากะ · unknown uuid → "ไม่พบกะ" / "กะนี้อาจถูกลบหรือลิงก์ไม่ถูกต้อง" + กลับไปประวัติกะ · `UPDATE shift SET open_tab_count = NULL WHERE id = '<shift 2>'` → the carried-tables row is gone (pre-migration shift) | BRIEF-133 AC 9, 11, DR-065 |
| C-14 | History *(phase 2)* | ranges 7 / 30 / 90 → one `GET /shifts?from&to` each (network tab or `api.log`), `to` = today, chip resets to ทั้งหมด; an open shift is never listed | BRIEF-133 AC 5, 6 |
| C-15 | Cross-check *(phase 1, right after P12, before P13)* | `select confirmed_via, sum(amount) from payment where status = 'completed' and paid_at >= '<shift 1 windowStart>' and paid_at < '<shift 1 closedAt>' group by 1` equals the snapshot: `slip_verify 140.00` · `manual 360.00` · `cash 340.00` | BRIEF-117 P-3 |
| C-16 | Links from S③ *(phase 2)* | no-shift page → the ดูประวัติกะ link opens `/pos/reports/shifts` (Manager) | BRIEF-133 AC 12 |

## 7. Run proof  *(runproof)*
The QA run **is** the run proof.
- **Handoff:** the stack start commands, the four isolation outputs, the health response, the DB name, the PIDs, and the exact Playwright / curl commands used (paths under `.field-kit/proof/qa/`).
- **Report:** for every API- or `psql`-checked value, the raw response line.
- **Teardown:** stop the API and web servers by the recorded PIDs (`kill $(lsof -ti :3441) $(lsof -ti :3440)`), then `docker rm -f bar-qa-144-pg bar-qa-144-redis`; record `docker ps -a --filter name=bar-qa-144` → empty and `lsof -i :3440 -i :3441` → nothing.

## 8. Rules for the tester
- Run only on this brief's own stack (§1, §6 *Isolation*). If a step seems to need the shared database or Redis, it is BLOCKED, not run elsewhere.
- Never edit `app/**`, tests, specs, rules or briefs. If a case seems to need a code change to run, mark it BLOCKED and say why. Data changes on the throwaway DB through the app, its API or `psql` (P5, P13, C-08, C-09, C-13) are fine.
- A FAIL needs a reproduction from a clean dataset (fresh DB `bar_qa_144_repro` in the **same** `bar-qa-144-pg` container, or minimal steps) before it goes in *Findings*.
- An expected value in §6 that the code shows to be wrong by design (not a bug) is reported as **SPEC** with the evidence — not as FAIL.
- Do not log defects yourself. *Findings* is the input; Cowork turns them into `DEFECT-###` files at audit.
- **Time box:** 4 hours of work. Then stop, report what ran and list the rest as BLOCKED (time).
- **2-attempt rule:** setup failing twice (stack, seed, login) → stop and report.

## 9. Guard  *(not switched on — no protected file, no Pre-decided item)*

## 10. Dry Run — walk the build steps (before Ready)
Walked against `main` `cf7daf6` (code = `66342e0` + docs) by a fresh subagent with only the brief and the repo; every amount recomputed from code.

| Row | Gap found | Closed by |
|---|---|---|
| Step 1 stack | no wait for Postgres; servers block the shell; no browser login path; cookies shared with dev on `localhost` | `pg_isready` loop; servers in the background with logs + PIDs; *Logins* (fresh Playwright contexts, `/login` demo buttons, cookie jars) — code: `providers.tsx:9-11`, `lib/api/client.ts:14`, `lib/demo-login.ts:3`, `auth-cookies.ts:15` |
| Isolation 3–4 | `dbsize` alone could count BullMQ boot keys; health proves only API↔DB | before/after `dbsize`, `--scan`, `info clients`; DB-side `staff_user` check (`token.service.ts:107-126`, `health.controller.ts:41`) |
| P2 | dialog date is Buddhist year; empty-tabs line longer | wording (`OpenShiftDialog.tsx:51-52`, `StepMoney.tsx:31`) |
| P4 | required ice group, optional +20 cherry | "น้ำแข็ง ปกติ, no เชอร์รี่" (`seed-menu-catalog.ts:93-101`) |
| P5, P6, P9, P11, P13 | ids had no lookup | *Lookups* table |
| P6 | QR life 900 s; curl needs a jar | "within 15 min", jar (`payments.ts:78-93`, `payments.controller.ts:91-93`) |
| P7, P9 | label is "อื่นๆ" (no space) | wording (`ManualConfirm.tsx:12`, `ManualRow.tsx:14-16`) |
| P8 | warning copy wrong | title + body from `StepMoney.tsx:36-37`; numbers confirmed 140 / 360 / 340 / 840 (`shift-money.ts:8-14, 57-66`) |
| P10 | quantity text not given; the category-C check had no C item | "เหลือ 0 ขวด / ชิ้น"; น้ำแข็ง (C) added (`shift/_lib/restock.ts:8`) |
| P12 | "sent" state is page-local | "no reload between P11 and P12" (`useRestock.ts:14-15`) |
| P13 | refunding a cash payment could not change `handConfirmed` | T2 refunded too (`shift-summary.query.ts:62-66`) |
| P15 | ④ also shows the unsent low items | expected two lines (`steps.ts:42-44, 89-93`) |
| C-15 | wrong after P13's refund | runs right after P12 |
| C-01 … C-16 | phase tags and "open a shift first" missing; C-02 order-sensitive (refetch on focus); C-05 PID; C-07 archive path; C-08 setup and bill items; C-09 wait | tags + setup lines; C-02 sequence; `lsof -ti :3441`; archive dialog; psql seed per `checkout-deposit.e2e-spec.ts:619-664` + item sets; "after a reload" |

Confirmed as written: P1, P3, P14, P16, C-03, C-04, C-11, C-12, C-13, C-14, C-16; 9 shift routes (`shifts.controller.ts:50-163`); `seed:venue` turns the flag on (`cli/seed-venue.ts:19`); env names (`database/configuration.ts:5-9`, `redis/configuration.ts:5`, `app/configuration.ts:5-8`).

Checks A–E: A no gate scripts (docs only) · B depends-on 117 / 128 / 130 / 133 merged; code map `docs/quality/qa/QA-BRIEF-144-shift.md` and `docs/handoffs/BRIEF-144.md` overlap no other brief; containers and ports carry this brief's number · C no design snapshot (UI none) · D run proof feasible on a local Docker stack (BRIEF-127 precedent) · E Read list filled.

Reviewed: subagent · standard · BR gaps 6 Must + 6 Suggest closed · 2026-12-13

## 11. Build steps
| # | Step | Done when |
|---|---|---|
| 1 | Start this brief's own stack on `bar_qa_144`, prove isolation | four outputs recorded |
| 2 | Phase 1: P1–P9, C-06, P10–P12, C-15, P13–P16 | every row has a result and evidence |
| 3 | Phase 2: the side checks | every case has a result |
| 4 | Write the report and *Findings*; repro each FAIL on a clean DB | AC 1–3 |
| 5 | Teardown, `git diff --stat`, handoff | AC 4, AC 5 |

## Changelog
| Rev | Date | Change |
|---|---|---|
| 1 | 2026-12-13 | Initial draft (Cowork). Field in session: QA brief for shift; the executor must run its own DB and Redis stack for this brief. |
| 2 | 2026-12-13 | Dry Run gaps closed: copy fixes (P2, P7–P9), P15 ④, P13 refund, C-15 order, id lookups, logins and cookie jars, stronger Redis / DB isolation proofs, phase tags, C-08 seed. |
| 3 | 2026-12-13 | Port check against the QA runs in flight (BRIEF-138, 139): no overlap; pre-flight `lsof` check added to the stack. |
| 3 | 2026-12-13 | Status Ready — Field's explicit OK in session (20:27). |
