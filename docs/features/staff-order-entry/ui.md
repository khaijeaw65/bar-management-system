# Staff app — take order — UI

> Screens, states and actions for `docs/features/staff-order-entry/`. Requirements: [requirements.md](requirements.md) · Design: [design.md](design.md). Every row here is an AC source for the frontend brief.
> Built from the Claude Design handoff(s) `docs/design/CD-14-handoff.md` (written before workflow Rev 24 — the CD came before `design.md`). The handoff stays the record of the canvas; this file is what briefs cite.

| | |
|---|---|
| **Design** | CD-14 rev 5 — **approved** (Field 2026-10-10) · canvas https://claude.ai/artifact/VXJCDCG4BLQrXvXMaBFPTW · version `1791626200-39b3` · CD-29 rev 1 (slip scan) — **approved** (Field 2026-12-11) · canvas https://claude.ai/artifact/TCRW4m8HZHz3cc2dt6ZFnp · version `1796997282-3677` |
| **Design system** | DS version `1791561405-c72e` (The Loft Bar Design System) · `docs/design-system.md` · web = HeroUI v3, staff app = HeroUI Native |
| **Approved by** | CD-14: Field 2026-10-10 · CD-29: Field, in session, 2026-12-11 |
| **Frontend brief(s)** | BRIEF-074, BRIEF-075, BRIEF-076, BRIEF-095 · BRIEF-077 slip scan — **CD-29 rev 1 approved** (Field 2026-12-11) (see *CD-29* sections below; copy input CD-03 + web `slip-copy.ts`) |
| **UI owner** | methee |

## Overview

- **Goal:** staff take an order at the table/counter on their phone and send it straight to the bar queue, without walking to the POS.
- **User + context:** server / bartender · Friday 22:00, full bar, dim light, one hand, several guests ordering at once.
- **Entry → exit:** (1) FAB "+ ออเดอร์" on the queue → pick seat; (2) "สั่งออเดอร์" in the CD-08 table summary sheet (seat known). Exit: sent → queue; back → queue with the cart kept; discard ("ทิ้งตะกร้า" in the cart sheet, confirmed) → queue (BRIEF-075 C2, Field 2026-12-11).
- **Outcome:** 2 taps per drink (no-option item: tap row → add; assumes default quantity 1); retry never duplicates an order; sold-out / expired promo caught before send.
- **Out of scope:** payment, close, void/comp, bottle-keep orders, guest profile, customer QR ordering (CD-06).
- **Journeys:** J1 seated T3, 2× ช้างดราฟต์ + 1× โอลด์แฟชั่น (E1–E7) · J2 free seat C3: open then order, or POS opened it first → confirm before joining (E1–E4b).

## Screens (boards)

Images: `docs/design/assets/CD-14/<board>.png` (PNG 1x, dark, exported by Field 2026-10-10 from canvas version 1791609667-6972; `journey-1`, `journey-2`, `cart` images predate rev 4 queue cards — re-export if used).

| Board | Type | States |
|---|---|---|
| `overview` | OVERVIEW | cover: goal, pain point, user/context, outcome, entry/exit, journeys, out of scope, key decisions |
| `journey-1` | JOURNEY | queue → T3 → menu → ช้างดราฟต์ qty sheet (2) → โอลด์แฟชั่น item sheet → cart → sent (E1–E7) |
| `journey-2` | JOURNEY | queue → seat sheet (C3 free) → opening → 4a opened (201) · 4b collision (200 attached) → **confirm dialog** (who/when/guest) → 5b joined after "สั่งเข้าโต๊ะเดิม" (E1, E2, E3a, E3b, E4b) |
| `menu` | STATES | 1 loaded · 2 loading · 3 error + retry · 4 no result · 5 added from sheet (Toast) · 6 360×780 · 7 promo category (DR-010) · 8 disconnected · 9 typing + long names (2-line clamp) + keyboard |
| `item-sheet` | STATES | 1 default · 2 required missing · 3 max toppings · 4 no-option item (qty + สั่งโดย + หมายเหตุ) |
| `leave` | STATES | discard-cart dialog — opened from "ทิ้งตะกร้า" in the cart sheet, not from back (BRIEF-075 C2) |
| `cart` | STATES | 1 normal · 2 charge "คิดกับใคร?" · 3 sending · 4 success → queue · 5 sold out (409) · 6 network error · 7 visit closed (409) · 8 360×780 · 9 promo expired (409) · 10 long text · 11 permission revoked (403) |
| `seat-sheet` | STATES | 1 loading · 2 error + retry · 3 no `visits:open` (free seats locked) — default / opening / attached are in J2 |
| `flow` | FLOW MAP | from queue · from table (options + charge) · leave & errors |

## Screen × State matrix

✓ = drawn (board · state) · n/a = does not apply (reason) · shared = drawn elsewhere.

| State | Seat sheet | Menu | Item sheet | Cart | Leave |
|---|---|---|---|---|---|
| default | ✓ J2·2 | ✓ menu·1 | ✓ ·1 / ·4 | ✓ ·1 | ✓ |
| loading | ✓ ·1 | ✓ ·2 | n/a (data from menu) | n/a (local) | n/a |
| empty | n/a (seeded seats) | ✓ ·4 no result | n/a | n/a (bar hidden when empty) | n/a |
| error + retry | ✓ ·2 | ✓ ·3 | n/a | ✓ ·6 | n/a |
| validation | n/a | n/a | ✓ ·2 / ·3 | ✓ ·2 (charge name) | n/a |
| pending | ✓ J2·3 | n/a | n/a (local add) | ✓ ·3 | n/a |
| success feedback | ✓ J2·4a | ✓ ·5 | shared menu·5 | ✓ ·4 | n/a |
| failure per reason | ✓ ·3 (403 → locked) | n/a | n/a | ✓ ·5 ·7 ·9 ·11 | n/a |
| stale / conflict | ✓ J2·4b confirm → 5b | ✓ ·7 / realtime | n/a | ✓ ·5 ·9 | n/a |
| disconnected | shared menu·8 pattern | ✓ ·8 | n/a | shared ·6 | n/a |
| permission denied | ✓ ·3 | n/a (entry hidden, R7) | n/a | ✓ ·11 | n/a |
| long Thai text | n/a (seat labels short) | ✓ ·9 | shared cart·10 | ✓ ·10 | n/a |
| smallest size | shared (fits 360) | ✓ ·6 | rule R3 (body scrolls) | ✓ ·8 | n/a |
| keyboard open | n/a | ✓ ·9 | rule §9 (sheet rises above keyboard) | n/a | n/a |
| session expired | global: 401 → CD-08 login, cart lost (R6) | ← | ← | ← | ← |

