# Audit — BRIEF-129 Staff confirm or decline guest table requests on the POS; the owner confirms whole-bar requests after clearing the night (events W5)

| | |
|---|---|
| **Auditor** | Cowork — Claude app (separate tool; assigned by brief header *Auditor Cowork*) · **Date** 2026-12-13 |
| **Brief revision** | 3 (3a: DR number only) · **Audited S** `936ae5c` · **Lock commit** `3cbd0d5` |
| **Flags** | none hard → no flag checklist applies (owner-accepted oversize, Field 2026-12-12) |
| **Recommendation** | PASS |

Read from the main checkout by ref against `origin/main` `2dcd7db` (the branch contains it: merge `5211eac`); screenshots from `.worktrees/BRIEF-129/.field-kit/proof/`. Rules as of field-kit 0.2.0 (workflow Rev 26, `bans.md`, FE-52). CI on S green (run 49029964687, attempt 2; attempt 1's one timeout is in an untouched file, disclosed).

## Rows
| Row | Result | Evidence (`path:line` · test name · screenshot) |
|---|---|---|
| A1 | pass | `venue-deposit-setting.e2e-spec.ts` (null to owner + staff · owner save → `"100.00"`, PATCH alone 400, DB unchanged) · `menu.e2e-spec.ts:144` · run proof curl → `"100.00"` |
| A2 | pass | `requests.spec.ts` AC 2 owner / staff · `bookings.spec.ts` AC 5 / AC 12 (e2e-change) · `RequestAction.tsx` (whole bar only with `event:manage`) · `AC2-requests-owner.png`, `AC2-requests-staff.png` |
| A3 | pass | `requests.spec.ts` AC 3 · `confirm.ts` `confirmValues`, `depositHint`, `requestInfo` · `AC3-confirm-request.png` |
| A4 | pass | `requests.spec.ts` AC 4 (double click → one POST, exact body) · `useRequestActions.ts` busy gate · `AC4-confirm-saved.png` |
| A5 | pass | `requests.spec.ts` AC 5 ×3 · `confirm.ts` `toConfirmBody`, `moneyOf` · `AC5-confirm-invalid.png` |
| A6 | pass | `requests.spec.ts` AC 6 · `AC6-request-declined.png` |
| A7 | pass | `requests.spec.ts` AC 7 ×2 · `confirm.ts` `requestRefusal` · `AC7-confirm-conflict.png`, `AC7-confirm-not-pending.png` |
| A8 | pass | `requests.spec.ts` AC 8 ×2 · `AC8-wholebar-confirm.png`, `AC8-wholebar-saved.png` |
| A9 | pass | `requests.spec.ts` AC 9–10 journey · `confirm.ts` `nightRange` (−12 h, +1 min), `nightOverlaps` (inclusive window = `reservation.sql.ts:10-11`) · `AC9-wholebar-overlaps-2.png` |
| A10 | pass | same journey (amounts survive; one cancel; one PATCH to 25 ธ.ค.) · `useBookingActions.ts` `close` pops `inner`, `confirmCancel(row, onDone)` · `useSaveBooking.ts` `onDone` on success only · `AC10-wholebar-overlaps-1.png`, `-0.png` |
| A11 | pass | `requests.spec.ts` AC 11 ×3 · `confirm.ts` `wholeBarRefusal` (`safeParse` of `ReservationConflictDataSchema`; `[]` → ticketed; `seats: []` → whole bar; else list + refetch) · `AC11-wholebar-conflict.png`, `-ticketed.png`, `-overlap-late.png` |
| A12 | pass | `requests.spec.ts` AC 12 · `AC12-wholebar-declined.png` |
| A13 | pass | `requests.spec.ts` AC 13 ×2 (`main` fits) · `AC13-confirm-request-390.png`, `AC13-wholebar-390.png` |
| T1 | pass | every §6 row has a test asserting texts, bodies (write log), button state and rows; failure cases present (400 ×2, 409 ×4 kinds, invalid, empty money) |
| T2 | pass | lock `3cbd0d5` = first `test(BRIEF-129): acceptance (red)` in `origin/main..S`; red on assertions (handoff, names cited per workflow Rev 26 Step 0); net diff `3cbd0d5..936ae5c` on the two locked files is empty; no `.only` / `.skip` / `xit`; `check-lock.sh` pass |
| P1 | pass | protected paths in the diff: `menu.e2e-spec.ts` (`4432d09`, one line as §9), `bookings.spec.ts` (`ac74f15`, :244 / :248 / :255 / :448 exactly as §9), `DR-063` + brief (seed `6e2c0bb`, `Approved-by: Field (decision)`), `design.md` (§9 Step 10 lines only) — each with its trailer and *Owner approvals* row |
| P2 | pass | runtime code ↔ `runproof` (recorded) · contract change ↔ `guard` + DR-063 Approved · screens ↔ `ui` |
| P3 | pass | files outside §4 (`confirm/{RequestShell,RequestAlert,ConfirmRequestFields,WholeBarFields,WholeBarFlow}.tsx`, `RequestAction.tsx`, `useConfirmRequest`, `useWholeBarConfirm`, `useVenueSettings`, `useDepositPerHead`, `useBookingEditor`, `dialog/TextInput.tsx`) each disclosed with a reason; `BookingsScreen.tsx` is the route import the code-map `day.ts` row names |
| F | n/a | no hard flag on the brief |
| U1 | pass | `ui.md` rows for this slice: Bookings conflict (bk·14, seat request) and *Confirm request* (confirm, `RESERVATION_CONFLICT`, not_pending, pos390·5), *Whole-bar confirm* (confirm, overlaps 2 → 1 → 0, conflict, pos390·10) implemented; deposit QR (bk·15–19) and the owner money choice are W6, deferred by §2 *Out*; Action-table failures for *Confirm request*, *Decline*, *Confirm whole bar* implemented |
| U2 | pass | 19 AC-check shots + 6 live shots opened; see *Screenshots* |
| R1 | pass · Suggests #1, #2 | diff scanned for CORE-01/02/03/04/07, FE-10/11/20/21/22/23/31/32/52; `check-bans.sh` pass; no known violation (`bans.md`) touched or extended |
| D1 | pass | `design.md` As-is, DR-063 line, two code-map rows, W5 "built — BRIEF-129" exactly as §9; `openapi.json` regenerated; no invariant touched |
| D2 | pass | gates with exits (heavy runs via `run.sh --heavy`; the two backend e2e failures and three unit timeouts are in untouched files, re-run alone green, CI on S green), run proof with raw output, Builder's choices inside their bounds, disclosures, questions |

### Screenshots (U2)
- `AC2-requests-owner.png` — เดือนนี้: คุณดี "ค่าเริ่ม ฿600" + [ยืนยัน]; คุณเอช "—" + [ยืนยันเหมาร้าน]; booked rows unchanged. `AC2-requests-staff.png` — staff (one sub-tab): คุณดี [ยืนยัน], คุณเอช "—" and no button.
- `AC3-confirm-request.png` — "ยืนยันคำขอ · คุณดี 6 คน", info "คำขอจากเว็บ · วันนี้ 21:00 · 081-222-3333", "(มีลูกค้า)" on T1–T3, C1–C4, T4–T7 free, มัดจำ (บาท) 600.00, ปล่อยโต๊ะ 22:30, hint "ค่าเริ่ม ฿100 × 6 คน = ฿600.00 · …", [ยกเลิก] [ปฏิเสธ] [ยืนยัน].
- `AC4-confirm-saved.png` — Toast "ยืนยันแล้ว · คุณดี 21:00"; คุณดี "จองแล้ว", T6, "มัดจำ ฿600 รอสลิป", ปล่อย 22:30; chips 7 · 0 · 6 · 1.
- `AC5-confirm-invalid.png` — "ยังยืนยันไม่ได้ — แก้ 3 จุด" + the three inline messages (table, money, release).
- `AC6-request-declined.png` — Toast "ปฏิเสธคำขอแล้ว · คุณดี" + "แจ้งลูกค้าทางโทรศัพท์ / แชท"; row gone; รอยืนยัน 0.
- `AC7-confirm-conflict.png` — คุณยู, "19 ธ.ค. 20:00 · 081-444-5555 · "ขอนั่งใกล้เวที"", danger Alert with "ส. 19 ธ.ค. ยืนยันเหมาร้านแล้ว · …", form kept. `AC7-confirm-not-pending.png` — warning Alert, ปฏิเสธ and ยืนยัน disabled, list behind refetched (คุณดี on T6, จองแล้ว).
- `AC8-wholebar-confirm.png` — "ยืนยันเหมาร้าน · ส. 26 ธ.ค.", info line, both labelled money fields (5000 / 3000), the "ยืนยันแล้ว: …" note, [ปฏิเสธ] [ยืนยันเหมาร้าน]. `AC8-wholebar-saved.png` — Toast "ยืนยันเหมาร้านแล้ว · ส. 26 ธ.ค. คุณเอช"; row "จองแล้ว · มัดจำ ฿3,000 รอสลิป".
- `AC9-wholebar-overlaps-2.png` — warning Alert "มีการจองโต๊ะ 2 รายการในคืนนั้น", list header, คุณพี / คุณคิว rows with [ยกเลิก] [ย้ายวัน], "ยืนยันเหมาร้าน (เหลือ 2 รายการ)" disabled. `AC10-…-1.png` — "ยกเลิก คุณพี แล้ว · เหลือ 1 รายการ", W4 Toast "ยกเลิกการจองแล้ว", amounts kept. `AC10-…-0.png` — "จัดการครบแล้ว: ยกเลิก คุณพี · ย้าย คุณคิว — ยืนยันเหมาร้านได้", no list, button enabled; คุณคิว now 25 ธ.ค. behind.
- `AC11-wholebar-conflict.png` — คุณวี ส. 19 ธ.ค.: "มีงานเหมาร้านที่ยืนยันแล้วในช่วงนี้", confirm disabled. `-ticketed.png` — "ยืนยันไม่ได้ — มีอีเวนต์ขายตั๋วในช่วงนี้", 5000 / 3000 kept. `-overlap-late.png` — คุณพี listed with buttons after the 409, "(เหลือ 1 รายการ)" disabled.
- `AC12-wholebar-declined.png` — Toast "ปฏิเสธคำขอแล้ว · คุณเอช"; คุณเอช gone from เดือนนี้.
- `AC13-confirm-request-390.png` / `AC13-wholebar-390.png` — bottom sheets; overlap buttons on their own line; "ยืนยัน (เหลือ 2)".
- Live (run proof): staff 7 วัน "ค่าเริ่ม ฿400" + [ยืนยัน], whole-bar "—" no button; owner overlap list (คุณย้าย C1) → moved to 16 ธ.ค. → Toast "ยืนยันเหมาร้านแล้ว · อ. 15 ธ.ค. คุณเหมา", rows: deposit ฿400 รอสลิป, ฿3,000 รอสลิป.
All match the board (`CF`, `WB`, `OV`, journey-4, PosPhone ·5 / ·10) with the brief's W5 copy changes (no "+ ส่ง QR").

## Findings
| # | Row | Reference | Must fix / Suggest | `path:line` | Current → Updated |
|---|---|---|---|---|---|
| 1 | R1 | CORE-02 | Suggest | `app/frontend/src/lib/reservations/confirm.ts` `busyValues` | Fills `guestPhone: row.guestPhone ?? ""` / `note: row.note ?? ""` into a `BookingValues` only so `busySeatIds` accepts it; the values are never read → give `busySeatIds` a narrow input (date, start, release, chosen seats) when the file is next touched |
| 2 | R1 | — (duplicate constant) | Suggest | `app/frontend/src/lib/reservations/confirm.ts:16` | Bangkok offset declared again beside `form.ts` / `business-date.ts` (disclosed) → export one from `lib/utils/business-date.ts` |

`Suggest` never blocks PASS.

## Outside the checklist (never blocks by itself)
| # | Type | What | `path:line` | Owner decision |
|---|---|---|---|---|
| 1 | `risk` | The busy hint marks a seat "(มีลูกค้า)" whenever it has a live visit **now**, even for a request on another date (`AC7-confirm-conflict.png`: T1 busy for ส. 19 ธ.ค.). This is BRIEF-116 P-4's rule applied as written, so it is not a defect of this brief; on future-date confirms it is noise | `app/frontend/src/lib/reservations/form.ts` `busySeatIds` | fix now (live visit counts only when the window includes now) · accept · later brief |
| 2 | `taste` | Next's dev badge ("Compiling…") shows in some e2e shots | `AC5`, `AC6`, `AC8` shots | — |
| 3 | `taste` | A confirmed whole bar's row shows the deposit only; the pending fee (฿5,000) is not on the row — W6 owns fee display | `rows.ts` `depositText` | — |

## Next
▶️ **Next → kj (Claude Code)** · model standard · effort low — audit PASS; ship commits this report + the handoff's Work commit / CI lines as H.

```
ship BRIEF-129
```
