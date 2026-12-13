# BRIEF-147 — POS door fallback (type the code or search the name) and the owner's ticket report (ticketing slice T⑥)

| | |
|---|---|
| **Owner** | Field · **Implementer** kj (Claude Code) — Source: Field, in session, 2026-12-14 · **Auditor** Cowork |
| **Type** | Feature |
| **Link** | `Feature: ticketing` → [requirements](../features/ticketing/requirements.md) R4 · [design](../features/ticketing/design.md) *Slices* T⑥ · [ui](../features/ticketing/ui.md) CD-23 |
| **Status** | Ready · **Revision** 4 |
| **Depends on** | T④ BRIEF-143 (merged `e33bcbc` — check-in, search, report API) · BRIEF-151 (merged `7781653` — `GET /tickets/door-summary`, wrong-event `data`, DR-068) · **Unblocks** none |
| **Sections on** | `e2e` `runproof` `ui` `guard` |
| **UI** | screens (CD-23 rev 3, approved 2026-12-11, snapshot `docs/features/ticketing/design-source/CD-23/`) |
| **Run with** | build: standard / high (UI `screens`, 2 specs) · audit: standard / medium |
| **Flags** | none hard (web only, on merged API) · shows phone last 4 only (PS7) · needs a locked e2e change (P-11) |

## 1. Goal
Door staff open การจอง › ตรวจตั๋ว, pick the event, type the 6-character code (the staff-app scan is the primary path; this page is the fallback) and see ใช้ได้ / ใช้แล้ว / ผิดงาน / ไม่พบ in a large result card with border colour **and** a text badge, with the counter "เข้างาน / ขาย". A valid ticket offers ใบถัดไป for the buyer's other unused code; not found switches to name / phone search. The owner opens รายงานตั๋ว from a ticketed event row: sold vs checked in, ticket income, buyers (phone last 4) and the hold / slip summary. Requirement: R4.

## 2. Scope
**In:** door page `app/frontend/src/app/pos/reservations/door/**` (code mode + search mode) and its sub-tab ตรวจตั๋ว; ticket report page `app/frontend/src/app/pos/reservations/events/[id]/tickets/**` and a รายงานตั๋ว button on ticketed rows; route rule; API client; MSW mocks; Playwright specs. Boards `door (POS · สำรอง) + report (+ ต่อ 2, 3)`: door·1–10, ·9b, door·11–17, Journey2·1.
**Out:** staff-app scan — T⑦ (BRIEF-148) · undo check-in · sale settings (T⑧, built) · a rail link for people who hold only `ticket:check_in` (P-2) · the events-row count "ขายแล้ว 68 / 80" (locked by `events-ticket-settings.spec.ts:209`; its mock disagrees with the report mock — accepted).

