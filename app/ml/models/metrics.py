"""Forecast error metrics."""

import pandas as pd


def wape(actual: pd.Series, forecast: pd.Series) -> float:
    """Weighted absolute percentage error: sum|actual - forecast| / sum(actual). Lower is better."""
    if len(actual) != len(forecast):
        raise ValueError("actual and forecast must have the same length")
    total = float(actual.sum())
    if total == 0:
        raise ValueError("WAPE is undefined when the actual total is 0")
    error = (actual.reset_index(drop=True) - forecast.reset_index(drop=True)).abs().sum()
    return float(error) / total
