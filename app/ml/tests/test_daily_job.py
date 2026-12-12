"""AC 1, 2, 6-10: daily forecast job lifecycle and Postgres writes on the seeded demo database."""

import os
import re
from datetime import date
from decimal import Decimal

import psycopg
import pytest

from generator.synth import INVENTORY
from jobs import daily, run_store

pytestmark = pytest.mark.db

RUN_DATE_STR = "2026-11-30"
RUN_DATE = date(2026, 11, 30)
EXPECTED_FORECAST_DATES = [date(2026, 12, day) for day in range(1, 8)]
EXPECTED_INVENTORY_NAMES = {name for name, *_ in INVENTORY}
ML_TABLES_DELETE_ORDER = (
    "ml_anomaly_staff",
    "ml_anomaly",
    "ml_item_pair",
    "ml_busy_level",
    "ml_forecast",
    "ml_model_run",
)


@pytest.fixture(scope="module")
def dsn() -> str:
    value = os.environ.get("DATABASE_URL", "").strip()
    if not value:
        pytest.fail("DATABASE_URL must point at the seeded demo database (seed 42): see README")
    return value


@pytest.fixture(autouse=True)
def clean_ml_tables(dsn: str) -> None:
    with psycopg.connect(dsn, autocommit=True) as conn:
        db_name = conn.execute("SELECT current_database()").fetchone()
        assert db_name is not None and "demo" in str(db_name[0]).lower(), (
            f"refusing to wipe ml_* tables in non-demo database: {db_name}"
        )
        with conn.transaction():
            for table in ML_TABLES_DELETE_ORDER:
                conn.execute(f"DELETE FROM {table}")


def test_forecast_run_writes_run_forecasts_and_busy_levels(dsn: str, capsys):
    exit_code = daily.main(["--model", "forecast", "--run-date", RUN_DATE_STR])
    assert exit_code == 0

    stdout_lines = capsys.readouterr().out.splitlines()
    assert len(stdout_lines) == 1
    match = re.fullmatch(
        r"forecast run 2026-11-30 · succeeded · served=(model|baseline)"
        r" · wape model=(\d\.\d{4}) baseline=(\d\.\d{4})"
        r" · 91 forecast rows · 7 busy rows",
        stdout_lines[0],
    )
    assert match is not None, stdout_lines[0]
    out_served, out_model_wape, out_baseline_wape = match.groups()

    with psycopg.connect(dsn) as conn:
        runs = conn.execute(
            "SELECT id::text, model, run_date, version, status, served, finished_at,"
            " period_start, period_end, metrics, baseline_metrics, error"
            " FROM ml_model_run"
        ).fetchall()
        assert len(runs) == 1
        (
            run_id,
            model,
            run_date,
            version,
            status,
            served,
            finished_at,
            period_start,
            period_end,
            metrics,
            baseline_metrics,
            error,
        ) = runs[0]
        assert model == "forecast"
        assert run_date == RUN_DATE
        assert version == "forecast-lgbm-1"
        assert status == "succeeded"
        assert served == out_served
        assert finished_at is not None
        assert period_start == date(2026, 6, 4)
        assert period_end == RUN_DATE
        assert error is None
        assert metrics["holdout_days"] == 28
        assert baseline_metrics["holdout_days"] == 28
        assert served == ("model" if metrics["wape"] < baseline_metrics["wape"] else "baseline")
        assert f"{metrics['wape']:.4f}" == out_model_wape
        assert f"{baseline_metrics['wape']:.4f}" == out_baseline_wape

        forecast_rows = conn.execute(
            "SELECT f.run_id::text, i.name, f.for_date, f.qty, f.lower, f.upper"
            " FROM ml_forecast f"
            " JOIN inventory_item i ON i.id = f.inventory_item_id"
            " ORDER BY i.name, f.for_date"
        ).fetchall()
        assert len(forecast_rows) == len(INVENTORY) * 7 == 91
        assert {row[0] for row in forecast_rows} == {run_id}
        assert {row[1] for row in forecast_rows} == EXPECTED_INVENTORY_NAMES
        assert sorted({row[2] for row in forecast_rows}) == EXPECTED_FORECAST_DATES
        for _, _, _, qty, lower, upper in forecast_rows:
            assert qty >= Decimal("0")
            assert qty == round(qty, 3)
            assert lower is None
            assert upper is None

        busy_rows = conn.execute(
            "SELECT run_id::text, for_date, level FROM ml_busy_level ORDER BY for_date"
        ).fetchall()
        assert len(busy_rows) == 7
        assert {row[0] for row in busy_rows} == {run_id}
        assert [row[1] for row in busy_rows] == EXPECTED_FORECAST_DATES
        assert all(isinstance(row[2], int) and 1 <= row[2] <= 5 for row in busy_rows)