## 3. Acceptance Criteria
Mock clock `NOW = 2026-12-12T13:30:00Z` (20:30 Bangkok). Door event: public fixture Vinyl Night vol.3 `e1500000-0000-4000-8000-000000000002` (13:00Z–18:00Z, `public-site.ts:42,88`). Report event: POS fixture Vinyl Night vol.3 `e1000000-0000-4000-8000-000000000002` (`mocks/events.ts:17,49-58`, published, started).
| AC | When | Then |
|---|---|---|
| 1 | Owner opens `/pos/reservations` · staff (mock staff role, now with `ticket:check_in`) · `menu_writer` (no code) opens `/pos/reservations/door` | sub-tabs การจอง · อีเวนต์ · ตรวจตั๋ว · การจอง · ตรวจตั๋ว · shared denied screen "บัญชีนี้ไม่มีสิทธิ์เข้าหน้านี้" (P-9) |
| 2 | Door page idle (door·1) | crumb "การจอง › ตรวจตั๋ว", h1 "ตรวจตั๋วที่ประตู (สำรอง)", badge "Vinyl Night vol.3 กำลังดำเนินการ"; select labelled "งานวันนี้" showing "Vinyl Night vol.3 · ส. 12 ธ.ค."; on its row, right-aligned, hint "เข้างาน / ขาย" over "72 / 80"; mode switch ตรวจรหัส / ค้นชื่อ / เบอร์; code card head "ตรวจรหัส" sub "พิมพ์รหัส 6 ตัวจากหน้าจอลูกค้า", input labelled "รหัสตั๋ว" placeholder "เช่น K7Q2MD", primary ตรวจ; info line "สแกนผ่านแอปพนักงาน · หน้านี้สำหรับพิมพ์รหัสหรือค้นชื่อ" (idle only) |
| 3 | Types `k7q2md`, presses Enter (mock 200, `otherUnused ['K7Q2ME']`, control `checkInDelayMs 500`) | input shows `K7Q2MD`; button "กำลังตรวจ…" disabled while pending (Journey2·1); one `POST /api/tickets/check-in` `{ eventId, code: 'K7Q2MD' }`; inside the code card a green card badge ใช้ได้, `K7Q2MD`, "คุณบี · ใบที่ 1 / 2", "เช็กอินแล้ว 20:14 · Vinyl Night vol.3 · อีก 1 ใบยังไม่เข้า", primary "ใบถัดไป (K7Q2ME)"; Toast "เช็กอิน K7Q2MD แล้ว" / "คุณบี · ใบที่ 1 / 2"; counter "73 / 80" (refetched); input cleared and focused; info line hidden (door·2) |
| 4 | Presses ใบถัดไป (K7Q2ME) | one check-in request for `K7Q2ME`; its own result card; counter "74 / 80" |
| 5 | `K7Q2MD` again (`TICKET_USED` `{checkedInAt 13:14Z, checkedInByName 'แนน'}`) · `P4X9TA` (`TICKET_WRONG_EVENT` `{eventTitle 'Vinyl Night vol.2', startsAt 2026-11-14T13:00Z}`) · `K7Q2NX` (`TICKET_NOT_FOUND`) · input `AB1` | red card ใช้แล้ว "ตั๋วนี้เข้างานไปแล้ว" / "เช็กอิน 20:14 โดย แนน — ถ้าลูกค้ายืนยันว่ายังไม่เข้า ให้เรียกผู้จัดการ" (door·3) · amber card ผิดงาน "ตั๋วของงานอื่น" / "Vinyl Night vol.2 · ส. 14 พ.ย. 2569 — ใช้คืนนี้ไม่ได้" (door·4) · grey card ไม่พบ "ไม่พบรหัสนี้" / "ตรวจตัวอักษรอีกครั้ง (รหัสไม่มี I, O, 0, 1) หรือค้นจากชื่อ / เบอร์" + secondary ค้นชื่อแทน → search mode, search field empty and focused (door·5) · inline "รหัสตั๋วต้องมี 6 ตัว", no request |
| 6 | After `K7Q2MD` checked in: search mode, types `บี` · `ปิยะ` | after 300 ms one `GET /api/tickets/search?eventId=…&q=บี`; card head "ค้นชื่อ / เบอร์" sub "เมื่อพิมพ์รหัสไม่ได้", field labelled "ค้นชื่อ / เบอร์" placeholder "ชื่อ หรือ 4 ตัวท้ายของเบอร์"; rows (name over phone): คุณบี `•••• 4421` K7Q2MD ใช้แล้ว (neutral) · คุณบี `•••• 4421` K7Q2ME ใช้ได้ (success) + เช็กอิน · คุณบีม `•••• 0917` M2R8TC ใช้ได้ + เช็กอิน (door·6) · "ไม่พบผู้ซื้อชื่อ "ปิยะ" ในงานนี้ — ลองเบอร์โทร หรือให้ลูกค้าเปิดลิงก์ตั๋ว" (door·7) |
| 7 | Presses เช็กอิน on row `K7Q2ME` | one check-in request; code mode with that result card |
| 8 | Owner on การจอง › อีเวนต์ | a รายงานตั๋ว button (`aria-label` exactly `รายงานตั๋ว <title>`) on published ticketed rows only, after the night-report button and before edit; it opens `/pos/reservations/events/<id>/tickets` |
| 9 | Report (Vinyl Night vol.3, started) | crumb "การจอง › อีเวนต์ › รายงานตั๋ว", h1 "ตั๋ว · Vinyl Night vol.3"; tiles ขาย `80` "จาก 80 ที่ · เต็ม" (tone up) · เข้างาน `73` "91.3 %" · ยังไม่มา `7` · ค่าตั๋ว (รายได้อื่น) `฿22,500.00` "30 × ฿250.00 + 50 × ฿300.00"; buyers table heads ผู้ซื้อ · ใบ · ชำระเมื่อ · เข้างาน, rows คุณบี (`•••• 4421` under the name) · 2 · "10 ธ.ค. 21:03" · "1 / 2" … คุณจอย … "5 ธ.ค. 09:15 · early bird"; a purged phone row shows "ลบแล้ว (PDPA)"; card "การถือที่ + สลิป ทั้งงาน" beside the table with ถือที่ทั้งหมด 41 · ชำระแล้ว (รวมสลิปช้า 2) 30 (80 ใบ) · หมดเวลา ไม่ชำระ 10 · ในนั้น สลิปช้า — ออกตั๋วได้ 2 · สลิปช้า — เต็ม (คืนเงินนอกระบบ) 1 (door·11) |
| 10 | Report before start (clock 11:30Z) · `sold 0` · pending · 500 · 404 · staff opens the URL | info Alert "งานยังไม่เริ่ม" / "เช็กอินเริ่มนับเมื่อพนักงานตรวจตั๋วที่ประตู", เข้างาน `0` "ยังไม่เริ่ม", ยังไม่มา `80`, rows "0 / qty" (door·12) · tiles `0` with deltas "จาก 80 ที่", "—", "—", "—" and "ยังไม่มีการขายตั๋ว" / "เผยแพร่อีเวนต์แบบขายตั๋วแล้วแชร์ลิงก์หน้าเว็บ — ตั๋วที่ขายได้จะขึ้นที่นี่", no table or holds card (door·13) · skeleton labelled "กำลังโหลดรายงานตั๋ว" (door·16) · danger Alert "โหลดรายงานตั๋วไม่สำเร็จ" / "ตรวจการเชื่อมต่อแล้วลองอีกครั้ง · ตั๋วและการเช็กอินไม่หาย" + ลองอีกครั้ง, no tiles (door·17) · "ไม่พบรายงานตั๋ว" (P-7) · shared denied (door·14, P-9) |
| 11 | Viewports 1024 and 390 | door search 1024 (door·8), door valid 390 (door·9), search 390 (door·9b), report 390 (door·15: 2-column tiles, columns ผู้ซื้อ · ใบ · เข้างาน, holds card below); no horizontal scroll inside `main` |

