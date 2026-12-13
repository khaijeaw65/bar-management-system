# Expenses + P&L — requirements

> Spec-Anchored feature requirements (`docs/features/expenses-pnl/requirements.md`). Updated in the same PR whenever a brief or DR changes requirements or ACs.

| | |
|---|---|
| **Owner** | Field |
| **Status** | Implemented — F①, F②, F④, F⑤ built (BRIEF-122, 131, 134, 135; QA BRIEF-138); F③ (other sources) pending |
| **Backlog item** | DR-031 Must #4 |
| **Design** | [design.md](design.md) — Confirmed (P1–P3 rev 2, 2026-12-09); synced to built (2026-12-13) |
| **FRD** | [`docs/FRD.md`](../../FRD.md) → Expenses + P&L |
| **UI** | [ui.md](ui.md) — CD-22 rev 9 approved & snapshotted (Field, 2026-12-11) · owner: kj |
| **Briefs** | F① BRIEF-122 · F② BRIEF-131 · F④ BRIEF-134 · F⑤ BRIEF-135 (all merged) · QA BRIEF-138 (merged) · F③ not yet — [design.md → Slices](design.md) |
| **Sources** | DR-031 #4 · notes Topic 4 · CD-22 (2026-12-11) · BRIEF-122, 131, 134, 135, 138 |

## Why / who

The owner wants to see what the shop really made this month and which items earn the most — today revenue is visible, costs are not. New.

## Flow (user steps)

Business words only — no tables, columns or endpoints. Tech (`design.md`) and UI (`ui.md`, Claude Design) both read this table.

| Step | User does | Sees / enters (business words + example value) | Rule |
|---|---|---|---|
| 1 | Owner records an expense | "ค่าไฟ ต.ค. ฿6,200 · หมวด ค่าน้ำค่าไฟ" | Categories are editable; deleting a category or manual expense requires a 4-digit PIN (soft delete + audit) |
| 2 | Recurring costs apply each month | "ค่าเช่า ฿25,000" counted on the 1st of every active month | Counted on read from dated templates (no past-month start; changing amount ends the old template this month and starts a new one next month) |
| 3 | Performer fees, untracked purchases and payroll wages flow in *(F③ — pending)* | "DJ คืนศุกร์ ฿3,000" from the event · "น้ำแข็ง ฿240" from a purchasing receipt · wages from a paid pay run | Only receipt lines that are not stock flow in — stock purchases become cost when sold (ships in F③; currently manual + recurring only) |
| 4 | Owner opens P&L for a day, month or year | "รายได้ ฿412,000 · ต้นทุนขาย ฿131,000 · ของเสีย/หาย ฿9,800 · กำไรขั้นต้น … · ค่าใช้จ่าย … · กำไรสุทธิ ฿61,500 · vs เดือนก่อน +8 %" | Every order line is in exactly one bucket (sold · comp · waste · returned); loss comes only from stock checks; day view shows gross profit (no net profit); other income stays ฿0.00 until F③ |
| 5 | Owner looks at margin per menu item | "Jameson highball margin 71 %" | Only sold menu items appear (charge items count in P&L revenue, not here); only items with a recipe have a cost |

## Requirements

Every line has a **Source**. Written 2026-11-15 from the approved interview notes and DRs, and updated to reflect midway brief decisions through 2026-12-13.

