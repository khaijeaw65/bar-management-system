# ML insight — design

> Spec-Anchored technical design (`docs/features/ml-insight/design.md`). Shared across all briefs for this feature; each brief updates this file in its own PR.
> Draft 2026-11-15 (Cowork) · **P1–P4 approved with the full scope, Field, in session, 2026-12-10** (C1–C9, M4) — briefs may cite *Contracts* and *Code map*.
> Open review items (`review-2026-12-10.md` Blockers #2–#6) still change *Contracts* before slice ① is Ready.

| | |
|---|---|
| **Owner** | Field |
| **Status** | As-is mapped · To-be approved (P1–P4, 2026-12-10) |
| **Requirements** | [requirements.md](requirements.md) · **UI** CD-26 (+ roster row in CD-24, guest intel in CD-27 / CD-28) |
| **Changed by** | DR-032 · DR-033 (`ml` task) |

## As-is

- `ai_insight` + `ai_insight_kind` in schema only (`docs/schema.sql:560-571, :25`) for the dropped LLM design (DR-014 #11) — not migrated, no code. DR-032 removes them.
- Reports already exist as SQL: `ReportsService` (`app/backend/src/modules/reports/application/reports.service.ts:33-62`) — the sales summary stays SQL + Thai template.
- No `app/ml/` folder; no Python in the repo.
- Anomaly inputs exist partly: voids / comps with approver (`order_item.cancel_kind`, `approved_by`, `docs/schema.sql:431-432`), payment confirmation (`payment_confirmed_via`, `:24`); loss / overrides / shift hand-confirm counts (`shift.manual_count`, `manual_unchecked`) / tickets come from new modules.

## Decisions

| Decision | Why | Instead of | Source |
|---|---|---|---|
| Daily Python batch job → Postgres; NestJS reads the latest successful run | Fits daily models, NestJS stays the only API | FastAPI service · ONNX in Node | DR-032 Option A |
| Models: M1 LightGBM forecast vs seasonal-naive · M2 anomaly · M4 health page | Advisor: own ML | LLM | DR-032 |
| Data: synthetic generator + public dataset; metrics stored per run | No real data | wait for pilot data | DR-032 Data plan |
| Explanations = Thai templates; alerts never accuse, never rank staff | PDPA / fairness | free text | DR-032 · FRD cut |
| Runs as ECS scheduled task after the 06:00 cut-off; DB role read app / write `ml_*` | Next to the data, cheap | always-on service | DR-033 |
| M3 item-based CF → `ml_item_pair` (owner) + per-guest suggestions for guest intelligence | One job, one data set; staff surfaces live in guest intelligence | per-guest model service | DR-032 · Field, in session, 2026-12-10 (C2) |
| Serve the baseline when a model loses to it in the latest run | The owner never acts on a worse number; health says so | always serve the model | Field, in session, 2026-12-10 (C5) |
| Retrain + predict every run (daily) | Single-bar data is small; no model registry to run | weekly retrain + stored model files | Field, in session, 2026-12-10 (C7) |
| ECS scheduled task after 06:00; `docker compose run ml` in dev | Full scope runs on its own; dev needs no AWS | manual runs | DR-033 · Field, in session, 2026-12-10 (C6) |
| New alerts → count badge on the รายงาน rail; no push | No new notification type | push | Field, in session, 2026-12-10 (C8) |
| Holidays + alcohol-ban days from `app/ml/calendar/th_holidays_<year>.csv`, refreshed yearly by `fetch_holidays.py` (stdlib only) from thailandformats.com and reviewed in a PR; no no-sale-day input | Reproducible training; job does not depend on an API with no licence / SLA; API data needs a human check | call the API every run · wait for compliance-lock (K1) | Field, in session, 2026-12-10 (review #7) |
| Generator writes seed SQL; `app/ml/scripts/seed-demo.sh` loads it into a demo DB by `DATABASE_URL` (local Docker or RDS through the SSM tunnel, DR-043) | `ml_writer` keeps write access to `ml_*` only; seed creates parent rows so FKs hold | job writes app tables | Field, in session, 2026-12-10 (review #8) |
| Slice ④ = `ml_item_pair` only; `recommendation.py` stays in ml-insight and gains per-guest output after guest-intelligence P1 | Slice ④ is not blocked by another feature; the job touches no personal-data table yet | wait for GI P1 | Field, in session, 2026-12-10 (review #9) |

## Assumed (external / runtime only)

| Assumption | Who verifies | When |
|---|---|---|
| A public bar / restaurant sales dataset with daily item sales exists under a usable licence | Field | before the forecast brief |
| `GET https://thailandformats.com/api/v1/holidays/{year}` keeps returning `start_date`, `end_date`, `type`, `alcohol_ban` (checked 2026-12-10; 2027 data has a suspect Lent substitute on 07-13) | Field, when refreshing the CSV | yearly |

## Flow

```mermaid
sequenceDiagram
    autonumber
    box AWS
        participant EB as EventBridge
        participant ML as ml task (Python)
    end
    box Our backend
        participant DB as Postgres
        participant API as api (InsightModule)
    end
    box Client
        participant O as Owner
    end
    EB->>ML: daily after 06:00
    ML->>DB: read orders, stock, shifts, events (read-only role)
    Note over ML,DB: run row committed first, then one transaction per model
    ML->>DB: insert ml_model_run (running → succeeded) + ml_forecast / ml_anomaly rows
    O->>API: GET /insights/reorder · /insights/alerts · /insights/health
    API->>DB: latest succeeded run
    API-->>O: Thai template text + numbers + run date
```

Transaction boundary: insert + commit `ml_model_run` (running) first; one transaction per model for its result rows + status `succeeded`; on failure the model tx rolls back and a separate tx marks the run `failed` with `error`. A model already succeeded for `run_date` is skipped; stale `running` rows are marked `failed` at job start. Other models are unaffected; the API keeps serving each model's previous succeeded run.

## Contracts (approved — P1–P4, Field, in session, 2026-12-10)

- **P1 schema (final — Field, in session, 2026-12-11; subagent recheck fixes applied; DR-045):** drop `ai_insight`, `ai_insight_kind`. `ml_*` are job-written, not audited entities (DR-045); migrations owned by backend TypeORM, the Python job never runs DDL.

```sql
CREATE TABLE ml_model_run (
  id               UUID PRIMARY KEY DEFAULT uuid_generate_v4(),
  model            VARCHAR(20) NOT NULL CHECK (model IN ('forecast','anomaly','recommendation')),
  run_date         DATE NOT NULL,                       -- business date the run is for
  version          VARCHAR(50) NOT NULL,
  status           VARCHAR(10) NOT NULL DEFAULT 'running' CHECK (status IN ('running','succeeded','failed')),
  served           VARCHAR(10) CHECK (served IN ('model','baseline')),   -- NULL until succeeded (R12)
  started_at       TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  finished_at      TIMESTAMPTZ,
  period_start     DATE,
  period_end       DATE,
  metrics          JSONB,
  baseline_metrics JSONB,
  error            TEXT,
  CONSTRAINT ml_run_succeeded_chk CHECK (status <> 'succeeded' OR (served IS NOT NULL AND finished_at IS NOT NULL)),
  CONSTRAINT ml_run_failed_chk    CHECK (status <> 'failed' OR error IS NOT NULL)
);
CREATE UNIQUE INDEX uq_ml_run_succeeded ON ml_model_run(model, run_date) WHERE status = 'succeeded';

CREATE TABLE ml_forecast (
  run_id            UUID NOT NULL REFERENCES ml_model_run(id),
  inventory_item_id UUID NOT NULL REFERENCES inventory_item(id),
  for_date          DATE NOT NULL,
  qty               NUMERIC(12,3) NOT NULL,
  lower             NUMERIC(12,3),
  upper             NUMERIC(12,3),
  PRIMARY KEY (run_id, inventory_item_id, for_date)
);

CREATE TABLE ml_busy_level (
  run_id    UUID NOT NULL REFERENCES ml_model_run(id),
  for_date  DATE NOT NULL,
  level     SMALLINT NOT NULL CHECK (level BETWEEN 1 AND 5),
  PRIMARY KEY (run_id, for_date)
);

CREATE TABLE ml_anomaly (
  id            UUID PRIMARY KEY DEFAULT uuid_generate_v4(),
  first_run_id  UUID NOT NULL REFERENCES ml_model_run(id),
  kind          VARCHAR(40) NOT NULL,
  source_type   VARCHAR(30) NOT NULL,
  source_id     UUID NOT NULL,                          -- polymorphic, no FK
  business_date DATE NOT NULL,
  facts         JSONB NOT NULL,                         -- numbers only, no staff names; frozen at first detection
  score         NUMERIC(8,4),                           -- internal; never mapped to an API response
  status        VARCHAR(10) NOT NULL DEFAULT 'new' CHECK (status IN ('new','seen')),
  seen_by       UUID REFERENCES staff_user(id),
  seen_at       TIMESTAMPTZ,
  created_at    TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  CONSTRAINT ml_anomaly_kind_source_chk CHECK ((kind, source_type) IN (
    ('void_comp_spike','shift'), ('manual_payment_share','shift'), ('unticked_manual_transfer','shift'),
    ('void_after_payment_attempt','order_item'), ('container_loss','container_open'),
    ('unmet_override','stock_override'), ('ticket_no_show','event'))),
  CONSTRAINT ml_anomaly_seen_chk CHECK ((status = 'seen') = (seen_at IS NOT NULL AND seen_by IS NOT NULL)),
  CONSTRAINT uq_ml_anomaly_source UNIQUE (kind, source_type, source_id)   -- job: INSERT … ON CONFLICT DO NOTHING
);
CREATE INDEX idx_ml_anomaly_open   ON ml_anomaly(business_date DESC) WHERE status = 'new';
CREATE INDEX idx_ml_anomaly_status ON ml_anomaly(status, business_date DESC);

CREATE TABLE ml_anomaly_staff (                         -- staff named in an alert as fact (R15); no index on staff_user_id (I-1)
  anomaly_id    UUID NOT NULL REFERENCES ml_anomaly(id) ON DELETE CASCADE,
  staff_user_id UUID NOT NULL REFERENCES staff_user(id),
  role          VARCHAR(10) NOT NULL CHECK (role IN ('actor','approver')),
  PRIMARY KEY (anomaly_id, staff_user_id, role)
);

CREATE TABLE ml_item_pair (                             -- directional: guests who order A also order B
  run_id      UUID NOT NULL REFERENCES ml_model_run(id),
  item_a_id   UUID NOT NULL REFERENCES menu_item(id),
  item_b_id   UUID NOT NULL REFERENCES menu_item(id),
  support     NUMERIC(6,5) NOT NULL CHECK (support BETWEEN 0 AND 1),
  confidence  NUMERIC(6,5) NOT NULL CHECK (confidence BETWEEN 0 AND 1),
  lift        NUMERIC(10,4) NOT NULL CHECK (lift >= 0),
  PRIMARY KEY (run_id, item_a_id, item_b_id),
  CHECK (item_a_id <> item_b_id)
);
```
  - Remove `idx_ml_run_model`, `idx_ml_anomaly_run` from the INDEXES section (latest succeeded run is served by `uq_ml_run_succeeded`).
  - per-guest suggestions: `guest_recommendation` — columns owned by `guest-intelligence/design.md`, written by the same job **after** GI P1 is approved (not in slice ④ — review #9)
- **P2 endpoints** (owner — `insights:read`): `GET /insights/sales-summary?period=day|week|month&date=` · `GET /insights/reorder` · `GET /insights/alerts?status=` + `POST /insights/alerts/:id/seen` · `GET /insights/pairs` · `GET /insights/health` · `GET /insights/busy?week=` (also `staff:schedule`, for the roster row) · `GET /insights/alerts/count` (rail badge). Every response carries `runDate` and `served`.
- **P3 repo:** `app/ml/` Python 3.13 (`pandas`, `scikit-learn`, `lightgbm`, `psycopg`) + `ruff` + `pytest` in CI — versions pinned in the first ML brief; the CI job is a protected-file change unlocked by that brief.
- **P4 infra:** ECR repo `ml`, EventBridge rule (daily, after 06:00 Asia/Bangkok), ECS task def, DB role `ml_writer` (reads app tables, writes `ml_*`; `guest_recommendation` only after GI P1) — its own infra brief (`infra/**` unlock).

## Code map

```text
app/ml/
├── calendar/           th_holidays_<year>.csv + fetch_holidays.py (yearly refresh)
├── generator/          synthetic bar data (180 days) + injected cases for all 7 anomaly kinds → seed SQL
├── scripts/seed-demo.sh  loads seed SQL by DATABASE_URL (local or RDS)
├── models/             forecast.py · anomaly.py · recommendation.py · baselines.py
├── sources/            read layer: TableSource (synthetic now, Postgres from ①) · calendar loader · daily usage
├── jobs/daily.py       read → train → evaluate vs baseline → predict → write one run per model
├── jobs/demo_forecast.py  offline demo (BRIEF-088): WAPE model vs baseline + one PNG
├── requirements.txt · requirements-dev.txt · pyproject.toml (ruff + pytest config)
└── tests/
```

| File | Owns |
|---|---|
| `app/ml/calendar/` | holiday + alcohol-ban CSV per year; `fetch_holidays.py` (manual, yearly) |
| `app/ml/generator/` | synthetic data + labels for injected cases → seed SQL |
| `app/ml/scripts/seed-demo.sh` | `psql "$DATABASE_URL" -f` the seed; refuses a DB whose name is not `*demo*` |
| `app/ml/sources/` | `TableSource` protocol (`load_tables(start, end)` → frames keyed by table name) · `calendar.py` · `usage.py` (daily usage per item, 06:00 cut-off) — models read DataFrames only |
| `app/ml/models/metrics.py` | WAPE |
| `app/ml/jobs/demo_forecast.py` | offline demo command (BRIEF-088) |
| `app/ml/models/forecast.py` | LightGBM per item-day + seasonal-naive baseline; busy level from total demand |
| `app/ml/models/anomaly.py` | Isolation Forest per shift + fixed rule checks; facts per alert |
| `app/ml/models/recommendation.py` | item-item similarity; hit-rate@k vs most-popular baseline |
| `app/ml/jobs/daily.py` | entrypoint; sets `served` per model (C5) |
| `modules/insight/application/insight.service.ts` | reads latest succeeded run, fills Thai templates, hides `score` |
| `modules/insight/application/sales-summary.query.ts` | SQL + Thai template (R4) |
| `app/frontend/src/app/pos/reports/insights/**` | 5 tabs (R10) |
| roster busy row | `app/frontend/src/app/pos/staff/roster/**` (CD-24) via `GET /insights/busy` |
| `infra/terraform/` (ml task) | P4 — infra brief |

Packages: Python stack per DR-032 (versions pinned in the first ML brief).

## Rules

- `ml` writes only `ml_*` tables (DB role). NestJS never trains or predicts.
- Alerts show facts + "ควรตรวจสอบ"; may name staff in that event; no ranking or score per staff anywhere; `score` never in a response.
- A model worse than its baseline in the latest run is not served (`served = 'baseline'`). Baseline output for pairs = top co-occurrence pairs in the same table.
- `score` is not mapped in the TypeORM entity (`select: false`); alerts sort by `business_date`, never by score; staff names come from `ml_anomaly_staff`, never from `facts`; a test asserts no response carries `score` and no endpoint aggregates by staff (I-1).
- No recommendation on the guest QR menu (K1 pending).

**Invariant enforcement**

| I | Enforced by |
|---|---|
| I-1 | no endpoint or query aggregates per-staff scores; anomaly rows are per event, not per person — review rule + test on `GET /insights/alerts` shape |

## Observability

`ml_model_run` is the log (status, metrics, error). Job stdout → CloudWatch.

## Open questions

| # | Question | Recommended | Blocks |
|---|---|---|---|
| Q1 | Public dataset for forecast validation | Cowork proposes options with licences in the forecast brief; Field picks | forecast validation brief only |

## Slices (Field, in session, 2026-12-11 — ML-demo inserted before ①)

| # | Slice | Surface | Hard flag | Depends on |
|---|---|---|---|---|
| ML-demo | **BRIEF-088** — offline demo for 14 Dec (R16, requirements Q2): generator (schema-shaped frames) · calendar CSV + `fetch_holidays.py` (R17) · read layer · LightGBM forecast vs seasonal-naive · WAPE · one PNG, labelled "tuning"; no DB / API / UI · **status: built — BRIEF-088** | ml (Python) | none (new pattern) | — |
| ① | schema + DB writer: P1 migration (`ml_*`, drop `ai_insight`) · generator → seed SQL + `scripts/seed-demo.sh` (R18) · Postgres table source · **status: built — BRIEF-092** | backend + ml | migration | ML-demo · stock ② (BRIEF-087) |
| ② | forecast + baseline + busy level written to `ml_forecast` / `ml_busy_level` · **status: built — BRIEF-097** | ml | none | ① |
| ③ | anomaly (7 kinds, R11) — blocked by review #4, #5 | ml | none | ① |
| ④ | item pairs `ml_item_pair` (R19) | ml | none | ① |
| ⑤ | daily job + health + baseline fallback (C5) + CI job for ruff / pytest (P3, `.github` unlock) | ml | none | ②③④ |
| ⑥ | insight API (P2) | backend + contracts | none | ⑤ |
| ⑦ | insights page (web, CD-26) | web | none (UI `screens`) | ⑥ |
| ⑧ | ECS scheduled task (P4, infra) | infra | none | ⑤ |

Roster row rides with CD-24's brief; guest surfaces with guest intelligence.

## Not applicable

On-demand prediction · LLM.