## Action table

| Action | API (status) | Permission | Success → UI | Failure → UI | Recovery | Data kept | Idempotency |
|---|---|---|---|---|---|---|---|
| Open seat sheet | `GET /tables` (available, BRIEF-011) | `tables:read` | sheet with live chips (J2·2) | network → seat-sheet·2 | retry | — | n/a |
| Pick seated seat | none (uses `currentVisit.id` from `/tables`) | `orders:create` (entry hidden without, R7) | menu for that visit (J1·3) | — | — | — | n/a |
| Open free seat | `POST /visits {tableSeatId}` (available, BRIEF-011) | `visits:open` (free tiles locked without, seat-sheet·3) | `201 attached:false` → menu, chip เปิดแล้ว, Toast "เปิดโต๊ะ C3 แล้ว" (J2·4a) · `200 attached:true` → **confirm dialog** (J2·4b): "สั่งเข้าโต๊ะเดิม" → menu, chip มีแขก, info Toast (J2·5b) · "เลือกโต๊ะอื่น" → back to sheet, C3 shown seated | network → Toast error, stay on sheet · 403 → lock tiles + Toast | retry (safe) | — | not needed: attach returns the live visit and creates nothing; cancel has no side effect |
| Load menu | `GET /menu/categories`, `GET /menu/items` (planned: menu-management brief) | `menu:read` | rows with `available_now` + window | network → menu·3 · socket down → menu·8 | retry; refetch every 60 s + on `menu.availability_changed` | cart | n/a |
| Add item | client; item detail `GET /menu/items/:id` (planned) | — | badge + cart bar + Toast (menu·5) | required option missing → FieldError (item-sheet·2) · sold out / out of window → row not tappable | pick option | cart (memory, R6) | — |
| Charge item | client | — | line with "ค่าบริการ" | no name → add disabled (cart·2) | pick name | cart | — |
| Send order | `POST /visits/:visitId/orders` + `Idempotency-Key` (planned, BRIEF-012) | `orders:create` | `201` → queue, Toast, new card highlighted (cart·4) | `409 ITEM_UNAVAILABLE {reason: sold_out\|out_of_window, itemIds}` → void lines (cart·5 / ·9) · `409 INVALID_STATE_TRANSITION` → cart·7 · `403` → cart·11 · network / timeout → cart·6 | remove void lines · retry · back to queue | cart until `201` | key created on first send of this cart; **reused** on retry/timeout (a timeout after a successful submit replays the original order); **new key** after any cart edit or after `201` |
| Discard cart | client | — | dialog → queue (leave) | — | อยู่ต่อ | cart cleared | key dropped |

## Messages & strings

- **Seat sheet:** สั่งให้โต๊ะไหน? · เคาน์เตอร์ · โต๊ะ · เปิดโต๊ะและสั่ง · กำลังเปิด… · ให้ POS เปิด · "บัญชีนี้สั่งได้เฉพาะโต๊ะที่เปิดแล้ว — โต๊ะว่างให้ POS หรือผู้จัดการเปิด" · โหลดโต๊ะไม่สำเร็จ · Toast "เปิดโต๊ะ C3 แล้ว" / "เลือกเมนูเพื่อเริ่มสั่งได้เลย" · Dialog "C3 เพิ่งถูกเปิดไปแล้ว" · เปิดโดย / เวลา / แขก · "ถ้าเป็นลูกค้ากลุ่มเดียวกัน ออเดอร์จะเข้าบิลเดียวกัน — ถ้าเป็นคนละกลุ่ม ให้เลือกโต๊ะอื่น" · สั่งเข้าโต๊ะเดิม (กลุ่มมิ้นท์) · เลือกโต๊ะอื่น · Toast "สั่งเข้าโต๊ะ C3 ของกลุ่มมิ้นท์" / "ออเดอร์จะเข้าบิลเดียวกัน".
- **Menu:** สั่งออเดอร์ — T3 · ค้นหาเมนู · ทั้งหมด · โปรโมชั่น · เบียร์สด · ค็อกเทล · ไฮบอล · อาหาร · ค่าบริการ · มีตัวเลือก · ค่าบริการ · ต้องระบุชื่อ · เริ่มต้น ฿260.00 · โปร · ถึง 21:00 · โปร · เริ่ม 22:00 (ศ.–ส.) · ตะกร้า n รายการ · ดูตะกร้า · โหลดเมนูไม่สำเร็จ / "ตรวจการเชื่อมต่อแล้วลองอีกครั้ง ตะกร้าที่เลือกไว้ยังอยู่" · ลองอีกครั้ง · ไม่พบเมนูที่ค้นหา / "ลองค้นหาด้วยคำอื่น หรือเลือกหมวด ทั้งหมด" · การเชื่อมต่อขาด / "สถานะเมนูอาจไม่ล่าสุด — ยังสั่งได้ ระบบตรวจของหมด / โปรหมดเวลาอีกครั้งตอนส่ง" · Toast "เพิ่ม ช้างดราฟต์ ×2 แล้ว" / "สั่งโดย ต้น · แก้ได้ในตะกร้า".
- **Item sheet:** ตัวเลือก · ต้องเลือก 1 · ท็อปปิ้ง · ไม่บังคับ · สูงสุด 2 · ระดับน้ำแข็ง · ก้อนใหญ่ / ปกติ / ไม่ใส่ · สั่งโดย · + ชื่อใหม่ · หมายเหตุ (ไม่บังคับ) / "เช่น หวานน้อย" · เพิ่มลงตะกร้า · ฿280.00 · "กรุณาเลือกระดับน้ำแข็ง" · "เลือกได้สูงสุด 2 — เอาออกก่อนเพื่อเลือกอันอื่น".
- **Cart:** ตะกร้า · T3 · รายการใหม่สั่งโดย · สั่งโดย {name} · ค่าบริการ · รวม · ส่งออเดอร์ · คิดกับใคร? · "ค่าบริการต้องระบุชื่อลูกค้า" · หมดแล้ว — ลบออกเพื่อส่งต่อ · หมดเวลาโปร — ลบออกเพื่อส่งต่อ · ลบออก · "มีรายการที่หมดแล้ว 1 รายการ" / "ลบออกก่อนจึงจะส่งได้" · "โปรหมดเวลาแล้ว 1 รายการ" / "โปรนี้ถึง 21:00 — ลบออก หรือสั่งเมนูปกติแทน" · "ส่งออเดอร์ไม่สำเร็จ ลองอีกครั้ง" / "ตะกร้ายังอยู่ครบ — ส่งซ้ำจะไม่เกิดออเดอร์ซ้ำ" · ลองส่งอีกครั้ง · "โต๊ะนี้ถูกปิดแล้ว" / "ออเดอร์ไม่ถูกส่ง เลือกโต๊ะใหม่จากคิวออเดอร์" · กลับไปคิวออเดอร์ · "บัญชีนี้ไม่มีสิทธิ์ส่งออเดอร์แล้ว" / "ตะกร้ายังอยู่ — ให้ผู้จัดการตรวจสิทธิ์ หรือให้พนักงานอื่นส่งแทน" · Toast "ส่งออเดอร์ T3 แล้ว · n รายการ" / "#0045 · ฿620.00".
- **Leave:** ยกเลิกตะกร้า? · รายการในตะกร้าจะไม่ถูกส่ง · อยู่ต่อ · ทิ้งตะกร้า.

