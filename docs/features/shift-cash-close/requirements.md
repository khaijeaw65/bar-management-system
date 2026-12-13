# Shift close + reconciliation — requirements

> Spec-Anchored feature requirements (`docs/features/shift-cash-close/requirements.md`). Updated in the same PR whenever a brief or DR changes requirements or ACs.

| | |
|---|---|
| **Owner** | Field |
| **Status** | Implemented (S①–S④ built: BRIEF-117, 128, 130, 133) — renamed from "shift & cash close": cash drawer management dropped; R8 (staff check-out) deferred to `staff-schedule` |
| **Backlog item** | DR-031 Must #3 (builds on DR-014 #7) |
| **Design** | [design.md](design.md) — Confirmed (P1–P3 rev 2, 2026-12-09 · DR-059 · DR-065); synced to built (2026-12-13) |
| **FRD** | [`docs/FRD.md`](../../FRD.md) → Shift & cash close |
| **UI** | [ui.md](ui.md) — CD-19 rev 4 approved & snapshotted (Field, 2026-12-10 / 2026-12-11) · owner: kj |
| **Briefs** | S① BRIEF-117 · S② BRIEF-128 · S③ BRIEF-130 · S④ BRIEF-133 (all merged) — [design.md → Slices](design.md); R8 ships with `staff-schedule`; PG1 settings toggle in back-office settings |
| **Sources** | DR-031 #3 · DR-014 #7 · DR-059 · DR-065 · notes Topic 2 · CD-19 |

## Why / who

Most bars now take payment by transfer / PromptPay and avoid cash. The real gap is a transfer a staff member confirmed by hand without a verified slip (fake-slip risk from field research), and nobody reviews those at the end of a shift. The owner also wants one summary of the shift's money. New (FRD §8 cashout superseded). Cash payment itself stays (already built) and shows as a total only.

## Flow (user steps)

Business words only — no tables, columns or endpoints. Tech (`design.md`) and UI (`ui.md`, Claude Design) both read this table.

| Step | User does | Sees / enters (business words + example value) | Rule |
|---|---|---|---|
| 1 | Manager opens the shift | "กะ 18:00 · 9 ธ.ค. · เปิดโดย Beam" | One open shift per venue at a time; named by open time + business date (no day / night label — PS1) |
| 2 | Manager starts closing | "ยังมีบิลค้าง 2 โต๊ะ" | Close is allowed; open tabs carry to the next shift and the count is recorded at close (DR-065) |
| 3 | System shows the shift's money by method | "โอน (ตรวจสลิปแล้ว) ฿18,400 · โอน (ยืนยันเอง) ฿1,200 · 2 รายการ · เงินสด ฿600" | A payment belongs to the shift whose window holds its `paid_at` (contiguous windows; booking deposit parts count in the checkout shift) |
| 4 | Manager checks each transfer confirmed by hand | "T3 ฿600 · ยืนยันโดย ต้น 23:40 · เหตุผล: ลูกค้าโอนเข้าบัญชีร้านโดยตรง → ตรวจแล้ว ✓" | Can be unticked while the shift is open (soft-deleted + audit log — DR-059); unticked ones stay flagged "ยังไม่ตรวจ" in the closed summary |
| 5 | Staff tick the low-stock checklist | pre-filled (unticked) from low / out items, plus search to add any active item | Ticked items go to the purchasing reorder list (existing open requests are skipped) |
| 6 | Manager reviews the summary and closes | summary locked; owner opens it later in the back office (`รายงาน › ประวัติกะ`) on a phone and marks it reviewed (no push at close — PS8) | First review wins (PS5); staff not checked out are checked out at close *(R8 — deferred to `staff-schedule`)* |

## Requirements

Every line has a **Source**. R1, R4, R6, R8 from the 2026-11-08 interview; the reconciliation scope from Field, 2026-12-09; updated with midway brief / DR decisions through 2026-12-13.

