from datetime import date, timedelta

import numpy as np
import pandas as pd
import pytest

from models.forecast import FEATURES, fit_predict

FIRST = date(2026, 6, 1)
DAYS = 90
TRAIN_END = FIRST + timedelta(days=DAYS - 4)
PREDICT = [FIRST + timedelta(days=DAYS - 3 + i) for i in range(3)]


def _usage() -> pd.DataFrame:
    rng = np.random.default_rng(0)
    rows = []
    for item, level in (("a", 100.0), ("b", 20.0), ("c", 5.0)):
        for i in range(DAYS):
            day = FIRST + timedelta(days=i)
            weekend = 1.8 if day.weekday() in (4, 5) else 1.0
            rows.append((item, day, float(rng.poisson(level * weekend))))
    return pd.DataFrame(rows, columns=["inventory_item_id", "for_date", "qty"])


def _calendar() -> pd.DataFrame:
    days = [FIRST + timedelta(days=i) for i in range(DAYS)]
    return pd.DataFrame(
        {
            "date": days,
            "is_holiday": [d.day == 10 for d in days],
            "alcohol_ban": [d.day == 10 for d in days],
            "is_payday_window": [d.day >= 25 or d.day <= 2 for d in days],
        }
    )


def test_shape_and_non_negative():
    out = fit_predict(_usage(), _calendar(), TRAIN_END, PREDICT)
    assert list(out.columns) == ["inventory_item_id", "for_date", "qty"]
    assert len(out) == 3 * len(PREDICT)
    assert set(out["for_date"]) == set(PREDICT)
    assert (out["qty"] >= 0).all()


def test_two_runs_are_identical():
    first = fit_predict(_usage(), _calendar(), TRAIN_END, PREDICT)
    second = fit_predict(_usage(), _calendar(), TRAIN_END, PREDICT)
    assert first.equals(second)


def test_predict_day_actuals_are_not_a_feature_of_their_own_row():
    usage = _usage()
    changed = usage.copy()
    changed.loc[changed["for_date"].isin(PREDICT), "qty"] += 1000.0
    base = fit_predict(usage, _calendar(), TRAIN_END, PREDICT)
    other = fit_predict(changed, _calendar(), TRAIN_END, PREDICT)
    assert base.equals(other)


def test_only_the_listed_features_are_used():
    assert FEATURES == [
        "item",
        "weekday",
        "is_payday_window",
        "is_holiday",
        "alcohol_ban",
        "lag_7",
        "lag_14",
        "lag_28",
        "lag_mean",
    ]


def test_short_history_raises_instead_of_guessing():
    with pytest.raises(ValueError):
        fit_predict(_usage(), _calendar(), TRAIN_END, [FIRST + timedelta(days=10)])
