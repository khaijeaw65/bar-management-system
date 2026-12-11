"""AC 4: generated frames match docs/schema.sql (parsed, not copied)."""

import re
from datetime import date
from pathlib import Path

import pytest

from generator import generate
from sources.calendar import load_calendar

SCHEMA = Path(__file__).resolve().parents[3] / "docs" / "schema.sql"
START, END = date(2026, 6, 4), date(2026, 6, 20)
# every required column is generated since BRIEF-092 (order parent chain)
ALLOWED_MISSING: dict[str, set[str]] = {}
NOT_GENERATED_FKS = {
    "created_by",
    "updated_by",
    "cancelled_by",
    "approved_by",
    "default_supplier_id",
    "bottle_keep_id",
    "customer_id",
    "guest_session_id",
    "issue_reported_by",
}


def parse_schema() -> dict[str, dict[str, dict]]:
    text = SCHEMA.read_text(encoding="utf-8")
    tables: dict[str, dict[str, dict]] = {}
    for match in re.finditer(r"CREATE TABLE (\w+) \((.*?)\n\);", text, re.S):
        columns: dict[str, dict] = {}
        for line in match.group(2).splitlines():
            line = line.split("--")[0].rstrip()
            column = re.match(r"  ([a-z_0-9]+) (.*)", line)
            if not column or column.group(1) in {"constraint", "unique", "primary", "check"}:
                continue
            definition = column.group(2)
            parent = re.search(r"REFERENCES (\w+)\(id\)", definition)
            columns[column.group(1)] = {
                "required": "NOT NULL" in definition
                and "DEFAULT" not in definition
                and "PRIMARY KEY" not in definition,
                "parent": parent.group(1) if parent else None,
            }
        tables[match.group(1)] = columns
    return tables


@pytest.fixture(scope="module")
def schema():
    return parse_schema()


@pytest.fixture(scope="module")
def tables():
    return generate(42, START, END, load_calendar(START, END))


def test_parser_reads_the_schema(schema):
    assert schema["order_item"]["quantity"]["required"] is False  # has a DEFAULT
    assert schema["order_item"]["line_no"]["required"] is True
    assert schema["order_item"]["ticket_id"]["parent"] == "order_ticket"
    assert schema["inventory_item"]["auto_86_enabled"]["required"] is True


def test_columns_exist_and_required_columns_are_present_and_filled(tables, schema):
    for name, frame in tables.items():
        declared = schema[name]
        assert set(frame.columns) <= set(declared), name
        required = {c for c, meta in declared.items() if meta["required"]}
        required -= ALLOWED_MISSING.get(name, set())
        assert required <= set(frame.columns), (name, required - set(frame.columns))
        for column in required:
            assert frame[column].notna().all(), (name, column)


def test_fks_point_at_generated_parents_or_are_absent(tables, schema):
    for name, frame in tables.items():
        for column, meta in schema[name].items():
            if meta["parent"] is None:
                continue
            if meta["parent"] in tables:
                assert column in frame.columns, (name, column)
                assert frame[column].isin(tables[meta["parent"]]["id"]).all(), (name, column)
            elif column in NOT_GENERATED_FKS:
                assert column not in frame.columns, (name, column)


def test_inventory_units_and_ids(tables):
    inventory = tables["inventory_item"]
    assert set(inventory["unit"]) == {"ml", "piece", "portion"}
    uuid_pattern = r"^[0-9a-f]{8}-[0-9a-f]{4}-4[0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$"
    for frame in tables.values():
        assert frame["id"].str.match(uuid_pattern).all()
        assert frame["id"].is_unique


def test_cancel_kind_is_null_exactly_when_cancelled_at_is_null(tables):
    lines = tables["order_item"]
    assert (lines["cancel_kind"].isna() == lines["cancelled_at"].isna()).all()
    assert set(lines["cancel_kind"].dropna()) <= {"void", "comp"}
    assert lines["cancel_kind"].notna().any()


def test_fks_to_ungenerated_parents_are_never_in_a_frame(tables):
    for name, frame in tables.items():
        assert not (NOT_GENERATED_FKS & set(frame.columns)), name
