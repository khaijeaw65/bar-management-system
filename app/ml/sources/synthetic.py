"""Table source backed by the synthetic generator."""

from datetime import date

import pandas as pd

from generator import generate
from sources.calendar import load_calendar


class SyntheticSource:
    def __init__(self, seed: int) -> None:
        self.seed = seed

    def load_tables(self, start: date, end: date) -> dict[str, pd.DataFrame]:
        return generate(self.seed, start, end, load_calendar(start, end))
