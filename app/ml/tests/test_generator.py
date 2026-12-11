from datetime import date

import pandas as pd
import pytest

from generator import generate
from sources.calendar import load_calendar

START, END = date(2026, 6, 4), date(2026, 6, 30)
TABLE_ORDER = [
    "menu_category",
    "inventory_item",
    "menu_item",
    "menu_item_variant",
    "menu_variant_ingredient",
    "table_seat",
    "visit",
    "order_record",
    "order_ticket",
    "order_item",
]


@pytest.fixture(scope="module")
def calendar():
    return load_calendar(START, END)


@pytest.fixture(scope="module")
def tables(calendar):
    return generate(42, START, END, calendar)


def test_tables_are_keyed_in_fk_parent_first_order(tables):
    assert list(tables) == TABLE_ORDER
    assert all(isinstance(frame, pd.DataFrame) and len(frame) > 0 for frame in tables.values())


def test_same_seed_gives_identical_frames(tables, calendar):
    again = generate(42, START, END, calendar)
    for name in TABLE_ORDER:
        assert tables[name].equals(again[name]), name


def test_different_seed_changes_order_items(tables, calendar):
    other = generate(7, START, END, calendar)
    assert not tables["order_item"].equals(other["order_item"])


def test_catalogue_stays_inside_the_brief_bounds(tables):
    inventory = tables["inventory_item"]
    assert 8 <= len(inventory) <= 15
    assert set(inventory["unit"]) == {"ml", "piece", "portion"}
    menu = tables["menu_item"]
    assert 8 <= len(menu) <= 20
    assert set(menu["item_type"]) == {"recipe"}
    assert set(menu["kitchen_tag"]) <= {"bar", "food"}
    assert menu["is_alcohol"].any()
    per_variant = tables["menu_variant_ingredient"].groupby("menu_item_variant_id").size()
    assert per_variant.between(1, 3).all()


def test_lines_fall_in_opening_hours_and_window(tables):
    created = tables["order_item"]["created_at"]
    assert str(created.dt.tz) == "Asia/Bangkok"
    business_day = (created - pd.Timedelta(hours=6)).dt.date
    assert business_day.min() >= START and business_day.max() <= END
    hours = created.dt.hour
    assert hours.isin([18, 19, 20, 21, 22, 23, 0, 1, 2]).all()


def test_calendar_must_cover_the_window(calendar):
    with pytest.raises(ValueError):
        generate(42, START, date(2026, 7, 5), calendar)


def test_alcohol_ban_day_cuts_alcohol_orders():
    cal = load_calendar(date(2026, 7, 20), date(2026, 8, 5))
    tables = generate(42, date(2026, 7, 20), date(2026, 8, 5), cal)
    lines = tables["order_item"]
    alcohol_names = set(tables["menu_item"].query("is_alcohol")["name"])
    day = (lines["created_at"] - pd.Timedelta(hours=6)).dt.date
    is_alcohol = lines["item_name_snapshot"].isin(alcohol_names)
    ban = day == date(2026, 7, 29)
    normal = day == date(2026, 7, 28)
    assert is_alcohol[ban].sum() < 0.6 * is_alcohol[normal].sum()