## Behaviour decisions

- **No quick add on the staff app** (Field 10 Oct; POS keeps it): every item opens the item sheet; no-option items get the short sheet. Charge item → "คิดกับใคร?" first.
- Cart newest-first; name chips set `สั่งโดย` for new lines only. Cart bar hidden while the keyboard is open; item sheet rises above the keyboard (หมายเหตุ field stays visible).
- Free seat: `POST /visits`; attach (`200 attached:true`) is a normal outcome, not an error — but the app **never joins silently**: it shows the confirm dialog (opener, time, guest label) first (Field 2026-10-10). One live visit per seat stays the rule; a different group picks another seat.
- Realtime `menu.availability_changed` updates rows and void lines live; menu refetches every 60 s while open (DR-010 rule 12). Disconnected: ordering still allowed; server re-validates on send.
- Promos (DR-010): server decides the window; out-of-window rows greyed, tap does nothing; expired promo in cart → same void-line flow as sold out.
- Status never by colour alone (chips carry text). User-mindset checks (`cd-template.md` §5): ✓ dominant action per screen · ✓ targets · ✓ acknowledgement < 1 s (Toast / pending) · ✓ discard cart confirmed · ✓ every error says how to fix · ✓ "2 taps per drink" with its assumption · ☐ large-text Thai (not yet drawn) · ☐ walkthrough with staff (before final presentation).

## Design input (what goes into Claude Design)

Already drawn — the CD brief(s) `docs/design/CD-14.md` hold the pasted input. A new version starts from requirements → *Flow* and this file, never the DB schema.

## CD-29 — Overview (slip scan at the table — BRIEF-077, DR-027)

> Stage 3 for BRIEF-077 only. Decided before drawing (Field, in session, 2026-12-11): **F1** photo fallback = camera capture only, resized on device (1280 px long side, JPEG 0.8, `{ image }`), QR payload stays the main path · **F2** a staff-app board is drawn and approved before Ready · **DR-027 B** manual confirm never on the phone · **U1** entry: "สแกนสลิป" is the primary button while a payment is pending · **U2** "ถ่ายรูปแทน" switches to a photo mode with its own shutter · **U3** back is locked while the slip is being checked · **U4** the summary sheet loads the visit on open when a payment is pending (chip amount).

- **Goal:** the guest shows a transfer slip at the table; the waiter confirms the bill on the phone in about 3 taps, without walking to the POS. Anything the bank check cannot confirm goes back to the POS.
- **Pain point (field research — CD-03 R1, Field 2026-10-12):** cashiers check slips by eye and the guest waits at the counter; DR-027 (Field 2026-10-24): staff at a table should confirm a transfer without walking to the POS.
- **User + context:** ต้น (server, Staff group, has `payments:create`) · Friday 23:00 · at T3, guest holds out their phone with the slip, dim light, one hand.
- **Surface + sizes:** Expo staff app, HeroUI Native · 390×844 drawn, 360×780 smallest · dark default + light via the theme tweak.
- **Entry → exit:** CD-08 table summary sheet (tables·3, BRIEF-062) → "สแกนสลิป" (shown only when `paymentPending` and `payments:create`) → part picker when more than one pending PromptPay part → scanner → result. Exit: "กลับไปที่โต๊ะ" → tables tab; header back (not while checking).
- **Outcome / task cost:** QR path = 2 taps (สแกนสลิป · the camera reads by itself · กลับไปที่โต๊ะ) · photo path = 4 taps (สแกนสลิป → ถ่ายรูปแทน → shutter → กลับไปที่โต๊ะ). Assumes one pending part.
- **Out of scope:** create QR, cash, manual confirm, cancel, close table (POS only, DR-009 / DR-027) · gallery pick (F1) · live scanner update from `payment.status_changed` (409 row covers it) · torch (the slip is on a lit phone screen).
- **Journeys:** **J1** T3 · ฿1,240.00 · QR read → checking → "ยืนยันสลิปแล้ว" → back to tables (E1–E3) · **J2** (alternate, highest risk) QR will not read → "อ่านสลิปไม่ได้" → ถ่ายรูปแทน → shutter → checking (photo) → confirmed (E1–E3).

## CD-29 — Screens (boards)

Canvas https://claude.ai/artifact/TCRW4m8HZHz3cc2dt6ZFnp (slug `d425e2cf-9842-422e-8f10-daa66efd8409`) · rev 1 · version `1796997282-3677` · **approved** (Field, in session, 2026-12-11) · handoff `docs/design/CD-29-handoff.md` · snapshot `design-source/CD-29/`.