## 4. Code map
| File | Owns |
|---|---|
| `app/frontend/src/lib/permissions/pos-routes.ts` (+ `pos-routes.test.ts` door line) | rule `/^\/pos\/reservations\/door(\/|$)/` → `["ticket:check_in"]`, before the bookings rule (P-2) |
| `app/frontend/src/app/pos/reservations/_components/ReservationsSubTabs.tsx` | third tab; widen the `href` union and the selection (P-2) |
| `app/frontend/src/app/pos/reservations/door/page.tsx` + `_components/**` · `_hooks/**` · `_lib/**` (new) | door page (P-3 … P-6) |
| `app/frontend/src/app/pos/reservations/events/[id]/tickets/page.tsx` + `_components/**` · `_hooks/**` · `_lib/**` (new) | ticket report (P-7) |
| `app/frontend/src/app/pos/reservations/events/_components/TicketReportButton.tsx` (new) · `EventCards.tsx:20` · `EventsTable.tsx:29,49` · `_lib/row.ts` (+ `row.test.ts`) | entry button, predicate `canTicketReport`, action column `w-28` → `w-40` (P-8) |
| `app/frontend/src/lib/api/ticket-door.ts` (new — `lib/api/tickets.ts` is the kitchen client) | `checkInTicket`, `searchTickets`, `getDoorSummary`, `getTicketReport` |
| `app/frontend/src/mocks/ticket-door.ts` (+ `ticket-door.test.ts`) (new) · `mocks/handlers.ts` · `mocks/permissions.ts:28` | handlers, controls, staff role code (P-10) |
| `app/frontend/src/app/pos/settings/policies/_components/PoliciesScreen.test.tsx:40-41,72-73` | staff policy now 15 codes: "15 สิทธิ์", `toHaveLength(16)` (comment: BRIEF-147 P-10) |
| `app/frontend/e2e/ticket-door.spec.ts` · `ticket-report.spec.ts` (new) | AC 1–7, 11 · AC 8–11 |
| `app/frontend/e2e/bookings.spec.ts:131,142` · `events-cms.spec.ts:181,182` | locked tab lists (P-11) |
| `docs/features/ticketing/design.md` | last step: *Slices* T⑥ row built; *Code map* door row (`:119`) → `pos/reservations/door/**` and a new row `pos/reservations/events/[id]/tickets/**` (ticket report) |

