# Ticketing — UI

> Screens, states and actions for `docs/features/ticketing/`. Requirements: [requirements.md](requirements.md) · Design: [design.md](design.md) (P1–P2 rev 2, DR-040, DR-041). Every row is an AC source for the frontend briefs.
> Written 2026-12-10 (unattended run); rev 2 after Field review 2026-12-10 (F1–F7). Record: `docs/design/CD-23-handoff.md`.

| | |
|---|---|
| **Design** | CD-23 rev 3 — **approved · snapshot taken** (Field review round 2 applied; Field renders before approval) · canvas https://claude.ai/artifact/X4HxxjTdBZLWzJnWLjesFy · version `1796922265-c40c` |
| **Design system** | DS `1791561405-c72e` · web = HeroUI v3 · staff app = HeroUI Native |
| **Approved by** | Field, 2026-12-11 00:05 (in session, Cowork) on `1796922265-c40c` |
| **Snapshot** | `design-source/CD-23/` — 28 files, SHA-256 below, taken at version `1796922265-c40c` |
| **Open for Field** | none — PS1–PS8 answered · PG1 closed (F5) · PG2–PG3 not drawn (see Design gaps) |

## Overview
- **Goal:** guests buy from a phone with no app; staff scan each ticket's QR in the staff app (POS: type the code or search the name as fallback); the owner sees sold vs checked in.
- **Users:** guest (public page) · door staff `ticket:check_in` · owner / manager `event:manage`.
- **Surfaces:** public buy / pay / e-ticket (390 first, 1280) · POS door (1280 / 1024 / 390) · back-office report (1280 / 390) · **staff app door scan (mobile, primary — DR-042)**; POS door = fallback.
- **Journeys:** J1 buy 2 tickets: form → 15-min hold + QR ฿600 → slip → e-ticket with 2 QR + codes (E1–E3) · J2 POS door: type code → valid → same code again = used → switch to name search (E1–E3) · J2-app: scan K7Q2MD → valid + ใบถัดไป → scan again = used (E1–E2).
- **Out of scope:** waiting-room queue · refunds inside the system (manual) · seat maps.

## Screens (boards)
| Board | Screens | States |
|---|---|---|
| buy + pay (+ ต่อ 2) | buy, pay, e-ticket | desktop buy · invalid · BOT_CHECK_FAILED · HOLD_LIMIT (per phone) · HOLD_LIMIT (per order, 4b) · HOLD_LIMIT (rate) · few left (SOLD_OUT for the asked qty) · sold out · early bird · holding · near expiry · expired (slip still accepted) · HOLD_EXPIRED_SOLD_OUT · SLIP_ALREADY_USED · amount mismatch · desktop pay · ticket with one used · desktop ticket + LINE toast |
| door (POS · สำรอง) + report (+ ต่อ 2, 3) | door, report, denied | idle (scan-in-app line) · valid · TICKET_USED · TICKET_WRONG_EVENT · TICKET_NOT_FOUND → ค้นชื่อแทน · search · search empty · 1024 search · 390 valid · 390 search (9b) · denied `ticket:check_in` · report (read-only) · before event · no sales · denied `event:manage` · report 390 · report loading (door·16) · report error (door·17) |
| door · app (390) | app อื่นๆ, pick event, scan, type code, denied | อื่นๆ + shortcut card · pick event · camera · valid (auto-return ~2 s, ใบถัดไป) · used · wrong event · not found · type code · camera denied → พิมพ์รหัสแทน · denied `ticket:check_in` |
| journey-2-app (390) | scan | scan → valid + ใบถัดไป → same QR → used |

## Screen × State matrix
| Screen | default | loading | empty | error | validation | in progress | success | denied | 1024 | 390 |
|---|---|---|---|---|---|---|---|---|---|---|
| Buy | buy·1 | — | buy·7 (sold out) | buy·3–6 (incl. 4b) | buy·2 | buy·9 | → pay | — | — | J1·1 |
| Pay | buy·15 | — | — | buy·12–14 | — | buy·10, J1·3 | J1·4 | — | — | J1·2 |
| Hold expired | buy·11 | | | buy·12 | | | | | | |
| E-ticket | buy·17 | — | — | — | — | — | — | — | — | J1·4, buy·16 |
| Door (POS) | door·1 | door J2·1 | — | door·3–5 | — | J2·1 | door·2 | door·10 | door·8 | door·9 |
| Door search (POS) | door·6 | — | door·7 | — | — | — | — | — | door·8 | door·9b |
| App อื่นๆ / pick event | app·1, app·2 | — | — | — | — | — | — | app·10 | n/a | app·1–2 |
| App scan | app·3 | — | — | app·5–7, app·9 | — | J2-app·1 | app·4 | app·10 | n/a | app·3–9 |
| App type code | app·8 | — | — | app·7 | — | — | app·4 | — | n/a | app·8 |
| Report | door·11 | door·16 | door·13 | door·17 | — | door·12 | — | door·14 | — | door·15 |

