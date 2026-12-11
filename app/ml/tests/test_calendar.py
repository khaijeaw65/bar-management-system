import csv
from datetime import date
from pathlib import Path

import pytest

from sources.calendar import load_calendar

CSV_2026 = Path(__file__).resolve().parent.parent / "calendar" / "th_holidays_2026.csv"


def test_committed_csv_counts():
    with CSV_2026.open(encoding="utf-8", newline="") as handle:
        rows = list(csv.DictReader(handle))
    assert len(rows) == 23
    assert sum(r["alcohol_ban"] == "true" for r in rows) == 5
    assert [r for r in rows if r["date"] == "2026-07-29"][0]["slug"] == "asanha-bucha-day"
    assert [r for r in rows if r["date"] == "2026-07-29"][0]["alcohol_ban"] == "true"
    assert [r["date"] for r in rows] == sorted(r["date"] for r in rows)


def test_one_row_per_date_with_columns():
    cal = load_calendar(date(2026, 6, 20), date(2026, 7, 5))
    assert list(cal.columns) == ["date", "is_holiday", "alcohol_ban", "is_payday_window"]
    assert len(cal) == 16
    assert cal["date"].iloc[0] == date(2026, 6, 20)
    assert cal["date"].iloc[-1] == date(2026, 7, 5)


def test_payday_window_boundaries():
    cal = load_calendar(date(2026, 6, 20), date(2026, 7, 5)).set_index("date")
    assert not cal.loc[date(2026, 6, 24), "is_payday_window"]
    assert cal.loc[date(2026, 6, 25), "is_payday_window"]
    assert cal.loc[date(2026, 7, 2), "is_payday_window"]
    assert not cal.loc[date(2026, 7, 3), "is_payday_window"]


def test_holiday_and_alcohol_ban_flags():
    cal = load_calendar(date(2026, 7, 28), date(2026, 7, 31)).set_index("date")
    assert cal.loc[date(2026, 7, 29), "is_holiday"]
    assert cal.loc[date(2026, 7, 29), "alcohol_ban"]
    assert not cal.loc[date(2026, 7, 31), "is_holiday"]
    assert not cal.loc[date(2026, 7, 31), "alcohol_ban"]


def test_missing_year_raises():
    with pytest.raises(FileNotFoundError):
        load_calendar(date(2031, 1, 1), date(2031, 1, 5))


def test_unknown_alcohol_ban_value_raises(tmp_path, monkeypatch):
    import sources.calendar as module

    (tmp_path / "th_holidays_2040.csv").write_text(
        "date,title,type,alcohol_ban,slug\n2040-01-01,X,holiday,True,x\n", encoding="utf-8"
    )
    monkeypatch.setattr(module, "CALENDAR_DIR", tmp_path)
    with pytest.raises(ValueError):
        module.load_calendar(date(2040, 1, 1), date(2040, 1, 2))