## Read list
| File | Section / rows | Why |
|---|---|---|
| `docs/features/ticketing/ui.md` | *Screens* row "door (POS · สำรอง) + report" · matrix rows Door (POS), Door search (POS), Report · *Action table* rows "Check in by code …", "Search", "Report" · *Behaviour decisions* 2, 4, 5, 6 | states |
| `docs/features/ticketing/design-source/CD-23/project/Screen.dc.html` (`RES`, `DR`, `RP`, `DN`, `PAGES`, `TOASTS` and the markup around `DR.*` / `RP.*` — one long line: dump with `git show` and read with python `find`; grep with a greedy regex hangs) · `Door.dc.html` · `Door2.dc.html` · `Door3.dc.html` | boards | copy, layout |
| `app/packages/contracts/src/schemas/tickets.ts:84-181` | check-in, search, door summary, report schemas | exact shapes |
| `app/backend/src/modules/events/infrastructure/http/ticket-door.controller.ts:30-102` · `application/ticket-errors.ts:76-90` | routes, permissions, codes | refusals |
| `app/frontend/src/app/pos/reservations/events/[id]/report/**` (BRIEF-115) · `events/_lib/when.ts:4-31` | `ReportScreen`, `ReportHeader`, `ReportTile`, `ReportSkeleton`, `ReportRefusal`, `report-view.ts`; `formatDay` and the fixed weekday table | the sibling report, Thai dates |
| `app/frontend/src/app/pos/_components/RequirePermission.tsx` · `lib/permissions/pos-routes.ts` · `pos/menu/page.tsx:9` | route gate · `useSearchParams` + `Suspense` | patterns |
| `app/frontend/e2e/events-cms.spec.ts:36,175-185` · `bookings.spec.ts:39,123-145` | `asRole`, tab assertions | conventions, P-11 |

## 5. Gates
**Setup:** `pnpm install` · `pnpm --filter @bar/contracts build`
**Local gates:**
```bash
pnpm --filter @bar/frontend lint && pnpm --filter @bar/frontend typecheck && pnpm --filter @bar/frontend test
pnpm --filter @bar/frontend test:e2e e2e/ticket-door.spec.ts e2e/ticket-report.spec.ts e2e/bookings.spec.ts e2e/events-cms.spec.ts e2e/events-report.spec.ts e2e/pos-permissions.spec.ts
```
**CI:** the full suite, read with `bash scripts/field-kit/ci-wait.sh` after S, each fix and H.

## 6. Acceptance test plan  *(e2e)*
Executor writes both specs and the P-11 edits at Step 0, runs the new specs red, commits as `test(BRIEF-147): acceptance (red)` with trailer `Approved-by: Field (e2e-change)`. Conventions from `events-cms.spec.ts` / `bookings.spec.ts`: a local `asRole(page, role)` (sessionStorage `pos-mock-role`, as `events-cms.spec.ts:36`), request tracking, `PROOF` screenshots. Clock `page.clock.setFixedTime(NOW)`; AC 10 "before" uses `2026-12-12T11:30:00Z`. Mock behaviour is P-10.
| AC | Given | When | Then | File |
|---|---|---|---|---|
| 1 | owner · `asRole("staff")` · `asRole("menu_writer")` | open | tab texts · denied text | `ticket-door.spec.ts` |
| 2 | owner | open `/pos/reservations/door` | AC 2 texts, select value, counter | same |
| 3–4 | `checkInDelayMs 500` | type `k7q2md` + Enter · ใบถัดไป | pending label; body; card texts; toast; counter `73 / 80` then `74 / 80`; input empty and focused | same |
| 5 | — | `K7Q2MD` twice · `P4X9TA` · `K7Q2NX` · `AB1` | 4 states; ค้นชื่อแทน switches mode with the field focused; `AB1` sends nothing | same |
| 6–7 | `K7Q2MD` checked in first | search `บี` · `ปิยะ` · เช็กอิน on `K7Q2ME` | 1 search request per term; rows and tones; hint; check-in + code mode | same |
| 8 | owner | events list | `getByLabel(/^รายงานตั๋ว /)` count = published ticketed rows; click → URL | `ticket-report.spec.ts` |
| 9 | report mock | open | tiles, rows, PDPA row, 5 hold lines | same |
| 10 | clock 11:30Z + `reportBefore` · `reportEmpty` · `reportDelayMs` · `reportStatus 500 / 404` · staff | open | each state | same |
| 11 | 1024 · 390 | door search, door valid, report | `main` `scrollWidth <= clientWidth`; screenshot each | both |
Unit (`*.test.ts` beside the file): result-card copy per outcome (incl. null `checkedInByName`, 0 other unused), wrong-event date line, report tile maths (`toFixed(1)` percent, `เต็ม`, null capacity, empty deltas), hold lines, picker default, `canTicketReport`.

