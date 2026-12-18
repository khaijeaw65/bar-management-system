# Staff schedule + check-in + payroll lite — requirements

> Spec-Anchored feature requirements (`docs/features/staff-schedule/requirements.md`). Updated in the same PR whenever a brief or DR changes requirements or ACs.

| | |
|---|---|
| **Owner** | Field |
| **Status** | Confirmed (Field, in session, 2026-12-09) |
| **Backlog item** | DR-031 Should #10 |
| **Design** | [design.md](design.md) — Confirmed: P1–P3 rev 2 approved 2026-12-09 |
| **FRD** | [`docs/FRD.md`](../../FRD.md) → Staff schedule + payroll lite |
| **UI** | not yet — CD-18 slot in the design plan + CD-23 (staff app check-in) · owner: kj (POS) · methee (staff app) |
| **Briefs** | sliced H①–H⑨ — [design.md → Slices](design.md) (Field, in session, 2026-12-11); H③ also carries shift-cash-close R8; no brief yet |
| **Sources** | DR-031 #10 · notes Topic 4b, Topic 4 E4 |

## Why / who

Owners pay staff by days worked and track it on paper. A roster, a quick check-in and a simple pay run remove that — attendance for pay only. New; Should tier.

## Flow (user steps)

Business words only — no tables, columns or endpoints. Tech (`design.md`) and UI (`ui.md`, Claude Design) both read this table.

| Step | User does | Sees / enters (business words + example value) | Rule |
|---|---|---|---|
| 1 | Manager makes the weekly roster | "ศ. 21 พ.ย. — บี, ซี, ดี" | Staff see it in the staff app + push reminder |
| 2 | Staff check in | scan the QR on the POS → "เข้างาน 19:58" | Rotating QR (~30 s); manager can check in for them, logged |
| 3 | Shift close | "ยังไม่ได้ออกงาน: ซี" → checked out at close | — |
| 4 | Manager fixes a forgotten check-out | "ซี ออก 02:10 · เหตุผล: ลืมสแกน" | Reason required; logged |
| 5 | Owner records an advance | "บี เบิก ฿1,000 · โอน" | Deducted in the next pay run |
| 6 | Owner runs pay | "บี 6 วัน × ฿500 + โบนัส ฿200 − เบิก ฿1,000 = ฿2,200" → จ่ายแล้ว | Owner only; posts to P&L as wages |

## Requirements

Every line has a **Source**. Written 2026-11-15 from the approved interview notes and DRs — no new requirement.

| R | Requirement | Source |
|---|---|---|
| R1 | Attendance is for pay only — no scores, no ranking (staff performance analytics stays cut) | Field, interview, 2026-11-08 (notes Topic 4b Boundary) |
| R2 | Check-in / out by scanning a rotating QR (~30 s signed code) on the POS from the staff app; fallback: manager checks staff in, logged "checked in by manager"; GPS only if the advisor asks | Field, interview, 2026-11-08 (notes Topic 4b A1, A1a, A1b) · kept as is: Field, in session, 2026-12-09 (W2) — needs the staff-app camera scan |
| R3 | Weekly roster by owner / manager; staff see it in the staff app + push reminder; no swap workflow | Field, interview, 2026-11-08 (notes Topic 4b A2) · kept as is: Field, in session, 2026-12-09 (W3) — needs staff-app push (BRIEF-065) |
| R4 | Factual attendance record (scheduled vs actual), seen by the owner and `staff:schedule` holders (managers fix times); not shown to other staff | Field, interview, 2026-11-08 (notes Topic 4b A3) · managers added: Field, in session, 2026-12-10 (CD-24 PS4) |
| R7 | A day counts when the staff member checked in on that business day — no half days, no OT; a monthly salary is paid in full per period | Field, in session, 2026-12-09 (W4) |
| R8 | Manager / owner can correct a check-in or check-out time with a required reason; every correction is logged (who, when, before, after) | Field, in session, 2026-12-09 (W5) |
| R5 | Missing check-out → listed at shift close and checked out there | Field, interview, 2026-11-08 (notes Topic 4b A4) |
| R6 | Payroll lite: pay profile (daily rate or monthly salary + pay period) · attendance · advances recorded in payroll (staff, amount, โอน / เงินสด, date, note) and deducted in the next pay run · pay run = days × rate (or the full salary) + manual bonus − advances → owner marks paid → wages expense; owner-only (`payroll:manage`) | Field, interview, 2026-11-08 (notes Topic 4 E4) · advances without a cash drawer + permission name: Field, in session, 2026-12-09 (W1, W6) |

## Invariants

Business rules that must never break. Each one gets an index row in `docs/features/INVARIANTS.md` once `design.md` names its enforcing test or constraint.

| I | Invariant | Why | Source |
|---|---|---|---|
| I-1 | No staff score, ranking or performance view anywhere | FRD cut | Topic 4b Boundary |

## Acceptance criteria

Written when the feature is sliced into briefs (`/new-feature` stage 4), grouped by endpoint, screen or flow.

## Not handled (on purpose)

- Tax withholding, social security, OT rules, payslips, tip pooling — cut
- Shift swaps — manager edits
- GPS check-in — only if the advisor asks

## Open questions

Unanswered questions block the listed brief from `Ready`.

None open — functional decisions locked in the 2026-11-08 interview.