| Board | Type | States |
|---|---|---|
| `overview` | OVERVIEW | goal, pain point, user, outcome, entry/exit, journeys, out of scope, decisions F1 · F2 · DR-027 · U1–U3 |
| `journey-1` | JOURNEY | summary sheet (pending) → scanner → checking → success → tables (E1–E3) |
| `journey-2` | JOURNEY | SLIP_INVALID → photo mode → checking (photo) → success (E1–E3) |
| `entry` | STATES | 1 summary · payment pending (สแกนสลิป primary) · 2 pending without `payments:create` (hidden) · 3 part picker (2 parts) · 4 no pending part (Toast) |
| `scanner` | STATES | 1 camera starting · 2 scanning QR · 3 photo mode · 4 camera permission denied · 5 checking (QR) · 6 checking (photo) · 7 success · 8 split part (ส่วนที่ 1/2) · 9 split part confirmed (ส่วนที่ 1/2 · ยังรอ ฿620.00) |
| `rejections` | STATES | 1 `SLIP_INVALID` / `VALIDATION_ERROR` · 2 `SLIP_PENDING` · 3 `SLIP_ALREADY_USED` · 4 `SLIP_WRONG_RECEIVER` · 5 `SLIP_AMOUNT_SHORT` · 6 `SLIP_RECEIVER_UNCLEAR` · 7 `SLIP_SERVICE_UNAVAILABLE` · 8 `409` / `404` · 9 `403` · 10 capture / resize failed · 11 network / timeout |
| `edge · 360` | STATES | 1 360×780 scanner + long seat label · 2 360×780 rejection · 3 large text · 4–5 light theme (summary, success) |
| `flow` | FLOW MAP | summary → picker → scanner → `verify-slip` → success / rescan / back to table |

**Screen layout (to draw from):** stack screen, no tab bar · header 56: back + "สแกนสลิป — T3" (1 line, truncate) · amount strip under the header: "฿1,240.00" (+ "ส่วนที่ 1/2" when split) · camera view fills the body (dark, `expo-camera`) with a frame: QR mode = 240 px square + hint "ส่องกล้องที่ QR บนสลิป"; photo mode = slip-shaped frame (3:5) + hint "ถ่ายให้เห็นสลิปทั้งใบ" · bottom bar: QR mode → secondary "ถ่ายรูปแทน" (52) · photo mode → 64 px round shutter + ghost "สแกน QR แทน". Results replace the camera with a centred result panel (icon + title + next-step line + buttons at the bottom, thumb reach). Rescan-type rejections are an Alert over the paused camera, so "สแกนใหม่" goes straight back.

## CD-29 — Screen × State matrix

| State | Summary entry | Part picker | Scanner (QR / photo) | Result (success / rejection) |
|---|---|---|---|---|
| default | ✓ entry·1 | ✓ entry·3 | ✓ scanner·2 / ·3 | ✓ scanner·7 |
| loading | shared CD-08 tables·4 (sheet) · `GET /visits/:id` on sheet open (U4); still loading at tap → button spinner on สแกนสลิป | n/a (data already loaded) | ✓ scanner·1 (camera starting) | n/a |
| empty | ✓ entry·4 (0 pending parts → Toast) | n/a (opens only with 2+) | n/a | n/a |
| error + retry | `GET /visits/:id` network → Toast "โหลดยอดไม่สำเร็จ — ลองอีกครั้ง" (CD-08 tables·6 pattern, not redrawn) | n/a | ✓ rejections·10 (capture / resize) | ✓ rejections·11 |
| validation | n/a | n/a | `VALIDATION_ERROR` → rejections·1 | shared |
| pending | spinner on สแกนสลิป while the visit loads | n/a | ✓ scanner·5 / ·6 (back locked, U3) | n/a |
| success feedback | n/a | n/a | frame flashes + "อ่าน QR แล้ว" inside scanner·5 (< 1 s) | ✓ scanner·7 |
| failure per reason | n/a | n/a | n/a | ✓ rejections·1–9, ·11 |
| stale / conflict | ✓ entry·4 (stale `paymentPending` → refetch) | part paid on the POS meanwhile → `409` rejections·8 | n/a | ✓ rejections·8 |
| disconnected | shared CD-08 banner | n/a | n/a (no realtime on this screen) | ✓ rejections·11 |
| permission denied | ✓ entry·2 (button hidden) | n/a | ✓ scanner·4 (camera, OS) | ✓ rejections·9 (`403`) |
| long Thai text | shared (sheet) | ✓ entry·3 | ✓ edge·1 (seat label truncates) | ✓ edge·2 / ·3 |
| smallest size | shared CD-08 tables·8 | shared | ✓ edge·1 | ✓ edge·2 |
| keyboard open | n/a (no text input) | n/a | n/a | n/a |
| session expired | global: 401 → CD-08 login | ← | ← | ← |

## CD-29 — Action table

