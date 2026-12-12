"""Postgres write store for ML job runs, forecasts and busy levels (ml-insight P1).

Only touches ml_model_run, ml_forecast and ml_busy_level. Application tables are read exclusively
through sources.postgres.PostgresSource (read-only session).
"""

from collections.abc import Mapping, Sequence
from datetime import date
from typing import Any

import psycopg
from psycopg.types.json import Jsonb

ERROR_MAX_CHARS = 2000

SQL_MARK_STALE = """
UPDATE ml_model_run
SET status = 'failed',
    error = 'stale: job did not finish',
    finished_at = now()
WHERE model = %s
  AND status = 'running'
  AND started_at < now() - interval '60 minutes'
"""

SQL_RUNNING_RECENT = """
SELECT 1
FROM ml_model_run
WHERE model = %s
  AND status = 'running'
  AND started_at >= now() - interval '60 minutes'
LIMIT 1
"""

SQL_HAS_SUCCEEDED = """
SELECT 1
FROM ml_model_run
WHERE model = %s
  AND run_date = %s
  AND status = 'succeeded'
LIMIT 1
"""

SQL_START_RUN = """
INSERT INTO ml_model_run (model, run_date, version, status, period_start, period_end)
VALUES (%s, %s, %s, 'running', %s, %s)
RETURNING id::text
"""

SQL_INSERT_FORECAST = """
INSERT INTO ml_forecast (run_id, inventory_item_id, for_date, qty, lower, upper)
VALUES (%s, %s, %s, %s, NULL, NULL)
"""

SQL_INSERT_BUSY = """
INSERT INTO ml_busy_level (run_id, for_date, level)
VALUES (%s, %s, %s)
"""

SQL_FINISH_RUN = """
UPDATE ml_model_run
SET status = 'succeeded',
    served = %s,
    finished_at = now(),
    metrics = %s,
    baseline_metrics = %s
WHERE id = %s
  AND status = 'running'
"""

SQL_FAIL_RUN = """
UPDATE ml_model_run
SET status = 'failed',
    error = %s,
    finished_at = now()
WHERE id = %s
  AND status = 'running'
"""

STATEMENTS = (
    SQL_MARK_STALE,
    SQL_RUNNING_RECENT,
    SQL_HAS_SUCCEEDED,
    SQL_START_RUN,
    SQL_INSERT_FORECAST,
    SQL_INSERT_BUSY,
    SQL_FINISH_RUN,
    SQL_FAIL_RUN,
)


def connect_write(dsn: str) -> psycopg.Connection[Any]:
    """Open a short-lived autocommit connection; callers wrap writes in conn.transaction()."""
    return psycopg.connect(dsn, autocommit=True)


def mark_stale(conn: psycopg.Connection[Any], model: str) -> int:
    """Mark running rows for `model` older than 60 minutes (DB clock) as failed."""
    with conn.cursor() as cur:
        cur.execute(SQL_MARK_STALE, (model,))
        return cur.rowcount


def running_recent(conn: psycopg.Connection[Any], model: str) -> bool:
    """Return True if any non-stale running row exists for `model` (any run_date)."""
    with conn.cursor() as cur:
        cur.execute(SQL_RUNNING_RECENT, (model,))
        return cur.fetchone() is not None


def has_succeeded(conn: psycopg.Connection[Any], model: str, run_date: date) -> bool:
    """Return True if a succeeded run already exists for `(model, run_date)`."""
    with conn.cursor() as cur:
        cur.execute(SQL_HAS_SUCCEEDED, (model, run_date))
        return cur.fetchone() is not None


def start_run(
    conn: psycopg.Connection[Any],
    model: str,
    run_date: date,
    version: str,
    period_start: date,
    period_end: date,
) -> str:
    """Insert a `running` row (DB default started_at) and return its UUID as text."""
    with conn.cursor() as cur:
        cur.execute(SQL_START_RUN, (model, run_date, version, period_start, period_end))
        row = cur.fetchone()
    if row is None:
        raise RuntimeError("start_run did not return an id")
    return str(row[0])


def insert_forecast(
    conn: psycopg.Connection[Any],
    run_id: str,
    rows: Sequence[tuple[str, date, float]],
) -> int:
    """Insert 7-day forecast rows (qty rounded to 3 decimals, lower/upper NULL)."""
    params = [
        (run_id, item_id, for_date, max(0.0, round(float(qty), 3)))
        for item_id, for_date, qty in rows
    ]
    if not params:
        return 0
    with conn.cursor() as cur:
        cur.executemany(SQL_INSERT_FORECAST, params)
    return len(params)


def insert_busy(
    conn: psycopg.Connection[Any],
    run_id: str,
    rows: Sequence[tuple[date, int]],
) -> int:
    """Insert daily 1-5 busy level rows."""
    params = [(run_id, for_date, int(level)) for for_date, level in rows]
    if not params:
        return 0
    with conn.cursor() as cur:
        cur.executemany(SQL_INSERT_BUSY, params)
    return len(params)


def finish_run(
    conn: psycopg.Connection[Any],
    run_id: str,
    served: str,
    metrics: Mapping[str, Any],
    baseline_metrics: Mapping[str, Any],
) -> None:
    """Transition a still-running row to succeeded; raises if it was already marked stale."""
    with conn.cursor() as cur:
        cur.execute(
            SQL_FINISH_RUN,
            (served, Jsonb(dict(metrics)), Jsonb(dict(baseline_metrics)), run_id),
        )
        if cur.rowcount != 1:
            raise RuntimeError(f"run {run_id} is no longer running (rowcount={cur.rowcount})")


def fail_run(conn: psycopg.Connection[Any], run_id: str, error: str) -> int:
    """Transition a still-running row to failed with a capped error message; returns rowcount."""
    with conn.cursor() as cur:
        cur.execute(SQL_FAIL_RUN, (error[:ERROR_MAX_CHARS], run_id))
        return cur.rowcount
