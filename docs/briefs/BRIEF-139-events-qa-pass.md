# BRIEF-139 — QA pass: test events + bookings end to end on a live stack, as a tester, and report what breaks (no code changes)

| | |
|---|---|
| **Owner** | Field · **Implementer** kj (Claude Code) · **Auditor** Cowork |
| **Type** | Chore (QA) |
| **Link** | `Feature: events-reservations` → [requirements](../features/events-reservations/requirements.md) R2–R17, R19, I-1 – I-3 · [design](../features/events-reservations/design.md) (*Contracts* P1–P4 + PS items, *Rules*, *Slices* E①–E⑧, W1, W4–W8 built) · [ui](../features/events-reservations/ui.md) CD-20 / CD-21 |
| **Status** | Ready · **Revision** 2a |
| **Depends on** | E①–E⑧ (BRIEF-093, 100, 101, 103, 105, 109) and W1 (111, 112), W4 (116), W5 (129), W6 (136), W7 (137), W8 (115) — all merged (`origin/main` `cd4f304` or later) |
| **Sections on** | `runproof` |
| **UI** | none (tests existing screens; builds none) |
| **Run with** | build: strongest / high · audit: standard / high |
| **Flags** | none |

## 1. Goal
Each events slice was tested on its own — the API on e2e fixtures, the screens on MSW mocks. This brief tests them **together, on the real API and database**, the way one evening goes: the owner sets up the venue and publishes tonight's event; guests send booking requests; staff confirm them, take deposits, seat the guests, and check out with the deposit taken off the bill; a walk-in pays; the owner confirms a whole-bar night, takes its fee, cancels it and resolves the money; then the owner reads the event report. The deliverable is a QA report: every case with its expected result (and its source), the actual result and evidence; every failure written up so it can become a defect. **No app code, test or spec changes.** A bug is reported, never fixed. Format and rules follow BRIEF-138 / BRIEF-127.

## 2. Scope
**In:**
- web POS — การจอง (bookings, requests, deposit / fee sheet, รอคืน / ริบ, whole-bar cancel), อีเวนต์ (list, editor, categories, report), ตั้งค่า › หน้าเว็บร้าน, โต๊ะ › checkout with a deposit, and the guest pay page (`/scan/<qr>` → `/customer/pay`);
- the API under `/api/events`, `/api/event-categories`, `/api/venue-profile`, `/api/reservations` (incl. `/whole-bar`, deposit / fee routes), `/api/public/*`, plus the visit / order / payment routes the dataset needs.

Roles: Owner, Manager, Staff (demo logins). Sizes: 1280, 1024, 390.

**Out:** the public one-page site and request forms (W2, W3 — not built; requests go through `POST /api/public/reservation-requests`) · ticketing (T①–T⑧) · the live EasySlip slip check (needs a real key and transfer) · the 30-day phone purge job (I-3 — needs time travel; its unit / e2e tests stand) · poster / photo upload to S3 · load · the mobile app · fixing anything.

## 3. Acceptance Criteria
| AC | When | Then |
|---|---|---|
| 1 | The QA run finishes | `docs/quality/qa/QA-BRIEF-139-events.md` exists, listing every row of §6 with **ID · steps · expected (with its source) · actual · PASS / FAIL / BLOCKED / SPEC · evidence**, plus a summary count, in the shape of `docs/quality/qa/QA-BRIEF-127-purchasing.md`. |
| 2 | A case fails | a *Findings* entry: severity (S1 wrong money / data · S2 flow blocked or wrong state · S3 UI, copy or layout), repro steps from a clean dataset, expected vs actual, evidence (screenshot path and / or API request + raw response), suspected area (optional). |
| 3 | A case cannot run | BLOCKED with the reason; never PASS. |
| 4 | The run ends | `git diff --stat origin/main...HEAD` shows only `docs/quality/qa/**` and `docs/handoffs/BRIEF-139.md`. |
| 5 | The stack starts and the run ends | the run used **only its own copies** of Postgres and Redis (§6 *Isolation*) — proven by the checks listed there; the shared containers (5432, 6379), their data, the dev ports (3010, 3011) and BRIEF-138's QA ports (3380, 3381, 55138, 56138) were never used, written or flushed, so other briefs and the main dev stack keep running; both QA containers are removed at teardown. |

## 4. Code map
| File | Owns |
|---|---|
| `docs/quality/qa/QA-BRIEF-139-events.md` (new) | the report (AC 1–3) |
| `docs/handoffs/BRIEF-139.md` (new) | handoff |
| `.field-kit/proof/qa/` (gitignored) | screenshots, throwaway Playwright / curl scripts, raw API outputs (`calls.log`) |

