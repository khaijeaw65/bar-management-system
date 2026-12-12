"""LightGBM forecast of daily usage per inventory item (one model across all items)."""

from collections.abc import Sequence
from datetime import date

import lightgbm as lgb
import numpy as np
import pandas as pd

LAGS = (7, 14, 21, 28)
FEATURES = [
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
PARAMS = {
    "objective": "regression",
    "n_estimators": 400,
    "learning_rate": 0.05,
    "num_leaves": 31,
    "min_child_samples": 10,
    "random_state": 42,
    "n_jobs": 1,
    "deterministic": True,
    "force_row_wise": True,
    "verbose": -1,
}


def _features(
    frame: pd.DataFrame, usage: pd.DataFrame, calendar: pd.DataFrame, categories: list[str]
) -> pd.DataFrame:
    """Feature rows for the (item, date) pairs in `frame`; lags are read from `usage`."""
    stamps = pd.to_datetime(frame["for_date"])
    lookup = usage.assign(stamp=pd.to_datetime(usage["for_date"])).set_index(
        ["inventory_item_id", "stamp"]
    )["qty"]
    flags = calendar.set_index("date")
    missing = sorted(set(frame["for_date"]) - set(flags.index))
    if missing:
        raise ValueError(f"calendar does not cover {missing[0]}")

    out = pd.DataFrame(index=frame.index)
    out["item"] = pd.Categorical(frame["inventory_item_id"], categories=categories)
    out["weekday"] = stamps.dt.day_of_week
    for column in ("is_payday_window", "is_holiday", "alcohol_ban"):
        out[column] = frame["for_date"].map(flags[column]).astype(int)
    for lag in LAGS:
        keys = pd.MultiIndex.from_arrays(
            [frame["inventory_item_id"], stamps - pd.Timedelta(days=lag)]
        )
        out[f"lag_{lag}"] = lookup.reindex(keys).to_numpy()
    # lag_21 only feeds the mean; it is not a feature of its own
    out["lag_mean"] = out[[f"lag_{lag}" for lag in LAGS]].mean(axis=1, skipna=False)
    return out


def fit_predict(
    usage: pd.DataFrame, calendar: pd.DataFrame, train_end: date, predict_dates: list[date]
) -> pd.DataFrame:
    """Train on rows with for_date <= train_end, forecast every item x predict date.

    Lags of predict dates are read from `usage` (actual usage, holdout days included).
    Returns inventory_item_id, for_date, qty with qty >= 0.
    """
    train = usage[usage["for_date"] <= train_end]
    categories = sorted(train["inventory_item_id"].unique())
    x_train = _features(train, usage, calendar, categories)
    complete = x_train[FEATURES].notna().all(axis=1)
    model = lgb.LGBMRegressor(**PARAMS)
    model.fit(x_train.loc[complete, FEATURES], train.loc[complete, "qty"])

    target = pd.DataFrame(
        [(item, day) for item in categories for day in predict_dates],
        columns=["inventory_item_id", "for_date"],
    )
    x_target = _features(target, usage, calendar, categories)
    if x_target[FEATURES].isna().any().any():
        raise ValueError("usage history does not reach 28 days before every predict date")
    target["qty"] = np.clip(model.predict(x_target[FEATURES]), 0.0, None)
    return target


BUSY_QUANTILES = (0.2, 0.4, 0.6, 0.8)


def busy_levels(history: Sequence[float], predicted: Sequence[float]) -> list[int]:
    """Map predicted daily demand to 1-5 busy levels from historical quintiles."""
    if len(history) == 0:
        raise ValueError("history must not be empty")
    thresholds = np.quantile(history, BUSY_QUANTILES)
    return [
        1 + sum(1 for threshold in thresholds if threshold < float(value)) for value in predicted
    ]