| Action | API (status) | Permission | Success → UI | Failure reason → UI | Recovery | Data kept | Idempotency |
|---|---|---|---|---|---|---|---|
| open summary sheet (pending) | `GET /visits/:id` (available) → pending PromptPay parts (U4) | `visits:read` | chip "รอโอน ฿{sum of pending PromptPay parts}" | network → chip "รอโอน" without amount | the tap loads again | — | n/a |
| tap สแกนสลิป | uses the parts loaded on open; not loaded → `GET /visits/:id` first (button spinner) | `visits:read` · button shown only with `payments:create` | 1 part → scanner · 2+ → entry·3 · 0 → entry·4 inline Alert in the sheet + tables refetch | network → inline Alert "โหลดยอดไม่สำเร็จ — ลองอีกครั้ง" | tap again | sheet stays open | n/a |
| pick a part | client | — | scanner for that part (scanner·8 header) | — | — | — | n/a |
| open scanner | OS camera permission | — | scanner·2 | denied → scanner·4 ("เปิดการตั้งค่า" → `Linking.openSettings()`; returning to the app re-checks permission) | settings / back | part | n/a |
| QR read | `POST /payments/:id/verify-slip { payload }` (available, BRIEF-025) | `payments:create` | `200 completed` → scanner·7 | see rejection rows | per row | part | first read locks the scanner; one call per read; the slip `transRef` is UNIQUE on the server |
| ถ่ายรูปแทน → shutter | `takePictureAsync()` → resize 1280 px / JPEG 0.8 → `verify-slip { image }` (available) | `payments:create` | `200 completed` → scanner·7 | capture / resize fails → rejections·10 (no request) · server rows as below | ลองใหม่ | part | same as QR |
| `SLIP_INVALID` · `VALIDATION_ERROR` | `422` / `400` | | | rejections·1 Alert over paused camera: "อ่านสลิปไม่ได้ — สแกนใหม่หรือถ่ายรูป" · [สแกนใหม่] [ถ่ายรูปแทน] | rescan / photo | part | — |
| `SLIP_PENDING` | `409` | | | rejections·2 Alert: "สลิปยังไม่พร้อม — รอ 5 นาทีแล้วสแกนใหม่" · [สแกนใหม่] · ghost [กลับไปที่โต๊ะ] | rescan later | part | — |
| `SLIP_ALREADY_USED` · `SLIP_WRONG_RECEIVER` · `SLIP_AMOUNT_SHORT` | `409` / `422` / `422` | | | rejections·3 / ·4 / ·5 result panel, danger: title + "แจ้งแคชเชียร์ที่ POS" · [กลับไปที่โต๊ะ] | cashier decides at the POS | — | — |
| `SLIP_RECEIVER_UNCLEAR` · `SLIP_SERVICE_UNAVAILABLE` | `422` / `503` | | | rejections·6 / ·7 result panel, warning: "ตรวจบัญชีรับไม่ชัด — ยืนยันที่ POS" · "ตรวจสลิปไม่ได้ชั่วคราว — ยืนยันที่ POS" · [กลับไปที่โต๊ะ] | POS manual confirm (DR-027) | — | — |
| `409 INVALID_STATE_TRANSITION` · `404` | | | | rejections·8 info: "รายการนี้ชำระแล้วหรือถูกยกเลิก — ดูที่ POS" · [กลับไปที่โต๊ะ] + tables refetch | — | — | — |
| `403` | | | | rejections·9: "บัญชีนี้ไม่มีสิทธิ์รับชำระ" + "ต้องใช้สิทธิ์ เปิดบิลชำระเงิน (`payments:create`)" · [กลับไปที่โต๊ะ] + permissions refetch | manager | — | — |
| network / timeout | | | | rejections·11: "ตรวจสลิปไม่สำเร็จ ลองอีกครั้ง" + "ส่งสลิปเดิมซ้ำได้ — ไม่ยืนยันซ้ำ" · [ลองอีกครั้ง] (same body, `payload` or `image` kept in memory) · ghost [กลับไปที่โต๊ะ] | retry | `payload` / resized image | same body; UNIQUE `transRef` |

## CD-29 — Messages & strings (final copy = canvas `renderVals()`)

- **Entry (summary sheet, pending):** chip "รอโอน ฿1,240.00" · primary "สแกนสลิป" · secondary "สั่งออเดอร์" · footer "ยืนยันเองและปิดโต๊ะทำที่ POS". Not pending → CD-08 as is ("สั่งออเดอร์" primary, "ชำระเงินและปิดโต๊ะทำที่ POS").
- **Part picker:** "เลือกยอดที่ลูกค้าโอน" · rows "ส่วนที่ 1/2 · ฿620.00" · Toast "ไม่มียอดรอโอน — สร้าง QR ที่ POS".
- **Scanner:** "สแกนสลิป — T3" · "฿1,240.00" · "ส่องกล้องที่ QR บนสลิป" · "ถ่ายรูปแทน" · photo: "ถ่ายให้เห็นสลิปทั้งใบ" · shutter label "ถ่ายรูปสลิป" · "สแกน QR แทน" · starting: "กำลังเปิดกล้อง…".
- **Permission:** "ไม่ได้รับสิทธิ์ใช้กล้อง" · "เปิดสิทธิ์กล้องให้แอปในการตั้งค่า แล้วกลับมาที่หน้านี้" · "เปิดการตั้งค่า" · "หรือยืนยันที่ POS".
- **Checking:** "กำลังตรวจสลิป…" · "ตรวจกับธนาคาร — รอสักครู่ อย่าออกจากหน้านี้".
- **Success:** "ยืนยันสลิปแล้ว · ฿1,240.00" · "T3 · ชำระแล้ว — ปิดโต๊ะที่ POS" · "กลับไปที่โต๊ะ" · amount strip label "ยอดที่ต้องโอน" → "ชำระแล้ว" (success colour). Split part: "ยืนยันสลิปแล้ว · ฿620.00" · "ส่วนที่ 1/2 ชำระแล้ว · T3 ยังรอโอน ฿620.00 (ส่วนที่ 2/2)" · "สแกนส่วนที่เหลือได้จากสรุปโต๊ะเมื่อลูกค้าโอน". Picker hint: "{seat} · บิลแยก 2 ส่วน · แสดงเฉพาะยอดที่รอโอน · แตะยอดที่ตรงกับสลิป".
- **Second lines (board adds them; board wins over BRIEF-077 §2):** money rows 3–5 + 403: note "บิลยังรอโอน — ไม่มีการยืนยันบนโทรศัพท์" (403: "ให้ผู้จัดการตรวจสิทธิ์ หรือให้แคชเชียร์ยืนยันที่ POS") · 6–7 body "แคชเชียร์ตรวจสลิปและยืนยันเองที่ POS" / "ระบบตรวจสลิปของธนาคารไม่ตอบ · แคชเชียร์ยืนยันเองที่ POS" + the same note · 8 body "อาจมีคนยืนยันหรือยกเลิกที่ POS ไปก่อน" + "โหลดรายการโต๊ะใหม่แล้ว" · rescan alerts: SLIP_INVALID "ให้ลูกค้าเปิดสลิปให้เห็น QR ชัด ๆ แล้วสแกนอีกครั้ง หรือถ่ายรูปทั้งใบ" · SLIP_PENDING "ธนาคารยังไม่ส่งข้อมูลสลิปนี้ · บิลยังรอโอนอยู่" · capture "ยังไม่ได้ส่งรูป · บิลยังรอโอนอยู่".
- **Rejections:** as in the action table; copy map = BRIEF-077 §2 (mobile `slip-copy.ts`), web `slip-copy.ts` wording except: `SLIP_PENDING` drops "กรุงเทพฯ" (any bank) and `SLIP_RECEIVER_UNCLEAR` says "ยืนยันที่ POS" (no manual confirm on the phone).