## 7. Run proof  *(runproof)*
Live stack on a throwaway database, from the repo root, zsh-safe (BRIEF-099 §7 setup + BRIEF-140 / BRIEF-151 data). Ports 3010 and 3011 must be free first (`lsof -i :3010 -i :3011`); if another session holds them, wait — never stop processes this run did not start.
```bash
docker compose -f infra/docker-compose.yml up -d postgres redis
docker compose -f infra/docker-compose.yml exec -T postgres psql -U bar -c 'create database bar_proof_147'
(cd app/backend && PGDATABASE=bar_proof_147 pnpm migration:run && PGDATABASE=bar_proof_147 pnpm seed:venue)
(cd app/backend && { DEMO_LOGIN_ENABLED=true PGDATABASE=bar_proof_147 pnpm start:dev > /tmp/api.log 2>&1 & echo $! > /tmp/api.pid; })
until curl -sf localhost:3011/api/health > /dev/null; do sleep 2; done
(cd app/frontend && { NEXT_PUBLIC_API_URL=http://localhost:3011/api NEXT_PUBLIC_DEMO_LOGIN=enabled NEXT_PUBLIC_API_MOCKING=disabled pnpm dev > /tmp/web.log 2>&1 & echo $! > /tmp/web.pid; })
until curl -sf localhost:3010 > /dev/null; do sleep 2; done
curl -s -c /tmp/j -H 'content-type: application/json' -d '{"role":"owner"}' localhost:3011/api/auth/demo-login
START=$(node -pe 'new Date(Date.now() - 36e5).toISOString()')
END=$(node -pe 'new Date(Date.now() + 4 * 36e5).toISOString()')
EV=$(curl -s -b /tmp/j -H 'content-type: application/json' -d "{\"kind\":\"ticketed\",\"categoryId\":null,\"title\":\"Vinyl Night vol.4\",\"posterKey\":null,\"description\":null,\"startsAt\":\"$START\",\"endsAt\":\"$END\",\"performer\":\"DJ Mod\",\"performerFee\":null,\"ticketPrice\":\"300.00\",\"earlyBirdPrice\":null,\"earlyBirdUntil\":null,\"capacity\":80,\"maxPerOrder\":6,\"maxPerPhone\":10}" localhost:3011/api/events | node -pe 'JSON.parse(require("fs").readFileSync(0)).data.id')
test -n "$EV"
curl -s -b /tmp/j -X POST "localhost:3011/api/events/$EV/publish"
docker compose -f infra/docker-compose.yml exec -T postgres psql -U bar bar_proof_147 -c "WITH h AS (INSERT INTO ticket_hold (event_id, buyer_name, buyer_phone, consent_at, qty, unit_price, amount, qr_payload, expires_at, status, paid_at, phone_purge_at) VALUES ('$EV', 'คุณบี', '0810004421', now(), 2, 300.00, 600.00, 'x', now() + interval '15 minutes', 'paid', now(), now() + interval '30 days') RETURNING id) INSERT INTO ticket (event_id, hold_id, code_hash, short_code) SELECT '$EV', h.id, md5('$EV' || c) || md5(c || '$EV'), c FROM h, (VALUES ('A2B3C4'), ('K7Q2MD')) AS v(c)"
```
If publishing an event whose start is in the past is refused, record the response, create it with `START` = now + 2 min, publish, and wait 2 minutes. Then in a browser on `http://localhost:3010` (a throwaway Playwright script is fine; not committed): demo login staff → การจอง › ตรวจตั๋ว (event "Vinyl Night vol.4") → type `k7q2md` → ใช้ได้ card + "1 / 2" counter (screenshot) → type it again → ใช้แล้ว card (screenshot) → ค้นชื่อ / เบอร์ `บี` (screenshot). Demo login owner → อีเวนต์ › รายงานตั๋ว on that row → sold 2, checked in 1, `฿600.00` (screenshot). Stop:
```bash
kill $(cat /tmp/api.pid) $(cat /tmp/web.pid)
docker compose -f infra/docker-compose.yml exec -T postgres psql -U bar -c 'drop database bar_proof_147'
```
One screenshot per screen AC from the e2e runs (mock data) at the board sizes (1280 · 1024 · 390) goes to `.field-kit/proof/`.

