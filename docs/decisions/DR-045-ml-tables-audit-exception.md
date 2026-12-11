# DR-045 — ml_* tables do not carry staff audit columns

| | |
|---|---|
| **Status** | Approved |
| **Raised by** | Cowork · 2026-12-11 (ml-insight review #14, schema recheck) |
| **Brief / Feature** | `docs/features/ml-insight/design.md` P1 · `docs/schema.sql` §17 · `docs/rules/backend.md` non-BaseEntity list |
| **Category** | Data |

## Context
CLAUDE.md (locked): mutable tables carry `created_by` / `updated_by` and `updated_at` set by trigger `trg_<table>_updated_at` (DR-023). The `ml_*` tables are written by the daily Python job, not by staff. The only staff write is marking an alert seen (`ml_anomaly.status`, `seen_by`, `seen_at`). Precedent: `notification` and `staff_push_token` are system-written, staff only set `read_at`, and are listed in `backend.md` as not extending `BaseEntity`.

## Options
### Option A — Exception like `notification` *(recommended)*
- `ml_*` do not extend `BaseEntity`; no `created_by` / `updated_by` / `updated_at` / trigger. `ml_anomaly` keeps `created_at`, `seen_by`, `seen_at` with `CHECK ((status = 'seen') = (seen_at IS NOT NULL AND seen_by IS NOT NULL))`.
- Migrations for `ml_*` are owned by backend TypeORM only; the Python job never runs DDL.
- **Pros / Cons:** no fake audit columns the job cannot fill; mark-seen is still traceable / one more entry in the exception list.

### Option B — Full audit columns on `ml_anomaly` only
- Add `updated_at` + trigger + `updated_by`; `ml_*` other tables exempt.
- **Pros / Cons:** follows the rule literally / duplicates `seen_by` / `seen_at`.

## Recommendation
Option A — same pattern as `notification`, and the seen columns already answer who / when.

## If Approved — Locks
- `docs/rules/backend.md` non-BaseEntity list gains `ml_*` (protected — edit in the ML schema brief's unlock).
- `docs/schema.sql` §17 comment: "job-written, not audited entities (DR-045)".

---

## Decision — Field only
**Decision:** Approved: Option A
**Why:** job-written tables; seen_by / seen_at already record the only staff write (same as `notification`)
**Date:** 2026-12-11 (Field, in session — recorded by Cowork)
