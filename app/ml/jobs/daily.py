"""Daily ML batch job: train, evaluate against baseline, and write forecast + busy levels to DB."""

import argparse
import os
import sys
from dataclasses import dataclass
from datetime import date, datetime, timedelta
from typing import Literal
from zoneinfo import ZoneInfo

import pandas as pd

from jobs import run_store
from models.baselines import seasonal_naive
from models.forecast import busy_levels, fit_predict
from models.metrics import wape
from sources.calendar import load_calendar
from sources.postgres import PostgresSource
from sources.usage import daily_lines, daily_usage

MODEL_NAME = "forecast"
VERSION = "forecast-lgbm-1"
HISTORY_DAYS = 180
HOLDOUT_DAYS = 28
HORIZON_DAYS = 7
BUSY_HISTORY_DAYS = 90
TZ = ZoneInfo("Asia/Bangkok")
BUSINESS_DAY_CUTOFF = timedelta(hours=6)

ServedChoice = Literal["model", "baseline"]


@dataclass(frozen=True)
class ForecastResult:
    served: ServedChoice
    wape_model: float
    wape_baseline: float
    metrics: dict[str, float | int]
    baseline_metrics: dict[str, float | int]
    forecast_rows: list[tuple[str, date, float]]
    busy_rows: list[tuple[date, int]]


def previous_business_date(now: datetime) -> date:
    """Return the completed business date before `now` using the 06:00 Asia/Bangkok cut-off."""
    if now.tzinfo is None:
        raise ValueError("now must be timezone-aware")
    business_today = (now.astimezone(TZ) - BUSINESS_DAY_CUTOFF).date()
    return business_today - timedelta(days=1)


def choose_served(model_wape: float, baseline_wape: float) -> ServedChoice:
    """Serve the model only when its holdout WAPE is strictly lower than the baseline (R12)."""
    return "model" if model_wape < baseline_wape else "baseline"


def _aligned(frame: pd.DataFrame) -> pd.DataFrame:
    return frame.sort_values(["inventory_item_id", "for_date"]).reset_index(drop=True)


def _format_error(exc: Exception) -> str:
    return f"{type(exc).__name__}: {exc}"[: run_store.ERROR_MAX_CHARS]


def compute_forecast(
    tables: dict[str, pd.DataFrame],
    calendar: pd.DataFrame,
    run_date: date,
) -> ForecastResult:
    """Backtest model vs baseline on the 28-day holdout, then forecast 7 days + busy levels."""
    period_start = run_date - timedelta(days=HISTORY_DAYS - 1)
    train_end = run_date - timedelta(days=HOLDOUT_DAYS)
    holdout_dates = [train_end + timedelta(days=i) for i in range(1, HOLDOUT_DAYS + 1)]
    horizon_dates = [run_date + timedelta(days=i) for i in range(1, HORIZON_DAYS + 1)]

    usage = daily_usage(tables, period_start, run_date)
    lines = daily_lines(tables, period_start, run_date)

    actual = _aligned(usage[usage["for_date"].isin(holdout_dates)])
    model_holdout = _aligned(fit_predict(usage, calendar, train_end, holdout_dates))
    baseline_holdout = _aligned(seasonal_naive(usage, holdout_dates))
    keys = ["inventory_item_id", "for_date"]
    if not (
        actual[keys].equals(model_holdout[keys]) and actual[keys].equals(baseline_holdout[keys])
    ):
        raise ValueError("actual, model and baseline do not cover the same item x date rows")

    wape_model = wape(actual["qty"], model_holdout["qty"])
    wape_baseline = wape(actual["qty"], baseline_holdout["qty"])
    served = choose_served(wape_model, wape_baseline)

    if served == "model":
        forecast_frame = _aligned(fit_predict(usage, calendar, run_date, horizon_dates))
        lines_forecast = _aligned(fit_predict(lines, calendar, run_date, horizon_dates))
    else:
        forecast_frame = _aligned(seasonal_naive(usage, horizon_dates))
        lines_forecast = _aligned(seasonal_naive(lines, horizon_dates))

    lines_history = (
        lines[lines["for_date"] <= run_date]
        .sort_values("for_date")
        .tail(BUSY_HISTORY_DAYS)["qty"]
        .tolist()
    )
    predicted_lines = lines_forecast.sort_values("for_date")["qty"].tolist()
    levels = busy_levels(lines_history, predicted_lines)

    forecast_rows = [
        (str(row.inventory_item_id), row.for_date, max(0.0, round(float(row.qty), 3)))
        for row in forecast_frame.itertuples(index=False)
    ]
    busy_rows = list(zip(horizon_dates, levels, strict=True))
    return ForecastResult(
        served=served,
        wape_model=wape_model,
        wape_baseline=wape_baseline,
        metrics={"wape": round(wape_model, 6), "holdout_days": HOLDOUT_DAYS},
        baseline_metrics={"wape": round(wape_baseline, 6), "holdout_days": HOLDOUT_DAYS},
        forecast_rows=forecast_rows,
        busy_rows=busy_rows,
    )


