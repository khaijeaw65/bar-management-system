"""Daily stock usage per inventory item, in its base unit — the forecast target."""

from datetime import date

import pandas as pd

TZ = "Asia/Bangkok"
BUSINESS_DAY_CUTOFF = pd.Timedelta(hours=6)  # venue.business_day_cutoff default (schema.sql:47)
LINES_ITEM_ID = "__lines__"


def daily_usage(tables: dict[str, pd.DataFrame], start: date, end: date) -> pd.DataFrame:
    """inventory_item_id, for_date, qty — one row per item x business date in [start, end].

    Counts sold and comped lines; voided lines are excluded. A line belongs to the business date
    of (created_at in Asia/Bangkok - 6 h).
    """
    lines = tables["order_item"]
    lines = lines[lines["cancel_kind"].isna() | (lines["cancel_kind"] == "comp")]
    business_date = (lines["created_at"].dt.tz_convert(TZ) - BUSINESS_DAY_CUTOFF).dt.date
    lines = lines.assign(for_date=business_date)

    joined = lines.merge(tables["menu_variant_ingredient"], on="menu_item_variant_id")
    joined["qty"] = joined["quantity"] * joined["quantity_used"]
    used = joined.groupby(["inventory_item_id", "for_date"], as_index=False)["qty"].sum()

    days = [d.date() for d in pd.date_range(start, end, freq="D")]
    grid = pd.MultiIndex.from_product(
        [tables["inventory_item"]["id"], days], names=["inventory_item_id", "for_date"]
    )
    full = (
        used.set_index(["inventory_item_id", "for_date"])["qty"]
        .reindex(grid, fill_value=0.0)
        .astype(float)
        .reset_index()
    )
    return full.sort_values(["inventory_item_id", "for_date"]).reset_index(drop=True)


def daily_lines(tables: dict[str, pd.DataFrame], start: date, end: date) -> pd.DataFrame:
    """Usage-shaped daily count of order_item rows (not quantity) in [start, end].

    Counts sold and comped lines; voided lines are excluded. A line belongs to the business date
    of (created_at in Asia/Bangkok - 6 h).
    """
    lines = tables["order_item"]
    lines = lines[lines["cancel_kind"].isna() | (lines["cancel_kind"] == "comp")]
    days = [d.date() for d in pd.date_range(start, end, freq="D")]
    if lines.empty:
        counts = pd.Series(0.0, index=days, dtype=float)
    else:
        business_date = (lines["created_at"].dt.tz_convert(TZ) - BUSINESS_DAY_CUTOFF).dt.date
        counts = business_date.value_counts().reindex(days, fill_value=0.0).astype(float)
    return pd.DataFrame(
        {
            "inventory_item_id": [LINES_ITEM_ID] * len(days),
            "for_date": days,
            "qty": counts.to_numpy(dtype=float),
        }
    )
