# ML insight — requirements

> Spec-Anchored feature requirements (`docs/features/ml-insight/requirements.md`). Updated in the same PR whenever a brief or DR changes requirements or ACs.

| | |
|---|---|
| **Owner** | Field |
| **Status** | Confirmed — Field, in session, 2026-12-10 23:25 (R1–R19; full scope C1–C9, M4, P1–P4). Changes from here need a DR or a brief PR |
| **Backlog item** | DR-031 Must #8 · DR-032 (M1, M2, M3, M4) — full scope by April 2027; the 14 Dec demo shows work in progress (R16) |
| **Design** | [design.md](design.md) — As-is mapped · To-be P1–P4 approved 2026-12-10; open review items in [review-2026-12-10.md](review-2026-12-10.md) |
| **FRD** | [`docs/FRD.md`](../../FRD.md) → ML insight |
| **UI** | CD-26 (insights page + roster busy row; guest-intel surfaces in CD-27 / CD-28) · owner: kj |
| **Briefs** | none yet — sliced at stage 4 of `/new-feature` |
| **Sources** | DR-032 · DR-033 (`ml` task) · notes Topic 8 |

## Why / who

The advisor requires machine learning we train ourselves (no LLM). The owner gets a reorder forecast, alerts about unusual shifts and a page showing the models are healthy. Replaces DR-014 #11 (LLM owner insight, never built).

## Flow (user steps)

Business words only — no tables, columns or endpoints. Tech (`design.md`) and UI (`ui.md`, Claude Design) both read this table.

| Step | User does | Sees / enters (business words + example value) | Rule |
|---|---|---|---|
| 1 | Daily job runs after the 06:00 cut-off | results stored with the run date | Job failure keeps the previous results visible with their date |
| 2 | Owner opens the reorder list | "ควรสั่ง Jameson 4 ขวดก่อนศุกร์" | Forecast per stock item per day |
| 3 | Owner opens alerts | "ยอด void กะนี้สูงกว่าค่าปกติ 3 เท่า — ควรตรวจสอบ" | Facts + "ควรตรวจสอบ"; may name the staff involved; never a ranking or score |
| 4 | Manager plans the roster | busy level per night ("ศุกร์ — ยุ่งมาก") on the roster | — |
| 4a | Owner opens item pairs | "คนที่สั่ง Jameson highball มักสั่งเฟรนช์ฟรายส์ด้วย" | Staff see recommendations only through guest intelligence; none on the guest QR menu |
| 4b | Owner opens the sales summary | "สัปดาห์นี้ขาย ฿84,200 · มากกว่าสัปดาห์ก่อน 12%" | SQL + Thai template, no model |
| 5 | Owner opens ML health | last run, status, each model vs its baseline · "ใช้ค่า baseline — โมเดลแม่นน้อยกว่า" | Owner only |

## Requirements

Every line has a **Source**. R1–R8 from the approved interview notes and DRs (2026-11-15); R9–R19 from Field in session (2026-12-10).