| R | Requirement | Source |
|---|---|---|
| R1 | Editable default categories (rent, wages, utilities, performer fees, repairs, ingredients not in stock, other); recurring fixed costs apply every month from a dated template (cannot start in a past business month; editing ends the old template at the current business month and starts a new one next month, so past months never change); performer fees (events) and **only the non-stock lines** of purchasing receipts flow in automatically *(F③ — built, BRIEF-149)* | Field, interview, 2026-11-08 (notes Topic 4 E1) · non-stock lines only + dated templates: Field, in session, 2026-12-09 (F1, F4) · past-month & end rules: Field, 2026-12-12 / 2026-12-13 (BRIEF-122 P-4, BRIEF-134 P-5) |
| R5 | Deleting a category: the confirm shows every expense and active recurring template in it; delete needs the 4-digit PIN of any staff holding `finance:manage` (reuses DR-016 PIN check / throttle); the category is **soft-deleted** (hidden from pickers, kept on past expenses as "{ชื่อ} (ลบแล้ว)"), active templates in it are ended that day, and the delete is written to the audit log; the system category cannot be edited, deactivated or deleted. Deleting a manual expense follows the same PIN + soft-delete + audit rule (non-manual rows cannot be deleted here) | Field, in session, 2026-12-10 (CD-22 review, PS2, PS5) · PIN scope & 422: Field, 2026-12-12 (BRIEF-122 P-3, P-6) |
| R2 | Cost of goods sold = cost frozen on the stock deduction (recipe × weighted average cost at order time) for tracked items (a null cost snapshot counts 0 and increments the no-cost warning count); untracked purchases (ice, garnish) are an expense in the month bought *(F③)* | Field, interview, 2026-11-08 (notes Topic 4 E2) · frozen on the deduction: Field, in session, 2026-12-09 (F3) · null snapshot rule: Field, 2026-12-13 (BRIEF-131 P-2) |
| R3 | P&L for a **day, month or year** (business days) = revenue (order lines placed that business period, open bills included — accrual; charge items included; after voids and comps) − cost sold (sold lines) − comps at cost (comped lines) − waste at cost (voided after served) − loss at cost (net container-open `loss` rows, `count` shortfalls, and negative manual `adjustment` rows) = gross profit + other income (whole-bar fees, forfeited deposits — events; ticket sales "ค่าตั๋ว" — ticketing; *built F③, BRIEF-149*) − expenses by category = net profit; each order line in exactly one bucket; compared with the same span of the previous period (day → same weekday last week, partial day cut to the same time of day for order lines only · month → same days of last month · year → same days of last year, year to date; partial spans carry the whole monthly recurring amount for each month touched, and future months not yet started carry no recurring cost); **day view** shows gross profit as the headline, other income and expenses dated that day, and **no net profit** (monthly costs such as rent and recurring templates show only in month / year views); year view adds a month-by-month chart (totals = sum of the 12 months); margin per menu item (sold items only, charge items excluded) | Field, interview, 2026-11-08 (notes Topic 4 E3 · DR-031 "P&L subtracts loss") · buckets + revenue basis: Field, in session, 2026-12-09 (F2, F6) · other income: Field, in session, 2026-12-09 (events M3 / DR-039) · day / month / year: Field, in session, 2026-12-10 (CD-22 review) · counting rules (O-1, O-2, O-4, O-5, O-6, O-7, O-8, P-8, P-9): Field, in session, 2026-12-13 (BRIEF-131) |
| R4 | Wages from payroll lite post to P&L as the wages expense when the owner marks a pay run paid *(F③ lists and counts `payroll` rows — BRIEF-149; the writes ship with `staff-schedule` H④)* | Field, interview, 2026-11-08 (notes Topic 4 E4) |

## Invariants

Business rules that must never break. Indexed in [`docs/features/INVARIANTS.md`](../INVARIANTS.md) (`INV-16`).

| I | Invariant | Why | Source |
|---|---|---|---|
| I-1 | A cost is counted once: each order line is in exactly one bucket (sold · comp · waste · returned); stock purchases never count as an expense; loss comes only from stock checks | P&L must not double-count | Topic 4 E3 · Field, in session, 2026-12-09 (F1, F2) · enforced by `finance-pnl.e2e-spec.ts` |

## Acceptance criteria

Implemented and locked across the merged briefs:
- **F① Expenses, categories & recurring (backend):** [`BRIEF-122`](../../briefs/BRIEF-122-finance-expenses.md) §3 (AC 1–16) — locked specs `finance-schema.e2e-spec.ts`, `finance-categories.e2e-spec.ts`, `finance-expenses.e2e-spec.ts`, `finance-recurring.e2e-spec.ts`.
- **F② P&L core & margin per item (backend):** [`BRIEF-131`](../../briefs/BRIEF-131-finance-pnl-core.md) §3 (AC 1–10) — locked specs `finance-pnl.e2e-spec.ts`, `finance-pnl-items.e2e-spec.ts`.
- **F④ Expenses, recurring & categories (web):** [`BRIEF-134`](../../briefs/BRIEF-134-finance-expenses-web.md) §3 (AC 1–11) — locked specs `finance-expenses.spec.ts`, `finance-recurring-categories.spec.ts`.
- **F⑤ P&L & margin per item (web):** [`BRIEF-135`](../../briefs/BRIEF-135-finance-pnl-web.md) §3 (AC 1–8) — locked specs `finance-pnl.spec.ts`, `finance-pnl-items.spec.ts`.
- **Live-stack QA pass:** [`BRIEF-138`](../../briefs/BRIEF-138-expenses-pnl-qa-pass.md) → [`QA-BRIEF-138-expenses-pnl.md`](../../quality/qa/QA-BRIEF-138-expenses-pnl.md) (26 PASS, 1 FAIL → [`DEFECT-024`](../../defects/DEFECT-024-pnl-items-390-names-hidden.md), 1 SPEC → [`DEFECT-025`](../../defects/DEFECT-025-pnl-items-footer-vs-charges.md)).
- **F③ Other sources (pending):** receipt expense lines, event performer fees, other income, and payroll source labels (waits for ticketing T① migration).

## Not handled (on purpose)

- VAT, full accounting / general ledger, e-Tax invoice — cut (DR-031)
- Payroll itself → `staff-schedule`
- CSV / PDF export — deferred (ui.md PG2)
- Category reordering, restoring soft-deleted categories/expenses, audit rows for create/edit — out of scope (BRIEF-122 §2)

## Open questions

None blocking F①/F②/F④/F⑤ (functional and build decisions locked 2026-11-08 through 2026-12-13). Open QA follow-ups: [`DEFECT-024`](../../defects/DEFECT-024-pnl-items-390-names-hidden.md) (390 px items table name width) and [`DEFECT-025`](../../defects/DEFECT-025-pnl-items-footer-vs-charges.md) (items footer wording vs charge items under O-2).