## CD-29 — Behaviour decisions

- **No screen offers manual confirm** (DR-027 B). Every money rejection ends with "แจ้งแคชเชียร์ที่ POS" / "ยืนยันที่ POS".
- **U1 (Field, in session, 2026-12-11):** while `paymentPending` is true and the user has `payments:create`, "สแกนสลิป" is the primary 52 px button and "สั่งออเดอร์" is secondary; header shows "รอโอน ฿{amount}". Otherwise the sheet is CD-08 unchanged.
- **U2 (Field, in session, 2026-12-11):** "ถ่ายรูปแทน" switches to photo mode (slip frame + shutter); shutter = capture → resize → send at once, no preview. "สแกน QR แทน" switches back. QR scanning is off in photo mode.
- **U4 (Field, in session, 2026-12-11):** when `paymentPending` is true the summary sheet calls `GET /visits/:id` on open (in parallel with the tickets load); the chip shows the sum of pending PromptPay parts ("รอโอน ฿1,240.00"); a failed load shows "รอโอน" without an amount and the tap loads again.
- **U3 (Field, in session, 2026-12-11):** while checking, header back is disabled and the Android back gesture is ignored until a result or a network error.
- **Single read:** the first QR read pauses scanning (frame shows the read state); only "สแกนใหม่" resumes it.
- **Amount** always "฿1,240.00" (2 decimals); the part's `amount`, never the slip's.
- **Camera permission:** asked on first open; denied → scanner·4, no camera view, no request; on return from settings the screen re-checks.
- **Standard questions:** filters / search — n/a (no list) · long and short: seat label 1 line truncate, rejection body wraps, smallest 360×780 · interaction: press feedback = DS; shutter has a pressed state; no press-scale on the camera · accessibility: shutter "ถ่ายรูปสลิป", back "ย้อนกลับ", camera view label "กล้องสแกนสลิป"; result title is read first · data: seat + amount from the part / visit; copy fixed per error code; unknown code → network row copy.
- **User-mindset:** ✓ one dominant action per screen · ✓ targets ≥ 44 (primary 52, shutter 64) · ✓ acknowledgement < 1 s (read flash, checking) · ✓ every error says the next step · ✓ task cost stated (2 / 4 taps, one part) · ✓ status not by colour only (icon + words) · ✓ large text on edge·3.

## CD-29 — Canvas review (reviews.md §4, 2026-12-11)

`check-canvas.sh`: pass (9 boards). Render: fresh subagent, artifact emulator (real Design viewer), every board at 100 %, phones cropped at native 390 / 360 (phone-only canvas — 1024 / 1440 n/a). Icons blank in the viewer (icon blob 404 — viewer limit, not judged).
Round 1 (`1796996807-8463`): no Must · fixed F1 strip still "ยอดที่ต้องโอน" on success · F2 split-part success missing · F4 "สแกน QR แทน" unbounded · F5 camera edge moved between modes · F7 note lines missing on 6–8. Kept on purpose: F3 two footer wordings (pending vs not pending, U1) · F6 slip amount / receiver not shown (not in the `422` contract — would need a DR) · F8 "ตรวจบัญชีรับไม่ชัด" = web / POS wording · F9 three retry verbs map to three actions (scan · retake · resend).
Round 2 (`1796997282-3677`): F1 F2 F4 F5 F7 pass, no new Must. Build notes (not redrawn): "สแกน QR แทน" label tight once the icon renders — keep ≥ 44 px, widen or drop the icon · split body keeps "ส่วนที่ 2/2" on one line (non-breaking space).
**Reviewed:** CD-U1–U6 · CD-I1–I5 · CD-B1 — pass at `1796997282-3677` (2026-12-11).

## CD-29 — Component mapping

| Canvas (DS) | Staff app (HeroUI Native + Uniwind) | Note |
|---|---|---|
| Button `primary` / `secondary` / `ghost` · `lg` 52 · `md` 44 | `Button` | "สแกน QR แทน" = secondary `md` |
| IconButton (back) | `Button` icon-only, `accessibilityLabel` "ย้อนกลับ" | disabled while checking (U3) |
| Badge (chip "รอโอน …", "อ่าน QR แล้ว", "ส่วนที่ 1/2") | `Chip` | |
| Alert (rescan panel) | `Alert` | over the paused camera |
| Alert ("ไม่มียอดรอโอน …", "โหลดยอดไม่สำเร็จ …") | `Alert` inline above the sheet buttons | sheet open — a HeroUI Toast renders under the RN `Modal` (BRIEF-077 F9) |
| Spinner | `Spinner` | 32 in checking / starting |
| Summary sheet · part picker | `BottomSheet` | 062 sheet, edited |
| Camera area · scan frame · shutter | `expo-camera` `CameraView` + small views in `src/app/slip/[paymentId].tsx` | no new shared component |
| Result panel (icon circle 80 + title + body + note + buttons) | `src/components/payment/SlipResult.tsx` (BRIEF-077 code map) | |

## CD-29 — Design input (pasted into Claude Design)

Per screen — goal · primary action · data (example values) · states · constraints. Constraints for all: Expo staff app, 390×844 + 360×780, Thai, The Loft Bar DS (HeroUI Native components), dark + light, no tab bar on the scanner stack.
1. **Summary entry** — goal: start the slip check for this table · primary: สแกนสลิป · data: T3 · คุณเอ · รอโอน ฿1,240.00 · ยังไม่เสิร์ฟ / เสิร์ฟแล้ว lists (CD-08 sample) · states: pending with / without permission, 0 parts Toast.
2. **Part picker** — goal: pick the part the guest paid · primary: the row · data: ส่วนที่ 1/2 · ฿620.00, ส่วนที่ 2/2 · ฿620.00.
3. **Scanner** — goal: read the slip QR · primary: aim (automatic) · secondary: ถ่ายรูปแทน · data: สแกนสลิป — T3 · ฿1,240.00 · states: starting, QR, photo, permission denied, checking (QR / photo).
4. **Result** — goal: know the outcome and the next step · primary: กลับไปที่โต๊ะ / สแกนใหม่ / ลองอีกครั้ง · data: per BRIEF-077 §2 rejection table.