def _compute(dsn: str, period_start: date, run_date: date) -> ForecastResult:
    tables = PostgresSource(dsn).load_tables(period_start, run_date)
    calendar = load_calendar(period_start, run_date + timedelta(days=HORIZON_DAYS))
    return compute_forecast(tables, calendar, run_date)


def run_forecast(dsn: str, run_date: date) -> int:
    """Execute one forecast job run with separate start, commit and failure transactions."""
    period_start = run_date - timedelta(days=HISTORY_DAYS - 1)
    period_end = run_date

    try:
        with run_store.connect_write(dsn) as conn:
            with conn.transaction():
                run_store.mark_stale(conn, MODEL_NAME)
                if run_store.running_recent(conn, MODEL_NAME):
                    print(
                        f"{MODEL_NAME} run {run_date.isoformat()}"
                        " · busy · another run is in progress",
                        file=sys.stderr,
                    )
                    return 1
                if run_store.has_succeeded(conn, MODEL_NAME, run_date):
                    print(f"{MODEL_NAME} run {run_date.isoformat()} · skipped · already succeeded")
                    return 0
                run_id = run_store.start_run(
                    conn, MODEL_NAME, run_date, VERSION, period_start, period_end
                )
    except Exception as exc:
        print(
            f"{MODEL_NAME} run {run_date.isoformat()} · failed · {_format_error(exc)}",
            file=sys.stderr,
        )
        return 1

    try:
        result = _compute(dsn, period_start, run_date)
        with run_store.connect_write(dsn) as conn:
            with conn.transaction():
                run_store.insert_forecast(conn, run_id, result.forecast_rows)
                run_store.insert_busy(conn, run_id, result.busy_rows)
                run_store.finish_run(
                    conn,
                    run_id,
                    result.served,
                    result.metrics,
                    result.baseline_metrics,
                )
    except Exception as exc:
        error_text = _format_error(exc)
        print(f"{MODEL_NAME} run {run_date.isoformat()} · failed · {error_text}", file=sys.stderr)
        try:
            with run_store.connect_write(dsn) as conn:
                with conn.transaction():
                    updated = run_store.fail_run(conn, run_id, error_text)
            if updated == 0:
                print(
                    f"{MODEL_NAME} run {run_date.isoformat()} · note"
                    f" · run {run_id} already finalized",
                    file=sys.stderr,
                )
        except Exception as fail_exc:
            print(
                f"{MODEL_NAME} run {run_date.isoformat()} · fail_run error"
                f" · {_format_error(fail_exc)}",
                file=sys.stderr,
            )
        return 1

    print(
        f"{MODEL_NAME} run {run_date.isoformat()} · succeeded"
        f" · served={result.served}"
        f" · wape model={result.wape_model:.4f} baseline={result.wape_baseline:.4f}"
        f" · {len(result.forecast_rows)} forecast rows"
        f" · {len(result.busy_rows)} busy rows"
    )
    return 0


def _build_parser() -> argparse.ArgumentParser:
    parser = argparse.ArgumentParser(description="Run daily ML batch jobs")
    parser.add_argument("--model", required=True, choices=(MODEL_NAME,))
    parser.add_argument("--run-date", type=date.fromisoformat, default=None)
    return parser


def main(argv: list[str] | None = None) -> int:
    args = _build_parser().parse_args(argv)
    dsn = os.environ.get("DATABASE_URL", "").strip()
    if not dsn:
        print("daily: DATABASE_URL is not set", file=sys.stderr)
        return 2
    run_date = (
        args.run_date if args.run_date is not None else previous_business_date(datetime.now(TZ))
    )
    return run_forecast(dsn, run_date)


if __name__ == "__main__":
    raise SystemExit(main())
