"""AC 3, 11: pure helpers, CLI validation, and served=model vs served=baseline frame paths."""

from datetime import date, datetime, timedelta
from zoneinfo import ZoneInfo

import pandas as pd
import pytest

from jobs.daily import (
    BUSY_HISTORY_DAYS,
    HISTORY_DAYS,
    HORIZON_DAYS,
    choose_served,
    compute_forecast,
    main,
    previous_business_date,
)
from models.baselines import seasonal_naive
from models.forecast import busy_levels, fit_predict
from sources.calendar import load_calendar
from sources.synthetic import SyntheticSource
from sources.usage import daily_lines, daily_usage

TZ = ZoneInfo("Asia/Bangkok")
RUN_DATE = date(2026, 11, 30)
PERIOD_START = RUN_DATE - timedelta(days=HISTORY_DAYS - 1)
HORIZON = [RUN_DATE + timedelta(days=i) for i in range(1, HORIZON_DAYS + 1)]


def test_choose_served_requires_strictly_lower_model_wape():
    assert choose_served(0.19, 0.20) == "model"
    assert choose_served(0.20, 0.20) == "baseline"
    assert choose_served(0.25, 0.20) == "baseline"


def test_previous_business_date_applies_06h_bangkok_cutoff():
    evening = datetime(2026, 12, 11, 20, 0, tzinfo=TZ)
    pre_cutoff = datetime(2026, 12, 11, 5, 0, tzinfo=TZ)
    assert previous_business_date(evening) == date(2026, 12, 10)
    assert previous_business_date(pre_cutoff) == date(2026, 12, 9)


def test_previous_business_date_rejects_naive_datetime():
    with pytest.raises(ValueError):
        previous_business_date(datetime(2026, 12, 11, 20, 0))


def test_cli_rejects_unknown_model_with_exit_2():
    with pytest.raises(SystemExit) as exc_info:
        main(["--model", "anomaly"])
    assert exc_info.value.code == 2


def test_cli_returns_exit_2_when_database_url_missing(monkeypatch, capsys):
    monkeypatch.delenv("DATABASE_URL", raising=False)
    assert main(["--model", "forecast", "--run-date", "2026-11-30"]) == 2
    assert "DATABASE_URL" in capsys.readouterr().err


def _weekly_exact_tables(start: date, end: date) -> dict[str, pd.DataFrame]:
    """Deterministic weekly pattern so seasonal_naive has 0.0 holdout WAPE (beats any model)."""
    inventory = pd.DataFrame({"id": ["item-a", "item-b"], "name": ["A", "B"], "unit": ["ml", "ml"]})
    ingredients = pd.DataFrame(
        {
            "menu_item_variant_id": ["v-a", "v-b"],
            "inventory_item_id": ["item-a", "item-b"],
            "quantity_used": [10.0, 20.0],
        }
    )
    rows = []
    for offset in range((end - start).days + 1):
        day = start + timedelta(days=offset)
        weekday = day.weekday()
        # Different line counts per weekday so busy quintiles span 1..5 cleanly
        line_count = weekday + 1
        stamp = pd.Timestamp(datetime(day.year, day.month, day.day, 20, 0, tzinfo=TZ))
        for idx in range(line_count):
            variant = "v-a" if idx % 2 == 0 else "v-b"
            rows.append(
                {
                    "id": f"{day.isoformat()}-{idx}",
                    "menu_item_variant_id": variant,
                    "quantity": 1,
                    "cancel_kind": None,
                    "created_at": stamp,
                }
            )
    return {
        "inventory_item": inventory,
        "menu_variant_ingredient": ingredients,
        "order_item": pd.DataFrame(rows),
    }


def test_compute_forecast_uses_fit_predict_when_model_wins():
    tables = SyntheticSource(42).load_tables(PERIOD_START, RUN_DATE)
    calendar = load_calendar(PERIOD_START, HORIZON[-1])
    result = compute_forecast(tables, calendar, RUN_DATE)

    assert result.served == "model"
    assert result.wape_model < result.wape_baseline

    usage = daily_usage(tables, PERIOD_START, RUN_DATE)
    lines = daily_lines(tables, PERIOD_START, RUN_DATE)
    expected_usage = fit_predict(usage, calendar, RUN_DATE, HORIZON).sort_values(
        ["inventory_item_id", "for_date"]
    )
    expected_rows = [
        (str(row.inventory_item_id), row.for_date, max(0.0, round(float(row.qty), 3)))
        for row in expected_usage.itertuples(index=False)
    ]
    assert result.forecast_rows == expected_rows

    expected_lines = fit_predict(lines, calendar, RUN_DATE, HORIZON).sort_values("for_date")
    history = lines.sort_values("for_date").tail(BUSY_HISTORY_DAYS)["qty"].tolist()
    expected_busy = list(
        zip(HORIZON, busy_levels(history, expected_lines["qty"].tolist()), strict=True)
    )
    assert result.busy_rows == expected_busy


def test_compute_forecast_uses_seasonal_naive_when_baseline_wins():
    tables = _weekly_exact_tables(PERIOD_START, RUN_DATE)
    calendar = load_calendar(PERIOD_START, HORIZON[-1])
    result = compute_forecast(tables, calendar, RUN_DATE)

    assert result.served == "baseline"
    assert result.wape_baseline == 0.0
    assert result.wape_model >= result.wape_baseline

    usage = daily_usage(tables, PERIOD_START, RUN_DATE)
    lines = daily_lines(tables, PERIOD_START, RUN_DATE)
    expected_usage = seasonal_naive(usage, HORIZON).sort_values(["inventory_item_id", "for_date"])
    expected_rows = [
        (str(row.inventory_item_id), row.for_date, max(0.0, round(float(row.qty), 3)))
        for row in expected_usage.itertuples(index=False)
    ]
    assert result.forecast_rows == expected_rows

    expected_lines = seasonal_naive(lines, HORIZON).sort_values("for_date")
    history = lines.sort_values("for_date").tail(BUSY_HISTORY_DAYS)["qty"].tolist()
    expected_busy = list(
        zip(HORIZON, busy_levels(history, expected_lines["qty"].tolist()), strict=True)
    )
    assert result.busy_rows == expected_busy
