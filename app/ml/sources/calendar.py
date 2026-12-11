"""Holiday + payday calendar from the per-year CSVs in app/ml/calendar/."""

from datetime import date
from pathlib import Path

import pandas as pd

CALENDAR_DIR = Path(__file__).resolve().parent.parent / "calendar"


def _is_payday_window(day: date) -> bool:
    return day.day >= 25 or day.day <= 2


def _load_year(year: int) -> pd.DataFrame:
    path = CALENDAR_DIR / f"th_holidays_{year}.csv"
    if not path.exists():
        raise FileNotFoundError(f"no holiday CSV for {year}: run calendar/fetch_holidays.py {year}")
    frame = pd.read_csv(path, dtype={"alcohol_ban": str})
    frame["date"] = pd.to_datetime(frame["date"]).dt.date
    unknown = set(frame["alcohol_ban"]) - {"true", "false"}
    if unknown:
        raise ValueError(f"{path.name}: alcohol_ban must be true or false, got {sorted(unknown)}")
    frame["alcohol_ban"] = frame["alcohol_ban"] == "true"
    return frame


def load_calendar(start: date, end: date) -> pd.DataFrame:
    """One row per date in [start, end]: date, is_holiday, alcohol_ban, is_payday_window."""
    holidays = pd.concat([_load_year(year) for year in range(start.year, end.year + 1)])
    per_day = holidays.groupby("date")["alcohol_ban"].any()
    days = [d.date() for d in pd.date_range(start, end, freq="D")]
    return pd.DataFrame(
        {
            "date": days,
            "is_holiday": [d in per_day.index for d in days],
            "alcohol_ban": [bool(per_day.get(d, False)) for d in days],
            "is_payday_window": [_is_payday_window(d) for d in days],
        }
    )
