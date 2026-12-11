# Compliance lock + no-alcohol day mode — requirements

> Spec-Anchored feature requirements (`docs/features/compliance-lock/requirements.md`). Updated in the same PR whenever a brief or DR changes requirements or ACs.

| | |
|---|---|
| **Owner** | Field |
| **Status** | Draft |
| **Backlog item** | DR-031 Must #5 |
| **Design** | [design.md](design.md) — As-is mapped · To-be **proposals** awaiting Field (P# in its *Open questions*) |
| **FRD** | [`docs/FRD.md`](../../FRD.md) → Compliance lock |
| **UI** | not yet — CD-22 in the design plan (compliance + no-alcohol mode + bottle keep) · owner: kj |
| **Briefs** | none yet — sliced at stage 4 of `/new-feature` |
| **Sources** | DR-031 #5 · notes Topic 6 |

## Why / who

Thai alcohol law limits sale hours and bans sales on some days; today staff must remember. The POS should follow the law by itself, and on no-sale days the bar can still open as a restaurant. New.

## Flow (user steps)

Business words only — no tables, columns or endpoints. Tech (`design.md`) and UI (`ui.md`, Claude Design) both read this table.

| Step | User does | Sees / enters (business words + example value) | Rule |
|---|---|---|---|
| 1 | Owner checks sale hours and the no-sale calendar | "ขายได้ 11:00–24:00 · วันงดขาย: วันมาฆบูชา …" | Defaults = current law + yearly preset; owner can edit to the licence |
| 2 | Clock passes the end of sale hours | alcohol greyed on POS / staff app with the reason; hidden on guest QR | Orders placed before the lock are still served; open tabs still paid |
| 3 | A no-sale day starts | POS banner "วันนี้งดขายแอลกอฮอล์ — โหมดร้านอาหาร"; optional "เมนูวันงดขาย" shown | No override |
| 4 | Owner creates an event on a no-sale day | warning shown | — |
| 5 | Owner compares ban-day vs normal-day revenue | report | — |

## Requirements

Every line has a **Source**. Written 2026-11-15 from the approved interview notes and DRs — no new requirement.

| R | Requirement | Source |
|---|---|---|
| R1 | Sale hours = venue setting, default current law (11:00–24:00), editable to the licence; alcohol-ban calendar = yearly preset from the shared holiday CSV (ml-insight R17, DR-044), owner can add / remove days | Field, interview, 2026-11-08 (notes Topic 6 K1) |
| R2 | Outside hours / on an alcohol-ban day: alcohol items hidden on guest QR; POS + staff app show a banner and an alcohol tag but ordering still works (reminder, not a block) | Field, interview, 2026-11-08 (notes Topic 6 K2) · changed to reminder by DR-044 (Field, in session, 2026-12-11) |
| R3 | Orders placed before the lock are still served and open tabs still paid — the lock never cancels orders | Field, interview, 2026-11-08 (notes Topic 6 K2 · DR-031 lock) |
| R4 | On alcohol-ban days: banner, warning when creating an event that day, ban-day vs normal-day revenue report (no-sale-day menu dropped by DR-044 — owner toggles a category by hand) | Field, interview, 2026-11-08 (notes Topic 6 K3) |
| R5 | Required alcohol flag on every menu item and modifier option (e.g. "+ shot"); one-time review list for existing items | Field, interview, 2026-11-08 (notes Topic 6 K4) |

## Invariants

Business rules that must never break. Each one gets an index row in `docs/features/INVARIANTS.md` once `design.md` names its enforcing test or constraint.

| I | Invariant | Why | Source |
|---|---|---|---|
| I-1 | The guest QR menu never shows alcohol outside sale hours or on an alcohol-ban day | Unattended surface follows the hours; staff surfaces remind only | Topic 6 K2 · DR-031 · DR-044 |

## Acceptance criteria

Written when the feature is sliced into briefs (`/new-feature` stage 4), grouped by endpoint, screen or flow.

## Not handled (on purpose)

- Venue licence paperwork — outside the system
- Blocking staff sales — the system reminds only; the owner stays responsible for compliance (DR-044)

## Open questions

Unanswered questions block the listed brief from `Ready`.

| # | Question | Recommended | Blocks |
|---|---|---|---|
| Q1 | K1 legal rules (hours, ban days, after-hours tabs) | defaults from current law + yearly calendar; advisor answer refines defaults only | nothing (DR-044) |