| R | Requirement | Source |
|---|---|---|
| R1 | M1 demand forecast: usage per stock item per day → reorder hint + busy level per night on the roster; inputs weekday, payday window, Thai public holidays + alcohol-ban days (R17), promo, event type, tickets sold | Field, interview, 2026-11-08 (notes Topic 8 M1 · DR-032) · no-sale days replaced by alcohol-ban days: Field, in session, 2026-12-10 (review #7) |
| R2 | M2 anomaly: voids / comps, void after payment attempt, manual vs verified payments, hand-confirmed transfers left unticked at shift close, loss per container, unmet "ยังมีของ" claims, tickets sold vs checked in → owner-only alert list, facts + "ควรตรวจสอบ"; may name staff; never a ranking or score | Field, interview, 2026-11-08 (notes Topic 8 M2 · DR-032) · "cash over / short" replaced: shift close rev 2 dropped the cash drawer (DR-041, Field, in session, 2026-12-10) |
| R3 | M4 ML health page (owner only): last run, status, each model's metrics vs its baseline | Field, interview, 2026-11-08 (notes Topic 8 M4 · DR-032) |
| R4 | Sales summary = SQL report + Thai template text — no model | DR-032 |
| R5 | No LLM anywhere; explanations are Thai templates filled from the numbers | DR-032 |
| R6 | Training data = synthetic generator (with injected fraud patterns) + one public dataset; the pipeline retrains on a pilot bar's data without code changes | DR-032 Data plan |
| R7 | Daily Python batch job → Postgres (`ml_*` tables); NestJS reads the latest successful run | DR-032 Option A |
| R8 | M3 recommendation: item-based collaborative filtering on order history → item pairs for the owner (insights tab) and per-guest suggestions for staff through guest intelligence (POS seat panel, staff app); never on the guest QR menu until the advisor answers K1 on alcohol promotion | DR-032 · surfaces: Field, in session, 2026-12-10 (C2) |
| R9 | Busy level per night (1–5) from M1 shown as a row on the roster | DR-032 M1 · placement: Field, in session, 2026-12-10 (C1) |
| R10 | Insights page tabs: สรุปยอดขาย (first) · แนะนำสั่งของ · ความผิดปกติ · คู่เมนู · สุขภาพโมเดล | Field, in session, 2026-12-10 (C3) |
| R11 | Anomaly covers all seven kinds in R2 on synthetic data from day one | Field, in session, 2026-12-10 (C4) |
| R12 | A model that scores worse than its baseline in the latest run is not served: the API returns the baseline result and ML health says "ใช้ค่า baseline — โมเดลแม่นน้อยกว่า" | Field, in session, 2026-12-10 (C5) |
| R13 | The job runs daily after the 06:00 cut-off as an ECS scheduled task; dev runs it with `docker compose run ml`; each run retrains and predicts (no separate model registry) | DR-033 · Field, in session, 2026-12-10 (C6, C7) |
| R14 | New alerts show a count badge on the รายงาน rail item; no push | Field, in session, 2026-12-10 (C8) |
| R15 | Alerts may name the staff involved in that event as a fact ("void 5 รายการ โดย แนน · อนุมัติโดย บีม — ควรตรวจสอบ"); the anomaly score is internal and never shown | Field, in session, 2026-12-10 (M4) |
| R16 | The 14 Dec demo shows that ML work has started and is being tuned (real runs, not slides only); full scope follows by April 2027 | Field, in session, 2026-12-10 (review #24) |
| R17 | Thai public holidays and alcohol-ban days come from a versioned CSV per year in the repo, refreshed once a year from thailandformats.com and checked by a person; the job never calls the API | Field, in session, 2026-12-10 (review #7) |
| R18 | Synthetic data is loaded into a demo database by one seed script (SQL + shell) that runs against local Docker or RDS by `DATABASE_URL`; the ML job's DB role never writes app tables | Field, in session, 2026-12-10 (review #8) |
| R19 | First recommendation slice = item pairs for the owner only; per-guest suggestions follow in a later slice once guest-intelligence approves its `guest_recommendation` columns | Field, in session, 2026-12-10 (review #9) |

## Invariants

Business rules that must never break. Each one gets an index row in `docs/features/INVARIANTS.md` once `design.md` names its enforcing test or constraint.

| I | Invariant | Why | Source |
|---|---|---|---|
| I-1 | No staff ranking or score anywhere | FRD cut: staff performance analytics | DR-032 · DR-031 |

## Acceptance criteria

Written when the feature is sliced into briefs (`/new-feature` stage 4), grouped by endpoint, screen or flow.

## Not handled (on purpose)

- On-demand predictions — next daily run only (DR-032 Option A)
- Per-guest recommendation display, attach points and consent → `guest-intelligence` (this feature only produces the data)
- Recommendations on the guest QR menu — waits for the advisor's K1 answer
- Push for new alerts
- No-sale days as a model input — the system never blocks sales (a closed or alcohol-ban day can still have private drinking); alcohol-ban is a demand feature instead (R17)

## Open questions

Unanswered questions block the listed brief from `Ready`.

| # | Question | Recommended | Blocks |
|---|---|---|---|
| Q1 | Which public dataset validates the forecast | Cowork proposes options with licences when the forecast brief is drafted; Field picks | forecast validation brief only |
| Q2 | What exactly runs at the 14 Dec demo (R16) — Field decides after other open work is cleared and the time is checked; full ML if time allows | Offline run: generator → forecast vs seasonal-naive baseline on synthetic data, metrics + one chart, labelled "tuning"; no DB, no API, no UI | demo brief |
