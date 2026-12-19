# BRIEF-148 — Staff app scans the e-ticket QR at the door, with a typed-code fallback (ticketing slice T⑦)

| | |
|---|---|
| **Owner** | Metee · **Implementer** metee (executor agent writes code + tests; Metee reviews — DR-030 / DR-064) — Source: Field, in session, 2026-12-18 (handed back to Metee for Semester 2; DR-064 Metee decisions apply again) · **Auditor** Cowork |
| **Type** | Feature |
| **Link** | `Feature: ticketing` → [requirements](../features/ticketing/requirements.md) R4 · I-1 · [design](../features/ticketing/design.md) *Slices* T⑦ · [ui](../features/ticketing/ui.md) CD-23 · [DR-042](../decisions/DR-042-ticket-qr-scan.md) |
| **Status** | Ready · **Revision** 3 |
| **Depends on** | T④ BRIEF-143 (merged — check-in API) · BRIEF-151 (merged `7781653` — `GET /tickets/door-summary`, wrong-event `data`, DR-068) · **BRIEF-077** (merged #236 — installs `expo-camera` and its config plugin, P-1) · **Unblocks** none |
| **Sections on** | `e2e` `runproof` `ui` `guard` |
| **UI** | screens (CD-23 rev 3, approved 2026-12-11, snapshot `docs/features/ticketing/design-source/CD-23/`) |
| **Run with** | build: standard / high (UI `screens`, camera) · audit: standard / medium |
| **Flags** | new pattern for ticketing (camera scan — the package arrives with BRIEF-077) · no hard flag |

## 1. Goal
Door staff open อื่นๆ › ตรวจตั๋ว in the staff app, pick the event, point the camera at the guest's e-ticket QR (it holds the 6-character code) and get ใช้ได้ (with ใบถัดไป, card closes after 2 s) / ใช้แล้ว / ผิดงาน / ไม่พบ, with the counter "เข้างาน n / m". When the camera is refused or a code will not scan, they type the code. Same endpoint as the POS door (`POST /tickets/check-in`). Requirement: R4 (staff-app scan primary — DR-042 B).

## 2. Scope
**In:** on อื่นๆ a "คืนนี้มีงานขายตั๋ว" shortcut card and a ตรวจตั๋ว row; event list; scan screen; type-code screen; result card; camera-denied state; `ticket:check_in` denied state — boards `DoorApp.dc.html` app·1–10 and `Journey3.dc.html` (journey-2-app). Routes `app/mobile/src/app/door/**`. The shared camera permission text in `app.config.ts` (P-1).
**Out:** POS door (T⑥) · offline scanning (cut feature) · new endpoints (the app reads `GET /public/events`, `GET /tickets/door-summary` and posts `POST /tickets/check-in` — all existing, `mobile.md` *Scope*) · the board's other อื่นๆ rows (ฝากขวด, การแจ้งเตือน) and its restyled logout row · the board's 4th tab กะของฉัน (staff-schedule) · haptics / sound (a new package).

## 3. Acceptance Criteria
Mock clock 2026-12-12T13:30:00Z (20:30 Bangkok). Mock events (P-9): Vinyl Night vol.3 (`e1500000-0000-4000-8000-000000000002`, 13:00Z–18:00Z, sold 80) and Jazz & Gin (`e1500000-0000-4000-8000-000000000004`, 2026-12-19T13:00Z–18:00Z, sold 34). Mock staff permissions include `ticket:check_in` (P-9). All times and dates show in Bangkok time whatever the phone's zone (P-6).
| AC | When | Then |
|---|---|---|
| 1 | Staff with `ticket:check_in` opens อื่นๆ | card hint "คืนนี้มีงานขายตั๋ว", "เข้างาน 72 / 80", title "ตรวจตั๋ว · Vinyl Night vol.3", primary "เปิดกล้องตรวจตั๋ว" (opens the scan screen for that event); row ตรวจตั๋ว "สแกน QR ตั๋วที่ประตู" with chevron (opens the event list); staff card and ออกจากระบบ unchanged (app·1) |
| 2 | Without `ticket:check_in` · no event tonight · permissions still loading | no card, no row · row only · no card, no row |
| 3 | Event list | header back (a11y "ย้อนกลับ") + "ตรวจตั๋ว"; title "เลือกงานที่จะตรวจ"; rows "Vinyl Night vol.3" / "ส. 12 ธ.ค. · 20:00 · ขาย 80 ใบ" badge คืนนี้ (success) · "Jazz & Gin" / "ส. 19 ธ.ค. · 20:00 · ขาย 34 ใบ" badge ยังไม่ถึง (neutral); a row opens its scan screen (app·2); loading Spinner · empty "ยังไม่มีงานขายตั๋วที่ตรวจได้" · error "โหลดรายการงานไม่สำเร็จ" + ลองอีกครั้ง |
| 4 | Scan screen, camera allowed | header "ตรวจตั๋ว · สแกน"; row "Vinyl Night vol.3" left, "เข้างาน 72 / 80" right; camera with "เล็ง QR บนหน้าจอลูกค้า"; secondary พิมพ์รหัส (app·3) |
| 5 | A QR holding `A2B3C4` is read (mock 200, `otherUnused ['K7Q2MD']`) | Spinner over the camera while in flight; one `POST /tickets/check-in` `{ eventId, code: 'A2B3C4' }`; bottom card over the camera: badge ใช้ได้, `A2B3C4`, "คุณบี · ใบที่ 1 / 2", "เช็กอินแล้ว 20:14 · Vinyl Night vol.3 · อีก 1 ใบยังไม่เข้า", primary "ใบถัดไป (K7Q2MD)", line "กลับไปสแกนใน 2 วิ"; counter "73 / 80"; after 2 s the card is gone (app·4, J2-app·1) |
| 6 | The same QR is read 5 times while in flight or while the card shows · read again within 3 s after the card closes | one request · no request |
| 7 | Presses ใบถัดไป (K7Q2MD) before the 2 s | one request for `K7Q2MD`; its own card (no ใบถัดไป — `otherUnused` empty); the 2 s timer restarts |
| 8 | Reads: `A2B3C4` again (`TICKET_USED` `{checkedInAt 13:14Z, checkedInByName 'แนน'}`) · `P4X9TA` (`TICKET_WRONG_EVENT` `{eventTitle 'Vinyl Night vol.2', startsAt 2026-11-14T13:00Z}`) · `K7Q2NX` (`TICKET_NOT_FOUND`) · a QR with `https://example.com` | ใช้แล้ว "ตั๋วนี้เข้างานไปแล้ว" / "เช็กอิน 20:14 โดย แนน — ถ้าลูกค้ายืนยันว่ายังไม่เข้า ให้เรียกผู้จัดการ" (app·5) · ผิดงาน "ตั๋วของงานอื่น" / "Vinyl Night vol.2 · ส. 14 พ.ย. 2569 — ใช้คืนนี้ไม่ได้" (app·6) · ไม่พบ "ไม่พบรหัสนี้" / "ตรวจตัวอักษรอีกครั้ง (รหัสไม่มี I, O, 0, 1) หรือกด พิมพ์รหัส" (app·7) · ไม่พบ card with code "—", no request; each non-valid card stays until secondary "สแกนใบถัดไป" |
| 9 | Permission not loaded · refused with `canAskAgain false` · not asked (`canAskAgain true`) → asked once on entry → refused | Spinner in the camera area, no camera · Alert "แอปยังไม่ได้รับสิทธิ์ใช้กล้อง" / "เปิดสิทธิ์กล้องในการตั้งค่าเครื่อง หรือพิมพ์รหัสแทน" + primary พิมพ์รหัสแทน (opens type-code), secondary พิมพ์รหัส hidden (app·9) · request called once, then the same Alert |
| 10 | Type-code screen: types `k7q2md` → ตรวจ · types `AB1` | header "ตรวจตั๋ว · สแกน"; title "พิมพ์รหัส 6 ตัว", hint "ตัวพิมพ์ใหญ่อัตโนมัติ · รหัสไม่มี I, O, 0, 1", input labelled "รหัสตั๋ว" placeholder "เช่น K7Q2MD" (max 6), shows `K7Q2MD`; one request; the same result card on this screen with the same rules (2 s close, ใบถัดไป, สแกนใบถัดไป closes the card); input cleared and focused · inline "รหัสตั๋วต้องมี 6 ตัว", no request; secondary กลับไปสแกน calls `router.back` (app·8) |
| 11 | A door screen opened without `ticket:check_in` (deep link, or check-in answers 403) | header "ตรวจตั๋ว"; title "คุณยังตรวจตั๋วไม่ได้"; one line "ต้องใช้สิทธิ์ ตรวจตั๋ว (ticket:check_in) · มีเฉพาะพนักงานที่ได้รับมอบหมายและผู้จัดการ · บอกผู้จัดการให้เพิ่มสิทธิ์ แล้วเปิดแอปใหม่"; button "กลับไปหน้าอื่นๆ" → `router.replace('/(tabs)/more')`; a 403 refetches `/me/permissions` once (app·10) |
| 12 | Check-in network error / any other error | danger card badge "ตรวจไม่สำเร็จ", the code read, body "ลองอีกครั้ง" + สแกนใบถัดไป |

## 4. Code map
| File | Owns |
|---|---|
| `app/mobile/app.config.ts` | the `expo-camera` plugin entry's text (P-1) |
| `app/mobile/src/app/door/index.tsx` · `door/[eventId]/index.tsx` · `door/[eventId]/type.tsx` (new routes) | event list · scan · type code (P-2) |
| `app/mobile/src/app/(tabs)/more.tsx` | shortcut card + row (P-3) |
| `app/mobile/src/components/door/**` (new) | `DoorHeader`, `DoorShortcutCard`, `DoorEventRow`, `ScanCamera`, `DoorResultCard`, `CameraDenied`, `DoorDenied`, `DoorCounter` |
| `app/mobile/src/hooks/useDoorEvents.ts` · `useDoorSummary.ts` · `useCheckIn.ts` · `useScanGate.ts` (new) | queries, check-in mutation, scan de-duplication (P-5) |
| `app/mobile/src/lib/api/ticket-door.ts` (new — `lib/api/tickets.ts` is the kitchen queue) | `getDoorEvents()`, `getDoorSummary(eventId)`, `checkInTicket(body)` |
| `app/mobile/src/lib/door/copy.ts` · `lib/door/bangkok.ts` · `lib/door/tonight.ts` (new) | result copy, Bangkok clock / dates, คืนนี้ rule (P-4, P-6) |
| `app/mobile/src/mocks/ticket-door.ts` (new) · `mocks/permissions.ts:3` | fixtures + mock implementations (P-9) |
| `app/mobile/src/__tests__/**` (new files, §6) · `src/__tests__/app/tabs-more.test.tsx:17-19` (P-10) | acceptance set |
| `docs/features/ticketing/design.md` | last step: *Slices* T⑦ built; *Code map* `:120` `app/mobile/app/(staff)/door/**` → `app/mobile/src/app/door/**` |

## Read list
| File | Section / rows | Why |
|---|---|---|
| `docs/rules/mobile.md` | whole file (Scope, File Structure, API Client, Mocks, Testing, Hard Limits) | rules for every file here |
| `docs/features/ticketing/ui.md` | *Screens* rows "door · app (390)", "journey-2-app" · matrix rows App อื่นๆ / pick event, App scan, App type code · *Action table* row "Check in by code / by QR scan" · *Behaviour decisions* 2, 6, 7 | states |
| `docs/features/ticketing/design-source/CD-23/project/Screen.dc.html` (`RES`, `AS`, `AM`, `AE`, `AT`, `DN`, `ar` objects and the markup after `isAppMore}}`, `isAppEvents}}`, `isAppScan}}`, `isAppType}}`, `isDenied}}` — one long line: dump with `git show` and read with python `find`; a greedy regex hangs) · `DoorApp.dc.html` · `Journey3.dc.html` | boards | copy, layout |
| `app/packages/contracts/src/schemas/tickets.ts:9-13,84-145` · `schemas/events.ts:247-263` (`PublicEventSchema`) | check-in, summary, public event | exact shapes |
| `app/backend/src/modules/events/infrastructure/http/ticket-door.controller.ts:59-95` | routes, permission | refusals |
| `app/frontend/src/app/(public)/events/_lib/bangkok.ts:2-30` | fixed +07:00 and Thai tables | copy into `lib/door/bangkok.ts` |
| `app/mobile/src/app/ticket/[ticketId].tsx` · `components/auth/AuthGate.tsx:41-45` · `lib/api/tickets.ts:20-35` · `lib/api/client.ts:5-17,117-145` · `hooks/useMyPermissions.ts` · `hooks/usePlaceOrder.ts:51-84` · `__tests__/app/ticket-detail.test.tsx:21-29` · `__tests__/hooks/useOpenSeat-guard.test.tsx:37` · `test/detailHarness.tsx:93-105` | params, stack, mocks switch, envelope / `ApiError.data`, permission hook, 403 pattern, test harness, fake timers | patterns |
| `docs/briefs/BRIEF-077-mobile-slip-verify.md` | §9 packages, camera mocks (`:73`) | how the camera arrived and is mocked |
| `docs/decisions/DR-042-ticket-qr-scan.md` | *Decision*, *Locks* | why the camera |

## 5. Gates
**Setup:** `pnpm install` · `pnpm --filter @bar/contracts build` · `(cd app/mobile && npx expo-doctor)` once at seed — record the output as the baseline (needs network).
**Local gates:**
```bash
pnpm --filter @bar/mobile lint && pnpm --filter @bar/mobile typecheck && pnpm --filter @bar/mobile test && pnpm --filter @bar/mobile export:check
(cd app/mobile && npx expo-doctor)
```
`expo-doctor`: no finding beyond the seed baseline.
**CI:** the full suite, read with `bash scripts/field-kit/ci-wait.sh` after S, each fix and H.

## 6. Acceptance test plan  *(e2e — component / unit acceptance set)*
Written red at Step 0 and locked in `test(BRIEF-148): acceptance (red)` with trailer `Approved-by: Field (e2e-change)` for P-10. `EXPO_PUBLIC_USE_MOCKS=1` (`jest.setup.js`); mock implementations from `src/mocks/ticket-door.ts` (schema-checked), driven by its controls (P-9). `expo-camera` is mocked inside each test file (BRIEF-077 `:73` rule): `CameraView` renders a stub that stores its `onBarcodeScanned` prop so the test calls it with `{ data: '<text>', type: 'qr' }`; `useCameraPermissions` returns a controllable `[permission | null, request]`. `expo-router` mocked as in `ticket-detail.test.tsx:21-29` (plus `useIsFocused` / `useFocusEffect` where the scan screen uses them). Screens rendered inside a `QueryClientProvider` (`retry: false`). Fake timers for the 2 s / 3 s rules (`useOpenSeat-guard.test.tsx:37`).
| AC | Given | When | Then | File |
|---|---|---|---|---|
| 1–2 | permissions with / without the code / pending; events with / without tonight | render `MoreScreen` | card texts, row; none; row only; none; staff name and logout | `src/__tests__/app/more-door.test.tsx` |
| 3 | mock events · `setMockDoorEvents([])` · `setMockDoorEvents('error')` | render `door/index` | header, rows, badges, sold counts; empty copy; error + ลองอีกครั้ง refetches | `src/__tests__/app/door-events.test.tsx` |
| 4–7 | permission granted | read `A2B3C4` ×5 fast · advance 2 s · read `A2B3C4` at +1 s · read `K7Q2MD`… ใบถัดไป path | Spinner; 1 request; card texts; counter; card gone; no request; `K7Q2MD` request, no ใบถัดไป | `src/__tests__/app/door-scan.test.tsx` |
| 8, 12 | — | read `A2B3C4` twice · `P4X9TA` · `K7Q2NX` · `https://example.com` · `setMockDoorFailure('network')` | each card; no request for the URL; card stays until สแกนใบถัดไป | `door-scan.test.tsx` |
| 9 | permission `null` · `{ granted: false, canAskAgain: false }` · `{ granted: false, canAskAgain: true }` → request resolves refused | render scan | Spinner, no camera stub · Alert + พิมพ์รหัสแทน navigates to `type`, พิมพ์รหัส hidden · request called once | `src/__tests__/app/door-camera-denied.test.tsx` |
| 10 | — | type `k7q2md` → ตรวจ · `AB1` · กลับไปสแกน | value, request, card, 2 s close, input empty · inline error, 0 requests · `router.back` | `src/__tests__/app/door-type.test.tsx` |
| 11 | permissions without the code · `setMockDoorFailure('FORBIDDEN')` | render each door route · read a code | denied copy; `getMyPermissions` called once more after the 403; button calls `router.replace('/(tabs)/more')` | `src/__tests__/app/door-denied.test.tsx` |
| hooks | — | `renderHook` with mocks | one test each (`mobile.md` *Testing*) | `src/__tests__/hooks/{useDoorEvents,useDoorSummary,useCheckIn,useScanGate}.test.tsx` |
| lib / mocks | — | — | result copy per outcome (null `checkedInByName`, 0 other unused), Bangkok clock / dates under a non-Bangkok `TZ`, คืนนี้ rule, mock fixtures pass the contract schemas | `src/__tests__/lib/door/*.test.ts` · `src/__tests__/mocks/ticket-door.test.ts` |

## 7. Run proof  *(runproof — native)*
KJ runs it (the LINE login is his). zsh-safe, repo root; ports 3011 free first (`lsof -i :3011`) — never stop processes this run did not start.
```bash
docker compose -f infra/docker-compose.yml up -d postgres redis
docker compose -f infra/docker-compose.yml exec -T postgres psql -U bar -c 'create database bar_proof_148'
(cd app/backend && PGDATABASE=bar_proof_148 pnpm migration:run && PGDATABASE=bar_proof_148 pnpm seed:venue)
(cd app/backend && PGDATABASE=bar_proof_148 pnpm seed:staff -- --line-user-id '<KJ LINE user id>' --name 'KJ' --group 'พนักงาน')
(cd app/backend && { DEMO_LOGIN_ENABLED=true PGDATABASE=bar_proof_148 pnpm start:dev > /tmp/api.log 2>&1 & echo $! > /tmp/api.pid; })
until curl -sf localhost:3011/api/health > /dev/null; do sleep 2; done
curl -s -c /tmp/j -H 'content-type: application/json' -d '{"role":"owner"}' localhost:3011/api/auth/demo-login
START=$(node -pe 'new Date(Date.now() - 36e5).toISOString()')
END=$(node -pe 'new Date(Date.now() + 4 * 36e5).toISOString()')
EV=$(curl -s -b /tmp/j -H 'content-type: application/json' -d "{\"kind\":\"ticketed\",\"categoryId\":null,\"title\":\"Vinyl Night vol.4\",\"posterKey\":null,\"description\":null,\"startsAt\":\"$START\",\"endsAt\":\"$END\",\"performer\":\"DJ Mod\",\"performerFee\":null,\"ticketPrice\":\"300.00\",\"earlyBirdPrice\":null,\"earlyBirdUntil\":null,\"capacity\":80,\"maxPerOrder\":6,\"maxPerPhone\":10}" localhost:3011/api/events | node -pe 'JSON.parse(require("fs").readFileSync(0)).data.id')
test -n "$EV"
curl -s -b /tmp/j -X POST "localhost:3011/api/events/$EV/publish"
docker compose -f infra/docker-compose.yml exec -T postgres psql -U bar bar_proof_148 -c "WITH h AS (INSERT INTO ticket_hold (event_id, buyer_name, buyer_phone, consent_at, qty, unit_price, amount, qr_payload, expires_at, status, paid_at, phone_purge_at) VALUES ('$EV', 'คุณบี', '0810004421', now(), 2, 300.00, 600.00, 'x', now() + interval '15 minutes', 'paid', now(), now() + interval '30 days') RETURNING id) INSERT INTO ticket (event_id, hold_id, code_hash, short_code) SELECT '$EV', h.id, md5('$EV' || c) || md5(c || '$EV'), c FROM h, (VALUES ('A2B3C4'), ('K7Q2MD')) AS v(c)"
ngrok http --url=<LINE callback ngrok domain> 3011
```
If publishing an event whose start is in the past is refused, record it, create it with `START` = now + 2 min, publish, and wait 2 minutes. QR images: a throwaway script (not committed) in `app/frontend` renders `qrcode.react` `QRCodeSVG` for `A2B3C4`, `K7Q2MD` and `P4X9TA` to SVG; open them on a second screen. In `app/mobile/.env` set `EXPO_PUBLIC_USE_MOCKS=0` and `EXPO_PUBLIC_API_URL=https://<that domain>/api`, then `cd app/mobile && npx expo run:android`; LINE login as KJ.
1. อื่นๆ shows the card for Vinyl Night vol.4 → เปิดกล้องตรวจตั๋ว → Android asks for the camera once → allow.
2. Scan `A2B3C4` → ใช้ได้, "ใบที่ 1 / 2", ใบถัดไป (K7Q2MD), card closes after 2 s; counter 1 / 2. (Codes are ordered by `short_code` — `ticket.sql.ts:47`.)
3. Scan `A2B3C4` again → ใช้แล้ว with the time and "KJ". Scan `P4X9TA` → ไม่พบ.
4. พิมพ์รหัส → `k7q2md` → ใช้ได้ "ใบที่ 2 / 2".
5. Settings › Apps › Bar Staff › Camera → deny → reopen the scan screen → camera-denied state.
Stop: `kill $(cat /tmp/api.pid)`; stop ngrok; restore `app/mobile/.env`; `docker compose -f infra/docker-compose.yml exec -T postgres psql -U bar -c 'drop database bar_proof_148'`. `app/mobile/android/` from the dev build is not committed. Screenshots dark + light (`mobile.md` *Testing*), one per screen AC, listed in the handoff's *AC check*.

## 8. UI  *(ui)*
`screens` — CD-23 rev 3 `DoorApp.dc.html` app·1–10 and `Journey3.dc.html`. HeroUI Native first (Card, Button, Chip, TextField, Alert, Spinner, ListGroup); touch targets ≥ 44 px, primary ≥ 52 px; result card border colour **and** badge text; result card is a bottom card over the camera (the camera stays mounted). Deviations from the boards (each a P-item): อื่นๆ keeps its staff card and logout button and gains only the card and the row (P-3) · no กะของฉัน tab · no haptics.

## 9. Guard — unlocks and pre-decided items  *(Source: Field, in session, 2026-12-14 — "approve, set Ready": P-1 … P-10 and the unlocks; P-1 text "Slip + ticket" answered separately)*
**Unlocked protected files:** `app/mobile/src/__tests__/app/tabs-more.test.tsx` (locked by BRIEF-022 — P-10 only) · `docs/features/ticketing/design.md` (*Slices* T⑦, *Code map* `:120`).
- **P-1 Camera package and permission text:** `expo-camera` arrives with BRIEF-077 (`~57.0.5`, lock may resolve 57.0.6); this brief installs nothing — Step 1 checks it is on `main` (stop and report if not). The plugin entry's text becomes the one shared camera string **"ใช้กล้องเพื่อสแกน QR บนสลิปโอนเงินและตั๋วเข้างาน"** with `recordAudioAndroid: false`, `microphonePermission: false` (`cameraPermission` is iOS text; Android only shows the system prompt). Source: Field, in session, 2026-12-14 ("Slip + ticket"; the attendance brief extends it later).
- **P-2 Routes and header:** `door/index.tsx` (event list), `door/[eventId]/index.tsx` (scan), `door/[eventId]/type.tsx` (type code) — stack routes the `AuthGate` stack registers on its own (`AuthGate.tsx:41-45`). `DoorHeader` (new): icon-only back (a11y "ย้อนกลับ") + title "ตรวจตั๋ว" (list, denied) or "ตรวจตั๋ว · สแกน" (scan, type); `DetailBackBar` is not used (its label is fixed "ออเดอร์"). `eventId` parsed with `UuidSchema`; bad id or an id not in the event list → "ไม่พบงานนี้" + back. The scan and type screens read the title and times from `useDoorEvents`; while it loads → Spinner; on error → "โหลดรายการงานไม่สำเร็จ" + ลองอีกครั้ง.
- **P-3 อื่นๆ:** below the staff card, only with `ticket:check_in` (from `useMyPermissions().data`): the shortcut card when an event is คืนนี้ (P-4; the first by `startsAt`), then a ListGroup row "ตรวจตั๋ว" / "สแกน QR ตั๋วที่ประตู", icon `scan-line`, chevron-right. Logout button unchanged.
- **P-4 Events and คืนนี้:** `getDoorEvents()` = `GET /public/events` (existing, `@Public`) filtered in the client to `kind === 'ticketed' && endsAt > now`, sorted by `startsAt`; badge คืนนี้ when `startsAt < now + 12 h`, else ยังไม่ถึง; "ขาย N ใบ" from `getDoorSummary(event.id).sold` per row (`useQueries`; "ขาย — ใบ" on error); sub line "ส. 12 ธ.ค. · 20:00". A future event can be picked and checked in (Field, 2026-12-14, BRIEF-147).
- **P-5 Scan gate:** `CameraView` with `barcodeScannerSettings={{ barcodeTypes: ['qr'] }}`, active only while the scan route is focused; permission `null` → Spinner, no camera; asked once on entry when `canAskAgain`; refused → app·9. Reads ignored while in flight (Spinner overlay) or while a card shows, and the same text for 3 s after the card closes. Text trimmed + upper-cased, then `TicketCodeSchema`; no match → ไม่พบ card with code "—", no request. Valid card closes after 2 s (timer cleared on unmount, restarted by ใบถัดไป); ใบถัดไป = `otherUnused[0]`, hidden when empty; other cards stay until สแกนใบถัดไป. The type screen uses the same card rules; สแกนใบถัดไป there closes the card and focuses the input.
- **P-6 Copy and time:** board `RES` with the app not-found body (board `ar.notFound`); valid body uses the event title from the list and N = `otherUnused.length` (last part dropped at 0); used body without " โดย …" when `checkedInByName` is null; AC 12 card as written. Every clock and date on door screens is formatted at a fixed +07:00 with Thai tables copied from `app/frontend/src/app/(public)/events/_lib/bangkok.ts` (not `formatClock`, not `Intl` buddhist). Counter "เข้างาน {checkedIn} / {sold}", refetched after each 200.
- **P-7 403:** a 403 `FORBIDDEN` on check-in refetches `PERMISSIONS_KEY` once and shows the denied state (`usePlaceOrder.ts:51-84` pattern).
- **P-8 React Query keys:** `['public', 'events']` (same as web), `['tickets', 'door-summary', eventId]`.
- **P-9 Mocks:** `mocks/ticket-door.ts` — events Vinyl Night vol.3 and Jazz & Gin (§3 ids and times, `kind 'ticketed'`, other `PublicEvent` fields null / fixture values that pass the schema); summary `{ sold: 80, checkedIn: 72 + check-ins }` / `{ 34, 0 }`; in-memory codes `A2B3C4`, `K7Q2MD` (คุณบี, positions 1 and 2 of qty 2); a valid check-in stores `checkedInAt 2026-12-12T13:14:00Z`, `checkedInByName 'แนน'`; used → 409 `TICKET_USED` with the stored pair; `P4X9TA` → 409 wrong event; others → 404 not found. Controls: `setMockDoorEvents(list | 'error')` (event list only), `setMockDoorFailure('FORBIDDEN' | 'network' | null)` (check-in only: 403 · `ApiError` network as `client.ts` builds it), `resetMockDoor()`; 300 ms delay (`mobile.md` *Mocks*). `mocks/permissions.ts` `STAFF_PERMISSIONS` gains `ticket:check_in` (the real Staff policy has it — `TicketingCore.ts:6`; no test asserts the list).
- **P-10 Locked test edit** (`Approved-by: Field (e2e-change)`): `tabs-more.test.tsx` `renderWithProviders` (`:17-19`) also wraps a `QueryClientProvider` (new client, `retry: false`) — `MoreScreen` now reads permissions and events. Nothing else in the file changes; all its assertions stay.

## 10. Dry Run
`Reviewed: subagent · standard · BR gaps 16 closed · 2026-12-14` (walk against `origin/main` 7781653).
| Step | Walk result | Closed by |
|---|---|---|
| 0 | expo-router mock `ticket-detail.test.tsx:24-29`; QueryClient harness `test/detailHarness.tsx:93-105`; fake timers `useOpenSeat-guard.test.tsx:37`; no mock control for event-list failure; hook tests missing | P-9 controls; §6 hooks row |
| 1 | `expo-camera` absent; BRIEF-077 (Ready, in build) installs it with text "ใช้กล้องเพื่อสแกน QR บนสลิปโอนเงิน" (`BRIEF-077:41`); doctor never run | Depends-on BRIEF-077; P-1 shared text; §5 doctor baseline |
| 2 | `PublicEventSchema` at `schemas/events.ts:247-263`; `GET /public/events` `@Public` (`jwt-auth.guard.ts:20-24`); `ApiError.data` (`client.ts:5-17,142-145`); 403 code `FORBIDDEN`; mobile `formatClock` uses the phone zone (`format.ts:26-30`) | Read list paths; P-6 fixed +07:00; P-7 code |
| 3 | `AuthGate` registers unlisted routes (`:41-45`); `tabs-more.test.tsx:17-19` has no QueryClientProvider; `DetailBackBar.tsx:14` fixed label | P-10 e2e-change; P-2 `DoorHeader` |
| 4 | board scan header "ตรวจตั๋ว · สแกน" (AC 4 said the event title); permission `null`, focus, in-flight, denied title, ใบถัดไป when empty, AC 12 card, deep-link back unstated | AC 4, 9, 11, 12; P-5 |
| 5 | board type screen label / placeholder / header; card rules there unstated | AC 10; P-5 |
| 6 | no mobile demo login (LINE PKCE; fresh DB → `not_registered`, `auth.service.ts:182,202`); `.env.example:1` defaults to mocks; K7Q2MD is position 2 (`ticket.sql.ts:47`) | §7 seed staff with the implementer's LINE id, `.env` mocks off, ngrok `--url`; AC / proof use `A2B3C4` first |
Checks A–E: gates exist (`export:check` in `package.json`); depends-on BRIEF-077 not merged — Ready may be set, execute after it merges; no file overlap with open branches except `app.config.ts` (BRIEF-077 — P-1 edits its text after the merge); run proof feasible with the implementer's LINE login; Read list filled.

**Builder's choice**
| Item | Bound |
|---|---|
| Component split inside `components/door/**` | `mobile.md` *Hard Limits*; no change to `components/order/**` |
| Unit-test structure | under `src/__tests__/`, mirroring the source path |

## 11. Build steps
| # | Step | Done when |
|---|---|---|
| 0 | Write the §6 test files + P-10 edit → new tests red → lock commit `test(BRIEF-148): acceptance (red)`, push | red output in handoff |
| 1 | Check `expo-camera` on `main`; set the P-1 plugin text | `export:check` green; doctor no new finding |
| 2 | API module + mocks + permissions + `lib/door/**` | lib and mock tests green |
| 3 | Event list + อื่นๆ card and row | AC 1–3 green, `tabs-more.test.tsx` green |
| 4 | Scan screen + scan gate + result card + camera-denied + denied | AC 4–9, 11, 12 green |
| 5 | Type-code screen | AC 10 green |
| 6 | Hooks tests, gates, native run proof, screenshots (dark + light) | all green, `design.md` rows done |

## Changelog
| Rev | Date | Change |
|---|---|---|
| 1 | 2026-12-13 | Initial draft (Cowork, from design.md *Slices* T⑦) — owner Metee |
| 1 | 2026-12-14 | DR-068 (Field, in session): door counter and wrong-event name come from BRIEF-151 |
| 2 | 2026-12-14 | Full draft (Cowork): ACs from the app boards, events via the public list (as BRIEF-147), scan gate, mocked camera in tests, native run proof, P-1 … P-10 |
| 3 | 2026-12-14 | Dry Run (subagent, 16 gaps) closed: depends on BRIEF-077 for `expo-camera` + one shared permission text, `tabs-more.test.tsx` provider (e2e-change), `DoorHeader`, board headers and labels, scan / type card rules, Bangkok time, mock controls, hook tests, run proof with the implementer's LINE login and `A2B3C4` first |
| 3 | 2026-12-14 | Ready — Field approved P-1 … P-10, the `tabs-more.test.tsx` e2e-change and the shared camera text "ใช้กล้องเพื่อสแกน QR บนสลิปโอนเงินและตั๋วเข้างาน" in session; implementer changed to KJ (Field); executes after BRIEF-077 merges |
| 3 | 2026-12-18 | Owner + implementer back to Metee (Field, in session — Semester 2 split); DR-064 applies. No scope / AC change. |
| 3 | 2026-12-19 | Ready seed recorded on the brief branch — the Rev 3 brief reached main before the branch was cut, so the branch had no `Ready` seed for the lock check (Field, in session). No scope / AC change. |
