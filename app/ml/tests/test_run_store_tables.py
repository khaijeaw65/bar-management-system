"""AC 12: jobs/run_store.py SQL only references ml_model_run, ml_forecast, ml_busy_level."""

import ast
import inspect
import re

from jobs import run_store

ALLOWED_TABLES = {"ml_model_run", "ml_forecast", "ml_busy_level"}
TABLE_PATTERN = re.compile(
    r"\b(?:FROM|INTO|UPDATE|JOIN|DELETE\s+FROM|TRUNCATE(?:\s+TABLE)?)\s+([a-zA-Z_][a-zA-Z0-9_.]*)",
    re.IGNORECASE,
)


def _referenced_tables(sql: str) -> set[str]:
    return {match.group(1).lower() for match in TABLE_PATTERN.finditer(sql)}


def test_run_store_statements_only_name_allowed_ml_tables():
    referenced = set()
    for sql in run_store.STATEMENTS:
        tables = _referenced_tables(sql)
        assert tables, f"expected a table name in SQL: {sql!r}"
        assert tables <= ALLOWED_TABLES, f"unexpected tables {tables - ALLOWED_TABLES} in {sql!r}"
        referenced |= tables
    assert referenced == ALLOWED_TABLES


def test_run_store_source_has_no_sql_referencing_other_tables():
    # Scan every string literal in run_store.py (excluding docstrings) so no ad-hoc SQL slips past
    source = inspect.getsource(run_store)
    tree = ast.parse(source)
    docstring_nodes = {
        node.body[0].value
        for node in ast.walk(tree)
        if isinstance(node, (ast.Module, ast.FunctionDef, ast.AsyncFunctionDef, ast.ClassDef))
        and node.body
        and isinstance(node.body[0], ast.Expr)
        and isinstance(node.body[0].value, ast.Constant)
        and isinstance(node.body[0].value.value, str)
    }
    referenced = set()
    for node in ast.walk(tree):
        if (
            isinstance(node, ast.Constant)
            and isinstance(node.value, str)
            and node not in docstring_nodes
        ):
            referenced |= _referenced_tables(node.value)
    assert referenced == ALLOWED_TABLES