## 8. UI  *(ui)*
`screens` — CD-23 rev 3 boards above. Layout from the boards: door column max-width 720 px; buttons ตรวจ (scan-line, primary), ใบถัดไป (check, primary), ค้นชื่อแทน (search, secondary), เช็กอิน (user-check, secondary); report holds card beside the table on desktop (320 px under 1100 px wide, 400 px otherwise), below it at 390. Deviations (each a P-item): shared POS denied screen instead of the board's permission-named copy (P-9) · the รายงานตั๋ว button is not drawn (P-8) · report 404 copy not drawn (P-7) · report head keeps the BRIEF-115 back link (board `back: false`; P-7).

## 9. Guard — unlocks and pre-decided items  *(Source: Field, in session, 2026-12-14 — "Approve all": P-1 … P-11, the unlocks and the P-11 e2e-change; P-3 event list = public list and future-event check-in allowed, answered separately)*
**Unlocked protected files:** `docs/features/ticketing/design.md` (*Slices* T⑥ row, *Code map* door row `:119` and one new report row) · locked e2e `bookings.spec.ts:131`, `:142`, `events-cms.spec.ts:181`, `:182` (P-11 only).
- **P-1 Routes:** door `/pos/reservations/door`, report `/pos/reservations/events/[id]/tickets` (board crumbs); the report route is already gated `event:manage` (`pos-routes.ts:27`).
- **P-2 Tab and rule:** tab `{ id: 'door', label: 'ตรวจตั๋ว', href: '/pos/reservations/door', code: 'ticket:check_in' }` third; selected when the path starts with `/pos/reservations/door`. Route rule before the bookings rule. Rail rule for `/pos/reservations` unchanged: every seeded role with `ticket:check_in` also holds `reservation:write` or `event:manage` (`TicketingCore.ts:6`, `EventsCore.ts:99-104`); a holder of only `ticket:check_in` reaches the door by URL.
- **P-3 Event picker:** `getPublicEvents()` (`GET /public/events`, no permission, `lib/api/public.ts:21`) filtered to `kind === 'ticketed'`, sorted by `startsAt`; default = the one with `startsAt ≤ now < endsAt`, else the next to start; label `<title> · <formatDay(startsAt)>`; selection in the URL `?event=<id>` (unknown id → the default); page wrapped in `Suspense` for `useSearchParams` (`pos/menu/page.tsx:9`). The public list drops an event once `endsAt` passes while the door API accepts it 12 h more — accepted. While the list loads: picker and inputs disabled, counter "—"; list fails → the shared `LoadError` with ลองอีกครั้ง (refetch) in place of the door card. No events → info line "ยังไม่มีอีเวนต์ขายตั๋วที่ตรวจได้", inputs disabled. Changing the event clears the result card, the typed code and the search term. Badge "<title> กำลังดำเนินการ" (390: "กำลังดำเนินการ") only while now is inside the selected event. A future event can be picked and checked in (the API does not check time).
- **P-4 Counter:** `GET /tickets/door-summary?eventId` → "{checkedIn} / {sold}" under the hint "เข้างาน / ขาย"; invalidated after each 200 check-in; on error "—".
- **P-5 Code mode:** input upper-cases and drops spaces; `TicketCodeSchema` before sending (its message inline); Enter or ตรวจ; one request in flight. Valid body "เช็กอินแล้ว HH:mm · <selected event title> · อีก N ใบยังไม่เข้า" (last part dropped when N = 0, N = `otherUnused.length`); ใบถัดไป = `otherUnused[0]`, pressing it checks that code in. Used body without " โดย …" when `checkedInByName` is null. Wrong-event date = `formatDay(startsAt)` + " " + (Bangkok year + 543) — not `Intl` buddhist (Node prints "เสาร์", `when.ts:4`). Other errors → danger card "ตรวจไม่สำเร็จ — ลองอีกครั้ง". Toast only on valid. Input cleared and focused after every answer.
- **P-6 Search mode:** at ≥ 2 characters after 300 ms; rows in the API's order; phone `•••• <last4>`, null → "ลบแล้ว (PDPA)"; status from `checkedInAt`; เช็กอิน runs P-5 and switches to code mode; empty → the board hint with the typed term; error → "ค้นไม่สำเร็จ — ลองอีกครั้ง". ค้นชื่อแทน opens search with the field empty and focused. Switching mode with the switch keeps the result card, the typed code and the search term.
- **P-7 Report:** title "ตั๋ว · <title>" from `useEvents()` (BRIEF-115 pattern), "ตั๋ว" while the list is loading or failed; before = that event's `startsAt > now` (unknown while loading → not before); empty = `sold === 0`. Tiles: ขาย `sold`, "จาก {capacity} ที่" + " · เต็ม" and tone up when `sold ≥ capacity` (null capacity → "—"); เข้างาน `checkedIn`, `(checkedIn / sold × 100).toFixed(1) + " %"` (before → "ยังไม่เริ่ม"; sold 0 → "—"); ยังไม่มา `notArrived` (sold 0 → "—"); ค่าตั๋ว `formatTHB(revenue)`, delta `revenueByPrice` as "{qty} × {formatTHB(unitPrice)}" joined " + " ("—" when empty). Buyers: paid "d MMM HH:mm" (Thai short month, Bangkok, no weekday — export the `dayMonth` formatter from `when.ts:6`) + " · early bird"; "{checkedIn} / {qty}". Hold lines as AC 9 from `holds`. 404 → `ReportRefusal` with "ไม่พบรายงานตั๋ว" / "อีเวนต์นี้ไม่ได้ขายตั๋ว". Back link to อีเวนต์ as in `ReportHeader`.
- **P-8 Entry button:** `TicketReportButton` (lucide `Ticket`, ghost icon button as `ReportButton`, `aria-label` exactly `รายงานตั๋ว ${title}` — `events-report.spec.ts:90,106,114` match `/^รายงาน /` and must not count it) on rows where `kind === 'ticketed' && status === 'published'` (`canTicketReport`, any time), after `ReportButton`, before `EditButton`, in table and cards; action column `w-28` → `w-40` for three buttons.
- **P-9 Denied:** the shared `RequirePermission` → `Forbidden` screen for both pages, as every POS page.
- **P-10 Mocks** (`mocks/ticket-door.ts`, in-memory store reset on page load; controls in sessionStorage `mock-ticket-door`): door codes on the public fixture event — `K7Q2MD`, `K7Q2ME` (คุณบี `4421`, position 1 / 2 of qty 2) and `M2R8TC` (คุณบีม `0917`) start unused; a valid check-in stores `checkedInAt 2026-12-12T13:14:00Z`, `checkedInByName 'แนน'`, and answers `otherUnused` = the same buyer's unused codes; a used code answers `TICKET_USED` with the stored pair; `P4X9TA` → `TICKET_WRONG_EVENT` (Vinyl Night vol.2, 2026-11-14T13:00Z); other valid codes → `TICKET_NOT_FOUND`. Search filters the store by name or phone last 4. Summary `{ sold: 80, checkedIn: 72 + check-ins in the store }`. Report fixture keyed on `e1000000-0000-4000-8000-000000000002` (board numbers, buyers คุณบี, คุณบีม, คุณจอย (early bird), คุณต่อ, plus one with `phoneLast4 null`); other ids → 404 `NOT_FOUND`. Controls: `checkInDelayMs`, `summaryFail`, `reportBefore` (`checkedIn 0`, `notArrived 80`, buyers `0 / qty`), `reportEmpty`, `reportDelayMs`, `reportStatus`. `mocks/permissions.ts`: `staff: [...STAFF_CODES, "inventory:open_container", "reservation:write", "ticket:check_in"]` — the staff entry only (the real Staff policy has it, `TicketingCore.ts:6`).
- **P-11 Locked e2e edits** (Step 0, `Approved-by: Field (e2e-change)`): `bookings.spec.ts:131` → `["การจอง", "อีเวนต์", "ตรวจตั๋ว"]` · `:142` → `["การจอง", "ตรวจตั๋ว"]` · `events-cms.spec.ts:181` `toHaveCount(2)` → `toHaveCount(3)` · `:182` → `["การจอง", "อีเวนต์", "ตรวจตั๋ว"]`. Test titles at `bookings.spec.ts:124,138` ("both sub-tabs", "one sub-tab") updated to "all sub-tabs" / "two sub-tabs". The new tab is the only cause.