Nothing under `app/**`, `infra/**`, `.github/**` or `docs/features/**` changes.

## Read list
| File | Section / rows | Why |
|---|---|---|
| `docs/features/events-reservations/requirements.md` | Flow, R2–R17, R19, I-1 – I-3 | expected behaviour |
| `docs/features/events-reservations/design.md` | *Decisions*, *Contracts* (P1–P4, PS items), *Rules*, I-2 | rules and error codes |
| `docs/features/events-reservations/ui.md` | *Screen × State matrix*, *Action table*, *Behaviour decisions* | expected screens and copy |
| `docs/briefs/BRIEF-101` (public requests, limits) · `103` (confirm / decline) · `105` (deposit / fee) · `109` (checkout + report) | §9 Pre-decided | API rules |
| `docs/briefs/BRIEF-111` · `112` · `115` · `116` · `129` · `136` · `137` | §8 / §9 Pre-decided | screen rules and copy |
| `docs/briefs/BRIEF-138-expenses-pnl-qa-pass.md` §6 *Isolation* · `docs/quality/qa/QA-BRIEF-127-purchasing.md` | stack, report shape | the pattern this run repeats |

## 5. Gates
No build gates: nothing compiles changes. Before handoff:
```bash
git diff --stat origin/main...HEAD
```
It must list only the AC 4 paths. CI runs on the branch as usual.

## 6. QA plan — cases  *(runproof)*
**Isolation — this brief's own copies of the database and Redis**, so the main dev stack, BRIEF-138's QA stack and every other brief keep working while this runs:

| Thing | Value |
|---|---|
| Postgres | container `bar-qa-139-pg` (`postgres:16-alpine`), host port **55139**, user / password `bar` / `bar`, DB `bar_qa_139` — a fresh schema from `migration:run` (no data copied from the dev DB, so every expected number starts from zero) |
| Redis | container `bar-qa-139-redis` (`redis:7-alpine`), host port **56139** (the public rate limits live here — a fresh Redis means fresh limits) |
| API | port **3391** |
| Web | port **3390** |

