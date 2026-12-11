from datetime import date

import pandas as pd

from sources.usage import LINES_ITEM_ID, daily_lines

START, END = date(2026, 7, 3), date(2026, 7, 5)


def _tables():
    def at(text: str) -> pd.Timestamp:
        return pd.Timestamp(text, tz="Asia/Bangkok")

    lines = pd.DataFrame(
        {
            "menu_item_variant_id": ["v1", "v1", "v1", "v2", "v2", "v1"],
            "quantity": [5, 3, 2, 4, 2, 1],
            "cancel_kind": [None, "comp", "void", None, None, None],
            "created_at": [
                at("2026-07-03 20:00"),  # sold (qty=5 -> counts as 1 line), 07-03
                at("2026-07-03 21:00"),  # comp (qty=3 -> counts as 1 line), 07-03
                at("2026-07-03 22:00"),  # void -> excluded
                at("2026-07-04 01:30"),  # after midnight -> business date 07-03
                at("2026-07-04 19:00"),  # sold -> 07-04
                at("2026-07-02 20:00"),  # before window -> dropped
            ],
        }
    )
    return {"order_item": lines}


def test_daily_lines_counts_rows_not_quantity_with_comp_void_and_cutoff():
    frame = daily_lines(_tables(), START, END)
    by_date = frame.set_index("for_date")["qty"]
    # 07-03: sold (20:00) + comp (21:00) + 01:30 line = 3 rows; void excluded
    assert by_date[date(2026, 7, 3)] == 3.0
    # 07-04: 19:00 line = 1 row (quantity=2 does not inflate row count)
    assert by_date[date(2026, 7, 4)] == 1.0
    # 07-05: zero-filled
    assert by_date[date(2026, 7, 5)] == 0.0


def test_daily_lines_returns_usage_shaped_frame():
    frame = daily_lines(_tables(), START, END)
    assert list(frame.columns) == ["inventory_item_id", "for_date", "qty"]
    assert len(frame) == 3
    assert frame["inventory_item_id"].tolist() == [LINES_ITEM_ID] * 3
    assert frame["for_date"].tolist() == [date(2026, 7, 3), date(2026, 7, 4), date(2026, 7, 5)]
    assert all(type(day) is date for day in frame["for_date"])
    assert frame["qty"].dtype == float


def test_daily_lines_handles_all_void_or_empty_order_items():
    empty = {
        "order_item": pd.DataFrame(
            {
                "menu_item_variant_id": pd.Series(dtype=str),
                "quantity": pd.Series(dtype=int),
                "cancel_kind": pd.Series(dtype=object),
                "created_at": pd.Series(dtype="datetime64[ns, Asia/Bangkok]"),
            }
        )
    }
    frame = daily_lines(empty, START, END)
    assert len(frame) == 3
    assert frame["qty"].tolist() == [0.0, 0.0, 0.0]
