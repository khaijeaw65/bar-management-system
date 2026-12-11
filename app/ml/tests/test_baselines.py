from datetime import date, timedelta

import pandas as pd
import pytest

from models.baselines import seasonal_naive


def _usage():
    days = [date(2026, 7, 1) + timedelta(days=i) for i in range(14)]
    rows = [
        {"inventory_item_id": item, "for_date": d, "qty": float(10 * (item == "b") + i)}
        for item in ("a", "b")
        for i, d in enumerate(days)
    ]
    return pd.DataFrame(rows)


def test_forecast_is_usage_seven_days_earlier():
    out = seasonal_naive(_usage(), [date(2026, 7, 10), date(2026, 7, 11)])
    assert list(out.columns) == ["inventory_item_id", "for_date", "qty"]
    assert len(out) == 4
    row = out[(out["inventory_item_id"] == "b") & (out["for_date"] == date(2026, 7, 10))]
    assert row["qty"].iloc[0] == 10 + 2  # item b on 07-03 (index 2)
    row = out[(out["inventory_item_id"] == "a") & (out["for_date"] == date(2026, 7, 11))]
    assert row["qty"].iloc[0] == 3  # item a on 07-04 (index 3)


def test_source_day_before_first_usage_raises():
    with pytest.raises(ValueError):
        seasonal_naive(_usage(), [date(2026, 7, 7)])
