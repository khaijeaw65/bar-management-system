"""Table source backed by Postgres, read-only: the frames daily_usage needs (ml-insight R6, R18)."""

from datetime import date, datetime, time, timedelta
from zoneinfo import ZoneInfo

import pandas as pd
import psycopg

TZ = ZoneInfo("Asia/Bangkok")
BUSINESS_DAY_CUTOFF = time(6, 0)  # venue.business_day_cutoff default, as in sources/usage.py

# uuid / enum columns are cast to text so ids come back as str, like the synthetic frames
QUERIES = {
    "inventory_item": (
        "SELECT id::text AS id, name, unit::text AS unit FROM inventory_item ORDER BY id"
    ),
    "menu_variant_ingredient": (
        "SELECT menu_item_variant_id::text AS menu_item_variant_id,"
        " inventory_item_id::text AS inventory_item_id, quantity_used"
        " FROM menu_variant_ingredient ORDER BY id"
    ),
    "order_item": (
        "SELECT id::text AS id, menu_item_variant_id::text AS menu_item_variant_id, quantity,"
        " cancel_kind::text AS cancel_kind, created_at"
        " FROM order_item WHERE created_at >= %(start)s AND created_at < %(end)s"
        " ORDER BY created_at, id"
    ),
}


class PostgresSource:
    def __init__(self, dsn: str) -> None:
        self.dsn = dsn

    def load_tables(self, start: date, end: date) -> dict[str, pd.DataFrame]:
        """Frames for order lines whose business date is in [start, end]."""
        window = {
            "start": datetime.combine(start, BUSINESS_DAY_CUTOFF, TZ),
            "end": datetime.combine(end + timedelta(days=1), BUSINESS_DAY_CUTOFF, TZ),
        }
        with psycopg.connect(self.dsn) as connection:
            connection.read_only = True  # the job reads app tables; it never writes them
            with connection.cursor() as cursor:
                frames = {name: _fetch(cursor, sql, window) for name, sql in QUERIES.items()}
        frames["menu_variant_ingredient"]["quantity_used"] = frames["menu_variant_ingredient"][
            "quantity_used"
        ].astype(float)
        frames["order_item"]["created_at"] = pd.to_datetime(
            frames["order_item"]["created_at"], utc=True
        ).dt.tz_convert(TZ.key)
        return frames


def _fetch(cursor: psycopg.Cursor, sql: str, params: dict[str, datetime]) -> pd.DataFrame:
    cursor.execute(sql, params)
    columns = [column.name for column in cursor.description]
    return pd.DataFrame(cursor.fetchall(), columns=columns)
