"""Synthetic frames → seed SQL for a fresh demo database (ml-insight R18).

The file starts with a guard that stops the load when any target table already has a row, then
inserts the tables FK-parent-first. Same arguments → byte-identical file.
Run from app/ml:  python -m generator.seed_sql --out out/seed_demo.sql
"""

import argparse
from datetime import date, datetime
from pathlib import Path

import numpy as np
import pandas as pd

from generator.synth import DEMO_END, DEMO_START, generate
from sources.calendar import load_calendar

ROWS_PER_INSERT = 1000
# Generated, but no migration creates the column yet: compliance-lock (DR-044) is not migrated.
NOT_MIGRATED = {"menu_item": {"is_alcohol"}}


def render_value(value: object) -> str:
    """One SQL literal. Order matters: bool is an int, and datetime / Timestamp are dates."""
    if value is None or (pd.api.types.is_scalar(value) and pd.isna(value)):
        return "NULL"
    if isinstance(value, bool | np.bool_):
        return "TRUE" if value else "FALSE"
    if isinstance(value, int | np.integer):
        return str(int(value))
    if isinstance(value, float | np.floating):
        return repr(float(value))
    if isinstance(value, datetime):
        if value.tzinfo is None:
            raise TypeError(f"naive datetime {value!r}: seed timestamps must carry a time zone")
        return f"'{value.isoformat()}'"
    if isinstance(value, str):
        return "'" + value.replace("'", "''") + "'"
    if isinstance(value, date):
        return f"'{value.isoformat()}'"
    raise TypeError(f"no SQL literal for {type(value).__name__}: {value!r}")


def to_sql(tables: dict[str, pd.DataFrame]) -> str:
    """Guard block, then one INSERT per ROWS_PER_INSERT rows, tables in the given order."""
    statements = [_guard(list(tables))]
    for table, frame in tables.items():
        statements.extend(_inserts(table, frame))
    return "\n".join(statements)


def _guard(tables: list[str]) -> str:
    names = ", ".join(f"'{table}'" for table in tables)
    return (
        "DO $$\n"
        "DECLARE\n"
        "  target text;\n"
        "  has_row boolean;\n"
        "BEGIN\n"
        f"  FOREACH target IN ARRAY ARRAY[{names}] LOOP\n"
        "    EXECUTE format('SELECT EXISTS (SELECT 1 FROM %I)', target) INTO has_row;\n"
        "    IF has_row THEN\n"
        "      RAISE EXCEPTION 'demo seed: % is not empty', target;\n"
        "    END IF;\n"
        "  END LOOP;\n"
        "END\n"
        "$$;\n"
    )


def _inserts(table: str, frame: pd.DataFrame) -> list[str]:
    skipped = NOT_MIGRATED.get(table, set())
    columns = [column for column in frame.columns if column not in skipped]
    rows = [
        "(" + ", ".join(render_value(value) for value in row) + ")"
        for row in frame[columns].itertuples(index=False, name=None)
    ]
    header = f"INSERT INTO {table} ({', '.join(columns)}) VALUES\n"
    return [
        header + ",\n".join(rows[start : start + ROWS_PER_INSERT]) + ";\n"
        for start in range(0, len(rows), ROWS_PER_INSERT)
    ]


def parse_args(argv: list[str] | None = None) -> argparse.Namespace:
    parser = argparse.ArgumentParser(description="Write seed SQL for a demo database")
    parser.add_argument("--out", required=True)
    parser.add_argument("--seed", type=int, default=42)
    parser.add_argument("--start", type=date.fromisoformat, default=DEMO_START)
    parser.add_argument("--end", type=date.fromisoformat, default=DEMO_END)
    return parser.parse_args(argv)


def main(argv: list[str] | None = None) -> int:
    args = parse_args(argv)
    tables = generate(args.seed, args.start, args.end, load_calendar(args.start, args.end))
    out = Path(args.out)
    out.parent.mkdir(parents=True, exist_ok=True)
    out.write_text(to_sql(tables), encoding="utf-8")
    counts = " · ".join(f"{table} {len(frame)}" for table, frame in tables.items())
    print(f"wrote {out} · seed={args.seed} · {args.start}..{args.end} · {counts}")
    return 0


if __name__ == "__main__":
    raise SystemExit(main())