| R | Requirement | Source |
|---|---|---|
| R1 | Sequential shifts, one open at a time per venue; day / night handover works (shifts are labelled by open time + business date, no day / night type column — PS1) | Field, interview, 2026-11-08 (notes Topic 2 S1) · PS1: Field, in session, 2026-12-10 |
| R2 | Shift summary = payments completed during the shift (contiguous time windows on `paid_at`, incl. booking deposit parts applied at checkout), split by confirmation method (`confirmed_via`): transfer verified (slip check or webhook/gateway) · transfer confirmed by hand · cash (total only — no drawer tracking) | Field, in session, 2026-12-09 (S1, S2) · contiguous window, `confirmed_via`, deposits: Field, 2026-12-12 (BRIEF-117 P-3, P-6) |
| R3 | Every transfer confirmed by hand in the shift is listed (who, when, reason + note, amount); the manager ticks or unticks each while the shift is open (un-tick is soft-deleted and logged — PS3, DR-059); unticked ones stay flagged in the closed summary for the owner | Field, in session, 2026-12-09 (S1) · PS3 / DR-059: Field, 2026-12-10 / 2026-12-12 |
| R4 | Close is allowed with open tabs; they carry over; the open-tab count is snapshotted at close (`open_tab_count`, DR-065); a payment counts in the shift that takes the money | Field, interview, 2026-11-08 (notes Topic 2 S4) · DR-065: Field, in session, 2026-12-13 |
| R5 | POS 4-step non-blocking vertical stepper: ① ยอดเงินกะนี้ (with open-tab warning) → ② ตรวจโอนที่ยืนยันเอง → ③ ของใกล้หมด → ④ สรุป + ปิดกะ; closed summary, history (closed shifts only) and owner review live in the back office (`รายงาน › ประวัติกะ`), with no push notification at close (PS8) | Field, interview, 2026-11-08 (notes Topic 2 S3) · cash count removed: Field, 2026-12-09 · stepper F1 + back-office split R1 + PS8: Field, in session, 2026-12-10 · history closed-only: BRIEF-133 P-3, 2026-12-13 |
| R6 | Three separate cut-offs: business day (06:00, accounting) · alcohol sale hours (compliance) · shift close | Field, interview, 2026-11-08 (notes Topic 2) |
| R7 | Low-stock checklist pre-filled (unticked — PS7) from non-C items at or below their warning level; staff tick or search to add any active item (incl. category C); ticked items become restock requests on the purchasing reorder list, skipping items with an open request (`alreadyRequested` — PS4) | Field, interview, 2026-11-08 (notes Topic 1 Q2) · Field, in session, 2026-12-09 (S6; ex-`stock` R7) · PS4, PS7, any active item: Field, 2026-12-10 / 2026-12-12 (BRIEF-128) |
| R8 | Close lists staff "ยังไม่ได้ออกงาน" (`staffStillIn[]`) and checks them out at close (only when staff-schedule is on) — *(not yet built; ships with `staff-schedule` check-in slice)* | Field, interview, 2026-11-08 (notes Topic 4b A4) · deferred to staff-schedule: Field, in session, 2026-12-11 |

## Invariants

Business rules that must never break. Indexed in [`docs/features/INVARIANTS.md`](../INVARIANTS.md) (`INV-14`, `INV-15`).

| I | Invariant | Why | Source |
|---|---|---|---|
| I-1 | Only one open shift per venue at any time | A payment must belong to exactly one shift | Topic 2 S1 · enforced by `uq_shift_one_open` & `shift.e2e-spec.ts` (`INV-14`) |
| I-2 | A closed shift's summary never changes (totals, manual counts, and carried-over `open_tab_count`) | The owner reviews a fixed record | Field, in session, 2026-12-09 · DR-065 (2026-12-13) · enforced by `shift.e2e-spec.ts` & `shift-open-tab-count.e2e-spec.ts` (`INV-15`) |

## Acceptance criteria

Implemented and locked across the merged briefs:
- **S① Open, check / un-check, close & review (backend + contracts):** [`BRIEF-117`](../../briefs/BRIEF-117-shift-open-check-close-review.md) §3 (AC 1–12) — locked spec `app/backend/test/shift.e2e-spec.ts`.
- **S② Restock checklist (backend):** [`BRIEF-128`](../../briefs/BRIEF-128-shift-restock-checklist.md) §3 (AC 1–6) — locked spec `app/backend/test/shift-restock.e2e-spec.ts`.
- **S③ POS open & 4-step close stepper (web + venue flag):** [`BRIEF-130`](../../briefs/BRIEF-130-shift-pos-open-close.md) §3 (AC 1–16) — locked specs `app/backend/test/venue-shift-flag.e2e-spec.ts`, `app/frontend/e2e/shift-close.spec.ts`.
- **S④ Back-office history, closed summary & review + `open_tab_count` (backend + web):** [`BRIEF-133`](../../briefs/BRIEF-133-shift-back-office-review.md) §3 (AC 1–12) — locked specs `app/backend/test/shift-open-tab-count.e2e-spec.ts`, `app/frontend/e2e/shift-history.spec.ts`.

## Not handled (on purpose)

- Alcohol after hours — handled by `compliance-lock`, no bypass here
- Cash drawer management — opening float, pay-in / pay-out, blind cash count, expected vs counted (dropped Field, in session, 2026-12-09: bars rarely take cash; can return later as an add-on without changing the rest)
- Multiple drawers / multi-branch — cut
- Push notification at close — deferred (PS8, Field 2026-12-10)
- Settings toggle UI for `venue.shift_close_enabled` — belongs to back-office settings (PG1)
- Counting a booking deposit on the night it was paid rather than checkout night — revisit logged in `docs/BACKLOG.md` (BRIEF-117 triage, 2026-12-12)

## Open questions

None open — functional, design and implementation decisions locked through 2026-12-13 (S①–S④ built; R8 ships with `staff-schedule`).