## Action table
| UI action | Endpoint (P2) | Success | Errors → UI |
|---|---|---|---|
| Buy (hold) | `POST /public/events/:id/holds` {name, phone, qty, consent, turnstileToken} | pay page with QR + 15-min timer | `BOT_CHECK_FAILED` 403 (shared, DR-040) → Turnstile reset · `HOLD_LIMIT` 409 {reason per_order / per_phone / rate, remaining} → copy per reason, stepper capped · `SOLD_OUT` 409 {available} → stepper capped to available, or sold-out page at 0 · `VALIDATION_ERROR` 400 |
| Send slip | `POST /public/holds/:id/slip` | e-ticket page | `SLIP_ALREADY_USED` 409 · `HOLD_EXPIRED_SOLD_OUT` 409 → "ติดต่อร้านเพื่อคืนเงิน" · amount ≠ hold → rejected, hold unchanged, "ยอดในสลิปไม่ตรง — ติดต่อร้าน" |
| Open e-ticket | `GET /public/tickets/:token` | tickets with QR + code + status | invalid token → not found page (PG3) |
| Check in by code (POS) / by QR scan (staff app — QR holds the code) | `POST /tickets/check-in {code}` | "ใช้ได้" card / sheet, counter +1, `otherUnused[]` → ใบถัดไป | `TICKET_USED` 409 (time + staff) · `TICKET_WRONG_EVENT` 409 → card names the event (`data { eventTitle, startsAt }`, DR-068) · `TICKET_NOT_FOUND` 404 → POS: ค้นชื่อแทน; app: พิมพ์รหัส · camera permission denied (device) → explain + พิมพ์รหัสแทน |
| Search | `GET /tickets/search?eventId&q` | rows with check-in button | empty → hint |
| Report (read-only) | `GET /events/:id/tickets/report` | tiles + buyers (phone last 4) + hold + slip summary | 403 → denied |
| Sale settings | `PATCH /events/:id` — CD-20 F7 event editor | — | — (not on this CD) |

## Messages & strings (samples)
"ไปชำระเงิน" · "กดแล้วระบบถือที่ให้ 15 นาทีระหว่างชำระเงิน" · timer "ถือที่ เหลือ 14:32" / "เหลือ 01:05" / "หมดเวลาถือที่" · "หมดเวลาแล้วยังส่งสลิปได้ ถ้ายังมีที่ว่าง" · "ที่เต็มแล้ว — ออกตั๋วไม่ได้ … กรุณาติดต่อร้านเพื่อคืนเงิน" · "แสดง QR นี้ที่ประตู · สแกนไม่ได้ให้บอกรหัส 6 ตัว" · few left: "ตั๋วเหลือ 3 ใบ" / "ขอ 4 ใบไม่ได้ — ลดเหลือ 3 ใบแล้วกดซื้อ" · app denied: "คุณยังตรวจตั๋วไม่ได้" · "ต้องใช้สิทธิ์ ตรวจตั๋ว (ticket:check_in)" · POS idle: "สแกนผ่านแอปพนักงาน · หน้านี้สำหรับพิมพ์รหัสหรือค้นชื่อ" · app shortcut: "ตรวจตั๋ว · Vinyl Night vol.3" · "ยอดในสลิปไม่ตรง — ติดต่อร้าน" · door: "ใช้ได้ · คุณบี · ใบที่ 1 / 2" · "ตั๋วนี้เข้างานไปแล้ว · เช็กอิน 20:14 โดย แนน" · "ตั๋วของงานอื่น". Report: "ขาย 80 · เข้างาน 73" · ค่าตั๋ว ฿22,500.00 (30 early bird × ฿250.00 + 50 × ฿300.00).

## Behaviour decisions
- Phone-first buy page; quantity stepper with the caps written under it (6 per order, 10 per phone per event).
- Result card on the door uses a border colour **and** a text badge (never colour only); the code input is large for dim light.
- One purchase → several tickets, each with its own code and status; a used ticket fades on the guest's page.
- Report shows phone last 4 only; purged phones show "ลบแล้ว (PDPA)".
- Report is read-only; sale settings (price, early bird, seats, caps) live only in the CD-20 event editor's ขายตั๋ว section (F5, CD-20 F7).
- Door: staff app scan is primary (DR-042); POS door is one column with two modes and no side panels; not-found switches to name search without retyping.
- Every ticket shows its own QR next to its code; code alphabet has no I, O, 0, 1 and the input upper-cases.

