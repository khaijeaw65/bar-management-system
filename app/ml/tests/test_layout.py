import ast
import calendar
from pathlib import Path

ML_ROOT = Path(__file__).resolve().parent.parent
SKIPPED = {".venv", "out", "__pycache__", ".pytest_cache", ".ruff_cache"}
FOLDERS = {"calendar", "generator", "sources", "models", "jobs", "scripts", "tests"}
PROJECT_FILES = {
    "requirements.txt",
    "requirements-dev.txt",
    "pyproject.toml",
    ".gitignore",
    "README.md",
}


def test_calendar_import_is_the_standard_library():
    assert hasattr(calendar, "monthrange")
    assert not (ML_ROOT / "calendar" / "__init__.py").exists()


def test_every_file_sits_in_an_allowed_place():
    stray = []
    for path in ML_ROOT.rglob("*"):
        relative = path.relative_to(ML_ROOT)
        if path.is_dir() or SKIPPED & set(relative.parts):
            continue
        top = relative.parts[0]
        if len(relative.parts) == 1:
            if top not in PROJECT_FILES:
                stray.append(str(relative))
        elif top not in FOLDERS:
            stray.append(str(relative))
    assert stray == []


def test_models_import_nothing_from_generator_sources_or_jobs():
    forbidden = {"generator", "sources", "jobs"}
    checked = sorted((ML_ROOT / "models").glob("*.py"))
    assert checked
    for path in checked:
        for node in ast.walk(ast.parse(path.read_text(encoding="utf-8"))):
            if isinstance(node, ast.Import):
                names = [alias.name for alias in node.names]
            elif isinstance(node, ast.ImportFrom):
                names = [node.module or ""]
            else:
                continue
            for name in names:
                assert name.split(".")[0] not in forbidden, (path.name, name)
