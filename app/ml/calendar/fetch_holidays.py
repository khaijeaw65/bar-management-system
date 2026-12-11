"""Fetch one year of Thai holidays + alcohol-ban days into calendar/th_holidays_<year>.csv.

Manual, yearly (R17). Standard library only. Rows are written exactly as the API returns them.
"""

import csv
import json
import sys
import urllib.error
import urllib.request
from datetime import date, timedelta
from pathlib import Path

URL = "https://thailandformats.com/api/v1/holidays/{year}"
HEADER = ["date", "title", "type", "alcohol_ban", "slug"]


def to_rows(payload: dict) -> list[dict[str, str]]:
    """One CSV row per calendar date; multi-day holidays are expanded."""
    rows: list[dict[str, str]] = []
    for holiday in payload["holidays"]:
        day = date.fromisoformat(holiday["start_date"])
        end = date.fromisoformat(holiday["end_date"])
        while day <= end:
            rows.append(
                {
                    "date": day.isoformat(),
                    "title": holiday["title"],
                    "type": holiday["type"],
                    "alcohol_ban": "true" if holiday["alcohol_ban"] else "false",
                    "slug": holiday["slug"],
                }
            )
            day += timedelta(days=1)
    rows.sort(key=lambda row: (row["date"], row["slug"]))
    return rows


def fetch(year: int) -> dict:
    request = urllib.request.Request(
        URL.format(year=year), headers={"User-Agent": "bar-ml-fetch/1"}
    )
    with urllib.request.urlopen(request, timeout=30) as response:
        return json.load(response)


def write_csv(rows: list[dict[str, str]], path: Path) -> None:
    with path.open("w", encoding="utf-8", newline="") as handle:
        writer = csv.DictWriter(handle, fieldnames=HEADER, lineterminator="\n")
        writer.writeheader()
        writer.writerows(rows)


def main(argv: list[str]) -> int:
    if len(argv) != 2:
        print("usage: python calendar/fetch_holidays.py <year>", file=sys.stderr)
        return 2
    year = int(argv[1])
    try:
        payload = fetch(year)
        rows = to_rows(payload)
    except (urllib.error.URLError, json.JSONDecodeError, KeyError, ValueError) as error:
        print(f"fetch failed: {error!r}", file=sys.stderr)
        return 1
    out = Path(__file__).parent / f"th_holidays_{year}.csv"
    write_csv(rows, out)
    print(f"wrote {len(rows)} rows to {out}")
    return 0


if __name__ == "__main__":
    sys.exit(main(sys.argv))