## Spec questions for Field
No spec file was edited. Recommended option is drawn.

| # | Question | Options | Recommended (drawn) | Board affected | Why |
|---|---|---|---|---|---|
| PS1 | Two codes for the same Turnstile failure: ticketing `BOT_CHECK_FAILED 403`, events `BOT_CHECK_FAILED` 403` | a) one shared code for both public forms · b) keep both | a (UI copy is the same either way) | buy·3, CD-20 public·5 | one public client, one handler |
| PS2 | `HOLD_LIMIT` covers rate limit and both caps — the UI needs to tell them apart | a) `HOLD_LIMIT` + `reason: 'per_order'|'per_phone'|'rate'` + `remaining` · b) three codes | a | buy·4–5 | "buy up to 2 more" needs the remaining count |
| PS3 | Slip amount differs from the hold amount (`slip_amount` exists) | a) reject, hold stays, "ยอดในสลิปไม่ตรง — ติดต่อร้าน" · b) accept and record | a | buy·14 | an amount-locked QR should not produce a different amount; manual case |
| PS4 | Unknown code at the door — no error code in P2 | a) 404 `TICKET_NOT_FOUND` · b) reuse `VALIDATION_ERROR` | a | door·5 | the door needs a distinct "not found" vs "bad format" |
| PS5 | After a valid check-in, offer the buyer's other tickets ("ใบถัดไป")? | a) yes — check-in response lists the hold's other unused codes · b) no | a | door·2 | groups arrive together; saves typing |
| PS6 | `SOLD_OUT` when fewer seats remain than asked | a) 409 with `available` → UI limits the stepper · b) plain sold out | a | buy·6 | the guest can still buy what is left |
| PS7 | Who sees the buyer list in the report | a) `event:manage` only, phone last 4 · b) door staff too | a | door·11 | PDPA — door staff need search, not the list |
| PS8 | Requirements flow step 1 shows 2 tickets = ฿900 (฿450 each); the canvas uses ฿300 each (2 = ฿600) | a) sample price only — no rule; Cowork aligns the example · b) the canvas switches to ฿450 | a | buy·*, J1 | the price is per event; the example number carries no rule |

**Answered (Field, in session, 2026-12-10):** PS1 a (shared `BOT_CHECK_FAILED` 403) · PS2–PS8 a · code alphabet without I / O / 0 / 1 · PG1 closed by F5. Contract lines: `design.md` › Contract additions.

## Design gaps
| # | Gap | Recommended |
|---|---|---|
| PG1 | ~~Caps per order / per phone not in the CD-20 editor~~ | **Closed** — CD-20 F7 ticketed section; card removed from the report (F5) |
| PG2 | LINE push of the e-ticket (only when LINE OA is enabled) | toast drawn; LINE message layout belongs to the notifications CD |
| PG3 | Invalid / expired ticket link page | reuse the public not-found page — not drawn |

## Design source snapshot

Taken 2026-12-11 from the approved canvas (artifact `f367d897-c2b6-43dd-bff9-2e8939001074`, version `1796922265-c40c`, DS `1791561405-c72e`, Claude Design, cd-template §6). Boards were read as text and never opened as HTML. The `.dc.html` boards + `canvas.json` are byte copies of the artifact files (SHA-256 equal to the artifact's `list_files`). The DS bundle, fonts and tokens are byte-identical to the CD-18 snapshot (same SHA-256 as the artifact's `list_files`). The Lucide UMD blob is the same 357796-byte file as CD-18's (SHA-256 `3411692820cb…2210e`), stored under this canvas's blob id.

| File | Bytes | SHA-256 |
|---|---|---|
| `blobs/78112bca6f16d59b5ac5b20f39feb3d5.js` | 357796 | `3411692820cb8d47543f69496aa25fd603a358f4498046f41c508a5a3342210e` |
| `project/Buy.dc.html` | 9531 | `8b29e704c87996eddfdbed7471ec6696112a186b97b2e44547a048e75cbbd08b` |
| `project/Buy2.dc.html` | 4223 | `994843269ddeb9d78f57cdeed5b43c7fc4a091fbc7f41bf00b76ee114b4619a6` |
| `project/Door.dc.html` | 4642 | `704a01189a91356b9869bc2151829d1626c4f3730205222eb0879d9829a652ac` |
| `project/Door2.dc.html` | 5825 | `8992e08d513176791dce4324c5606844b3607f4c90310e79201decbc04cb3305` |
| `project/Door3.dc.html` | 5306 | `9980306888de3b783fd1c5bf41c3e580cd52549ff1eaa2c423e3eda474fa9824` |
| `project/DoorApp.dc.html` | 7339 | `e0ca088dd8a8b5e80af47f33b03998e9734e1844806ad76f44e5844b59f9936f` |
| `project/Flow.dc.html` | 7147 | `7fdc1d07a22706b86feacbdabd5b4b323c7494c264763c2309eebe11dd5b56e1` |
| `project/Journey1.dc.html` | 5040 | `07a850a697cff0a8fe9d15d9c957856d5db9abcc67e5e3d5fedba2470af95e5e` |
| `project/Journey2.dc.html` | 5102 | `689bb2039b192cfa01b8c5929dda94129fdca702633446ae23a51e60de674e75` |
| `project/Journey3.dc.html` | 4096 | `2eec42c9aa9c669cbd72fa7b35c2d9e0a441872bcd7e667209034adec15d16e2` |
| `project/Overview.dc.html` | 6918 | `1c022a47adc91bc1513860c3138bc4cf71262377aef65b50b311ad1e0ccdb7a8` |
| `project/Screen.dc.html` | 61717 | `398a65f6fed283a0851534a17c8dd84e082a72369595c5e38ee80420b2127ca1` |
| `project/canvas.json` | 3892 | `363454edf7a357a9c1c76d356e15da1bf8c7b0142e57b594341f1ab32a98c6c3` |
| `project/ds/theloftbardesignsystem_99bbff/_ds_bundle.js` | 334785 | `8dabe62f5f9313829b05ac90564785a94d08e508abbe7b33727de87ec5d83aad` |
| `project/ds/theloftbardesignsystem_99bbff/assets/fonts/NotoSansThai-Bold.ttf` | 47480 | `0be544f347b3ab6382bdc2b555a783727a4858a3dc140670406924670967d916` |
| `project/ds/theloftbardesignsystem_99bbff/assets/fonts/NotoSansThai-Regular.ttf` | 47484 | `9acb585d8662ca4ed1b1cf5889dfa1393f8555103b3986e1ea1e3af4faef70bd` |
| `project/ds/theloftbardesignsystem_99bbff/assets/fonts/NotoSansThai-SemiBold.ttf` | 47552 | `2e0c06600ac07f9e22c9d360d3e3b37651af9aff9d2dd4b418ba9fd6856c51ea` |
| `project/ds/theloftbardesignsystem_99bbff/styles.css` | 311 | `7866bbdf568cd66d45e96b2489b917076ee3e7ab42478f8ef7ef2d1b34f9bc1c` |
| `project/ds/theloftbardesignsystem_99bbff/tokens/base.css` | 852 | `b0dca6d6222bca9864348d20f2d0522d9a428b6b9100d3bba4f434f5d2d917a6` |
| `project/ds/theloftbardesignsystem_99bbff/tokens/colors.css` | 6613 | `99c03da4fee89686b67b4e1ea9a9895d1fa9ab5fdfff6ddb50eb1b4a484be8cf` |
| `project/ds/theloftbardesignsystem_99bbff/tokens/elevation.css` | 1567 | `49d239c658fe4bec8642074191d22011eef872bcefd79f9e8df08120f0f1931e` |
| `project/ds/theloftbardesignsystem_99bbff/tokens/fonts.css` | 691 | `8ab8369728a9af235c3998a3cad388d0c348d802f7e4a9a999cb95e48ce2b30d` |
| `project/ds/theloftbardesignsystem_99bbff/tokens/heroui.css` | 1555 | `7a259174df15534fdab234363690592a165b829732d1724487cd1df4240989cb` |
| `project/ds/theloftbardesignsystem_99bbff/tokens/motion.css` | 415 | `f722b6aff937e6950b8ba19ae2917327f202e3c1b9ebddfbbfde602c1d76b40e` |
| `project/ds/theloftbardesignsystem_99bbff/tokens/radius.css` | 225 | `8a8fa95063c7b34da5520acae8c002430eb799e0b8c913c66a7af97bfb49ee85` |
| `project/ds/theloftbardesignsystem_99bbff/tokens/spacing.css` | 445 | `636c636975a82e319862efceb54e5822da01937eabec0f0b5a1292169b002c52` |
| `project/ds/theloftbardesignsystem_99bbff/tokens/typography.css` | 1727 | `9645fa74a5f12cbea4cfaa7613810ebe4f79db1c5a7b2d93eb5198eb52ec69e2` |

**Dependency closure.** Boards reference only `./support.js` (editor runtime, not a file) · `ds/theloftbardesignsystem_99bbff/styles.css` (+ `tokens/*.css`, fonts) · the Lucide UMD blob · each other (`Screen` is imported by every board). All present above.

**Repo drift.** Same DS bytes as the CD-18 / stock snapshots, so the 2026-12-09 `app/frontend/src/app/globals.css` comparison in `docs/features/stock/ui.md` (D1, D2) applies unchanged.