def test_rerun_same_run_date_skips_without_writing(dsn: str, capsys):
    assert daily.main(["--model", "forecast", "--run-date", RUN_DATE_STR]) == 0
    capsys.readouterr()

    assert daily.main(["--model", "forecast", "--run-date", RUN_DATE_STR]) == 0
    captured = capsys.readouterr()
    assert captured.out.strip() == "forecast run 2026-11-30 · skipped · already succeeded"

    with psycopg.connect(dsn) as conn:
        assert conn.execute("SELECT count(*) FROM ml_model_run").fetchone() == (1,)
        assert conn.execute("SELECT count(*) FROM ml_forecast").fetchone() == (91,)
        assert conn.execute("SELECT count(*) FROM ml_busy_level").fetchone() == (7,)


def test_compute_failure_marks_run_failed_and_leaves_earlier_run_untouched(
    dsn: str, monkeypatch, capsys
):
    with psycopg.connect(dsn, autocommit=True) as conn:
        with conn.transaction():
            earlier_id = conn.execute(
                "INSERT INTO ml_model_run"
                " (model, run_date, version, status, served, finished_at, period_start, period_end)"
                " VALUES ('forecast', '2026-11-29', 'forecast-lgbm-1', 'succeeded', 'model',"
                " now(), '2026-06-03', '2026-11-29') RETURNING id::text"
            ).fetchone()[0]
            conn.execute(
                "INSERT INTO ml_busy_level (run_id, for_date, level) VALUES (%s, '2026-11-30', 3)",
                (earlier_id,),
            )

    def boom(_dsn, _period_start, _run_date):
        raise RuntimeError("boom " + "x" * 2500)

    monkeypatch.setattr(daily, "_compute", boom)
    assert daily.main(["--model", "forecast", "--run-date", RUN_DATE_STR]) == 1
    assert "RuntimeError: boom" in capsys.readouterr().err

    with psycopg.connect(dsn) as conn:
        failed_rows = conn.execute(
            "SELECT id::text, status, served, finished_at, error"
            " FROM ml_model_run WHERE run_date = '2026-11-30'"
        ).fetchall()
        assert len(failed_rows) == 1
        failed_id, status, served, finished_at, error = failed_rows[0]
        assert status == "failed"
        assert served is None
        assert finished_at is not None
        assert error.startswith("RuntimeError: boom ")
        assert len(error) == 2000

        assert conn.execute(
            "SELECT count(*) FROM ml_forecast WHERE run_id = %s", (failed_id,)
        ).fetchone() == (0,)
        assert conn.execute(
            "SELECT count(*) FROM ml_busy_level WHERE run_id = %s", (failed_id,)
        ).fetchone() == (0,)
        assert conn.execute(
            "SELECT status, served FROM ml_model_run WHERE id = %s", (earlier_id,)
        ).fetchone() == ("succeeded", "model")
        assert conn.execute(
            "SELECT count(*) FROM ml_busy_level WHERE run_id = %s", (earlier_id,)
        ).fetchone() == (1,)