## Design source snapshot

### CD-29 — approved `1796997282-3677` (Field, 2026-12-11)

Byte copy at `docs/features/staff-order-entry/design-source/CD-29/` — the version rendered in review round 2. Hashes re-checked against the artifact service (24/24) · drift D1–D3 in `docs/design/CD-29-handoff.md` §11 (mobile `global.css` lacks the feedback, scrim and radius tokens the boards use → BRIEF-077 Pre-decided item at Ready).

| Path (under `design-source/CD-29/`) | Bytes | SHA-256 | What |
|---|---|---|---|
| `blobs/8e5a1c6daede7e8b311806fb89714ba2.js` | 357796 | `3411692820cb8d47543f69496aa25fd603a358f4498046f41c508a5a3342210e` | Lucide icon UMD (`/_blob/8e5a1c6d…`, all boards) — byte-identical to CD-14 `blobs/55621ac7….js` |
| `project/canvas.json` | 3428 | `330033e7adb345532cf6636a854023eb09821feef71dcc1dd965eb74fee125b6` | canvas index (boards, notes, DS record) |
| `project/Screen.dc.html` | 30406 | `3bbe58d39baa7e9b61cf7d807fe49ce19eb3c8c1f29155212a3b34e73250f62c` | shared screen component (`renderVals()` = sample data + copy) |
| `project/Overview.dc.html` | 9195 | `f407a21caaa0ed6aba40ccfba88c9863b3e8e7cf284aea71316840e2b24be712` | board |
| `project/Journey1.dc.html` | 5814 | `63f367088a5f6876915c7995f0d309c22d920aa9b06b5918c4375c766b674356` | board |
| `project/Journey2.dc.html` | 5783 | `7d1c4ce8d96d0bcc406ef86cf44fe4c7be433dd9c6d679a4075a7421a8e11633` | board |
| `project/Entry.dc.html` | 4056 | `3fd3786d7fc770c87adf7613be14e360a49ba3d4e1a22e29334e05b09b8271ec` | board |
| `project/Scanner.dc.html` | 6527 | `5e19068df9b5ad352cee70183db76a18fc2bb31f69384b00ae9d6d2fe9d16376` | board |
| `project/Rejections.dc.html` | 7547 | `b044ba4001dc8b374b0c7021e7a2ec87a191a3768fcddae79db03c79ebfb21d1` | board |
| `project/Edge.dc.html` | 4399 | `4152c41421ee2f2c2cd00a290c4b2e18f1808a555b1cca91dde1103068384a54` | board |
| `project/Flow.dc.html` | 8711 | `966296c59e286c749ae028622d40492c7e50d8eb865b71acf747aab38a8a6042` | board |
| `project/ds/theloftbardesignsystem_99bbff/_ds_bundle.js` | 334785 | `8dabe62f5f9313829b05ac90564785a94d08e508abbe7b33727de87ec5d83aad` | DS component bundle |
| `project/ds/theloftbardesignsystem_99bbff/styles.css` | 311 | `7866bbdf568cd66d45e96b2489b917076ee3e7ab42478f8ef7ef2d1b34f9bc1c` | DS tokens |
| `project/ds/theloftbardesignsystem_99bbff/assets/fonts/NotoSansThai-Bold.ttf` | 47480 | `0be544f347b3ab6382bdc2b555a783727a4858a3dc140670406924670967d916` | font |
| `project/ds/theloftbardesignsystem_99bbff/assets/fonts/NotoSansThai-Regular.ttf` | 47484 | `9acb585d8662ca4ed1b1cf5889dfa1393f8555103b3986e1ea1e3af4faef70bd` | font |
| `project/ds/theloftbardesignsystem_99bbff/assets/fonts/NotoSansThai-SemiBold.ttf` | 47552 | `2e0c06600ac07f9e22c9d360d3e3b37651af9aff9d2dd4b418ba9fd6856c51ea` | font |
| `project/ds/theloftbardesignsystem_99bbff/tokens/base.css` | 852 | `b0dca6d6222bca9864348d20f2d0522d9a428b6b9100d3bba4f434f5d2d917a6` | DS tokens |
| `project/ds/theloftbardesignsystem_99bbff/tokens/colors.css` | 6613 | `99c03da4fee89686b67b4e1ea9a9895d1fa9ab5fdfff6ddb50eb1b4a484be8cf` | DS tokens |
| `project/ds/theloftbardesignsystem_99bbff/tokens/elevation.css` | 1567 | `49d239c658fe4bec8642074191d22011eef872bcefd79f9e8df08120f0f1931e` | DS tokens |
| `project/ds/theloftbardesignsystem_99bbff/tokens/fonts.css` | 691 | `8ab8369728a9af235c3998a3cad388d0c348d802f7e4a9a999cb95e48ce2b30d` | DS tokens |
| `project/ds/theloftbardesignsystem_99bbff/tokens/heroui.css` | 1555 | `7a259174df15534fdab234363690592a165b829732d1724487cd1df4240989cb` | DS tokens |
| `project/ds/theloftbardesignsystem_99bbff/tokens/motion.css` | 415 | `f722b6aff937e6950b8ba19ae2917327f202e3c1b9ebddfbbfde602c1d76b40e` | DS tokens |
| `project/ds/theloftbardesignsystem_99bbff/tokens/radius.css` | 225 | `8a8fa95063c7b34da5520acae8c002430eb799e0b8c913c66a7af97bfb49ee85` | DS tokens |
| `project/ds/theloftbardesignsystem_99bbff/tokens/spacing.css` | 445 | `636c636975a82e319862efceb54e5822da01937eabec0f0b5a1292169b002c52` | DS tokens |
| `project/ds/theloftbardesignsystem_99bbff/tokens/typography.css` | 1727 | `9645fa74a5f12cbea4cfaa7613810ebe4f79db1c5a7b2d93eb5198eb52ec69e2` | DS tokens |

### CD-14


Approved version `1791626200-39b3` (2026-10-10), snapshot kept at its pre-Rev-24 path `docs/design/source/CD-14/` (frozen briefs link there — not moved). Hashes from CD-14 §11:

