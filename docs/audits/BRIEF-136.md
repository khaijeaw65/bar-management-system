# Audit — BRIEF-136 Staff take a booking's deposit on the POS (QR, slip or by hand), the owner takes the whole-bar fee, and the owner refunds or forfeits a cancelled booking's money (events W6)

| | |
|---|---|
| **Auditor** | Cowork — Claude app (separate tool; assigned by brief header *Auditor Cowork*) · **Date** 2026-12-13 |
| **Brief revision** | 5 · **Audited S** `9ee6532` · **Lock commit** `cf84fdd` |
| **Flags** | none hard → no flag checklist applies (owner-accepted oversize, Field 2026-12-13) |
| **Recommendation** | PASS |

Read from the main checkout by ref against `origin/main` `691c752` (the branch contains it; not moved since the seed per the Mac's last fetch). Screenshots from `.worktrees/BRIEF-136/.field-kit/proof/`. CI on S green (run 49093196538, full suite). Rules: field-kit 0.2.0 (workflow Rev 26 local gates, `bans.md`, FE-52).

## Rows
| Row | Result | Evidence (`path:line` · test name · screenshot) |
|---|---|---|
| A1 | pass | `payments-booking.spec.ts` AC 1 ×3 (owner, staff, menu_writer) · `AC1-badges-owner.png`, `AC1-wholebar-badges-owner.png`, `AC1-wholebar-badges-staff.png` |
| A2 | pass | AC 2 (tabs, QR image "พร้อมเพย์", copy, one QR POST) · `AC2-deposit-qr.png` |
| A3 | pass | AC 3 ×2 · `AC3-qr-not-set.png` |
| A4 | pass | AC 4 (disabled until chosen, "กำลังตรวจสลิป…", one slip POST with `image`, Toast, badge paid) · `AC4-slip-chosen.png`, `AC4-deposit-paid.png` |
| A5 | pass | AC 5 (three codes, image cleared, tab stays) · `AC5-slip-already-used.png` |
| A6 | pass | AC 6 ×3 (two bodies; reason required after a refused slip, no request) · `AC6-record.png`, `AC6-record-reason-required.png` |
| A7 | pass | AC 7 (fee paths, Toast, badge) · `AC7-fee-sheet.png`, `AC7-fee-paid.png` |
| A8 | pass | AC 8 (`paidElsewhere` → Toast, closed, refetched) · `AC8-paid-elsewhere.png` |
| A9 | pass | AC 9 ×2 (5th chip, counts unchanged, คุณคิม row; staff no chip) · `AC9-resolve-chip.png` |
| A10 | pass | AC 10 · `AC10-resolve-after-cancel.png` |
| A11 | pass | AC 11 ×3 (refund body + chip hides + filter back to ทั้งหมด; forfeit `{note:"ไม่มา"}`; empty refund note) · `AC11-resolve-refund.png`, `AC11-resolve-forfeit.png` (dialogs); the refund outcome (Toast, chip gone, ทั้งหมด) live in `live-owner-refunded.png` |
| A12 | pass | AC 12 ×2 (bottom sheets, tablist and `main` fit) · `AC12-deposit-sheet-390.png`, `AC12-resolve-390.png` |
| A13 | pass | AC 13 ×2 (action buttons by name per Rev 5; one whole-bar cancel POST; staff no [⋯]) · `bookings.spec.ts:453` (e2e-change) · `AC13-wholebar-cancel.png` |
| A14 | pass | AC 14 (fee forfeit `{note:"ลูกค้ายกเลิก"}`, Toast, คุณนก keeps only [คืน / ริบมัดจำ], chip 2) · `AC14-fee-forfeit.png` |
| T1 | pass | every §6 row has outcome assertions (bodies from the write log, Toasts, badges, chip counts, buttons by name); failure cases present (2 QR refusals, 3 slip refusals, 409 changed, empty reasons) |
| T2 | pass | lock `cf84fdd` = first `test(BRIEF-136): acceptance (red)` in `origin/main..S`; red on the new behaviour (handoff, names cited); net diff on `payments-booking.spec.ts` since the lock is empty; no `.only` / `.skip`; bans pass |
| P1 | pass | protected paths in the diff: `bookings.spec.ts:453` (`59f11c5`, `Approved-by: Field (e2e-change)`, exactly §9) · `design.md` (§9 Step 10 lines only: As-is, code-map row, W6 cell) · the brief in the seed `2431928` |
| P2 | pass | runtime code ↔ `runproof` (recorded, slip narrowed as §7) · screens ↔ `ui` · `guard` for the §9 unlocks; no contract or schema change |
| P3 | pass | files outside §4 disclosed with reasons: `BookingBadge.tsx` (tone export), `MoneyBadge.tsx`, `ResolveActions.tsx`, the six `payment/**` parts |
| F | n/a | no hard flag |
| U1 | pass | `ui.md` *Deposit sheet* (bk·15 QR, bk·16 checking, bk·17 `SLIP_ALREADY_USED`, record, bk·19 paid; pos390·6), *Cancel / no-show* (owner money part via the chip per P-7; staff bk·23 unchanged) and the Action-table failures (*Deposit QR / slip / record*: `SLIP_ALREADY_USED` 409 · 400; *Refund / forfeit*) implemented; the one-step owner `CX` variant deferred by §2 *Out* (Field-accepted) |
| U2 | pass | 21 AC-check shots + 4 live shots opened; see *Screenshots* |
| R1 | pass · Suggest #1 | diff scanned for CORE-01/02/03/04/07, FE-10/11/20/21/22/23/31/32/41/52; every new `.catch` handles the error (share: silent only for a cancelled share; QR: Toast + close, then rethrow); no known violation (`bans.md`) touched |
| D1 | pass | `design.md` exactly per §9; no invariant touched |
| D2 | pass | local gates per workflow Rev 26 (web lint / type / unit 668; 7 e2e files 82) + CI full suite green; run proof with raw output; Builder's choices inside their P-items; disclosures (checkout callers, `slip_verify`, run-proof settings through the API) |

### Screenshots (U2)
- `AC1-badges-owner.png` — วันนี้ (`w6`): คุณซี "มัดจำ ฿200 รอสลิป" underlined (button), คุณบี "มัดจำ ฿600 จ่ายแล้ว" plain, chip "รอคืน / ริบ 1", ทั้งหมด 7 unchanged. `AC1-wholebar-badges-owner.png` — เดือนนี้: คุณพลอย two badge buttons (มัดจำ ฿3,000 / ค่าเหมา ฿5,000 รอสลิป) + [ลูกค้ามาแล้ว] [⋯]; คุณเจ [⋯] for the owner. `AC1-wholebar-badges-staff.png` — staff: deposit underlined, fee plain, no [⋯] on whole bars, no chip.
- `AC2-deposit-qr.png` — "มัดจำ ฿200.00 · คุณซี 2 คน", tabs, QR, "฿200.00 (ล็อกยอด)", hint, [คัดลอกรูป QR], [ปิด] [รอสลิป] (board `DP.qr`). `AC3-qr-not-set.png` — danger Alert "ยังไม่ได้ตั้งพร้อมเพย์ของร้าน" + "ให้เจ้าของตั้งใน ตั้งค่า › ร้าน › การชำระเงิน · ระหว่างนี้ใช้ บันทึกเอง".
- `AC4-slip-chosen.png` — slip tab with the chosen image, [ตรวจสลิป] enabled. `AC4-deposit-paid.png` — Toast "รับมัดจำแล้ว · คุณซี ฿200.00", badge "มัดจำ ฿200 จ่ายแล้ว" plain.
- `AC5-slip-already-used.png` — drop zone empty again, Alert "สลิปนี้ใช้แล้ว" + "ขอสลิปใหม่จากลูกค้า หรือบันทึกเอง (ต้องใส่เหตุผล)".
- `AC6-record.png` — วิธีรับ โอน (ยืนยันเอง) / เงินสด, หมายเหตุ, [บันทึกว่าจ่ายแล้ว]. `AC6-record-reason-required.png` — "ใส่เหตุผลที่บันทึกเอง" under the note.
- `AC7-fee-sheet.png` — "ค่าเหมาร้าน ฿5,000.00 · คุณพลอย 40 คน", QR ฿5,000.00. `AC7-fee-paid.png` — Toast "รับค่าเหมาร้านแล้ว · คุณพลอย ฿5,000.00", "ค่าเหมา ฿5,000 จ่ายแล้ว".
- `AC8-paid-elsewhere.png` — Toast "มัดจำนี้เปลี่ยนสถานะแล้ว", คุณซี "จ่ายแล้ว" after the refetch.
- `AC9-resolve-chip.png` — chip selected; คุณคิม 22:30 T4 "มัดจำ ฿400 จ่ายแล้ว" "ยกเลิกแล้ว" [คืน / ริบมัดจำ]. `AC10-resolve-after-cancel.png` — after cancelling คุณบี: chip 1, คุณบี ยกเลิกแล้ว.
- `AC11-resolve-refund.png` / `-forfeit.png` — "มัดจำ ฿400.00 · คุณคิม 4 คน (ยกเลิกแล้ว)", info "จ่ายแล้ว — เลือกว่าจะทำอะไรกับมัดจำ", radios, [คืนมัดจำ ฿400.00] / danger [ริบมัดจำ ฿400.00]; forfeit hides วิธีคืน (board `CX` money part + P-8).
- `AC12-*-390.png` — bottom sheets, tabs fit, footers span.
- `AC13-wholebar-cancel.png` — "ยกเลิกเหมาร้าน · อา. 27 ธ.ค. คุณพลอย 40 คน", "งานส่วนตัวในปฏิทินจะถูกยกเลิกด้วย", [ไม่ยกเลิก] [ยกเลิกเหมาร้าน] (the menu item still fading behind).
- `AC14-fee-forfeit.png` — Toast "ริบค่าเหมาร้านแล้ว · คุณนก ฿5,000.00"; คุณนก "ค่าเหมา ฿5,000 ริบแล้ว" with only [คืน / ริบมัดจำ]; chip 2.
- Live: `live-staff-qr.png` — the server's QR for คุณพรูฟ ฿400.00 right after confirm; `live-owner-resolve.png`; `live-owner-refunded.png` — Toast "คืนมัดจำแล้ว · คุณพรูฟ ฿400.00", chip gone, filter back on ทั้งหมด (empty week).

## Findings
| # | Row | Reference | Must fix / Suggest | `path:line` | Current → Updated |
|---|---|---|---|---|---|
| 1 | R1 | FE-33 (split by visual boundary) | Suggest | `app/frontend/src/mocks/reservations.ts` | 727 lines (524 before) holding fixtures, controls and the rules of three briefs → split fixtures / controls / route rules when next touched (disclosed; no line rule applies) |

`Suggest` never blocks PASS.

## Outside the checklist (never blocks by itself)
| # | Type | What | `path:line` | Owner decision |
|---|---|---|---|---|
| 1 | `taste` | Brief P-10 said a slip settles with `confirmedVia: "slip"`; the contract and server use `"slip_verify"` — the mock correctly follows the contract (disclosed). Brief wording only | brief P-10 | — |
| 2 | `taste` | The run proof set PromptPay and มัดจำต่อคน through the API, not the two settings screens §7 names (those screens are outside this brief; disclosed) | handoff *Run proof* | — |
| 3 | `risk` | A whole-bar cancel leaves pending deposit / fee rows `pending` on the server (`whole-bar-reservation.service.ts:95-100` touches no payment row), and a cancelled row is not listed — an unpaid QR already sent to a guest could still be paid afterwards. Backend behaviour from BRIEF-105, not this brief | backend | accept · later backend brief (expire pending payments on cancel) |

## Next
▶️ **Next → kj (Claude Code)** · model standard · effort low — audit PASS; ship commits this report + the handoff's Work commit / CI lines as H.

```
ship BRIEF-136
```
