# Shift close + reconciliation — requirements

> Spec-Anchored feature requirements (`docs/features/shift-cash-close/requirements.md`). Updated in the same PR whenever a brief or DR changes requirements or ACs.

| | |
|---|---|
| **Owner** | Field |
| **Status** | Confirmed (Field, in session, 2026-12-09) — renamed from "shift & cash close": cash drawer management dropped |
| **Backlog item** | DR-031 Must #3 (builds on DR-014 #7) |
| **Design** | [design.md](design.md) — Confirmed: P1–P3 rev 2 approved 2026-12-09 |
| **FRD** | [`docs/FRD.md`](../../FRD.md) → Shift & cash close |
| **UI** | not yet — CD-18 slot in the design plan (shift close + roster + check-in + payroll lite) · owner: kj |
| **Briefs** | sliced S①–S④ — [design.md → Slices](design.md) (Field, in session, 2026-12-11); R8 ships with the staff-schedule check-in slice; no brief yet |
| **Sources** | DR-031 #3 · DR-014 #7 · notes Topic 2 |

## Why / who

Most bars now take payment by transfer / PromptPay and avoid cash. The real gap is a transfer a staff member confirmed by hand without a verified slip (fake-slip risk from field research), and nobody reviews those at the end of a shift. The owner also wants one summary of the shift's money. New (FRD §8 cashout superseded). Cash payment itself stays (already built) and shows as a total only.

## Flow (user steps)

Business words only — no tables, columns or endpoints. Tech (`design.md`) and UI (`ui.md`, Claude Design) both read this table.

| Step | User does | Sees / enters (business words + example value) | Rule |
|---|---|---|---|
| 1 | Manager opens the shift | "กะกลางคืน · เปิด 18:00 โดย Beam" | One open shift per venue at a time |
| 2 | Manager starts closing | "ยังมีบิลค้าง 2 โต๊ะ" | Close is allowed; open tabs carry to the next shift |
| 3 | System shows the shift's money by method | "โอน (ตรวจสลิปแล้ว) ฿18,400 · โอน (ยืนยันเอง) ฿1,200 · 2 รายการ · เงินสด ฿600" | A payment belongs to the shift that was open when it completed |
| 4 | Manager checks each transfer confirmed by hand | "T3 ฿600 · ยืนยันโดย ต้น 23:40 · เหตุผล: สลิปอ่านไม่ได้ → ตรวจแล้ว ✓" | Unticked ones stay flagged "ยังไม่ตรวจ" in the closed summary |
| 5 | Staff tick the low-stock checklist | pre-filled from items at or below their warning level | Ticked items go to the reorder list |
| 6 | Manager reviews the summary and closes | summary locked; owner sees it on the phone | Staff not checked out are checked out at close (if staff-schedule is on) |

## Requirements

Every line has a **Source**. R1, R4, R6, R8 from the 2026-11-08 interview; the reconciliation scope from Field, 2026-12-09.

| R | Requirement | Source |
|---|---|---|
| R1 | Sequential shifts, one open at a time per venue; day / night handover works | Field, interview, 2026-11-08 (notes Topic 2 S1) |
| R2 | Shift summary = payments completed during the shift, split by method: transfer verified (slip check or gateway) · transfer confirmed by hand · cash (total only — no drawer tracking) | Field, in session, 2026-12-09 (S1, S2) |
| R3 | Every transfer confirmed by hand in the shift is listed (who, when, reason, amount); the manager ticks each as checked; unticked ones stay flagged in the closed summary for the owner | Field, in session, 2026-12-09 (S1) |
| R4 | Close is allowed with open tabs; they carry over; a payment counts in the shift that takes the money | Field, interview, 2026-11-08 (notes Topic 2 S4) |
| R5 | One close flow: open-tab warning → money summary → hand-confirmed check → low-stock checklist → summary → manager review | Field, interview, 2026-11-08 (notes Topic 2 S3) · cash count step removed: Field, in session, 2026-12-09 |
| R6 | Three separate cut-offs: business day (06:00, accounting) · alcohol sale hours (compliance) · shift close | Field, interview, 2026-11-08 (notes Topic 2) |
| R7 | Low-stock checklist pre-filled from items at or below their warning level; staff tick or add items; ticked items become restock requests on the purchasing reorder list | Field, interview, 2026-11-08 (notes Topic 1 Q2) · Field, in session, 2026-12-09 (S6; ex-`stock` R7) |
| R8 | Close lists staff "ยังไม่ได้ออกงาน" and checks them out at close (only when staff-schedule is on) | Field, interview, 2026-11-08 (notes Topic 4b A4) |

## Invariants

Business rules that must never break. Each one gets an index row in `docs/features/INVARIANTS.md` once `design.md` names its enforcing test or constraint.

| I | Invariant | Why | Source |
|---|---|---|---|
| I-1 | Only one open shift per venue at any time | A payment must belong to exactly one shift | Topic 2 S1 |
| I-2 | A closed shift's summary never changes | The owner reviews a fixed record | Field, in session, 2026-12-09 |

## Acceptance criteria

Written when the feature is sliced into briefs (`/new-feature` stage 4), grouped by endpoint, screen or flow.

## Not handled (on purpose)

- Alcohol after hours — handled by `compliance-lock`, no bypass here
- Cash drawer management — opening float, pay-in / pay-out, blind cash count, expected vs counted (dropped Field, in session, 2026-12-09: bars rarely take cash; can return later as an add-on without changing the rest)
- Multiple drawers / multi-branch — cut

## Open questions

Unanswered questions block the listed brief from `Ready`.

None open — functional decisions locked in the 2026-11-08 interview.