| Path (under `docs/design/source/CD-14/`) | Bytes | SHA-256 | What |
|---|---|---|---|
| `blobs/55621ac7d8cfe40fb69092b2ed520365.js` | 357796 | `3411692820cb8d47543f69496aa25fd603a358f4498046f41c508a5a3342210e` | Lucide icon UMD (blob, all boards) |
| `project/Cart.dc.html` | 26084 | `813de35d0f963254f110888137368a9e1e9245d6cd3fa677b2fc9700db1443a9` | board |
| `project/Flow.dc.html` | 5884 | `0322bd88be6eba86eb4ee4cfd4e6b2fc3c34ad5f861bd83256f5b28e024abd79` | board |
| `project/ItemSheet.dc.html` | 12707 | `b4c44c0a9e5457117cba7974cc5216bfc9301a6156891e983fb949e43fde2418` | board |
| `project/Journey.dc.html` | 49667 | `500db08d6e3ec70ef1bbe0a81bdff225c6e330f662c30901255a39ee723e3f9f` | board |
| `project/Leave.dc.html` | 6983 | `29bdfc30522d1e68c9d9f2b5a1d6a5b9b92150f5dfc91571872d0765fe474c05` | board |
| `project/Main.dc.html` | 28725 | `093baa523d170af742bdbadd47223c7e0f56254eeac3f777442a9def3fb7df9f` | board |
| `project/Menu.dc.html` | 16087 | `903263e812148802d0ea9596d8048860efefe720bc3497959e8ee3bc408ab77a` | board |
| `project/Overview.dc.html` | 8320 | `15f886a4c0994aaafeeee9f30d7972b5b8533f4fa31634f4eb24426a5e74d6ab` | board |
| `project/SeatSheet.dc.html` | 8198 | `cd9eeac2882b3fc64a73e23979c453b1f219521cd649c201beb2d7731f2ca2d3` | board |
| `project/canvas.json` | 4987 | `c6890bd89d132934e174f8174e5c5380cc284b9dbd0c0f702f092746cda5cae0` | canvas index (boards, notes R1–R10, DS record) |
| `project/ds/theloftbardesignsystem_99bbff/_ds_bundle.js` | 334785 | `8dabe62f5f9313829b05ac90564785a94d08e508abbe7b33727de87ec5d83aad` | DS component bundle (read for exact component sizes) |
| `project/ds/theloftbardesignsystem_99bbff/assets/fonts/NotoSansThai-Bold.ttf` | 47480 | `0be544f347b3ab6382bdc2b555a783727a4858a3dc140670406924670967d916` | font |
| `project/ds/theloftbardesignsystem_99bbff/assets/fonts/NotoSansThai-Regular.ttf` | 47484 | `9acb585d8662ca4ed1b1cf5889dfa1393f8555103b3986e1ea1e3af4faef70bd` | font |
| `project/ds/theloftbardesignsystem_99bbff/assets/fonts/NotoSansThai-SemiBold.ttf` | 47552 | `2e0c06600ac07f9e22c9d360d3e3b37651af9aff9d2dd4b418ba9fd6856c51ea` | font |
| `project/ds/theloftbardesignsystem_99bbff/styles.css` | 311 | `7866bbdf568cd66d45e96b2489b917076ee3e7ab42478f8ef7ef2d1b34f9bc1c` | DS token entry (imports tokens/*) |
| `project/ds/theloftbardesignsystem_99bbff/tokens/base.css` | 852 | `b0dca6d6222bca9864348d20f2d0522d9a428b6b9100d3bba4f434f5d2d917a6` | DS tokens |
| `project/ds/theloftbardesignsystem_99bbff/tokens/colors.css` | 6613 | `99c03da4fee89686b67b4e1ea9a9895d1fa9ab5fdfff6ddb50eb1b4a484be8cf` | DS tokens |
| `project/ds/theloftbardesignsystem_99bbff/tokens/elevation.css` | 1567 | `49d239c658fe4bec8642074191d22011eef872bcefd79f9e8df08120f0f1931e` | DS tokens |
| `project/ds/theloftbardesignsystem_99bbff/tokens/fonts.css` | 691 | `8ab8369728a9af235c3998a3cad388d0c348d802f7e4a9a999cb95e48ce2b30d` | DS tokens |
| `project/ds/theloftbardesignsystem_99bbff/tokens/heroui.css` | 1555 | `7a259174df15534fdab234363690592a165b829732d1724487cd1df4240989cb` | DS tokens |
| `project/ds/theloftbardesignsystem_99bbff/tokens/motion.css` | 415 | `f722b6aff937e6950b8ba19ae2917327f202e3c1b9ebddfbbfde602c1d76b40e` | DS tokens |
| `project/ds/theloftbardesignsystem_99bbff/tokens/radius.css` | 225 | `8a8fa95063c7b34da5520acae8c002430eb799e0b8c913c66a7af97bfb49ee85` | DS tokens |
| `project/ds/theloftbardesignsystem_99bbff/tokens/spacing.css` | 445 | `636c636975a82e319862efceb54e5822da01937eabec0f0b5a1292169b002c52` | DS tokens |
| `project/ds/theloftbardesignsystem_99bbff/tokens/typography.css` | 1727 | `9645fa74a5f12cbea4cfaa7613810ebe4f79db1c5a7b2d93eb5198eb52ec69e2` | DS tokens |
| # | Drift | Fix |
|---|---|---|
| D1 | **No Expo theme yet** (`app/mobile/` not on this branch, DR-008). CD-14 is `expo-staff`, so there is nothing to diff. | The first mobile feature brief generates the RN theme from this snapshot's `tokens/*.css` (249 tokens, dark + light) — Pre-decided item, not inferred by the executor. |
| D2 | Web `globals.css` (BRIEF-014) vs snapshot: all shared `:root` values equal; 35 semantic names absent on web (`--sp-*`, `--stack*`, `--tap-min` / `--tap-comfortable`, `--card-pad*`, `--ease-*`, `--font-ui` / `--font-thai` / `--font-numeric`, `--success-foreground`, `--warning-foreground`, `--bar-height`, `--sheet-grab`, `--gutter-*`, `--pos-key`, `--section-gap`, `--field-border-width`, `--ls-body`) + 55 primitives. | Info for CD-14 (mobile). For web CDs: check each name a board uses when writing that web brief; map to Tailwind scale or add to `globals.css` there. |