def test_error_before_run_row_exits_1_with_stderr_and_no_row(dsn: str, monkeypatch, capsys):
    monkeypatch.setenv(
        "DATABASE_URL", "postgresql://bar:bar@127.0.0.1:1/bar_ml_demo?connect_timeout=1"
    )
    assert daily.main(["--model", "forecast", "--run-date", RUN_DATE_STR]) == 1
    assert capsys.readouterr().err.strip() != ""

    with psycopg.connect(dsn) as conn:
        assert conn.execute("SELECT count(*) FROM ml_model_run").fetchone() == (0,)


def test_rerun_after_failed_run_creates_new_succeeded_row(dsn: str):
    with psycopg.connect(dsn, autocommit=True) as conn:
        with conn.transaction():
            prior_id = conn.execute(
                "INSERT INTO ml_model_run"
                " (model, run_date, version, status, finished_at, error)"
                " VALUES ('forecast', '2026-11-30', 'forecast-lgbm-1', 'failed',"
                " now() - interval '10 minutes', 'prior failure') RETURNING id::text"
            ).fetchone()[0]

    assert daily.main(["--model", "forecast", "--run-date", RUN_DATE_STR]) == 0

    with psycopg.connect(dsn) as conn:
        rows = conn.execute(
            "SELECT id::text, status, error FROM ml_model_run"
            " WHERE model = 'forecast' AND run_date = '2026-11-30' ORDER BY started_at"
        ).fetchall()
        assert len(rows) == 2
        by_id = {row[0]: (row[1], row[2]) for row in rows}
        assert by_id[prior_id] == ("failed", "prior failure")
        succeeded_ids = [row[0] for row in rows if row[1] == "succeeded"]
        assert len(succeeded_ids) == 1
        succeeded_id = succeeded_ids[0]
        assert conn.execute(
            "SELECT count(*) FROM ml_forecast WHERE run_id = %s", (succeeded_id,)
        ).fetchone() == (91,)
        assert conn.execute(
            "SELECT count(*) FROM ml_busy_level WHERE run_id = %s", (succeeded_id,)
        ).fetchone() == (7,)


def test_stale_running_row_is_marked_failed_and_new_run_succeeds(dsn: str):
    with psycopg.connect(dsn, autocommit=True) as conn:
        with conn.transaction():
            stale_id = conn.execute(
                "INSERT INTO ml_model_run (model, run_date, version, status, started_at)"
                " VALUES ('forecast', '2026-11-29', 'forecast-lgbm-1', 'running',"
                " now() - interval '61 minutes') RETURNING id::text"
            ).fetchone()[0]

    assert daily.main(["--model", "forecast", "--run-date", RUN_DATE_STR]) == 0

    with psycopg.connect(dsn) as conn:
        stale_row = conn.execute(
            "SELECT status, error, finished_at FROM ml_model_run WHERE id = %s", (stale_id,)
        ).fetchone()
        assert stale_row is not None
        assert stale_row[0] == "failed"
        assert stale_row[1] == "stale: job did not finish"
        assert stale_row[2] is not None

        succeeded = conn.execute(
            "SELECT id::text FROM ml_model_run"
            " WHERE run_date = '2026-11-30' AND status = 'succeeded'"
        ).fetchall()
        assert len(succeeded) == 1
        assert conn.execute(
            "SELECT count(*) FROM ml_forecast WHERE run_id = %s", (succeeded[0][0],)
        ).fetchone() == (91,)
        assert conn.execute(
            "SELECT count(*) FROM ml_busy_level WHERE run_id = %s", (succeeded[0][0],)
        ).fetchone() == (7,)


