"""AC 13-14: PostgresSource on the seeded demo database (seed 42). Run: pytest -m db."""

import os
from datetime import date

import pandas as pd
import psycopg
import pytest

from generator import generate
from generator.seed_sql import NOT_MIGRATED
from generator.synth import DEMO_END, DEMO_START
from sources import postgres
from sources.calendar import load_calendar
from sources.postgres import PostgresSource
from sources.synthetic import SyntheticSource
from sources.usage import daily_usage

pytestmark = pytest.mark.db
ONE_DAY = date(2026, 6, 10)
CUTOFF = pd.Timedelta(hours=6)


@pytest.fixture(scope="module")
def dsn():
    value = os.environ.get("DATABASE_URL", "")
    if not value:
        pytest.fail("DATABASE_URL must point at the seeded demo database (seed 42): see README")
    return value


@pytest.fixture(scope="module")
def demo_tables():
    return generate(42, DEMO_START, DEMO_END, load_calendar(DEMO_START, DEMO_END))


def test_daily_usage_from_postgres_equals_the_generator(dsn):
    from_db = daily_usage(
        PostgresSource(dsn).load_tables(DEMO_START, DEMO_END), DEMO_START, DEMO_END
    )
    synthetic = SyntheticSource(42).load_tables(DEMO_START, DEMO_END)
    expected = daily_usage(synthetic, DEMO_START, DEMO_END)
    keys = ["inventory_item_id", "for_date"]
    assert from_db[keys].equals(expected[keys])
    assert (from_db["qty"] - expected["qty"]).abs().max() <= 1e-9


def test_every_seeded_column_exists_in_the_database(dsn, demo_tables):
    written = {
        (table, column)
        for table, frame in demo_tables.items()
        for column in frame.columns
        if column not in NOT_MIGRATED.get(table, set())
    }
    with psycopg.connect(dsn) as connection:
        rows = connection.execute(
            "SELECT table_name, column_name FROM information_schema.columns"
            " WHERE table_schema = 'public' AND table_name = ANY(%s)",
            [list(demo_tables)],
        ).fetchall()
    assert written - set(rows) == set()


def test_load_tables_returns_typed_frames_for_the_business_date_window(dsn, demo_tables):
    tables = PostgresSource(dsn).load_tables(ONE_DAY, ONE_DAY)
    assert list(tables["inventory_item"].columns) == ["id", "name", "unit"]
    assert list(tables["menu_variant_ingredient"].columns) == [
        "menu_item_variant_id",
        "inventory_item_id",
        "quantity_used",
    ]
    assert list(tables["order_item"].columns) == [
        "id",
        "menu_item_variant_id",
        "quantity",
        "cancel_kind",
        "created_at",
    ]
    lines = tables["order_item"]
    assert all(isinstance(value, str) for value in lines["id"])
    assert all(isinstance(value, str) for value in tables["inventory_item"]["id"])
    assert tables["menu_variant_ingredient"]["quantity_used"].dtype == float
    assert str(lines["created_at"].dt.tz) == "Asia/Bangkok"
    business_date = (lines["created_at"] - CUTOFF).dt.date
    assert set(business_date) == {ONE_DAY}
    generated = demo_tables["order_item"]
    on_day = (generated["created_at"] - CUTOFF).dt.date == ONE_DAY
    assert set(lines["id"]) == set(generated.loc[on_day, "id"])


def test_load_tables_reads_in_a_read_only_session(dsn, monkeypatch):
    opened = []
    connect = psycopg.connect

    def spy(*args, **kwargs):
        connection = connect(*args, **kwargs)
        opened.append(connection)
        return connection

    monkeypatch.setattr(postgres.psycopg, "connect", spy)
    PostgresSource(dsn).load_tables(ONE_DAY, ONE_DAY)
    assert [connection.read_only for connection in opened] == [True]