## 10. Dry Run
`Reviewed: subagent · standard · BR gaps 15 closed · 2026-12-14` (walk against `origin/main` 7781653).
| Step | Walk result | Closed by |
|---|---|---|
| 0 | `onlyPermissions` is a vitest node handler (`permissions.ts:86`, used `RequirePermission.test.tsx:55`) — Playwright roles come from sessionStorage; `events-cms.spec.ts:181` `toHaveCount(2)` also breaks | AC 1 uses `menu_writer` (`permissions.ts:30`); P-11 adds `:181` |
| 1 | `lib/api/tickets.ts` exists (kitchen client, `useTicketBoard.ts:6`); kitchen MSW routes `*/api/tickets`, `*/api/tickets/:id/<verb>` (`handlers.ts:806-817`) do not collide; staff code breaks `PoliciesScreen.test.tsx:41,73` via `mocks/iam.ts:42`; mock time and staff name not fixed | `ticket-door.ts` names; code map row for `PoliciesScreen.test.tsx`; P-10 fixed `checkedInAt` / 'แนน', store shared by search |
| 2 | rail and guard both read `RULES` (`pos-routes.ts:3`), staff rail count `pos-permissions.spec.ts:17` unchanged; `TABS.href` 2-literal union (`ReservationsSubTabs.tsx:8`), selection two-way (`:19`); door page inside `reservations/layout.tsx:6`; `pos-routes.test.ts` asserts every rule | code map widened; `pos-routes.test.ts` line |
| 3 | `getPublicEvents` same client, no auth; `publicSiteHandlers` registered for POS e2e (`handlers.ts:752`); NOW inside the public Vinyl Night vol.3; `formatDay` (`when.ts:31`); `Intl` buddhist prints "เสาร์" in Node | P-3, P-5 date rule; AC 2 board labels |
| 4 | search 404 after 12 h unreachable from the picker; fixture conflict with AC 3 | AC 6 Given "after K7Q2MD"; P-6 focus rule |
| 5 | POS id `e1000000-…-000000000002` ≠ public id; action column `w-28` fits 2 buttons; reuse bound unclear; empty-state deltas, before clock | P-7, P-8, P-10 report key; AC 10 clock; Builder's choice row |
| 6 | §7 chained two setups (two APIs, two DBs, bare SQL); `event` has no time CHECK (`EventsCore.ts:3,37`) | §7 one block on `bar_proof_147`, event created tonight without early bird |
Contract notes: check-in checks neither status nor time (`ticket-door.controller.ts:35`); search / summary 404 after 12 h; report 404 for non-ticketed ids (`:44-48`); check-in result has no event title (title from the picker). `tickets.ts:150` comment says "30 early bird × ฿250.00"; the board and AC 9 drop "early bird" — the board wins. Checks A–E: gates exist; depends-on merged; no overlap with open branches (`feat/BRIEF-152-public-header-contact-row` is public header only); run proof feasible; Read list filled.