def test_recent_running_row_blocks_as_busy_even_when_run_date_succeeded(dsn: str, capsys):
    with psycopg.connect(dsn, autocommit=True) as conn:
        with conn.transaction():
            conn.execute(
                "INSERT INTO ml_model_run"
                " (model, run_date, version, status, served, finished_at)"
                " VALUES ('forecast', '2026-11-30', 'forecast-lgbm-1', 'succeeded', 'model', now())"
            )
            stale_id = conn.execute(
                "INSERT INTO ml_model_run (model, run_date, version, status, started_at)"
                " VALUES ('forecast', '2026-11-28', 'forecast-lgbm-1', 'running',"
                " now() - interval '61 minutes') RETURNING id::text"
            ).fetchone()[0]
            recent_id = conn.execute(
                "INSERT INTO ml_model_run (model, run_date, version, status, started_at)"
                " VALUES ('forecast', '2026-11-29', 'forecast-lgbm-1', 'running',"
                " now() - interval '5 minutes') RETURNING id::text"
            ).fetchone()[0]

    assert daily.main(["--model", "forecast", "--run-date", RUN_DATE_STR]) == 1
    captured = capsys.readouterr()
    assert captured.err.strip() == "forecast run 2026-11-30 · busy · another run is in progress"
    assert captured.out == ""

    with psycopg.connect(dsn) as conn:
        assert conn.execute("SELECT count(*) FROM ml_model_run").fetchone() == (3,)
        assert conn.execute(
            "SELECT status, error FROM ml_model_run WHERE id = %s", (stale_id,)
        ).fetchone() == ("failed", "stale: job did not finish")
        assert conn.execute(
            "SELECT status FROM ml_model_run WHERE id = %s", (recent_id,)
        ).fetchone() == ("running",)


def test_run_marked_stale_during_compute_rolls_back_and_exits_1(dsn: str, monkeypatch):
    real_compute = daily._compute

    def compute_and_reap(compute_dsn: str, period_start: date, run_date: date):
        result = real_compute(compute_dsn, period_start, run_date)
        with psycopg.connect(compute_dsn, autocommit=True) as conn:
            with conn.transaction():
                conn.execute(
                    "UPDATE ml_model_run"
                    " SET status = 'failed', error = 'stale: job did not finish',"
                    " finished_at = now()"
                    " WHERE model = 'forecast' AND status = 'running'"
                )
        return result

    monkeypatch.setattr(daily, "_compute", compute_and_reap)
    assert daily.main(["--model", "forecast", "--run-date", RUN_DATE_STR]) == 1

    with psycopg.connect(dsn) as conn:
        assert conn.execute("SELECT count(*) FROM ml_forecast").fetchone() == (0,)
        assert conn.execute("SELECT count(*) FROM ml_busy_level").fetchone() == (0,)
        rows = conn.execute("SELECT status, error FROM ml_model_run").fetchall()
        assert rows == [("failed", "stale: job did not finish")]


def test_second_success_hits_unique_index_and_rolls_back(dsn: str, monkeypatch):
    assert daily.main(["--model", "forecast", "--run-date", RUN_DATE_STR]) == 0
    with psycopg.connect(dsn) as conn:
        first_run_id = conn.execute(
            "SELECT id::text FROM ml_model_run WHERE status = 'succeeded'"
        ).fetchone()[0]

    monkeypatch.setattr(run_store, "has_succeeded", lambda _conn, _model, _run_date: False)
    monkeypatch.setattr(run_store, "running_recent", lambda _conn, _model: False)

    assert daily.main(["--model", "forecast", "--run-date", RUN_DATE_STR]) == 1

    with psycopg.connect(dsn) as conn:
        rows = conn.execute(
            "SELECT id::text, status, finished_at, error FROM ml_model_run"
            " WHERE model = 'forecast' AND run_date = '2026-11-30'"
        ).fetchall()
        assert len(rows) == 2
        succeeded = [row for row in rows if row[1] == "succeeded"]
        failed = [row for row in rows if row[1] == "failed"]
        assert len(succeeded) == 1
        assert succeeded[0][0] == first_run_id
        assert len(failed) == 1
        assert failed[0][2] is not None
        assert failed[0][3].startswith("UniqueViolation:")
        assert "uq_ml_run_succeeded" in failed[0][3]

        assert conn.execute("SELECT count(*) FROM ml_forecast").fetchone() == (91,)
        assert conn.execute("SELECT DISTINCT run_id::text FROM ml_forecast").fetchall() == [
            (first_run_id,)
        ]
        assert conn.execute("SELECT count(*) FROM ml_busy_level").fetchone() == (7,)
        assert conn.execute("SELECT DISTINCT run_id::text FROM ml_busy_level").fetchall() == [
            (first_run_id,)
        ]
