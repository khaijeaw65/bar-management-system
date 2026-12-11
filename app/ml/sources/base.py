"""The read-layer contract: synthetic data now, Postgres in a later slice."""

from datetime import date
from typing import Protocol

import pandas as pd


class TableSource(Protocol):
    def load_tables(self, start: date, end: date) -> dict[str, pd.DataFrame]:
        """Frames keyed by real table name, for business dates [start, end] inclusive."""
        ...
