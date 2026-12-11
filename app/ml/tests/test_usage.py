from datetime import date

import pandas as pd

from generator import generate
from sources.calendar import load_calendar
from sources.synthetic import SyntheticSource
from sources.usage import daily_usage

START, END = date(2026, 7, 3), date(2026, 7, 5)


def _tables():
    inventory = pd.DataFrame({"id": ["vodka", "lime"]})
    ingredients = pd.DataFrame(
        {
            "menu_item_variant_id": ["v1", "v1", "v2"],
            "inventory_item_id": ["vodka", "lime", "vodka"],
            "quantity_used": [45.0, 1.0, 30.0],
        }
    )

    def at(text):
        return pd.Timestamp(text, tz="Asia/Bangkok")

    lines = pd.DataFrame(
        {
            "menu_item_variant_id": ["v1", "v1", "v1", "v2", "v2", "v1"],
            "quantity": [2, 1, 1, 3, 1, 1],
            "cancel_kind": [None, "comp", "void", None, None, None],
            "created_at": [
                at("2026-07-03 20:00"),  # sold, 07-03
                at("2026-07-03 21:00"),  # comp, counts, 07-03
                at("2026-07-03 22:00"),  # void, excluded
                at("2026-07-04 01:30"),  # after midnight -> business date 07-03
                at("2026-07-04 19:00"),  # 07-04
                at("2026-07-02 20:00"),  # before the window, dropped
            ],
        }
    )
    return {
        "inventory_item": inventory,
        "menu_variant_ingredient": ingredients,
        "order_item": lines,
    }


def test_usage_counts_sold_and_comp_but_not_void_with_06h_cutoff():
    usage = daily_usage(_tables(), START, END).set_index(["inventory_item_id", "for_date"])["qty"]
    # 07-03 vodka: (2 + 1 comp) * 45 + 3 * 30 (the 01:30 line)
    assert usage[("vodka", date(2026, 7, 3))] == 225.0
    assert usage[("lime", date(2026, 7, 3))] == 3.0
    # 07-04 vodka: 1 * 30
    assert usage[("vodka", date(2026, 7, 4))] == 30.0
    assert usage[("lime", date(2026, 7, 4))] == 0.0


def test_zero_filled_grid_and_column_types():
    usage = daily_usage(_tables(), START, END)
    assert list(usage.columns) == ["inventory_item_id", "for_date", "qty"]
    assert len(usage) == 2 * 3
    assert usage[usage["for_date"] == date(2026, 7, 5)]["qty"].eq(0.0).all()
    assert usage["qty"].dtype == float
    assert all(isinstance(d, date) for d in usage["for_date"])
    assert usage["inventory_item_id"].map(type).eq(str).all()


def test_synthetic_source_matches_the_generator():
    start, end = date(2026, 6, 4), date(2026, 6, 14)
    from_source = SyntheticSource(42).load_tables(start, end)
    direct = generate(42, start, end, load_calendar(start, end))
    assert list(from_source) == list(direct)
    assert from_source["order_item"].equals(direct["order_item"])
    usage = daily_usage(from_source, start, end)
    assert len(usage) == len(from_source["inventory_item"]) * 11
    assert usage["qty"].sum() > 0