**Stack** (the worktree needs `app/backend/.env`, gitignored — copy it from the main checkout; shell variables win over `--env-file`):
```bash
docker run -d --name bar-qa-139-pg -e POSTGRES_USER=bar -e POSTGRES_PASSWORD=bar -e POSTGRES_DB=bar_qa_139 -p 55139:5432 postgres:16-alpine
docker run -d --name bar-qa-139-redis -p 56139:6379 redis:7-alpine
export PGHOST=localhost PGPORT=55139 PGUSER=bar PGPASSWORD=bar PGDATABASE=bar_qa_139 REDIS_URL=redis://localhost:56139 PORT=3391 FRONTEND_URL=http://localhost:3390 DEMO_LOGIN_ENABLED=true TURNSTILE_SECRET_KEY=1x0000000000000000000000000000000AA EASYSLIP_API_KEY=
pnpm install --frozen-lockfile
pnpm --filter @bar/contracts build
pnpm --filter @bar/backend migration:run
pnpm --filter @bar/backend seed:venue
pnpm --filter @bar/backend seed:menu
pnpm --filter @bar/backend start:dev        # :3391, poll GET http://localhost:3391/api/health
NEXT_PUBLIC_API_MOCKING=disabled NEXT_PUBLIC_API_URL=http://localhost:3391/api pnpm --filter @bar/frontend exec next dev -p 3390
```
- Each command runs in a shell with the `export` line. `TURNSTILE_SECRET_KEY` is Cloudflare's always-pass test secret, so any `turnstileToken` string passes (BRIEF-129 §7) — but the API still calls `challenges.cloudflare.com` (3 s timeout, fails closed, `cloudflare-turnstile.verifier.ts:25-35`): it needs internet; a 403 `BOT_CHECK_FAILED` on P3 → BLOCKED (setup). Do not set `TURNSTILE_VERIFY_URL`. `EASYSLIP_API_KEY=` (empty) keeps the slip check off: every slip check answers 503 `SLIP_SERVICE_UNAVAILABLE` (`easyslip-slip-verifier.ts:34-35`), which C-07 uses.
- **Every API reply is an envelope** `{status, code, message, data}` (`transform-response.interceptor.ts:28-37`): every raw value below is read under `.data`. **Quote every URL** in curl (zsh treats `?` and `&` as glob / background).
- **Public POSTs** carry `-H 'X-Forwarded-For: <ip>'` so the rate-limit bucket is known (`trust proxy 1`, `configure-app.ts:17`): P3 uses `198.51.100.10`; C-09 and C-12 `198.51.100.11`; C-13 its own IPs. Each limit is a fixed window from its first hit (`public-rate-limit.ts:34-46`).
- **Prove the isolation before P0** and record each output in the handoff: `docker ps --filter name=bar-qa-139` (both containers) · `docker exec bar-qa-139-pg psql -U bar -d bar_qa_139 -c 'select count(*) from event_category'` → 4 (seeded Live, DJ, ธีมไนท์, ดูบอล; all `psql` in this run goes through `docker exec bar-qa-139-pg psql -U bar -d bar_qa_139`) · after P3 `docker exec bar-qa-139-redis redis-cli --scan --pattern 'public:*'` shows `public:post:ip:198.51.100.10` and the three `public:post:phone:` keys · `curl -s 'localhost:3391/api/health'` → `{"status":200,"code":"","message":"success","data":{"status":"ok","db":"up"}}` · the browser network log of the run shows no request to `:3011` or `:3381`.
- Never point a command at 5432, 6379, 3010, 3011, 3380, 3381, 55138 or 56138; never `flushdb` / `flushall`, `dropdb` or `docker compose down` against shared services.
- Log in with `POST http://localhost:3391/api/auth/demo-login {"role":"owner"|"manager"|"staff"}` — cookies, so **one curl cookie jar per role** (`-c /tmp/qa139-owner` …); browse `http://localhost:3390` (not `127.0.0.1` — CORS matches `FRONTEND_URL`).
- **Ids** from `psql`: seats `select id, qr_token from table_seat where label = 'T1'` (labels from `seed-venue.ts`); variants `select v.id from menu_item_variant v join menu_item i on i.id = v.menu_item_id where i.name = '<item>' and v.name = 'ปกติ'`; prices from `select i.name, v.price from …` — record them; the money below assumes ช้างดราฟต์ 120.00, สิงห์ดราฟต์ 140.00, ถั่วทอดสมุนไพร 80.00, ค่าเปิดขวด 300.00 (BRIEF-138 P10) and is recomputed from the recorded prices if they differ.
- **Dates.** T = today's business date (Bangkok, cut-off 06:00); W = T + 6 days (the POS range "7 วัน" is [T, T+7), `range.ts:25-29`). **Times are relative to the run, so it can start any time from 12:00 until 01:00 Bangkok.** S = the clock time of P2, rounded down to the hour. Q = the clock time of P3, rounded **up** to the next full hour. Guest requests must be in the future when sent (`reservation-request.service.ts:39`); the event must have started before its report is read (`event-report.service.ts:41`) and must still be running when the payments land. A time past midnight is written with the next calendar date (e.g. `2026-12-14T00:30:00+07:00`) and is still business date T until 06:00, so every booking, payment and P&L line stays on T. Phase 2 requests (R-E, C-13) use P = the clock time when they are sent, rounded up to the next full hour — so they are in the future however late phase 2 runs. Record S, Q and each P in the handoff.

**Order of work.** Phase 1 (P0–P14 + C-15) builds the evening and reads the numbers; nothing else touches it. Phase 2 (cases marked *phase 2*) runs afterwards and changes data (cancel, decline, limits), so its checks come after phase 1's numbers are recorded.

**Dataset (phase 1)** — in this order. "(API)" values are checked with curl; the raw line goes to the report. Screen steps use the POS at 1280 unless a case says otherwise.

