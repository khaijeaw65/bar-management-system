"""Baselines the model has to beat (R12)."""

from datetime import date, timedelta

import pandas as pd


def seasonal_naive(usage: pd.DataFrame, dates: list[date]) -> pd.DataFrame:
    """Forecast = actual usage of the same item on the same weekday last week (d - 7 days)."""
    first = usage["for_date"].min()
    lookup = usage.set_index(["inventory_item_id", "for_date"])["qty"]
    items = usage["inventory_item_id"].unique()
    rows = []
    for day in dates:
        source = day - timedelta(days=7)
        if source < first:
            raise ValueError(f"no usage history for {source} (needed to forecast {day})")
        for item in items:
            rows.append(
                {"inventory_item_id": item, "for_date": day, "qty": float(lookup[(item, source)])}
            )
    return pd.DataFrame(rows, columns=["inventory_item_id", "for_date", "qty"])
