"""Offline forecast demo (14 Dec): synthetic bar data -> LightGBM vs same-weekday-last-week.

Prints WAPE for both and writes one PNG. Labelled "tuning" everywhere. No database, API or UI.
Run from app/ml:  python -m jobs.demo_forecast --seed 42
"""

import argparse
from datetime import date, timedelta
from pathlib import Path

import matplotlib
import pandas as pd

from generator.synth import DEMO_END, DEMO_START
from models.baselines import seasonal_naive
from models.forecast import fit_predict
from models.metrics import wape
from sources.calendar import load_calendar
from sources.synthetic import SyntheticSource
from sources.usage import daily_usage

matplotlib.use("Agg")  # headless: before pyplot is imported

START = DEMO_START
END = DEMO_END
TRAIN_END = date(2026, 11, 2)
HOLDOUT = [TRAIN_END + timedelta(days=i) for i in range(1, 29)]
CHART_NAME = "demo_forecast.png"


def _aligned(frame: pd.DataFrame) -> pd.DataFrame:
    return frame.sort_values(["inventory_item_id", "for_date"]).reset_index(drop=True)


def _plot(
    item_name: str,
    days: list[date],
    actual: list[float],
    model: list[float],
    baseline: list[float],
    wape_model: float,
    wape_baseline: float,
    path: Path,
) -> None:
    import matplotlib.pyplot as plt

    figure, axes = plt.subplots(figsize=(10, 5))
    axes.plot(days, actual, color="black", linewidth=2, label="Actual usage")
    axes.plot(days, model, color="tab:blue", label=f"LightGBM model (WAPE {wape_model:.4f})")
    axes.plot(
        days,
        baseline,
        color="tab:orange",
        linestyle="--",
        label=f"Same weekday last week (WAPE {wape_baseline:.4f})",
    )
    axes.set_title(f"ML forecast — tuning (synthetic data): {item_name}")
    axes.set_xlabel("Business date (holdout, 28 days)")
    axes.set_ylabel("Usage (base unit)")
    axes.legend(title="WAPE over all items", loc="upper center", bbox_to_anchor=(0.5, -0.42))
    figure.autofmt_xdate()
    figure.tight_layout()
    figure.savefig(path, dpi=120, bbox_inches="tight")
    plt.close(figure)


def main(argv: list[str] | None = None) -> int:
    parser = argparse.ArgumentParser(description="Offline forecast demo (tuning)")
    parser.add_argument("--seed", type=int, default=42)
    parser.add_argument("--out-dir", default="out")
    args = parser.parse_args(argv)

    tables = SyntheticSource(args.seed).load_tables(START, END)
    usage = daily_usage(tables, START, END)
    calendar = load_calendar(START, END)

    actual = _aligned(usage[usage["for_date"].isin(HOLDOUT)])
    model = _aligned(fit_predict(usage, calendar, TRAIN_END, HOLDOUT))
    baseline = _aligned(seasonal_naive(usage, HOLDOUT))
    keys = ["inventory_item_id", "for_date"]
    if not (actual[keys].equals(model[keys]) and actual[keys].equals(baseline[keys])):
        raise ValueError("actual, model and baseline do not cover the same item x date rows")
    wape_model = wape(actual["qty"], model["qty"])
    wape_baseline = wape(actual["qty"], baseline["qty"])
    served = "model" if wape_model < wape_baseline else "baseline"

    totals = actual.groupby("inventory_item_id")["qty"].sum()
    names = tables["inventory_item"].set_index("id")["name"]
    ranked = pd.DataFrame({"total": totals, "name": names.reindex(totals.index)})
    top = ranked.sort_values(["total", "name"], ascending=[False, True]).index[0]
    pick = actual["inventory_item_id"] == top
    out_dir = Path(args.out_dir)
    out_dir.mkdir(parents=True, exist_ok=True)
    _plot(
        names[top],
        HOLDOUT,
        actual.loc[pick, "qty"].tolist(),
        model.loc[pick, "qty"].tolist(),
        baseline.loc[pick, "qty"].tolist(),
        wape_model,
        wape_baseline,
        out_dir / CHART_NAME,
    )

    print(
        f"[tuning] forecast demo · seed={args.seed} · data {START}..{END}"
        f" · holdout {HOLDOUT[0]}..{HOLDOUT[-1]}"
    )
    print(f"WAPE model={wape_model:.4f} baseline={wape_baseline:.4f} served={served}")
    print(f"chart: {args.out_dir}/{CHART_NAME}")
    return 0


if __name__ == "__main__":
    raise SystemExit(main())