| # | Action (role) | Expected state |
|---|---|---|
| P0 | Demo-login Owner, Manager, Staff once each | 200s, three cookie jars |
| P1 | Owner: `PATCH /api/venue/payment-settings {"promptpayId":"0812345678","promptpayIdType":"mobile"}` · ตั้งค่า › หน้าเว็บร้าน: tagline "QA คืนนี้", มัดจำต่อคน **100**, save (or `PUT /api/venue-profile` = the GET body minus `coverPhotoUrl` and `photos` — the write schema is strict with all 16 keys, `events.ts:131-137` — with `tagline "QA คืนนี้"`, `depositPerHead "100"`) | 200 `own_promptpay` · (API) staff `GET /api/venue` → `depositPerHead "100.00"` · `GET /api/public/venue` (no cookie) → the tagline, no phone of any guest |
| P2 | Owner, อีเวนต์ › เพิ่ม: ประเภท **เปิดปกติ**, หมวด Live, ชื่อ **QA Live Night**, starts **S−1h** (an hour ago — no rule refuses a past start, `event.service.ts:33-62`), ends **05:30 on the next calendar day** (the end of business day T, so every payment of the run is inside the window; the editor rolls an earlier end clock to the next day, `when.ts:24-27`), ศิลปิน "วง QA", ค่าศิลปิน **1,500.00**, no poster → **เผยแพร่** | Toast "เผยแพร่ QA Live Night แล้ว"; list badge เผยแพร่แล้ว · (API) `GET /api/public/events` (no cookie) lists it, with no performer fee |
| P3 | Public, no cookie — `POST /api/public/reservation-requests` with `-H 'X-Forwarded-For: 198.51.100.10'` (body per `ReservationRequestWriteSchema` — strict, `note` key always present, `consent: true`, `turnstileToken: "qa"`): **R-A** seats, **Q+1h30**, คุณเอ, 0811111111, 4 คน, note null · **R-D** seats, **Q+1h**, คุณดี, 0833333333, 2 คน, note null · **R-B** whole_bar, W 18:00 → W 23:00, คุณบี, 0822222222, 30 คน, note "งานเลี้ยง QA" | 201, `data.status "requested"` ×3 (3 of the 5 POSTs per IP per 10 min, `public-rate-limit.ts:8`) |
| P4 | Staff, การจอง, range **7 วัน**, chip **รอยืนยัน**: R-A → ยืนยัน: tables **T1 + T2**, keep the pre-filled ปล่อยโต๊ะ (start + 90 min = Q+3h, `confirm.ts:68-73`), มัดจำ pre-filled **400.00** with hint "ค่าเริ่ม ฿100 × 4 คน = ฿400.00" (`confirm.ts:50-54`) → ยืนยัน · R-D → **C2**, ปล่อยโต๊ะ Q+2h30 (pre-filled), pre-filled **200.00** → ยืนยัน | both `booked`, deposit `pending`; rows "มัดจำ ฿400 รอสลิป" / "มัดจำ ฿200 รอสลิป" |
| P5 | Owner: R-B → ยืนยันเหมาร้าน, ค่าเหมา **5,000.00**, มัดจำ **3,000.00** | `booked`, fee and deposit `pending` · (API) `GET /api/events` has a `private` event on W 18:00–23:00 · `GET /api/public/whole-bar-availability?month=<W's month>` → `closedDates` contains W |
| P6 | Staff: คุณเอ's badge → deposit sheet → QR tab | one `POST /api/reservations/<R-A>/deposit/qr` → `amount "400.00"`; QR shows "฿400.00 (ล็อกยอด)" · then บันทึกเอง → เงินสด → บันทึกว่าจ่ายแล้ว → Toast "รับมัดจำแล้ว · คุณเอ ฿400.00", badge "จ่ายแล้ว" |
| P7 | Staff: คุณดี's sheet → first C-07's slip refusal → บันทึกเอง → โอน (ยืนยันเอง), note "QA โอนเข้าบัญชี" (required after the refused slip) → บันทึกว่าจ่ายแล้ว | badge "มัดจำ ฿200 จ่ายแล้ว" · (API) R-D `depositStatus "paid"` |
| P8 | Staff: new booking **S-C** (W4 dialog): C1, today, keep the dialog's default start (the next full half hour) and release (+90 min) (`form.ts:30-39`), คุณซี, 0844444444, 2 คน | `booked`, no deposit, source staff |
| P9 | Staff: R-A [ลูกค้ามาแล้ว] → the seat chooser (two seats, first preselected, `useBookingActions.ts:88-94`) → T1 → ยืนยัน | Toast "เปิด T1 · คุณเอ 4 คน"; `arrived`; a live visit on T1 |
| P10 | Staff: order on T1 (สั่งแทนลูกค้า): ช้างดราฟต์ ×2, ถั่วทอดสมุนไพร ×1 → bill **320.00** | (API) `GET /api/visits/<T1 visit>` → `bill.remaining "320.00"`, `deposit {amount "400.00", status "paid"}` |
| P11 | Staff: R-D [ลูกค้ามาแล้ว] (one seat, C2); order ค่าเปิดขวด ×1 **through the API** — the order screen hides charge items (`catalog.ts:23`): `POST /api/visits/<C2 visit>/orders {"items":[{"variantId":"<ค่าเปิดขวด ปกติ>","quantity":1}]}` with the staff jar. **Guest phone** (390, separate browser context): `/scan/<C2 qr_token>` → order สิงห์ดราฟต์ ×1 → บิล → ชำระเงิน → [สร้าง QR พร้อมเพย์] | guest: alert "มีมัดจำ — เรียกพนักงานเพื่อชำระ", [เรียกพนักงานมาชำระ] (BRIEF-137 AC 10) · (API) C2 bill `remaining "440.00"`, deposit 200.00 `paid` |
| P12 | Staff checkout **T1**: rows คงเหลือ ฿320.00 · หักมัดจำ −฿400.00 · คืนลูกค้า ฿80.00 → คืนเงินสด, note "QA คืนเงินสด" → ปิดบิล + บันทึกการคืน | Toast "ปิดบิลแล้ว · คืนลูกค้า ฿80.00" · (API) T1 visit `bill.remaining "0.00"`, `deposit.status "applied"`, one completed part 320.00 · `psql`: `select amount, method, note from payment_refund` → `80.00 · cash · QA คืนเงินสด` |
| P13 | Staff checkout **C2**: หักมัดจำ −฿200.00 · ชำระเพิ่ม ฿240.00 → เงินสด, รับเงินมา 300 → "เงินทอน ฿60.00" → รับเงินสด · then **walk-in**: open T3 (no booking), ช้างดราฟต์ ×1, checkout cash ฿120.00 | (API) C2 attempt has two completed parts 200.00 + 240.00, `deposit.status "applied"` · T3 one completed part 120.00 |
| P14 | Owner: อีเวนต์ › QA Live Night › รายงาน (and `GET /api/events/<id>/report`) | (API) `revenue "880.00"` (completed payments paid in the window: 320.00 + 200.00 + 240.00 + 120.00 — the report's rule, `event-report.queries.port.ts:24`) · `performerFee "1500.00"` · `baseline.weeksUsed 0`, `baseline.weeks` = **8** entries (T−7 … T−56 — the service keeps looking for 4 usable weeks among 8 candidates, `event-report.service.ts:50-57`, `event-report.typeorm-queries.ts:33`), each `revenue null`, `skipped "before_first_sale"`, `average null` · `vsBaseline null`, `vsBaselinePercent null`, `netAfterPerformer null` · `openBills 3` (T1, C2, T3 are still open — checkout does not close a visit) · `final false` · screen per C-16 |

**Do not press ปิดโต๊ะ on T1, C2 or T3 before P14 and C-16 are done** (open bills feed the report).

Where P10–P14 come from: R10 / R15 / DR-039 / DR-053 (deposit at checkout: ≥ bill → one part + refund, < bill → held part + rest), BRIEF-137 P-2 – P-7 (screen), BRIEF-109 P-7 (report). If a recorded price differs, recompute the bills, the change and the report revenue from it.

**Cases** (each also checks its screen copy against the boards and `ui.md`):

| ID | Area | Check | Expected source |
|---|---|---|---|
| C-01 | Permissions | Staff: no อีเวนต์ / หน้าเว็บร้าน entry, `/pos/reservations/events/**` → "ไม่มีสิทธิ์", `GET /api/events` → 403, whole-bar confirm / fee / refund / forfeit routes → 403, คุณบี's fee badge is plain text · Manager: every events screen and route (`event:manage` + `reservation:write`; not the payment settings or P&L — `venue:update_payment` / `finance:manage` are owner-only) · Owner: all screens | R11 · EventsCore P4 seed (`1764100000000-EventsCore.ts:91-109`) · BRIEF-136 P-2 |
| C-02 | CMS | categories: add **QA Cat**, rename it, create a draft event "QA Draft" with QA Cat, then deactivate QA Cat → gone from the editor picker, QA Draft still shows it (`event.service.ts:115-120`); the editor's own messages with no request: empty title "ใส่ชื่ออีเวนต์", no date "ใส่วันที่", no time "ใส่เวลาเริ่ม" / "ใส่เวลาจบ" (`events/_lib/form.ts:61-65`), end = start "เวลาจบต้องหลังเวลาเริ่ม" (an earlier end becomes the next day, `when.ts:24-27`); QA Draft is not in `GET /api/public/events` | R3, R19 · BRIEF-111 |
| C-03 | Venue profile | the P1 save round-trips; booking settings (show-before minutes, horizon months) save within their limits and refuse out-of-range values with the contract messages; restore 60 min / 6 months after the check (C-09, C-13 depend on the horizon) | BRIEF-112 · `events.ts:135-136` |
| C-04 | Requests list | before P4, range 7 วัน: chip **รอยืนยัน 3**; R-B status "รอเจ้าของติดต่อกลับ", deposit "—"; R-A / R-D "ค่าเริ่ม ฿400" / "ค่าเริ่ม ฿200" (`rows.ts:89-100`); staff sees no button on R-B (`RequestAction.tsx:20`) | R13, R14 · BRIEF-129 |
| C-05 | Bookings list + timers | after P8, range วันนี้: rows for คุณเอ, คุณดี, คุณซี with seats, deposit badges and status chips; R-A and R-D show "มาแล้ว" after P9 / P11; in [S-C start − 5 min, start) คุณซี shows the badge "อีก 5 นาที" (`warning.ts:6-16, 40`) — the default start is at most 30 min away, so wait for it and record the time seen | R8, R9 · BRIEF-116 |
| C-06 | Arrive pre-fill | P9's visit opens with the guest name: drawer header "เปิด … · คุณเอ" (`SessionHeader.tsx:37`); the headcount shows in the P9 Toast only (a visit has no headcount field, `visits.ts:61-72`) | R10 · BRIEF-116 |
| C-07 | Deposit sheet copy | QR tab text and "฿400.00 (ล็อกยอด)"; on คุณดี's or a new deposit: ตรวจสลิป with any image → "ตรวจสลิปไม่ได้ชั่วคราว" + "ขอสลิปใหม่จากลูกค้า หรือบันทึกเอง (ต้องใส่เหตุผล)" (empty key → 503); then บันทึกเอง with an empty note → "ใส่เหตุผลที่บันทึกเอง", no request (run on a booking not used by P6 / P7, e.g. before P7 on คุณดี, then finish P7) | BRIEF-136 P-3 – P-6 |
| C-08 | Checkout screens | P12 / P13 screens match BRIEF-137 AC 2, 4, 5, 6 copy; the summary keeps today's rows above the deposit rows | BRIEF-137 P-2 – P-5 |
| C-09 | I-1 whole bar blocks *(phase 2, before C-11)* | staff booking on W 19:00 for T4 → 409 `RESERVATION_CONFLICT`, screen "จองไม่ได้ — ช่วงเวลานี้มีงานเหมาร้าน" (`failure.ts:11`) · public seats request on W 20:00, phone 0866666666, XFF `198.51.100.11` → 409 `RESERVATION_CONFLICT` "ช่วงเวลานี้มีการเหมาร้านแล้ว" (it still counts toward that IP and phone limit — limits run first, `reservation-request.service.ts:44-48`) | I-1, R5 · BRIEF-101, 116 |
| C-10 | Fee + whole-bar cancel *(phase 2)* | Owner: คุณบี's fee badge → บันทึกเอง → โอน → "ค่าเหมา ฿5,000 จ่ายแล้ว" · [⋯] → ยกเลิกเหมาร้าน → dialog "ยกเลิกเหมาร้าน · <W as e.g. อา. 20 ธ.ค.> คุณบี 30 คน", info "งานส่วนตัวในปฏิทินจะถูกยกเลิกด้วย" and "ค่าเหมาร้าน ฿5,000.00 จ่ายแล้ว — คืนหรือริบได้ที่ รอคืน / ริบ" (`CancelDialog.tsx:31-41`) → Toast "ยกเลิกเหมาร้านแล้ว · คุณบี", row gone; (API) the private event `cancelled`, W no longer in `closedDates`; chip "รอคืน / ริบ 1" (fee paid; the deposit stayed `pending`) | BRIEF-136 P-7, P-11 |
| C-11 | Resolve *(phase 2)* | chip → คุณบี → [คืน / ริบค่าเหมา] (no deposit action — only `paid` money gets one, `payment.ts:127-130`) → "ริบค่าเหมาร้าน (รายได้อื่น)", เหตุ ลูกค้ายกเลิก → request note "ลูกค้ายกเลิก" → Toast "ริบค่าเหมาร้านแล้ว · คุณบี ฿5,000.00"; chip hides, คุณบี leaves every chip · (API) `feeStatus "forfeited"`, `depositStatus` still `pending` | BRIEF-136 P-8, P-9 |
| C-12 | Cancel + decline *(phase 2)* | Staff cancels S-C (W4 dialog) → `cancelled`, gone from the list · request **R-E** (seats, **P+1h**, คุณอี, 0855555555, 2 คน, note null, XFF `198.51.100.11`) → staff ยืนยัน dialog → ปฏิเสธ (no body, no reason stored, `reservations.controller.ts:124-137`) → Toast "ปฏิเสธคำขอแล้ว · คุณอี" (`useRequestActions.ts:39`), row leaves, `declined` | BRIEF-116, 129 |
| C-13 | Public limits *(phase 2)* | per IP, XFF `198.51.100.20`: 5 requests (seats, **P+1h**, phones 0870000001 … 0870000005) → 201 ×5, the 6th (0870000006) → 429 `RATE_LIMITED` "ส่งคำขอบ่อยเกินไป" with `Retry-After` 1–600 · per phone, XFF `198.51.100.21`: 0811111111 has 1 hit (R-A) → 2 more → 201, the next → 429 (3 per day, `public-rate-limit.ts:9`) · a request with `startsAt` in the past → 400 `VALIDATION_ERROR` "เวลาจองต้องเป็นเวลาในอนาคต" (checked before any limit, `reservation-request.service.ts:36-41`) | R16 · BRIEF-101 |
| C-14 | Sizes | 1024: bookings table, deposit sheet, checkout fit · 390: bookings cards, sheets as bottom sheets, checkout dialog inside the viewport — measure `main` / the dialog, not the document (DEFECT-023, the POS top bar) | BRIEF-116, 136, 137 |
| C-15 | I-2 cross-check | after P14, before phase 2: `GET /api/payments/today` → `data.summary.totalRevenue "880.00"` (`payments.ts:177-191`) and, with the Owner jar (`finance:manage`), `GET '/api/pnl?period=day&date=<T>'` → `data.revenue "880.00"` (sold lines 320 + 440 + 120) — each deposit counted once, never as revenue by itself; `psql`: `select kind, status, amount from reservation_payment order by amount` → deposits 200.00 / 400.00 `applied`, R-B deposit 3,000.00 and fee 5,000.00 `pending` | I-2 · DR-039 |
| C-16 | Event report screen | the W8 screen for QA Live Night: revenue ฿880, ค่านักดนตรี ฿1,500; Alerts "ตัวเลขยังไม่สุดท้าย" + "มีบิลช่วงงานที่ยังไม่ปิด 3 บิล — ตัวเลขอัปเดตเมื่อปิดบิลครบ" and "ยังไม่มี<วัน>ปกติให้เทียบ — ตัวเลขเทียบจะขึ้นเมื่อมีวันปกติอย่างน้อย 1 สัปดาห์"; tiles ฐาน / เทียบฐาน / หลังหักค่านักดนตรี "—"; 8 week rows "… — ข้าม (ก่อนเริ่มขาย)"; no net row (`report-view.ts:41, 69-137`) | R2 · BRIEF-115 |

## 7. Run proof  *(runproof)*
The QA run **is** the run proof.
- **Handoff:** stack start commands, the health response, the DB name, the isolation outputs, the exact Playwright / curl commands used (paths under `.field-kit/proof/qa/`).
- **Report:** for every API-checked value, the raw response line.
- **Teardown:** stop the API and web servers by PID, then `docker rm -f bar-qa-139-pg bar-qa-139-redis`; record `docker ps --filter name=bar-qa-139` → empty.

## 8. Rules for the tester
- Never edit `app/**`, tests, specs, rules or briefs. If a case seems to need a code change to run, mark it BLOCKED and say why. Data changes on the throwaway DB through the app, its API or `psql` reads are fine.
- A FAIL needs a reproduction from a clean dataset (a fresh DB `bar_qa_139_repro` in the same container, or minimal steps) before it goes in *Findings*.
- An expected value in §6 that the code shows to be wrong by design (not a bug) is reported as **SPEC** with the evidence — not as FAIL.
- Do not log defects yourself. *Findings* is the input; Cowork turns them into `DEFECT-###` files at audit.
- **Time box:** 4 hours of work. Then stop, report what ran and list the rest as BLOCKED (time).
- **2-attempt rule:** setup failing twice (stack, seed, login) → stop and report.

## 9. Guard  *(not switched on — no protected file, no Pre-decided item)*

## 10. Dry Run — walk the build steps (before Ready)
Walked by a fresh agent (general-purpose) with only Rev 1 and the repo at `origin/main` `cd4f304`, 2026-12-13, read-only. **Every number recomputed from the code:** bills 320 / 440 / 120 (seed prices `seed-menu`; ค่าเปิดขวด is a `charge` item and counts in the bill, payments and P&L revenue); refund 80 (`payment_refund` cash); held 200 + cash 240, change ฿60, the held part's `paid_at` set on completion; report revenue 880.00 (completed `payment` rows by `paid_at` — deposits live in `reservation_payment`), `openBills 3`, `final false`; P&L day revenue 880.00 (lines by business date, charge included); seats C1–C8 / T1–T6; 4 categories; owner / manager / staff = policies a0001 / a0002 / a0003.

| Row / case | Gap found | Closed by |
|---|---|---|
| Stack | health is an envelope · Turnstile calls Cloudflare (fails closed) · a copied EasySlip key would make a live check · unquoted URLs in zsh | §6 envelope + quoting lines, Turnstile note, `EASYSLIP_API_KEY=` |
| P1 | `PUT /venue-profile` strict, 16 keys; GET-only fields refused | P1 body rule |
| P2 | a past start is allowed (fallback not needed) · kind label เปิดปกติ · button เผยแพร่ + Toast | P2 |
| P3 | `note` key required on every body · IP bucket unknown from curl | `note: null`, pinned `X-Forwarded-For`, Redis key in the isolation check |
| P4 / C-04 | no "คำขอ" tab (chip รอยืนยัน) · "7 วัน" excludes T+7 · status "รอเจ้าของติดต่อกลับ" · release pre-filled +90 min | W = T+6, P4, C-04 |
| P8 / C-05 | S+1h may pass before C-05 can see the warning | P8 default start, C-05 badge "อีก 5 นาที" |
| P9 | two seats → seat chooser | P9 |
| P11 | **charge items hidden on the staff order screen** | ค่าเปิดขวด through the API |
| P12–P14 | closing a table would lower `openBills` | "do not press ปิดโต๊ะ" line |
| P14 | **`weeks` has 8 entries, not 4** | P14 |
| C-01 | manager lacks payment settings / P&L | C-01 |
| C-02 | editor messages are its own, end-before-start rolls to the next day, no event used QA Cat | C-02 |
| C-03 | changed horizon could affect C-09 / C-13 | restore step |
| C-06 | a visit has no headcount | C-06 |
| C-07 | slip refusal untestable without a key | empty key → 503 path |
| C-09 | the failing public request still counts toward limits; no phone given | C-09 phone + XFF, copies |
| C-10 / C-11 | paid-money warning, Toast, no deposit action on a pending deposit, labels | C-10, C-11 |
| C-12 | decline takes no reason; button inside the confirm dialog; R-E details | C-12 |
| C-13 | **fixed windows from the first hit; P3's window expires before phase 2** | fresh pinned IPs, exact counts, no wait |
| C-15 | field `summary.totalRevenue`; `/api/pnl` is owner-only | C-15 |
| C-16 | exact screen copy available | C-16 |
| Depends on | loose range | exact list |

Whole-brief: **A** no gates beyond `git diff --stat`; `check-brief.sh` pass · **B** every dependency merged at `cd4f304`; no open branch touches `docs/quality/qa/QA-BRIEF-139*` · **C** n/a (no design change) · **D** run proof = the QA run; needs internet for Turnstile · **E** every Read list section exists.
`Reviewed: subagent · general-purpose · BR gaps 26 closed · 2026-12-13`

## 11. Build steps
| # | Step | Done when |
|---|---|---|
| 1 | Start the stack on `bar_qa_139`, prove isolation | isolation outputs recorded |
| 2 | Phase 1: P0–P14 + C-15 | every row has a result and evidence |
| 3 | Phase 1 screen cases C-01 … C-08, C-14, C-16 (C-07 runs inside P7, C-05 waits for S-C's window) | every case has a result |
| 4 | Phase 2: C-09 … C-13 | every case has a result |
| 5 | Write the report and *Findings*; repro each FAIL on a clean DB | AC 1–3 |
| 6 | Teardown, `git diff --stat`, handoff | AC 4, AC 5 |

## Changelog
| Rev | Date | Change |
|---|---|---|
| 2a | 2026-12-13 | Times made relative so the run can start now (Field, in session, 20:23: "adjust time because i want to let it run now"): S / Q anchors, dataset requests at Q+1h / Q+1h30, phase 2 requests at P+1h, event ends 05:30 next calendar day (end of business day T), run window 12:00 – 01:00; Ready |
| 2 | 2026-12-13 | **Ready** — Field, in session, 2026-12-13 20:21 ("yep") |
| 2 | 2026-12-13 | Dry Run gaps closed (§10): charge item via API, 8 report weeks, W = T+6, pinned public IPs and exact rate-limit counts, envelope, Turnstile / EasySlip env, editor and screen copy, decline without reason |
| 1 | 2026-12-13 | Initial draft (Cowork). Field in session: "let's do QA test. write a brief for executor to QA test on built and also make it create duplicate db and redis for it's own brief" → events-reservations built slices; own Postgres + Redis containers and ports (§6 *Isolation*, AC 5), clear of BRIEF-138's |
