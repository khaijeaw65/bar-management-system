import re

from jobs.demo_forecast import main


def test_demo_prints_the_three_lines_and_writes_the_chart(tmp_path, capsys):
    assert main(["--seed", "42", "--out-dir", str(tmp_path / "nested")]) == 0
    lines = capsys.readouterr().out.splitlines()
    assert len(lines) == 3
    assert lines[0] == (
        "[tuning] forecast demo · seed=42 · data 2026-06-04..2026-11-30"
        " · holdout 2026-11-03..2026-11-30"
    )
    match = re.fullmatch(
        r"WAPE model=(\d\.\d{4}) baseline=(\d\.\d{4}) served=(model|baseline)", lines[1]
    )
    assert match
    model, baseline, served = float(match[1]), float(match[2]), match[3]
    assert served == ("model" if model < baseline else "baseline")
    assert lines[2] == f"chart: {tmp_path / 'nested'}/demo_forecast.png"
    chart = tmp_path / "nested" / "demo_forecast.png"
    assert chart.read_bytes().startswith(b"\x89PNG")


def test_second_run_prints_the_same_wape_line(tmp_path, capsys):
    main(["--out-dir", str(tmp_path)])
    first = capsys.readouterr().out.splitlines()[1]
    main(["--out-dir", str(tmp_path)])
    second = capsys.readouterr().out.splitlines()[1]
    assert first == second
