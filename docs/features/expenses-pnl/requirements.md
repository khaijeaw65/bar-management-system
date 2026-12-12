# Expenses + P&L — requirements

> Spec-Anchored feature requirements (`docs/features/expenses-pnl/requirements.md`). Updated in the same PR whenever a brief or DR changes requirements or ACs.

| | |
|---|---|
| **Owner** | Field |
| **Status** | Confirmed (Field, in session, 2026-12-09) |
| **Backlog item** | DR-031 Must #4 |
| **Design** | [design.md](design.md) — Confirmed: P1–P3 rev 2 approved 2026-12-09 |
| **FRD** | [`docs/FRD.md`](../../FRD.md) → Expenses + P&L |
| **UI** | not yet — CD-19 in the design plan (expenses + P&L + ML insights) · owner: kj |
| **Briefs** | sliced F①–F⑤ — [design.md → Slices](design.md) (Field, in session, 2026-12-11); no brief yet |
| **Sources** | DR-031 #4 · notes Topic 4 |

## Why / who

The owner wants to see what the shop really made this month and which items earn the most — today revenue is visible, costs are not. New.

## Flow (user steps)

Business words only — no tables, columns or endpoints. Tech (`design.md`) and UI (`ui.md`, Claude Design) both read this table.

| Step | User does | Sees / enters (business words + example value) | Rule |
|---|---|---|---|
| 1 | Owner records an expense | "ค่าไฟ ต.ค. ฿6,200 · หมวด ค่าน้ำค่าไฟ" | Categories are editable |
| 2 | Recurring costs appear by themselves | "ค่าเช่า ฿25,000" created on the 1st | Fixed costs auto-created monthly |
| 3 | Performer fees and untracked purchases flow in | "DJ คืนศุกร์ ฿3,000" from the event · "น้ำแข็ง ฿240" from a purchasing receipt | Only receipt lines that are not stock flow in — stock purchases become cost when sold |
| 4 | Owner opens P&L for the month | "รายได้ ฿412,000 · ต้นทุนขาย ฿131,000 · ของเสีย/หาย ฿9,800 · กำไรขั้นต้น … · ค่าใช้จ่าย … · กำไรสุทธิ ฿61,500 · vs เดือนก่อน +8 %" | Every order line is in exactly one bucket (sold · comp · waste · returned); loss comes only from stock checks |
| 5 | Owner looks at margin per menu item | "Jameson highball margin 71 %" | Only items with a recipe have a cost |

## Requirements

Every line has a **Source**. Written 2026-11-15 from the approved interview notes and DRs — no new requirement.

| R | Requirement | Source |
|---|---|---|
| R1 | Editable default categories (rent, wages, utilities, performer fees, repairs, ingredients not in stock, other); recurring fixed costs apply every month from a dated template (editing closes the old template and starts a new one, so past months never change); performer fees (events) and **only the non-stock lines** of purchasing receipts flow in automatically | Field, interview, 2026-11-08 (notes Topic 4 E1) · non-stock lines only + dated templates: Field, in session, 2026-12-09 (F1, F4) |
| R5 | Deleting a category: the confirm shows every expense and active recurring template in it; delete needs the owner's 4-digit PIN; the category is **soft-deleted** (hidden from pickers, kept on past expenses as "{ชื่อ} (ลบแล้ว)"), active templates in it are ended that day, and the delete is written to the audit log; the system category cannot be deleted | Field, in session, 2026-12-10 (CD-22 review) |
| R2 | Cost of goods sold = cost frozen on the stock deduction (recipe × weighted average cost at order time) for tracked items; untracked purchases (ice, garnish) are an expense in the month bought | Field, interview, 2026-11-08 (notes Topic 4 E2) · frozen on the deduction: Field, in session, 2026-12-09 (F3) |
| R3 | P&L for a **day, month or year** (business days) = revenue (order lines placed that business month, after voids and comps) − cost sold (sold lines) − comps at cost (comped lines) − waste at cost (voided after served) − loss at cost (container opens, unmet ยังมีของ claims, count shortfalls) = gross profit + other income (whole-bar fees, forfeited deposits — events; ticket sales "ค่าตั๋ว" — ticketing) − expenses by category = net profit; each order line in exactly one bucket; compared with the same span of the previous period (day → same weekday last week · month → same days of last month · year → same days of last year, year to date); **day view** shows gross profit as the headline, other income and expenses dated that day, and **no net profit** (monthly costs such as rent and recurring templates show only in month / year views); year view adds a month-by-month chart; margin per menu item | Field, interview, 2026-11-08 (notes Topic 4 E3 · DR-031 "P&L subtracts loss") · buckets + revenue basis: Field, in session, 2026-12-09 (F2, F6) · other income: Field, in session, 2026-12-09 (events M3 / DR-039) · day / month / year: Field, in session, 2026-12-10 (CD-22 review) |
| R4 | Wages from payroll lite post to P&L as the wages expense when the owner marks a pay run paid | Field, interview, 2026-11-08 (notes Topic 4 E4) |

## Invariants

Business rules that must never break. Each one gets an index row in `docs/features/INVARIANTS.md` once `design.md` names its enforcing test or constraint.

| I | Invariant | Why | Source |
|---|---|---|---|
| I-1 | A cost is counted once: each order line is in exactly one bucket (sold · comp · waste · returned); stock purchases never count as an expense; loss comes only from stock checks | P&L must not double-count | Topic 4 E3 · Field, in session, 2026-12-09 (F1, F2) |

## Acceptance criteria

Written when the feature is sliced into briefs (`/new-feature` stage 4), grouped by endpoint, screen or flow.

## Not handled (on purpose)

- VAT, full accounting / general ledger, e-Tax invoice — cut (DR-031)
- Payroll itself → `staff-schedule`

## Open questions

Unanswered questions block the listed brief from `Ready`.

None open — functional decisions locked in the 2026-11-08 interview.
