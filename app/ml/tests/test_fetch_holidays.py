import importlib.util
import json
import urllib.error
from pathlib import Path

import pytest

SCRIPT = Path(__file__).resolve().parent.parent / "calendar" / "fetch_holidays.py"


@pytest.fixture(scope="module")
def fetch_holidays():
    spec = importlib.util.spec_from_file_location("fetch_holidays", SCRIPT)
    module = importlib.util.module_from_spec(spec)
    spec.loader.exec_module(module)
    return module


def _holiday(slug, start, end, ban=False):
    return {
        "title": slug.title(),
        "start_date": start,
        "end_date": end,
        "type": "holiday_no_alc" if ban else "holiday",
        "alcohol_ban": ban,
        "details": "dropped",
        "slug": slug,
    }


def test_multi_day_holiday_is_expanded_and_sorted(fetch_holidays):
    payload = {
        "year": 2026,
        "count": 2,
        "holidays": [
            _holiday("songkran", "2026-04-13", "2026-04-15"),
            _holiday("labour-day", "2026-04-14", "2026-04-14", ban=True),
        ],
    }
    rows = fetch_holidays.to_rows(payload)
    assert [(r["date"], r["slug"]) for r in rows] == [
        ("2026-04-13", "songkran"),
        ("2026-04-14", "labour-day"),
        ("2026-04-14", "songkran"),
        ("2026-04-15", "songkran"),
    ]
    assert rows[1]["alcohol_ban"] == "true"
    assert rows[0]["alcohol_ban"] == "false"
    assert set(rows[0]) == {"date", "title", "type", "alcohol_ban", "slug"}


def test_missing_field_raises_key_error(fetch_holidays):
    holiday = _holiday("x", "2026-01-01", "2026-01-01")
    del holiday["slug"]
    with pytest.raises(KeyError):
        fetch_holidays.to_rows({"holidays": [holiday]})


def test_write_csv_format(fetch_holidays, tmp_path):
    rows = fetch_holidays.to_rows({"holidays": [_holiday("a", "2026-01-01", "2026-01-01")]})
    out = tmp_path / "x.csv"
    fetch_holidays.write_csv(rows, out)
    raw = out.read_bytes()
    assert b"\r" not in raw
    assert raw.decode("utf-8").splitlines()[0] == "date,title,type,alcohol_ban,slug"


def test_http_error_exits_non_zero_and_prints(fetch_holidays, monkeypatch, capsys):
    def boom(year):
        raise urllib.error.URLError("no network")

    monkeypatch.setattr(fetch_holidays, "fetch", boom)
    assert fetch_holidays.main(["fetch_holidays.py", "2026"]) == 1
    assert "no network" in capsys.readouterr().err


def test_json_error_exits_non_zero(fetch_holidays, monkeypatch, capsys):
    def bad(year):
        raise json.JSONDecodeError("bad json", "", 0)

    monkeypatch.setattr(fetch_holidays, "fetch", bad)
    assert fetch_holidays.main(["fetch_holidays.py", "2026"]) == 1
    assert "bad json" in capsys.readouterr().err