**Builder's choice**
| Item | Bound |
|---|---|
| Component split inside the two new route folders | may import `events/_lib/when.ts` and `events/[id]/report/_components/{ReportHeader, ReportTile, ReportRefusal}`; no new shared component except `TicketReportButton` |
| Unit-test structure | `*.test.ts` beside the file |

## 11. Build steps
| # | Step | Done when |
|---|---|---|
| 0 | Write both specs + P-11 edits → new specs red → lock commit, push | red output in handoff |
| 1 | API client + mocks + staff role code + `PoliciesScreen.test.tsx` (+ tests) | unit green |
| 2 | Route rule + sub-tab (+ `pos-routes.test.ts`) | AC 1 green, P-11 lines green |
| 3 | Door `_lib` (copy, dates, picker default) + code mode + counter | AC 2–5 green |
| 4 | Search mode | AC 6–7 green |
| 5 | Entry button + report page | AC 8–10 green |
| 6 | Viewports, gates, run proof, screenshots, `design.md` | all green |

## Changelog
| Rev | Date | Change |
|---|---|---|
| 1 | 2026-12-13 | Initial draft (Cowork, from design.md *Slices* T⑥) |
| 1 | 2026-12-14 | DR-068 (Field, in session): door counter and wrong-event name come from BRIEF-151 |
| 2 | 2026-12-14 | Full draft (Cowork) — BRIEF-151 merged: ACs from the boards, event picker via the public list, e2e-change for the tab lists, P-1 … P-11 |
| 3 | 2026-12-14 | Dry Run (subagent, 15 gaps) closed: `ticket-door.ts` naming, `events-cms.spec.ts:181` + `PoliciesScreen.test.tsx`, fixed mock time and shared store, Thai date rule, board labels and layout, report key and before clock, entry-button column, one-block run proof |
| 3 | 2026-12-14 | Ready — Field approved P-1 … P-11 (public events list for the picker, future-event check-in allowed, e2e-change P-11) in session; implementer KJ |
| 4 | 2026-12-14 | Builder's brief check (KJ, 3 gaps) closed — Field approved in session: run proof stops only its own API / web by PID and waits for free ports; P-3 loading / error state of the event list; P-3 / P-6 what changing the event or mode keeps |
