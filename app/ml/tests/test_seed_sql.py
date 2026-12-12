"""AC 10-11: seed SQL rendering and file layout."""

import re
from datetime import date, datetime
from decimal import Decimal

import numpy as np
import pandas as pd
import pytest

from generator import generate
from generator.seed_sql import NOT_MIGRATED, ROWS_PER_INSERT, main, parse_args, render_value, to_sql
from generator.synth import DEMO_END, DEMO_START
from sources.calendar import load_calendar

START, END = date(2026, 6, 4), date(2026, 6, 10)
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
def tables():
    return generate(42, START, END, load_calendar(START, END))


@pytest.fixture(scope="module")
def sql(tables):
    return to_sql(tables)


@pytest.mark.parametrize("value", [None, float("nan"), np.nan, pd.NaT, np.float64("nan")])
def test_missing_values_render_null(value):
    assert render_value(value) == "NULL"


@pytest.mark.parametrize(
    ("value", "expected"),
    [
        (True, "TRUE"),
        (False, "FALSE"),
        (np.bool_(True), "TRUE"),
        (np.bool_(False), "FALSE"),
        (3, "3"),
        (np.int64(7), "7"),
        (np.int16(-2), "-2"),
        (1.5, "1.5"),
        (np.float64(0.1), "0.1"),
        (150.0, "150.0"),
        ("Gin Tonic", "'Gin Tonic'"),
        ("O'Brien", "'O''Brien'"),
        (date(2026, 6, 4), "'2026-06-04'"),
        (pd.Timestamp("2026-06-04 18:01", tz="Asia/Bangkok"), "'2026-06-04T18:01:00+07:00'"),
    ],
)
def test_values_render_as_sql_literals(value, expected):
    assert render_value(value) == expected


@pytest.mark.parametrize(
    "value",
    [datetime(2026, 6, 4, 18, 1), pd.Timestamp("2026-06-04 18:01"), Decimal("1.5"), [1], object()],
)
def test_naive_timestamps_and_unknown_types_are_refused(value):
    with pytest.raises(TypeError):
        render_value(value)


def test_file_starts_with_the_guard_naming_every_target_table(sql):
    guard = sql.split("$$;\n", 1)[0]
    assert sql.startswith("DO $$\n")
    assert "RAISE EXCEPTION 'demo seed: % is not empty', target;" in guard
    assert re.search(r"ARRAY\[(.*?)\]", guard).group(1) == ", ".join(f"'{t}'" for t in TABLE_ORDER)
    assert "INSERT INTO" not in guard


def test_inserts_follow_the_table_order_in_chunks_of_at_most_1000_rows(sql, tables):
    statements = re.findall(r"INSERT INTO (\w+) \((.*?)\) VALUES\n(.*?);\n", sql, re.S)
    assert [name for name, _, _ in statements] == sorted(
        [name for name, _, _ in statements], key=TABLE_ORDER.index
    )
    for table in TABLE_ORDER:
        mine = [(columns, body) for name, columns, body in statements if name == table]
        skipped = NOT_MIGRATED.get(table, set())
        expected_columns = [c for c in tables[table].columns if c not in skipped]
        assert {columns for columns, _ in mine} == {", ".join(expected_columns)}, table
        sizes = [len(body.split("),\n(")) for _, body in mine]
        assert all(size <= ROWS_PER_INSERT for size in sizes), table
        assert sum(sizes) == len(tables[table]), table
    assert len([1 for name, _, _ in statements if name == "order_item"]) >= 2


def test_not_migrated_columns_are_left_out(sql):
    assert "is_alcohol" not in sql


def test_cli_defaults_are_the_demo_window_and_seed_42():
    args = parse_args(["--out", "x.sql"])
    assert (args.seed, args.start, args.end) == (42, DEMO_START, DEMO_END)


def test_same_arguments_give_a_byte_identical_utf8_file(tmp_path, capsys):
    window = ["--start", "2026-06-04", "--end", "2026-06-10"]
    first, second = tmp_path / "a.sql", tmp_path / "b.sql"
    assert main(["--out", str(first), *window]) == 0
    assert main(["--out", str(second), *window]) == 0
    assert first.read_bytes() == second.read_bytes()
    first.read_bytes().decode("utf-8")
    assert "wrote" in capsys.readouterr().out
