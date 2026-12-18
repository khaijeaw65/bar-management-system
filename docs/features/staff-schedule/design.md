# Staff schedule + check-in + payroll lite — design

> Spec-Anchored technical design (`docs/features/staff-schedule/design.md`). Shared across all briefs for this feature; each brief updates this file in its own PR.
> Drafted 2026-11-15 (Cowork). **P1–P3 rev 2 approved by Field in session, 2026-12-09** — briefs may cite *Contracts* and *Code map*; check-in brief waits for BRIEF-065 (`expo-camera` approved for `app/mobile` via DR-042, 2026-12-10).

| | |
|---|---|
| **Owner** | Field |
| **Status** | Confirmed — P1–P3 rev 2 approved (Field, in session, 2026-12-09) |
| **Requirements** | [requirements.md](requirements.md) · **UI** not yet — CD in the design plan (+ staff app CD-23) |
| **Changed by** | DR-031 (#10) |

## As-is

- None — new feature (Should tier). Staff exist: `staff_user` (`docs/schema.sql:138-152`), identities (`:154`), groups / policies (`:165-219`).
- Push to staff phones exists: `staff_push_token` (`docs/schema.sql:593`) + push queue (`app/backend/src/modules/notifications/notifications.module.ts:30`).
- No cash drawer since `shift-cash-close` rev 2 (2026-12-09) — advances live in payroll; wages expense goes to `expenses-pnl` (approved 2026-12-09, source `payroll`).
- Staff-app camera (`expo-camera`): approved for `app/mobile` by DR-042 (ticket door scan, 2026-12-10) — whichever brief lands first adds it; push needs BRIEF-065 (not merged).
- Mobile app tabs today: `orders`, `more` (`app/mobile/src/app/(tabs)/`).

## Decisions

| Decision | Why | Instead of | Source |
|---|---|---|---|
| Attendance for pay only — no scores, no ranking | FRD cut | performance view | Topic 4b Boundary |
| Check-in = staff app scans a rotating QR (~30 s) on the POS; manager fallback logged | A photo of the QR stops working | GPS / PIN only | Topic 4b A1 |
| Weekly roster + push reminder; no swap workflow | Small team | swap requests | Topic 4b A2 |
| Missing check-out closed at shift close | Replaces the manual tick | auto at midnight | Topic 4b A4 |
| Payroll lite: rate or salary + attendance + advances → pay run → wages expense; owner only | Enough for small bars | tax / SSO / OT | Topic 4 E4 · DR-031 cut |
| **Advances live in payroll (W1)** — `pay_advance`, deducted in the next pay run | No cash drawer any more | shift pay-out | Field, in session, 2026-12-09 |
| **A day = a business day with a check-in (W4)**; monthly salary in full per period | No half-day / OT rules | hours-based | Field, in session, 2026-12-09 |
| **Corrections with reason, logged (W5)** | Forgotten scans happen | no edits | Field, in session, 2026-12-09 |
| **Wages expense through a finance port (Q1):** finance exports `ExpenseRecorder.record({ source: 'payroll', sourceId, amount, incurredOn })`, called inside the pay-run paid transaction | Same pattern as the stock ports; payroll never touches the expense repository | payroll inserts into `expense` directly | Field, in session, 2026-12-11 (Stage 4) |
| Staff-app scan and push reminder stay as designed (W2, W3) | Field's choice | POS PIN / no push | Field, in session, 2026-12-09 |

## Assumed (external / runtime only)

None.

## Flow

```mermaid
sequenceDiagram
    autonumber
    box Client
        participant POS as POS (shows QR)
        participant APP as Staff app
    end
    box Our backend
        participant API as api (AttendanceService)
        participant DB as Postgres
    end
    POS->>API: GET /attendance/qr (every 30 s)
    API-->>POS: signed code (venue, minute window)
    APP->>API: POST /attendance/check-in {code}
    API->>API: verify signature + window (±1 window)
    API->>DB: attendance(staff, in_at)
    API-->>APP: "เข้างาน 19:58"
```

Transaction boundary: one insert per check-in / out. Pay run = one transaction (lines + expense row).

## Contracts (approved — P1–P3 rev 2, Field, in session, 2026-12-09)

- **P1 schema** (`trg_<table>_updated_at` on mutable tables):
  - `roster_shift (id, staff_id, date, start_time, end_time, note NULL, audit columns)`
  - `attendance (id, staff_id, business_date, in_at, out_at NULL, in_via 'qr'|'manager', out_via 'qr'|'manager'|'shift_close' NULL, recorded_by NULL, audit columns)` + `attendance_correction (id, attendance_id, field 'in_at'|'out_at', before, after, reason, corrected_by, corrected_at)` (W5)
  - `pay_profile (staff_id PK, kind 'daily'|'monthly', rate NUMERIC(12,2), period 'weekly'|'semimonthly'|'monthly')  -- semimonthly = 1–15 / 16–end of month (CD-24 R2, Field, in session, 2026-12-10)`
  - `pay_advance (id, staff_id, amount NUMERIC(12,2), method 'transfer'|'cash', given_on DATE, note NULL, pay_run_id NULL, created_by, created_at)` — `pay_run_id` set when deducted (W1)
  - `pay_run (id, period_start, period_end, status 'draft'|'paid', paid_at NULL, audit columns)` + `pay_run_line (run_id, staff_id, days, base, bonus, advances, net)`
- **P2 endpoints:** `GET/PUT /roster?week` (`staff:schedule`) · `GET /roster/me` · `GET /attendance/qr` (POS) · `POST /attendance/check-in|check-out` (staff app) · `POST /attendance/manual` (manager) · `PATCH /attendance/:id` `{ inAt?, outAt?, reason }` (`staff:schedule`) · `GET /attendance?from&to` (owner) · `GET/POST /pay-advances` · `GET/POST /pay-runs` · `POST /pay-runs/:id/paid` (`payroll:manage`). Errors: `QR_EXPIRED 409` · `ALREADY_CHECKED_IN 409` · `PAY_RUN_PAID 409` · `VALIDATION_ERROR 400` (reason required).
- **P3 permissions:** `staff:schedule` (Owner, Manager) · `payroll:manage` (Owner).
- **Dependencies to clear before the check-in brief:** `expo-camera` — cleared by DR-042 · staff-app push (BRIEF-065 merged).

### Contract additions — CD-24 spec answers (Field, in session, 2026-12-10)
- Push reminder: 2 h before each shift (venue setting `shift_reminder_minutes`, default 120) + one push when the roster is saved (PS1).
- Manager check-in: time = now, optional note, logged "by manager"; a wrong time is fixed only through a correction with a reason (PS2).
- App: explicit เข้างาน / ออกงาน choice before scanning; server rejects a mismatch (`ALREADY_CHECKED_IN` / not checked in) (PS3).
- Attendance visible to owner + `staff:schedule` (R4 amended) (PS4).
- A draft pay run recalculates on open until paid; advances given after the draft count in it (PS5).
- Pay profiles: sub-screen of รอบจ่าย, `payroll:manage`; `GET /pay-profiles` · `PUT /pay-profiles/:staffId` `{ kind, rate, period }`, audited (PS6, reviewer R1).
- Staff see roster + today's status only, not their days or pay (PS7).
- `pay_profile.period` = `weekly` | `semimonthly` | `monthly` (biweekly dropped) (reviewer R2).
- POS QR board shows the QR + "เข้างานแล้ว n / m" only — no names, no times; manager check-in is done from the roster (reviewer R4).
- Pay profile change applies to the open draft run(s) and every later run; paid runs never change; no `effective_from` column. Copy: "ใช้กับรอบร่างที่เปิดอยู่และรอบถัดไป · รอบที่จ่ายแล้วไม่เปลี่ยน" (Field, in session, 2026-12-10).
- Overnight shift: end < start = next day, copy "เลิกงานวันถัดไป 02:00" · roster shows shift count per person · draw the QR load error frame.

## Code map

| File | Owns |
|---|---|
| `modules/staff-time/application/roster.service.ts` | roster + reminder job |
| `modules/staff-time/application/attendance.service.ts` | QR code, check-in / out |
| `modules/staff-time/application/payroll.service.ts` | advances, pay run → expense |
| `app/mobile/src/app/check-in.tsx` | scan (CD-23) |
| `app/frontend/src/app/pos/staff-time/**` | roster, attendance, pay runs |

Packages: none new (QR scan reuses `expo-camera`, approved by DR-042).

## Rules

- The QR code is an HMAC over (venue, 30-s window) with a server secret — never a stored token.

**Invariant enforcement**

| I | Enforced by |
|---|---|
| I-1 | no endpoint returns per-staff aggregates beyond attendance facts for pay — review + response-shape test |

## Observability

Log `attendance.check_in/out` (staffId, via). No location data.

## Open questions (proposals to approve)

| # | Proposal | Recommended | Blocks |
|---|---|---|---|
| P1 | Tables above (rev 2) | approve | **Approved** (rev 2) — Field, in session, 2026-12-09 |
| P2 | Endpoints (rev 2) | approve | **Approved** (rev 2) — Field, in session, 2026-12-09 |
| P3 | Permissions `staff:schedule`, `payroll:manage` | approve | **Approved** (rev 2) — Field, in session, 2026-12-09 |

## Slices (approved — Field, in session, 2026-12-11)

One flow + one surface each; ≤ 1 hard flag; H① carries the shared spec to `main`. Owners: backend + web = KJ; staff app = Metee. H③ carries shift-cash-close R8 / PS6 (shift design *Slices*, Field, in session, 2026-12-11).

| # | Slice | Surface | Hard flag | Read list seeds | Depends on |
|---|---|---|---|---|---|
| H① | Roster + schema: P1 migration (all 7 tables), P3 permission seed, `GET/PUT /roster?week` (overnight shifts), `GET /roster/me`, `contracts/staff-time.ts` | backend + contracts | none (new tables only) | R3 R4 · Flow 1 · P1 · P2 roster · P3 · PS7 · overnight-shift line · I-1 | — |
| H② | Attendance: `GET /attendance/qr` (HMAC, 30 s), check-in / out (PS3), manager check-in (PS2), corrections + log (R8, W5), `GET /attendance` | backend | auth (signed QR) | R1 R2 R4 R7 R8 · Flow 2, 4 · Flow diagram · Rules (HMAC) · P2 attendance · PS2 PS3 PS4 · Errors `QR_EXPIRED` `ALREADY_CHECKED_IN` | H① |
| H③ | Check-out at shift close: `staffStillIn[]` in `GET /shifts/current` + `out_via = 'shift_close'` inside the close transaction | backend | concurrency/tx | R5 · Flow 3 · shift-cash-close R8, PS6, flow steps 6–8 | H② · shift S① |
| H④ | Payroll: pay profiles (PS6), advances (W1), draft pay run that recomputes (PS5), mark paid → `ExpenseRecorder.record` (Q1) | backend | money (wages) | R6 R7 · Flow 5–6 · Decisions W1 W4 Q1 · P2 pay-* · PS5 PS6 · profile-change rule · `PAY_RUN_PAID` | H① · expenses F① |
| H⑤ | Push reminders: 2 h before each shift + on roster save (PS1, `shift_reminder_minutes`) | backend | none | R3 · PS1 · Code map roster reminder job | H① · BRIEF-065 merged |
| H⑥ | Web: roster + QR board (count only) + check in for staff | web | none (UI `screens`) | board `roster + check-in` ro·1–14 · app·7 (roster 390) | H① H② |
| H⑦ | Web: attendance + corrections | web | none (UI `screens`) | board `attendance + pay` pay·1–4 · app·9 | H② |
| H⑧ | Web: advances + pay runs + pay profiles | web | none (UI `screens`) | board `attendance + pay` pay·5–12 · app·8 | H④ |
| H⑨ | Staff app: กะของฉัน tab + scan check-in / out (adds `expo-camera` under DR-042 unless ticketing lands it first) | mobile | none (dependency approved by DR-042) | board `staff app + phone` app·1–6 · `GET /roster/me` · PS3 PS7 | H① H② |

## Not applicable

GPS · tax / SSO / OT / payslips (cut).
